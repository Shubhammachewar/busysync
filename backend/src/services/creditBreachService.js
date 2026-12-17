'use strict';

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const whatsappService = require('./whatsappService');

// In-memory throttle cache: Map<accountMasterCode, timestampMs>
const breachThrottleCache = new Map();

class CreditBreachService {
  /**
   * Fetch current credit breach settings from database
   */
  static async getSettings() {
    let globalSetting = await prisma.whatsappGlobalSetting.findFirst({
      where: { id: 'default' }
    });

    if (!globalSetting) {
      globalSetting = await prisma.whatsappGlobalSetting.create({
        data: { id: 'default' }
      });
    }

    const [syncSetting, company] = await Promise.all([
      prisma.syncSettings.findFirst({ where: { id: 'default' } }),
      prisma.company.findFirst()
    ]);

    const shopName = globalSetting.busyShopName || syncSetting?.shopName || company?.name || 'BusySync Merchant';
    const shopPhone = globalSetting.busyShopPhone || syncSetting?.shopPhone || company?.phone || '';
    const ownerPhone = (globalSetting.creditBreachOwnerPhone || '').trim() || shopPhone;
    const upiId = globalSetting.busyUpiId || syncSetting?.upiId || '';

    return {
      enabled: globalSetting.creditBreachAlertsEnabled ?? true,
      notifyOwner: globalSetting.creditBreachNotifyOwner ?? true,
      notifyCustomer: globalSetting.creditBreachNotifyCustomer ?? true,
      ownerPhone,
      shopPhone,
      shopName,
      upiId,
      includeUpi: globalSetting.creditBreachIncludeUpi ?? true,
      minLimit: globalSetting.creditBreachMinLimit || 0,
      throttleHours: globalSetting.creditBreachThrottleHours || 12,
      ownerTemplate: globalSetting.creditBreachOwnerTemplate ||
        "🚨 *CREDIT LIMIT BREACH ALERT* 🚨\n\nStore: *{{shopName}}*\nCustomer: *{{partyName}}*\nMobile: {{partyMobile}}\n\n📄 New Bill: #{{invoiceNo}} (₹{{billAmount}})\n💰 Current Outstanding: *₹{{currentBalance}}*\n🛑 Assigned Credit Limit: *₹{{creditLimit}}*\n⚠️ Excess Credit: *₹{{excessAmount}}* ({{percentOver}}% over limit)\n\n⚠️ *Notice:* Customer has exceeded assigned credit terms. Please review before releasing goods.",
      customerTemplate: globalSetting.creditBreachCustomerTemplate ||
        "*प्रिय {{partyName}} जी,* 🙏\n\n*{{shopName}}* कडून सादर नमस्कार.\n\nआपल्या खात्यावर नवीन बिल *#{{invoiceNo}}* (₹{{billAmount}}) ची नोंद झाली आहे.\n\n📊 *सध्याची एकूण बाकी (Outstanding):* *₹{{currentBalance}}*\n🛑 *मंजूर पत मर्यादा (Credit Limit):* *₹{{creditLimit}}*\n⚠️ *अतिरिक्त थकबाकी (Over Limit):* *₹{{excessAmount}}*\n\nआपली मंजूर पत मर्यादा ओलांडली गेली आहे. सुरळीत सेवेसाठी कृपया थकबाकी रक्कम लवकरात लवकर जमा करावी ही नम्र विनंती.\n\n{{upiBlock}}\n\nधन्यवाद! 🌾\n*{{shopName}}* | मो. {{shopPhone}}"
    };
  }

  /**
   * Save updated credit breach settings
   */
  static async updateSettings(updates) {
    const data = {};
    if (updates.enabled !== undefined) data.creditBreachAlertsEnabled = Boolean(updates.enabled);
    if (updates.notifyOwner !== undefined) data.creditBreachNotifyOwner = Boolean(updates.notifyOwner);
    if (updates.notifyCustomer !== undefined) data.creditBreachNotifyCustomer = Boolean(updates.notifyCustomer);
    if (updates.ownerPhone !== undefined) data.creditBreachOwnerPhone = String(updates.ownerPhone || '').trim();
    if (updates.minLimit !== undefined) data.creditBreachMinLimit = parseFloat(updates.minLimit) || 0;
    if (updates.throttleHours !== undefined) data.creditBreachThrottleHours = parseInt(updates.throttleHours, 10) || 12;
    if (updates.ownerTemplate !== undefined) data.creditBreachOwnerTemplate = String(updates.ownerTemplate);
    if (updates.customerTemplate !== undefined) data.creditBreachCustomerTemplate = String(updates.customerTemplate);
    if (updates.includeUpi !== undefined) data.creditBreachIncludeUpi = Boolean(updates.includeUpi);

    await prisma.whatsappGlobalSetting.upsert({
      where: { id: 'default' },
      update: data,
      create: { id: 'default', ...data }
    });

    return await this.getSettings();
  }

  /**
   * Calculate live outstanding balance and max overdue days for an account
   */
  static async getAccountBalanceAndOverdue(accountCode) {
    if (!accountCode) return { balance: 0, overdueDays: 0, oldestUnpaidDate: null };

    const account = await prisma.account.findUnique({
      where: { masterCode: accountCode }
    });

    if (!account) return { balance: 0, overdueDays: 0, oldestUnpaidDate: null };

    const openingBal = account.openingBal || 0;

    // Fetch all vouchers involving this account, scoped to company
    const vouchers = await prisma.voucher.findMany({
      where: {
        OR: [
          { accountCode: accountCode },
          { accountCode2: accountCode }
        ],
        ...(account.companyId ? { financialYear: { companyId: account.companyId } } : {})
      },
      select: {
        id: true,
        type: true,
        date: true,
        vchNo: true,
        totalAmt: true,
        settledAmt: true,
        accountCode: true,
        accountCode2: true,
        posSettlement: true
      },
      orderBy: { date: 'asc' }
    });

    let runningBal = openingBal;
    const unpaidSales = [];

    for (const v of vouchers) {
      const amt = Number(v.totalAmt || 0);
      const isDebit = (v.accountCode === accountCode);

      // Extract settled amount (cash / counter settlement)
      let settled = Number(v.settledAmt || 0);
      if (v.posSettlement) {
        const pos = v.posSettlement;
        const settlementTotal = (Number(pos.cashAmt) || 0) + (Number(pos.chequeAmt) || 0) + (Number(pos.ccAmt1) || 0) + (Number(pos.ccAmt2) || 0) + (Number(pos.ccAmt3) || 0);
        settled = Math.max(settled, settlementTotal);
      }

      let effectiveAmt = amt;
      const isSalesLike = v.type === 'SALES' || v.type === 'POS_SETTLEMENT';
      const isPurchaseLike = v.type === 'PURCHASE';

      if (isSalesLike && isDebit) {
        effectiveAmt = Math.max(0, amt - settled);
      } else if (isPurchaseLike && !isDebit) {
        effectiveAmt = Math.max(0, amt - settled);
      }

      if (isDebit) {
        runningBal += effectiveAmt;
        if (effectiveAmt > 0 && isSalesLike) {
          unpaidSales.push({ date: v.date, amt: effectiveAmt, vchNo: v.vchNo });
        }
      } else {
        runningBal -= effectiveAmt;
      }
    }

    let overdueDays = 0;
    let oldestUnpaidDate = null;
    const now = new Date();

    if (runningBal > 1 && unpaidSales.length > 0) {
      let rem = runningBal;
      // Match FIFO from oldest sales
      for (const s of unpaidSales) {
        if (rem <= 0) break;
        const days = Math.floor((now - new Date(s.date)) / (1000 * 60 * 60 * 24));
        if (days > overdueDays) {
          overdueDays = days;
          oldestUnpaidDate = s.date;
        }
        rem -= s.amt;
      }
    }

    return {
      balance: Math.round(runningBal * 100) / 100,
      overdueDays,
      oldestUnpaidDate,
      account
    };
  }

  /**
   * Evaluate a list of newly synced vouchers and trigger alerts if limits breached
   */
  static async evaluateVouchers(vouchers, companyId) {
    if (!Array.isArray(vouchers) || vouchers.length === 0) return { evaluated: 0, alertsSent: 0 };

    const settings = await this.getSettings();
    if (!settings.enabled || (!settings.notifyOwner && !settings.notifyCustomer)) {
      return { evaluated: 0, alertsSent: 0, disabled: true };
    }

    // Filter only SALES vouchers with party codes
    const salesVouchers = vouchers.filter(v => {
      const t = (v.type || '').toUpperCase();
      return (t === 'SALES' || t === 'SALE') && (v.accountCode || v.accountCode2);
    });

    let alertsSent = 0;
    for (const vch of salesVouchers) {
      try {
        const sent = await this.evaluateSingleVoucher(vch, settings, companyId);
        if (sent) alertsSent++;
      } catch (err) {
        console.error(`[CreditBreach] Error evaluating voucher #${vch.vchNo}:`, err.message);
      }
    }

    return { evaluated: salesVouchers.length, alertsSent };
  }

  /**
   * Evaluate single voucher for credit breach and dispatch dual messages
   */
  static async evaluateSingleVoucher(vch, settings, companyId) {
    if (!settings) settings = await this.getSettings();
    if (!settings.enabled || (!settings.notifyOwner && !settings.notifyCustomer)) return false;

    // Resolve customer account code (avoid nominal ledgers like 'Sales')
    let customerCode = vch.accountCode;
    if (customerCode === '1' || customerCode === '2') customerCode = vch.accountCode2;

    if (!customerCode) return false;

    const account = await prisma.account.findUnique({
      where: { masterCode: customerCode }
    });

    if (!account) return false;

    const creditLimit = Number(account.creditLimit || 0);
    const creditDays = Number(account.creditDays || 0);

    // Skip accounts with no credit terms set
    if (creditLimit <= 0 && creditDays <= 0) return false;
    if (creditLimit > 0 && creditLimit < settings.minLimit) return false;

    const { balance, overdueDays } = await this.getAccountBalanceAndOverdue(customerCode);

    const isLimitBreached = creditLimit > 0 && balance > creditLimit;
    const isDaysBreached = creditDays > 0 && overdueDays > creditDays;

    if (!isLimitBreached && !isDaysBreached) return false;

    // Check throttle cooldown (prevent sending multiple alerts within throttleHours)
    const throttleKey = `breach_${customerCode}`;
    const lastSent = breachThrottleCache.get(throttleKey);
    const cooldownMs = settings.throttleHours * 60 * 60 * 1000;

    if (lastSent && (Date.now() - lastSent < cooldownMs)) {
      const hoursAgo = Math.round((Date.now() - lastSent) / (1000 * 60 * 60));
      console.log(`[CreditBreach] Throttled alert for ${account.name} (sent ${hoursAgo}h ago, cooldown: ${settings.throttleHours}h)`);
      return false;
    }

    const excessAmount = Math.max(0, balance - creditLimit);
    const percentOver = creditLimit > 0 ? Math.round((excessAmount / creditLimit) * 100) : 0;
    const billAmount = Number(vch.totalAmt || 0);
    const invoiceNo = vch.vchNo || 'Recent Bill';
    const partyName = account.name;
    const partyMobile = account.mobileNo || vch.mobileNo || '';

    console.log(`[CreditBreach] 🚨 Breach Detected for [${partyName}]! Bal: ₹${balance}, Limit: ₹${creditLimit}, Excess: ₹${excessAmount}, Overdue: ${overdueDays}d`);

    // Prepare template replacements
    const formatNumber = (n) => Number(n || 0).toLocaleString('en-IN');
    const replacements = {
      '{{shopName}}': settings.shopName,
      '{{shopPhone}}': settings.shopPhone,
      '{{partyName}}': partyName,
      '{{partyMobile}}': partyMobile || 'N/A',
      '{{invoiceNo}}': invoiceNo,
      '{{billAmount}}': formatNumber(billAmount),
      '{{currentBalance}}': formatNumber(balance),
      '{{creditLimit}}': formatNumber(creditLimit),
      '{{excessAmount}}': formatNumber(excessAmount),
      '{{percentOver}}': percentOver.toString(),
      '{{creditDays}}': creditDays.toString(),
      '{{overdueDays}}': overdueDays.toString(),
      '{{upiId}}': settings.upiId
    };

    // ── 1. Dispatch Store Owner / Manager Alert ──────────────────────────────
    if (settings.notifyOwner && settings.ownerPhone) {
      try {
        let ownerMsg = settings.ownerTemplate;
        for (const [k, v] of Object.entries(replacements)) {
          ownerMsg = ownerMsg.replaceAll(k, v);
        }

        const cleanOwnerPhone = settings.ownerPhone.replace(/\D/g, '').slice(-10);
        if (cleanOwnerPhone.length === 10) {
          await whatsappService.sendMessage(cleanOwnerPhone, ownerMsg, 'CREDIT_BREACH_OWNER', { priority: 'HIGH' });
          console.log(`[CreditBreach] 📲 Store Owner notified at ${cleanOwnerPhone}`);
        }
      } catch (ownerErr) {
        console.error(`[CreditBreach] Failed to dispatch owner alert:`, ownerErr.message);
      }
    }

    // ── 2. Dispatch Customer Courtesy Notice ─────────────────────────────────
    if (settings.notifyCustomer && partyMobile) {
      try {
        const cleanCustPhone = partyMobile.replace(/\D/g, '').slice(-10);
        if (cleanCustPhone.length === 10) {
          // Construct 1-tap UPI link & block
          const payAmt = Math.round(excessAmount > 0 ? excessAmount : balance);
          const upiUri = `upi://pay?pa=${settings.upiId}&pn=${encodeURIComponent(settings.shopName)}&am=${payAmt}&cu=INR`;
          const upiBlock = settings.includeUpi
            ? `💳 *UPI द्वारे त्वरित पेमेंट करा:*\n👉 ${upiUri}\nUPI ID: *${settings.upiId}*`
            : `UPI ID: *${settings.upiId}*`;

          let custMsg = settings.customerTemplate.replace('{{upiBlock}}', upiBlock);
          for (const [k, v] of Object.entries(replacements)) {
            custMsg = custMsg.replaceAll(k, v);
          }

          await whatsappService.sendMessage(cleanCustPhone, custMsg, 'CREDIT_BREACH_CUSTOMER', { priority: 'NORMAL' });
          console.log(`[CreditBreach] 📱 Customer courtesy notice sent to ${cleanCustPhone} (${partyName})`);
        }
      } catch (custErr) {
        console.error(`[CreditBreach] Failed to dispatch customer notice:`, custErr.message);
      }
    }

    // Set in-memory throttle timestamp
    breachThrottleCache.set(throttleKey, Date.now());
    return true;
  }

  /**
   * Dispatch test sample alerts to target mobile
   */
  static async testAlerts(targetMobile, sendCustomerSample = true) {
    const settings = await this.getSettings();
    const cleanMobile = (targetMobile || settings.ownerPhone).replace(/\D/g, '').slice(-10);
    if (cleanMobile.length !== 10) throw new Error('Invalid 10-digit mobile number for test alert.');

    const sampleReplacements = {
      '{{shopName}}': settings.shopName,
      '{{shopPhone}}': settings.shopPhone,
      '{{partyName}}': 'Sample Customer',
      '{{partyMobile}}': cleanMobile,
      '{{invoiceNo}}': '26-27/INV0138',
      '{{billAmount}}': '45,000',
      '{{currentBalance}}': '1,12,400',
      '{{creditLimit}}': '50,000',
      '{{excessAmount}}': '62,400',
      '{{percentOver}}': '124.8',
      '{{creditDays}}': '15',
      '{{overdueDays}}': '32',
      '{{upiId}}': settings.upiId
    };

    const results = [];

    // 1. Send Owner Sample
    let ownerMsg = settings.ownerTemplate;
    for (const [k, v] of Object.entries(sampleReplacements)) {
      ownerMsg = ownerMsg.replaceAll(k, v);
    }
    ownerMsg = `🧪 *[TEST OWNER ALERT]*\n\n` + ownerMsg;
    await whatsappService.sendMessage(cleanMobile, ownerMsg, 'TEST_CREDIT_BREACH_OWNER', { priority: 'HIGH' });
    results.push({ target: 'Owner Alert', phone: cleanMobile, status: 'Sent' });

    // 2. Send Customer Sample
    if (sendCustomerSample) {
      const upiUri = `upi://pay?pa=${settings.upiId}&pn=${encodeURIComponent(settings.shopName)}&am=62400&cu=INR`;
      const upiBlock = settings.includeUpi
        ? `💳 *UPI द्वारे त्वरित पेमेंट करा:*\n👉 ${upiUri}\nUPI ID: *${settings.upiId}*`
        : `UPI ID: *${settings.upiId}*`;

      let custMsg = settings.customerTemplate.replace('{{upiBlock}}', upiBlock);
      for (const [k, v] of Object.entries(sampleReplacements)) {
        custMsg = custMsg.replaceAll(k, v);
      }
      custMsg = `🧪 *[TEST CUSTOMER NOTICE]*\n\n` + custMsg;
      await whatsappService.sendMessage(cleanMobile, custMsg, 'TEST_CREDIT_BREACH_CUSTOMER', { priority: 'NORMAL' });
      results.push({ target: 'Customer Notice', phone: cleanMobile, status: 'Sent' });
    }

    return {
      success: true,
      message: `Test alert(s) dispatched successfully to ${cleanMobile}`,
      results
    };
  }
}

module.exports = CreditBreachService;

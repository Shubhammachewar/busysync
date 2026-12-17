const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const whatsappService = require('./whatsappService');

class DailyClosingService {
  constructor() {
    this.lastSentDate = null;
  }

  /**
   * Fetch current Daily Closing Alert configuration
   */
  async getSettings() {
    try {
      const setting = await prisma.whatsappGlobalSetting.findUnique({
        where: { id: 'default' }
      });

      const syncSetting = await prisma.syncSettings.findFirst().catch(() => null);
      const comp = await prisma.company.findFirst().catch(() => null);

      const shopName = (setting && setting.busyShopName) || (syncSetting && syncSetting.shopName) || comp?.name || 'BusySync Enterprise';
      const shopPhone = (setting && setting.busyShopPhone) || (syncSetting && syncSetting.shopPhone) || comp?.phone || '';
      const defaultPhone = (setting && setting.dailyClosingRecipientPhone) || shopPhone;

      const defaultTemplate = `📊 *Daily Business Summary - {{date}}*
🌾 *{{shopName}}*

💰 *Today's Total Sales:* *₹{{totalSales}}* ({{billCount}} Bills)
   • 💵 Cash Sales: *₹{{cashSales}}*
   • 📱 UPI / Bank: *₹{{upiSales}}*
   • 📝 Credit (Udhaari): *₹{{creditSales}}*

📥 *Collections Today:* *₹{{collections}}* ({{receiptCount}} Receipts)
⚠️ *Credit Breaches Today:* {{creditBreachCount}} Customers

🏆 *Top Products Sold Today:*
{{topItemsList}}

🙏 *Have a restful evening!*`;

      return {
        enabled: setting ? setting.dailyClosingAlertEnabled !== false : true,
        time: (setting && setting.dailyClosingTime) || '20:30',
        recipientPhone: defaultPhone,
        includeTopItems: setting ? setting.dailyClosingIncludeTopItems !== false : true,
        includeSettlement: setting ? setting.dailyClosingIncludeSettlement !== false : true,
        template: (setting && setting.dailyClosingTemplate) || defaultTemplate,
        shopName,
        shopPhone
      };
    } catch (err) {
      console.error('[DailyClosing] Error getting settings:', err);
      return {
        enabled: true,
        time: '20:30',
        recipientPhone: '',
        includeTopItems: true,
        includeSettlement: true,
        template: '',
        shopName: 'BusySync Enterprise',
        shopPhone: ''
      };
    }
  }

  /**
   * Update Daily Closing Settings
   */
  async updateSettings(updates = {}) {
    try {
      const updated = await prisma.whatsappGlobalSetting.upsert({
        where: { id: 'default' },
        update: {
          dailyClosingAlertEnabled: updates.enabled !== undefined ? updates.enabled : true,
          dailyClosingTime: updates.time || '20:30',
          dailyClosingRecipientPhone: updates.recipientPhone || '',
          dailyClosingIncludeTopItems: updates.includeTopItems !== undefined ? updates.includeTopItems : true,
          dailyClosingIncludeSettlement: updates.includeSettlement !== undefined ? updates.includeSettlement : true,
          dailyClosingTemplate: updates.template || undefined
        },
        create: {
          id: 'default',
          dailyClosingAlertEnabled: updates.enabled !== undefined ? updates.enabled : true,
          dailyClosingTime: updates.time || '20:30',
          dailyClosingRecipientPhone: updates.recipientPhone || '',
          dailyClosingIncludeTopItems: updates.includeTopItems !== undefined ? updates.includeTopItems : true,
          dailyClosingIncludeSettlement: updates.includeSettlement !== undefined ? updates.includeSettlement : true,
          dailyClosingTemplate: updates.template || undefined
        }
      });
      return { success: true, settings: await this.getSettings() };
    } catch (err) {
      console.error('[DailyClosing] Failed to update settings:', err);
      return { success: false, error: err.message };
    }
  }

  /**
   * Calculate business sales, settlement modes, receipts, and bestsellers for a specific date
   */
  async calculateDailyMetrics(targetDate = new Date(), companyId = null) {
    try {
      const d = new Date(targetDate);
      // Format to YYYY-MM-DD in Asia/Kolkata
      const istDateStr = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const displayDateStr = d.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });

      const startOfDay = new Date(`${istDateStr}T00:00:00.000+05:30`);
      const endOfDay = new Date(`${istDateStr}T23:59:59.999+05:30`);

      const compVchFilter = companyId ? { financialYear: { companyId } } : {};

      // 1. Query Sales Vouchers on target date
      const salesVouchers = await prisma.voucher.findMany({
        where: {
          type: 'SALES',
          date: { gte: startOfDay, lte: endOfDay },
          ...compVchFilter
        },
        include: {
          posSettlement: true,
          items: true
        }
      });

      let totalSales = 0;
      let cashSales = 0;
      let upiSales = 0;
      let chequeSales = 0;
      let creditSales = 0;

      const itemSalesMap = new Map(); // itemCode -> { code, qty, amount }

      for (const vch of salesVouchers) {
        const vchAmt = parseFloat(vch.totalAmt) || 0;
        totalSales += vchAmt;

        if (vch.posSettlement) {
          const cash = parseFloat(vch.posSettlement.cashAmt) || 0;
          const upi = (parseFloat(vch.posSettlement.ccAmt1) || 0) +
                      (parseFloat(vch.posSettlement.ccAmt2) || 0) +
                      (parseFloat(vch.posSettlement.ccAmt3) || 0);
          const chq = parseFloat(vch.posSettlement.chequeAmt) || 0;
          const cred = Math.max(0, vchAmt - (cash + upi + chq));

          cashSales += cash;
          upiSales += upi;
          chequeSales += chq;
          creditSales += cred;
        } else {
          // Without POS record: accountCode '1' (or accountCode2 '1') or 'Cash' is cash sale, else credit
          const isCash = (vch.accountCode === '1' || vch.accountCode2 === '1') || 
                         (vch.partyName && vch.partyName.trim().toLowerCase() === 'cash');
          const settled = Math.min(vchAmt, Math.max(0, parseFloat(vch.settledAmt) || 0));

          if (isCash) {
            cashSales += vchAmt;
          } else if (settled > 0) {
            cashSales += settled;
            creditSales += Math.max(0, vchAmt - settled);
          } else {
            creditSales += vchAmt;
          }
        }

        // Aggregate line items
        if (vch.items && vch.items.length > 0) {
          for (const item of vch.items) {
            const code = item.itemCode || 'UNKNOWN';
            const qty = parseFloat(item.qty) || 0;
            const amt = parseFloat(item.amount) || 0;
            if (itemSalesMap.has(code)) {
              const existing = itemSalesMap.get(code);
              existing.qty += qty;
              existing.amount += amt;
            } else {
              itemSalesMap.set(code, { code, qty, amount: amt });
            }
          }
        }
      }

      // 2. Query Collections / Receipts on target date
      const receiptVouchers = await prisma.voucher.findMany({
        where: {
          type: 'RECEIPT',
          date: { gte: startOfDay, lte: endOfDay },
          ...compVchFilter
        },
        select: { totalAmt: true }
      });

      let totalCollections = 0;
      for (const r of receiptVouchers) {
        totalCollections += parseFloat(r.totalAmt) || 0;
      }

      // 3. Resolve Top 3 Products
      const sortedItemCodes = Array.from(itemSalesMap.values())
        .sort((a, b) => b.amount - a.amount || b.qty - a.qty)
        .slice(0, 5);

      const itemDetails = await prisma.item.findMany({
        where: {
          itemCode: { in: sortedItemCodes.map(i => i.code) },
          ...(companyId ? { companyId } : {})
        },
        select: { itemCode: true, name: true }
      });

      const itemNameMap = new Map();
      for (const itm of itemDetails) {
        itemNameMap.set(itm.itemCode, itm.name || itm.itemCode);
      }

      const topProducts = sortedItemCodes.map((item, idx) => ({
        rank: idx + 1,
        code: item.code,
        name: itemNameMap.get(item.code) || `Item #${item.code}`,
        qty: Math.round(item.qty * 10) / 10,
        amount: Math.round(item.amount)
      }));

      // 4. Count Credit Breaches recorded today
      const breachLogsCount = await prisma.messageLog.count({
        where: {
          type: { in: ['CREDIT_BREACH_OWNER', 'CREDIT_BREACH_CUSTOMER'] },
          createdAt: { gte: startOfDay, lte: endOfDay }
        }
      }).catch(() => 0);

      // If today is empty (e.g. testing in dev before fresh transactions),
      // we also check the latest available sales date in the system for fallback preview
      return {
        dateStr: displayDateStr,
        isoDate: istDateStr,
        totalSales: Math.round(totalSales),
        billCount: salesVouchers.length,
        cashSales: Math.round(cashSales),
        upiSales: Math.round(upiSales),
        chequeSales: Math.round(chequeSales),
        creditSales: Math.round(creditSales),
        collections: Math.round(totalCollections),
        receiptCount: receiptVouchers.length,
        topProducts,
        creditBreachCount: Math.round(breachLogsCount / 2) // Each breach has owner + customer log
      };
    } catch (err) {
      console.error('[DailyClosing] Metrics calculation failed:', err);
      throw err;
    }
  }

  /**
   * Build formatted WhatsApp message with template replacements
   */
  buildMessage(metrics, settings) {
    let topItemsList = '   • No product sales recorded today.';
    if (metrics.topProducts && metrics.topProducts.length > 0) {
      topItemsList = metrics.topProducts.map((p, i) => 
        `   ${i + 1}. *${p.name}* — ${p.qty} Qty (₹${p.amount.toLocaleString('en-IN')})`
      ).join('\n');
    }

    const replacements = {
      '{{date}}': metrics.dateStr,
      '{{shopName}}': settings.shopName,
      '{{shopPhone}}': settings.shopPhone,
      '{{totalSales}}': metrics.totalSales.toLocaleString('en-IN'),
      '{{billCount}}': String(metrics.billCount),
      '{{cashSales}}': metrics.cashSales.toLocaleString('en-IN'),
      '{{upiSales}}': metrics.upiSales.toLocaleString('en-IN'),
      '{{chequeSales}}': metrics.chequeSales.toLocaleString('en-IN'),
      '{{creditSales}}': metrics.creditSales.toLocaleString('en-IN'),
      '{{collections}}': metrics.collections.toLocaleString('en-IN'),
      '{{receiptCount}}': String(metrics.receiptCount),
      '{{topItemsList}}': topItemsList,
      '{{creditBreachCount}}': String(metrics.creditBreachCount || 0)
    };

    let message = settings.template;
    for (const [key, value] of Object.entries(replacements)) {
      message = message.replaceAll(key, value);
    }
    return message;
  }

  /**
   * Dispatch summary to specified phone
   */
  async dispatchSummary(targetPhone, isTest = false, targetDate = new Date()) {
    const settings = await this.getSettings();
    const phone = targetPhone || settings.recipientPhone;
    const cleanPhone = (phone || '').replace(/\D/g, '').slice(-10);

    if (cleanPhone.length !== 10) {
      throw new Error(`Invalid recipient phone number (${phone}). Please provide a 10-digit mobile.`);
    }

    const metrics = await this.calculateDailyMetrics(targetDate);
    let message = this.buildMessage(metrics, settings);

    if (isTest) {
      message = `🧪 *[TEST DAILY CLOSING DIGEST]*\n\n` + message;
    }

    await whatsappService.sendMessage(cleanPhone, message, 'DAILY_CLOSING_SUMMARY', { priority: 'HIGH' });
    console.log(`[DailyClosing] 📲 Sent closing summary to ${cleanPhone} (Test: ${isTest})`);

    return {
      success: true,
      phone: cleanPhone,
      message,
      metrics
    };
  }

  /**
   * Cron check: called every minute by node-cron scheduler
   */
  async checkScheduledClosing() {
    try {
      const settings = await this.getSettings();
      if (!settings.enabled) return;

      const now = new Date();
      // Current HH:mm in IST
      const currentTimeStr = now.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit'
      }); // e.g. "20:30"

      const currentDateStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

      if (currentTimeStr === settings.time && this.lastSentDate !== currentDateStr) {
        console.log(`[DailyClosing] ⏰ Triggering scheduled daily business digest for ${currentDateStr} at ${currentTimeStr}...`);
        this.lastSentDate = currentDateStr;

        await this.dispatchSummary(settings.recipientPhone, false, now);
      }
    } catch (err) {
      if (String(err?.message || '').toLowerCase().includes('not connected')) {
        console.warn('[DailyClosing] Skipped scheduled digest: WhatsApp gateway is not connected.');
      } else {
        console.error('[DailyClosing] Error in scheduled closing check:', err.message);
      }
    }
  }
}

module.exports = new DailyClosingService();

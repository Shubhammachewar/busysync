const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { getApiKey } = require('../utils/apiKeyManager');
const { generatePartyLedgerPdf } = require('./pdfService');
const { isTokenRevoked } = require('./passbookRevocationService');
const storeService = require('./storeService');
const { isShopAddress, extractVillageFromName, resolveCleanAddress } = require('../utils/addressHelper');
const { getResolvedShopProfile, extractActiveLicences } = require('../utils/shopProfileStore');

/**
 * Derives a consistent HMAC secret key from the local API key
 */
function getSecret() {
  const apiKey = getApiKey() || 'busysync_passbook_secret_salt_2026';
  return crypto.createHash('sha256').update(apiKey + '_passbook_secret_salt').digest();
}

/**
 * Normalizes any phone string into a standard 10-digit Indian mobile number
 */
function normalizePhone(rawPhone) {
  if (!rawPhone) return '';
  const digits = String(rawPhone).replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.substring(2);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

/**
/**
 * Generates a tamper-proof URL-safe Passbook Token for a phone number or account masterCode
 * Format:
 * - 10-digit Indian Mobile: <10-digit-phone>_<16-char-hmac-signature>
 * - Account MasterCode: ACC_<hex-encoded-code>_<16-char-hmac-signature>
 */
function generatePassbookToken(phoneOrCode) {
  if (!phoneOrCode) return null;
  const str = String(phoneOrCode).trim();
  const cleanPhone = normalizePhone(str);
  const secret = getSecret();

  if (cleanPhone && cleanPhone.length === 10) {
    const signature = crypto
      .createHmac('sha256', secret)
      .update(`passbook:${cleanPhone}`)
      .digest('hex')
      .substring(0, 16);
    return `${cleanPhone}_${signature}`;
  }

  // Account masterCode token
  const safeHex = Buffer.from(str, 'utf8').toString('hex');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`passbook_acc:${str}`)
    .digest('hex')
    .substring(0, 16);

  return `ACC_${safeHex}_${signature}`;
}

/**
 * Verifies a passbook token and returns an authenticated token object:
 * { phone: string | null, accountCode: string | null, isValid: true }
 * Coerces safely to string for backwards compatibility.
 */
function verifyPassbookToken(token) {
  if (!token || typeof token !== 'string') return null;

  const trimmed = token.trim();
  const secret = getSecret();

  const createAuth = (phone, accountCode) => {
    if (isTokenRevoked(trimmed, phone, accountCode)) {
      console.warn(`[PassbookAuth] ⚠️ Rejected revoked passbook token/account: ${trimmed}`);
      return null;
    }
    return {
      phone: phone || null,
      accountCode: accountCode || null,
      isValid: true,
      toString() {
        return this.phone || this.accountCode || '';
      }
    };
  };

  // 1. Direct 10-digit Indian phone number (e.g. from ?c=9822xxxxxx or internal test)
  const directPhone = normalizePhone(trimmed);
  if (directPhone && directPhone.length === 10 && !trimmed.includes('_')) {
    return createAuth(directPhone, null);
  }

  // 2. Account MasterCode Token (format: ACC_<hex>_<sig> or ACC_<hex>)
  if (trimmed.startsWith('ACC_')) {
    const parts = trimmed.split('_');
    if (parts.length === 3) {
      const [, hexCode, signature] = parts;
      try {
        const decodedCode = Buffer.from(hexCode, 'hex').toString('utf8');
        const expectedSig = crypto
          .createHmac('sha256', secret)
          .update(`passbook_acc:${decodedCode}`)
          .digest('hex')
          .substring(0, 16);

        if (crypto.timingSafeEqual(Buffer.from(signature, 'utf8'), Buffer.from(expectedSig, 'utf8'))) {
          return createAuth(null, decodedCode);
        }
      } catch {}
      return null;
    } else if (parts.length === 2) {
      try {
        const decodedCode = Buffer.from(parts[1], 'hex').toString('utf8');
        if (decodedCode) return createAuth(null, decodedCode);
      } catch {}
    }
  }

  // 3. Phone Token (format: <phone>_<sig>)
  const parts = trimmed.split('_');
  if (parts.length === 2) {
    const [phone, signature] = parts;
    const clean = normalizePhone(phone);
    if (clean && clean.length === 10) {
      const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(`passbook:${clean}`)
        .digest('hex')
        .substring(0, 16);

      try {
        if (crypto.timingSafeEqual(Buffer.from(signature, 'utf8'), Buffer.from(expectedSig, 'utf8'))) {
          return createAuth(clean, null);
        }
      } catch {}
      return null;
    }
  }

  // 4. Fallback for direct accountCode during preview/testing
  if (trimmed.length >= 2 && !trimmed.includes('/') && !trimmed.includes('\\') && !trimmed.includes(' ')) {
    return createAuth(null, trimmed);
  }

  return null;
}

/**
 * Generates a standard UPI Intent Link
 */
function generateUpiPayLink(upiId, shopName, amount) {
  if (!upiId || !upiId.includes('@')) return '';
  const cleanName = encodeURIComponent((shopName || 'Shop').replace(/[^\w\s]/g, '').trim() || 'Shop');
  const numAmt = parseFloat(String(amount || 0).replace(/,/g, '')) || 0;

  const extraParams = '&mode=02';
  if (numAmt > 0) {
    return `upi://pay?pa=${upiId.trim()}&pn=${cleanName}&am=${numAmt.toFixed(2)}&cu=INR${extraParams}`;
  }
  return `upi://pay?pa=${upiId.trim()}&pn=${cleanName}&cu=INR${extraParams}`;
}

/**
 * Retrieves comprehensive passbook data for a verified customer phone number or account masterCode
 * Options:
 * - financialYearId: optional FY id (defaults strictly to current active FY)
 * - accountCode: optional specific account code
 */
async function getCustomerPassbookData(phoneOrAuth, options = {}) {
  const phone = typeof phoneOrAuth === 'string' ? phoneOrAuth : phoneOrAuth?.phone;
  const initialAccCode = options.accountCode || (typeof phoneOrAuth === 'object' ? phoneOrAuth?.accountCode : null);

  let clean = normalizePhone(phone);
  if (!clean && !initialAccCode) throw new Error('Invalid phone number or account code');

  // 1. Fetch Shop Branding & Settings (resolved cleanly after company scope is known below)
  let [waSetting, syncSetting, company] = await Promise.all([
    prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }),
    prisma.syncSettings.findUnique({ where: { id: 'default' } }),
    prisma.company.findFirst({ where: { companyCode: { not: 'DEMO_CORP' } } })
  ]);

  let storeSettings = null;
  try {
    storeSettings = await storeService.getStoreSettings(company?.companyCode || 'COMP0001');
  } catch (err) {
    console.warn('[PassbookService] storeSettings load notice:', err.message);
  }

  // 2. Locate matching Account(s) in SQLite
  let primaryAccount = null;
  let accounts = [];

  if (initialAccCode) {
    primaryAccount = await prisma.account.findFirst({
      where: {
        OR: [
          { masterCode: String(initialAccCode) },
          { id: isNaN(initialAccCode) ? -1 : Number(initialAccCode) }
        ]
      }
    });
    if (primaryAccount) {
      accounts = [primaryAccount];
      if (!clean && primaryAccount.mobileNo) {
        clean = normalizePhone(primaryAccount.mobileNo);
      }
    }
  }

  // Find all accounts linked with this mobile number for multi-account switching
  if (clean) {
    const phoneAccounts = await prisma.account.findMany({
      where: {
        OR: [
          { mobileNo: clean },
          { mobileNo: `91${clean}` },
          { mobileNo: `+91${clean}` },
          { mobileNo: { endsWith: clean } }
        ]
      }
    });
    if (phoneAccounts && phoneAccounts.length > 0) {
      const existingCodes = new Set(accounts.map(a => a.masterCode));
      for (const pa of phoneAccounts) {
        if (!existingCodes.has(pa.masterCode)) {
          accounts.push(pa);
          existingCodes.add(pa.masterCode);
        }
      }
    }
  }

  if (!primaryAccount && accounts.length > 0) {
    primaryAccount = accounts[0];
  }

  // Scope company & storeSettings to the resolved customer account company when available
  if (primaryAccount?.companyId && primaryAccount.companyId !== company?.id) {
    try {
      const accountCompany = await prisma.company.findUnique({ where: { id: primaryAccount.companyId } });
      if (accountCompany) {
        company = accountCompany;
        storeSettings = await storeService.getStoreSettings(accountCompany.companyCode);
      }
    } catch (_) {}
  }

  const resolvedShopProfile = await getResolvedShopProfile(prisma, { company }).catch(() => ({}));
  const shopName = resolvedShopProfile.shopName || storeSettings?.storeName || waSetting?.busyShopName || syncSetting?.shopName || company?.name || '';
  const shopPhone = resolvedShopProfile.shopPhone || waSetting?.busyShopPhone || storeSettings?.phone || syncSetting?.shopPhone || company?.phone || '';
  const shopAltPhone = resolvedShopProfile.shopAltPhone || '';
  const shopAddress = [resolvedShopProfile.shopAddress || storeSettings?.address || syncSetting?.shopAddress || company?.address || '', resolvedShopProfile.shopCity, resolvedShopProfile.shopState, resolvedShopProfile.shopPincode].filter(Boolean).join(', ');
  const shopGstin = resolvedShopProfile.shopGstin || company?.gstin || syncSetting?.shopGstin || '';
  const upiId = waSetting?.busyUpiId || storeSettings?.upiId || syncSetting?.upiId || '';
  const shopLicences = (resolvedShopProfile.reportHeaderShowLicences !== false)
    ? extractActiveLicences(resolvedShopProfile)
    : [];

  const actualAccountCode = primaryAccount?.masterCode || initialAccCode || (accounts[0]?.masterCode || '');

  const isPrimaryCash = primaryAccount?.masterCode === '1' || (primaryAccount?.parentGrp || '').toLowerCase().includes('cash');

  // Farmer / Customer metadata
  let customerName = (!isPrimaryCash && primaryAccount?.name) || '';
  let address = (!isPrimaryCash && primaryAccount?.address && !isShopAddress(primaryAccount.address)) ? primaryAccount.address : '';
  let village = '';
  if (address) {
    const parts = address.split(',').map(s => s.trim());
    village = parts[0] || '';
  } else if (customerName) {
    village = extractVillageFromName(customerName) || '';
  }

  // 3. Resolve Financial Year (Strictly Current Active FY by default)
  const allFys = await prisma.financialYear.findMany({
    where: primaryAccount?.companyId ? { companyId: primaryAccount.companyId } : {},
    orderBy: { startDate: 'asc' }
  });
  const latestFy = allFys.length > 0 ? allFys[allFys.length - 1] : null;

  const targetFyId = (options?.financialYearId && options.financialYearId !== 'ALL')
    ? options.financialYearId
    : (latestFy?.id || null);
  const activeFy = targetFyId ? (allFys.find(f => f.id === targetFyId) || latestFy) : null;

  // 4. Query vouchers strictly for the target Financial Year & active account
  const orConditions = [];
  if (actualAccountCode) {
    orConditions.push({ accountCode: actualAccountCode });
    orConditions.push({ accountCode2: actualAccountCode });
  } else if (clean) {
    orConditions.push({ mobileNo: clean });
    orConditions.push({ mobileNo: `91${clean}` });
    orConditions.push({ mobileNo: `+91${clean}` });
    orConditions.push({ mobileNo: { endsWith: clean } });
  }

  const voucherWhere = {};
  if (orConditions.length > 0) {
    voucherWhere.OR = orConditions;
  }
  if (activeFy) {
    voucherWhere.financialYearId = activeFy.id;
  }

  const vouchers = await prisma.voucher.findMany({
    where: voucherWhere,
    include: {
      items: true,
      billSundries: true,
      posSettlement: true
    },
    orderBy: {
      date: 'asc' // Chronological order for authentic ledger running balance calculation
    }
  });

  // De-duplicate vouchers by ID
  const seenIds = new Set();
  const uniqueVouchers = vouchers.filter(v => {
    if (seenIds.has(v.id)) return false;
    seenIds.add(v.id);
    return true;
  });

  // If no customerName found from Account, try voucher partyName
  if (!customerName && uniqueVouchers.length > 0) {
    customerName = uniqueVouchers.find(v => v.partyName)?.partyName || 'सन्माननीय शेतकरी बांधव';
  }
  if (!customerName) {
    customerName = 'सन्माननीय शेतकरी बांधव';
  }

  // Address fallback to voucher address if account address is missing or blank
  if (!address && uniqueVouchers.length > 0) {
    const vWithAddr = uniqueVouchers.find(v => v.address && !isShopAddress(v.address));
    if (vWithAddr) {
      address = vWithAddr.address;
      village = address.split(',')[0].trim();
    }
  }
  if (!village && customerName) {
    village = extractVillageFromName(customerName) || '';
  }

  // 5. Opening balance & ledger running balance matching Busy ERP /party-ledger
  const initialOpeningBal = primaryAccount ? Number(primaryAccount.openingBal || 0) : 0;
  const baselineOpeningBal = initialOpeningBal;

  let runningBalance = baselineOpeningBal;
  let totalDebit = 0;
  let totalCredit = 0;

  // 6. Pre-resolve Item Names from Item Database
  const allItemCodes = [...new Set(
    uniqueVouchers.flatMap(v => (v.items || []).map(i => i.itemCode)).filter(Boolean)
  )];

  const itemMap = new Map();
  if (allItemCodes.length > 0) {
    try {
      const itemsInDb = await prisma.item.findMany({
        where: { itemCode: { in: allItemCodes } },
        select: { itemCode: true, name: true }
      });
      itemsInDb.forEach(it => {
        if (it.itemCode && it.name) {
          itemMap.set(String(it.itemCode).trim(), it.name.trim());
        }
      });
    } catch (itemErr) {
      console.error('[PassbookService] Error resolving item names:', itemErr.message);
    }
  }

  // 7. Calculate ledger running balance and format each voucher
  const formattedVouchers = uniqueVouchers.map(v => {
    const typeUpper = (v.type || '').toUpperCase();
    const amt = Number(v.totalAmt || 0);

    let isPartyDebit = (v.accountCode === actualAccountCode);
    let isPartyCredit = (v.accountCode2 === actualAccountCode);

    // Fallback if matched purely by phone
    if (!isPartyDebit && !isPartyCredit) {
      if (typeUpper.includes('SALE') || typeUpper.includes('INVOICE') || typeUpper.includes('DEBIT')) {
        isPartyDebit = true;
      } else {
        isPartyCredit = true;
      }
    }

    let debit = 0;
    let credit = 0;

    if (isPartyDebit) {
      debit = amt;
      totalDebit += debit;
      runningBalance += debit;
    } else if (isPartyCredit) {
      credit = amt;
      totalCredit += credit;
      runningBalance -= credit;
    }

    // POS settlement handling (reduces due balance at point of sale)
    let posPaid = 0;
    const paymentModes = [];
    if (v.posSettlement) {
      const cash = Number(v.posSettlement.cashAmt) || 0;
      const cheque = Number(v.posSettlement.chequeAmt) || 0;
      const cc1 = Number(v.posSettlement.ccAmt1) || 0;
      const cc2 = Number(v.posSettlement.ccAmt2) || 0;
      const cc3 = Number(v.posSettlement.ccAmt3) || 0;
      const digital = cc1 + cc2 + cc3;
      posPaid = cash + cheque + digital;

      if (posPaid > 0) {
        if (isPartyDebit) {
          totalCredit += posPaid;
          runningBalance -= posPaid;
        } else if (isPartyCredit) {
          totalDebit += posPaid;
          runningBalance += posPaid;
        }
      }

      if (cash > 0) paymentModes.push({ mode: 'CASH', labelMr: 'रोख (Cash)', labelEn: 'Cash', amount: cash });
      if (cheque > 0) paymentModes.push({ mode: 'CHEQUE', labelMr: 'धनादेश (Cheque)', labelEn: 'Cheque', amount: cheque });
      if (digital > 0) paymentModes.push({ mode: 'DIGITAL', labelMr: 'UPI / कार्ड', labelEn: 'UPI / Card', amount: digital });
    } else if (v.settledAmt && Number(v.settledAmt) > 0) {
      const settled = Math.min(amt, Number(v.settledAmt));
      if (settled > 0) {
        posPaid = settled;
        if (isPartyDebit) {
          totalCredit += posPaid;
          runningBalance -= posPaid;
        } else if (isPartyCredit) {
          totalDebit += posPaid;
          runningBalance += posPaid;
        }
        paymentModes.push({ mode: 'CASH', labelMr: 'रोख (Cash)', labelEn: 'Cash', amount: settled });
      }
    }

    const rowRunningBal = Math.round(runningBalance * 100) / 100;

    let displayType = 'INVOICE';
    let labelMarathi = 'खरेदी बिल';
    let labelEnglish = 'Sales Bill';

    if (typeUpper.includes('RECEIPT')) {
      displayType = 'RECEIPT';
      labelMarathi = 'जमा पावती (Receipt)';
      labelEnglish = 'Payment Receipt';
    } else if (typeUpper.includes('RETURN')) {
      displayType = 'SALE_RETURN';
      labelMarathi = 'विक्री परत (Return)';
      labelEnglish = 'Sale Return';
    } else if (typeUpper.includes('PAYMENT')) {
      displayType = 'PAYMENT';
      labelMarathi = 'पेमेंट पावती';
      labelEnglish = 'Payment Out';
    }

    const rawItems = v.items || [];
    const sumBasic = rawItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const voucherTotal = amt;
    const gstRatio = (sumBasic > 0 && voucherTotal > 0 && Math.abs(voucherTotal - sumBasic) > 0.5)
      ? (voucherTotal / sumBasic)
      : 1;

    const settledAmt = Math.round(Math.max(Number(v.settledAmt) || 0, posPaid) * 100) / 100;
    const pendingAmt = Math.max(0, Math.round((voucherTotal - settledAmt) * 100) / 100);

    let settlementStatus = 'UNPAID';
    let settlementLabelMr = 'उधारी / बाकी (Due)';
    let settlementLabelEn = 'Unpaid / Due';
    let settlementBadgeColor = '#dc2626';
    let settlementBadgeBg = '#fef2f2';

    if (displayType === 'RECEIPT') {
      settlementStatus = 'RECEIVED';
      settlementLabelMr = 'जमा रक्कम (Received)';
      settlementLabelEn = 'Payment Received';
      settlementBadgeColor = '#059669';
      settlementBadgeBg = '#ecfdf5';
    } else if (displayType === 'SALE_RETURN') {
      settlementStatus = 'CREDITED';
      settlementLabelMr = 'नावे जमा (Adjusted)';
      settlementLabelEn = 'Return Adjusted';
      settlementBadgeColor = '#0284c7';
      settlementBadgeBg = '#f0f9ff';
    } else if (displayType === 'PAYMENT') {
      settlementStatus = 'PAID_OUT';
      settlementLabelMr = 'दिलेली रक्कम (Paid Out)';
      settlementLabelEn = 'Paid Out';
      settlementBadgeColor = '#64748b';
      settlementBadgeBg = '#f1f5f9';
    } else {
      if (voucherTotal > 0 && pendingAmt <= 0.5) {
        settlementStatus = 'PAID';
        settlementLabelMr = 'पूर्ण भरणा (Fully Paid)';
        settlementLabelEn = 'Fully Paid';
        settlementBadgeColor = '#059669';
        settlementBadgeBg = '#ecfdf5';
      } else if (settledAmt > 0.5) {
        settlementStatus = 'PARTIAL';
        settlementLabelMr = 'अंशतः भरणा (Partially Paid)';
        settlementLabelEn = 'Partially Paid';
        settlementBadgeColor = '#d97706';
        settlementBadgeBg = '#fffbeb';
      } else {
        settlementStatus = 'UNPAID';
        settlementLabelMr = 'उधारी / बाकी (Due)';
        settlementLabelEn = 'Unpaid / Due';
        settlementBadgeColor = '#dc2626';
        settlementBadgeBg = '#fef2f2';
      }
    }

    const paidPercentage = voucherTotal > 0
      ? Math.min(100, Math.max(0, Math.round((settledAmt / voucherTotal) * 100)))
      : (settlementStatus === 'RECEIVED' ? 100 : 0);

    return {
      id: v.id,
      vchCode: v.vchCode,
      vchNo: v.vchNo || `VCH-${v.id}`,
      date: v.date ? v.date.toISOString().slice(0, 10) : '',
      formattedDate: v.date ? new Date(v.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '',
      type: displayType,
      labelMarathi,
      labelEnglish,
      debit,
      credit,
      runningBalance: rowRunningBal,
      totalAmount: voucherTotal,
      settledAmount: settledAmt,
      pendingAmount: pendingAmt,
      shortNarration: v.shortNarration || null,
      longNarration: v.longNarration || null,
      narration: v.shortNarration || v.longNarration || null,
      instType: v.instType || null,
      instNo: v.instNo || null,
      settlement: {
        status: settlementStatus,
        isPaid: settlementStatus === 'PAID' || settlementStatus === 'RECEIVED',
        isPartial: settlementStatus === 'PARTIAL',
        isUnpaid: settlementStatus === 'UNPAID',
        labelMr: settlementLabelMr,
        labelEn: settlementLabelEn,
        badgeColor: settlementBadgeColor,
        badgeBg: settlementBadgeBg,
        paidAmount: settledAmt,
        pendingAmount: pendingAmt,
        paidPercentage: paidPercentage,
        modes: paymentModes
      },
      itemCount: rawItems.length,
      items: rawItems.map(i => {
        const rawCode = String(i.itemCode || '').trim();
        const resolvedName = itemMap.get(rawCode) || rawCode || 'Item';
        const basicAmt = Number(i.amount) || 0;
        const amountIncGst = Math.round(basicAmt * gstRatio * 100) / 100;
        const qty = Number(i.qty) || 1;
        const rateIncGst = qty > 0 ? Math.round((amountIncGst / qty) * 100) / 100 : amountIncGst;

        return {
          id: i.id,
          itemCode: rawCode,
          itemName: resolvedName,
          qty: i.qty,
          amount: amountIncGst,
          basicAmount: basicAmt,
          rate: rateIncGst,
          isGstIncluded: gstRatio !== 1,
          batchNumber: i.batchNumber
        };
      }),
      billSundries: (v.billSundries || []).map(s => ({
        id: s.id,
        sundryCode: s.sundryCode,
        name: s.name,
        rate: s.rate || 0,
        amount: Math.round((Number(s.amount) || 0) * 100) / 100
      })),
      billSundrySummary: {
        itemsSubtotal: Math.round(sumBasic * 100) / 100,
        sundryTotal: Math.round(((v.billSundries && v.billSundries.length > 0)
          ? v.billSundries.reduce((sum, b) => sum + (Number(b.amount) || 0), 0)
          : (voucherTotal - sumBasic)) * 100) / 100,
        hasSundry: (v.billSundries && v.billSundries.length > 0) || Math.abs(voucherTotal - sumBasic) > 0.05
      }
    };
  });

  const closingBalance = Math.round(runningBalance * 100) / 100;
  const netOutstanding = Math.max(0, closingBalance);
  const advanceBalance = closingBalance < 0 ? Math.abs(closingBalance) : 0;

  // 8. Fetch Loyalty Information
  let loyaltyPoints = 0;
  let loyaltyTier = 'Silver';
  if (primaryAccount) {
    const loyalty = await prisma.customerLoyalty.findUnique({
      where: { accountCode: primaryAccount.masterCode },
      include: { tier: true }
    });
    if (loyalty) {
      loyaltyPoints = loyalty.totalPoints || 0;
      loyaltyTier = loyalty.tier?.name || 'Silver';
    }
  }

  // 9. UPI Intent URLs
  const upiFullDueLink = generateUpiPayLink(upiId, shopName, netOutstanding);
  const upiCustomLink = generateUpiPayLink(upiId, shopName, 0);

  // Return formatted vouchers in reverse-chronological order for default display (most recent first)
  const displayVouchers = [...formattedVouchers].reverse();

  const accountsList = accounts.map(a => ({
    accountCode: a.masterCode,
    name: a.name,
    address: a.address || '',
    phone: a.mobileNo || '',
    openingBal: Number(a.openingBal || 0),
    isSelected: a.masterCode === actualAccountCode
  }));

  const warranties = [];

  return {
    customer: {
      phone: clean,
      name: customerName,
      village: village || extractVillageFromName(customerName) || '',
      address: address || '',
      accountCode: actualAccountCode
    },
    accounts: accountsList,
    financialYear: activeFy ? {
      id: activeFy.id,
      label: activeFy.folderName || 'FY 2026-27',
      startDate: activeFy.startDate ? activeFy.startDate.toISOString().slice(0, 10) : '2026-04-01',
      endDate: activeFy.endDate ? activeFy.endDate.toISOString().slice(0, 10) : '2027-03-31'
    } : null,
    financialYears: allFys.map(f => ({
      id: f.id,
      label: f.folderName || 'FY',
      startDate: f.startDate ? f.startDate.toISOString().slice(0, 10) : '',
      endDate: f.endDate ? f.endDate.toISOString().slice(0, 10) : '',
      isCurrent: f.id === latestFy?.id
    })),
    openingEntry: {
      id: 'opening-bal',
      date: activeFy?.startDate ? activeFy.startDate.toISOString().slice(0, 10) : '2026-04-01',
      formattedDate: activeFy?.startDate ? new Date(activeFy.startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '01 Apr 2026',
      vchNo: '—',
      type: 'OPENING_BALANCE',
      labelMarathi: 'आरंभीची बाकी (Opening Balance)',
      labelEnglish: 'Opening Balance',
      debit: baselineOpeningBal > 0 ? baselineOpeningBal : 0,
      credit: baselineOpeningBal < 0 ? Math.abs(baselineOpeningBal) : 0,
      runningBalance: baselineOpeningBal,
      totalAmount: Math.abs(baselineOpeningBal)
    },
    financials: {
      openingBal: baselineOpeningBal,
      totalDebit: Math.round(totalDebit * 100) / 100,
      totalCredit: Math.round(totalCredit * 100) / 100,
      closingBalance,
      outstandingBalance: netOutstanding,
      advanceBalance,
      isPaidInFull: netOutstanding <= 0,
      loyaltyPoints,
      loyaltyRupeeValue: Math.floor(loyaltyPoints * 0.5), // 1 pt = ₹0.50
      loyaltyTier,
      totalVouchers: formattedVouchers.length,
      paidVouchersCount: formattedVouchers.filter(v => v.settlement?.status === 'PAID' || v.settlement?.status === 'RECEIVED').length,
      partialVouchersCount: formattedVouchers.filter(v => v.settlement?.status === 'PARTIAL').length,
      unpaidVouchersCount: formattedVouchers.filter(v => v.settlement?.status === 'UNPAID').length
    },
    upi: {
      upiId,
      shopName,
      fullDuePayLink: upiFullDueLink,
      customPayLink: upiCustomLink
    },
    shop: {
      name: shopName,
      phone: shopPhone,
      altPhone: shopAltPhone,
      proprietor: resolvedShopProfile.shopProprietorName || '',
      address: shopAddress,
      gstin: shopGstin,
      email: resolvedShopProfile.shopEmail || '',
      website: resolvedShopProfile.shopWebsite || '',
      tagline: resolvedShopProfile.reportHeaderTagline || '',
      shopHours: resolvedShopProfile.shopHours || '',
      weeklyOff: resolvedShopProfile.shopWeeklyOff || '',
      mapUrl: resolvedShopProfile.shopMapUrl || '',
      licences: shopLicences,
      industryType: company?.industryType || 'AGRI',
      logoUrl: resolvedShopProfile.shopLogoUrl || waSetting?.busyImageLogoUrl || '/shop-logo.png',
      companyCode: company?.companyCode || 'COMP0001',
      enableSa505Audit: false,
      passbookBaseUrl: (waSetting?.busyPassbookBaseUrl && !waSetting.busyPassbookBaseUrl.includes('localhost') && !waSetting.busyPassbookBaseUrl.includes('127.0.0.1'))
        ? waSetting.busyPassbookBaseUrl.trim().replace(/\/+$/, '')
        : 'https://passbook.busysync.in'
    },
    enableSa505Audit: false,
    settings: {
      ...(storeSettings?.passbookDisplay || {}),
      isOpen: storeSettings?.isOpen !== false,
      minOrderAmount: Number(storeSettings?.minOrderAmount) || 0,
      deliveryFee: Number(storeSettings?.deliveryFee) || 0,
      freeDeliveryAbove: Number(storeSettings?.freeDeliveryAbove) || 0,
      allowWhatsAppCheckout: storeSettings?.allowWhatsAppCheckout !== false,
      showGuidesTab: false,
      enableSa505Audit: false
    },
    warranties,
    vouchers: displayVouchers
  };
}

module.exports = {
  generatePassbookToken,
  verifyPassbookToken,
  normalizePhone,
  generateUpiPayLink,
  getCustomerPassbookData
};

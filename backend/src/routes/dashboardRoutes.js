const { resolveCompanyAndFy } = require('../utils/companyHelper');
const express = require('express');
const { PrismaClient } = require('@prisma/client');
const { AsyncLocalStorage } = require('async_hooks');
const { generatePartyLedgerPdf, generateItemLedgerPdf, generateGovernmentReportPdf } = require('../services/pdfService');
const pdfService = require('../services/pdfService');
const whatsappService = require('../services/whatsappService');
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { calculateCashAndBankBalances } = require('../utils/cashHelper');
const { getSchedules, saveSchedule, deleteSchedule, deleteAllSchedules } = require('../utils/reportScheduleHelper');
const router = express.Router();
const executiveDashboardController = require('../controllers/executiveDashboardController');
const multer = require('multer');
const path = require('path');
const xlsx = require('xlsx');
const os = require('os');
const child_process = require('child_process');

// Configure multer for uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '../../uploads'));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.xlsx', '.xls', '.csv', '.json', '.sql', '.bds', '.mdb']);

const upload = multer({
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB max file size
  fileFilter: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTENSIONS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${ext} is not permitted for security reasons.`));
    }
  }
});

const asyncLocalStorage = new AsyncLocalStorage();

const serverLogBuffer = [];
global.serverLogBuffer = serverLogBuffer;
const MAX_TERMINAL_LOGS = 400;

function pushTerminalLog(level, args) {
  const time = new Date().toLocaleTimeString('en-IN', { hour12: false });
  const msg = args.map(a => {
    if (typeof a === 'object' && a !== null) {
      try { return JSON.stringify(a); } catch  { return String(a); }
    }
    return String(a);
  }).join(' ');
  const line = `[${time}] [${level}] ${msg}`;
  serverLogBuffer.push(line);
  if (serverLogBuffer.length > MAX_TERMINAL_LOGS) {
    serverLogBuffer.shift();
  }
}

const origLog = console.log;
const origErr = console.error;
const origWarn = console.warn;

console.log = function(...args) {
  origLog.apply(console, args);
  pushTerminalLog('INFO', args);
};
console.error = function(...args) {
  origErr.apply(console, args);
  pushTerminalLog('ERROR', args);
};
console.warn = function(...args) {
  origWarn.apply(console, args);
  pushTerminalLog('WARN', args);
};

console.log("[System] Log interceptor mounted successfully. Ready for incoming traffic.");

// Middleware to resolve active company and FY context for all queries
router.use(async (req, res, next) => {
  try {
    req.resolved = await resolveCompanyAndFy(basePrisma, req.query);
  } catch  {
    req.resolved = { companyId: null, financialYearId: null, companyFyIds: [], accountWhere: {}, itemWhere: {}, batchWhere: {}, voucherWhere: {} };
  }
  next();
});



const sanitizeId = (id) => String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');

function getRawFyWhere(req) {
  const resolved = req.resolved || {};
  const fyId = (req.query && (req.query.financialYearId || req.query.fyId)) || resolved.financialYearId;
  
  if (fyId && fyId !== 'all' && fyId !== 'ALL') {
    const cleanFyId = sanitizeId(fyId);
    return cleanFyId ? `v.financialYearId = '${cleanFyId}'` : '1=1';
  }
  
  if (resolved.companyFyIds && resolved.companyFyIds.length > 0) {
    const listStr = resolved.companyFyIds.map(id => `'${sanitizeId(id)}'`).filter(Boolean).join(',');
    return listStr ? `v.financialYearId IN (${listStr})` : '1=1';
  }
  
  if (resolved.companyId) {
    const cleanCompanyId = sanitizeId(resolved.companyId);
    return cleanCompanyId ? `v.financialYearId IN (SELECT id FROM FinancialYear WHERE companyId = '${cleanCompanyId}')` : '1=1';
  }

  return '1=1';
}

function parseDateRangeFilter(reqQuery, resolved = null) {
  const { duration, startDate, endDate } = reqQuery || {};
  const filter = {};
  const now = new Date();
  
  if (duration === 'TODAY') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (duration === 'YESTERDAY') {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const start = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 0, 0, 0, 0);
    const end = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (duration === 'LAST_7_DAYS') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (duration === 'LAST_30_DAYS') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (duration === 'CUSTOM' && (startDate || endDate)) {
    const dateRange = {};
    if (startDate && typeof startDate === 'string' && startDate.trim()) {
      const sDate = new Date(`${startDate.trim()}T00:00:00.000Z`);
      if (!isNaN(sDate.getTime())) {
        dateRange.gte = sDate;
      }
    }
    if (endDate && typeof endDate === 'string' && endDate.trim()) {
      const eDate = new Date(`${endDate.trim()}T23:59:59.999Z`);
      if (!isNaN(eDate.getTime())) {
        dateRange.lte = eDate;
      }
    }
    if (Object.keys(dateRange).length > 0) {
      filter.date = dateRange;
    }
  }

  const fyId = (reqQuery && (reqQuery.financialYearId || reqQuery.fyId)) || (resolved && resolved.financialYearId);
  const compId = (resolved && resolved.companyId) || (reqQuery && (reqQuery.companyId || reqQuery.companyCode));
  const compFyIds = (resolved && resolved.companyFyIds) || [];

  if (fyId && fyId !== 'all' && fyId !== 'ALL') {
    filter.financialYearId = fyId;
  } else if (compFyIds.length > 0) {
    filter.financialYearId = { in: compFyIds };
  } else if (compId) {
    filter.financialYear = { companyId: compId };
  }

  return filter;
}

const basePrisma = new PrismaClient();
const prisma = basePrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const fyId = asyncLocalStorage.getStore();
        if (fyId && ['Voucher', 'VoucherItem', 'Batch'].includes(model)) {
          if (operation === 'findUnique' || operation === 'findUniqueOrThrow') {
            // Cannot easily modify unique queries with non-unique where clauses in Prisma, 
            // but dashboards don't typically findUnique on these models.
          } else {
            args.where = { ...args.where, financialYearId: fyId };
          }
        }
        return query(args);
      }
    }
  }
});

// Middleware to sanitize arrays in query parameters
router.use((req, res, next) => {
  const newQuery = { ...req.query };
  for (const key in newQuery) {
    if (Array.isArray(newQuery[key])) {
      newQuery[key] = newQuery[key][0];
    }
  }
  Object.defineProperty(req, 'query', { value: newQuery, writable: true });
  next();
});

// Middleware to set financialYear context using ALS
router.use((req, res, next) => {
  const fyId = req.query.fyId;
  if (fyId && fyId !== 'all') {
    asyncLocalStorage.run(fyId, () => {
      next();
    });
  } else {
    next();
  }
});

// ─── System-Wide Party Info Resolver ────────────────────────────────────────
function resolveParty(vch, accountMap) {
  const isInvalidParty = (acc) => {
    if (!acc) return true;
    const n = (acc.name || '').toLowerCase().trim();
    const g = (acc.group || '').toLowerCase().trim();
    const p = (acc.parentGrp || '').toString().trim();
    if (p === '2303' || g.includes('duties & taxes') || g.includes('duties and taxes') || g.includes('sales account') || g.includes('purchase account')) return true;
    return (
      n.includes('sgst') ||
      n.includes('cgst') ||
      n.includes('igst') ||
      n.includes('gst output') ||
      n.includes('gst input') ||
      n.includes('sales tax') ||
      n.includes('rounded off') ||
      n.includes('round off') ||
      n.includes('freight') ||
      n.includes('frieght') ||
      n.includes('discount') ||
      n.includes('packing charge') ||
      n.includes('insurance charge') ||
      n.startsWith('sales ') ||
      n === 'sales' ||
      n.startsWith('purchase ') ||
      n === 'purchase'
    );
  };

  // For PURCHASE, PURCHASE_RETURN, and SALES_RETURN, the Party account is the Credit side (accountCode2)
  const isCreditParty = vch.type === 'PURCHASE' || vch.type === 'PURCHASE_RETURN' || vch.type === 'SALES_RETURN';
  const primaryCode = isCreditParty ? vch.accountCode2 : vch.accountCode;
  const secondaryCode = isCreditParty ? vch.accountCode : vch.accountCode2;

  let partyAcc = null;
  if (primaryCode && accountMap.has(primaryCode) && !isInvalidParty(accountMap.get(primaryCode))) {
    partyAcc = accountMap.get(primaryCode);
  } else if (secondaryCode && accountMap.has(secondaryCode) && !isInvalidParty(accountMap.get(secondaryCode))) {
    partyAcc = accountMap.get(secondaryCode);
  } else if (primaryCode && accountMap.has(primaryCode)) {
    partyAcc = accountMap.get(primaryCode);
  } else if (secondaryCode && accountMap.has(secondaryCode)) {
    partyAcc = accountMap.get(secondaryCode);
  }

  let rawName = (vch.partyName && vch.partyName.trim()) || '';
  if (rawName) {
    const rLower = rawName.toLowerCase();
    if (
      rLower.includes('sgst') || 
      rLower.includes('cgst') || 
      rLower.includes('igst') || 
      rLower.includes('gst output') || 
      rLower.includes('sales tax') || 
      rLower.includes('sales account') || 
      rLower.includes('purchase account') ||
      rLower.includes('freight') ||
      rLower.includes('frieght') ||
      rLower.includes('round off') ||
      rLower.includes('discount')
    ) {
      rawName = '';
    }
  }

  let name = '';
  if (rawName && rawName.toLowerCase() !== 'cash' && rawName.toLowerCase() !== 'cash sales' && rawName.toLowerCase() !== 'cash purchase') {
    name = rawName;
  } else if (partyAcc && !isInvalidParty(partyAcc) && partyAcc.name && partyAcc.name.toLowerCase() !== 'cash' && partyAcc.name.toLowerCase() !== 'cash sales' && partyAcc.name.toLowerCase() !== 'cash purchase') {
    name = partyAcc.name;
  } else {
    const isPurchase = vch.type === 'PURCHASE' || vch.type === 'PURCHASE_RETURN';
    const defaultFallback = isPurchase ? 'Cash Purchase' : 'Cash Sales';
    name = rawName || (partyAcc && !isInvalidParty(partyAcc) ? partyAcc.name : '') || defaultFallback;
  }

  const mobile  = (vch.mobileNo && vch.mobileNo.trim()) || (partyAcc?.mobileNo && partyAcc.mobileNo.trim()) || '';
  const address = (vch.address  && vch.address.trim())  || (partyAcc?.address  && partyAcc.address.trim())  || '';
  const parentGrp = partyAcc?.parentGrp || partyAcc?.group || (name.toLowerCase().includes('cash') ? 'Cash-in-hand' : 'General Account');
  return { name, mobileNo: mobile, address, accountCode: partyAcc?.masterCode || vch.accountCode || vch.accountCode2 || null, parentGrp };
}

// ─── Purchase Analytics Dashboard ───────────────────────────────────────────
const purchaseDashboardController = require('../controllers/purchaseDashboardController');
router.get('/purchase', purchaseDashboardController.getPurchaseDashboard);

// ─── Financial Years Endpoint ────────────────────────────────────────────────
router.get('/financial-years', async (req, res) => {
  try {
    const targetCompanyId = req.resolved ? req.resolved.companyId : (req.query.companyId || null);
    const where = targetCompanyId ? { companyId: targetCompanyId } : {};
    const fys = await prisma.financialYear.findMany({ 
      where,
      include: {
        _count: {
          select: { vouchers: true }
        }
      },
      orderBy: { folderName: 'desc' } 
    });
    const formatted = fys.map(fy => ({
      id: fy.id,
      folderName: fy.folderName,
      startDate: fy.startDate,
      endDate: fy.endDate,
      voucherCount: fy._count?.vouchers || 0
    }));
    res.json(formatted);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── Global Search Endpoint ──────────────────────────────────────────────────
// High-performance Search Cache (LRU with 45s TTL)
const globalSearchCache = new Map();
const MAX_SEARCH_CACHE_SIZE = 200;
const SEARCH_CACHE_TTL = 45 * 1000;

router.get('/search', async (req, res) => {
  try {
    const { q } = req.query;
    const companyId = req.query.companyId || req.resolved?.companyId;
    if (!q || q.trim().length < 2) return res.json({ customers: [], items: [], vouchers: [] });

    const query = q.trim();
    const queryDigits = query.replace(/\D/g, '');
    const hasDigits = queryDigits.length >= 4;

    const fyIdParam = req.query.financialYearId || req.query.fyId || 'all';
    const cacheKey = `${companyId || 'all'}_${fyIdParam}_${query.toLowerCase()}`;
    const cachedEntry = globalSearchCache.get(cacheKey);
    if (cachedEntry && (Date.now() - cachedEntry.time < SEARCH_CACHE_TTL)) {
      return res.json(cachedEntry.payload);
    }

    const accountFilter = companyId ? { companyId } : {};
    const itemFilter    = companyId ? { companyId } : {};
    const voucherFilter = companyId ? { financialYear: { companyId } } : {};

    const mobileOrConditions = [{ mobileNo: { contains: query } }];
    if (hasDigits && queryDigits !== query) {
      mobileOrConditions.push({ mobileNo: { contains: queryDigits } });
    }

    // 1. Search Account Master (name + mobile)
    const [nameMatches, mobileMatches, voucherPartyMatches, voucherMobileMatches] = await Promise.all([
      prisma.account.findMany({
        where: { ...accountFilter, name: { contains: query } },
        take: 15
      }),
      prisma.account.findMany({
        where: { ...accountFilter, OR: mobileOrConditions },
        take: 10
      }),
      prisma.voucher.findMany({
        where: {
          ...voucherFilter,
          partyName: { contains: query }
        },
        orderBy: { date: 'desc' },
        take: 20,
        select: {
          id: true,
          accountCode: true,
          accountCode2: true,
          partyName: true,
          mobileNo: true,
          address: true,
          totalAmt: true,
          date: true,
          vchNo: true,
          type: true
        }
      }),
      prisma.voucher.findMany({
        where: {
          ...voucherFilter,
          OR: mobileOrConditions
        },
        orderBy: { date: 'desc' },
        take: 20,
        select: {
          id: true,
          accountCode: true,
          accountCode2: true,
          partyName: true,
          mobileNo: true,
          address: true,
          totalAmt: true,
          date: true,
          vchNo: true,
          type: true
        }
      })
    ]);

    // Merge and de-duplicate by masterCode
    const seen = new Set();
    const customers = [];
    const uniqueAccounts = [];
    for (const a of [...nameMatches, ...mobileMatches]) {
      if (!seen.has(a.masterCode)) {
        seen.add(a.masterCode);
        uniqueAccounts.push(a);
      }
    }

    const accountCodes = uniqueAccounts.map(a => a.masterCode);

    // Resolve active financial year
    const rawFy = req.query.financialYearId || req.query.fyId || req.resolved?.financialYearId;
    let fyFilter = {};
    if (rawFy && rawFy !== 'all' && rawFy !== 'ALL') {
      fyFilter = { financialYearId: rawFy };
    } else {
      const activeFy = await prisma.financialYear.findFirst({ orderBy: { folderName: 'desc' } });
      fyFilter = activeFy?.id ? { financialYearId: activeFy.id } : {};
    }

    // Fetch total sales, last transaction date, and active FY vouchers with POS settlement
    const accountNames = uniqueAccounts.map(a => a.name).filter(Boolean);
    const accountMobiles = uniqueAccounts.map(a => (a.mobileNo || '').replace(/\D/g, '')).filter(m => m.length >= 10);

    const orConditionsForSummary = [
      { accountCode: { in: accountCodes } },
      { accountCode2: { in: accountCodes } }
    ];
    if (accountNames.length > 0) {
      orConditionsForSummary.push({ partyName: { in: accountNames } });
    }
    if (accountMobiles.length > 0) {
      orConditionsForSummary.push({ mobileNo: { in: accountMobiles } });
    }

    const [salesSummary, lastTxns, allVouchers] = await Promise.all([
      accountCodes.length > 0 ? prisma.voucher.findMany({
        where: {
          ...voucherFilter,
          type: 'SALES',
          OR: orConditionsForSummary
        },
        select: { accountCode: true, accountCode2: true, partyName: true, mobileNo: true, totalAmt: true, date: true, vchNo: true, type: true }
      }) : [],
      accountCodes.length > 0 ? prisma.voucher.findMany({
        where: {
          ...voucherFilter,
          OR: orConditionsForSummary
        },
        orderBy: { date: 'desc' },
        take: 100,
        select: { accountCode: true, accountCode2: true, partyName: true, mobileNo: true, date: true, vchNo: true, type: true }
      }) : [],
      accountCodes.length > 0 ? prisma.voucher.findMany({
        where: {
          ...voucherFilter,
          ...fyFilter,
          OR: orConditionsForSummary
        },
        include: { posSettlement: true }
      }) : []
    ]);

    const matchesAccount = (v, a) => {
      if (v.accountCode === a.masterCode || v.accountCode2 === a.masterCode) return true;
      if (a.name && v.partyName && v.partyName.trim().toLowerCase() === a.name.trim().toLowerCase()) return true;
      if (a.mobileNo && v.mobileNo) {
        const aMob = a.mobileNo.replace(/\D/g, '');
        const vMob = v.mobileNo.replace(/\D/g, '');
        if (aMob.length >= 10 && (aMob.includes(vMob) || vMob.includes(aMob))) return true;
      }
      return false;
    };

    const salesMap = new Map();
    const lastTxnMap = new Map();
    const lastVchMap = new Map();
    const lastTypeMap = new Map();

    for (const a of uniqueAccounts) {
      let totalSales = 0;
      for (const s of salesSummary) {
        if (matchesAccount(s, a)) {
          totalSales += (s.totalAmt || 0);
        }
      }
      salesMap.set(a.masterCode, totalSales);

      for (const t of lastTxns) {
        if (matchesAccount(t, a)) {
          const cur = lastTxnMap.get(a.masterCode);
          if (!cur || new Date(t.date) > new Date(cur)) {
            lastTxnMap.set(a.masterCode, t.date);
            lastVchMap.set(a.masterCode, t.vchNo);
            lastTypeMap.set(a.masterCode, t.type);
          }
        }
      }
    }

    const balMap = new Map(uniqueAccounts.map(a => [a.masterCode, a.openingBal || 0]));

    for (const a of uniqueAccounts) {
      let bal = balMap.get(a.masterCode) || 0;
      for (const v of allVouchers) {
        if (!matchesAccount(v, a)) continue;
        const netAmt = v.totalAmt || 0;
        const isAcc1 = (v.accountCode === a.masterCode);
        const isAcc2 = (v.accountCode2 === a.masterCode);

        if (isAcc1) {
          bal += netAmt;
          if (v.posSettlement) {
            const pos = (v.posSettlement.cashAmt || 0) + (v.posSettlement.chequeAmt || 0) + (v.posSettlement.ccAmt1 || 0) + (v.posSettlement.ccAmt2 || 0) + (v.posSettlement.ccAmt3 || 0);
            bal -= pos;
          }
        } else if (isAcc2) {
          bal -= netAmt;
          if (v.posSettlement) {
            const pos = (v.posSettlement.cashAmt || 0) + (v.posSettlement.chequeAmt || 0) + (v.posSettlement.ccAmt1 || 0) + (v.posSettlement.ccAmt2 || 0) + (v.posSettlement.ccAmt3 || 0);
            bal -= pos;
          }
        } else {
          if (['SALES', 'DEBIT_NOTE'].includes(v.type)) {
            bal += netAmt;
            const pos = v.posSettlement;
            const posCashTotal = pos ? ((pos.cashAmt || 0) + (pos.chequeAmt || 0) + (pos.ccAmt1 || 0) + (pos.ccAmt2 || 0) + (pos.ccAmt3 || 0)) : 0;
            const isCashVch = (v.accountCode === '1' || String(v.accountCode).includes('CASH'));
            const settlementTotal = posCashTotal > 0 ? posCashTotal : (isCashVch ? netAmt : 0);
            bal -= settlementTotal;
          } else if (['SALES_RETURN', 'CREDIT_NOTE', 'RECEIPT'].includes(v.type)) {
            bal -= netAmt;
          }
        }
      }
      balMap.set(a.masterCode, bal);
    }

    for (const a of uniqueAccounts) {
      customers.push({
        accountCode: a.masterCode,
        name: a.name,
        mobileNo: a.mobileNo || '',
        address: a.address || '',
        lastTransaction: lastTxnMap.get(a.masterCode) || null,
        lastVchNo: lastVchMap.get(a.masterCode) || null,
        lastType: lastTypeMap.get(a.masterCode) || null,
        totalSales: salesMap.get(a.masterCode) || 0,
        currentBalance: balMap.get(a.masterCode) || 0,
        isMasterAccount: true
      });
    }

    // 1b. Aggregate Walk-in / POS Billing Customers from Vouchers
    const matchedVouchers = [...voucherPartyMatches, ...voucherMobileMatches];
    const billingCustomerMap = new Map();

    for (const v of matchedVouchers) {
      const pName = (v.partyName || '').trim();
      const pMob = (v.mobileNo || '').trim();
      if (!pName && !pMob) continue;

      // Check if already covered by an Account Master entry
      const isAlreadyInAccounts = uniqueAccounts.some(a => 
        (pName && a.name.toLowerCase() === pName.toLowerCase()) || 
        (pMob && a.mobileNo && a.mobileNo.replace(/[^0-9]/g, '') === pMob.replace(/[^0-9]/g, ''))
      );

      if (isAlreadyInAccounts) continue;

      const groupKey = (pMob ? `mob_${pMob}` : `name_${pName.toLowerCase()}`);
      const rawCode = v.accountCode || v.accountCode2;
      const isCashCode = !rawCode || String(rawCode) === '1' || String(rawCode).toLowerCase().includes('cash');
      const effectiveCode = isCashCode ? `BILL_${v.id}` : String(rawCode);

      if (!billingCustomerMap.has(groupKey)) {
        billingCustomerMap.set(groupKey, {
          accountCode: effectiveCode,
          name: pName || `Customer (${pMob})`,
          mobileNo: pMob,
          address: v.address || '',
          lastTransaction: v.date,
          lastVchNo: v.vchNo,
          lastType: v.type,
          totalSales: v.totalAmt || 0,
          currentBalance: 0,
          isBillingCustomer: true,
          billCount: 1,
          voucherId: v.id
        });
      } else {
        const item = billingCustomerMap.get(groupKey);
        item.totalSales += (v.totalAmt || 0);
        item.billCount += 1;
        if (!item.address && v.address) item.address = v.address;
        if (new Date(v.date) > new Date(item.lastTransaction)) {
          item.lastTransaction = v.date;
          item.lastVchNo = v.vchNo;
          item.lastType = v.type;
          item.voucherId = v.id;
        }
      }
    }

    // Add unique billing customers to the results
    const billingCustomersList = Array.from(billingCustomerMap.values());
    customers.push(...billingCustomersList);

    // 2. Search Item Master
    const rawItems = await prisma.item.findMany({
      where: { ...itemFilter, name: { contains: query } },
      take: 10
    });

    const itemCodes = rawItems.map(i => i.itemCode);
    
    const vchItems = await prisma.voucherItem.findMany({
      where: { itemCode: { in: itemCodes } },
      select: { itemCode: true, qty: true, voucher: { select: { type: true } } }
    });
    
    const stockMap = new Map(rawItems.map(i => [i.itemCode, i.openingStock || 0]));
    
    for (const vi of vchItems) {
      if (!vi.itemCode) continue;
      let stock = stockMap.get(vi.itemCode) || 0;
      const type = vi.voucher.type.toUpperCase();
      
      if (['SALES', 'PURCHASE_RETURN', 'DEBIT_NOTE', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE'].includes(type)) {
        stock -= vi.qty;
      } else if (['PURCHASE', 'SALES_RETURN', 'CREDIT_NOTE', 'MATERIAL_RECEIPT', 'STOCK_JOURNAL_IN'].includes(type)) {
        stock += vi.qty;
      }
      stockMap.set(vi.itemCode, stock);
    }
    
    const items = rawItems.map(i => ({
      ...i,
      currentStock: stockMap.get(i.itemCode) || 0
    }));

    // 3. Search Vouchers by vchNo, partyName, or mobileNo
    const vchOrConditions = [
      { vchNo: { contains: query } },
      { partyName: { contains: query } },
      { mobileNo: { contains: query } }
    ];
    if (hasDigits && queryDigits !== query) {
      vchOrConditions.push({ mobileNo: { contains: queryDigits } });
    }

    const vouchersByQuery = await prisma.voucher.findMany({
      where: {
        ...voucherFilter,
        OR: vchOrConditions
      },
      orderBy: { date: 'desc' },
      take: 12
    });

    // Enrich vouchers with party info (both accountCode and accountCode2)
    const allAccountCodes = [...new Set(vouchersByQuery.flatMap(v => [v.accountCode, v.accountCode2]).filter(Boolean))];
    const vchAccounts = await prisma.account.findMany({ where: { masterCode: { in: allAccountCodes } } });
    const vchAccountMap = new Map(vchAccounts.map(a => [a.masterCode, a]));

    const vouchers = vouchersByQuery.map(v => {
      const party = resolveParty(v, vchAccountMap);
      return {
        id: v.id,
        vchNo: v.vchNo,
        type: v.type,
        date: v.date,
        totalAmt: v.totalAmt,
        partyName: party.name || v.partyName,
        mobileNo: party.mobileNo || v.mobileNo,
        address: party.address || v.address
      };
    });

    const itemsMapped = items.map(item => ({
      ...item,
      displayCode: item.mfgData || item.itemCode
    }));

    const payload = { customers, items: itemsMapped, vouchers };
    if (globalSearchCache.size >= MAX_SEARCH_CACHE_SIZE) {
      const oldestKey = globalSearchCache.keys().next().value;
      if (oldestKey) globalSearchCache.delete(oldestKey);
    }
    globalSearchCache.set(cacheKey, { time: Date.now(), payload });

    res.json(payload);
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ─── Executive Dashboard Routes (Refactored to Controller) ─────────────────
router.get('/executive', executiveDashboardController.getExecutiveDashboard);
router.get('/executive/health', executiveDashboardController.getExecutiveHealth);

// Sales Analytics - Real Data

const salesDashboardController = require('../controllers/salesDashboardController');
router.get('/sales', salesDashboardController.getSalesDashboard);

// Inventory Analytics - Real Data
const inventoryDashboardController = require('../controllers/inventoryDashboardController');
router.get('/inventory', inventoryDashboardController.getInventoryDashboard);

/* ─── GET /api/dashboards/stock-aging ────────────────────────────────────────── */
router.get('/stock-aging', inventoryDashboardController.getStockAging);

/* ─── GET /api/dashboards/manufacturer-sales ────────────────────────────── */
router.get('/manufacturer-sales', salesDashboardController.getManufacturerSales);

// ─── Inventory Planner Endpoint ────────────────────────────────────────────────
router.get('/inventory/planner', inventoryDashboardController.getInventoryPlanner);

// Customer Analytics
// Helper to identify non-customer ledgers (Sales ledgers, GST/Tax accounts, Freight, Discounts, etc.)
function isNonCustomerLedger(name, group, parentGrp) {
  const n = (name || '').toLowerCase().trim();
  const g = (group || '').toLowerCase().trim();
  const p = (parentGrp || '').toString().trim();

  // If group or parentGrp is Sales Accounts (group 2301), Duties & Taxes (group 2303), Expenses (2304/2305)
  if (p === '2301' || p === '2303' || p === '2304' || p === '2305') return true;
  if (g.includes('sales account') || g.includes('duties & taxes') || g.includes('duties and taxes') || g.includes('direct expenses') || g.includes('indirect expenses')) return true;

  if (!n) return false;

  // Exact or prefix checks for sales / tax ledgers
  if (
    n.startsWith('sales ') ||
    n === 'sales' ||
    n.startsWith('gst ') ||
    n.startsWith('output ') ||
    n.startsWith('input ') ||
    n.includes('sales of gst') ||
    n.includes('sales gst') ||
    n.includes('sales tax') ||
    n.includes('sales @') ||
    n.includes('sales 18%') ||
    n.includes('sales 5%') ||
    n.includes('sales 12%') ||
    n.includes('sales 28%') ||
    n.includes('sales local') ||
    n.includes('sales central') ||
    n.includes('sales exempt') ||
    n.includes('sales taxable') ||
    n.includes('sales a/c') ||
    n.includes('sales account') ||
    n.includes('sales return') ||
    n.includes('purchase a/c') ||
    n.includes('purchase account') ||
    n.includes('sgst') ||
    n.includes('cgst') ||
    n.includes('igst') ||
    n.includes('round off') ||
    n.includes('rounded off') ||
    n.includes('freight') ||
    n.includes('discount') ||
    n.includes('tcs') ||
    n.includes('tds')
  ) {
    return true;
  }

  return false;
}

const partiesDashboardController = require('../controllers/partiesDashboardController');
router.get('/customers', partiesDashboardController.getCustomers);

// Supplier Analytics
router.get('/suppliers', partiesDashboardController.getSuppliers);

// Stock Movement Dashboard Route
router.get('/stock-movement', inventoryDashboardController.getStockMovement);

// Government Statutory Register Report Endpoint
const reportsDashboardController = require('../controllers/reportsDashboardController');
const schedulesDashboardController = require('../controllers/schedulesDashboardController');

router.get('/government-report', reportsDashboardController.getGovernmentReport);
router.post('/government-report/pdf', reportsDashboardController.generateGovernmentReportPdf);
router.post('/government-report/whatsapp/share', reportsDashboardController.shareGovernmentReportWhatsApp);

router.post('/government-report/whatsapp/schedule', schedulesDashboardController.saveGovernmentReportSchedule);
router.get('/government-report/whatsapp/schedules', schedulesDashboardController.getGovernmentReportSchedules);
router.delete('/government-report/whatsapp/schedule/:id', schedulesDashboardController.deleteGovernmentReportSchedule);

router.get('/all-scheduled-messages', schedulesDashboardController.getAllScheduledMessages);
router.post('/all-scheduled-messages/trigger', schedulesDashboardController.triggerScheduledMessage);
router.delete('/all-scheduled-messages/all', schedulesDashboardController.deleteAllScheduledMessages);
router.delete('/all-scheduled-messages', schedulesDashboardController.deleteAllScheduledMessages);
router.delete('/all-scheduled-messages/:id', schedulesDashboardController.deleteScheduledMessage);

const accountingDashboardController = require('../controllers/accountingDashboardController');
// 8. Profit & Loss
router.get('/pnl', accountingDashboardController.getPnl);

// 10. Cash Flow Dashboard & Statement Analytics
router.get('/cash-flow', accountingDashboardController.getCashFlow);

// Day Book — all vouchers for a date range
router.get('/day-book', async (req, res) => {
  try {
    const { date, startDate, endDate, type, financialYearId } = req.query;

    let where = {};
    if (financialYearId && financialYearId.toUpperCase() !== 'ALL') {
      where.financialYearId = financialYearId;
    }

    // Date filtering — vouchers are stored in UTC but business dates are IST (+05:30).
    const toUtcDayStart = (dateStr) => {
      const istMidnight = new Date(dateStr + 'T00:00:00+05:30');
      return istMidnight;
    };
    const toUtcDayEnd = (dateStr) => {
      const istEndOfDay = new Date(dateStr + 'T23:59:59+05:30');
      return istEndOfDay;
    };

    if (date) {
      where.date = { gte: toUtcDayStart(date), lte: toUtcDayEnd(date) };
    } else {
      where.date = {};
      if (startDate) where.date.gte = toUtcDayStart(startDate);
      if (endDate)   where.date.lte = toUtcDayEnd(endDate);
    }

    // Type filtering
    const VALID_TYPES = ['SALES', 'SALES_RETURN', 'PURCHASE', 'PURCHASE_RETURN', 'RECEIPT', 'PAYMENT', 'CONTRA', 'JOURNAL', 'CREDIT_NOTE', 'DEBIT_NOTE'];
    if (type && type !== 'ALL') {
      where.type = type;
    } else {
      where.type = { in: VALID_TYPES };
    }

    let vouchers = await prisma.voucher.findMany({
      where,
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
      take: 500,
      select: {
        id: true, vchCode: true, vchNo: true, type: true, date: true, totalAmt: true,
        partyName: true, accountCode: true, accountCode2: true,
        shortNarration: true, longNarration: true,
        instType: true, instNo: true
      }
    });

    // Fallback: If 0 vouchers found with a specific FY constraint, but date was provided, try without FY constraint
    if (vouchers.length === 0 && where.financialYearId) {
      const fallbackWhere = { ...where };
      delete fallbackWhere.financialYearId;
      vouchers = await prisma.voucher.findMany({
        where: fallbackWhere,
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
        take: 500,
        select: {
          id: true, vchCode: true, vchNo: true, type: true, date: true, totalAmt: true,
          partyName: true, accountCode: true, accountCode2: true,
          shortNarration: true, longNarration: true,
          instType: true, instNo: true
        }
      });
    }

    // Resolve party names
    const allCodes = [...new Set(vouchers.flatMap(v => [v.accountCode, v.accountCode2].filter(Boolean)))];
    const accounts = allCodes.length > 0
      ? await prisma.account.findMany({ where: { masterCode: { in: allCodes } }, select: { masterCode: true, name: true } })
      : [];
    const accMap = new Map(accounts.map(a => [a.masterCode, a.name]));

    const TYPE_LABELS = {
      SALES: 'Sale', SALES_RETURN: 'Sale Return', PURCHASE: 'Purchase',
      PURCHASE_RETURN: 'Purchase Return', RECEIPT: 'Receipt', PAYMENT: 'Payment',
      CONTRA: 'Contra', JOURNAL: 'Journal', CREDIT_NOTE: 'Credit Note', DEBIT_NOTE: 'Debit Note'
    };
    const TYPE_COLORS = {
      SALES: '#10b981', SALES_RETURN: '#ef4444', PURCHASE: '#3b82f6',
      PURCHASE_RETURN: '#f59e0b', RECEIPT: '#06b6d4', PAYMENT: '#8b5cf6',
      CONTRA: '#64748b', JOURNAL: '#94a3b8', CREDIT_NOTE: '#ec4899', DEBIT_NOTE: '#f97316'
    };

    const rows = vouchers.map(v => {
      const party = v.partyName?.trim()
        || accMap.get(v.accountCode2)
        || accMap.get(v.accountCode)
        || '—';
      const narration = v.shortNarration || v.longNarration || '';
      return {
        id: v.id, vchCode: v.vchCode, vchNo: v.vchNo, type: v.type,
        typeLabel: TYPE_LABELS[v.type] || v.type,
        typeColor: TYPE_COLORS[v.type] || '#94a3b8',
        date: v.date, party, narration, amount: Math.abs(v.totalAmt || 0),
        accountCode: v.accountCode, accountCode2: v.accountCode2,
        instType: v.instType, instNo: v.instNo
      };
    });

    // Summary by type
    const summary = {};
    rows.forEach(r => {
      if (!summary[r.type]) summary[r.type] = { type: r.type, typeLabel: r.typeLabel, typeColor: r.typeColor, count: 0, total: 0 };
      summary[r.type].count++;
      summary[r.type].total += r.amount;
    });

    return res.json({ rows, summary: Object.values(summary), total: rows.length });
  } catch (err) {
    console.error('[DayBook]', err);
    res.status(500).json({ error: err.message });
  }
});



// Settings - Get Synced Companies (Enriched with Software Source: BUSY, TALLY, ADV)
router.get('/settings/companies', async (req, res) => {
  try {
    const companies = await prisma.company.findMany({
      include: {
        financialYears: true
      },
      orderBy: { name: 'asc' }
    });

    const rootDataDir = path.join(process.cwd(), 'Data');
    const enriched = companies.map(c => {
      const rawSoftware = String(c.software || '').toUpperCase().trim();
      const code = String(c.companyCode || '').toUpperCase().trim();

      let software = 'BUSY';
      let softwareLabel = 'BUSY ERP';

      if (rawSoftware === 'TALLY' || rawSoftware === 'TALLYPRIME' || code.startsWith('TALLY_') || code.startsWith('TALLY')) {
        software = 'TALLY';
        softwareLabel = 'TALLY PRIME';
      } else if (rawSoftware === 'ADV' || rawSoftware === 'ADVPACK' || rawSoftware === 'PFA' || rawSoftware === 'PFA91' || code.startsWith('PFA_') || code.startsWith('ADV_')) {
        software = 'ADV';
        softwareLabel = 'ADV / PFA 9.1';
      }

      try {
        const metaPath = path.join(rootDataDir, c.companyCode, 'company.json');
        if (fs.existsSync(metaPath)) {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
          if (meta.ProductName) softwareLabel = meta.ProductName;
          if (meta.Source === 'TALLY_PRIME') software = 'TALLY';
          if (meta.Source === 'PFA_91') software = 'ADV';
        }
      } catch (_) {}

      const softwareLetter = software === 'TALLY' ? 'T' : (software === 'ADV' ? 'A' : 'B');

      return {
        ...c,
        software,
        softwareLabel,
        softwareLetter
      };
    });

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Multi-Software Directories: Get Configured Directories (BUSY, TALLY, ADV)
const MultiSoftwareDirectoryService = require('../services/multiSoftwareDirectoryService');

router.get('/settings/software-directories', (req, res) => {
  try {
    const directories = MultiSoftwareDirectoryService.getDirectories();
    return res.json({ success: true, directories });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Multi-Software Directories: Save Configured Directories
router.post('/settings/software-directories', (req, res) => {
  try {
    const updated = MultiSoftwareDirectoryService.saveDirectories(req.body);
    return res.json({ success: true, message: 'Software data directories saved successfully', directories: updated });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Multi-Software Directories: Scan Specific Software Directory or All Softwares
router.post('/settings/scan-software-directory', async (req, res) => {
  try {
    const { software, path: targetPath, host, port, config } = req.body || {};

    let result;
    const sType = String(software || 'ALL').toUpperCase();

    if (sType === 'BUSY') {
      result = await MultiSoftwareDirectoryService.scanBusyDirectory(targetPath);
    } else if (sType === 'TALLY') {
      result = await MultiSoftwareDirectoryService.scanTally({ path: targetPath, host, port });
    } else if (sType === 'ADV') {
      result = await MultiSoftwareDirectoryService.scanAdvDirectory(targetPath);
    } else {
      result = await MultiSoftwareDirectoryService.scanAllSoftwares(config);
    }

    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('[ScanSoftwareDirectory] Error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Auto-Register Companies from Selected Software or Multi-Directory Scan
router.post('/settings/auto-register-companies', async (req, res) => {
  try {
    const { folderPath, software, companies } = req.body || {};

    let candidateCompanies = companies;

    // If companies not passed directly, run scan based on parameter
    if (!Array.isArray(candidateCompanies) || candidateCompanies.length === 0) {
      if (software === 'TALLY') {
        const tallyScan = await MultiSoftwareDirectoryService.scanTally(req.body);
        candidateCompanies = tallyScan.companies || [];
      } else if (software === 'ADV') {
        const advScan = await MultiSoftwareDirectoryService.scanAdvDirectory(folderPath);
        candidateCompanies = advScan.companies || [];
      } else if (software === 'BUSY') {
        const busyScan = await MultiSoftwareDirectoryService.scanBusyDirectory(folderPath);
        candidateCompanies = busyScan.companies || [];
      } else {
        const allScan = await MultiSoftwareDirectoryService.scanAllSoftwares();
        candidateCompanies = allScan.companies || [];
      }
    }

    if (!candidateCompanies || candidateCompanies.length === 0) {
      return res.status(404).json({
        success: false,
        count: 0,
        error: 'No software companies found in the specified directory or gateway.'
      });
    }

    const regResult = await MultiSoftwareDirectoryService.autoRegisterCompanies(candidateCompanies);

    return res.json({
      success: true,
      message: `Successfully indexed and registered ${regResult.count} company(ies) across software directories!`,
      count: regResult.count,
      companies: regResult.registered
    });
  } catch (err) {
    console.error('[AutoRegisterCompanies] Error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Settings - Update Company Details
router.post('/settings/company/update', async (req, res) => {
  try {
    const { companyCode, name, gstin, address } = req.body;
    if (!companyCode) {
      return res.status(400).json({ success: false, error: 'companyCode is required' });
    }
    const updateData = {};
    if (name && name.trim()) updateData.name = name.trim();
    if (gstin !== undefined) updateData.gstin = gstin ? gstin.trim() : null;
    if (address !== undefined) updateData.address = address ? address.trim() : null;

    const updated = await prisma.company.update({
      where: { companyCode: String(companyCode).trim().toUpperCase() },
      data: updateData
    });
    return res.json({ success: true, company: updated });
  } catch (error) {
    console.error('Update company error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Settings - Delete Company from Workspace
router.delete('/settings/company/:companyCode', async (req, res) => {
  try {
    const { companyCode } = req.params;
    if (!companyCode) {
      return res.status(400).json({ success: false, error: 'companyCode is required' });
    }
    const cleanCode = String(companyCode).trim();
    let company = await prisma.company.findUnique({
      where: { companyCode: cleanCode.toUpperCase() },
      include: { financialYears: true }
    });
    if (!company) {
      company = await prisma.company.findFirst({
        where: { companyCode: { equals: cleanCode } },
        include: { financialYears: true }
      });
    }
    if (!company) {
      company = await prisma.company.findUnique({
        where: { id: cleanCode },
        include: { financialYears: true }
      });
    }
    if (!company) {
      return res.status(404).json({ success: false, error: `Company "${companyCode}" not found` });
    }

    const compId = company.id;
    const compCode = company.companyCode;
    const fyIds = company.financialYears.map(f => f.id);

    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('PRAGMA foreign_keys = OFF;').catch(() => {});

      if (fyIds.length > 0) {
        if (tx.voucherBillSundry) await tx.voucherBillSundry.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => {});
        if (tx.posSettlement) await tx.posSettlement.deleteMany({ where: { voucher: { financialYearId: { in: fyIds } } } }).catch(() => {});
        if (tx.voucherItem) await tx.voucherItem.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => {});
        await tx.voucher.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => {});
      }

      if (tx.batch) await tx.batch.deleteMany({ where: { companyId: compId } }).catch(() => {});
      if (tx.itemMaterialCenterOpening) await tx.itemMaterialCenterOpening.deleteMany({ where: { companyId: compId } }).catch(() => {});

      const compItems = await tx.item.findMany({ where: { companyId: compId }, select: { itemCode: true } });
      const itemCodes = compItems.map(i => i.itemCode);
      if (itemCodes.length > 0) {
        if (tx.stockAlertItem) await tx.stockAlertItem.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => {});
        if (tx.feedbackItem) await tx.feedbackItem.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => {});
        if (tx.loyaltyRule) await tx.loyaltyRule.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => {});
      }

      const compAccs = await tx.account.findMany({ where: { companyId: compId }, select: { masterCode: true } });
      const accCodes = compAccs.map(a => a.masterCode);
      if (accCodes.length > 0) {
        if (tx.customerLoyalty) await tx.customerLoyalty.deleteMany({ where: { accountCode: { in: accCodes } } }).catch(() => {});
      }

      if (tx.account) await tx.account.deleteMany({ where: { companyId: compId } }).catch(() => {});
      if (tx.item) await tx.item.deleteMany({ where: { companyId: compId } }).catch(() => {});
      if (tx.materialCenter) await tx.materialCenter.deleteMany({ where: { companyId: compId } }).catch(() => {});
      if (tx.syncLog) await tx.syncLog.deleteMany({ where: { companyCode: compCode } }).catch(() => {});
      if (tx.financialYear) await tx.financialYear.deleteMany({ where: { companyId: compId } }).catch(() => {});
      await tx.company.delete({ where: { id: compId } });

      await tx.$executeRawUnsafe('PRAGMA foreign_keys = ON;').catch(() => {});
    });

    return res.json({ success: true, message: `Company "${company.name || compCode}" [${compCode}] removed from workspace.` });
  } catch (error) {
    console.error('Delete company error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

const BusyReaderService = require('../services/busyReader');
router.post('/settings/scan', async (req, res) => {
  try {
    const { folderPath } = req.body;
    if (!folderPath) return res.status(400).json({ error: 'Folder path is required' });
    
    const reader = new BusyReaderService(folderPath);
    const companies = await reader.scanDataFolder();
    res.json(companies);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Settings - Select & Register Data Path
router.post('/settings/select-data-path', async (req, res) => {
  try {
    const { folderPath } = req.body;
    if (!folderPath || !folderPath.trim()) {
      return res.status(400).json({ error: 'Folder path is required' });
    }
    const cleanPath = folderPath.trim();
    const reader = new BusyReaderService(cleanPath);
    const diskCompanies = await reader.scanDataFolder();

    if (diskCompanies.length === 0) {
      return res.status(404).json({ error: `No BUSY companies found in "${cleanPath}". Please check the folder path.` });
    }

    // Helper: Creates dedicated company folder inside Data/ directory (e.g. Data/COMP0001)
    function ensureCompanyDataFolder(code) {
      if (!code) return null;
      const cleanCode = String(code).trim().toUpperCase();
      const rootDataDir = path.join(process.cwd(), 'Data');
      const companyDir = path.join(rootDataDir, cleanCode);
      if (!fs.existsSync(companyDir)) {
        fs.mkdirSync(companyDir, { recursive: true });
        console.log(`[MultiCompany] Dedicated company data folder created: ${companyDir}`);
      }
      return companyDir;
    }

    // Upsert discovered companies into DB & create Data/COMPxxx folders
    const savedCompanies = [];
    for (const dc of diskCompanies) {
      ensureCompanyDataFolder(dc.companyCode);
      const dbComp = await prisma.company.upsert({
        where: { companyCode: dc.companyCode },
        update: { name: dc.name },
        create: { companyCode: dc.companyCode, name: dc.name }
      });
      savedCompanies.push(dbComp);
    }

    // Update default SyncSettings
    await prisma.syncSettings.upsert({
      where: { id: 'default' },
      update: {
        targetFolderPath: cleanPath,
        targetCompanyCode: diskCompanies[0].companyCode,
        companyName: diskCompanies[0].name
      },
      create: {
        id: 'default',
        targetFolderPath: cleanPath,
        targetCompanyCode: diskCompanies[0].companyCode,
        companyName: diskCompanies[0].name
      }
    });

    try {
      const bdsWatcherService = require('../services/bdsWatcherService');
      bdsWatcherService.restart(cleanPath, diskCompanies[0]?.companyCode).catch(() => {});
    } catch  {}

    return res.json({
      success: true,
      folderPath: cleanPath,
      companiesDiscovered: diskCompanies.length,
      companies: savedCompanies
    });
  } catch (error) {
    console.error('Select data path error:', error);
    return res.status(500).json({ error: error.message || 'Failed to scan and register data path.' });
  }
});

// Settings - Select Active Company & Create Data Subfolder
router.post('/settings/select-company', async (req, res) => {
  try {
    const { companyCode, companyId } = req.body || {};
    let targetCode = companyCode;

    if (!targetCode && companyId) {
      const comp = await prisma.company.findUnique({ where: { id: String(companyId) } });
      if (comp) targetCode = comp.companyCode;
    }

    if (!targetCode) {
      return res.status(400).json({ error: 'companyCode or companyId is required.' });
    }

    const cleanCode = String(targetCode).trim().toUpperCase();
    const rootDataDir = path.join(process.cwd(), 'Data');
    const companyFolder = path.join(rootDataDir, cleanCode);
    if (!fs.existsSync(companyFolder)) {
      fs.mkdirSync(companyFolder, { recursive: true });
    }

    const compRecord = await prisma.company.findFirst({
      where: { OR: [{ companyCode: cleanCode }, { id: String(companyId || '') }] }
    });

    // Update SyncSettings
    await prisma.syncSettings.upsert({
      where: { id: 'default' },
      update: {
        targetCompanyCode: cleanCode,
        ...(compRecord ? { companyName: compRecord.name } : {})
      },
      create: {
        id: 'default',
        targetCompanyCode: cleanCode,
        ...(compRecord ? { companyName: compRecord.name } : {})
      }
    });

    try {
      const bdsWatcherService = require('../services/bdsWatcherService');
      bdsWatcherService.restart(undefined, cleanCode).catch(() => {});
    } catch  {}

    return res.json({
      success: true,
      message: `Active company set to "${cleanCode}". Dedicated data folder created at ${companyFolder}`,
      companyCode: cleanCode,
      dataFolder: companyFolder,
      company: compRecord
    });
  } catch (error) {
    console.error('Select company error:', error);
    return res.status(500).json({ error: error.message || 'Failed to select company and create folder.' });
  }
});

// Settings - Create New Company Data Folder
router.post('/settings/create-company-folder', async (req, res) => {
  try {
    const { parentPath, companyCode, companyName } = req.body;
    if (!parentPath || !companyCode || !companyName) {
      return res.status(400).json({ error: 'parentPath, companyCode, and companyName are required.' });
    }

    const cleanParent = parentPath.trim();
    const cleanCode = companyCode.trim().toUpperCase();
    const cleanName = companyName.trim();

    // Create dedicated subfolder inside Data/
    const rootDataDir = path.join(process.cwd(), 'Data');
    const companyDataFolder = path.join(rootDataDir, cleanCode);
    if (!fs.existsSync(companyDataFolder)) {
      fs.mkdirSync(companyDataFolder, { recursive: true });
    }

    // Target folder path e.g. C:\Busy Data\COMP0003
    const targetFolder = path.join(cleanParent, cleanCode);

    // Create directory physically on disk
    if (!fs.existsSync(targetFolder)) {
      fs.mkdirSync(targetFolder, { recursive: true });
      fs.mkdirSync(path.join(targetFolder, 'FY 12026'), { recursive: true });
    }

    // Register Company in database
    const dbCompany = await prisma.company.upsert({
      where: { companyCode: cleanCode },
      update: { name: cleanName },
      create: { companyCode: cleanCode, name: cleanName }
    });

    // Create initial FinancialYear record for the company
    await prisma.financialYear.create({
      data: {
        companyId: dbCompany.id,
        folderName: 'FY 12026',
        startDate: new Date('2025-04-01'),
        endDate: new Date('2026-03-31'),
        path: targetFolder
      }
    }).catch(() => {}); // non-fatal if exists

    return res.json({
      success: true,
      message: `Company folder "${cleanCode}" created successfully at ${targetFolder} and Data folder created at ${companyDataFolder}`,
      company: dbCompany,
      folderPath: targetFolder,
      dataFolderPath: companyDataFolder
    });
  } catch (error) {
    console.error('Create company folder error:', error);
    return res.status(500).json({ error: error.message || 'Failed to create company folder.' });
  }
});

// Settings - Browse Directory
const fs = require('fs');
const { execSync } = require('child_process');

router.get(['/settings/browse', '/settings/browse-directory'], (req, res) => {
  try {
    const targetPath = req.query.path;
    
    // Always detect logical drives for Windows (with safe fallbacks)
    let drives = [];
    try {
      const output = execSync('powershell -NoProfile -Command "Get-PSDrive -PSProvider FileSystem | Select-Object -ExpandProperty Root"').toString();
      drives = output.split(/\r?\n/)
        .map(d => d.trim())
        .filter(d => d && (d.endsWith(':\\') || d.endsWith(':')))
        .map(d => d.endsWith('\\') ? d : d + '\\');
    } catch {}

    if (!drives || drives.length === 0) {
      ['C:\\', 'D:\\', 'E:\\', 'F:\\', 'G:\\'].forEach(drv => {
        try {
          if (fs.existsSync(drv)) drives.push(drv);
        } catch {}
      });
    }
    if (drives.length === 0) drives.push('C:\\');

    if (!targetPath) {
      return res.json({
        success: true,
        currentPath: '',
        directories: drives.map(d => ({ name: d, path: d })),
        availableDrives: drives
      });
    }
    
    if (!fs.existsSync(targetPath)) {
      return res.json({
        success: true,
        currentPath: targetPath,
        directories: [],
        availableDrives: drives,
        notice: 'Specified path does not exist on disk'
      });
    }

    const entries = fs.readdirSync(targetPath, { withFileTypes: true });
    const directories = entries
      .filter(e => e.isDirectory())
      .map(e => ({ name: e.name, path: path.join(targetPath, e.name) }));
      
    res.json({
      success: true,
      currentPath: targetPath,
      directories,
      availableDrives: drives
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── WHITE-LABELING & SHOP PROFILE ENDPOINTS ────────────────────────────────
router.get('/settings/shop-profile', async (req, res) => {
  try {
    const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
    // Parse reportHeaderCustomFields from JSON string
    let reportHeaderCustomFields = [];
    try { reportHeaderCustomFields = JSON.parse(settings.reportHeaderCustomFields || '[]'); } catch (_) {}
    return res.json({
      shopName: settings.shopName ?? 'SHUBHAM KRUSHI KENDRA',
      shopLogoUrl: settings.shopLogoUrl ?? '',
      shopGstin: settings.shopGstin ?? '27BETPM1437B1ZI',
      shopAddress: settings.shopAddress ?? '1721, Behind Sahakari Bhat Girni, Soundad, Tah-Sadak Arjuni, Dist-Gondia',
      shopPhone: settings.shopPhone ?? '7020954451',
      shopEmail: settings.shopEmail ?? 'shubhamkksoundad@gmail.com',
      customPaymentMsg: settings.customPaymentMsg ?? '',
      customSalesMsg: settings.customSalesMsg ?? '',
      customCropAdviceMsg: settings.customCropAdviceMsg ?? '',
      insecticideLicence: settings.insecticideLicence ?? 'LCID1120221510GON',
      seedLicence: settings.seedLicence ?? 'LCSD0620221352GON',
      fertilizerLicence: settings.fertilizerLicence ?? 'LCFRD1120221551GON',
      wholesaleFertilizerLicence: settings.wholesaleFertilizerLicence ?? 'LCFWD0320240090GON',
      mfmsIdRetail: settings.mfmsIdRetail ?? '478353',
      mfmsIdWholesale: settings.mfmsIdWholesale ?? '1589505',
      universalPdfFooterText: settings.universalPdfFooterText ?? 'Generated by BusySync by Krushak AI | Agricultural Software Suite & WhatsApp Automation',
      // Report Header Designer fields
      reportHeaderTitle: settings.reportHeaderTitle ?? '',
      reportHeaderTagline: settings.reportHeaderTagline ?? '',
      reportHeaderLayout: settings.reportHeaderLayout ?? 'centered',
      reportHeaderShowLogo: settings.reportHeaderShowLogo ?? true,
      reportHeaderShowAddress: settings.reportHeaderShowAddress ?? true,
      reportHeaderShowPhone: settings.reportHeaderShowPhone ?? true,
      reportHeaderShowGstin: settings.reportHeaderShowGstin ?? true,
      reportHeaderShowEmail: settings.reportHeaderShowEmail ?? false,
      reportHeaderShowLicences: settings.reportHeaderShowLicences ?? true,
      reportHeaderShowInsecticide: settings.reportHeaderShowInsecticide ?? true,
      reportHeaderShowSeed: settings.reportHeaderShowSeed ?? true,
      reportHeaderShowFertilizer: settings.reportHeaderShowFertilizer ?? true,
      reportHeaderShowWholesaleFert: settings.reportHeaderShowWholesaleFert ?? true,
      reportHeaderShowMfmsRetail: settings.reportHeaderShowMfmsRetail ?? true,
      reportHeaderShowMfmsWholesale: settings.reportHeaderShowMfmsWholesale ?? true,
      reportHeaderAccentColor: settings.reportHeaderAccentColor ?? '#3b82f6',
      reportHeaderCustomNote: settings.reportHeaderCustomNote ?? '',
      reportHeaderCustomFields,
    });
  } catch (err) {
    console.error('[ShopProfile GET]', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/settings/shop-profile', async (req, res) => {
  try {
    const {
      shopName, shopLogoUrl, shopGstin, shopAddress, shopPhone, shopEmail,
      customPaymentMsg, customSalesMsg, customCropAdviceMsg,
      insecticideLicence, seedLicence, fertilizerLicence, wholesaleFertilizerLicence,
      mfmsIdRetail, mfmsIdWholesale, universalPdfFooterText,
      // Report Header Designer
      reportHeaderTitle, reportHeaderTagline, reportHeaderLayout,
      reportHeaderShowLogo, reportHeaderShowAddress, reportHeaderShowPhone,
      reportHeaderShowGstin, reportHeaderShowEmail, reportHeaderShowLicences,
      reportHeaderShowInsecticide, reportHeaderShowSeed, reportHeaderShowFertilizer,
      reportHeaderShowWholesaleFert, reportHeaderShowMfmsRetail, reportHeaderShowMfmsWholesale,
      reportHeaderAccentColor, reportHeaderCustomNote, reportHeaderCustomFields,
    } = req.body || {};

    const updateData = {};
    if (shopName !== undefined) updateData.shopName = shopName;
    if (shopLogoUrl !== undefined) updateData.shopLogoUrl = shopLogoUrl;
    if (shopGstin !== undefined) updateData.shopGstin = shopGstin;
    if (shopAddress !== undefined) updateData.shopAddress = shopAddress;
    if (shopPhone !== undefined) updateData.shopPhone = shopPhone;
    if (shopEmail !== undefined) updateData.shopEmail = shopEmail;
    if (customPaymentMsg !== undefined) updateData.customPaymentMsg = customPaymentMsg;
    if (customSalesMsg !== undefined) updateData.customSalesMsg = customSalesMsg;
    if (customCropAdviceMsg !== undefined) updateData.customCropAdviceMsg = customCropAdviceMsg;
    if (insecticideLicence !== undefined) updateData.insecticideLicence = insecticideLicence;
    if (seedLicence !== undefined) updateData.seedLicence = seedLicence;
    if (fertilizerLicence !== undefined) updateData.fertilizerLicence = fertilizerLicence;
    if (wholesaleFertilizerLicence !== undefined) updateData.wholesaleFertilizerLicence = wholesaleFertilizerLicence;
    if (mfmsIdRetail !== undefined) updateData.mfmsIdRetail = mfmsIdRetail;
    if (mfmsIdWholesale !== undefined) updateData.mfmsIdWholesale = mfmsIdWholesale;
    if (universalPdfFooterText !== undefined) updateData.universalPdfFooterText = universalPdfFooterText;
    // Report Header Designer
    if (reportHeaderTitle !== undefined) updateData.reportHeaderTitle = reportHeaderTitle;
    if (reportHeaderTagline !== undefined) updateData.reportHeaderTagline = reportHeaderTagline;
    if (reportHeaderLayout !== undefined) updateData.reportHeaderLayout = reportHeaderLayout;
    if (reportHeaderShowLogo !== undefined) updateData.reportHeaderShowLogo = reportHeaderShowLogo;
    if (reportHeaderShowAddress !== undefined) updateData.reportHeaderShowAddress = reportHeaderShowAddress;
    if (reportHeaderShowPhone !== undefined) updateData.reportHeaderShowPhone = reportHeaderShowPhone;
    if (reportHeaderShowGstin !== undefined) updateData.reportHeaderShowGstin = reportHeaderShowGstin;
    if (reportHeaderShowEmail !== undefined) updateData.reportHeaderShowEmail = reportHeaderShowEmail;
    if (reportHeaderShowLicences !== undefined) updateData.reportHeaderShowLicences = reportHeaderShowLicences;
    if (reportHeaderShowInsecticide !== undefined) updateData.reportHeaderShowInsecticide = reportHeaderShowInsecticide;
    if (reportHeaderShowSeed !== undefined) updateData.reportHeaderShowSeed = reportHeaderShowSeed;
    if (reportHeaderShowFertilizer !== undefined) updateData.reportHeaderShowFertilizer = reportHeaderShowFertilizer;
    if (reportHeaderShowWholesaleFert !== undefined) updateData.reportHeaderShowWholesaleFert = reportHeaderShowWholesaleFert;
    if (reportHeaderShowMfmsRetail !== undefined) updateData.reportHeaderShowMfmsRetail = reportHeaderShowMfmsRetail;
    if (reportHeaderShowMfmsWholesale !== undefined) updateData.reportHeaderShowMfmsWholesale = reportHeaderShowMfmsWholesale;
    if (reportHeaderAccentColor !== undefined) updateData.reportHeaderAccentColor = reportHeaderAccentColor;
    if (reportHeaderCustomNote !== undefined) updateData.reportHeaderCustomNote = reportHeaderCustomNote;
    // Store array as JSON string
    if (reportHeaderCustomFields !== undefined) updateData.reportHeaderCustomFields = JSON.stringify(Array.isArray(reportHeaderCustomFields) ? reportHeaderCustomFields : []);

    const updated = await prisma.syncSettings.upsert({
      where: { id: 'default' },
      update: updateData,
      create: {
        id: 'default',
        shopName: shopName ?? 'SHUBHAM KRUSHI KENDRA',
        shopLogoUrl: shopLogoUrl ?? null,
        shopGstin: shopGstin ?? '27BETPM1437B1ZI',
        shopAddress: shopAddress ?? '1721, Behind Sahakari Bhat Girni, Soundad, Tah-Sadak Arjuni, Dist-Gondia',
        shopPhone: shopPhone ?? '7020954451',
        shopEmail: shopEmail ?? 'shubhamkksoundad@gmail.com',
        customPaymentMsg: customPaymentMsg ?? null,
        customSalesMsg: customSalesMsg ?? null,
        customCropAdviceMsg: customCropAdviceMsg ?? null,
        insecticideLicence: insecticideLicence ?? 'LCID1120221510GON',
        seedLicence: seedLicence ?? 'LCSD0620221352GON',
        fertilizerLicence: fertilizerLicence ?? 'LCFRD1120221551GON',
        wholesaleFertilizerLicence: wholesaleFertilizerLicence ?? 'LCFWD0320240090GON',
        mfmsIdRetail: mfmsIdRetail ?? '478353',
        mfmsIdWholesale: mfmsIdWholesale ?? '1589505',
        universalPdfFooterText: universalPdfFooterText ?? 'Generated by BusySync by Krushak AI | Agricultural Software Suite & WhatsApp Automation',
        reportHeaderLayout: reportHeaderLayout ?? 'centered',
        reportHeaderAccentColor: reportHeaderAccentColor ?? '#3b82f6',
        reportHeaderCustomFields: JSON.stringify(Array.isArray(reportHeaderCustomFields) ? reportHeaderCustomFields : []),
      }
    });

    return res.json({ success: true, message: 'Shop profile & statutory licence settings updated successfully!', profile: updated });
  } catch (err) {
    console.error('[ShopProfile POST]', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/settings/upload-logo', upload.single('logo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No logo file uploaded' });
    }
    const logoUrl = `/uploads/${req.file.filename}`;
    await prisma.syncSettings.upsert({
      where: { id: 'default' },
      update: { shopLogoUrl: logoUrl },
      create: { id: 'default', shopLogoUrl: logoUrl }
    });
    return res.json({ success: true, logoUrl, message: 'Logo uploaded successfully!' });
  } catch (err) {
    console.error('[LogoUpload]', err);
    res.status(500).json({ error: err.message });
  }
});

// Settings - Trigger Sync
// Settings - Trigger Sync (Per-Company Lock Protected)
const SyncEngine = require('../services/syncEngine');
router.post('/settings/sync', async (req, res) => {
  try {
    let { folderPath, companyCode, mode } = req.body || {};
    const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });

    if (!folderPath) {
      folderPath = settings?.targetFolderPath;
    }
    // Check fallback common paths if still not found
    if (!folderPath) {
      const fs = require('fs');
      if (fs.existsSync('C:\\Busy Data')) folderPath = 'C:\\Busy Data';
      else if (fs.existsSync('C:\\Krushak AI\\BusySync\\Data')) folderPath = 'C:\\Krushak AI\\BusySync\\Data';
      else if (fs.existsSync(path.join(process.cwd(), '..', 'Data'))) folderPath = path.join(process.cwd(), '..', 'Data');
      else if (fs.existsSync(path.join(process.cwd(), 'Data'))) folderPath = path.join(process.cwd(), 'Data');
    }

    if (!companyCode) {
      companyCode = settings?.targetCompanyCode;
      if (!companyCode) {
        const firstComp = await prisma.company.findFirst({ select: { companyCode: true } });
        companyCode = firstComp?.companyCode || 'COMP0001';
      }
    }
    
    if (!folderPath || !companyCode) {
      return res.status(400).json({ error: 'Folder path and company code are required to perform synchronization.' });
    }

    const cleanCompCode = String(companyCode || '').trim().toUpperCase();

    // Check per-company lock: only block if this specific company is already syncing
    if (SyncEngine.isCompanySyncing(cleanCompCode)) {
      return res.status(409).json({ 
        error: `Synchronization is already running for company "${cleanCompCode}". Other companies can still sync simultaneously.`,
        activeSyncs: Array.from(SyncEngine.activeSyncs)
      });
    }

    // Save target path and company if valid
    if (folderPath && companyCode) {
      await prisma.syncSettings.upsert({
        where: { id: 'default' },
        update: { targetFolderPath: folderPath, targetCompanyCode: cleanCompCode },
        create: { id: 'default', targetFolderPath: folderPath, targetCompanyCode: cleanCompCode }
      }).catch(() => {});
    }
    
    // Smart routing: If target company is an ADV company, route to dedicated AdvSyncEngine
    if (cleanCompCode.startsWith('PFA_') || cleanCompCode.startsWith('ADV_') || req.body?.software === 'ADV') {
      const advModulePath = fs.existsSync(path.join(__dirname, '..', '..', 'AdvPack'))
        ? path.join(__dirname, '..', '..', 'AdvPack')
        : path.join(__dirname, '..', '..', 'Adv');
      if (fs.existsSync(advModulePath)) {
        const { AdvSyncEngine } = require(advModulePath);
        const advEngine = new AdvSyncEngine({ folderPath });
        advEngine.runSync({ targetCompanyCode: cleanCompCode, folderPath })
          .catch(err => console.error('[SyncRoute] ADV sync failed:', err.message));
        return res.json({ 
          message: `ADV synchronization started successfully for ${cleanCompCode}`, 
          mode: 'ADV', 
          companyCode: cleanCompCode,
          software: 'ADV' 
        });
      }
    }

    const engine = new SyncEngine(folderPath);
    const syncMode = mode || 'incremental';
    engine.runSync(cleanCompCode, { mode: syncMode }).catch(err => console.error(`Sync failed for ${cleanCompCode}:`, err));

    res.json({ 
      success: true,
      message: `Sync started successfully (${syncMode.toUpperCase()} mode for ${cleanCompCode})`, 
      mode: syncMode, 
      companyCode: cleanCompCode,
      activeSyncs: Array.from(SyncEngine.activeSyncs)
    });
  } catch (error) {
    console.error('[SyncRoute] Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Settings - Batch Sync All Companies Concurrently (Per-Company Lock Protected)
router.post('/settings/sync-all-companies', async (req, res) => {
  try {
    const { folderPath, mode = 'recent' } = req.body || {};
    const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
    const targetFolder = folderPath || settings?.targetFolderPath || 'C:\\Busy Data';
    const password = settings?.dbPassword || 'ILoveMyINDIA';

    const reader = new BusyReaderService(targetFolder);
    const discovered = await reader.scanDataFolder();
    if (!discovered || discovered.length === 0) {
      return res.status(404).json({ success: false, error: 'No companies discovered in the selected folder.' });
    }

    // Filter to companies whose individual lock is free
    const companiesToSync = discovered.filter(c => c.companyCode && !SyncEngine.isCompanySyncing(c.companyCode));

    if (companiesToSync.length === 0) {
      return res.status(409).json({ 
        success: false, 
        error: 'All discovered companies are already actively synchronizing.',
        activeSyncs: Array.from(SyncEngine.activeSyncs)
      });
    }

    // Launch parallel syncs across available companies concurrently
    companiesToSync.forEach(comp => {
      const engine = new SyncEngine(targetFolder, password);
      engine.runSync(comp.companyCode, { mode })
        .then(() => console.log(`[SyncAll] Company ${comp.companyCode} synced successfully.`))
        .catch(err => console.error(`[SyncAll] Sync failed for ${comp.companyCode}:`, err.message));
    });

    return res.json({
      success: true,
      message: `Launched concurrent background sync for ${companiesToSync.length} companies (${companiesToSync.map(c => c.companyCode).join(', ')}).`,
      count: companiesToSync.length,
      companies: companiesToSync.map(c => c.companyCode),
      activeSyncs: Array.from(SyncEngine.activeSyncs)
    });
  } catch (error) {
    console.error('[SyncAll] Error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// Settings - Sync Progress SSE
const progressEmitter = require('../services/progressEmitter');
router.get('/settings/sync-progress', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Send initial status with both boolean and array of active company locks
  res.write(`data: ${JSON.stringify({ 
    status: 'CONNECTED', 
    isSyncing: SyncEngine.isSyncing,
    activeSyncs: Array.from(SyncEngine.activeSyncs)
  })}\n\n`);
  if (typeof res.flush === 'function') res.flush();

  const sendProgress = (data) => {
    try {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
      if (typeof res.flush === 'function') res.flush();
    } catch  {}
  };

  progressEmitter.on('progress', sendProgress);

  req.on('close', () => {
    progressEmitter.off('progress', sendProgress);
  });
});

// Settings - Force Reset Sync Lock (Per-Company or All)
router.post('/settings/sync-reset', (req, res) => {
  const { companyCode } = req.body || {};
  let released = [];

  if (companyCode) {
    const code = String(companyCode).trim().toUpperCase();
    SyncEngine.releaseLock(code);
    released.push(code);
  } else {
    released = Array.from(SyncEngine.activeSyncs);
    SyncEngine.activeSyncs.clear();
    SyncEngine.syncStartedAtMap.clear();
  }

  progressEmitter.emit('progress', { progress: 0, message: 'Sync lock manually cleared.', companyCode });
  res.json({ 
    success: true, 
    message: released.length > 0 ? `Sync locks released for: ${released.join(', ')}` : 'No active sync locks were set.',
    released,
    activeSyncs: Array.from(SyncEngine.activeSyncs)
  });
});

// Settings - BDS File Watcher Status
const bdsWatcherService = require('../services/bdsWatcherService');
router.get('/settings/bds-watcher', (req, res) => {
  res.json(bdsWatcherService.getStatus());
});

// Settings - BDS File Watcher Toggle
router.post('/settings/bds-watcher/toggle', async (req, res) => {
  try {
    const { enabled } = req.body || {};
    const status = await bdsWatcherService.toggle(enabled !== false);
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Settings - BDS File Watcher Manual Test Trigger
router.post('/settings/bds-watcher/trigger', async (req, res) => {
  try {
    await bdsWatcherService.triggerManual();
    res.json({ success: true, message: 'Real-time sync test triggered successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Settings - Clear Synced Data (Selected Company or All Companies) + Full Re-Sync
router.post('/settings/clear-data', async (req, res) => {
  try {
    if (SyncEngine.isSyncing) {
      return res.status(409).json({ error: 'A sync is already running. Please wait until it completes before clearing data.' });
    }

    const { scope = 'all', companyId, companyCode } = req.body || {};

    // ─────────────────────────────────────────────────────────────────────────────
    // CASE 1: Wipe ONLY Selected Company
    // ─────────────────────────────────────────────────────────────────────────────
    if (scope === 'selected') {
      let targetCompany = null;
      if (companyId) {
        targetCompany = await prisma.company.findUnique({
          where: { id: String(companyId).trim() },
          include: { financialYears: true }
        });
      }
      if (!targetCompany && companyCode) {
        const cleanCode = String(companyCode).trim();
        targetCompany = await prisma.company.findUnique({
          where: { companyCode: cleanCode.toUpperCase() },
          include: { financialYears: true }
        }) || await prisma.company.findFirst({
          where: { companyCode: { equals: cleanCode } },
          include: { financialYears: true }
        }) || await prisma.company.findUnique({
          where: { id: cleanCode },
          include: { financialYears: true }
        });
      }

      if (!targetCompany) {
        return res.status(404).json({ error: `Selected company "${companyCode || companyId || 'Active'}" was not found in the database.` });
      }

      const compId = targetCompany.id;
      const compCode = targetCompany.companyCode;
      const fyIds = (targetCompany.financialYears || []).map(f => f.id);

      console.log(`[ClearData] Wiping synced records for company ${compCode} (${targetCompany.name})...`);

      await prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe('PRAGMA foreign_keys = OFF;').catch(() => {});

        // 1. Transaction records under Financial Years
        if (fyIds.length > 0) {
          if (tx.voucherBillSundry) await tx.voucherBillSundry.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => {});
          if (tx.posSettlement) await tx.posSettlement.deleteMany({ where: { voucher: { financialYearId: { in: fyIds } } } }).catch(() => {});
          if (tx.voucherItem) await tx.voucherItem.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => {});
          await tx.voucher.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => {});
        }

        // 2. Batches
        if (tx.batch) await tx.batch.deleteMany({ where: { companyId: compId } }).catch(() => {});

        // 3. Item Material Center Opening
        if (tx.itemMaterialCenterOpening) await tx.itemMaterialCenterOpening.deleteMany({ where: { companyId: compId } }).catch(() => {});

        // 4. Item-dependent records (StockAlertItem, FeedbackItem, LoyaltyRule)
        const compItems = await tx.item.findMany({ where: { companyId: compId }, select: { itemCode: true } });
        const itemCodes = compItems.map(i => i.itemCode);
        if (itemCodes.length > 0) {
          if (tx.stockAlertItem) await tx.stockAlertItem.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => {});
          if (tx.feedbackItem) await tx.feedbackItem.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => {});
          if (tx.loyaltyRule) await tx.loyaltyRule.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => {});
        }

        // 5. Account-dependent records (CustomerLoyalty)
        const compAccs = await tx.account.findMany({ where: { companyId: compId }, select: { masterCode: true } });
        const accCodes = compAccs.map(a => a.masterCode);
        if (accCodes.length > 0) {
          if (tx.customerLoyalty) await tx.customerLoyalty.deleteMany({ where: { accountCode: { in: accCodes } } }).catch(() => {});
        }

        // 6. Accounts & Items
        if (tx.account) await tx.account.deleteMany({ where: { companyId: compId } }).catch(() => {});
        if (tx.item) await tx.item.deleteMany({ where: { companyId: compId } }).catch(() => {});

        // 7. Material Centers & Sync Logs
        if (tx.materialCenter) await tx.materialCenter.deleteMany({ where: { companyId: compId } }).catch(() => {});
        if (tx.syncLog) await tx.syncLog.deleteMany({ where: { companyCode: compCode } }).catch(() => {});

        // 8. Financial Years (wipe cached FY periods; fresh sync will rediscover)
        if (tx.financialYear) await tx.financialYear.deleteMany({ where: { companyId: compId } }).catch(() => {});

        await tx.$executeRawUnsafe('PRAGMA foreign_keys = ON;').catch(() => {});
      });

      console.log(`[ClearData] Company ${compCode} cleared. Starting full re-sync for ${compCode}...`);

      const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
      const folderPath  = settings?.targetFolderPath;
      const password    = settings?.dbPassword || 'ILoveMyINDIA';

      if (folderPath) {
        const engine = new SyncEngine(folderPath, password);
        engine.runSync(compCode, { mode: 'full' })
          .then(() => console.log(`[ClearData] Re-sync for ${compCode} completed successfully.`))
          .catch(err => console.error(`[ClearData] Re-sync for ${compCode} failed:`, err.message));
      }

      return res.json({
        success: true,
        message: `Synced records for "${targetCompany.name || compCode}" (${compCode}) have been cleared. A full re-sync has started in the background.`
      });
    }

    // ─────────────────────────────────────────────────────────────────────────────
    // CASE 2: Wipe ALL Companies Across System
    // ─────────────────────────────────────────────────────────────────────────────
    console.log('[ClearData] Wiping ALL companies and synced records from database...');

    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('PRAGMA foreign_keys = OFF;').catch(() => {});

      const tables = [
        'scheduledMessage',
        'loyaltyTransaction',
        'customerLoyalty',
        'loyaltyRule',
        'stockAlertItem',
        'stockAlertLog',
        'stockAlertRule',
        'feedbackItem',
        'transitSlip',
        'posSettlement',
        'voucherBillSundry',
        'voucherItem',
        'voucher',
        'batch',
        'itemMaterialCenterOpening',
        'item',
        'materialCenter',
        'account',
        'financialYear',
        'company'
      ];

      for (const t of tables) {
        if (tx[t] && typeof tx[t].deleteMany === 'function') {
          await tx[t].deleteMany({}).catch(e => console.warn(`[ClearData] Skipping ${t}:`, e.message));
        }
      }

      await tx.$executeRawUnsafe('PRAGMA foreign_keys = ON;').catch(() => {});
    });

    console.log('[ClearData] All data wiped. Starting full re-sync for all companies...');

    const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
    const folderPath     = settings?.targetFolderPath;
    const targetCompCode = companyCode || settings?.targetCompanyCode;
    const password       = settings?.dbPassword || 'ILoveMyINDIA';

    if (!folderPath) {
      return res.status(200).json({ success: true, message: 'All company data cleared. No saved folder path found — please run a manual sync from Settings.' });
    }

    const engine = new SyncEngine(folderPath, password);
    engine.runSync(targetCompCode, { mode: 'full' })
      .then(() => console.log('[ClearData] Full re-sync after clear completed successfully.'))
      .catch(err => console.error('[ClearData] Full re-sync after clear failed:', err.message));

    return res.json({ success: true, message: 'All company records cleared. Full re-sync has started in the background.' });
  } catch (error) {
    console.error('[ClearData] Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Settings - Sync Preferences (Auto-Sync)
router.get('/settings/preferences', async (req, res) => {
  try {
    let settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
    if (!settings) {
      settings = await prisma.syncSettings.create({ data: { id: 'default' } });
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/settings/preferences', async (req, res) => {
  try {
    const { autoSyncEnabled, autoBackupOnLogout, hideZeroTxnMasters, syncIntervalMinutes, targetFolderPath, targetCompanyCode } = req.body;
    
    const settings = await prisma.syncSettings.upsert({
      where: { id: 'default' },
      update: {
        autoSyncEnabled,
        ...(autoBackupOnLogout !== undefined ? { autoBackupOnLogout: Boolean(autoBackupOnLogout) } : {}),
        ...(hideZeroTxnMasters !== undefined ? { hideZeroTxnMasters: Boolean(hideZeroTxnMasters) } : {}),
        syncIntervalMinutes,
        targetFolderPath,
        targetCompanyCode
      },
      create: {
        id: 'default',
        autoSyncEnabled,
        autoBackupOnLogout: autoBackupOnLogout !== undefined ? Boolean(autoBackupOnLogout) : true,
        hideZeroTxnMasters: hideZeroTxnMasters !== undefined ? Boolean(hideZeroTxnMasters) : false,
        syncIntervalMinutes,
        targetFolderPath,
        targetCompanyCode
      }
    });
    
    if (targetFolderPath || targetCompanyCode) {
      try {
        const bdsWatcherService = require('../services/bdsWatcherService');
        bdsWatcherService.restart(targetFolderPath, targetCompanyCode).catch(() => {});
      } catch  {}
    }
    
    res.json(settings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Instant WhatsApp Voucher Share Endpoint
const voucherDashboardController = require('../controllers/voucherDashboardController');

router.post('/voucher/whatsapp/share', voucherDashboardController.shareVoucherWhatsApp);
router.get('/voucher/:id/pdf', voucherDashboardController.getVoucherPdf);
router.get('/voucher/:id', voucherDashboardController.getVoucherDetails);

// Item Ledger Modal API
const ledgerDashboardController = require('../controllers/ledgerDashboardController');

router.get('/item-ledger', ledgerDashboardController.getItemLedger);
router.get('/party-ledger', ledgerDashboardController.getPartyLedger);
router.post('/party-ledger/update-party-info', ledgerDashboardController.updatePartyInfo);

// ─── Party-Wise Net Sales Summary Route ────────────────────────────────────
router.get('/net-sales-summary', accountingDashboardController.getNetSalesSummary);
router.get('/outstanding', accountingDashboardController.getOutstanding);
router.get('/outstanding/bill-payables', accountingDashboardController.getBillPayables);
router.get('/outstanding/bill-receivables', accountingDashboardController.getBillReceivables);
router.get('/balance-sheet', accountingDashboardController.getBalanceSheet);

// POST send WhatsApp Payment Reminder for Outstanding Party
router.post('/outstanding/send-reminder', accountingDashboardController.sendReminder);

const itemDashboardController = require('../controllers/itemDashboardController');

router.get('/expiry-management', itemDashboardController.getExpiryManagement);
router.get('/items', itemDashboardController.getItems);
router.put('/items/:id/smart-message', itemDashboardController.updateSmartMessage);
router.put('/items/:id/opening-stock', itemDashboardController.updateOpeningStock);
router.get('/items/export-smart-messages', itemDashboardController.exportSmartMessages);
router.post('/items/import-smart-messages', upload.single('file'), itemDashboardController.importSmartMessages);
router.post('/items/:id/test-smart-message', itemDashboardController.testSmartMessage);

const smartMessageDashboardController = require('../controllers/smartMessageDashboardController');

router.get('/message-stats', smartMessageDashboardController.getMessageStats);
router.get('/message-logs', smartMessageDashboardController.getMessageLogs);
router.delete('/message-logs/all', smartMessageDashboardController.clearMessageLogs);
router.delete('/message-logs', smartMessageDashboardController.clearMessageLogs);
router.delete('/message-logs/:id', smartMessageDashboardController.deleteMessageLog);
router.get('/message-queue', smartMessageDashboardController.getMessageQueue);
router.post('/message-queue/send-now/:id', smartMessageDashboardController.sendNow);
router.post('/message-queue/send-all', smartMessageDashboardController.sendAll);
router.delete('/message-queue/all', smartMessageDashboardController.clearMessageQueue);
router.delete('/message-queue', smartMessageDashboardController.clearMessageQueue);
router.delete('/message-queue/:id', smartMessageDashboardController.deleteMessageQueueItem);


router.get('/party-analytics', partiesDashboardController.getPartyAnalytics);
router.get(['/accounts', '/parties'], partiesDashboardController.getAccounts);

router.get('/party-ledger/pdf', ledgerDashboardController.getPartyLedgerPdf);
router.post('/party-ledger/share', ledgerDashboardController.sharePartyLedger);

router.get('/item-ledger/pdf', ledgerDashboardController.getItemLedgerPdf);
router.post('/item-ledger/share', ledgerDashboardController.shareItemLedger);

router.post('/manufacturer-sales/whatsapp/share', salesDashboardController.shareManufacturerSales);

const crmController = require('../controllers/crmController');

router.get('/contact-manager', crmController.getContactManager);
router.get('/contact-manager/export', crmController.exportContactManager);
router.get('/contact-manager/export-google-csv', crmController.exportGoogleContactsCsv);

const settingsDashboardController = require('../controllers/settingsDashboardController');

router.get('/settings/local-ip', settingsDashboardController.getLocalIp);
router.get('/settings/terminal-logs', settingsDashboardController.getTerminalLogs);
router.post('/settings/terminal-logs/clear', settingsDashboardController.clearTerminalLogs);
router.get('/settings/server-status', settingsDashboardController.getServerStatus);
router.post('/settings/server/start-backend', settingsDashboardController.startBackend);
router.post('/settings/server/start-frontend', settingsDashboardController.startFrontend);
router.post('/settings/server/stop-all', settingsDashboardController.stopAll);
router.post('/settings/toggle-startup', settingsDashboardController.toggleStartup);
router.post('/settings/backup/create', settingsDashboardController.createBackup);
router.get('/settings/backup/list', settingsDashboardController.listBackups);
router.post('/settings/backup/restore', settingsDashboardController.restoreBackup);
router.get('/sync-health', settingsDashboardController.getSyncHealth);
router.get('/company-health-audit', settingsDashboardController.getCompanyHealthAudit);
router.get('/settings/activation-keys', settingsDashboardController.getActivationKeys);
router.post('/settings/generate-activation-key', settingsDashboardController.generateActivationKey);
router.post('/settings/build-exe', settingsDashboardController.buildExe);

// ─── Developer & Customer Feedback Module ────────────────────────────────────
let feedbackReportService = null;
try {
  feedbackReportService = require('../services/feedbackReportService');
} catch (e) {
  console.warn('[DashboardRoutes] feedbackReportService not loaded:', e.message);
}

router.get('/settings/feedback/config', async (req, res) => {
  try {
    if (!feedbackReportService) return res.status(503).json({ error: 'Feedback service unavailable' });
    const config = await feedbackReportService.getConfig();
    res.json(config);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/settings/feedback/config', async (req, res) => {
  try {
    if (!feedbackReportService) return res.status(503).json({ error: 'Feedback service unavailable' });
    const saved = await feedbackReportService.saveConfig(req.body);
    res.json({ success: true, ...saved });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/settings/feedback/recent-errors', async (req, res) => {
  try {
    if (!feedbackReportService) return res.json({ errors: [] });
    const errors = await feedbackReportService.getRecentErrors();
    res.json({ errors });
  } catch (err) {
    res.status(500).json({ errors: [], error: err.message });
  }
});

router.get('/settings/feedback/history', async (req, res) => {
  try {
    if (!feedbackReportService) return res.json({ history: [] });
    const history = await feedbackReportService.getHistory();
    res.json({ history });
  } catch (err) {
    res.status(500).json({ history: [], error: err.message });
  }
});

router.post('/settings/feedback/submit', async (req, res) => {
  try {
    if (!feedbackReportService) return res.status(503).json({ success: false, error: 'Feedback service unavailable' });
    const result = await feedbackReportService.submitFeedback(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, errorMessage: err.message, error: err.message });
  }
});

router.post('/settings/feedback/resend/:id', async (req, res) => {
  try {
    if (!feedbackReportService) return res.status(503).json({ success: false, error: 'Feedback service unavailable' });
    const result = await feedbackReportService.resendFeedback(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/settings/feedback/download/:id', async (req, res) => {
  try {
    if (!feedbackReportService) return res.status(503).send('Feedback service unavailable');
    const fileInfo = await feedbackReportService.getDownloadFilePath(req.params.id);
    if (!fileInfo || !fileInfo.filePath || !require('fs').existsSync(fileInfo.filePath)) {
      return res.status(404).send('Log file not found');
    }
    res.download(fileInfo.filePath, fileInfo.fileName || 'feedback_log.txt');
  } catch (err) {
    res.status(500).send('Error downloading log file: ' + err.message);
  }
});

router.fetchPartyLedgerData = require('../services/ledgerDashboardService').fetchPartyLedgerData;
module.exports = router;

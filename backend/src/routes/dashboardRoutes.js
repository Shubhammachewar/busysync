const { resolveCompanyAndFy, resolvePrimaryCompanyCode } = require('../utils/companyHelper');
const { roundCurrency } = require('../utils/precisionMath');
const { getDefaultBusyDataFolder, getDefaultBusyPassword } = require('../config/appConfig');
const { getCurrentIndianFy } = require('../utils/fyHelper');
const express = require('express');
const { getSharedPrisma } = require('../utils/prismaClient');
const { dashboardCacheMiddleware } = require('../utils/dashboardResponseCache');
const { AsyncLocalStorage } = require('async_hooks');
const { generatePartyLedgerPdf, generateItemLedgerPdf, generateGovernmentReportPdf } = require('../services/pdfService');
const pdfService = require('../services/pdfService');
const whatsappService = require('../services/whatsappService');
const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
const { calculateCashAndBankBalances } = require('../utils/cashHelper');
const { getSchedules, saveSchedule, deleteSchedule, deleteAllSchedules } = require('../utils/reportScheduleHelper');
const { isShopAddress, extractVillageFromName, resolveCleanAddress } = require('../utils/addressHelper');
const { resolvePreservedCompanyName, setCustomCompanyName, syncCompanyJsonName } = require('../utils/companyNameResolver');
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

const basePrisma = getSharedPrisma();
const prisma = basePrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const fyId = asyncLocalStorage.getStore();
        if (fyId && ['Voucher', 'VoucherItem', 'Batch'].includes(model)) {
          if (['findMany', 'findFirst', 'count', 'aggregate', 'groupBy'].includes(operation)) {
            args.where = { ...args.where, financialYearId: fyId };
          }
        }
        return query(args);
      }
    }
  }
});

const serverLogBuffer = [];
global.serverLogBuffer = serverLogBuffer;
const MAX_TERMINAL_LOGS = 400;

function pushTerminalLog(level, args) {
  const time = new Date().toLocaleTimeString('en-IN', { hour12: false });
  const msg = args.map(a => {
    if (typeof a === 'object' && a !== null) {
      try { return JSON.stringify(a); } catch { return String(a); }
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

console.log = function (...args) {
  origLog.apply(console, args);
  pushTerminalLog('INFO', args);
};
console.error = function (...args) {
  origErr.apply(console, args);
  pushTerminalLog('ERROR', args);
};
console.warn = function (...args) {
  origWarn.apply(console, args);
  pushTerminalLog('WARN', args);
};

console.log("[System] Log interceptor mounted successfully. Ready for incoming traffic.");

// Middleware to resolve active company and FY context for all queries
router.use(async (req, res, next) => {
  try {
    req.resolved = await resolveCompanyAndFy(basePrisma, req.query, req);
  } catch {
    req.resolved = { companyId: null, financialYearId: null, companyFyIds: [], accountWhere: {}, itemWhere: {}, batchWhere: {}, voucherWhere: {} };
  }
  next();
});

// Fast TTL response cache for read-only analytics endpoints (auto-invalidated on sync)
router.use(dashboardCacheMiddleware());

const sanitizeId = (id) => String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');

function getRawFyWhere(req) {
  const resolved = req.resolved || {};
  const fyId = (req.query && (req.query.financialYearId || req.query.fyId)) || resolved.financialYearId;

  if (fyId && fyId !== 'all' && fyId !== 'ALL' && (!resolved.companyFyIds || resolved.companyFyIds.length === 0 || resolved.companyFyIds.includes(fyId))) {
    const cleanFyId = sanitizeId(fyId);
    return cleanFyId ? `v.financialYearId = '${cleanFyId}'` : '1=0';
  }

  if (resolved.companyFyIds && resolved.companyFyIds.length > 0) {
    const listStr = resolved.companyFyIds.map(id => `'${sanitizeId(id)}'`).filter(Boolean).join(',');
    return listStr ? `v.financialYearId IN (${listStr})` : '1=0';
  }

  if (resolved.companyId) {
    const cleanCompanyId = sanitizeId(resolved.companyId);
    return cleanCompanyId ? `v.financialYearId IN (SELECT id FROM FinancialYear WHERE companyId = '${cleanCompanyId}')` : '1=0';
  }

  return '1=0';
}

function parseDateRangeFilter(reqQuery, resolved = null) {
  const { duration, startDate, endDate } = reqQuery || {};
  const filter = {};
  const now = new Date();
  const dUpper = String(duration || '').toUpperCase();

  if (dUpper === 'TODAY') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'YESTERDAY') {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const start = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 0, 0, 0, 0);
    const end = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_7_DAYS' || dUpper === 'LAST_7') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_30_DAYS' || dUpper === 'LAST_30') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'THIS_MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_3M' || dUpper === 'LAST_3_MONTHS') {
    const start = new Date(now);
    start.setMonth(now.getMonth() - 3);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'LAST_6M' || dUpper === 'LAST_6_MONTHS') {
    const start = new Date(now);
    start.setMonth(now.getMonth() - 6);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if (dUpper === 'THIS_YEAR' || dUpper === 'THIS_FY') {
    const curYr = now.getFullYear();
    const startYr = now.getMonth() >= 3 ? curYr : curYr - 1;
    const start = new Date(startYr, 3, 1, 0, 0, 0, 0);
    const end = new Date(startYr + 1, 2, 31, 23, 59, 59, 999);
    filter.date = { gte: start, lte: end };
  } else if ((dUpper === 'CUSTOM' || !duration || dUpper === '') && (startDate || endDate)) {
    const dateRange = {};
    if (startDate && typeof startDate === 'string' && startDate.trim()) {
      const cleanStart = startDate.trim();
      let sDate;
      if (cleanStart.length === 10 && cleanStart.includes('-')) {
        const [y, m, d] = cleanStart.split('-').map(Number);
        sDate = new Date(y, m - 1, d, 0, 0, 0, 0);
      } else {
        sDate = new Date(cleanStart);
      }
      if (!isNaN(sDate.getTime())) {
        dateRange.gte = sDate;
      }
    }
    if (endDate && typeof endDate === 'string' && endDate.trim()) {
      const cleanEnd = endDate.trim();
      let eDate;
      if (cleanEnd.length === 10 && cleanEnd.includes('-')) {
        const [y, m, d] = cleanEnd.split('-').map(Number);
        eDate = new Date(y, m - 1, d, 23, 59, 59, 999);
      } else {
        eDate = new Date(cleanEnd);
      }
      if (!isNaN(eDate.getTime())) {
        dateRange.lte = eDate;
      }
    }
    if (Object.keys(dateRange).length > 0) {
      filter.date = dateRange;
    }
  }

  const compId = (resolved && resolved.companyId) || (reqQuery && (reqQuery.companyId || reqQuery.companyCode));
  const compFyIds = (resolved && resolved.companyFyIds) || [];
  let fyId = (reqQuery && (reqQuery.financialYearId || reqQuery.fyId)) || (resolved && resolved.financialYearId);

  // Validate that requested fyId actually belongs to this company
  if (fyId && compFyIds.length > 0 && !compFyIds.includes(fyId)) {
    fyId = null;
  }

  if (fyId && fyId !== 'all' && fyId !== 'ALL') {
    filter.financialYearId = fyId;
  } else if (compFyIds.length > 0) {
    filter.financialYearId = { in: compFyIds };
  } else if (compId) {
    filter.financialYear = { companyId: compId };
  } else {
    filter.financialYearId = 'NO_COMPANY_MATCH';
  }

  return filter;
}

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

  const mobile = (vch.mobileNo && vch.mobileNo.trim()) || (partyAcc?.mobileNo && partyAcc.mobileNo.trim()) || '';
  const isCashPartyAcc = partyAcc?.masterCode === '1' || (partyAcc?.parentGrp || '').toLowerCase().includes('cash');
  const address = resolveCleanAddress({
    accountAddress: !isCashPartyAcc ? partyAcc?.address : null,
    voucherAddress: vch.address,
    partyName: name
  });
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
    const itemFilter = companyId ? { companyId } : {};
    const voucherFilter = companyId ? { financialYear: { companyId } } : {};

    const mobileOrConditions = [{ mobileNo: { contains: query } }];
    if (hasDigits && queryDigits !== query) {
      mobileOrConditions.push({ mobileNo: { contains: queryDigits } });
    }

    // 1. Search Account Master (name + mobile)
    const [nameMatches, mobileMatches, voucherPartyMatches, voucherMobileMatches] = await Promise.all([
      prisma.account.findMany({
        where: { ...accountFilter, name: { contains: query } },
        take: 15,
        select: {
          id: true,
          masterCode: true,
          name: true,
          mobileNo: true,
          address: true,
          parentGrp: true,
          openingBal: true,
          gstNo: true
        }
      }),
      prisma.account.findMany({
        where: { ...accountFilter, OR: mobileOrConditions },
        take: 10,
        select: {
          id: true,
          masterCode: true,
          name: true,
          mobileNo: true,
          address: true,
          parentGrp: true,
          openingBal: true,
          gstNo: true
        }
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
      const activeFy = await prisma.financialYear.findFirst({
        where: companyId ? { companyId } : {},
        orderBy: { folderName: 'desc' }
      });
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
      const cleanAccAddr = resolveCleanAddress({
        accountAddress: a.address,
        partyName: a.name
      });
      customers.push({
        accountCode: a.masterCode,
        name: a.name,
        mobileNo: a.mobileNo || '',
        address: cleanAccAddr,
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
      const cleanVchAddr = resolveCleanAddress({
        voucherAddress: v.address,
        partyName: pName
      });

      if (!billingCustomerMap.has(groupKey)) {
        billingCustomerMap.set(groupKey, {
          accountCode: effectiveCode,
          name: pName || `Customer (${pMob})`,
          mobileNo: pMob,
          address: cleanVchAddr,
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
        if (!item.address && cleanVchAddr) item.address = cleanVchAddr;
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
        address: party.address || resolveCleanAddress({ voucherAddress: v.address, partyName: party.name || v.partyName })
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
const profitabilityController = require('../controllers/profitabilityController');

// 8. Profit & Loss
router.get('/pnl', accountingDashboardController.getPnl);

// 8.1 Business Intelligence & Profitability Suite (Product, Category, Customer LTV, Dead Stock)
router.get('/profitability/summary', profitabilityController.getSummary);
router.get('/profitability/products', profitabilityController.getProducts);
router.get('/profitability/categories', profitabilityController.getCategories);
router.get('/profitability/customers', profitabilityController.getCustomers);
router.get('/profitability/dead-stock', profitabilityController.getDeadStock);
router.get('/profitability/export-excel', profitabilityController.exportExcel);
router.post('/profitability/export-excel', profitabilityController.exportExcel);
router.post('/profitability/whatsapp-digest', profitabilityController.shareWhatsAppDigest);

// 8.2 Vyapaar Credit Score & Bad Debt Shield Engine (0-900 Credit Rating & Risk Control)
const vyapaarCreditController = require('../controllers/vyapaarCreditController');
router.get('/credit-score/summary', vyapaarCreditController.getSummary);
router.get('/credit-score/customers', vyapaarCreditController.getCustomers);
router.get('/credit-score/customer/:accountCode', vyapaarCreditController.getCustomerProfile);
router.get('/credit-score/check/:accountCode', vyapaarCreditController.checkPartyStatus);
router.post('/credit-score/override', vyapaarCreditController.updateOverride);
router.post('/credit-score/whatsapp-advisory', vyapaarCreditController.sendWhatsAppAdvisory);
router.get('/credit-score/export-excel', vyapaarCreditController.exportExcel);
router.post('/credit-score/export-excel', vyapaarCreditController.exportExcel);

// 10. Cash Flow Dashboard & Statement Analytics
router.get('/cash-flow', accountingDashboardController.getCashFlow);

// Day Book — all vouchers for a date range
router.get('/day-book', async (req, res) => {
  try {
    const { date, startDate, endDate, type, financialYearId } = req.query;

    let where = {};
    if (financialYearId && financialYearId.toUpperCase() !== 'ALL' && (!req.resolved?.companyFyIds || req.resolved.companyFyIds.length === 0 || req.resolved.companyFyIds.includes(financialYearId))) {
      where.financialYearId = financialYearId;
    } else if (req.resolved?.companyFyIds?.length > 0) {
      where.financialYearId = { in: req.resolved.companyFyIds };
    } else if (req.resolved?.companyId) {
      where.financialYear = { companyId: req.resolved.companyId };
    } else {
      where.financialYearId = 'NO_COMPANY_MATCH';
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
      if (endDate) where.date.lte = toUtcDayEnd(endDate);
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

    // Fallback: If 0 vouchers found with a specific FY constraint, but date was provided, try across all FYs of this company
    if (vouchers.length === 0 && where.financialYearId && typeof where.financialYearId === 'string' && req.resolved?.companyFyIds?.length > 0) {
      const fallbackWhere = { ...where, financialYearId: { in: req.resolved.companyFyIds } };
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
      summary[r.type].total = roundCurrency(summary[r.type].total + r.amount);
    });

    return res.json({ rows, summary: Object.values(summary), total: rows.length });
  } catch (err) {
    console.error('[DayBook]', err);
    res.status(500).json({ error: err.message });
  }
});

// Day-Wise Full Day Sales - Periodical sales summary aggregated by date
router.get('/daywise-sales', async (req, res) => {
  try {
    const { startDate, endDate, financialYearId } = req.query;

    const toUtcDayStart = (dateStr) => new Date(dateStr + 'T00:00:00+05:30');
    const toUtcDayEnd = (dateStr) => new Date(dateStr + 'T23:59:59.999+05:30');

    // Default period: Last 30 days if not provided
    const now = new Date();
    const defaultEndStr = new Date(now.getTime() + (5.5 * 3600 * 1000)).toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(now.getTime() - (29 * 24 * 3600 * 1000) + (5.5 * 3600 * 1000));
    const defaultStartStr = thirtyDaysAgo.toISOString().slice(0, 10);

    const effectiveStartDate = startDate || defaultStartStr;
    const effectiveEndDate = endDate || defaultEndStr;

    let where = {
      type: 'SALES',
      date: {
        gte: toUtcDayStart(effectiveStartDate),
        lte: toUtcDayEnd(effectiveEndDate)
      }
    };

    if (financialYearId && financialYearId.toUpperCase() !== 'ALL' && (!req.resolved?.companyFyIds || req.resolved.companyFyIds.length === 0 || req.resolved.companyFyIds.includes(financialYearId))) {
      where.financialYearId = financialYearId;
    } else if (req.resolved?.companyFyIds?.length > 0) {
      where.financialYearId = { in: req.resolved.companyFyIds };
    } else if (req.resolved?.companyId) {
      where.financialYear = { companyId: req.resolved.companyId };
    } else {
      where.financialYearId = 'NO_COMPANY_MATCH';
    }

    let vouchers = await prisma.voucher.findMany({
      where,
      orderBy: { date: 'desc' },
      select: {
        id: true,
        vchNo: true,
        date: true,
        totalAmt: true,
        accountCode: true,
        accountCode2: true,
        partyName: true,
        posSettlement: {
          select: {
            cashAmt: true
          }
        }
      }
    });

    // Fallback: If 0 vouchers found with a specific FY constraint, try across company FYs
    if (vouchers.length === 0 && where.financialYearId && typeof where.financialYearId === 'string' && req.resolved?.companyFyIds?.length > 0) {
      const fallbackWhere = { ...where, financialYearId: { in: req.resolved.companyFyIds } };
      vouchers = await prisma.voucher.findMany({
        where: fallbackWhere,
        orderBy: { date: 'desc' },
        select: {
          id: true,
          vchNo: true,
          date: true,
          totalAmt: true,
          accountCode: true,
          accountCode2: true,
          partyName: true,
          posSettlement: {
            select: {
              cashAmt: true
            }
          }
        }
      });
    }

    const dayMap = new Map();
    vouchers.forEach(v => {
      const istDate = new Date(v.date.getTime() + (5.5 * 3600 * 1000)).toISOString().slice(0, 10);
      if (!dayMap.has(istDate)) {
        dayMap.set(istDate, {
          date: istDate,
          saleAmount: 0,
          billCount: 0,
          cashSaleAmount: 0,
          creditSaleAmount: 0,
          vouchers: []
        });
      }
      const dayData = dayMap.get(istDate);
      const amt = Math.abs(Number(v.totalAmt) || 0);
      dayData.saleAmount = roundCurrency(dayData.saleAmount + amt);
      dayData.billCount += 1;

      const partyNameLower = (v.partyName || '').toLowerCase();
      const isCashParty = partyNameLower.includes('cash') || partyNameLower.includes('counter');
      const isCash = v.accountCode === '1' || isCashParty || (v.posSettlement && Number(v.posSettlement.cashAmt) > 0);
      const cashAmt = v.posSettlement && Number(v.posSettlement.cashAmt) > 0
        ? Math.min(amt, Number(v.posSettlement.cashAmt))
        : (isCash ? amt : 0);
      const creditAmt = Math.max(0, amt - cashAmt);

      dayData.cashSaleAmount = roundCurrency(dayData.cashSaleAmount + cashAmt);
      dayData.creditSaleAmount = roundCurrency(dayData.creditSaleAmount + creditAmt);

      if (dayData.vouchers.length < 5) {
        dayData.vouchers.push({
          id: v.id,
          vchNo: v.vchNo,
          partyName: v.partyName,
          amount: amt
        });
      }
    });

    const daywiseSales = Array.from(dayMap.values()).map(d => {
      const dt = new Date(d.date + 'T00:00:00');
      const dayOfWeek = dt.toLocaleDateString('en-IN', { weekday: 'short' });
      const formattedDate = dt.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
      return {
        ...d,
        dayOfWeek,
        formattedDate,
        avgBillAmount: d.billCount > 0 ? roundCurrency(d.saleAmount / d.billCount) : 0
      };
    }).sort((a, b) => b.date.localeCompare(a.date)); // Newest date first

    let totalPeriodSales = 0;
    let totalInvoices = 0;
    let totalCashSales = 0;
    let totalCreditSales = 0;
    let peakDay = null;

    daywiseSales.forEach(d => {
      totalPeriodSales = roundCurrency(totalPeriodSales + d.saleAmount);
      totalInvoices += d.billCount;
      totalCashSales = roundCurrency(totalCashSales + d.cashSaleAmount);
      totalCreditSales = roundCurrency(totalCreditSales + d.creditSaleAmount);

      if (!peakDay || d.saleAmount > peakDay.saleAmount) {
        peakDay = { date: d.date, formattedDate: d.formattedDate, saleAmount: d.saleAmount, billCount: d.billCount };
      }
    });

    const activeDaysCount = daywiseSales.length;
    const avgDailySale = activeDaysCount > 0 ? roundCurrency(totalPeriodSales / activeDaysCount) : 0;
    const avgBillValue = totalInvoices > 0 ? roundCurrency(totalPeriodSales / totalInvoices) : 0;

    return res.json({
      success: true,
      period: {
        startDate: effectiveStartDate,
        endDate: effectiveEndDate
      },
      summary: {
        totalPeriodSales,
        totalInvoices,
        activeDaysCount,
        avgDailySale,
        avgBillValue,
        totalCashSales,
        totalCreditSales,
        peakDay
      },
      daywiseSales
    });
  } catch (err) {
    console.error('[DayWiseSales]', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/dashboards/daywise-sales/pdf - Generate executive PDF statement of Day-Wise Sales
router.get('/daywise-sales/pdf', async (req, res) => {
  try {
    const { startDate, endDate, financialYearId } = req.query;

    const toUtcDayStart = (dateStr) => new Date(dateStr + 'T00:00:00+05:30');
    const toUtcDayEnd = (dateStr) => new Date(dateStr + 'T23:59:59.999+05:30');

    const now = new Date();
    const defaultEndStr = new Date(now.getTime() + (5.5 * 3600 * 1000)).toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(now.getTime() - (29 * 24 * 3600 * 1000) + (5.5 * 3600 * 1000));
    const defaultStartStr = thirtyDaysAgo.toISOString().slice(0, 10);

    const effectiveStartDate = startDate || defaultStartStr;
    const effectiveEndDate = endDate || defaultEndStr;

    let where = {
      type: 'SALES',
      date: {
        gte: toUtcDayStart(effectiveStartDate),
        lte: toUtcDayEnd(effectiveEndDate)
      }
    };

    if (financialYearId && financialYearId.toUpperCase() !== 'ALL' && (!req.resolved?.companyFyIds || req.resolved.companyFyIds.length === 0 || req.resolved.companyFyIds.includes(financialYearId))) {
      where.financialYearId = financialYearId;
    } else if (req.resolved?.companyFyIds?.length > 0) {
      where.financialYearId = { in: req.resolved.companyFyIds };
    } else if (req.resolved?.companyId) {
      where.financialYear = { companyId: req.resolved.companyId };
    } else {
      where.financialYearId = 'NO_COMPANY_MATCH';
    }

    let vouchers = await prisma.voucher.findMany({
      where,
      orderBy: { date: 'desc' },
      select: {
        id: true,
        vchNo: true,
        date: true,
        totalAmt: true
      }
    });

    if (vouchers.length === 0 && where.financialYearId && typeof where.financialYearId === 'string' && req.resolved?.companyFyIds?.length > 0) {
      const fallbackWhere = { ...where, financialYearId: { in: req.resolved.companyFyIds } };
      vouchers = await prisma.voucher.findMany({
        where: fallbackWhere,
        orderBy: { date: 'desc' },
        select: {
          id: true,
          vchNo: true,
          date: true,
          totalAmt: true
        }
      });
    }

    const dayMap = new Map();
    vouchers.forEach(v => {
      const istDate = new Date(v.date.getTime() + (5.5 * 3600 * 1000)).toISOString().slice(0, 10);
      if (!dayMap.has(istDate)) {
        dayMap.set(istDate, {
          date: istDate,
          saleAmount: 0,
          billCount: 0
        });
      }
      const dayData = dayMap.get(istDate);
      const amt = Math.abs(Number(v.totalAmt) || 0);
      dayData.saleAmount = roundCurrency(dayData.saleAmount + amt);
      dayData.billCount += 1;
    });

    const daywiseSales = Array.from(dayMap.values()).map(d => {
      const dt = new Date(d.date + 'T00:00:00');
      const dayOfWeek = dt.toLocaleDateString('en-IN', { weekday: 'short' });
      const formattedDate = dt.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
      return {
        ...d,
        dayOfWeek,
        formattedDate,
        avgBillAmount: d.billCount > 0 ? roundCurrency(d.saleAmount / d.billCount) : 0
      };
    }).sort((a, b) => b.date.localeCompare(a.date));

    let totalPeriodSales = 0;
    let totalInvoices = 0;
    let peakDay = null;

    daywiseSales.forEach(d => {
      totalPeriodSales = roundCurrency(totalPeriodSales + d.saleAmount);
      totalInvoices += d.billCount;
      if (!peakDay || d.saleAmount > peakDay.saleAmount) {
        peakDay = { date: d.date, formattedDate: d.formattedDate, saleAmount: d.saleAmount, billCount: d.billCount };
      }
    });

    const activeDaysCount = daywiseSales.length;
    const avgDailySale = activeDaysCount > 0 ? roundCurrency(totalPeriodSales / activeDaysCount) : 0;
    const avgBillValue = totalInvoices > 0 ? roundCurrency(totalPeriodSales / totalInvoices) : 0;

    const { pdfBuffer } = await pdfService.generateDaywiseSalesPdf({
      daywiseSales,
      effectiveStartDate,
      effectiveEndDate,
      totalPeriodSales,
      activeDaysCount,
      avgDailySale,
      totalInvoices,
      avgBillValue,
      peakDay,
      companyId: req.resolved?.companyId
    });

    const fileName = `DayWise_Sales_${effectiveStartDate}_to_${effectiveEndDate}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    console.error('[DayWiseSalesPdf]', err);
    res.status(500).json({ error: err.message });
  }
});



// Settings - Get Synced Companies (Enriched with Software Source: BUSY, TALLY, ADV)
const companyMetaCache = new Map();
const COMPANY_META_CACHE_TTL = 60000; // 60s in-memory cache to avoid disk reads

router.get('/settings/companies', async (req, res) => {
  try {
    const companies = await prisma.company.findMany({
      include: {
        financialYears: true
      },
      orderBy: { name: 'asc' }
    });

    const rootDataDir = path.resolve(__dirname, '../../data');
    const now = Date.now();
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

      const cachedMeta = companyMetaCache.get(c.companyCode);
      if (cachedMeta && (now - cachedMeta.time < COMPANY_META_CACHE_TTL)) {
        if (cachedMeta.meta.ProductName) softwareLabel = cachedMeta.meta.ProductName;
        if (cachedMeta.meta.Source === 'TALLY_PRIME') software = 'TALLY';
        if (cachedMeta.meta.Source === 'PFA_91') software = 'ADV';
      } else {
        try {
          const metaPath = path.join(rootDataDir, c.companyCode, 'company.json');
          if (fs.existsSync(metaPath)) {
            const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
            companyMetaCache.set(c.companyCode, { time: now, meta });
            if (meta.ProductName) softwareLabel = meta.ProductName;
            if (meta.Source === 'TALLY_PRIME') software = 'TALLY';
            if (meta.Source === 'PFA_91') software = 'ADV';
          }
        } catch (_) { }
      }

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

// Open local folder in Windows Explorer
router.post('/settings/open-explorer', (req, res) => {
  try {
    const fsLocal = require('fs');
    const rawPath = String(req.body?.targetPath || '').trim();
    if (!rawPath) {
      return res.status(400).json({ success: false, error: 'Target folder path is required' });
    }
    let resolvedPath = path.resolve(rawPath);
    if (!fsLocal.existsSync(resolvedPath)) {
      const parentDir = path.dirname(resolvedPath);
      if (parentDir && fsLocal.existsSync(parentDir)) {
        resolvedPath = parentDir;
      } else {
        return res.status(404).json({ success: false, error: `Folder not found: ${resolvedPath}` });
      }
    } else if (fsLocal.statSync(resolvedPath).isFile()) {
      resolvedPath = path.dirname(resolvedPath);
    }

    if (process.platform === 'win32') {
      child_process.execFile('explorer.exe', [resolvedPath], { windowsHide: false }, () => {});
    } else {
      const opener = process.platform === 'darwin' ? 'open' : 'xdg-open';
      child_process.execFile(opener, [resolvedPath], () => {});
    }

    return res.json({
      success: true,
      message: `Opened ${resolvedPath} in Explorer`,
      path: resolvedPath
    });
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
    } else if (sType === 'VYAPAR') {
      result = await MultiSoftwareDirectoryService.scanVyaparDirectory(targetPath);
    } else if (sType === 'MARG') {
      result = await MultiSoftwareDirectoryService.scanMargDirectory(targetPath);
    } else if (sType === 'MYBILLBOOK') {
      result = await MultiSoftwareDirectoryService.scanMyBillBookDirectory(targetPath);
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
      } else if (software === 'VYAPAR') {
        const vyaparScan = await MultiSoftwareDirectoryService.scanVyaparDirectory(folderPath);
        candidateCompanies = vyaparScan.companies || [];
      } else if (software === 'MARG') {
        const margScan = await MultiSoftwareDirectoryService.scanMargDirectory(folderPath);
        candidateCompanies = margScan.companies || [];
      } else if (software === 'MYBILLBOOK') {
        const mbbScan = await MultiSoftwareDirectoryService.scanMyBillBookDirectory(folderPath);
        candidateCompanies = mbbScan.companies || [];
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
    const cleanCode = String(companyCode).trim().toUpperCase();
    const updateData = {};
    if (name && name.trim()) updateData.name = name.trim();
    if (gstin !== undefined) updateData.gstin = gstin ? gstin.trim() : null;
    if (address !== undefined) updateData.address = address ? address.trim() : null;

    const updated = await prisma.company.update({
      where: { companyCode: cleanCode },
      data: updateData
    });

    if (updateData.name) {
      setCustomCompanyName(cleanCode, updateData.name);
      syncCompanyJsonName(cleanCode, updateData.name);
      await prisma.syncSettings.updateMany({
        where: { id: 'default', targetCompanyCode: cleanCode },
        data: { companyName: updateData.name }
      }).catch(() => {});
    }
    companyMetaCache.delete(cleanCode);
    try { require('./authRoutes').invalidateCompaniesCache?.(); } catch (_) {}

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
      await tx.$executeRawUnsafe('PRAGMA foreign_keys = OFF;').catch(() => { });

      if (fyIds.length > 0) {
        if (tx.voucherBillSundry) await tx.voucherBillSundry.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => { });
        if (tx.posSettlement) await tx.posSettlement.deleteMany({ where: { voucher: { financialYearId: { in: fyIds } } } }).catch(() => { });
        if (tx.voucherItem) await tx.voucherItem.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => { });
        await tx.voucher.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => { });
      }

      if (tx.batch) await tx.batch.deleteMany({ where: { companyId: compId } }).catch(() => { });
      if (tx.itemMaterialCenterOpening) await tx.itemMaterialCenterOpening.deleteMany({ where: { companyId: compId } }).catch(() => { });

      const compItems = await tx.item.findMany({ where: { companyId: compId }, select: { itemCode: true } });
      const itemCodes = compItems.map(i => i.itemCode);
      if (itemCodes.length > 0) {
        if (tx.stockAlertItem) await tx.stockAlertItem.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => { });
        if (tx.feedbackItem) await tx.feedbackItem.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => { });
        if (tx.loyaltyRule) await tx.loyaltyRule.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => { });
      }

      const compAccs = await tx.account.findMany({ where: { companyId: compId }, select: { masterCode: true } });
      const accCodes = compAccs.map(a => a.masterCode);
      if (accCodes.length > 0) {
        if (tx.customerLoyalty) await tx.customerLoyalty.deleteMany({ where: { accountCode: { in: accCodes } } }).catch(() => { });
      }

      if (tx.account) await tx.account.deleteMany({ where: { companyId: compId } }).catch(() => { });
      if (tx.item) await tx.item.deleteMany({ where: { companyId: compId } }).catch(() => { });
      if (tx.materialCenter) await tx.materialCenter.deleteMany({ where: { companyId: compId } }).catch(() => { });
      if (tx.syncLog) await tx.syncLog.deleteMany({ where: { companyCode: compCode } }).catch(() => { });
      if (tx.financialYear) await tx.financialYear.deleteMany({ where: { companyId: compId } }).catch(() => { });
      await tx.company.delete({ where: { id: compId } });

      await tx.$executeRawUnsafe('PRAGMA foreign_keys = ON;').catch(() => { });
    });

    return res.json({ success: true, message: `Company "${company.name || compCode}" [${compCode}] removed from workspace.` });
  } catch (error) {
    console.error('Delete company error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

const BusyReaderService = require('../services/busyReader');

// Unified Multi-ERP Onboarding Scan (Busy, AdvPACK/PFA, Tally, Marg, Vyapar, myBillBook)
router.post('/settings/onboarding-scan', async (req, res) => {
  try {
    const result = await MultiSoftwareDirectoryService.scanAllSoftwares();
    return res.json(result);
  } catch (err) {
    console.error('[OnboardingScan] Error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Unified Multi-ERP Onboarding Link + Initial Sync + Proof Summary
router.post('/settings/onboarding-sync', async (req, res) => {
  try {
    const { software = 'BUSY', folderPath = '', companyCode = '', busyPassword = '' } = req.body || {};
    const sw = String(software || 'BUSY').trim().toUpperCase();
    const cleanPath = String(folderPath || '').trim();

    if (sw !== 'TALLY' && (!cleanPath || !fs.existsSync(cleanPath))) {
      return res.status(400).json({ success: false, error: `Data directory not found: "${cleanPath}"` });
    }

    // 1. Persist configured directory & optional Busy password
    const dirKeyMap = { BUSY: 'busy', ADV: 'adv', TALLY: 'tally', MARG: 'marg', VYAPAR: 'vyapar', MYBILLBOOK: 'mybillbook' };
    const dirKey = dirKeyMap[sw];
    if (dirKey && cleanPath) {
      MultiSoftwareDirectoryService.saveDirectories({ [dirKey]: { path: cleanPath, enabled: true } });
    }

    if (sw === 'BUSY' && busyPassword) {
      await prisma.syncSettings.upsert({
        where: { id: 'default' },
        update: { targetFolderPath: cleanPath, dbPassword: busyPassword },
        create: { id: 'default', targetFolderPath: cleanPath, dbPassword: busyPassword }
      }).catch(() => {});
    }

    // 2. Execute Initial Sync based on ERP type
    let targetCode = String(companyCode || '').trim().toUpperCase();
    let syncOutcome = null;

    if (sw === 'ADV') {
      const advFolder = fs.existsSync(path.join(__dirname, '../../AdvPack'))
        ? path.join(__dirname, '../../AdvPack')
        : path.join(__dirname, '../../../Adv');
      const { AdvSyncEngine } = require(advFolder);
      const engine = new AdvSyncEngine({ folderPath: cleanPath });
      syncOutcome = await engine.runSync({
        folderPath: cleanPath,
        ...(targetCode ? { targetCompanyCode: targetCode } : {})
      });
      if (!targetCode && syncOutcome?.results?.[0]?.companyCode) {
        targetCode = syncOutcome.results[0].companyCode;
      }
    } else if (sw === 'BUSY') {
      const reader = new BusyReaderService(cleanPath);
      const discovered = await reader.scanDataFolder();
      if (!Array.isArray(discovered) || discovered.length === 0) {
        return res.status(404).json({ success: false, error: `No Busy company folders (.bds) found inside "${cleanPath}".` });
      }
      if (!targetCode) targetCode = String(discovered[0].companyCode).trim().toUpperCase();

      const SyncEngine = require('../services/syncEngine');
      const resolvedPwd = busyPassword || getDefaultBusyPassword();
      const engine = new SyncEngine(cleanPath, resolvedPwd);
      await engine.runSync(targetCode, { mode: 'full' });
      syncOutcome = { success: true, companyCode: targetCode };
    } else {
      let scanRes;
      if (sw === 'TALLY') scanRes = await MultiSoftwareDirectoryService.scanTally({ path: cleanPath });
      else if (sw === 'MARG') scanRes = await MultiSoftwareDirectoryService.scanMargDirectory(cleanPath);
      else if (sw === 'VYAPAR') scanRes = await MultiSoftwareDirectoryService.scanVyaparDirectory(cleanPath);
      else if (sw === 'MYBILLBOOK') scanRes = await MultiSoftwareDirectoryService.scanMyBillBookDirectory(cleanPath);
      else scanRes = await MultiSoftwareDirectoryService.scanAllSoftwares();

      const companiesList = scanRes?.companies || [];
      if (companiesList.length === 0) {
        return res.status(404).json({ success: false, error: `No ${sw} companies detected at "${cleanPath}".` });
      }
      const reg = await MultiSoftwareDirectoryService.autoRegisterCompanies(companiesList);
      if (!targetCode && reg?.registered?.[0]?.companyCode) {
        targetCode = reg.registered[0].companyCode;
      }
      syncOutcome = { success: true, registered: reg.count };
    }

    // 3. Build immediate sync proof & profile auto-fill payload
    const dbComp = await prisma.company.findFirst({
      where: targetCode ? { companyCode: targetCode } : {},
      orderBy: { updatedAt: 'desc' },
      include: { financialYears: { orderBy: { startDate: 'desc' } } }
    });

    if (!dbComp) {
      return res.status(500).json({ success: false, error: 'Sync finished but company record could not be loaded.' });
    }

    const latestFyId = dbComp.financialYears?.[0]?.id || null;
    const [accountsCount, itemsCount, vouchersCount, cashBank, settingRow] = await Promise.all([
      prisma.account.count({ where: { companyId: dbComp.id } }).catch(() => 0),
      prisma.item.count({ where: { companyId: dbComp.id } }).catch(() => 0),
      latestFyId ? prisma.voucher.count({ where: { financialYearId: latestFyId } }).catch(() => 0) : 0,
      calculateCashAndBankBalances(prisma, dbComp.id, latestFyId ? [latestFyId] : []).catch(() => ({ closingCash: 0 })),
      prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null)
    ]);

    return res.json({
      success: true,
      software: sw,
      syncOutcome,
      company: dbComp,
      proof: {
        companyId: dbComp.id,
        companyCode: dbComp.companyCode,
        companyName: dbComp.name,
        gstin: dbComp.gstin || '',
        address: dbComp.address || '',
        phone: dbComp.phone || settingRow?.busyShopPhone || '',
        financialYear: dbComp.financialYears?.[0]?.folderName || '',
        accountsCount,
        itemsCount,
        vouchersCount,
        cashInHand: cashBank?.closingCash || 0
      }
    });
  } catch (err) {
    console.error('[OnboardingSync] Error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Settings - Auto-Detect BUSY ERP Data Directories across System Drives (GET/POST)
router.all('/settings/auto-detect-busy', async (req, res) => {
  try {
    const testedPaths = new Set();
    const candidates = [];

    // 1. Check saved paths from SyncSettings and MultiSoftwareDirectoryService
    try {
      const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
      if (syncSetting?.targetFolderPath) testedPaths.add(syncSetting.targetFolderPath);
    } catch (_) {}

    try {
      const dirs = MultiSoftwareDirectoryService.getDirectories();
      if (dirs?.busy?.path) testedPaths.add(dirs.busy.path);
    } catch (_) {}

    // 2. Add common default Busy ERP paths across Windows drives
    const commonDrives = ['C:', 'D:', 'E:', 'F:'];
    for (const drv of commonDrives) {
      testedPaths.add(`${drv}\\Busy Data`);
      testedPaths.add(`${drv}\\BUSYW\\Data`);
      testedPaths.add(`${drv}\\BUSYW`);
      testedPaths.add(`${drv}\\BUSY18\\Data`);
      testedPaths.add(`${drv}\\BUSY21\\Data`);
    }

    // 3. Scan each existing path using BusyReaderService
    for (const p of testedPaths) {
      if (!p || !fs.existsSync(p)) continue;
      try {
        const reader = new BusyReaderService(p);
        const diskCompanies = await reader.scanDataFolder();
        if (Array.isArray(diskCompanies) && diskCompanies.length > 0) {
          const driveLetter = path.parse(p).root.replace(/\\/g, '');
          candidates.push({
            folderPath: p,
            drive: driveLetter,
            exists: true,
            companiesCount: diskCompanies.length,
            companies: diskCompanies.map(c => ({
              companyCode: c.companyCode,
              name: c.name,
              address: c.address || '',
              gstin: c.gstin || '',
              financialYears: c.financialYears || []
            }))
          });
        }
      } catch (_) {
        // Inaccessible or non-Busy directory, skip silently
      }
    }

    // Sort candidates: prefer configured/detected Busy Data folder or candidates with more companies
    const preferredBusyPath = getDefaultBusyDataFolder().toLowerCase();
    candidates.sort((a, b) => {
      if (a.folderPath.toLowerCase() === preferredBusyPath) return -1;
      if (b.folderPath.toLowerCase() === preferredBusyPath) return 1;
      return b.companiesCount - a.companiesCount;
    });

    const bestMatch = candidates[0] || null;

    return res.json({
      success: true,
      found: candidates.length > 0,
      candidates,
      bestMatch,
      count: candidates.length,
      scannedPaths: Array.from(testedPaths)
    });
  } catch (err) {
    console.error('[AutoDetectBusy] Error scanning drives:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Settings - Apply Auto-Detected or Selected BUSY ERP Data Path (POST/ALL)
router.all('/settings/auto-detect-busy/apply', async (req, res) => {
  try {
    const folderPathInput = req.body?.folderPath || req.query?.folderPath || req.body?.path;
    const companyCodeInput = req.body?.companyCode || req.query?.companyCode;
    const companyId = req.query?.companyId || req.body?.companyId;
    const financialYearId = req.query?.financialYearId || req.query?.fyId || req.body?.financialYearId || req.body?.fyId;

    let cleanPath = (folderPathInput || '').trim();

    // Fallback path resolution if not explicitly sent
    if (!cleanPath) {
      // Try existing SyncSettings
      const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
      const detectedBusy = getDefaultBusyDataFolder();
      if (syncSetting?.targetFolderPath && fs.existsSync(syncSetting.targetFolderPath)) {
        cleanPath = syncSetting.targetFolderPath;
      } else if (detectedBusy && fs.existsSync(detectedBusy)) {
        cleanPath = detectedBusy;
      } else {
        return res.status(400).json({ success: false, error: 'folderPath is required or no valid BUSY data directory found on disk.' });
      }
    }

    if (!fs.existsSync(cleanPath)) {
      return res.status(404).json({ success: false, error: `Directory "${cleanPath}" does not exist on disk.` });
    }

    // Scan the folder to find companies
    const reader = new BusyReaderService(cleanPath);
    const diskCompanies = await reader.scanDataFolder();

    if (!Array.isArray(diskCompanies) || diskCompanies.length === 0) {
      return res.status(404).json({ success: false, error: `No BUSY company databases found in "${cleanPath}".` });
    }

    // Resolve target company code
    let targetCompanyCode = (companyCodeInput || '').trim().toUpperCase();

    // If companyId passed (e.g. companyId=a603f48b-32ba-4340-8b05-48bb0969265e)
    let dbCompany = null;
    if (companyId) {
      dbCompany = await prisma.company.findUnique({ where: { id: String(companyId) } }).catch(() => null);
      if (dbCompany?.companyCode && !targetCompanyCode) {
        targetCompanyCode = dbCompany.companyCode.toUpperCase();
      }
    }

    // If still no companyCode, use the first discovered company
    if (!targetCompanyCode && diskCompanies.length > 0) {
      targetCompanyCode = diskCompanies[0].companyCode.toUpperCase();
    }

    // Ensure dedicated company data folder in Data/COMPXXXX and upsert companies
    const rootDataDir = path.resolve(__dirname, '../../data');
    const resolvedNamesByCode = new Map();
    for (const dc of diskCompanies) {
      const cCode = String(dc.companyCode).trim().toUpperCase();
      const compDir = path.join(rootDataDir, cCode);
      if (!fs.existsSync(compDir)) {
        fs.mkdirSync(compDir, { recursive: true });
      }

      const existingComp = await prisma.company.findUnique({
        where: { companyCode: cCode },
        select: { name: true }
      }).catch(() => null);
      const preservedName = resolvePreservedCompanyName({
        companyCode: cCode,
        existingName: existingComp?.name || null,
        discoveredName: dc.name,
        isPfa: cCode.startsWith('PFA_') || cCode.startsWith('ADV_')
      });
      resolvedNamesByCode.set(cCode, preservedName);
      syncCompanyJsonName(cCode, preservedName);

      await prisma.company.upsert({
        where: { companyCode: cCode },
        update: {
          name: preservedName,
          address: dc.address || undefined,
          gstin: dc.gstin || undefined
        },
        create: {
          companyCode: cCode,
          name: preservedName,
          address: dc.address || undefined,
          gstin: dc.gstin || undefined
        }
      }).catch(() => {});
    }

    // Find company name
    const activeComp = diskCompanies.find(c => c.companyCode.toUpperCase() === targetCompanyCode) || diskCompanies[0];
    const companyName = (activeComp && resolvedNamesByCode.get(String(activeComp.companyCode).trim().toUpperCase()))
      || dbCompany?.name
      || activeComp?.name
      || targetCompanyCode;

    // Update Company & Financial Year records if companyId or financialYearId was provided
    if (companyId) {
      const preservedActiveName = activeComp
        ? resolvedNamesByCode.get(String(activeComp.companyCode).trim().toUpperCase())
        : null;
      await prisma.company.update({
        where: { id: String(companyId) },
        data: {
          ...(preservedActiveName ? { name: preservedActiveName } : {}),
          ...(activeComp?.gstin ? { gstin: activeComp.gstin } : {}),
          ...(activeComp?.address ? { address: activeComp.address } : {})
        }
      }).catch(() => {});
    }
    try { require('./authRoutes').invalidateCompaniesCache?.(); } catch (_) {}

    if (financialYearId) {
      const compSpecificPath = path.join(cleanPath, targetCompanyCode);
      await prisma.financialYear.update({
        where: { id: String(financialYearId) },
        data: {
          path: fs.existsSync(compSpecificPath) ? compSpecificPath : cleanPath
        }
      }).catch(() => {});
    }

    // Update SyncSettings
    await prisma.syncSettings.upsert({
      where: { id: 'default' },
      update: {
        targetFolderPath: cleanPath,
        targetCompanyCode: targetCompanyCode,
        companyName: companyName
      },
      create: {
        id: 'default',
        targetFolderPath: cleanPath,
        targetCompanyCode: targetCompanyCode,
        companyName: companyName
      }
    }).catch(() => {});

    // Save in MultiSoftwareDirectoryService
    try {
      MultiSoftwareDirectoryService.saveDirectories({
        busy: { path: cleanPath, enabled: true }
      });
    } catch (_) {}

    // Restart BDS watcher on the new folder and company
    try {
      const bdsWatcherService = require('../services/bdsWatcherService');
      bdsWatcherService.restart(cleanPath, targetCompanyCode).catch(() => {});
    } catch (_) {}

    return res.json({
      success: true,
      message: `BUSY ERP data directory linked successfully to "${cleanPath}"!`,
      folderPath: cleanPath,
      companyCode: targetCompanyCode,
      companyId: companyId || dbCompany?.id,
      financialYearId: financialYearId,
      companiesCount: diskCompanies.length,
      companies: diskCompanies
    });
  } catch (err) {
    console.error('[AutoDetectBusyApply] Error applying data path:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to apply detected data path.' });
  }
});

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
      const rootDataDir = path.resolve(__dirname, '../../data');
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
      const cleanDcCode = String(dc.companyCode).trim().toUpperCase();
      const existingComp = await prisma.company.findUnique({
        where: { companyCode: cleanDcCode },
        select: { name: true }
      }).catch(() => null);
      const preservedName = resolvePreservedCompanyName({
        companyCode: cleanDcCode,
        existingName: existingComp?.name || null,
        discoveredName: dc.name,
        isPfa: cleanDcCode.startsWith('PFA_') || cleanDcCode.startsWith('ADV_')
      });
      syncCompanyJsonName(cleanDcCode, preservedName);

      const dbComp = await prisma.company.upsert({
        where: { companyCode: dc.companyCode },
        update: { name: preservedName },
        create: { companyCode: dc.companyCode, name: preservedName }
      });
      savedCompanies.push(dbComp);
    }

    // Update default SyncSettings
    await prisma.syncSettings.upsert({
      where: { id: 'default' },
      update: {
        targetFolderPath: cleanPath,
        targetCompanyCode: diskCompanies[0].companyCode,
        companyName: savedCompanies[0]?.name || diskCompanies[0].name
      },
      create: {
        id: 'default',
        targetFolderPath: cleanPath,
        targetCompanyCode: diskCompanies[0].companyCode,
        companyName: savedCompanies[0]?.name || diskCompanies[0].name
      }
    });
    try { require('./authRoutes').invalidateCompaniesCache?.(); } catch (_) {}

    try {
      const bdsWatcherService = require('../services/bdsWatcherService');
      bdsWatcherService.restart(cleanPath, diskCompanies[0]?.companyCode).catch(() => { });
    } catch { }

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
    const rootDataDir = path.resolve(__dirname, '../../data');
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
      bdsWatcherService.restart(undefined, cleanCode).catch(() => { });
    } catch { }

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
    const { parentPath, companyCode, companyName, industryType } = req.body;
    if (!parentPath || !companyCode || !companyName) {
      return res.status(400).json({ error: 'parentPath, companyCode, and companyName are required.' });
    }

    const cleanParent = parentPath.trim();
    const cleanCode = companyCode.trim().toUpperCase();
    const cleanName = companyName.trim();
    const normInd = industryType ? String(industryType).toUpperCase().trim() : 'GENERAL';

    // Create dedicated subfolder inside Data/
    const rootDataDir = path.resolve(__dirname, '../../data');
    const companyDataFolder = path.join(rootDataDir, cleanCode);
    if (!fs.existsSync(companyDataFolder)) {
      fs.mkdirSync(companyDataFolder, { recursive: true });
    }

    // Target folder path e.g. C:\Busy Data\COMP0003
    const targetFolder = path.join(cleanParent, cleanCode);

    // Create directory physically on disk
    const currentFy = getCurrentIndianFy();
    if (!fs.existsSync(targetFolder)) {
      fs.mkdirSync(targetFolder, { recursive: true });
      fs.mkdirSync(path.join(targetFolder, currentFy.bdsFolderName), { recursive: true });
    }

    // Register Company in database
    const dbCompany = await prisma.company.upsert({
      where: { companyCode: cleanCode },
      update: { name: cleanName, industryType: normInd },
      create: { companyCode: cleanCode, name: cleanName, industryType: normInd }
    });

    await prisma.$executeRawUnsafe(
      'UPDATE "Company" SET "industryType" = ? WHERE "id" = ? OR "companyCode" = ?',
      normInd,
      dbCompany.id,
      cleanCode
    ).catch(() => {});

    // Create initial FinancialYear record for the company
    await prisma.financialYear.create({
      data: {
        companyId: dbCompany.id,
        folderName: currentFy.bdsFolderName,
        startDate: currentFy.startDate,
        endDate: currentFy.endDate,
        path: targetFolder
      }
    }).catch(() => { }); // non-fatal if exists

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
    } catch { }

    if (!drives || drives.length === 0) {
      ['C:\\', 'D:\\', 'E:\\', 'F:\\', 'G:\\'].forEach(drv => {
        try {
          if (fs.existsSync(drv)) drives.push(drv);
        } catch { }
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
const REPORT_HEADER_CONFIG_FILE = path.join(__dirname, '../../data/report_header_config.json');
const COMPANY_SETTINGS_DEFAULTS_FILE = path.join(__dirname, '../../data/company_settings_defaults.json');
const { hashPasswordSecure } = require('../utils/tokenManager');
const { getResolvedShopProfile, saveShopProfile } = require('../utils/shopProfileStore');

function readCompanySettingsStore() {
  try {
    const fsLocal = require('fs');
    if (fsLocal.existsSync(COMPANY_SETTINGS_DEFAULTS_FILE)) {
      return JSON.parse(fsLocal.readFileSync(COMPANY_SETTINGS_DEFAULTS_FILE, 'utf8')) || {};
    }
  } catch (_) {}
  return {};
}

function writeCompanySettingsStore(store) {
  try {
    const fsLocal = require('fs');
    const dir = path.dirname(COMPANY_SETTINGS_DEFAULTS_FILE);
    if (!fsLocal.existsSync(dir)) fsLocal.mkdirSync(dir, { recursive: true });
    fsLocal.writeFileSync(COMPANY_SETTINGS_DEFAULTS_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch (_) {}
}

router.get('/settings/shop-profile', async (req, res) => {
  try {
    const targetCompanyId = req.query.companyId || req.headers['x-company-id'] || null;
    const profile = await getResolvedShopProfile(prisma, { companyId: targetCompanyId });
    return res.json(profile);
  } catch (err) {
    console.error('[ShopProfile GET]', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/settings/shop-profile', async (req, res) => {
  try {
    const targetCompanyId = req.body?.companyId || req.headers['x-company-id'] || null;
    const savedBy = req.user?.username || 'admin';
    const resProfile = await saveShopProfile(prisma, req.body || {}, {
      companyId: targetCompanyId,
      savedBy
    });

    return res.json({
      success: true,
      message: 'Shop profile & statutory licence settings updated successfully!',
      profile: resProfile
    });
  } catch (err) {
    console.error('[ShopProfile POST]', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/dashboards/settings/test-document-pdf - Live render sample PDF for any of the 10 document types using designer state
router.post('/settings/test-document-pdf', async (req, res) => {
  try {
    const { docKey = 'sales_invoice', shopProfile = null } = req.body || {};
    const docCfgFromProfile = shopProfile?.reportHeaderConfig?.documents?.[docKey] || {};
    const docOverrides = {
      ...docCfgFromProfile,
      shopProfileOverrides: shopProfile || undefined
    };

    const sampleItems = [
      { itemName: 'NPK 10:26:26 High Grade Fertilizer', unit: 'Bags', manufacturer: 'Mahadhan Agro', hsnCode: '3105', gstRate: '5%', batchNumber: 'MD-8902', expiryDate: '2028-12-01', qty: 20, amount: 29400 },
      { itemName: 'Chlorpyrifos 50% + Cypermethrin 5%', unit: 'Ltr', manufacturer: 'Syngenta India', hsnCode: '3808', gstRate: '18%', batchNumber: 'SY-4411', expiryDate: '2027-06-01', qty: 5, amount: 3250, discount: 100 },
      { itemName: 'Certified Hybrid Cotton Seeds', unit: 'Pkts', manufacturer: 'Rasi Seeds Pvt Ltd', hsnCode: '1209', gstRate: '0%', batchNumber: 'RS-2026', expiryDate: '2026-10-01', qty: 10, amount: 8500 }
    ];

    let result = null;
    if (docKey === 'sales_invoice' || docKey === 'credit_note') {
      result = await pdfService.generateVoucherPdf({
        id: 9999,
        type: docKey === 'credit_note' ? 'SALES_RETURN' : 'SALES',
        vchNo: docKey === 'credit_note' ? 'CN-2026-019' : 'INV-2026-0842',
        date: new Date(),
        partyName: 'Ramesh Krishnaji Deshmukh',
        mobileNo: '9823012345',
        address: 'Mahadula, Dist. Nagpur (MH)',
        totalAmt: 41150,
        shortNarration: docKey === 'credit_note' ? 'Sample Sale Return Adjustment' : 'Sample Billed Invoice Preview',
        items: sampleItems
      }, docOverrides);
    } else if (docKey === 'receipt') {
      result = await pdfService.generatePaymentReceiptPdf({
        partyName: 'Ramesh Krishnaji Deshmukh',
        phone: '9823012345',
        address: 'Mahadula, Dist. Nagpur',
        receiptNo: 'RCPTF-02104',
        date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
        amount: 12500,
        paymentMode: 'Cash',
        refBillNo: 'SALEF-05970',
        refBillDate: '02 Dec 2026',
        refBillAmount: 18500,
        previousBalance: 18500,
        closingBalance: 6000,
        docOverrides
      });
    } else if (docKey === 'purchase') {
      result = await pdfService.generateSupplierPaymentAdvicePdf({
        supplierName: 'Bayer CropScience India Ltd',
        address: 'Nagpur Regional Depot',
        gstin: '27AAACB1234F1Z5',
        phone: '9820011223',
        voucherNo: 'PAYM-00812',
        date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
        amount: 45000,
        paymentMode: 'NEFT / RTGS',
        refNo: 'UTR52891044312',
        refBillNo: 'PURCF-01124',
        previousBalance: 65000,
        closingBalance: 20000,
        docOverrides
      });
    } else if (docKey === 'party_ledger') {
      result = await pdfService.generatePartyLedgerPdf(
        'Ramesh Krishnaji Deshmukh',
        '9823012345',
        'Mahadula, Dist. Nagpur',
        [
          { date: '2026-12-01', vchNo: 'SALEF-05912', type: 'Sales', debit: 14200, credit: 0 },
          { date: '2026-12-10', vchNo: 'RCPTF-02104', type: 'Receipt', debit: 0, credit: 8000 }
        ],
        { totalDebit: 14200, totalCredit: 8000, openingBalance: 2000, closingBalance: 8200 },
        '451289012345',
        docOverrides
      );
    } else if (docKey === 'item_ledger') {
      result = await pdfService.generateItemLedgerPdf(
        { name: 'IFFCO DAP 50KG BAG', itemCode: 'DAP-50', unit: 'Bag', openingStock: 100, caseSize: 1, parentGrp: 'Fertilizers', mfgData: 'IFFCO' },
        [
          { date: '2026-12-05', partyName: 'Bayer Agro Depot (PURCF-0112)', address: 'Nagpur', mobileNo: '9820011223', inward: 50, outward: 0 },
          { date: '2026-12-14', partyName: 'Suresh Thombhare (SALEF-05968)', address: 'Mahadula', mobileNo: '9765011223', inward: 0, outward: 22 }
        ],
        { fromDate: '2026-12-01', toDate: '2026-12-15', docOverrides }
      );
    } else if (docKey === 'daywise_sales') {
      result = await pdfService.generateDaywiseSalesPdf({
        daywiseSales: [
          { date: '2026-12-14', formattedDate: '14 Dec 2026', dayOfWeek: 'Mon', saleAmount: 48920, billCount: 22, avgBillAmount: 2223.64 },
          { date: '2026-12-15', formattedDate: '15 Dec 2026', dayOfWeek: 'Tue', saleAmount: 61450, billCount: 28, avgBillAmount: 2194.64 }
        ],
        effectiveStartDate: '14 Dec 2026',
        effectiveEndDate: '15 Dec 2026',
        totalPeriodSales: 110370,
        activeDaysCount: 2,
        avgDailySale: 55185,
        totalInvoices: 50,
        avgBillValue: 2207.4,
        peakDay: { formattedDate: '15 Dec 2026', saleAmount: 61450, billCount: 28 }
      }, docOverrides);
    } else if (docKey === 'govt_register') {
      result = await pdfService.generateGovernmentReportPdf(
        [
          { srNo: 1, itemName: 'IFFCO DAP 50KG', mfg: 'IFFCO', openingBalance: 100, purchaseQty: 50, saleQty: 22, closingBal: 128 },
          { srNo: 2, itemName: 'Roundup Herbicide 1L', mfg: 'Bayer', openingBalance: 40, purchaseQty: 20, saleQty: 18, closingBal: 42 }
        ],
        { totalOpening: 140, totalPurchase: 70, totalSale: 40, totalClosing: 170 },
        { startDate: '01 Dec 2026', endDate: '15 Dec 2026', docOverrides }
      );
    } else if (docKey === 'transit_slip') {
      const transitSlipPdfService = require('../services/transitSlipPdfService');
      result = await transitSlipPdfService.generateTransitSlipPdf({
        slipNo: 'TS-2026-084',
        date: '2026-12-15',
        salesmanName: 'Rajesh Verma',
        salesmanPhone: '9823456789',
        vehicleNo: 'MH40BG4512',
        notes: 'Hingna - Mahadula Morning Dispatch Route',
        bills: [{
          stopNumber: 1,
          partyName: 'Ramesh Deshmukh',
          vchNo: 'SALEF-05970',
          date: '2026-12-15',
          address: 'Mahadula, Hingna',
          mobileNo: '9823012345',
          totalQty: 6,
          paymentMode: 'COD',
          toCollect: 6200,
          items: [
            { itemName: 'IFFCO DAP 50KG', qty: 4, batchNumber: 'B-881' },
            { itemName: 'Confidor 100ml', qty: 2, batchNumber: 'C-201' }
          ]
        }],
        docOverrides
      }, docOverrides);
    } else {
      result = await pdfService.generateConsolidatedStockAlertPdf(
        { name: 'Daily Stock Digest & Reorder Alert', stockThreshold: 10, includeHealthSummary: true },
        [
          { name: 'IFFCO DAP 50KG', mfg: 'IFFCO', unit: 'Bag', openingStock: 100, totalInward: 50, totalOutward: 22, closingBalance: 128 },
          { name: 'Coragen 60ML', mfg: 'FMC', unit: 'Pcs', openingStock: 12, totalInward: 0, totalOutward: 9, closingBalance: 3 }
        ],
        { startDate: '2026-12-01', endDate: '2026-12-15' },
        docOverrides
      );
    }

    const pdfBuffer = result?.pdfBuffer;
    if (!pdfBuffer || !pdfBuffer.length) {
      throw new Error('Failed to generate test PDF buffer');
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Preview_${docKey}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error('[TestDocumentPdf]', err);
    return res.status(500).json({ error: err.message });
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
      const detected = getDefaultBusyDataFolder();
      if (detected && fs.existsSync(detected)) folderPath = detected;
      else if (fs.existsSync(path.resolve(__dirname, '../../data'))) folderPath = path.resolve(__dirname, '../../data');
    }

    if (!companyCode) {
      companyCode = await resolvePrimaryCompanyCode(prisma, settings?.targetCompanyCode);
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
      }).catch(() => { });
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
    const targetFolder = folderPath || settings?.targetFolderPath || getDefaultBusyDataFolder();
    const password = settings?.dbPassword || getDefaultBusyPassword();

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

    // Launch bounded concurrent background syncs (worker pool of 2 avoids SQLite/ADODB contention)
    const MAX_CONCURRENT_COMPANY_SYNCS = 2;
    const queue = [...companiesToSync];
    const runWorker = async () => {
      while (queue.length > 0) {
        const comp = queue.shift();
        if (!comp) continue;
        try {
          const engine = new SyncEngine(targetFolder, password);
          await engine.runSync(comp.companyCode, { mode });
          console.log(`[SyncAll] Company ${comp.companyCode} synced successfully.`);
        } catch (err) {
          console.error(`[SyncAll] Sync failed for ${comp.companyCode}:`, err.message);
        }
      }
    };
    const workerCount = Math.min(MAX_CONCURRENT_COMPANY_SYNCS, queue.length);
    for (let i = 0; i < workerCount; i++) {
      void runWorker();
    }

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
    } catch { }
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
  const companyCode = req.query.companyCode || req.query.companyId || null;
  res.json(bdsWatcherService.getStatus(companyCode));
});
router.get('/sync/status', (req, res) => {
  const companyCode = req.query.companyCode || req.query.companyId || null;
  res.json(bdsWatcherService.getStatus(companyCode));
});

// Settings - BDS File Watcher Switch Active Company
router.post('/sync/switch-company', async (req, res) => {
  try {
    const { companyCode, companyId, folderPath } = req.body || {};
    let code = companyCode;
    if (!code && companyId) {
      const comp = await prisma.company.findUnique({ where: { id: companyId }, select: { companyCode: true } });
      code = comp?.companyCode;
    }
    if (!code) return res.status(400).json({ error: 'companyCode is required' });
    const status = await bdsWatcherService.switchCompany(code, folderPath);
    res.json({ success: true, status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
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
        await tx.$executeRawUnsafe('PRAGMA foreign_keys = OFF;').catch(() => { });

        // 1. Transaction records under Financial Years
        if (fyIds.length > 0) {
          if (tx.voucherBillSundry) await tx.voucherBillSundry.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => { });
          if (tx.posSettlement) await tx.posSettlement.deleteMany({ where: { voucher: { financialYearId: { in: fyIds } } } }).catch(() => { });
          if (tx.voucherItem) await tx.voucherItem.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => { });
          await tx.voucher.deleteMany({ where: { financialYearId: { in: fyIds } } }).catch(() => { });
        }

        // 2. Batches
        if (tx.batch) await tx.batch.deleteMany({ where: { companyId: compId } }).catch(() => { });

        // 3. Item Material Center Opening
        if (tx.itemMaterialCenterOpening) await tx.itemMaterialCenterOpening.deleteMany({ where: { companyId: compId } }).catch(() => { });

        // 4. Item-dependent records (StockAlertItem, FeedbackItem, LoyaltyRule)
        const compItems = await tx.item.findMany({ where: { companyId: compId }, select: { itemCode: true } });
        const itemCodes = compItems.map(i => i.itemCode);
        if (itemCodes.length > 0) {
          if (tx.stockAlertItem) await tx.stockAlertItem.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => { });
          if (tx.feedbackItem) await tx.feedbackItem.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => { });
          if (tx.loyaltyRule) await tx.loyaltyRule.deleteMany({ where: { itemCode: { in: itemCodes } } }).catch(() => { });
        }

        // 5. Account-dependent records (CustomerLoyalty)
        const compAccs = await tx.account.findMany({ where: { companyId: compId }, select: { masterCode: true } });
        const accCodes = compAccs.map(a => a.masterCode);
        if (accCodes.length > 0) {
          if (tx.customerLoyalty) await tx.customerLoyalty.deleteMany({ where: { accountCode: { in: accCodes } } }).catch(() => { });
        }

        // 6. Accounts & Items
        if (tx.account) await tx.account.deleteMany({ where: { companyId: compId } }).catch(() => { });
        if (tx.item) await tx.item.deleteMany({ where: { companyId: compId } }).catch(() => { });

        // 7. Material Centers & Sync Logs
        if (tx.materialCenter) await tx.materialCenter.deleteMany({ where: { companyId: compId } }).catch(() => { });
        if (tx.syncLog) await tx.syncLog.deleteMany({ where: { companyCode: compCode } }).catch(() => { });

        // 8. Financial Years (wipe cached FY periods; fresh sync will rediscover)
        if (tx.financialYear) await tx.financialYear.deleteMany({ where: { companyId: compId } }).catch(() => { });

        await tx.$executeRawUnsafe('PRAGMA foreign_keys = ON;').catch(() => { });
      });

      console.log(`[ClearData] Company ${compCode} cleared. Starting full re-sync for ${compCode}...`);

      const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
      const folderPath = settings?.targetFolderPath;
      const password = settings?.dbPassword || getDefaultBusyPassword();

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
      await tx.$executeRawUnsafe('PRAGMA foreign_keys = OFF;').catch(() => { });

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

      await tx.$executeRawUnsafe('PRAGMA foreign_keys = ON;').catch(() => { });
    });

    console.log('[ClearData] All data wiped. Starting full re-sync for all companies...');

    const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
    const folderPath = settings?.targetFolderPath;
    const targetCompCode = companyCode || settings?.targetCompanyCode;
    const password = settings?.dbPassword || getDefaultBusyPassword();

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
        bdsWatcherService.restart(targetFolderPath, targetCompanyCode).catch(() => { });
      } catch { }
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
router.get('/item-analytics', itemDashboardController.getItemAnalytics);

// Fast In-Memory Quick Lookup & Search (< 1ms from RAM)
router.get('/items/quick-lookup', async (req, res) => {
  try {
    const code = req.query.code || req.query.barcode || req.query.q;
    const masterCache = require('../services/masterCacheService');
    const item = await masterCache.findItemQuick(code, req.resolved);
    res.json({ success: true, item });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/items/quick-search', async (req, res) => {
  try {
    const q = req.query.q || '';
    const limit = parseInt(req.query.limit, 10) || 25;
    const masterCache = require('../services/masterCacheService');
    const items = await masterCache.searchItemsInMemory(q, req.resolved, limit);
    res.json({ success: true, items });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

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

// 🌿 Agronomy & Smart Messaging Cascade Rules & Status
const smartGroupRulesService = require('../services/smartGroupRulesService');

router.get('/smart-messaging/status', async (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const settingsFile = path.resolve(__dirname, '../../data/smart_messaging_settings.json');
    let enabled = true;
    if (fs.existsSync(settingsFile)) {
      try { enabled = JSON.parse(fs.readFileSync(settingsFile, 'utf8')).enabled !== false; } catch (_) {}
    }
    res.json({ success: true, enabled });
  } catch (err) {
    res.json({ success: true, enabled: true });
  }
});

router.post('/smart-messaging/status', async (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const settingsFile = path.resolve(__dirname, '../../data/smart_messaging_settings.json');
    const enabled = req.body.enabled !== false;
    fs.writeFileSync(settingsFile, JSON.stringify({ enabled, updatedAt: new Date().toISOString() }, null, 2));
    res.json({ success: true, enabled });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/smart-messaging/group-rules', (req, res) => {
  try {
    const rules = smartGroupRulesService.getAllRules();
    res.json({ success: true, rules });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/smart-messaging/group-rules', (req, res) => {
  try {
    smartGroupRulesService.saveRule(req.body);
    const rules = smartGroupRulesService.getAllRules();
    res.json({ success: true, rules });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/smart-messaging/group-rules/:id', (req, res) => {
  try {
    smartGroupRulesService.deleteRule(req.params.id);
    const rules = smartGroupRulesService.getAllRules();
    res.json({ success: true, rules });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/smart-messaging/history', async (req, res) => {
  try {
    const stats = await smartMessageDashboardController.getMessageStats ? null : null;
    const history = await prisma.scheduledMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    res.json({ success: true, history, stats: { total: history.length } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/smart-messaging/retry/:id', smartMessageDashboardController.sendNow);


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

const { auditFinancialAccuracy } = require('../utils/doubleEntryAuditor');
router.get('/integrity-audit', async (req, res) => {
  try {
    const { companyId, financialYearId } = req.query;
    const report = await auditFinancialAccuracy(companyId, financialYearId);
    res.json({ success: true, report });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Staff Users & Role Permissions ──────────────────────────────────────────
router.get('/settings/users', async (req, res) => {
  try {
    const users = await basePrisma.user.findMany({
      select: { id: true, username: true, name: true, role: true, createdAt: true, updatedAt: true },
      orderBy: { createdAt: 'asc' }
    });
    res.json({ success: true, users });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/settings/users', async (req, res) => {
  try {
    const { username, password, name, role } = req.body || {};
    if (!username || !password || !name) {
      return res.status(400).json({ success: false, error: 'Username, name, and password are required.' });
    }
    const cleanUsername = String(username).trim().toLowerCase();
    const validRoles = ['ADMIN', 'ACCOUNTANT', 'CASHIER', 'VIEWER'];
    const normRole = validRoles.includes(String(role || '').toUpperCase())
      ? String(role).toUpperCase()
      : 'CASHIER';
    const existing = await basePrisma.user.findUnique({ where: { username: cleanUsername } });
    if (existing) {
      return res.status(400).json({ success: false, error: 'Username already exists.' });
    }
    const created = await basePrisma.user.create({
      data: {
        username: cleanUsername,
        password: hashPasswordSecure(String(password)),
        name: String(name).trim(),
        role: normRole
      },
      select: { id: true, username: true, name: true, role: true, createdAt: true, updatedAt: true }
    });
    res.json({ success: true, user: created, message: `User "${created.username}" created.` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/settings/users/:id', async (req, res) => {
  try {
    const { name, role, password } = req.body || {};
    const validRoles = ['ADMIN', 'ACCOUNTANT', 'CASHIER', 'VIEWER'];
    const data = {};
    if (name !== undefined && String(name).trim()) data.name = String(name).trim();
    if (role !== undefined && validRoles.includes(String(role).toUpperCase())) {
      data.role = String(role).toUpperCase();
    }
    if (password && String(password).length >= 4) {
      data.password = hashPasswordSecure(String(password));
    }
    const updated = await basePrisma.user.update({
      where: { id: String(req.params.id) },
      data,
      select: { id: true, username: true, name: true, role: true, createdAt: true, updatedAt: true }
    });
    res.json({ success: true, user: updated, message: `Updated user "${updated.username}".` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/settings/users/:id', async (req, res) => {
  try {
    const target = await basePrisma.user.findUnique({ where: { id: String(req.params.id) } });
    if (!target) return res.status(404).json({ success: false, error: 'User not found.' });
    if (target.username === 'admin' || (req.user?.id && req.user.id === target.id)) {
      return res.status(400).json({ success: false, error: 'Primary admin or currently active user cannot be deleted.' });
    }
    await basePrisma.user.delete({ where: { id: target.id } });
    res.json({ success: true, message: `Removed user "${target.username}".` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Company Accounting & Alert Defaults ─────────────────────────────────────
const BASE_COMPANY_DEFAULTS = {
  defaultCreditDays: 30,
  negativeStockMode: 'WARN',
  defaultPdfFormat: 'A4',
  lowStockAlertThreshold: 5,
  whatsappQuietHoursEnabled: false,
  whatsappQuietStart: '21:00',
  whatsappQuietEnd: '08:00',
  showCompanyBrandingOnExport: true
};

router.get('/settings/company-defaults', async (req, res) => {
  try {
    const key = String(req.query.companyId || req.headers['x-company-id'] || 'default').trim() || 'default';
    const store = readCompanySettingsStore();
    const record = store[key] || {};
    res.json({
      success: true,
      companyKey: key,
      defaults: { ...BASE_COMPANY_DEFAULTS, ...record }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/settings/company-defaults', async (req, res) => {
  try {
    const key = String(req.body?.companyId || req.headers['x-company-id'] || 'default').trim() || 'default';
    const store = readCompanySettingsStore();
    const prev = store[key] || {};
    const body = req.body || {};
    const next = {
      ...BASE_COMPANY_DEFAULTS,
      ...prev,
      ...(body.defaultCreditDays !== undefined ? { defaultCreditDays: Math.max(0, Number(body.defaultCreditDays) || 0) } : {}),
      ...(body.negativeStockMode !== undefined ? { negativeStockMode: String(body.negativeStockMode).toUpperCase() } : {}),
      ...(body.defaultPdfFormat !== undefined ? { defaultPdfFormat: String(body.defaultPdfFormat).toUpperCase() } : {}),
      ...(body.lowStockAlertThreshold !== undefined ? { lowStockAlertThreshold: Math.max(0, Number(body.lowStockAlertThreshold) || 0) } : {}),
      ...(body.whatsappQuietHoursEnabled !== undefined ? { whatsappQuietHoursEnabled: Boolean(body.whatsappQuietHoursEnabled) } : {}),
      ...(body.whatsappQuietStart !== undefined ? { whatsappQuietStart: String(body.whatsappQuietStart) } : {}),
      ...(body.whatsappQuietEnd !== undefined ? { whatsappQuietEnd: String(body.whatsappQuietEnd) } : {}),
      ...(body.showCompanyBrandingOnExport !== undefined ? { showCompanyBrandingOnExport: Boolean(body.showCompanyBrandingOnExport) } : {}),
      lastSavedAt: new Date().toISOString(),
      lastSavedBy: req.user?.username || 'admin'
    };
    store[key] = next;
    writeCompanySettingsStore(store);
    res.json({ success: true, companyKey: key, defaults: next, message: 'Company defaults saved.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.fetchPartyLedgerData = require('../services/ledgerDashboardService').fetchPartyLedgerData;
module.exports = router;

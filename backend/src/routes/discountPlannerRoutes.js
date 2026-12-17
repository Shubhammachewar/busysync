/**
 * Discount Planner Routes
 * /api/discount-planner/*
 *
 * Endpoints:
 *  GET /parties          - List all supplier accounts (for autocomplete)
 *  GET /items            - List all items with mfgData and parentGrp
 *  GET /summary          - Per-item purchase qty/value, sales qty, payments made, closing balance
 *  GET /manufacturers    - Distinct manufacturer names from Item.mfgData
 *  GET /categories       - Distinct categories from Item.parentGrp
 */

const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const { resolveCompanyAndFy } = require('../utils/companyHelper');

const prisma = new PrismaClient();

// Ensure no response is ever cached by browser or proxy
router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// ─── Helpers ────────────────────────────────────────────────────────────────

function applyIstDateFilter(where, startDate, endDate) {
  if (startDate || endDate) {
    where.date = {};
    if (startDate) where.date.gte = new Date(`${String(startDate).slice(0, 10)}T00:00:00+05:30`);
    if (endDate)   where.date.lte = new Date(`${String(endDate).slice(0, 10)}T23:59:59.999+05:30`);
  }
}

// ─── GET /parties ────────────────────────────────────────────────────────────
// Returns all accounts so the user can search for their supplier by name.
// Enriches with purchase stats and sorts actual suppliers to the top.
router.get('/parties', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  try {
    const { accountWhere, voucherWhere } = await resolveCompanyAndFy(prisma, req.query);
    const search = (req.query.search || '').trim().toLowerCase();

    const where = { ...accountWhere };
    if (search) {
      where.name = { contains: search };
    }

    const [accounts, purchaseVouchers] = await Promise.all([
      prisma.account.findMany({
        where,
        select: { masterCode: true, name: true, parentGrp: true },
        orderBy: { name: 'asc' },
        take: 5000,
      }),
      prisma.voucher.groupBy({
        by: ['partyName'],
        where: { ...voucherWhere, type: 'PURCHASE' },
        _count: { id: true },
      }),
    ]);

    const purchasePartyMap = new Map();
    purchaseVouchers.forEach(v => {
      if (v.partyName) purchasePartyMap.set(v.partyName.toLowerCase().trim(), v._count.id);
    });

    const enriched = accounts.map(a => {
      const pCount = purchasePartyMap.get((a.name || '').toLowerCase().trim()) || 0;
      const isCreditor = ['sundry creditors', 'company', 'purchase', 'creditors'].includes((a.parentGrp || '').toLowerCase().trim());
      const isSupplier = pCount > 0 || isCreditor;
      return {
        ...a,
        isSupplier,
        purchaseCount: pCount,
      };
    });

    // Prioritize suppliers with actual purchases first, then creditors, then alphabetically
    enriched.sort((a, b) => {
      if (a.purchaseCount !== b.purchaseCount) return b.purchaseCount - a.purchaseCount;
      if (a.isSupplier !== b.isSupplier) return a.isSupplier ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    // Prepend a virtual "All Suppliers" option for global rules
    const result = [
      { masterCode: 'ALL', name: 'All Suppliers', parentGrp: 'Global', isSupplier: true, isAll: true },
      ...enriched,
    ];

    res.json(result);
  } catch (err) {
    console.error('[DiscountPlanner] /parties error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /manufacturers ──────────────────────────────────────────────────────
// Returns distinct manufacturer names extracted from Item.mfgData
router.get('/manufacturers', async (req, res) => {
  try {
    const { itemWhere } = await resolveCompanyAndFy(prisma, req.query);

    const items = await prisma.item.findMany({
      where: { ...itemWhere, NOT: { mfgData: null } },
      select: { mfgData: true },
    });

    const names = new Set();
    items.forEach(item => {
      const raw = (item.mfgData || '').trim();
      if (raw) names.add(raw);
    });

    res.json([...names].sort());
  } catch (err) {
    console.error('[DiscountPlanner] /manufacturers error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /categories ─────────────────────────────────────────────────────────
// Returns distinct item group/category names from Item.parentGrp
router.get('/categories', async (req, res) => {
  try {
    const { itemWhere } = await resolveCompanyAndFy(prisma, req.query);

    const items = await prisma.item.findMany({
      where: { ...itemWhere, NOT: { parentGrp: null } },
      select: { parentGrp: true },
    });

    const groups = new Set();
    items.forEach(item => {
      const raw = (item.parentGrp || '').trim();
      if (raw) groups.add(raw);
    });

    res.json([...groups].sort());
  } catch (err) {
    console.error('[DiscountPlanner] /categories error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /items ───────────────────────────────────────────────────────────────
// Returns items with mfgData and parentGrp, optionally filtered by manufacturer or category
router.get('/items', async (req, res) => {
  try {
    const { itemWhere } = await resolveCompanyAndFy(prisma, req.query);
    const { manufacturer, category, search } = req.query;

    const where = { ...itemWhere };
    if (manufacturer) where.mfgData = { contains: manufacturer };
    if (category)     where.parentGrp = { contains: category };
    if (search)       where.name = { contains: search };

    const items = await prisma.item.findMany({
      where,
      select: { itemCode: true, name: true, mfgData: true, parentGrp: true },
      orderBy: { name: 'asc' },
      take: 500,
    });

    res.json(items);
  } catch (err) {
    console.error('[DiscountPlanner] /items error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /summary ─────────────────────────────────────────────────────────────
// Core calculation endpoint.
// Query params:
//   partyNames  — Comma-separated supplier party names (e.g., "Nitin Marketing,ABC Traders")
//   partyName   — (legacy) single supplier name
//   itemCodes   — Comma-separated item codes
//   manufacturer — Filter eligible items by this mfgData value
//   category     — Filter eligible items by this parentGrp value
//   startDate, endDate — IST date range (optional, defaults to full FY)
router.get('/summary', async (req, res) => {
  try {
    const { voucherWhere, accountWhere, itemWhere, financialYearId, companyFyIds } =
      await resolveCompanyAndFy(prisma, req.query);

    const {
      partyName,
      partyNames,   // NEW: comma-separated multi-party
      itemCodes,
      manufacturer,
      category,
      startDate,
      endDate,
    } = req.query;

    // ── 1. Resolve party names (support multiple parties) ────────────────────
    // Accept partyNames (delimited by || or comma) or legacy partyName
    const rawNames = partyNames
      ? (partyNames.includes('||') ? partyNames.split('||') : partyNames.split(',')).map(n => n.trim()).filter(Boolean)
      : partyName && partyName.trim()
      ? [partyName.trim()]
      : [];

    const isAllSuppliers = rawNames.length === 0 || rawNames.some(n => n.toUpperCase() === 'ALL' || n.toLowerCase() === 'all suppliers');

    // Build OR conditions for Prisma partyName field
    const partyNameConditions = isAllSuppliers ? [] : rawNames.map(n => ({ partyName: { contains: n } }));
    const partyNameFilter = partyNameConditions.length > 0
      ? (partyNameConditions.length === 1
          ? { partyName: { contains: rawNames[0] } }
          : { OR: partyNameConditions })
      : {};

    // ── 1b. Fetch Account Opening Balances for target parties ─────────────────
    let initialAccountOpeningBalance = 0;
    let accountOpeningBalance = 0;
    let matchedAccounts = [];
    if (rawNames.length > 0 && !isAllSuppliers) {
      const allFoundAccounts = await prisma.account.findMany({
        where: {
          ...accountWhere,
          OR: rawNames.map(n => ({ name: { contains: n } })),
        },
        select: { masterCode: true, name: true, parentGrp: true, openingBal: true },
      });

      // Prefer exact supplier trade accounts and exclude separate security deposit accounts (e.g. "SD VNR Seeds...")
      matchedAccounts = allFoundAccounts.filter(a => {
        const isExact = rawNames.some(rn => rn.toLowerCase().trim() === a.name.toLowerCase().trim());
        if (isExact) return true;
        const grp = (a.parentGrp || '').toLowerCase();
        if (grp.includes('securities & deposits') || grp.includes('loans & advances')) return false;
        const hasExactMatch = allFoundAccounts.some(other =>
          rawNames.some(rn => rn.toLowerCase().trim() === other.name.toLowerCase().trim()) &&
          !['securities & deposits', 'loans & advances'].some(g => (other.parentGrp || '').toLowerCase().includes(g))
        );
        if (hasExactMatch) return false;
        return true;
      });

      initialAccountOpeningBalance = matchedAccounts.reduce((sum, a) => sum + (a.openingBal || 0), 0);
      accountOpeningBalance = initialAccountOpeningBalance;

      // When a period startDate is provided, calculate the opening balance as of that date:
      // In Busy ERP, account.openingBal is the balance at the start of the active financial year (e.g. 01-04-2026).
      // If startDate is the FY start date (or prior), opening balance is directly initialAccountOpeningBalance.
      // If startDate is later in the FY, only vouchers within the active FY between fyStart and periodStart adjust the opening balance.
      if (startDate) {
        const startDateStr = String(startDate).slice(0, 10);
        const matchedCodes = matchedAccounts.map(a => a.masterCode).filter(Boolean);

        let activeFy = null;
        if (companyFyIds?.length > 0) {
          const fys = await prisma.financialYear.findMany({
            where: { id: { in: companyFyIds } },
            orderBy: { startDate: 'desc' },
          });
          activeFy = fys.find(f => {
            const s = f.startDate.toISOString().slice(0, 10);
            const e = f.endDate.toISOString().slice(0, 10);
            return startDateStr >= s && startDateStr <= e;
          }) || fys[0];
        }

        const { getCurrentIndianFy } = require('../utils/fyHelper');
        const fyStartStr = activeFy ? activeFy.startDate.toISOString().slice(0, 10) : getCurrentIndianFy().startDateStr;

        if (startDateStr > fyStartStr) {
          const fyStart = new Date(`${fyStartStr}T00:00:00.000Z`);
          const periodStart = new Date(`${startDateStr}T00:00:00.000Z`);
          const priorVouchers = await prisma.voucher.findMany({
            where: {
              ...(activeFy ? { financialYearId: activeFy.id } : (companyFyIds?.length > 0 ? { financialYearId: { in: companyFyIds } } : {})),
              OR: [
                ...rawNames.map(n => ({ partyName: { contains: n } })),
                ...(matchedCodes.length > 0 ? [
                  { accountCode: { in: matchedCodes } },
                  { accountCode2: { in: matchedCodes } },
                ] : []),
              ],
              date: { gte: fyStart, lt: periodStart },
            },
            select: { type: true, totalAmt: true },
          });

          let priorDelta = 0;
          for (const v of priorVouchers) {
            const amt = v.totalAmt || 0;
            if (v.type === 'PURCHASE') {
              priorDelta += amt;
            } else if (v.type === 'PURCHASE_RETURN' || v.type === 'DEBIT_NOTE') {
              priorDelta -= amt;
            } else if (v.type === 'PAYMENT') {
              priorDelta -= amt;
            } else if (v.type === 'RECEIPT' || v.type === 'CREDIT_NOTE') {
              priorDelta += amt;
            } else if (v.type === 'SALES' || v.type === 'SALE') {
              priorDelta -= amt;
            } else if (v.type === 'SALES_RETURN') {
              priorDelta += amt;
            }
          }
          accountOpeningBalance = Math.round((initialAccountOpeningBalance + priorDelta) * 100) / 100;
        } else {
          accountOpeningBalance = Math.round(initialAccountOpeningBalance * 100) / 100;
        }
      }
    }

    // ── 2. Resolve eligible item codes ────────────────────────────────────────
    let eligibleItemWhere = { ...itemWhere };
    if (itemCodes && itemCodes.trim()) {
      const codes = itemCodes.split(',').map(c => c.trim()).filter(Boolean);
      eligibleItemWhere.itemCode = { in: codes };
    } else {
      // Filter by manufacturer and/or category if no explicit item codes given
      const conditions = [];
      if (manufacturer && manufacturer.trim()) {
        const cleanMfg = manufacturer.replace(/pvt\.?\s*ltd\.?/i, '').replace(/limited/i, '').trim();
        conditions.push({ mfgData: { contains: cleanMfg } });
      }
      if (category && category.trim()) {
        conditions.push({ parentGrp: { contains: category.trim() } });
      }
      if (conditions.length > 0) {
        eligibleItemWhere.OR = conditions;
      }
    }

    const eligibleItems = await prisma.item.findMany({
      where: eligibleItemWhere,
      select: { itemCode: true, name: true, mfgData: true, parentGrp: true },
    });

    const itemMap = new Map();
    eligibleItems.forEach(item => {
      itemMap.set(item.itemCode, {
        itemCode: item.itemCode,
        name: item.name,
        mfgData: item.mfgData || '',
        category: item.parentGrp || '',
        // Purchases
        grossPurchaseQty: 0,
        returnPurchaseQty: 0,
        purchaseQty: 0,
        grossPurchaseValue: 0,
        returnPurchaseValue: 0,
        purchaseValue: 0,
        // Sales
        grossSalesQty: 0,
        returnSalesQty: 0,
        salesQty: 0,
        grossSalesValue: 0,
        returnSalesValue: 0,
        salesValue: 0,
      });
    });

    const eligibleCodes = eligibleItems.map(i => i.itemCode);

    // ── 3. Determine effective FY filter ─────────────────────────────────────
    // If startDate or endDate is specified, or for multi-year / seasonal analysis,
    // query across all company FYs so that date ranges matching previous years/seasons work seamlessly.
    const isExplicitDateRange = Boolean(startDate || endDate);
    const effectiveFyFilter = (!isExplicitDateRange && financialYearId && financialYearId !== 'all')
      ? financialYearId
      : (companyFyIds.length > 0 ? { in: companyFyIds } : undefined);

    const baseVoucherWhere = {
      ...(effectiveFyFilter ? { financialYearId: effectiveFyFilter } : {}),
      ...partyNameFilter,
    };

    // Purchase & Purchase Return vouchers
    const purchaseVoucherWhere = {
      ...baseVoucherWhere,
      type: 'PURCHASE',
    };
    applyIstDateFilter(purchaseVoucherWhere, startDate, endDate);

    const purchaseReturnVoucherWhere = {
      ...baseVoucherWhere,
      type: 'PURCHASE_RETURN',
    };
    applyIstDateFilter(purchaseReturnVoucherWhere, startDate, endDate);

    if (eligibleCodes.length > 0) {
      const [purchaseItems, returnItems] = await Promise.all([
        prisma.voucherItem.findMany({
          where: {
            ...(effectiveFyFilter ? { financialYearId: effectiveFyFilter } : {}),
            itemCode: { in: eligibleCodes },
            voucher: purchaseVoucherWhere,
          },
          select: { itemCode: true, qty: true, amount: true },
        }),
        prisma.voucherItem.findMany({
          where: {
            ...(effectiveFyFilter ? { financialYearId: effectiveFyFilter } : {}),
            itemCode: { in: eligibleCodes },
            voucher: purchaseReturnVoucherWhere,
          },
          select: { itemCode: true, qty: true, amount: true },
        }),
      ]);

      purchaseItems.forEach(pi => {
        const entry = itemMap.get(pi.itemCode);
        if (entry) {
          entry.grossPurchaseQty   += (pi.qty    || 0);
          entry.grossPurchaseValue += (pi.amount || 0);
        }
      });

      returnItems.forEach(ri => {
        const entry = itemMap.get(ri.itemCode);
        if (entry) {
          entry.returnPurchaseQty   += (ri.qty    || 0);
          entry.returnPurchaseValue += (ri.amount || 0);
        }
      });

      // Calculate net purchases per item
      itemMap.forEach(entry => {
        entry.purchaseQty   = Math.max(0, entry.grossPurchaseQty - entry.returnPurchaseQty);
        entry.purchaseValue = Math.max(0, entry.grossPurchaseValue - entry.returnPurchaseValue);
      });
    }

    // ── 4. Sales & Sales Return vouchers — net sales qty per eligible item ────
    const saleVoucherWhere = {
      ...(effectiveFyFilter ? { financialYearId: effectiveFyFilter } : {}),
      type: { in: ['SALE', 'SALES'] },
    };
    applyIstDateFilter(saleVoucherWhere, startDate, endDate);

    const saleReturnVoucherWhere = {
      ...(effectiveFyFilter ? { financialYearId: effectiveFyFilter } : {}),
      type: { in: ['SALE_RETURN', 'SALES_RETURN'] },
    };
    applyIstDateFilter(saleReturnVoucherWhere, startDate, endDate);

    if (eligibleCodes.length > 0) {
      const [saleItems, saleReturnItems] = await Promise.all([
        prisma.voucherItem.findMany({
          where: {
            ...(effectiveFyFilter ? { financialYearId: effectiveFyFilter } : {}),
            itemCode: { in: eligibleCodes },
            voucher: saleVoucherWhere,
          },
          select: { itemCode: true, qty: true, amount: true },
        }),
        prisma.voucherItem.findMany({
          where: {
            ...(effectiveFyFilter ? { financialYearId: effectiveFyFilter } : {}),
            itemCode: { in: eligibleCodes },
            voucher: saleReturnVoucherWhere,
          },
          select: { itemCode: true, qty: true, amount: true },
        }),
      ]);

      saleItems.forEach(si => {
        const entry = itemMap.get(si.itemCode);
        if (entry) {
          entry.grossSalesQty   += (si.qty    || 0);
          entry.grossSalesValue += (si.amount || 0);
        }
      });

      saleReturnItems.forEach(sri => {
        const entry = itemMap.get(sri.itemCode);
        if (entry) {
          entry.returnSalesQty   += (sri.qty    || 0);
          entry.returnSalesValue += (sri.amount || 0);
        }
      });

      // Calculate net sales per item
      itemMap.forEach(entry => {
        entry.salesQty   = Math.max(0, entry.grossSalesQty - entry.returnSalesQty);
        entry.salesValue = Math.max(0, entry.grossSalesValue - entry.returnSalesValue);
      });
    }

    // ── 5. Payment vouchers made to these parties ────────────────────────────
    const paymentVoucherWhere = {
      ...baseVoucherWhere,
      type: 'PAYMENT',
    };
    applyIstDateFilter(paymentVoucherWhere, startDate, endDate);

    const paymentVouchers = await prisma.voucher.findMany({
      where: paymentVoucherWhere,
      select: { id: true, totalAmt: true, date: true, vchNo: true, shortNarration: true },
      orderBy: { date: 'desc' },
    });

    const totalPaymentsMade = paymentVouchers.reduce((sum, v) => sum + (v.totalAmt || 0), 0);

    // ── 6. Total purchases & purchase returns across ALL items for this party ──
    const [allPurchaseVouchers, allPurchaseReturnVouchers] = await Promise.all([
      prisma.voucher.findMany({
        where: purchaseVoucherWhere,
        select: { totalAmt: true, date: true, vchNo: true },
        orderBy: { date: 'desc' },
      }),
      prisma.voucher.findMany({
        where: purchaseReturnVoucherWhere,
        select: { totalAmt: true, date: true, vchNo: true },
        orderBy: { date: 'desc' },
      }),
    ]);

    const totalGrossPurchaseValue = allPurchaseVouchers.reduce((sum, v) => sum + (v.totalAmt || 0), 0);
    const totalPurchaseReturnValue = allPurchaseReturnVouchers.reduce((sum, v) => sum + (v.totalAmt || 0), 0);
    const totalNetPurchaseValue = Math.max(0, totalGrossPurchaseValue - totalPurchaseReturnValue);

    // Optional advance booking amount from query (already included in totalPaymentsMade in Busy; do not add)
    const advanceBooking = Math.max(0, parseFloat(req.query.advanceBooking) || 0);
    const effectivePayments = totalPaymentsMade;

    const includeOpeningBal = req.query.includeOpeningBal === 'true';
    const effectiveOpeningBal = Math.max(0, parseFloat(req.query.customOpeningBal) || accountOpeningBalance || 0);
    const effectivePayable = totalNetPurchaseValue + (includeOpeningBal ? effectiveOpeningBal : 0);
    const overallClosingBalance = Math.max(0, effectivePayable - totalPaymentsMade);
    const simulatedClosingBalance = overallClosingBalance;

    // ── 7. Compute eligible item-level closing balance (pro-rated by net purchase value) ──
    const eligiblePurchaseTotal = [...itemMap.values()].reduce((s, e) => s + e.purchaseValue, 0);
    const items = [...itemMap.values()].map(entry => {
      const itemShare = eligiblePurchaseTotal > 0
        ? (entry.purchaseValue / eligiblePurchaseTotal)
        : 0;
      const itemPaymentShare = itemShare * totalPaymentsMade;
      const itemClosingBalance = Math.max(0, entry.purchaseValue - itemPaymentShare);

      return {
        ...entry,
        closingBalance: Math.round(itemClosingBalance * 100) / 100,
      };
    });

    // ── 8. Logs (recent payments, purchases, returns) ─────────────────────────
    const recentPayments = paymentVouchers.slice(0, 150).map(v => ({
      id: v.id,
      date: v.date,
      vchNo: v.vchNo,
      amount: v.totalAmt,
      narration: v.shortNarration,
    }));

    const recentPurchases = allPurchaseVouchers.slice(0, 50).map(v => ({
      date: v.date,
      vchNo: v.vchNo,
      amount: v.totalAmt,
    }));

    const recentReturns = allPurchaseReturnVouchers.slice(0, 50).map(v => ({
      date: v.date,
      vchNo: v.vchNo,
      amount: v.totalAmt,
    }));

    res.json({
      party: { names: isAllSuppliers ? ['All Suppliers'] : rawNames, name: isAllSuppliers ? 'All Suppliers' : rawNames.join(', ') },
      accounts: matchedAccounts,
      openingBalance: Math.round(accountOpeningBalance * 100) / 100,
      initialOpeningBalance: Math.round(initialAccountOpeningBalance * 100) / 100,
      periodStartDate: startDate || null,
      periodEndDate: endDate || null,
      includeOpeningBal,
      items,
      totals: {
        totalGrossPurchaseValue:  Math.round(totalGrossPurchaseValue  * 100) / 100,
        totalPurchaseReturnValue: Math.round(totalPurchaseReturnValue * 100) / 100,
        totalPurchaseValue:       Math.round(totalNetPurchaseValue    * 100) / 100,
        openingBalance:           Math.round(accountOpeningBalance    * 100) / 100,
        includeOpeningBal,
        totalPayable:             Math.round(effectivePayable         * 100) / 100,
        eligiblePurchaseValue:    Math.round(eligiblePurchaseTotal    * 100) / 100,
        totalPaymentsMade:        Math.round(totalPaymentsMade        * 100) / 100,
        totalPaymentsWithOpening: Math.round((totalPaymentsMade + (effectiveOpeningBal || 0)) * 100) / 100,
        advanceBooking:           Math.round(advanceBooking           * 100) / 100,
        effectivePayments:        Math.round(effectivePayments        * 100) / 100,
        overallClosingBalance:    Math.round(overallClosingBalance    * 100) / 100,
        simulatedClosingBalance:  Math.round(simulatedClosingBalance  * 100) / 100,
        eligibleItemCount:        items.length,
        // Purchase Quantities
        totalGrossPurchaseQty:    items.reduce((s, i) => s + (i.grossPurchaseQty || 0), 0),
        totalPurchaseReturnQty:   items.reduce((s, i) => s + (i.returnPurchaseQty || 0), 0),
        totalPurchaseQty:         items.reduce((s, i) => s + i.purchaseQty, 0),
        // Sales Quantities
        totalGrossSalesQty:       items.reduce((s, i) => s + (i.grossSalesQty || 0), 0),
        totalSalesReturnQty:      items.reduce((s, i) => s + (i.returnSalesQty || 0), 0),
        totalSalesQty:            items.reduce((s, i) => s + i.salesQty, 0),
      },
      recentPayments,
      recentPurchases,
      recentReturns,
    });
  } catch (err) {
    console.error('[DiscountPlanner] /summary error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════════════
// DATABASE PERSISTENCE: CALCULATIONS
// ════════════════════════════════════════════════════════════════════════════

// ─── POST /calculations ──────────────────────────────────────────────────────
router.post('/calculations', async (req, res) => {
  try {
    const data = req.body;
    if (!data) return res.status(400).json({ error: 'Calculation data is required' });

    const partyNamesStr = typeof data.partyNames === 'string'
      ? data.partyNames
      : JSON.stringify(data.partyNames || []);

    const calculation = await prisma.discountCalculation.create({
      data: {
        title: (data.title || `Discount Plan - ${new Date().toLocaleDateString('en-IN')}`).trim(),
        partyNames: partyNamesStr,
        ruleId: data.ruleId ? String(data.ruleId) : null,
        ruleName: data.ruleName || null,
        startDate: data.startDate || null,
        endDate: data.endDate || null,
        datePreset: data.datePreset || null,

        grossPurchaseValue: Number(data.grossPurchaseValue) || 0,
        purchaseReturnValue: Number(data.purchaseReturnValue) || 0,
        netPurchaseValue: Number(data.netPurchaseValue) || 0,
        totalPurchaseQty: Number(data.totalPurchaseQty) || 0,
        grossSalesQty: Number(data.grossSalesQty) || 0,
        salesReturnQty: Number(data.salesReturnQty) || 0,
        totalSalesQty: Number(data.totalSalesQty) || 0,
        totalPaymentsMade: Number(data.totalPaymentsMade) || 0,
        advanceBookingAmt: Number(data.advanceBookingAmt) || 0,
        openingBalanceAmt: Number(data.openingBalanceAmt) || 0,
        includeOpeningBalance: Boolean(data.includeOpeningBalance),
        closingBalance: Number(data.closingBalance) || 0,

        advanceIncentiveEarned: Number(data.advanceIncentiveEarned) || 0,
        plannedPaymentAmt: data.plannedPaymentAmt !== undefined && data.plannedPaymentAmt !== null ? Number(data.plannedPaymentAmt) : null,
        remainingBalance: Number(data.remainingBalance) || 0,
        netCashNeeded: Number(data.netCashNeeded) || 0,

        cashDiscountPct: Number(data.cashDiscountPct) || 0,
        cashDiscountFromPayments: Number(data.cashDiscountFromPayments) || 0,
        cashDiscountOnClosing: Number(data.cashDiscountOnClosing) || 0,
        combinedCashDiscount: Number(data.combinedCashDiscount) || 0,
        volumeDiscountEarned: Number(data.volumeDiscountEarned) || 0,
        otherDiscountsEarned: Number(data.otherDiscountsEarned) || 0,
        totalDiscountEarned: Number(data.totalDiscountEarned) || 0,
        includeBookingInTotal: Boolean(data.includeBookingInTotal !== false),

        evaluatedPayments: typeof data.evaluatedPayments === 'string' ? data.evaluatedPayments : JSON.stringify(data.evaluatedPayments || []),
        itemsBreakdown: typeof data.itemsBreakdown === 'string' ? data.itemsBreakdown : JSON.stringify(data.itemsBreakdown || []),
        ruleSnapshot: typeof data.ruleSnapshot === 'string' ? data.ruleSnapshot : JSON.stringify(data.ruleSnapshot || {}),
        paymentSettings: typeof data.paymentSettings === 'string' ? data.paymentSettings : JSON.stringify(data.paymentSettings || {}),

        notes: data.notes || '',
        status: data.status || 'SAVED',
      },
    });

    res.status(201).json(calculation);
  } catch (err) {
    console.error('[DiscountPlanner] POST /calculations error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /calculations ───────────────────────────────────────────────────────
router.get('/calculations', async (req, res) => {
  try {
    const { partyName, status, limit = 50 } = req.query;
    const where = {};
    if (status) where.status = status;
    if (partyName) {
      where.partyNames = { contains: partyName };
    }

    const calculations = await prisma.discountCalculation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(100, Math.max(1, parseInt(limit) || 50)),
      select: {
        id: true,
        title: true,
        partyNames: true,
        ruleId: true,
        ruleName: true,
        startDate: true,
        endDate: true,
        datePreset: true,
        netPurchaseValue: true,
        totalPurchaseQty: true,
        totalSalesQty: true,
        totalPaymentsMade: true,
        advanceBookingAmt: true,
        closingBalance: true,
        combinedCashDiscount: true,
        volumeDiscountEarned: true,
        advanceIncentiveEarned: true,
        otherDiscountsEarned: true,
        totalDiscountEarned: true,
        netCashNeeded: true,
        remainingBalance: true,
        notes: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.json(calculations);
  } catch (err) {
    console.error('[DiscountPlanner] GET /calculations error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /calculations/:id ───────────────────────────────────────────────────
router.get('/calculations/:id', async (req, res) => {
  try {
    const calculation = await prisma.discountCalculation.findUnique({
      where: { id: req.params.id },
    });
    if (!calculation) return res.status(404).json({ error: 'Calculation not found' });

    const parsed = {
      ...calculation,
      partyNames: (() => {
        try { return JSON.parse(calculation.partyNames); } catch  { return calculation.partyNames; }
      })(),
      evaluatedPayments: (() => {
        try { return JSON.parse(calculation.evaluatedPayments || '[]'); } catch  { return []; }
      })(),
      itemsBreakdown: (() => {
        try { return JSON.parse(calculation.itemsBreakdown || '[]'); } catch  { return []; }
      })(),
      ruleSnapshot: (() => {
        try { return JSON.parse(calculation.ruleSnapshot || '{}'); } catch  { return {}; }
      })(),
      paymentSettings: (() => {
        try { return JSON.parse(calculation.paymentSettings || '{}'); } catch  { return {}; }
      })(),
    };

    res.json(parsed);
  } catch (err) {
    console.error('[DiscountPlanner] GET /calculations/:id error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── PUT /calculations/:id ───────────────────────────────────────────────────
router.put('/calculations/:id', async (req, res) => {
  try {
    const { title, notes, status } = req.body;
    const updateData = {};
    if (title !== undefined) updateData.title = String(title).trim();
    if (notes !== undefined) updateData.notes = String(notes);
    if (status !== undefined) updateData.status = String(status);

    const updated = await prisma.discountCalculation.update({
      where: { id: req.params.id },
      data: updateData,
    });
    res.json(updated);
  } catch (err) {
    console.error('[DiscountPlanner] PUT /calculations/:id error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── DELETE /calculations/:id ────────────────────────────────────────────────
router.delete('/calculations/:id', async (req, res) => {
  try {
    await prisma.discountCalculation.delete({
      where: { id: req.params.id },
    });
    res.json({ success: true, id: req.params.id });
  } catch (err) {
    console.error('[DiscountPlanner] DELETE /calculations/:id error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ════════════════════════════════════════════════════════════════════════════
// DATABASE PERSISTENCE: RULES
// ════════════════════════════════════════════════════════════════════════════

// ─── GET /rules ──────────────────────────────────────────────────────────────
router.get('/rules', async (req, res) => {
  try {
    const rules = await prisma.discountRule.findMany({
      orderBy: { updatedAt: 'desc' },
    });
    const parsed = rules.map(r => ({
      ...r,
      partyNames: (() => { try { return JSON.parse(r.partyNames); } catch  { return []; } })(),
      dateWiseCashDiscounts: (() => { try { return JSON.parse(r.dateWiseCashDiscounts || '[]'); } catch  { return []; } })(),
      quantitySlabs: (() => { try { return JSON.parse(r.quantitySlabs || '[]'); } catch  { return []; } })(),
      otherDiscounts: (() => { try { return JSON.parse(r.otherDiscounts || '[]'); } catch  { return []; } })(),
      selectedItems: (() => { try { return JSON.parse(r.selectedItems || '[]'); } catch  { return []; } })(),
    }));
    res.json(parsed);
  } catch (err) {
    console.error('[DiscountPlanner] GET /rules error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /rules ─────────────────────────────────────────────────────────────
router.post('/rules', async (req, res) => {
  try {
    const r = req.body;
    if (!r) return res.status(400).json({ error: 'Rule data is required' });

    const ruleData = {
      partyNames: typeof r.partyNames === 'string' ? r.partyNames : JSON.stringify(r.partyNames || []),
      startDate: r.startDate || null,
      endDate: r.endDate || null,
      includeOpeningBalance: Boolean(r.includeOpeningBalance),
      openingBalanceAmt: Number(r.openingBalanceAmt) || 0,
      advanceBookingAmt: Number(r.advanceBookingAmt) || 0,
      advanceIncentiveType: r.advanceIncentiveType || 'per_packet',
      advanceIncentiveRate: Number(r.advanceIncentiveRate) || 0,
      cashDiscountMode: r.cashDiscountMode || 'flat',
      cashDiscountPct: Number(r.cashDiscountPct) || 0,
      paymentDueDay: parseInt(r.paymentDueDay) || 20,
      dateWiseCashDiscounts: typeof r.dateWiseCashDiscounts === 'string' ? r.dateWiseCashDiscounts : JSON.stringify(r.dateWiseCashDiscounts || []),
      volumeDiscountMode: r.volumeDiscountMode || 'none',
      productDiscountPerUnit: Number(r.productDiscountPerUnit) || 0,
      productDiscountMinQty: Number(r.productDiscountMinQty) || 0,
      quantitySlabs: typeof r.quantitySlabs === 'string' ? r.quantitySlabs : JSON.stringify(r.quantitySlabs || []),
      otherDiscounts: typeof r.otherDiscounts === 'string' ? r.otherDiscounts : JSON.stringify(r.otherDiscounts || []),
      eligibilityType: r.eligibilityType || 'manufacturer',
      manufacturer: r.manufacturer || null,
      category: r.category || null,
      selectedItems: typeof r.selectedItems === 'string' ? r.selectedItems : JSON.stringify(r.selectedItems || []),
      notes: r.notes || '',
    };

    let savedRule;
    if (r.id) {
      savedRule = await prisma.discountRule.upsert({
        where: { id: String(r.id) },
        update: ruleData,
        create: { id: String(r.id), ...ruleData },
      });
    } else {
      savedRule = await prisma.discountRule.create({
        data: ruleData,
      });
    }

    res.json(savedRule);
  } catch (err) {
    console.error('[DiscountPlanner] POST /rules error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─── DELETE /rules/:id ───────────────────────────────────────────────────────
router.delete('/rules/:id', async (req, res) => {
  try {
    await prisma.discountRule.delete({
      where: { id: String(req.params.id) },
    });
    res.json({ success: true, id: req.params.id });
  } catch (err) {
    console.error('[DiscountPlanner] DELETE /rules/:id error:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;


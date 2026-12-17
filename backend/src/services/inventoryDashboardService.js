const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();

const inventoryCache = new Map();
const INVENTORY_CACHE_TTL = 120000;
const MAX_INVENTORY_CACHE = 50;

function clearInventoryCache() {
  inventoryCache.clear();
}

function medianOf(arr) {
  if (!arr || arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/**
 * Shared cost/selling rate resolver so single-MC focus views keep company-wide
 * godown valuations invariant instead of drifting on sparse local vouchers.
 */
function deriveItemRates(stats) {
  const purePurchAvgCost = stats.purePurchaseQty > 0 ? (stats.purePurchaseAmount / stats.purePurchaseQty) : 0;
  const allInwardAvgCost = stats.paidQtyIn > 0
    ? (stats.paidAmountIn / stats.paidQtyIn)
    : (stats.qtyIn > 0 && stats.amountIn > 0 ? (stats.amountIn / stats.qtyIn) : 0);
  const medPurch = medianOf(stats.purchaseRates);
  const avgSale = stats.salesCount > 0 && stats.salesAmount > 0 ? (stats.salesAmount / stats.salesCount) : 0;
  const medSale = medianOf(stats.saleRates);

  let sellingPrice = 0;
  let sellingSource = 'NONE';
  if (medSale > 0 && stats.saleRates.length >= 2) {
    sellingPrice = (stats.lastSaleRate > 0 && stats.lastSaleRate <= medSale * 1.8) ? stats.lastSaleRate : medSale;
    sellingSource = 'SALES';
  } else if (stats.lastSaleRate > 0) {
    sellingPrice = stats.lastSaleRate;
    sellingSource = 'SALES';
  } else if (avgSale > 0) {
    sellingPrice = avgSale;
    sellingSource = 'SALES';
  }

  let costPrice = 0;
  let costSource = 'NONE';
  if (medPurch > 0 && stats.purchaseRates.length >= 2) {
    costPrice = (purePurchAvgCost > 0 && purePurchAvgCost <= medPurch * 1.8) ? purePurchAvgCost : medPurch;
    costSource = 'PURCHASE';
  } else if (purePurchAvgCost > 0) {
    costPrice = purePurchAvgCost;
    costSource = 'PURCHASE';
  } else if (stats.lastPurchaseRate > 0) {
    costPrice = stats.lastPurchaseRate;
    costSource = 'PURCHASE';
  } else if (stats.openingRate > 0) {
    costPrice = stats.openingRate;
    costSource = 'OPENING_VALUATION';
  } else if (allInwardAvgCost > 0) {
    costPrice = allInwardAvgCost;
    costSource = 'INWARD_FALLBACK';
  }

  if (costPrice > 0 && sellingPrice > 0 && costPrice > sellingPrice * 2.2) {
    costPrice = medPurch > 0 && medPurch <= sellingPrice * 1.5 ? medPurch : (sellingPrice * 0.85);
    costSource = medPurch > 0 && medPurch <= sellingPrice * 1.5 ? 'PURCHASE' : 'ESTIMATED_85';
  }
  if (costPrice <= 0 && sellingPrice > 0) {
    costPrice = sellingPrice * 0.85;
    costSource = 'ESTIMATED_85';
  }
  if (sellingPrice <= 0 && costPrice > 0) {
    sellingPrice = costPrice * 1.15;
    sellingSource = 'ESTIMATED_115';
  }

  return { costPrice, costSource, sellingPrice, sellingSource };
}

function recordRateStats(stats, type, qty, amount, unitRate, vDate) {
  if (type === 'PURCHASE' || type === 'SALES_RETURN' || type === 'STOCK_JOURNAL_IN' || type === 'MATERIAL_RECEIPT') {
    stats.qtyIn += qty;
    stats.amountIn += amount;
    if (amount > 0 && qty > 0) {
      stats.paidQtyIn += qty;
      stats.paidAmountIn += amount;
      if (type === 'PURCHASE') {
        stats.purePurchaseQty += qty;
        stats.purePurchaseAmount += amount;
        if (unitRate > 0) stats.purchaseRates.push(unitRate);
      }
    }
    if (vDate && type === 'PURCHASE' && (!stats.lastPurchaseDate || vDate >= stats.lastPurchaseDate)) {
      stats.lastPurchaseDate = vDate;
      if (unitRate > 0) stats.lastPurchaseRate = unitRate;
    }
  } else if (type === 'SALES') {
    if (amount > 0 && qty > 0) {
      stats.salesCount += qty;
      stats.salesAmount += amount;
      if (unitRate > 0) stats.saleRates.push(unitRate);
      if (vDate && (!stats.lastSaleDate || vDate >= stats.lastSaleDate)) {
        stats.lastSaleDate = vDate;
        if (unitRate > 0) stats.lastSaleRate = unitRate;
      }
    }
  }
}

function computeFyStartDate(cutoffDate, fyStartDate = null) {
  if (fyStartDate) {
    const dt = new Date(fyStartDate);
    if (!isNaN(dt.getTime())) return dt;
  }
  const y = cutoffDate.getFullYear();
  const m = cutoffDate.getMonth();
  const startYear = m >= 3 ? y : y - 1;
  return new Date(Date.UTC(startYear, 3, 1, 0, 0, 0));
}

class InventoryDashboardService {
  async getInventoryDashboard(companyId, financialYearId, query = {}) {
    const requestedMc = query?.materialCenterCode ? String(query.materialCenterCode).trim() : 'ALL';
    const mcFilterActive = Boolean(requestedMc && requestedMc.toUpperCase() !== 'ALL');

    const settings = await prisma.syncSettings?.findUnique?.({ where: { id: 'default' } }).catch(() => null);
    const hideZeroFlag = Boolean(settings && settings.hideZeroTxnMasters);

    const cacheKey = `${companyId || 'all'}:::${financialYearId || 'all'}:::${mcFilterActive ? requestedMc : 'ALL'}:::${hideZeroFlag ? '1' : '0'}`;
    const cached = inventoryCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < INVENTORY_CACHE_TTL) {
      return cached.data;
    }

    let voucherFilter = {};
    if (companyId) {
      voucherFilter.financialYear = { companyId: companyId };
    }

    let cutoffDate = new Date();
    let fyObj = null;
    if (financialYearId && financialYearId !== 'all' && financialYearId !== 'ALL') {
      voucherFilter.financialYearId = financialYearId;
      fyObj = await prisma.financialYear?.findUnique?.({ where: { id: financialYearId } }).catch(() => null);
      if (fyObj && fyObj.endDate) {
        cutoffDate = new Date(Math.min(cutoffDate.getTime(), new Date(fyObj.endDate).getTime()));
        voucherFilter.date = { lte: cutoffDate };
      }
    }

    const fyStartDt = computeFyStartDate(cutoffDate, fyObj?.startDate || null);

    // Load Material Centres first so primary centre & voucher attribution stay deterministic
    let rawMcs = [];
    try {
      if (companyId && typeof prisma.$queryRawUnsafe === 'function') {
        rawMcs = await prisma.$queryRawUnsafe(
          `SELECT * FROM "MaterialCenter" WHERE "companyId" = ? ORDER BY "name" ASC`,
          companyId
        );
      }
    } catch (_) {}

    if (!rawMcs || rawMcs.length === 0) {
      try {
        const compRec = companyId ? await prisma.company?.findUnique?.({ where: { id: companyId } }).catch(() => null) : null;
        if (compRec?.companyCode) {
          const path = require('path');
          const fs = require('fs');
          const dataDir = fs.existsSync(path.join(process.cwd(), 'data')) ? 'data' : 'Data';
          const mastersPath = path.join(process.cwd(), dataDir, compRec.companyCode, 'masters.json');
          if (fs.existsSync(mastersPath)) {
            const mData = JSON.parse(fs.readFileSync(mastersPath, 'utf8'));
            if (Array.isArray(mData.materialCenters) && mData.materialCenters.length > 0) {
              rawMcs = mData.materialCenters;
            }
          }
        }
      } catch (_) {}
    }

    if (!rawMcs || rawMcs.length === 0) {
      rawMcs = [{ code: 'MAIN', name: 'Main Location', printName: 'Main Location', parentGrp: 'Stores' }];
    }

    const primaryMcObj = rawMcs.find(m => /main/i.test(String(m.code || '') + ' ' + String(m.name || ''))) || rawMcs[0];
    const primaryMcCode = String(primaryMcObj.code || 'MAIN').trim();
    const mcCodeSet = new Set(rawMcs.map(m => String(m.code).trim()));

    const itemFilter = companyId ? { companyId } : {};
    const batchWhere = companyId ? { companyId, closingStock: { gt: 0 } } : { closingStock: { gt: 0 } };

    const [allItemsRaw, allMasterItems, imcoRows, activeBatches] = await Promise.all([
      prisma.voucherItem.findMany({
        where: Object.keys(voucherFilter).length > 0 ? { voucher: voucherFilter } : {},
        select: {
          itemCode: true,
          qty: true,
          amount: true,
          materialCenterCode: true,
          voucher: { select: { type: true, date: true, vchNo: true, partyName: true, materialCenterCode: true } }
        },
        orderBy: { voucher: { date: 'asc' } }
      }),
      prisma.item.findMany({
        where: itemFilter,
        select: {
          id: true,
          itemCode: true,
          name: true,
          parentGrp: true,
          mfgData: true,
          caseSize: true,
          hsnCode: true,
          openingStock: true
        }
      }),
      (companyId && typeof prisma.$queryRawUnsafe === 'function')
        ? prisma.$queryRawUnsafe(
            `SELECT "itemCode", "materialCenterCode", "openingStock", "openingValuation" FROM "ItemMaterialCenterOpening" WHERE "companyId" = ?`,
            companyId
          ).catch(() => [])
        : Promise.resolve([]),
      typeof prisma.batch?.findMany === 'function'
        ? prisma.batch.findMany({
            where: batchWhere,
            select: { itemCode: true, batchNumber: true, closingStock: true, expiryDate: true }
          }).catch(() => [])
        : Promise.resolve([])
    ]);

    // Index Batch expiry risk per item
    const nowTime = cutoffDate.getTime();
    const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
    const expiryByItem = new Map();
    for (const b of (activeBatches || [])) {
      if (!b.itemCode || !b.expiryDate) continue;
      const key = String(b.itemCode).trim();
      const expMs = new Date(b.expiryDate).getTime();
      if (isNaN(expMs)) continue;
      const qty = Number(b.closingStock || 0);
      if (qty <= 0) continue;
      let rec = expiryByItem.get(key);
      if (!rec) {
        rec = { earliestExpiryDate: new Date(expMs), expiredQty: 0, expiringSoonQty: 0 };
        expiryByItem.set(key, rec);
      } else if (expMs < rec.earliestExpiryDate.getTime()) {
        rec.earliestExpiryDate = new Date(expMs);
      }
      if (expMs < nowTime) {
        rec.expiredQty += qty;
      } else if (expMs - nowTime <= sixtyDaysMs) {
        rec.expiringSoonQty += qty;
      }
    }

    // Index Material Centre openings per item
    const mcOpeningByItem = new Map();
    for (const row of (imcoRows || [])) {
      if (!row.itemCode) continue;
      const code = String(row.itemCode).trim();
      const mcCode = String(row.materialCenterCode || primaryMcCode).trim();
      if (!mcOpeningByItem.has(code)) mcOpeningByItem.set(code, new Map());
      mcOpeningByItem.get(code).set(mcCode, {
        openingStock: Number(row.openingStock || 0),
        openingValuation: Number(row.openingValuation || 0)
      });
    }

    const itemMap = new Map();
    allMasterItems.forEach(i => {
      if (i.itemCode != null) itemMap.set(String(i.itemCode).trim(), i);
      if (i.id != null) itemMap.set(String(i.id).trim(), i);
    });

    const createItemBucket = (codeKey, itemObj = null) => {
      const mcOpenMap = mcOpeningByItem.get(codeKey);
      let opStock = itemObj ? Number(itemObj.openingStock || 0) : 0;
      let opValuation = 0;

      let allMcOpStockSum = 0;
      let allMcOpValSum = 0;
      if (mcOpenMap && mcOpenMap.size > 0) {
        for (const v of mcOpenMap.values()) {
          allMcOpStockSum += Number(v.openingStock || 0);
          allMcOpValSum += Number(v.openingValuation || 0);
        }
        if (mcFilterActive) {
          const targetMcOp = mcOpenMap.get(requestedMc);
          opStock = targetMcOp ? targetMcOp.openingStock : 0;
          opValuation = targetMcOp ? targetMcOp.openingValuation : 0;
        } else {
          opValuation = allMcOpValSum;
        }
      } else if (mcFilterActive && requestedMc !== primaryMcCode) {
        opStock = 0;
      }

      const allMcOpeningRate = allMcOpStockSum > 0 && allMcOpValSum > 0 ? (allMcOpValSum / allMcOpStockSum) : 0;

      const byMc = {};
      rawMcs.forEach(mc => {
        const mcCode = String(mc.code).trim();
        let mcOp = 0;
        if (mcOpenMap && mcOpenMap.has(mcCode)) {
          mcOp = mcOpenMap.get(mcCode).openingStock;
        } else if (mcCode === primaryMcCode && (!mcOpenMap || mcOpenMap.size === 0)) {
          mcOp = itemObj ? Number(itemObj.openingStock || 0) : 0;
        }
        byMc[mcCode] = { opening: mcOp, inward: 0, outward: 0 };
      });

      const opRate = opStock > 0 && opValuation > 0 ? (opValuation / opStock) : 0;

      return {
        itemCode: itemObj?.itemCode || codeKey,
        name: itemObj?.name || `Item ${codeKey}`,
        group: itemObj?.parentGrp || 'General',
        parentGrp: itemObj?.parentGrp || 'General',
        manufacturer: itemObj?.mfgData || '',
        mfgData: itemObj?.mfgData || '',
        caseSize: itemObj?.caseSize ?? null,
        hsnCode: itemObj?.hsnCode || null,
        openingStock: opStock,
        openingValuation: opValuation,
        openingRate: opRate,
        allMcOpeningRate,
        allMcStats: mcFilterActive ? {
          openingRate: allMcOpeningRate || opRate,
          purePurchaseQty: 0,
          purePurchaseAmount: 0,
          paidQtyIn: 0,
          paidAmountIn: 0,
          qtyIn: allMcOpStockSum > 0 ? allMcOpStockSum : opStock,
          amountIn: 0,
          purchaseRates: [],
          lastPurchaseDate: null,
          lastPurchaseRate: 0,
          saleRates: [],
          salesCount: 0,
          salesAmount: 0,
          lastSaleDate: null,
          lastSaleRate: 0
        } : null,
        purchasedQtyIn: 0,
        purePurchaseQty: 0,
        purePurchaseAmount: 0,
        paidQtyIn: 0,
        paidAmountIn: 0,
        purchaseRates: [],
        saleRates: [],
        qtyIn: opStock,
        qtyOut: 0,
        amountIn: 0,
        amountOut: 0,
        salesCount: 0,
        salesAmount: 0,
        lastPurchaseDate: null,
        lastPurchaseRate: 0,
        lastPurchaseBillNo: null,
        lastPurchaseParty: null,
        lastSaleDate: null,
        lastSaleRate: 0,
        byMc,
        inwardEntries: opStock > 0 ? [{
          date: fyStartDt,
          qty: opStock,
          rate: opRate,
          amount: opValuation
        }] : []
      };
    };

    const inventoryMap = {};
    allMasterItems.forEach(item => {
      const codeKey = String(item.itemCode || item.id).trim();
      inventoryMap[codeKey] = createItemBucket(codeKey, item);
    });

    allItemsRaw.forEach(vi => {
      if (!vi.itemCode) return;
      const codeKey = String(vi.itemCode).trim();
      const rawLineMc = (vi.materialCenterCode || vi.voucher?.materialCenterCode || primaryMcCode).trim();
      const lineMcCode = mcCodeSet.has(rawLineMc) ? rawLineMc : primaryMcCode;

      let inv = inventoryMap[codeKey];
      if (!inv) {
        const itemObj = itemMap.get(codeKey);
        const actualKey = itemObj ? String(itemObj.itemCode || itemObj.id).trim() : codeKey;
        if (inventoryMap[actualKey]) {
          inv = inventoryMap[actualKey];
        } else {
          inv = createItemBucket(actualKey, itemObj);
          inventoryMap[actualKey] = inv;
        }
      }

      const type = vi.voucher ? vi.voucher.type : '';
      const vDate = vi.voucher?.date ? new Date(vi.voucher.date) : null;
      const qty = vi.qty || 0;
      const amount = vi.amount || 0;
      const unitRate = qty > 0 ? (amount / qty) : 0;

      // Always track per-Material-Centre movement so other MC cards remain accurate when filtering one MC
      if (type === 'PURCHASE' || type === 'SALES_RETURN' || type === 'STOCK_JOURNAL_IN' || type === 'MATERIAL_RECEIPT') {
        if (inv.byMc[lineMcCode]) inv.byMc[lineMcCode].inward += qty;
      } else if (type === 'SALES' || type === 'PURCHASE_RETURN' || type === 'STOCK_JOURNAL_OUT' || type === 'MATERIAL_ISSUE') {
        if (inv.byMc[lineMcCode]) inv.byMc[lineMcCode].outward += qty;
      }

      if (inv.allMcStats) {
        recordRateStats(inv.allMcStats, type, qty, amount, unitRate, vDate);
      }

      if (mcFilterActive && lineMcCode !== requestedMc) {
        return;
      }

      if (type === 'PURCHASE' || type === 'SALES_RETURN' || type === 'STOCK_JOURNAL_IN' || type === 'MATERIAL_RECEIPT') {
        inv.purchasedQtyIn += qty;
        inv.qtyIn += qty;
        inv.amountIn += amount;

        if (amount > 0 && qty > 0) {
          inv.paidQtyIn += qty;
          inv.paidAmountIn += amount;
          if (type === 'PURCHASE') {
            inv.purePurchaseQty += qty;
            inv.purePurchaseAmount += amount;
            if (unitRate > 0) inv.purchaseRates.push(unitRate);
          }
        }
        if (vDate) {
          if (type === 'PURCHASE' && (!inv.lastPurchaseDate || vDate >= inv.lastPurchaseDate)) {
            inv.lastPurchaseDate = vDate;
            if (unitRate > 0) inv.lastPurchaseRate = unitRate;
            inv.lastPurchaseBillNo = vi.voucher?.vchNo || null;
            inv.lastPurchaseParty = vi.voucher?.partyName || null;
          } else if (!inv.lastPurchaseDate) {
            inv.lastPurchaseDate = vDate;
          }
          inv.inwardEntries.push({ date: vDate, qty, rate: unitRate, amount });
        }
      } else if (type === 'SALES' || type === 'PURCHASE_RETURN' || type === 'STOCK_JOURNAL_OUT' || type === 'MATERIAL_ISSUE') {
        inv.qtyOut += qty;
        inv.amountOut += amount;

        if (type === 'SALES') {
          inv.salesCount += qty;
          inv.salesAmount += amount;
          if (unitRate > 0) inv.saleRates.push(unitRate);
          if (vDate && (!inv.lastSaleDate || vDate >= inv.lastSaleDate)) {
            inv.lastSaleDate = vDate;
            if (unitRate > 0) inv.lastSaleRate = unitRate;
          }
        }
      }
    });

    let inventoryList = Object.values(inventoryMap);

    if (hideZeroFlag) {
      inventoryList = inventoryList.filter(inv => {
        const hasAnyMcActivity = Object.values(inv.byMc || {}).some(
          m => (m.opening || 0) !== 0 || (m.inward || 0) > 0 || (m.outward || 0) > 0
        );
        return hasAnyMcActivity || (inv.openingStock || 0) !== 0 || (inv.purchasedQtyIn || 0) > 0 || (inv.qtyOut || 0) > 0 || (inv.salesCount || 0) > 0;
      });
    }

    const activeSpanDays = Math.max(30, Math.floor((nowTime - fyStartDt.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const activeMonths = Math.max(1, activeSpanDays / 30.4375);

    let totalCostValuation = 0;
    let totalSellingValuation = 0;
    let totalStockQty = 0;
    let totalWeightedAgeDays = 0;
    let deadCapitalValue = 0;
    let deadCapitalCount = 0;
    let agedStockValue = 0;
    let agedItemsCount = 0;
    let expiredValue = 0;
    let expiringSoonValue = 0;
    let expiringSoonCount = 0;

    const bucketTotals = {
      b0_30: { qty: 0, costValue: 0, sellingValue: 0 },
      b31_60: { qty: 0, costValue: 0, sellingValue: 0 },
      b61_90: { qty: 0, costValue: 0, sellingValue: 0 },
      b91_180: { qty: 0, costValue: 0, sellingValue: 0 },
      b180_plus: { qty: 0, costValue: 0, sellingValue: 0 }
    };

    const processedList = inventoryList.map(inv => {
      const isVisibleInScope = !hideZeroFlag || (inv.openingStock || 0) !== 0 || (inv.purchasedQtyIn || 0) > 0 || (inv.qtyOut || 0) > 0 || (inv.salesCount || 0) > 0;
      const currentQty = Math.round((inv.qtyIn - inv.qtyOut) * 100) / 100;

      // Separate true purchase costs from sales returns / adjustments
      let { costPrice, costSource, sellingPrice, sellingSource } = deriveItemRates(inv);
      const allMcRates = inv.allMcStats
        ? deriveItemRates(inv.allMcStats)
        : { costPrice, costSource, sellingPrice, sellingSource };

      // When focusing one godown without local purchases/sales, anchor to company-wide invoice rates
      if (mcFilterActive) {
        if (sellingSource !== 'SALES' && allMcRates.sellingSource === 'SALES') {
          sellingPrice = allMcRates.sellingPrice;
          sellingSource = allMcRates.sellingSource;
        }
        if (costSource !== 'PURCHASE' && allMcRates.costSource === 'PURCHASE') {
          costPrice = allMcRates.costPrice;
          costSource = allMcRates.costSource;
        } else if (costSource === 'NONE' && allMcRates.costPrice > 0) {
          costPrice = allMcRates.costPrice;
          costSource = allMcRates.costSource;
        }
        if (sellingPrice <= 0 && costPrice > 0) {
          sellingPrice = costPrice * 1.15;
          sellingSource = 'ESTIMATED_115';
        }
      }

      const stockValueAtCost = currentQty > 0 ? Math.round(currentQty * costPrice * 100) / 100 : 0;
      const stockValueAtSelling = currentQty > 0 ? Math.round(currentQty * sellingPrice * 100) / 100 : 0;
      const unrealizedMargin = Math.round((stockValueAtSelling - stockValueAtCost) * 100) / 100;
      const unrealizedMarginPct = stockValueAtSelling > 0 ? Math.round(((stockValueAtSelling - stockValueAtCost) / stockValueAtSelling) * 1000) / 10 : 0;

      let age0To30 = 0, age31To60 = 0, age61To90 = 0, age91To180 = 0, ageOver180 = 0;
      let totalItemAgeDaysWeighted = 0;
      let avgAgeDays = 0;

      if (isVisibleInScope && currentQty > 0) {
        const sortedInward = [...inv.inwardEntries].sort((a, b) => b.date.getTime() - a.date.getTime());
        let remaining = currentQty;

        for (const entry of sortedInward) {
          if (remaining <= 0) break;
          const allocQty = Math.min(remaining, entry.qty);
          const daysOld = Math.max(0, Math.floor((nowTime - entry.date.getTime()) / (1000 * 60 * 60 * 24)));
          totalItemAgeDaysWeighted += allocQty * daysOld;

          if (daysOld <= 30) age0To30 += allocQty;
          else if (daysOld <= 60) age31To60 += allocQty;
          else if (daysOld <= 90) age61To90 += allocQty;
          else if (daysOld <= 180) age91To180 += allocQty;
          else ageOver180 += allocQty;

          remaining -= allocQty;
        }

        if (remaining > 0) {
          ageOver180 += remaining;
          totalItemAgeDaysWeighted += remaining * 365;
        }

        avgAgeDays = Math.round(totalItemAgeDaysWeighted / currentQty);
        totalWeightedAgeDays += totalItemAgeDaysWeighted;
        totalStockQty += currentQty;
      }

      const daysSinceLastSale = inv.lastSaleDate
        ? Math.max(0, Math.floor((nowTime - inv.lastSaleDate.getTime()) / (1000 * 60 * 60 * 24)))
        : null;

      let agingCategory = 'FRESH';
      if (avgAgeDays <= 30) agingCategory = 'FRESH';
      else if (avgAgeDays <= 60) agingCategory = 'ACTIVE';
      else if (avgAgeDays <= 90) agingCategory = 'SLOW';
      else if (avgAgeDays <= 180) agingCategory = 'AT_RISK';
      else agingCategory = 'DEAD_CAPITAL';

      const isDeadStock = currentQty > 0 && (avgAgeDays > 180 || (daysSinceLastSale !== null && daysSinceLastSale > 180) || (daysSinceLastSale === null && avgAgeDays > 90));

      const avgMonthlySalesQty = inv.salesCount > 0 ? Math.round((inv.salesCount / activeMonths) * 10) / 10 : 0;
      const dailySalesRate = inv.salesCount > 0 ? (inv.salesCount / activeSpanDays) : 0;
      const stockCoverDays = (currentQty > 0 && dailySalesRate > 0) ? Math.min(9999, Math.round(currentQty / dailySalesRate)) : null;

      const expInfo = expiryByItem.get(String(inv.itemCode).trim()) || null;
      const expQty = expInfo ? Math.min(currentQty > 0 ? currentQty : 0, expInfo.expiredQty) : 0;
      const soonQty = expInfo ? Math.min(Math.max(0, (currentQty > 0 ? currentQty : 0) - expQty), expInfo.expiringSoonQty) : 0;
      const itemExpVal = Math.round(expQty * costPrice);
      const itemSoonVal = Math.round(soonQty * costPrice);

      if (isVisibleInScope && currentQty > 0) {
        totalCostValuation += stockValueAtCost;
        totalSellingValuation += stockValueAtSelling;
        expiredValue += itemExpVal;
        expiringSoonValue += itemSoonVal;
        if (expQty > 0 || soonQty > 0) expiringSoonCount += 1;

        bucketTotals.b0_30.qty += age0To30;
        bucketTotals.b0_30.costValue += age0To30 * costPrice;
        bucketTotals.b0_30.sellingValue += age0To30 * sellingPrice;

        bucketTotals.b31_60.qty += age31To60;
        bucketTotals.b31_60.costValue += age31To60 * costPrice;
        bucketTotals.b31_60.sellingValue += age31To60 * sellingPrice;

        bucketTotals.b61_90.qty += age61To90;
        bucketTotals.b61_90.costValue += age61To90 * costPrice;
        bucketTotals.b61_90.sellingValue += age61To90 * sellingPrice;

        bucketTotals.b91_180.qty += age91To180;
        bucketTotals.b91_180.costValue += age91To180 * costPrice;
        bucketTotals.b91_180.sellingValue += age91To180 * sellingPrice;

        bucketTotals.b180_plus.qty += ageOver180;
        bucketTotals.b180_plus.costValue += ageOver180 * costPrice;
        bucketTotals.b180_plus.sellingValue += ageOver180 * sellingPrice;

        if (isDeadStock) {
          deadCapitalValue += stockValueAtCost;
          deadCapitalCount += 1;
        }

        if (avgAgeDays > 90) {
          agedStockValue += stockValueAtCost;
          agedItemsCount += 1;
        }
      }

      const rowObj = {
        itemCode: inv.itemCode,
        name: inv.name,
        group: inv.group,
        parentGrp: inv.parentGrp,
        manufacturer: inv.manufacturer,
        mfgData: inv.mfgData,
        caseSize: inv.caseSize,
        hsnCode: inv.hsnCode,
        openingStock: inv.openingStock,
        purchasedQtyIn: inv.purchasedQtyIn,
        qtyIn: inv.qtyIn,
        qtyOut: inv.qtyOut,
        currentQty,
        salesCount: inv.salesCount,
        avgMonthlySalesQty,
        stockCoverDays,
        costPrice: Math.round(costPrice * 100) / 100,
        sellingPrice: Math.round(sellingPrice * 100) / 100,
        costSource,
        sellingSource,
        lastPurchaseRate: Math.round((inv.lastPurchaseRate || 0) * 100) / 100,
        lastPurchaseBillNo: inv.lastPurchaseBillNo,
        lastPurchaseParty: inv.lastPurchaseParty,
        lastSaleRate: Math.round((inv.lastSaleRate || 0) * 100) / 100,
        earliestExpiryDate: expInfo ? expInfo.earliestExpiryDate : null,
        expiredQty: expQty,
        expiringSoonQty: soonQty,
        expiredValue: itemExpVal,
        expiringSoonValue: itemSoonVal,
        stockValue: stockValueAtCost,
        stockValueAtCost,
        stockValueAtSelling,
        unrealizedMargin,
        unrealizedMarginPct,
        avgAgeDays,
        daysSinceLastSale,
        lastSaleDate: inv.lastSaleDate,
        lastPurchaseDate: inv.lastPurchaseDate,
        agingCategory,
        isDeadStock,
        _byMc: inv.byMc,
        _isVisibleInScope: isVisibleInScope,
        _costPriceRaw: costPrice,
        _sellingPriceRaw: sellingPrice,
        _allMcCostPriceRaw: allMcRates.costPrice,
        _allMcSellingPriceRaw: allMcRates.sellingPrice,
        buckets: {
          b0_30: { qty: age0To30, costValue: Math.round(age0To30 * costPrice), sellingValue: Math.round(age0To30 * sellingPrice), marginValue: Math.round(age0To30 * (sellingPrice - costPrice)) },
          b31_60: { qty: age31To60, costValue: Math.round(age31To60 * costPrice), sellingValue: Math.round(age31To60 * sellingPrice), marginValue: Math.round(age31To60 * (sellingPrice - costPrice)) },
          b61_90: { qty: age61To90, costValue: Math.round(age61To90 * costPrice), sellingValue: Math.round(age61To90 * sellingPrice), marginValue: Math.round(age61To90 * (sellingPrice - costPrice)) },
          b91_180: { qty: age91To180, costValue: Math.round(age91To180 * costPrice), sellingValue: Math.round(age91To180 * sellingPrice), marginValue: Math.round(age91To180 * (sellingPrice - costPrice)) },
          b180_plus: { qty: ageOver180, costValue: Math.round(ageOver180 * costPrice), sellingValue: Math.round(ageOver180 * sellingPrice), marginValue: Math.round(ageOver180 * (sellingPrice - costPrice)) }
        }
      };

      // Attach exact per-centre qty & value (without cloning totals across all godowns)
      rawMcs.forEach(mc => {
        const mcCode = String(mc.code).trim();
        const st = inv.byMc[mcCode] || { opening: 0, inward: 0, outward: 0 };
        const mcQty = Math.round((st.opening + st.inward - st.outward) * 100) / 100;
        const mcCellRate = (mcFilterActive && mcCode !== requestedMc)
          ? (allMcRates.costPrice || costPrice)
          : costPrice;
        rowObj[`mc_${mcCode}_qty`] = mcQty;
        rowObj[`mc_${mcCode}_val`] = mcQty > 0 ? Math.round(mcQty * mcCellRate * 100) / 100 : 0;
      });
      rowObj.materialCenter = mcFilterActive ? (rawMcs.find(m => String(m.code).trim() === requestedMc)?.name || requestedMc) : primaryMcObj.name;
      rowObj.materialCenterCode = mcFilterActive ? requestedMc : primaryMcCode;

      return rowObj;
    });

    // Material centres computed across all active items; item table/KPIs scoped to visible items
    const visibleProcessed = hideZeroFlag ? processedList.filter(i => i._isVisibleInScope) : processedList;

    const totalItems = visibleProcessed.length;
    const lowStockItemsCount = visibleProcessed.filter(i => i.currentQty > 0 && i.currentQty <= 10).length;
    const outOfStockCount = visibleProcessed.filter(i => i.currentQty === 0).length;
    const negativeStockCount = visibleProcessed.filter(i => i.currentQty < 0).length;
    const totalUnrealizedMargin = Math.max(0, Math.round((totalSellingValuation - totalCostValuation) * 100) / 100);
    const unrealizedMarginPct = totalSellingValuation > 0 ? Math.round((totalUnrealizedMargin / totalSellingValuation) * 1000) / 10 : 0;
    const overallAvgHoldingDays = totalStockQty > 0 ? Math.round(totalWeightedAgeDays / totalStockQty) : 0;
    const deadCapitalPct = totalCostValuation > 0 ? Math.round((deadCapitalValue / totalCostValuation) * 1000) / 10 : 0;

    const makeBucketSummary = (key, label, shortLabel, color) => {
      const b = bucketTotals[key];
      const costVal = Math.round(b.costValue);
      const sellVal = Math.round(b.sellingValue);
      return {
        key,
        label,
        shortLabel,
        qty: Math.round(b.qty),
        costValue: costVal,
        sellingValue: sellVal,
        marginValue: Math.max(0, sellVal - costVal),
        pct: totalCostValuation > 0 ? Math.round((b.costValue / totalCostValuation) * 1000) / 10 : 0,
        color
      };
    };

    const agingBuckets = {
      b0_30: makeBucketSummary('b0_30', '0–30 Days (Fresh)', '0–30d', '#10b981'),
      b31_60: makeBucketSummary('b31_60', '31–60 Days (Active)', '31–60d', '#3b82f6'),
      b61_90: makeBucketSummary('b61_90', '61–90 Days (Slow)', '61–90d', '#8b5cf6'),
      b91_180: makeBucketSummary('b91_180', '91–180 Days (At Risk)', '91–180d', '#f59e0b'),
      b180_plus: makeBucketSummary('b180_plus', '180+ Days (Dead Capital)', '180d+', '#ef4444')
    };

    const topMovingItems = [...visibleProcessed]
      .sort((a, b) => b.salesCount - a.salesCount)
      .slice(0, 5)
      .map(i => ({ name: i.name, salesQty: i.salesCount }));

    // Aggregate real per-Material-Centre summaries without cross-centre duplication
    const materialCenters = rawMcs.map(mc => {
      const mcCode = String(mc.code).trim();
      let mcTotalQty = 0;
      let costVal = 0;
      let sellVal = 0;
      let opSum = 0;
      let inSum = 0;
      let outSum = 0;
      let itemsCount = 0;

      processedList.forEach(item => {
        const st = item._byMc?.[mcCode] || { opening: 0, inward: 0, outward: 0 };
        const q = Math.round((st.opening + st.inward - st.outward) * 100) / 100;
        if (q > 0) {
          itemsCount++;
          const mcCostRate = item._allMcCostPriceRaw > 0 ? item._allMcCostPriceRaw : (item._costPriceRaw || 0);
          const mcSellRate = item._allMcSellingPriceRaw > 0 ? item._allMcSellingPriceRaw : (item._sellingPriceRaw || mcCostRate * 1.15);
          costVal += q * mcCostRate;
          sellVal += q * mcSellRate;
        }
        mcTotalQty += q;
        opSum += st.opening;
        inSum += st.inward;
        outSum += st.outward;
      });

      return {
        id: mc.id || mcCode,
        code: mcCode,
        name: mc.name || mc.printName || 'Main Location',
        printName: mc.printName || mc.name || 'Main Location',
        parentGrp: mc.parentGrp || 'Stores',
        totalItems: itemsCount,
        totalStockQty: Math.round(mcTotalQty * 100) / 100,
        costValuation: Math.round(costVal * 100) / 100,
        sellingValuation: Math.round(sellVal * 100) / 100,
        openingStock: Math.round(opSum * 100) / 100,
        inwardQty: Math.round(inSum * 100) / 100,
        outwardQty: Math.round(outSum * 100) / 100
      };
    });

    // Clean internal temporary properties before returning
    const cleanItems = visibleProcessed.map(({ _byMc, _isVisibleInScope, _costPriceRaw, _sellingPriceRaw, _allMcCostPriceRaw, _allMcSellingPriceRaw, ...rest }) => rest);

    const stockStatus = [...cleanItems].sort((a, b) => b.stockValueAtCost - a.stockValueAtCost);
    const topDeadStockItems = [...cleanItems]
      .filter(i => i.isDeadStock && i.currentQty > 0)
      .sort((a, b) => b.stockValueAtCost - a.stockValueAtCost)
      .slice(0, 10);

    const result = {
      kpis: {
        totalItems,
        totalStockValue: Math.round(totalCostValuation * 100) / 100,
        totalCostValuation: Math.round(totalCostValuation * 100) / 100,
        totalSellingValuation: Math.round(totalSellingValuation * 100) / 100,
        totalUnrealizedMargin,
        unrealizedMarginPct,
        deadCapitalValue: Math.round(deadCapitalValue * 100) / 100,
        deadCapitalCount,
        deadCapitalPct,
        agedStockValue: Math.round(agedStockValue * 100) / 100,
        agedItemsCount,
        overallAvgHoldingDays,
        lowStockItemsCount,
        outOfStockCount,
        negativeStockCount,
        expiredValue: Math.round(expiredValue),
        expiringSoonValue: Math.round(expiringSoonValue),
        expiringSoonCount
      },
      agingBuckets,
      topDeadStockItems,
      topMovingItems,
      stockStatus,
      materialCenters
    };

    if (inventoryCache.size >= MAX_INVENTORY_CACHE) {
      const oldestKey = inventoryCache.keys().next().value;
      if (oldestKey !== undefined) inventoryCache.delete(oldestKey);
    }
    inventoryCache.set(cacheKey, { timestamp: Date.now(), data: result });
    return result;
  }

  async getStockAging(companyId, financialYearId, filters) {
    const { asOfDate, parentGrp, manufacturer, movementStatus, search } = filters;

    let voucherFilter = {};
    if (companyId) {
      voucherFilter.financialYear = { companyId: companyId };
    }

    let cutoffDate = asOfDate ? new Date(asOfDate) : new Date();
    let fyObj = null;
    if (financialYearId && financialYearId !== 'all' && financialYearId !== 'ALL') {
      fyObj = await prisma.financialYear?.findUnique?.({ where: { id: financialYearId } }).catch(() => null);
      if (fyObj && fyObj.endDate) {
        cutoffDate = new Date(Math.min(cutoffDate.getTime(), new Date(fyObj.endDate).getTime()));
      }
    }
    const fyStartDt = computeFyStartDate(cutoffDate, fyObj?.startDate || null);
    voucherFilter.date = { lte: cutoffDate };

    const allItemsRaw = await prisma.voucherItem.findMany({
      where: Object.keys(voucherFilter).length > 0 ? { voucher: voucherFilter } : {},
      include: {
        voucher: { select: { type: true, date: true, vchNo: true } }
      },
      orderBy: { voucher: { date: 'asc' } }
    });

    let itemFilter = {};
    if (companyId) itemFilter = { companyId: companyId };
    const allMasterItems = await prisma.item.findMany({ where: itemFilter });

    const itemMap = new Map();
    allMasterItems.forEach(i => {
      if (i.itemCode != null) itemMap.set(String(i.itemCode).trim(), i);
      if (i.id != null) itemMap.set(String(i.id).trim(), i);
    });

    const itemDataMap = {};
    allMasterItems.forEach(item => {
      const codeKey = String(item.itemCode || item.id).trim();
      const opStock = item.openingStock || 0;
      itemDataMap[codeKey] = {
        itemCode: item.itemCode,
        name: item.name || `Item ${item.itemCode}`,
        group: item.parentGrp || 'General',
        parentGrp: item.parentGrp || 'General',
        manufacturer: item.mfgData || 'Other',
        mfgData: item.mfgData || 'Other',
        openingStock: opStock,
        totalQtyIn: opStock,
        paidQtyIn: 0,
        purePurchaseQty: 0,
        purePurchaseAmount: 0,
        totalQtyOut: 0,
        totalAmountIn: 0,
        totalAmountOut: 0,
        lastPurchaseDate: null,
        lastSaleDate: null,
        inwardEntries: opStock > 0 ? [{
          date: fyStartDt, 
          qty: opStock,
          rate: 0
        }] : []
      };
    });

    allItemsRaw.forEach(vi => {
      if (!vi.itemCode) return;
      const codeKey = String(vi.itemCode).trim();
      let data = itemDataMap[codeKey];

      if (!data) {
        const itemObj = itemMap.get(codeKey);
        const actualKey = itemObj ? String(itemObj.itemCode || itemObj.id).trim() : codeKey;
        if (itemDataMap[actualKey]) {
          data = itemDataMap[actualKey];
        } else {
          const opStock = itemObj ? (itemObj.openingStock || 0) : 0;
          data = {
            itemCode: actualKey,
            name: itemObj ? itemObj.name : `Item ${codeKey}`,
            group: itemObj ? (itemObj.parentGrp || 'General') : 'General',
            parentGrp: itemObj ? (itemObj.parentGrp || 'General') : 'General',
            manufacturer: itemObj ? (itemObj.mfgData || 'Other') : 'Other',
            mfgData: itemObj ? (itemObj.mfgData || 'Other') : 'Other',
            openingStock: opStock,
            totalQtyIn: opStock,
            paidQtyIn: 0,
            purePurchaseQty: 0,
            purePurchaseAmount: 0,
            totalQtyOut: 0,
            totalAmountIn: 0,
            totalAmountOut: 0,
            lastPurchaseDate: null,
            lastSaleDate: null,
            inwardEntries: opStock > 0 ? [{
              date: fyStartDt,
              qty: opStock,
              rate: 0
            }] : []
          };
          itemDataMap[actualKey] = data;
        }
      }

      const vDate = vi.voucher ? new Date(vi.voucher.date) : null;
      const type = vi.voucher ? vi.voucher.type : '';
      const qty = vi.qty || 0;
      const amount = vi.amount || 0;
      const rate = qty > 0 ? (amount / qty) : 0;

      if (type === 'PURCHASE' || type === 'SALES_RETURN' || type === 'STOCK_JOURNAL_IN' || type === 'MATERIAL_RECEIPT') {
        data.totalQtyIn += qty;
        data.totalAmountIn += amount;
        if (amount > 0 && qty > 0) {
          data.paidQtyIn += qty;
          if (type === 'PURCHASE') {
            data.purePurchaseQty += qty;
            data.purePurchaseAmount += amount;
          }
        }
        if (vDate) {
          if (type === 'PURCHASE' && (!data.lastPurchaseDate || vDate > data.lastPurchaseDate)) {
            data.lastPurchaseDate = vDate;
          } else if (!data.lastPurchaseDate) {
            data.lastPurchaseDate = vDate;
          }
          data.inwardEntries.push({ date: vDate, qty, rate, amount });
        }
      } else if (type === 'SALES' || type === 'PURCHASE_RETURN' || type === 'STOCK_JOURNAL_OUT' || type === 'MATERIAL_ISSUE') {
        data.totalQtyOut += qty;
        data.totalAmountOut += amount;
        if (vDate && type === 'SALES') {
          if (!data.lastSaleDate || vDate > data.lastSaleDate) {
            data.lastSaleDate = vDate;
          }
        }
      }
    });

    const nowTime = cutoffDate.getTime();
    let resultItems = [];

    Object.values(itemDataMap).forEach(item => {
      const currentStock = item.totalQtyIn - item.totalQtyOut;
      if (currentStock <= 0) return; 

      const purePurchaseAvg = item.purePurchaseQty > 0 ? (item.purePurchaseAmount / item.purePurchaseQty) : 0;
      const avgInwardCost = purePurchaseAvg > 0
        ? purePurchaseAvg
        : (item.paidQtyIn > 0
            ? (item.totalAmountIn / item.paidQtyIn)
            : (item.totalQtyIn > 0 && item.totalAmountIn > 0 ? (item.totalAmountIn / item.totalQtyIn) : 0));
      const fallbackSaleRate = item.totalQtyOut > 0 && item.totalAmountOut > 0 ? (item.totalAmountOut / item.totalQtyOut) : 0;
      const valuationRate = avgInwardCost > 0 ? avgInwardCost : (fallbackSaleRate > 0 ? fallbackSaleRate * 0.85 : 0);
      const stockValue = currentStock * valuationRate;

      const sortedInward = [...item.inwardEntries].sort((a, b) => b.date.getTime() - a.date.getTime());

      let remaining = currentStock;
      let age0To30 = 0, age31To60 = 0, age61To90 = 0, age91To180 = 0, age181To365 = 0, ageOver365 = 0;
      let totalAgeDaysWeighted = 0;

      for (const entry of sortedInward) {
        if (remaining <= 0) break;
        const allocQty = Math.min(remaining, entry.qty);
        const daysOld = Math.max(0, Math.floor((nowTime - entry.date.getTime()) / (1000 * 60 * 60 * 24)));
        totalAgeDaysWeighted += allocQty * daysOld;

        if (daysOld <= 30) age0To30 += allocQty;
        else if (daysOld <= 60) age31To60 += allocQty;
        else if (daysOld <= 90) age61To90 += allocQty;
        else if (daysOld <= 180) age91To180 += allocQty;
        else if (daysOld <= 365) age181To365 += allocQty;
        else ageOver365 += allocQty;

        remaining -= allocQty;
      }

      if (remaining > 0) {
        ageOver365 += remaining;
        totalAgeDaysWeighted += remaining * 365;
      }

      const avgAgeDays = currentStock > 0 ? Math.round(totalAgeDaysWeighted / currentStock) : 0;

      const daysSinceLastSale = item.lastSaleDate
        ? Math.max(0, Math.floor((nowTime - item.lastSaleDate.getTime()) / (1000 * 60 * 60 * 24)))
        : 9999;

      const hasOpeningStock = (item.openingStock || 0) > 0;
      const hasSales = item.lastSaleDate !== null;

      let movementStatus = 'MEDIUM_MOVING';
      if (avgAgeDays <= 60 && (daysSinceLastSale <= 30 || !hasSales)) {
        movementStatus = 'FAST_MOVING';
      } else if (hasOpeningStock && (avgAgeDays > 180 || daysSinceLastSale > 180)) {
        movementStatus = 'DEAD_STOCK';
      } else if (avgAgeDays > 90 || (daysSinceLastSale > 90 && hasSales)) {
        movementStatus = 'SLOW_MOVING';
      }

      resultItems.push({
        itemCode: item.itemCode,
        name: item.name,
        group: item.group,
        manufacturer: item.manufacturer,
        openingStock: item.openingStock || 0,
        currentStock,
        valuationRate,
        stockValue,
        lastPurchaseDate: item.lastPurchaseDate,
        lastSaleDate: item.lastSaleDate,
        daysSinceLastSale: daysSinceLastSale === 9999 ? null : daysSinceLastSale,
        avgAgeDays,
        movementStatus,
        buckets: {
          b0_30: { qty: age0To30, value: age0To30 * valuationRate },
          b31_60: { qty: age31To60, value: age31To60 * valuationRate },
          b61_90: { qty: age61To90, value: age61To90 * valuationRate },
          b91_180: { qty: age91To180, value: age91To180 * valuationRate },
          b181_365: { qty: age181To365, value: age181To365 * valuationRate },
          bOver365: { qty: ageOver365, value: ageOver365 * valuationRate }
        }
      });
    });

    const groupsSet = new Set();
    const mfgSet = new Set();
    resultItems.forEach(i => {
      if (i.group) groupsSet.add(i.group);
      if (i.manufacturer) mfgSet.add(i.manufacturer);
    });

    if (parentGrp && parentGrp !== 'ALL') {
      resultItems = resultItems.filter(i => i.group === parentGrp);
    }
    if (manufacturer && manufacturer !== 'ALL') {
      resultItems = resultItems.filter(i => i.manufacturer === manufacturer);
    }
    if (movementStatus && movementStatus !== 'ALL') {
      resultItems = resultItems.filter(i => i.movementStatus === movementStatus);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      resultItems = resultItems.filter(i =>
        (i.name && i.name.toLowerCase().includes(q)) ||
        (i.itemCode && String(i.itemCode).toLowerCase().includes(q)) ||
        (i.group && i.group.toLowerCase().includes(q))
      );
    }

    resultItems.sort((a, b) => b.stockValue - a.stockValue);

    const totalItemsCount = resultItems.length;
    const totalStockValue = resultItems.reduce((acc, curr) => acc + curr.stockValue, 0);
    const totalQty = resultItems.reduce((acc, curr) => acc + curr.currentStock, 0);

    const agedItems = resultItems.filter(i => i.avgAgeDays > 90);
    const agedStockValue = agedItems.reduce((acc, curr) => acc + curr.stockValue, 0);

    const deadStockItems = resultItems.filter(i => i.movementStatus === 'DEAD_STOCK');
    const deadStockValue = deadStockItems.reduce((acc, curr) => acc + curr.stockValue, 0);

    const totalWeightedAge = resultItems.reduce((acc, curr) => acc + (curr.avgAgeDays * curr.currentStock), 0);
    const overallAvgAgeDays = totalQty > 0 ? Math.round(totalWeightedAge / totalQty) : 0;

    const bucketTotals = {
      b0_30: { qty: 0, value: 0 },
      b31_60: { qty: 0, value: 0 },
      b61_90: { qty: 0, value: 0 },
      b91_180: { qty: 0, value: 0 },
      b181_365: { qty: 0, value: 0 },
      bOver365: { qty: 0, value: 0 }
    };

    resultItems.forEach(i => {
      bucketTotals.b0_30.qty += i.buckets.b0_30.qty;
      bucketTotals.b0_30.value += i.buckets.b0_30.value;
      bucketTotals.b31_60.qty += i.buckets.b31_60.qty;
      bucketTotals.b31_60.value += i.buckets.b31_60.value;
      bucketTotals.b61_90.qty += i.buckets.b61_90.qty;
      bucketTotals.b61_90.value += i.buckets.b61_90.value;
      bucketTotals.b91_180.qty += i.buckets.b91_180.qty;
      bucketTotals.b91_180.value += i.buckets.b91_180.value;
      bucketTotals.b181_365.qty += i.buckets.b181_365.qty;
      bucketTotals.b181_365.value += i.buckets.b181_365.value;
      bucketTotals.bOver365.qty += i.buckets.bOver365.qty;
      bucketTotals.bOver365.value += i.buckets.bOver365.value;
    });

    return {
      kpis: {
        totalItemsCount,
        totalStockValue,
        overallAvgAgeDays,
        agedStockValue,
        agedItemsCount: agedItems.length,
        deadStockValue,
        deadStockCount: deadStockItems.length
      },
      bucketTotals,
      groups: Array.from(groupsSet).sort(),
      manufacturers: Array.from(mfgSet).sort(),
      items: resultItems
    };
  }

  async getInventoryPlanner(companyId, targetMonth, targetYear, bufferPercent) {
    const month = parseInt(targetMonth) || new Date().getMonth() + 2;
    const year = parseInt(targetYear) || new Date().getFullYear(); 
    const buffer = parseFloat(bufferPercent) || 0;

    const allItemsRaw = await prisma.voucherItem.findMany({
      where: companyId ? { voucher: { financialYear: { companyId: companyId } } } : {},
      include: { voucher: { select: { type: true, date: true } } }
    });

    const allMasterItems = await prisma.item.findMany({ where: companyId ? { companyId: companyId } : {} });
    const itemMap = new Map(allMasterItems.map(i => [i.itemCode, i.name]));
    
    const inventoryMap = {};
    allMasterItems.forEach(item => {
      inventoryMap[item.itemCode] = {
        itemCode: item.itemCode,
        name: item.name || `Item ${item.itemCode}`,
        currentQty: item.openingStock || 0,
        historicalSalesQty: 0,
        recentSalesQty: 0
      };
    });

    const histYear = year - 1;
    const histStart = new Date(histYear, month - 1, 1);
    const histEnd = new Date(histYear, month, 0, 23, 59, 59, 999);

    const recentEnd = new Date();
    const recentStart = new Date();
    recentStart.setDate(recentStart.getDate() - 60);

    allItemsRaw.forEach(vi => {
      const code = vi.itemCode;
      if (!code) return;
      if (!inventoryMap[code]) {
        inventoryMap[code] = { itemCode: code, name: itemMap.get(code) || `Item ${code}`, currentQty: 0, historicalSalesQty: 0, recentSalesQty: 0 };
      }

      const inv = inventoryMap[code];
      const type = vi.voucher.type;
      const vDate = new Date(vi.voucher.date);

      if (type === 'PURCHASE' || type === 'SALES_RETURN' || type === 'STOCK_JOURNAL_IN') {
        inv.currentQty += vi.qty;
      } else if (type === 'SALES' || type === 'PURCHASE_RETURN' || type === 'STOCK_JOURNAL_OUT' || type === 'MATERIAL_ISSUE') {
        inv.currentQty -= vi.qty;
      }

      if (type === 'SALES' && vDate >= histStart && vDate <= histEnd) {
        inv.historicalSalesQty += vi.qty;
      } else if (type === 'SALES_RETURN' && vDate >= histStart && vDate <= histEnd) {
        inv.historicalSalesQty -= vi.qty;
      }

      if (type === 'SALES' && vDate >= recentStart && vDate <= recentEnd) {
        inv.recentSalesQty += vi.qty;
      } else if (type === 'SALES_RETURN' && vDate >= recentStart && vDate <= recentEnd) {
        inv.recentSalesQty -= vi.qty;
      }
    });

    const plannerList = Object.values(inventoryMap).map(inv => {
      const hist = inv.historicalSalesQty > 0 ? inv.historicalSalesQty : 0;
      const recent60 = inv.recentSalesQty > 0 ? inv.recentSalesQty : 0;
      
      const recentMonthlyAvg = recent60 / 2;
      const predictedDemand = (recentMonthlyAvg * 0.5) + (hist * 0.5);
      
      const demandWithBuffer = predictedDemand * (1 + (buffer / 100));
      const suggestedOrder = Math.max(0, Math.ceil(demandWithBuffer - inv.currentQty));
      
      return {
        ...inv,
        recentMonthlyAvg,
        predictedDemand,
        demandWithBuffer: Math.ceil(demandWithBuffer),
        suggestedOrder
      };
    }).filter(i => i.suggestedOrder > 0 || i.predictedDemand > 0);

    plannerList.sort((a, b) => b.suggestedOrder - a.suggestedOrder);

    return {
      targetMonth: month,
      targetYear: year,
      historicalYear: histYear,
      bufferPercent: buffer,
      suggestions: plannerList
    };
  }


  async getStockMovement(query) {
    const { getOrCompute } = require('../utils/dashboardCache');
    const cacheKey = `${query?.companyId || 'all'}::${query?.financialYearId || 'all'}::${query?.itemCode || ''}::${query?.startDate || ''}::${query?.endDate || ''}::${query?.listOnly || ''}`;
    return getOrCompute('stockMovement', cacheKey, () => this._computeStockMovement(query), 60000);
  }

  async _computeStockMovement(query) {
    const { companyId, financialYearId, itemCode, startDate, endDate, listOnly } = query;
    const { resolveParty } = require('../utils/dashboardHelper');

    let filter = {};
    const voucherWhere = {};
    if (financialYearId && financialYearId !== 'ALL' && financialYearId !== 'all') {
      voucherWhere.financialYearId = financialYearId;
    }
    if (companyId) {
      voucherWhere.financialYear = { companyId: companyId };
    }

    if (Object.keys(voucherWhere).length > 0) {
      filter.voucher = voucherWhere;
    }

    const sStr = typeof startDate === 'string' ? startDate.trim().slice(0, 10) : '';
    const eStr = typeof endDate === 'string' ? endDate.trim().slice(0, 10) : '';

    const allItems = await prisma.item.findMany({
      where: companyId ? { companyId } : {},
      orderBy: { name: 'asc' },
      select: {
        id: true,
        itemCode: true,
        name: true,
        parentGrp: true,
        mfgData: true,
        openingStock: true,
        hsnCode: true
      }
    });

    const isListOnly = listOnly === '1' || listOnly === 'true';
    if (isListOnly && !itemCode) {
      return {
        items: allItems,
        item: null,
        ledger: [],
        itemNetSalesByParty: [],
        itemNetSalesTotals: { totalSaleQty: 0, totalSaleAmt: 0, returnQty: 0, returnAmt: 0, netSaleQty: 0, netSaleAmt: 0, totalParties: 0 },
        kpis: {}
      };
    }

    const formattedItems = allItems;

    let targetItemCode = itemCode;
    if (!targetItemCode && !isListOnly && formattedItems.length > 0) {
      targetItemCode = formattedItems[0].itemCode;
    }

    if (!targetItemCode) {
      return {
        items: formattedItems,
        item: null,
        ledger: [],
        itemNetSalesByParty: [],
        itemNetSalesTotals: { totalSaleQty: 0, totalSaleAmt: 0, returnQty: 0, returnAmt: 0, netSaleQty: 0, netSaleAmt: 0, totalParties: 0 },
        kpis: {}
      };
    }

    filter.itemCode = targetItemCode;

    const voucherItems = await prisma.voucherItem.findMany({
      where: filter,
      include: {
        voucher: true
      }
    });

    voucherItems.sort((a, b) => {
      const dA = a.voucher?.date ? new Date(a.voucher.date).getTime() : 0;
      const dB = b.voucher?.date ? new Date(b.voucher.date).getTime() : 0;
      if (dA !== dB) return dA - dB;
      return a.id - b.id;
    });

    let accountFilter = {};
    if (companyId) accountFilter = { companyId: companyId };
    const allAccounts = await prisma.account.findMany({ where: accountFilter });
    const accountMap = new Map(allAccounts.map(a => [a.masterCode, a]));

    const targetItem = allItems.find(i => i.itemCode === targetItemCode);
    const initialOpeningStock = targetItem ? Number(targetItem.openingStock || 0) : 0;
    let periodOpeningStock = initialOpeningStock;
    let runningBalance = initialOpeningStock;
    let totalIn = 0;
    let totalOut = 0;
    let totalInValue = 0;
    let totalOutValue = 0;

    const ledger = [];

    voucherItems.forEach(vi => {
      if (!vi.voucher) return;
      const vTime = vi.voucher.date ? new Date(vi.voucher.date).getTime() : 0;
      const type = vi.voucher.type;
      let qtyIn = 0;
      let qtyOut = 0;
      const amt = Number(vi.amount || 0);

      if (type === 'PURCHASE' || type === 'SALES_RETURN' || type === 'STOCK_JOURNAL_IN') {
        qtyIn = Number(vi.qty || 0);
      } else if (type === 'SALES' || type === 'PURCHASE_RETURN' || type === 'STOCK_JOURNAL_OUT' || type === 'MATERIAL_ISSUE') {
        qtyOut = Number(vi.qty || 0);
      }

      const vDateStr = vi.voucher.date ? new Date(vi.voucher.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '';

      if (sStr && vDateStr && vDateStr < sStr) {
        periodOpeningStock += (qtyIn - qtyOut);
        runningBalance = periodOpeningStock;
        return;
      }

      if (eStr && vDateStr && vDateStr > eStr) {
        return;
      }

      if (qtyIn > 0) {
        totalIn += qtyIn;
        totalInValue += amt;
        runningBalance += qtyIn;
      } else if (qtyOut > 0) {
        totalOut += qtyOut;
        totalOutValue += amt;
        runningBalance -= qtyOut;
      }

      const party = resolveParty(vi.voucher, accountMap);
      const partyName = party.name || 'Cash Customer';
      const mobileNo = party.mobileNo || '—';
      const address = party.address || '—';
      const parentGrp = party.parentGrp || 'General Account';

      ledger.push({
        id: vi.id,
        voucherId: vi.voucher.id,
        date: vi.voucher.date,
        vchNo: vi.voucher.vchNo || '—',
        type: type,
        accountCode: party.accountCode || vi.voucher.accountCode || '',
        partyName: partyName,
        mobileNo: mobileNo,
        address: address,
        parentGrp: parentGrp,
        qtyIn,
        qtyOut,
        amount: amt,
        balance: runningBalance
      });
    });

    const partyItemSalesMap = {};

    voucherItems.forEach(vi => {
      if (!vi.voucher) return;
      const vDateStr = vi.voucher.date ? new Date(vi.voucher.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '';
      if (sStr && vDateStr && vDateStr < sStr) return;
      if (eStr && vDateStr && vDateStr > eStr) return;

      const type = vi.voucher.type;
      if (!['SALES', 'SALES_RETURN', 'POS_SETTLEMENT'].includes(type)) return;

      const party = resolveParty(vi.voucher, accountMap);
      const name = party.name || 'Cash Customer';
      const key = party.accountCode || name;

      if (!partyItemSalesMap[key]) {
        partyItemSalesMap[key] = {
          accountCode: party.accountCode || '',
          partyName: name,
          mobileNo: party.mobileNo || '—',
          address: party.address || '—',
          parentGrp: party.parentGrp || 'General Account',
          totalSaleQty: 0,
          totalSaleAmt: 0,
          returnQty: 0,
          returnAmt: 0,
          netSaleQty: 0,
          netSaleAmt: 0
        };
      }

      const qty = Number(vi.qty || 0);
      const amt = Number(vi.amount || 0);

      if (type === 'SALES' || type === 'POS_SETTLEMENT') {
        partyItemSalesMap[key].totalSaleQty += qty;
        partyItemSalesMap[key].totalSaleAmt += amt;
      } else if (type === 'SALES_RETURN') {
        partyItemSalesMap[key].returnQty += qty;
        partyItemSalesMap[key].returnAmt += amt;
      }
    });

    const itemNetSalesByParty = Object.values(partyItemSalesMap).map(p => {
      p.totalSaleQty = Math.round(p.totalSaleQty * 100) / 100;
      p.totalSaleAmt = Math.round(p.totalSaleAmt * 100) / 100;
      p.returnQty = Math.round(p.returnQty * 100) / 100;
      p.returnAmt = Math.round(p.returnAmt * 100) / 100;
      p.netSaleQty = Math.round((p.totalSaleQty - p.returnQty) * 100) / 100;
      p.netSaleAmt = Math.round((p.totalSaleAmt - p.returnAmt) * 100) / 100;
      return p;
    });

    itemNetSalesByParty.sort((a, b) => b.netSaleQty - a.netSaleQty);

    const itemNetSalesTotals = itemNetSalesByParty.reduce((acc, p) => {
      acc.totalSaleQty += p.totalSaleQty;
      acc.totalSaleAmt += p.totalSaleAmt;
      acc.returnQty += p.returnQty;
      acc.returnAmt += p.returnAmt;
      acc.netSaleQty += p.netSaleQty;
      acc.netSaleAmt += p.netSaleAmt;
      return acc;
    }, { totalSaleQty: 0, totalSaleAmt: 0, returnQty: 0, returnAmt: 0, netSaleQty: 0, netSaleAmt: 0 });

    itemNetSalesTotals.totalParties = itemNetSalesByParty.length;

    ledger.unshift({
      id: 'opening-stock',
      date: startDate ? new Date(startDate) : (voucherItems.length > 0 ? voucherItems[0].voucher.date : new Date()),
      vchNo: 'Opening Stock',
      type: 'OPENING_BALANCE',
      partyName: startDate ? 'Opening Stock (Period Start)' : 'Opening Balance (Initial)',
      mobileNo: '—',
      address: '—',
      qtyIn: 0,
      qtyOut: 0,
      amount: 0,
      balance: periodOpeningStock
    });

    const avgInwardPrice = totalIn > 0 ? (totalInValue / totalIn) : 0;
    const estimatedStockValue = Math.max(0, runningBalance * avgInwardPrice);

    return {
      items: formattedItems,
      item: targetItem || null,
      ledger,
      itemNetSalesByParty,
      itemNetSalesTotals,
      kpis: {
        openingStock: periodOpeningStock,
        totalIn,
        totalOut,
        currentBalance: runningBalance,
        totalInValue,
        totalOutValue,
        avgInwardPrice,
        estimatedStockValue
      }
    };
  }

  clearCache() {
    clearInventoryCache();
  }
}

const service = new InventoryDashboardService();
service.clearInventoryCache = clearInventoryCache;
module.exports = service;

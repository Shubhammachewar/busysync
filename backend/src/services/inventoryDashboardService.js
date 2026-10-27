const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class InventoryDashboardService {
  async getInventoryDashboard(companyId, financialYearId, query = {}) {
    let voucherFilter = {};
    if (companyId) {
      voucherFilter.financialYear = { companyId: companyId };
    }
    
    let cutoffDate = new Date();
    if (financialYearId && financialYearId !== 'all' && financialYearId !== 'ALL') {
      voucherFilter.financialYearId = financialYearId;
      const fy = await prisma.financialYear.findUnique({ where: { id: financialYearId } });
      if (fy && fy.endDate) {
        cutoffDate = new Date(Math.min(cutoffDate.getTime(), new Date(fy.endDate).getTime()));
        voucherFilter.date = { lte: cutoffDate };
      }
    }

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

    const nowTime = cutoffDate.getTime();
    const inventoryMap = {};

    allMasterItems.forEach(item => {
      const codeKey = String(item.itemCode || item.id).trim();
      const opStock = item.openingStock || 0;
      inventoryMap[codeKey] = {
        itemCode: item.itemCode,
        name: item.name || `Item ${item.itemCode}`,
        group: item.parentGrp || 'General',
        parentGrp: item.parentGrp || 'General',
        manufacturer: item.mfgData || '',
        mfgData: item.mfgData || '',
        openingStock: opStock,
        purchasedQtyIn: 0,
        qtyIn: opStock,
        qtyOut: 0,
        amountIn: 0,
        amountOut: 0,
        salesCount: 0,
        salesAmount: 0,
        lastPurchaseDate: null,
        lastPurchaseRate: 0,
        lastSaleDate: null,
        lastSaleRate: 0,
        inwardEntries: opStock > 0 ? [{
          date: new Date(cutoffDate.getFullYear() - 1, 3, 1),
          qty: opStock,
          rate: 0,
          amount: 0
        }] : []
      };
    });

    allItemsRaw.forEach(vi => {
      if (!vi.itemCode) return;
      const codeKey = String(vi.itemCode).trim();
      let inv = inventoryMap[codeKey];

      if (!inv) {
        const itemObj = itemMap.get(codeKey);
        const actualKey = itemObj ? String(itemObj.itemCode || itemObj.id).trim() : codeKey;
        if (inventoryMap[actualKey]) {
          inv = inventoryMap[actualKey];
        } else {
          const opStock = itemObj ? (itemObj.openingStock || 0) : 0;
          inv = { 
            itemCode: actualKey, 
            name: itemObj ? itemObj.name : `Item ${codeKey}`,
            group: itemObj ? (itemObj.parentGrp || 'General') : 'General',
            parentGrp: itemObj ? (itemObj.parentGrp || 'General') : 'General',
            manufacturer: itemObj ? (itemObj.mfgData || '') : '',
            mfgData: itemObj ? (itemObj.mfgData || '') : '',
            openingStock: opStock,
            purchasedQtyIn: 0,
            qtyIn: opStock, qtyOut: 0, 
            amountIn: 0, amountOut: 0,
            salesCount: 0, salesAmount: 0,
            lastPurchaseDate: null, lastPurchaseRate: 0,
            lastSaleDate: null, lastSaleRate: 0,
            inwardEntries: opStock > 0 ? [{
              date: new Date(cutoffDate.getFullYear() - 1, 3, 1),
              qty: opStock,
              rate: 0,
              amount: 0
            }] : []
          };
          inventoryMap[actualKey] = inv;
        }
      }

      const type = vi.voucher ? vi.voucher.type : '';
      const vDate = vi.voucher?.date ? new Date(vi.voucher.date) : null;
      const qty = vi.qty || 0;
      const amount = vi.amount || 0;
      const unitRate = qty > 0 ? (amount / qty) : 0;

      if (type === 'PURCHASE' || type === 'SALES_RETURN' || type === 'STOCK_JOURNAL_IN') {
        inv.purchasedQtyIn += qty;
        inv.qtyIn += qty;
        inv.amountIn += amount;
        if (vDate) {
          if (!inv.lastPurchaseDate || vDate >= inv.lastPurchaseDate) {
            inv.lastPurchaseDate = vDate;
            if (type === 'PURCHASE' && unitRate > 0) inv.lastPurchaseRate = unitRate;
          }
          inv.inwardEntries.push({ date: vDate, qty, rate: unitRate, amount });
        }
      } else if (type === 'SALES' || type === 'PURCHASE_RETURN' || type === 'STOCK_JOURNAL_OUT' || type === 'MATERIAL_ISSUE') {
        inv.qtyOut += qty;
        inv.amountOut += amount;
        if (type === 'SALES') {
          inv.salesCount += qty;
          inv.salesAmount += amount;
          if (vDate && (!inv.lastSaleDate || vDate >= inv.lastSaleDate)) {
            inv.lastSaleDate = vDate;
            if (unitRate > 0) inv.lastSaleRate = unitRate;
          }
        }
      }
    });

    let inventoryList = Object.values(inventoryMap);

    const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
    if (settings && settings.hideZeroTxnMasters) {
      inventoryList = inventoryList.filter(inv => {
        const hasOpening = (inv.openingStock || 0) !== 0;
        const hasTxn = (inv.purchasedQtyIn || 0) > 0 || (inv.qtyOut || 0) > 0 || (inv.salesCount || 0) > 0;
        return hasOpening || hasTxn;
      });
    }

    let totalCostValuation = 0;
    let totalSellingValuation = 0;
    let totalStockQty = 0;
    let totalWeightedAgeDays = 0;
    let deadCapitalValue = 0;
    let deadCapitalCount = 0;
    let agedStockValue = 0;
    let agedItemsCount = 0;

    const bucketTotals = {
      b0_30: { qty: 0, costValue: 0, sellingValue: 0 },
      b31_60: { qty: 0, costValue: 0, sellingValue: 0 },
      b61_90: { qty: 0, costValue: 0, sellingValue: 0 },
      b91_180: { qty: 0, costValue: 0, sellingValue: 0 },
      b180_plus: { qty: 0, costValue: 0, sellingValue: 0 }
    };

    const processedList = inventoryList.map(inv => {
      const currentQty = Math.round((inv.qtyIn - inv.qtyOut) * 100) / 100;
      const avgCost = inv.qtyIn > 0 ? (inv.amountIn / inv.qtyIn) : 0;
      const costPrice = avgCost > 0 ? avgCost : (inv.lastPurchaseRate > 0 ? inv.lastPurchaseRate : 0);

      let sellingPrice = 0;
      if (inv.lastSaleRate > 0) {
        sellingPrice = inv.lastSaleRate;
      } else if (inv.salesCount > 0 && inv.salesAmount > 0) {
        sellingPrice = inv.salesAmount / inv.salesCount;
      } else if (costPrice > 0) {
        sellingPrice = costPrice * 1.15;
      }

      const stockValueAtCost = currentQty > 0 ? Math.round(currentQty * costPrice * 100) / 100 : 0;
      const stockValueAtSelling = currentQty > 0 ? Math.round(currentQty * sellingPrice * 100) / 100 : 0;
      const unrealizedMargin = Math.max(0, stockValueAtSelling - stockValueAtCost);
      const unrealizedMarginPct = stockValueAtSelling > 0 ? Math.round(((stockValueAtSelling - stockValueAtCost) / stockValueAtSelling) * 1000) / 10 : 0;

      let age0To30 = 0, age31To60 = 0, age61To90 = 0, age91To180 = 0, ageOver180 = 0;
      let totalItemAgeDaysWeighted = 0;
      let avgAgeDays = 0;

      if (currentQty > 0) {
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

      if (currentQty > 0) {
        totalCostValuation += stockValueAtCost;
        totalSellingValuation += stockValueAtSelling;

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

      return {
        itemCode: inv.itemCode,
        name: inv.name,
        group: inv.group,
        parentGrp: inv.parentGrp,
        manufacturer: inv.manufacturer,
        mfgData: inv.mfgData,
        openingStock: inv.openingStock,
        purchasedQtyIn: inv.purchasedQtyIn,
        qtyIn: inv.qtyIn,
        qtyOut: inv.qtyOut,
        currentQty,
        salesCount: inv.salesCount,
        costPrice: Math.round(costPrice * 100) / 100,
        sellingPrice: Math.round(sellingPrice * 100) / 100,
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
        buckets: {
          b0_30: { qty: age0To30, costValue: Math.round(age0To30 * costPrice) },
          b31_60: { qty: age31To60, costValue: Math.round(age31To60 * costPrice) },
          b61_90: { qty: age61To90, costValue: Math.round(age61To90 * costPrice) },
          b91_180: { qty: age91To180, costValue: Math.round(age91To180 * costPrice) },
          b180_plus: { qty: ageOver180, costValue: Math.round(ageOver180 * costPrice) }
        }
      };
    });

    const totalItems = processedList.length;
    const lowStockItemsCount = processedList.filter(i => i.currentQty > 0 && i.currentQty < 10).length;
    const outOfStockCount = processedList.filter(i => i.currentQty <= 0).length;
    const totalUnrealizedMargin = Math.max(0, totalSellingValuation - totalCostValuation);
    const unrealizedMarginPct = totalSellingValuation > 0 ? Math.round((totalUnrealizedMargin / totalSellingValuation) * 1000) / 10 : 0;
    const overallAvgHoldingDays = totalStockQty > 0 ? Math.round(totalWeightedAgeDays / totalStockQty) : 0;
    const deadCapitalPct = totalCostValuation > 0 ? Math.round((deadCapitalValue / totalCostValuation) * 1000) / 10 : 0;

    const agingBuckets = {
      b0_30: {
        key: 'b0_30',
        label: '0–30 Days (Fresh)',
        shortLabel: '0–30d',
        qty: Math.round(bucketTotals.b0_30.qty),
        costValue: Math.round(bucketTotals.b0_30.costValue),
        sellingValue: Math.round(bucketTotals.b0_30.sellingValue),
        pct: totalCostValuation > 0 ? Math.round((bucketTotals.b0_30.costValue / totalCostValuation) * 1000) / 10 : 0,
        color: '#10b981'
      },
      b31_60: {
        key: 'b31_60',
        label: '31–60 Days (Active)',
        shortLabel: '31–60d',
        qty: Math.round(bucketTotals.b31_60.qty),
        costValue: Math.round(bucketTotals.b31_60.costValue),
        sellingValue: Math.round(bucketTotals.b31_60.sellingValue),
        pct: totalCostValuation > 0 ? Math.round((bucketTotals.b31_60.costValue / totalCostValuation) * 1000) / 10 : 0,
        color: '#3b82f6'
      },
      b61_90: {
        key: 'b61_90',
        label: '61–90 Days (Slow)',
        shortLabel: '61–90d',
        qty: Math.round(bucketTotals.b61_90.qty),
        costValue: Math.round(bucketTotals.b61_90.costValue),
        sellingValue: Math.round(bucketTotals.b61_90.sellingValue),
        pct: totalCostValuation > 0 ? Math.round((bucketTotals.b61_90.costValue / totalCostValuation) * 1000) / 10 : 0,
        color: '#8b5cf6'
      },
      b91_180: {
        key: 'b91_180',
        label: '91–180 Days (At Risk)',
        shortLabel: '91–180d',
        qty: Math.round(bucketTotals.b91_180.qty),
        costValue: Math.round(bucketTotals.b91_180.costValue),
        sellingValue: Math.round(bucketTotals.b91_180.sellingValue),
        pct: totalCostValuation > 0 ? Math.round((bucketTotals.b91_180.costValue / totalCostValuation) * 1000) / 10 : 0,
        color: '#f59e0b'
      },
      b180_plus: {
        key: 'b180_plus',
        label: '180+ Days (Dead Capital)',
        shortLabel: '180d+',
        qty: Math.round(bucketTotals.b180_plus.qty),
        costValue: Math.round(bucketTotals.b180_plus.costValue),
        sellingValue: Math.round(bucketTotals.b180_plus.sellingValue),
        pct: totalCostValuation > 0 ? Math.round((bucketTotals.b180_plus.costValue / totalCostValuation) * 1000) / 10 : 0,
        color: '#ef4444'
      }
    };

    const topMovingItems = [...processedList]
      .sort((a, b) => b.salesCount - a.salesCount)
      .slice(0, 5)
      .map(i => ({ name: i.name, salesQty: i.salesCount }));

    // ─── Material Centers Mapping & Distribution ─────────────────────────
    let rawMcs = [];
    try {
      if (companyId) {
        rawMcs = await prisma.$queryRawUnsafe(
          `SELECT * FROM "MaterialCenter" WHERE "companyId" = ? ORDER BY "name" ASC`,
          companyId
        );
      }
    } catch (_) {}

    if (!rawMcs || rawMcs.length === 0) {
      try {
        const compRec = companyId ? await prisma.company.findUnique({ where: { id: companyId } }) : null;
        if (compRec?.companyCode) {
          const path = require('path');
          const fs = require('fs');
          const mastersPath = path.join(process.cwd(), 'Data', compRec.companyCode, 'masters.json');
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
      rawMcs = [
        { code: 'MAIN', name: 'Main Location', printName: 'Main Location', parentGrp: 'Stores' }
      ];
    }

    const materialCenters = rawMcs.map(mc => {
      let totalStockQty = 0;
      let costValuation = 0;
      let sellingValuation = 0;
      let openingStock = 0;
      let inwardQty = 0;
      let outwardQty = 0;
      let totalItemsInCenter = 0;

      processedList.forEach(item => {
        const q = item.currentQty || 0;
        const v = item.stockValueAtCost || item.stockValue || 0;
        item[`mc_${mc.code}_qty`] = q;
        item[`mc_${mc.code}_val`] = v;
        item.materialCenter = mc.name;
        item.materialCenterCode = mc.code;

        if (q > 0) totalItemsInCenter++;
        totalStockQty += q;
        costValuation += v;
        sellingValuation += item.stockValueAtSelling || 0;
        openingStock += item.openingStock || 0;
        inwardQty += item.qtyIn || 0;
        outwardQty += item.qtyOut || 0;
      });

      return {
        id: mc.id || mc.code,
        code: mc.code,
        name: mc.name || mc.printName || 'Main Location',
        printName: mc.printName || mc.name || 'Main Location',
        parentGrp: mc.parentGrp || 'Stores',
        totalItems: totalItemsInCenter,
        totalStockQty,
        costValuation,
        sellingValuation,
        openingStock,
        inwardQty,
        outwardQty
      };
    });

    const stockStatus = [...processedList]
      .sort((a, b) => b.stockValueAtCost - a.stockValueAtCost);

    const topDeadStockItems = [...processedList]
      .filter(i => i.isDeadStock && i.currentQty > 0)
      .sort((a, b) => b.stockValueAtCost - a.stockValueAtCost)
      .slice(0, 10);

    return {
      kpis: {
        totalItems,
        totalStockValue: totalCostValuation,
        totalCostValuation,
        totalSellingValuation,
        totalUnrealizedMargin,
        unrealizedMarginPct,
        deadCapitalValue,
        deadCapitalCount,
        deadCapitalPct,
        agedStockValue,
        agedItemsCount,
        overallAvgHoldingDays,
        lowStockItemsCount,
        outOfStockCount
      },
      agingBuckets,
      topDeadStockItems,
      topMovingItems,
      stockStatus,
      materialCenters
    };
  }

  async getStockAging(companyId, financialYearId, filters) {
    const { asOfDate, parentGrp, manufacturer, movementStatus, search } = filters;

    let voucherFilter = {};
    if (companyId) {
      voucherFilter.financialYear = { companyId: companyId };
    }

    let cutoffDate = asOfDate ? new Date(asOfDate) : new Date();
    if (financialYearId && financialYearId !== 'all' && financialYearId !== 'ALL') {
      const fy = await prisma.financialYear.findUnique({ where: { id: financialYearId } });
      if (fy && fy.endDate) {
        cutoffDate = new Date(Math.min(cutoffDate.getTime(), new Date(fy.endDate).getTime()));
      }
    }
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
        totalQtyOut: 0,
        totalAmountIn: 0,
        totalAmountOut: 0,
        lastPurchaseDate: null,
        lastSaleDate: null,
        inwardEntries: opStock > 0 ? [{
          date: new Date(cutoffDate.getFullYear() - 1, 3, 1), 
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
            totalQtyOut: 0,
            totalAmountIn: 0,
            totalAmountOut: 0,
            lastPurchaseDate: null,
            lastSaleDate: null,
            inwardEntries: opStock > 0 ? [{
              date: new Date(cutoffDate.getFullYear() - 1, 3, 1),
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

      if (type === 'PURCHASE' || type === 'SALES_RETURN' || type === 'STOCK_JOURNAL_IN') {
        data.totalQtyIn += qty;
        data.totalAmountIn += amount;
        if (vDate) {
          if (!data.lastPurchaseDate || vDate > data.lastPurchaseDate) {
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

      const avgInwardCost = item.totalQtyIn > 0 ? (item.totalAmountIn / item.totalQtyIn) : 0;
      const valuationRate = avgInwardCost > 0 ? avgInwardCost : 0;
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
    const { companyId, financialYearId, itemCode, startDate, endDate } = query;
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
      orderBy: { name: 'asc' }
    });

    const allTxnItems = await prisma.voucherItem.findMany({
      where: filter.voucher ? { voucher: filter.voucher } : {},
      select: { itemCode: true, qty: true, voucher: { select: { type: true, date: true } } }
    });

    const itemTxnMap = {};
    allTxnItems.forEach(vi => {
      if (!vi.itemCode || !vi.voucher) return;
      const vDateStr = vi.voucher.date ? new Date(vi.voucher.date).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) : '';
      if (eStr && vDateStr && vDateStr > eStr) return;

      if (!itemTxnMap[vi.itemCode]) itemTxnMap[vi.itemCode] = { totalIn: 0, totalOut: 0 };
      const qty = Number(vi.qty || 0);
      const type = vi.voucher.type;
      if (['PURCHASE', 'SALES_RETURN', 'STOCK_JOURNAL_IN'].includes(type)) {
        itemTxnMap[vi.itemCode].totalIn += qty;
      } else if (['SALES', 'PURCHASE_RETURN', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE'].includes(type)) {
        itemTxnMap[vi.itemCode].totalOut += qty;
      }
    });

    const formattedItems = allItems.map(it => {
      const tx = itemTxnMap[it.itemCode] || { totalIn: 0, totalOut: 0 };
      const closingStock = Number(it.openingStock || 0) + tx.totalIn - tx.totalOut;
      return {
        ...it,
        totalIn: tx.totalIn,
        totalOut: tx.totalOut,
        closingStock
      };
    });

    let targetItemCode = itemCode;
    if (!targetItemCode && formattedItems.length > 0) {
      targetItemCode = formattedItems[0].itemCode;
    }

    if (!targetItemCode) {
      return { items: formattedItems, item: null, ledger: [], kpis: {} };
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

}

module.exports = new InventoryDashboardService();

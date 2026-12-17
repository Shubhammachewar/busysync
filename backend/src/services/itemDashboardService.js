const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const whatsappService = require('../services/whatsappService');
const masterCacheService = require('./masterCacheService');
const xlsx = require('xlsx');
const fs = require('fs');

class ItemDashboardService {

  async getExpiryManagement(resolved) {
    const batchWhere = {};
    if (resolved && resolved.companyId) {
      batchWhere.companyId = resolved.companyId;
    }

    const batches = await prisma.batch.findMany({
      where: batchWhere,
      include: {
        item: true
      }
    });

    // 1. Calculate net stock for each item across all its batches
    const itemStockMap = {};
    for (const b of batches) {
      if (!itemStockMap[b.itemCode]) itemStockMap[b.itemCode] = 0;
      itemStockMap[b.itemCode] += b.closingStock;
    }

    // 2. Filter out invalid batches
    const filteredBatchesDb = batches.filter(b => {
      // Must have positive stock (both batch and parent item)
      if (b.closingStock <= 0 || itemStockMap[b.itemCode] <= 0) return false;
      
      // Must have an expiry date
      if (!b.expiryDate) return false;
      
      // If expiry date is the exact same as mfg/purchase date, it's a data entry anomaly, filter it out
      if (b.mfgDate && new Date(b.expiryDate).getTime() === new Date(b.mfgDate).getTime()) {
        return false;
      }

      return true;
    });

    const now = new Date();
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(now.getDate() + 30);
    const ninetyDaysFromNow = new Date();
    ninetyDaysFromNow.setDate(now.getDate() + 90);

    const formattedBatches = filteredBatchesDb.map(b => {
      let status = 'N/A';
      if (b.expiryDate) {
        const exp = new Date(b.expiryDate);
        if (exp < now) {
          status = 'Expired';
        } else if (exp < thirtyDaysFromNow) {
          status = 'Expiring Soon';
        } else if (exp < ninetyDaysFromNow) {
          status = 'Expiring in 90 Days';
        } else {
          status = 'Safe';
        }
      }

      const nameLower = (b.item?.name || '').toLowerCase();
      const groupLower = (b.item?.group || '').toLowerCase();

      // Seed Detection Logic (Seeds Act 1966)
      const isSeed = nameLower.includes('seed') ||
                     nameLower.includes('hybrid') ||
                     nameLower.includes('cotton') ||
                     nameLower.includes('bg-ii') ||
                     nameLower.includes('paddy') ||
                     nameLower.includes('soyabean') ||
                     nameLower.includes('wheat') ||
                     nameLower.includes('chana') ||
                     nameLower.includes('gram') ||
                     nameLower.includes('mahyco') ||
                     nameLower.includes('kaveri') ||
                     nameLower.includes('pioneer') ||
                     nameLower.includes('nuziveedu') ||
                     nameLower.includes('syngenta') ||
                     nameLower.includes('bayer') ||
                     groupLower.includes('seed');

      // Season Detection
      let season = 'GENERAL';
      if (isSeed) {
        if (nameLower.includes('cotton') || nameLower.includes('paddy') || nameLower.includes('soyabean') || nameLower.includes('tur') || nameLower.includes('moong')) {
          season = 'KHARIF';
        } else if (nameLower.includes('wheat') || nameLower.includes('chana') || nameLower.includes('gram') || nameLower.includes('mustard')) {
          season = 'RABI';
        }
      }

      // Germination Risk: Hybrid seeds lose germination viability after 9 months
      let germinationRisk = 'NORMAL';
      if (isSeed) {
        if (status === 'Expired' || status === 'Expiring Soon') {
          germinationRisk = 'CRITICAL';
        } else if (status === 'Expiring in 90 Days') {
          germinationRisk = 'HIGH';
        }
      }

      // Statutory Poison / Insecticide Schedule (Central Insecticides Act)
      const isSchedulePoison = nameLower.includes('monocrotophos') ||
                               nameLower.includes('glyphosate') ||
                               nameLower.includes('chlorpyrifos') ||
                               nameLower.includes('phorate') ||
                               nameLower.includes('cartap') ||
                               nameLower.includes('paraquat') ||
                               nameLower.includes('carbofuran') ||
                               nameLower.includes('poison') ||
                               groupLower.includes('insecticide');

      return {
        id: b.id,
        itemName: b.item?.name || 'Unknown Item',
        itemCode: b.itemCode,
        batchNumber: b.batchNumber,
        closingStock: b.closingStock,
        expiryDate: b.expiryDate,
        status: status,
        isSeed,
        season,
        germinationRisk,
        isSchedulePoison,
        price: b.item?.price || 0,
        cost: b.item?.cost || 0
      };
    });

    return formattedBatches;
  }

  async getItemAnalytics(query, resolved) {
    const { itemCode, financialYearId, fyId, duration, startDate, endDate, companyId } = query;
    
    if (!itemCode) throw new Error('Item code is required');

    const resolvedFyId = (financialYearId && financialYearId !== 'ALL' && financialYearId !== 'all') 
      ? financialYearId 
      : (fyId && fyId !== 'ALL' && fyId !== 'all' ? fyId : resolved?.financialYearId);

    const cleanItemCode = String(itemCode || '').trim();
    let item = await prisma.item.findFirst({
      where: {
        OR: [
          { itemCode: cleanItemCode },
          { name: cleanItemCode },
          ...(isNaN(cleanItemCode) ? [] : [{ id: Number(cleanItemCode) }])
        ]
      }
    });
    if (!item) throw new Error('Item not found');

    const vItemWhere = {
      OR: [
        { itemCode: item.itemCode },
        { itemCode: item.name }
      ]
    };
    if (resolvedFyId) {
      vItemWhere.voucher = { financialYearId: resolvedFyId };
    }

    const allVItems = await prisma.voucherItem.findMany({
      where: vItemWhere,
      include: { voucher: true }
    });

    let currentStock = item.openingStock || 0;
    const now = new Date();
    
    let salesQty = 0;
    let purchaseQty = 0;
    let salesRevenue = 0;
    
    const buyersMap = {};
    const suppliersMap = {};
    const groupSalesMap = {};
    const trendMap = {};

    const accounts = await prisma.account.findMany();
    const accountMap = {};
    accounts.forEach(a => {
      accountMap[a.name] = a;
      accountMap[a.masterCode] = a;
    });

    allVItems.forEach(vi => {
      const v = vi.voucher;
      if (!v) return;
      const qty = Number(vi.qty || 0);
      const amt = Number(vi.amount || 0);
      const vType = (v.type || '').toUpperCase();

      if (vType === 'PURCHASE' || vType === 'SALES_RETURN' || vType === 'STOCK_JOURNAL_IN') {
        currentStock += qty;
      } else if (vType === 'SALES' || vType === 'PURCHASE_RETURN' || vType === 'STOCK_JOURNAL_OUT' || vType === 'MATERIAL_ISSUE') {
        currentStock -= qty;
      }

      let inDateRange = true;
      const dUpper = String(duration || '').toUpperCase();
      const vTime = v.date ? new Date(v.date).getTime() : 0;

      if ((dUpper === 'CUSTOM' || !duration || dUpper === '') && (startDate || endDate)) {
        if (startDate) {
          const sTime = new Date(`${String(startDate).trim().slice(0, 10)}T00:00:00+05:30`).getTime();
          if (vTime < sTime) inDateRange = false;
        }
        if (endDate) {
          const eTime = new Date(`${String(endDate).trim().slice(0, 10)}T23:59:59.999+05:30`).getTime();
          if (vTime > eTime) inDateRange = false;
        }
      } else if (dUpper === 'TODAY') {
        const s = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
        const e = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
        if (vTime < s || vTime > e) inDateRange = false;
      } else if (dUpper === 'YESTERDAY') {
        const yest = new Date(now);
        yest.setDate(now.getDate() - 1);
        const s = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 0, 0, 0, 0).getTime();
        const e = new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 23, 59, 59, 999).getTime();
        if (vTime < s || vTime > e) inDateRange = false;
      } else if (dUpper === 'LAST_7_DAYS' || dUpper === 'LAST_7') {
        const s = new Date(now);
        s.setDate(now.getDate() - 6);
        s.setHours(0, 0, 0, 0);
        if (vTime < s.getTime()) inDateRange = false;
      } else if (dUpper === 'LAST_30_DAYS' || dUpper === 'LAST_30') {
        const s = new Date(now);
        s.setDate(now.getDate() - 29);
        s.setHours(0, 0, 0, 0);
        if (vTime < s.getTime()) inDateRange = false;
      } else if (dUpper === 'THIS_MONTH') {
        const s = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
        const e = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
        if (vTime < s || vTime > e) inDateRange = false;
      } else if (dUpper === 'LAST_MONTH') {
        const s = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0).getTime();
        const e = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999).getTime();
        if (vTime < s || vTime > e) inDateRange = false;
      } else if (dUpper === 'THIS_FY' || dUpper === 'THIS_YEAR') {
        const curYr = now.getFullYear();
        const startYr = now.getMonth() >= 3 ? curYr : curYr - 1;
        const s = new Date(startYr, 3, 1, 0, 0, 0, 0).getTime();
        const e = new Date(startYr + 1, 2, 31, 23, 59, 59, 999).getTime();
        if (vTime < s || vTime > e) inDateRange = false;
      }

      if (!inDateRange) return;

      const partyName = v.partyName || 'Unknown';
      let acc = accountMap[partyName] || accountMap[v.accountCode] || accountMap[v.accountCode2];
      let accGroup = acc?.parentGrp || 'Unknown Group';

      if (vType === 'SALES') {
        salesQty += qty;
        salesRevenue += amt;

        if (!buyersMap[partyName]) buyersMap[partyName] = { qty: 0, revenue: 0, group: accGroup, accountCode: acc?.masterCode || v.accountCode };
        buyersMap[partyName].qty += qty;
        buyersMap[partyName].revenue += amt;

        if (!groupSalesMap[accGroup]) groupSalesMap[accGroup] = { qty: 0, revenue: 0 };
        groupSalesMap[accGroup].qty += qty;
        groupSalesMap[accGroup].revenue += amt;

        const monthYear = v.date ? new Date(v.date).toISOString().substring(0, 7) : 'Unknown';
        if (!trendMap[monthYear]) trendMap[monthYear] = { qty: 0, revenue: 0 };
        trendMap[monthYear].qty += qty;
        trendMap[monthYear].revenue += amt;

      } else if (vType === 'SALES_RETURN') {
        salesQty -= qty;
        salesRevenue -= amt;

        if (!buyersMap[partyName]) buyersMap[partyName] = { qty: 0, revenue: 0, group: accGroup, accountCode: acc?.masterCode || v.accountCode };
        buyersMap[partyName].qty -= qty;
        buyersMap[partyName].revenue -= amt;

        if (!groupSalesMap[accGroup]) groupSalesMap[accGroup] = { qty: 0, revenue: 0 };
        groupSalesMap[accGroup].qty -= qty;
        groupSalesMap[accGroup].revenue -= amt;

        const monthYear = v.date ? new Date(v.date).toISOString().substring(0, 7) : 'Unknown';
        if (!trendMap[monthYear]) trendMap[monthYear] = { qty: 0, revenue: 0 };
        trendMap[monthYear].qty -= qty;
        trendMap[monthYear].revenue -= amt;

      } else if (vType === 'PURCHASE' || vType === 'MATERIAL_RECEIPT' || vType === 'STOCK_JOURNAL_IN' || vType.includes('PURCHASE')) {
        purchaseQty += qty;

        const supplierName = acc?.name || partyName || 'Unknown Vendor';
        const supplierGroup = acc?.parentGrp || 'Sundry Creditors';

        if (!suppliersMap[supplierName]) suppliersMap[supplierName] = { qty: 0, amount: 0, group: supplierGroup, accountCode: acc?.masterCode || v.accountCode };
        suppliersMap[supplierName].qty += qty;
        suppliersMap[supplierName].amount += amt;
      } else if (vType === 'PURCHASE_RETURN') {
        purchaseQty -= qty;

        const supplierName = acc?.name || partyName || 'Unknown Vendor';
        const supplierGroup = acc?.parentGrp || 'Sundry Creditors';

        if (!suppliersMap[supplierName]) suppliersMap[supplierName] = { qty: 0, amount: 0, group: supplierGroup, accountCode: acc?.masterCode || v.accountCode };
        suppliersMap[supplierName].qty -= qty;
        suppliersMap[supplierName].amount -= amt;
      }
    });

    const topBuyers = Object.entries(buyersMap)
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => (b.revenue - a.revenue) || (b.qty - a.qty))
      .slice(0, 10);

    const topSuppliers = Object.entries(suppliersMap)
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => (b.amount - a.amount) || (b.qty - a.qty))
      .slice(0, 10);

    const groupSales = Object.entries(groupSalesMap)
      .map(([group, stats]) => ({ group, ...stats }))
      .sort((a, b) => b.revenue - a.revenue);

    const trend = Object.entries(trendMap)
      .map(([month, stats]) => ({ month, ...stats }))
      .sort((a, b) => a.month.localeCompare(b.month));

    const avgSellingPrice = salesQty > 0 ? (salesRevenue / salesQty) : 0;

    return {
      item,
      kpis: {
        openingStock: item.openingStock || 0,
        currentStock,
        salesQty,
        purchaseQty,
        salesRevenue,
        avgSellingPrice
      },
      topBuyers,
      topSuppliers,
      groupSales,
      trend
    };
  }

  async getItems(resolved) {
    return await masterCacheService.getItems(resolved);
  }

  async updateSmartMessage(id, body) {
    const numericId = parseInt(id, 10);
    const { smartMessage, mediaUrl } = body;
    
    const updated = await prisma.item.update({
      where: { id: numericId },
      data: { smartMessage, mediaUrl }
    });
    masterCacheService.clearItemsCache();
    return updated;
  }

  async updateOpeningStock(idParam, body) {
    const { openingStock } = body;
    let updated;
    const numericId = parseInt(idParam, 10);
    
    if (!isNaN(numericId)) {
      updated = await prisma.item.update({
        where: { id: numericId },
        data: { openingStock: Number(openingStock) || 0 }
      });
    } else {
      updated = await prisma.item.update({
        where: { itemCode: idParam },
        data: { openingStock: Number(openingStock) || 0 }
      });
    }
    masterCacheService.clearItemsCache();
    return { success: true, item: updated };
  }

  async exportSmartMessages() {
    const items = await prisma.item.findMany({
      select: { itemCode: true, name: true, parentGrp: true, mfgData: true, smartMessage: true, mediaUrl: true },
      orderBy: { name: 'asc' }
    });
    
    const exportData = items.map(item => ({
      itemCode: item.itemCode,
      name: item.name,
      group: item.parentGrp || '',
      manufacturer: item.mfgData || '',
      smartMessage: item.smartMessage || '',
      mediaUrl: item.mediaUrl || ''
    }));

    const worksheet = xlsx.utils.json_to_sheet(exportData);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'Items');
    
    return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  async importSmartMessages(file) {
    if (!file) {
      throw new Error("No Excel file uploaded");
    }
    
    let workbook;
    try {
      workbook = xlsx.readFile(file.path);
    } catch (e) {
      if (file.path) try { fs.unlinkSync(file.path); } catch  {}
      throw new Error('Failed to parse Excel file: ' + e.message);
    }

    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = xlsx.utils.sheet_to_json(worksheet, { defval: '' });

    try { fs.unlinkSync(file.path); } catch  {}
    
    let updatedCount = 0;
    let skippedCount = 0;
    const errors = [];

    const getCol = (row, aliases) => {
      for (const alias of aliases) {
        if (row[alias] !== undefined && row[alias] !== null && String(row[alias]).trim() !== '') {
          return String(row[alias]).trim();
        }
      }
      return null;
    };

    for (let index = 0; index < data.length; index++) {
      const row = data[index];
      const itemCode = getCol(row, ['itemCode', 'Item Code', 'item_code', 'ItemCode', 'Itemcode', 'Code', 'code', 'MasterCode', 'masterCode']);
      const itemName = getCol(row, ['name', 'Name', 'Item Name', 'itemName', 'ItemName', 'item_name', 'Item']);
      const smartMessage = getCol(row, ['smartMessage', 'Smart Message', 'smart_message', 'SmartMessage', 'Message', 'message', 'CustomMessage', 'Content', 'content']);
      const mediaUrl = getCol(row, ['mediaUrl', 'Media URL', 'media_url', 'MediaUrl', 'Media', 'media', 'Brochure', 'brochure', 'Image URL', 'imageUrl', 'ImageUrl']);

      if (!itemCode && !itemName) {
        skippedCount++;
        continue;
      }

      try {
        let item = null;
        if (itemCode) {
          item = await prisma.item.findUnique({ where: { itemCode } });
        }
        if (!item && itemName) {
          item = await prisma.item.findFirst({
            where: { name: itemName }
          });
        }

        if (item) {
          const updateData = {};
          if (smartMessage !== null) updateData.smartMessage = smartMessage;
          if (mediaUrl !== null) updateData.mediaUrl = mediaUrl;

          if (Object.keys(updateData).length > 0) {
            await prisma.item.update({
              where: { id: item.id },
              data: updateData
            });
            updatedCount++;
          } else {
            skippedCount++;
          }
        } else {
          skippedCount++;
        }
      } catch (err) {
        skippedCount++;
        errors.push(`Row ${index + 2}: ${err.message}`);
      }
    }
    
    return {
      success: true,
      updatedCount,
      skippedCount,
      totalRows: data.length,
      message: `Successfully imported and updated ${updatedCount} item(s) from Excel file!${skippedCount > 0 ? ` (${skippedCount} skipped/not found)` : ''}`
    };
  }

  async testSmartMessage(id, body) {
    const numericId = parseInt(id, 10);
    const testPhoneNumber = body.testPhoneNumber || body.phone || body.mobileNo;

    if (!testPhoneNumber) {
      throw new Error("testPhoneNumber is required");
    }

    const item = await prisma.item.findUnique({ where: { id: numericId } });
    if (!item || !item.smartMessage) {
      throw new Error("Item not found or no smart message configured");
    }

    const text = item.smartMessage
      .replace(/{{customerName}}/g, 'Test Customer')
      .replace(/{{itemName}}/g, item.name || 'Test Item');

    if (item.mediaUrl) {
      await whatsappService.sendMedia(testPhoneNumber, item.mediaUrl, text, 'TEST');
    } else {
      await whatsappService.sendMessage(testPhoneNumber, text, 'TEST');
    }

    return { success: true, message: "Test message dispatched successfully" };
  }
}

module.exports = new ItemDashboardService();

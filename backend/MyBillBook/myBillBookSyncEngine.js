'use strict';

const fs = require('fs');
const path = require('path');
const MyBillBookParser = require('./myBillBookParser');
const { getSharedPrisma } = require('../src/utils/prismaClient');
const { bulkUpsert, toSqlDateMs } = require('../src/utils/sqliteBulkHelper');
const { getCurrentIndianFy } = require('../src/utils/fyHelper');

function getPrisma() {
  try {
    return getSharedPrisma();
  } catch (_) {
    return null;
  }
}

/**
 * Sync Engine for myBillBook (FloBiz)
 */
class MyBillBookSyncEngine {
  static async resolveFinancialYear(prisma, companyCode, companyName = 'myBillBook Company') {
    let company = await prisma.company.findUnique({
      where: { companyCode }
    });

    if (!company) {
      company = await prisma.company.create({
        data: {
          companyCode,
          name: companyName,
          address: 'myBillBook Local App'
        }
      });
    }

    let fy = await prisma.financialYear.findFirst({
      where: { companyId: company.id }
    });

    if (!fy) {
      const currentFy = getCurrentIndianFy();
      fy = await prisma.financialYear.create({
        data: {
          companyId: company.id,
          folderName: currentFy.fullLabel,
          startDate: currentFy.startDate,
          endDate: currentFy.endDate
        }
      });
    }

    return { company, financialYear: fy };
  }

  static async syncExtractedData(extracted, options = {}) {
    const prisma = getPrisma();
    if (!prisma) throw new Error('Prisma database client unavailable.');

    const companyCode = String(options.companyCode || 'MBB_DEFAULT').trim().toUpperCase();
    const companyName = options.companyName || `myBillBook (${companyCode})`;

    const { company, financialYear } = await this.resolveFinancialYear(prisma, companyCode, companyName);

    const nowMs = Date.now();
    let syncedParties = 0;
    let syncedItems = 0;
    let syncedVouchers = 0;

    // 1. Bulk Upsert Parties
    if (Array.isArray(extracted.parties)) {
      const partyRows = extracted.parties
        .filter(p => p && p.name)
        .map((p, idx) => ({
          masterCode: `${companyCode}_${p.partyId || `P_${idx + 1}`}`.trim(),
          name: p.name,
          parentGrp: p.parentGrp || 'Sundry Debtors',
          mobileNo: p.mobileNo || null,
          address: p.address || null,
          gstNo: p.gstin || null,
          openingBal: p.openingBal || 0,
          creditLimit: p.creditLimit || 0,
          companyId: company.id,
          createdAt: nowMs,
          updatedAt: nowMs
        }));

      if (partyRows.length > 0) {
        try {
          await bulkUpsert(prisma, {
            table: 'Account',
            columns: ['masterCode', 'name', 'parentGrp', 'mobileNo', 'address', 'gstNo', 'openingBal', 'creditLimit', 'companyId', 'createdAt', 'updatedAt'],
            conflictColumns: ['masterCode'],
            updateColumns: ['name', 'parentGrp', 'mobileNo', 'address', 'gstNo', 'openingBal', 'creditLimit', 'updatedAt'],
            rows: partyRows
          });
          syncedParties = partyRows.length;
        } catch (err) {
          console.warn('[MyBillBookSyncEngine] Party bulk sync error:', err.message);
        }
      }
    }

    // 2. Bulk Upsert Items
    if (Array.isArray(extracted.items)) {
      const itemRows = extracted.items
        .filter(it => it && it.name)
        .map((it, idx) => ({
          itemCode: `${companyCode}_${it.itemCode || `ITM_${idx + 1}`}`.trim(),
          name: it.name,
          parentGrp: 'General',
          hsnCode: it.hsnCode || null,
          taxCategory: it.taxRate ? `${it.taxRate}% GST` : 'GST 18%',
          openingStock: it.stock || 0,
          mfgData: JSON.stringify({
            salesPrice: it.salesPrice || 0,
            purchasePrice: it.purchasePrice || 0,
            unit: it.unit || 'PCS',
            source: 'MYBILLBOOK'
          }),
          companyId: company.id,
          createdAt: nowMs,
          updatedAt: nowMs
        }));

      if (itemRows.length > 0) {
        try {
          await bulkUpsert(prisma, {
            table: 'Item',
            columns: ['itemCode', 'name', 'parentGrp', 'hsnCode', 'taxCategory', 'openingStock', 'mfgData', 'companyId', 'createdAt', 'updatedAt'],
            conflictColumns: ['itemCode'],
            updateColumns: ['name', 'parentGrp', 'hsnCode', 'taxCategory', 'openingStock', 'mfgData', 'updatedAt'],
            rows: itemRows
          });
          syncedItems = itemRows.length;
        } catch (err) {
          console.warn('[MyBillBookSyncEngine] Item bulk sync error:', err.message);
        }
      }
    }

    // 3. Bulk Upsert Transactions
    if (Array.isArray(extracted.transactions)) {
      const vchRows = extracted.transactions
        .filter(tr => tr && tr.vchNo)
        .map(tr => ({
          vchCode: `MBB_${companyCode}_${tr.vchNo}`,
          vchNo: tr.vchNo,
          type: tr.type || 'Sales',
          date: toSqlDateMs(tr.date ? new Date(tr.date) : new Date()) ?? nowMs,
          totalAmt: tr.totalAmt || 0,
          partyName: tr.partyName || null,
          mobileNo: tr.mobileNo || null,
          shortNarration: `Imported from myBillBook (Bill #${tr.vchNo})`,
          financialYearId: financialYear.id,
          createdAt: nowMs,
          updatedAt: nowMs
        }));

      if (vchRows.length > 0) {
        try {
          await bulkUpsert(prisma, {
            table: 'Voucher',
            columns: ['vchCode', 'vchNo', 'type', 'date', 'totalAmt', 'partyName', 'mobileNo', 'shortNarration', 'financialYearId', 'createdAt', 'updatedAt'],
            conflictColumns: ['vchCode'],
            updateColumns: ['vchNo', 'type', 'date', 'totalAmt', 'partyName', 'mobileNo', 'shortNarration', 'updatedAt'],
            rows: vchRows
          });
          syncedVouchers = vchRows.length;
        } catch (err) {
          console.warn('[MyBillBookSyncEngine] Voucher bulk sync error:', err.message);
        }
      }
    }

    return {
      success: true,
      companyCode,
      companyName: company.name,
      syncedParties,
      syncedItems,
      syncedVouchers,
      timestamp: new Date().toISOString()
    };
  }

  static async syncSource(sourcePath, options = {}) {
    let dbPath = sourcePath;
    let extracted = null;

    const isBackup = sourcePath.toLowerCase().endsWith('.mbb') || sourcePath.toLowerCase().endsWith('.zip');
    if (isBackup) {
      extracted = MyBillBookParser.extractBackup(sourcePath);
      dbPath = extracted.dbPath;
    }

    const data = await MyBillBookParser.parseDatabase(dbPath);

    if (extracted && extracted.cleanup) {
      extracted.cleanup();
    }

    return await this.syncExtractedData(data, options);
  }

  static async syncFromExcel(excelPath, options = {}) {
    const data = MyBillBookParser.parseExcel(excelPath);
    return await this.syncExtractedData(data, options);
  }
}

module.exports = MyBillBookSyncEngine;

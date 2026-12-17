'use strict';

const fs = require('fs');
const path = require('path');
const MargParser = require('./margParser');
const { getSharedPrisma } = require('../src/utils/prismaClient');
const { bulkUpsert, bulkInsert, chunkArray, toSqlDateMs } = require('../src/utils/sqliteBulkHelper');
const { getCurrentIndianFy } = require('../src/utils/fyHelper');

function getPrisma() {
  try {
    return getSharedPrisma();
  } catch (_) {
    return null;
  }
}

/**
 * Sync Engine for Marg ERP 9+
 * Ingests parties, items, and sales vouchers into Prisma SQLite database
 */
class MargSyncEngine {
  /**
   * Helper to resolve or create a target FinancialYear for the given companyCode
   */
  static async resolveFinancialYear(prisma, companyCode, companyName = 'Marg ERP Company') {
    let company = await prisma.company.findUnique({
      where: { companyCode }
    });

    if (!company) {
      company = await prisma.company.create({
        data: {
          companyCode,
          name: companyName,
          address: 'Marg ERP Local Installation'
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

  /**
   * Synchronizes extracted Marg ERP entities into Prisma
   */
  static async syncExtractedData(extracted, options = {}) {
    const prisma = getPrisma();
    if (!prisma) {
      throw new Error('Prisma client unavailable. Please ensure database is initialized.');
    }

    const companyCode = String(options.companyCode || 'MARG_COMP01').trim().toUpperCase();
    const companyName = options.companyName || `Marg ERP (${companyCode})`;

    const { company, financialYear } = await this.resolveFinancialYear(prisma, companyCode, companyName);

    const nowMs = Date.now();
    let syncedParties = 0;
    let syncedItems = 0;
    let syncedVouchers = 0;
    let syncedVoucherItems = 0;

    // 1. Bulk Upsert Parties -> Account
    if (Array.isArray(extracted.parties)) {
      const partyRows = extracted.parties
        .filter(party => party && party.name)
        .map((party, idx) => ({
          masterCode: `${companyCode}_${party.partyCode || `P_${idx + 1}`}`.trim(),
          name: party.name,
          parentGrp: party.parentGrp || 'Sundry Debtors',
          mobileNo: party.mobileNo || null,
          address: party.address || null,
          gstNo: party.gstin || null,
          openingBal: party.openingBal || 0,
          creditLimit: party.creditLimit || 0,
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
          console.warn('[MargSyncEngine] Party bulk sync error:', err.message);
        }
      }
    }

    // 2. Bulk Upsert Items -> Item
    if (Array.isArray(extracted.items)) {
      const itemRows = extracted.items
        .filter(item => item && item.name)
        .map((item, idx) => ({
          itemCode: `${companyCode}_${item.itemCode || `ITM_${idx + 1}`}`.trim(),
          name: item.name,
          parentGrp: item.companyName || 'General',
          hsnCode: item.hsnCode || null,
          taxCategory: item.taxPercent ? `${item.taxPercent}% GST` : 'GST 18%',
          openingStock: item.stock || 0,
          mfgData: JSON.stringify({
            mrp: item.mrp || 0,
            purchaseRate: item.purchaseRate || 0,
            saleRate: item.saleRate || 0,
            rack: item.rack || null,
            pack: item.pack || null,
            batch: item.batchNo || null,
            expiry: item.expiry || null,
            source: 'MARG_ERP'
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
          console.warn('[MargSyncEngine] Item bulk sync error:', err.message);
        }
      }
    }

    // 3. Bulk Upsert Vouchers & VoucherItems inside ONE SQLite transaction
    if (Array.isArray(extracted.vouchers)) {
      const validVchs = extracted.vouchers.filter(v => v && v.vchNo);
      if (validVchs.length > 0) {
        const vchRows = validVchs.map(vch => ({
          vchCode: `MARG_${companyCode}_${vch.vchNo}`,
          vchNo: vch.vchNo,
          type: vch.type || 'Sales',
          date: toSqlDateMs(vch.date ? new Date(vch.date) : new Date()) ?? nowMs,
          totalAmt: vch.totalAmt || 0,
          partyName: vch.partyName || null,
          mobileNo: vch.mobileNo || null,
          shortNarration: `Imported from Marg ERP 9+ (Bill #${vch.vchNo})`,
          financialYearId: financialYear.id,
          createdAt: nowMs,
          updatedAt: nowMs
        }));

        await prisma.$transaction(async (tx) => {
          await bulkUpsert(tx, {
            table: 'Voucher',
            columns: ['vchCode', 'vchNo', 'type', 'date', 'totalAmt', 'partyName', 'mobileNo', 'shortNarration', 'financialYearId', 'createdAt', 'updatedAt'],
            conflictColumns: ['vchCode'],
            updateColumns: ['vchNo', 'type', 'date', 'totalAmt', 'partyName', 'mobileNo', 'shortNarration', 'updatedAt'],
            rows: vchRows,
            inTransaction: true
          });
          syncedVouchers = vchRows.length;

          const vchIdMap = new Map();
          for (const codeChunk of chunkArray(vchRows.map(r => r.vchCode), 500)) {
            const dbVchs = await tx.voucher.findMany({ where: { vchCode: { in: codeChunk } }, select: { id: true, vchCode: true } });
            for (const v of dbVchs) vchIdMap.set(v.vchCode, v.id);
          }

          const resetVIds = [];
          const lineRows = [];
          for (const vch of validVchs) {
            if (!Array.isArray(vch.lines) || vch.lines.length === 0) continue;
            const vId = vchIdMap.get(`MARG_${companyCode}_${vch.vchNo}`);
            if (!vId) continue;
            resetVIds.push(vId);
            for (const line of vch.lines) {
              lineRows.push({
                voucherId: vId,
                itemCode: line.itemCode || 'GENERAL',
                qty: line.qty || 1,
                amount: line.amount || 0,
                financialYearId: financialYear.id,
                createdAt: nowMs,
                updatedAt: nowMs
              });
            }
          }

          for (const idChunk of chunkArray(resetVIds, 500)) {
            await tx.voucherItem.deleteMany({ where: { voucherId: { in: idChunk } } });
          }
          if (lineRows.length > 0) {
            await bulkInsert(tx, {
              table: 'VoucherItem',
              columns: ['voucherId', 'itemCode', 'qty', 'amount', 'financialYearId', 'createdAt', 'updatedAt'],
              rows: lineRows,
              inTransaction: true
            });
            syncedVoucherItems = lineRows.length;
          }
        }, { timeout: 60000 }).catch(err => {
          console.warn('[MargSyncEngine] Voucher bulk sync error:', err.message);
        });
      }
    }

    return {
      success: true,
      companyCode,
      companyName: company.name,
      syncedParties,
      syncedItems,
      syncedVouchers,
      syncedVoucherItems,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Sync directly from a Marg ERP folder
   */
  static async syncDirectory(dirPath, options = {}) {
    const extracted = MargParser.parseDirectory(dirPath);
    return await this.syncExtractedData(extracted, {
      companyCode: options.companyCode || `MARG_${path.basename(dirPath).toUpperCase().replace(/[^A-Z0-9]/g, '')}`,
      companyName: options.companyName || `Marg ERP (${path.basename(dirPath)})`,
      ...options
    });
  }

  /**
   * Sync from an exported Marg Excel/CSV spreadsheet
   */
  static async syncFromExcel(excelFilePath, options = {}) {
    const extracted = MargParser.parseExcel(excelFilePath);
    return await this.syncExtractedData(extracted, {
      companyCode: options.companyCode || 'MARG_EXCEL',
      companyName: options.companyName || 'Marg ERP Excel Import',
      ...options
    });
  }
}

module.exports = MargSyncEngine;

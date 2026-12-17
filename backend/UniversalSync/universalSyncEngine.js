'use strict';

const fs = require('fs');
const path = require('path');
const UniversalParser = require('./universalParser');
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
 * Universal Sync Engine for Zoho Books, QuickBooks, Miracle, Custom ERPs & Webhooks
 */
class UniversalSyncEngine {
  static async resolveFinancialYear(prisma, companyCode, companyName = 'Universal ERP Company') {
    let company = await prisma.company.findUnique({
      where: { companyCode }
    });

    if (!company) {
      company = await prisma.company.create({
        data: {
          companyCode,
          name: companyName,
          address: 'Universal Sync Connector'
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

  static async syncData(data, options = {}) {
    const prisma = getPrisma();
    if (!prisma) throw new Error('Prisma database client unavailable.');

    const companyCode = String(options.companyCode || 'UNIV_DEFAULT').trim().toUpperCase();
    const companyName = options.companyName || `Universal Import (${companyCode})`;

    const { company, financialYear } = await this.resolveFinancialYear(prisma, companyCode, companyName);

    const nowMs = Date.now();
    let syncedParties = 0;
    let syncedItems = 0;
    let syncedVouchers = 0;
    let syncedVoucherItems = 0;

    // 1. Bulk Upsert Parties
    if (Array.isArray(data.parties)) {
      const partyRows = data.parties
        .filter(p => p && p.name)
        .map((p, idx) => ({
          masterCode: `${companyCode}_${p.partyCode || `P_${idx + 1}`}`.trim(),
          name: p.name,
          parentGrp: p.parentGrp || 'Sundry Debtors',
          mobileNo: p.mobileNo || null,
          address: p.address || null,
          gstNo: p.gstin || null,
          openingBal: p.openingBal || 0,
          companyId: company.id,
          createdAt: nowMs,
          updatedAt: nowMs
        }));

      if (partyRows.length > 0) {
        try {
          await bulkUpsert(prisma, {
            table: 'Account',
            columns: ['masterCode', 'name', 'parentGrp', 'mobileNo', 'address', 'gstNo', 'openingBal', 'companyId', 'createdAt', 'updatedAt'],
            conflictColumns: ['masterCode'],
            updateColumns: ['name', 'parentGrp', 'mobileNo', 'address', 'gstNo', 'openingBal', 'updatedAt'],
            rows: partyRows
          });
          syncedParties = partyRows.length;
        } catch (err) {
          console.warn('[UniversalSyncEngine] Party bulk error:', err.message);
        }
      }
    }

    // 2. Bulk Upsert Items
    if (Array.isArray(data.items)) {
      const itemRows = data.items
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
            source: options.source || 'UNIVERSAL_CONNECTOR'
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
          console.warn('[UniversalSyncEngine] Item bulk error:', err.message);
        }
      }
    }

    // 3. Bulk Upsert Vouchers & VoucherItems inside ONE SQLite transaction
    if (Array.isArray(data.vouchers)) {
      const validVchs = data.vouchers.filter(v => v && v.vchNo);
      if (validVchs.length > 0) {
        const vchRows = validVchs.map(vch => ({
          vchCode: `UNIV_${companyCode}_${vch.vchNo}`,
          vchNo: vch.vchNo,
          type: vch.type || 'Sales',
          date: toSqlDateMs(vch.date ? new Date(vch.date) : new Date()) ?? nowMs,
          totalAmt: vch.totalAmt || 0,
          partyName: vch.partyName || null,
          mobileNo: vch.mobileNo || null,
          shortNarration: `Imported via Universal Connector (${options.source || 'Excel/API'})`,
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
            const vId = vchIdMap.get(`UNIV_${companyCode}_${vch.vchNo}`);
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
          console.warn('[UniversalSyncEngine] Voucher bulk error:', err.message);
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

  static async syncFileWithMappings(filePath, mappings, options = {}) {
    const data = UniversalParser.parseWithMappings(filePath, mappings);
    return await this.syncData(data, {
      ...options,
      source: 'EXCEL_MAPPED'
    });
  }
}

module.exports = UniversalSyncEngine;

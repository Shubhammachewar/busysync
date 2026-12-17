'use strict';

const fs = require('fs');
const path = require('path');
const { getSharedPrisma } = require('../src/utils/prismaClient');
const { bulkUpsert, bulkInsert, chunkArray, toSqlDateMs } = require('../src/utils/sqliteBulkHelper');
const VyaparParser = require('./vyaparParser');

const prisma = getSharedPrisma();

/**
 * Vyapar Sync Engine
 * Bridges Vyapar's parties, inventory, and sales transactions directly into BusySync SQLite database.
 */
class VyaparSyncEngine {
  /**
   * Performs full synchronization from a Vyapar SQLite file or .vyapar backup archive
   */
  static async syncCompanyData(sourcePath, options = {}) {
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Vyapar data source not found: ${sourcePath}`);
    }

    let activeDbPath = sourcePath;
    let cleanupHandler = null;

    // If source is a .vyapar backup archive, extract first
    if (sourcePath.toLowerCase().endsWith('.vyapar') || sourcePath.toLowerCase().endsWith('.zip')) {
      const extracted = VyaparParser.extractVyaparBackup(sourcePath);
      activeDbPath = extracted.dbPath;
      cleanupHandler = extracted.cleanup;
    }

    try {
      // 1. Parse Company Details
      const compMeta = await VyaparParser.parseCompany(activeDbPath);
      const cleanCode = options.companyCode || compMeta.companyCode;

      console.log(`[VyaparSync] Syncing company: ${compMeta.name} (${cleanCode})...`);

      // Upsert Prisma Company
      const dbCompany = await prisma.company.upsert({
        where: { companyCode: cleanCode },
        update: {
          name: compMeta.name,
          address: compMeta.address || null,
          gstin: compMeta.gstin || null,
          industryType: 'RETAIL_DISTRIBUTION'
        },
        create: {
          companyCode: cleanCode,
          name: compMeta.name,
          address: compMeta.address || null,
          gstin: compMeta.gstin || null,
          industryType: 'RETAIL_DISTRIBUTION'
        }
      });

      // Upsert Financial Year
      const currentYear = new Date().getFullYear();
      const fyFolderName = `FY ${currentYear}-${currentYear + 1}`;
      let dbFy = await prisma.financialYear.findFirst({
        where: { companyId: dbCompany.id, folderName: fyFolderName }
      });
      if (!dbFy) {
        dbFy = await prisma.financialYear.create({
          data: {
            companyId: dbCompany.id,
            folderName: fyFolderName,
            startDate: new Date(`${currentYear}-04-01`),
            endDate: new Date(`${currentYear + 1}-03-31`),
            path: sourcePath
          }
        });
      }

      const nowMs = Date.now();

      // 2. Parse and Bulk Upsert Parties / Accounts
      const parties = await VyaparParser.parseParties(activeDbPath);
      const validParties = parties.filter(p => p && p.name);
      const accRows = validParties.map(p => ({
        masterCode: `${cleanCode}_${p.masterCode}`,
        name: p.name,
        parentGrp: p.parentGrp || 'Sundry Debtors',
        mobileNo: p.mobileNo || null,
        address: p.address || null,
        gstNo: p.gstin || null,
        openingBal: p.openingBal || 0,
        creditLimit: p.creditLimit || 0,
        companyId: dbCompany.id,
        createdAt: nowMs,
        updatedAt: nowMs
      }));
      let syncedParties = 0;
      if (accRows.length > 0) {
        try {
          await bulkUpsert(prisma, {
            table: 'Account',
            columns: ['masterCode', 'name', 'parentGrp', 'mobileNo', 'address', 'gstNo', 'openingBal', 'creditLimit', 'companyId', 'createdAt', 'updatedAt'],
            conflictColumns: ['masterCode'],
            updateColumns: ['name', 'parentGrp', 'mobileNo', 'address', 'gstNo', 'openingBal', 'creditLimit', 'updatedAt'],
            rows: accRows
          });
          syncedParties = accRows.length;
        } catch (bulkAccErr) {
          for (const row of accRows) {
            try {
              const { masterCode, companyId, createdAt, updatedAt, ...accData } = row;
              await prisma.account.upsert({ where: { masterCode }, update: accData, create: { masterCode, ...accData, companyId } });
              syncedParties++;
            } catch (err) {
              console.warn('[VyaparSync] Account sync notice:', err.message);
            }
          }
        }
      }

      // 3. Parse and Bulk Upsert Items / Products
      const items = await VyaparParser.parseItems(activeDbPath);
      const itemRows = items.map(item => ({
        itemCode: `${cleanCode}_${item.itemCode}`,
        name: item.name,
        parentGrp: item.parentGrp || 'General',
        hsnCode: item.hsnCode || null,
        taxCategory: item.taxRate ? `${item.taxRate}%` : null,
        openingStock: item.openingStock || 0,
        mfgData: item.salesPrice ? JSON.stringify({ salePrice: item.salesPrice, purchasePrice: item.purchasePrice, unit: item.unit }) : null,
        companyId: dbCompany.id,
        createdAt: nowMs,
        updatedAt: nowMs
      }));
      let syncedItems = 0;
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
        } catch (bulkItmErr) {
          for (const row of itemRows) {
            try {
              const { itemCode, companyId, createdAt, updatedAt, ...itmData } = row;
              await prisma.item.upsert({ where: { itemCode }, update: itmData, create: { itemCode, ...itmData, companyId } });
              syncedItems++;
            } catch (err) {
              console.warn('[VyaparSync] Item sync notice:', err.message);
            }
          }
        }
      }

      // 4. Parse and Bulk Upsert Transactions / Vouchers + Line Items inside ONE transaction
      const transactions = await VyaparParser.parseTransactions(activeDbPath);
      let syncedVouchers = 0;
      if (transactions.length > 0) {
        const vchRows = transactions.map(txn => ({
          vchCode: `${cleanCode}_${txn.vchCode}`,
          vchNo: txn.vchNo || null,
          type: txn.type || 'SALES',
          date: toSqlDateMs(txn.date ? new Date(txn.date) : new Date()) ?? nowMs,
          totalAmt: txn.totalAmt || 0,
          partyName: txn.partyName || null,
          mobileNo: txn.mobileNo || null,
          shortNarration: txn.paymentType ? `Payment Mode: ${txn.paymentType}` : null,
          financialYearId: dbFy.id,
          createdAt: nowMs,
          updatedAt: nowMs
        }));

        await prisma.$transaction(async (tx) => {
          await bulkUpsert(tx, {
            table: 'Voucher',
            columns: ['vchCode', 'vchNo', 'type', 'date', 'totalAmt', 'partyName', 'mobileNo', 'shortNarration', 'financialYearId', 'createdAt', 'updatedAt'],
            conflictColumns: ['vchCode'],
            updateColumns: ['vchNo', 'type', 'date', 'totalAmt', 'partyName', 'mobileNo', 'shortNarration', 'financialYearId', 'updatedAt'],
            rows: vchRows,
            inTransaction: true
          });

          const vchIdMap = new Map();
          for (const codeChunk of chunkArray(vchRows.map(r => r.vchCode), 500)) {
            const dbVchs = await tx.voucher.findMany({ where: { vchCode: { in: codeChunk } }, select: { id: true, vchCode: true } });
            for (const v of dbVchs) vchIdMap.set(v.vchCode, v.id);
          }

          const vIdsToResetItems = [];
          const itemsToInsert = [];
          for (const txn of transactions) {
            if (!Array.isArray(txn.items) || txn.items.length === 0) continue;
            const vId = vchIdMap.get(`${cleanCode}_${txn.vchCode}`);
            if (!vId) continue;
            vIdsToResetItems.push(vId);
            for (const it of txn.items) {
              itemsToInsert.push({
                voucherId: vId,
                itemCode: `${cleanCode}_${it.itemCode}`,
                qty: it.qty || 1,
                amount: it.amount || 0,
                financialYearId: dbFy.id,
                createdAt: nowMs,
                updatedAt: nowMs
              });
            }
          }

          for (const idChunk of chunkArray(vIdsToResetItems, 500)) {
            await tx.voucherItem.deleteMany({ where: { voucherId: { in: idChunk } } });
          }
          if (itemsToInsert.length > 0) {
            await bulkInsert(tx, {
              table: 'VoucherItem',
              columns: ['voucherId', 'itemCode', 'qty', 'amount', 'financialYearId', 'createdAt', 'updatedAt'],
              rows: itemsToInsert,
              inTransaction: true
            });
          }
          syncedVouchers = vchRows.length;
        }, { timeout: 60000 }).catch(async (bulkVchErr) => {
          console.warn('[VyaparSync] Bulk transaction fallback:', bulkVchErr.message);
          for (const txn of transactions) {
            try {
              const uniqueVchCode = `${cleanCode}_${txn.vchCode}`;
              const savedVch = await prisma.voucher.upsert({
                where: { vchCode: uniqueVchCode },
                update: { vchNo: txn.vchNo || null, type: txn.type || 'SALES', date: new Date(txn.date), totalAmt: txn.totalAmt || 0, partyName: txn.partyName || null, mobileNo: txn.mobileNo || null, shortNarration: txn.paymentType ? `Payment Mode: ${txn.paymentType}` : null, financialYearId: dbFy.id },
                create: { vchCode: uniqueVchCode, vchNo: txn.vchNo || null, type: txn.type || 'SALES', date: new Date(txn.date), totalAmt: txn.totalAmt || 0, partyName: txn.partyName || null, mobileNo: txn.mobileNo || null, shortNarration: txn.paymentType ? `Payment Mode: ${txn.paymentType}` : null, financialYearId: dbFy.id }
              });
              if (Array.isArray(txn.items) && txn.items.length > 0) {
                await prisma.voucherItem.deleteMany({ where: { voucherId: savedVch.id } });
                await prisma.voucherItem.createMany({
                  data: txn.items.map(it => ({ voucherId: savedVch.id, itemCode: `${cleanCode}_${it.itemCode}`, qty: it.qty || 1, amount: it.amount || 0, financialYearId: dbFy.id }))
                }).catch(() => {});
              }
              syncedVouchers++;
            } catch (_) {}
          }
        });
      }

      console.log(`[VyaparSync] ✅ Successfully synced Vyapar: ${syncedParties} parties, ${syncedItems} items, ${syncedVouchers} vouchers.`);

      return {
        success: true,
        company: {
          id: dbCompany.id,
          companyCode: cleanCode,
          name: dbCompany.name
        },
        counts: {
          parties: syncedParties,
          items: syncedItems,
          vouchers: syncedVouchers
        },
        syncedAt: new Date().toISOString()
      };
    } finally {
      if (cleanupHandler) {
        cleanupHandler();
      }
    }
  }

  /**
   * Ingests Vyapar data directly from an exported Excel file
   */
  static async syncFromExcel(filePath, companyCode = null) {
    const parsed = VyaparParser.parseExcelReport(filePath);
    const cleanCode = (companyCode || `VYAPAR_EXCEL_${Date.now().toString().slice(-6)}`).toUpperCase();

    const dbCompany = await prisma.company.upsert({
      where: { companyCode: cleanCode },
      update: { name: `Vyapar Excel Import (${cleanCode})` },
      create: {
        companyCode: cleanCode,
        name: `Vyapar Excel Import (${cleanCode})`,
        industryType: 'RETAIL_DISTRIBUTION'
      }
    });

    const currentYear = new Date().getFullYear();
    const fyFolderName = `FY ${currentYear}-${currentYear + 1}`;
    let dbFy = await prisma.financialYear.findFirst({
      where: { companyId: dbCompany.id, folderName: fyFolderName }
    });
    if (!dbFy) {
      dbFy = await prisma.financialYear.create({
        data: {
          companyId: dbCompany.id,
          folderName: fyFolderName,
          startDate: new Date(`${currentYear}-04-01`),
          endDate: new Date(`${currentYear + 1}-03-31`),
          path: filePath
        }
      });
    }

    const nowMs = Date.now();
    let syncedParties = 0;
    const accRows = (parsed.parties || []).map(p => ({
      masterCode: `${cleanCode}_${p.masterCode}`,
      name: p.name,
      parentGrp: p.parentGrp || 'Sundry Debtors',
      address: p.address || null,
      mobileNo: p.mobileNo || null,
      gstNo: p.gstin || null,
      openingBal: p.openingBal || 0,
      companyId: dbCompany.id,
      createdAt: nowMs,
      updatedAt: nowMs
    }));
    if (accRows.length > 0) {
      await bulkUpsert(prisma, {
        table: 'Account',
        columns: ['masterCode', 'name', 'parentGrp', 'address', 'mobileNo', 'gstNo', 'openingBal', 'companyId', 'createdAt', 'updatedAt'],
        conflictColumns: ['masterCode'],
        updateColumns: ['name', 'parentGrp', 'address', 'mobileNo', 'gstNo', 'openingBal', 'updatedAt'],
        rows: accRows
      }).catch(() => {});
      syncedParties = accRows.length;
    }

    let syncedItems = 0;
    const itemRows = (parsed.items || []).map(item => ({
      itemCode: `${cleanCode}_${item.itemCode}`,
      name: item.name,
      parentGrp: 'General',
      hsnCode: item.hsnCode || null,
      taxCategory: item.taxRate ? `${item.taxRate}%` : null,
      openingStock: item.currentStock || 0,
      mfgData: item.salesPrice ? JSON.stringify({ salePrice: item.salesPrice, purchasePrice: item.purchasePrice, unit: item.unit }) : null,
      companyId: dbCompany.id,
      createdAt: nowMs,
      updatedAt: nowMs
    }));
    if (itemRows.length > 0) {
      await bulkUpsert(prisma, {
        table: 'Item',
        columns: ['itemCode', 'name', 'parentGrp', 'hsnCode', 'taxCategory', 'openingStock', 'mfgData', 'companyId', 'createdAt', 'updatedAt'],
        conflictColumns: ['itemCode'],
        updateColumns: ['name', 'parentGrp', 'hsnCode', 'taxCategory', 'openingStock', 'mfgData', 'updatedAt'],
        rows: itemRows
      }).catch(() => {});
      syncedItems = itemRows.length;
    }

    let syncedSales = 0;
    const saleRows = (parsed.sales || []).map(s => ({
      vchCode: `${cleanCode}_${s.vchCode}`,
      vchNo: s.vchNo,
      type: 'SALES',
      date: toSqlDateMs(new Date(s.date)) ?? nowMs,
      totalAmt: s.totalAmt,
      partyName: s.partyName,
      mobileNo: s.mobileNo,
      financialYearId: dbFy.id,
      createdAt: nowMs,
      updatedAt: nowMs
    }));
    if (saleRows.length > 0) {
      await bulkUpsert(prisma, {
        table: 'Voucher',
        columns: ['vchCode', 'vchNo', 'type', 'date', 'totalAmt', 'partyName', 'mobileNo', 'financialYearId', 'createdAt', 'updatedAt'],
        conflictColumns: ['vchCode'],
        updateColumns: ['totalAmt', 'partyName', 'mobileNo', 'updatedAt'],
        rows: saleRows
      }).catch(() => {});
      syncedSales = saleRows.length;
    }

    return {
      success: true,
      company: { id: dbCompany.id, companyCode: cleanCode },
      counts: {
        parties: syncedParties,
        items: syncedItems,
        sales: syncedSales
      }
    };
  }
}

module.exports = VyaparSyncEngine;


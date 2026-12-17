'use strict';

const fs = require('fs');
const path = require('path');
const TallyClient = require('./tallyClient');
const { TallyXmlBuilder } = require('./tallyXmlBuilder');
const TallyParser = require('./tallyParser');
const { getCurrentIndianFy } = require('../src/utils/fyHelper');

/**
 * TallySyncEngine manages full extraction and synchronization of
 * TallyPrime data into BusySync's Prisma SQLite database and Data folder.
 */
class TallySyncEngine {
  constructor(options = {}) {
    this.client = new TallyClient(options);
    this.targetCompanyName = options.companyName || null;
    this.prisma = options.prisma || null;

    if (!this.prisma) {
      try {
        const backendPrismaPath = path.join(__dirname, '..', 'backend', 'node_modules', '@prisma/client');
        const { PrismaClient } = fs.existsSync(backendPrismaPath)
          ? require(backendPrismaPath)
          : require('@prisma/client');
        this.prisma = new PrismaClient();
      } catch (err) {
        console.warn('[TallySyncEngine] Notice: PrismaClient not loaded directly:', err.message);
      }
    }

    // Try loading progressEmitter
    try {
      this.progressEmitter = require('../backend/src/services/progressEmitter');
    } catch {
      this.progressEmitter = null;
    }
  }

  emitProgress(pct, msg) {
    console.log(`[TallySync] [${pct}%] ${msg}`);
    if (this.progressEmitter) {
      this.progressEmitter.emit('progress', { progress: pct, message: msg });
    }
    if (typeof global !== 'undefined' && global.io) {
      global.io.emit('sync_progress', { progress: pct, message: msg });
    }
  }

  /**
   * Ensures physical data folder for the company inside BusySync/Data/<COMPANY_CODE>
   */
  ensureCompanyDataFolder(companyCode, meta) {
    const rootDataDir = path.join(__dirname, '..', 'Data');
    const compDir = path.join(rootDataDir, companyCode);
    if (!fs.existsSync(compDir)) {
      fs.mkdirSync(compDir, { recursive: true });
    }

    const companyJsonPath = path.join(compDir, 'company.json');
    const companyJson = {
      Name: meta.name,
      PrintName: meta.formalName || meta.name,
      Address1: meta.address || 'TallyPrime Export',
      GSTNo: meta.gstin || '',
      BooksStart: meta.startingFrom ? new Date(meta.startingFrom).toISOString().slice(0, 10) : getCurrentIndianFy().startDateStr,
      FreezDate: meta.endingAt ? new Date(meta.endingAt).toISOString().slice(0, 10) : getCurrentIndianFy().endDateStr,
      ProductName: 'TallyPrime',
      Source: 'TALLY_PRIME'
    };
    fs.writeFileSync(companyJsonPath, JSON.stringify(companyJson, null, 2));

    return compDir;
  }

  /**
   * Runs the full end-to-end sync workflow from TallyPrime into BusySync
   */
  async runSync(customOptions = {}) {
    const startTime = Date.now();
    this.emitProgress(5, 'Connecting to TallyPrime gateway...');

    // 1. Test connection
    const conn = await this.client.testConnection();
    if (!conn.online) {
      throw new Error(`TallyPrime Connection Failed: ${conn.message}`);
    }

    // 2. Discover Companies in TallyPrime
    this.emitProgress(15, 'Discovering active company in TallyPrime...');
    const compQueryXml = TallyXmlBuilder.buildCompanyListQuery();
    const compResponseXml = await this.client.sendXml(compQueryXml);
    const discoveredCompanies = TallyParser.parseCompanies(compResponseXml);

    if (discoveredCompanies.length === 0) {
      throw new Error('No companies currently loaded in TallyPrime. Please open your company in TallyPrime.');
    }

    // Target the requested company or default to first loaded company
    let targetCompany = discoveredCompanies[0];
    if (this.targetCompanyName || customOptions.companyName) {
      const needle = (this.targetCompanyName || customOptions.companyName).trim().toLowerCase();
      const found = discoveredCompanies.find(c => c.name.toLowerCase() === needle);
      if (found) targetCompany = found;
    }

    this.emitProgress(25, `Registering company: ${targetCompany.name}...`);
    this.ensureCompanyDataFolder(targetCompany.companyCode, targetCompany);

    let dbCompany = null;
    let dbFy = null;

    if (this.prisma) {
      dbCompany = await this.prisma.company.upsert({
        where: { companyCode: targetCompany.companyCode },
        update: {
          name: targetCompany.name,
          address: targetCompany.address || null,
          gstin: targetCompany.gstin || null
        },
        create: {
          companyCode: targetCompany.companyCode,
          name: targetCompany.name,
          address: targetCompany.address || null,
          gstin: targetCompany.gstin || null
        }
      });

      const startYear = (targetCompany.startingFrom ? new Date(targetCompany.startingFrom).getFullYear() : 2026);
      let endYear = (targetCompany.endingAt ? new Date(targetCompany.endingAt).getFullYear() : startYear + 1);
      if (endYear <= startYear) {
        endYear = startYear + 1;
      }
      const fyFolder = `FY ${startYear}-${String(endYear).slice(-2)}`;
      const startDate = new Date(`${startYear}-04-01T00:00:00.000Z`);
      const endDate = new Date(`${endYear}-03-31T23:59:59.999Z`);

      const existingFy = await this.prisma.financialYear.findFirst({
        where: { 
          companyId: dbCompany.id, 
          OR: [
            { folderName: fyFolder },
            { folderName: `FY ${startYear}-${endYear}` },
            { folderName: `FY ${startYear}-${startYear}` }
          ]
        }
      });

      if (existingFy) {
        dbFy = await this.prisma.financialYear.update({
          where: { id: existingFy.id },
          data: {
            folderName: fyFolder,
            startDate,
            endDate
          }
        });
      } else {
        dbFy = await this.prisma.financialYear.create({
          data: {
            companyId: dbCompany.id,
            folderName: fyFolder,
            startDate,
            endDate
          }
        });
      }
    }

    // 3. Sync Ledgers / Accounts
    this.emitProgress(35, 'Extracting Ledger Accounts from TallyPrime...');
    const ledgerXmlQuery = TallyXmlBuilder.buildLedgerQuery(targetCompany.name);
    const ledgerResXml = await this.client.sendXml(ledgerXmlQuery);
    const ledgers = TallyParser.parseLedgers(ledgerResXml);

    let syncedAccountsCount = 0;
    if (this.prisma && dbCompany) {
      this.emitProgress(50, `Syncing ${ledgers.length} Ledgers into SQLite...`);
      for (const led of ledgers) {
        try {
          await this.prisma.account.upsert({
            where: { masterCode: led.masterCode },
            update: {
              name: led.name,
              parentGrp: led.parentGrp,
              address: led.address || null,
              mobileNo: led.mobileNo || null,
              gstNo: led.gstNo || null,
              panNo: led.panNo || null,
              openingBal: led.openingBal || 0,
              creditLimit: led.creditLimit || 0,
              creditDays: led.creditDays || 30,
              companyId: dbCompany.id
            },
            create: {
              masterCode: led.masterCode,
              name: led.name,
              parentGrp: led.parentGrp,
              address: led.address || null,
              mobileNo: led.mobileNo || null,
              gstNo: led.gstNo || null,
              panNo: led.panNo || null,
              openingBal: led.openingBal || 0,
              creditLimit: led.creditLimit || 0,
              creditDays: led.creditDays || 30,
              companyId: dbCompany.id
            }
          });
          syncedAccountsCount++;
        } catch (err) {
          console.warn(`[TallySync] Error upserting ledger ${led.name}:`, err.message);
        }
      }
    }

    // 4. Sync Stock Items & Inventory
    this.emitProgress(65, 'Extracting Stock Items from TallyPrime...');
    const stockXmlQuery = TallyXmlBuilder.buildStockItemQuery(targetCompany.name);
    const stockResXml = await this.client.sendXml(stockXmlQuery);
    const stockItems = TallyParser.parseStockItems(stockResXml);

    let syncedItemsCount = 0;
    if (this.prisma && dbCompany) {
      this.emitProgress(75, `Syncing ${stockItems.length} Stock Items...`);
      for (const item of stockItems) {
        try {
          await this.prisma.item.upsert({
            where: { itemCode: item.itemCode },
            update: {
              name: item.name,
              parentGrp: item.parentGrp,
              hsnCode: item.hsnCode || null,
              openingStock: item.openingStock || 0,
              companyId: dbCompany.id
            },
            create: {
              itemCode: item.itemCode,
              name: item.name,
              parentGrp: item.parentGrp,
              hsnCode: item.hsnCode || null,
              openingStock: item.openingStock || 0,
              companyId: dbCompany.id
            }
          });

          // Sync default batch if needed
          await this.prisma.batch.upsert({
            where: {
              itemCode_batchNumber: {
                itemCode: item.itemCode,
                batchNumber: 'DEFAULT'
              }
            },
            update: {
              closingStock: item.closingStock || 0
            },
            create: {
              itemCode: item.itemCode,
              batchNumber: 'DEFAULT',
              closingStock: item.closingStock || 0,
              companyId: dbCompany.id,
              financialYearId: dbFy ? dbFy.id : null
            }
          }).catch(() => {});

          syncedItemsCount++;
        } catch (err) {
          console.warn(`[TallySync] Error upserting item ${item.name}:`, err.message);
        }
      }
    }

    // 5. Sync Vouchers (Transactions)
    this.emitProgress(85, 'Extracting Vouchers from TallyPrime...');
    const voucherXmlQuery = TallyXmlBuilder.buildVoucherQuery({
      companyName: targetCompany.name,
      fromDate: targetCompany.startingFrom,
      toDate: targetCompany.endingAt
    });
    const voucherResXml = await this.client.sendXml(voucherXmlQuery);
    const vouchers = TallyParser.parseVouchers(voucherResXml);

    let syncedVouchersCount = 0;
    if (this.prisma && dbFy && dbCompany) {
      this.emitProgress(92, `Syncing ${vouchers.length} Vouchers into SQLite...`);

      // Build account lookup for double-entry mapping
      const dbAccounts = await this.prisma.account.findMany({
        where: { companyId: dbCompany.id }
      });
      const accountMapByName = new Map();
      for (const a of dbAccounts) {
        accountMapByName.set(a.name.trim().toLowerCase(), a);
      }

      // Build item lookup for line-item inventory linking
      const dbItems = await this.prisma.item.findMany({
        where: { companyId: dbCompany.id }
      });
      const itemMapByName = new Map();
      for (const it of dbItems) {
        itemMapByName.set(it.name.trim().toLowerCase(), it);
      }

      const defaultCash = dbAccounts.find(a => a.name.toLowerCase() === 'cash' || (a.parentGrp || '').toLowerCase().includes('cash')) || dbAccounts[0];
      const defaultBank = dbAccounts.find(a => a.name.toLowerCase().includes('sbi') || (a.parentGrp || '').toLowerCase().includes('bank')) || defaultCash;
      const defaultSales = dbAccounts.find(a => a.name.toUpperCase() === 'SALES' || (a.parentGrp || '').toLowerCase().includes('sales accounts')) || defaultCash;
      const defaultPurch = dbAccounts.find(a => a.name.toLowerCase().includes('purchase') || (a.parentGrp || '').toLowerCase().includes('purchase accounts')) || defaultCash;

      for (const vch of vouchers) {
        try {
          const pName = (vch.partyName || '').trim().toLowerCase();
          const partyAcc = accountMapByName.get(pName);
          const partyCode = partyAcc ? partyAcc.masterCode : null;

          const nar = (vch.narration || vch.reference || '').toUpperCase();
          const isBank = nar.includes('TRANSFER') || nar.includes('UPI') || nar.includes('RTGS') || nar.includes('NEFT') || nar.includes('CHQ') || nar.includes('BANK');
          const opposingBankCash = isBank ? (defaultBank?.masterCode || defaultCash?.masterCode) : (defaultCash?.masterCode);

          let accountCode = null;
          let accountCode2 = null;
          const vType = (vch.type || '').toUpperCase();

          if (vType === 'SALES') {
            accountCode = partyCode || defaultCash?.masterCode;
            accountCode2 = defaultSales?.masterCode;
          } else if (vType === 'RECEIPT') {
            accountCode = opposingBankCash;
            accountCode2 = partyCode || defaultCash?.masterCode;
          } else if (vType === 'PURCHASE') {
            accountCode = defaultPurch?.masterCode;
            accountCode2 = partyCode || defaultCash?.masterCode;
          } else if (vType === 'PAYMENT') {
            accountCode = partyCode || defaultCash?.masterCode;
            accountCode2 = opposingBankCash;
          } else if (vType === 'CONTRA') {
            accountCode = partyCode || defaultBank?.masterCode;
            accountCode2 = defaultCash?.masterCode;
          } else if (vType === 'CREDIT_NOTE') {
            accountCode = defaultSales?.masterCode;
            accountCode2 = partyCode || defaultCash?.masterCode;
          } else if (vType === 'DEBIT_NOTE') {
            accountCode = partyCode || defaultCash?.masterCode;
            accountCode2 = defaultPurch?.masterCode;
          } else {
            accountCode = partyCode || defaultCash?.masterCode;
            accountCode2 = defaultSales?.masterCode;
          }

          const createdVch = await this.prisma.voucher.upsert({
            where: { vchCode: vch.vchCode },
            update: {
              type: vch.type,
              vchNo: vch.vchNo,
              date: vch.date,
              partyName: vch.partyName,
              accountCode,
              accountCode2,
              totalAmt: vch.totalAmt,
              shortNarration: vch.reference || null,
              longNarration: vch.narration || null
            },
            create: {
              vchCode: vch.vchCode,
              financialYearId: dbFy.id,
              type: vch.type,
              vchNo: vch.vchNo,
              date: vch.date,
              partyName: vch.partyName,
              accountCode,
              accountCode2,
              totalAmt: vch.totalAmt,
              shortNarration: vch.reference || null,
              longNarration: vch.narration || null
            }
          });

          // Sync line items if invoice has item details
          if (vch.items && vch.items.length > 0) {
            await this.prisma.voucherItem.deleteMany({
              where: { voucherId: createdVch.id }
            }).catch(() => {});

            for (const item of vch.items) {
              const matchedDbItem = itemMapByName.get((item.itemName || '').trim().toLowerCase());
              const resolvedCode = matchedDbItem ? matchedDbItem.itemCode : (item.itemCode || item.itemName);

              await this.prisma.voucherItem.create({
                data: {
                  voucherId: createdVch.id,
                  itemCode: resolvedCode,
                  qty: item.qty || 1,
                  amount: item.amount || 0,
                  batchNumber: item.batchNumber || 'DEFAULT',
                  financialYearId: dbFy.id
                }
              }).catch(() => {});
            }
          }

          syncedVouchersCount++;
        } catch (err) {
          console.warn(`[TallySync] Error upserting voucher ${vch.vchNo}:`, err.message);
        }
      }
    }

    // 6. Save Masters Cache & full company_data.json in Data folder
    const rootDataDir = path.join(__dirname, '..', 'Data');
    const compDir = path.join(rootDataDir, targetCompany.companyCode);
    if (fs.existsSync(compDir)) {
      fs.writeFileSync(path.join(compDir, 'masters.json'), JSON.stringify({
        accounts: ledgers,
        items: stockItems,
        syncedAt: new Date().toISOString()
      }, null, 2));

      // Also write company_data.json
      if (this.prisma && dbCompany && dbFy) {
        try {
          const exportVouchers = await this.prisma.voucher.findMany({
            where: { financialYearId: dbFy.id },
            include: { items: true }
          });
          const exportAccounts = await this.prisma.account.findMany({
            where: { companyId: dbCompany.id }
          });
          const exportItems = await this.prisma.item.findMany({
            where: { companyId: dbCompany.id }
          });

          const compData = {
            companyCode: dbCompany.companyCode,
            companyName: dbCompany.name,
            software: 'TALLY',
            softwareLabel: 'TALLY PRIME',
            softwareLetter: 'T',
            address: dbCompany.address || 'TallyPrime Export',
            gstin: dbCompany.gstin || '',
            financialYears: [{
              id: dbFy.id,
              folderName: dbFy.folderName,
              startDate: dbFy.startDate,
              endDate: dbFy.endDate,
              voucherCount: exportVouchers.length
            }],
            accounts: exportAccounts,
            items: exportItems,
            vouchers: exportVouchers
          };
          fs.writeFileSync(path.join(compDir, 'company_data.json'), JSON.stringify(compData, null, 2));
        } catch (exportErr) {
          console.warn('[TallySync] Could not write company_data.json:', exportErr.message);
        }
      }
    }

    // 7. Update SyncSettings singleton
    if (this.prisma) {
      await this.prisma.syncSettings.upsert({
        where: { id: 'default' },
        update: {
          targetCompanyCode: targetCompany.companyCode,
          companyName: targetCompany.name,
          lastSyncStatus: 'SUCCESS',
          lastSyncTime: new Date(),
          lastSyncMode: 'TALLY_PRIME',
          lastSyncDurationMs: Date.now() - startTime,
          lastSyncAccounts: syncedAccountsCount,
          lastSyncItems: syncedItemsCount,
          lastSyncVouchers: syncedVouchersCount
        },
        create: {
          id: 'default',
          targetCompanyCode: targetCompany.companyCode,
          companyName: targetCompany.name,
          lastSyncStatus: 'SUCCESS',
          lastSyncTime: new Date(),
          lastSyncMode: 'TALLY_PRIME',
          lastSyncDurationMs: Date.now() - startTime,
          lastSyncAccounts: syncedAccountsCount,
          lastSyncItems: syncedItemsCount,
          lastSyncVouchers: syncedVouchersCount
        }
      }).catch(() => {});
    }

    const durationMs = Date.now() - startTime;
    this.emitProgress(100, `TallyPrime sync completed in ${(durationMs / 1000).toFixed(1)}s!`);

    return {
      success: true,
      company: targetCompany,
      durationMs,
      stats: {
        accounts: syncedAccountsCount,
        items: syncedItemsCount,
        vouchers: syncedVouchersCount
      }
    };
  }
}

module.exports = TallySyncEngine;

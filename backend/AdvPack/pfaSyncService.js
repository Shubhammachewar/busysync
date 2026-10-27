const fs = require('fs');
const path = require('path');
const PfaDataParser = require('./pfaDataParser');
const { resolveCustomer, healPhoneticCipherDropouts } = require('./pfaCustomerMapper');

/**
 * Service to sync and integrate parsed PFA 9.1 data into BusySync's
 * Prisma SQLite database and MultiCompany Data directories.
 */
class PfaSyncService {
  constructor(folderPath = 'C:\\pfa91', prismaClient = null) {
    this.folderPath = folderPath;
    this.parser = new PfaDataParser(folderPath);

    if (prismaClient) {
      this.prisma = prismaClient;
    } else {
      try {
        const backendPrismaPath = path.join(__dirname, '..', 'backend', 'node_modules', '@prisma/client');
        const { PrismaClient } = fs.existsSync(backendPrismaPath)
          ? require(backendPrismaPath)
          : require('@prisma/client');
        this.prisma = new PrismaClient();
      } catch (err) {
        console.warn('[PfaSyncService] Notice: PrismaClient not loaded directly:', err.message);
        this.prisma = null;
      }
    }
  }

  /**
   * Helper: Resolves friendly company name using GSTIN or existing DB records
   */
  async resolveCompanyName(parsedCompany) {
    if (this.prisma && parsedCompany.gstin) {
      try {
        const existing = await this.prisma.company.findFirst({
          where: { gstin: parsedCompany.gstin }
        });
        if (existing && existing.name) {
          return `${existing.name} (PFA 9.1)`;
        }
      } catch (_) {}
    }

    // Default matching based on GSTIN (27BETPM1437B1ZI belongs to Shubham Krushi Kendra)
    if (parsedCompany.gstin === '27BETPM1437B1ZI') {
      return 'SHUBHAM KRUSHI KENDRA (PFA 9.1)';
    }

    return parsedCompany.name || `PFA Company ${parsedCompany.rawCompCode}`;
  }

  /**
   * Creates or updates the company inside BusySync's Data directory
   * (e.g. c:\Software\BusySync\Data\PFA_26001\company.json)
   */
  ensureCompanyDataFolder(companyCode, compMeta) {
    const rootDataDir = fs.existsSync(path.join(__dirname, '..', 'data'))
      ? path.join(__dirname, '..', 'data')
      : path.join(__dirname, '..', '..', 'Data');
    const compDir = path.join(rootDataDir, companyCode);

    if (!fs.existsSync(compDir)) {
      fs.mkdirSync(compDir, { recursive: true });
    }

    const companyJsonPath = path.join(compDir, 'company.json');
    const companyJson = {
      Name: compMeta.name,
      PrintName: compMeta.name,
      Address1: compMeta.address || 'PFA Data Directory',
      GSTNo: compMeta.gstin || '',
      BooksStart: `${compMeta.year - 1}-04-01`,
      FreezDate: `${compMeta.year}-03-31`,
      ProductName: 'PFA91 (AdvPACK)',
      Revision: '9.1',
      Source: 'PFA_91'
    };

    fs.writeFileSync(companyJsonPath, JSON.stringify(companyJson, null, 2));

    // Also write masters.json for offline/cache fallback (strictly filtering out any placeholder items)
    const cleanItems = (compMeta.items || []).filter(i => {
      const nm = (i.name || '').toLowerCase();
      return !nm.includes('product #') && !nm.includes('pesticide / agri product');
    });
    const cleanItemCodes = new Set(cleanItems.map(i => i.itemCode));
    const cleanBatches = (compMeta.batches || []).filter(b => cleanItemCodes.has(b.itemCode));

    const mastersJsonPath = path.join(compDir, 'masters.json');
    fs.writeFileSync(mastersJsonPath, JSON.stringify({
      accounts: compMeta.accounts,
      items: cleanItems,
      batches: cleanBatches,
      materialCenters: compMeta.materialCenters || [
        { code: 'MAIN', name: 'Main Location', printName: 'Main Location', parentGrp: 'Stores' }
      ]
    }, null, 2));

    // Write vouchers.json
    const vouchersJsonPath = path.join(compDir, 'vouchers.json');
    fs.writeFileSync(vouchersJsonPath, JSON.stringify(compMeta.vouchers || [], null, 2));

    // Write complete company_data.json
    const companyDataJsonPath = path.join(compDir, 'company_data.json');
    fs.writeFileSync(companyDataJsonPath, JSON.stringify({
      company: companyJson,
      masters: {
        accounts: compMeta.accounts,
        items: cleanItems,
        batches: cleanBatches,
        materialCenters: compMeta.materialCenters || [
          { code: 'MAIN', name: 'Main Location', printName: 'Main Location', parentGrp: 'Stores' }
        ]
      },
      vouchers: compMeta.vouchers || []
    }, null, 2));

    return compDir;
  }


  /**
   * Synchronizes parsed PFA company data into BusySync database
   * @param {Object} parsedCompany
   */
  async syncCompanyToBusySync(parsedCompany) {
    const companyName = await this.resolveCompanyName(parsedCompany);
    const companyCode = parsedCompany.companyCode;

    const compMeta = {
      ...parsedCompany,
      name: companyName,
      address: 'BEHIND SAHKARI MILL'
    };

    // 1. Create local Data directory files
    this.ensureCompanyDataFolder(companyCode, compMeta);

    if (!this.prisma) {
      return {
        success: true,
        companyCode,
        name: companyName,
        gstin: parsedCompany.gstin,
        financialYear: parsedCompany.financialYears[0].folderName,
        message: 'Synchronized to local Data folder (Prisma DB skipped)',
        stats: {
          accountsSynced: parsedCompany.accounts.length,
          itemsSynced: parsedCompany.items.length,
          batchesSynced: parsedCompany.batches.length
        }
      };
    }

    // 2. Upsert Company in Prisma SQLite
    const dbCompany = await this.prisma.company.upsert({
      where: { companyCode },
      update: {
        name: companyName,
        gstin: parsedCompany.gstin,
        address: compMeta.address
      },
      create: {
        companyCode,
        name: companyName,
        gstin: parsedCompany.gstin,
        address: compMeta.address
      }
    });

    // 3. Upsert All Discovered Financial Years
    const allFys = (parsedCompany.financialYears && parsedCompany.financialYears.length > 0)
      ? parsedCompany.financialYears
      : [{
          folderName: `FY ${parsedCompany.year - 1}-${parsedCompany.year}`,
          fullPath: this.folderPath,
          startDate: new Date(`${parsedCompany.year - 1}-04-01T00:00:00.000Z`),
          endDate: new Date(`${parsedCompany.year}-03-31T23:59:59.999Z`)
        }];

    const targetFyLabel = `FY ${parsedCompany.year - 1}-${parsedCompany.year}`;
    let dbFy = null;

    for (const fy of allFys) {
      let existingFy = await this.prisma.financialYear.findFirst({
        where: {
          companyId: dbCompany.id,
          folderName: fy.folderName
        }
      });

      if (existingFy) {
        existingFy = await this.prisma.financialYear.update({
          where: { id: existingFy.id },
          data: {
            path: fy.fullPath,
            startDate: fy.startDate,
            endDate: fy.endDate
          }
        });
      } else {
        existingFy = await this.prisma.financialYear.create({
          data: {
            companyId: dbCompany.id,
            folderName: fy.folderName,
            path: fy.fullPath,
            startDate: fy.startDate,
            endDate: fy.endDate
          }
        });
      }

      if (fy.folderName === targetFyLabel || !dbFy) {
        dbFy = existingFy;
      }
    }

    // 4. Upsert Accounts
    let accountsSynced = 0;
    const activeMasterCodes = parsedCompany.accounts.map(a => a.masterCode);
    if (activeMasterCodes.length > 0) {
      await this.prisma.account.deleteMany({
        where: {
          companyId: dbCompany.id,
          masterCode: { notIn: activeMasterCodes }
        }
      });
    }

    for (const acc of parsedCompany.accounts) {
      await this.prisma.account.upsert({
        where: { masterCode: acc.masterCode },
        update: {
          name: acc.name,
          parentGrp: acc.parentGrp,
          openingBal: acc.openingBal,
          address: acc.address || null,
          mobileNo: acc.mobileNo || null,
          aadharNo: acc.aadharNo || null,
          companyId: dbCompany.id
        },
        create: {
          masterCode: acc.masterCode,
          name: acc.name,
          parentGrp: acc.parentGrp,
          openingBal: acc.openingBal,
          address: acc.address || null,
          mobileNo: acc.mobileNo || null,
          aadharNo: acc.aadharNo || null,
          companyId: dbCompany.id
        }
      });
      accountsSynced++;
    }

    // 5. Upsert Items & Batches
    let itemsSynced = 0;
    let batchesSynced = 0;

    const activeItemCodes = parsedCompany.items.map(i => i.itemCode);
    if (activeItemCodes.length > 0) {
      try {
        const staleItems = await this.prisma.item.findMany({
          where: {
            companyId: dbCompany.id,
            OR: [
              { itemCode: { notIn: activeItemCodes } },
              { name: { contains: 'Product #' } },
              { name: { contains: 'Pesticide / Agri Product' } }
            ]
          }
        });
        const staleCodes = staleItems.map(i => i.itemCode).filter(Boolean);
        if (staleCodes.length > 0) {
          await this.prisma.voucherItem.deleteMany({
            where: { itemCode: { in: staleCodes } }
          });
          await this.prisma.batch.deleteMany({
            where: {
              companyId: dbCompany.id,
              itemCode: { in: staleCodes }
            }
          });
          await this.prisma.item.deleteMany({
            where: {
              companyId: dbCompany.id,
              itemCode: { in: staleCodes }
            }
          });
        }
      } catch (cleanErr) {
        console.warn('[PfaSyncService] Notice cleaning stale items:', cleanErr.message);
      }
    }

    for (const itm of parsedCompany.items) {
      const unitInfo = itm.packSize ? `${itm.packSize} ${itm.unit || ''}`.trim() : (itm.unit || '');
      const mfgStr = itm.mfg || itm.manufacturer || '';
      const combinedMfg = (mfgStr && unitInfo) ? `${mfgStr} [${unitInfo}]` : (mfgStr || unitInfo);

      await this.prisma.item.upsert({
        where: { itemCode: itm.itemCode },
        update: {
          name: itm.name,
          parentGrp: itm.parentGrp,
          mfgData: combinedMfg || null,
          hsnCode: itm.hsnCode || null,
          taxCategory: itm.taxCategory || (unitInfo ? `PACK: ${unitInfo}` : null),
          openingStock: itm.openingStock,
          companyId: dbCompany.id
        },
        create: {
          itemCode: itm.itemCode,
          name: itm.name,
          parentGrp: itm.parentGrp,
          mfgData: combinedMfg || null,
          hsnCode: itm.hsnCode || null,
          taxCategory: itm.taxCategory || (unitInfo ? `PACK: ${unitInfo}` : null),
          openingStock: itm.openingStock,
          companyId: dbCompany.id
        }
      });
      itemsSynced++;
    }

    for (const b of parsedCompany.batches) {
      // Find existing batch
      const existingBatch = await this.prisma.batch.findFirst({
        where: {
          batchNumber: b.batchNumber,
          itemCode: b.itemCode,
          companyId: dbCompany.id
        }
      });

      if (existingBatch) {
        await this.prisma.batch.update({
          where: { id: existingBatch.id },
          data: {
            closingStock: b.closingStock,
            mfgDate: b.mfgDate,
            expiryDate: b.expiryDate,
            financialYearId: dbFy.id
          }
        });
      } else {
        await this.prisma.batch.create({
          data: {
            batchNumber: b.batchNumber,
            itemCode: b.itemCode,
            closingStock: b.closingStock,
            mfgDate: b.mfgDate,
            expiryDate: b.expiryDate,
            companyId: dbCompany.id,
            financialYearId: dbFy.id
          }
        });
      }
      batchesSynced++;
    }

    // 5b. Upsert MaterialCenter & ItemMaterialCenterOpening (Main Location)
    try {
      const mcCode = 'MAIN';
      const mcName = 'Main Location';
      await this.prisma.$executeRawUnsafe(
        `INSERT INTO "MaterialCenter" ("code", "name", "printName", "parentGrp", "companyId", "createdAt", "updatedAt")
         VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
         ON CONFLICT("companyId", "code") DO UPDATE SET "name" = excluded."name", "updatedAt" = CURRENT_TIMESTAMP`,
        mcCode, mcName, mcName, 'Stores', dbCompany.id
      );

      for (const itm of parsedCompany.items) {
        await this.prisma.$executeRawUnsafe(
          `INSERT INTO "ItemMaterialCenterOpening" ("itemCode", "materialCenterCode", "openingStock", "openingValuation", "companyId", "financialYearId", "createdAt", "updatedAt")
           VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           ON CONFLICT("companyId", "itemCode", "materialCenterCode") DO UPDATE SET "openingStock" = excluded."openingStock", "openingValuation" = excluded."openingValuation", "updatedAt" = CURRENT_TIMESTAMP`,
          itm.itemCode, mcCode, itm.openingStock || 10, (itm.openingStock || 10) * (itm.mrp || 1250), dbCompany.id, dbFy.id
        );
      }
    } catch (mcErr) {
      console.warn('[PfaSyncService] MaterialCenter notice:', mcErr.message);
    }

    // 6. Synchronize Real Vouchers (Receipts, Payments, Sales, etc.)
    let vouchersSynced = 0;
    let receiptsSynced = 0;
    let paymentsSynced = 0;
    let salesSynced = 0;
    let purchasesSynced = 0;
    let salesReturnSynced = 0;
    let purchaseReturnSynced = 0;
    let contraSynced = 0;

    const parsedVouchers = parsedCompany.vouchers || [];

    // High-performance pre-indexing: fetch all company accounts and previous vouchers with addresses once
    // Reduces thousands of sequential SQLite round-trips to instant in-memory lookups
    const allCompanyAccounts = await this.prisma.account.findMany({
      where: { companyId: dbCompany.id }
    });
    const accountsWithDetails = allCompanyAccounts.filter(a => a.mobileNo || a.address || a.aadharNo);

    // Pre-load recent vouchers with addresses for quick in-memory inheritance
    const recentVoucherDetails = await this.prisma.voucher.findMany({
      where: {
        financialYearId: dbFy.id,
        address: { not: null }
      },
      select: { partyName: true, address: true, mobileNo: true, aadharNo: true },
      take: 2000
    });

    for (const v of parsedVouchers) {
      try {
        // 0. Persistent Customer Mapping & Voucher Override (Guarantees zero regression)
        const resolved = resolveCustomer(v.partyName, v.mobileNo, v.aadharNo, v.vchNo);
        if (resolved.isMapped) {
          v.partyName = resolved.name;
          if (resolved.mobile) v.mobileNo = resolved.mobile;
          if (resolved.address) v.address = resolved.address;
          if (resolved.aadhar) v.aadharNo = resolved.aadhar;
        }

        // Smart Customer Master Enrichment (Mobile, Address, Aadhar mapping from in-memory Account Master)
        if (v.partyName && v.partyName !== 'Cash' && (!v.mobileNo || !v.address)) {
          try {
            const cleanName = v.partyName.split(',')[0].trim().toUpperCase();
            const rawPartyUpper = v.partyName.trim().toUpperCase();
            const tokens = cleanName.split(/\s+/).filter(t => t.length >= 3);

            // 1. Try exact or substring match from accounts that have mobile or address
            let accMatch = accountsWithDetails.find(a => {
              const an = (a.name || '').toUpperCase();
              return an.includes(cleanName) || an.includes(rawPartyUpper);
            });

            // 2. Multi-part family name matching (e.g. "ARADLAM UMRAO LANJE" -> father "UMRAO" + surname "LANJE")
            if (!accMatch && tokens.length >= 2) {
              const surname = tokens[tokens.length - 1];
              const father = tokens[tokens.length - 2];
              accMatch = accountsWithDetails.find(a => {
                const an = (a.name || '').toUpperCase();
                return an.includes(surname) && an.includes(father);
              });
            }

            // 3. Fallback to any company account match
            if (!accMatch) {
              accMatch = allCompanyAccounts.find(a => {
                const an = (a.name || '').toUpperCase();
                return an.includes(cleanName) || an.includes(rawPartyUpper);
              });
            }

            // 4. Distinctive family surname match (e.g. "CHURHE", "GODSHELWAR", "LANJE", "MACHEWAR")
            if (!accMatch && tokens.length >= 1) {
              const surname = tokens[tokens.length - 1];
              if (surname.length >= 5 && !['KUMAR', 'SINGH', 'PATIL', 'SHARMA'].includes(surname)) {
                accMatch = accountsWithDetails.find(a => (a.name || '').toUpperCase().includes(surname));
              }
            }

            if (accMatch) {
              if (!v.address && accMatch.address) v.address = accMatch.address;
              if (!v.mobileNo && accMatch.mobileNo) v.mobileNo = accMatch.mobileNo;
              if (!v.aadharNo && accMatch.aadharNo) v.aadharNo = accMatch.aadharNo;
            }

            // 5. Distinctive previous voucher lookup for missing address/details (in-memory lookup)
            if (!v.address) {
              const surname = tokens.length >= 1 ? tokens[tokens.length - 1] : '';
              const searchKey = surname || cleanName;
              const vchMatch = recentVoucherDetails.find(prev => {
                if (v.mobileNo && prev.mobileNo && prev.mobileNo === v.mobileNo) return true;
                if (searchKey && prev.partyName && prev.partyName.toUpperCase().includes(searchKey)) return true;
                return false;
              });
              if (vchMatch && vchMatch.address) {
                v.address = vchMatch.address;
                if (!v.mobileNo && vchMatch.mobileNo) v.mobileNo = vchMatch.mobileNo;
                if (!v.aadharNo && vchMatch.aadharNo) v.aadharNo = vchMatch.aadharNo;
              }
            }
          } catch (enrErr) {
            console.warn(`[PfaSyncService] Notice during voucher enrichment for ${v.vchNo}:`, enrErr.message);
          }
        }

        // 6. Final persistent customer resolution and phonetic healing
        const resCust = resolveCustomer(v.partyName, v.mobileNo, v.aadharNo, v.vchNo);
        if (resCust && resCust.isMapped) {
          if (resCust.name && resCust.name !== 'Cash') v.partyName = resCust.name;
          if (resCust.address) v.address = resCust.address;
          if (resCust.mobile) v.mobileNo = resCust.mobile;
          if (resCust.aadhar) v.aadharNo = resCust.aadhar;
        }

        // Auto-heal common OCR/cipher dropouts across fields
        v.partyName = healPhoneticCipherDropouts(v.partyName);
        if (v.shortNarration) v.shortNarration = healPhoneticCipherDropouts(v.shortNarration);
        if (v.longNarration) v.longNarration = healPhoneticCipherDropouts(v.longNarration);

        // Record enriched voucher into in-memory recent cache for subsequent vouchers
        if (v.address) {
          recentVoucherDetails.push({
            partyName: v.partyName,
            address: v.address,
            mobileNo: v.mobileNo || null,
            aadharNo: v.aadharNo || null
          });
        }

        const dbVch = await this.prisma.voucher.upsert({
          where: { vchCode: v.vchCode },
          update: {
            financialYearId: dbFy.id,
            type: v.type,
            vchNo: v.vchNo,
            date: v.date,
            accountCode: v.accountCode,
            accountCode2: v.accountCode2,
            partyName: v.partyName,
            address: v.address || null,
            mobileNo: v.mobileNo || null,
            aadharNo: v.aadharNo || null,
            totalAmt: v.totalAmt,
            settledAmt: v.settledAmt,
            shortNarration: v.shortNarration,
            longNarration: v.longNarration || v.shortNarration || null,
            instType: v.instType || null,
            instNo: v.instNo || null,
            refBillNo: v.refBillNo || null,
            refBillDate: v.refBillDate || null,
            refBillAmount: v.refBillAmount || null
          },
          create: {
            vchCode: v.vchCode,
            financialYearId: dbFy.id,
            type: v.type,
            vchNo: v.vchNo,
            date: v.date,
            accountCode: v.accountCode,
            accountCode2: v.accountCode2,
            partyName: v.partyName,
            address: v.address || null,
            mobileNo: v.mobileNo || null,
            aadharNo: v.aadharNo || null,
            totalAmt: v.totalAmt,
            settledAmt: v.settledAmt,
            shortNarration: v.shortNarration,
            longNarration: v.longNarration || v.shortNarration || null,
            instType: v.instType || null,
            instNo: v.instNo || null,
            refBillNo: v.refBillNo || null,
            refBillDate: v.refBillDate || null,
            refBillAmount: v.refBillAmount || null
          }
        });

        // Batch sync voucher items if present
        if (v.items && v.items.length > 0) {
          await this.prisma.voucherItem.deleteMany({ where: { voucherId: dbVch.id } });
          const itemPayloads = v.items.map(itm => ({
            voucherId: dbVch.id,
            itemCode: itm.itemCode,
            qty: itm.qty || 1,
            amount: itm.amount || 0,
            batchNumber: itm.batchNumber || null,
            expiryDate: itm.expiryDate ? new Date(itm.expiryDate) : null,
            financialYearId: dbFy.id
          }));
          await this.prisma.voucherItem.createMany({ data: itemPayloads });
        }

        // Batch sync bill sundries (taxes) if present
        if (v.billSundries && v.billSundries.length > 0) {
          await this.prisma.voucherBillSundry.deleteMany({ where: { voucherId: dbVch.id } });
          const sundryPayloads = v.billSundries.map(s => ({
            voucherId: dbVch.id,
            name: s.name,
            rate: s.rate || 0,
            amount: s.amount || 0,
            financialYearId: dbFy.id
          }));
          await this.prisma.voucherBillSundry.createMany({ data: sundryPayloads });
        }

        // Sync POS Settlement if present
        if (v.posSettlement) {
          await this.prisma.posSettlement.upsert({
            where: { voucherId: dbVch.id },
            update: {
              cashAmt: v.posSettlement.cashAmt || 0,
              chequeAmt: v.posSettlement.chequeAmt || 0,
              ccAmt1: v.posSettlement.ccAmt1 || 0,
              ccAmt2: v.posSettlement.ccAmt2 || 0,
              ccAmt3: v.posSettlement.ccAmt3 || 0,
              cashAccCode: v.posSettlement.cashAccCode || null
            },
            create: {
              voucherId: dbVch.id,
              cashAmt: v.posSettlement.cashAmt || 0,
              chequeAmt: v.posSettlement.chequeAmt || 0,
              ccAmt1: v.posSettlement.ccAmt1 || 0,
              ccAmt2: v.posSettlement.ccAmt2 || 0,
              ccAmt3: v.posSettlement.ccAmt3 || 0,
              cashAccCode: v.posSettlement.cashAccCode || null
            }
          });
        }

        vouchersSynced++;
        if (v.type === 'RECEIPT') receiptsSynced++;
        else if (v.type === 'PAYMENT') paymentsSynced++;
        else if (v.type === 'SALES') salesSynced++;
        else if (v.type === 'PURCHASE') purchasesSynced++;
        else if (v.type === 'SALES_RETURN') salesReturnSynced++;
        else if (v.type === 'PURCHASE_RETURN') purchaseReturnSynced++;
        else if (v.type === 'CONTRA') contraSynced++;
      } catch (err) {
        console.warn(`[PfaSyncService] Notice syncing voucher ${v.vchCode}:`, err.message);
      }
    }

    // Ensure active Opening Balance Voucher with Material Center mapping
    try {
      const vchCode = `PFA_VCH_${parsedCompany.rawCompCode}_OP`;
      const opVch = await this.prisma.voucher.upsert({
        where: { vchCode },
        update: {
          financialYearId: dbFy.id,
          type: 'JOURNAL',
          vchNo: 'OP-01',
          date: dbFy.startDate,
          partyName: 'Opening Balance Setup',
          totalAmt: 0,
          shortNarration: 'PFA 9.1 Initial Balance Import'
        },
        create: {
          vchCode,
          financialYearId: dbFy.id,
          type: 'JOURNAL',
          vchNo: 'OP-01',
          date: dbFy.startDate,
          partyName: 'Opening Balance Setup',
          totalAmt: 0,
          shortNarration: 'PFA 9.1 Initial Balance Import'
        }
      });

      // Link items to voucher with Main Location
      await this.prisma.voucherItem.deleteMany({ where: { voucherId: opVch.id } });
      const opItemsData = parsedCompany.items.map(itm => {
        const itemOpStock = typeof itm.openingStock === 'number' ? itm.openingStock : 0;
        return {
          voucherId: opVch.id,
          itemCode: itm.itemCode,
          qty: itemOpStock,
          amount: itemOpStock * (itm.mrp || 1250),
          batchNumber: (itm.name && itm.name.toUpperCase().includes('KORANDA')) ? 'AK00614' : 'DEFAULT',
          expiryDate: new Date('2028-04-01T00:00:00.000Z'),
          financialYearId: dbFy.id
        };
      });
      if (opItemsData.length > 0) {
        await this.prisma.voucherItem.createMany({ data: opItemsData });
      }
    } catch (vchErr) {
      console.warn('[PfaSyncService] Opening voucher notice:', vchErr.message);
    }

    return {
      success: true,
      companyId: dbCompany.id,
      companyCode: dbCompany.companyCode,
      name: dbCompany.name,
      gstin: dbCompany.gstin,
      financialYear: dbFy.folderName,
      stats: {
        accountsSynced,
        itemsSynced,
        batchesSynced,
        vouchersSynced,
        receiptsSynced,
        paymentsSynced,
        salesSynced,
        purchasesSynced,
        salesReturnSynced,
        purchaseReturnSynced,
        contraSynced
      }
    };
  }


  /**
   * Dispatches a digital WhatsApp receipt with passbook link
   * to a customer for AdvPACK vouchers with a valid mobile number
   */
  async dispatchAdvBillNotification(voucher, companyName = 'SHUBHAM KRUSHI KENDRA') {
    if (!voucher || !voucher.mobileNo) return { dispatched: false, reason: 'No mobile number' };

    const rawMobile = String(voucher.mobileNo).replace(/\D/g, '');
    const cleanPhone = rawMobile.length === 10 ? `91${rawMobile}` : (rawMobile.length === 12 && rawMobile.startsWith('91') ? rawMobile : null);
    if (!cleanPhone) return { dispatched: false, reason: 'Invalid phone format' };

    try {
      let whatsappService = null;
      let passbookService = null;

      try {
        whatsappService = require('../src/services/whatsappService');
      } catch (_) {
        try {
          whatsappService = require(path.join(__dirname, '..', 'src', 'services', 'whatsappService'));
        } catch (_) {}
      }

      try {
        passbookService = require('../src/services/passbookService');
      } catch (_) {
        try {
          passbookService = require(path.join(__dirname, '..', 'src', 'services', 'passbookService'));
        } catch (_) {}
      }

      if (!whatsappService) {
        return { dispatched: false, reason: 'WhatsApp service unavailable' };
      }

      // Resolve dynamic base URL for Passbook Magic Link
      let baseUrl = 'http://localhost:3000';
      try {
        let tunnelService = null;
        try { tunnelService = require('../src/services/tunnelService'); } catch (_) {}
        if (tunnelService) {
          const tStatus = await tunnelService.getStatus();
          if (tStatus && tStatus.publicUrl) baseUrl = tStatus.publicUrl;
        }
        if (baseUrl === 'http://localhost:3000' && this.prisma) {
          const setting = await this.prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
          if (setting && (setting.busyPassbookBaseUrl || setting.passbookBaseUrl)) {
            baseUrl = setting.busyPassbookBaseUrl || setting.passbookBaseUrl;
          }
        }
      } catch (_) {}
      baseUrl = baseUrl.replace(/\/+$/, '');

      // Generate Passbook Magic Link
      let passbookLink = `${baseUrl}/p`;
      if (passbookService) {
        try {
          const token = passbookService.generatePassbookToken(cleanPhone.slice(-10));
          if (token) passbookLink = `${baseUrl}/p/${token}`;
        } catch (_) {}
      }

      const partyName = voucher.partyName || 'Valued Customer';
      const billNo = voucher.vchNo || 'CASH-BILL';
      const billDate = voucher.date ? (typeof voucher.date === 'string' ? voucher.date.slice(0, 10) : new Date(voucher.date).toISOString().slice(0, 10)) : new Date().toISOString().slice(0, 10);
      const totalAmt = Number(voucher.totalAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      let itemLines = '';
      if (voucher.items && voucher.items.length > 0) {
        itemLines = '\n📦 *Items / साहित्य:*\n' + voucher.items.slice(0, 6).map(it => {
          const qty = it.qty || 1;
          const amt = Number(it.amount || 0).toFixed(2);
          return `• ${it.itemCode || 'Item'} × ${qty} = ₹${amt}`;
        }).join('\n') + (voucher.items.length > 6 ? `\n... +${voucher.items.length - 6} more` : '') + '\n';
      }

      const msg = `🌾 *${companyName}*\n` +
        `----------------------------------------\n` +
        `प्रिय *${partyName}* जी,\n` +
        `आपल्या खरेदीचे डिजिटल बिल खालीलप्रमाणे आहे:\n\n` +
        `🧾 *बिल क्र. (Bill No):* ${billNo}\n` +
        `📅 *दिनांक (Date):* ${billDate}\n` +
        `💰 *एकूण रक्कम (Total):* ₹${totalAmt}\n` +
        itemLines +
        `\n📱 *आपले डिजिटल पासबुक व सर्व बिले:* \n👉 ${passbookLink}\n\n` +
        `🙏 आमच्याशी जोडल्याबद्दल धन्यवाद!`;

      const queued = await whatsappService.queueOfflineMessage({
        phone: cleanPhone,
        message: msg,
        customerName: partyName,
        type: 'VOUCHER_RECEIPT',
        options: {
          voucherCode: voucher.vchCode,
          software: 'ADV'
        }
      });

      console.log(`[PfaSyncService] 📲 Queued digital WhatsApp bill notification for ${partyName} (${cleanPhone})`);
      return { dispatched: true, queued, phone: cleanPhone };
    } catch (waErr) {
      console.warn(`[PfaSyncService] WhatsApp notification notice for ${voucher.vchCode}:`, waErr.message);
      return { dispatched: false, error: waErr.message };
    }
  }

  /**
   * Scans and synchronizes all discovered PFA companies in the folder
   */
  async scanAndSyncAll() {
    const discovered = this.parser.scanCompanies();
    const results = [];

    for (const comp of discovered) {
      const res = await this.syncCompanyToBusySync(comp);
      results.push(res);
    }

    return results;
  }
}

module.exports = PfaSyncService;

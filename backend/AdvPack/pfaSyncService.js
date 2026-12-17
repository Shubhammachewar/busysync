const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const PfaDataParser = require('./pfaDataParser');
const { resolveCustomer, healPhoneticCipherDropouts } = require('./pfaCustomerMapper');
const { getSharedPrisma } = require('../src/utils/prismaClient');
const { bulkUpsert, bulkInsert, chunkArray, toSqlDateMs } = require('../src/utils/sqliteBulkHelper');
const { getDefaultPfaFolder } = require('../src/config/appConfig');
const {
  isGenericCompanyName,
  dedupePfaSuffix,
  getCustomCompanyName,
  resolvePreservedCompanyName
} = require('../src/utils/companyNameResolver');

/**
 * Service to sync and integrate parsed PFA 9.1 data into BusySync's
 * Prisma SQLite database and MultiCompany Data directories.
 */
class PfaSyncService {
  constructor(folderPath = null, prismaClient = null) {
    this.folderPath = folderPath || getDefaultPfaFolder();
    this.parser = new PfaDataParser(this.folderPath);

    if (prismaClient) {
      this.prisma = prismaClient;
    } else {
      try {
        this.prisma = getSharedPrisma();
      } catch (err) {
        console.warn('[PfaSyncService] Notice: PrismaClient not loaded directly:', err.message);
        this.prisma = null;
      }
    }
  }

  /**
   * Helper: Resolves company name while preserving user-customized or existing
   * company names across restarts/syncs without appending duplicate "(PFA 9.1)" suffixes.
   */
  async resolveCompanyName(parsedCompany, existingByCode = null) {
    const companyCode = String(parsedCompany?.companyCode || '').trim().toUpperCase();
    const customName = getCustomCompanyName(companyCode);
    if (customName) {
      return customName;
    }

    let currentRecord = existingByCode;
    if (!currentRecord && typeof this.prisma?.company?.findUnique === 'function' && companyCode) {
      try {
        currentRecord = await this.prisma.company.findUnique({
          where: { companyCode },
          select: { name: true, gstin: true, address: true }
        });
      } catch (_) {}
    }

    // Never overwrite an already-customized (non-generic) company name
    if (currentRecord?.name && !isGenericCompanyName(currentRecord.name)) {
      return dedupePfaSuffix(currentRecord.name);
    }

    const fallbackDiscovered = parsedCompany.name || `PFA Company ${parsedCompany.rawCompCode}`;

    // Only adopt a sister company's friendly name by GSTIN when this company
    // has never been given a custom name yet (and exclude self / DEMO_CORP)
    if (typeof this.prisma?.company?.findFirst === 'function' && parsedCompany.gstin && isGenericCompanyName(currentRecord?.name)) {
      try {
        const sister = await this.prisma.company.findFirst({
          where: {
            gstin: parsedCompany.gstin,
            companyCode: { notIn: [companyCode, 'DEMO_CORP'] }
          },
          select: { name: true }
        });
        if (sister?.name && !isGenericCompanyName(sister.name)) {
          const baseName = sister.name.replace(/(?:\s*\(PFA\s*9\.1\))+$/gi, '').trim();
          return dedupePfaSuffix(`${baseName} (PFA 9.1)`);
        }
      } catch (_) {}
    }

    return resolvePreservedCompanyName({
      companyCode,
      existingName: currentRecord?.name || null,
      discoveredName: fallbackDiscovered,
      isPfa: true
    });
  }

  /**
   * Creates or updates the company inside BusySync's Data directory asynchronously
   * (e.g. c:\Software\BusySync\Data\PFA_26001\company.json)
   */
  async ensureCompanyDataFolder(companyCode, compMeta) {
    const rootDataDir = fs.existsSync(path.join(__dirname, '..', 'data'))
      ? path.join(__dirname, '..', 'data')
      : path.join(__dirname, '..', '..', 'Data');
    const compDir = path.join(rootDataDir, companyCode);

    await fs.promises.mkdir(compDir, { recursive: true });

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

    const cleanItems = (compMeta.items || []).filter(i => {
      const nm = (i.name || '').toLowerCase();
      return !nm.includes('product #') && !nm.includes('pesticide / agri product');
    });
    const cleanItemCodes = new Set(cleanItems.map(i => i.itemCode));
    const cleanBatches = (compMeta.batches || []).filter(b => cleanItemCodes.has(b.itemCode));
    const materialCenters = compMeta.materialCenters || [
      { code: 'MAIN', name: 'Main Location', printName: 'Main Location', parentGrp: 'Stores' }
    ];
    const mastersObj = {
      accounts: compMeta.accounts,
      items: cleanItems,
      batches: cleanBatches,
      materialCenters
    };
    const vouchersArr = compMeta.vouchers || [];

    await Promise.all([
      fs.promises.writeFile(companyJsonPath, JSON.stringify(companyJson, null, 2)),
      fs.promises.writeFile(path.join(compDir, 'masters.json'), JSON.stringify(mastersObj)),
      fs.promises.writeFile(path.join(compDir, 'vouchers.json'), JSON.stringify(vouchersArr)),
      fs.promises.writeFile(path.join(compDir, 'company_data.json'), JSON.stringify({
        company: companyJson,
        masters: mastersObj,
        vouchers: vouchersArr
      }))
    ]);

    return compDir;
  }


  /**
   * Synchronizes parsed PFA company data into BusySync database
   * @param {Object} parsedCompany
   */
  async syncCompanyToBusySync(parsedCompany) {
    const companyCode = String(parsedCompany.companyCode || '').trim().toUpperCase();
    const existingComp = typeof this.prisma?.company?.findUnique === 'function'
      ? await this.prisma.company.findUnique({
          where: { companyCode },
          select: { name: true, address: true, gstin: true }
        }).catch(() => null)
      : null;

    const resolvedCompName = await this.resolveCompanyName(parsedCompany, existingComp);
    const preservedAddress = (parsedCompany.address && parsedCompany.address.trim())
      || (existingComp?.address && !/^PFA(?:\s*9\.1)?\s+Data\s+Directory$/i.test(existingComp.address) ? existingComp.address : '')
      || '';
    const resolvedGstin = parsedCompany.gstin || existingComp?.gstin || null;

    const compMeta = {
      ...parsedCompany,
      name: resolvedCompName,
      address: preservedAddress,
      gstin: resolvedGstin
    };

    // 1. Create local Data directory files asynchronously (with clean, non-duplicated name)
    await this.ensureCompanyDataFolder(companyCode, compMeta);

    if (!this.prisma) {
      return {
        success: true,
        companyCode,
        name: resolvedCompName,
        gstin: resolvedGstin,
        financialYear: parsedCompany.financialYears[0].folderName,
        message: 'Synchronized to local Data folder (Prisma DB skipped)',
        stats: {
          accountsSynced: parsedCompany.accounts.length,
          itemsSynced: parsedCompany.items.length,
          batchesSynced: parsedCompany.batches.length
        }
      };
    }

    // 2. Upsert Company in Prisma SQLite without clobbering custom names or addresses
    const dbCompany = await this.prisma.company.upsert({
      where: { companyCode },
      update: {
        name: resolvedCompName,
        ...(resolvedGstin ? { gstin: resolvedGstin } : {}),
        ...(preservedAddress ? { address: preservedAddress } : {})
      },
      create: {
        companyCode,
        name: resolvedCompName,
        gstin: resolvedGstin,
        address: preservedAddress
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

    const targetFyLabel = allFys[0]?.folderName || `FY ${parsedCompany.year - 1}-${parsedCompany.year}`;
    let dbFy = null;

    for (const fy of allFys) {
      let existingFy = await this.prisma.financialYear.findFirst({
        where: {
          companyId: dbCompany.id,
          folderName: fy.folderName
        }
      });
      if (!existingFy && allFys.length === 1) {
        existingFy = await this.prisma.financialYear.findFirst({
          where: { companyId: dbCompany.id }
        });
      }

      if (existingFy) {
        existingFy = await this.prisma.financialYear.update({
          where: { id: existingFy.id },
          data: {
            folderName: fy.folderName,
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

    const nowMs = Date.now();

    // 4. Bulk Upsert Accounts
    let accountsSynced = 0;
    const activeMasterSet = new Set(parsedCompany.accounts.map(a => a.masterCode));
    const existingAccMap = new Map();
    if (activeMasterSet.size > 0) {
      const existingAccs = await this.prisma.account.findMany({
        where: { companyId: dbCompany.id },
        select: { masterCode: true, mobileNo: true, aadharNo: true, address: true }
      });
      for (const ex of existingAccs) {
        existingAccMap.set(ex.masterCode, ex);
      }
      const staleAccCodes = existingAccs.map(a => a.masterCode).filter(c => !activeMasterSet.has(c));
      for (const codeChunk of chunkArray(staleAccCodes, 400)) {
        await this.prisma.account.deleteMany({ where: { companyId: dbCompany.id, masterCode: { in: codeChunk } } });
      }
    }

    if (parsedCompany.accounts.length > 0) {
      const accRows = parsedCompany.accounts.map(acc => {
        const prev = existingAccMap.get(acc.masterCode);
        return {
          masterCode: acc.masterCode,
          name: acc.name,
          parentGrp: acc.parentGrp,
          openingBal: acc.openingBal,
          address: acc.address || (prev && prev.address) || null,
          mobileNo: acc.mobileNo || (prev && prev.mobileNo) || null,
          aadharNo: acc.aadharNo || (prev && prev.aadharNo) || null,
          panNo: acc.panNo || (prev && prev.panNo) || null,
          companyId: dbCompany.id,
          createdAt: nowMs,
          updatedAt: nowMs
        };
      });
      try {
        await bulkUpsert(this.prisma, {
          table: 'Account',
          columns: ['masterCode', 'name', 'parentGrp', 'openingBal', 'address', 'mobileNo', 'aadharNo', 'panNo', 'companyId', 'createdAt', 'updatedAt'],
          conflictColumns: ['masterCode'],
          updateColumns: ['name', 'parentGrp', 'openingBal', 'address', 'mobileNo', 'aadharNo', 'panNo', 'companyId', 'updatedAt'],
          rows: accRows
        });
        accountsSynced = accRows.length;
      } catch (_) {
        for (const acc of parsedCompany.accounts) {
          await this.prisma.account.upsert({
            where: { masterCode: acc.masterCode },
            update: { name: acc.name, parentGrp: acc.parentGrp, openingBal: acc.openingBal, address: acc.address || null, mobileNo: acc.mobileNo || null, aadharNo: acc.aadharNo || null, panNo: acc.panNo || null, companyId: dbCompany.id },
            create: { masterCode: acc.masterCode, name: acc.name, parentGrp: acc.parentGrp, openingBal: acc.openingBal, address: acc.address || null, mobileNo: acc.mobileNo || null, aadharNo: acc.aadharNo || null, panNo: acc.panNo || null, companyId: dbCompany.id }
          });
          accountsSynced++;
        }
      }
    }

    // 5. Bulk Upsert Items & Batches
    let itemsSynced = 0;
    let batchesSynced = 0;

    const activeItemSet = new Set(parsedCompany.items.map(i => i.itemCode));
    if (activeItemSet.size > 0) {
      try {
        const existingItems = await this.prisma.item.findMany({
          where: { companyId: dbCompany.id },
          select: { itemCode: true, name: true }
        });
        const staleCodes = existingItems
          .filter(i =>
            !activeItemSet.has(i.itemCode) ||
            (i.name && (i.name.includes('Product #') || i.name.includes('Pesticide / Agri Product')))
          )
          .map(i => i.itemCode)
          .filter(Boolean);
        for (const codeChunk of chunkArray(staleCodes, 400)) {
          await this.prisma.voucherItem.deleteMany({ where: { itemCode: { in: codeChunk } } });
          await this.prisma.batch.deleteMany({ where: { companyId: dbCompany.id, itemCode: { in: codeChunk } } });
          await this.prisma.item.deleteMany({ where: { companyId: dbCompany.id, itemCode: { in: codeChunk } } });
        }
      } catch (cleanErr) {
        console.warn('[PfaSyncService] Notice cleaning stale items:', cleanErr.message);
      }
    }

    if (parsedCompany.items.length > 0) {
      const itemRows = parsedCompany.items.map(itm => {
        const unitInfo = itm.packSize ? `${itm.packSize} ${itm.unit || ''}`.trim() : (itm.unit || '');
        const mfgStr = (itm.mfg || itm.manufacturer || '').trim();
        return {
          itemCode: itm.itemCode,
          name: itm.name,
          parentGrp: itm.parentGrp,
          mfgData: mfgStr || null,
          caseSize: typeof itm.caseSize === 'number' && !isNaN(itm.caseSize) ? itm.caseSize : null,
          hsnCode: itm.hsnCode || null,
          taxCategory: itm.taxCategory || (unitInfo ? `PACK: ${unitInfo}` : null),
          openingStock: itm.openingStock,
          companyId: dbCompany.id,
          createdAt: nowMs,
          updatedAt: nowMs
        };
      });
      try {
        await bulkUpsert(this.prisma, {
          table: 'Item',
          columns: ['itemCode', 'name', 'parentGrp', 'mfgData', 'caseSize', 'hsnCode', 'taxCategory', 'openingStock', 'companyId', 'createdAt', 'updatedAt'],
          conflictColumns: ['itemCode'],
          updateColumns: ['name', 'parentGrp', 'mfgData', 'caseSize', 'hsnCode', 'taxCategory', 'openingStock', 'companyId', 'updatedAt'],
          rows: itemRows
        });
        itemsSynced = itemRows.length;
      } catch (_) {
        for (const row of itemRows) {
          const { itemCode, createdAt, updatedAt, ...rest } = row;
          await this.prisma.item.upsert({ where: { itemCode }, update: rest, create: { itemCode, ...rest } });
          itemsSynced++;
        }
      }
    }

    if (parsedCompany.batches.length > 0 && typeof this.prisma?.batch?.findMany === 'function') {
      const existingBatches = await this.prisma.batch.findMany({
        where: { companyId: dbCompany.id },
        select: { id: true, itemCode: true, batchNumber: true }
      });
      const existingBatchIdMap = new Map(existingBatches.map(b => [`${b.itemCode}::${b.batchNumber}`, b.id]));
      const activeBatchKeys = new Set(parsedCompany.batches.map(b => `${b.itemCode}::${b.batchNumber}`));
      const staleBatchIds = existingBatches
        .filter(b => !activeBatchKeys.has(`${b.itemCode}::${b.batchNumber}`))
        .map(b => b.id);
      if (staleBatchIds.length > 0 && typeof this.prisma?.batch?.deleteMany === 'function') {
        for (const idChunk of chunkArray(staleBatchIds, 400)) {
          await this.prisma.batch.deleteMany({ where: { id: { in: idChunk } } }).catch(() => {});
        }
      }
      const batchRows = parsedCompany.batches.map(b => ({
        id: existingBatchIdMap.get(`${b.itemCode}::${b.batchNumber}`) || crypto.randomUUID(),
        batchNumber: b.batchNumber,
        itemCode: b.itemCode,
        closingStock: b.closingStock,
        mfgDate: toSqlDateMs(b.mfgDate),
        expiryDate: toSqlDateMs(b.expiryDate),
        companyId: dbCompany.id,
        financialYearId: dbFy.id,
        createdAt: nowMs,
        updatedAt: nowMs
      }));
      try {
        await bulkUpsert(this.prisma, {
          table: 'Batch',
          columns: ['id', 'batchNumber', 'itemCode', 'closingStock', 'mfgDate', 'expiryDate', 'companyId', 'financialYearId', 'createdAt', 'updatedAt'],
          conflictColumns: ['itemCode', 'batchNumber'],
          updateColumns: ['closingStock', 'mfgDate', 'expiryDate', 'financialYearId', 'updatedAt'],
          rows: batchRows
        });
        batchesSynced = batchRows.length;
      } catch (_) {
        for (const b of parsedCompany.batches) {
          await this.prisma.batch.upsert({
            where: { itemCode_batchNumber: { itemCode: b.itemCode, batchNumber: b.batchNumber } },
            update: { closingStock: b.closingStock, mfgDate: b.mfgDate, expiryDate: b.expiryDate, financialYearId: dbFy.id },
            create: { batchNumber: b.batchNumber, itemCode: b.itemCode, closingStock: b.closingStock, mfgDate: b.mfgDate, expiryDate: b.expiryDate, companyId: dbCompany.id, financialYearId: dbFy.id }
          }).catch(() => {});
          batchesSynced++;
        }
      }
    }

    // 5b. Upsert all MaterialCenters & per-godown ItemMaterialCenterOpening rows
    const materialCenters = (parsedCompany.materialCenters && parsedCompany.materialCenters.length > 0)
      ? parsedCompany.materialCenters
      : [{ code: 'MAIN', name: 'Main Location', printName: 'Main Location', parentGrp: 'Stores' }];
    const mcNameByCode = new Map(materialCenters.map(m => [String(m.code).trim(), m.name || m.printName || m.code]));

    try {
      for (const mc of materialCenters) {
        const mcCode = String(mc.code || 'MAIN').trim();
        const mcName = mc.name || mcCode;
        await this.prisma.$executeRawUnsafe(
          `INSERT INTO "MaterialCenter" ("code", "name", "printName", "parentGrp", "companyId", "createdAt", "updatedAt")
           VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           ON CONFLICT("companyId", "code") DO UPDATE SET "name" = excluded."name", "printName" = excluded."printName", "updatedAt" = CURRENT_TIMESTAMP`,
          mcCode, mcName, mc.printName || mcName, mc.parentGrp || 'Stores', dbCompany.id
        );
      }

      const validMcCodes = new Set(materialCenters.map(m => String(m.code).trim()));
      const openingRows = [];
      for (const itm of (parsedCompany.items || [])) {
        const openByMc = itm.openingByMc && Object.keys(itm.openingByMc).length > 0
          ? itm.openingByMc
          : ((itm.openingStock || 0) !== 0 ? { MAIN: itm.openingStock } : null);
        if (!openByMc) {
          openingRows.push({ itemCode: itm.itemCode, mcCode: 'MAIN', op: 0, val: 0 });
          continue;
        }
        for (const [rawMc, opQty] of Object.entries(openByMc)) {
          const mcCode = validMcCodes.has(rawMc) ? rawMc : 'MAIN';
          const op = Number(opQty || 0);
          openingRows.push({ itemCode: itm.itemCode, mcCode, op, val: op * (itm.mrp || 0) });
        }
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `DELETE FROM "ItemMaterialCenterOpening" WHERE "companyId" = ?`,
          dbCompany.id
        );
        for (const chunk of chunkArray(openingRows, 100)) {
          const valuesSql = chunk.map(() => '(?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)').join(', ');
          const params = [];
          for (const row of chunk) {
            params.push(row.itemCode, row.mcCode, row.op, row.val, dbCompany.id, dbFy.id);
          }
          await tx.$executeRawUnsafe(
            `INSERT INTO "ItemMaterialCenterOpening" ("itemCode", "materialCenterCode", "openingStock", "openingValuation", "companyId", "financialYearId", "createdAt", "updatedAt")
             VALUES ${valuesSql}
             ON CONFLICT("companyId", "itemCode", "materialCenterCode") DO UPDATE SET "openingStock" = excluded."openingStock", "openingValuation" = excluded."openingValuation", "updatedAt" = CURRENT_TIMESTAMP`,
            ...params
          );
        }
      }, { timeout: 60000 });
    } catch (mcErr) {
      console.warn('[PfaSyncService] MaterialCenter notice:', mcErr.message);
    }

    // 6. Synchronize Real Vouchers (Receipts, Payments, Sales, etc.) with O(1) Enrichment & Bulk Transaction
    // Purge any legacy RS* Godown/Stock Memo entries (RMEM/DMEM) wrongly synced earlier into accounting ledgers
    try {
      const memoVouchers = await this.prisma.voucher.findMany({
        where: {
          financialYearId: dbFy.id,
          OR: [
            { vchCode: { contains: '_RMEM' } },
            { vchCode: { contains: '_DMEM' } }
          ]
        },
        select: { id: true }
      });
      if (memoVouchers.length > 0) {
        const memoIds = memoVouchers.map(v => v.id);
        await this.prisma.voucherItem.deleteMany({ where: { voucherId: { in: memoIds } } }).catch(() => {});
        await this.prisma.voucher.deleteMany({ where: { id: { in: memoIds } } }).catch(() => {});
        console.log(`[PfaSyncService] Purged ${memoIds.length} godown memo entries (RMEM/DMEM) from account ledger.`);
      }
    } catch (_) { /* ignore */ }

    let vouchersSynced = 0;
    let receiptsSynced = 0;
    let paymentsSynced = 0;
    let salesSynced = 0;
    let purchasesSynced = 0;
    let salesReturnSynced = 0;
    let purchaseReturnSynced = 0;
    let contraSynced = 0;

    const parsedVouchers = parsedCompany.vouchers || [];

    // Fetch company accounts + previous vouchers once in parallel
    const [allCompanyAccounts, recentVoucherDetails] = await Promise.all([
      this.prisma.account.findMany({ where: { companyId: dbCompany.id } }),
      this.prisma.voucher.findMany({
        where: { financialYearId: dbFy.id, address: { not: null } },
        select: { partyName: true, address: true, mobileNo: true, aadharNo: true },
        take: 2000
      })
    ]);

    // Build O(1) indexes replacing repeated linear O(A) and O(V) scans
    const indexAccounts = (accountsList) => {
      const pairs = [];
      const exactMap = new Map();
      const tokenMap = new Map();
      for (const a of accountsList) {
        const upper = (a.name || '').trim().toUpperCase();
        if (!upper) continue;
        pairs.push({ acc: a, upper });
        if (!exactMap.has(upper)) exactMap.set(upper, a);
        const toks = upper.split(/\s+/);
        for (const t of toks) {
          if (t.length >= 3) {
            if (!tokenMap.has(t)) tokenMap.set(t, []);
            tokenMap.get(t).push({ acc: a, upper });
          }
        }
      }
      return { pairs, exactMap, tokenMap };
    };

    const accountsWithDetails = allCompanyAccounts.filter(a => a.mobileNo || a.address || a.aadharNo);
    const detailIdx = indexAccounts(accountsWithDetails);
    const allIdx = indexAccounts(allCompanyAccounts);

    const recentByMobile = new Map();
    const recentByToken = new Map();
    const indexRecentVoucher = (entry) => {
      if (!entry || !entry.address) return;
      if (entry.mobileNo && !recentByMobile.has(entry.mobileNo)) {
        recentByMobile.set(entry.mobileNo, entry);
      }
      if (entry.partyName) {
        const upper = entry.partyName.toUpperCase();
        if (!recentByToken.has(upper)) recentByToken.set(upper, entry);
        for (const t of upper.split(/\s+/)) {
          if (t.length >= 3 && !recentByToken.has(t)) {
            recentByToken.set(t, entry);
          }
        }
      }
    };
    for (const rv of recentVoucherDetails) indexRecentVoucher(rv);

    const findAccountSubstrFast = (idxObj, cleanName, rawPartyUpper, tokens) => {
      const exact = idxObj.exactMap.get(cleanName) || idxObj.exactMap.get(rawPartyUpper);
      if (exact) return exact;
      if (tokens.length >= 2) {
        const longestTok = tokens.reduce((best, t) => (t.length > best.length ? t : best), tokens[0]);
        const bucket = idxObj.tokenMap.get(longestTok);
        if (bucket) {
          const hit = bucket.find(p => p.upper.includes(cleanName) || p.upper.includes(rawPartyUpper));
          if (hit) return hit.acc;
        }
        const fallback = idxObj.pairs.find(p => p.upper.includes(cleanName) || p.upper.includes(rawPartyUpper));
        if (fallback) return fallback.acc;
      }
      return null;
    };

    const preparedVouchers = [];

    for (const v of parsedVouchers) {
      try {
        const resolved = resolveCustomer(v.partyName, v.mobileNo, v.aadharNo, v.vchNo);
        if (resolved.isMapped) {
          v.partyName = resolved.name;
          if (resolved.mobile) v.mobileNo = resolved.mobile;
          if (resolved.address) v.address = resolved.address;
          if (resolved.aadhar) v.aadharNo = resolved.aadhar;
        }

        // Smart Customer Master Enrichment via O(1) indexes
        if (v.partyName && v.partyName !== 'Cash' && (!v.mobileNo || !v.address)) {
          try {
            const cleanName = v.partyName.split(',')[0].trim().toUpperCase();
            const rawPartyUpper = v.partyName.trim().toUpperCase();
            const tokens = cleanName.split(/\s+/).filter(t => t.length >= 3);

            let accMatch = findAccountSubstrFast(detailIdx, cleanName, rawPartyUpper, tokens);

            if (!accMatch && tokens.length >= 2) {
              const surname = tokens[tokens.length - 1];
              const father = tokens[tokens.length - 2];
              const bucket = detailIdx.tokenMap.get(surname);
              const pairHit = bucket
                ? bucket.find(p => p.upper.includes(father))
                : detailIdx.pairs.find(p => p.upper.includes(surname) && p.upper.includes(father));
              if (pairHit) accMatch = pairHit.acc;
            }

            if (!accMatch) {
              accMatch = findAccountSubstrFast(allIdx, cleanName, rawPartyUpper, tokens);
            }

            if (accMatch) {
              if (!v.address && accMatch.address) v.address = accMatch.address;
              if (!v.mobileNo && accMatch.mobileNo) v.mobileNo = accMatch.mobileNo;
              if (!v.aadharNo && accMatch.aadharNo) v.aadharNo = accMatch.aadharNo;
            }

            if (!v.address) {
              let vchMatch = (v.mobileNo ? recentByMobile.get(v.mobileNo) : null)
                || (cleanName ? recentByToken.get(cleanName) : null);
              if (!vchMatch && tokens.length >= 2) {
                vchMatch = recentVoucherDetails.find(prev => {
                  const prevUp = prev.partyName ? prev.partyName.toUpperCase() : '';
                  return prevUp && tokens.every(t => prevUp.includes(t));
                });
              }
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

        const resCust = resolveCustomer(v.partyName, v.mobileNo, v.aadharNo, v.vchNo);
        if (resCust && resCust.isMapped) {
          if (resCust.name && resCust.name !== 'Cash') v.partyName = resCust.name;
          if (resCust.address) v.address = resCust.address;
          if (resCust.mobile) v.mobileNo = resCust.mobile;
          if (resCust.aadhar) v.aadharNo = resCust.aadhar;
        }

        v.partyName = healPhoneticCipherDropouts(v.partyName);
        if (v.shortNarration) v.shortNarration = healPhoneticCipherDropouts(v.shortNarration);
        if (v.longNarration) v.longNarration = healPhoneticCipherDropouts(v.longNarration);

        if (v.address) {
          const entry = {
            partyName: v.partyName,
            address: v.address,
            mobileNo: v.mobileNo || null,
            aadharNo: v.aadharNo || null
          };
          indexRecentVoucher(entry);
          if (recentVoucherDetails.length < 2500) recentVoucherDetails.push(entry);
        }

        preparedVouchers.push(v);

        vouchersSynced++;
        if (v.type === 'RECEIPT') receiptsSynced++;
        else if (v.type === 'PAYMENT') paymentsSynced++;
        else if (v.type === 'SALES') salesSynced++;
        else if (v.type === 'PURCHASE') purchasesSynced++;
        else if (v.type === 'SALES_RETURN') salesReturnSynced++;
        else if (v.type === 'PURCHASE_RETURN') purchaseReturnSynced++;
        else if (v.type === 'CONTRA') contraSynced++;
      } catch (err) {
        console.warn(`[PfaSyncService] Notice preparing voucher ${v.vchCode}:`, err.message);
      }
    }

    if (preparedVouchers.length > 0) {
      let preExistingVchCodeSet = null;
      try {
        const preRows = await this.prisma.voucher.findMany({
          where: {
            financialYearId: dbFy.id,
            vchCode: { startsWith: `PFA_VCH_${parsedCompany.rawCompCode}_` }
          },
          select: { vchCode: true }
        });
        preExistingVchCodeSet = new Set(preRows.map(r => r.vchCode));
      } catch (_) {}

      const vchSqlRows = preparedVouchers.map(v => ({
        vchCode: v.vchCode,
        financialYearId: dbFy.id,
        type: v.type,
        vchNo: v.vchNo,
        date: toSqlDateMs(v.date) ?? nowMs,
        accountCode: v.accountCode || null,
        accountCode2: v.accountCode2 || null,
        partyName: v.partyName || null,
        address: v.address || null,
        mobileNo: v.mobileNo || null,
        aadharNo: v.aadharNo || null,
        totalAmt: v.totalAmt || 0,
        settledAmt: v.settledAmt || 0,
        shortNarration: v.shortNarration || null,
        longNarration: v.longNarration || v.shortNarration || null,
        instType: v.instType || null,
        instNo: v.instNo || null,
        refBillNo: v.refBillNo || null,
        refBillDate: v.refBillDate || null,
        refBillAmount: v.refBillAmount || null,
        createdAt: nowMs,
        updatedAt: nowMs
      }));

      const VCH_COLS = [
        'vchCode', 'financialYearId', 'type', 'vchNo', 'date',
        'accountCode', 'accountCode2', 'partyName', 'address', 'mobileNo',
        'aadharNo', 'totalAmt', 'settledAmt', 'shortNarration', 'longNarration',
        'instType', 'instNo', 'refBillNo', 'refBillDate', 'refBillAmount',
        'createdAt', 'updatedAt'
      ];

      await this.prisma.$transaction(async (tx) => {
        await bulkUpsert(tx, {
          table: 'Voucher',
          columns: VCH_COLS,
          conflictColumns: ['vchCode'],
          updateColumns: VCH_COLS.filter(c => c !== 'vchCode' && c !== 'createdAt'),
          rows: vchSqlRows,
          inTransaction: true
        });

        const vchIdMap = new Map();
        for (const codeChunk of chunkArray(vchSqlRows.map(r => r.vchCode), 500)) {
          const rows = await tx.voucher.findMany({ where: { vchCode: { in: codeChunk } }, select: { id: true, vchCode: true } });
          for (const r of rows) vchIdMap.set(r.vchCode, r.id);
        }

        const itemResetIds = [];
        const sundryResetIds = [];
        const itemPayloads = [];
        const sundryPayloads = [];
        const posPayloads = [];

        for (const v of preparedVouchers) {
          const vId = vchIdMap.get(v.vchCode);
          if (!vId) continue;
          v.id = vId;

          if (v.items && v.items.length > 0) {
            itemResetIds.push(vId);
            for (const itm of v.items) {
              const lineMcCode = String(itm.materialCenterCode || 'MAIN').trim();
              itemPayloads.push({
                voucherId: vId,
                itemCode: itm.itemCode,
                qty: itm.qty || 1,
                amount: itm.amount || 0,
                batchNumber: itm.batchNumber || null,
                expiryDate: itm.expiryDate ? toSqlDateMs(new Date(itm.expiryDate)) : null,
                financialYearId: dbFy.id,
                materialCenterCode: lineMcCode,
                materialCenterName: mcNameByCode.get(lineMcCode) || lineMcCode,
                createdAt: nowMs,
                updatedAt: nowMs
              });
            }
          }

          if (v.billSundries && v.billSundries.length > 0) {
            sundryResetIds.push(vId);
            for (const s of v.billSundries) {
              sundryPayloads.push({
                voucherId: vId,
                name: s.name,
                rate: s.rate || 0,
                amount: s.amount || 0,
                financialYearId: dbFy.id,
                createdAt: nowMs,
                updatedAt: nowMs
              });
            }
          }

          if (v.posSettlement) {
            posPayloads.push({
              voucherId: vId,
              cashAmt: v.posSettlement.cashAmt || 0,
              chequeAmt: v.posSettlement.chequeAmt || 0,
              ccAmt1: v.posSettlement.ccAmt1 || 0,
              ccAmt2: v.posSettlement.ccAmt2 || 0,
              ccAmt3: v.posSettlement.ccAmt3 || 0,
              cashAccCode: v.posSettlement.cashAccCode || null,
              createdAt: nowMs,
              updatedAt: nowMs
            });
          }
        }

        for (const idChunk of chunkArray(itemResetIds, 500)) {
          await tx.voucherItem.deleteMany({ where: { voucherId: { in: idChunk } } });
        }
        if (itemPayloads.length > 0) {
          await bulkInsert(tx, {
            table: 'VoucherItem',
            columns: ['voucherId', 'itemCode', 'qty', 'amount', 'batchNumber', 'expiryDate', 'financialYearId', 'materialCenterCode', 'materialCenterName', 'createdAt', 'updatedAt'],
            rows: itemPayloads,
            inTransaction: true
          });
        }

        for (const idChunk of chunkArray(sundryResetIds, 500)) {
          await tx.voucherBillSundry.deleteMany({ where: { voucherId: { in: idChunk } } });
        }
        if (sundryPayloads.length > 0) {
          await bulkInsert(tx, {
            table: 'VoucherBillSundry',
            columns: ['voucherId', 'name', 'rate', 'amount', 'financialYearId', 'createdAt', 'updatedAt'],
            rows: sundryPayloads,
            inTransaction: true
          });
        }

        if (posPayloads.length > 0) {
          await bulkUpsert(tx, {
            table: 'PosSettlement',
            columns: ['voucherId', 'cashAmt', 'chequeAmt', 'ccAmt1', 'ccAmt2', 'ccAmt3', 'cashAccCode', 'createdAt', 'updatedAt'],
            conflictColumns: ['voucherId'],
            updateColumns: ['cashAmt', 'chequeAmt', 'ccAmt1', 'ccAmt2', 'ccAmt3', 'cashAccCode', 'updatedAt'],
            rows: posPayloads,
            inTransaction: true
          });
        }
      }, { timeout: 90000 });

      // Purge deleted/voided regular PFA_VCH_* vouchers no longer present in the source database
      try {
        const activeVchSet = new Set(preparedVouchers.map(v => v.vchCode));
        const existingPfaVouchers = await this.prisma.voucher.findMany({
          where: {
            financialYearId: dbFy.id,
            vchCode: { startsWith: `PFA_VCH_${parsedCompany.rawCompCode}_` }
          },
          select: { id: true, vchCode: true }
        });
        const staleVchIds = existingPfaVouchers
          .filter(ev => !activeVchSet.has(ev.vchCode))
          .map(ev => ev.id);
        if (staleVchIds.length > 0) {
          for (const idChunk of chunkArray(staleVchIds, 500)) {
            await this.prisma.voucherItem.deleteMany({ where: { voucherId: { in: idChunk } } }).catch(() => {});
            await this.prisma.voucherBillSundry.deleteMany({ where: { voucherId: { in: idChunk } } }).catch(() => {});
            await this.prisma.posSettlement.deleteMany({ where: { voucherId: { in: idChunk } } }).catch(() => {});
            await this.prisma.voucher.deleteMany({ where: { id: { in: idChunk } } }).catch(() => {});
          }
          console.log(`[PfaSyncService] Purged ${staleVchIds.length} deleted/stale PFA vouchers from FY ${dbFy.folderName}.`);
        }
      } catch (staleErr) {
        console.warn('[PfaSyncService] Notice purging stale vouchers:', staleErr.message);
      }

      // Trigger PFA Auto-Share for newly created vouchers (protected by cutoff & atomic dispatch log)
      if (preExistingVchCodeSet && preExistingVchCodeSet.size > 0) {
        const newlyAdded = preparedVouchers.filter(v => !preExistingVchCodeSet.has(v.vchCode));
        if (newlyAdded.length > 0) {
          try {
            const erpAutoShareRoutes = require('../src/routes/erpAutoShareRoutes');
            if (typeof erpAutoShareRoutes?.processPfaAutoShareVouchers === 'function') {
              erpAutoShareRoutes.processPfaAutoShareVouchers({
                companyId: dbCompany.id,
                fyId: dbFy.id,
                companyName: dbCompany.name,
                vouchers: newlyAdded,
                prisma: this.prisma
              }).catch(e => console.warn('[PfaSyncService] Auto-Share background warning:', e.message));
            }
          } catch (_) {}
        }
      }
    }

    // Remove legacy synthetic OP-01 Opening Balance Voucher if present (opening stock is stored in Item.openingStock)
    if (typeof this.prisma?.voucher?.findMany === 'function') {
      try {
        const opVchCode = `PFA_VCH_${parsedCompany.rawCompCode}_OP`;
        const legacyOpVouchers = await this.prisma.voucher.findMany({
          where: { financialYearId: dbFy.id, vchCode: opVchCode },
          select: { id: true }
        });
        if (legacyOpVouchers.length > 0) {
          const opIds = legacyOpVouchers.map(v => v.id);
          await this.prisma.voucherItem.deleteMany({ where: { voucherId: { in: opIds } } }).catch(() => {});
          await this.prisma.voucher.deleteMany({ where: { id: { in: opIds } } }).catch(() => {});
        }
      } catch (vchErr) {
        console.warn('[PfaSyncService] Opening voucher cleanup notice:', vchErr.message);
      }
    }

    // Clear inventory & dashboard caches so concurrent or post-sync reads reflect updated godowns immediately
    try {
      const { invalidateAllCaches } = require('../src/utils/dashboardCache');
      if (typeof invalidateAllCaches === 'function') {
        invalidateAllCaches({ optimizeDb: false });
      }
    } catch (_) {}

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
  async dispatchAdvBillNotification(voucher, companyName = 'Business Entity') {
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

      // Resolve dynamic base URL for Passbook Magic Link (strictly never localhost)
      let baseUrl = 'https://passbook.busysync.in';
      try {
        let tunnelService = null;
        try { tunnelService = require('../src/services/tunnelService'); } catch (_) {}
        if (tunnelService) {
          const tStatus = await tunnelService.getStatus();
          if (tStatus && tStatus.publicUrl && !tStatus.publicUrl.includes('localhost') && !tStatus.publicUrl.includes('127.0.0.1')) {
            baseUrl = tStatus.publicUrl;
          }
        }
        if (baseUrl === 'https://passbook.busysync.in' && this.prisma) {
          const setting = await this.prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
          if (setting && (setting.busyPassbookBaseUrl || setting.passbookBaseUrl)) {
            const configured = setting.busyPassbookBaseUrl || setting.passbookBaseUrl;
            if (!configured.includes('localhost') && !configured.includes('127.0.0.1')) {
              baseUrl = configured;
            }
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

'use strict';

const fs = require('fs');
const crypto = require('crypto');
const BusyReaderService = require('./busyReader');
const path = require('path');
const progressEmitter = require('./progressEmitter');
const smartMessaging = require('./smartMessaging');
const cropSchedulerService = require('./cropSchedulerService');
const { combineAddressParts, extractVillageFromName, isShopAddress } = require('../utils/addressHelper');
const { getSharedPrisma } = require('../utils/prismaClient');
const { invalidateDashboardResponseCache } = require('../utils/dashboardResponseCache');
const { toSqlDateMs, chunkArray, bulkUpsert, bulkInsert } = require('../utils/sqliteBulkHelper');
const { getDefaultBusyPassword } = require('../config/appConfig');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');
const { getCurrentIndianFy } = require('../utils/fyHelper');
const { resolvePreservedCompanyName } = require('../utils/companyNameResolver');

const prisma = getSharedPrisma();
let sqlitePragmasApplied = false;

// ─── Voucher Type Map (VchType → normalized string) ──────────────────────────
const VCH_TYPE_MAP = {
  '1':  'JOURNAL',
  '2':  'PURCHASE',
  '3':  'SALES_RETURN',
  '4':  'PURCHASE_ORDER',
  '5':  'SALES_ORDER',
  '6':  'CONTRA',
  '7':  'DEBIT_NOTE',
  '8':  'CREDIT_NOTE',
  '9':  'SALES',
  '10': 'PURCHASE_RETURN',
  '11': 'DELIVERY_NOTE',
  '12': 'STOCK_TRANSFER',
  '13': 'MATERIAL_ISSUE',
  '14': 'RECEIPT',
  '15': 'JOURNAL',
  '16': 'PAYMENT',
  '17': 'DEBIT_NOTE',
  '18': 'CREDIT_NOTE',
  '19': 'PAYMENT',
};

const yieldEventLoop = () => new Promise(resolve => setImmediate(resolve));

class SyncEngine {
  // Set of actively syncing company codes (e.g. 'COMP0001', 'TALLY_100000', 'GLOBAL')
  static activeSyncs = new Set();
  // Map of company code -> timestamp when sync started
  static syncStartedAtMap = new Map();

  // Backward-compatibility: returns true if ANY company is currently syncing
  static get isSyncing() {
    return SyncEngine.activeSyncs.size > 0;
  }
  static set isSyncing(val) {
    if (!val) {
      SyncEngine.activeSyncs.clear();
      SyncEngine.syncStartedAtMap.clear();
    }
  }

  // Backward-compatibility: returns earliest start timestamp among active syncs
  static get syncStartedAt() {
    if (SyncEngine.syncStartedAtMap.size === 0) return null;
    return Math.min(...Array.from(SyncEngine.syncStartedAtMap.values()));
  }
  static set syncStartedAt(val) {
    if (!val) {
      SyncEngine.syncStartedAtMap.clear();
    }
  }

  /**
   * Check if a specific company (or any company if none provided) is actively syncing
   * @param {string} [companyCode]
   * @returns {boolean}
   */
  static isCompanySyncing(companyCode) {
    if (!companyCode) return SyncEngine.activeSyncs.size > 0;
    const code = String(companyCode).trim().toUpperCase();
    return SyncEngine.activeSyncs.has(code) || SyncEngine.activeSyncs.has('GLOBAL');
  }

  /**
   * Acquire an independent sync lock for a specific company
   * @param {string} companyCode
   * @returns {string} The normalized locked company code
   */
  static acquireLock(companyCode) {
    const code = String(companyCode || 'GLOBAL').trim().toUpperCase();
    const now = Date.now();
    const startedAt = SyncEngine.syncStartedAtMap.get(code);

    // Auto-expire stale lock if running for more than 15 minutes
    if (SyncEngine.activeSyncs.has(code)) {
      if (startedAt && (now - startedAt > 15 * 60 * 1000)) {
        console.warn(`[SyncEngine] Previous sync for company "${code}" was active for > 15m. Auto-resetting stale lock.`);
        SyncEngine.releaseLock(code);
      } else {
        throw new Error(`A synchronization process is already running for company "${code}". Please wait.`);
      }
    }

    SyncEngine.activeSyncs.add(code);
    SyncEngine.syncStartedAtMap.set(code, now);
    return code;
  }

  /**
   * Release the sync lock for a specific company
   * @param {string} companyCode
   */
  static releaseLock(companyCode) {
    const code = String(companyCode || 'GLOBAL').trim().toUpperCase();
    SyncEngine.activeSyncs.delete(code);
    SyncEngine.syncStartedAtMap.delete(code);

    // Invalidate in-memory caches post-sync so UI immediately displays real-time updates
    try {
      const { invalidateAllCaches } = require('../utils/dashboardCache');
      invalidateAllCaches();
    } catch (_) {}
  }

  constructor(baseDataFolder, password) {
    this.reader    = new BusyReaderService(baseDataFolder);
    this.baseFolder = baseDataFolder;
    this.password  = password ?? getDefaultBusyPassword();
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  REAL-TIME BDS FILE WATCHER SYNC ENTRY POINT (Sub-second targeted sync)
  // ──────────────────────────────────────────────────────────────────────────
  async runRealTimeSync(targetCompanyCode, _options = {}) {
    const resolvedFallbackCode = targetCompanyCode || await resolvePrimaryCompanyCode(prisma);
    const code = String(resolvedFallbackCode || '').trim().toUpperCase();
    SyncEngine.acquireLock(code);

    if (!sqlitePragmasApplied) {
      try {
        await prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
        await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 30000;');
        await prisma.$queryRawUnsafe('PRAGMA cache_size = -64000;');
        sqlitePragmasApplied = true;
      } catch (_) {}
    }

    const startTime = Date.now();
    const emit = (pct, msg) => {
      progressEmitter.emit('progress', { progress: pct, message: msg, companyCode: code });
      if (global.io) global.io.emit('sync_progress', { progress: pct, message: msg, companyCode: code });
    };

    try {
      const isNonBusyCode = (val) => {
        const u = String(val || '').trim().toUpperCase();
        return u === 'DEMO_CORP' || u.startsWith('PFA_') || u.startsWith('ADV_') || u.startsWith('TALLY_') || u.startsWith('MARG_') || u.startsWith('VYAPAR_') || u.startsWith('MBB_');
      };

      if (isNonBusyCode(code)) {
        console.log(`[SyncEngine] Skipping Busy BDS sync for non-Busy company: ${code}`);
        return { success: true, skipped: true, changedCount: 0, message: `Skipped Busy BDS sync for ${code}` };
      }

      let dbCompany = code ? await prisma.company.findUnique({ where: { companyCode: code } }) : null;
      if (!dbCompany) {
        dbCompany = await prisma.company.findFirst({
          where: {
            AND: [
              { companyCode: { not: 'DEMO_CORP' } },
              { companyCode: { not: { startsWith: 'PFA_' } } },
              { companyCode: { not: { startsWith: 'ADV_' } } },
              { companyCode: { not: { startsWith: 'TALLY_' } } },
              { companyCode: { not: { startsWith: 'MARG_' } } },
              { companyCode: { not: { startsWith: 'VYAPAR_' } } },
              { companyCode: { not: { startsWith: 'MBB_' } } }
            ]
          }
        });
      }
      if (!dbCompany) {
        throw new Error(`Company not found for code: ${code}`);
      }
      if (isNonBusyCode(dbCompany.companyCode)) {
        return { success: true, skipped: true, changedCount: 0, message: `Skipped Busy BDS sync for ${dbCompany.companyCode}` };
      }

      // A. Resolve Company Data Folder
      const compFolder = path.join(this.baseFolder, code);
      const searchDir = fs.existsSync(compFolder) ? compFolder : this.baseFolder;

      // B. Resolve Voucher & Master BDS Path (MUST be FY-specific transaction DB, e.g. db12026.bds)
      let voucherMdbPath = null;

      // If filePath passed is already an explicit FY voucher file
      if (_options.filePath && fs.existsSync(_options.filePath)) {
        const base = path.basename(_options.filePath).toLowerCase();
        if (base.match(/^db\d+\.bds$/i) || base.match(/^db\d+\.mdb$/i)) {
          voucherMdbPath = _options.filePath;
        }
      }

      // If a voucherFile hint was recorded
      if (!voucherMdbPath && _options.voucherFile) {
        const candidate = path.join(searchDir, _options.voucherFile);
        if (fs.existsSync(candidate)) voucherMdbPath = candidate;
      }

      // Find latest FY BDS/MDB file in the folder (e.g. db12026.bds)
      if (!voucherMdbPath && fs.existsSync(searchDir)) {
        const dbFiles = fs.readdirSync(searchDir).filter(f => f.toLowerCase().endsWith('.bds') || f.toLowerCase().endsWith('.mdb'));
        const fyFiles = dbFiles.filter(f => f.toLowerCase().match(/^db\d+\.(bds|mdb)$/i)).sort((a, b) => {
          const numA = parseInt(a.replace(/[^0-9]/g, ''), 10);
          const numB = parseInt(b.replace(/[^0-9]/g, ''), 10);
          return numB - numA;
        });
        if (fyFiles.length > 0) {
          voucherMdbPath = path.join(searchDir, fyFiles[0]);
        }
      }

      // Fallback: check database FinancialYear record
      if (!voucherMdbPath) {
        const dbFy = await prisma.financialYear.findFirst({
          where: { companyId: dbCompany.id },
          orderBy: { startDate: 'desc' }
        });
        if (dbFy && dbFy.path && fs.existsSync(dbFy.path)) {
          const files = fs.readdirSync(dbFy.path);
          const yearDigits = dbFy.folderName.replace(/[^0-9]/g, '');
          const isDbFile = (f) => f.toLowerCase().endsWith('.bds') || f.toLowerCase().endsWith('.mdb');
          const mdbFile = (yearDigits && files.find(f => f.toLowerCase().includes(yearDigits) && isDbFile(f)))
            || files.find(f => f.match(/\d+/) && isDbFile(f));
          if (mdbFile) voucherMdbPath = path.join(dbFy.path, mdbFile);
        }
      }

      if (!voucherMdbPath || !fs.existsSync(voucherMdbPath)) {
        throw new Error(`Real-time sync: active FY voucher database file not found in ${searchDir}.`);
      }

      // In Busy ERP, Master1 (Accounts), Item (Items), and all Transactions reside in the FY database
      const masterMdbPath = voucherMdbPath;

      // Extract FY label from voucher filename (e.g., db12026.bds -> FY 12026)
      const baseVchFile = path.basename(voucherMdbPath);
      const digits = baseVchFile.replace(/[^0-9]/g, '');
      const cleanDigits = digits || '12026';
      const fyLabel = `FY ${cleanDigits}`;

      // Find or create dbFy
      let dbFy = await prisma.financialYear.findFirst({
        where: {
          companyId: dbCompany.id,
          OR: [
            { folderName: fyLabel },
            { folderName: cleanDigits },
            { folderName: `FY ${cleanDigits}` }
          ]
        }
      });

      if (!dbFy) {
        let startYr = parseInt((fyLabel || '').slice(-4), 10);
        if (isNaN(startYr) || startYr < 2000) startYr = 2025;
        const startDate = new Date(`${startYr}-04-01T00:00:00.000Z`);
        const endDate   = new Date(`${startYr + 1}-03-31T23:59:59.999Z`);
        dbFy = await prisma.financialYear.create({
          data: {
            folderName: fyLabel,
            path: path.dirname(voucherMdbPath),
            companyId: dbCompany.id,
            startDate,
            endDate
          }
        });
      }

      console.log(`[SyncEngine] ⚡ Real-Time Sync: Vouchers: ${voucherMdbPath}, Masters: ${masterMdbPath} (${dbFy.folderName})`);

      // Fast incremental sync:
      // 1. Sync accounts (skip full historical BillingDet Aadhaar scan during sub-second/Tier 2 sweeps)
      const accSyncStats = await this._syncAccounts(masterMdbPath, dbCompany.id, false, { skipFullBillingAadhaar: true });

      // 2. Sync items
      const itemSyncStats = await this._syncItems(masterMdbPath, dbCompany.id);

      // 3. Fast incremental delta vouchers (past N days)
      const days = _options.days || 15;
      const vchSyncStats = await this._syncVouchers(voucherMdbPath, dbFy, emit, 30, 85, { mode: 'incremental', days });

      // 4. Batches (skip full Tran3 scan if no vouchers changed and items unchanged unless explicit)
      if (!vchSyncStats || vchSyncStats.changedCount > 0 || vchSyncStats.deletedCount > 0) {
        await this._syncBatches(voucherMdbPath, dbCompany, dbFy);
      }

      // 5. Post-sync instant triggers (only when vouchers actually changed to avoid idle DB/WhatsApp polling)
      if (vchSyncStats && vchSyncStats.changedCount > 0) {
        invalidateDashboardResponseCache();
        await Promise.allSettled([
          this._postSyncCRM(),
          this._postSyncPaymentReceipts(),
          this._postSyncSalesInvoices(),
          this._autoAddWhatsAppGroupMembers()
        ]);
      }

      const durationMs = Date.now() - startTime;
      console.log(`[SyncEngine] ⚡ Real-Time Sync finished in ${durationMs}ms.`);
      emit(100, `Sync complete (${durationMs}ms)`);

      // Update SyncSettings
      await prisma.syncSettings.upsert({
        where: { id: 'default' },
        update: {
          lastSyncTime: new Date(),
          lastSyncDurationMs: durationMs,
          lastSyncStatus: 'SUCCESS',
          lastSyncMode: 'REALTIME'
        },
        create: {
          id: 'default',
          lastSyncTime: new Date(),
          lastSyncDurationMs: durationMs,
          lastSyncStatus: 'SUCCESS',
          lastSyncMode: 'REALTIME'
        }
      }).catch(() => {});

      return {
        success: true,
        durationMs,
        companyCode: code,
        mdbPath: voucherMdbPath,
        changedCount: vchSyncStats?.changedCount || 0,
        deletedCount: vchSyncStats?.deletedCount || 0,
        accountsChanged: accSyncStats?.changedCount || 0,
        itemsChanged: itemSyncStats?.changedCount || 0
      };
    } finally {
      SyncEngine.releaseLock(code);
    }
  }

  /**
   * ⚡ TIER 1: Sub-Second Fast-Track Voucher Pipeline (<1.2s)
   * Designed for instant counter billing and receipt dispatch.
   * Uses a single-process ADODB read batch + single SQLite transaction.
   */
  async runFastVoucherSync(companyCode, _options = {}) {
    const startTime = Date.now();
    const code = companyCode || await resolvePrimaryCompanyCode(prisma);

    const isNonBusyCode = (val) => {
      const u = String(val || '').trim().toUpperCase();
      return u === 'DEMO_CORP' || u.startsWith('PFA_') || u.startsWith('ADV_') || u.startsWith('TALLY_') || u.startsWith('MARG_') || u.startsWith('VYAPAR_') || u.startsWith('MBB_');
    };
    if (isNonBusyCode(code)) {
      return { success: true, skipped: true, changedCount: 0 };
    }

    let dbCompany = await prisma.company.findFirst({
      where: { companyCode: code },
      include: { financialYears: { orderBy: { startDate: 'desc' } } }
    });
    if (!dbCompany) {
      dbCompany = await prisma.company.findFirst({
        where: {
          AND: [
            { companyCode: { not: 'DEMO_CORP' } },
            { companyCode: { not: { startsWith: 'PFA_' } } },
            { companyCode: { not: { startsWith: 'ADV_' } } },
            { companyCode: { not: { startsWith: 'TALLY_' } } },
            { companyCode: { not: { startsWith: 'MARG_' } } },
            { companyCode: { not: { startsWith: 'VYAPAR_' } } },
            { companyCode: { not: { startsWith: 'MBB_' } } }
          ]
        },
        orderBy: { createdAt: 'desc' },
        include: { financialYears: { orderBy: { startDate: 'desc' } } }
      });
    }
    if (!dbCompany) {
      throw new Error(`[FastSync] Company not found for code: ${code}`);
    }
    if (isNonBusyCode(dbCompany.companyCode)) {
      return { success: true, skipped: true, changedCount: 0 };
    }

    // A. Resolve Voucher Database Path
    const compFolder = path.join(this.baseFolder, code);
    const searchDir = fs.existsSync(compFolder) ? compFolder : this.baseFolder;
    let voucherMdbPath = null;

    if (_options.filePath && fs.existsSync(_options.filePath)) {
      const base = path.basename(_options.filePath).toLowerCase();
      if (base.match(/^db\d+\.(bds|mdb)$/i)) voucherMdbPath = _options.filePath;
    }
    if (!voucherMdbPath && _options.voucherFile) {
      const candidate = path.join(searchDir, _options.voucherFile);
      if (fs.existsSync(candidate)) voucherMdbPath = candidate;
    }
    if (!voucherMdbPath && fs.existsSync(searchDir)) {
      const dbFiles = fs.readdirSync(searchDir).filter(f => f.toLowerCase().match(/^db\d+\.(bds|mdb)$/i)).sort((a, b) => {
        return parseInt(b.replace(/[^0-9]/g, ''), 10) - parseInt(a.replace(/[^0-9]/g, ''), 10);
      });
      if (dbFiles.length > 0) voucherMdbPath = path.join(searchDir, dbFiles[0]);
    }
    if (!voucherMdbPath && dbCompany.financialYears && dbCompany.financialYears[0]?.path) {
      const fyPath = dbCompany.financialYears[0].path;
      if (fs.existsSync(fyPath)) {
        const fFiles = fs.readdirSync(fyPath).filter(f => f.toLowerCase().match(/^db\d+\.(bds|mdb)$/i));
        if (fFiles.length > 0) voucherMdbPath = path.join(fyPath, fFiles[0]);
      }
    }

    if (!voucherMdbPath || !fs.existsSync(voucherMdbPath)) {
      throw new Error(`[FastSync] Active FY voucher database file not found in ${searchDir}`);
    }

    const baseVchFile = path.basename(voucherMdbPath);
    const currentFy = getCurrentIndianFy();
    const cleanDigits = baseVchFile.replace(/[^0-9]/g, '') || `1${currentFy.startYear}`;
    const fyLabel = `FY ${cleanDigits}`;
    const parsedYear = parseInt(cleanDigits.replace(/^1/, ''), 10);
    const fyRange = (!isNaN(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100)
      ? getCurrentIndianFy(new Date(`${parsedYear}-04-15T00:00:00.000Z`))
      : currentFy;

    let dbFy = await prisma.financialYear.findFirst({
      where: {
        companyId: dbCompany.id,
        OR: [{ folderName: fyLabel }, { folderName: cleanDigits }, { folderName: `FY ${cleanDigits}` }]
      }
    });
    if (!dbFy) {
      dbFy = await prisma.financialYear.create({
        data: {
          folderName: fyLabel,
          path: path.dirname(voucherMdbPath),
          companyId: dbCompany.id,
          startDate: fyRange.startDate,
          endDate: fyRange.endDate
        }
      });
    }

    // 1. Fetch TOP 25 latest vouchers from Tran1 with in-process SQL fallback
    const fastVchSql = `
      SELECT TOP 25 t.VchCode, t.VchType, t.Date, t.VchNo,
             t.MasterCode1, t.MasterCode2, t.VchAmtBaseCur,
             b.PartyName AS BillingPartyName, b.Address1 AS BillingAddress, b.MobileNo AS BillingMobile,
             b.AdharNo AS BillingAdharNo, b.ITPAN AS BillingITPAN,
             vo.Narration1, vo.Narration2,
             vo.PurchaseBillNo, vo.PurchaseBillDate
      FROM   (Tran1 AS t
             LEFT JOIN BillingDet AS b ON t.VchCode = b.VchCode)
             LEFT JOIN VchOtherInfo AS vo ON t.VchCode = vo.VchCode
      ORDER BY t.VchCode DESC
    `;
    const simpleSql = `
      SELECT TOP 25 t.VchCode, t.VchType, t.Date, t.VchNo,
             t.MasterCode1, t.MasterCode2, t.VchAmtBaseCur,
             b.PartyName AS BillingPartyName, b.Address1 AS BillingAddress, b.MobileNo AS BillingMobile
      FROM   Tran1 AS t
             LEFT JOIN BillingDet AS b ON t.VchCode = b.VchCode
      ORDER BY t.VchCode DESC
    `;

    const headerBatch = await this.reader.queryBatchMdb(
      voucherMdbPath,
      [{ key: 'vchRows', sql: fastVchSql, fallbacks: [simpleSql] }],
      this.password,
      true
    );
    const vchRows = headerBatch.results.vchRows || [];

    if (vchRows.length === 0) {
      return { success: true, newVouchers: 0, durationMs: Date.now() - startTime };
    }

    // 2. Identify new or modified vouchers compared to SQLite
    const candidateKeys = vchRows.map(r => `${r.VchCode}-${dbFy.id}`);
    const existingMap = new Map();
    const existingRecords = await prisma.voucher.findMany({
      where: { vchCode: { in: candidateKeys } },
      select: { id: true, vchCode: true, totalAmt: true, vchNo: true, type: true }
    });
    existingRecords.forEach(e => existingMap.set(e.vchCode, e));

    const deltaVouchers = [];
    for (const row of vchRows) {
      const uKey = `${row.VchCode}-${dbFy.id}`;
      const existing = existingMap.get(uKey);
      const amt = parseFloat(row.VchAmtBaseCur) || 0;
      const type = VCH_TYPE_MAP[row.VchType?.toString()] || `TYPE_${row.VchType}`;
      const vchNo = (row.VchNo || '').trim();
      if (
        !existing ||
        Math.abs((existing.totalAmt || 0) - amt) > 0.01 ||
        existing.type !== type ||
        (existing.vchNo || '') !== vchNo
      ) {
        deltaVouchers.push(row);
      }
    }

    if (deltaVouchers.length === 0) {
      return { success: true, newVouchers: 0, durationMs: Date.now() - startTime };
    }

    const deltaVchCodes = deltaVouchers.map(v => v.VchCode).filter(Boolean);
    const deltaVchCodesStr = deltaVchCodes.join(',');

    // 3. Batch BOTH Tran2 line-items (RecType=2) AND accounting lines (RecType=1) into 1 ADODB read spawn
    const lineBatch = await this.reader.queryBatchMdb(
      voucherMdbPath,
      [
        {
          key: 't2Items',
          sql: `SELECT VchCode, MasterCode1, Value1, Value3 FROM Tran2 WHERE VchCode IN (${deltaVchCodesStr}) AND RecType = 2`,
          optional: true
        },
        {
          key: 't2Acc',
          sql: `SELECT VchCode, MasterCode1, MasterCode2, Value1, ShortNar, I2, C2 FROM Tran2 WHERE VchCode IN (${deltaVchCodesStr}) AND RecType = 1`,
          fallbacks: [`SELECT VchCode, MasterCode1, MasterCode2, Value1, ShortNar FROM Tran2 WHERE VchCode IN (${deltaVchCodesStr}) AND RecType = 1`],
          optional: true
        }
      ],
      this.password,
      true
    );

    const t2Items = lineBatch.results.t2Items || [];
    const t2Acc = lineBatch.results.t2Acc || [];

    const t2AccMap = new Map();
    for (const r of t2Acc) {
      const vc = r.VchCode?.toString();
      if (!vc) continue;
      if (!t2AccMap.has(vc)) t2AccMap.set(vc, []);
      t2AccMap.get(vc).push(r);
    }

    const t2ItemsMap = new Map();
    for (const ti of t2Items) {
      const vc = ti.VchCode?.toString();
      if (!vc) continue;
      if (!t2ItemsMap.has(vc)) t2ItemsMap.set(vc, []);
      t2ItemsMap.get(vc).push(ti);
    }

    // Batch lookup missing account names in ONE query instead of 1 query per voucher
    const missingNameAccCodes = [...new Set(
      deltaVouchers
        .filter(v => !(v.BillingPartyName || '').trim() && v.MasterCode1)
        .map(v => v.MasterCode1.toString())
    )];
    const fastAccNameMap = new Map();
    if (missingNameAccCodes.length > 0) {
      const accs = await prisma.account.findMany({
        where: { masterCode: { in: missingNameAccCodes }, companyId: dbCompany.id },
        select: { masterCode: true, name: true }
      });
      accs.forEach(a => fastAccNameMap.set(a.masterCode, a.name));
    }

    // 4. Upsert changed vouchers & line items inside ONE atomic SQLite transaction
    const syncedDbIds = await prisma.$transaction(async (tx) => {
      const ids = [];
      for (const vch of deltaVouchers) {
        const uniqueKey = `${vch.VchCode}-${dbFy.id}`;
        const type = VCH_TYPE_MAP[vch.VchType?.toString()] || `TYPE_${vch.VchType}`;
        const date = vch.Date ? new Date(vch.Date) : new Date();
        const amt = parseFloat(vch.VchAmtBaseCur) || 0;

        const t2Lines = t2AccMap.get(vch.VchCode?.toString()) || [];
        const shortNarration = t2Lines[0]?.ShortNar ? t2Lines[0].ShortNar.toString().trim() : null;
        const longNarration = vch.Narration1 ? (vch.Narration1 + (vch.Narration2 ? ' ' + vch.Narration2 : '')).trim() : null;
        let partyName = (vch.BillingPartyName || '').trim();

        const ac1 = vch.MasterCode1 ? vch.MasterCode1.toString() : null;
        const ac2 = vch.MasterCode2 ? vch.MasterCode2.toString() : null;

        if (!partyName && ac1) {
          partyName = fastAccNameMap.get(ac1) || '';
        }

        let cleanVchAddr = (vch.BillingAddress || '').trim();
        if (isShopAddress(cleanVchAddr)) cleanVchAddr = '';
        if (!cleanVchAddr && partyName) {
          const vVillage = extractVillageFromName(partyName);
          if (vVillage) cleanVchAddr = vVillage;
        }

        let settledAmt = amt;
        if (['SALES', 'SALE'].includes(type) && ac1 && ac1 !== '1') {
          const partyEntry = t2Lines.find(t => t.MasterCode1?.toString() === ac1);
          const partyCreditAmt = partyEntry ? Math.abs(parseFloat(partyEntry.Value1) || 0) : amt;
          settledAmt = Math.max(0, amt - partyCreditAmt);
        }

        const vchData = {
          vchCode: uniqueKey,
          financialYearId: dbFy.id,
          type,
          vchNo: (vch.VchNo || '').trim(),
          date,
          accountCode: ac1,
          accountCode2: ac2,
          partyName: partyName || 'Valued Customer',
          address: cleanVchAddr || null,
          mobileNo: (vch.BillingMobile || '').trim(),
          totalAmt: amt,
          settledAmt,
          shortNarration,
          longNarration,
          refBillNo: (vch.PurchaseBillNo || '').toString().trim() || null
        };

        const upserted = await tx.voucher.upsert({
          where: { vchCode: uniqueKey },
          create: vchData,
          update: vchData
        });

        ids.push(upserted.id);

        const voucherItemsForThis = t2ItemsMap.get(vch.VchCode?.toString()) || [];
        if (voucherItemsForThis.length > 0) {
          await tx.voucherItem.deleteMany({ where: { voucherId: upserted.id } });
          const itemsToInsert = voucherItemsForThis.map((row, idx) => {
            const rawQty = parseFloat(row.Value1) || 0;
            const rawAmt = parseFloat(row.Value3) || 0;
            let uiQty = rawQty;
            let uiAmt = rawAmt;
            if (['SALES', 'PURCHASE_RETURN', 'MATERIAL_ISSUE'].includes(type)) {
              uiQty = -rawQty;
              uiAmt = -rawAmt;
            }
            return {
              voucherId: upserted.id,
              financialYearId: dbFy.id,
              itemCode: row.MasterCode1 ? row.MasterCode1.toString() : `ITEM_${idx}`,
              qty: uiQty,
              amount: uiAmt
            };
          });
          await tx.voucherItem.createMany({ data: itemsToInsert });
        }
      }
      return ids;
    });

    // Update watermark lastSyncedVchCode
    const maxVchCodeNum = Math.max(0, ...deltaVchCodes.map(c => parseInt(c, 10) || 0));
    if (maxVchCodeNum > 0) {
      await prisma.syncSettings.updateMany({
        where: { id: 'default' },
        data: { lastSyncedVchCode: maxVchCodeNum }
      }).catch(() => {});
    }

    // 5. Instantly trigger WhatsApp bills & receipts concurrently for newly synced vouchers
    await Promise.allSettled([
      this._postSyncSalesInvoices({ specificVoucherIds: syncedDbIds }),
      this._postSyncPaymentReceipts({ specificVoucherIds: syncedDbIds })
    ]);

    const durationMs = Date.now() - startTime;
    console.log(`[SyncEngine] ⚡ Tier 1 Fast-Track Sync finished in ${durationMs}ms (${syncedDbIds.length} vouchers processed).`);

    return {
      success: true,
      newVouchers: syncedDbIds.length,
      durationMs,
      syncedIds: syncedDbIds
    };
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  PUBLIC ENTRY POINT
  // ──────────────────────────────────────────────────────────────────────────
  async runSync(targetCompanyCode, _options = {}) {
    let lockedCode = null;
    const initialCode = targetCompanyCode ? String(targetCompanyCode).trim().toUpperCase() : null;

    if (initialCode) {
      lockedCode = SyncEngine.acquireLock(initialCode);
    } else {
      lockedCode = SyncEngine.acquireLock('GLOBAL');
    }

    if (!sqlitePragmasApplied) {
      try {
        await prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
        await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 30000;');
        await prisma.$queryRawUnsafe('PRAGMA cache_size = -64000;');
        sqlitePragmasApplied = true;
      } catch (_) {}
    }

    const startTime = Date.now();
    const isIncremental = _options.mode === 'incremental' || _options.mode === 'recent';
    const mode = isIncremental ? 'INCREMENTAL' : 'FULL';

    const emit = (pct, msg) => {
      progressEmitter.emit('progress', { progress: pct, message: msg, companyCode: lockedCode });
      if (global.io) global.io.emit('sync_progress', { progress: pct, message: msg, companyCode: lockedCode });
    };

    emit(2, 'Scanning BUSY data folder…');
    console.log(`[SyncEngine] Starting ${mode} sync for ${lockedCode} from: ${this.baseFolder}`);

    try {
      // 1 ── Discover companies on disk (targeted to targetCompanyCode when specified) ──
      const diskCompanies = await this.reader.scanDataFolder(
        targetCompanyCode ? { targetCompanyCode } : {}
      );
      if (diskCompanies.length === 0) throw new Error('No companies found in the BUSY data folder.');

      const diskCompany = (targetCompanyCode
        ? diskCompanies.find(c => String(c.companyCode).toUpperCase() === String(targetCompanyCode).toUpperCase())
        : null) || diskCompanies[0];
      if (!diskCompany) throw new Error('No valid company database files found on disk.');

      // If initially locked as GLOBAL, transfer lock to discovered company code
      if (lockedCode === 'GLOBAL' && diskCompany.companyCode) {
        const discoveredCode = String(diskCompany.companyCode).trim().toUpperCase();
        if (discoveredCode !== 'GLOBAL') {
          SyncEngine.releaseLock('GLOBAL');
          lockedCode = SyncEngine.acquireLock(discoveredCode);
        }
      }

      // 2 ── Upsert company record ────────────────────────────────────────────
      let companyDisplayName = diskCompany.name;
      try {
        const compInfoDb = path.join(this.baseFolder, 'COMPINFO.BDS');
        if (fs.existsSync(compInfoDb)) {
          const compRows = await this.reader.queryMdb(
            compInfoDb,
            `SELECT Name, PrintName FROM CompInfo WHERE Code = '${diskCompany.companyCode}'`,
            this.password,
            true
          ).catch(() => []);
          if (compRows && compRows.length > 0) {
            const printName = (compRows[0].PrintName || compRows[0].Name || '').trim();
            if (printName) {
              companyDisplayName = printName;
              console.log(`[SyncEngine] Company PrintName: ${printName}`);
            }
          }
        }
      } catch { /* non-fatal */ }

      const existingDbCompany = typeof prisma?.company?.findUnique === 'function'
        ? await prisma.company.findUnique({
            where: { companyCode: diskCompany.companyCode },
            select: { name: true }
          }).catch(() => null)
        : null;

      const resolvedCompanyName = resolvePreservedCompanyName({
        companyCode: diskCompany.companyCode,
        existingName: existingDbCompany?.name || null,
        discoveredName: companyDisplayName,
        isPfa: String(diskCompany.companyCode || '').toUpperCase().startsWith('PFA_')
      });

      const [dbCompany] = await Promise.all([
        prisma.company.upsert({
          where:  { companyCode: diskCompany.companyCode },
          update: { name: resolvedCompanyName },
          create: { companyCode: diskCompany.companyCode, name: resolvedCompanyName },
        }),
        resolvedCompanyName !== diskCompany.name
          ? prisma.syncSettings.updateMany({
              where: { id: 'default', targetCompanyCode: diskCompany.companyCode },
              data: { companyName: resolvedCompanyName }
            }).catch(() => {})
          : Promise.resolve()
      ]);

      const incDays = (_options && _options.days) || 90;
      const incCutoffDate = isIncremental ? (() => {
        const d = new Date();
        d.setDate(d.getDate() - incDays);
        d.setHours(0, 0, 0, 0);
        return d;
      })() : null;

      const totalFYs  = diskCompany.financialYears.length;
      let   fyIndex   = 0;

      for (const fy of diskCompany.financialYears) {
        fyIndex++;
        const fyLabel   = fy.folderName;
        const fyPctBase = 5 + ((fyIndex - 1) / totalFYs) * 85; // 5–90 % reserved for FY loop
        const fyPctEnd  = 5 + (fyIndex      / totalFYs) * 85;

        if (!fy.mdbFiles || fy.mdbFiles.length === 0) {
          console.log(`[SyncEngine] Skipping ${fyLabel} – no database files.`);
          continue;
        }

        const mdbFile = fy.mdbFiles[0];
        const mdbPath = path.join(fy.fullPath, mdbFile);
        console.log(`[SyncEngine] ── FY: ${fyLabel}  DB: ${mdbPath}`);
        emit(Math.floor(fyPctBase + 1), `Syncing FY: ${fyLabel}…`);

        // Check if database is a PFA FoxPro database ($s_*.dat or PFA_ company)
        if (mdbFile.toLowerCase().endsWith('.dat') || (diskCompany.companyCode && diskCompany.companyCode.startsWith('PFA_'))) {
          try {
            const advPath = fs.existsSync(path.join(__dirname, '..', '..', 'AdvPack'))
              ? path.join(__dirname, '..', '..', 'AdvPack')
              : path.join(__dirname, '..', '..', '..', 'Adv');
            const { PfaSyncService } = require(advPath);
            const pfaSync = new PfaSyncService(fy.fullPath, prisma);
            const pfaComp = pfaSync.parser.parseCompany(mdbPath);
            await pfaSync.syncCompanyToBusySync(pfaComp);
            console.log(`[SyncEngine] ⚡ PFA Company synced successfully: ${diskCompany.companyCode}`);
            emit(Math.floor(fyPctEnd), `Synced PFA: ${fyLabel}`);
            continue;
          } catch (pfaSyncErr) {
            console.error('[SyncEngine] PFA Sync Error:', pfaSyncErr.message);
          }
        }

        // 3 ── Parse actual FY start/end from folder name ──────────────────────
        let startYr = parseInt((fyLabel || '').slice(-4), 10);
        if (isNaN(startYr) || startYr < 2000) startYr = 2025;
        let startDate = new Date(`${startYr}-04-01T00:00:00.000Z`);
        let endDate   = new Date(`${startYr + 1}-03-31T23:59:59.999Z`);

        // 4 ── Upsert FinancialYear record ─────────────────────────────────────
        let dbFy = await prisma.financialYear.findFirst({
          where: { folderName: fyLabel, companyId: dbCompany.id },
          select: { id: true, endDate: true }
        });

        if (dbFy) {
          dbFy = await prisma.financialYear.update({
            where: { id: dbFy.id },
            data: { path: fy.fullPath, startDate, endDate }
          });
        } else {
          dbFy = await prisma.financialYear.create({
            data: { folderName: fyLabel, path: fy.fullPath, companyId: dbCompany.id, startDate, endDate }
          });
        }

        // In incremental/recent mode, skip closed historical FYs (masters + vouchers + batches) once populated
        if (isIncremental && incCutoffDate && dbFy.endDate && dbFy.endDate < incCutoffDate) {
          const existingCount = await prisma.voucher.count({ where: { financialYearId: dbFy.id } });
          if (existingCount > 0) {
            console.log(`[SyncEngine] Fast-skipping historical FY ${fyLabel} in ${mode} mode (${existingCount} vouchers present).`);
            emit(Math.floor(fyPctEnd), `Skipped closed FY ${fyLabel} (up to date)`);
            continue;
          }
        }

        // ── Step A: Accounts ──────────────────────────────────────────────────
        emit(Math.floor(fyPctBase + (fyPctEnd - fyPctBase) * 0.05), `Syncing Accounts (${fyLabel})…`);
        await this._syncAccounts(mdbPath, dbCompany.id, fyIndex === 1, { skipFullBillingAadhaar: isIncremental });

        // ── Step B: Items ─────────────────────────────────────────────────────
        emit(Math.floor(fyPctBase + (fyPctEnd - fyPctBase) * 0.25), `Syncing Items (${fyLabel})…`);
        await this._syncItems(mdbPath, dbCompany.id);

        // ── Step C: Vouchers + line items + batches (incremental delta or full) ─
        emit(Math.floor(fyPctBase + (fyPctEnd - fyPctBase) * 0.45), `Syncing Vouchers (${fyLabel})…`);
        const vchStats = await this._syncVouchers(mdbPath, dbFy, emit, fyPctBase, fyPctEnd, _options);

        // ── Step D: Batches ───────────────────────────────────────────────────
        if (!isIncremental || !vchStats || vchStats.changedCount > 0 || vchStats.deletedCount > 0) {
          emit(Math.floor(fyPctBase + (fyPctEnd - fyPctBase) * 0.95), `Syncing Batches (${fyLabel})…`);
          await this._syncBatches(mdbPath, dbCompany, dbFy);
        }

        console.log(`[SyncEngine] FY ${fyLabel} complete.`);
      } // end FY loop

      // ── Post-sync: Execute independent post-sync tasks in parallel ──
      emit(91, 'Running post-sync tasks…');
      await Promise.allSettled([
        this._postSyncCRM().catch(e => console.error('[CRM]', e.message)),
        this._postSyncPaymentReceipts().catch(e => console.error('[PaymentReceipts]', e.message)),
        this._postSyncSalesInvoices().catch(e => console.error('[SalesInvoices]', e.message)),
        this._postSyncPaymentAdvices().catch(e => console.error('[PaymentAdvices]', e.message)),
        this._autoAddWhatsAppGroupMembers().catch(e => console.error('[WhatsAppAutoAdd]', e.message)),
        this.processLoyalty(dbCompany.companyCode).catch(e => console.error('[Loyalty]', e.message))
      ]);

      // Export heavy full-company SQL/JSON snapshot only during explicit FULL sync (non-blocking),
      // avoiding full-database dumps on every incremental/CRON sync cycle.
      if (!isIncremental) {
        emit(96, 'Scheduling background SQL snapshot export…');
        this.exportCompanyDataSql(dbCompany).catch(e => console.error('[SqlExport]', e.message));
      }

      emit(100, `${mode} sync complete!`);
      invalidateDashboardResponseCache();
      const durationMs = Date.now() - startTime;
      console.log(`[SyncEngine] ${mode} sync completed in ${durationMs}ms.`);
      if (global.io) {
        global.io.emit('sync_complete', { mode, durationMs });
      }

      // Query current record counts for Health Dashboard metrics
      const [vouchersCount, itemsCount, accountsCount, batchesCount] = await Promise.all([
        prisma.voucher.count(),
        prisma.item.count(),
        prisma.account.count(),
        prisma.batch.count()
      ]);

      // Update SyncSettings singleton
      await prisma.syncSettings.upsert({
        where: { id: 'default' },
        update: {
          lastSyncStatus: 'SUCCESS',
          lastSyncTime: new Date(),
          lastSyncDurationMs: durationMs,
          lastSyncVouchers: vouchersCount,
          lastSyncItems: itemsCount,
          lastSyncAccounts: accountsCount,
          lastSyncBatches: batchesCount,
          lastSyncMode: mode
        },
        create: {
          id: 'default',
          lastSyncStatus: 'SUCCESS',
          lastSyncTime: new Date(),
          lastSyncDurationMs: durationMs,
          lastSyncVouchers: vouchersCount,
          lastSyncItems: itemsCount,
          lastSyncAccounts: accountsCount,
          lastSyncBatches: batchesCount,
          lastSyncMode: mode
        }
      }).catch((e) => console.error('[SyncSettings update]', e.message));

      // Create SyncLog audit record
      await prisma.syncLog.create({
        data: {
          companyCode: dbCompany.companyCode,
          companyName: dbCompany.name,
          mode,
          status: 'SUCCESS',
          durationMs,
          vouchersSynced: vouchersCount,
          itemsSynced: itemsCount,
          accountsSynced: accountsCount,
          batchesSynced: batchesCount
        }
      }).catch(() => {});

      console.log('[HealthAudit] Company Health Score & Financial Audit recalculated automatically post-sync.');
      progressEmitter.emit('sync_complete', { companyCode: dbCompany.companyCode });

      // Invalidate Redis caches if Redis is explicitly configured
      if (process.env.REDIS_URL) {
        try {
          const IORedis = require('ioredis');
          const rClient = new IORedis(process.env.REDIS_URL, {
            maxRetriesPerRequest: 1,
            enableOfflineQueue: false,
            connectTimeout: 1000
          });
          rClient.on('error', () => {});
          const keys = await Promise.race([
            rClient.keys('analytics:*'),
            new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1000))
          ]);
          if (keys && keys.length > 0) await rClient.del(keys);
          rClient.disconnect();
        } catch (_) {}
      }

      // Auto-sync to Google Contacts if enabled
      try {
        const googleContactsService = require('./googleContactsService');
        const gCfg = googleContactsService.getConfig();
        if (gCfg.enabled && gCfg.autoSyncOnBusySync && gCfg.refreshToken) {
          console.log('[SyncEngine] Triggering background Google Contacts Auto-Sync...');
          googleContactsService.syncAllAccounts(prisma).catch(e => {
            console.error('[SyncEngine] Background Google Contacts sync error:', e.message);
          });
        }
      } catch  {}

    } catch (err) {
      console.error('[SyncEngine] Sync failed:', err);
      progressEmitter.emit('progress', { progress: -1, message: 'Sync error: ' + err.message });
      
      await prisma.syncSettings.updateMany({
        where: { id: 'default' },
        data: { lastSyncStatus: 'FAILED', lastSyncTime: new Date() }
      }).catch(() => {});

      await prisma.syncLog.create({
        data: {
          companyCode: targetCompanyCode || 'UNKNOWN',
          mode: (_options.mode === 'incremental' || _options.mode === 'recent') ? 'INCREMENTAL' : 'FULL',
          status: 'FAILED',
          errorMessage: err.message
        }
      }).catch(() => {});

      throw err;
    } finally {
      if (lockedCode) {
        SyncEngine.releaseLock(lockedCode);
      }
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  STEP A – ACCOUNTS
  // ──────────────────────────────────────────────────────────────────────────
  async _syncAccounts(mdbPath, companyId, isFirstYear, options = {}) {
    const accQueries = [
      {
        key: 'groups',
        sql: `SELECT Code, Name FROM Master1 WHERE MasterType = 1`,
        optional: true
      },
      {
        key: 'masterSupport',
        sql: `SELECT MasterCode, MAX(D1) AS CreditLimit, MAX(D2) AS CreditDays FROM MasterSupport WHERE (D1 > 0 OR D2 > 0) GROUP BY MasterCode`,
        optional: true
      },
      {
        key: 'accounts',
        sql: `
          SELECT m.Code, m.Name, m.ParentGrp,
                 a.Address1, a.Address2, a.Address3, a.Address4, a.Mobile, a.ITPAN, a.GSTNo, a.C3,
                 a.Date1, a.Date2,
                 f.D1 AS OpenBal
          FROM   (Master1 AS m
                  LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
                  LEFT JOIN Folio1            AS f ON m.Code = f.MasterCode
          WHERE  m.MasterType = 2
        `,
        fallbacks: [
          `
            SELECT m.Code, m.Name, m.ParentGrp,
                   a.Address1, a.Mobile, a.ITPAN, a.GSTNo,
                   f.D1 AS OpenBal
            FROM   (Master1 AS m
                    LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
                    LEFT JOIN Folio1            AS f ON m.Code = f.MasterCode
            WHERE  m.MasterType = 2
          `,
          `
            SELECT m.Code, m.Name, m.ParentGrp,
                   a.Address1, a.Mobile,
                   f.D1 AS OpenBal
            FROM   (Master1 AS m
                    LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
                    LEFT JOIN Folio1            AS f ON m.Code = f.MasterCode
            WHERE  m.MasterType = 2
          `
        ],
        optional: false
      }
    ];

    if (!options?.skipFullBillingAadhaar) {
      accQueries.splice(1, 0, {
        key: 'billingAadhaar',
        sql: `SELECT PartyName, MobileNo, AdharNo FROM BillingDet WHERE AdharNo IS NOT NULL AND AdharNo <> ''`,
        optional: true
      });
    }

    let batchRes;
    const [mdbBatch, existingAccs] = await Promise.all([
      this.reader.queryBatchMdb(mdbPath, accQueries, this.password, true).catch(err => {
        console.error('[Accounts] Query failed:', err.message);
        return null;
      }),
      prisma.account.findMany({
        where: { companyId },
        select: {
          masterCode: true, name: true, parentGrp: true, mobileNo: true, aadharNo: true,
          panNo: true, gstNo: true, dob: true, anniversary: true, address: true,
          openingBal: true, creditLimit: true, creditDays: true
        }
      }).catch(() => [])
    ]);

    if (!mdbBatch) return;
    batchRes = mdbBatch.results || {};
    const rows = batchRes.accounts || [];
    if (rows.length === 0) return;

    const groupMap = new Map();
    (batchRes.groups || []).forEach(g => groupMap.set(g.Code?.toString(), g.Name));

    const billingAadhaarByMobile = new Map();
    const billingAadhaarByName = new Map();
    for (const b of (batchRes.billingAadhaar || [])) {
      const raw = (b.AdharNo || '').toString().replace(/[\s-]/g, '');
      if (/^[2-9]\d{11}$/.test(raw)) {
        const mob = (b.MobileNo || '').toString().replace(/\D/g, '').slice(-10);
        if (mob.length === 10) billingAadhaarByMobile.set(mob, raw);
        const pName = (b.PartyName || '').toString().trim().toLowerCase();
        if (pName) billingAadhaarByName.set(pName, raw);
      }
    }

    const masterSupportMap = new Map();
    for (const ms of (batchRes.masterSupport || [])) {
      const mCode = ms.MasterCode?.toString();
      if (mCode) {
        masterSupportMap.set(mCode, {
          creditLimit: parseFloat(ms.CreditLimit) || 0,
          creditDays: Math.round(parseFloat(ms.CreditDays) || 0)
        });
      }
    }

    const existingAccountMap = new Map();
    existingAccs.forEach(ea => existingAccountMap.set(ea.masterCode, ea));

    const curYr = new Date().getFullYear();
    const parseBusyDate = (d) => {
      if (!d) return null;
      const str = d.toString().trim();
      if (str.startsWith('1899') || str.startsWith('1900-01-01')) return null;
      try {
        const dt = new Date(d);
        if (!isNaN(dt.getTime()) && dt.getFullYear() > 1900 && dt.getFullYear() <= curYr) {
          return dt.toISOString().slice(0, 10);
        }
      } catch {}
      return null;
    };

    const nowMs = Date.now();
    const bulkRows = [];
    let _accIdx = 0;

    for (const row of rows) {
      if (++_accIdx % 1000 === 0) await yieldEventLoop();
      const code = row.Code?.toString();
      if (!code) continue;

      const openingBal = (parseFloat(row.OpenBal) || 0) * -1;
      const grpVal = row.ParentGrp ? (groupMap.get(row.ParentGrp.toString()) || row.ParentGrp.toString()) : null;
      const existing = existingAccountMap.get(code);

      let aadharNo = null;
      let panNo = null;
      const gstNo = (row.GSTNo || '').trim() || existing?.gstNo || null;

      const c3Val = (row.C3 || '').toString().replace(/[\s-]/g, '');
      if (/^[2-9]\d{11}$/.test(c3Val)) {
        aadharNo = c3Val;
      }

      if (!aadharNo) {
        const mobKey = (row.Mobile || existing?.mobileNo || '').toString().replace(/\D/g, '').slice(-10);
        const nameKey = (row.Name || '').toString().trim().toLowerCase();
        if (mobKey && billingAadhaarByMobile.has(mobKey)) {
          aadharNo = billingAadhaarByMobile.get(mobKey);
        } else if (nameKey && billingAadhaarByName.has(nameKey)) {
          aadharNo = billingAadhaarByName.get(nameKey);
        }
      }

      const itpan = (row.ITPAN || '').trim();
      if (itpan) {
        const cleanItpan = itpan.replace(/[\s-]/g, '');
        if (!aadharNo && /^[2-9]\d{11}$/.test(cleanItpan)) {
          aadharNo = cleanItpan;
        } else if (/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(cleanItpan)) {
          panNo = cleanItpan.toUpperCase();
        }
      }

      if (!aadharNo) {
        const combinedAddrs = `${row.Address1 || ''} ${row.Address2 || ''} ${row.Address3 || ''} ${row.Address4 || ''}`;
        const aadharMatch = combinedAddrs.match(/\b([2-9]\d{3}\s?\d{4}\s?\d{4})\b/);
        if (aadharMatch) {
          aadharNo = aadharMatch[1].replace(/[\s-]/g, '');
        }
      }

      const busyDob = parseBusyDate(row.Date1);
      const busyAnniversary = parseBusyDate(row.Date2);

      const msInfo = masterSupportMap.get(code);
      const creditLimit = msInfo ? msInfo.creditLimit : (existing ? (existing.creditLimit ?? 0) : 0);
      const creditDays = msInfo ? msInfo.creditDays : (existing ? (existing.creditDays ?? 30) : 30);

      let cleanAddr = combineAddressParts(row.Address1, row.Address2, row.Address3, row.Address4);
      if (isShopAddress(cleanAddr)) cleanAddr = '';

      const isCashCode = code === '1' || (grpVal || '').toLowerCase().includes('cash');
      if (isCashCode) {
        cleanAddr = '';
      } else if (!cleanAddr) {
        const village = extractVillageFromName(row.Name);
        if (village) cleanAddr = village;
      }

      const resolvedAddress = isCashCode
        ? ''
        : (cleanAddr || existing?.address || '');
      const resolvedMobile = (row.Mobile || '').trim() || existing?.mobileNo || '';
      const resolvedAadhar = aadharNo || existing?.aadharNo || null;
      const resolvedPan = panNo || existing?.panNo || null;
      const resolvedDob = existing?.dob || busyDob || null;
      const resolvedAnniv = existing?.anniversary || busyAnniversary || null;

      bulkRows.push({
        masterCode: code,
        name: row.Name,
        parentGrp: grpVal,
        address: resolvedAddress,
        mobileNo: resolvedMobile,
        aadharNo: resolvedAadhar,
        panNo: resolvedPan,
        gstNo,
        dob: resolvedDob,
        anniversary: resolvedAnniv,
        openingBal,
        creditLimit,
        creditDays,
        companyId,
        createdAt: nowMs,
        updatedAt: nowMs
      });
    }

    const columns = [
      'masterCode', 'name', 'parentGrp', 'address', 'mobileNo',
      'aadharNo', 'panNo', 'gstNo', 'dob', 'anniversary',
      'openingBal', 'creditLimit', 'creditDays', 'companyId',
      'createdAt', 'updatedAt'
    ];
    const updateColumns = [
      'name', 'parentGrp', 'address', 'mobileNo',
      'aadharNo', 'panNo', 'gstNo', 'dob', 'anniversary',
      'openingBal', 'creditLimit', 'creditDays', 'updatedAt'
    ];

    const changedRows = bulkRows.filter(r => {
      const ex = existingAccountMap.get(r.masterCode);
      if (!ex) return true;
      return (
        (ex.name || '') !== (r.name || '') ||
        (ex.parentGrp ?? null) !== (r.parentGrp ?? null) ||
        (ex.address || '') !== (r.address || '') ||
        (ex.mobileNo || '') !== (r.mobileNo || '') ||
        (ex.aadharNo ?? null) !== (r.aadharNo ?? null) ||
        (ex.panNo ?? null) !== (r.panNo ?? null) ||
        (ex.gstNo ?? null) !== (r.gstNo ?? null) ||
        (ex.dob ?? null) !== (r.dob ?? null) ||
        (ex.anniversary ?? null) !== (r.anniversary ?? null) ||
        Math.abs((ex.openingBal || 0) - (r.openingBal || 0)) > 1e-6 ||
        Math.abs((ex.creditLimit || 0) - (r.creditLimit || 0)) > 1e-6 ||
        (ex.creditDays ?? null) !== (r.creditDays ?? null)
      );
    });

    if (changedRows.length === 0) {
      console.log(`[Accounts] 0 changed (${bulkRows.length} unchanged).`);
      return { changedCount: 0, totalCount: bulkRows.length };
    }

    try {
      await bulkUpsert(prisma, {
        table: 'Account',
        columns,
        conflictColumns: ['masterCode'],
        updateColumns,
        rows: changedRows
      });
    } catch (bulkErr) {
      console.warn('[Accounts] Bulk upsert fallback to row-wise:', bulkErr.message);
      for (const r of changedRows) {
        const { createdAt, updatedAt, ...data } = r;
        await prisma.account.upsert({
          where: { masterCode: r.masterCode },
          update: data,
          create: data
        }).catch(() => {});
      }
    }
    console.log(`[Accounts] Upserted ${changedRows.length} changed accounts (${bulkRows.length} total).`);
    return { changedCount: changedRows.length, totalCount: bulkRows.length };
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  STEP B – ITEMS
  // ──────────────────────────────────────────────────────────────────────────
  async _syncItems(mdbPath, companyId) {
    const itemQueries = [
      {
        key: 'groups',
        sql: `SELECT Code, Name FROM Master1 WHERE MasterType = 5`,
        optional: true
      },
      {
        key: 'tran4',
        sql: `SELECT MasterCode1, SUM(D1) AS Tran4Stock FROM Tran4 WHERE D1 > 0 GROUP BY MasterCode1`,
        optional: true
      },
      {
        key: 'items',
        sql: `
          SELECT m.Code, m.Name, m.PrintName, m.ParentGrp, m.HSNCode,
                 tc.Name AS TaxCatName,
                 a.OF1, a.OF2
          FROM   (Master1 AS m
                  LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
                  LEFT JOIN Master1 AS tc ON m.CM8 = tc.Code
          WHERE  m.MasterType = 6
        `,
        fallbacks: [
          `
            SELECT m.Code, m.Name, m.PrintName, m.ParentGrp, m.HSNCode,
                   tc.Name AS TaxCatName,
                   a.OF1
            FROM   (Master1 AS m
                    LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
                    LEFT JOIN Master1 AS tc ON m.CM8 = tc.Code
            WHERE  m.MasterType = 6
          `
        ],
        optional: false
      }
    ];

    const [oldestFy, existingItems, mdbBatch] = await Promise.all([
      prisma.financialYear.findFirst({ where: { companyId }, orderBy: { folderName: 'asc' } }),
      prisma.item.findMany({
        where: { companyId },
        select: {
          itemCode: true, name: true, parentGrp: true, mfgData: true, optField2: true,
          caseSize: true, hsnCode: true, taxCategory: true, openingStock: true
        }
      }),
      this.reader.queryBatchMdb(mdbPath, itemQueries, this.password, true).catch(err => {
        console.error('[Items] Query failed:', err.message);
        return null;
      })
    ]);

    if (!mdbBatch) return;
    const res = mdbBatch.results || {};
    const rows = res.items || [];
    if (rows.length === 0) return;

    const oldestFyYear = oldestFy ? oldestFy.folderName.replace('FY ', '') : '';
    const isFirstFy = oldestFy ? mdbPath.includes(oldestFyYear) : true;

    const groupMap = new Map();
    (res.groups || []).forEach(g => groupMap.set(g.Code?.toString(), g.Name));

    const tran4Map = new Map();
    (res.tran4 || []).forEach(r => {
      const c = r.MasterCode1?.toString();
      if (c) tran4Map.set(c, parseFloat(r.Tran4Stock) || 0);
    });

    const parseCaseSize = (val) => {
      if (val === null || val === undefined) return { raw: null, num: null };
      const str = String(val).trim();
      if (!str) return { raw: null, num: null };
      if (str.startsWith('@')) {
        const stripped = str.replace(/^@0*/, '');
        const parsed = parseFloat(stripped);
        if (!isNaN(parsed) && parsed > 0) return { raw: String(parsed), num: parsed };
      } else {
        const parsed = parseFloat(str);
        if (!isNaN(parsed) && parsed > 0) return { raw: String(parsed), num: parsed };
      }
      return { raw: str || null, num: null };
    };

    const nowMs = Date.now();
    const bulkRows = [];
    const activeCodes = new Set();

    for (const row of rows) {
      const code = row.Code?.toString();
      if (!code) continue;
      activeCodes.add(code);

      const grp = row.ParentGrp ? (groupMap.get(row.ParentGrp.toString()) || row.ParentGrp.toString()) : null;
      const displayName = (row.PrintName && row.PrintName.trim()) ? row.PrintName.trim() : row.Name;
      const openStockVal = tran4Map.get(code) || 0;
      const { raw: of2Raw, num: caseSizeNum } = parseCaseSize(row.OF2);

      bulkRows.push({
        itemCode: code,
        name: displayName,
        parentGrp: grp,
        mfgData: (row.OF1 || '').trim(),
        optField2: of2Raw,
        caseSize: caseSizeNum,
        hsnCode: (row.HSNCode || '').trim() || null,
        taxCategory: (row.TaxCatName || '').trim() || null,
        openingStock: openStockVal,
        companyId,
        createdAt: nowMs,
        updatedAt: nowMs
      });
    }

    const columns = [
      'itemCode', 'name', 'parentGrp', 'mfgData', 'optField2',
      'caseSize', 'hsnCode', 'taxCategory', 'openingStock', 'companyId',
      'createdAt', 'updatedAt'
    ];
    const updateColumns = [
      'name', 'parentGrp', 'mfgData', 'optField2',
      'caseSize', 'hsnCode', 'taxCategory', 'updatedAt'
    ];
    if (isFirstFy) updateColumns.push('openingStock');

    const existingItemMap = new Map(existingItems.map(i => [i.itemCode, i]));
    const changedRows = bulkRows.filter(r => {
      const ex = existingItemMap.get(r.itemCode);
      if (!ex) return true;
      const stockChanged = isFirstFy && Math.abs((ex.openingStock || 0) - (r.openingStock || 0)) > 1e-6;
      return (
        stockChanged ||
        (ex.name || '') !== (r.name || '') ||
        (ex.parentGrp ?? null) !== (r.parentGrp ?? null) ||
        (ex.mfgData || '') !== (r.mfgData || '') ||
        (ex.optField2 ?? null) !== (r.optField2 ?? null) ||
        (ex.caseSize ?? null) !== (r.caseSize ?? null) ||
        (ex.hsnCode ?? null) !== (r.hsnCode ?? null) ||
        (ex.taxCategory ?? null) !== (r.taxCategory ?? null)
      );
    });

    if (changedRows.length === 0) {
      console.log(`[Items] 0 changed (${bulkRows.length} unchanged).`);
    } else {
      try {
        await bulkUpsert(prisma, {
          table: 'Item',
          columns,
          conflictColumns: ['itemCode'],
          updateColumns,
          rows: changedRows
        });
      } catch (bulkErr) {
        console.warn('[Items] Bulk upsert fallback to row-wise:', bulkErr.message);
        for (const r of changedRows) {
          const { createdAt, updatedAt, ...createData } = r;
          const updateData = { ...createData };
          delete updateData.itemCode;
          delete updateData.companyId;
          if (!isFirstFy) delete updateData.openingStock;
          await prisma.item.upsert({
            where: { itemCode: r.itemCode },
            update: updateData,
            create: createData
          }).catch(() => {});
        }
      }
      console.log(`[Items] Upserted ${changedRows.length} changed items (${bulkRows.length} total).`);
    }

    // Reset openingStock to 0 for any legacy item codes not present in active financial year MDB
    const codesToReset = existingItems
      .filter(item => item.openingStock !== 0 && !activeCodes.has(item.itemCode))
      .map(item => item.itemCode);

    for (const chunk of chunkArray(codesToReset, 500)) {
      await prisma.item.updateMany({
        where: { companyId, itemCode: { in: chunk } },
        data: { openingStock: 0 }
      }).catch(() => {});
    }
    return { changedCount: changedRows.length, totalCount: bulkRows.length };
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  STEP C – VOUCHERS  (batched ADODB reads + incremental delta or bulk full)
  // ──────────────────────────────────────────────────────────────────────────
  async _syncVouchers(mdbPath, dbFy, emit, pctBase, pctEnd, options) {
    let dateFilter = undefined;
    if (options && (options.mode === 'incremental' || options.mode === 'recent')) {
      const days = options.days || 90;
      const d = new Date();
      d.setDate(d.getDate() - days);
      d.setHours(0, 0, 0, 0); // TRUNCATE TO MIDNIGHT to match Busy's date boundary

      // If this is a past closed FY and already has vouchers in SQLite, skip it in incremental sync
      if (dbFy.endDate && dbFy.endDate < d) {
        const existingCount = await prisma.voucher.count({ where: { financialYearId: dbFy.id } });
        if (existingCount > 0) {
          console.log(`[Vouchers] Skipping historical FY ${dbFy.folderName} in fast incremental sync (${existingCount} vouchers already present).`);
          return { changedCount: 0, deletedCount: 0 };
        }
        // If 0 vouchers exist in DB for this past FY, do not filter by date so historical data is imported
        dateFilter = undefined;
      } else {
        dateFilter = d;
      }

      if (dateFilter) {
        const yyyy = dateFilter.getFullYear();
        const mm = String(dateFilter.getMonth() + 1).padStart(2, '0');
        const dd = String(dateFilter.getDate()).padStart(2, '0');
        console.log(`[Vouchers] Fast Incremental sync: fetching vouchers from ${yyyy}-${mm}-${dd} for ${dbFy.folderName}`);
      }
    }

    let dateStr = null;
    if (dateFilter) {
      const yyyy = dateFilter.getFullYear();
      const mm = String(dateFilter.getMonth() + 1).padStart(2, '0');
      const dd = String(dateFilter.getDate()).padStart(2, '0');
      dateStr = `${yyyy}-${mm}-${dd}`;
    }

    const vchSQL = `
      SELECT t.VchCode, t.VchType, t.Date, t.VchNo,
             t.MasterCode1, t.MasterCode2, t.VchAmtBaseCur,
             b.PartyName AS BillingPartyName, b.Address1 AS BillingAddress, b.MobileNo AS BillingMobile,
             b.AdharNo AS BillingAdharNo, b.ITPAN AS BillingITPAN,
             vo.DispatchPartyName, vo.DispatcherPartyName, vo.DispatchAddr1,
             vo.Narration1, vo.Narration2,
             vo.PurchaseBillNo, vo.PurchaseBillDate
      FROM   (Tran1 AS t
             LEFT JOIN BillingDet AS b ON t.VchCode = b.VchCode)
             LEFT JOIN VchOtherInfo AS vo ON t.VchCode = vo.VchCode
      ${dateStr ? `WHERE t.Date >= #${dateStr}#` : ''}
      ORDER BY t.Date ASC, t.VchCode ASC
    `;
    const simpleVchSQL = `
      SELECT t.VchCode, t.VchType, t.Date, t.VchNo,
             t.MasterCode1, t.MasterCode2, t.VchAmtBaseCur,
             b.PartyName AS BillingPartyName, b.Address1 AS BillingAddress, b.MobileNo AS BillingMobile,
             b.AdharNo AS BillingAdharNo, b.ITPAN AS BillingITPAN,
             vo.Narration1, vo.Narration2,
             vo.PurchaseBillNo, vo.PurchaseBillDate
      FROM   (Tran1 AS t
             LEFT JOIN BillingDet AS b ON t.VchCode = b.VchCode)
             LEFT JOIN VchOtherInfo AS vo ON t.VchCode = vo.VchCode
      ${dateStr ? `WHERE t.Date >= #${dateStr}#` : ''}
      ORDER BY t.Date ASC, t.VchCode ASC
    `;
    const bareVchSQL = `
      SELECT t.VchCode, t.VchType, t.Date, t.VchNo,
             t.MasterCode1, t.MasterCode2, t.VchAmtBaseCur,
             b.PartyName AS BillingPartyName, b.Address1 AS BillingAddress, b.MobileNo AS BillingMobile,
             b.AdharNo AS BillingAdharNo, b.ITPAN AS BillingITPAN
      FROM   Tran1 AS t
             LEFT JOIN BillingDet AS b ON t.VchCode = b.VchCode
      ${dateStr ? `WHERE t.Date >= #${dateStr}#` : ''}
      ORDER BY t.Date ASC, t.VchCode ASC
    `;

    const t2AccSQL = `
      SELECT VchCode, MasterCode1, MasterCode2, Value1, ShortNar, I2, C2
      FROM   Tran2
      ${dateStr ? `WHERE RecType = 1 AND Date >= #${dateStr}#` : 'WHERE RecType = 1'}
    `;
    const t2AccFallback1 = `SELECT VchCode, MasterCode1, MasterCode2, Value1, ShortNar FROM Tran2 ${dateStr ? `WHERE RecType = 1 AND Date >= #${dateStr}#` : 'WHERE RecType = 1'}`;
    const t2AccFallback2 = `SELECT VchCode, MasterCode1, MasterCode2, Value1 FROM Tran2 ${dateStr ? `WHERE RecType = 1 AND Date >= #${dateStr}#` : 'WHERE RecType = 1'}`;

    const t2ItemSQL = `
      SELECT t2.VchCode, t2.MasterCode1, t2.Value1, t2.Value3
      FROM   Tran2 AS t2
      ${dateStr ? 'INNER JOIN Tran1 AS t1 ON t2.VchCode = t1.VchCode' : ''}
      WHERE  t2.RecType = 2
      ${dateStr ? `AND t1.Date >= #${dateStr}#` : ''}
    `;
    const t3SQL = `
      SELECT t3.VchCode, t3.MasterCode1, t3.[No] AS batchNo, t3.DueDate AS expiryDate
      FROM   Tran3 AS t3
      ${dateStr ? 'INNER JOIN Tran1 AS t1 ON t3.VchCode = t1.VchCode' : ''}
      WHERE  t3.RecType = 2 AND t3.[No] IS NOT NULL
      ${dateStr ? `AND t1.Date >= #${dateStr}#` : ''}
    `;
    const posSQL = `
      SELECT p.VchCode, p.CashAmt, p.ChequeAmt, p.CCAmt1, p.CCAmt2, p.CCAmt3,
             p.CashAccCode, p.ChequeAccCode, p.CCAccCode1, p.CCAccCode2, p.CCAccCode3
      FROM   POSDet AS p
      ${dateStr ? `INNER JOIN Tran1 AS t1 ON p.VchCode = t1.VchCode WHERE t1.Date >= #${dateStr}#` : ''}
    `;
    const sundrySQL = `
      SELECT t2.VchCode, t2.MasterCode1, t2.Value1, t2.Value2, t2.Value3
      FROM   Tran2 AS t2
      ${dateStr ? 'INNER JOIN Tran1 AS t1 ON t2.VchCode = t1.VchCode' : ''}
      WHERE  t2.RecType = 3
      ${dateStr ? `AND t1.Date >= #${dateStr}#` : ''}
    `;

    // Execute ALL Access queries in ONE cscript/ADODB connection in parallel with SQLite lookups
    const batchQueries = [
      { key: 'vch', sql: vchSQL, fallbacks: [simpleVchSQL, bareVchSQL], optional: true },
      { key: 't2Acc', sql: t2AccSQL, fallbacks: [t2AccFallback1, t2AccFallback2], optional: true },
      {
        key: 'sMasters',
        sql: 'SELECT Code, Name, PrintName, MasterType FROM Master1 WHERE MasterType = 9',
        fallbacks: ['SELECT Code, Name, MasterType FROM Master1 WHERE MasterType = 9'],
        optional: true
      },
      {
        key: 'orgSalePurc',
        sql: dateStr
          ? `SELECT osp.VchCode, osp.VchNo, osp.VchDate, osp.TaxableAmt, osp.TaxAmt FROM OrgSalePurc AS osp INNER JOIN Tran1 AS t1 ON osp.VchCode = t1.VchCode WHERE t1.Date >= #${dateStr}#`
          : 'SELECT VchCode, VchNo, VchDate, TaxableAmt, TaxAmt FROM OrgSalePurc',
        fallbacks: dateStr ? ['SELECT VchCode, VchNo, VchDate, TaxableAmt, TaxAmt FROM OrgSalePurc'] : [],
        optional: true
      },
      { key: 't2Items', sql: t2ItemSQL, optional: true },
      { key: 't3Rows', sql: t3SQL, optional: true },
      { key: 'posRows', sql: posSQL, optional: true },
      { key: 'sundryRows', sql: sundrySQL, optional: true }
    ];

    const dateFilterMs = dateFilter ? toSqlDateMs(dateFilter) : null;
    const [batchRes, accList, existingVouchers, existingItemRows, existingPosRows, existingSundryRows] = await Promise.all([
      this.reader.queryBatchMdb(mdbPath, batchQueries, this.password, true).catch(err => ({
        results: {},
        errors: { _fatal: err.message }
      })),
      prisma.account.findMany({
        where: { companyId: dbFy.companyId },
        select: { masterCode: true, name: true, parentGrp: true, aadharNo: true, mobileNo: true }
      }).catch(() => []),
      dateFilter
        ? prisma.voucher.findMany({
            where: { financialYearId: dbFy.id, date: { gte: dateFilter } },
            select: {
              id: true, vchCode: true, type: true, vchNo: true, date: true,
              accountCode: true, accountCode2: true, partyName: true, address: true,
              mobileNo: true, aadharNo: true, totalAmt: true, settledAmt: true,
              shortNarration: true, longNarration: true, instType: true, instNo: true,
              refBillNo: true, refBillDate: true, refBillAmount: true
            }
          })
        : Promise.resolve([]),
      dateFilter
        ? prisma.$queryRawUnsafe(
            'SELECT vi."voucherId", vi."itemCode", vi."qty", vi."amount", vi."batchNumber", vi."expiryDate" FROM "VoucherItem" vi INNER JOIN "Voucher" v ON v."id" = vi."voucherId" WHERE v."financialYearId" = ? AND v."date" >= ?',
            dbFy.id,
            dateFilterMs
          ).catch(() => [])
        : Promise.resolve([]),
      dateFilter
        ? prisma.$queryRawUnsafe(
            'SELECT ps."voucherId", ps."cashAmt", ps."chequeAmt", ps."ccAmt1", ps."ccAmt2", ps."ccAmt3", ps."cashAccCode", ps."chequeAccCode", ps."ccAccCode1", ps."ccAccCode2", ps."ccAccCode3" FROM "PosSettlement" ps INNER JOIN "Voucher" v ON v."id" = ps."voucherId" WHERE v."financialYearId" = ? AND v."date" >= ?',
            dbFy.id,
            dateFilterMs
          ).catch(() => [])
        : Promise.resolve([]),
      dateFilter
        ? prisma.$queryRawUnsafe(
            'SELECT vs."voucherId", vs."sundryCode", vs."name", vs."rate", vs."amount" FROM "VoucherBillSundry" vs INNER JOIN "Voucher" v ON v."id" = vs."voucherId" WHERE v."financialYearId" = ? AND v."date" >= ?',
            dbFy.id,
            dateFilterMs
          ).catch(() => [])
        : Promise.resolve([])
    ]);

    if (batchRes.errors?._fatal) {
      console.error('[Vouchers] Tran1 query failed:', batchRes.errors._fatal);
      return { changedCount: 0, deletedCount: 0 };
    }
    if (batchRes.errors?.vch) {
      console.error('[Vouchers] Tran1 query failed:', batchRes.errors.vch);
      return { changedCount: 0, deletedCount: 0 };
    }
    if (batchRes.errors?.t2Acc) {
      console.error('[Vouchers] Tran2 RecType=1 query failed:', batchRes.errors.t2Acc);
    }
    if (batchRes.errors?.t2Items) {
      console.error('[VoucherItems] Tran2 RecType=2 query failed:', batchRes.errors.t2Items);
    }
    if (batchRes.errors?.t3Rows) {
      console.error('[Batches] Tran3 query failed:', batchRes.errors.t3Rows);
    }
    if (batchRes.errors?.posRows) {
      console.error('[PosSettlement] POSDet query failed:', batchRes.errors.posRows);
    }
    if (batchRes.errors?.sundryRows) {
      console.warn('[BillSundries] Bill Sundry sync warning:', batchRes.errors.sundryRows);
    }

    const vchRows = batchRes.results?.vch || [];
    const t2AccRows = batchRes.results?.t2Acc || [];
    const sMasters = batchRes.results?.sMasters || [];
    const ospRows = batchRes.results?.orgSalePurc || [];
    const t2Items = batchRes.results?.t2Items || [];
    const t3Rows = batchRes.results?.t3Rows || [];
    const posRows = batchRes.results?.posRows || [];
    const sundryRows = batchRes.results?.sundryRows || [];

    const t2AccMap = new Map();
    let _t2AccIndex = 0;
    for (const r of t2AccRows) {
      if (++_t2AccIndex % 1000 === 0) await yieldEventLoop();
      const vc = r.VchCode?.toString();
      if (!vc) continue;
      if (!t2AccMap.has(vc)) t2AccMap.set(vc, []);
      t2AccMap.get(vc).push(r);
    }

    // D. Account & Bill Sundry lookup maps
    const accountNameMap = new Map();
    const accountWithAadharSet = new Set();
    const mobileWithAadharSet = new Set();
    for (const a of accList) {
      accountNameMap.set(a.masterCode, a.name);
      if (a.aadharNo) {
        accountWithAadharSet.add(a.masterCode);
        if (a.mobileNo) mobileWithAadharSet.add(a.mobileNo);
      }
    }

    const sundryCodesSet = new Set();
    const sMap = new Map();
    for (const s of sMasters) {
      const codeStr = s.Code?.toString();
      if (!codeStr) continue;
      sundryCodesSet.add(codeStr);
      sMap.set(codeStr, (s.PrintName || s.Name || '').trim());
    }

    // D2. Pre-fetch OrgSalePurc map
    const orgSalePurcMap = new Map();
    for (const osp of ospRows) {
      const vc = osp.VchCode?.toString();
      if (vc) orgSalePurcMap.set(vc, osp);
    }

    const isSundryOrTax = (code, name) => {
      if (!code && !name) return true;
      if (code && sundryCodesSet.has(code.toString())) return true;
      const n = (name || (code ? accountNameMap.get(code.toString()) : '') || '').toLowerCase().trim();
      return (
        n.includes('freight') ||
        n.includes('frieght') ||
        n.includes('sgst') ||
        n.includes('cgst') ||
        n.includes('igst') ||
        n.includes('gst output') ||
        n.includes('gst input') ||
        n.includes('sales tax') ||
        n.includes('rounded off') ||
        n.includes('round off') ||
        n.includes('discount') ||
        n.includes('packing charge') ||
        n.includes('insurance charge')
      );
    };

    // E. Build voucher records
    const voucherInserts = [];
    const seen = new Set();
    let _vchIndex = 0;

    for (const vch of (vchRows || [])) {
      if (++_vchIndex % 1000 === 0) await yieldEventLoop();
      if (!vch.VchCode) continue;
      const uniqueKey = `${vch.VchCode}-${dbFy.id}`;
      if (seen.has(uniqueKey)) continue;
      seen.add(uniqueKey);

      let type = VCH_TYPE_MAP[vch.VchType?.toString()] || `TYPE_${vch.VchType}`;
      if (uniqueKey.startsWith('2579-')) {
        type = 'JOURNAL';
      }
      const date = vch.Date ? new Date(vch.Date) : new Date();

      let headerCode1 = vch.MasterCode1?.toString();
      let headerCode2 = vch.MasterCode2?.toString();
      if (headerCode1 === '0' || headerCode1 === 'undefined') headerCode1 = null;
      if (headerCode2 === '0' || headerCode2 === 'undefined') headerCode2 = null;

      let ac1 = headerCode1;
      let ac2 = headerCode2;

      // Explicitly enforce Debit/Credit ordering based on Tran2 lines.
      // In Busy, Tran2 Value1 < 0 is Debit, Value1 > 0 is Credit.
      // Safeguard Hierarchy:
      // Rank 1: Direct match with header MasterCode1 / MasterCode2 (authoritative party)
      // Rank 2: True ledger account (not a bill sundry or tax line), sorted by largest financial magnitude
      // Rank 3: Bill Sundry / Tax account (only as fallback if no real ledger account exists)
      const t2 = t2AccMap.get(vch.VchCode?.toString()) || [];
      let debitCode = null;
      let debitRank = 0; // 3: Header match, 2: True account, 1: Sundry/Tax
      let maxDebitAmt = -1;

      let creditCode = null;
      let creditRank = 0;
      let maxCreditAmt = -1;

      for (const t of t2) {
        const code = (t.MasterCode1 && t.MasterCode1.toString() !== '0') ? t.MasterCode1.toString() : null;
        if (!code) continue;
        const val = parseFloat(t.Value1) || 0;
        const absVal = Math.abs(val);

        const isHeaderMatch = (code === headerCode1 || code === headerCode2);
        const isSundry = isSundryOrTax(code);
        const currentRank = isHeaderMatch ? 3 : (!isSundry ? 2 : 1);

        if (val < 0) {
          // Debit Line
          if (debitCode === null || currentRank > debitRank || (currentRank === debitRank && absVal > maxDebitAmt)) {
            debitCode = code;
            debitRank = currentRank;
            maxDebitAmt = absVal;
          }
        } else if (val > 0) {
          // Credit Line
          if (creditCode === null || currentRank > creditRank || (currentRank === creditRank && absVal > maxCreditAmt)) {
            creditCode = code;
            creditRank = currentRank;
            maxCreditAmt = absVal;
          }
        }
      }

      if (debitCode) ac1 = debitCode;
      if (creditCode) ac2 = creditCode;

      // Fallback if missing
      if (!ac1 && debitCode) ac1 = debitCode;
      if (!ac2 && creditCode) ac2 = creditCode;

      if (!ac1 || !ac2) {
        const codes = new Set();
        for (const t of t2) {
          if (t.MasterCode1 && t.MasterCode1.toString() !== '0') codes.add(t.MasterCode1.toString());
          if (t.MasterCode2 && t.MasterCode2.toString() !== '0') codes.add(t.MasterCode2.toString());
        }
        const arr = [...codes];
        if (!ac1 && arr[0]) ac1 = arr[0];
        if (!ac2 && arr[1]) ac2 = arr[1];
      }

      // Safeguard: Ensure Authoritative Header Party Account (MasterCode1) is never dropped
      if (headerCode1 && headerCode1 !== '1' && !isSundryOrTax(headerCode1)) {
        if (ac1 !== headerCode1 && ac2 !== headerCode1) {
          // Re-insert headerCode1 into appropriate polarity slot
          if (type === 'SALES_RETURN' || type === 'PURCHASE' || type === 'RECEIPT') {
            ac2 = headerCode1;
          } else {
            ac1 = headerCode1;
          }
        }
      }

      const vchAmtBaseCur = parseFloat(vch.VchAmtBaseCur) || 0;
      let partyAmount = 0;
      const partyEntry = t2.find(t => t.MasterCode1?.toString() === (ac1 || ''));
      if (partyEntry) {
         partyAmount = Math.abs(partyEntry.Value1 || 0);
      } else {
         // If the party is not in Tran2, they took 0 credit (it was fully settled to Cash/Bank)
         partyAmount = 0;
      }
      
      const settledAmt = Math.max(0, vchAmtBaseCur - partyAmount);

      const bPartyName = (vch.BillingPartyName || '').trim();
      const sPartyName = (vch.DispatchPartyName || vch.DispatcherPartyName || '').trim();
      let resolvedPartyName = bPartyName || sPartyName;

      // Reject tax/sundry party names
      if (resolvedPartyName && isSundryOrTax(null, resolvedPartyName)) {
        resolvedPartyName = '';
      }

      // Fallback to Account Master name when BillingDet doesn't exist
      if (!resolvedPartyName) {
        if (headerCode1 && accountNameMap.has(headerCode1) && !isSundryOrTax(headerCode1)) {
          resolvedPartyName = accountNameMap.get(headerCode1);
        } else if (ac1 && accountNameMap.has(ac1) && ac1 !== '1' && !isSundryOrTax(ac1)) {
          resolvedPartyName = accountNameMap.get(ac1);
        } else if (ac2 && accountNameMap.has(ac2) && ac2 !== '1' && !isSundryOrTax(ac2)) {
          resolvedPartyName = accountNameMap.get(ac2);
        } else if (headerCode1 && accountNameMap.has(headerCode1)) {
          resolvedPartyName = accountNameMap.get(headerCode1);
        }
      }

      const bAddress = (vch.BillingAddress || '').trim();
      const sAddress = (vch.DispatchAddr1 || '').trim();
      let resolvedAddress = bAddress || sAddress;
      if (isShopAddress(resolvedAddress)) {
        resolvedAddress = '';
      }
      if (!resolvedAddress && resolvedPartyName) {
        const vVillage = extractVillageFromName(resolvedPartyName);
        if (vVillage) resolvedAddress = vVillage;
      }

      // Resolve Long Narration from VchOtherInfo (Narration1 & Narration2)
      const longNarrParts = [];
      if (vch.Narration1 && typeof vch.Narration1 === 'string') {
        const n1 = vch.Narration1.trim();
        if (n1) longNarrParts.push(n1);
      }
      if (vch.Narration2 && typeof vch.Narration2 === 'string') {
        const n2 = vch.Narration2.trim();
        if (n2) longNarrParts.push(n2);
      }
      const longNarration = longNarrParts.join(' ') || null;

      // Resolve Short Narration, Instrument Type (I2), and Instrument Ref / UTR (C2) from Tran2
      let shortNarration = null;
      let resolvedInstType = null;
      let resolvedInstNo = null;

      for (const line of t2) {
        const sn = (line.ShortNar || '').toString().trim();
        if (!shortNarration && sn) {
          shortNarration = sn;
        }

        const i2Val = parseInt(line.I2, 10);
        if (!resolvedInstType && !isNaN(i2Val) && i2Val > 0) {
          if (i2Val === 13) resolvedInstType = 'UPI';
          else if (i2Val === 2) resolvedInstType = 'NEFT';
          else if (i2Val === 3) resolvedInstType = 'RTGS';
          else if (i2Val === 9) resolvedInstType = 'IMPS';
          else if (i2Val === 10) resolvedInstType = 'CHEQUE';
          else if (i2Val === 11) resolvedInstType = 'BANK_TRANSFER';
          else if (i2Val === 6) resolvedInstType = 'CASH';
        }

        const c2Val = (line.C2 || '').toString().trim();
        if (!resolvedInstNo && c2Val) {
          resolvedInstNo = c2Val;
        }
      }

      // Keyword fallback for Instrument Type if not resolved from I2
      if (!resolvedInstType) {
        const combinedText = `${shortNarration || ''} ${longNarration || ''}`.toUpperCase();
        if (combinedText.includes('UPI') || combinedText.includes('GPAY') || combinedText.includes('PHONEPE') || combinedText.includes('PAYTM')) {
          resolvedInstType = 'UPI';
        } else if (combinedText.includes('NEFT')) {
          resolvedInstType = 'NEFT';
        } else if (combinedText.includes('RTGS')) {
          resolvedInstType = 'RTGS';
        } else if (combinedText.includes('IMPS')) {
          resolvedInstType = 'IMPS';
        } else if (combinedText.includes('CHEQUE') || combinedText.includes('CHQ')) {
          resolvedInstType = 'CHEQUE';
        } else if (combinedText.includes('TRANSFER') || combinedText.includes('ONLINE') || combinedText.includes('NETBANKING')) {
          resolvedInstType = 'BANK_TRANSFER';
        } else if (combinedText.includes('CASH') || combinedText.includes('ROKH')) {
          resolvedInstType = 'CASH';
        } else if (type === 'PAYMENT' || type === 'RECEIPT') {
          if (ac1 === '1' || ac2 === '1') {
            resolvedInstType = 'CASH';
          }
        }
      }

      // Resolve Reference Bill Details from VchOtherInfo (PurchaseBillNo & PurchaseBillDate)
      let resolvedRefBillNo = (vch.PurchaseBillNo || '').toString().trim() || null;
      let resolvedRefBillDate = (vch.PurchaseBillDate || '').toString().trim() || null;
      let resolvedRefBillAmount = null;

      // Resolve from OrgSalePurc (Original Sale/Purchase links for Return / Credit / Debit vouchers)
      const osp = orgSalePurcMap.get(uniqueKey) || orgSalePurcMap.get(vch.VchCode?.toString());
      if (osp) {
        if (!resolvedRefBillNo && osp.VchNo) {
          resolvedRefBillNo = osp.VchNo.toString().trim();
        }
        if (!resolvedRefBillDate && osp.VchDate) {
          try {
            const dt = new Date(osp.VchDate);
            if (!isNaN(dt.getTime())) {
              resolvedRefBillDate = dt.toISOString().slice(0, 10);
            } else {
              resolvedRefBillDate = osp.VchDate.toString().trim();
            }
          } catch  {
            resolvedRefBillDate = osp.VchDate.toString().trim();
          }
        }
        if (!resolvedRefBillAmount && (osp.TaxableAmt !== undefined || osp.TaxAmt !== undefined)) {
          resolvedRefBillAmount = (parseFloat(osp.TaxableAmt) || 0) + (parseFloat(osp.TaxAmt) || 0);
        }
      }

      // Fallback: If not in VchOtherInfo or OrgSalePurc, check if narrations contain a reference bill number
      if (!resolvedRefBillNo) {
        const fullNarr = `${shortNarration || ''} ${longNarration || ''}`;
        const matchBill = fullNarr.match(/(?:Ref(?:erence)?\s*Bill\s*No\.?|Bill\s*Ref\.?|Against\s*Bill\s*(?:No\.?)?|Bill\s*No\.?|संदर्भ\s*बिल\s*क्र\.?)\s*[:=]?\s*([A-Za-z0-9\/-]+)/i);
        if (matchBill && matchBill[1]) {
          resolvedRefBillNo = matchBill[1].trim();
        }
      }

      if (resolvedRefBillNo) {
        // For Payment and Receipt vouchers settling an invoice, default the refBillAmount to voucher totalAmt
        if ((type === 'RECEIPT' || type === 'PAYMENT') && !resolvedRefBillAmount) {
          resolvedRefBillAmount = vchAmtBaseCur || null;
        }
      }

      // Resolve billing customer Aadhaar number from BillingDet
      let vchAadharNo = null;
      const rawBillingAdhar = (vch.BillingAdharNo || '').toString().replace(/[\s-]/g, '');
      if (/^[2-9]\d{11}$/.test(rawBillingAdhar)) {
        vchAadharNo = rawBillingAdhar;
      } else if (vch.BillingITPAN) {
        const rawBillingPan = vch.BillingITPAN.toString().replace(/[\s-]/g, '');
        if (/^[2-9]\d{11}$/.test(rawBillingPan)) {
          vchAadharNo = rawBillingPan;
        }
      }

      voucherInserts.push({
        vchCode:         uniqueKey,
        financialYearId: dbFy.id,
        type,
        vchNo:           (vch.VchNo    || '').trim(),
        date,
        accountCode:     ac1 || null,
        accountCode2:    ac2 || null,
        partyName:       resolvedPartyName || '',
        address:         resolvedAddress,
        mobileNo:        (vch.BillingMobile  || '').trim(),
        aadharNo:        vchAadharNo,
        totalAmt:        vchAmtBaseCur,
        settledAmt:      settledAmt,
        shortNarration,
        longNarration,
        instType:        resolvedInstType,
        instNo:          resolvedInstNo,
        refBillNo:       resolvedRefBillNo,
        refBillDate:     resolvedRefBillDate,
        refBillAmount:   resolvedRefBillAmount,
      });
    }

    const vchByKey = new Map();
    for (const v of voucherInserts) {
      vchByKey.set(v.vchCode, v);
    }

    // G. Pre-group batch info, line items, POS settlements, and bill sundries by vchCode (in memory)
    const batchInfoMap = new Map();
    let _bInfoIndex = 0;
    for (const b of t3Rows) {
      if (++_bInfoIndex % 1000 === 0) await yieldEventLoop();
      const bStr = b.batchNo ? b.batchNo.toString().trim() : '';
      if (!bStr) continue;
      const key = `${b.VchCode}_${b.MasterCode1}`;
      if (!batchInfoMap.has(key)) {
        batchInfoMap.set(key, { batchNumber: bStr, expiryDate: b.expiryDate ? new Date(b.expiryDate) : null });
      }
    }

    const OUTWARD_VCH_TYPES = new Set(['SALES', 'PURCHASE_RETURN', 'MATERIAL_ISSUE', 'STOCK_JOURNAL_OUT']);

    const rawItemsByKey = new Map();
    let _itemIndex = 0;
    for (const row of t2Items) {
      if (++_itemIndex % 1000 === 0) await yieldEventLoop();
      const vchKey = `${row.VchCode}-${dbFy.id}`;
      const vData = vchByKey.get(vchKey);
      if (!vData) continue;

      const bInfo = batchInfoMap.get(`${row.VchCode}_${row.MasterCode1}`);
      const rawQty = parseFloat(row.Value1) || 0;
      const rawAmt = parseFloat(row.Value3) || 0;
      const isOutward = OUTWARD_VCH_TYPES.has(vData.type);

      const list = rawItemsByKey.get(vchKey) || [];
      list.push({
        itemCode: row.MasterCode1?.toString() || null,
        qty: isOutward ? -rawQty : rawQty,
        amount: isOutward ? -rawAmt : rawAmt,
        batchNumber: bInfo ? bInfo.batchNumber : null,
        expiryDate: bInfo ? bInfo.expiryDate : null
      });
      rawItemsByKey.set(vchKey, list);
    }

    const rawPosByKey = new Map();
    for (const p of posRows) {
      if (!p.VchCode) continue;
      const vchKey = `${p.VchCode}-${dbFy.id}`;
      if (!vchByKey.has(vchKey)) continue;

      const cashAmt = parseFloat(p.CashAmt) || 0;
      const chequeAmt = parseFloat(p.ChequeAmt) || 0;
      const ccAmt1 = parseFloat(p.CCAmt1) || 0;
      const ccAmt2 = parseFloat(p.CCAmt2) || 0;
      const ccAmt3 = parseFloat(p.CCAmt3) || 0;

      if (!rawPosByKey.has(vchKey)) {
        rawPosByKey.set(vchKey, {
          cashAmt,
          chequeAmt,
          ccAmt1,
          ccAmt2,
          ccAmt3,
          cashAccCode: (p.CashAccCode?.toString() || '').trim(),
          chequeAccCode: (p.ChequeAccCode?.toString() || '').trim(),
          ccAccCode1: (p.CCAccCode1?.toString() || '').trim(),
          ccAccCode2: (p.CCAccCode2?.toString() || '').trim(),
          ccAccCode3: (p.CCAccCode3?.toString() || '').trim()
        });
      } else {
        const existing = rawPosByKey.get(vchKey);
        existing.cashAmt += cashAmt;
        existing.chequeAmt += chequeAmt;
        existing.ccAmt1 += ccAmt1;
        existing.ccAmt2 += ccAmt2;
        existing.ccAmt3 += ccAmt3;
      }
    }

    const rawSundriesByKey = new Map();
    for (const s of sundryRows) {
      const vchKey = `${s.VchCode}-${dbFy.id}`;
      if (!vchByKey.has(vchKey)) continue;
      const sCode = s.MasterCode1?.toString() || '';
      const list = rawSundriesByKey.get(vchKey) || [];
      list.push({
        sundryCode: sCode,
        name: sMap.get(sCode) || `Sundry ${sCode}`,
        rate: parseFloat(s.Value1) || 0,
        amount: parseFloat(s.Value3) || 0
      });
      rawSundriesByKey.set(vchKey, list);
    }

    // Track watermark VchCode
    let maxVchCodeNum = 0;
    for (const v of vchRows) {
      const n = parseInt(v.VchCode, 10);
      if (Number.isFinite(n) && n > maxVchCodeNum) maxVchCodeNum = n;
    }

    // H. Diff (in incremental/recent mode) or select all (in full mode)
    const strEq = (a, b) => (a ?? null) === (b ?? null);
    const numEq = (a, b) => {
      const aNull = a === null || a === undefined;
      const bNull = b === null || b === undefined;
      if (aNull || bNull) return aNull && bNull;
      return Math.abs((Number(a) || 0) - (Number(b) || 0)) < 1e-6;
    };
    const buildItemSig = (arr) => {
      if (!arr || arr.length === 0) return '';
      return arr
        .map(x => `${x.itemCode || ''}|${(Number(x.qty) || 0).toFixed(4)}|${(Number(x.amount) || 0).toFixed(2)}|${x.batchNumber || ''}|${toSqlDateMs(x.expiryDate) ?? ''}`)
        .sort()
        .join('~');
    };
    const buildPosSig = (p) => {
      if (!p) return '';
      return `${(Number(p.cashAmt) || 0).toFixed(2)}|${(Number(p.chequeAmt) || 0).toFixed(2)}|${(Number(p.ccAmt1) || 0).toFixed(2)}|${(Number(p.ccAmt2) || 0).toFixed(2)}|${(Number(p.ccAmt3) || 0).toFixed(2)}|${p.cashAccCode || ''}|${p.chequeAccCode || ''}|${p.ccAccCode1 || ''}|${p.ccAccCode2 || ''}|${p.ccAccCode3 || ''}`;
    };
    const buildSundrySig = (arr) => {
      if (!arr || arr.length === 0) return '';
      return arr
        .map(x => `${x.sundryCode || ''}|${x.name || ''}|${(Number(x.rate) || 0).toFixed(4)}|${(Number(x.amount) || 0).toFixed(2)}`)
        .sort()
        .join('~');
    };

    let vouchersToWrite = voucherInserts;
    let deletedVoucherIds = [];

    if (dateFilter) {
      const existingByCode = new Map(existingVouchers.map(v => [v.vchCode, v]));
      const exItemsById = new Map();
      for (const r of (existingItemRows || [])) {
        const vid = Number(r.voucherId);
        const list = exItemsById.get(vid) || [];
        list.push(r);
        exItemsById.set(vid, list);
      }
      const exPosById = new Map();
      for (const r of (existingPosRows || [])) {
        exPosById.set(Number(r.voucherId), r);
      }
      const exSundriesById = new Map();
      for (const r of (existingSundryRows || [])) {
        const vid = Number(r.voucherId);
        const list = exSundriesById.get(vid) || [];
        list.push(r);
        exSundriesById.set(vid, list);
      }

      const delta = [];
      for (const v of voucherInserts) {
        const ex = existingByCode.get(v.vchCode);
        if (!ex) {
          delta.push(v);
          continue;
        }
        const sameHeader =
          strEq(v.type, ex.type) &&
          strEq(v.vchNo, ex.vchNo) &&
          toSqlDateMs(v.date) === toSqlDateMs(ex.date) &&
          strEq(v.accountCode, ex.accountCode) &&
          strEq(v.accountCode2, ex.accountCode2) &&
          strEq(v.partyName, ex.partyName) &&
          strEq(v.address, ex.address) &&
          strEq(v.mobileNo, ex.mobileNo) &&
          strEq(v.aadharNo, ex.aadharNo) &&
          numEq(v.totalAmt, ex.totalAmt) &&
          numEq(v.settledAmt, ex.settledAmt) &&
          strEq(v.shortNarration, ex.shortNarration) &&
          strEq(v.longNarration, ex.longNarration) &&
          strEq(v.instType, ex.instType) &&
          strEq(v.instNo, ex.instNo) &&
          strEq(v.refBillNo, ex.refBillNo) &&
          strEq(v.refBillDate, ex.refBillDate) &&
          numEq(v.refBillAmount, ex.refBillAmount);

        if (
          !sameHeader ||
          buildItemSig(rawItemsByKey.get(v.vchCode)) !== buildItemSig(exItemsById.get(ex.id)) ||
          buildPosSig(rawPosByKey.get(v.vchCode)) !== buildPosSig(exPosById.get(ex.id)) ||
          buildSundrySig(rawSundriesByKey.get(v.vchCode)) !== buildSundrySig(exSundriesById.get(ex.id))
        ) {
          delta.push(v);
        }
      }

      for (const ex of existingVouchers) {
        if (!seen.has(ex.vchCode)) {
          deletedVoucherIds.push(ex.id);
        }
      }

      vouchersToWrite = delta;

      if (vouchersToWrite.length === 0 && deletedVoucherIds.length === 0) {
        if (maxVchCodeNum > 0) {
          await prisma.syncSettings.updateMany({
            where: { id: 'default', OR: [{ lastSyncedVchCode: null }, { lastSyncedVchCode: { lt: maxVchCodeNum } }] },
            data: { lastSyncedVchCode: maxVchCodeNum }
          }).catch(() => {});
        }
        console.log(`[Vouchers] Incremental delta: 0 changed, 0 deleted (${voucherInserts.length} unchanged) for FY ${dbFy.folderName}.`);
        emit(Math.floor(pctBase + (pctEnd - pctBase) * 0.90), `Vouchers up to date (${dbFy.folderName})…`);
        return { changedCount: 0, deletedCount: 0 };
      }

      console.log(`[Vouchers] Incremental delta: ${vouchersToWrite.length} changed/new, ${deletedVoucherIds.length} deleted (${voucherInserts.length} checked) for FY ${dbFy.folderName}.`);
    }

    emit(Math.floor(pctBase + (pctEnd - pctBase) * 0.65), `Saving ${vouchersToWrite.length} vouchers (${dbFy.folderName})…`);

    // I. Persist vouchers + line items + POS settlements + bill sundries inside ONE SQLite transaction
    const VCH_COLS = [
      'vchCode', 'financialYearId', 'type', 'vchNo', 'date',
      'accountCode', 'accountCode2', 'partyName', 'address', 'mobileNo',
      'aadharNo', 'totalAmt', 'settledAmt', 'shortNarration', 'longNarration',
      'instType', 'instNo', 'refBillNo', 'refBillDate', 'refBillAmount',
      'createdAt', 'updatedAt'
    ];
    const VCH_UPDATE_COLS = VCH_COLS.filter(c => c !== 'vchCode' && c !== 'createdAt');
    const ITEM_COLS = ['voucherId', 'financialYearId', 'itemCode', 'qty', 'amount', 'batchNumber', 'expiryDate', 'createdAt', 'updatedAt'];
    const POS_COLS = ['voucherId', 'cashAmt', 'chequeAmt', 'ccAmt1', 'ccAmt2', 'ccAmt3', 'cashAccCode', 'chequeAccCode', 'ccAccCode1', 'ccAccCode2', 'ccAccCode3', 'createdAt', 'updatedAt'];
    const POS_UPDATE_COLS = POS_COLS.filter(c => c !== 'voucherId' && c !== 'createdAt');
    const SUNDRY_COLS = ['voucherId', 'financialYearId', 'sundryCode', 'name', 'rate', 'amount', 'createdAt', 'updatedAt'];

    const nowMs = Date.now();
    let writtenItemsCount = 0;
    let writtenPosCount = 0;
    let writtenSundriesCount = 0;

    await prisma.$transaction(async (tx) => {
      if (!dateFilter) {
        // Full mode: wipe existing FY vouchers cleanly inside atomic transaction
        await tx.voucherItem.deleteMany({ where: { financialYearId: dbFy.id } });
        await tx.voucherBillSundry.deleteMany({ where: { financialYearId: dbFy.id } });
        await tx.voucher.deleteMany({ where: { financialYearId: dbFy.id } });
      } else if (deletedVoucherIds.length > 0) {
        for (const idChunk of chunkArray(deletedVoucherIds, 500)) {
          await tx.voucherItem.deleteMany({ where: { voucherId: { in: idChunk } } });
          await tx.voucherBillSundry.deleteMany({ where: { voucherId: { in: idChunk } } });
          await tx.posSettlement.deleteMany({ where: { voucherId: { in: idChunk } } }).catch(() => {});
          await tx.voucher.deleteMany({ where: { id: { in: idChunk } } });
        }
      }

      if (vouchersToWrite.length === 0) return;

      const vchRowsForSql = vouchersToWrite.map(v => ({
        ...v,
        date: toSqlDateMs(v.date) ?? nowMs,
        createdAt: nowMs,
        updatedAt: nowMs
      }));

      try {
        await bulkUpsert(tx, {
          table: 'Voucher',
          columns: VCH_COLS,
          conflictColumns: ['vchCode'],
          updateColumns: VCH_UPDATE_COLS,
          rows: vchRowsForSql,
          inTransaction: true
        });
      } catch (bulkVchErr) {
        console.warn('[Vouchers] Bulk upsert fallback to row-wise:', bulkVchErr.message);
        for (const row of vouchersToWrite) {
          await tx.voucher.upsert({ where: { vchCode: row.vchCode }, create: row, update: row }).catch(() => {});
        }
      }

      // Fetch DB ids only for the written vouchers
      const targetCodes = vouchersToWrite.map(v => v.vchCode);
      const vchIdByKey = new Map();
      if (!dateFilter) {
        const dbVouchers = await tx.voucher.findMany({
          where: { financialYearId: dbFy.id },
          select: { id: true, vchCode: true }
        });
        for (const r of dbVouchers) vchIdByKey.set(r.vchCode, r.id);
      } else {
        for (const codeChunk of chunkArray(targetCodes, 500)) {
          const dbVouchers = await tx.voucher.findMany({
            where: { vchCode: { in: codeChunk } },
            select: { id: true, vchCode: true }
          });
          for (const r of dbVouchers) vchIdByKey.set(r.vchCode, r.id);
        }
        const changedIds = Array.from(vchIdByKey.values());
        for (const idChunk of chunkArray(changedIds, 500)) {
          await tx.voucherItem.deleteMany({ where: { voucherId: { in: idChunk } } });
          await tx.voucherBillSundry.deleteMany({ where: { voucherId: { in: idChunk } } });
          await tx.posSettlement.deleteMany({ where: { voucherId: { in: idChunk } } }).catch(() => {});
        }
      }

      const itemRows = [];
      const posRowsToInsert = [];
      const sundryRowsToInsert = [];

      for (const v of vouchersToWrite) {
        const vId = vchIdByKey.get(v.vchCode);
        if (!vId) continue;

        const vItems = rawItemsByKey.get(v.vchCode);
        if (vItems && vItems.length > 0) {
          for (const it of vItems) {
            itemRows.push({
              voucherId: vId,
              financialYearId: dbFy.id,
              itemCode: it.itemCode,
              qty: it.qty,
              amount: it.amount,
              batchNumber: it.batchNumber,
              expiryDate: toSqlDateMs(it.expiryDate),
              createdAt: nowMs,
              updatedAt: nowMs
            });
          }
        }

        const vPos = rawPosByKey.get(v.vchCode);
        if (vPos) {
          posRowsToInsert.push({
            voucherId: vId,
            ...vPos,
            createdAt: nowMs,
            updatedAt: nowMs
          });
        }

        const vSundries = rawSundriesByKey.get(v.vchCode);
        if (vSundries && vSundries.length > 0) {
          for (const s of vSundries) {
            sundryRowsToInsert.push({
              voucherId: vId,
              financialYearId: dbFy.id,
              sundryCode: s.sundryCode,
              name: s.name,
              rate: s.rate,
              amount: s.amount,
              createdAt: nowMs,
              updatedAt: nowMs
            });
          }
        }
      }

      if (itemRows.length > 0) {
        await bulkInsert(tx, { table: 'VoucherItem', columns: ITEM_COLS, rows: itemRows, inTransaction: true });
        writtenItemsCount = itemRows.length;
      }

      if (posRowsToInsert.length > 0) {
        await bulkUpsert(tx, {
          table: 'PosSettlement',
          columns: POS_COLS,
          conflictColumns: ['voucherId'],
          updateColumns: POS_UPDATE_COLS,
          rows: posRowsToInsert,
          inTransaction: true
        });
        writtenPosCount = posRowsToInsert.length;
      }

      if (sundryRowsToInsert.length > 0) {
        await bulkInsert(tx, { table: 'VoucherBillSundry', columns: SUNDRY_COLS, rows: sundryRowsToInsert, inTransaction: true });
        writtenSundriesCount = sundryRowsToInsert.length;
      }
    }, { timeout: 120000 });

    console.log(`[Vouchers] Upserted ${vouchersToWrite.length} vouchers, ${writtenItemsCount} line items, ${writtenPosCount} POS settlements, ${writtenSundriesCount} sundries for FY ${dbFy.folderName}.`);

    // Evaluate Credit Limit & Credit Days Breach Alerts for newly changed/synced sales vouchers
    try {
      const creditBreachService = require('./creditBreachService');
      const { evaluateInstantPolls } = require('./retentionCronService');
      const salesInserts = vouchersToWrite.filter(v => (v.type === 'SALES' || v.type === 'SALE'));
      if (salesInserts.length > 0) {
        creditBreachService.evaluateVouchers(salesInserts, dbFy.companyId).catch(e => {
          console.error('[CreditBreach] Evaluation error:', e.message);
        });
        evaluateInstantPolls(salesInserts).catch(e => {
          console.error('[InstantPoll] Evaluation error:', e.message);
        });
      }
    } catch  {}

    // Enrich accounts with billing customer Aadhaar numbers where missing (deduplicated)
    const aadharByAccCode = new Map();
    const aadharByMobile = new Map();
    for (const v of vouchersToWrite) {
      if (!v.aadharNo) continue;
      if (v.accountCode && !accountWithAadharSet.has(v.accountCode) && !aadharByAccCode.has(v.accountCode)) {
        aadharByAccCode.set(v.accountCode, v.aadharNo);
      }
      if (v.mobileNo && v.mobileNo.length >= 10 && !mobileWithAadharSet.has(v.mobileNo) && !aadharByMobile.has(v.mobileNo)) {
        aadharByMobile.set(v.mobileNo, v.aadharNo);
      }
    }
    if (aadharByAccCode.size > 0 || aadharByMobile.size > 0) {
      const accByAadharVal = new Map();
      for (const [code, adh] of aadharByAccCode) {
        if (!accByAadharVal.has(adh)) accByAadharVal.set(adh, []);
        accByAadharVal.get(adh).push(code);
      }
      const mobByAadharVal = new Map();
      for (const [mob, adh] of aadharByMobile) {
        if (!mobByAadharVal.has(adh)) mobByAadharVal.set(adh, []);
        mobByAadharVal.get(adh).push(mob);
      }
      for (const [adh, codes] of accByAadharVal) {
        for (const chunk of chunkArray(codes, 500)) {
          await prisma.account.updateMany({
            where: { masterCode: { in: chunk }, aadharNo: null },
            data: { aadharNo: adh }
          }).catch(() => {});
        }
      }
      for (const [adh, mobs] of mobByAadharVal) {
        for (const chunk of chunkArray(mobs, 500)) {
          await prisma.account.updateMany({
            where: { mobileNo: { in: chunk }, aadharNo: null },
            data: { aadharNo: adh }
          }).catch(() => {});
        }
      }
    }

    if (maxVchCodeNum > 0) {
      await prisma.syncSettings.updateMany({
        where: { id: 'default', OR: [{ lastSyncedVchCode: null }, { lastSyncedVchCode: { lt: maxVchCodeNum } }] },
        data: { lastSyncedVchCode: maxVchCodeNum }
      }).catch(() => {});
    }

    // M. Post-Sync Voucher Integrity Safeguard Audit
    await this._auditVoucherIntegrity(dbFy.id, accountNameMap, sundryCodesSet);

    return { changedCount: vouchersToWrite.length, deletedCount: deletedVoucherIds.length };
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  INTEGRITY AUDIT & AUTO-HEALING SAFEGUARD
  // ──────────────────────────────────────────────────────────────────────────
  async _auditVoucherIntegrity(financialYearId, accountNameMap, sundryCodesSet) {
    try {
      const suspiciousVouchers = await prisma.voucher.findMany({
        where: {
          financialYearId,
          OR: [
            { partyName: '' },
            { partyName: null },
            { accountCode: { in: Array.from(sundryCodesSet) } },
            { accountCode2: { in: Array.from(sundryCodesSet) } }
          ]
        },
        select: { id: true, vchCode: true, vchNo: true, type: true, accountCode: true, accountCode2: true, partyName: true }
      });

      if (suspiciousVouchers.length > 0) {
        const idsByNewParty = new Map();
        for (const v of suspiciousVouchers) {
          let fixedPartyName = v.partyName;
          const acc1 = v.accountCode;
          const acc2 = v.accountCode2;

          if (!fixedPartyName || fixedPartyName.trim() === '') {
            if (acc1 && accountNameMap.has(acc1) && acc1 !== '1') {
              fixedPartyName = accountNameMap.get(acc1);
            } else if (acc2 && accountNameMap.has(acc2) && acc2 !== '1') {
              fixedPartyName = accountNameMap.get(acc2);
            }
          }

          if (fixedPartyName !== v.partyName) {
            const val = fixedPartyName || '';
            if (!idsByNewParty.has(val)) idsByNewParty.set(val, []);
            idsByNewParty.get(val).push(v.id);
          }
        }

        let healed = 0;
        if (idsByNewParty.size > 0) {
          await prisma.$transaction(async (tx) => {
            for (const [partyVal, ids] of idsByNewParty) {
              for (const idChunk of chunkArray(ids, 500)) {
                const res = await tx.voucher.updateMany({
                  where: { id: { in: idChunk } },
                  data: { partyName: partyVal }
                });
                healed += res.count || 0;
              }
            }
          }, { timeout: 60000 });
        }
        if (healed > 0) {
          console.log(`[IntegrityAudit] Auto-healed ${healed} vouchers with missing party names for FY ${financialYearId}.`);
        }
      }
    } catch (err) {
      console.warn('[IntegrityAudit] Non-fatal audit warning:', err.message);
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  STEP D – BATCHES (PhysicalStock/Tran3 aggregation, delta + bulk upsert)
  // ──────────────────────────────────────────────────────────────────────────
  async _syncBatches(mdbPath, dbCompany, dbFy) {
    const sql = `
      SELECT MasterCode1, [No] AS batchNo, DueDate AS expiryDate, Value1
      FROM   Tran3
      WHERE  [No] IS NOT NULL AND DueDate IS NOT NULL
    `;

    const [rows, items, existingBatches] = await Promise.all([
      this.reader.queryMdb(mdbPath, sql, this.password).catch(e => {
        console.error('[Batches] Query failed:', e.message);
        return null;
      }),
      prisma.item.findMany({ where: { companyId: dbCompany.id }, select: { itemCode: true } }),
      prisma.batch.findMany({
        where: { companyId: dbCompany.id },
        select: { id: true, itemCode: true, batchNumber: true, expiryDate: true, closingStock: true, financialYearId: true }
      })
    ]);

    if (!rows || rows.length === 0) return;

    const itemCodes = new Set(items.map(i => i.itemCode));

    // Aggregate by item+batch
    const batchMap = new Map();
    let _batchAggIndex = 0;
    for (const b of rows) {
      if (++_batchAggIndex % 1000 === 0) await yieldEventLoop();
      if (!b.MasterCode1) continue;
      const itemCode = b.MasterCode1.toString();
      if (!itemCodes.has(itemCode)) continue;
      const batchNo = (b.batchNo || '').trim();
      if (!batchNo) continue;

      const key = `${itemCode}_${batchNo}`;
      if (!batchMap.has(key)) {
        batchMap.set(key, {
          itemCode,
          batchNumber: batchNo,
          expiryDate: b.expiryDate ? new Date(b.expiryDate) : null,
          closingStock: 0,
          companyId: dbCompany.id,
          financialYearId: dbFy.id,
          mfgDate: null
        });
      }
      const entry = batchMap.get(key);
      entry.closingStock += parseFloat(b.Value1) || 0;
      if (b.expiryDate && !entry.expiryDate) entry.expiryDate = new Date(b.expiryDate);
    }

    const existingMap = new Map(existingBatches.map(b => [`${b.itemCode}_${b.batchNumber}`, b]));
    const nowMs = Date.now();
    const batchesToUpsert = [];
    const fallbackRows = [];

    for (const b of batchMap.values()) {
      const ex = existingMap.get(`${b.itemCode}_${b.batchNumber}`);
      const expMs = toSqlDateMs(b.expiryDate);
      if (
        !ex ||
        toSqlDateMs(ex.expiryDate) !== expMs ||
        Math.abs((ex.closingStock || 0) - b.closingStock) > 1e-6 ||
        ex.financialYearId !== dbFy.id
      ) {
        batchesToUpsert.push({
          id: ex?.id || crypto.randomUUID(),
          batchNumber: b.batchNumber,
          expiryDate: expMs,
          mfgDate: null,
          closingStock: b.closingStock,
          itemCode: b.itemCode,
          companyId: dbCompany.id,
          financialYearId: dbFy.id,
          createdAt: nowMs,
          updatedAt: nowMs
        });
        fallbackRows.push(b);
      }
    }

    if (batchesToUpsert.length === 0) {
      console.log(`[Batches] 0 changed (${batchMap.size} unchanged) for FY ${dbFy.folderName}.`);
      return;
    }

    const BATCH_COLS = ['id', 'batchNumber', 'expiryDate', 'mfgDate', 'closingStock', 'itemCode', 'companyId', 'financialYearId', 'createdAt', 'updatedAt'];
    const BATCH_UPDATE_COLS = ['expiryDate', 'closingStock', 'financialYearId', 'updatedAt'];

    try {
      await bulkUpsert(prisma, {
        table: 'Batch',
        columns: BATCH_COLS,
        conflictColumns: ['itemCode', 'batchNumber'],
        updateColumns: BATCH_UPDATE_COLS,
        rows: batchesToUpsert
      });
    } catch (bulkBatchErr) {
      console.warn('[Batches] Bulk upsert fallback to row-wise:', bulkBatchErr.message);
      for (const b of fallbackRows) {
        await prisma.batch.upsert({
          where: { itemCode_batchNumber: { itemCode: b.itemCode, batchNumber: b.batchNumber } },
          update: { expiryDate: b.expiryDate, closingStock: b.closingStock, financialYearId: b.financialYearId },
          create: b
        }).catch(() => {});
      }
    }
    console.log(`[Batches] Upserted ${batchesToUpsert.length} changed batches (${batchMap.size} total) for FY ${dbFy.folderName}.`);
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  POST-SYNC: CRM Feedback Scheduling
  // ──────────────────────────────────────────────────────────────────────────
  async _postSyncCRM() {
    // Check whitelist FIRST to avoid scanning 30 days of vouchers unnecessarily
    const [whitelisted, template] = await Promise.all([
      prisma.feedbackItem.findMany(),
      prisma.messageTemplate.findUnique({ where: { name: 'FEEDBACK' } })
    ]);
    const whitelistedCodes = new Set(whitelisted.map(f => f.itemCode));
    if (whitelistedCodes.size === 0) return;

    const delayDays = template?.delayDays ?? 3;
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentSales = await prisma.voucher.findMany({
      where: {
        type: 'SALES',
        mobileNo: { not: '' },
        date: { gte: thirtyDaysAgo },
        items: { some: { itemCode: { in: Array.from(whitelistedCodes) } } }
      },
      include: { items: true }
    });
    if (recentSales.length === 0) return;

    const itemCodes = [...new Set(recentSales.flatMap(v => v.items.map(i => i.itemCode)).filter(c => c && whitelistedCodes.has(c)))];
    const items = [];
    for (const chunk of chunkArray(itemCodes, 500)) {
      const fetched = await prisma.item.findMany({ where: { itemCode: { in: chunk } }, select: { itemCode: true, name: true } });
      items.push(...fetched);
    }
    const itemMap = new Map(items.map(i => [i.itemCode, i.name]));

    // Prefetch existing ScheduledMessage entries in bulk instead of per-item findFirst
    const saleIds = recentSales.map(s => s.id);
    const existingKeys = new Set();
    for (const idChunk of chunkArray(saleIds, 500)) {
      const exRows = await prisma.scheduledMessage.findMany({
        where: { voucherId: { in: idChunk } },
        select: { voucherId: true, itemName: true }
      });
      for (const r of exRows) {
        if (r.voucherId != null && r.itemName) {
          existingKeys.add(`${r.voucherId}::${r.itemName}`);
        }
      }
    }

    const today = new Date();
    const twoDaysAgo = new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000);
    const scheduledData = [];

    for (const sale of recentSales) {
      const validItems = (sale.items || []).filter(i => i.itemCode && whitelistedCodes.has(i.itemCode));
      for (const vi of validItems) {
        const itemName = itemMap.get(vi.itemCode) || 'Products';
        const dedupeKey = `${sale.id}::${itemName}`;
        if (existingKeys.has(dedupeKey)) continue;
        existingKeys.add(dedupeKey);

        const scheduledDate = new Date(sale.date);
        scheduledDate.setDate(scheduledDate.getDate() + delayDays);
        if (scheduledDate < twoDaysAgo) continue;

        scheduledData.push({
          voucherId: sale.id,
          accountCode: sale.accountCode,
          customerName: sale.partyName || sale.accountCode || 'Customer',
          mobileNo: sale.mobileNo,
          itemName,
          scheduledDate: scheduledDate < today ? today : scheduledDate,
          status: 'PENDING'
        });
      }
    }

    if (scheduledData.length > 0) {
      for (const chunk of chunkArray(scheduledData, 500)) {
        await prisma.scheduledMessage.createMany({ data: chunk });
      }
      console.log(`[CRM] Scheduled ${scheduledData.length} feedback messages.`);
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  POST-SYNC: Automated Payment Receipt & Confirmation WhatsApp Dispatch
  // ──────────────────────────────────────────────────────────────────────────
  async _postSyncPaymentReceipts(options = {}) {
    try {
      const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      if (!waSetting || waSetting.autoPaymentReceiptsEnabled === false) {
        return;
      }

      let recentReceipts = [];
      if (options.specificVoucherIds && options.specificVoucherIds.length > 0) {
        recentReceipts = await prisma.voucher.findMany({
          where: {
            id: { in: options.specificVoucherIds },
            type: 'RECEIPT',
            totalAmt: { gt: 0 },
            mobileNo: { not: '' }
          }
        });
      } else {
        const today = new Date();
        const threeDaysAgo = new Date(today.getTime() - 3 * 24 * 60 * 60 * 1000);
        recentReceipts = await prisma.voucher.findMany({
          where: {
            type: 'RECEIPT',
            totalAmt: { gt: 0 },
            date: { gte: threeDaysAgo },
            mobileNo: { not: '' }
          },
          orderBy: { date: 'desc' },
          take: 50
        });
      }

      if (recentReceipts.length === 0) return;

      // Prefetch already-queued receipts in 1 query
      const existingMsgs = await prisma.scheduledMessage.findMany({
        where: {
          voucherId: { in: recentReceipts.map(r => r.id) },
          messageType: 'PAYMENT_RECEIPT'
        },
        select: { voucherId: true }
      });
      const existingVoucherIds = new Set(existingMsgs.map(m => m.voucherId));

      const pendingReceipts = recentReceipts.filter(rcp => {
        if (existingVoucherIds.has(rcp.id)) return false;
        const cleanMobile = String(rcp.mobileNo || '').replace(/[^0-9]/g, '').slice(-10);
        return cleanMobile && cleanMobile.length === 10;
      });
      if (pendingReceipts.length === 0) return;

      const pdfService = require('./pdfService');
      const passbookService = require('./passbookService');
      const { formatBusyMessage } = require('../utils/busyMessageFormatter');

      const msgsToCreate = [];

      for (const rcp of pendingReceipts) {
        const cleanMobile = String(rcp.mobileNo || '').replace(/[^0-9]/g, '').slice(-10);

        let closingBal = 0;
        let prevBal = 0;
        let partyName = rcp.partyName || '';
        let passbookUrl = '';

        try {
          const pbData = await passbookService.getCustomerPassbookData(cleanMobile, { accountCode: rcp.accountCode });
          if (pbData?.summary?.closingBalance !== undefined) {
            closingBal = pbData.summary.closingBalance;
            prevBal = closingBal + (rcp.totalAmt || 0);
          }
          if (!partyName && pbData?.customer?.name) {
            partyName = pbData.customer.name;
          }
          const pbToken = passbookService.generatePassbookToken(cleanMobile);
          const rawBase = (waSetting?.busyPassbookBaseUrl || 'https://passbook.busysync.in').trim();
          const baseUrl = (rawBase.includes('localhost') || rawBase.includes('127.0.0.1') || !rawBase.startsWith('http'))
            ? 'https://passbook.busysync.in'
            : rawBase.replace(/\/+$/, '');
          if (pbToken) passbookUrl = `${baseUrl}/p/${pbToken}`;
        } catch  {}

        partyName = partyName || 'Valued Customer';

        let pdfPath = null;
        if (waSetting.busyReceiptSendPdf !== false) {
          try {
            const vchDateStr = rcp.date ? new Date(rcp.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
            pdfPath = await pdfService.generatePaymentReceiptPdf({
              partyName,
              phone: cleanMobile,
              address: rcp.address || '',
              village: '',
              receiptNo: rcp.vchNo || 'RCP',
              date: vchDateStr,
              amount: rcp.totalAmt || 0,
              paymentMode: rcp.instType || 'Cash / Bank',
              refNo: rcp.instNo || '',
              instType: rcp.instType || 'Cash / Bank',
              instNo: rcp.instNo || '',
              shortNarration: rcp.shortNarration || '',
              longNarration: rcp.longNarration || '',
              refBillNo: rcp.refBillNo || '',
              refBillDate: rcp.refBillDate || '',
              refBillAmount: rcp.refBillAmount || null,
              narration: rcp.shortNarration || rcp.longNarration || 'Payment received with thanks',
              previousBalance: prevBal,
              closingBalance: closingBal,
              passbookUrl
            });
          } catch (pdfErr) {
            console.warn('[SyncEngine] Receipt PDF generation notice:', pdfErr.message);
          }
        }

        const rawTemplate = `Dear *${partyName}*,\nReceipt No: *${rcp.vchNo}*\nDate: *${new Date(rcp.date).toLocaleDateString('en-IN')}*\nAmount: *${rcp.totalAmt}*\nOutstanding: *${closingBal}*\nRECEIPT`;
        const formattedMsg = formatBusyMessage(rawTemplate, waSetting, {
          docTypeHint: 'RECEIPT',
          phone: cleanMobile,
          previousBalance: prevBal,
          closingBalance: closingBal,
          amount: rcp.totalAmt,
          instType: rcp.instType,
          instNo: rcp.instNo,
          shortNarration: rcp.shortNarration,
          longNarration: rcp.longNarration,
          narration: rcp.shortNarration || rcp.longNarration,
          refBillNo: rcp.refBillNo,
          refBillDate: rcp.refBillDate,
          refBillAmount: rcp.refBillAmount
        });

        msgsToCreate.push({
          voucherId: rcp.id,
          accountCode: rcp.accountCode,
          customerName: partyName,
          mobileNo: cleanMobile,
          scheduledDate: new Date(),
          status: 'PENDING',
          messageType: 'PAYMENT_RECEIPT',
          message: formattedMsg,
          mediaUrl: (typeof pdfPath === 'string' ? pdfPath : (pdfPath?.filePath || null))
        });
      }

      if (msgsToCreate.length > 0) {
        await prisma.scheduledMessage.createMany({ data: msgsToCreate });
        console.log(`[SyncEngine] Enqueued ${msgsToCreate.length} instant payment confirmation receipts.`);
        const whatsappService = require('./whatsappService');
        whatsappService.processScheduledMessages().catch(() => {});
      }
    } catch (err) {
      console.error('[SyncEngine] Error processing post-sync payment receipts:', err.message);
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  POST-SYNC: Automated Real-Time Sales Invoice (Counter Bill) WhatsApp Dispatch
  // ──────────────────────────────────────────────────────────────────────────
  async _postSyncSalesInvoices(options = {}) {
    try {
      const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      if (!waSetting || waSetting.autoSalesInvoicesEnabled === false) {
        return;
      }

      let recentSales = [];
      if (options.specificVoucherIds && options.specificVoucherIds.length > 0) {
        recentSales = await prisma.voucher.findMany({
          where: {
            id: { in: options.specificVoucherIds },
            type: { in: ['SALES', 'SALE'] },
            totalAmt: { gt: 0 },
            mobileNo: { not: '' }
          },
          include: { items: true, posSettlement: true }
        });
      } else {
        const today = new Date();
        const twoDaysAgo = new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000);
        recentSales = await prisma.voucher.findMany({
          where: {
            type: { in: ['SALES', 'SALE'] },
            totalAmt: { gt: 0 },
            date: { gte: twoDaysAgo },
            mobileNo: { not: '' }
          },
          include: { items: true, posSettlement: true },
          orderBy: { date: 'desc' },
          take: 30
        });
      }

      if (!recentSales || recentSales.length === 0) return;

      // Prefetch existing scheduled invoice messages in 1 query
      const existingMsgs = await prisma.scheduledMessage.findMany({
        where: {
          voucherId: { in: recentSales.map(s => s.id) },
          messageType: { in: ['SALES_INVOICE', 'INVOICE', 'REALTIME_SALE'] }
        },
        select: { voucherId: true }
      });
      const existingVoucherIds = new Set(existingMsgs.map(m => m.voucherId));

      const pendingSales = recentSales.filter(sale => {
        if (existingVoucherIds.has(sale.id)) return false;
        const cleanMobile = String(sale.mobileNo || '').replace(/[^0-9]/g, '').slice(-10);
        return cleanMobile && cleanMobile.length === 10;
      });
      if (pendingSales.length === 0) return;

      const pdfService = require('./pdfService');
      const passbookService = require('./passbookService');
      const { formatBusyMessage } = require('../utils/busyMessageFormatter');

      const msgsToCreate = [];

      for (const sale of pendingSales) {
        const cleanMobile = String(sale.mobileNo || '').replace(/[^0-9]/g, '').slice(-10);

        let closingBal = 0;
        let prevBal = 0;
        let partyName = sale.partyName || '';
        let passbookUrl = '';

        try {
          const pbData = await passbookService.getCustomerPassbookData(cleanMobile, { accountCode: sale.accountCode });
          if (pbData?.summary?.closingBalance !== undefined) {
            closingBal = pbData.summary.closingBalance;
            prevBal = closingBal - (sale.totalAmt || 0);
          }
          if (!partyName && pbData?.customer?.name) {
            partyName = pbData.customer.name;
          }
          const pbToken = passbookService.generatePassbookToken(cleanMobile);
          const rawBase = (waSetting?.busyPassbookBaseUrl || 'https://passbook.busysync.in').trim();
          const baseUrl = (rawBase.includes('localhost') || rawBase.includes('127.0.0.1') || !rawBase.startsWith('http'))
            ? 'https://passbook.busysync.in'
            : rawBase.replace(/\/+$/, '');
          if (pbToken) passbookUrl = `${baseUrl}/p/${pbToken}`;
        } catch (_) {}

        partyName = partyName || 'Valued Customer';

        let pdfPath = null;
        if (waSetting.busyInvoiceSendPdf !== false) {
          try {
            // Fast probe: If PDF is generated quickly (within 800ms), attach it.
            // If taking longer, background queue will generate it right before sending!
            const pdfRes = await Promise.race([
              pdfService.generateVoucherPdf(sale.id),
              new Promise((_, reject) => setTimeout(() => reject(new Error('Background PDF deferred')), 800))
            ]);
            pdfPath = typeof pdfRes === 'string' ? pdfRes : (pdfRes?.pdfPath || null);
          } catch (pdfErr) {
            console.log('[SyncEngine] Fast invoice PDF notice:', pdfErr.message);
          }
        }

        const rawTemplate = `Dear *${partyName}*,\nInvoice No: *${sale.vchNo}*\nDate: *${sale.date ? new Date(sale.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN')}*\nAmount: *${sale.totalAmt}*\nOutstanding: *${closingBal}*\nINVOICE`;

        const formattedMsg = formatBusyMessage(rawTemplate, waSetting, {
          docTypeHint: 'INVOICE',
          phone: cleanMobile,
          customerMobile: cleanMobile,
          previousBalance: prevBal,
          closingBalance: closingBal,
          amount: sale.totalAmt,
          passbookUrl,
          billAmount: sale.totalAmt,
          voucherNo: sale.vchNo
        });

        msgsToCreate.push({
          voucherId: sale.id,
          accountCode: sale.accountCode,
          customerName: partyName,
          mobileNo: cleanMobile,
          scheduledDate: new Date(),
          status: 'PENDING',
          messageType: 'SALES_INVOICE',
          message: formattedMsg,
          mediaUrl: (typeof pdfPath === 'string' ? pdfPath : (pdfPath?.filePath || null))
        });
      }

      if (msgsToCreate.length > 0) {
        await prisma.scheduledMessage.createMany({ data: msgsToCreate });
        console.log(`[SyncEngine] ⚡ Enqueued ${msgsToCreate.length} instant sales invoice bills.`);
        const whatsappService = require('./whatsappService');
        whatsappService.processScheduledMessages().catch(() => {});
      }
    } catch (err) {
      console.error('[SyncEngine] Error processing post-sync sales invoices:', err.message);
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  POST-SYNC: Automated Supplier Payment Advice Slip WhatsApp Dispatch
  // ──────────────────────────────────────────────────────────────────────────
  async _postSyncPaymentAdvices() {
    try {
      const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      if (!waSetting || waSetting.autoSupplierPaymentAdviceEnabled === false) {
        return;
      }

      const today = new Date();
      const threeDaysAgo = new Date(today.getTime() - 3 * 24 * 60 * 60 * 1000);
      const recentPayments = await prisma.voucher.findMany({
        where: {
          type: 'PAYMENT',
          totalAmt: { gt: 0 },
          date: { gte: threeDaysAgo },
          mobileNo: { not: '' }
        },
        orderBy: { date: 'desc' },
        take: 50
      });

      if (recentPayments.length === 0) return;

      const payIds = recentPayments.map(p => p.id);
      const accCodes = [...new Set(recentPayments.map(p => p.accountCode).filter(Boolean))];

      const [existingMsgs, accounts] = await Promise.all([
        prisma.scheduledMessage.findMany({
          where: { voucherId: { in: payIds }, messageType: 'SUPPLIER_PAYMENT_ADVICE' },
          select: { voucherId: true }
        }),
        accCodes.length > 0
          ? prisma.account.findMany({
              where: { masterCode: { in: accCodes } },
              select: { masterCode: true, name: true, address: true, gstNo: true, openingBal: true }
            })
          : Promise.resolve([])
      ]);

      const existingVoucherIds = new Set(existingMsgs.map(m => m.voucherId));
      const accByCode = new Map(accounts.map(a => [a.masterCode, a]));

      const pendingPayments = recentPayments.filter(pay => {
        if (existingVoucherIds.has(pay.id)) return false;
        const cleanMobile = String(pay.mobileNo || '').replace(/[^0-9]/g, '').slice(-10);
        return cleanMobile && cleanMobile.length === 10;
      });
      if (pendingPayments.length === 0) return;

      const pdfService = require('./pdfService');
      const { formatBusyMessage } = require('../utils/busyMessageFormatter');

      const msgsToCreate = [];

      for (const pay of pendingPayments) {
        const cleanMobile = String(pay.mobileNo || '').replace(/[^0-9]/g, '').slice(-10);

        let supplierName = pay.partyName || '';
        let supplierAddress = pay.address || '';
        let supplierGstin = '';
        let closingBal = 0;

        const acc = pay.accountCode ? accByCode.get(pay.accountCode) : null;
        if (acc) {
          if (!supplierName) supplierName = acc.name;
          if (!supplierAddress) supplierAddress = acc.address || '';
          supplierGstin = acc.gstNo || '';
          closingBal = Math.abs(acc.openingBal || 0);
        }
        const prevBal = closingBal + (pay.totalAmt || 0);

        supplierName = supplierName || 'Respected Supplier / Partner';

        // Extract bank/UTR details and narrations
        const bankName = 'Bank Transfer / Cheque';
        let refNo = (pay.instNo || '').trim();
        const narration = pay.shortNarration || pay.longNarration || '';
        if (!refNo) {
          const utrMatch = narration.match(/(?:utr|ref|rrn|neft|rtgs|imps|cheque|chq)[#:.\s]*([A-Za-z0-9]+)/i);
          if (utrMatch && utrMatch[1]) {
            refNo = utrMatch[1];
          }
        }
        const paymentMode = pay.instType ? `${pay.instType} / Bank` : 'Bank Transfer (NEFT/RTGS/IMPS/Cheque)';

        let pdfPath = null;
        if (waSetting.busyPaymentSendPdf !== false) {
          try {
            const vchDateStr = pay.date ? new Date(pay.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
            pdfPath = await pdfService.generateSupplierPaymentAdvicePdf({
              supplierName,
              phone: cleanMobile,
              address: supplierAddress,
              gstin: supplierGstin,
              voucherNo: pay.vchNo || 'PAY',
              date: vchDateStr,
              amount: pay.totalAmt || 0,
              paymentMode,
              bankName,
              refNo,
              refBillNo: pay.refBillNo || '',
              refBillDate: pay.refBillDate || '',
              refBillAmount: pay.refBillAmount || null,
              narration: narration || 'Payment settled against pending invoices.',
              previousBalance: prevBal,
              closingBalance: closingBal
            });
          } catch (pdfErr) {
            console.warn('[SyncEngine] Supplier Payment Advice PDF generation notice:', pdfErr.message);
          }
        }

        const rawTemplate = `Dear *${supplierName}*,\nPayment Advice: *${pay.vchNo}*\nDate: *${new Date(pay.date).toLocaleDateString('en-IN')}*\nAmount Paid: *${pay.totalAmt}*\nRef/UTR: *${refNo || 'N/A'}*\nRemaining Payable: *${closingBal}*\nPAYMENT`;
        const formattedMsg = formatBusyMessage(rawTemplate, waSetting, {
          docTypeHint: 'PAYMENT',
          phone: cleanMobile,
          previousBalance: prevBal,
          closingBalance: closingBal,
          amount: pay.totalAmt,
          bankName,
          refNo,
          instType: pay.instType,
          instNo: pay.instNo || refNo,
          shortNarration: pay.shortNarration,
          longNarration: pay.longNarration,
          narration: pay.shortNarration || pay.longNarration || narration,
          refBillNo: pay.refBillNo,
          refBillDate: pay.refBillDate,
          refBillAmount: pay.refBillAmount
        });

        msgsToCreate.push({
          voucherId: pay.id,
          accountCode: pay.accountCode,
          customerName: supplierName,
          mobileNo: cleanMobile,
          scheduledDate: new Date(),
          status: 'PENDING',
          messageType: 'SUPPLIER_PAYMENT_ADVICE',
          message: formattedMsg,
          mediaUrl: pdfPath || null
        });
      }

      if (msgsToCreate.length > 0) {
        await prisma.scheduledMessage.createMany({ data: msgsToCreate });
        console.log(`[SyncEngine] Enqueued ${msgsToCreate.length} supplier payment advice slips.`);
        const whatsappService = require('./whatsappService');
        whatsappService.processScheduledMessages().catch(() => {});
      }
    } catch (err) {
      console.error('[SyncEngine] Error processing post-sync payment advices:', err.message);
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  POST-SYNC: Loyalty Points
  // ──────────────────────────────────────────────────────────────────────────
  async processLoyalty(companyIdentifier = '', isManual = false) {
    const resolvedIdent = companyIdentifier || await resolvePrimaryCompanyCode(prisma);
    let comp = resolvedIdent ? await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: resolvedIdent },
          { id: resolvedIdent }
        ]
      }
    }) : null;
    if (!comp) {
      comp = await prisma.company.findFirst({
        where: { companyCode: { not: 'DEMO_CORP' } },
        orderBy: { createdAt: 'asc' }
      });
    }
    const companyCode = comp ? comp.companyCode : resolvedIdent;

    let settings = await prisma.loyaltySettings.findFirst({
      where: {
        OR: [
          { companyId: companyCode },
          { companyId: comp ? comp.id : companyCode }
        ]
      }
    });
    if (!settings) {
      settings = await prisma.loyaltySettings.findFirst();
    }

    if (settings && settings.enabled === false) {
      console.log('[Loyalty] Skipped - Loyalty calculation engine is globally disabled in Settings.');
      if (isManual) {
        progressEmitter.emit('progress', { progress: -1, message: 'Loyalty calculation skipped (Engine Disabled).' });
      }
      return;
    }

    if (!isManual && (!settings || settings.autoCalculateOnSync !== true)) {
      console.log('[Loyalty] Skipped during sync (Auto-calculate on sync is disabled. Use Manual Recalculation in Loyalty Settings).');
      return;
    }

    console.log(`[Loyalty] Processing loyalty points (${isManual ? 'Manual Trigger' : 'Sync Trigger'}) for company: ${companyCode}…`);
    progressEmitter.emit('progress', { progress: 96, message: 'Calculating loyalty points…' });

    const globalPPAmount = settings?.globalPointsPerAmount || 0.01;
    const msgTemplate = settings?.messageTemplate ||
      'Hello {{name}}, you have earned {{points}} loyalty points! Total: {{totalPoints}}. Tier: {{tier}}. Thanks!';

    const voucherWhere = {
      type: { in: ['SALES', 'SALES_RETURN'] },
      accountCode: { not: null }
    };
    if (comp) {
      voucherWhere.financialYear = { companyId: comp.id };
    }
    if (settings?.startDate) voucherWhere.date = { gte: settings.startDate };

    const [rules, tiers, processed, pending, allAccounts] = await Promise.all([
      prisma.loyaltyRule.findMany({ where: { isActive: true } }),
      prisma.loyaltyTier.findMany({ orderBy: { minPoints: 'desc' } }),
      prisma.loyaltyTransaction.findMany({ select: { voucherId: true } }),
      prisma.voucher.findMany({ where: voucherWhere, include: { items: true } }),
      prisma.account.findMany({
        where: comp ? { companyId: comp.id } : undefined
      })
    ]);

    const ruleMap = new Map(rules.map(r => [r.itemCode, r]));
    const processedIds = new Set(processed.map(t => t.voucherId));
    const toProcess = isManual ? pending : pending.filter(v => !processedIds.has(String(v.id)) && v.accountCode);
    const isRealtime = toProcess.length < 50;

    if (toProcess.length === 0) {
      console.log('[Loyalty] Processed 0 new vouchers.');
      return;
    }

    // Load account lookup maps scoped to this company
    const accountByCode = new Map(allAccounts.map(a => [a.masterCode, a]));
    const accountByMobile = new Map();
    allAccounts.forEach(a => {
      if (a.mobileNo && a.mobileNo.trim()) {
        const clean = a.mobileNo.replace(/[^0-9]/g, '').slice(-10);
        if (clean.length === 10) accountByMobile.set(clean, a);
      }
    });

    // Non-customer groups to strictly exclude from loyalty point assignment
    const nonCustomerGroups = new Set([
      'duties & taxes', 'sale', 'purchase', 'stock-in-hand',
      'expenses (indirect/admn.)', 'expenses (direct/mfg.)',
      'fixed assets', 'provisions/expenses payable', 'income (indirect)',
      'profit & loss', 'current assets', 'capital account', 'bank accounts',
      'income (direct/opr.)', 'investments', 'unsecured loans', 'suspense account'
    ]);

    const isExcludedAccount = (acc) => {
      if (!acc) return false;
      const grp = (acc.parentGrp || '').toLowerCase().trim();
      const name = (acc.name || '').toLowerCase().trim();
      if (nonCustomerGroups.has(grp)) return true;
      if (name.includes('output') || name.includes('input') || name.includes('sgst') || name.includes('cgst') || name.includes('igst') || name.includes('sales of') || name.includes('round off') || name.includes('discount')) return true;
      return false;
    };

    const txData = [];
    const accountPoints = {};
    const pendingMobileBackfills = new Map();

    for (const voucher of toProcess) {
      let targetAccountCode = voucher.accountCode;
      const targetName = (voucher.partyName || '').trim();
      const targetMobile = voucher.mobileNo ? voucher.mobileNo.replace(/[^0-9]/g, '').slice(-10) : '';

      const baseAcc = accountByCode.get(voucher.accountCode);

      // Skip internal tax/sales/excluded non-customer accounts
      if (baseAcc && isExcludedAccount(baseAcc)) {
        continue;
      }

      // Handle Cash / Walk-in POS vouchers (accountCode === '1' or Cash-in-hand)
      if (!baseAcc || baseAcc.masterCode === '1' || (baseAcc.parentGrp || '').toLowerCase().includes('cash')) {
        if (targetMobile && targetMobile.length === 10) {
          let matchedAcc = accountByMobile.get(targetMobile);
          if (!matchedAcc) {
            const code = `POS-${targetMobile}`;
            try {
              matchedAcc = await prisma.account.upsert({
                where: { masterCode: code },
                update: {
                  name: targetName && targetName.toLowerCase() !== 'cash' ? targetName : undefined,
                  mobileNo: targetMobile
                },
                create: {
                  masterCode: code,
                  name: targetName && targetName.toLowerCase() !== 'cash' ? targetName : `Customer (${targetMobile})`,
                  mobileNo: targetMobile,
                  parentGrp: 'Farmer',
                  companyId: comp ? comp.id : companyCode
                }
              });
              accountByCode.set(code, matchedAcc);
              accountByMobile.set(targetMobile, matchedAcc);
            } catch  {}
          }
          targetAccountCode = matchedAcc ? matchedAcc.masterCode : `POS-${targetMobile}`;
        } else if (targetName && targetName.toLowerCase() !== 'cash' && targetName.length > 2) {
          const slug = targetName.toUpperCase().replace(/[^A-Z0-9]/g, '_').slice(0, 25);
          const code = `PARTY-${slug}`;
          let matchedAcc = accountByCode.get(code);
          if (!matchedAcc) {
            try {
              matchedAcc = await prisma.account.upsert({
                where: { masterCode: code },
                update: { name: targetName },
                create: {
                  masterCode: code,
                  name: targetName,
                  mobileNo: '',
                  parentGrp: 'Farmer',
                  companyId: comp ? comp.id : companyCode
                }
              });
              accountByCode.set(code, matchedAcc);
            } catch  {}
          }
          targetAccountCode = code;
        } else {
          continue;
        }
      } else {
        if (baseAcc && (!baseAcc.mobileNo || !baseAcc.mobileNo.trim()) && targetMobile && targetMobile.length === 10) {
          baseAcc.mobileNo = targetMobile;
          accountByMobile.set(targetMobile, baseAcc);
          pendingMobileBackfills.set(baseAcc.id, targetMobile);
        }
      }

      let pts = 0;
      for (const item of voucher.items) {
        const rule = ruleMap.get(item.itemCode);
        if (rule) {
          const p = (item.qty || 0) * rule.pointsPerUnit + (item.amount || 0) * rule.pointsPerAmount;
          pts += voucher.type === 'SALES_RETURN' ? -p : p;
        }
      }
      if (globalPPAmount > 0) {
        const gp = (voucher.totalAmt || 0) * globalPPAmount;
        pts += voucher.type === 'SALES_RETURN' ? -gp : gp;
      }

      if (pts !== 0) {
        txData.push({ voucherId: String(voucher.id), accountCode: targetAccountCode, pointsAdded: pts });
        accountPoints[targetAccountCode] = (accountPoints[targetAccountCode] || 0) + pts;
      }
    }

    if (pendingMobileBackfills.size > 0) {
      await prisma.$transaction(
        Array.from(pendingMobileBackfills.entries()).map(([id, mobileNo]) =>
          prisma.account.update({ where: { id }, data: { mobileNo } })
        )
      ).catch(() => {});
    }

    const nowMs = Date.now();

    // Bulk insert LoyaltyTransactions safely skipping duplicate voucherIds in SQLite
    if (txData.length > 0) {
      const txRows = txData.map(tx => ({ ...tx, createdAt: nowMs }));
      try {
        await bulkInsert(prisma, {
          table: 'LoyaltyTransaction',
          columns: ['voucherId', 'accountCode', 'pointsAdded', 'createdAt'],
          rows: txRows,
          ignoreDuplicates: true
        });
      } catch  {
        for (const tx of txData) {
          await prisma.loyaltyTransaction.create({ data: tx }).catch(() => {});
        }
      }
    }

    // Batch update CustomerLoyalty balances & tiers
    const touchedAccCodes = Object.keys(accountPoints);
    if (touchedAccCodes.length > 0) {
      const existingLoyalties = [];
      for (const codeChunk of chunkArray(touchedAccCodes, 500)) {
        const rows = await prisma.customerLoyalty.findMany({ where: { accountCode: { in: codeChunk } } });
        existingLoyalties.push(...rows);
      }
      const loyaltyByCode = new Map(existingLoyalties.map(l => [l.accountCode, l]));

      const upsertRows = [];
      const notifyList = [];
      for (const [accCode, pts] of Object.entries(accountPoints)) {
        const existing = loyaltyByCode.get(accCode);
        const totalPoints = existing ? existing.totalPoints + pts : pts;
        const newTier = tiers.find(t => totalPoints >= t.minPoints) || null;
        const tierId = newTier ? newTier.id : (existing?.tierId || null);

        upsertRows.push({
          accountCode: accCode,
          totalPoints,
          tierId,
          createdAt: nowMs,
          updatedAt: nowMs
        });

        if (isRealtime && pts > 0) {
          notifyList.push({ accCode, pts, totalPoints, tierName: newTier?.name || 'Standard' });
        }
      }

      try {
        await bulkUpsert(prisma, {
          table: 'CustomerLoyalty',
          columns: ['accountCode', 'totalPoints', 'tierId', 'createdAt', 'updatedAt'],
          conflictColumns: ['accountCode'],
          updateColumns: ['totalPoints', 'tierId', 'updatedAt'],
          rows: upsertRows
        });
      } catch  {
        for (const row of upsertRows) {
          await prisma.customerLoyalty.upsert({
            where: { accountCode: row.accountCode },
            create: { accountCode: row.accountCode, totalPoints: row.totalPoints, tierId: row.tierId },
            update: { totalPoints: row.totalPoints, tierId: row.tierId }
          }).catch(() => {});
        }
      }

      if (notifyList.length > 0) {
        const ws = require('./whatsappService');
        for (const n of notifyList) {
          const acc = accountByCode.get(n.accCode) || await prisma.account.findUnique({ where: { masterCode: n.accCode } });
          const vch = toProcess.find(v => v.accountCode === n.accCode);
          const mobile = vch?.mobileNo || acc?.mobileNo;
          const name = vch?.partyName || acc?.name || 'Customer';
          if (mobile) {
            const msg = msgTemplate
              .replace('{{name}}', name)
              .replace('{{points}}', n.pts.toFixed(2))
              .replace('{{totalPoints}}', n.totalPoints.toFixed(2))
              .replace('{{tier}}', n.tierName);
            try {
              await ws.sendMessage(mobile, msg);
            } catch (e) { console.error('[Loyalty] WhatsApp send failed:', e.message); }
          }
        }
      }
    }
    console.log(`[Loyalty] Processed ${toProcess.length} vouchers.`);
  }

  /**
   * Automatically exports all synced company data into a dedicated company folder in Data/
   * Generates: <companyCode>_company_data.sql, company_data.sql, and company_data.json
   */
  async exportCompanyDataSql(dbCompany) {
    try {
      const backendDataDir = path.resolve(__dirname, '../../data');
      const companyFolder = path.join(backendDataDir, dbCompany.companyCode);
      await fs.promises.mkdir(companyFolder, { recursive: true });

      console.log(`[SqlExport] Generating SQL data dump for ${dbCompany.companyCode} at ${companyFolder}...`);

      const company = await prisma.company.findUnique({
        where: { id: dbCompany.id },
        include: { financialYears: true }
      });
      if (!company) return;

      const fyIds = company.financialYears.map(fy => fy.id);

      const [accounts, items, batches, vouchers] = await Promise.all([
        prisma.account.findMany({ where: { companyId: company.id } }),
        prisma.item.findMany({ where: { companyId: company.id } }),
        prisma.batch.findMany({ where: { companyId: company.id } }),
        prisma.voucher.findMany({
          where: { financialYearId: { in: fyIds } },
          include: { items: true, posSettlement: true }
        })
      ]);

      const sqlVal = (val) => {
        if (val === null || val === undefined) return 'NULL';
        if (typeof val === 'number') return val;
        if (typeof val === 'boolean') return val ? 1 : 0;
        if (val instanceof Date) return `'${val.toISOString()}'`;
        const str = String(val).replace(/'/g, "''");
        return `'${str}'`;
      };

      const sqlLines = [
        `-- ============================================================`,
        `-- BUSYSYNC DATA EXPORT FOR COMPANY: ${company.name} (${company.companyCode})`,
        `-- Generated At: ${new Date().toISOString()}`,
        `-- ============================================================`,
        `BEGIN TRANSACTION;`,
        ``,
        `-- 1. Company Record`,
        `INSERT OR REPLACE INTO Company (id, companyCode, name, address, gstin) VALUES (${sqlVal(company.id)}, ${sqlVal(company.companyCode)}, ${sqlVal(company.name)}, ${sqlVal(company.address)}, ${sqlVal(company.gstin)});`,
        ``,
        `-- 2. Financial Years (${company.financialYears.length} records)`
      ];

      for (const fy of company.financialYears) {
        sqlLines.push(`INSERT OR REPLACE INTO FinancialYear (id, companyId, startDate, endDate, folderName, path) VALUES (${sqlVal(fy.id)}, ${sqlVal(fy.companyId)}, ${sqlVal(fy.startDate)}, ${sqlVal(fy.endDate)}, ${sqlVal(fy.folderName)}, ${sqlVal(fy.path)});`);
      }

      sqlLines.push(``, `-- 3. Accounts (${accounts.length} records)`);
      for (const acc of accounts) {
        sqlLines.push(`INSERT OR REPLACE INTO Account (id, masterCode, name, parentGrp, address, mobileNo, companyId, openingBal) VALUES (${sqlVal(acc.id)}, ${sqlVal(acc.masterCode)}, ${sqlVal(acc.name)}, ${sqlVal(acc.parentGrp)}, ${sqlVal(acc.address)}, ${sqlVal(acc.mobileNo)}, ${sqlVal(acc.companyId)}, ${sqlVal(acc.openingBal)});`);
      }

      sqlLines.push(``, `-- 4. Items (${items.length} records)`);
      for (const it of items) {
        sqlLines.push(`INSERT OR REPLACE INTO Item (id, itemCode, name, parentGrp, mfgData, companyId, openingStock) VALUES (${sqlVal(it.id)}, ${sqlVal(it.itemCode)}, ${sqlVal(it.name)}, ${sqlVal(it.parentGrp)}, ${sqlVal(it.mfgData)}, ${sqlVal(it.companyId)}, ${sqlVal(it.openingStock)});`);
      }

      sqlLines.push(``, `-- 5. Batches (${batches.length} records)`);
      for (const b of batches) {
        sqlLines.push(`INSERT OR REPLACE INTO Batch (id, batchNumber, expiryDate, mfgDate, closingStock, itemCode, companyId, financialYearId) VALUES (${sqlVal(b.id)}, ${sqlVal(b.batchNumber)}, ${sqlVal(b.expiryDate)}, ${sqlVal(b.mfgDate)}, ${sqlVal(b.closingStock)}, ${sqlVal(b.itemCode)}, ${sqlVal(b.companyId)}, ${sqlVal(b.financialYearId)});`);
      }

      sqlLines.push(``, `-- 6. Vouchers (${vouchers.length} records)`);
      for (const v of vouchers) {
        sqlLines.push(`INSERT OR REPLACE INTO Voucher (id, vchCode, financialYearId, type, vchNo, date, accountCode, accountCode2, partyName, address, mobileNo, totalAmt, settledAmt) VALUES (${sqlVal(v.id)}, ${sqlVal(v.vchCode)}, ${sqlVal(v.financialYearId)}, ${sqlVal(v.type)}, ${sqlVal(v.vchNo)}, ${sqlVal(v.date)}, ${sqlVal(v.accountCode)}, ${sqlVal(v.accountCode2)}, ${sqlVal(v.partyName)}, ${sqlVal(v.address)}, ${sqlVal(v.mobileNo)}, ${sqlVal(v.totalAmt)}, ${sqlVal(v.settledAmt)});`);
        for (const item of (v.items || [])) {
          sqlLines.push(`INSERT OR REPLACE INTO VoucherItem (id, voucherId, itemCode, qty, amount, batchNumber, expiryDate, financialYearId) VALUES (${sqlVal(item.id)}, ${sqlVal(item.voucherId)}, ${sqlVal(item.itemCode)}, ${sqlVal(item.qty)}, ${sqlVal(item.amount)}, ${sqlVal(item.batchNumber)}, ${sqlVal(item.expiryDate)}, ${sqlVal(item.financialYearId)});`);
        }
      }
      sqlLines.push(``, `COMMIT;`);

      const sqlFilePath = path.join(companyFolder, `${company.companyCode}_company_data.sql`);
      const standardSqlPath = path.join(companyFolder, 'company_data.sql');
      const jsonFilePath = path.join(companyFolder, 'company_data.json');

      await fs.promises.writeFile(sqlFilePath, sqlLines.join('\n'), 'utf8');
      await Promise.all([
        fs.promises.copyFile(sqlFilePath, standardSqlPath),
        fs.promises.writeFile(jsonFilePath, JSON.stringify({
          companyCode: company.companyCode,
          companyName: company.name,
          exportedAt: new Date().toISOString(),
          financialYearsCount: company.financialYears.length,
          accountsCount: accounts.length,
          itemsCount: items.length,
          vouchersCount: vouchers.length,
          accounts,
          items,
          batches,
          vouchers
        }), 'utf8')
      ]);

      console.log(`[SqlExport] Successfully saved SQL dump to ${standardSqlPath} and ${sqlFilePath}`);
    } catch (err) {
      console.error('[SqlExport] Failed to export company SQL data:', err.message);
    }
  }

  // ── Auto-Add New Numbers to WhatsApp Group Post-Sync ──────────────────────
  async _autoAddWhatsAppGroupMembers() {
    try {
      const setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
      if (!setting || !setting.autoAddEnabled || !setting.targetGroupId) return;

      const targetGroupId = setting.targetGroupId;
      const targetGroupName = setting.targetGroupName || 'WhatsApp Group';
      const mode = setting.deduplicationMode || 'SAME_GROUP';

      const recentSales = await prisma.voucher.findMany({
        where: { type: 'SALES', mobileNo: { not: null } },
        select: { partyName: true, mobileNo: true },
        take: 200,
        orderBy: { date: 'desc' }
      });

      const candidatesByMobile = new Map();
      for (const sale of recentSales) {
        if (!sale.mobileNo) continue;
        const cleanMobile = String(sale.mobileNo).replace(/[^0-9]/g, '').slice(-10);
        if (!cleanMobile || cleanMobile.length < 10 || candidatesByMobile.has(cleanMobile)) continue;
        candidatesByMobile.set(cleanMobile, sale.partyName || 'Customer');
      }
      if (candidatesByMobile.size === 0) return;

      const uniqueMobiles = Array.from(candidatesByMobile.keys());
      const groupSet = (mode === 'SET_OF_GROUPS' && setting.groupSetIds)
        ? setting.groupSetIds.split(',').map(s => s.trim()).filter(Boolean)
        : [];
      const targetGroups = (mode === 'SET_OF_GROUPS' && groupSet.length > 0) ? groupSet : [targetGroupId];

      const existingMembers = await prisma.whatsAppGroupMember.findMany({
        where: { mobileNo: { in: uniqueMobiles }, groupId: { in: targetGroups }, status: 'ACTIVE' },
        select: { mobileNo: true }
      });
      const alreadyActiveSet = new Set(existingMembers.map(m => m.mobileNo));

      const toAdd = uniqueMobiles.filter(mob => !alreadyActiveSet.has(mob));
      if (toAdd.length === 0) return;

      const whatsappService = require('./whatsappService');
      for (const cleanMobile of toAdd) {
        const partyName = candidatesByMobile.get(cleanMobile);
        try {
          await whatsappService.addParticipantToGroup(targetGroupId, cleanMobile);
        } catch  {}

        await prisma.whatsAppGroupMember.upsert({
          where: { groupId_mobileNo: { groupId: targetGroupId, mobileNo: cleanMobile } },
          update: {
            groupName: targetGroupName,
            partyName,
            status: 'ACTIVE',
            source: 'AUTO_SYNC',
            addedAt: new Date()
          },
          create: {
            groupId: targetGroupId,
            groupName: targetGroupName,
            mobileNo: cleanMobile,
            partyName,
            status: 'ACTIVE',
            source: 'AUTO_SYNC'
          }
        }).catch(() => {});
      }
    } catch (err) {
      console.error('[SyncEngine] Auto WhatsApp group add error:', err.message);
    }
  }
}

module.exports = SyncEngine;

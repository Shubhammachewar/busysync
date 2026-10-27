'use strict';

const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const BusyReaderService = require('./busyReader');
const path = require('path');
const progressEmitter = require('./progressEmitter');
const smartMessaging = require('./smartMessaging');
const cropSchedulerService = require('./cropSchedulerService');

const prisma = new PrismaClient();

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
  }

  constructor(baseDataFolder, password) {
    this.reader    = new BusyReaderService(baseDataFolder);
    this.baseFolder = baseDataFolder;
    this.password  = process.env.BUSY_MDB_PASSWORD ?? password ?? 'ILoveMyINDIA';
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  REAL-TIME BDS FILE WATCHER SYNC ENTRY POINT (Sub-second targeted sync)
  // ──────────────────────────────────────────────────────────────────────────
  async runRealTimeSync(targetCompanyCode, _options = {}) {
    const code = String(targetCompanyCode || 'COMP0001').trim().toUpperCase();
    SyncEngine.acquireLock(code);

    const startTime = Date.now();
    const emit = (pct, msg) => {
      progressEmitter.emit('progress', { progress: pct, message: msg, companyCode: code });
      if (global.io) global.io.emit('sync_progress', { progress: pct, message: msg, companyCode: code });
    };

    try {
      const code = targetCompanyCode || 'COMP0001';
      let dbCompany = await prisma.company.findUnique({ where: { companyCode: code } });
      if (!dbCompany) {
        dbCompany = await prisma.company.findFirst();
      }
      if (!dbCompany) {
        throw new Error(`Company not found for code: ${code}`);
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
      // 1. Sync accounts (refreshes new accounts entered during billing)
      await this._syncAccounts(masterMdbPath, dbCompany.id, false);

      // 2. Sync items
      await this._syncItems(masterMdbPath, dbCompany.id);

      // 3. Fast incremental vouchers (sweep past 15 days to cover current date, weekends & recent edits)
      const days = _options.days || 15;
      await this._syncVouchers(voucherMdbPath, dbFy, emit, 30, 85, { mode: 'incremental', days });

      // 4. Batches
      await this._syncBatches(voucherMdbPath, dbCompany, dbFy);

      // 5. Post-sync instant triggers
      await this._postSyncCRM().catch(() => {});
      await this._postSyncPaymentReceipts().catch(() => {});
      await this._autoAddWhatsAppGroupMembers().catch(() => {});

      const durationMs = Date.now() - startTime;
      console.log(`[SyncEngine] ⚡ Real-Time Sync finished in ${durationMs}ms.`);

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
        mdbPath: voucherMdbPath
      };
    } finally {
      SyncEngine.releaseLock(code);
    }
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
      // 1 ── Discover companies on disk ───────────────────────────────────────
      const diskCompanies = await this.reader.scanDataFolder();
      if (diskCompanies.length === 0) throw new Error('No companies found in the BUSY data folder.');

      const diskCompany = (targetCompanyCode ? diskCompanies.find(c => c.companyCode === targetCompanyCode) : null) || diskCompanies[0];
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
      const dbCompany = await prisma.company.upsert({
        where:  { companyCode: diskCompany.companyCode },
        update: { name: diskCompany.name },
        create: { companyCode: diskCompany.companyCode, name: diskCompany.name },
      });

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
          select: { id: true }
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

        // 5 ── Fetch Company PrintName ─────────────────────────────────────────
        try {
          const compInfoDb = path.join(this.baseFolder, 'COMPINFO.BDS');
          if (fs.existsSync(compInfoDb)) {
            const compRows = await this.reader.queryMdb(compInfoDb, `SELECT Name, PrintName FROM CompInfo WHERE Code = '${diskCompany.companyCode}'`, this.password, true).catch(() => []);
            if (compRows && compRows.length > 0) {
              const printName = (compRows[0].PrintName || compRows[0].Name || '').trim();
              if (printName) {
                await prisma.syncSettings.updateMany({ where: { id: 'default' }, data: { companyName: printName } }).catch(() => {});
                await prisma.company.update({ where: { id: dbCompany.id }, data: { name: printName } }).catch(() => {});
                console.log(`[SyncEngine] Company PrintName: ${printName}`);
              }
            }
          }
        } catch  { /* non-fatal */ }

        // ── Step A: Accounts ──────────────────────────────────────────────────
        emit(Math.floor(fyPctBase + (fyPctEnd - fyPctBase) * 0.05), `Syncing Accounts (${fyLabel})…`);
        await this._syncAccounts(mdbPath, dbCompany.id, fyIndex === 1);

        // ── Step B: Items ─────────────────────────────────────────────────────
        emit(Math.floor(fyPctBase + (fyPctEnd - fyPctBase) * 0.25), `Syncing Items (${fyLabel})…`);
        await this._syncItems(mdbPath, dbCompany.id);

        // ── Step C: Vouchers + line items + batches (incremental or full wipe) ─────
        emit(Math.floor(fyPctBase + (fyPctEnd - fyPctBase) * 0.45), `Syncing Vouchers (${fyLabel})…`);
        await this._syncVouchers(mdbPath, dbFy, emit, fyPctBase, fyPctEnd, _options);

        // ── Step D: Batches ───────────────────────────────────────────────────
        emit(Math.floor(fyPctBase + (fyPctEnd - fyPctBase) * 0.95), `Syncing Batches (${fyLabel})…`);
        await this._syncBatches(mdbPath, dbCompany, dbFy);

        console.log(`[SyncEngine] FY ${fyLabel} complete.`);
      } // end FY loop

      // ── Post-sync: CRM + Loyalty + WhatsApp Auto-Add Group + Company SQL Export ──
      emit(91, 'Running post-sync tasks…');
      await this._postSyncCRM().catch(e => console.error('[CRM]', e.message));
      await this._postSyncPaymentReceipts().catch(e => console.error('[PaymentReceipts]', e.message));
      await this._postSyncPaymentAdvices().catch(e => console.error('[PaymentAdvices]', e.message));
      await this._autoAddWhatsAppGroupMembers().catch(e => console.error('[WhatsAppAutoAdd]', e.message));
      await this.processLoyalty(dbCompany.companyCode).catch(e => console.error('[Loyalty]', e.message));

      emit(96, 'Exporting company SQL data files to Data folder…');
      await this.exportCompanyDataSql(dbCompany).catch(e => console.error('[SqlExport]', e.message));

      emit(100, `${mode} sync complete!`);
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
  async _syncAccounts(mdbPath, companyId, isFirstYear) {
    let groupMap = new Map();
    try {
      const groups = await this.reader.queryMdb(mdbPath, `SELECT Code, Name FROM Master1 WHERE MasterType = 1`, this.password);
      if (groups) groups.forEach(g => groupMap.set(g.Code?.toString(), g.Name));
    } catch  {}

    // Pre-fetch Aadhaar numbers from BillingDet (Billing Customers on bills/invoices)
    let billingAadhaarByMobile = new Map();
    let billingAadhaarByName = new Map();
    try {
      const bRows = await this.reader.queryMdb(mdbPath, `SELECT PartyName, MobileNo, AdharNo FROM BillingDet WHERE AdharNo IS NOT NULL AND AdharNo <> ''`, this.password, true);
      if (bRows) {
        for (const b of bRows) {
          const raw = (b.AdharNo || '').toString().replace(/[\s-]/g, '');
          if (/^[2-9]\d{11}$/.test(raw)) {
            const mob = (b.MobileNo || '').toString().replace(/\D/g, '').slice(-10);
            if (mob.length === 10) billingAadhaarByMobile.set(mob, raw);
            const pName = (b.PartyName || '').toString().trim().toLowerCase();
            if (pName) billingAadhaarByName.set(pName, raw);
          }
        }
      }
    } catch  {}

    // Pre-fetch MasterSupport for party credit limits (D1) and credit days (D2)
    let masterSupportMap = new Map();
    try {
      const msRows = await this.reader.queryMdb(
        mdbPath,
        `SELECT MasterCode, MAX(D1) AS CreditLimit, MAX(D2) AS CreditDays FROM MasterSupport WHERE (D1 > 0 OR D2 > 0) GROUP BY MasterCode`,
        this.password,
        true
      );
      if (msRows) {
        for (const ms of msRows) {
          const mCode = ms.MasterCode?.toString();
          if (mCode) {
            masterSupportMap.set(mCode, {
              creditLimit: parseFloat(ms.CreditLimit) || 0,
              creditDays: Math.round(parseFloat(ms.CreditDays) || 0)
            });
          }
        }
      }
    } catch  {}

    const sql = `
      SELECT m.Code, m.Name, m.ParentGrp,
             a.Address1, a.Address2, a.Address3, a.Address4, a.Mobile, a.ITPAN, a.GSTNo, a.C3,
             a.Date1, a.Date2,
             f.D1 AS OpenBal
      FROM   (Master1 AS m
              LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
              LEFT JOIN Folio1            AS f ON m.Code = f.MasterCode
      WHERE  m.MasterType = 2
    `;
    let rows = [];
    try { 
      rows = await this.reader.queryMdb(mdbPath, sql, this.password); 
    } catch  {
      // Fallback in case C3, ITPAN or Address2 are not present in a custom MDB
      try {
        const fallbackSql = `
          SELECT m.Code, m.Name, m.ParentGrp,
                 a.Address1, a.Mobile, a.ITPAN, a.GSTNo,
                 f.D1 AS OpenBal
          FROM   (Master1 AS m
                  LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
                  LEFT JOIN Folio1            AS f ON m.Code = f.MasterCode
          WHERE  m.MasterType = 2
        `;
        rows = await this.reader.queryMdb(mdbPath, fallbackSql, this.password);
      } catch  {
        try {
          const bareSql = `
            SELECT m.Code, m.Name, m.ParentGrp,
                   a.Address1, a.Mobile,
                   f.D1 AS OpenBal
            FROM   (Master1 AS m
                    LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
                    LEFT JOIN Folio1            AS f ON m.Code = f.MasterCode
            WHERE  m.MasterType = 2
          `;
          rows = await this.reader.queryMdb(mdbPath, bareSql, this.password);
        } catch (bareErr) {
          console.error('[Accounts] Query failed:', bareErr.message); 
          return;
        }
      }
    }
    if (!rows || rows.length === 0) return;

    // Pre-fetch existing accounts from BusySync database to preserve DOB, Anniversary, and user edits
    let existingAccountMap = new Map();
    try {
      const existingAccs = await prisma.account.findMany({
        where: { companyId },
        select: { masterCode: true, mobileNo: true, aadharNo: true, dob: true, anniversary: true, address: true }
      });
      existingAccs.forEach(ea => existingAccountMap.set(ea.masterCode, ea));
    } catch  {}

    const parseBusyDate = (d) => {
      if (!d) return null;
      const str = d.toString().trim();
      if (str.startsWith('1899') || str.startsWith('1900-01-01')) return null;
      try {
        const dt = new Date(d);
        if (!isNaN(dt.getTime()) && dt.getFullYear() > 1900 && dt.getFullYear() <= new Date().getFullYear()) {
          return dt.toISOString().slice(0, 10);
        }
      } catch  {}
      return null;
    };

    // Build upsert payloads in memory, then fire in parallel chunks
    const CHUNK = 50;

    const buildAccountUpsert = (row) => {
      const code = row.Code?.toString();
      if (!code) return null;
      const openingBal = (parseFloat(row.OpenBal) || 0) * -1;
      const grpVal = row.ParentGrp ? (groupMap.get(row.ParentGrp.toString()) || row.ParentGrp.toString()) : null;
      const existing = existingAccountMap.get(code);

      // Auto-detect 12-digit Aadhaar Card number:
      let aadharNo = null;
      let panNo = null;
      let gstNo = (row.GSTNo || '').trim() || null;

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
      const creditLimit = msInfo ? msInfo.creditLimit : undefined;
      const creditDays = msInfo ? msInfo.creditDays : undefined;

      const updateData = {
        name: row.Name,
        parentGrp: grpVal,
        openingBal,
        ...(creditLimit !== undefined ? { creditLimit } : {}),
        ...(creditDays !== undefined ? { creditDays } : {}),
        ...(row.Address1?.trim() ? { address: row.Address1.trim() } : {}),
        ...(row.Mobile?.trim() ? { mobileNo: row.Mobile.trim() } : {}),
        ...(aadharNo ? { aadharNo } : {}),
        ...(panNo ? { panNo } : {}),
        ...(gstNo ? { gstNo } : {}),
        ...(busyDob && (!existing || !existing.dob) ? { dob: busyDob } : {}),
        ...(busyAnniversary && (!existing || !existing.anniversary) ? { anniversary: busyAnniversary } : {})
      };

      return prisma.account.upsert({
        where:  { masterCode: code },
        update: updateData,
        create: { 
          masterCode: code, 
          name: row.Name, 
          parentGrp: grpVal, 
          address: (row.Address1 || '').trim(), 
          mobileNo: (row.Mobile || '').trim(), 
          aadharNo, panNo, gstNo,
          dob: busyDob || null,
          anniversary: busyAnniversary || null,
          openingBal, 
          creditLimit: creditLimit !== undefined ? creditLimit : 0,
          creditDays: creditDays !== undefined ? creditDays : 30,
          companyId 
        },
      });
    };

    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunkRows = rows.slice(i, i + CHUNK);
      try {
        const queries = chunkRows.map(buildAccountUpsert).filter(Boolean);
        if (queries.length > 0) await prisma.$transaction(queries);
      } catch  {
        // Fallback: execute individually sequentially to skip conflicts and avoid SQLite locks
        for (const row of chunkRows) {
          const q = buildAccountUpsert(row);
          if (q) await q.catch(() => {});
        }
      }
      await yieldEventLoop();
    }
    console.log(`[Accounts] Upserted ${rows.length} accounts.`);
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  STEP B – ITEMS
  // ──────────────────────────────────────────────────────────────────────────
  async _syncItems(mdbPath, companyId) {
    const oldestFy = await prisma.financialYear.findFirst({
      where: { companyId },
      orderBy: { folderName: 'asc' }
    });
    const oldestFyYear = oldestFy ? oldestFy.folderName.replace('FY ', '') : '';
    const isFirstFy = oldestFy ? mdbPath.includes(oldestFyYear) : true;
    
    // Fetch item groups first
    let groupMap = new Map();
    try {
      const groups = await this.reader.queryMdb(mdbPath, `SELECT Code, Name FROM Master1 WHERE MasterType = 5`, this.password);
      if (groups) groups.forEach(g => groupMap.set(g.Code?.toString(), g.Name));
    } catch  {}

    // Fetch Tran4 batch/parameter opening stock map
    let tran4Map = new Map();
    try {
      const t4Rows = await this.reader.queryMdb(mdbPath, `SELECT MasterCode1, SUM(D1) AS Tran4Stock FROM Tran4 WHERE D1 > 0 GROUP BY MasterCode1`, this.password);
      if (t4Rows) {
        t4Rows.forEach(r => {
          const c = r.MasterCode1?.toString();
          if (c) tran4Map.set(c, parseFloat(r.Tran4Stock) || 0);
        });
      }
    } catch  {}

    const sql = `
      SELECT m.Code, m.Name, m.PrintName, m.ParentGrp, m.HSNCode,
             tc.Name AS TaxCatName,
             a.OF1, a.OF2
      FROM   (Master1 AS m
              LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
              LEFT JOIN Master1 AS tc ON m.CM8 = tc.Code
      WHERE  m.MasterType = 6
    `;
    let rows = [];
    try { 
      rows = await this.reader.queryMdb(mdbPath, sql, this.password); 
    } catch (e) {
      try {
        const fallbackSql = `
          SELECT m.Code, m.Name, m.PrintName, m.ParentGrp, m.HSNCode,
                 tc.Name AS TaxCatName,
                 a.OF1
          FROM   (Master1 AS m
                  LEFT JOIN MasterAddressInfo AS a ON m.Code = a.MasterCode)
                  LEFT JOIN Master1 AS tc ON m.CM8 = tc.Code
          WHERE  m.MasterType = 6
        `;
        rows = await this.reader.queryMdb(mdbPath, fallbackSql, this.password);
      } catch (err2) {
        console.error('[Items] Query failed:', err2.message); return;
      }
    }
    if (!rows || rows.length === 0) return;

    const parseCaseSize = (val) => {
      if (val === null || val === undefined) return { raw: null, num: null };
      const str = String(val).trim();
      if (!str) return { raw: null, num: null };
      if (str.startsWith('@')) {
        const stripped = str.replace(/^@0*/, '');
        const parsed = parseFloat(stripped);
        if (!isNaN(parsed) && parsed > 0) {
          return { raw: String(parsed), num: parsed };
        }
      } else {
        const parsed = parseFloat(str);
        if (!isNaN(parsed) && parsed > 0) {
          return { raw: String(parsed), num: parsed };
        }
      }
      return { raw: str || null, num: null };
    };

    const CHUNK = 50;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const chunkRows = rows.slice(i, i + CHUNK);
      const queries = chunkRows.map(row => {
        const code = row.Code?.toString();
        if (!code) return null;
        const grp  = row.ParentGrp ? (groupMap.get(row.ParentGrp.toString()) || row.ParentGrp.toString()) : null;
        const displayName = (row.PrintName && row.PrintName.trim()) ? row.PrintName.trim() : row.Name;
        
        // Strict financial year opening stock derived from Busy's Tran4 batch opening table
        const openStockVal = tran4Map.get(code) || 0;

        const { raw: of2Raw, num: caseSizeNum } = parseCaseSize(row.OF2);

        const updateData = { 
          name: displayName, 
          parentGrp: grp, 
          mfgData: (row.OF1 || '').trim(),
          optField2: of2Raw,
          caseSize: caseSizeNum,
          hsnCode: (row.HSNCode || '').trim() || null,
          taxCategory: (row.TaxCatName || '').trim() || null
        };
        if (isFirstFy) {
          updateData.openingStock = openStockVal;
        }

        return prisma.item.upsert({
          where:  { itemCode: code },
          update: updateData,
          create: { 
            itemCode: code, 
            name: displayName, 
            parentGrp: grp, 
            mfgData: (row.OF1 || '').trim(),
            optField2: of2Raw,
            caseSize: caseSizeNum,
            hsnCode: (row.HSNCode || '').trim() || null,
            taxCategory: (row.TaxCatName || '').trim() || null,
            openingStock: openStockVal, 
            companyId 
          },
        });
      }).filter(Boolean);

      try {
        if (queries.length > 0) await prisma.$transaction(queries);
      } catch {
        // Fallback sequential execution to bypass locking
        for (const query of queries) {
          await query.catch(() => {});
        }
      }
      await yieldEventLoop();
    }
    console.log(`[Items] Upserted ${rows.length} items.`);

    // Reset openingStock to 0 for any legacy item codes not present in the active financial year MDB
    const activeCodes = new Set(rows.map(r => r.Code?.toString()).filter(Boolean));
    const existingItems = await prisma.item.findMany({
      where: { companyId },
      select: { itemCode: true, openingStock: true }
    });
    
    const itemsToReset = existingItems.filter(item => 
      item.openingStock !== 0 && !activeCodes.has(item.itemCode)
    );

    for (let i = 0; i < itemsToReset.length; i += CHUNK) {
      const chunk = itemsToReset.slice(i, i + CHUNK);
      const resetQueries = chunk.map(item => 
        prisma.item.update({
          where: { itemCode_companyId: { itemCode: item.itemCode, companyId } },
          data: { openingStock: 0 }
        })
      );
      try {
        await prisma.$transaction(resetQueries);
      } catch {
        for (const query of resetQueries) await query.catch(() => {});
      }
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  STEP C – VOUCHERS  (incremental or full wipe-and-reload)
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
          return;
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

    // A. Wipe existing vouchers based on mode
    if (dateFilter) {
      const vToDelete = await prisma.voucher.findMany({ 
        where: { financialYearId: dbFy.id, date: { gte: dateFilter } }, 
        select: { id: true } 
      });
      if (vToDelete.length > 0) {
        const ids = vToDelete.map(v => v.id);
        const CHUNK = 500;
        for (let i = 0; i < ids.length; i += CHUNK) {
          const chunk = ids.slice(i, i + CHUNK);
          await prisma.voucherItem.deleteMany({ where: { voucherId: { in: chunk } } });
          await prisma.voucher.deleteMany({ where: { id: { in: chunk } } });
        }
      }
    } else {
      await prisma.voucherItem.deleteMany({ where: { financialYearId: dbFy.id } });
      await prisma.voucher.deleteMany({ where: { financialYearId: dbFy.id } });
    }

    // B. Fetch Tran1 rows (header)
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
    let vchRows = [];
    try { 
      vchRows = await this.reader.queryMdb(mdbPath, vchSQL, this.password, true); 
    } catch  {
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
      try {
        vchRows = await this.reader.queryMdb(mdbPath, simpleVchSQL, this.password);
      } catch  {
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
        try {
          vchRows = await this.reader.queryMdb(mdbPath, bareVchSQL, this.password);
        } catch (e3) {
          console.error('[Vouchers] Tran1 query failed:', e3.message); 
          return;
        }
      }
    }

    // C. Fetch Tran2 RecType=1 (accounting lines with short narration, instrument type, instrument ref)
    const t2AccSQL = `
      SELECT VchCode, MasterCode1, MasterCode2, Value1, ShortNar, I2, C2
      FROM   Tran2
      ${dateStr ? `WHERE RecType = 1 AND Date >= #${dateStr}#` : 'WHERE RecType = 1'}
    `;
    let t2AccRows = [];
    try { 
      t2AccRows = await this.reader.queryMdb(mdbPath, t2AccSQL, this.password, true); 
    } catch  { 
      try {
        t2AccRows = await this.reader.queryMdb(mdbPath, `SELECT VchCode, MasterCode1, MasterCode2, Value1, ShortNar FROM Tran2 ${dateStr ? `WHERE RecType = 1 AND Date >= #${dateStr}#` : 'WHERE RecType = 1'}`, this.password, true);
      } catch  {
        try {
          t2AccRows = await this.reader.queryMdb(mdbPath, `SELECT VchCode, MasterCode1, MasterCode2, Value1 FROM Tran2 ${dateStr ? `WHERE RecType = 1 AND Date >= #${dateStr}#` : 'WHERE RecType = 1'}`, this.password);
        } catch (e3) {
          console.error('[Vouchers] Tran2 RecType=1 query failed:', e3.message);
        }
      }
    }

    const t2AccMap = new Map();
    let _t2AccIndex = 0;
    for (const r of (t2AccRows || [])) {
      if (++_t2AccIndex % 1000 === 0) await yieldEventLoop();
      const vc = r.VchCode?.toString();
      if (!vc) continue;
      if (!t2AccMap.has(vc)) t2AccMap.set(vc, []);
      t2AccMap.get(vc).push(r);
    }

    // D. Fetch accounts map and bill sundry codes to safeguard against sundry hijacking
    let accountNameMap = new Map();
    let sundryCodesSet = new Set();
    try {
      const accList = await prisma.account.findMany({
        where: { companyId: dbFy.companyId },
        select: { masterCode: true, name: true, parentGrp: true }
      });
      accList.forEach(a => accountNameMap.set(a.masterCode, a.name));
    } catch  {}

    try {
      const sundries = await this.reader.queryMdb(mdbPath, `SELECT Code, Name, MasterType FROM Master1 WHERE MasterType = 9`, this.password, true);
      if (sundries) sundries.forEach(s => sundryCodesSet.add(s.Code?.toString()));
    } catch  {}

    // D2. Pre-fetch OrgSalePurc (Original Sale/Purchase references for Return & Credit Note vouchers)
    let orgSalePurcMap = new Map();
    try {
      const ospRows = await this.reader.queryMdb(
        mdbPath,
        `SELECT VchCode, VchNo, VchDate, TaxableAmt, TaxAmt FROM OrgSalePurc`,
        this.password,
        true
      );
      if (ospRows) {
        for (const osp of ospRows) {
          const vc = osp.VchCode?.toString();
          if (vc) orgSalePurcMap.set(vc, osp);
        }
      }
    } catch  {}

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
      const resolvedAddress = bAddress || sAddress;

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

    // E. Bulk insert vouchers in chunks of 500
    // Use try/catch per chunk and individual upsert on conflict (skipDuplicates not supported in this Prisma version)
    const VCHUNK = 500;
    let insertedCount = 0;
    for (let i = 0; i < voucherInserts.length; i += VCHUNK) {
      const chunk = voucherInserts.slice(i, i + VCHUNK);
      try {
        const result = await prisma.voucher.createMany({ data: chunk });
        insertedCount += result.count;
      } catch  {
        // On conflict, upsert individually
        for (const row of chunk) {
          try {
            await prisma.voucher.upsert({ where: { vchCode: row.vchCode }, create: row, update: row });
            insertedCount++;
          } catch (e) {
            console.error(`[Vouchers] Failed to upsert voucher ${row.vchCode}:`, e.message);
          }
        }
      }
      await yieldEventLoop();
    }
    console.log(`[Vouchers] Inserted ${insertedCount} vouchers for FY ${dbFy.folderName}.`);

    // Evaluate Credit Limit & Credit Days Breach Alerts for newly synced sales vouchers
    try {
      const creditBreachService = require('./creditBreachService');
      const { evaluateInstantPolls } = require('./retentionCronService');
      const salesInserts = voucherInserts.filter(v => (v.type === 'SALES' || v.type === 'SALE'));
      if (salesInserts.length > 0) {
        creditBreachService.evaluateVouchers(salesInserts, dbFy.companyId).catch(e => {
          console.error('[CreditBreach] Evaluation error:', e.message);
        });
        evaluateInstantPolls(salesInserts).catch(e => {
          console.error('[InstantPoll] Evaluation error:', e.message);
        });
      }
    } catch  {}

    // Enrich accounts with billing customer Aadhaar numbers where missing
    const vchAadharRows = voucherInserts.filter(v => v.aadharNo && (v.accountCode || v.mobileNo));
    if (vchAadharRows.length > 0) {
      for (const v of vchAadharRows) {
        if (v.accountCode) {
          await prisma.account.updateMany({
            where: { masterCode: v.accountCode, aadharNo: null },
            data: { aadharNo: v.aadharNo }
          }).catch(() => {});
        }
        if (v.mobileNo && v.mobileNo.length >= 10) {
          await prisma.account.updateMany({
            where: { mobileNo: v.mobileNo, aadharNo: null },
            data: { aadharNo: v.aadharNo }
          }).catch(() => {});
        }
      }
    }

    emit(Math.floor(pctBase + (pctEnd - pctBase) * 0.65), `Syncing line items (${dbFy.folderName})…`);

    // F. Build in-memory map vchCode → DB id & type
    const dbVouchers = await prisma.voucher.findMany({
      where:  { financialYearId: dbFy.id },
      select: { id: true, vchCode: true, type: true },
    });
    const vchIdMap = new Map(dbVouchers.map(v => [v.vchCode, { id: v.id, type: v.type }]));

    // G. Fetch Tran2 RecType=2 (item lines) — only for the vouchers we just fetched
    let t2Items = [];
    if (voucherInserts.length > 0 || !dateFilter) {
      const t2ItemSQL = `
        SELECT t2.VchCode, t2.MasterCode1, t2.Value1, t2.Value3
        FROM   Tran2 AS t2
        ${dateStr ? 'INNER JOIN Tran1 AS t1 ON t2.VchCode = t1.VchCode' : ''}
        WHERE  t2.RecType = 2
        ${dateStr ? `AND t1.Date >= #${dateStr}#` : ''}
      `;
      try { t2Items = await this.reader.queryMdb(mdbPath, t2ItemSQL, this.password); }
      catch (e) { console.error('[VoucherItems] Tran2 RecType=2 query failed:', e.message); }
    }

    // H. Fetch Tran3 for batch info per line item
    const t3SQL = `
      SELECT t3.VchCode, t3.MasterCode1, t3.[No] AS batchNo, t3.DueDate AS expiryDate
      FROM   Tran3 AS t3
      ${dateStr ? 'INNER JOIN Tran1 AS t1 ON t3.VchCode = t1.VchCode' : ''}
      WHERE  t3.RecType = 2 AND t3.[No] IS NOT NULL
      ${dateStr ? `AND t1.Date >= #${dateStr}#` : ''}
    `;
    let t3Rows = [];
    try { t3Rows = await this.reader.queryMdb(mdbPath, t3SQL, this.password); }
    catch (e) { console.error('[Batches] Tran3 query failed:', e.message); }

    // H2. Fetch POSDet for Settlement info
    const posSQL = `
      SELECT p.VchCode, p.CashAmt, p.ChequeAmt, p.CCAmt1, p.CCAmt2, p.CCAmt3, 
             p.CashAccCode, p.ChequeAccCode, p.CCAccCode1, p.CCAccCode2, p.CCAccCode3
      FROM   POSDet AS p
      ${dateStr ? `INNER JOIN Tran1 AS t1 ON p.VchCode = t1.VchCode WHERE t1.Date >= #${dateStr}#` : ''}
    `;
    let posRows = [];
    try { posRows = await this.reader.queryMdb(mdbPath, posSQL, this.password); }
    catch (e) { console.error('[PosSettlement] POSDet query failed:', e.message); }

    const batchInfoMap = new Map();
    let _bInfoIndex = 0;
    for (const b of (t3Rows || [])) {
      if (++_bInfoIndex % 1000 === 0) await yieldEventLoop();
      const bStr = b.batchNo ? b.batchNo.toString().trim() : '';
      if (!bStr) continue;
      const key = `${b.VchCode}_${b.MasterCode1}`;
      if (!batchInfoMap.has(key)) {
        batchInfoMap.set(key, { batchNumber: bStr, expiryDate: b.expiryDate ? new Date(b.expiryDate) : null });
      }
    }

    // I. Build VoucherItem inserts
    const itemInserts = [];
    let _itemIndex = 0;
    for (const row of (t2Items || [])) {
      if (++_itemIndex % 1000 === 0) await yieldEventLoop();
      const vchKey = `${row.VchCode}-${dbFy.id}`;
      const vData  = vchIdMap.get(vchKey);
      if (!vData) continue;
      
      const vId = vData.id;
      const type = vData.type;

      const bInfo = batchInfoMap.get(`${row.VchCode}_${row.MasterCode1}`);
      
      const rawQty = parseFloat(row.Value1) || 0;
      const rawAmt = parseFloat(row.Value3) || 0;
      
      let uiQty = rawQty;
      let uiAmt = rawAmt;

      // Busy stores outward movements (Sales, Purchase Returns) as negative internally.
      // To get the user-entered value (which could be negative for a return within a sale), we flip the sign.
      if (['SALES', 'PURCHASE_RETURN', 'MATERIAL_ISSUE', 'STOCK_JOURNAL_OUT'].includes(type)) {
        uiQty = -rawQty;
        uiAmt = -rawAmt;
      }

      itemInserts.push({
        voucherId:       vId,
        financialYearId: dbFy.id,
        itemCode:        row.MasterCode1?.toString() || null,
        qty:             uiQty,
        amount:          uiAmt,
        batchNumber:     bInfo ? bInfo.batchNumber : null,
        expiryDate:      bInfo ? bInfo.expiryDate  : null,
      });
    }

    // J. Bulk insert VoucherItems in chunks of 500
    const syncedVchIds = [...new Set(itemInserts.map(i => i.voucherId))];
    if (syncedVchIds.length > 0) {
      const VCHUNK = 500;
      for (let i = 0; i < syncedVchIds.length; i += VCHUNK) {
        try {
          await prisma.voucherItem.deleteMany({
            where: { voucherId: { in: syncedVchIds.slice(i, i + VCHUNK) } }
          });
        } catch  {
          // Ignore delete errors
        }
      }
    }

    const ICHUNK = 500;
    for (let i = 0; i < itemInserts.length; i += ICHUNK) {
      try {
        await prisma.voucherItem.createMany({ data: itemInserts.slice(i, i + ICHUNK) });
      } catch  {
        // Skip duplicate errors silently on incremental sync
      }
      await yieldEventLoop();
    }
    console.log(`[VoucherItems] Inserted ${itemInserts.length} line items for FY ${dbFy.folderName}.`);

    // K. Build and Insert PosSettlement
    const posMapByVchId = new Map();
    console.log(`[PosSettlement] posRows fetched: ${posRows ? posRows.length : 0}`);
    for (const p of (posRows || [])) {
      if (!p.VchCode) continue;
      const uniqueKey = `${p.VchCode}-${dbFy.id}`;
      const dbVch = vchIdMap.get(uniqueKey);
      if (!dbVch) continue;

      const vId = dbVch.id;
      const cashAmt = parseFloat(p.CashAmt) || 0;
      const chequeAmt = parseFloat(p.ChequeAmt) || 0;
      const ccAmt1 = parseFloat(p.CCAmt1) || 0;
      const ccAmt2 = parseFloat(p.CCAmt2) || 0;
      const ccAmt3 = parseFloat(p.CCAmt3) || 0;

      if (!posMapByVchId.has(vId)) {
        posMapByVchId.set(vId, {
          voucherId:     vId,
          cashAmt:       cashAmt,
          chequeAmt:     chequeAmt,
          ccAmt1:        ccAmt1,
          ccAmt2:        ccAmt2,
          ccAmt3:        ccAmt3,
          cashAccCode:   (p.CashAccCode?.toString() || '').trim(),
          chequeAccCode: (p.ChequeAccCode?.toString() || '').trim(),
          ccAccCode1:    (p.CCAccCode1?.toString() || '').trim(),
          ccAccCode2:    (p.CCAccCode2?.toString() || '').trim(),
          ccAccCode3:    (p.CCAccCode3?.toString() || '').trim(),
        });
      } else {
        const existing = posMapByVchId.get(vId);
        existing.cashAmt += cashAmt;
        existing.chequeAmt += chequeAmt;
        existing.ccAmt1 += ccAmt1;
        existing.ccAmt2 += ccAmt2;
        existing.ccAmt3 += ccAmt3;
      }
    }

    const posInserts = Array.from(posMapByVchId.values());
    if (posInserts.length > 0) {
      const vIds = posInserts.map(p => p.voucherId);
      const DCHUNK = 500;
      for (let i = 0; i < vIds.length; i += DCHUNK) {
        await prisma.posSettlement.deleteMany({ 
          where: { voucherId: { in: vIds.slice(i, i + DCHUNK) } } 
        }).catch(() => {});
      }
      
      const PCHUNK = 500;
      let posInserted = 0;
      for (let i = 0; i < posInserts.length; i += PCHUNK) {
        const chunk = posInserts.slice(i, i + PCHUNK);
        try {
          const result = await prisma.posSettlement.createMany({ data: chunk });
          posInserted += result.count;
        } catch  {
          for (const item of chunk) {
            await prisma.posSettlement.create({ data: item }).catch(() => {});
          }
        }
      }
      console.log(`[PosSettlement] Inserted ${posInserted} POS settlements for FY ${dbFy.folderName}.`);
    }

    // L. Fetch and Insert Bill Sundry lines (Tran2 RecType = 3)
    try {
      const sundrySQL = `
        SELECT t2.VchCode, t2.MasterCode1, t2.Value1, t2.Value2, t2.Value3
        FROM   Tran2 AS t2
        ${dateStr ? 'INNER JOIN Tran1 AS t1 ON t2.VchCode = t1.VchCode' : ''}
        WHERE  t2.RecType = 3
        ${dateStr ? `AND t1.Date >= #${dateStr}#` : ''}
      `;
      const sundryRows = await this.reader.queryMdb(mdbPath, sundrySQL, this.password);
      if (sundryRows && sundryRows.length > 0) {
        const sMasters = await this.reader.queryMdb(mdbPath, 'SELECT Code, Name, PrintName FROM Master1 WHERE MasterType = 9', this.password, true);
        const sMap = new Map();
        (sMasters || []).forEach(m => sMap.set(m.Code?.toString(), (m.PrintName || m.Name || '').trim()));

        const sundryInserts = [];
        for (const s of sundryRows) {
          const vKey = `${s.VchCode}-${dbFy.id}`;
          const dbV = vchIdMap.get(vKey);
          if (!dbV) continue;

          const sCode = s.MasterCode1?.toString() || '';
          sundryInserts.push({
            voucherId: dbV.id,
            financialYearId: dbFy.id,
            sundryCode: sCode,
            name: sMap.get(sCode) || `Sundry ${sCode}`,
            rate: parseFloat(s.Value1) || 0,
            amount: parseFloat(s.Value3) || 0,
          });
        }

        if (sundryInserts.length > 0) {
          const SCHUNK = 500;
          for (let i = 0; i < sundryInserts.length; i += SCHUNK) {
            try {
              await prisma.voucherBillSundry.createMany({ data: sundryInserts.slice(i, i + SCHUNK) });
            } catch  {}
            await yieldEventLoop();
          }
          console.log(`[BillSundries] Inserted ${sundryInserts.length} bill sundries for FY ${dbFy.folderName}.`);
        }
      }
    } catch (sundryErr) {
      console.warn('[BillSundries] Bill Sundry sync warning:', sundryErr.message);
    }

    // M. Post-Sync Voucher Integrity Safeguard Audit
    await this._auditVoucherIntegrity(dbFy.id, accountNameMap, sundryCodesSet);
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
        let healed = 0;
        let _auditIdx = 0;
        for (const v of suspiciousVouchers) {
          if (++_auditIdx % 500 === 0) await yieldEventLoop();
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
            await prisma.voucher.update({
              where: { id: v.id },
              data: { partyName: fixedPartyName || '' }
            }).catch(() => {});
            healed++;
          }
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
  //  STEP D – BATCHES (PhysicalStock/Tran3 aggregation)
  // ──────────────────────────────────────────────────────────────────────────
  async _syncBatches(mdbPath, dbCompany, dbFy) {
    const sql = `
      SELECT MasterCode1, [No] AS batchNo, DueDate AS expiryDate, Value1
      FROM   Tran3
      WHERE  [No] IS NOT NULL AND DueDate IS NOT NULL
    `;
    let rows = [];
    try { rows = await this.reader.queryMdb(mdbPath, sql, this.password); }
    catch (e) { console.error('[Batches] Query failed:', e.message); return; }

    if (!rows || rows.length === 0) return;

    // Load valid item codes to filter out account-code ghost entries
    const itemCodes = new Set(
      (await prisma.item.findMany({ where: { companyId: dbCompany.id }, select: { itemCode: true } }))
        .map(i => i.itemCode)
    );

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
          batchNumber:     batchNo,
          expiryDate:      b.expiryDate ? new Date(b.expiryDate) : null,
          closingStock:    0,
          companyId:       dbCompany.id,
          financialYearId: dbFy.id,
          mfgDate:         null,
        });
      }
      const entry = batchMap.get(key);
      entry.closingStock += parseFloat(b.Value1) || 0;
      if (b.expiryDate && !entry.expiryDate) entry.expiryDate = new Date(b.expiryDate);
    }

    // Upsert each batch
    for (const b of batchMap.values()) {
      await prisma.batch.upsert({
        where:  { itemCode_batchNumber: { itemCode: b.itemCode, batchNumber: b.batchNumber } },
        update: { expiryDate: b.expiryDate, closingStock: b.closingStock },
        create: b,
      }).catch(() => {});
    }
    console.log(`[Batches] Upserted ${batchMap.size} batches for FY ${dbFy.folderName}.`);
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  POST-SYNC: CRM Feedback Scheduling
  // ──────────────────────────────────────────────────────────────────────────
  async _postSyncCRM() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentSales   = await prisma.voucher.findMany({
      where:   { type: 'SALES', mobileNo: { not: '' }, date: { gte: thirtyDaysAgo } },
      include: { items: true },
    });

    const itemCodes = [...new Set(recentSales.flatMap(v => v.items.map(i => i.itemCode)).filter(Boolean))];
    const items = [];
    const ICHUNKS = 500;
    for (let i = 0; i < itemCodes.length; i += ICHUNKS) {
      const chunk = itemCodes.slice(i, i + ICHUNKS);
      const fetched = await prisma.item.findMany({ where: { itemCode: { in: chunk } } });
      items.push(...fetched);
    }
    const itemMap = new Map(items.map(i => [i.itemCode, i.name]));

    const template   = await prisma.messageTemplate.findUnique({ where: { name: 'FEEDBACK' } });
    const delayDays  = template?.delayDays ?? 3;

    const whitelisted         = await prisma.feedbackItem.findMany();
    const whitelistedCodes    = new Set(whitelisted.map(f => f.itemCode));
    if (whitelistedCodes.size === 0) return;

    const today        = new Date();
    const twoDaysAgo   = new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000);
    const scheduledData = [];

    for (const sale of recentSales) {
      const validItems = (sale.items || []).filter(i => i.itemCode && whitelistedCodes.has(i.itemCode));
      for (const vi of validItems) {
        const itemName    = itemMap.get(vi.itemCode) || 'Products';
        const existing    = await prisma.scheduledMessage.findFirst({ where: { voucherId: sale.id, itemName } });
        if (existing) continue;

        const scheduledDate = new Date(sale.date);
        scheduledDate.setDate(scheduledDate.getDate() + delayDays);
        if (scheduledDate < twoDaysAgo) continue;

        scheduledData.push({
          voucherId:    sale.id,
          accountCode:  sale.accountCode,
          customerName: sale.partyName || sale.accountCode || 'Customer',
          mobileNo:     sale.mobileNo,
          itemName,
          scheduledDate: scheduledDate < today ? today : scheduledDate,
          status:       'PENDING',
        });
      }
    }
    if (scheduledData.length > 0) {
      await prisma.scheduledMessage.createMany({ data: scheduledData });
      console.log(`[CRM] Scheduled ${scheduledData.length} feedback messages.`);
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  //  POST-SYNC: Automated Payment Receipt & Confirmation WhatsApp Dispatch
  // ──────────────────────────────────────────────────────────────────────────
  async _postSyncPaymentReceipts() {
    try {
      const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      if (!waSetting || waSetting.autoPaymentReceiptsEnabled === false) {
        return;
      }

      const today = new Date();
      const threeDaysAgo = new Date(today.getTime() - 3 * 24 * 60 * 60 * 1000);
      const recentReceipts = await prisma.voucher.findMany({
        where: {
          type: 'RECEIPT',
          totalAmt: { gt: 0 },
          date: { gte: threeDaysAgo },
          mobileNo: { not: '' }
        },
        orderBy: { date: 'desc' },
        take: 50
      });

      if (recentReceipts.length === 0) return;

      const pdfService = require('./pdfService');
      const passbookService = require('./passbookService');
      const { formatBusyMessage } = require('../utils/busyMessageFormatter');

      let scheduledCount = 0;

      for (const rcp of recentReceipts) {
        const cleanMobile = String(rcp.mobileNo || '').replace(/[^0-9]/g, '').slice(-10);
        if (!cleanMobile || cleanMobile.length !== 10) continue;

        // Verify if already queued or sent
        const existing = await prisma.scheduledMessage.findFirst({
          where: {
            voucherId: rcp.id,
            messageType: 'PAYMENT_RECEIPT'
          }
        });
        if (existing) continue;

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
          const baseUrl = (waSetting?.busyPassbookBaseUrl || 'http://localhost:3000').replace(/\/+$/, '');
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

        await prisma.scheduledMessage.create({
          data: {
            voucherId: rcp.id,
            accountCode: rcp.accountCode,
            customerName: partyName,
            mobileNo: cleanMobile,
            scheduledDate: new Date(),
            status: 'PENDING',
            messageType: 'PAYMENT_RECEIPT',
            message: formattedMsg,
            mediaUrl: (typeof pdfPath === 'string' ? pdfPath : (pdfPath?.filePath || null))
          }
        });

        scheduledCount++;
      }

      if (scheduledCount > 0) {
        console.log(`[SyncEngine] Enqueued ${scheduledCount} instant payment confirmation receipts.`);
        const whatsappService = require('./whatsappService');
        whatsappService.processScheduledMessages().catch(() => {});
      }
    } catch (err) {
      console.error('[SyncEngine] Error processing post-sync payment receipts:', err.message);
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

      const pdfService = require('./pdfService');
      const { formatBusyMessage } = require('../utils/busyMessageFormatter');

      let scheduledCount = 0;

      for (const pay of recentPayments) {
        const cleanMobile = String(pay.mobileNo || '').replace(/[^0-9]/g, '').slice(-10);
        if (!cleanMobile || cleanMobile.length !== 10) continue;

        // Verify if already queued or sent
        const existing = await prisma.scheduledMessage.findFirst({
          where: {
            voucherId: pay.id,
            messageType: 'SUPPLIER_PAYMENT_ADVICE'
          }
        });
        if (existing) continue;

        let supplierName = pay.partyName || '';
        let supplierAddress = pay.address || '';
        let supplierGstin = '';
        let closingBal = 0;
        let prevBal = 0;

        // Fetch supplier account info if available
        try {
          if (pay.accountCode) {
            const acc = await prisma.account.findFirst({
              where: { code: pay.accountCode }
            });
            if (acc) {
              if (!supplierName) supplierName = acc.name;
              if (!supplierAddress) supplierAddress = [acc.address1, acc.address2].filter(Boolean).join(', ');
              supplierGstin = acc.gstNo || '';
              closingBal = Math.abs(acc.opBal || 0);
            }
          }
          prevBal = closingBal + (pay.totalAmt || 0);
        } catch  {}

        supplierName = supplierName || 'Respected Supplier / Partner';

        // Extract bank/UTR details and narrations
        let bankName = 'Bank Transfer / Cheque';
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

        await prisma.scheduledMessage.create({
          data: {
            voucherId: pay.id,
            accountCode: pay.accountCode,
            customerName: supplierName,
            mobileNo: cleanMobile,
            scheduledDate: new Date(),
            status: 'PENDING',
            messageType: 'SUPPLIER_PAYMENT_ADVICE',
            message: formattedMsg,
            mediaUrl: pdfPath || null
          }
        });

        scheduledCount++;
      }

      if (scheduledCount > 0) {
        console.log(`[SyncEngine] Enqueued ${scheduledCount} supplier payment advice slips.`);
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
  async processLoyalty(companyIdentifier = 'COMP0001', isManual = false) {
    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: companyIdentifier },
          { id: companyIdentifier }
        ]
      }
    });
    const companyCode = comp ? comp.companyCode : 'COMP0001';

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

    const globalPPAmount      = settings?.globalPointsPerAmount || 0.01;
    const msgTemplate         = settings?.messageTemplate ||
      'Hello {{name}}, you have earned {{points}} loyalty points! Total: {{totalPoints}}. Tier: {{tier}}. Thanks!';

    const rules    = await prisma.loyaltyRule.findMany({ where: { isActive: true } });
    const ruleMap  = new Map(rules.map(r => [r.itemCode, r]));

    const tiers    = await prisma.loyaltyTier.findMany({ orderBy: { minPoints: 'desc' } });

    const processed  = await prisma.loyaltyTransaction.findMany({ select: { voucherId: true } });
    const processedIds = new Set(processed.map(t => t.voucherId));

    const voucherWhere = {
      type: { in: ['SALES', 'SALES_RETURN'] },
      accountCode: { not: null }
    };
    if (comp) {
      voucherWhere.financialYear = { companyId: comp.id };
    }
    if (settings?.startDate) voucherWhere.date = { gte: settings.startDate };

    const pending        = await prisma.voucher.findMany({ where: voucherWhere, include: { items: true } });
    const toProcess      = isManual ? pending : pending.filter(v => !processedIds.has(String(v.id)) && v.accountCode);
    const isRealtime     = toProcess.length < 50;

    // Load account lookup maps
    const allAccounts    = await prisma.account.findMany();
    const accountByCode  = new Map(allAccounts.map(a => [a.masterCode, a]));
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

    const txData         = [];
    const accountPoints  = {};

    for (const voucher of toProcess) {
      let targetAccountCode = voucher.accountCode;
      let targetName = (voucher.partyName || '').trim();
      let targetMobile = voucher.mobileNo ? voucher.mobileNo.replace(/[^0-9]/g, '').slice(-10) : '';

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
                  companyId: comp ? comp.id : 'COMP0001'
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
                  companyId: comp ? comp.id : 'COMP0001'
                }
              });
              accountByCode.set(code, matchedAcc);
            } catch  {}
          }
          targetAccountCode = code;
        } else {
          // Anonymous cash sale without customer name or phone
          continue;
        }
      } else {
        // Regular debtor account: populate mobile from voucher if account had none
        if (baseAcc && (!baseAcc.mobileNo || !baseAcc.mobileNo.trim()) && targetMobile && targetMobile.length === 10) {
          try {
            await prisma.account.update({
              where: { id: baseAcc.id },
              data: { mobileNo: targetMobile }
            });
            baseAcc.mobileNo = targetMobile;
            accountByMobile.set(targetMobile, baseAcc);
          } catch  {}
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

    // Bulk insert transactions safely skipping duplicate voucherIds in SQLite
    for (const tx of txData) {
      try {
        await prisma.loyaltyTransaction.create({ data: tx });
      } catch  {
        // Skip duplicate voucherId silently
      }
    }

    // Update balances and tiers
    for (const [accCode, pts] of Object.entries(accountPoints)) {
      let loyalty = await prisma.customerLoyalty.findUnique({ where: { accountCode: accCode } });
      if (!loyalty) {
        loyalty = await prisma.customerLoyalty.create({ data: { accountCode: accCode, totalPoints: pts } });
      } else {
        loyalty = await prisma.customerLoyalty.update({ where: { accountCode: accCode }, data: { totalPoints: loyalty.totalPoints + pts } });
      }

      const newTier = tiers.find(t => loyalty.totalPoints >= t.minPoints) || null;
      if (newTier && loyalty.tierId !== newTier.id) {
        await prisma.customerLoyalty.update({ where: { accountCode: accCode }, data: { tierId: newTier.id } });
        loyalty.tierId = newTier.id;
      }

      if (isRealtime && pts > 0) {
        const acc    = await prisma.account.findUnique({ where: { masterCode: accCode } });
        const vch    = toProcess.find(v => v.accountCode === accCode);
        const mobile = vch?.mobileNo || acc?.mobileNo;
        const name   = vch?.partyName || acc?.name || 'Customer';
        if (mobile) {
          const msg = msgTemplate
            .replace('{{name}}',        name)
            .replace('{{points}}',      pts.toFixed(2))
            .replace('{{totalPoints}}', loyalty.totalPoints.toFixed(2))
            .replace('{{tier}}',        newTier?.name || 'Standard');
          try {
            const ws = require('./whatsappService');
            await ws.sendMessage(mobile, msg);
          } catch (e) { console.error('[Loyalty] WhatsApp send failed:', e.message); }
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
      const fs = require('fs');
      const dataDir = path.join(process.cwd(), '..', 'Data'); // Project Data folder
      const fallbackDir = path.join(process.cwd(), 'Data');
      const targetBaseDir = fs.existsSync(dataDir) ? dataDir : fallbackDir;
      const companyFolder = path.join(targetBaseDir, dbCompany.companyCode);

      if (!fs.existsSync(companyFolder)) {
        fs.mkdirSync(companyFolder, { recursive: true });
      }

      console.log(`[SqlExport] Generating SQL data dump for ${dbCompany.companyCode} at ${companyFolder}...`);

      const company = await prisma.company.findUnique({
        where: { id: dbCompany.id },
        include: { financialYears: true }
      });
      if (!company) return;

      const fyIds = company.financialYears.map(fy => fy.id);

      const accounts = await prisma.account.findMany({ where: { companyId: company.id } });
      const items = await prisma.item.findMany({ where: { companyId: company.id } });
      const batches = await prisma.batch.findMany({ where: { companyId: company.id } });
      const vouchers = await prisma.voucher.findMany({
        where: { financialYearId: { in: fyIds } },
        include: { items: true, posSettlement: true }
      });

      const sqlVal = (val) => {
        if (val === null || val === undefined) return 'NULL';
        if (typeof val === 'number') return val;
        if (typeof val === 'boolean') return val ? 1 : 0;
        if (val instanceof Date) return `'${val.toISOString()}'`;
        const str = String(val).replace(/'/g, "''");
        return `'${str}'`;
      };

      const sqlLines = [];
      sqlLines.push(`-- ============================================================`);
      sqlLines.push(`-- BUSYSYNC DATA EXPORT FOR COMPANY: ${company.name} (${company.companyCode})`);
      sqlLines.push(`-- Generated At: ${new Date().toISOString()}`);
      sqlLines.push(`-- ============================================================`);
      sqlLines.push(`BEGIN TRANSACTION;`);
      sqlLines.push(``);

      // 1. Company Record
      sqlLines.push(`-- 1. Company Record`);
      sqlLines.push(`INSERT OR REPLACE INTO Company (id, companyCode, name, address, gstin) VALUES (${sqlVal(company.id)}, ${sqlVal(company.companyCode)}, ${sqlVal(company.name)}, ${sqlVal(company.address)}, ${sqlVal(company.gstin)});`);
      sqlLines.push(``);

      // 2. Financial Years
      sqlLines.push(`-- 2. Financial Years (${company.financialYears.length} records)`);
      for (const fy of company.financialYears) {
        sqlLines.push(`INSERT OR REPLACE INTO FinancialYear (id, companyId, startDate, endDate, folderName, path) VALUES (${sqlVal(fy.id)}, ${sqlVal(fy.companyId)}, ${sqlVal(fy.startDate)}, ${sqlVal(fy.endDate)}, ${sqlVal(fy.folderName)}, ${sqlVal(fy.path)});`);
      }
      sqlLines.push(``);

      // 3. Accounts
      sqlLines.push(`-- 3. Accounts (${accounts.length} records)`);
      for (const acc of accounts) {
        sqlLines.push(`INSERT OR REPLACE INTO Account (id, masterCode, name, parentGrp, address, mobileNo, companyId, openingBal) VALUES (${sqlVal(acc.id)}, ${sqlVal(acc.masterCode)}, ${sqlVal(acc.name)}, ${sqlVal(acc.parentGrp)}, ${sqlVal(acc.address)}, ${sqlVal(acc.mobileNo)}, ${sqlVal(acc.companyId)}, ${sqlVal(acc.openingBal)});`);
      }
      sqlLines.push(``);

      // 4. Items
      sqlLines.push(`-- 4. Items (${items.length} records)`);
      for (const it of items) {
        sqlLines.push(`INSERT OR REPLACE INTO Item (id, itemCode, name, parentGrp, mfgData, companyId, openingStock) VALUES (${sqlVal(it.id)}, ${sqlVal(it.itemCode)}, ${sqlVal(it.name)}, ${sqlVal(it.parentGrp)}, ${sqlVal(it.mfgData)}, ${sqlVal(it.companyId)}, ${sqlVal(it.openingStock)});`);
      }
      sqlLines.push(``);

      // 5. Batches
      sqlLines.push(`-- 5. Batches (${batches.length} records)`);
      for (const b of batches) {
        sqlLines.push(`INSERT OR REPLACE INTO Batch (id, batchNumber, expiryDate, mfgDate, closingStock, itemCode, companyId, financialYearId) VALUES (${sqlVal(b.id)}, ${sqlVal(b.batchNumber)}, ${sqlVal(b.expiryDate)}, ${sqlVal(b.mfgDate)}, ${sqlVal(b.closingStock)}, ${sqlVal(b.itemCode)}, ${sqlVal(b.companyId)}, ${sqlVal(b.financialYearId)});`);
      }
      sqlLines.push(``);

      // 6. Vouchers
      sqlLines.push(`-- 6. Vouchers (${vouchers.length} records)`);
      for (const v of vouchers) {
        sqlLines.push(`INSERT OR REPLACE INTO Voucher (id, vchCode, financialYearId, type, vchNo, date, accountCode, accountCode2, partyName, address, mobileNo, totalAmt, settledAmt) VALUES (${sqlVal(v.id)}, ${sqlVal(v.vchCode)}, ${sqlVal(v.financialYearId)}, ${sqlVal(v.type)}, ${sqlVal(v.vchNo)}, ${sqlVal(v.date)}, ${sqlVal(v.accountCode)}, ${sqlVal(v.accountCode2)}, ${sqlVal(v.partyName)}, ${sqlVal(v.address)}, ${sqlVal(v.mobileNo)}, ${sqlVal(v.totalAmt)}, ${sqlVal(v.settledAmt)});`);
        for (const item of (v.items || [])) {
          sqlLines.push(`INSERT OR REPLACE INTO VoucherItem (id, voucherId, itemCode, qty, amount, batchNumber, expiryDate, financialYearId) VALUES (${sqlVal(item.id)}, ${sqlVal(item.voucherId)}, ${sqlVal(item.itemCode)}, ${sqlVal(item.qty)}, ${sqlVal(item.amount)}, ${sqlVal(item.batchNumber)}, ${sqlVal(item.expiryDate)}, ${sqlVal(item.financialYearId)});`);
        }
      }
      sqlLines.push(``);
      sqlLines.push(`COMMIT;`);

      // Write SQL dump files
      const sqlFilePath = path.join(companyFolder, `${company.companyCode}_company_data.sql`);
      fs.writeFileSync(sqlFilePath, sqlLines.join('\n'), 'utf8');

      const standardSqlPath = path.join(companyFolder, 'company_data.sql');
      fs.writeFileSync(standardSqlPath, sqlLines.join('\n'), 'utf8');

      // Write JSON backup file
      const jsonFilePath = path.join(companyFolder, 'company_data.json');
      fs.writeFileSync(jsonFilePath, JSON.stringify({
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
      }, null, 2), 'utf8');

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

      for (const sale of recentSales) {
        if (!sale.mobileNo) continue;
        const cleanMobile = String(sale.mobileNo).replace(/[^0-9]/g, '').slice(-10);
        if (!cleanMobile || cleanMobile.length < 10) continue;

        // Deduplication Check
        if (mode === 'SET_OF_GROUPS' && setting.groupSetIds) {
          const groupSet = setting.groupSetIds.split(',').map(s => s.trim()).filter(Boolean);
          if (groupSet.length > 0) {
            const existingInSet = await prisma.whatsAppGroupMember.findFirst({
              where: { mobileNo: cleanMobile, groupId: { in: groupSet }, status: 'ACTIVE' }
            });
            if (existingInSet) continue;
          }
        } else {
          const existing = await prisma.whatsAppGroupMember.findUnique({
            where: { groupId_mobileNo: { groupId: targetGroupId, mobileNo: cleanMobile } }
          });
          if (existing && existing.status === 'ACTIVE') continue;
        }

        // Attempt API Add
        try {
          const whatsappService = require('./whatsappService');
          await whatsappService.addParticipantToGroup(targetGroupId, cleanMobile);
        } catch  {}

        // Record in SQLite
        await prisma.whatsAppGroupMember.upsert({
          where: { groupId_mobileNo: { groupId: targetGroupId, mobileNo: cleanMobile } },
          update: {
            groupName: targetGroupName,
            partyName: sale.partyName || 'Customer',
            status: 'ACTIVE',
            source: 'AUTO_SYNC',
            addedAt: new Date()
          },
          create: {
            groupId: targetGroupId,
            groupName: targetGroupName,
            mobileNo: cleanMobile,
            partyName: sale.partyName || 'Customer',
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

'use strict';

const fs = require('fs');
const path = require('path');
const MultiSoftwareDirectoryService = require('./multiSoftwareDirectoryService');

const MTIME_STATE_FILE = path.resolve(__dirname, '../../data/unified_sync_mtimes.json');

/**
 * Unified Auto-Sync Background Scheduler for Multi-Software ERPs
 * 
 * Periodically monitors and synchronizes delta updates across all 7 enabled softwares:
 * - BUSY Accounting ERP (via BDS Watcher / Fast Voucher Sync)
 * - TallyPrime (via XML Gateway Port 9000 polling)
 * - AdvPACK / PFA 9.1 (via DBF reader)
 * - Vyapar Accounting App (via SQLite & .vyapar file watcher)
 * - Marg ERP 9+ (via FoxPro DBF watcher)
 * - myBillBook (via FloBiz SQLite watcher)
 * - Universal / Cloud ERP (via incoming REST webhooks & folder imports)
 */
class UnifiedSyncScheduler {
  constructor() {
    this.intervalId = null;
    this.isRunning = false;
    this.intervalMs = 120000; // 2 minutes auto-poll interval
    this.lastMtimes = new Map(); // path -> lastModified timestamp
    this.isSyncing = false;
    this._loadPersistedMtimes();
  }

  _loadPersistedMtimes() {
    try {
      if (fs.existsSync(MTIME_STATE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(MTIME_STATE_FILE, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'number' && Number.isFinite(v)) {
              this.lastMtimes.set(k, v);
            }
          }
        }
      }
    } catch (_) {}
  }

  _savePersistedMtimes() {
    try {
      const dir = path.dirname(MTIME_STATE_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const obj = Object.fromEntries(this.lastMtimes.entries());
      fs.writeFileSync(MTIME_STATE_FILE, JSON.stringify(obj, null, 2), 'utf8');
    } catch (_) {}
  }

  /**
   * Starts the background scheduler
   */
  start(customIntervalMs = null) {
    if (this.isRunning) return;
    if (customIntervalMs && customIntervalMs >= 15000) {
      this.intervalMs = customIntervalMs;
    }

    this.isRunning = true;
    console.log(`[UnifiedSyncScheduler] 🟢 Started multi-software auto-sync worker (Interval: ${this.intervalMs / 1000}s)`);

    // Initial check after 10s warmup
    setTimeout(() => {
      this.checkAndSyncAll().catch(err => console.warn('[UnifiedSyncScheduler] Warmup notice:', err.message));
    }, 10000);

    this.intervalId = setInterval(() => {
      this.checkAndSyncAll().catch(err => console.warn('[UnifiedSyncScheduler] Interval notice:', err.message));
    }, this.intervalMs);
  }

  /**
   * Stops the background scheduler cleanly
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isRunning = false;
    console.log('[UnifiedSyncScheduler] ⏹️ Stopped multi-software auto-sync worker');
  }

  /**
   * Inspects asynchronously if target file or directory has been modified since last check
   */
  async hasModifiedSince(targetPath) {
    if (!targetPath) return false;
    try {
      const stat = await fs.promises.stat(targetPath);
      let currentMtime = stat.mtimeMs;
      if (stat.isDirectory()) {
        const entries = await fs.promises.readdir(targetPath).catch(() => []);
        for (const f of entries) {
          if (!/\.(dat|bk[1-5]|mdb|bds|accdb|dbf|db|vyapar|sqlite)$/i.test(f)) continue;
          const fStat = await fs.promises.stat(path.join(targetPath, f)).catch(() => null);
          if (fStat && fStat.mtimeMs > currentMtime) {
            currentMtime = fStat.mtimeMs;
          }
        }
      }
      const lastMtime = this.lastMtimes.get(targetPath) || 0;

      if (currentMtime > lastMtime) {
        this.lastMtimes.set(targetPath, currentMtime);
        this._savePersistedMtimes();
        return true;
      }
    } catch (_) {}
    return false;
  }

  /**
   * Runs delta synchronization across all configured software suites concurrently
   */
  async checkAndSyncAll() {
    if (this.isSyncing) return;
    this.isSyncing = true;

    try {
      const config = MultiSoftwareDirectoryService.getDirectories();
      const tasks = [];

      if (config.vyapar?.enabled !== false && config.vyapar?.path) {
        tasks.push(this._checkVyapar(config.vyapar.path));
      }
      if (config.marg?.enabled !== false && config.marg?.path) {
        tasks.push(this._checkMarg(config.marg.path));
      }
      if (config.mybillbook?.enabled !== false && config.mybillbook?.path) {
        tasks.push(this._checkMyBillBook(config.mybillbook.path));
      }
      if (config.adv?.enabled !== false && config.adv?.path) {
        tasks.push(this._checkAdv(config.adv.path));
      }

      if (tasks.length > 0) {
        await Promise.allSettled(tasks);
      }
    } catch (err) {
      console.warn('[UnifiedSyncScheduler] Cycle warning:', err.message);
    } finally {
      this.isSyncing = false;
    }
  }

  async _checkVyapar(targetPath) {
    try {
      const vyaparDir = path.resolve(__dirname, '../../Vyapar');
      const exists = await fs.promises.access(vyaparDir).then(() => true).catch(() => false);
      if (!exists) return;

      const { VyaparClient, VyaparSyncEngine } = require(vyaparDir);
      const scanRes = await VyaparClient.scanDirectory(targetPath);

      if (scanRes && Array.isArray(scanRes.companies)) {
        for (const comp of scanRes.companies) {
          if (await this.hasModifiedSince(comp.path)) {
            console.log(`[UnifiedSyncScheduler] 🔄 Auto-syncing updated Vyapar database: ${comp.name}`);
            const result = await VyaparSyncEngine.syncCompanyData(comp.path, { companyCode: comp.companyCode });
            console.log(`[UnifiedSyncScheduler] ✅ Vyapar synced: ${result.syncedParties} parties, ${result.syncedVouchers} vouchers`);
          }
        }
      }
    } catch (err) {
      console.warn('[UnifiedSyncScheduler] Vyapar check notice:', err.message);
    }
  }

  async _checkMarg(targetPath) {
    try {
      const margDir = path.resolve(__dirname, '../../Marg');
      const exists = await fs.promises.access(margDir).then(() => true).catch(() => false);
      if (!exists) return;

      const { MargClient, MargSyncEngine } = require(margDir);
      const scanRes = await MargClient.scanDirectory(targetPath);

      if (scanRes && Array.isArray(scanRes.companies)) {
        for (const comp of scanRes.companies) {
          if (await this.hasModifiedSince(comp.path)) {
            console.log(`[UnifiedSyncScheduler] 🔄 Auto-syncing updated Marg ERP firm: ${comp.name}`);
            const result = await MargSyncEngine.syncDirectory(comp.path, { companyCode: comp.companyCode });
            console.log(`[UnifiedSyncScheduler] ✅ Marg synced: ${result.syncedParties} parties, ${result.syncedVouchers} vouchers`);
          }
        }
      }
    } catch (err) {
      console.warn('[UnifiedSyncScheduler] Marg check notice:', err.message);
    }
  }

  async _checkMyBillBook(targetPath) {
    try {
      const mbbDir = path.resolve(__dirname, '../../MyBillBook');
      const exists = await fs.promises.access(mbbDir).then(() => true).catch(() => false);
      if (!exists) return;

      const { MyBillBookClient, MyBillBookSyncEngine } = require(mbbDir);
      const scanRes = await MyBillBookClient.scanDirectory(targetPath);

      if (scanRes && Array.isArray(scanRes.companies)) {
        for (const comp of scanRes.companies) {
          if (await this.hasModifiedSince(comp.path)) {
            console.log(`[UnifiedSyncScheduler] 🔄 Auto-syncing updated myBillBook company: ${comp.name}`);
            const result = await MyBillBookSyncEngine.syncSource(comp.path, { companyCode: comp.companyCode });
            console.log(`[UnifiedSyncScheduler] ✅ myBillBook synced: ${result.syncedParties} parties, ${result.syncedVouchers} vouchers`);
          }
        }
      }
    } catch (err) {
      console.warn('[UnifiedSyncScheduler] myBillBook check notice:', err.message);
    }
  }

  async _checkAdv(targetPath) {
    try {
      const advPackDir = path.resolve(__dirname, '../../AdvPack');
      const exists = await fs.promises.access(advPackDir).then(() => true).catch(() => false);
      if (!exists) return;

      const AdvSyncEngine = require(path.join(advPackDir, 'advSyncEngine'));
      if (AdvSyncEngine.isSyncing) return;
      if (await this.hasModifiedSince(targetPath)) {
        console.log(`[UnifiedSyncScheduler] 🔄 Auto-syncing AdvPACK modified directory: ${targetPath}`);
        const engine = new AdvSyncEngine({ folderPath: targetPath });
        await engine.runSync({ folderPath: targetPath });
      }
    } catch (err) {
      console.warn('[UnifiedSyncScheduler] AdvPACK check notice:', err.message);
    }
  }
}

const unifiedSyncScheduler = new UnifiedSyncScheduler();

module.exports = {
  UnifiedSyncScheduler,
  unifiedSyncScheduler
};


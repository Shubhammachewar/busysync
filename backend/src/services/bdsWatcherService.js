'use strict';

const fs = require('fs');
const path = require('path');
const { getSharedPrisma } = require('../utils/prismaClient');
const progressEmitter = require('./progressEmitter');
const { getDefaultBusyDataFolder } = require('../config/appConfig');
const { getCurrentIndianFy } = require('../utils/fyHelper');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

const prisma = getSharedPrisma();

/**
 * BusySync Real-Time BDS / MDB File Watcher Service
 * 
 * Automatically monitors BUSY Accounting database files (*.bds)
 * Whenever a bill, payment receipt, or master is saved in BUSY, triggers an instant
 * sub-second incremental sync, updating ledgers and triggering WhatsApp dispatches.
 */
class BdsWatcherService {
  constructor() {
    this.watcher = null;
    this.status = 'INITIALIZING'; // 'INITIALIZING' | 'ACTIVE' | 'PAUSED' | 'SYNCING' | 'ERROR'
    this.watchedPath = null;
    this.targetFolderPath = getDefaultBusyDataFolder();
    this.targetCompanyCode = '';
    this.isEnabled = true;
    this.debounceTimer = null;
    this.debounceMs = 1500; // 1.5s allows BUSY desktop to commit multi-table transactions
    this.isPendingTrigger = false;

    // Two-Tier Sync Architecture:
    // Tier 1: Sub-Second Fast-Track Voucher Pipeline (<1.2s) for instant counter billing
    // Tier 2: Background Deep Master Sweep (accounts, items, batches, loyalty, SQL export) during idle cycles
    this.fastDebounceMs = 350; // 350ms snappy trigger for counter billing
    this.tier2IdleTimer = null;
    this.tier2IdleDebounceMs = 25000; // 25s idle period before running deep background sweep
    this.isTier1Running = false;
    this.isTier2Running = false;

    // Telemetry & Self-Write Filtering
    this.totalTriggers = 0;
    this.lastTriggeredAt = null;
    this.lastDurationMs = 0;
    this.lastFileChanged = null;
    this.lastVoucherFileChanged = null;
    this.lastError = null;
    this.isSyncRunning = false;
    this.isBusyWriting = false;
    this.busyWritingTimer = null;
    this.isRetrying = false;
    this.retryCount = 0;
    this.lastRetryReason = null;

    // Self-write tracking to eliminate circular syncs from BusySync Web operations
    this.selfWriteTimestamps = new Map();

    // Active mtime revision tracking for Windows fail-safe detection within 2s
    this.knownMtimes = new Map();
    this.pollTimer = null;
  }

  /**
   * Mark a file as being written directly by BusySync (Web) to prevent circular sync
   */
  markSelfWrite(filePath) {
    if (!filePath) return;
    const base = path.basename(filePath).toLowerCase();
    this.selfWriteTimestamps.set(base, Date.now());
  }

  /**
   * Check if a recent file change was self-initiated within the last 4 seconds
   */
  isSelfWrite(filename) {
    if (!filename) return false;
    const base = path.basename(filename).toLowerCase();
    const last = this.selfWriteTimestamps.get(base);
    if (last && (Date.now() - last < 4000)) {
      return true;
    }
    return false;
  }

  /**
   * Helper to verify file is readable without exclusive lock collision.
   * Employs Exponential Backoff on EBUSY / EPERM / EACCES (150ms -> 375ms -> 938ms -> 2345ms).
   */
  async _waitForFileReadable(filePath, maxRetries = 4, baseDelayMs = 150) {
    if (!fs.existsSync(filePath)) return true;
    for (let i = 0; i < maxRetries; i++) {
      try {
        const fd = fs.openSync(filePath, 'r');
        fs.closeSync(fd);
        this.isRetrying = false;
        this.retryCount = 0;
        this.lastRetryReason = null;
        return true;
      } catch (err) {
        if (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') {
          this.isRetrying = true;
          this.retryCount = i + 1;
          this.lastRetryReason = `BUSY writing lock (${err.code})`;
          const delay = Math.round(baseDelayMs * Math.pow(2.5, i));
          console.warn(`[BDS Watcher] Windows sharing violation (${err.code}) on ${path.basename(filePath)}. Retrying in ${delay}ms (attempt ${i + 1}/${maxRetries})...`);
          await new Promise(r => setTimeout(r, delay));
        } else {
          this.isRetrying = false;
          return false;
        }
      }
    }
    this.isRetrying = false;
    return false;
  }

  /**
   * Exponential backoff shadow-copy buffer using temporary atomic file stream
   * Protects live reads from BUSY ERP write collisions during billing peak hours.
   */
  async createShadowCopyBuffer(sourceFilePath) {
    if (!fs.existsSync(sourceFilePath)) return sourceFilePath;
    const os = require('os');
    const tempDir = path.join(os.tmpdir(), 'busysync_shadow');
    if (!fs.existsSync(tempDir)) {
      try { fs.mkdirSync(tempDir, { recursive: true }); } catch {}
    }
    const tempDest = path.join(tempDir, `${path.basename(sourceFilePath)}`);

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await new Promise((resolve, reject) => {
          const reader = fs.createReadStream(sourceFilePath, { flags: 'r', autoClose: true });
          const writer = fs.createWriteStream(tempDest, { flags: 'w', autoClose: true });
          reader.on('error', reject);
          writer.on('error', reject);
          writer.on('finish', resolve);
          reader.pipe(writer);
        });
        return tempDest;
      } catch (err) {
        if (attempt === 2) {
          console.warn(`[BDS Watcher] Shadow copy fallback: using original file (${err.message})`);
          return sourceFilePath;
        }
        await new Promise(r => setTimeout(r, 200 * (attempt + 1)));
      }
    }
    return sourceFilePath;
  }

  /**
   * Resolve target directory to watch
   */
  async _resolveWatchedDirectory() {
    try {
      const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
      if (settings?.targetFolderPath) this.targetFolderPath = settings.targetFolderPath;
      if (settings?.targetCompanyCode) this.targetCompanyCode = settings.targetCompanyCode;
    } catch { }

    // 1. Parent folder with multi-company subdirectories (e.g. C:\Busy Data containing COMP0001, COMP0002, etc.)
    // Watching the parent directory with recursive: true allows monitoring ALL companies simultaneously!
    if (fs.existsSync(this.targetFolderPath)) {
      try {
        const subEntries = fs.readdirSync(this.targetFolderPath, { withFileTypes: true });
        const hasCompanyFolders = subEntries.some(e => e.isDirectory() && e.name.toUpperCase().startsWith('COMP'));
        if (hasCompanyFolders) {
          return this.targetFolderPath;
        }
      } catch (_) {}
    }

    // 2. Direct company subdirectory (e.g. C:\Busy Data\COMP0005)
    const companySubdir = path.join(this.targetFolderPath, this.targetCompanyCode);
    if (fs.existsSync(companySubdir)) {
      return companySubdir;
    }

    // 3. Base folder fallback if company subdirectory doesn't exist
    if (fs.existsSync(this.targetFolderPath)) {
      return this.targetFolderPath;
    }

    // 4. System common fallbacks
    const commonPaths = [
      getDefaultBusyDataFolder(),
      path.resolve(__dirname, '../../data')
    ].filter(Boolean);

    for (const p of commonPaths) {
      if (fs.existsSync(p)) return p;
    }

    return null;
  }

  /**
   * Start watching the BDS directory
   */
  async start() {
    if (!this.isEnabled) {
      this.status = 'PAUSED';
      console.log('[BDS Watcher] Watcher is disabled by configuration.');
      return;
    }

    this.stop(); // Stop any existing watcher instance

    const dirToWatch = await this._resolveWatchedDirectory();
    if (!dirToWatch) {
      this.status = 'STANDALONE_MODE';
      this.lastError = null;
      console.log(`[BDS Watcher] 🟢 Running in 100% Standalone Web ERP / POS Mode. External BUSY not configured; all operations backed by local SQLite.`);
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.start(), 60000);
      return;
    }

    this.watchedPath = dirToWatch;
    console.log(`[BDS Watcher] Starting real-time file watcher on: ${dirToWatch}`);

    try {
      this.watcher = fs.watch(dirToWatch, { persistent: true, recursive: true }, (eventType, filename) => {
        this._handleFileEvent(eventType, filename);
      });

      this.watcher.on('error', (err) => {
        console.error('[BDS Watcher] fs.watch error:', err.message);
        this.status = 'ERROR';
        this.lastError = err.message;
        // Auto-restart after 5 seconds
        setTimeout(() => this.start(), 5000);
      });

      // Start fail-safe mtime polling sweep (detects changes within 2s even if fs.watch misses)
      this._startMtimePoller();

      this.status = 'ACTIVE';
      this.lastError = null;
      console.log(`[BDS Watcher] 🟢 Real-time BDS Watcher is ACTIVE on: ${dirToWatch} (Recursive + 2s Poller)`);
    } catch (err) {
      console.error('[BDS Watcher] Failed to initialize watcher:', err.message);
      this.status = 'ERROR';
      this.lastError = err.message;
    }
  }

  /**
   * Stop the watcher
   */
  stop() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.tier2IdleTimer) {
      clearTimeout(this.tier2IdleTimer);
      this.tier2IdleTimer = null;
    }
    if (this.busyWritingTimer) {
      clearTimeout(this.busyWritingTimer);
      this.busyWritingTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.isBusyWriting = false;
    if (this.watcher) {
      try {
        this.watcher.close();
      } catch { }
      this.watcher = null;
    }
    if (this.status !== 'ERROR') {
      this.status = 'PAUSED';
    }
    console.log('[BDS Watcher] Watcher stopped.');
  }

  /**
   * Fail-safe 2-second async mtime poller
   */
  _startMtimePoller() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      if (!this.isEnabled || this.isSyncRunning || this._isPollingMtimes) return;
      void this._pollMtimes();
    }, 2000);
  }

  async _pollMtimes() {
    if (!this.watchedPath || this._isPollingMtimes) return;
    this._isPollingMtimes = true;
    try {
      let entries;
      try {
        entries = await fs.promises.readdir(this.watchedPath, { withFileTypes: true });
      } catch {
        return;
      }

      const scanFiles = [];
      const subdirTasks = [];

      for (const entry of entries) {
        const name = entry.name;
        const full = path.join(this.watchedPath, name);
        if (entry.isDirectory() && name.toUpperCase().startsWith('COMP')) {
          subdirTasks.push(
            fs.promises.readdir(full).then(subEntries => {
              for (const se of subEntries) {
                const lower = se.toLowerCase();
                if (lower.endsWith('.bds') || lower.endsWith('.mdb')) {
                  scanFiles.push({ filename: path.join(name, se), fullPath: path.join(full, se) });
                }
              }
            }).catch(() => {})
          );
        } else {
          const lower = name.toLowerCase();
          if (lower.endsWith('.bds') || lower.endsWith('.mdb')) {
            scanFiles.push({ filename: name, fullPath: full });
          }
        }
      }

      if (subdirTasks.length > 0) await Promise.all(subdirTasks);
      if (scanFiles.length === 0) return;

      if (!this.knownFileStats) this.knownFileStats = new Map();
      await Promise.all(
        scanFiles.map(async (f) => {
          try {
            const stat = await fs.promises.stat(f.fullPath);
            const prev = this.knownFileStats.get(f.fullPath);
            const lastMtime = this.knownMtimes.get(f.fullPath);
            if (lastMtime && stat.mtimeMs > lastMtime) {
              const sizeChanged = !prev || prev.size !== stat.size;
              const significantMtimeJump = (stat.mtimeMs - lastMtime) >= 1000;
              this.knownMtimes.set(f.fullPath, stat.mtimeMs);
              this.knownFileStats.set(f.fullPath, { mtimeMs: stat.mtimeMs, size: stat.size });
              if ((sizeChanged || significantMtimeJump) && !this.isSelfWrite(f.filename)) {
                this._handleFileEvent('change', f.filename);
              }
            } else if (!lastMtime) {
              this.knownMtimes.set(f.fullPath, stat.mtimeMs);
              this.knownFileStats.set(f.fullPath, { mtimeMs: stat.mtimeMs, size: stat.size });
            }
          } catch (_) {}
        })
      );
    } catch (_) {
    } finally {
      this._isPollingMtimes = false;
    }
  }

  /**
   * Helper to locate the newest active BDS/MDB database file for a given company
   */
  _findLatestBdsForCompany(companyCode) {
    if (!companyCode) return null;
    const cleanCode = String(companyCode).trim().toUpperCase();
    try {
      const candidates = [
        path.join(this.targetFolderPath, cleanCode),
        path.join(this.targetFolderPath),
        path.resolve(__dirname, '../../data', cleanCode)
      ];
      for (const compDir of candidates) {
        if (fs.existsSync(compDir) && fs.statSync(compDir).isDirectory()) {
          const files = fs.readdirSync(compDir).filter(f => {
            const l = f.toLowerCase();
            return (l.endsWith('.bds') || l.endsWith('.mdb')) && !l.endsWith('.ldb') && !l.startsWith('tmp');
          });
          files.sort((a, b) => {
            const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
            const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
            return numB - numA;
          });
          if (files.length > 0) {
            return path.join(cleanCode, files[0]);
          }
        }
      }
    } catch (_) {}
    return null;
  }

  /**
   * Seamlessly switches active company in BDS Watcher telemetry and sync target
   */
  async switchCompany(newCompanyCode, newFolderPath = null) {
    if (!newCompanyCode) return this.getStatus();
    const cleanCode = String(newCompanyCode).trim().toUpperCase();
    console.log(`[BDS Watcher] 🔄 Switching active watched company: ${this.targetCompanyCode} -> ${cleanCode}`);

    this.targetCompanyCode = cleanCode;
    if (newFolderPath && fs.existsSync(newFolderPath)) {
      this.targetFolderPath = newFolderPath;
    }

    // Persist active company selection in SyncSettings
    try {
      await prisma.syncSettings.upsert({
        where: { id: 'default' },
        update: { targetCompanyCode: cleanCode, ...(newFolderPath ? { targetFolderPath: newFolderPath } : {}) },
        create: { id: 'default', targetCompanyCode: cleanCode, targetFolderPath: this.targetFolderPath }
      });
    } catch (_) {}

    // Find active BDS file for the new company
    const activeFile = this._findLatestBdsForCompany(cleanCode);
    if (activeFile) {
      this.lastVoucherFileChanged = activeFile;
      this.lastFileChanged = activeFile;
      this.lastTriggeredAt = new Date().toISOString();
    }

    // Ensure watcher is active on the correct directory
    const expectedDir = await this._resolveWatchedDirectory();
    if (this.watchedPath !== expectedDir || !this.watcher) {
      console.log(`[BDS Watcher] Re-anchoring watcher directory to: ${expectedDir}`);
      await this.start();
    }

    // Broadcast instant company switch event to all connected UI clients
    if (global.io) {
      global.io.emit('bds_company_switched', {
        companyCode: cleanCode,
        activeBdsFile: path.basename(activeFile || getCurrentIndianFy().bdsFileName),
        watchedPath: this.watchedPath,
        timestamp: new Date().toISOString()
      });
    }

    return this.getStatus(cleanCode);
  }

  /**
   * Restart watcher on a new or updated path
   */
  async restart(newFolderPath, newCompanyCode) {
    if (newFolderPath) this.targetFolderPath = newFolderPath;
    if (newCompanyCode) this.targetCompanyCode = newCompanyCode;
    console.log(`[BDS Watcher] Restarting with folder=${this.targetFolderPath}, comp=${this.targetCompanyCode}`);
    await this.start();
  }

  /**
   * Enable / disable toggle
   */
  async toggle(enable) {
    this.isEnabled = !!enable;
    if (this.isEnabled) {
      await this.start();
    } else {
      this.stop();
    }
    return this.getStatus();
  }

  /**
   * Handle incoming raw file events from fs.watch
   */
  _handleFileEvent(eventType, filename) {
    if (!this.isEnabled) return;
    if (!filename) return;

    const lower = filename.toLowerCase();

    // Active Microsoft Access / BUSY write lock sensing (.ldb is created/modified while BUSY is writing vouchers)
    if (lower.endsWith('.ldb') || lower.startsWith('locks')) {
      this.isBusyWriting = true;
      if (this.busyWritingTimer) clearTimeout(this.busyWritingTimer);
      this.busyWritingTimer = setTimeout(() => {
        this.isBusyWriting = false;
        this.busyWritingTimer = null;
      }, 3500);
      return;
    }

    // Ignore temporary files, exports, logs, pdfs
    if (
      lower.endsWith('.tmp') ||
      lower.endsWith('.sys') ||
      lower.endsWith('.pdf') ||
      lower.endsWith('.xls') ||
      lower.endsWith('.txt') ||
      lower.endsWith('.sql') ||
      lower.endsWith('.json') ||
      lower.endsWith('.bak')
    ) {
      return;
    }

    // Only respond to BDS / MDB database files (e.g. db12026.bds, db.bds, compinfo.bds)
    if (!lower.endsWith('.bds') && !lower.endsWith('.mdb')) {
      return;
    }

    // Skip self-initiated web writes to avoid duplicate sync loops
    if (this.isSelfWrite(filename)) {
      return;
    }

    let companyHint = this.targetCompanyCode;
    const parts = filename.split(/[\\\/]/);
    if (parts.length > 1 && parts[0].toUpperCase().startsWith('COMP')) {
      companyHint = parts[0].toUpperCase();
    }

    this.isBusyWriting = true;
    if (this.busyWritingTimer) clearTimeout(this.busyWritingTimer);
    this.busyWritingTimer = setTimeout(() => {
      this.isBusyWriting = false;
      this.busyWritingTimer = null;
    }, 3500);

    this.lastFileChanged = filename;
    const isVchFile = lower.match(/^db\d+\.bds$/i) || lower.match(/^db\d+\.mdb$/i) || lower.includes('db1202');
    if (isVchFile) {
      this.lastVoucherFileChanged = filename;
    }

    // Debounce writes:
    // For voucher BDS files, use fastDebounceMs (350ms) for snappy sub-second counter billing.
    // For other auxiliary files, schedule Tier 2 background sweep directly.
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    if (isVchFile) {
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        this._executeTier1FastSync(filename, companyHint);
      }, this.fastDebounceMs);
    } else {
      this.debounceTimer = setTimeout(() => {
        this.debounceTimer = null;
        this._scheduleTier2IdleSweep(filename, companyHint, 3000);
      }, this.debounceMs);
    }
  }

  async _resolveBusyTargetCode(companyHint, filename) {
    const isNonBusy = (val) => {
      const u = String(val || '').trim().toUpperCase();
      return !u || u === 'DEMO_CORP' || u.startsWith('PFA_') || u.startsWith('ADV_') || u.startsWith('TALLY_') || u.startsWith('MARG_') || u.startsWith('VYAPAR_') || u.startsWith('MBB_');
    };
    if (filename) {
      const firstSeg = String(filename).split(/[\\/]/)[0]?.trim().toUpperCase();
      if (firstSeg && /^COMP\d+$/i.test(firstSeg)) {
        return firstSeg;
      }
    }
    const candidate = companyHint || this.targetCompanyCode || await resolvePrimaryCompanyCode(prisma);
    if (!isNonBusy(candidate)) return candidate;

    const busyComp = await prisma.company.findFirst({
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
      orderBy: { createdAt: 'asc' },
      select: { companyCode: true }
    }).catch(() => null);
    return busyComp?.companyCode || null;
  }

  /**
   * ⚡ TIER 1: Sub-Second Fast-Track Voucher Pipeline (<1.2s)
   * Pulls only new/modified vouchers from Tran1/Tran2 and triggers instant WhatsApp bills & receipts.
   */
  async _executeTier1FastSync(filename, companyHint) {
    const SyncEngine = require('./syncEngine');
    const targetCode = await this._resolveBusyTargetCode(companyHint, filename);
    if (!targetCode) return;

    if (this.isTier1Running) {
      console.log(`[BDS Watcher] Tier 1 Fast Sync in progress for ${targetCode}. Queuing trigger...`);
      this.isPendingTrigger = true;
      return;
    }

    this.isTier1Running = true;
    this.isSyncRunning = true;
    this.status = 'SYNCING';
    const startTime = Date.now();
    this.totalTriggers++;
    this.lastTriggeredAt = new Date().toISOString();

    const fullFilePath = this.watchedPath ? path.join(this.watchedPath, filename) : null;

    try {
      console.log(`[BDS Watcher] ⚡ [Tier 1 Fast Sync] Detected change in [${filename}] for [${targetCode}]!`);
      progressEmitter.emit('progress', {
        progress: 10,
        message: `⚡ Fast Sync (<1.2s): Processing counter bill in ${filename}…`
      });

      // Quick lock probe: 3 retries, 80ms interval
      if (fullFilePath) {
        await this._waitForFileReadable(fullFilePath, 3, 80);
      }

      const engine = new SyncEngine(this.targetFolderPath);
      const result = await engine.runFastVoucherSync(targetCode, {
        filePath: fullFilePath,
        filename: filename,
        voucherFile: this.lastVoucherFileChanged
      });

      this.lastDurationMs = Date.now() - startTime;
      this.status = 'ACTIVE';
      this.lastError = null;
      console.log(`[BDS Watcher] ⚡ [Tier 1 Fast Sync Complete] ${result.newVouchers || 0} vouchers processed in ${this.lastDurationMs}ms!`);

      if (result.newVouchers > 0) {
        try {
          const busyItemCache = require('./busyItemCache');
          busyItemCache.invalidateCompany(targetCode);
        } catch (_) {}

        if (global.io) {
          global.io.emit('bds_fast_synced', {
            companyCode: targetCode,
            filename,
            newVouchers: result.newVouchers,
            durationMs: this.lastDurationMs,
            timestamp: new Date().toISOString()
          });
          global.io.emit('bds_delta_synced', {
            companyCode: targetCode,
            filename,
            durationMs: this.lastDurationMs,
            timestamp: new Date().toISOString()
          });
        }
      }

      // Automatically reset/schedule Tier 2 Background Deep Sweep during idle cycles
      this._scheduleTier2IdleSweep(filename, targetCode);

      progressEmitter.emit('progress', {
        progress: 100,
        message: `⚡ Fast Sync Complete (${this.lastDurationMs}ms)`
      });
    } catch (err) {
      this.lastDurationMs = Date.now() - startTime;
      this.lastError = err.message;
      console.warn(`[BDS Watcher] ⚠️ Tier 1 Fast Sync fallback to background sweep: ${err.message}`);
      // Fallback: If fast sync hit an edge case, schedule Tier 2 background sweep immediately
      this._scheduleTier2IdleSweep(filename, targetCode, 1500);
    } finally {
      this.isTier1Running = false;
      this.isSyncRunning = false;
      this.status = 'ACTIVE';

      if (this.isPendingTrigger) {
        this.isPendingTrigger = false;
        setTimeout(() => this._executeTier1FastSync(filename, companyHint), 300);
      }
    }
  }

  /**
   * Schedule Tier 2 Deep Master Sweep during idle cycles (debounced by 25s)
   */
  _scheduleTier2IdleSweep(filename, companyHint, customDelayMs = null) {
    if (this.tier2IdleTimer) {
      clearTimeout(this.tier2IdleTimer);
    }

    const delay = customDelayMs !== null ? customDelayMs : this.tier2IdleDebounceMs;
    console.log(`[BDS Watcher] ⏳ Tier 2 Background Sweep scheduled in ${Math.round(delay / 1000)}s of counter idle time...`);

    this.tier2IdleTimer = setTimeout(() => {
      this.tier2IdleTimer = null;
      this._executeTier2BackgroundSync(filename, companyHint);
    }, delay);
  }

  /**
   * 🏢 TIER 2: Background Deep Master & Analytics Sweep (Idle Cycles)
   * Deeply refreshes Account balances, Items catalog, Batches, Loyalty, and SQL exports.
   */
  async _executeTier2BackgroundSync(filename, companyHint) {
    const SyncEngine = require('./syncEngine');
    const targetCode = await this._resolveBusyTargetCode(companyHint, filename);
    if (!targetCode) return;

    // If Tier 1 is currently processing a live counter bill, postpone Tier 2
    if (this.isTier1Running) {
      console.log(`[BDS Watcher] Tier 1 is active. Postponing Tier 2 background sweep by 10s...`);
      this._scheduleTier2IdleSweep(filename, targetCode, 10000);
      return;
    }

    if (SyncEngine.isCompanySyncing(targetCode) || this.isTier2Running) {
      console.log(`[BDS Watcher] Another sync already active. Skipping duplicate Tier 2 sweep.`);
      return;
    }

    this.isTier2Running = true;
    const startTime = Date.now();
    const fullFilePath = this.watchedPath ? path.join(this.watchedPath, filename) : null;

    try {
      console.log(`[BDS Watcher] 🔄 [Tier 2: Background Idle Sweep Started] Deep master sweep for [${targetCode}]...`);
      progressEmitter.emit('progress', {
        progress: 15,
        message: `🔄 Background Sweep: Updating Master ledgers, stock catalog & analytics for ${targetCode}…`
      });

      const engine = new SyncEngine(this.targetFolderPath);
      const rtResult = await engine.runRealTimeSync(targetCode, {
        filePath: fullFilePath,
        filename: filename,
        voucherFile: this.lastVoucherFileChanged,
        days: 15
      });

      const anyChanges = Boolean(
        rtResult?.changedCount > 0 ||
        rtResult?.deletedCount > 0 ||
        rtResult?.accountsChanged > 0 ||
        rtResult?.itemsChanged > 0
      );

      // SQLite WAL maintenance only when writes occurred
      if (anyChanges) {
        try {
          await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(PASSIVE);');
          await prisma.$queryRawUnsafe('PRAGMA optimize;');
        } catch (_) {}
      }

      const durationMs = Date.now() - startTime;
      console.log(`[BDS Watcher] ✅ [Tier 2 Background Sweep Completed] in ${durationMs}ms (changes=${anyChanges}).`);

      if (anyChanges && global.io) {
        global.io.emit('sync_complete', {
          companyCode: targetCode,
          mode: 'BACKGROUND_TIER2',
          durationMs
        });
      }
    } catch (err) {
      console.error(`[BDS Watcher] Tier 2 background sweep error:`, err.message);
    } finally {
      this.isTier2Running = false;
    }
  }

  /**
   * Backward-compatible alias for real-time sync
   */
  async _executeRealTimeSync(filename, companyHint) {
    return this._executeTier1FastSync(filename, companyHint);
  }

  /**
   * Manually trigger real-time sync for testing/verification
   */
  async triggerManual(companyCode = null) {
    const code = (companyCode || this.targetCompanyCode || '').toUpperCase();
    const file = this._findLatestBdsForCompany(code) || this.lastFileChanged || getCurrentIndianFy().bdsFileName;
    return this._executeTier1FastSync(file, code);
  }

  /**
   * Expose telemetry status
   */
  /**
   * Expose telemetry status for Global Header Pill & Admin Telemetry
   */
  getStatus(requestedCompanyCode = null) {
    const compCode = (requestedCompanyCode || this.targetCompanyCode || '').toUpperCase();
    const specificFile = this._findLatestBdsForCompany(compCode);
    const activeFile = path.basename(
      specificFile ||
      ((this.lastVoucherFileChanged && this.lastVoucherFileChanged.toUpperCase().includes(compCode))
        ? this.lastVoucherFileChanged
        : (this.lastVoucherFileChanged || this.lastFileChanged || getCurrentIndianFy().bdsFileName))
    );
    const isRetrying = Boolean(this.isRetrying || this.isBusyWriting);

    let secondsSinceLastSync = null;
    let timeAgoText = 'just now';
    if (this.lastTriggeredAt) {
      secondsSinceLastSync = Math.max(0, Math.floor((Date.now() - new Date(this.lastTriggeredAt).getTime()) / 1000));
      if (secondsSinceLastSync < 60) {
        timeAgoText = `${secondsSinceLastSync}s ago`;
      } else if (secondsSinceLastSync < 3600) {
        timeAgoText = `${Math.floor(secondsSinceLastSync / 60)}m ago`;
      } else {
        timeAgoText = `${Math.floor(secondsSinceLastSync / 3600)}h ago`;
      }
    }

    let badgeStatus = 'LIVE';
    let badgeText = `🟢 Live Sync: ${compCode} (${activeFile})`;

    if (this.status === 'STANDALONE_MODE') {
      badgeStatus = 'STANDALONE';
      badgeText = '🟢 Standalone Mode (SQLite Active)';
    } else if (isRetrying) {
      badgeStatus = 'RETRYING';
      badgeText = `🟡 Sync Retrying: BUSY writing...`;
    } else if (this.status === 'SYNCING') {
      badgeStatus = 'SYNCING';
      badgeText = `🔄 Syncing: ${compCode} (${activeFile})...`;
    } else if (!this.isEnabled) {
      badgeStatus = 'PAUSED';
      badgeText = `⏸️ Sync Paused`;
    }

    return {
      status: this.status,
      isEnabled: this.isEnabled,
      watchedPath: this.watchedPath,
      targetFolderPath: this.targetFolderPath,
      targetCompanyCode: compCode,
      activeBdsFile: activeFile,
      isRetrying: isRetrying,
      retryCount: this.retryCount || 0,
      lastRetryReason: this.lastRetryReason,
      secondsSinceLastSync: secondsSinceLastSync,
      timeAgoText: timeAgoText,
      badgeStatus: badgeStatus,
      badgeText: badgeText,
      lastError: this.lastError,
      debounceMs: this.debounceMs,
      isBusyWriting: !!this.isBusyWriting,
      lastTriggeredAt: this.lastTriggeredAt,
      lastDurationMs: this.lastDurationMs,
      lastFileChanged: this.lastFileChanged,
      lastVoucherFileChanged: this.lastVoucherFileChanged,
      isTier1Running: !!this.isTier1Running,
      isTier2Running: !!this.isTier2Running,
      tier2IdleDebounceMs: this.tier2IdleDebounceMs,
      fastDebounceMs: this.fastDebounceMs
    };
  }
}

const bdsWatcherService = new BdsWatcherService();
module.exports = bdsWatcherService;

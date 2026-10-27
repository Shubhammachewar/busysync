'use strict';

const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const progressEmitter = require('./progressEmitter');

const prisma = new PrismaClient();

/**
 * BusySync Real-Time BDS / MDB File Watcher Service
 * 
 * Automatically monitors BUSY Accounting database files (C:\Busy Data\COMP0001\*.bds)
 * Whenever a bill, payment receipt, or master is saved in BUSY, triggers an instant
 * sub-second incremental sync, updating ledgers and triggering WhatsApp dispatches.
 */
class BdsWatcherService {
  constructor() {
    this.watcher = null;
    this.status = 'INITIALIZING'; // 'INITIALIZING' | 'ACTIVE' | 'PAUSED' | 'SYNCING' | 'ERROR'
    this.watchedPath = null;
    this.targetFolderPath = 'C:\\Busy Data';
    this.targetCompanyCode = 'COMP0001';
    this.isEnabled = true;
    this.debounceTimer = null;
    this.debounceMs = 1500; // 1.5s allows BUSY desktop to commit multi-table transactions
    this.isPendingTrigger = false;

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
   * Helper to verify file is readable without exclusive lock collision
   */
  async _waitForFileReadable(filePath, maxRetries = 5, delayMs = 400) {
    if (!fs.existsSync(filePath)) return true;
    for (let i = 0; i < maxRetries; i++) {
      try {
        const fd = fs.openSync(filePath, 'r');
        fs.closeSync(fd);
        return true;
      } catch (err) {
        if (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') {
          await new Promise(r => setTimeout(r, delayMs));
        } else {
          return false;
        }
      }
    }
    return false;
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

    // 1. Direct company subdirectory (e.g. C:\Busy Data\COMP0001)
    const companySubdir = path.join(this.targetFolderPath, this.targetCompanyCode);
    if (fs.existsSync(companySubdir)) {
      return companySubdir;
    }

    // 2. Base folder fallback if company subdirectory doesn't exist
    if (fs.existsSync(this.targetFolderPath)) {
      return this.targetFolderPath;
    }

    // 3. System common fallbacks
    const commonPaths = [
      'C:\\Busy Data\\COMP0001',
      'C:\\Busy Data',
      path.join(process.cwd(), '..', 'Data', 'COMP0001'),
      path.join(process.cwd(), 'Data', 'COMP0001'),
      path.join(process.cwd(), '..', 'Data'),
      path.join(process.cwd(), 'Data')
    ];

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
      this.status = 'ERROR';
      this.lastError = `Target data directory not found: ${this.targetFolderPath}`;
      console.warn(`[BDS Watcher] Cannot start: folder does not exist (${this.targetFolderPath})`);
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
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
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
   * Fail-safe 2-second mtime poller
   */
  _startMtimePoller() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      if (!this.isEnabled || this.isSyncRunning) return;
      this._pollMtimes();
    }, 2000);
  }

  _pollMtimes() {
    if (!this.watchedPath || !fs.existsSync(this.watchedPath)) return;
    try {
      const scanFiles = [];
      const entries = fs.readdirSync(this.watchedPath);
      for (const e of entries) {
        const full = path.join(this.watchedPath, e);
        try {
          const stat = fs.statSync(full);
          if (stat.isDirectory() && e.toUpperCase().startsWith('COMP')) {
            const subEntries = fs.readdirSync(full);
            for (const se of subEntries) {
              if (se.toLowerCase().endsWith('.bds') || se.toLowerCase().endsWith('.mdb')) {
                scanFiles.push({ filename: path.join(e, se), fullPath: path.join(full, se) });
              }
            }
          } else if (e.toLowerCase().endsWith('.bds') || e.toLowerCase().endsWith('.mdb')) {
            scanFiles.push({ filename: e, fullPath: full });
          }
        } catch (_) { }
      }

      for (const f of scanFiles) {
        try {
          const stat = fs.statSync(f.fullPath);
          const lastMtime = this.knownMtimes.get(f.fullPath);
          if (lastMtime && stat.mtimeMs > lastMtime) {
            this.knownMtimes.set(f.fullPath, stat.mtimeMs);
            if (!this.isSelfWrite(f.filename)) {
              this._handleFileEvent('change', f.filename);
            }
          } else if (!lastMtime) {
            this.knownMtimes.set(f.fullPath, stat.mtimeMs);
          }
        } catch (_) { }
      }
    } catch (_) { }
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
    if (lower.match(/^db\d+\.bds$/i) || lower.match(/^db\d+\.mdb$/i) || lower.includes('db1202')) {
      this.lastVoucherFileChanged = filename;
    }

    // Debounce writes (BUSY flushes voucher header, line items, batches in multiple events)
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this._executeRealTimeSync(filename, companyHint);
    }, this.debounceMs);
  }

  /**
   * Execute real-time targeted incremental sync
   */
  async _executeRealTimeSync(filename, companyHint) {
    const SyncEngine = require('./syncEngine');

    const targetCode = companyHint || this.targetCompanyCode || 'COMP0001';
    if (SyncEngine.isCompanySyncing(targetCode) || this.isSyncRunning) {
      console.log(`[BDS Watcher] Sync in progress for ${targetCode}. Queuing trigger for ${filename}...`);
      this.isPendingTrigger = true;
      return;
    }

    this.isSyncRunning = true;
    this.status = 'SYNCING';
    const startTime = Date.now();
    this.totalTriggers++;
    this.lastTriggeredAt = new Date().toISOString();

    const fullFilePath = this.watchedPath ? path.join(this.watchedPath, filename) : null;

    try {
      console.log(`[BDS Watcher] ⚡ Real-Time Change Detected in [${filename}] for [${targetCode}]! Triggering sub-second incremental sync...`);
      progressEmitter.emit('progress', {
        progress: 10,
        message: `⚡ Real-Time Sync: Processing BUSY changes in ${filename}…`
      });

      // Ensure BUSY released file lock
      if (fullFilePath) {
        await this._waitForFileReadable(fullFilePath, 4, 300);
      }

      const engine = new SyncEngine(this.targetFolderPath);
      const result = await engine.runRealTimeSync(targetCode, {
        filePath: fullFilePath,
        filename: filename,
        voucherFile: this.lastVoucherFileChanged,
        days: 15 // Sweep past 15 days to cover current date, weekends & recent edits
      });

      this.lastDurationMs = Date.now() - startTime;
      this.status = 'ACTIVE';
      this.lastError = null;
      console.log(`[BDS Watcher] ✅ Real-Time Incremental Sync completed in ${this.lastDurationMs}ms!`);

      // Invalidate item and price cache for instant web view consistency
      try {
        const busyItemCache = require('./busyItemCache');
        busyItemCache.invalidateCompany(targetCode);
      } catch (_) { }

      // Real-time WebSocket notifications to browser clients
      if (global.io) {
        global.io.emit('bds_delta_synced', {
          companyCode: targetCode,
          filename,
          durationMs: this.lastDurationMs,
          timestamp: new Date().toISOString()
        });
        global.io.emit('sync_complete', {
          companyCode: targetCode,
          mode: 'REALTIME',
          durationMs: this.lastDurationMs
        });
      }

      progressEmitter.emit('progress', {
        progress: 100,
        message: `⚡ Real-Time Sync Complete (${this.lastDurationMs}ms)`
      });
    } catch (err) {
      this.lastDurationMs = Date.now() - startTime;
      this.lastError = err.message;
      this.status = 'ACTIVE'; // Keep watcher active even if one sync errored
      console.error(`[BDS Watcher] ❌ Real-time sync error:`, err.message);

      progressEmitter.emit('progress', {
        progress: -1,
        message: `Real-Time Sync Notice: ${err.message}`
      });
    } finally {
      this.isSyncRunning = false;

      // If another change occurred during the sync execution, run one more pass
      if (this.isPendingTrigger) {
        this.isPendingTrigger = false;
        setTimeout(() => this._executeRealTimeSync(this.lastFileChanged || filename, companyHint), 500);
      }
    }
  }

  /**
   * Manually trigger real-time sync for testing/verification
   */
  async triggerManual() {
    return this._executeRealTimeSync(this.lastFileChanged || 'db12026.bds');
  }

  /**
   * Expose telemetry status
   */
  getStatus() {
    return {
      status: this.status,
      isEnabled: this.isEnabled,
      watchedPath: this.watchedPath,
      targetFolderPath: this.targetFolderPath,
      targetCompanyCode: this.targetCompanyCode,
      totalTriggers: this.totalTriggers,
      lastTriggeredAt: this.lastTriggeredAt,
      lastDurationMs: this.lastDurationMs,
      lastFileChanged: this.lastFileChanged,
      lastError: this.lastError,
      debounceMs: this.debounceMs,
      isBusyWriting: !!this.isBusyWriting
    };
  }
}

const bdsWatcherService = new BdsWatcherService();
module.exports = bdsWatcherService;

'use strict';

const fs = require('fs');
const path = require('path');
const AdvSyncEngine = require('./advSyncEngine');
const { getDefaultPfaFolder } = require('../src/config/appConfig');

class AdvWatcherService {
  constructor(folderPath = null) {
    this.folderPath = folderPath || this._resolveFolderPath();
    this.watcher = null;
    this.pollTimer = null;
    this.fileMtimes = new Map();
    this.debounceTimer = null;
    this.debounceMs = 1200;
    this.isWatching = false;
    this.isEnabled = true;
    this.isSyncRunning = false;
    this.pendingCompanies = new Set();
    this.lastFileChanged = null;
    this.lastChangeDetectedAt = null;
    this.totalTriggers = 0;
    this.lastError = null;
    this.lastDurationMs = null;
  }

  _resolveFolderPath() {
    if (process.env.ADV_PATH && fs.existsSync(process.env.ADV_PATH)) {
      return process.env.ADV_PATH;
    }

    try {
      const configPath = path.join(__dirname, '..', 'Data', 'software_directories.json');
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (config.adv?.path && fs.existsSync(config.adv.path)) {
          return config.adv.path;
        }
      }
    } catch (_) {}

    const detected = getDefaultPfaFolder();
    return detected || null;
  }

  /**
   * Helper to wait until FoxPro has finished writing, stabilized file size, and released file lock
   */
  async _waitForFileReadable(filePath, retries = 8, delayMs = 200) {
    if (!fs.existsSync(filePath)) return true;
    let lastSize = -1;
    for (let i = 0; i < retries; i++) {
      try {
        const stats = fs.statSync(filePath);
        const currentSize = stats.size;
        const fd = fs.openSync(filePath, 'r');
        fs.closeSync(fd);

        // Verify that file size has stabilized (FoxPro is not in the middle of writing chunks)
        if (lastSize === currentSize && currentSize > 0) {
          return true;
        }
        lastSize = currentSize;
        await new Promise(r => setTimeout(r, delayMs));
      } catch (err) {
        if (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES') {
          await new Promise(r => setTimeout(r, delayMs));
        } else {
          return true;
        }
      }
    }
    return true;
  }

  /**
   * Starts real-time watcher on the ADV data folder
   */
  start() {
    if (!this.isEnabled) {
      console.log('[AdvWatcher] Watcher is currently disabled.');
      return;
    }

    if (this.isWatching) {
      console.log('[AdvWatcher] Already watching:', this.folderPath);
      return;
    }

    if (!this.folderPath || !fs.existsSync(this.folderPath)) {
      this.folderPath = this._resolveFolderPath();
    }

    if (!this.folderPath || !fs.existsSync(this.folderPath)) {
      console.warn('[AdvWatcher] ADV data folder not found, watcher not started:', this.folderPath || '(not configured)');
      return;
    }

    try {
      console.log(`[AdvWatcher] 👁️ Starting real-time watcher on: ${this.folderPath}`);
      this.watcher = fs.watch(this.folderPath, { persistent: true, recursive: true }, (eventType, filename) => {
        this._handleFileEvent(eventType, filename);
      });

      this.isWatching = true;
      this.lastError = null;
      this._startFallbackPoller();
      console.log(`[AdvWatcher] 🟢 Real-time ADV / PFA 9.1 Watcher is ACTIVE on: ${this.folderPath} (Recursive + 4s Poller)`);

      this.watcher.on('error', err => {
        console.error('[AdvWatcher] Watcher error:', err.message);
        this.lastError = err.message;
        this.stop();
        // Auto-restart after 5 seconds if still enabled
        if (this.isEnabled) {
          setTimeout(() => this.start(), 5000);
        }
      });
    } catch (err) {
      console.error('[AdvWatcher] Could not start watcher:', err.message);
      this.lastError = err.message;
    }
  }

  _handleFileEvent(eventType, filename) {
    if (!this.isEnabled || !filename) return;

    const lower = path.basename(filename).toLowerCase();

    // Ignore temporary FoxPro files, locks, backups, logs, text exports
    if (
      lower.endsWith('.tmp') ||
      lower.endsWith('.bak') ||
      lower.endsWith('.log') ||
      lower.endsWith('.txt') ||
      lower.endsWith('.pdf') ||
      lower.startsWith('~')
    ) {
      return;
    }

    // Check if file is a PFA database or index file
    const isPfaFile = (
      /^\$[a-z]_/i.test(lower) && (
        lower.endsWith('.dat') ||
        lower.endsWith('.bk1') ||
        lower.endsWith('.bk2') ||
        lower.endsWith('.bk3') ||
        lower.endsWith('.bk4') ||
        lower.endsWith('.bk5') ||
        lower.endsWith('.cdx') ||
        lower.endsWith('.k01')
      )
    ) || lower === 'company.dat';

    if (!isPfaFile) return;

    this.lastFileChanged = filename;
    this.lastChangeDetectedAt = new Date().toISOString();

    // Extract company raw code e.g. $s_26001.dat or $h_26001.dat -> 001
    const match = lower.match(/^\$[a-z]_(\d{2})?(\d{3})\./i);
    const rawCompCode = match ? match[2] : null;

    if (rawCompCode) {
      this.pendingCompanies.add(rawCompCode);
    } else {
      // If company.dat or generic file changed, flag all companies
      this.pendingCompanies.add('ALL');
    }

    this._scheduleSync();
  }

  _scheduleSync(delayMs = null) {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(async () => {
      this.debounceTimer = null;
      const companiesToSync = Array.from(this.pendingCompanies);
      this.pendingCompanies.clear();

      if (companiesToSync.length === 0) return;

      if (this.isSyncRunning || AdvSyncEngine.isSyncing) {
        console.log(`[AdvWatcher] Sync already in progress. Re-queuing trigger for ${companiesToSync.join(', ')}...`);
        for (const c of companiesToSync) this.pendingCompanies.add(c);
        this._scheduleSync(2000);
        return;
      }

      this.isSyncRunning = true;
      this.totalTriggers++;
      const startTime = Date.now();

      console.log(`[AdvWatcher] ⚡ Detected file changes in [${this.lastFileChanged}] for ADV company/companies: ${companiesToSync.join(', ')}! Auto-syncing...`);

      // Wait briefly to ensure FoxPro has closed write handle
      if (this.lastFileChanged) {
        const fullPath = path.join(this.folderPath, this.lastFileChanged);
        await this._waitForFileReadable(fullPath);
      }

      const engine = new AdvSyncEngine({ folderPath: this.folderPath });

      try {
        if (companiesToSync.includes('ALL')) {
          await engine.runSync({ folderPath: this.folderPath });
        } else {
          for (const compCode of companiesToSync) {
            await engine.runSync({ targetCompanyCode: compCode, folderPath: this.folderPath });
          }
        }
        this.lastDurationMs = Date.now() - startTime;
        this.lastError = null;
        console.log(`[AdvWatcher] ✅ Real-time ADV sync finished in ${this.lastDurationMs}ms!`);

        // Broadcast real-time socket events so open DayBook, Dashboard, Parties and Ledger reload immediately
        if (global.io) {
          global.io.emit('adv_company_updated', {
            companies: companiesToSync,
            lastFile: this.lastFileChanged,
            durationMs: this.lastDurationMs
          });
          global.io.emit('data_updated', {
            software: 'ADV',
            companies: companiesToSync
          });
          global.io.emit('sync_complete', {
            software: 'ADV',
            companies: companiesToSync,
            durationMs: this.lastDurationMs
          });
        }
      } catch (err) {
        this.lastError = err.message;
        console.warn('[AdvWatcher] Auto-sync error:', err.message);
      } finally {
        this.isSyncRunning = false;
        // Ensure fallback poller stays active
        if (this.isEnabled && !this.pollTimer) {
          this._startFallbackPoller();
        }
        // If new events arrived during sync, trigger again
        if (this.pendingCompanies.size > 0) {
          this._scheduleSync(1000);
        }
      }
    }, delayMs !== null ? delayMs : this.debounceMs);
  }

  /**
   * Stops the watcher
   */
  stop() {
    if (this.watcher) {
      try {
        this.watcher.close();
      } catch (_) {}
      this.watcher = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.isWatching = false;
    console.log('[AdvWatcher] Watcher stopped.');
  }

  _startFallbackPoller() {
    if (this.pollTimer) clearInterval(this.pollTimer);
    const scanFiles = () => {
      if (!this.isEnabled || !this.folderPath || !fs.existsSync(this.folderPath)) return;
      try {
        const entries = fs.readdirSync(this.folderPath);
        for (const f of entries) {
          const lower = f.toLowerCase();
          if (!(/^\$[a-z]_/i.test(lower) && (lower.endsWith('.dat') || lower.endsWith('.bk1') || lower.endsWith('.bk2') || lower.endsWith('.bk3') || lower.endsWith('.bk4') || lower.endsWith('.bk5')))) continue;
          const full = path.join(this.folderPath, f);
          const stat = fs.statSync(full);
          const stamp = `${stat.mtimeMs}:${stat.size}`;
          const prev = this.fileMtimes.get(full);
          if (prev !== undefined && prev !== stamp) {
            this.fileMtimes.set(full, stamp);
            this._handleFileEvent('change', f);
          } else if (prev === undefined) {
            this.fileMtimes.set(full, stamp);
          }
        }
      } catch { /* ignore transient file lock */ }
    };
    scanFiles();
    this.pollTimer = setInterval(scanFiles, 4000);
    if (this.pollTimer.unref) this.pollTimer.unref();
  }

  /**
   * Restart watcher on new path or toggle
   */
  restart(newFolderPath = null) {
    this.stop();
    if (newFolderPath) {
      this.folderPath = newFolderPath;
    }
    this.start();
  }

  /**
   * Enable or disable the watcher
   */
  toggle(enable) {
    this.isEnabled = !!enable;
    if (this.isEnabled) {
      this.start();
    } else {
      this.stop();
    }
  }

  /**
   * Returns watcher status
   */
  getStatus() {
    return {
      isWatching: this.isWatching,
      isEnabled: this.isEnabled,
      isSyncRunning: this.isSyncRunning,
      folderPath: this.folderPath,
      exists: this.folderPath ? fs.existsSync(this.folderPath) : false,
      lastFileChanged: this.lastFileChanged,
      lastChangeDetectedAt: this.lastChangeDetectedAt,
      totalTriggers: this.totalTriggers,
      lastDurationMs: this.lastDurationMs,
      lastError: this.lastError
    };
  }
}

// Create and export singleton instance alongside class
const advWatcherService = new AdvWatcherService();

module.exports = AdvWatcherService;
module.exports.AdvWatcherService = AdvWatcherService;
module.exports.advWatcherService = advWatcherService;

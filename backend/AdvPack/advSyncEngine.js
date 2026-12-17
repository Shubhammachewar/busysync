'use strict';

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const PfaDataParser = require('./pfaDataParser');
const PfaSyncService = require('./pfaSyncService');
const { getDefaultPfaFolder } = require('../src/config/appConfig');

class AdvSyncEngine {
  static isSyncing = false;
  static syncStartedAt = null;
  static lastSyncStats = null;
  static progressEmitter = new EventEmitter();

  constructor(options = {}) {
    this.folderPath = options.folderPath || this._getDefaultAdvPath();
    this.prisma = options.prisma || this._getPrismaClient();
    this.syncService = new PfaSyncService(this.folderPath, this.prisma);
  }

  _getDefaultAdvPath() {
    try {
      const configPath = path.join(__dirname, '..', '..', 'Data', 'software_directories.json');
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (config.adv?.path && fs.existsSync(config.adv.path)) {
          return config.adv.path;
        }
      }
    } catch (_) {}

    const detected = getDefaultPfaFolder();
    return detected || path.join(__dirname, '..', '..', 'Data');
  }

  _getPrismaClient() {
    try {
      const backendPrismaPath = path.join(__dirname, '..', 'node_modules', '@prisma/client');
      const { PrismaClient } = fs.existsSync(backendPrismaPath)
        ? require(backendPrismaPath)
        : require('@prisma/client');
      return new PrismaClient();
    } catch (err) {
      console.warn('[AdvSyncEngine] PrismaClient load notice:', err.message);
      return null;
    }
  }

  /**
   * Returns current sync status
   */
  static getStatus() {
    const now = Date.now();
    const durationMs = AdvSyncEngine.syncStartedAt ? (now - AdvSyncEngine.syncStartedAt) : 0;
    return {
      isSyncing: AdvSyncEngine.isSyncing,
      startedAt: AdvSyncEngine.syncStartedAt ? new Date(AdvSyncEngine.syncStartedAt).toISOString() : null,
      durationSeconds: Math.floor(durationMs / 1000),
      lastSyncStats: AdvSyncEngine.lastSyncStats
    };
  }

  static async syncAllFirms(folderPath = null) {
    const engine = new AdvSyncEngine(folderPath ? { folderPath } : {});
    return engine.runSync(folderPath ? { folderPath } : {});
  }

  /**
   * Resets any stale sync locks
   */
  static resetLock() {
    AdvSyncEngine.isSyncing = false;
    AdvSyncEngine.syncStartedAt = null;
    console.log('[AdvSyncEngine] ADV sync lock has been reset.');
    return { success: true, message: 'ADV sync lock successfully reset.' };
  }

  /**
   * Runs the dedicated synchronization process for ADV (AdvPACK / PFA 9.1)
   * @param {Object} options { targetCompanyCode, folderPath }
   */
  async runSync(options = {}) {
    // 1. Check lock and auto-reset if stale (> 5 mins)
    if (AdvSyncEngine.isSyncing) {
      if (AdvSyncEngine.syncStartedAt && (Date.now() - AdvSyncEngine.syncStartedAt > 5 * 60 * 1000)) {
        console.warn('[AdvSyncEngine] Stale sync lock detected (>5m). Auto-resetting lock.');
        AdvSyncEngine.resetLock();
      } else {
        throw new Error('An ADV synchronization process is already running. Please wait.');
      }
    }

    AdvSyncEngine.isSyncing = true;
    AdvSyncEngine.syncStartedAt = Date.now();
    const startTime = Date.now();

    const targetFolder = options.folderPath || this.folderPath;
    const targetCompCode = options.targetCompanyCode ? String(options.targetCompanyCode).trim().toUpperCase() : null;

    const emit = (progress, message) => {
      const payload = { software: 'ADV', progress, message, timestamp: new Date().toISOString() };
      AdvSyncEngine.progressEmitter.emit('progress', payload);
      if (global.io) {
        global.io.emit('adv_sync_progress', payload);
        global.io.emit('sync_progress', payload);
      }
    };

    try {
      emit(5, `Scanning ADV directory: ${targetFolder}…`);
      console.log(`[AdvSyncEngine] ⚡ Starting ADV sync from: ${targetFolder}`);

      const parser = new PfaDataParser(targetFolder);
      let companies = parser.scanCompanies();

      if (companies.length === 0) {
        emit(100, `No PFA 9.1 company databases found in ${targetFolder}.`);
        AdvSyncEngine.isSyncing = false;
        AdvSyncEngine.syncStartedAt = null;
        return {
          success: true,
          count: 0,
          message: `No PFA databases ($s_*.dat) found in ${targetFolder}`,
          results: []
        };
      }

      if (targetCompCode) {
        companies = companies.filter(c => 
          c.companyCode.toUpperCase() === targetCompCode ||
          c.rawCompCode === targetCompCode.replace(/^PFA_(\d{2})?/, '')
        );
        if (companies.length === 0) {
          throw new Error(`Target ADV company "${targetCompCode}" was not found in ${targetFolder}.`);
        }
      }

      emit(20, `Found ${companies.length} ADV company/companies to synchronize.`);
      const results = [];
      const totalComps = companies.length;

      for (let i = 0; i < totalComps; i++) {
        const comp = companies[i];
        const stepBase = 20 + Math.floor((i / totalComps) * 70);
        emit(stepBase, `Syncing ${comp.name || comp.companyCode} (${i + 1}/${totalComps})…`);

        const res = await this.syncService.syncCompanyToBusySync(comp);
        results.push(res);
      }

      const durationMs = Date.now() - startTime;
      const stats = {
        companiesSynced: results.length,
        durationMs,
        completedAt: new Date().toISOString(),
        details: results.map(r => ({
          companyCode: r.companyCode,
          name: r.name,
          accounts: r.stats?.accountsSynced || 0,
          items: r.stats?.itemsSynced || 0,
          batches: r.stats?.batchesSynced || 0,
          vouchers: r.stats?.vouchersSynced || 0
        }))
      };

      AdvSyncEngine.lastSyncStats = stats;

      // Clear analytics caches & optimize SQLite index stats after PFA sync
      try {
        const { invalidateAllCaches, prewarmCompanyDashboards } = require('../src/utils/dashboardCache');
        invalidateAllCaches();
        if (typeof global.__invalidateCompaniesCache === 'function') {
          global.__invalidateCompaniesCache();
        }
        const firstRes = results[0];
        if (firstRes?.companyId) {
          prewarmCompanyDashboards(firstRes.companyId, firstRes.financialYearId || null);
        }
      } catch (_) {}
      try {
        require('../src/routes/authRoutes').invalidateCompaniesCache?.();
      } catch (_) {}

      emit(100, `ADV Sync completed successfully in ${(durationMs / 1000).toFixed(2)}s!`);

      if (global.io) {
        global.io.emit('adv_sync_complete', stats);
        global.io.emit('sync_complete', { mode: 'ADV', durationMs });
        global.io.emit('data_updated', { software: 'ADV', stats });
      }

      // Record in SyncLog if prisma available
      if (this.prisma) {
        try {
          await this.prisma.syncLog.create({
            data: {
              status: 'SUCCESS',
              totalAccounts: results.reduce((acc, r) => acc + (r.stats?.accountsSynced || 0), 0),
              totalItems: results.reduce((acc, r) => acc + (r.stats?.itemsSynced || 0), 0),
              totalVouchers: results.reduce((acc, r) => acc + (r.stats?.vouchersSynced || 0), 0),
              details: JSON.stringify(stats)
            }
          });
        } catch (_) {}
      }

      console.log(`[AdvSyncEngine] ⚡ Sync complete for ${results.length} companies in ${durationMs}ms.`);
      return {
        success: true,
        stats,
        results
      };
    } catch (err) {
      console.error('[AdvSyncEngine] Sync error:', err.message);
      emit(0, `ADV Sync Error: ${err.message}`);
      if (global.io) {
        global.io.emit('adv_sync_error', { error: err.message });
      }
      throw err;
    } finally {
      AdvSyncEngine.isSyncing = false;
      AdvSyncEngine.syncStartedAt = null;
    }
  }
}

module.exports = AdvSyncEngine;

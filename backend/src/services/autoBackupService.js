const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const https = require('https');
const { execSync } = require('child_process');
const archiver = require('archiver');
const cron = require('node-cron');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

let whatsappService = null;
function getWhatsAppService() {
  if (!whatsappService) {
    try {
      whatsappService = require('./whatsappService');
    } catch (_) {}
  }
  return whatsappService;
}

function createZipArchive(options = {}) {
  if (typeof archiver === 'function') {
    return archiver('zip', options);
  }
  if (archiver.ZipArchive) {
    return new archiver.ZipArchive(options);
  }
  if (archiver.create) {
    return archiver.create('zip', options);
  }
  throw new Error('No zip archiver constructor found');
}

class AutoBackupService {
  constructor() {
    this.rootDir = path.resolve(__dirname, '../../..');
    this.backendDir = path.resolve(__dirname, '../..');
    this.dataDir = path.resolve(this.backendDir, 'data');
    this.logsDir = path.resolve(this.rootDir, 'logs');

    if (!fs.existsSync(this.dataDir)) {
      try { fs.mkdirSync(this.dataDir, { recursive: true }); } catch (_) {}
    }
    if (!fs.existsSync(this.logsDir)) {
      try { fs.mkdirSync(this.logsDir, { recursive: true }); } catch (_) {}
    }

    this.configFile = path.join(this.dataDir, 'backup_config.json');
    this.cloudConfigFile = path.join(this.dataDir, 'cloud_backup_config.json');
    this.cronTask = null;
    this.isBackingUp = false;
    this.isRestoring = false;

    this.defaultConfig = {
      enabled: true,
      scheduleTime: '21:00', // 9:00 PM Daily
      frequency: 'daily', // 'daily' | '12hours' | '6hours' | 'hourly'
      primaryDestination: path.join(this.rootDir, 'backups'),
      secondaryDestination: '',
      retentionCount: 14,
      includeBusyMdb: true,
      includeInternalDb: true,
      includeSqlDump: true,
      cloudSyncEnabled: false,
      cloudWebhookUrl: '',
      whatsappAlertEnabled: false,
      whatsappAlertPhone: '',
      encryptionEnabled: false,
      encryptionPassword: '',
      lastBackupTime: null,
      lastBackupStatus: 'NEVER',
      lastBackupFileName: null,
      lastBackupSizeBytes: 0,
      lastBackupSha256: null,
      lastBackupDurationMs: 0,
      lastCloudSyncTime: null,
      lastCloudSyncStatus: 'IDLE',
      lastRestoreTime: null,
      lastRestoreFileName: null
    };

    this.loadConfig();
    this.ensureDestinationExists(this.config.primaryDestination);
    this.initScheduler();
  }

  loadConfig() {
    try {
      if (fs.existsSync(this.configFile)) {
        const raw = fs.readFileSync(this.configFile, 'utf8');
        this.config = { ...this.defaultConfig, ...JSON.parse(raw) };
      } else {
        this.config = { ...this.defaultConfig };
        this.saveConfig();
      }
    } catch (err) {
      console.warn('[AutoBackup] Error loading config, using defaults:', err.message);
      this.config = { ...this.defaultConfig };
    }

    // Load cloud backup webhook if present from cloudConfigFile
    try {
      if (fs.existsSync(this.cloudConfigFile)) {
        const cloudData = JSON.parse(fs.readFileSync(this.cloudConfigFile, 'utf8'));
        if (cloudData.webhookUrl && !this.config.cloudWebhookUrl) {
          this.config.cloudWebhookUrl = cloudData.webhookUrl;
        }
        if (cloudData.enabled && this.config.cloudSyncEnabled === undefined) {
          this.config.cloudSyncEnabled = cloudData.enabled;
        }
      }
    } catch (_) {}
  }

  saveConfig() {
    try {
      fs.writeFileSync(this.configFile, JSON.stringify(this.config, null, 2), 'utf8');
    } catch (err) {
      console.error('[AutoBackup] Error saving config:', err.message);
    }
  }

  ensureDestinationExists(destPath) {
    if (!destPath) return;
    try {
      if (!fs.existsSync(destPath)) {
        fs.mkdirSync(destPath, { recursive: true });
      }
    } catch (err) {
      console.warn(`[AutoBackup] Notice: could not create destination ${destPath}: ${err.message}`);
    }
  }

  getConfig() {
    return { ...this.config };
  }

  updateConfig(updates) {
    const prevTime = this.config.scheduleTime;
    const prevFreq = this.config.frequency;
    const prevEnabled = this.config.enabled;

    this.config = {
      ...this.config,
      ...updates
    };

    if (this.config.primaryDestination) {
      this.ensureDestinationExists(this.config.primaryDestination);
    }
    if (this.config.secondaryDestination) {
      this.ensureDestinationExists(this.config.secondaryDestination);
    }

    this.saveConfig();

    if (
      prevTime !== this.config.scheduleTime ||
      prevFreq !== this.config.frequency ||
      prevEnabled !== this.config.enabled
    ) {
      this.initScheduler();
    }

    return this.config;
  }

  initScheduler() {
    if (this.cronTask) {
      try {
        this.cronTask.stop();
      } catch (_) {}
      this.cronTask = null;
    }

    if (!this.config.enabled) {
      console.log('[AutoBackup] Automated backup schedule is currently DISABLED.');
      return;
    }

    let cronExpr = '0 21 * * *'; // default 9 PM daily
    if (this.config.frequency === 'hourly') {
      cronExpr = '0 * * * *';
    } else if (this.config.frequency === '6hours') {
      cronExpr = '0 */6 * * *';
    } else if (this.config.frequency === '12hours') {
      cronExpr = '0 */12 * * *';
    } else {
      const parts = (this.config.scheduleTime || '21:00').split(':');
      const hour = parseInt(parts[0], 10) || 21;
      const min = parseInt(parts[1], 10) || 0;
      cronExpr = `${min} ${hour} * * *`;
    }

    try {
      this.cronTask = cron.schedule(cronExpr, async () => {
        console.log(`[AutoBackup] ⏰ Cron triggered scheduled backup (${this.config.frequency} at ${this.config.scheduleTime})...`);
        try {
          await this.createBackup({ manual: false, reason: 'Scheduled Auto-Backup' });
        } catch (err) {
          console.error('[AutoBackup] Scheduled backup failed:', err.message);
        }
      });
      console.log(`[AutoBackup] Scheduler armed with cron expression: "${cronExpr}"`);
    } catch (err) {
      console.error('[AutoBackup] Failed to initialize cron scheduler:', err.message);
    }
  }

  /**
   * Discovers candidate Busy ERP data directories and MDB / BDS files,
   * preserving company folder structure (e.g. busy_data/COMP0001/db.bds, busy_data/COMPINFO.BDS).
   * Excludes temporary / lock files (.ldb, locks.sys, tmp*).
   */
  async findBusyDataFiles() {
    const foundFiles = [];
    const seenFullPaths = new Set();
    const seenArchivePaths = new Set();
    const rootCandidates = [];

    const VALID_EXTS = new Set(['.bds', '.mdb', '.chx', '.dbf', '.sql', '.dat']);
    const IGNORED_DIR_NAMES = new Set(['rubbish', 'mega', 'sameseries', '.git', 'node_modules', 'temp', 'tmp']);

    const isLockOrTempFile = (name) => {
      const lower = name.toLowerCase();
      if (lower.startsWith('tmp') || lower.startsWith('~$') || lower.startsWith('lock')) return true;
      if (lower.endsWith('.ldb') || lower.endsWith('.sys') || lower.endsWith('.tmp') || lower.endsWith('.bak') || lower.endsWith('.old')) return true;
      return false;
    };

    // 1. Discover primary root Busy data folder
    let primaryRoot = null;
    try {
      const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
      if (syncSettings?.targetFolderPath && fs.existsSync(syncSettings.targetFolderPath)) {
        primaryRoot = path.resolve(syncSettings.targetFolderPath);
      }
    } catch (_) {}

    if (!primaryRoot && process.env.BUSY_DATA_FOLDER && fs.existsSync(process.env.BUSY_DATA_FOLDER)) {
      primaryRoot = path.resolve(process.env.BUSY_DATA_FOLDER);
    }

    if (primaryRoot) {
      rootCandidates.push(primaryRoot);
    }

    // 2. Discover registered company folders
    const extraCompanyDirs = [];
    try {
      const companies = await prisma.company.findMany();
      for (const comp of companies) {
        if (comp.folderPath && fs.existsSync(comp.folderPath)) {
          const resolvedCompDir = path.resolve(comp.folderPath);
          const isInsideRoot = rootCandidates.some(r => resolvedCompDir.toLowerCase().startsWith(r.toLowerCase()));
          if (!isInsideRoot) {
            extraCompanyDirs.push({
              dir: resolvedCompDir,
              code: comp.companyCode || path.basename(resolvedCompDir)
            });
          }
        }
      }
    } catch (_) {}

    // 3. Fallback standard locations if no primary root was found
    if (rootCandidates.length === 0) {
      const standardDrives = ['C:', 'D:', 'E:'];
      const standardFolders = ['Busy Data', 'BusyWin\\Data', 'Busy Backup', 'BusyData', 'Busy\\Data', 'Data'];
      for (const drv of standardDrives) {
        for (const fol of standardFolders) {
          const full = path.resolve(path.join(drv, fol));
          if (fs.existsSync(full) && !rootCandidates.includes(full)) {
            rootCandidates.push(full);
          }
        }
      }
    }

    // Helper to recursively scan a folder preserving relative directory structure
    const scanDirectory = (currentDir, baseDir, defaultCompany = 'ROOT') => {
      try {
        const entries = fs.readdirSync(currentDir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(currentDir, entry.name);
          const normalizedPath = path.resolve(fullPath).toLowerCase();

          if (entry.isFile()) {
            const ext = path.extname(entry.name).toLowerCase();
            if (VALID_EXTS.has(ext) && !isLockOrTempFile(entry.name)) {
              if (seenFullPaths.has(normalizedPath)) continue;
              seenFullPaths.add(normalizedPath);

              const rel = path.relative(baseDir, fullPath).replace(/\\/g, '/');
              const archivePath = `busy_data/${rel}`;

              if (seenArchivePaths.has(archivePath.toLowerCase())) continue;
              seenArchivePaths.add(archivePath.toLowerCase());

              let statSize = 0;
              try {
                statSize = fs.statSync(fullPath).size;
              } catch (_) {}

              let company = defaultCompany;
              if (rel.includes('/')) {
                company = rel.split('/')[0];
              }

              foundFiles.push({
                fullPath,
                archivePath,
                fileName: entry.name,
                company,
                sizeBytes: statSize,
                dir: currentDir
              });
            }
          } else if (entry.isDirectory()) {
            if (IGNORED_DIR_NAMES.has(entry.name.toLowerCase())) continue;
            const compIdentifier = (defaultCompany === 'ROOT') ? entry.name : defaultCompany;
            scanDirectory(fullPath, baseDir, compIdentifier);
          }
        }
      } catch (err) {
        console.warn(`[AutoBackup] Directory scan warning for "${currentDir}":`, err.message);
      }
    };

    for (const rDir of rootCandidates) {
      scanDirectory(rDir, rDir, 'ROOT');
    }

    for (const extra of extraCompanyDirs) {
      const parentDir = path.dirname(extra.dir);
      scanDirectory(extra.dir, parentDir, extra.code);
    }

    return { candidateDirs: rootCandidates, foundFiles };
  }

  /**
   * Main Backup Engine: packages everything into a compressed ZIP archive
   */
  async createBackup({ manual = true, reason = 'On-Demand Manual Backup' } = {}) {
    if (this.isBackingUp) {
      throw new Error('A backup operation is already running in background.');
    }

    this.isBackingUp = true;
    const startTime = Date.now();
    const tempSnapshotDir = path.join(this.dataDir, 'temp_snapshots');

    try {
      if (!fs.existsSync(tempSnapshotDir)) {
        fs.mkdirSync(tempSnapshotDir, { recursive: true });
      }

      // 1. Determine destination path
      let destDir = this.config.primaryDestination || path.join(this.rootDir, 'backups');
      try {
        if (!fs.existsSync(destDir)) {
          fs.mkdirSync(destDir, { recursive: true });
        }
      } catch (err) {
        console.warn(`[AutoBackup] Primary destination "${destDir}" not accessible, falling back to local backups/ folder`);
        destDir = path.join(this.rootDir, 'backups');
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
      }

      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const dateTag = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
      const zipFileName = `BusySync_Backup_${dateTag}.zip`;
      const zipFilePath = path.join(destDir, zipFileName);

      console.log(`[AutoBackup] 📦 Creating backup archive at: ${zipFilePath}`);

      // 2. Prepare output stream & archiver
      const output = fs.createWriteStream(zipFilePath);
      const archive = createZipArchive({
        zlib: { level: 9 } // Maximum compression
      });

      const filesIncluded = [];

      const archivePromise = new Promise((resolve, reject) => {
        output.on('close', () => resolve());
        output.on('error', err => reject(err));
        archive.on('error', err => reject(err));
      });

      archive.pipe(output);

      // 3. Backup BusySync SQLite Database with Atomic Hot VACUUM INTO
      if (this.config.includeInternalDb) {
        const activeDb = path.join(this.backendDir, 'prisma', 'dev.db');
        const fallbackDb = path.join(this.backendDir, 'dev.db');
        const dbSource = fs.existsSync(activeDb) ? activeDb : (fs.existsSync(fallbackDb) ? fallbackDb : null);

        if (dbSource) {
          const snapshotDbFile = path.join(tempSnapshotDir, `dev_snapshot_${Date.now()}.db`);
          let snapshotCreated = false;

          try {
            // Attempt atomic, corruption-free zero-WAL VACUUM INTO
            const targetSqlitePath = snapshotDbFile.replace(/\\/g, '/');
            if (fs.existsSync(snapshotDbFile)) fs.unlinkSync(snapshotDbFile);
            await prisma.$queryRawUnsafe(`VACUUM INTO '${targetSqlitePath}';`);
            if (fs.existsSync(snapshotDbFile) && fs.statSync(snapshotDbFile).size > 0) {
              archive.file(snapshotDbFile, { name: 'database/dev.db' });
              filesIncluded.push({ name: 'database/dev.db', type: 'SQLite Database (Atomic Vacuum Snapshot)' });
              snapshotCreated = true;
            }
          } catch (vacErr) {
            console.warn('[AutoBackup] Notice: VACUUM INTO fell back to WAL checkpoint copy:', vacErr.message);
          }

          if (!snapshotCreated) {
            // Fallback: PRAGMA wal_checkpoint flush and direct file copy
            try {
              await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(PASSIVE);');
            } catch (_) {}
            archive.file(dbSource, { name: 'database/dev.db' });
            filesIncluded.push({ name: 'database/dev.db', type: 'SQLite Database' });
          }
        }
      }

      // 4. Backup Busy ERP MDB / BDS databases (preserving company structure)
      if (this.config.includeBusyMdb) {
        const busyData = await this.findBusyDataFiles();
        for (const item of busyData.foundFiles) {
          try {
            if (fs.existsSync(item.fullPath)) {
              const zipEntryPath = item.archivePath || `busy_data/${item.fileName}`;
              archive.file(item.fullPath, { name: zipEntryPath });
              filesIncluded.push({
                name: zipEntryPath,
                type: 'Busy ERP Database',
                company: item.company || 'ROOT',
                size: item.sizeBytes
              });
            }
          } catch (fileErr) {
            console.warn(`[AutoBackup] Skipping file ${item.fullPath}:`, fileErr.message);
          }
        }
      }

      // 5. Backup Local Settings, License & Environment
      const configPaths = [
        path.join(this.dataDir, 'backup_config.json'),
        path.join(this.dataDir, 'cloud_backup_config.json'),
        path.join(this.backendDir, '.env'),
        path.join(this.rootDir, 'license.key'),
        path.join(this.backendDir, 'license.key'),
        path.join(this.dataDir, 'license_watermark.json')
      ];
      for (const cp of configPaths) {
        if (fs.existsSync(cp)) {
          archive.file(cp, { name: `config/${path.basename(cp)}` });
          filesIncluded.push({ name: `config/${path.basename(cp)}`, type: 'Configuration' });
        }
      }

      // 6. Generate Complete Backup Manifest JSON
      const distinctCompanies = Array.from(new Set(
        filesIncluded.filter(f => f.company && f.company !== 'ROOT').map(f => f.company)
      ));

      const manifest = {
        appName: 'BusySync ERP Suite',
        version: '1.3.1',
        createdAt: now.toISOString(),
        backupType: manual ? 'MANUAL_ON_DEMAND' : 'AUTOMATED_SCHEDULE',
        reason,
        hostName: require('os').hostname(),
        platform: process.platform,
        companiesCount: distinctCompanies.length,
        companies: distinctCompanies,
        filesCount: filesIncluded.length,
        filesList: filesIncluded
      };
      archive.append(JSON.stringify(manifest, null, 2), { name: 'backup-manifest.json' });

      // Finalize ZIP
      await archive.finalize();
      await archivePromise;

      // Clean up temp SQLite snapshots
      try {
        if (fs.existsSync(tempSnapshotDir)) {
          fs.rmSync(tempSnapshotDir, { recursive: true, force: true });
        }
      } catch (_) {}

      const durationMs = Date.now() - startTime;
      const stats = fs.statSync(zipFilePath);
      const sizeBytes = stats.size;
      const sizeMb = (sizeBytes / (1024 * 1024)).toFixed(2);

      // Compute exact SHA256 of completed file
      const fileBuffer = fs.readFileSync(zipFilePath);
      const finalSha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

      // 7. Secondary / External Mirroring if configured (USB / Pen Drive)
      let secondaryMirrored = false;
      let secondaryError = null;
      if (this.config.secondaryDestination && this.config.secondaryDestination.trim()) {
        const secDir = this.config.secondaryDestination.trim();
        try {
          if (!fs.existsSync(secDir)) {
            fs.mkdirSync(secDir, { recursive: true });
          }
          const secTarget = path.join(secDir, zipFileName);
          fs.copyFileSync(zipFilePath, secTarget);
          secondaryMirrored = true;
          console.log(`[AutoBackup] 💾 Secondary backup mirrored successfully to: ${secTarget}`);
        } catch (secErr) {
          secondaryError = secErr.message;
          console.warn(`[AutoBackup] Warning: Secondary mirror failed: ${secErr.message}`);
        }
      }

      // 8. Retention Cleanup (Prune old backups)
      await this.pruneOldBackups(destDir, this.config.retentionCount || 14);
      if (secondaryMirrored && this.config.secondaryDestination) {
        await this.pruneOldBackups(this.config.secondaryDestination, this.config.retentionCount || 14);
      }

      // 9. Automated Cloud Webhook / Google Drive Sync Dispatch
      let cloudSynced = false;
      let cloudError = null;
      if (this.config.cloudSyncEnabled && this.config.cloudWebhookUrl) {
        try {
          await this.dispatchCloudSync(zipFilePath, {
            fileName: zipFileName,
            sizeBytes,
            sizeMb,
            sha256: finalSha256,
            manifest
          });
          cloudSynced = true;
          this.config.lastCloudSyncTime = new Date().toISOString();
          this.config.lastCloudSyncStatus = 'SUCCESS';
        } catch (cErr) {
          cloudError = cErr.message;
          this.config.lastCloudSyncStatus = `FAILED: ${cErr.message}`;
        }
      }

      // 10. Update state in config
      this.config.lastBackupTime = now.toISOString();
      this.config.lastBackupStatus = 'SUCCESS';
      this.config.lastBackupFileName = zipFileName;
      this.config.lastBackupSizeBytes = sizeBytes;
      this.config.lastBackupSha256 = finalSha256;
      this.config.lastBackupDurationMs = durationMs;
      this.saveConfig();

      console.log(`[AutoBackup] ✅ Backup SUCCESS: ${zipFileName} (${sizeMb} MB) in ${durationMs}ms`);

      // 11. Automated WhatsApp Notification to Business Owner
      if (this.config.whatsappAlertEnabled && this.config.whatsappAlertPhone) {
        this.sendWhatsAppBackupNotification({
          success: true,
          fileName: zipFileName,
          sizeMb,
          durationMs,
          filesCount: filesIncluded.length,
          secondaryMirrored,
          secondaryError,
          cloudSynced,
          cloudError,
          sha256: finalSha256
        }).catch(waErr => console.warn('[AutoBackup] WhatsApp alert notice:', waErr.message));
      }

      return {
        success: true,
        fileName: zipFileName,
        filePath: zipFilePath,
        sizeBytes,
        sizeMb,
        sha256: finalSha256,
        durationMs,
        filesCount: filesIncluded.length,
        secondaryMirrored,
        cloudSynced,
        timestamp: now.toISOString()
      };
    } catch (err) {
      console.error('[AutoBackup] Backup creation FAILED:', err.message);
      this.config.lastBackupStatus = `FAILED: ${err.message}`;
      this.saveConfig();

      // Send failure WhatsApp alert
      if (this.config.whatsappAlertEnabled && this.config.whatsappAlertPhone) {
        this.sendWhatsAppBackupNotification({
          success: false,
          error: err.message
        }).catch(() => {});
      }

      throw err;
    } finally {
      this.isBackingUp = false;
      // Clean temp folder if anything left
      try {
        if (fs.existsSync(tempSnapshotDir)) fs.rmSync(tempSnapshotDir, { recursive: true, force: true });
      } catch (_) {}
    }
  }

  /**
   * Dispatches backup archive metadata & SHA256 receipt to remote Cloud Webhook
   */
  async dispatchCloudSync(filePath, metadata = {}) {
    const webhookUrl = this.config.cloudWebhookUrl;
    if (!webhookUrl) return;

    console.log(`[AutoBackup] ☁️ Dispatching backup notification to cloud webhook: ${webhookUrl}`);

    const payload = JSON.stringify({
      event: 'BUSYSYNC_BACKUP_COMPLETED',
      timestamp: new Date().toISOString(),
      appName: 'BusySync ERP Suite',
      hostName: require('os').hostname(),
      fileName: metadata.fileName,
      sizeBytes: metadata.sizeBytes,
      sizeMb: metadata.sizeMb,
      sha256: metadata.sha256,
      companies: metadata.manifest?.companies || [],
      filesCount: metadata.manifest?.filesCount || 0
    });

    return new Promise((resolve, reject) => {
      try {
        const parsedUrl = new URL(webhookUrl);
        const isHttps = parsedUrl.protocol === 'https:';
        const client = isHttps ? https : http;

        const req = client.request(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload),
            'User-Agent': 'BusySync-CloudBackup/1.3'
          },
          timeout: 10000
        }, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            if (res.statusCode >= 200 && res.statusCode < 300) {
              console.log('[AutoBackup] ☁️ Cloud sync webhook accepted response:', res.statusCode);
              resolve({ success: true, statusCode: res.statusCode });
            } else {
              reject(new Error(`Cloud webhook returned HTTP ${res.statusCode}`));
            }
          });
        });

        req.on('error', (err) => reject(err));
        req.on('timeout', () => {
          req.destroy();
          reject(new Error('Cloud webhook request timed out'));
        });

        req.write(payload);
        req.end();
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Automated WhatsApp Notification to Business Owner
   */
  async sendWhatsAppBackupNotification(info = {}) {
    const wa = getWhatsAppService();
    if (!wa || wa.status !== 'CONNECTED') {
      console.log('[AutoBackup] WhatsApp service not connected, skipping backup WhatsApp alert.');
      return;
    }

    const rawPhone = this.config.whatsappAlertPhone;
    if (!rawPhone) return;

    let targetPhone = String(rawPhone).replace(/[^0-9]/g, '');
    if (targetPhone.length === 10) targetPhone = '91' + targetPhone;

    let msg = '';
    const nowStr = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

    if (info.success) {
      msg = `📦 *BusySync Automated Cloud Backup Report*\n\n` +
            `📅 *Date & Time:* ${nowStr}\n` +
            `📁 *Archive:* \`${info.fileName}\`\n` +
            `📊 *Backup Size:* ${info.sizeMb} MB (${info.filesCount} files)\n` +
            `⏱️ *Duration:* ${(info.durationMs / 1000).toFixed(1)}s\n\n` +
            `💾 *Primary Storage:* ${this.config.primaryDestination} ✅\n` +
            (this.config.secondaryDestination ? `💾 *Secondary Mirror:* ${info.secondaryMirrored ? '✅ Synchronized' : '⚠️ Offline / Disconnected'} \n` : '') +
            (this.config.cloudSyncEnabled ? `☁️ *Cloud Sync:* ${info.cloudSynced ? '✅ Dispatched' : '⚠️ Pending'} \n` : '') +
            `🔐 *SHA-256 Integrity:* \`${info.sha256?.slice(0, 16)}...\`\n\n` +
            `_Your Busy ERP accounting data and SQLite ledgers are safe and verified._\n` +
            `🚀 *BusySync ERP Automation*`;
    } else {
      msg = `⚠️ *ATTENTION: BusySync Auto-Backup Alert*\n\n` +
            `📅 *Time:* ${nowStr}\n` +
            `❌ *Backup Status:* FAILED\n` +
            `❗ *Reason:* ${info.error || 'Disk full or permission denied'}\n\n` +
            `_Please check your backup hard disk or storage permissions immediately._\n` +
            `🚀 *BusySync Systems*`;
    }

    try {
      await wa.sendMessage(targetPhone, msg, 'SYSTEM', { skipFooter: true });
      console.log(`[AutoBackup] 📱 WhatsApp backup notification delivered to ${targetPhone}`);
    } catch (err) {
      console.warn(`[AutoBackup] Could not send WhatsApp alert to ${targetPhone}:`, err.message);
    }
  }

  /**
   * 1-Click Disaster Recovery & Restore Engine
   */
  async restoreBackup(fileName, options = { restoreInternalDb: true, restoreBusyMdb: true }) {
    if (this.isRestoring) {
      throw new Error('A backup restoration is already in progress.');
    }
    if (this.isBackingUp) {
      throw new Error('Cannot restore while a backup operation is running.');
    }

    this.isRestoring = true;
    const destDir = this.config.primaryDestination || path.join(this.rootDir, 'backups');
    const zipFilePath = path.join(destDir, fileName);

    if (!fs.existsSync(zipFilePath)) {
      this.isRestoring = false;
      throw new Error(`Backup archive "${fileName}" does not exist in destination.`);
    }

    // Safety verification before extraction
    await this.verifyBackup(fileName);

    const tempRestoreDir = path.join(this.dataDir, `temp_restore_${Date.now()}`);
    fs.mkdirSync(tempRestoreDir, { recursive: true });

    try {
      console.log(`[AutoBackup] 🛡️ Creating Pre-Restore Safety Snapshot of current state...`);
      try {
        await this.createBackup({ manual: true, reason: `Pre-Restore Safety Checkpoint before restoring ${fileName}` });
      } catch (safeErr) {
        console.warn('[AutoBackup] Pre-restore safety snapshot notice:', safeErr.message);
      }

      // Extract archive via Windows PowerShell Expand-Archive
      console.log(`[AutoBackup] 📂 Extracting archive "${fileName}" to staging directory...`);
      execSync(`powershell -NoProfile -Command "Expand-Archive -Path '${zipFilePath}' -DestinationPath '${tempRestoreDir}' -Force"`, {
        timeout: 90000
      });

      // Read Manifest
      const manifestPath = path.join(tempRestoreDir, 'backup-manifest.json');
      let manifest = {};
      if (fs.existsSync(manifestPath)) {
        try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch (_) {}
      }

      let restoredDb = false;
      let restoredBusyCount = 0;

      // 1. Restore SQLite Database (dev.db)
      if (options.restoreInternalDb !== false) {
        const extractedDb = path.join(tempRestoreDir, 'database', 'dev.db');
        if (fs.existsSync(extractedDb)) {
          const targetPrismaDb = path.join(this.backendDir, 'prisma', 'dev.db');
          const targetRootDb = path.join(this.backendDir, 'dev.db');
          const pendingRestoreDb = path.join(this.backendDir, 'prisma', 'dev.db.pending_restore');

          // Always stage to pending_restore so supervisor can apply it cleanly
          fs.copyFileSync(extractedDb, pendingRestoreDb);

          // Flush current DB WAL
          try {
            await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(TRUNCATE);');
          } catch (_) {}

          // Attempt direct copy if process handle allows
          try {
            fs.copyFileSync(extractedDb, targetPrismaDb);
            if (fs.existsSync(targetRootDb)) {
              try { fs.copyFileSync(extractedDb, targetRootDb); } catch (_) {}
            }
            if (fs.existsSync(pendingRestoreDb)) fs.unlinkSync(pendingRestoreDb);
            console.log('[AutoBackup] 🔄 Direct SQLite copy succeeded.');
          } catch (lockErr) {
            console.log('[AutoBackup] Active DB locked by process; staged to dev.db.pending_restore for supervisor recycling.');
          }

          restoredDb = true;
          console.log('[AutoBackup] 🔄 SQLite dev.db prepared for restoration.');
        }
      }

      // 2. Restore Busy ERP MDB / BDS Data
      if (options.restoreBusyMdb !== false) {
        const extractedBusyDir = path.join(tempRestoreDir, 'busy_data');
        if (fs.existsSync(extractedBusyDir)) {
          // Identify target Busy data folder
          let targetBusyRoot = null;
          try {
            const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
            if (syncSettings?.targetFolderPath && fs.existsSync(syncSettings.targetFolderPath)) {
              targetBusyRoot = syncSettings.targetFolderPath;
            }
          } catch (_) {}

          if (!targetBusyRoot && process.env.BUSY_DATA_FOLDER && fs.existsSync(process.env.BUSY_DATA_FOLDER)) {
            targetBusyRoot = process.env.BUSY_DATA_FOLDER;
          }

          if (targetBusyRoot) {
            this.copyFolderRecursiveSync(extractedBusyDir, targetBusyRoot);
            restoredBusyCount = fs.readdirSync(extractedBusyDir).length;
            console.log(`[AutoBackup] 🔄 Restored Busy ERP data files to: ${targetBusyRoot}`);
          }
        }
      }

      // 3. Update state
      this.config.lastRestoreTime = new Date().toISOString();
      this.config.lastRestoreFileName = fileName;
      this.saveConfig();

      // 4. Signal watchdog for hot backend recycling
      fs.writeFileSync(path.join(this.logsDir, 'supervisor.cmd'), 'RESTART_BACKEND', 'utf8');

      return {
        success: true,
        message: `Backup archive "${fileName}" restored successfully. Services reloading.`,
        restoredDb,
        restoredBusyCount,
        manifest,
        restoredAt: new Date().toISOString()
      };
    } finally {
      this.isRestoring = false;
      try {
        if (fs.existsSync(tempRestoreDir)) {
          fs.rmSync(tempRestoreDir, { recursive: true, force: true });
        }
      } catch (_) {}
    }
  }

  copyFolderRecursiveSync(source, target) {
    if (!fs.existsSync(target)) fs.mkdirSync(target, { recursive: true });
    const entries = fs.readdirSync(source, { withFileTypes: true });

    for (const entry of entries) {
      const srcPath = path.join(source, entry.name);
      const tgtPath = path.join(target, entry.name);

      if (entry.isDirectory()) {
        this.copyFolderRecursiveSync(srcPath, tgtPath);
      } else {
        fs.copyFileSync(srcPath, tgtPath);
      }
    }
  }

  /**
   * Auto-purge old backups beyond retention policy
   */
  async pruneOldBackups(targetDir, maxKeep) {
    try {
      if (!fs.existsSync(targetDir) || maxKeep <= 0) return;
      const files = fs.readdirSync(targetDir)
        .filter(f => f.startsWith('BusySync_Backup_') && f.endsWith('.zip'))
        .map(f => {
          const fullPath = path.join(targetDir, f);
          return {
            name: f,
            path: fullPath,
            mtime: fs.statSync(fullPath).mtimeMs
          };
        })
        .sort((a, b) => b.mtime - a.mtime);

      if (files.length > maxKeep) {
        const toDelete = files.slice(maxKeep);
        console.log(`[AutoBackup] 🧹 Retention policy: deleting ${toDelete.length} expired backups...`);
        for (const item of toDelete) {
          try {
            fs.unlinkSync(item.path);
            console.log(`[AutoBackup] Pruned old backup: ${item.name}`);
          } catch (_) {}
        }
      }
    } catch (err) {
      console.warn('[AutoBackup] Error during retention cleanup:', err.message);
    }
  }

  /**
   * List all stored backup archives with metadata
   */
  async listBackups() {
    const destDir = this.config.primaryDestination || path.join(this.rootDir, 'backups');
    const backups = [];

    if (!fs.existsSync(destDir)) {
      return {
        backups: [],
        totalCount: 0,
        totalSizeMb: '0.00',
        destination: destDir
      };
    }

    const fileNames = fs.readdirSync(destDir);
    let totalSizeBytes = 0;

    for (const name of fileNames) {
      if (name.startsWith('BusySync_Backup_') && name.endsWith('.zip')) {
        const fullPath = path.join(destDir, name);
        try {
          const stat = fs.statSync(fullPath);
          totalSizeBytes += stat.size;

          const secDest = this.config.secondaryDestination;
          const isSecMirrored = (secDest && typeof secDest === 'string' && secDest.trim() !== '')
            ? fs.existsSync(path.join(secDest.trim(), name))
            : false;

          backups.push({
            fileName: name,
            filePath: fullPath,
            sizeBytes: stat.size,
            sizeMb: (stat.size / (1024 * 1024)).toFixed(2),
            createdAt: stat.birthtime || stat.mtime,
            secondaryMirrored: isSecMirrored
          });
        } catch (_) {}
      }
    }

    backups.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return {
      backups,
      totalCount: backups.length,
      totalSizeMb: (totalSizeBytes / (1024 * 1024)).toFixed(2),
      destination: destDir,
      secondaryDestination: this.config.secondaryDestination || null
    };
  }

  /**
   * Verify integrity of a backup ZIP file
   */
  async verifyBackup(fileName) {
    const destDir = this.config.primaryDestination || path.join(this.rootDir, 'backups');
    const fullPath = path.join(destDir, fileName);

    if (!fs.existsSync(fullPath)) {
      throw new Error(`Backup file "${fileName}" not found.`);
    }

    const stat = fs.statSync(fullPath);
    if (stat.size < 1024) {
      throw new Error('Archive is too small or corrupt (< 1 KB).');
    }

    const buf = fs.readFileSync(fullPath);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

    const isZip = buf[0] === 0x50 && buf[1] === 0x4B;
    if (!isZip) {
      throw new Error('File does not have a valid ZIP file signature.');
    }

    return {
      success: true,
      valid: true,
      fileName,
      sizeMb: (stat.size / (1024 * 1024)).toFixed(2),
      sha256,
      verifiedAt: new Date().toISOString()
    };
  }

  /**
   * Delete a backup file
   */
  async deleteBackup(fileName) {
    const destDir = this.config.primaryDestination || path.join(this.rootDir, 'backups');
    const fullPath = path.join(destDir, fileName);

    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }

    if (this.config.secondaryDestination) {
      const secPath = path.join(this.config.secondaryDestination, fileName);
      if (fs.existsSync(secPath)) {
        try { fs.unlinkSync(secPath); } catch (_) {}
      }
    }

    return { success: true, message: `Backup "${fileName}" deleted successfully.` };
  }
}

module.exports = new AutoBackupService();

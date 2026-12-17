const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');
const child_process = require('child_process');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const { getDefaultBusyDataFolder } = require('../config/appConfig');

const globalActivationKeys = [];

class SettingsDashboardService {
  getLocalIp() {
    const interfaces = os.networkInterfaces();
    let localIp = 'localhost';
    
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          localIp = iface.address;
          break;
        }
      }
      if (localIp !== 'localhost') break;
    }
    
    return {
      ip: localIp,
      port: process.env.PORT ? parseInt(process.env.PORT, 10) : 3001
    };
  }

  getStartupVbsPath() {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'BusySyncAutoStart.vbs');
  }

  getStartupBatPath() {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'BusySyncAutoStart.bat');
  }

  getServerStatus() {
    const vbsFile = this.getStartupVbsPath();
    const batFile = this.getStartupBatPath();
    const startupEnabled = fs.existsSync(vbsFile) || fs.existsSync(batFile);
    return {
      backendRunning: true,
      backendPid: process.pid,
      backendPort: 3001,
      uptime: Math.floor(process.uptime()),
      startupEnabled,
      startupFilePath: fs.existsSync(vbsFile) ? vbsFile : (fs.existsSync(batFile) ? batFile : vbsFile)
    };
  }

  async startBackend() {
    const mem = process.memoryUsage();
    const uptime = Math.floor(process.uptime());
    let dbOk = false;
    try {
      await prisma.$queryRawUnsafe('SELECT 1');
      dbOk = true;
    } catch  {}

    return { 
      success: true, 
      running: true,
      pid: process.pid,
      port: 3001,
      uptime,
      memoryRssMb: Math.round(mem.rss / 1024 / 1024),
      database: dbOk ? 'CONNECTED' : 'ERROR',
      message: `Backend Server is ACTIVE & RUNNING on http://localhost:3001 (PID: ${process.pid}, Uptime: ${uptime}s, RAM: ${Math.round(mem.rss / 1024 / 1024)}MB).` 
    };
  }

  async startFrontend() {
    const rootDir = path.resolve(__dirname, '../../..');
    const frontendDir = path.join(rootDir, 'frontend');
    
    let isAlreadyRunning = false;
    try {
      const check = await new Promise((resolve) => {
        const clientReq = http.get('http://localhost:5173/', { timeout: 1200 }, (res) => {
          resolve(res.statusCode >= 200 && res.statusCode < 400);
        });
        clientReq.on('error', () => resolve(false));
        clientReq.on('timeout', () => { clientReq.destroy(); resolve(false); });
      });
      isAlreadyRunning = check;
    } catch  {}

    if (isAlreadyRunning) {
      return { 
        success: true, 
        running: true,
        port: 5173,
        message: 'Frontend Vite Dev Server is ACTIVE & RUNNING at http://localhost:5173' 
      };
    }

    const child = child_process.spawn('cmd.exe', ['/c', 'start', 'BusySync-Frontend', 'npm.cmd', 'run', 'dev'], {
      cwd: frontendDir,
      detached: true,
      stdio: 'ignore'
    });
    child.unref();

    return { 
      success: true, 
      running: true,
      port: 5173,
      message: 'Frontend Vite server launched! You can access it at http://localhost:5173' 
    };
  }

  stopAll() {
    setTimeout(() => {
      try {
        const rootDir = path.resolve(__dirname, '../../..');
        const stopBat = path.join(rootDir, 'stop.bat');
        if (fs.existsSync(stopBat)) {
          child_process.spawn('cmd.exe', ['/c', stopBat], {
            cwd: rootDir,
            detached: true,
            stdio: 'ignore'
          });
        } else {
          process.exit(0);
        }
      } catch (e) {
        console.error('[ServerControl] Error during shutdown:', e);
      }
    }, 600);

    return {
      success: true,
      message: 'BusySync server stopping... The application will now exit.'
    };
  }

  toggleStartup(enable) {
    const vbsPath = this.getStartupVbsPath();
    const batPath = this.getStartupBatPath();

    if (fs.existsSync(batPath)) {
      try { fs.unlinkSync(batPath); } catch  {}
    }
    if (fs.existsSync(vbsPath)) {
      try { fs.unlinkSync(vbsPath); } catch  {}
    }
    
    if (enable) {
      const rootDir = path.resolve(__dirname, '../../..');
      const startVbs = path.join(rootDir, 'start_hidden.vbs');

      const vbsContent = `' BusySync Silent Windows Startup Launcher (Auto-Recovery Supervisor)
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "wscript.exe """ & "${startVbs.replace(/\\\\/g, '\\\\\\\\')}" & """", 0, False
Set WshShell = Nothing
`;
      const dir = path.dirname(vbsPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(vbsPath, vbsContent, 'utf8');
      return { 
        success: true, 
        startupEnabled: true, 
        message: 'BusySync successfully added to Windows Startup! It will launch silently in the background on PC boot with auto-recovery.' 
      };
    } else {
      return { 
        success: true, 
        startupEnabled: false, 
        message: 'BusySync removed from Windows Startup.' 
      };
    }
  }

  async createBackup(companyCode) {
    if (!companyCode) {
      throw new Error('companyCode is required.');
    }

    const company = await prisma.company.findFirst({
      where: { OR: [{ companyCode }, { id: companyCode }] }
    });

    if (!company) {
      throw new Error(`Company "${companyCode}" not found.`);
    }

    const backendDataDir = path.resolve(__dirname, '../../data');
    const targetBaseDir = backendDataDir;

    const SyncEngine = require('./syncEngine');
    const syncEngine = new SyncEngine(targetBaseDir);
    await syncEngine.exportCompanyDataSql(company);

    const companyFolder = path.join(targetBaseDir, company.companyCode);

    const now = new Date();
    const timestampStr = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const timeBackupFile = `${company.companyCode}_backup_${timestampStr}.sql`;
    const timeBackupPath = path.join(companyFolder, timeBackupFile);

    const mainSqlPath = path.join(companyFolder, 'company_data.sql');
    if (fs.existsSync(mainSqlPath)) {
      fs.copyFileSync(mainSqlPath, timeBackupPath);
    }

    // Auto-prune old timestamped backups, keeping max 5 recent snapshots
    try {
      const existingBackups = fs.readdirSync(companyFolder)
        .filter(f => f.startsWith(`${company.companyCode}_backup_`) && f.endsWith('.sql'))
        .map(f => ({ name: f, path: path.join(companyFolder, f), mtime: fs.statSync(path.join(companyFolder, f)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);

      if (existingBackups.length > 5) {
        existingBackups.slice(5).forEach(b => {
          try { fs.unlinkSync(b.path); } catch (_) {}
        });
      }
    } catch (_) {}

    const backupFiles = fs.readdirSync(companyFolder).filter(f => f.endsWith('.sql') || f.endsWith('.json'));

    return {
      success: true,
      message: `Backup created successfully for company ${company.name} (${company.companyCode})`,
      companyCode: company.companyCode,
      folderPath: companyFolder,
      timestampedBackup: timeBackupFile,
      totalBackupFiles: backupFiles.length
    };
  }

  async listBackups(companyCode) {
    if (!companyCode) {
      throw new Error('companyCode query parameter is required.');
    }

    const backendDataDir = path.resolve(__dirname, '../../data');
    const targetBaseDir = backendDataDir;
    const companyFolder = path.join(targetBaseDir, companyCode);

    if (!fs.existsSync(companyFolder)) {
      return { success: true, companyCode, folderExists: false, files: [] };
    }

    const fileNames = fs.readdirSync(companyFolder);
    const files = fileNames
      .filter(f => f.endsWith('.sql') || f.endsWith('.json') || f.endsWith('.bds') || f.endsWith('.mdb'))
      .map(f => {
        const fullPath = path.join(companyFolder, f);
        const stat = fs.statSync(fullPath);
        return {
          fileName: f,
          filePath: fullPath,
          sizeBytes: stat.size,
          sizeFormatted: (stat.size / (1024 * 1024)).toFixed(2) + ' MB',
          modifiedAt: stat.mtime
        };
      })
      .sort((a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt));

    return {
      success: true,
      companyCode,
      folderPath: companyFolder,
      folderExists: true,
      files
    };
  }

  async restoreBackup(companyCode, fileName) {
    const sanitizeId = (id) => id ? id.replace(/[^a-zA-Z0-9_-]/g, '') : null;
    const safeCompanyCode = sanitizeId(companyCode);
    const safeFileName = path.basename(fileName || '');
    if (!safeCompanyCode || !safeFileName) {
      throw new Error('Valid companyCode and fileName are required.');
    }

    const backendDataDir = path.resolve(__dirname, '../../data');
    const targetBaseDir = backendDataDir;
    const targetFile = path.join(targetBaseDir, safeCompanyCode, safeFileName);

    if (!fs.existsSync(targetFile)) {
      throw new Error(`Backup file "${fileName}" not found at ${targetFile}`);
    }

    let company = await prisma.company.findFirst({
      where: { OR: [{ companyCode }, { id: companyCode }] }
    });

    if (fileName.endsWith('.json')) {
      const content = fs.readFileSync(targetFile, 'utf8');
      const dump = JSON.parse(content);

      if (!company) {
        company = await prisma.company.create({
          data: {
            companyCode: dump.companyCode || companyCode,
            name: dump.companyName || `Company ${companyCode}`
          }
        });
      }

      let defaultFy = await prisma.financialYear.findFirst({ where: { companyId: company.id } });
      if (!defaultFy) {
        const { getCurrentIndianFy } = require('../utils/fyHelper');
        defaultFy = await prisma.financialYear.create({
          data: { folderName: getCurrentIndianFy().bdsFolderName, companyId: company.id }
        });
      }

      if (dump.company?.financialYears && Array.isArray(dump.company.financialYears)) {
        for (const fy of dump.company.financialYears) {
          await prisma.financialYear.upsert({
            where: { id: fy.id },
            update: { folderName: fy.folderName, path: fy.path },
            create: { id: fy.id, companyId: company.id, folderName: fy.folderName, path: fy.path }
          });
        }
      }

      if (Array.isArray(dump.accounts)) {
        for (const acc of dump.accounts) {
          await prisma.account.upsert({
            where: { masterCode: acc.masterCode },
            update: { name: acc.name, parentGrp: acc.parentGrp, address: acc.address, mobileNo: acc.mobileNo, companyId: company.id },
            create: { masterCode: acc.masterCode, name: acc.name, parentGrp: acc.parentGrp, address: acc.address, mobileNo: acc.mobileNo, companyId: company.id }
          }).catch(() => {});
        }
      }

      if (Array.isArray(dump.items)) {
        for (const item of dump.items) {
          await prisma.item.upsert({
            where: { itemCode: item.itemCode },
            update: { name: item.name, parentGrp: item.parentGrp, companyId: company.id },
            create: { itemCode: item.itemCode, name: item.name, parentGrp: item.parentGrp, companyId: company.id }
          }).catch(() => {});
        }
      }

      if (Array.isArray(dump.vouchers)) {
        for (const v of dump.vouchers) {
          const targetFyId = v.financialYearId || defaultFy.id;
          const createdVch = await prisma.voucher.upsert({
            where: { vchCode: v.vchCode },
            update: { type: v.type, vchNo: v.vchNo, partyName: v.partyName, totalAmt: v.totalAmt, financialYearId: targetFyId },
            create: { vchCode: v.vchCode, type: v.type, vchNo: v.vchNo, partyName: v.partyName, totalAmt: v.totalAmt, financialYearId: targetFyId }
          }).catch(() => null);

          if (createdVch && Array.isArray(v.items)) {
            for (const vi of v.items) {
              await prisma.voucherItem.create({
                data: {
                  voucherId: createdVch.id,
                  itemCode: vi.itemCode,
                  qty: vi.qty,
                  amount: vi.amount,
                  financialYearId: targetFyId
                }
              }).catch(() => {});
            }
          }
        }
      }

      return {
        success: true,
        message: `Company ${company.name} (${company.companyCode}) restored successfully from ${fileName}!`,
        companyCode: company.companyCode,
        accountsCount: dump.accounts?.length || 0,
        itemsCount: dump.items?.length || 0,
        vouchersCount: dump.vouchers?.length || 0
      };
    } else if (fileName.endsWith('.sql')) {
      const sqlContent = fs.readFileSync(targetFile, 'utf8');
      const lines = sqlContent.split('\\n').filter(line => line.trim() && !line.trim().startsWith('--'));

      let executed = 0;
      for (const line of lines) {
        const stmt = line.trim();
        if (stmt && !stmt.startsWith('BEGIN') && !stmt.startsWith('COMMIT')) {
          await prisma.$executeRawUnsafe(stmt).catch(() => {});
          executed++;
        }
      }

      return {
        success: true,
        message: `Restored SQL dump (${executed} statements executed) for company ${companyCode}!`,
        companyCode,
        statementsExecuted: executed
      };
    } else {
      throw new Error('Unsupported backup format. Only .sql and .json files are supported.');
    }
  }

  async getSyncHealth() {
    const settings = await prisma.syncSettings.findFirst() || {};
    const logs = await prisma.syncLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10
    });

    const mdbFolder = settings.targetFolderPath || getDefaultBusyDataFolder();
    let mdbStatus = {
      folderPath: mdbFolder,
      exists: fs.existsSync(mdbFolder),
      filesCount: 0,
      totalSizeMb: 0
    };

    if (mdbStatus.exists) {
      try {
        const files = fs.readdirSync(mdbFolder);
        const mdbFiles = files.filter(f => f.toLowerCase().endsWith('.bds') || f.toLowerCase().endsWith('.mdb'));
        mdbStatus.filesCount = mdbFiles.length;
        let bytes = 0;
        mdbFiles.forEach(f => {
          try {
            const stat = fs.statSync(path.join(mdbFolder, f));
            bytes += stat.size;
          } catch  {}
        });
        mdbStatus.totalSizeMb = parseFloat((bytes / (1024 * 1024)).toFixed(2));
      } catch  {}
    }

    const [vouchersCount, itemsCount, accountsCount, batchesCount] = await Promise.all([
      prisma.voucher.count(),
      prisma.item.count(),
      prisma.account.count(),
      prisma.batch.count()
    ]);

    return {
      status: settings.lastSyncStatus === 'SUCCESS' ? 'HEALTHY' : 'WARNING',
      settings,
      counts: {
        vouchers: vouchersCount,
        items: itemsCount,
        accounts: accountsCount,
        batches: batchesCount
      },
      mdbStatus,
      logs
    };
  }

  async getCompanyHealthAudit() {
    const settings = await prisma.syncSettings.findFirst() || {};
    const [vouchersCount, itemsCount, accountsCount, batchesCount] = await Promise.all([
      prisma.voucher.count(),
      prisma.item.count(),
      prisma.account.count(),
      prisma.batch.count()
    ]);

    const ws = require('./whatsappService');
    const isWaConnected = ws && ws.isConnected;

    const licences = [
      { key: 'insecticideLicence', label: 'Insecticide Licence', val: settings.insecticideLicence },
      { key: 'seedLicence', label: 'Seed Licence', val: settings.seedLicence },
      { key: 'fertilizerLicence', label: 'Fertilizer Licence', val: settings.fertilizerLicence },
      { key: 'wholesaleFertilizerLicence', label: 'Wholesale Fertilizer Licence', val: settings.wholesaleFertilizerLicence },
      { key: 'mfmsIdRetail', label: 'mFMS ID Retail', val: settings.mfmsIdRetail },
      { key: 'mfmsIdWholesale', label: 'mFMS ID Wholesale', val: settings.mfmsIdWholesale }
    ];
    const filledLicences = licences.filter(l => l.val && String(l.val).trim().length > 0);
    const complianceScore = Math.min(20, Math.round((filledLicences.length / licences.length) * 20));

    let syncScore = 0;
    if (settings.autoSyncEnabled) syncScore += 7;
    if (settings.autoBackupOnLogout !== false) syncScore += 7;
    if (settings.lastSyncStatus === 'SUCCESS') syncScore += 6;

    let inventoryScore = 0;
    if (itemsCount > 0) inventoryScore += 10;
    if (batchesCount > 0) inventoryScore += 10;

    let financialScore = 0;
    if (accountsCount > 0) financialScore += 10;
    if (vouchersCount > 0) financialScore += 10;

    let whatsappScore = 0;
    if (isWaConnected) whatsappScore += 12;
    whatsappScore += 8;

    const totalHealthScore = Math.min(100, complianceScore + syncScore + inventoryScore + financialScore + whatsappScore);

    let healthTier = 'EXCELLENT';
    let healthColor = '#10b981';
    if (totalHealthScore < 70) {
      healthTier = 'NEEDS_ATTENTION';
      healthColor = '#ef4444';
    } else if (totalHealthScore < 90) {
      healthTier = 'GOOD';
      healthColor = '#f59e0b';
    }

    const suggestions = [];

    if (filledLicences.length < licences.length) {
      const missingCount = licences.length - filledLicences.length;
      const missingNames = licences.filter(l => !l.val || !String(l.val).trim()).map(l => l.label).join(', ');
      suggestions.push({
        id: 'fill_licences',
        category: 'COMPLIANCE',
        title: `Complete ${missingCount} Statutory Agriculture Licences`,
        description: `Missing: ${missingNames}. Adding official licence numbers ensures 100% government report compliance.`,
        potentialPoints: Math.round(((licences.length - filledLicences.length) / licences.length) * 20),
        targetTab: 'profile',
        actionLabel: 'Fill Licence Details',
        actionType: 'NAVIGATE'
      });
    }

    if (!settings.autoSyncEnabled) {
      suggestions.push({
        id: 'enable_autosync',
        category: 'SYNC',
        title: 'Enable Automatic Background Sync',
        description: 'Auto-sync is disabled. Turn on automatic background sync to keep stock balances updated in real time.',
        potentialPoints: 7,
        targetTab: 'sync',
        actionLabel: 'Enable Auto-Sync',
        actionType: 'FIX_AUTOSYNC'
      });
    }

    if (settings.autoBackupOnLogout === false) {
      suggestions.push({
        id: 'enable_autobackup',
        category: 'BACKUP',
        title: 'Enable Auto-Backup on System Logout',
        description: 'Automatic SQL backup on logout is disabled. Enable it to protect your business data against unexpected data loss.',
        potentialPoints: 7,
        targetTab: 'sync',
        actionLabel: 'Enable Auto-Backup',
        actionType: 'FIX_AUTOBACKUP'
      });
    }

    if (!isWaConnected) {
      suggestions.push({
        id: 'connect_whatsapp',
        category: 'WHATSAPP',
        title: 'Connect WhatsApp Gateway for Automated Alerts',
        description: 'WhatsApp gateway is offline. Scan QR code to enable automatic POS receipt sending & payment reminders.',
        potentialPoints: 12,
        targetTab: 'whatsapp',
        actionLabel: 'Setup WhatsApp',
        actionType: 'NAVIGATE'
      });
    }

    if (settings.lastSyncStatus !== 'SUCCESS') {
      suggestions.push({
        id: 'run_sync',
        category: 'SYNC',
        title: 'Run a Fast Incremental Sync',
        description: 'Last sync status is not marked SUCCESS. Trigger an immediate fast delta sync to refresh ledger metrics.',
        potentialPoints: 6,
        targetTab: 'sync',
        actionLabel: 'Run Sync Now',
        actionType: 'TRIGGER_SYNC'
      });
    }

    return {
      healthScore: totalHealthScore,
      healthTier,
      healthColor,
      pillars: {
        compliance: { score: complianceScore, max: 20, filledCount: filledLicences.length, totalCount: licences.length },
        sync: { score: syncScore, max: 20, autoSync: settings.autoSyncEnabled, autoBackup: settings.autoBackupOnLogout !== false },
        inventory: { score: inventoryScore, max: 20, itemsCount, batchesCount },
        financial: { score: financialScore, max: 20, accountsCount, vouchersCount },
        whatsapp: { score: whatsappScore, max: 20, isConnected: isWaConnected }
      },
      suggestions
    };
  }

  getActivationKeys() {
    const systemHwid = `HWID-${crypto.createHash('md5').update(os.hostname() + os.arch() + os.platform()).digest('hex').slice(0, 8).toUpperCase()}`;
    return {
      success: true,
      systemHwid,
      keys: globalActivationKeys
    };
  }

  generateActivationKey(body) {
    const { clientName, hardwareId, validityMonths, maxUsers, featureTier } = body;
    if (!clientName) throw new Error('clientName required');

    const months = Number(validityMonths) || 12;
    const now = new Date();
    const expiry = new Date(now);
    if (months >= 99) {
      expiry.setFullYear(2099, 11, 31);
    } else {
      expiry.setMonth(expiry.getMonth() + months);
    }

    const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase();
    const hwPart = hardwareId ? hardwareId.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase() : 'ALL';
    const key = `BS-ACT-${hwPart}-${randomPart}-${expiry.getFullYear()}-${months >= 99 ? 'LIFETIME' : months + 'M'}`;

    const newKeyRecord = {
      id: `key-${Date.now()}`,
      key,
      clientName: clientName.trim(),
      hardwareId: hardwareId || 'UNIVERSAL',
      validityMonths: months,
      expiryDate: expiry.toISOString().split('T')[0],
      maxUsers: Number(maxUsers) || 5,
      featureTier: featureTier || 'ENTERPRISE',
      status: 'ACTIVE',
      createdAt: new Date().toISOString()
    };

    globalActivationKeys.unshift(newKeyRecord);

    return {
      success: true,
      activationKey: newKeyRecord
    };
  }

  async buildExe(host) {
    const { buildInstallerExe } = require('./installerBuilder');
    const result = await buildInstallerExe();
    return {
      success: true,
      appName: result.fileName,
      installerPath: result.filePath,
      exeFile: result.fileName,
      downloadUrl: `http://${host || 'localhost:3001'}${result.downloadUrl}`,
      fileSizeMb: result.fileSizeMb,
      sha256: result.sha256,
      manifest: result.manifest
    };
  }
}

module.exports = new SettingsDashboardService();

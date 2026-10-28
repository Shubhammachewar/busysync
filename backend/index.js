require('dotenv').config();

const WORKER_TYPE = process.env.WORKER_TYPE || 'all';
const IS_API = WORKER_TYPE === 'all' || WORKER_TYPE === 'api';
const IS_SYNC = WORKER_TYPE === 'all' || WORKER_TYPE === 'sync';
const IS_WHATSAPP = WORKER_TYPE === 'all' || WORKER_TYPE === 'whatsapp';
console.log(`[System] Starting BusySync backend with WORKER_TYPE: ${WORKER_TYPE}`);

process.on('uncaughtException', (err) => {
  console.error('[System] Caught uncaughtException:', err?.stack || err);
  // CRITICAL: We must exit so watchdog.js can restart the process cleanly.
  setTimeout(() => process.exit(1), 500);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[System] Caught unhandledRejection (non-fatal):', reason?.stack || reason?.message || reason);
});

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const http = require('http');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const dashboardRoutes = require('./src/routes/dashboardRoutes');
const crmRoutes = require('./src/routes/crmRoutes');
const loyaltyRoutes = require('./src/routes/loyaltyRoutes');
const cropSchedulerRoutes = require('./src/routes/cropSchedulerRoutes');
const paymentAnalyticsRoutes = require('./src/routes/paymentAnalyticsRoutes');
const authRoutes = require('./src/routes/authRoutes');
const googleContactsRoutes = require('./src/routes/googleContactsRoutes');
const supplierRoutes = require('./src/routes/supplierRoutes');
const whatsappService = require('./src/services/whatsappService');
const SyncEngine = require('./src/services/syncEngine');
const tunnelService = require('./src/services/tunnelService');
const bdsWatcherService = require('./src/services/bdsWatcherService');
let advWatcherService = null;
try {
  const advModule = fs.existsSync(path.join(__dirname, 'AdvPack'))
    ? require('./AdvPack')
    : require('../Adv');
  advWatcherService = advModule.advWatcherService;
} catch (advLoadErr) {
  console.warn('[System] Notice loading AdvWatcherService:', advLoadErr.message);
}
const communityBuilderService = require('./src/services/communityBuilderService');
const busyWebRoutes = require('./src/routes/busyWebRoutes');

const { tunnelGuard } = require('./src/middleware/tunnelGuard');
const { sanitizeInput } = require('./src/middleware/sanitizeInput');
const { requireAuth } = require('./src/middleware/authMiddleware');
const { demoIsolationGuard } = require('./src/middleware/demoIsolationGuard');

const compression = require('compression');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(compression({
  filter: (req, res) => {
    if (req.headers['x-no-compression'] || res.getHeader('Content-Type') === 'text/event-stream') {
      return false;
    }
    return compression.filter(req, res);
  }
}));

// Capture raw body for Busy API integration regardless of Content-Type headers
app.use((req, res, next) => {
  const isBusySend = req.originalUrl && (req.originalUrl.includes('busy-send') || req.originalUrl.includes('/api/crm/busy-send'));
  const contentType = (req.headers['content-type'] || '').toLowerCase();

  if (isBusySend && (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH')) {
    const chunks = [];
    req.on('data', chunk => { chunks.push(chunk); });
    req.on('end', () => {
      const fullBuffer = Buffer.concat(chunks);
      req.rawBuffer = fullBuffer;
      req.rawBody = fullBuffer.toString('latin1');
      next();
    });
    return;
  }

  // Do NOT consume stream for other multipart/form-data so multer can process file uploads cleanly
  if (contentType.includes('multipart/form-data') || contentType.includes('multipart/')) {
    return next();
  }

  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    let data = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      req.rawBody = data;
      let parsed = {};
      if (data && data.trim()) {
        try {
          parsed = JSON.parse(data);
        } catch {
          try {
            parsed = Object.fromEntries(new URLSearchParams(data));
          } catch { }
        }
      }
      req.parsedBody = parsed;
      req.body = (req.body && Object.keys(req.body).length > 0) ? req.body : parsed;
      next();
    });
  } else {
    req.body = req.body || {};
    next();
  }
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.text({ limit: '50mb', type: ['text/*', 'application/*'] }));

// Watchdog Process Health & Memory Monitor Endpoint
app.get('/health', (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    status: 'UP',
    uptimeSeconds: Math.floor(process.uptime()),
    memoryRssMb: Math.round(mem.rss / 1024 / 1024),
    memoryHeapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
    workerType: WORKER_TYPE,
    timestamp: new Date().toISOString()
  });
});

// Global Security & Input Sanitization Middlewares
app.use(sanitizeInput);
app.use(tunnelGuard);
app.use(demoIsolationGuard);

// Public API Routes (Authentication, Passbook Magic Links, Supplier Portal Login)
app.use('/api/auth', authRoutes);
app.use('/api/passbook', require('./src/routes/passbookRoutes'));
app.use('/api/supplier', supplierRoutes);
app.use('/api/store', require('./src/routes/storeRoutes'));

// Hardware Machine Lock & Licensing Gateway
const { licenseGuard } = require('./src/middleware/licenseGuard');
const licenseRoutes = require('./src/routes/licenseRoutes');
const licenseService = require('./src/services/licenseService');
try { licenseService.ensureDefaultLicense(); } catch (licErr) { console.warn('[LicenseEngine] Init notice:', licErr.message); }
app.use('/api/license', licenseRoutes);
app.use('/api/ota', require('./src/routes/otaRoutes'));
app.use(licenseGuard);

// Protected ERP Routes (Guarded by JWT Authentication)
app.use('/api/dashboards', requireAuth, dashboardRoutes);
app.use('/api/dashboards/payment-analytics', requireAuth, paymentAnalyticsRoutes);
app.use('/api/crm', crmRoutes); // crmRoutes allows /busy-send for Busy ERP and guards other endpoints with requireAuth
app.use('/api/crm/google-contacts', requireAuth, googleContactsRoutes);
app.use('/api/loyalty', requireAuth, loyaltyRoutes);
app.use('/api/crop-scheduler', requireAuth, cropSchedulerRoutes);
app.use('/api/cfo', requireAuth, require('./src/routes/cfoDashboardRoutes'));
app.use('/api/adsense', requireAuth, require('./src/routes/adsenseRoutes'));
app.use('/api/discount-planner', requireAuth, require('./src/routes/discountPlannerRoutes'));
app.use('/api/gst', requireAuth, require('./src/routes/gstRoutes'));
app.use('/api/dashboards/gst', requireAuth, require('./src/routes/gstRoutes'));
app.use('/api/report-builder', requireAuth, require('./src/routes/reportBuilderRoutes'));
app.use('/api/sathi', requireAuth, require('./src/routes/sathiRoutes'));
app.use('/api/pricelist', requireAuth, require('./src/routes/pricelistRoutes'));
app.use('/api/retention', requireAuth, require('./src/routes/retentionRoutes'));
app.use('/api/interest', requireAuth, require('./src/routes/interestRoutes'));
app.use('/api/busy-web', busyWebRoutes);
app.use('/api/transit-slip', requireAuth, require('./src/routes/transitSlipRoutes'));
app.use('/api/delivery', requireAuth, require('./src/routes/deliveryRoutes'));
app.use('/api/backup', requireAuth, require('./src/routes/autoBackupRoutes'));
app.use('/api/system/update', requireAuth, require('./src/routes/autoUpdateRoutes'));
require('./src/services/retentionCronService');
require('./src/services/vyaajCronService');

// TallyPrime Connector API (backend/Tally)
try {
  const tallyConnPath = fs.existsSync(path.join(__dirname, 'Tally'))
    ? path.join(__dirname, 'Tally')
    : path.join(__dirname, '..', 'TALLYConnections');
  if (fs.existsSync(tallyConnPath)) {
    const { tallyRoutes } = require(tallyConnPath);
    app.use('/api/tally', requireAuth, tallyRoutes);
    console.log('[System] TallyPrime Connector mounted at /api/tally');
  }
} catch (tallyMountErr) {
  console.warn('[System] Could not mount TallyPrime routes:', tallyMountErr.message);
}

// AdvPACK / PFA 9.1 Connector API (backend/AdvPack)
try {
  const advConnPath = fs.existsSync(path.join(__dirname, 'AdvPack'))
    ? path.join(__dirname, 'AdvPack')
    : path.join(__dirname, '..', 'Adv');
  if (fs.existsSync(advConnPath)) {
    const { advRoutes } = require(advConnPath);
    if (advRoutes) {
      app.use('/api/adv', requireAuth, advRoutes);
      console.log('[System] AdvPACK / PFA 9.1 Connector mounted at /api/adv');
    }
  }
} catch (advMountErr) {
  console.warn('[System] Could not mount Adv routes:', advMountErr.message);
}

// Busy Formatting Resources API (Formats, Templates, Thermal Slips & Challans)
try {
  const resourceRoutes = require('./src/routes/resourceRoutes');
  app.use('/api/resources', resourceRoutes);
  console.log('[System] Formatting Resources mounted at /api/resources');
} catch (resourceMountErr) {
  console.warn('[System] Could not mount Formatting Resources routes:', resourceMountErr.message);
}


// Serve Uploaded Files & Branding Assets
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Serve Build Output Installer Files (Protected: Local admin only, never exposed to demo or external passbook traffic)
const { verifyToken } = require('./src/utils/tokenManager');
app.use('/dist_installer', (req, res, next) => {
  const host = (req.headers.host || '').toLowerCase();
  if (host.includes('trycloudflare.com') || host.includes('.loca.lt') || host.startsWith('passbook.') || req.headers['cf-ray']) {
    return res.status(403).json({ error: 'Installer downloads are restricted to local management console.' });
  }
  const authHeader = req.headers.authorization || req.headers['x-access-token'];
  if (authHeader) {
    const token = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : String(authHeader).trim();
    const decoded = verifyToken(token);
    if (decoded && (decoded.role === 'DEMO' || decoded.isDemo || decoded.username === 'demo')) {
      return res.status(403).json({ error: 'Installer distribution files are disabled in Demo Mode.' });
    }
  }
  next();
}, express.static(path.join(__dirname, '..', 'dist_installer')));

// Serve Frontend Production Static Assets with maxAge caching (no-cache for index.html)
const frontendDistPath = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath, {
    maxAge: '1h',
    etag: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }
    }
  }));
}

// ==========================================
// SQLITE DATABASE PERFORMANCE & RESILIENCE
// ==========================================
async function initDatabaseResilience() {
  try {
    await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL;');
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout=10000;');
    await prisma.$queryRawUnsafe('PRAGMA synchronous=NORMAL;');
    await prisma.$queryRawUnsafe('PRAGMA cache_size=-64000;'); // 64 MB fast in-memory query cache
    await prisma.$queryRawUnsafe('PRAGMA mmap_size=268435456;'); // 256 MB memory-mapped I/O
    await prisma.$queryRawUnsafe('PRAGMA temp_store=MEMORY;'); // Temporary tables & sorts in RAM
    console.log('[Database Resilience] SQLite WAL Mode, 64MB Cache & 256MB MMAP configured.');
  } catch (err) {
    console.warn('[Database Resilience] PRAGMA notice:', err.message);
  }

  try {
    const dbPath = path.join(__dirname, 'prisma', 'dev.db');
    const backupDir = path.join(__dirname, 'data', 'backups');
    if (fs.existsSync(dbPath)) {
      if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
      const backupFile = path.join(backupDir, `dev_backup_${new Date().toISOString().slice(0, 10)}.db`);
      fs.copyFileSync(dbPath, backupFile);

      const files = fs.readdirSync(backupDir)
        .filter(f => f.startsWith('dev_backup_') && f.endsWith('.db'))
        .map(f => ({ path: path.join(backupDir, f), mtime: fs.statSync(path.join(backupDir, f)).mtime }))
        .sort((a, b) => b.mtime - a.mtime);

      if (files.length > 7) {
        files.slice(7).forEach(f => {
          try { fs.unlinkSync(f.path); } catch { }
        });
      }
    }
  } catch (err) {
    console.warn('[Database Resilience] Backup notice:', err.message);
  }
}

initDatabaseResilience();

// Health check & System Diagnostics
app.get(['/health', '/api/health'], (req, res) => {
  const mem = process.memoryUsage();
  res.json({
    status: 'ok',
    version: '1.3.1',
    uptimeSeconds: Math.floor(process.uptime()),
    memoryRssMb: Math.round(mem.rss / 1024 / 1024),
    memoryHeapMb: Math.round(mem.heapUsed / 1024 / 1024),
    whatsappStatus: whatsappService.getStatus().status,
    cloudflareTunnel: tunnelService.getStatus()
  });
});

app.get('/api/system/health-diagnostics', async (req, res) => {
  try {
    let dbStatus = 'OK';
    try {
      await prisma.$queryRawUnsafe('SELECT 1');
    } catch (e) {
      dbStatus = `ERROR: ${e.message}`;
    }

    const [vouchersCount, blankPartyVouchers] = await Promise.all([
      prisma.voucher.count().catch(() => 0),
      prisma.voucher.count({
        where: {
          OR: [{ partyName: '' }, { partyName: null }],
          accountCode: { notIn: ['1', null] }
        }
      }).catch(() => 0)
    ]);

    const mem = process.memoryUsage();
    let busyServerStatus = null;
    try {
      busyServerStatus = await busyWebRoutes.probeBusyServer(1200);
    } catch (_) { }

    res.json({
      system: 'BusySync ERP Engine',
      status: 'HEALTHY',
      version: '1.3.1',
      uptime: Math.floor(process.uptime()),
      database: {
        status: dbStatus,
        engine: 'SQLite (WAL Mode)',
        totalVouchers: vouchersCount,
        unresolvedPartyVouchers: blankPartyVouchers
      },
      voucherIntegrity: {
        status: blankPartyVouchers === 0 ? 'OPTIMAL' : 'REPAIRABLE',
        totalVouchers: vouchersCount,
        unresolvedParties: blankPartyVouchers
      },
      whatsapp: whatsappService.getStatus(),
      cloudflareTunnel: tunnelService.getStatus(),
      bdsWatcher: bdsWatcherService.getStatus(),
      communityBuilder: communityBuilderService.getStatus(),
      busyServer: busyServerStatus,
      memory: {
        rssMb: Math.round(mem.rss / 1024 / 1024),
        heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024)
      }
    });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', error: err.message });
  }
});

// Self-Repair & Deep Lock Cleanup & Voucher Integrity Healer Endpoint
app.post('/api/system/self-repair', requireAuth, async (req, res) => {
  try {
    console.log('[Self-Repair] Triggering on-demand deep clean & voucher integrity repair...');
    if (typeof whatsappService.cleanChromeLockFiles === 'function') {
      whatsappService.cleanChromeLockFiles();
    }
    await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => { });
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout=10000;').catch(() => { });

    // Auto-heal vouchers with missing party names
    let vouchersHealed = 0;
    try {
      const accounts = await prisma.account.findMany({ select: { masterCode: true, name: true } });
      const accMap = new Map(accounts.map(a => [a.masterCode, a.name]));

      const brokenVouchers = await prisma.voucher.findMany({
        where: {
          AND: [
            { OR: [{ partyName: '' }, { partyName: null }] },
            { OR: [{ accountCode: { not: '1' } }, { accountCode2: { not: '1' } }] }
          ]
        },
        take: 500,
        select: { id: true, accountCode: true, accountCode2: true, partyName: true }
      });

      for (const v of brokenVouchers) {
        let name = null;
        if (v.accountCode && accMap.has(v.accountCode) && v.accountCode !== '1') {
          name = accMap.get(v.accountCode);
        } else if (v.accountCode2 && accMap.has(v.accountCode2) && v.accountCode2 !== '1') {
          name = accMap.get(v.accountCode2);
        }

        if (name) {
          await prisma.voucher.update({
            where: { id: v.id },
            data: { partyName: name }
          }).catch(() => { });
          vouchersHealed++;
        }
      }
    } catch (healErr) {
      console.warn('[Self-Repair] Non-fatal voucher healing warning:', healErr.message);
    }

    res.json({
      success: true,
      vouchersHealed,
      message: `Self-repair executed successfully: Locks cleaned, SQLite WAL checkpointed, ${vouchersHealed} vouchers verified & healed.`
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Fallback route for React SPA client-side routing
app.use((req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/health') || req.path.startsWith('/dist_installer')) {
    return next();
  }
  const indexPath = path.join(frontendDistPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    return res.sendFile(indexPath);
  }
  next();
});

if (IS_SYNC) {
  // ==========================================
  // CRON JOB: Background Auto-Sync Engine
  // Runs every 1 minute to check if a sync is due
  // ==========================================
  cron.schedule('* * * * *', async () => {
    try {
      const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
      if (!settings || !settings.autoSyncEnabled || !settings.targetFolderPath || !settings.targetCompanyCode) {
        return;
      }

      if (SyncEngine.isCompanySyncing(settings.targetCompanyCode)) return; // Don't overlap with ongoing sync for this company

      const intervalMs = (settings.syncIntervalMinutes || 5) * 60 * 1000;
      const now = new Date();

      // Check if enough time has passed since last sync
      if (!settings.lastSyncTime || (now.getTime() - settings.lastSyncTime.getTime()) >= intervalMs) {
        if (SyncEngine.isCompanySyncing(settings.targetCompanyCode)) return;
        console.log(`CRON: Triggering background Auto-Sync for ${settings.targetCompanyCode}...`);

        try {
          const engine = new SyncEngine(settings.targetFolderPath);
          await engine.runSync(settings.targetCompanyCode, { mode: 'recent', days: 90 });

          await prisma.syncSettings.update({
            where: { id: 'default' },
            data: {
              lastSyncTime: new Date(),
              lastSyncStatus: 'SUCCESS'
            }
          });
          console.log('CRON: Auto-Sync completed successfully.');
        } catch (syncErr) {
          console.error('CRON: Auto-Sync failed:', syncErr.message);
          await prisma.syncSettings.update({
            where: { id: 'default' },
            data: { lastSyncStatus: `FAILED: ${syncErr.message}` }
          });
        }
      }
    } catch (err) {
      console.error('CRON: Error checking sync settings:', err.message);
    }
  });

  // ==========================================
  // CRON JOB: Process WhatsApp Message Queue
  // Runs every 1 minute
  // ==========================================
  cron.schedule('* * * * *', async () => {
    await whatsappService.processMessageQueue();
  });

  // ==========================================
  // CRON JOB: Process Daily Closing Business Summary
  // Evaluates every minute if dailyClosingTime is reached
  // ==========================================
  const dailyClosingService = require('./src/services/dailyClosingService');
  cron.schedule('* * * * *', async () => {
    await dailyClosingService.checkScheduledClosing().catch(e => console.error('DailyClosing cron error:', e));
  });

  // ==========================================
  // CRON JOB: Process Auto Stock Info Sender
  // Runs every hour (evaluates if due based on interval)
  // ==========================================
  const { generateItemLedgerPdf, calculateBalance } = require('./src/services/pdfService');

  // Helper: convert dataDuration to a date filter
  function getDateFilter(rule) {
    const { dataDuration, dateFrom, dateTo } = rule;

    if (dataDuration === 'CUSTOM') {
      const filter = {};
      if (dateFrom) filter.gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        filter.lte = end;
      }
      return Object.keys(filter).length ? filter : undefined;
    }

    if (!dataDuration || dataDuration === 'ALL') return undefined;
    const map = { '7D': 7, '30D': 30, '90D': 90, '6M': 180, '1Y': 365 };
    const days = map[dataDuration];
    if (!days) return undefined;
    const from = new Date();
    from.setDate(from.getDate() - days);
    return { gte: from };
  }

  cron.schedule('*/15 * * * *', async () => {
    console.log('CRON: Checking Auto Stock Info Sender rules...');
    if (whatsappService.getStatus().status !== 'CONNECTED') {
      console.log('CRON: WhatsApp not connected. Skipping Stock Alerts.');
      return;
    }

    try {
      const { executeStockAlertRule } = require('./src/services/stockAlertService');
      const rules = await prisma.stockAlertRule.findMany({
        where: { isActive: true },
        include: { items: true }
      });

      const now = new Date();

      for (const rule of rules) {
        let due = false;
        const sentToday = rule.lastSent &&
          new Date(rule.lastSent).toDateString() === now.toDateString();

        // Check scheduled delivery time if defined (e.g. "20:30")
        let scheduleReached = true;
        if (rule.scheduleTime) {
          const [schedH, schedM] = rule.scheduleTime.split(':').map(Number);
          const curH = now.getHours();
          const curM = now.getMinutes();
          scheduleReached = curH > schedH || (curH === schedH && curM >= schedM);
        }

        if (!rule.lastSent) {
          due = scheduleReached;
        } else if (rule.interval === 'DAILY') {
          due = !sentToday && scheduleReached;
        } else if (rule.interval === 'WEEKLY') {
          const diffMs = now.getTime() - rule.lastSent.getTime();
          const diffDays = diffMs / (1000 * 60 * 60 * 24);
          due = diffDays >= 7 && scheduleReached;
        }

        if (due) {
          console.log(`CRON: Triggering Stock Alert rule: ${rule.name} (Mode: ${rule.dispatchMode || 'CONSOLIDATED'}, Trigger: ${rule.triggerCondition || 'ALL'})`);
          try {
            const res = await executeStockAlertRule(rule, prisma, whatsappService);
            console.log(`CRON: Executed rule ${rule.name}. Items evaluated: ${res.totalItems}`);
          } catch (ruleErr) {
            console.error(`CRON: Error executing rule ${rule.name}:`, ruleErr.message);
          }
        }
      }
    } catch (err) {
      console.error('CRON: Stock Alert Error:', err);
    }
  });

  // ==========================================
  // CRON JOB: Process Auto Payment Reminders
  // Runs daily at 10:00 AM
  // ==========================================
  const { calculateOutstandingBalances } = require('./src/utils/outstandingHelper');
  const { generatePartyLedgerPdf } = require('./src/services/pdfService');
  const ledgerDashboardService = require('./src/services/ledgerDashboardService');
  const { runEscalationEngine } = require('./src/services/escalationService');

  cron.schedule('0 10 * * *', async () => {
    console.log('CRON: Checking Auto Payment Reminders...');

    // Run the new Automated Escalation Engine
    await runEscalationEngine().catch(e => console.error('Escalation Engine Error:', e));

    if (whatsappService.getStatus().status !== 'CONNECTED') {
      console.log('CRON: WhatsApp not connected. Skipping Payment Reminders.');
      return;
    }

    try {
      const rules = await prisma.paymentReminderRule.findMany({
        where: { isActive: true },
        include: { accounts: true }
      });
      if (rules.length === 0) return;

      const now = new Date();
      let mappedDayOfWeek = now.getDay();
      if (mappedDayOfWeek === 0) mappedDayOfWeek = 7;
      const dayOfMonth = now.getDate();

      const allFys = await prisma.financialYear.findMany({ orderBy: { folderName: 'asc' } });
      const allowedFyIds = allFys.map(f => f.id);
      const allPartiesMap = await calculateOutstandingBalances(prisma, null, allowedFyIds);
      const allDbAccounts = await prisma.account.findMany();

      for (const rule of rules) {
        let isDue = false;
        if (rule.frequency === 'DAILY') {
          isDue = true;
        } else if (rule.frequency === 'WEEKLY' && rule.dayOfWeek === mappedDayOfWeek) {
          isDue = true;
        } else if (rule.frequency === 'MONTHLY' && rule.dayOfMonth === dayOfMonth) {
          isDue = true;
        }

        if (isDue) {
          const groupExclusions = new Set(String(rule.excludedGroups || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
          const accountExclusions = new Set(String(rule.excludedAccounts || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
          const throttleMs = (Number(rule.throttleDays) || 7) * 24 * 60 * 60 * 1000;
          const nowMs = Date.now();

          let targetAccounts = [];

          if (rule.ruleMode === 'DYNAMIC_RECEIVABLES') {
            allDbAccounts.forEach(acc => {
              const outInfo = allPartiesMap[acc.masterCode] || allPartiesMap[acc.name] || {};
              const bal = outInfo.balance || Math.abs(acc.openingBal || 0);

              if (bal >= (rule.minDueAmount || 1) && acc.mobileNo) {
                const grpKey = String(acc.parentGrp || '').trim().toLowerCase();
                const accKey = String(acc.masterCode || '').trim().toLowerCase();

                if (grpKey && groupExclusions.has(grpKey)) return;
                if (accKey && accountExclusions.has(accKey)) return;

                if (acc.lastReminderSentAt) {
                  const lastSentTime = new Date(acc.lastReminderSentAt).getTime();
                  if (nowMs - lastSentTime < throttleMs) return;
                }

                targetAccounts.push({
                  accountCode: acc.masterCode,
                  partyName: acc.name,
                  mobileNo: acc.mobileNo,
                  balance: bal
                });
              }
            });
          } else {
            for (const acc of rule.accounts) {
              const outInfo = allPartiesMap[acc.accountCode] || allPartiesMap[acc.partyName] || {};
              const bal = outInfo.balance || 0;
              if (bal > 0.01 && acc.mobileNo) {
                targetAccounts.push({
                  accountCode: acc.accountCode,
                  partyName: acc.partyName,
                  mobileNo: acc.mobileNo,
                  balance: bal
                });
              }
            }
          }

          if (targetAccounts.length > 0) {
            const defaultTemplate = `Dear {{partyName}},\n\nThis is an automated gentle reminder that your account currently has an outstanding balance of *{{balance}}*.\n\nPlease arrange for the payment at your earliest convenience to clear your dues.\n\nThank you for your business!`;
            const templateToUse = rule.messageTemplate || defaultTemplate;

            for (const acc of targetAccounts) {
              const formattedBalance = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(acc.balance);
              const dueDateStr = new Date(nowMs + 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN');

              const message = templateToUse
                .replace(/{{partyName}}/g, acc.partyName)
                .replace(/{{balance}}/g, formattedBalance)
                .replace(/{{dueDate}}/g, dueDateStr);

              let tmpPath = null;
              if (rule.attachPdf) {
                try {
                  const ledgerResult = await dashboardRoutes.fetchPartyLedgerData({
                    accountCode: acc.accountCode,
                    partyName: acc.partyName,
                    mobileNo: acc.mobileNo
                  });
                  const { pdfBuffer } = await generatePartyLedgerPdf(
                    ledgerResult.partyName || acc.partyName,
                    ledgerResult.mobileNo || acc.mobileNo,
                    ledgerResult.address || '',
                    ledgerResult.ledger || [],
                    {
                      openingBalance: ledgerResult.openingBalance,
                      totalDebit: ledgerResult.totalDebit,
                      totalCredit: ledgerResult.totalCredit,
                      closingBalance: ledgerResult.closingBalance
                    },
                    ledgerResult.aadharNo || ''
                  );
                  if (pdfBuffer && pdfBuffer.length > 0) {
                    const tempDir = require('os').tmpdir();
                    tmpPath = require('path').join(tempDir, `Ledger_${Date.now()}.pdf`);
                    require('fs').writeFileSync(tmpPath, pdfBuffer);
                  }
                } catch (e) {
                  console.error('CRON: Error generating party ledger PDF for payment reminder:', e);
                }
              }

              // Enqueue into Anti-Ban Queue via queueOfflineMessage to handle persistent media copy
              await whatsappService.queueOfflineMessage({
                phone: acc.mobileNo,
                message: message,
                mediaUrl: tmpPath,
                customerName: acc.partyName,
                accountCode: acc.accountCode,
                type: 'PAYMENT_REMINDER'
              });

              // Clean up original tmp path if successfully copied
              if (tmpPath && require('fs').existsSync(tmpPath)) {
                try { require('fs').unlinkSync(tmpPath); } catch { }
              }
            }

            await prisma.paymentReminderRule.update({
              where: { id: rule.id },
              data: { lastSentAt: now }
            });

            console.log(`CRON: Queued ${targetAccounts.length} Auto Payment Reminders for rule ${rule.name} into Anti-Ban Queue.`);
          }
        }
      }

      // Trigger Anti-Ban Queue Worker
      whatsappService.processScheduledMessages().catch(err => console.error('CRON: Queue dispatch trigger error:', err));
    } catch (err) {
      console.error('CRON: Auto Payment Reminder Error:', err);
    }
  });


  // ==========================================
  // CRON JOB: Process Crop Scheduler
  // Runs every minute to evaluate precise Time of Day
  // ==========================================
  cron.schedule('* * * * *', async () => {
    try {
      const activeSchedules = await prisma.activeCropSchedule.findMany({
        where: { status: 'ACTIVE' },
        include: {
          cropTemplate: {
            include: { messages: true }
          }
        }
      });

      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const currentHour = now.getHours().toString().padStart(2, '0');
      const currentMinute = now.getMinutes().toString().padStart(2, '0');
      const currentTimeStr = `${currentHour}:${currentMinute}`;

      for (const schedule of activeSchedules) {
        const startDate = new Date(schedule.startDate);
        const startDay = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

        const diffTime = Math.abs(today - startDay);
        // Adjusted for shiftedDays (Pause/Shift feature)
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) - (schedule.shiftedDays || 0);

        const messagesForToday = schedule.cropTemplate.messages.filter(m => m.dayOffset === diffDays);

        for (const msg of messagesForToday) {
          const targetTime = msg.timeOfDay || '09:00';
          if (currentTimeStr >= targetTime) {
            const msgType = `CROP_${schedule.id}_MSG_${msg.id}`;
            const existing = await prisma.scheduledMessage.findFirst({ where: { messageType: msgType } });

            if (!existing) {
              let text = msg.messageTemplate;
              text = text.replace(/{{customerName}}/g, schedule.customerName || 'Customer');
              text = text.replace(/{{cropName}}/g, schedule.cropTemplate.name);
              text = text.replace(/{{currentDay}}/g, msg.dayOffset.toString());

              let town = '';
              let purchaseItemsStr = '';

              if (text.includes('{{town}}') || text.includes('{{purchaseItems}}')) {
                const account = await prisma.account.findFirst({ where: { mobileNo: schedule.mobileNo } });
                if (account && account.address) {
                  const parts = account.address.split(',');
                  town = parts[parts.length - 1].trim();
                }

                if (text.includes('{{purchaseItems}}')) {
                  const startDate = new Date(schedule.startDate);
                  const startDayOnly = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
                  const nextDay = new Date(startDayOnly);
                  nextDay.setDate(nextDay.getDate() + 1);

                  const vouchers = await prisma.voucher.findMany({
                    where: { mobileNo: schedule.mobileNo, date: { gte: startDayOnly, lt: nextDay } },
                    include: { items: true }
                  });

                  const allItemCodes = [...new Set(vouchers.flatMap(v => v.items.map(i => i.itemCode)))];
                  if (allItemCodes.length > 0) {
                    const dbItems = await prisma.item.findMany({ where: { itemCode: { in: allItemCodes } } });
                    const itemNameMap = {};
                    dbItems.forEach(i => itemNameMap[i.itemCode] = i.name);
                    purchaseItemsStr = allItemCodes.map(c => itemNameMap[c] || c).join(', ');
                  }
                }
              }

              text = text.replace(/{{town}}/g, town);
              text = text.replace(/{{purchaseItems}}/g, purchaseItemsStr);

              // Enqueue into ScheduledMessage
              await prisma.scheduledMessage.create({
                data: {
                  customerName: schedule.customerName,
                  mobileNo: schedule.mobileNo,
                  scheduledDate: new Date(),
                  message: text,
                  mediaUrl: msg.mediaUrl || null,
                  status: 'PENDING',
                  messageType: msgType
                }
              });
              console.log(`CRON: Queued Crop Message for ${schedule.mobileNo} (Day ${diffDays}, Time ${targetTime})`);
            }
          }
        }
      }
    } catch (err) {
      console.error('CRON: Crop Scheduler Error:', err);
    }
  });

  // ==========================================
  // CRON JOB: Process Auto Birthday & Anniversary Greetings
  // Runs daily at 9:30 AM
  // ==========================================
  cron.schedule('30 9 * * *', async () => {
    console.log('CRON: Checking today Birthday & Anniversary greetings...');
    if (whatsappService.getStatus().status !== 'CONNECTED') {
      console.log('CRON: WhatsApp not connected. Skipping Birthday & Anniversary wishes.');
      return;
    }

    try {
      const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      if (!setting || setting.autoOccasionWishesEnabled === false) {
        console.log('CRON: Automated occasion wishes are disabled.');
        return;
      }

      const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
      const shopName = syncSetting.shopName || 'SHUBHAM KRUSHI KENDRA';

      const now = new Date();
      const todayIstStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const [currYr, currMo, currDay] = todayIstStr.split('-').map(Number);
      const todayStart = new Date(`${todayIstStr}T00:00:00+05:30`);

      const accounts = await prisma.account.findMany({
        where: {
          OR: [
            { dob: { not: null } },
            { anniversary: { not: null } }
          ]
        }
      });

      const sentToday = await prisma.scheduledMessage.findMany({
        where: {
          messageType: { in: ['BIRTHDAY_WISH', 'ANNIVERSARY_WISH'] },
          scheduledDate: { gte: todayStart }
        },
        select: { accountCode: true, mobileNo: true, messageType: true }
      });

      const sentSet = new Set(sentToday.map(s => `${s.accountCode || s.mobileNo}_${s.messageType}`));
      let enqueuedCount = 0;

      for (const acc of accounts) {
        if (!acc.mobileNo || !acc.mobileNo.trim()) continue;
        let phone = acc.mobileNo.replace(/\D/g, '');
        if (phone.length === 10) phone = '91' + phone;

        // Check Birthday
        if (acc.dob) {
          const parts = acc.dob.trim().split(/[-/]/);
          let m = 0, d = 0;
          if (parts.length === 3) { m = Number(parts[1]); d = Number(parts[2]); }
          else if (parts.length === 2) { m = Number(parts[0]); d = Number(parts[1]); }

          if (m === currMo && d === currDay && !sentSet.has(`${acc.masterCode}_BIRTHDAY_WISH`) && !sentSet.has(`${phone}_BIRTHDAY_WISH`)) {
            const template = setting.birthdayTemplate || "🎉 *Happy Birthday, {{partyName}}!* 🎂\n\nOn behalf of *{{shopName}}*, we wish you a fantastic day filled with joy, prosperity, and great health! Thank you for being a valued customer.\n\nWarm Regards,\n*{{shopName}}*";
            const message = template
              .replace(/{{partyName}}/g, acc.name || 'Valued Customer')
              .replace(/{{shopName}}/g, shopName)
              .replace(/{{occasion}}/g, 'Birthday');

            await prisma.scheduledMessage.create({
              data: {
                accountCode: acc.masterCode,
                customerName: acc.name,
                mobileNo: phone,
                scheduledDate: new Date(),
                status: 'PENDING',
                messageType: 'BIRTHDAY_WISH',
                message
              }
            });
            enqueuedCount++;
            console.log(`CRON: Queued Birthday Wish for ${acc.name} (${phone})`);
          }
        }

        // Check Anniversary
        if (acc.anniversary) {
          const parts = acc.anniversary.trim().split(/[-/]/);
          let m = 0, d = 0;
          if (parts.length === 3) { m = Number(parts[1]); d = Number(parts[2]); }
          else if (parts.length === 2) { m = Number(parts[0]); d = Number(parts[1]); }

          if (m === currMo && d === currDay && !sentSet.has(`${acc.masterCode}_ANNIVERSARY_WISH`) && !sentSet.has(`${phone}_ANNIVERSARY_WISH`)) {
            const template = setting.anniversaryTemplate || "💍 *Happy Anniversary, {{partyName}}!* 🎊\n\nWishing you a wonderful anniversary and many more years of happiness and success together!\n\nWarm Regards,\n*{{shopName}}*";
            const message = template
              .replace(/{{partyName}}/g, acc.name || 'Valued Customer')
              .replace(/{{shopName}}/g, shopName)
              .replace(/{{occasion}}/g, 'Anniversary');

            await prisma.scheduledMessage.create({
              data: {
                accountCode: acc.masterCode,
                customerName: acc.name,
                mobileNo: phone,
                scheduledDate: new Date(),
                status: 'PENDING',
                messageType: 'ANNIVERSARY_WISH',
                message
              }
            });
            enqueuedCount++;
            console.log(`CRON: Queued Anniversary Wish for ${acc.name} (${phone})`);
          }
        }
      }

      if (enqueuedCount > 0) {
        whatsappService.processScheduledMessages().catch(err => console.error('CRON: Queue dispatch trigger error:', err));
      }
    } catch (err) {
      console.error('CRON: Occasion Greetings Error:', err);
    }
  });

  // ==========================================
  // CRON JOB: Automated Temp Upload Files Cleanup
  // Runs every 6 hours to clean up temp Busy PDFs older than 24h
  // ==========================================
  cron.schedule('0 */6 * * *', () => {
    try {
      const uploadsDir = path.join(__dirname, 'uploads');
      if (fs.existsSync(uploadsDir)) {
        const now = Date.now();
        const files = fs.readdirSync(uploadsDir);
        for (const file of files) {
          if (file.startsWith('busy_') && file.endsWith('.pdf')) {
            const filePath = path.join(uploadsDir, file);
            try {
              const stat = fs.statSync(filePath);
              if (now - stat.mtimeMs > 24 * 60 * 60 * 1000) {
                fs.unlinkSync(filePath);
              }
            } catch { }
          }
        }
      }
    } catch { }
  });
} // END if (IS_SYNC)

const errorHandler = require('./src/middleware/errorHandler');
app.use('/api', errorHandler);

// SPA Fallback: Serve index.html for all non-API client routes
if (fs.existsSync(frontendDistPath)) {
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    if (req.path.startsWith('/api') || req.path.startsWith('/busy-send') || req.path.startsWith('/uploads') || req.path.startsWith('/dist_installer')) {
      return next();
    }
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}

// ==========================================
// SERVER STARTUP & GRACEFUL SHUTDOWN
// ==========================================
const server = http.createServer(app);
const { Server } = require('socket.io');
const io = new Server(server, {
  cors: { origin: '*' }
});

global.io = io;

io.on('connection', (socket) => {
  console.log('[Socket.io] Client connected:', socket.id);
  socket.on('disconnect', () => console.log('[Socket.io] Client disconnected:', socket.id));
});

server.on('error', (err) => {
  console.error('[Server Error]:', err.message || err);
});

if (IS_API) {
  server.listen(PORT, async () => {
    console.log(`[BusySync Backend Server] Running on http://localhost:${PORT}`);
    try {
      if (process.env.AUTO_START_TUNNEL !== 'false') {
        tunnelService.startTunnel().catch(e => console.error('[Tunnel] Auto-start error:', e.message));
      }
    } catch { }
    try {
      bdsWatcherService.start().catch(e => console.error('[BDS Watcher] Auto-start error:', e.message));
    } catch { }
    try {
      if (advWatcherService) {
        advWatcherService.start();
      }
    } catch (advStartErr) {
      console.error('[Adv Watcher] Auto-start error:', advStartErr.message);
    }

    // Initial WAL checkpoint on startup
    try {
      await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(PASSIVE);');
    } catch (_) { }
  });

  // Periodic SQLite WAL Maintenance Checkpoint (every 4 hours: flushes WAL and truncates log to keep queries ultra-fast)
  cron.schedule('0 */4 * * *', async () => {
    try {
      await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(TRUNCATE);');
      console.log('[System] Periodic SQLite WAL checkpoint (TRUNCATE) completed.');
    } catch (walErr) {
      console.warn('[System] SQLite WAL checkpoint warning:', walErr.message);
    }
  });
}

const gracefulShutdown = async () => {
  console.log('\n[System] Graceful shutdown initiated. Closing services...');
  try {
    server.close();
  } catch { }
  try {
    await tunnelService.stopTunnel();
  } catch { }
  try {
    bdsWatcherService.stop();
  } catch { }
  try {
    if (advWatcherService) {
      advWatcherService.stop();
    }
  } catch { }
  try {
    await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(TRUNCATE);');
  } catch (_) { }
  if (whatsappService && typeof whatsappService.destroyExistingClient === 'function') {
    try {
      await whatsappService.destroyExistingClient();
    } catch { }
  }
  process.exit(0);
};

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

if (IS_WHATSAPP) { require('./scripts/boot-whatsapp.js'); }


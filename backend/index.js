require('dotenv').config();
const fs = require('fs');
const path = require('path');

// Guarantee essential environment variables and directory structure on client PCs
const prismaDbPath = path.join(__dirname, 'prisma', 'dev.db');
const rootDbPath = path.join(__dirname, 'dev.db');
const templateDbPath = path.join(__dirname, 'data', 'template.db');
const distDbPath = path.join(__dirname, 'prisma', 'dev_dist.db');
const cleanDistDbPath = path.join(__dirname, 'prisma', 'clean_dist.db');

// Ensure directory exists
if (!fs.existsSync(path.join(__dirname, 'prisma'))) {
  try { fs.mkdirSync(path.join(__dirname, 'prisma'), { recursive: true }); } catch (_) {}
}

// Self-heal dev.db on fresh installation if missing
if (!fs.existsSync(prismaDbPath) || fs.statSync(prismaDbPath).size === 0) {
  const candidate = [templateDbPath, distDbPath, cleanDistDbPath, rootDbPath].find(p => fs.existsSync(p) && fs.statSync(p).size > 0);
  if (candidate) {
    try {
      fs.copyFileSync(candidate, prismaDbPath);
      console.log(`[Database Resilience] Self-healed dev.db from ${candidate}`);
    } catch (copyErr) {
      console.warn('[Database Resilience] Warning copying db template:', copyErr.message);
    }
  }
}

// Guarantee absolute path for Prisma to avoid cwd inconsistencies
process.env.DATABASE_URL = `file:${prismaDbPath}`;

if (!process.env.PORT) {
  process.env.PORT = '3001';
}

// Ensure essential application folders exist to prevent ENOENT crashes
const requiredDirs = [
  path.join(__dirname, 'prisma'),
  path.join(__dirname, 'uploads'),
  path.join(__dirname, 'uploads', 'branding'),
  path.join(__dirname, 'data'),
  path.join(__dirname, 'data', 'baileys_auth'),
  path.join(__dirname, 'logs')
];
for (const dir of requiredDirs) {
  if (!fs.existsSync(dir)) {
    try { fs.mkdirSync(dir, { recursive: true }); } catch (_) { }
  }
}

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

const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const http = require('http');
const { getSharedPrisma } = require('./src/utils/prismaClient');
const prisma = getSharedPrisma();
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
const { unifiedSyncScheduler } = require('./src/services/unifiedSyncScheduler');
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

const { tunnelGuard, isTunnelOrExternalRequest } = require('./src/middleware/tunnelGuard');
const { sanitizeInput } = require('./src/middleware/sanitizeInput');
const { requireAuth } = require('./src/middleware/authMiddleware');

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

// Direct BDS Watcher Sync Status & Company Switch Endpoints
app.get('/api/sync/status', (req, res) => {
  const companyCode = req.query.companyCode || req.query.companyId || null;
  res.json(bdsWatcherService.getStatus(companyCode));
});
app.post('/api/sync/switch-company', async (req, res) => {
  try {
    const { companyCode, companyId, folderPath } = req.body || {};
    let code = companyCode;
    if (!code && companyId) {
      const { PrismaClient } = require('@prisma/client');
      const prisma = new PrismaClient();
      const comp = await prisma.company.findUnique({ where: { id: companyId }, select: { companyCode: true } });
      code = comp?.companyCode;
    }
    if (!code) return res.status(400).json({ error: 'companyCode is required' });
    const status = await bdsWatcherService.switchCompany(code, folderPath);
    res.json({ success: true, status });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
app.post('/api/sync/fast-sync', async (req, res) => {
  try {
    const { companyCode } = req.body || {};
    const result = await bdsWatcherService.triggerManual(companyCode);
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
app.post('/api/sync/trigger', async (req, res) => {
  try {
    const { companyCode } = req.body || {};
    const result = await bdsWatcherService.triggerManual(companyCode);
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Protected ERP Routes (Guarded by JWT Authentication)
app.use('/api/dashboards', requireAuth, dashboardRoutes);
app.use('/api/dashboards/payment-analytics', requireAuth, paymentAnalyticsRoutes);
app.use('/api/crm', crmRoutes); // crmRoutes allows /busy-send for Busy ERP and guards other endpoints with requireAuth
app.use('/api/crm/google-contacts', requireAuth, googleContactsRoutes);
app.use('/api/whatsapp/erp-autoshare', requireAuth, require('./src/routes/erpAutoShareRoutes'));
app.use('/api/loyalty', requireAuth, loyaltyRoutes);
app.use('/api/crop-scheduler', requireAuth, cropSchedulerRoutes);
app.use('/api/cfo', requireAuth, require('./src/routes/cfoDashboardRoutes'));
app.use('/api/adsense', requireAuth, require('./src/routes/adsenseRoutes'));
app.use('/api/discount-planner', requireAuth, require('./src/routes/discountPlannerRoutes'));
app.use('/api/gst', requireAuth, require('./src/routes/gstRoutes'));
app.use('/api/dashboards/gst', requireAuth, require('./src/routes/gstRoutes'));
app.use('/api/report-builder', requireAuth, require('./src/routes/reportBuilderRoutes'));
app.use('/api/sathi', requireAuth, require('./src/routes/sathiRoutes'));

app.use('/api/pos/cashier-shift', requireAuth, require('./src/routes/cashierShiftRoutes'));

app.use('/api/gst/e-invoice', requireAuth, require('./src/routes/gstEInvoiceRoutes'));
app.use('/api/sms-fallback', requireAuth, require('./src/routes/smsFallbackRoutes'));
app.use('/api/outward-sync', requireAuth, require('./src/routes/outwardSyncRoutes'));
app.use('/api/credit-score', requireAuth, require('./src/routes/creditScoreRoutes'));
app.use('/api/retention', requireAuth, require('./src/routes/retentionRoutes'));
app.use('/api/interest', requireAuth, require('./src/routes/interestRoutes'));
app.use('/api/busy-web', busyWebRoutes);
app.use('/api/transit-slip', requireAuth, require('./src/routes/transitSlipRoutes'));
app.use('/api/delivery', requireAuth, require('./src/routes/deliveryRoutes'));
app.use('/api/backup', (req, res, next) => (isTunnelOrExternalRequest(req) ? requireAuth(req, res, next) : next()), require('./src/routes/autoBackupRoutes'));
app.use('/api/system/update', requireAuth, require('./src/routes/autoUpdateRoutes'));
app.use('/api/manufacturing', require('./src/routes/manufacturingRoutes'));
app.use('/api/v1/organizations', require('./src/routes/organizationRoutes'));
app.use('/api/v1/company-master', require('./src/routes/companyMasterRoutes'));
if (process.env.BUSYSYNC_ENABLE_CRONS === 'true') {
  require('./src/services/retentionCronService');
  require('./src/services/vyaajCronService');
  require('./src/services/monthlyLedgerCronService');
}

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

// Vyapar Accounting Connector API (backend/Vyapar)
try {
  const vyaparConnPath = path.join(__dirname, 'Vyapar');
  if (fs.existsSync(vyaparConnPath)) {
    const { vyaparRoutes } = require(vyaparConnPath);
    if (vyaparRoutes) {
      app.use('/api/vyapar', requireAuth, vyaparRoutes);
      console.log('[System] Vyapar Accounting Connector mounted at /api/vyapar');
    }
  }
} catch (vyaparMountErr) {
  console.warn('[System] Could not mount Vyapar routes:', vyaparMountErr.message);
}

// Marg ERP 9+ Connector API (backend/Marg)
try {
  const margConnPath = path.join(__dirname, 'Marg');
  if (fs.existsSync(margConnPath)) {
    const { margRoutes } = require(margConnPath);
    if (margRoutes) {
      app.use('/api/marg', requireAuth, margRoutes);
      console.log('[System] Marg ERP 9+ Connector mounted at /api/marg');
    }
  }
} catch (margMountErr) {
  console.warn('[System] Could not mount Marg routes:', margMountErr.message);
}

// myBillBook (FloBiz) Connector API (backend/MyBillBook)
try {
  const mbbConnPath = path.join(__dirname, 'MyBillBook');
  if (fs.existsSync(mbbConnPath)) {
    const { myBillBookRoutes } = require(mbbConnPath);
    if (myBillBookRoutes) {
      app.use('/api/mybillbook', requireAuth, myBillBookRoutes);
      console.log('[System] myBillBook Connector mounted at /api/mybillbook');
    }
  }
} catch (mbbMountErr) {
  console.warn('[System] Could not mount myBillBook routes:', mbbMountErr.message);
}

// Universal ERP / Excel / Webhook Connector API (backend/UniversalSync)
try {
  const univConnPath = path.join(__dirname, 'UniversalSync');
  if (fs.existsSync(univConnPath)) {
    const { universalRoutes } = require(univConnPath);
    if (universalRoutes) {
      app.use('/api/universal-sync', universalRoutes);
      console.log('[System] Universal Sync Connector mounted at /api/universal-sync');
    }
  }
} catch (univMountErr) {
  console.warn('[System] Could not mount Universal Sync routes:', univMountErr.message);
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

// Direct Download Endpoint for BusySync Design System Package
app.get('/api/download/design-system', (req, res) => {
  const zipPath = path.join(__dirname, '..', 'busysync-design-system.zip');
  if (fs.existsSync(zipPath)) {
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="busysync-design-system.zip"');
    return res.sendFile(zipPath);
  }
  const fallbackUploadPath = path.join(__dirname, 'uploads', 'busysync-design-system.zip');
  if (fs.existsSync(fallbackUploadPath)) {
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="busysync-design-system.zip"');
    return res.sendFile(fallbackUploadPath);
  }
  return res.status(404).json({ error: 'Design system package not found' });
});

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

// Serve Frontend Production Static Assets with maxAge caching (no-cache for index.html, immutable for hashed assets)
const frontendDistPath = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath, {
    maxAge: '1h',
    etag: true,
    setHeaders: (res, filePath) => {
      const fileBase = path.basename(filePath);
      if (fileBase === 'index.html' || fileBase === 'sw.js' || fileBase === 'registerSW.js' || fileBase === 'manifest.webmanifest') {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      } else if (filePath.includes(path.sep + 'assets' + path.sep) || filePath.includes('/assets/')) {
        // Hashed assets generated by Vite are immutable and can be cached aggressively
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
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
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout=15000;');
    await prisma.$queryRawUnsafe('PRAGMA synchronous=NORMAL;');
    await prisma.$queryRawUnsafe('PRAGMA cache_size=-128000;'); // 128 MB ultra-fast in-memory query cache
    await prisma.$queryRawUnsafe('PRAGMA mmap_size=1073741824;'); // 1 GB memory-mapped zero-copy I/O
    await prisma.$queryRawUnsafe('PRAGMA temp_store=MEMORY;'); // Temporary tables & sorts executed in RAM
    await prisma.$queryRawUnsafe('PRAGMA threads=4;'); // Multi-threaded query planner
    await prisma.$queryRawUnsafe('PRAGMA optimize;'); // Cost-based query plan optimizer
    console.log('[Database Resilience] SQLite Ultra-Performance: WAL Mode, 128MB Cache, 1GB MMAP & 4 Worker Threads configured.');

    // Automatic self-healing: Ensure essential tables and columns exist on any machine
    const coreTables = [
      `CREATE TABLE IF NOT EXISTS "Organization" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "pan" TEXT,
        "phone" TEXT,
        "address" TEXT,
        "isActive" BOOLEAN NOT NULL DEFAULT 1,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "CompanyOrg" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyId" TEXT NOT NULL,
        "organizationId" TEXT NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "CompanyOrg_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS "Branch" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "address" TEXT,
        "phone" TEXT,
        "isActive" BOOLEAN NOT NULL DEFAULT 1,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "ExciseLicense" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyId" TEXT NOT NULL,
        "licenseNumber" TEXT NOT NULL,
        "category" TEXT NOT NULL,
        "premises" TEXT,
        "validFrom" DATETIME NOT NULL,
        "validTo" DATETIME NOT NULL,
        "isActive" BOOLEAN NOT NULL DEFAULT 1,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "Godown" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyId" TEXT NOT NULL,
        "branchId" TEXT,
        "licenseId" TEXT,
        "name" TEXT NOT NULL,
        "location" TEXT,
        "isActive" BOOLEAN NOT NULL DEFAULT 1,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "CompanyUser" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "companyId" TEXT NOT NULL,
        "role" TEXT NOT NULL DEFAULT 'ACCOUNTANT',
        "permissions" TEXT NOT NULL DEFAULT '{}',
        "branchId" TEXT,
        "isActive" BOOLEAN NOT NULL DEFAULT 1,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "ConsolidationGroup" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "organizationId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "companyIds" TEXT NOT NULL,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "ConsolidationGroup_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
      )`,
      `CREATE TABLE IF NOT EXISTS "ErpAuditLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyId" TEXT,
        "userId" TEXT NOT NULL,
        "action" TEXT NOT NULL,
        "entityType" TEXT,
        "entityId" TEXT,
        "prevData" TEXT,
        "newData" TEXT,
        "reason" TEXT,
        "ipAddress" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "StoreSetting" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyCode" TEXT NOT NULL DEFAULT '',
        "storeName" TEXT NOT NULL DEFAULT 'BusySync Digital Store',
        "tagline" TEXT DEFAULT 'Fresh Stock & Fast Delivery via WhatsApp',
        "phone" TEXT DEFAULT '',
        "alternatePhone" TEXT DEFAULT '',
        "address" TEXT DEFAULT '',
        "city" TEXT DEFAULT '',
        "pincode" TEXT DEFAULT '',
        "upiId" TEXT DEFAULT '',
        "upiName" TEXT DEFAULT '',
        "minOrderAmount" REAL NOT NULL DEFAULT 100,
        "deliveryFee" REAL NOT NULL DEFAULT 30,
        "freeDeliveryAbove" REAL NOT NULL DEFAULT 500,
        "isOpen" BOOLEAN NOT NULL DEFAULT 1,
        "bannerText" TEXT DEFAULT '⚡ Fast Express Delivery & 1-Click WhatsApp Ordering!',
        "deliveryAreas" TEXT,
        "allowWhatsAppCheckout" BOOLEAN NOT NULL DEFAULT 1,
        "allowDirectWebCheckout" BOOLEAN NOT NULL DEFAULT 1,
        "autoCreateBusySalesOrder" BOOLEAN NOT NULL DEFAULT 0,
        "autoAlertStoreOwnerWhatsApp" BOOLEAN NOT NULL DEFAULT 1,
        "passbookDisplay" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "StoreOrder" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "orderId" TEXT NOT NULL UNIQUE,
        "companyCode" TEXT NOT NULL DEFAULT '',
        "source" TEXT NOT NULL DEFAULT 'WEB_CATALOG',
        "orderType" TEXT NOT NULL DEFAULT 'DELIVERY',
        "pickupOtp" TEXT,
        "utrNumber" TEXT,
        "status" TEXT NOT NULL DEFAULT 'PENDING',
        "customerName" TEXT NOT NULL,
        "customerPhone" TEXT NOT NULL,
        "customerVillage" TEXT,
        "customerAddress" TEXT,
        "customerInstructions" TEXT,
        "items" TEXT NOT NULL,
        "subtotal" REAL NOT NULL DEFAULT 0,
        "deliveryFee" REAL NOT NULL DEFAULT 0,
        "totalAmount" REAL NOT NULL DEFAULT 0,
        "busySynced" BOOLEAN NOT NULL DEFAULT 0,
        "busyVchNo" TEXT,
        "busySyncedAt" DATETIME,
        "statusHistory" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "BalanceConfirmation" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyCode" TEXT NOT NULL,
        "accountCode" TEXT NOT NULL,
        "partyName" TEXT NOT NULL,
        "mobileNo" TEXT,
        "financialYear" TEXT NOT NULL,
        "closingBalance" REAL NOT NULL,
        "balanceType" TEXT NOT NULL,
        "asOfDate" DATETIME NOT NULL,
        "status" TEXT NOT NULL DEFAULT 'PENDING',
        "signatoryName" TEXT,
        "signatoryDesignation" TEXT,
        "signatoryPhone" TEXT,
        "signatureDataUrl" TEXT,
        "remarks" TEXT,
        "discrepancyNote" TEXT,
        "clientIp" TEXT,
        "userAgent" TEXT,
        "confirmedAt" DATETIME,
        "auditConfirmed" BOOLEAN NOT NULL DEFAULT 0,
        "auditConfirmedBy" TEXT,
        "auditConfirmedAt" DATETIME,
        "pdfGenerated" BOOLEAN NOT NULL DEFAULT 0,
        "pdfRelativePath" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "PaymentSubmission" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyCode" TEXT NOT NULL,
        "accountCode" TEXT NOT NULL,
        "partyName" TEXT NOT NULL,
        "mobileNo" TEXT,
        "amount" REAL NOT NULL,
        "paymentMode" TEXT NOT NULL DEFAULT 'UPI',
        "utrNumber" TEXT NOT NULL,
        "screenshotUrl" TEXT,
        "notes" TEXT,
        "status" TEXT NOT NULL DEFAULT 'PENDING',
        "verifiedBy" TEXT,
        "verifiedAt" DATETIME,
        "busyVchCode" TEXT,
        "clientIp" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "LocalDelivery" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "orderId" TEXT NOT NULL UNIQUE,
        "vchCode" TEXT,
        "companyCode" TEXT NOT NULL,
        "customerName" TEXT NOT NULL,
        "customerPhone" TEXT NOT NULL,
        "deliveryAddress" TEXT NOT NULL,
        "itemsSummary" TEXT NOT NULL,
        "totalAmount" REAL NOT NULL,
        "codAmount" REAL NOT NULL DEFAULT 0,
        "deliveryStatus" TEXT NOT NULL DEFAULT 'DISPATCHED',
        "pickupOtp" TEXT,
        "deliveryOtp" TEXT,
        "riderName" TEXT,
        "riderPhone" TEXT,
        "dispatchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "deliveredAt" DATETIME,
        "proofPhotoUrl" TEXT,
        "customerSignature" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS "VoucherAuditLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "companyCode" TEXT NOT NULL,
        "vchCode" TEXT NOT NULL,
        "action" TEXT NOT NULL,
        "actorUser" TEXT,
        "actorRole" TEXT DEFAULT 'ADMIN',
        "changeSummary" TEXT,
        "diffPayload" TEXT,
        "reason" TEXT,
        "clientIp" TEXT,
        "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`
    ];
    for (const sql of coreTables) {
      try { await prisma.$executeRawUnsafe(sql); } catch (_) {}
    }

    // Dynamic Column Self-Healing (ensure newly added schema fields exist)
    const columnPatches = [
      "ALTER TABLE 'SyncSettings' ADD COLUMN 'reportHeaderConfig' TEXT DEFAULT '{}'",
      "ALTER TABLE 'SyncSettings' ADD COLUMN 'industryLicenses' TEXT DEFAULT '{}'",
      "ALTER TABLE 'SyncSettings' ADD COLUMN 'activeIndustryCode' TEXT DEFAULT 'AGRI'",
      "ALTER TABLE 'SyncSettings' ADD COLUMN 'hideNumbers' INTEGER DEFAULT 0",
      "ALTER TABLE 'SyncSettings' ADD COLUMN 'hideSaleNumbers' INTEGER DEFAULT 0",
      "ALTER TABLE 'SyncSettings' ADD COLUMN 'smartBroadcastEnabled' INTEGER DEFAULT 1",
      "ALTER TABLE 'Company' ADD COLUMN 'industryType' TEXT DEFAULT 'AGRI'",
      "ALTER TABLE 'Company' ADD COLUMN 'industryLicenses' TEXT DEFAULT '{}'",
      "ALTER TABLE 'Company' ADD COLUMN 'itemMfgSourceMapping' TEXT",
      "ALTER TABLE 'Company' ADD COLUMN 'itemCategorySourceMapping' TEXT",
      "ALTER TABLE 'StoreSetting' ADD COLUMN 'passbookDisplay' TEXT"
    ];
    for (const patch of columnPatches) {
      try { await prisma.$executeRawUnsafe(patch); } catch (_) {}
    }

    // Ensure high-performance composite indexes for instant searches & analytics
    const perfIndexes = [
      'CREATE INDEX IF NOT EXISTS idx_voucher_fy_date ON Voucher(financialYearId, date);',
      'CREATE INDEX IF NOT EXISTS idx_voucher_type_date ON Voucher(type, date);',
      'CREATE INDEX IF NOT EXISTS idx_voucher_partyName ON Voucher(partyName);',
      'CREATE INDEX IF NOT EXISTS idx_voucher_mobileNo ON Voucher(mobileNo);',
      'CREATE INDEX IF NOT EXISTS idx_voucher_vchNo ON Voucher(vchNo);',
      'CREATE INDEX IF NOT EXISTS idx_voucher_acc_date ON Voucher(accountCode, date);',
      'CREATE INDEX IF NOT EXISTS idx_voucher_acc2_date ON Voucher(accountCode2, date);',
      'CREATE INDEX IF NOT EXISTS idx_account_company_name ON Account(companyId, name);',
      'CREATE INDEX IF NOT EXISTS idx_account_mobileNo ON Account(mobileNo);',
      'CREATE INDEX IF NOT EXISTS idx_account_parentGrp ON Account(parentGrp);',
      'CREATE INDEX IF NOT EXISTS idx_item_company_name ON Item(companyId, name);',
      'CREATE INDEX IF NOT EXISTS idx_item_parentGrp ON Item(parentGrp);',
      'CREATE INDEX IF NOT EXISTS idx_item_hsnCode ON Item(hsnCode);',
      'CREATE INDEX IF NOT EXISTS idx_vitem_voucherId ON VoucherItem(voucherId);',
      'CREATE INDEX IF NOT EXISTS idx_vitem_itemCode ON VoucherItem(itemCode);',
      'CREATE INDEX IF NOT EXISTS idx_vitem_fy_item ON VoucherItem(financialYearId, itemCode);',
      'CREATE INDEX IF NOT EXISTS idx_batch_item_exp ON Batch(itemCode, expiryDate);',
      'CREATE INDEX IF NOT EXISTS idx_batch_fy_item ON Batch(financialYearId, itemCode);',
      'CREATE INDEX IF NOT EXISTS idx_voucher_fy_type_date ON Voucher(financialYearId, type, date);',
      'CREATE INDEX IF NOT EXISTS idx_account_masterCode ON Account(masterCode);',
      'CREATE INDEX IF NOT EXISTS idx_item_itemCode ON Item(itemCode);',
      'CREATE INDEX IF NOT EXISTS idx_cashiershift_comp_status ON CashierRegisterSession(companyCode, status);',
      'CREATE INDEX IF NOT EXISTS idx_outwardsync_status ON OutwardSyncQueue(status, createdAt);'
    ];
    for (const idxSql of perfIndexes) {
      try { await prisma.$queryRawUnsafe(idxSql); } catch (_) { }
    }
  } catch (err) {
    console.warn('[Database Resilience] PRAGMA notice:', err.message);
  }

  try {
    const dbPath = path.join(__dirname, 'prisma', 'dev.db');
    const backupDir = path.join(__dirname, 'data', 'backups');
    if (fs.existsSync(dbPath)) {
      if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
      const backupFile = path.join(backupDir, `dev_backup_${new Date().toISOString().slice(0, 10)}.db`);

      // Fast path: Only backup once per day, non-blocking to prevent server startup delay
      if (!fs.existsSync(backupFile)) {
        fs.copyFile(dbPath, backupFile, (err) => {
          if (err) console.warn('[Database Resilience] Daily backup notice:', err.message);
        });
      }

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

// Automated temporary uploads maintenance (prunes voucher PDFs/temp files older than 48 hours)
function pruneStaleUploads() {
  try {
    const uploadsDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadsDir)) return;
    const now = Date.now();
    const maxAgeMs = 48 * 60 * 60 * 1000;
    const entries = fs.readdirSync(uploadsDir);
    for (const file of entries) {
      if (file.startsWith('voucher_') || file.startsWith('busy_upload_') || file.startsWith('busy_up_') || file.startsWith('invoice_img_')) {
        const fullPath = path.join(uploadsDir, file);
        try {
          const stat = fs.statSync(fullPath);
          if (stat.isFile() && (now - stat.mtimeMs > maxAgeMs)) {
            fs.unlinkSync(fullPath);
          }
        } catch (_) {}
      }
    }
  } catch (err) {
    console.warn('[Maintenance] Uploads pruning notice:', err.message);
  }
}

pruneStaleUploads();
setInterval(pruneStaleUploads, 24 * 60 * 60 * 1000);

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

// 1-Click Sanitized Support Diagnostics Bundle
app.get('/api/system/support-bundle', requireAuth, async (req, res) => {
  try {
    const sanitizeLine = (line) => String(line || '')
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
      .replace(/token=[A-Za-z0-9\-._~+/]+=*/gi, 'token=[REDACTED]')
      .replace(/ILoveMyINDIA/gi, '[REDACTED]');

    const readTail = (filePath, maxLines = 60) => {
      try {
        if (!fs.existsSync(filePath)) return [];
        const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(Boolean);
        return lines.slice(-maxLines).map(sanitizeLine);
      } catch {
        return [];
      }
    };

    const [companies, financialYears, accounts, items, vouchers] = await Promise.all([
      prisma.company.count().catch(() => 0),
      prisma.financialYear.count().catch(() => 0),
      prisma.account.count().catch(() => 0),
      prisma.item.count().catch(() => 0),
      prisma.voucher.count().catch(() => 0)
    ]);

    let licenseSummary = null;
    try {
      const licenseService = require('./src/services/licenseService');
      const st = await licenseService.getLicenseStatus();
      licenseSummary = { status: st?.status, plan: st?.plan, daysRemaining: st?.daysRemaining };
    } catch {}

    const bundle = {
      generatedAt: new Date().toISOString(),
      platform: process.platform,
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      memory: process.memoryUsage(),
      license: licenseSummary,
      database: { companies, financialYears, accounts, items, vouchers },
      recentLogs: {
        backend: readTail(path.join(__dirname, 'logs/backend.log')),
        backendErr: readTail(path.join(__dirname, 'logs/backend_err.log'))
      }
    };

    res.setHeader('Content-Disposition', 'attachment; filename="busysync-support-bundle.json"');
    res.json(bundle);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

let preflightCache = { timestamp: 0, data: null };
async function runPreflightChecks(forceRefresh = false) {
  if (!forceRefresh && preflightCache.data && Date.now() - preflightCache.timestamp < 15000) {
    return preflightCache.data;
  }

  let dbOk = true;
  let dbMessage = 'SQLite WAL Ready';
  try {
    await prisma.$queryRawUnsafe('SELECT 1');
  } catch (e) {
    dbOk = false;
    dbMessage = e.message;
  }

  const aceOledb = { ok: false, versions: [], status: 'CHECKING', message: '', downloadUrl: 'https://www.microsoft.com/en-us/download/details.aspx?id=54920' };
  const port3001Firewall = { ok: true, ruleFound: false, portListening: true, status: 'OK', message: 'Port 3001 active on localhost/LAN' };

  if (process.platform === 'win32') {
    const { execSync } = require('child_process');
    const regChecks = [
      { ver: '16.0', key: 'HKLM\\SOFTWARE\\Classes\\Microsoft.ACE.OLEDB.16.0' },
      { ver: '12.0', key: 'HKLM\\SOFTWARE\\Classes\\Microsoft.ACE.OLEDB.12.0' },
      { ver: '16.0 (32-bit)', key: 'HKLM\\SOFTWARE\\WOW6432Node\\Classes\\Microsoft.ACE.OLEDB.16.0' },
      { ver: '12.0 (32-bit)', key: 'HKLM\\SOFTWARE\\WOW6432Node\\Classes\\Microsoft.ACE.OLEDB.12.0' }
    ];
    const foundVers = [];
    for (const chk of regChecks) {
      try {
        execSync(`reg query "${chk.key}"`, { stdio: 'ignore', timeout: 1500 });
        foundVers.push(chk.ver);
      } catch (_) {}
    }
    if (foundVers.length > 0) {
      aceOledb.ok = true;
      aceOledb.versions = foundVers;
      aceOledb.status = 'OK';
      aceOledb.message = `Microsoft ACE OLEDB installed (${foundVers[0]})`;
    } else {
      aceOledb.ok = false;
      aceOledb.status = 'MISSING';
      aceOledb.message = 'Microsoft Access Database Engine (ACE OLEDB) not detected. Required only for Busy .bds sync.';
    }

    try {
      const fwOut = execSync('netsh advfirewall firewall show rule name=all | findstr /I "3001 BusySync"', { timeout: 2000, encoding: 'utf8' });
      if (fwOut && (fwOut.includes('3001') || fwOut.toLowerCase().includes('busysync'))) {
        port3001Firewall.ruleFound = true;
        port3001Firewall.status = 'OK';
        port3001Firewall.message = 'Port 3001 Firewall rule active for LAN & Passbook access';
      }
    } catch (_) {
      port3001Firewall.ruleFound = false;
      port3001Firewall.status = 'LOCAL_ONLY';
      port3001Firewall.message = 'Port 3001 running locally (add Windows Firewall exception for LAN phones/PCs)';
    }
  } else {
    aceOledb.ok = true;
    aceOledb.status = 'N/A';
    aceOledb.message = 'Non-Windows host';
  }

  const os = require('os');
  const nets = os.networkInterfaces();
  const lanIps = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) lanIps.push(net.address);
    }
  }

  const payload = {
    success: true,
    checkedAt: new Date().toISOString(),
    database: { ok: dbOk, status: dbOk ? 'OK' : 'ERROR', message: dbMessage },
    aceOledb,
    port3001Firewall: { ...port3001Firewall, lanIps },
    whatsapp: whatsappService.getStatus(),
    platform: process.platform
  };
  preflightCache = { timestamp: Date.now(), data: payload };
  return payload;
}

let onboardingTableReady = false;
async function ensureOnboardingTable() {
  if (onboardingTableReady) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS app_onboarding_state (
      id TEXT PRIMARY KEY DEFAULT 'default',
      wizard_completed INTEGER DEFAULT 0,
      banner_dismissed INTEGER DEFAULT 0,
      completed_at TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
  onboardingTableReady = true;
}

async function withSqliteRetry(fn, retries = 4) {
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      if ((msg.includes('database is locked') || msg.includes('sqlite_busy')) && i < retries) {
        await new Promise(r => setTimeout(r, 150 * (i + 1)));
        continue;
      }
      throw err;
    }
  }
}

app.get('/api/system/preflight-check', async (req, res) => {
  try {
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await runPreflightChecks(force);
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/system/onboarding', async (req, res) => {
  try {
    await ensureOnboardingTable();
    const rows = await prisma.$queryRawUnsafe(`SELECT * FROM app_onboarding_state WHERE id = 'default' LIMIT 1`);
    const row = Array.isArray(rows) && rows[0] ? rows[0] : null;

    const [companies, accountsCount, itemsCount, vouchersCount, adminUser] = await Promise.all([
      prisma.company.findMany({ orderBy: { createdAt: 'desc' }, select: { id: true, companyCode: true, name: true, gstin: true, address: true, industryType: true } }).catch(() => []),
      prisma.account.count().catch(() => 0),
      prisma.item.count().catch(() => 0),
      prisma.voucher.count().catch(() => 0),
      prisma.user.findUnique({ where: { username: 'admin' }, select: { password: true } }).catch(() => null)
    ]);

    const { getDefaultAdminPassword } = require('./src/config/appConfig');
    const { verifyPassword } = require('./src/utils/tokenManager');
    let adminPasswordChanged = true;
    if (adminUser?.password) {
      const defPwd = getDefaultAdminPassword() || 'admin123';
      try {
        const resPwd = verifyPassword(defPwd, adminUser.password);
        if (resPwd && resPwd.valid) adminPasswordChanged = false;
      } catch (_) {}
    }

    let backupConfigured = false;
    try {
      const autoBackupService = require('./src/services/autoBackupService');
      const cfg = autoBackupService.getConfig?.() || {};
      const listRes = await autoBackupService.listBackups?.().catch(() => null);
      backupConfigured = Boolean(cfg.enabled || cfg.customDir || cfg.targetDir || (listRes?.backups?.length > 0));
    } catch (_) {}

    const waStatus = whatsappService.getStatus?.() || {};
    const erpLinked = companies.length > 0;
    const firstSyncDone = vouchersCount > 0 || accountsCount > 0;
    const whatsappConnected = waStatus.status === 'CONNECTED';

    let cashInHand = 0;
    const activeCompany = companies[0] || null;
    if (activeCompany) {
      try {
        const { calculateCashAndBankBalances } = require('./src/utils/cashHelper');
        const cb = await calculateCashAndBankBalances(prisma, activeCompany.id);
        cashInHand = cb?.closingCash || 0;
      } catch (_) {}
    }

    res.json({
      success: true,
      wizardCompleted: Boolean(row?.wizard_completed),
      bannerDismissed: Boolean(row?.banner_dismissed),
      completedAt: row?.completed_at || null,
      companiesCount: companies.length,
      accountsCount,
      itemsCount,
      vouchersCount,
      checklist: {
        erpLinked,
        firstSyncDone,
        whatsappConnected,
        backupConfigured,
        adminPasswordChanged
      },
      activeCompanySummary: activeCompany ? {
        ...activeCompany,
        cashInHand,
        accountsCount,
        itemsCount,
        vouchersCount
      } : null
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/system/onboarding', async (req, res) => {
  try {
    await withSqliteRetry(() => ensureOnboardingTable());
    const existingRows = await prisma.$queryRawUnsafe(`SELECT * FROM app_onboarding_state WHERE id = 'default' LIMIT 1`);
    const existing = Array.isArray(existingRows) && existingRows[0] ? existingRows[0] : {};

    const wizardCompleted = req.body?.wizardCompleted !== undefined ? (req.body.wizardCompleted ? 1 : 0) : Number(existing.wizard_completed || 0);
    const bannerDismissed = req.body?.bannerDismissed !== undefined ? (req.body.bannerDismissed ? 1 : 0) : Number(existing.banner_dismissed || 0);
    const completedAt = wizardCompleted ? (existing.completed_at || new Date().toISOString()) : '';

    await withSqliteRetry(() => prisma.$executeRawUnsafe(
      `INSERT INTO app_onboarding_state (id, wizard_completed, banner_dismissed, completed_at, updated_at)
       VALUES ('default', ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         wizard_completed = excluded.wizard_completed,
         banner_dismissed = excluded.banner_dismissed,
         completed_at = excluded.completed_at,
         updated_at = datetime('now')`,
      wizardCompleted,
      bannerDismissed,
      completedAt
    ));

    res.json({
      success: true,
      wizardCompleted: Boolean(wizardCompleted),
      bannerDismissed: Boolean(bannerDismissed),
      completedAt: completedAt || null
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

async function buildAdvSystemHealthTelemetry({ companyId = '', companyCode = '' }) {
  const advStatus = advWatcherService && typeof advWatcherService.getStatus === 'function'
    ? advWatcherService.getStatus()
    : null;

  let folderPath = advStatus?.folderPath || '';
  if (!folderPath) {
    try {
      const cfgPath = path.join(__dirname, 'data', 'software_directories.json');
      if (fs.existsSync(cfgPath)) {
        const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        if (cfg.adv?.path) folderPath = cfg.adv.path;
      }
    } catch (_) {}
  }
  if (!folderPath && fs.existsSync('C:\\pfa91')) folderPath = 'C:\\pfa91';

  const rawComp = String(companyCode || '').replace(/\D/g, '').slice(-3) || '001';
  const PfaDataParser = require('./AdvPack/pfaDataParser');
  const resolvedFiles = PfaDataParser.resolveCompanyHealthFiles(folderPath, rawComp);
  const { datFile, datPath, datExists, bk2Exists, bk4Exists, yearCode } = resolvedFiles;

  let datSizeKb = 0;
  let datMtime = null;
  let fileLocked = false;
  if (datExists) {
    try {
      const st = fs.statSync(datPath);
      datSizeKb = Math.round(st.size / 1024);
      datMtime = st.mtime.toISOString();
      const fd = fs.openSync(datPath, 'r');
      fs.closeSync(fd);
    } catch (_) {
      fileLocked = true;
    }
  }

  let reindexPending = false;
  try {
    const injectorPath = path.join(__dirname, 'AdvPack', 'AdvDataInjector', 'advDataInjector.js');
    if (folderPath && fs.existsSync(injectorPath)) {
      const AdvDataInjector = require(injectorPath);
      const s1 = AdvDataInjector.checkReindexStatus(folderPath, `${yearCode}${rawComp}`);
      const s2 = AdvDataInjector.checkReindexStatus(folderPath, rawComp);
      reindexPending = Boolean(s1?.isPending || s2?.isPending);
    }
  } catch (_) {}

  let mirror = { accounts: 0, items: 0, vouchers: 0 };
  if (companyId) {
    try {
      const [accounts, items, vouchers] = await Promise.all([
        prisma.account.count({ where: { companyId } }),
        prisma.item.count({ where: { companyId } }),
        prisma.voucher.count({ where: { financialYear: { companyId } } })
      ]);
      mirror = { accounts, items, vouchers };
    } catch (_) {}
  }

  let advAutoShare = { enabled: false, attachPdf: true, sentToday: 0, failedToday: 0, skippedNoPhone: 0 };
  try {
    const sqlite3 = require('sqlite3');
    const sqliteDb = new sqlite3.Database(prismaDbPath);
    const getRow = (sql, params) => new Promise((res) => sqliteDb.get(sql, params, (_, r) => res(r || null)));
    const cid = companyId || 'default';
    const [cfgRow, statsRow] = await Promise.all([
      getRow('SELECT enabled, attach_pdf FROM erp_autoshare_settings WHERE company_id = ?', [cid])
        .then(r => r || getRow("SELECT enabled, attach_pdf FROM erp_autoshare_settings WHERE company_id = 'default'", [])),
      getRow(`
        SELECT
          SUM(CASE WHEN status = 'SENT' AND date(sent_at) = date('now') THEN 1 ELSE 0 END) AS sentToday,
          SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failedToday,
          SUM(CASE WHEN status = 'SKIPPED_NO_PHONE' THEN 1 ELSE 0 END) AS skippedNoPhone
        FROM erp_whatsapp_dispatch_log
        WHERE company_id = ? OR ? = 'default'
      `, [cid, cid])
    ]);
    sqliteDb.close();
    if (cfgRow) {
      advAutoShare.enabled = Boolean(cfgRow.enabled);
      advAutoShare.attachPdf = Boolean(cfgRow.attach_pdf);
    }
    if (statsRow) {
      advAutoShare.sentToday = Number(statsRow.sentToday || 0);
      advAutoShare.failedToday = Number(statsRow.failedToday || 0);
      advAutoShare.skippedNoPhone = Number(statsRow.skippedNoPhone || 0);
    }
  } catch (_) {}

  return {
    advWatcher: advStatus,
    advEngine: {
      folderPath,
      companyCode: `PFA_${yearCode}${rawComp}`,
      datFile,
      datExists,
      datSizeKb,
      datMtime,
      bk2Exists,
      bk4Exists,
      fileLocked,
      reindexPending,
      mirror
    },
    advAutoShare
  };
}

app.get('/api/system/health-diagnostics', async (req, res) => {
  try {
    const reqSoftware = String(req.query.software || '').trim().toUpperCase();
    const reqCompanyId = String(req.query.companyId || req.headers['x-company-id'] || '').trim();
    const reqCompanyCode = String(req.query.companyCode || req.headers['x-company-code'] || '').trim();
    const isAdvMode = reqSoftware === 'ADV'
      || reqCompanyCode.toUpperCase().startsWith('PFA_')
      || reqCompanyCode.toUpperCase().startsWith('ADV_');
    const scopedCompanyId = (reqCompanyId && reqCompanyId !== 'default') ? reqCompanyId : '';

    let dbStatus = 'OK';
    try {
      await prisma.$queryRawUnsafe('SELECT 1');
    } catch (e) {
      dbStatus = `ERROR: ${e.message}`;
    }

    const vchScopeWhere = scopedCompanyId ? { financialYear: { companyId: scopedCompanyId } } : {};
    const [vouchersCount, blankPartyVouchers] = await Promise.all([
      prisma.voucher.count({ where: vchScopeWhere }).catch(() => 0),
      prisma.voucher.count({
        where: {
          ...vchScopeWhere,
          OR: [{ partyName: '' }, { partyName: null }],
          accountCode: { notIn: ['1', null] }
        }
      }).catch(() => 0)
    ]);

    const mem = process.memoryUsage();
    let advTelemetry = null;
    let preflight = null;
    let busyServerStatus = null;

    if (isAdvMode) {
      advTelemetry = await buildAdvSystemHealthTelemetry({
        companyId: scopedCompanyId || reqCompanyId,
        companyCode: reqCompanyCode
      }).catch(() => null);
    } else {
      [preflight, busyServerStatus] = await Promise.all([
        runPreflightChecks(false).catch(() => null),
        busyWebRoutes.probeBusyServer(1200).catch(() => null)
      ]);
    }

    res.json({
      system: isAdvMode ? 'BusySync AdvPACK / PFA 9.1 Engine' : 'BusySync ERP Engine',
      software: isAdvMode ? 'ADV' : (reqSoftware || 'BUSY'),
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
      aceOledb: isAdvMode ? null : (preflight?.aceOledb || null),
      port3001Firewall: isAdvMode ? null : (preflight?.port3001Firewall || null),
      whatsapp: whatsappService.getStatus(),
      cloudflareTunnel: tunnelService.getStatus(),
      bdsWatcher: isAdvMode ? null : bdsWatcherService.getStatus(),
      communityBuilder: communityBuilderService.getStatus(),
      busyServer: isAdvMode ? null : busyServerStatus,
      advWatcher: advTelemetry?.advWatcher || null,
      advEngine: advTelemetry?.advEngine || null,
      advAutoShare: advTelemetry?.advAutoShare || null,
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
    const reqSoftware = String(req.body?.software || req.query?.software || '').trim().toUpperCase();
    const reqCompanyId = String(req.body?.companyId || req.query?.companyId || req.headers['x-company-id'] || '').trim();
    const reqCompanyCode = String(req.body?.companyCode || req.query?.companyCode || req.headers['x-company-code'] || '').trim();
    const isAdvMode = reqSoftware === 'ADV'
      || reqCompanyCode.toUpperCase().startsWith('PFA_')
      || reqCompanyCode.toUpperCase().startsWith('ADV_');
    const scopedCompanyId = (reqCompanyId && reqCompanyId !== 'default') ? reqCompanyId : '';

    console.log(`[Self-Repair] Triggering on-demand deep clean (${isAdvMode ? 'ADV' : 'STANDARD'})...`);
    if (!isAdvMode && typeof whatsappService.cleanChromeLockFiles === 'function') {
      whatsappService.cleanChromeLockFiles();
    }
    await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(TRUNCATE);').catch(() => { });
    await prisma.$queryRawUnsafe('PRAGMA busy_timeout=10000;').catch(() => { });

    if (isAdvMode) {
      try {
        const advEnginePath = path.join(__dirname, 'AdvPack', 'advSyncEngine.js');
        if (fs.existsSync(advEnginePath)) {
          const AdvSyncEngine = require(advEnginePath);
          if (typeof AdvSyncEngine.resetLock === 'function') AdvSyncEngine.resetLock();
        }
        if (advWatcherService && advWatcherService.isEnabled && !advWatcherService.isWatching) {
          advWatcherService.start();
        }
      } catch (advRepairErr) {
        console.warn('[Self-Repair] AdvPACK reset notice:', advRepairErr.message);
      }
    }

    // Auto-heal vouchers with missing party names (scoped to active company when provided)
    let vouchersHealed = 0;
    try {
      const accounts = await prisma.account.findMany({
        where: scopedCompanyId ? { companyId: scopedCompanyId } : {},
        select: { masterCode: true, name: true }
      });
      const accMap = new Map(accounts.map(a => [a.masterCode, a.name]));

      const brokenVouchers = await prisma.voucher.findMany({
        where: {
          AND: [
            ...(scopedCompanyId ? [{ financialYear: { companyId: scopedCompanyId } }] : []),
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
      message: isAdvMode
        ? `AdvPACK self-repair completed: Sync locks cleared, Watcher verified, SQLite WAL checkpointed, ${vouchersHealed} vouchers healed.`
        : `Self-repair executed successfully: Locks cleaned, SQLite WAL checkpointed, ${vouchersHealed} vouchers verified & healed.`
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 🩺 Audit Doctor 360-degree ERP Integrity & Auto-Healer Endpoints
app.get('/api/system/audit-doctor', requireAuth, async (req, res) => {
  try {
    const auditDoctorService = require('./src/services/auditDoctorService');
    const { resolvePrimaryCompanyCode } = require('./src/utils/companyHelper');
    const companyCode = await resolvePrimaryCompanyCode(prisma, req.query.companyCode);
    const audit = await auditDoctorService.runAudit(companyCode);
    res.json(audit);
  } catch (err) {
    console.error('[AuditDoctor] Error running audit:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/system/audit-doctor/heal', requireAuth, async (req, res) => {
  try {
    const auditDoctorService = require('./src/services/auditDoctorService');
    const { resolvePrimaryCompanyCode } = require('./src/utils/companyHelper');
    const companyCode = await resolvePrimaryCompanyCode(prisma, req.body?.companyCode || req.query.companyCode);
    const result = await auditDoctorService.autoHeal(companyCode);
    res.json(result);
  } catch (err) {
    console.error('[AuditDoctor] Error healing audit discrepancies:', err.message);
    res.status(500).json({ error: err.message });
  }
});

async function getLatestCompanyDbMtimeMs(folderPath, companyCode) {
  try {
    const cleanCode = String(companyCode || '').trim();
    const candidates = [
      cleanCode ? path.join(folderPath, cleanCode) : folderPath,
      folderPath
    ];
    let maxMtime = 0;

    const scanDir = async (dir, depth) => {
      let entries;
      try {
        entries = await fs.promises.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      const statTasks = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (depth < 2) {
            await scanDir(full, depth + 1);
          }
        } else {
          const lower = entry.name.toLowerCase();
          if (lower.endsWith('.bds') || lower.endsWith('.mdb') || lower.endsWith('.dat')) {
            statTasks.push(
              fs.promises.stat(full).then(st => {
                if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
              }).catch(() => {})
            );
          }
        }
      }
      if (statTasks.length > 0) await Promise.all(statTasks);
    };

    for (const root of candidates) {
      await scanDir(root, 0);
      if (maxMtime > 0) break;
    }
    return maxMtime;
  } catch {
    return 0;
  }
}

if (IS_SYNC) {
  let _lastCronSkipTime = 0;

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
      const SAFETY_SWEEP_MS = 6 * 60 * 60 * 1000; // Full safety sweep every 6 hours even if mtime unchanged

      // Check if enough time has passed since last sync
      if (!settings.lastSyncTime || (now.getTime() - settings.lastSyncTime.getTime()) >= intervalMs) {
        if (SyncEngine.isCompanySyncing(settings.targetCompanyCode)) return;

        // Skip redundant 90-day re-sync when Busy files on disk haven't changed since last successful sync
        if (settings.lastSyncTime && settings.lastSyncStatus === 'SUCCESS') {
          const elapsedSinceSync = now.getTime() - settings.lastSyncTime.getTime();
          if (elapsedSinceSync < SAFETY_SWEEP_MS) {
            const latestMtimeMs = await getLatestCompanyDbMtimeMs(settings.targetFolderPath, settings.targetCompanyCode);
            if (latestMtimeMs > 0 && latestMtimeMs <= settings.lastSyncTime.getTime()) {
              if (now.getTime() - _lastCronSkipTime >= 30 * 60 * 1000) {
                _lastCronSkipTime = now.getTime();
                console.log(`CRON: Skipping Auto-Sync for ${settings.targetCompanyCode} (no .bds/.mdb file changes since last sync).`);
              }
              return;
            }
          }
        }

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
      const shopName = syncSetting.shopName || 'BusySync Business';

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

// ==========================================
// API 404 & ERROR HANDLING PIPELINE
// Guarantee JSON is ALWAYS returned for API routes (never HTML!)
// ==========================================

// 1. Explicit 404 handler for any unmatched /api requests (matches all HTTP methods and subpaths under /api)
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    error: `API endpoint not found: ${req.method} ${req.originalUrl || req.path}`,
    method: req.method,
    path: req.originalUrl || req.path
  });
});

// 2. Global Error Handler for all routes (always outputs JSON)
const errorHandler = require('./src/middleware/errorHandler');
app.use(errorHandler);

// 3. SPA Fallback: Serve index.html for GET requests on client-side routes
if (fs.existsSync(frontendDistPath)) {
  const indexPath = path.join(frontendDistPath, 'index.html');
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    // Strictly block API, Busy integrations, uploads, and socket requests from returning HTML
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/busy-send') ||
      req.path.startsWith('/uploads') ||
      req.path.startsWith('/dist_installer') ||
      req.path.startsWith('/socket.io')
    ) {
      return next();
    }
    if (fs.existsSync(indexPath)) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      return res.sendFile(indexPath);
    }
    next();
  });
}

// 4. Final 404 Handler for non-API routes that didn't match SPA (e.g. non-GET requests or missing static files)
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: `Resource not found: ${req.method} ${req.originalUrl || req.path}`,
    method: req.method,
    path: req.originalUrl || req.path
  });
});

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

let bindRetries = 0;
const MAX_BIND_RETRIES = 5;

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    if (bindRetries < MAX_BIND_RETRIES) {
      bindRetries++;
      console.warn(`[Server Warning] Port ${PORT} is temporarily busy. Auto-clearing and retrying (${bindRetries}/${MAX_BIND_RETRIES}) in 1.5s...`);
      try {
        if (process.platform === 'win32') {
          require('child_process').execSync(
            `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${PORT} -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { if ($_ -ne ${process.pid} -and $_ -gt 4) { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } }"`,
            { stdio: 'ignore', timeout: 4000 }
          );
        }
      } catch (_) {}
      setTimeout(() => {
        try { server.close(); } catch (_) {}
        server.listen(PORT, '0.0.0.0');
      }, 1500);
      return;
    }
    console.error(`[Server Error] Port ${PORT} is already in use by another instance or process.`);
    console.error('[Server Error] Please check Task Manager or run stop.bat before launching.');
    process.exit(1);
  }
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
    try {
      if (unifiedSyncScheduler) {
        unifiedSyncScheduler.start();
      }
    } catch (schedErr) {
      console.warn('[UnifiedSyncScheduler] Auto-start notice:', schedErr.message);
    }

    // Initial SQLite Engine & PRAGMA Optimization on startup
    try {
      await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
      await prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
      await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 30000;');
      await prisma.$queryRawUnsafe('PRAGMA cache_size = -128000;');
      await prisma.$queryRawUnsafe('PRAGMA mmap_size = 1073741824;');
      await prisma.$queryRawUnsafe('PRAGMA temp_store = MEMORY;');
      await prisma.$queryRawUnsafe('PRAGMA threads = 4;');
      await prisma.$queryRawUnsafe('PRAGMA wal_autocheckpoint = 1000;');
      await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(PASSIVE);');
      console.log('[Database Pragmas] High-performance SQLite engine settings applied.');
    } catch (dbPragmaErr) {
      console.warn('[Database Pragmas] Warning applying optimal pragmas:', dbPragmaErr.message);
    }

    // Background pre-warm of active company dashboard caches after boot
    try {
      const { prewarmCompanyDashboards } = require('./src/utils/dashboardCache');
      prewarmCompanyDashboards();
    } catch (_) {}

    // Verify any pending OTA patch installation on startup & report telemetry to Hub
    try {
      const otaService = require('./src/services/otaService');
      otaService.verifyPendingPatchOnBoot(prisma).catch(() => {});
    } catch (_) {}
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
    if (unifiedSyncScheduler) {
      unifiedSyncScheduler.stop();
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


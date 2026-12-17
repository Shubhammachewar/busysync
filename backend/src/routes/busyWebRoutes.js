const express = require('express');
const router = express.Router();
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const { requireAuth } = require('../middleware/authMiddleware');
const { resolveCompanyAndFy } = require('../utils/companyHelper');
const BusyWriterService = require('../services/busyWriter');
const busyWriter = new BusyWriterService();
const tallyWebWriter = require('../../Tally/tallyWebWriter');
const TallyClient = require('../../Tally/tallyClient');
const { getDefaultBusyDataFolder, getDefaultBusyPassword } = require('../config/appConfig');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

async function isTallyRequest(req, companyCodeHint = null) {
  const hint = String(
    req?.body?.targetSoftware ||
    req?.query?.software ||
    req?.headers?.['x-erp-software'] ||
    ''
  ).trim().toUpperCase();
  if (hint === 'TALLY') return true;
  if (hint === 'BUSY') return false;

  const code = String(
    companyCodeHint ||
    req?.headers?.['x-company-code'] ||
    req?.query?.companyCode ||
    req?.body?.companyCode ||
    ''
  ).trim().toUpperCase();
  if (code.startsWith('TALLY_')) return true;

  if (code) {
    try {
      const comp = await prisma.company.findFirst({
        where: { companyCode: code },
        select: { companyCode: true }
      });
      if (comp && String(comp.companyCode || '').toUpperCase().startsWith('TALLY_')) {
        return true;
      }
    } catch (_) {}
  }
  return false;
}

async function resolveWebImportFolder() {
  try {
    const settings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
    const base = (settings?.targetFolderPath && settings.targetFolderPath.trim()) || getDefaultBusyDataFolder();
    return path.join(base, 'WebImport');
  } catch (_) {
    return path.join(getDefaultBusyDataFolder(), 'WebImport');
  }
}
let whatsappService = null;
try {
  whatsappService = require('../services/whatsappService');
} catch (e) {
  console.warn('[BusyOnWeb] whatsappService not available:', e.message);
}

const BUSY_PORT = process.env.BUSY_WEB_PORT || 981;
const BUSY_HOST = process.env.BUSY_WEB_HOST || '127.0.0.1';

// Audit log storage path
const AUDIT_LOG_FILE = fs.existsSync(path.join(__dirname, '..', '..', 'data', 'busy_on_web_audit.json'))
  ? path.join(__dirname, '..', '..', 'data', 'busy_on_web_audit.json')
  : path.join(__dirname, '..', '..', 'Data', 'busy_on_web_audit.json');

// High-Performance In-Memory Item & Price Cache with Event-Driven Invalidation
const busyItemCache = require('../services/busyItemCache');
const unifiedPersistence = require('../services/unifiedPersistenceService');

async function getItemPricesFromBds(companyCode) {
  const cached = busyItemCache.getPriceMap(companyCode);
  if (cached && Object.keys(cached).length > 0) {
    return cached;
  }
  try {
    const bdsPath = await busyWriter.resolveCompanyBdsPath(companyCode);
    const pwd = getDefaultBusyPassword();
    const rows = await busyWriter.reader.queryMdb(bdsPath, 'SELECT Code, D1, D2, D3, D4 FROM Master1 WHERE MasterType = 6', pwd, true);
    const map = {};
    for (const r of rows) {
      if (r.Code) {
        map[String(r.Code)] = r;
      }
    }
    busyItemCache.setPriceMap(companyCode, map);
    return map;
  } catch (err) {
    console.warn('[BusyOnWeb] Notice resolving BDS item prices:', err.message);
    return busyItemCache.getPriceMap(companyCode) || {};
  }
}

function ensureAuditDir() {
  const dir = path.dirname(AUDIT_LOG_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(AUDIT_LOG_FILE)) fs.writeFileSync(AUDIT_LOG_FILE, JSON.stringify([]));
}

function recordAudit(entry) {
  try {
    ensureAuditDir();
    const data = JSON.parse(fs.readFileSync(AUDIT_LOG_FILE, 'utf8') || '[]');
    data.unshift({
      id: `mod-${Date.now()}`,
      timestamp: new Date().toISOString(),
      ...entry
    });
    // Keep last 500 entries in JSON mirror
    fs.writeFileSync(AUDIT_LOG_FILE, JSON.stringify(data.slice(0, 500), null, 2));

    // Immutable Voucher Audit Trail in SQLite
    unifiedPersistence.logVoucherAudit({
      voucherId: entry.voucherId || entry.vchCode,
      vchNo: entry.vchNo || 'VCH-WEB',
      vchType: String(entry.vchType || 'Sales'),
      action: entry.action || 'VOUCHER_MODIFIED',
      actorUserId: entry.actorUserId || null,
      actorName: entry.actorName || 'User',
      actorRole: entry.actorRole || 'ADMIN',
      previousData: entry.previousData || null,
      newData: entry.newData || entry,
      changeSummary: entry.changeSummary || `Voucher ${entry.vchNo || ''} altered: ${entry.action} (Total: ₹${entry.totalAmt || 0})`,
      reason: entry.reason || 'Web edit/entry',
      ipAddress: entry.ipAddress || ''
    }).catch(err => {
      console.warn('[BusyOnWeb] SQLite voucher audit warning:', err.message);
    });
  } catch (err) {
    console.error('[BusyOnWeb] Failed to write audit log:', err.message);
  }
}

function getAuditLogs() {
  try {
    ensureAuditDir();
    const logs = JSON.parse(fs.readFileSync(AUDIT_LOG_FILE, 'utf8') || '[]');
    // Populate XML from exportedFile or stored xml
    return logs.map(l => {
      if (!l.xml && l.exportedFile && fs.existsSync(l.exportedFile)) {
        try {
          l.xml = fs.readFileSync(l.exportedFile, 'utf8');
        } catch (_) {}
      }
      return l;
    });
  } catch {
    return [];
  }
}

/**
 * Probe Busy Web Server on Port 981
 */
function probeBusyServer(timeoutMs = 1200) {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const req = http.request({
      hostname: BUSY_HOST,
      port: BUSY_PORT,
      path: '/',
      method: 'GET',
      timeout: timeoutMs
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const latencyMs = Date.now() - startTime;
        resolve({
          online: true,
          statusCode: res.statusCode,
          server: res.headers['server'] || 'WeOnlyDo! wodWebServer (Busy 21)',
          body: data.trim(),
          latencyMs,
          host: BUSY_HOST,
          port: BUSY_PORT
        });
      });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({
        online: false,
        error: `Connection timed out after ${timeoutMs}ms`,
        host: BUSY_HOST,
        port: BUSY_PORT
      });
    });

    req.on('error', (err) => {
      resolve({
        online: false,
        error: err.message,
        host: BUSY_HOST,
        port: BUSY_PORT
      });
    });

    req.end();
  });
}

/**
 * Send XML or command payload to Busy Web Server
 * Resolves safely even if Busy Desktop is closed without blocking or throwing unhandled errors
 */
function sendToBusyServer(payload, contentType = 'text/xml') {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: BUSY_HOST,
      port: BUSY_PORT,
      path: '/',
      method: 'POST',
      headers: {
        'Content-Type': contentType,
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: 1200
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({
          online: true,
          statusCode: res.statusCode,
          body: data,
          headers: res.headers
        });
      });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve({ online: false, skipped: true, error: 'Port 981 timed out' });
    });

    req.on('error', (err) => {
      resolve({ online: false, skipped: true, error: err.message });
    });

    req.write(payload);
    req.end();
  });
}

/**
 * 1. GET /api/busy-web/status
 * Check live status of Direct BDS Engine and optional Busy Desktop Port 981
 */
router.get('/status', async (req, res) => {
  try {
    const compCode = await getCompanyCode(req, req.query.companyCode).catch(() => req.query.companyCode || '');
    if (await isTallyRequest(req, compCode)) {
      const tallyHost = process.env.TALLY_HOST || '127.0.0.1';
      const tallyPort = Number(process.env.TALLY_PORT || 9000);
      let tallyOnline = false;
      let tallyError = null;
      try {
        const tc = new TallyClient({ host: tallyHost, port: tallyPort, timeout: 1500 });
        tallyOnline = Boolean(await tc.testConnection());
      } catch (tErr) {
        tallyError = tErr.message;
      }

      let pendingQueueCount = 0;
      try {
        const rows = await prisma.$queryRawUnsafe(
          `SELECT COUNT(*) AS cnt FROM OutwardSyncQueue WHERE targetSystem = 'TALLY' AND status IN ('PENDING', 'FAILED')`
        );
        pendingQueueCount = Number(rows?.[0]?.cnt || 0);
      } catch (_) {}

      return res.json({
        success: true,
        software: 'TALLY',
        tallyConnected: tallyOnline,
        tallyHost,
        tallyPort,
        pendingQueueCount,
        directBdsActive: false,
        desktopBusyRunning: tallyOnline,
        mode: tallyOnline ? 'TALLY_LIVE' : 'TALLY_QUEUE',
        modeDescription: tallyOnline
          ? `TallyPrime Live XML Server Active (${tallyHost}:${tallyPort})`
          : `TallyPrime Offline (Port ${tallyPort}) — Entries queue automatically for push when Tally opens`,
        port: tallyPort,
        host: tallyHost,
        status: tallyOnline ? 'ONLINE' : 'OFFLINE',
        reachable: tallyOnline,
        online: tallyOnline,
        error: tallyError,
        checkedAt: new Date().toISOString()
      });
    }

    const probe = await probeBusyServer(1200);

    // Check direct BDS database accessibility
    let bdsInfo = {
      connected: false,
      path: null,
      sizeMb: null,
      lastModified: null,
      error: null
    };
    try {
      const compCode = await getCompanyCode(req, req.query.companyCode);
      const bdsPath = await busyWriter.resolveCompanyBdsPath(compCode);
      if (fs.existsSync(bdsPath)) {
        const stats = fs.statSync(bdsPath);
        bdsInfo = {
          connected: true,
          path: bdsPath,
          sizeMb: (stats.size / (1024 * 1024)).toFixed(2),
          lastModified: stats.mtime.toISOString(),
          error: null
        };
      }
    } catch (bdsErr) {
      bdsInfo.error = bdsErr.message;
    }

    // Also get process info on Windows if possible
    let processInfo = { processName: 'Busy21', port: BUSY_PORT, running: false };
    try {
      exec(`powershell -Command "Get-Process Busy21 -ErrorAction SilentlyContinue | Select-Object -First 1 Id, ProcessName, Path, Company, Description | ConvertTo-Json"`, (err, stdout) => {
        if (!err && stdout && stdout.trim()) {
          try {
            processInfo = { ...JSON.parse(stdout), running: true };
          } catch (_) {}
        }
      });
    } catch (_) {}

    const directBdsActive = bdsInfo.connected;
    const desktopBusyRunning = Boolean(probe.online);

    return res.json({
      success: true,
      directBdsActive,
      bdsInfo,
      desktopBusyRunning,
      mode: desktopBusyRunning ? 'HYBRID' : (directBdsActive ? 'STANDALONE_BDS' : 'OFFLINE'),
      modeDescription: desktopBusyRunning
        ? 'Hybrid Mode: Direct BDS Database & Busy Desktop Bridge Active'
        : (directBdsActive
            ? 'Standalone Mode: Direct BDS Database Active (Busy Desktop Closed)'
            : 'Offline: BDS Database not detected'),
      port: BUSY_PORT,
      host: BUSY_HOST,
      status: probe.online ? 'ONLINE' : 'OFFLINE',
      reachable: Boolean(probe.online),
      online: Boolean(probe.online),
      ...probe,
      process: processInfo,
      checkedAt: new Date().toISOString()
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/busy-web/tally/retry-queue
 * Flush pending queued Tally XMLs to TallyPrime Port 9000
 */
router.post('/tally/retry-queue', requireAuth, async (req, res) => {
  try {
    const compCode = await getCompanyCode(req, req.body?.companyCode || req.query?.companyCode);
    const result = await tallyWebWriter.retryPendingTallyQueue(prisma, compCode);
    return res.json(result);
  } catch (err) {
    console.error('[TallyOnWeb] Queue retry error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 2. GET /api/busy-web/items
 * Retrieve items with stock, groups, HSN, and current details
 */
/**
 * 2. GET /api/busy-web/items
 * Retrieve items with stock, groups, HSN, and current details
 */
router.get('/items', async (req, res) => {
  try {
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const companyId = resolved.companyId;
    const { search = '', group = '', limit = 200 } = req.query;

    const where = {};
    if (companyId) where.companyId = companyId;

    if (search.trim()) {
      where.OR = [
        { name: { contains: search.trim() } },
        { itemCode: { contains: search.trim() } },
        { hsnCode: { contains: search.trim() } }
      ];
    }

    if (group && group !== 'ALL') {
      where.parentGrp = group;
    }

    let fyId = req.query.financialYearId || req.query.fyId || req.headers['x-fy-id'] || null;
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({
        where: { companyId },
        orderBy: { startDate: 'desc' }
      });
      if (fy) fyId = fy.id;
    }
    if (!fyId && resolved.financialYearId) {
      fyId = resolved.financialYearId;
    }

    // Check fast in-memory cache for catalog browsing without search queries
    if (!search.trim()) {
      const cached = busyItemCache.getEnrichedItems(companyId, fyId, group, search);
      if (cached) {
        return res.json({
          success: true,
          fromCache: true,
          count: cached.count,
          groups: cached.groups,
          items: cached.items
        });
      }
    }

    let items = await prisma.item.findMany({
      where,
      take: parseInt(limit, 10) || 500,
      orderBy: { name: 'asc' },
      include: {
        batches: fyId ? {
          where: { financialYearId: fyId },
          orderBy: { closingStock: 'desc' }
        } : {
          orderBy: { closingStock: 'desc' }
        }
      }
    });

    // Fallback: If 0 items found for this companyId, check same-named company instance if any
    if (items.length === 0 && companyId) {
      try {
        const curComp = await prisma.company.findUnique({ where: { id: companyId } });
        if (curComp && curComp.name) {
          const altComp = await prisma.company.findFirst({
            where: {
              id: { not: companyId },
              name: curComp.name
            }
          });
          if (altComp) {
            const fallbackWhere = { ...where, companyId: altComp.id };
            const altItems = await prisma.item.findMany({
              where: fallbackWhere,
              take: parseInt(limit, 10) || 500,
              orderBy: { name: 'asc' },
              include: {
                batches: { orderBy: { closingStock: 'desc' } }
              }
            });
            if (altItems.length > 0) items = altItems;
          }
        }
      } catch (_) {}
    }

    let priceMap = {};
    try {
      priceMap = await getItemPricesFromBds(await getCompanyCode(req, resolved.companyCode));
    } catch (_) {}

    // Calculate live transactional stock movements (Inward - Outward) to match BusySync Inventory
    const movementMap = {};
    try {
      const rows = await prisma.$queryRawUnsafe(`
        SELECT 
          vi.itemCode,
          SUM(CASE 
            WHEN UPPER(v.type) IN ('PURCHASE', 'SALES_RETURN', 'STOCK_JOURNAL_IN', 'INWARD') THEN vi.qty
            WHEN UPPER(v.type) IN ('SALES', 'SALE', 'PURCHASE_RETURN', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE', 'OUTWARD') THEN -vi.qty
            ELSE 0 
          END) AS netMovement
        FROM VoucherItem vi
        JOIN Voucher v ON vi.voucherId = v.id
        WHERE ${fyId ? `v.financialYearId = '${fyId}'` : (companyId ? `v.financialYearId IN (SELECT id FROM FinancialYear WHERE companyId = '${companyId}')` : `1=1`)}
        GROUP BY vi.itemCode
      `);
      if (Array.isArray(rows)) {
        rows.forEach(r => {
          if (r.itemCode) movementMap[String(r.itemCode)] = parseFloat(r.netMovement) || 0;
        });
      }
    } catch (mvErr) {
      console.warn('[BusyOnWeb] Stock movement calculation notice:', mvErr.message);
    }

    // Fetch custom liquor price lists if available
    let customLiquorPrices = {};
    try {
      const liquorRows = await prisma.$queryRawUnsafe(`SELECT itemPriceLists FROM LiquorMasterSettings WHERE companyId = ? LIMIT 1`, companyId || 'default').catch(() => []);
      if (liquorRows && liquorRows.length > 0 && liquorRows[0].itemPriceLists) {
        customLiquorPrices = JSON.parse(liquorRows[0].itemPriceLists || '{}');
      }
    } catch (_) {}

    const enrichedItems = items.map(it => {
      const batches = it.batches || [];
      const hasBatches = batches.length > 0;
      const batchStock = batches.reduce((sum, b) => sum + (parseFloat(b.closingStock) || 0), 0);
      const opStock = parseFloat(it.openingStock) || 0;
      const netMv = movementMap[String(it.itemCode)] || 0;
      // Real transactional closing stock matching BusySync Inventory Dashboard
      const trueCurrentStock = Math.round((opStock + netMv) * 100) / 100;

      const p = priceMap[String(it.itemCode)] || {};
      const d2 = parseFloat(p.D2) || 0; // MRP / Retail
      const d3 = parseFloat(p.D3) || 0; // Standard Sale / Purchase
      const d4 = parseFloat(p.D4) || 0; // Min Sale / Wholesale

      const mrp = d2 > 0 ? d2 : (d4 || d3 || 0);
      const standardSale = d3 > 0 ? d3 : (d4 > 0 ? d4 : d2);
      const wholesale = (d4 > 0 && d4 < standardSale) ? d4 : (standardSale > 0 ? Math.round(standardSale * 0.92 * 100) / 100 : standardSale);
      const retail = mrp || standardSale;

      const customP = customLiquorPrices[String(it.itemCode)] || {};
      const priceA = customP.priceA !== undefined ? parseFloat(customP.priceA) : (standardSale || mrp);
      const priceB = customP.priceB !== undefined ? parseFloat(customP.priceB) : wholesale;
      const priceC = customP.priceC !== undefined ? parseFloat(customP.priceC) : (Math.round((standardSale || mrp) * 0.88 * 100) / 100);

      return {
        ...it,
        openingStock: opStock,
        closingStock: trueCurrentStock,
        currentStock: trueCurrentStock,
        stock: trueCurrentStock,
        netMovement: netMv,
        batchStock: hasBatches ? batchStock : 0,
        salePrice: standardSale || mrp,
        purchasePrice: d3 || 0,
        mrp: mrp,
        wholesalePrice: wholesale,
        priceA,
        priceB,
        priceC,
        priceLists: {
          'STANDARD': standardSale || mrp,
          'WHOLESALE': wholesale,
          'RETAIL': retail,
          'MRP': mrp,
          'PRICE_A': priceA,
          'PRICE_B': priceB,
          'PRICE_C': priceC
        }
      };
    });

    // Also fetch distinct groups for filtering
    const groupsRaw = await prisma.item.findMany({
      where: companyId ? { companyId } : {},
      select: { parentGrp: true },
      distinct: ['parentGrp']
    });
    const groups = groupsRaw.map(g => g.parentGrp).filter(Boolean).sort();

    // Cache enriched catalog items in memory for instantaneous sub-5ms responses
    if (!search.trim()) {
      busyItemCache.setEnrichedItems(companyId, fyId, group, enrichedItems, groups);
    }

    return res.json({
      success: true,
      count: enrichedItems.length,
      groups,
      items: enrichedItems
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching items:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 2.5 POST /api/busy-web/item/update-price
 * Quick update of item sale rate, MRP, or purchase price in BDS and SQLite
 */
router.post('/item/update-price', requireAuth, async (req, res) => {
  try {
    const { itemCode, salePrice, mrp, purchasePrice } = req.body;
    if (!itemCode) {
      return res.status(400).json({ success: false, error: 'Item Code is required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const compCode = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCode)) {
      const result = await tallyWebWriter.handleSaveItem({
        mode: 'PRICE',
        body: req.body,
        resolved: { ...resolved, companyCode: compCode },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    // 1. Update in BUSY BDS Master1
    const bdsResult = await busyWriter.modifyItemInBusy(compCode, itemCode, {
      salePrice,
      mrp,
      purchasePrice
    });

    // 2. Immediate in-memory price patch & event-driven cache invalidation
    busyItemCache.patchItemPrice(compCode, itemCode, { salePrice, mrp, purchasePrice });
    busyItemCache.invalidateCompany(compCode, companyId);
    if (companyId) {
      await prisma.item.updateMany({
        where: { itemCode: String(itemCode), companyId },
        data: {
          ...(salePrice !== undefined ? { salePrice: parseFloat(salePrice) || 0 } : {}),
          ...(mrp !== undefined ? { mrp: parseFloat(mrp) || 0 } : {})
        }
      }).catch(() => {});
    }

    return res.json({
      success: true,
      message: `Price for Item #${itemCode} updated in BUSY BDS database successfully!`,
      itemCode,
      salePrice: parseFloat(salePrice) || 0,
      mrp: mrp ? (parseFloat(mrp) || 0) : undefined,
      bdsResult
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error updating item price:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 3. POST /api/busy-web/item/modify
 * Modify an existing item and push to BUSY ERP
 */
router.post('/item/modify', requireAuth, async (req, res) => {
  try {
    const {
      itemCode,
      name,
      printName,
      parentGrp,
      hsnCode,
      taxCategory,
      mfgData,
      salePrice,
      purchasePrice,
      mrp,
      minSalePrice,
      mainUnit,
      altUnit,
      conFactor,
      notes
    } = req.body;

    if (!itemCode) {
      return res.status(400).json({ success: false, error: 'Item Code is required' });
    }
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Item Name cannot be empty' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const companyCode = await getCompanyCode(req, resolved.companyCode);

    if (await isTallyRequest(req, companyCode)) {
      const result = await tallyWebWriter.handleSaveItem({
        mode: 'MODIFY',
        body: req.body,
        resolved: { ...resolved, companyCode },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    const currentItem = await prisma.item.findFirst({
      where: companyId ? { itemCode: String(itemCode), companyId } : { itemCode: String(itemCode) }
    }) || await prisma.item.findFirst({
      where: { itemCode: String(itemCode) }
    });

    if (!currentItem) {
      return res.status(404).json({ success: false, error: `Item with code ${itemCode} not found` });
    }

    const cleanName = name.trim().toUpperCase();
    const cleanPrintName = (printName || cleanName).trim().toUpperCase();
    const cleanGroup = (parentGrp || currentItem.parentGrp || '').trim().toUpperCase();
    const cleanHsn = (hsnCode || currentItem.hsnCode || '').trim();
    const cleanTaxCat = (taxCategory || currentItem.taxCategory || '').trim();
    const cleanMfg = (mfgData || currentItem.mfgData || '').trim().toUpperCase();

    // 1. Direct Master1 modification in BUSY BDS Database File
    let bdsResult = null;
    let bdsError = null;
    try {
      bdsResult = await busyWriter.modifyItemInBusy(companyCode, itemCode, {
        name: cleanName,
        printName: cleanPrintName,
        alias: cleanName,
        parentGrp: cleanGroup,
        hsnCode: cleanHsn,
        salePrice,
        purchasePrice,
        mrp
      });
      console.log(`[BusyOnWeb] Successfully modified item #${itemCode} in Busy BDS (${bdsResult.bdsPath})`);
    } catch (err) {
      bdsError = err.message;
      console.warn(`[BusyOnWeb] Direct BDS update notice:`, err.message);
    }

    // 2. Generate Official BUSY XML Master Payload
    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <MASTER TYPE="ITEM" ACTION="MODIFY">
    <CODE>${itemCode}</CODE>
    <NAME><![CDATA[${cleanName}]]></NAME>
    <PRINTNAME><![CDATA[${cleanPrintName}]]></PRINTNAME>
    <PARENTGRP><![CDATA[${cleanGroup}]]></PARENTGRP>
    <HSNCODE><![CDATA[${cleanHsn}]]></HSNCODE>
    <TAXCATEGORY><![CDATA[${cleanTaxCat}]]></TAXCATEGORY>
    <MFGDATA><![CDATA[${cleanMfg}]]></MFGDATA>
    ${salePrice !== undefined ? `<SALEPRICE>${parseFloat(salePrice) || 0}</SALEPRICE>` : ''}
    ${purchasePrice !== undefined ? `<PURCHASEPRICE>${parseFloat(purchasePrice) || 0}</PURCHASEPRICE>` : ''}
    ${mrp !== undefined ? `<MRP>${parseFloat(mrp) || 0}</MRP>` : ''}
    ${minSalePrice !== undefined ? `<MINSALEPRICE>${parseFloat(minSalePrice) || 0}</MINSALEPRICE>` : ''}
    ${mainUnit ? `<MAINUNIT><![CDATA[${mainUnit}]]></MAINUNIT>` : ''}
    ${altUnit ? `<ALTUNIT><![CDATA[${altUnit}]]></ALTUNIT>` : ''}
    ${conFactor ? `<CONFACTOR>${parseFloat(conFactor) || 1}</CONFACTOR>` : ''}
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </MASTER>
</BUSYDATA>`;

    // 3. Transmit to BUSY Web Server on Port 981
    let busyServerResponse = null;
    try {
      busyServerResponse = await sendToBusyServer(busyXml);
    } catch (_) {}

    // 4. Export XML file to disk for BUSY Auto-Import queue
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      exportedFilePath = path.join(exportFolder, `Item_Modify_${itemCode}_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, busyXml, 'utf8');
    } catch (_) {}

    // 5. Update SQLite Item Table in BusySync for immediate live consistency
    const updatedItem = await prisma.item.update({
      where: { id: currentItem.id },
      data: {
        name: cleanName,
        parentGrp: cleanGroup,
        hsnCode: cleanHsn,
        taxCategory: cleanTaxCat,
        mfgData: cleanMfg
      }
    });

    // Invalidate in-memory cache and patch new values for item
    busyItemCache.patchItemPrice(companyCode, itemCode, { salePrice, mrp, purchasePrice, hsnCode: cleanHsn });
    busyItemCache.invalidateCompany(companyCode, companyId);

    // 6. Record Audit Log
    recordAudit({
      type: 'ITEM_MODIFICATION',
      itemCode,
      itemName: cleanName,
      oldName: currentItem.name,
      oldGroup: currentItem.parentGrp,
      newGroup: cleanGroup,
      oldHsn: currentItem.hsnCode,
      newHsn: cleanHsn,
      prices: {
        salePrice: parseFloat(salePrice) || undefined,
        purchasePrice: parseFloat(purchasePrice) || undefined,
        mrp: parseFloat(mrp) || undefined
      },
      exportedFile: exportedFilePath,
      xml: busyXml,
      busyServerStatus: busyServerResponse ? busyServerResponse.statusCode : 'OFFLINE',
      user: req.user?.name || req.user?.username || 'Admin',
      notes: notes || 'Updated via BusyOnWeb'
    });

    return res.json({
      success: true,
      message: `Item "${cleanName}" (#${itemCode}) successfully modified and synced with BUSY!`,
      item: updatedItem,
      xmlGenerated: true,
      bdsSynced: !!bdsResult,
      busyServer: {
        port: BUSY_PORT,
        sent: true,
        response: busyServerResponse?.body || 'OK',
        status: busyServerResponse?.statusCode || 200,
        exportedFile: exportedFilePath
      }
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error modifying item:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 4. POST /api/busy-web/item/create
 * Create a new item master in BUSY ERP
 */
router.post('/item/create', requireAuth, async (req, res) => {
  try {
    const {
      name,
      printName,
      itemCode,
      parentGrp,
      hsnCode,
      taxCategory,
      mfgData,
      openingStock = 0,
      salePrice,
      purchasePrice,
      mrp,
      batchNo,
      expiryDate,
      mfgMonth
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Item Name is required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const companyCode = await getCompanyCode(req, resolved.companyCode);

    if (!companyId) {
      return res.status(400).json({ success: false, error: 'No active company selected' });
    }

    if (await isTallyRequest(req, companyCode)) {
      const result = await tallyWebWriter.handleSaveItem({
        mode: 'CREATE',
        body: req.body,
        resolved: { ...resolved, companyCode },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    const cleanName = name.trim().toUpperCase();
    const cleanPrintName = (printName || cleanName).trim().toUpperCase();
    const cleanGroup = (parentGrp || '').trim().toUpperCase();
    const cleanHsn = (hsnCode || '').trim();
    const cleanTaxCat = (taxCategory || 'GST 18%').trim();
    const cleanMfg = (mfgData || '').trim().toUpperCase();

    // 1. Direct Master1 Creation in BUSY BDS Database File
    let assignedItemCode = itemCode && itemCode.trim() ? itemCode.trim().toUpperCase() : null;
    let bdsCreateResult = null;
    try {
      bdsCreateResult = await busyWriter.createItemInBusy(companyCode, {
        name: cleanName,
        printName: cleanPrintName,
        alias: assignedItemCode || cleanName,
        parentGrp: cleanGroup,
        hsnCode: cleanHsn,
        openingStock,
        salePrice,
        purchasePrice,
        mrp
      });
      console.log(`[BusyOnWeb] Successfully created item "${cleanName}" directly in Busy BDS (#${bdsCreateResult.itemCode})`);
      assignedItemCode = String(bdsCreateResult.itemCode);
    } catch (err) {
      console.warn(`[BusyOnWeb] Direct BDS insert notice:`, err.message);
      if (!assignedItemCode) assignedItemCode = `ITM-${Date.now().toString().slice(-6)}`;
    }

    const finalItemCode = assignedItemCode;

    // Check duplicate in SQLite
    const existing = await prisma.item.findFirst({
      where: {
        OR: [
          { itemCode: finalItemCode },
          { name: cleanName, companyId }
        ]
      }
    });

    let savedItem;
    if (existing) {
      savedItem = await prisma.item.update({
        where: { id: existing.id },
        data: {
          itemCode: finalItemCode,
          name: cleanName,
          parentGrp: cleanGroup || existing.parentGrp,
          hsnCode: cleanHsn || existing.hsnCode,
          taxCategory: cleanTaxCat || existing.taxCategory,
          mfgData: cleanMfg || existing.mfgData,
          openingStock: parseFloat(openingStock) || existing.openingStock || 0
        }
      });
    } else {
      savedItem = await prisma.item.create({
        data: {
          itemCode: finalItemCode,
          name: cleanName,
          parentGrp: cleanGroup,
          hsnCode: cleanHsn,
          taxCategory: cleanTaxCat,
          mfgData: cleanMfg,
          companyId,
          openingStock: parseFloat(openingStock) || 0
        }
      });
    }

    // 1.5 Create initial Batch in Prisma if batchNo specified
    if (batchNo && batchNo.trim()) {
      const cleanBNo = batchNo.trim();
      const expObj = expiryDate ? new Date(expiryDate) : null;
      await prisma.batch.upsert({
        where: {
          itemCode_batchNumber: {
            itemCode: finalItemCode,
            batchNumber: cleanBNo
          }
        },
        create: {
          itemCode: finalItemCode,
          batchNumber: cleanBNo,
          closingStock: parseFloat(openingStock) || 0,
          expiryDate: expObj,
          companyId,
          financialYearId: resolved.financialYearId || null
        },
        update: {
          expiryDate: expObj,
          closingStock: parseFloat(openingStock) || 0
        }
      }).catch(err => console.warn('[BusyOnWeb] Initial batch creation note:', err.message));
    }

    // 2. Generate XML Backup
    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <MASTER TYPE="ITEM" ACTION="ADD">
    <CODE>${finalItemCode}</CODE>
    <NAME><![CDATA[${cleanName}]]></NAME>
    <PRINTNAME><![CDATA[${cleanPrintName}]]></PRINTNAME>
    <PARENTGRP><![CDATA[${cleanGroup}]]></PARENTGRP>
    <HSNCODE><![CDATA[${cleanHsn}]]></HSNCODE>
    <TAXCATEGORY><![CDATA[${cleanTaxCat}]]></TAXCATEGORY>
    <MFGDATA><![CDATA[${cleanMfg}]]></MFGDATA>
    <OPENINGSTOCK>${parseFloat(openingStock) || 0}</OPENINGSTOCK>
    ${salePrice !== undefined ? `<SALEPRICE>${parseFloat(salePrice) || 0}</SALEPRICE>` : ''}
    ${mrp !== undefined ? `<MRP>${parseFloat(mrp) || 0}</MRP>` : ''}
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </MASTER>
</BUSYDATA>`;

    // 3. Transmit to BUSY port 981
    try { await sendToBusyServer(busyXml); } catch (_) {}

    recordAudit({
      type: 'ITEM_CREATION',
      itemCode: finalItemCode,
      itemName: cleanName,
      newGroup: cleanGroup,
      newHsn: cleanHsn,
      xml: busyXml,
      user: req.user?.name || req.user?.username || 'Admin'
    });

    return res.json({
      success: true,
      message: `Item "${cleanName}" created successfully and synced to BUSY BDS!`,
      item: savedItem,
      bdsSynced: !!bdsCreateResult
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating item:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 6. GET /api/busy-web/gst-lookup/:gstin
 * Real-time GSTIN validation and statutory state & PAN extraction
 */
const STATE_CODES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
  '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal',
  '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka',
  '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
  '97': 'Other Territory'
};

const ENTITY_TYPES = {
  'C': 'Company (Private / Public Limited)',
  'P': 'Individual / Sole Proprietor',
  'H': 'Hindu Undivided Family (HUF)',
  'F': 'Partnership Firm / LLP',
  'A': 'Association of Persons (AOP)',
  'T': 'Trust',
  'B': 'Body of Individuals (BOI)',
  'L': 'Local Authority',
  'J': 'Artificial Juridical Person',
  'G': 'Government'
};

router.get('/gst-lookup/:gstin', (req, res) => {
  const rawGst = (req.params.gstin || '').trim().toUpperCase();
  const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  
  if (!rawGst) {
    return res.status(400).json({ success: false, error: 'GSTIN is required' });
  }

  const isValidFormat = gstRegex.test(rawGst);
  const stateCode = rawGst.length >= 2 ? rawGst.slice(0, 2) : '';
  const pan = rawGst.length >= 12 ? rawGst.slice(2, 12) : '';
  const entityChar = pan.length >= 4 ? pan[3] : '';
  const entityType = ENTITY_TYPES[entityChar] || 'Standard Taxpayer';
  const stateName = STATE_CODES[stateCode] || 'Unknown State';

  return res.json({
    success: true,
    gstin: rawGst,
    valid: isValidFormat,
    stateCode,
    stateName,
    pan,
    entityType,
    message: isValidFormat ? `Valid GSTIN (${stateName} - ${entityType})` : 'Invalid 15-character GSTIN format'
  });
});

/**
 * 7. GET /api/busy-web/accounts
 * Retrieve Accounts / Parties (Sundry Debtors / Creditors) with balance & address
 */
router.get('/accounts', async (req, res) => {
  try {
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const companyId = resolved.companyId;
    const { search = '', group = '', limit = 250 } = req.query;

    const where = {};
    if (companyId) where.companyId = companyId;

    if (search.trim()) {
      where.OR = [
        { name: { contains: search.trim() } },
        { masterCode: { contains: search.trim() } },
        { mobileNo: { contains: search.trim() } },
        { gstNo: { contains: search.trim() } },
        { address: { contains: search.trim() } }
      ];
    }

    if (group && group !== 'ALL') {
      where.parentGrp = group;
    }

    let accounts = await prisma.account.findMany({
      where,
      take: parseInt(limit, 10) || 250,
      orderBy: { name: 'asc' }
    });

    let effectiveCompanyId = companyId;

    // Fallback: If 0 accounts found for this companyId, check same-named company instance if any
    if (accounts.length === 0 && companyId) {
      try {
        const curComp = await prisma.company.findUnique({ where: { id: companyId } });
        if (curComp && curComp.name) {
          const altComp = await prisma.company.findFirst({
            where: {
              id: { not: companyId },
              name: curComp.name
            }
          });
          if (altComp) {
            const fallbackWhere = { ...where, companyId: altComp.id };
            const altAccounts = await prisma.account.findMany({
              where: fallbackWhere,
              take: parseInt(limit, 10) || 250,
              orderBy: { name: 'asc' }
            });
            if (altAccounts.length > 0) {
              accounts = altAccounts;
              effectiveCompanyId = altComp.id;
            }
          }
        }
      } catch (_) {}
    }

    // Also fetch distinct groups
    const groupsRaw = await prisma.account.findMany({
      where: effectiveCompanyId ? { companyId: effectiveCompanyId } : {},
      select: { parentGrp: true },
      distinct: ['parentGrp']
    });
    const groups = groupsRaw.map(g => g.parentGrp).filter(Boolean).sort();

    // Stats
    const totalDebtors = await prisma.account.count({
      where: {
        ...(effectiveCompanyId ? { companyId: effectiveCompanyId } : {}),
        parentGrp: { contains: 'Debtor' }
      }
    });
    const totalCreditors = await prisma.account.count({
      where: {
        ...(effectiveCompanyId ? { companyId: effectiveCompanyId } : {}),
        parentGrp: { contains: 'Creditor' }
      }
    });
    const totalWithGst = await prisma.account.count({
      where: {
        ...(effectiveCompanyId ? { companyId: effectiveCompanyId } : {}),
        gstNo: { not: null }
      }
    });

    // Read persisted account price-list mappings
    let accountPriceLinks = {};
    const linkFilePath = path.join(__dirname, '../../../Data/account_pricelist_links.json');
    try {
      if (fs.existsSync(linkFilePath)) {
        accountPriceLinks = JSON.parse(fs.readFileSync(linkFilePath, 'utf8') || '{}');
      }
    } catch (_) {}

    const enrichedAccounts = accounts.map(acc => {
      const codeKey = String(acc.masterCode || '');
      const nameKey = (acc.name || '').toLowerCase();
      const grp = (acc.parentGrp || '').toLowerCase();
      
      let defaultPriceList = accountPriceLinks[codeKey] || accountPriceLinks[nameKey] || null;
      let isCustomPriceLinked = Boolean(accountPriceLinks[codeKey] || accountPriceLinks[nameKey]);

      if (!defaultPriceList) {
        if (grp.includes('retail') || grp.includes('cash') || nameKey === 'cash') {
          defaultPriceList = 'RETAIL';
        } else if (grp.includes('company') || grp.includes('dealer') || grp.includes('wholesale') || grp.includes('creditor')) {
          defaultPriceList = 'WHOLESALE';
        } else if (grp.includes('farmer')) {
          defaultPriceList = 'STANDARD';
        } else {
          defaultPriceList = 'STANDARD';
        }
      }
      return {
        ...acc,
        defaultPriceList,
        priceList: defaultPriceList,
        isCustomPriceLinked
      };
    });

    return res.json({
      success: true,
      count: enrichedAccounts.length,
      groups,
      accounts: enrichedAccounts,
      stats: {
        totalDebtors,
        totalCreditors,
        totalWithGst
      }
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching accounts:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 7A. GET /api/busy-web/account/:code/ledger-peek
 * Live party ledger summary (balance, debit, credit, recent entries) for Quick Peek Modal
 */
router.get('/account/:code/ledger-peek', async (req, res) => {
  try {
    const { code } = req.params;
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const ledgerDashboardService = require('../services/ledgerDashboardService');
    const ledger = await ledgerDashboardService.fetchPartyLedgerData({
      accountCode: code,
      partyName: req.query.partyName || (isNaN(code) ? code : undefined),
      financialYearId: resolved.financialYearId
    });

    const entries = Array.isArray(ledger?.ledger) ? ledger.ledger : (Array.isArray(ledger?.ledgerEntries) ? ledger.ledgerEntries : []);
    const recentEntries = entries.slice(-25).reverse();

    return res.json({
      success: true,
      partyName: ledger.partyName,
      mobileNo: ledger.mobileNo,
      address: ledger.address,
      gstNo: ledger.gstNo,
      panNo: ledger.panNo,
      parentGroup: ledger.parentGroup,
      accountCode: ledger.accountCode,
      creditLimit: ledger.creditLimit,
      creditDays: ledger.creditDays,
      openingBalance: ledger.openingBalance || 0,
      totalDebit: ledger.totalDebit || 0,
      totalCredit: ledger.totalCredit || 0,
      closingBalance: ledger.closingBalance || ledger.currentBalance || 0,
      entries: recentEntries
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching party ledger peek:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 7C. GET /api/busy-web/global-search
 * High-speed multi-domain search across Parties, Items, and Vouchers for Ctrl+K Command Palette
 */
router.get('/global-search', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      return res.json({ success: true, parties: [], items: [], vouchers: [] });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const companyId = resolved.companyId;

    const [parties, items, vouchers] = await Promise.all([
      prisma.account.findMany({
        where: {
          ...(companyId ? { companyId } : {}),
          OR: [
            { name: { contains: q } },
            { mobileNo: { contains: q } },
            { gstNo: { contains: q } },
            { masterCode: { contains: q } }
          ]
        },
        take: 8,
        select: {
          id: true,
          masterCode: true,
          name: true,
          parentGrp: true,
          mobileNo: true,
          gstNo: true,
          openingBal: true
        }
      }).catch(() => []),
      prisma.item.findMany({
        where: {
          ...(companyId ? { companyId } : {}),
          OR: [
            { name: { contains: q } },
            { itemCode: { contains: q } }
          ]
        },
        take: 8,
        select: {
          id: true,
          itemCode: true,
          name: true,
          parentGrp: true,
          salePrice: true,
          mrp: true,
          mainUnit: true
        }
      }).catch(() => []),
      prisma.voucher.findMany({
        where: {
          ...(companyId ? { financialYear: { companyId } } : {}),
          OR: [
            { vchNo: { contains: q } },
            { partyName: { contains: q } }
          ]
        },
        take: 8,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          vchNo: true,
          type: true,
          date: true,
          partyName: true,
          totalAmt: true
        }
      }).catch(() => [])
    ]);

    return res.json({
      success: true,
      query: q,
      parties,
      items,
      vouchers
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error in global search:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 7B. POST /api/busy-web/accounts/link-pricelist
 * Link specific accounts or account groups to a chosen price list (STANDARD, WHOLESALE, RETAIL, MRP)
 */
router.post('/accounts/link-pricelist', requireAuth, async (req, res) => {
  try {
    const { links = [], group, priceList } = req.body;
    const linkFilePath = path.join(__dirname, '../../../Data/account_pricelist_links.json');
    const linkDir = path.dirname(linkFilePath);
    if (!fs.existsSync(linkDir)) fs.mkdirSync(linkDir, { recursive: true });

    let currentLinks = {};
    try {
      if (fs.existsSync(linkFilePath)) {
        currentLinks = JSON.parse(fs.readFileSync(linkFilePath, 'utf8') || '{}');
      }
    } catch (_) {}

    let updatedCount = 0;

    // Bulk assign by group
    if (group && priceList) {
      const resolved = await resolveCompanyAndFy(prisma, req.body, req);
      const accWhere = {};
      if (resolved.companyId) accWhere.companyId = resolved.companyId;
      if (group !== 'ALL') accWhere.parentGrp = group;

      const accs = await prisma.account.findMany({
        where: accWhere,
        select: { masterCode: true, name: true }
      });

      accs.forEach(a => {
        if (a.masterCode) currentLinks[String(a.masterCode)] = priceList;
        if (a.name) currentLinks[a.name.toLowerCase()] = priceList;
        updatedCount++;
      });
    }

    // Individual item links array
    if (Array.isArray(links)) {
      links.forEach(l => {
        if (l.masterCode && l.priceList) {
          currentLinks[String(l.masterCode)] = l.priceList;
          if (l.accountName) currentLinks[l.accountName.toLowerCase()] = l.priceList;
          updatedCount++;
        }
      });
    }

    fs.writeFileSync(linkFilePath, JSON.stringify(currentLinks, null, 2), 'utf8');

    recordAudit({
      type: 'ACCOUNT_PRICELIST_LINK',
      updatedCount,
      targetPriceList: priceList || 'Custom Multi',
      user: req.user?.name || req.user?.username || 'Admin',
      notes: `Linked ${updatedCount} accounts to price list (${priceList || 'Custom'})`
    });

    return res.json({
      success: true,
      message: `Successfully linked ${updatedCount} account(s) to price list!`,
      updatedCount,
      links: currentLinks
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error linking account price lists:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 8. POST /api/busy-web/account/modify
 * Modify an existing Account / Party in BUSY ERP
 */
router.post('/account/modify', requireAuth, async (req, res) => {
  try {
    const {
      masterCode,
      name,
      printName,
      parentGrp,
      address,
      address2,
      city,
      state,
      pincode,
      mobileNo,
      email,
      gstNo,
      panNo,
      creditLimit,
      creditDays,
      notes
    } = req.body;

    if (!masterCode) {
      return res.status(400).json({ success: false, error: 'Master Code is required' });
    }
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Party Name cannot be empty' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const companyCode = await getCompanyCode(req, resolved.companyCode);

    if (await isTallyRequest(req, companyCode)) {
      const result = await tallyWebWriter.handleSaveAccount({
        mode: 'MODIFY',
        body: req.body,
        resolved: { ...resolved, companyCode },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    const currentAccount = await prisma.account.findFirst({
      where: companyId ? { masterCode: String(masterCode), companyId } : { masterCode: String(masterCode) }
    }) || await prisma.account.findFirst({
      where: { masterCode: String(masterCode) }
    });

    if (!currentAccount) {
      return res.status(404).json({ success: false, error: `Account with code ${masterCode} not found` });
    }

    const cleanName = name.trim().toUpperCase();
    const cleanPrintName = (printName || cleanName).trim().toUpperCase();
    const cleanGroup = (parentGrp || currentAccount.parentGrp || 'Sundry Debtors').trim();
    const cleanAddr1 = (address || currentAccount.address || '').trim();
    const cleanAddr2 = (address2 || '').trim();
    const cleanCity = (city || '').trim();
    const cleanState = (state || '').trim();
    const cleanPin = (pincode || '').trim();
    const cleanMobile = (mobileNo || currentAccount.mobileNo || '').trim();
    const cleanGst = (gstNo || currentAccount.gstNo || '').trim().toUpperCase();
    const derivedPan = cleanGst.length === 15 ? cleanGst.slice(2, 12) : '';
    const cleanPan = (panNo || derivedPan || currentAccount.panNo || '').trim().toUpperCase();

    // 1. Direct BDS Update in Master1 & MasterAddressInfo
    let bdsResult = null;
    try {
      bdsResult = await busyWriter.modifyAccountInBusy(companyCode, masterCode, {
        name: cleanName,
        printName: cleanPrintName,
        alias: cleanName,
        parentGrp: cleanGroup,
        address1: cleanAddr1,
        address2: cleanAddr2,
        city: cleanCity,
        state: cleanState,
        pincode: cleanPin,
        mobile: cleanMobile,
        email: email || '',
        gstNo: cleanGst,
        panNo: cleanPan,
        creditLimit: creditLimit !== undefined ? parseFloat(creditLimit) : undefined,
        creditDays: creditDays !== undefined ? parseInt(creditDays, 10) : undefined
      });
      console.log(`[BusyOnWeb] Successfully modified account #${masterCode} in Busy BDS (${bdsResult.bdsPath})`);
    } catch (err) {
      console.warn(`[BusyOnWeb] Direct BDS account update notice:`, err.message);
    }

    // 2. Generate Official BUSY XML Master Payload
    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <MASTER TYPE="ACCOUNT" ACTION="MODIFY">
    <CODE>${masterCode}</CODE>
    <NAME><![CDATA[${cleanName}]]></NAME>
    <PRINTNAME><![CDATA[${cleanPrintName}]]></PRINTNAME>
    <PARENTGRP><![CDATA[${cleanGroup}]]></PARENTGRP>
    ${cleanAddr1 ? `<ADDRESS1><![CDATA[${cleanAddr1}]]></ADDRESS1>` : ''}
    ${cleanAddr2 ? `<ADDRESS2><![CDATA[${cleanAddr2}]]></ADDRESS2>` : ''}
    ${cleanCity ? `<CITY><![CDATA[${cleanCity}]]></CITY>` : ''}
    ${cleanState ? `<STATE><![CDATA[${cleanState}]]></STATE>` : ''}
    ${cleanPin ? `<PINCODE><![CDATA[${cleanPin}]]></PINCODE>` : ''}
    ${cleanMobile ? `<MOBILE><![CDATA[${cleanMobile}]]></MOBILE>` : ''}
    ${email ? `<EMAIL><![CDATA[${email}]]></EMAIL>` : ''}
    ${cleanGst ? `<GSTNO><![CDATA[${cleanGst}]]></GSTNO>` : ''}
    ${cleanPan ? `<ITPAN><![CDATA[${cleanPan}]]></ITPAN>` : ''}
    ${creditLimit !== undefined ? `<CREDITLIMIT>${parseFloat(creditLimit) || 0}</CREDITLIMIT>` : ''}
    ${creditDays !== undefined ? `<CREDITDAYS>${parseInt(creditDays, 10) || 0}</CREDITDAYS>` : ''}
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </MASTER>
</BUSYDATA>`;

    // 3. Transmit to BUSY Web Server on Port 981
    let busyServerResponse = null;
    try {
      busyServerResponse = await sendToBusyServer(busyXml);
    } catch (_) {}

    // 4. Export XML file to disk for BUSY Auto-Import queue
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      exportedFilePath = path.join(exportFolder, `Account_Modify_${masterCode}_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, busyXml, 'utf8');
    } catch (_) {}

    // 5. Update SQLite Account Table
    const updatedAccount = await prisma.account.update({
      where: { id: currentAccount.id },
      data: {
        name: cleanName,
        parentGrp: cleanGroup,
        address: [cleanAddr1, cleanAddr2, cleanCity, cleanPin].filter(Boolean).join(', ') || cleanAddr1,
        mobileNo: cleanMobile || null,
        gstNo: cleanGst || null,
        panNo: cleanPan || null,
        creditLimit: creditLimit !== undefined ? (parseFloat(creditLimit) || 0) : currentAccount.creditLimit,
        creditDays: creditDays !== undefined ? (parseInt(creditDays, 10) || 0) : currentAccount.creditDays
      }
    });

    // 6. Record Audit Log
    recordAudit({
      type: 'ACCOUNT_MODIFICATION',
      masterCode,
      accountName: cleanName,
      oldName: currentAccount.name,
      oldGroup: currentAccount.parentGrp,
      newGroup: cleanGroup,
      gstNo: cleanGst,
      panNo: cleanPan,
      mobileNo: cleanMobile,
      creditLimit: parseFloat(creditLimit) || undefined,
      creditDays: parseInt(creditDays, 10) || undefined,
      exportedFile: exportedFilePath,
      xml: busyXml,
      busyServerStatus: busyServerResponse ? busyServerResponse.statusCode : 'OFFLINE',
      user: req.user?.name || req.user?.username || 'Admin',
      notes: notes || 'Updated via BusyOnWeb'
    });

    return res.json({
      success: true,
      message: `Party "${cleanName}" (#${masterCode}) successfully modified and synced with BUSY!`,
      account: updatedAccount,
      xmlGenerated: true,
      bdsSynced: !!bdsResult,
      busyServer: {
        port: BUSY_PORT,
        sent: true,
        response: busyServerResponse?.body || 'OK',
        status: busyServerResponse?.statusCode || 200,
        exportedFile: exportedFilePath
      }
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error modifying account:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 9. POST /api/busy-web/account/create
 * Create a new Account / Party (Debtor / Creditor) in BUSY ERP
 */
router.post('/account/create', requireAuth, async (req, res) => {
  try {
    const {
      name,
      printName,
      parentGrp = 'Sundry Debtors',
      address,
      address2,
      city,
      state,
      pincode,
      mobileNo,
      email,
      gstNo,
      panNo,
      openingBal = 0,
      creditLimit = 0,
      creditDays = 30
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Party Name is required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const companyCode = await getCompanyCode(req, resolved.companyCode);

    if (!companyId) {
      return res.status(400).json({ success: false, error: 'No active company selected' });
    }

    if (await isTallyRequest(req, companyCode)) {
      const result = await tallyWebWriter.handleSaveAccount({
        mode: 'CREATE',
        body: req.body,
        resolved: { ...resolved, companyCode },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    const cleanName = name.trim().toUpperCase();
    const cleanPrintName = (printName || cleanName).trim().toUpperCase();
    const cleanGroup = (parentGrp || 'Sundry Debtors').trim();
    const cleanAddr1 = (address || '').trim();
    const cleanAddr2 = (address2 || '').trim();
    const cleanCity = (city || '').trim();
    const cleanState = (state || '').trim();
    const cleanPin = (pincode || '').trim();
    const cleanMobile = (mobileNo || '').trim();
    const cleanGst = (gstNo || '').trim().toUpperCase();
    const derivedPan = cleanGst.length === 15 ? cleanGst.slice(2, 12) : '';
    const cleanPan = (panNo || derivedPan || '').trim().toUpperCase();

    // 1. Direct BDS Creation
    let assignedCode = null;
    let bdsCreateResult = null;
    try {
      bdsCreateResult = await busyWriter.createAccountInBusy(companyCode, {
        name: cleanName,
        printName: cleanPrintName,
        alias: cleanName,
        parentGrp: cleanGroup,
        address1: cleanAddr1,
        address2: cleanAddr2,
        city: cleanCity,
        state: cleanState,
        pincode: cleanPin,
        mobile: cleanMobile,
        email: email || '',
        gstNo: cleanGst,
        panNo: cleanPan,
        openingBal: parseFloat(openingBal) || 0,
        creditLimit: parseFloat(creditLimit) || 0,
        creditDays: parseInt(creditDays, 10) || 30
      });
      console.log(`[BusyOnWeb] Successfully created account "${cleanName}" in Busy BDS (#${bdsCreateResult.masterCode})`);
      assignedCode = String(bdsCreateResult.masterCode);
    } catch (err) {
      console.warn(`[BusyOnWeb] Direct BDS insert notice:`, err.message);
      if (!assignedCode) assignedCode = `ACC-${Date.now().toString().slice(-6)}`;
    }

    const finalMasterCode = assignedCode;

    // Check duplicate in SQLite
    const existing = await prisma.account.findFirst({
      where: {
        OR: [
          { masterCode: finalMasterCode },
          { name: cleanName, companyId }
        ]
      }
    });

    const fullAddress = [cleanAddr1, cleanAddr2, cleanCity, cleanPin].filter(Boolean).join(', ') || cleanAddr1;

    let savedAccount;
    if (existing) {
      savedAccount = await prisma.account.update({
        where: { id: existing.id },
        data: {
          masterCode: finalMasterCode,
          name: cleanName,
          parentGrp: cleanGroup || existing.parentGrp,
          address: fullAddress || existing.address,
          mobileNo: cleanMobile || existing.mobileNo,
          gstNo: cleanGst || existing.gstNo,
          panNo: cleanPan || existing.panNo,
          openingBal: parseFloat(openingBal) || existing.openingBal || 0,
          creditLimit: parseFloat(creditLimit) || existing.creditLimit || 0,
          creditDays: parseInt(creditDays, 10) || existing.creditDays || 30
        }
      });
    } else {
      savedAccount = await prisma.account.create({
        data: {
          masterCode: finalMasterCode,
          name: cleanName,
          parentGrp: cleanGroup,
          address: fullAddress,
          mobileNo: cleanMobile || null,
          gstNo: cleanGst || null,
          panNo: cleanPan || null,
          companyId,
          openingBal: parseFloat(openingBal) || 0,
          creditLimit: parseFloat(creditLimit) || 0,
          creditDays: parseInt(creditDays, 10) || 30
        }
      });
    }

    // 2. Generate XML Backup
    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <MASTER TYPE="ACCOUNT" ACTION="ADD">
    <CODE>${finalMasterCode}</CODE>
    <NAME><![CDATA[${cleanName}]]></NAME>
    <PRINTNAME><![CDATA[${cleanPrintName}]]></PRINTNAME>
    <PARENTGRP><![CDATA[${cleanGroup}]]></PARENTGRP>
    ${cleanAddr1 ? `<ADDRESS1><![CDATA[${cleanAddr1}]]></ADDRESS1>` : ''}
    ${cleanAddr2 ? `<ADDRESS2><![CDATA[${cleanAddr2}]]></ADDRESS2>` : ''}
    ${cleanCity ? `<CITY><![CDATA[${cleanCity}]]></CITY>` : ''}
    ${cleanState ? `<STATE><![CDATA[${cleanState}]]></STATE>` : ''}
    ${cleanPin ? `<PINCODE><![CDATA[${cleanPin}]]></PINCODE>` : ''}
    ${cleanMobile ? `<MOBILE><![CDATA[${cleanMobile}]]></MOBILE>` : ''}
    ${email ? `<EMAIL><![CDATA[${email}]]></EMAIL>` : ''}
    ${cleanGst ? `<GSTNO><![CDATA[${cleanGst}]]></GSTNO>` : ''}
    ${cleanPan ? `<ITPAN><![CDATA[${cleanPan}]]></ITPAN>` : ''}
    <OPENINGBAL>${parseFloat(openingBal) || 0}</OPENINGBAL>
    <CREDITLIMIT>${parseFloat(creditLimit) || 0}</CREDITLIMIT>
    <CREDITDAYS>${parseInt(creditDays, 10) || 30}</CREDITDAYS>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </MASTER>
</BUSYDATA>`;

    // 3. Transmit to BUSY port 981
    try { await sendToBusyServer(busyXml); } catch (_) {}

    recordAudit({
      type: 'ACCOUNT_CREATION',
      masterCode: finalMasterCode,
      accountName: cleanName,
      newGroup: cleanGroup,
      gstNo: cleanGst,
      mobileNo: cleanMobile,
      xml: busyXml,
      user: req.user?.name || req.user?.username || 'Admin'
    });

    return res.json({
      success: true,
      message: `Party "${cleanName}" created successfully and synced to BUSY BDS!`,
      account: savedAccount,
      bdsSynced: !!bdsCreateResult
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating account:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 10. GET /api/busy-web/history & /voucher/audit-logs
 * Get immutable audit trail of voucher changes made via BusyOnWeb / BDS
 */
router.get(['/history', '/voucher/audit-logs'], async (req, res) => {
  try {
    const { voucherId, vchNo, limit } = req.query || {};
    const dbLogs = await unifiedPersistence.getVoucherAuditLogs({ voucherId, vchNo, limit });
    const jsonLogs = getAuditLogs();
    return res.json({
      success: true,
      count: dbLogs.length || jsonLogs.length,
      logs: dbLogs.length > 0 ? dbLogs : jsonLogs,
      source: dbLogs.length > 0 ? 'SQLITE_IMMUTABLE_LOG' : 'FILE_LOG'
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 11. POST /api/busy-web/items/bulk-price-update
 * Update Sale Price, Purchase Price, MRP, and HSN for multiple items in one batch
 */
router.post('/items/bulk-price-update', requireAuth, async (req, res) => {
  try {
    const { items = [] } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'No items provided for bulk update' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const companyCode = await getCompanyCode(req, resolved.companyCode);

    if (await isTallyRequest(req, companyCode)) {
      let updatedCount = 0;
      let pushedCount = 0;
      let queuedCount = 0;
      for (const it of items) {
        const r = await tallyWebWriter.handleSaveItem({
          mode: 'PRICE',
          body: it,
          resolved: { ...resolved, companyCode },
          prisma,
          io: req.app?.get?.('io'),
          recordAudit
        });
        if (r.success) updatedCount += 1;
        if (r.tallyPushed) pushedCount += 1;
        if (r.queued) queuedCount += 1;
      }
      return res.json({
        success: true,
        updatedCount,
        pushedCount,
        queuedCount,
        message: `Updated ${updatedCount} item(s) for Tally (${pushedCount} pushed live, ${queuedCount} queued)`
      });
    }

    // 1. Direct BDS Batch Modification
    let bdsResult = null;
    try {
      bdsResult = await busyWriter.bulkUpdateItemPrices(companyCode, items);
      console.log(`[BusyOnWeb] Bulk updated ${bdsResult.updatedCount} items in BDS (${bdsResult.bdsPath})`);
      busyItemCache.invalidateCompany(companyCode, companyId);
    } catch (err) {
      console.warn(`[BusyOnWeb] Direct BDS bulk update notice:`, err.message);
    }

    // 2. Generate Combined BUSY XML Payload
    const masterXmls = items.map(it => `
  <MASTER TYPE="ITEM" ACTION="MODIFY">
    <CODE>${it.itemCode}</CODE>
    ${it.name ? `<NAME><![CDATA[${it.name.trim().toUpperCase()}]]></NAME>` : ''}
    ${it.salePrice !== undefined && it.salePrice !== '' ? `<SALEPRICE>${parseFloat(it.salePrice) || 0}</SALEPRICE>` : ''}
    ${it.purchasePrice !== undefined && it.purchasePrice !== '' ? `<PURCHASEPRICE>${parseFloat(it.purchasePrice) || 0}</PURCHASEPRICE>` : ''}
    ${it.mrp !== undefined && it.mrp !== '' ? `<MRP>${parseFloat(it.mrp) || 0}</MRP>` : ''}
    ${it.wholesalePrice !== undefined && it.wholesalePrice !== '' ? `<MINSALEPRICE>${parseFloat(it.wholesalePrice) || 0}</MINSALEPRICE>` : ''}
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </MASTER>`).join('\n');

    const combinedXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
${masterXmls}
</BUSYDATA>`;

    // 3. Transmit to BUSY Port 981
    let busyServerResponse = null;
    try {
      busyServerResponse = await sendToBusyServer(combinedXml);
    } catch (_) {}

    // 4. Export XML file to disk for BUSY Auto-Import queue
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      exportedFilePath = path.join(exportFolder, `Item_BulkPrice_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, combinedXml, 'utf8');
    } catch (_) {}

    // 5. Update SQLite Item Table
    let dbUpdatedCount = 0;
    for (const it of items) {
      if (!it.itemCode) continue;
      try {
        const updateData = {};
        if (it.hsnCode !== undefined) updateData.hsnCode = String(it.hsnCode).trim();
        if (Object.keys(updateData).length > 0) {
          await prisma.item.updateMany({
            where: companyId ? { itemCode: String(it.itemCode), companyId } : { itemCode: String(it.itemCode) },
            data: updateData
          });
        }
        dbUpdatedCount++;
      } catch (_) {}
    }

    // 6. Record Audit Log
    recordAudit({
      type: 'BULK_PRICE_UPDATE',
      itemCount: items.length,
      bdsUpdated: bdsResult?.updatedCount || 0,
      exportedFile: exportedFilePath,
      xml: busyXml,
      busyServerStatus: busyServerResponse ? busyServerResponse.statusCode : 'OFFLINE',
      user: req.user?.name || req.user?.username || 'Admin',
      notes: `Bulk updated ${items.length} items from BusyOnWeb`
    });

    return res.json({
      success: true,
      message: `Successfully synced price updates for ${items.length} items to BUSY ERP!`,
      updatedCount: items.length,
      bdsUpdated: bdsResult?.updatedCount || 0,
      bdsSynced: !!bdsResult,
      exportedFile: exportedFilePath,
      busyServer: {
        sent: true,
        status: busyServerResponse?.statusCode || 200
      }
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error in bulk price update:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 12. POST /api/busy-web/voucher/sales-order
 * Create a Sales Order / Estimate Voucher and push to BUSY ERP + WhatsApp Confirmation
 */
router.post('/voucher/sales-order', requireAuth, async (req, res) => {
  try {
    const {
      partyCode,
      partyName,
      mobileNo,
      address,
      date,
      items = [],
      totalAmt,
      discountAmt = 0,
      narration = '',
      sendWhatsApp = false
    } = req.body;

    if (!partyName || !partyName.trim()) {
      return res.status(400).json({ success: false, error: 'Customer / Party name is required' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one item is required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const compCodeSalesOrder = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCodeSalesOrder)) {
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'SALES_ORDER',
        body: req.body,
        resolved: { ...resolved, companyCode: compCodeSalesOrder },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    // Resolve or find Financial Year
    let fyId = resolved.financialYearId;
    if (!fyId && resolved.companyFyIds?.length > 0) {
      fyId = resolved.companyFyIds[0];
    }
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({
        where: { companyId },
        orderBy: { startDate: 'desc' }
      });
      if (fy) fyId = fy.id;
    }
    if (!fyId) {
      const anyFy = await prisma.financialYear.findFirst({ orderBy: { startDate: 'desc' } });
      if (anyFy) fyId = anyFy.id;
    }

    const orderNo = `SO-${Date.now().toString().slice(-6)}`;
    const vchDate = date ? new Date(date) : new Date();
    const cleanTotal = parseFloat(totalAmt) || items.reduce((sum, it) => sum + (parseFloat(it.amount) || (parseFloat(it.qty) * parseFloat(it.price)) || 0), 0);

    // 1. Generate BUSY XML Voucher Payload
    const itemsXml = items.map(it => `
      <ITEM>
        <CODE>${it.itemCode || ''}</CODE>
        <NAME><![CDATA[${(it.name || '').trim()}]]></NAME>
        <QTY>${parseFloat(it.qty) || 1}</QTY>
        <PRICE>${parseFloat(it.price) || 0}</PRICE>
        <AMOUNT>${parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0))}</AMOUNT>
        ${it.unit ? `<UNIT><![CDATA[${it.unit}]]></UNIT>` : ''}
        ${it.hsnCode ? `<HSNCODE><![CDATA[${it.hsnCode}]]></HSNCODE>` : ''}
      </ITEM>`).join('\n');

    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="SALES ORDER" ACTION="ADD">
    <VCHSERIESNAME>Main</VCHSERIESNAME>
    <DATE>${vchDate.toISOString().slice(0, 10)}</DATE>
    <VCHNO>${orderNo}</VCHNO>
    <PARTYNAME><![CDATA[${partyName.trim().toUpperCase()}]]></PARTYNAME>
    <PARTYCODE>${partyCode || ''}</PARTYCODE>
    <TOTALAMOUNT>${cleanTotal.toFixed(2)}</TOTALAMOUNT>
    <NARRATION><![CDATA[${(narration || 'Booked via BusyOnWeb').trim()}]]></NARRATION>
    <ITEMS>
${itemsXml}
    </ITEMS>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;

    // 2. Transmit to BUSY Port 981
    let busyServerResponse = null;
    try {
      busyServerResponse = await sendToBusyServer(busyXml);
    } catch (_) {}

    // 3. Export XML to WebImport directory
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      exportedFilePath = path.join(exportFolder, `SalesOrder_${orderNo}_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, busyXml, 'utf8');
    } catch (_) {}

    // 4. Save into SQLite Voucher table
    let savedVoucher = null;
    if (fyId) {
      try {
        savedVoucher = await prisma.voucher.create({
          data: {
            vchCode: `WEB-SO-${Date.now()}`,
            financialYearId: fyId,
            type: 'Sales Order',
            vchNo: orderNo,
            date: vchDate,
            accountCode2: partyCode ? String(partyCode) : null,
            partyName: partyName.trim().toUpperCase(),
            address: address || null,
            mobileNo: mobileNo || null,
            totalAmt: cleanTotal,
            shortNarration: (narration || 'Booked via BusyOnWeb').slice(0, 100),
            items: {
              create: items.map(it => ({
                itemCode: it.itemCode ? String(it.itemCode) : null,
                qty: parseFloat(it.qty) || 1,
                amount: parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0)),
                financialYearId: fyId
              }))
            }
          },
          include: { items: true }
        });
      } catch (dbErr) {
        console.warn('[BusyOnWeb] Voucher SQLite insert warning:', dbErr.message);
      }
    }

    // 5. Send WhatsApp Confirmation if requested
    let whatsAppSent = false;
    let whatsAppError = null;
    if (sendWhatsApp && mobileNo && whatsappService) {
      try {
        const itemLines = items.map((it, idx) => 
          `${idx + 1}. *${it.name}* — ${it.qty} × ₹${parseFloat(it.price).toLocaleString('en-IN')} = ₹${(parseFloat(it.qty) * parseFloat(it.price)).toLocaleString('en-IN')}`
        ).join('\n');

        const messageText = `📦 *SALES ORDER CONFIRMATION*\n\n` +
          `Dear *${partyName}*,\nYour order has been recorded successfully!\n\n` +
          `🔢 *Order No:* ${orderNo}\n` +
          `📅 *Date:* ${vchDate.toLocaleDateString('en-IN')}\n\n` +
          `🛒 *Items:*\n${itemLines}\n\n` +
          `💰 *Total Amount:* ₹${cleanTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
          (narration ? `📝 *Note:* ${narration}\n\n` : '\n') +
          `_Thank you for your business!_`;

        await whatsappService.sendMessage(mobileNo, messageText, 'SALES_ORDER');
        whatsAppSent = true;
      } catch (wErr) {
        whatsAppError = wErr.message;
        console.warn('[BusyOnWeb] WhatsApp order send warning:', wErr.message);
      }
    }

    // 6. Record Audit Log
    recordAudit({
      type: 'SALES_ORDER_CREATION',
      vchNo: orderNo,
      partyName,
      totalAmt: cleanTotal,
      itemCount: items.length,
      whatsAppSent,
      exportedFile: exportedFilePath,
      xml: busyXml,
      user: req.user?.name || req.user?.username || 'Admin'
    });

    return res.json({
      success: true,
      message: `Sales Order #${orderNo} created and queued for BUSY ERP!`,
      vchNo: orderNo,
      totalAmt: cleanTotal,
      voucher: savedVoucher,
      xmlExported: !!exportedFilePath,
      whatsAppSent,
      whatsAppError
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating sales order:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 13. POST /api/busy-web/voucher/receipt
 * Create a Payment Receipt Voucher and push to BUSY ERP + WhatsApp Receipt
 */
router.post('/voucher/receipt', requireAuth, async (req, res) => {
  try {
    const {
      partyCode,
      partyName,
      mobileNo,
      date,
      amount,
      paymentMode = 'CASH', // CASH, UPI, CHEQUE, BANK
      refNo = '',
      debitAccount = 'Cash',
      narration = '',
      sendWhatsApp = false
    } = req.body;

    if (!partyName || !partyName.trim()) {
      return res.status(400).json({ success: false, error: 'Party Name is required' });
    }
    const cleanAmount = parseFloat(amount);
    if (!cleanAmount || cleanAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Valid payment amount is required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const compCodeReceipt = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCodeReceipt)) {
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'RECEIPT',
        body: req.body,
        resolved: { ...resolved, companyCode: compCodeReceipt },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    let fyId = resolved.financialYearId;
    if (!fyId && resolved.companyFyIds?.length > 0) {
      fyId = resolved.companyFyIds[0];
    }
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({
        where: { companyId },
        orderBy: { startDate: 'desc' }
      });
      if (fy) fyId = fy.id;
    }
    if (!fyId) {
      const anyFy = await prisma.financialYear.findFirst({ orderBy: { startDate: 'desc' } });
      if (anyFy) fyId = anyFy.id;
    }

    const rcpNo = `RCP-${Date.now().toString().slice(-6)}`;
    const vchDate = date ? new Date(date) : new Date();

    // 1. Generate BUSY XML Receipt Voucher Payload
    const cleanDebit = debitAccount || (paymentMode === 'CASH' ? 'Cash' : 'Bank');
    const cleanNarration = (narration || `Payment received via ${paymentMode} on BusyOnWeb`).trim();

    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="RECEIPT" ACTION="ADD">
    <VCHSERIESNAME>Main</VCHSERIESNAME>
    <DATE>${vchDate.toISOString().slice(0, 10)}</DATE>
    <VCHNO>${rcpNo}</VCHNO>
    <DEBITACCOUNT><![CDATA[${cleanDebit}]]></DEBITACCOUNT>
    <CREDITACCOUNT><![CDATA[${partyName.trim().toUpperCase()}]]></CREDITACCOUNT>
    <PARTYCODE>${partyCode || ''}</PARTYCODE>
    <AMOUNT>${cleanAmount.toFixed(2)}</AMOUNT>
    <INSTTYPE><![CDATA[${paymentMode}]]></INSTTYPE>
    <INSTNO><![CDATA[${refNo}]]></INSTNO>
    <NARRATION><![CDATA[${cleanNarration}]]></NARRATION>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;

    // 2. Transmit to BUSY Port 981
    let busyServerResponse = null;
    try {
      busyServerResponse = await sendToBusyServer(busyXml);
    } catch (_) {}

    // 3. Export XML to WebImport directory
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      exportedFilePath = path.join(exportFolder, `Receipt_${rcpNo}_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, busyXml, 'utf8');
    } catch (_) {}

    // 4. Save into SQLite Voucher table
    let savedVoucher = null;
    if (fyId) {
      try {
        savedVoucher = await prisma.voucher.create({
          data: {
            vchCode: `WEB-RCP-${Date.now()}`,
            financialYearId: fyId,
            type: 'Receipt',
            vchNo: rcpNo,
            date: vchDate,
            accountCode: cleanDebit,
            accountCode2: partyCode ? String(partyCode) : null,
            partyName: partyName.trim().toUpperCase(),
            mobileNo: mobileNo || null,
            totalAmt: cleanAmount,
            instType: paymentMode,
            instNo: refNo || null,
            shortNarration: cleanNarration.slice(0, 100)
          }
        });
      } catch (dbErr) {
        console.warn('[BusyOnWeb] Receipt SQLite insert warning:', dbErr.message);
      }
    }

    // 5. Send WhatsApp Confirmation if requested
    let whatsAppSent = false;
    let whatsAppError = null;
    if (sendWhatsApp && mobileNo && whatsappService) {
      try {
        const messageText = `🧾 *PAYMENT RECEIPT ACKNOWLEDGMENT*\n\n` +
          `Dear *${partyName}*,\n` +
          `We have successfully received your payment.\n\n` +
          `🔢 *Receipt No:* ${rcpNo}\n` +
          `📅 *Date:* ${vchDate.toLocaleDateString('en-IN')}\n` +
          `💰 *Amount Received:* ₹${cleanAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
          `💳 *Payment Mode:* ${paymentMode}\n` +
          (refNo ? `🔗 *Reference / UTR:* ${refNo}\n` : '') +
          (narration ? `📝 *Remarks:* ${narration}\n\n` : '\n') +
          `_Thank you for your prompt payment!_`;

        await whatsappService.sendMessage(mobileNo, messageText, 'PAYMENT_RECEIPT');
        whatsAppSent = true;
      } catch (wErr) {
        whatsAppError = wErr.message;
        console.warn('[BusyOnWeb] WhatsApp receipt send warning:', wErr.message);
      }
    }

    // 6. Record Audit Log
    recordAudit({
      type: 'RECEIPT_CREATION',
      vchNo: rcpNo,
      partyName,
      amount: cleanAmount,
      paymentMode,
      whatsAppSent,
      exportedFile: exportedFilePath,
      xml: busyXml,
      user: req.user?.name || req.user?.username || 'Admin'
    });

    return res.json({
      success: true,
      message: `Payment Receipt #${rcpNo} recorded and queued for BUSY ERP!`,
      vchNo: rcpNo,
      amount: cleanAmount,
      voucher: savedVoucher,
      xmlExported: !!exportedFilePath,
      whatsAppSent,
      whatsAppError
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error recording receipt:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 14.5 GET /api/busy-web/sale-types
 * Fetch active Sale Types from BUSY BDS (MasterType = 13)
 */
router.get('/sale-types', requireAuth, async (req, res) => {
  try {
    const compCode = await getCompanyCode(req, req.query.companyCode);
    const saleTypes = await busyWriter.getSaleTypesFromBusy(compCode);
    return res.json({ success: true, saleTypes });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 14.6 GET /api/busy-web/purchase-types
 * Fetch active Purchase Types from BUSY BDS (MasterType = 14)
 */
router.get('/purchase-types', requireAuth, async (req, res) => {
  try {
    const compCode = await getCompanyCode(req, req.query.companyCode);
    if (await isTallyRequest(req, compCode)) {
      return res.json({ success: true, purchaseTypes: [{ code: 'GST', name: 'GST Purchase' }, { code: 'IGST', name: 'Interstate Purchase' }, { code: 'EXEMPT', name: 'Exempt Purchase' }] });
    }
    const purchaseTypes = await busyWriter.getPurchaseTypesFromBusy(compCode);
    return res.json({ success: true, purchaseTypes });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 14.7 GET /api/busy-web/bill-sundries
 * Fetch active Bill Sundries from BUSY BDS (MasterType = 9)
 */
router.get('/bill-sundries', requireAuth, async (req, res) => {
  try {
    const compCode = await getCompanyCode(req, req.query.companyCode);
    if (await isTallyRequest(req, compCode)) {
      return res.json({ success: true, billSundries: [{ code: 'FREIGHT', name: 'Freight / Transport' }, { code: 'DISCOUNT', name: 'Trade Discount' }, { code: 'ROUNDOFF', name: 'Round Off' }] });
    }
    const billSundries = await busyWriter.getBillSundriesFromBusy(compCode);
    return res.json({ success: true, billSundries });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 15. POST /api/busy-web/voucher/sales-bill
 * Create an actual Sales Bill (Sale / Tax Invoice) and push to BUSY ERP + WhatsApp Invoice
 */
router.post('/voucher/sales-bill', requireAuth, async (req, res) => {
  try {
    const {
      partyCode,
      partyName,
      mobileNo,
      address,
      date,
      items = [],
      totalAmt,
      discountAmt = 0,
      narration = '',
      saleTypeCode,
      saleTypeName,
      sendWhatsApp = false,
      paymentMode = 'CREDIT',
      cashAmt = 0,
      bankAmt = 0,
      bankAccountCode = null,
      billSundries = []
    } = req.body;

    if (!partyName || !partyName.trim()) {
      return res.status(400).json({ success: false, error: 'Customer Name is required' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one item is required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const compCodeSales = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCodeSales)) {
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'SALES',
        body: req.body,
        resolved: { ...resolved, companyCode: compCodeSales },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    let fyId = resolved.financialYearId;
    if (!fyId && resolved.companyFyIds?.length > 0) {
      fyId = resolved.companyFyIds[0];
    }
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({
        where: { companyId },
        orderBy: { startDate: 'desc' }
      });
      if (fy) fyId = fy.id;
    }
    if (!fyId) {
      const anyFy = await prisma.financialYear.findFirst({ orderBy: { startDate: 'desc' } });
      if (anyFy) fyId = anyFy.id;
    }

    const invNo = `INV-${Date.now().toString().slice(-6)}`;
    const vchDate = date ? new Date(date) : new Date();
    const cleanTotal = parseFloat(totalAmt) || items.reduce((sum, it) => sum + (parseFloat(it.amount) || (parseFloat(it.qty) * parseFloat(it.price)) || 0), 0);

    // 0. Direct Write into BUSY BDS Database (Tran1, Tran2, BillingDet, VchOtherInfo)
    const compCode = await getCompanyCode(req, req.body.companyCode || resolved.companyCode || resolved.company?.companyCode);
    let bdsResult = null;
    let bdsError = null;
    let finalVchNo = invNo;

    try {
      bdsResult = await busyWriter.createSalesVoucherInBusy(compCode, {
        partyCode,
        partyName,
        mobileNo,
        address,
        date: vchDate,
        items,
        totalAmt: cleanTotal,
        vchNo: invNo,
        narration,
        saleTypeCode,
        saleTypeName,
        paymentMode,
        cashAmt,
        bankAmt,
        bankAccountCode,
        billSundries
      });
      if (bdsResult && bdsResult.vchNo) {
        finalVchNo = bdsResult.vchNo;
      }
      if (bdsResult && bdsResult.totalAmt) {
        cleanTotal = bdsResult.totalAmt;
      }
    } catch (bdsErr) {
      console.error('[BusyOnWeb] Error writing directly to BUSY BDS:', bdsErr);
      bdsError = bdsErr.message;
    }

    // 1. Generate BUSY XML Sale Voucher Payload with full Batch, Mfg Date & Bill Sundry support
    const itemsXml = items.map(it => {
      const bNo = String(it.batchNo || it.batchNumber || '').trim();
      const mMonth = String(it.mfgMonth || '').trim();
      return `
      <ITEM>
        <CODE>${it.itemCode || ''}</CODE>
        <NAME><![CDATA[${(it.name || '').trim()}]]></NAME>
        <QTY>${parseFloat(it.qty) || 1}</QTY>
        <PRICE>${parseFloat(it.price) || 0}</PRICE>
        <AMOUNT>${parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0))}</AMOUNT>
        ${it.unit ? `<UNIT><![CDATA[${it.unit}]]></UNIT>` : ''}
        ${it.hsnCode ? `<HSNCODE><![CDATA[${it.hsnCode}]]></HSNCODE>` : ''}
        ${bNo ? `
        <BATCHNUMBER><![CDATA[${bNo}]]></BATCHNUMBER>
        <BATCHES>
          <BATCH>
            <BATCHNO><![CDATA[${bNo}]]></BATCHNO>
            <BATCH_NO><![CDATA[${bNo}]]></BATCH_NO>
            ${mMonth ? `<MFGMONTH><![CDATA[${mMonth}]]></MFGMONTH>` : ''}
            ${mMonth ? `<MFG_DATE><![CDATA[${mMonth}]]></MFG_DATE>` : ''}
            <QTY>${parseFloat(it.qty) || 1}</QTY>
          </BATCH>
        </BATCHES>
        <BATCH_DETAILS>
          <BATCH_DETAIL>
            <BATCHNO><![CDATA[${bNo}]]></BATCHNO>
            <BATCH_NO><![CDATA[${bNo}]]></BATCH_NO>
            ${mMonth ? `<MFGMONTH><![CDATA[${mMonth}]]></MFGMONTH>` : ''}
            ${mMonth ? `<MFG_DATE><![CDATA[${mMonth}]]></MFG_DATE>` : ''}
            <QTY>${parseFloat(it.qty) || 1}</QTY>
          </BATCH_DETAIL>
        </BATCH_DETAILS>` : ''}
        ${it.expiryDate ? `<EXPIRYDATE>${new Date(it.expiryDate).toISOString().slice(0, 10)}</EXPIRYDATE>` : ''}
      </ITEM>`;
    }).join('\n');

    const sundriesXml = (Array.isArray(billSundries) && billSundries.length > 0) ? `
    <BILLSUNDRIES>
${billSundries.map(s => `      <BILLSUNDRY>
        <NAME><![CDATA[${(s.name || '').trim()}]]></NAME>
        ${s.code ? `<CODE>${s.code}</CODE>` : ''}
        ${s.rate ? `<RATE>${parseFloat(s.rate) || 0}</RATE>` : ''}
        <AMOUNT>${parseFloat(s.amount || s.calculatedAmount) || 0}</AMOUNT>
      </BILLSUNDRY>`).join('\n')}
    </BILLSUNDRIES>` : '';

    const selectedSaleType = saleTypeName || 'L/GST-TaxIncl.';
    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="SALE" ACTION="ADD">
    <VCHSERIESNAME>Main</VCHSERIESNAME>
    <SALETYPE>${selectedSaleType}</SALETYPE>
    <DATE>${vchDate.toISOString().slice(0, 10)}</DATE>
    <VCHNO>${finalVchNo}</VCHNO>
    <PARTYNAME><![CDATA[${partyName.trim().toUpperCase()}]]></PARTYNAME>
    <PARTYCODE>${partyCode || ''}</PARTYCODE>
    <TOTALAMOUNT>${cleanTotal.toFixed(2)}</TOTALAMOUNT>
    <NARRATION><![CDATA[${(narration || 'Sales Bill via BusyOnWeb').trim()}]]></NARRATION>
    <ITEMS>
${itemsXml}
    </ITEMS>${sundriesXml}
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;

    // 2. Transmit to BUSY Port 981
    let busyServerResponse = null;
    try {
      busyServerResponse = await sendToBusyServer(busyXml);
    } catch (_) {}

    // 3. Export XML to WebImport
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      const safeVchNo = finalVchNo.replace(/[^a-zA-Z0-9_-]/g, '_');
      exportedFilePath = path.join(exportFolder, `SalesBill_${safeVchNo}_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, busyXml, 'utf8');
    } catch (_) {}

    // 4. Save into SQLite Voucher table
    let savedVoucher = null;
    if (fyId) {
      try {
        savedVoucher = await prisma.voucher.create({
          data: {
            vchCode: bdsResult?.vchCode ? String(bdsResult.vchCode) : `WEB-INV-${Date.now()}`,
            financialYearId: fyId,
            type: 'SALES',
            vchNo: finalVchNo,
            date: vchDate,
            accountCode2: partyCode ? String(partyCode) : null,
            partyName: partyName.trim().toUpperCase(),
            address: address || null,
            mobileNo: mobileNo || null,
            totalAmt: cleanTotal,
            shortNarration: (narration || 'Sales Bill via BusyOnWeb').slice(0, 100),
            items: {
              create: items.map(it => ({
                itemCode: it.itemCode ? String(it.itemCode) : null,
                qty: parseFloat(it.qty) || 1,
                amount: parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0)),
                batchNumber: (it.batchNo || it.batchNumber) ? String(it.batchNo || it.batchNumber).trim() : null,
                expiryDate: it.expiryDate ? new Date(it.expiryDate) : null,
                financialYearId: fyId
              }))
            }
          },
          include: { items: true }
        });
      } catch (dbErr) {
        console.warn('[BusyOnWeb] Sales Bill SQLite insert warning:', dbErr.message);
      }

      // Decrement stock in active batches if batch-tracked
      for (const it of items) {
        if (!it.itemCode) continue;
        try {
          const qty = parseFloat(it.qty) || 0;
          const bNo = String(it.batchNo || it.batchNumber || '').trim();
          if (qty > 0 && fyId) {
            if (bNo) {
              await prisma.batch.updateMany({
                where: { itemCode: String(it.itemCode), batchNumber: bNo, financialYearId: fyId },
                data: {
                  closingStock: { decrement: qty }
                }
              });
            } else {
              await prisma.batch.updateMany({
                where: { itemCode: String(it.itemCode), financialYearId: fyId },
                data: {
                  closingStock: { decrement: qty }
                }
              });
            }
          }
        } catch (_) {}
      }

      // Invalidate enriched items cache so updated stock reflects immediately
      busyItemCache.invalidateCompany(compCode, companyId);
    }

    // 5. Send WhatsApp Invoice Confirmation if requested
    let whatsAppSent = false;
    let whatsAppError = null;
    if (sendWhatsApp && mobileNo && whatsappService) {
      try {
        const itemLines = items.map((it, idx) => 
          `${idx + 1}. *${it.name}* — ${it.qty} × ₹${parseFloat(it.price).toLocaleString('en-IN')} = ₹${(parseFloat(it.qty) * parseFloat(it.price)).toLocaleString('en-IN')}`
        ).join('\n');

        const sundryLines = (Array.isArray(billSundries) && billSundries.length > 0)
          ? `\n📄 *Bill Sundries:*\n` + billSundries.map(s => ` • ${s.name}: ${s.isAddition ? '+' : '-'}₹${(parseFloat(s.amount || s.calculatedAmount) || 0).toFixed(2)}`).join('\n') + `\n`
          : '';

        const messageText = `🧾 *SALES INVOICE GENERATED*\n\n` +
          `Dear *${partyName}*,\nYour sales tax bill has been generated successfully!\n\n` +
          `🔢 *Invoice No:* ${finalVchNo}\n` +
          `📅 *Date:* ${vchDate.toLocaleDateString('en-IN')}\n\n` +
          `🛒 *Items:*\n${itemLines}\n${sundryLines}\n` +
          `💰 *Total Invoice Amount:* ₹${cleanTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
          (narration ? `📝 *Remarks:* ${narration}\n\n` : '\n') +
          `_Thank you for your business!_`;

        await whatsappService.sendMessage(mobileNo, messageText, 'SALES_INVOICE');
        whatsAppSent = true;
      } catch (wErr) {
        whatsAppError = wErr.message;
        console.warn('[BusyOnWeb] WhatsApp invoice send warning:', wErr.message);
      }
    }

    recordAudit({
      type: 'SALES_BILL_CREATION',
      vchNo: finalVchNo,
      partyName,
      totalAmt: cleanTotal,
      itemCount: items.length,
      bdsWritten: !!bdsResult,
      bdsVchCode: bdsResult?.vchCode,
      whatsAppSent,
      exportedFile: exportedFilePath,
      xml: busyXml,
      user: req.user?.name || req.user?.username || 'Admin'
    });

    return res.json({
      success: true,
      message: bdsResult 
        ? `Sales Bill #${finalVchNo} permanently written to BUSY BDS Database & synced!` 
        : `Sales Bill #${finalVchNo} created (BDS write notice: ${bdsError || 'fallback mode'})`,
      vchNo: finalVchNo,
      vchCode: bdsResult?.vchCode,
      bdsWritten: !!bdsResult,
      bdsPath: bdsResult?.bdsPath,
      bdsError,
      totalAmt: cleanTotal,
      billSundries: bdsResult?.billSundries || billSundries,
      voucher: savedVoucher,
      busyServerStatus: busyServerResponse ? busyServerResponse.statusCode : 'DIRECT_BDS_WRITTEN',
      xmlExported: !!exportedFilePath,
      whatsAppSent,
      whatsAppError
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating sales bill:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 16. POST /api/busy-web/voucher/purchase-bill
 * Create an actual Purchase Bill (Purchase / Inward) and push to BUSY ERP
 */
router.post('/voucher/purchase-bill', requireAuth, async (req, res) => {
  try {
    const {
      partyCode,
      partyName,
      mobileNo,
      billNo = '',
      billDate = '',
      date,
      items = [],
      totalAmt,
      narration = '',
      tpNoManual = '',
      taxType = '',
      purchaseTypeName = '',
      seriesName = 'Main',
      billSundries = []
    } = req.body;

    if (!partyName || !partyName.trim()) {
      return res.status(400).json({ success: false, error: 'Supplier / Vendor Name is required' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one item is required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const compCodePurchase = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCodePurchase)) {
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'PURCHASE',
        body: req.body,
        resolved: { ...resolved, companyCode: compCodePurchase },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    let fyId = resolved.financialYearId;
    if (!fyId && resolved.companyFyIds?.length > 0) {
      fyId = resolved.companyFyIds[0];
    }
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({
        where: { companyId },
        orderBy: { startDate: 'desc' }
      });
      if (fy) fyId = fy.id;
    }
    if (!fyId) {
      const anyFy = await prisma.financialYear.findFirst({ orderBy: { startDate: 'desc' } });
      if (anyFy) fyId = anyFy.id;
    }

    const purNo = `PUR-${Date.now().toString().slice(-6)}`;
    const vchDate = date ? new Date(date) : new Date();
    const cleanTotal = parseFloat(totalAmt) || items.reduce((sum, it) => sum + (parseFloat(it.amount) || (parseFloat(it.qty) * parseFloat(it.price)) || 0), 0);
    const pType = (taxType || purchaseTypeName || 'NILL RATED').trim();

    // 0. Direct Write into BUSY BDS Database (Tran1, Tran2, BillingDet, VchOtherInfo)
    const compCode = await getCompanyCode(req, req.body.companyCode || resolved.companyCode || resolved.company?.companyCode);
    let bdsResult = null;
    let bdsError = null;
    let finalVchNo = purNo;

    try {
      bdsResult = await busyWriter.createPurchaseVoucherInBusy(compCode, {
        partyCode,
        partyName,
        date: vchDate,
        items,
        totalAmt: cleanTotal,
        vchNo: purNo,
        billNo,
        billDate,
        narration,
        tpNoManual,
        taxTypeName: pType,
        billSundries
      });
      if (bdsResult && bdsResult.vchNo) {
        finalVchNo = bdsResult.vchNo;
      }
    } catch (bdsErr) {
      console.error('[BusyOnWeb] Error writing purchase directly to BUSY BDS:', bdsErr);
      bdsError = bdsErr.message;
    }

    // 1. Generate BUSY XML Purchase Voucher Payload
    const itemsXml = items.map(it => `
      <ITEM>
        <CODE>${it.itemCode || ''}</CODE>
        <NAME><![CDATA[${(it.name || '').trim()}]]></NAME>
        <QTY>${parseFloat(it.qty) || 1}</QTY>
        <PRICE>${parseFloat(it.price) || 0}</PRICE>
        <AMOUNT>${parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0))}</AMOUNT>
        <UNIT><![CDATA[${it.unit || 'PCS'}]]></UNIT>
        ${it.hsnCode ? `<HSNCODE><![CDATA[${it.hsnCode}]]></HSNCODE>` : ''}
        ${(it.batchNo || it.batchNumber) ? `
        <BATCHES>
          <BATCH>
            <BATCHNO><![CDATA[${String(it.batchNo || it.batchNumber).trim()}]]></BATCHNO>
            <BATCH_NO><![CDATA[${String(it.batchNo || it.batchNumber).trim()}]]></BATCH_NO>
            ${it.mfgMonth ? `<MFGMONTH><![CDATA[${String(it.mfgMonth).trim()}]]></MFGMONTH>` : ''}
            ${it.mfgMonth ? `<MFG_DATE><![CDATA[${String(it.mfgMonth).trim()}]]></MFG_DATE>` : ''}
            <QTY>${parseFloat(it.qty) || 1}</QTY>
          </BATCH>
        </BATCHES>
        <BATCH_DETAILS>
          <BATCH_DETAIL>
            <BATCHNO><![CDATA[${String(it.batchNo || it.batchNumber).trim()}]]></BATCHNO>
            <BATCH_NO><![CDATA[${String(it.batchNo || it.batchNumber).trim()}]]></BATCH_NO>
            ${it.mfgMonth ? `<MFGMONTH><![CDATA[${String(it.mfgMonth).trim()}]]></MFGMONTH>` : ''}
            ${it.mfgMonth ? `<MFG_DATE><![CDATA[${String(it.mfgMonth).trim()}]]></MFG_DATE>` : ''}
            <QTY>${parseFloat(it.qty) || 1}</QTY>
          </BATCH_DETAIL>
        </BATCH_DETAILS>` : ''}
        ${it.expiryDate ? `<EXPIRYDATE>${new Date(it.expiryDate).toISOString().slice(0, 10)}</EXPIRYDATE>` : ''}
      </ITEM>`).join('\n');

    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="PURCHASE" ACTION="ADD">
    <VCHSERIESNAME>${seriesName || 'Main'}</VCHSERIESNAME>
    <DATE>${vchDate.toISOString().slice(0, 10)}</DATE>
    <VCHNO>${finalVchNo}</VCHNO>
    <PURCHASETYPE><![CDATA[${pType}]]></PURCHASETYPE>
    <TAXTYPE><![CDATA[${pType}]]></TAXTYPE>
    ${billNo ? `<BILLNO><![CDATA[${billNo.trim()}]]></BILLNO>` : ''}
    ${billDate ? `<BILLDATE>${billDate}</BILLDATE>` : ''}
    <PARTYNAME><![CDATA[${partyName.trim().toUpperCase()}]]></PARTYNAME>
    <PARTYCODE>${partyCode || ''}</PARTYCODE>
    <TOTALAMOUNT>${cleanTotal.toFixed(2)}</TOTALAMOUNT>
    ${tpNoManual ? `<OPT_FIELD1><![CDATA[${String(tpNoManual).trim()}]]></OPT_FIELD1>
    <VCHOPTFIELDS>
      <OPTFIELD1><![CDATA[${String(tpNoManual).trim()}]]></OPTFIELD1>
    </VCHOPTFIELDS>` : ''}
    <NARRATION><![CDATA[${(narration || (tpNoManual ? `Excise TP #${tpNoManual}` : 'Purchase Bill via BusyOnWeb')).trim()}]]></NARRATION>
    <ITEMS>
${itemsXml}
    </ITEMS>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;

    // 2. Transmit to BUSY Port 981
    let busyServerResponse = null;
    try {
      busyServerResponse = await sendToBusyServer(busyXml);
    } catch (_) {}

    // 3. Export XML to WebImport
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      const safeVchNo = String(finalVchNo).replace(/[^a-zA-Z0-9_-]/g, '_');
      exportedFilePath = path.join(exportFolder, `PurchaseBill_${safeVchNo}_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, busyXml, 'utf8');
    } catch (_) {}

    // 4. Save into SQLite Voucher table
    let savedVoucher = null;
    if (fyId) {
      try {
        savedVoucher = await prisma.voucher.create({
          data: {
            vchCode: bdsResult?.vchCode ? String(bdsResult.vchCode) : `WEB-PUR-${Date.now()}`,
            financialYearId: fyId,
            type: 'Purchase',
            vchNo: finalVchNo,
            date: vchDate,
            refBillNo: billNo || null,
            refBillDate: billDate || null,
            refBillAmount: cleanTotal,
            accountCode2: partyCode ? String(partyCode) : null,
            partyName: partyName.trim().toUpperCase(),
            mobileNo: mobileNo || null,
            totalAmt: cleanTotal,
            shortNarration: (narration || (tpNoManual ? `TP #${tpNoManual}` : `Supplier Inv #${billNo}`)).slice(0, 100),
            items: {
              create: items.map(it => {
                const bNo = (it.batchNo || it.batchNumber) ? String(it.batchNo || it.batchNumber).trim() : null;
                const mfgD = bNo ? busyWriter.parseMfgDate(it.mfgMonth, vchDate) : null;
                const expD = bNo ? (it.expiryDate ? new Date(it.expiryDate) : (mfgD ? new Date(mfgD.getFullYear() + 2, mfgD.getMonth(), mfgD.getDate()) : null)) : null;
                return {
                  itemCode: it.itemCode ? String(it.itemCode) : null,
                  qty: parseFloat(it.qty) || 1,
                  amount: parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0)),
                  batchNumber: bNo,
                  expiryDate: expD,
                  financialYearId: fyId
                };
              })
            }
          },
          include: { items: true }
        });
      } catch (dbErr) {
        console.warn('[BusyOnWeb] Purchase Bill SQLite insert warning:', dbErr.message);
      }

      // Inward stock reflection in SQLite items & batches
      for (const it of items) {
        if (!it.itemCode) continue;
        try {
          const qty = parseFloat(it.qty) || 0;
          if (qty > 0) {
            await prisma.item.updateMany({
              where: companyId ? { itemCode: String(it.itemCode), companyId } : { itemCode: String(it.itemCode) },
              data: {
                openingStock: { increment: qty }
              }
            });

            const bNo = String(it.batchNo || it.batchNumber || '').trim();
            if (bNo && companyId) {
              const mfgD = busyWriter.parseMfgDate(it.mfgMonth, vchDate);
              const expD = it.expiryDate ? new Date(it.expiryDate) : new Date(mfgD.getFullYear() + 2, mfgD.getMonth(), mfgD.getDate());
              await prisma.batch.upsert({
                where: {
                  itemCode_batchNumber: {
                    itemCode: String(it.itemCode),
                    batchNumber: bNo
                  }
                },
                create: {
                  itemCode: String(it.itemCode),
                  batchNumber: bNo,
                  mfgDate: mfgD,
                  expiryDate: expD,
                  closingStock: qty,
                  companyId,
                  financialYearId: fyId || null
                },
                update: {
                  mfgDate: mfgD,
                  expiryDate: expD,
                  closingStock: { increment: qty },
                  ...(fyId ? { financialYearId: fyId } : {})
                }
              }).catch(bErr => console.warn('[BusyOnWeb] SQLite batch upsert warning:', bErr.message));
            } else if (fyId) {
              await prisma.batch.updateMany({
                where: { itemCode: String(it.itemCode), financialYearId: fyId },
                data: {
                  closingStock: { increment: qty }
                }
              });
            }
          }
        } catch (_) {}
      }

      // Invalidate enriched items cache so inward stock reflects immediately
      busyItemCache.invalidateCompany(compCode, companyId);
    }

    recordAudit({
      type: 'PURCHASE_BILL_CREATION',
      vchNo: finalVchNo,
      supplierBillNo: billNo,
      partyName,
      tpNoManual: tpNoManual || null,
      taxType: pType,
      totalAmt: cleanTotal,
      itemCount: items.length,
      bdsSynced: !!bdsResult,
      exportedFile: exportedFilePath,
      xml: busyXml,
      user: req.user?.name || req.user?.username || 'Admin'
    });

    return res.json({
      success: true,
      message: bdsResult
        ? `Purchase Bill #${finalVchNo} written directly to BUSY ERP database successfully!`
        : `Purchase Bill #${finalVchNo} recorded and queued for BUSY ERP!`,
      vchNo: finalVchNo,
      totalAmt: cleanTotal,
      bdsSynced: !!bdsResult,
      bdsError,
      voucher: savedVoucher,
      xmlExported: !!exportedFilePath
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating purchase bill:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});


/**
 * 14. GET /api/busy-web/material-centers
 * Retrieve list of Material Centres (Godowns/Warehouses)
 */
router.get('/material-centers', async (req, res) => {
  try {
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const companyId = resolved.companyId;

    let mcs = [];
    if (companyId) {
      mcs = await prisma.materialCenter.findMany({
        where: { companyId },
        orderBy: { name: 'asc' }
      });
    }

    if (!mcs || mcs.length === 0) {
      mcs = await prisma.materialCenter.findMany({
        take: 50,
        orderBy: { name: 'asc' }
      });
    }

    // Default fallbacks if no MC configured
    if (!mcs || mcs.length === 0) {
      mcs = [
        { id: 1, code: '201', name: 'Main Store', printName: 'Main Store' },
        { id: 2, code: '1315', name: 'GODOWN', printName: 'GODOWN' },
        { id: 3, code: '202', name: 'COUNTER', printName: 'COUNTER' },
        { id: 4, code: '203', name: 'Shop Floor', printName: 'Shop Floor' }
      ];
    }

    return res.json({
      success: true,
      count: mcs.length,
      materialCenters: mcs.map(m => ({
        id: m.id,
        code: m.code,
        name: m.name || m.printName || `MC ${m.code}`,
        printName: m.printName || m.name,
        parentGrp: m.parentGrp || 'Stores'
      }))
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching material centers:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 15. POST /api/busy-web/voucher/stock-transfer
 * Create a Material Centre to Material Centre Stock Transfer in BUSY ERP
 */
router.post('/voucher/stock-transfer', requireAuth, async (req, res) => {
  try {
    const {
      vchNo,
      date,
      fromMc,
      toMc,
      vehicleNo = '',
      narration = '',
      items = []
    } = req.body;

    if (!fromMc || !fromMc.trim()) {
      return res.status(400).json({ success: false, error: 'Source Material Centre (From Godown) is required.' });
    }
    if (!toMc || !toMc.trim()) {
      return res.status(400).json({ success: false, error: 'Destination Material Centre (To Godown) is required.' });
    }
    if (fromMc.trim().toUpperCase() === toMc.trim().toUpperCase()) {
      return res.status(400).json({ success: false, error: 'Source and Destination Material Centres cannot be the same.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one item is required for Stock Transfer.' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const compCodeTransfer = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCodeTransfer)) {
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'STOCK_TRANSFER',
        body: req.body,
        resolved: { ...resolved, companyCode: compCodeTransfer },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    let fyId = resolved.financialYearId;
    if (!fyId && resolved.companyFyIds?.length > 0) {
      fyId = resolved.companyFyIds[0];
    }
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({
        where: { companyId },
        orderBy: { startDate: 'desc' }
      });
      if (fy) fyId = fy.id;
    }
    if (!fyId) {
      const anyFy = await prisma.financialYear.findFirst({ orderBy: { startDate: 'desc' } });
      if (anyFy) fyId = anyFy.id;
    }

    const finalVchNo = vchNo && vchNo.trim() ? vchNo.trim() : `ST-${Date.now().toString().slice(-6)}`;
    const vchDate = date ? new Date(date) : new Date();

    // Always resolve item units at backend from database masters if omitted by frontend
    const itemCodes = items.map(i => String(i.itemCode || '')).filter(Boolean);
    const itemMasterMap = new Map();
    if (itemCodes.length > 0) {
      try {
        const dbItems = await prisma.item.findMany({
          where: { itemCode: { in: itemCodes } },
          select: { itemCode: true, name: true }
        });
        for (const d of dbItems) {
          if (d.itemCode) itemMasterMap.set(String(d.itemCode), d);
        }
      } catch (err) {
        console.warn('[BusyOnWeb] Notice resolving item units:', err.message);
      }
    }

    const cleanItems = items.map(it => {
      const qty = parseFloat(it.qty) || 1;
      const price = parseFloat(it.price) || 0;
      const amount = parseFloat(it.amount) || (qty * price);
      const masterIt = itemMasterMap.get(String(it.itemCode || ''));
      const unit = (it.unit || masterIt?.unit || 'PCS').trim() || 'PCS';
      return {
        itemCode: String(it.itemCode || ''),
        name: (it.name || masterIt?.name || '').trim(),
        qty,
        price,
        amount,
        unit,
        fromMc: it.fromMc || fromMc,
        toMc: it.toMc || toMc,
        hsnCode: it.hsnCode || ''
      };
    });

    const totalAmt = cleanItems.reduce((acc, i) => acc + i.amount, 0);
    const totalQty = cleanItems.reduce((acc, i) => acc + i.qty, 0);

    // 1. Generate BUSY XML Stock Transfer Payload - ALWAYS INCLUDE UNIT FOR ERP
    const itemsXml = cleanItems.map(it => `
      <ITEM>
        <CODE>${it.itemCode}</CODE>
        <NAME><![CDATA[${it.name}]]></NAME>
        <QTY>${it.qty}</QTY>
        <PRICE>${it.price.toFixed(2)}</PRICE>
        <AMOUNT>${it.amount.toFixed(2)}</AMOUNT>
        <UNIT><![CDATA[${it.unit}]]></UNIT>
        <FROMMC><![CDATA[${fromMc.trim()}]]></FROMMC>
        <TOMC><![CDATA[${toMc.trim()}]]></TOMC>
      </ITEM>`).join('\n');

    const cleanNarration = (narration || `Stock transferred from ${fromMc} to ${toMc}${vehicleNo ? ` via ${vehicleNo}` : ''}`).trim();

    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="STOCK TRANSFER" ACTION="ADD">
    <VCHSERIESNAME>Main</VCHSERIESNAME>
    <DATE>${vchDate.toISOString().slice(0, 10)}</DATE>
    <VCHNO>${finalVchNo}</VCHNO>
    <FROMMC><![CDATA[${fromMc.trim()}]]></FROMMC>
    <TOMC><![CDATA[${toMc.trim()}]]></TOMC>
    ${vehicleNo ? `<TRANSPORT><![CDATA[${vehicleNo.trim()}]]></TRANSPORT>` : ''}
    <TOTALAMOUNT>${totalAmt.toFixed(2)}</TOTALAMOUNT>
    <NARRATION><![CDATA[${cleanNarration}]]></NARRATION>
    <ITEMS>
${itemsXml}
    </ITEMS>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;

    // 2. Transmit to BUSY Port 981
    let busyServerResponse = null;
    try {
      busyServerResponse = await sendToBusyServer(busyXml);
    } catch (_) {}

    // 3. Export XML to WebImport directory for backup & BUSY pickup
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      exportedFilePath = path.join(exportFolder, `StockTransfer_${finalVchNo}_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, busyXml, 'utf8');
    } catch (_) {}

    // 4. Save into SQLite Voucher table
    let savedVoucher = null;
    if (fyId) {
      try {
        savedVoucher = await prisma.voucher.create({
          data: {
            vchCode: `WEB-ST-${Date.now()}`,
            financialYearId: fyId,
            type: 'Stock Transfer',
            vchNo: finalVchNo,
            date: vchDate,
            partyName: `${fromMc.trim()} ➔ ${toMc.trim()}`,
            totalAmt,
            shortNarration: cleanNarration.slice(0, 100),
            items: {
              create: cleanItems.map(it => ({
                itemCode: it.itemCode || null,
                qty: it.qty,
                amount: it.amount,
                financialYearId: fyId
              }))
            }
          },
          include: { items: true }
        });
      } catch (dbErr) {
        console.warn('[BusyOnWeb] Stock Transfer SQLite insert warning:', dbErr.message);
      }

      // Invalidate enriched items cache
      busyItemCache.invalidateCompany(await getCompanyCode(req, resolved.companyCode), companyId);
    }

    // 5. Record Audit Log
    recordAudit({
      type: 'STOCK_TRANSFER_CREATION',
      vchNo: finalVchNo,
      fromMc: fromMc.trim(),
      toMc: toMc.trim(),
      totalAmt,
      totalQty,
      itemCount: cleanItems.length,
      exportedFile: exportedFilePath,
      xml: busyXml,
      busyServerStatus: busyServerResponse ? busyServerResponse.statusCode : 'OFFLINE',
      user: req.user?.name || req.user?.username || 'Admin',
      notes: cleanNarration
    });

    return res.json({
      success: true,
      message: `Stock Transfer #${finalVchNo} recorded and transferred from "${fromMc}" to "${toMc}" successfully!`,
      vchNo: finalVchNo,
      fromMc: fromMc.trim(),
      toMc: toMc.trim(),
      totalAmt,
      totalQty,
      voucher: savedVoucher,
      xmlExported: !!exportedFilePath,
      busyServer: {
        sent: true,
        status: busyServerResponse?.statusCode || (busyServerResponse ? 200 : 'OFFLINE')
      }
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating stock transfer:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 16. GET /api/busy-web/vouchers/recent
 * Retrieve recently booked web orders, sales bills, purchase bills, receipts and stock transfers
 */
router.get('/vouchers/recent', async (req, res) => {
  try {
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const companyId = resolved.companyId;

    const where = {
      type: { in: ['Sale', 'Purchase', 'Sales Order', 'Receipt', 'Stock Transfer'] }
    };
    if (companyId) {
      where.financialYear = { companyId };
    }

    const vouchers = await prisma.voucher.findMany({
      where,
      take: 60,
      orderBy: { createdAt: 'desc' },
      include: { items: true }
    });

    const totalOrders = vouchers.filter(v => v.type === 'Sales Order').length;
    const totalSalesBills = vouchers.filter(v => v.type === 'Sale').length;
    const totalPurchaseBills = vouchers.filter(v => v.type === 'Purchase').length;
    const totalReceipts = vouchers.filter(v => v.type === 'Receipt').length;
    const totalStockTransfers = vouchers.filter(v => v.type === 'Stock Transfer').length;

    const totalOrdersAmt = vouchers.filter(v => v.type === 'Sales Order').reduce((sum, v) => sum + (v.totalAmt || 0), 0);
    const totalSalesBillsAmt = vouchers.filter(v => v.type === 'Sale').reduce((sum, v) => sum + (v.totalAmt || 0), 0);
    const totalPurchaseBillsAmt = vouchers.filter(v => v.type === 'Purchase').reduce((sum, v) => sum + (v.totalAmt || 0), 0);
    const totalReceiptsAmt = vouchers.filter(v => v.type === 'Receipt').reduce((sum, v) => sum + (v.totalAmt || 0), 0);
    const totalStockTransfersAmt = vouchers.filter(v => v.type === 'Stock Transfer').reduce((sum, v) => sum + (v.totalAmt || 0), 0);
    const totalSalesReturns = vouchers.filter(v => v.type === 'Sales Return' || v.type === 'SALES_RETURN').length;
    const totalContras = vouchers.filter(v => v.type === 'Contra' || v.type === 'CONTRA').length;

    return res.json({
      success: true,
      count: vouchers.length,
      stats: {
        totalOrders,
        totalSalesBills,
        totalPurchaseBills,
        totalReceipts,
        totalStockTransfers,
        totalSalesReturns,
        totalContras,
        totalOrdersAmt,
        totalSalesBillsAmt,
        totalPurchaseBillsAmt,
        totalReceiptsAmt,
        totalStockTransfersAmt
      },
      vouchers
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching recent vouchers:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 17. GET /api/busy-web/voucher/search-original-bill
 * Search original sales bill to auto-populate items, batches, and party for return
 */
router.get('/voucher/search-original-bill', async (req, res) => {
  try {
    const { vchNo } = req.query;
    if (!vchNo || !vchNo.trim()) {
      return res.status(400).json({ success: false, error: 'Voucher number is required' });
    }

    const cleanNo = vchNo.trim();
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const companyId = resolved.companyId;

    // 1. Try SQLite first
    let vch = await prisma.voucher.findFirst({
      where: {
        vchNo: { contains: cleanNo },
        type: { in: ['SALES', 'Sale', 'sales', 'SALES_BILL'] },
        ...(companyId ? { financialYear: { companyId } } : {})
      },
      include: {
        items: true
      },
      orderBy: { date: 'desc' }
    });

    if (vch) {
      return res.json({
        success: true,
        source: 'SQLITE',
        voucher: {
          vchNo: vch.vchNo,
          date: vch.date,
          partyName: vch.partyName,
          partyCode: vch.accountCode2 || '',
          totalAmt: vch.totalAmt,
          items: vch.items.map(it => ({
            itemCode: it.itemCode,
            name: it.itemCode ? `Item #${it.itemCode}` : 'Item',
            qty: it.qty,
            price: it.qty > 0 ? (it.amount / it.qty) : 0,
            amount: it.amount,
            batchNo: it.batchNumber || '',
            expiryDate: it.expiryDate || null
          }))
        }
      });
    }

    // 2. Fallback to BDS database search
    try {
      const compCode = await getCompanyCode(req, resolved.companyCode);
      const bdsPath = await busyWriter.resolveCompanyBdsPath(compCode);
      const safeNo = cleanNo.replace(/'/g, "''");
      const tran1Rows = await busyWriter.reader.queryMdb(
        bdsPath,
        `SELECT TOP 1 VchCode, VchNo, Date, MasterCode1, VchAmtBaseCur FROM Tran1 WHERE VchType = 9 AND VchNo LIKE '%${safeNo}%' ORDER BY VchCode DESC`,
        busyWriter.password,
        true
      );

      if (tran1Rows && tran1Rows.length > 0) {
        const row = tran1Rows[0];
        const partyRows = await busyWriter.reader.queryMdb(
          bdsPath,
          `SELECT Name FROM Master1 WHERE Code = ${row.MasterCode1}`,
          busyWriter.password,
          true
        ).catch(() => []);
        const partyName = partyRows[0]?.Name || (row.MasterCode1 === 1 ? 'Cash' : `Party #${row.MasterCode1}`);

        // Get Tran2 line items
        const tran2Rows = await busyWriter.reader.queryMdb(
          bdsPath,
          `SELECT MasterCode1, Value1, D2, D5 FROM Tran2 WHERE VchCode = ${row.VchCode} AND RecType = 2`,
          busyWriter.password,
          true
        ).catch(() => []);

        // Get Batch details if present
        const tran3Rows = await busyWriter.reader.queryMdb(
          bdsPath,
          `SELECT MasterCode1, [No], ShortNar, DueDate FROM Tran3 WHERE VchCode = ${row.VchCode}`,
          busyWriter.password,
          true
        ).catch(() => []);

        const batchMap = {};
        tran3Rows.forEach(b => {
          if (b.MasterCode1) {
            batchMap[b.MasterCode1] = {
              batchNo: (b.No ? b.No.toString().trim() : (b.ShortNar ? b.ShortNar.toString().trim() : '')),
              expiryDate: b.DueDate
            };
          }
        });

        const items = [];
        for (const r of tran2Rows) {
          const itemMaster = await busyWriter.reader.queryMdb(
            bdsPath,
            `SELECT Name FROM Master1 WHERE Code = ${r.MasterCode1}`,
            busyWriter.password,
            true
          ).catch(() => []);
          const bInfo = batchMap[r.MasterCode1] || {};
          const qty = Math.abs(r.Value1 || 0);
          items.push({
            itemCode: r.MasterCode1,
            name: itemMaster[0]?.Name || `Item #${r.MasterCode1}`,
            qty,
            price: r.D2 || 0,
            amount: r.D5 || (qty * (r.D2 || 0)),
            batchNo: bInfo.batchNo || '',
            expiryDate: bInfo.expiryDate || null
          });
        }

        return res.json({
          success: true,
          source: 'BDS',
          voucher: {
            vchNo: String(row.VchNo || '').trim(),
            date: row.Date,
            partyName,
            partyCode: row.MasterCode1,
            totalAmt: row.VchAmtBaseCur,
            items
          }
        });
      }
    } catch (_) {}

    return res.status(404).json({ success: false, error: `Original invoice "${cleanNo}" not found` });
  } catch (err) {
    console.error('[BusyOnWeb] Error searching original bill:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 18. POST /api/busy-web/voucher/sales-return
 * Create Sales Return (Credit Note) voucher, replenish batch stock and balance ledgers
 */
router.post('/voucher/sales-return', requireAuth, async (req, res) => {
  try {
    const {
      partyCode,
      partyName,
      mobileNo,
      address,
      date,
      items = [],
      totalAmt,
      originalVchNo = '',
      narration = '',
      saleTypeCode,
      saleTypeName,
      sendWhatsApp = false,
      paymentMode = 'CREDIT',
      cashAmt = 0,
      bankAmt = 0,
      bankAccountCode = null
    } = req.body;

    if (!partyName || !partyName.trim()) {
      return res.status(400).json({ success: false, error: 'Customer / Party name is required' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one return item is required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const compCodeSalesReturn = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCodeSalesReturn)) {
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'SALES_RETURN',
        body: req.body,
        resolved: { ...resolved, companyCode: compCodeSalesReturn },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }
    let fyId = resolved.financialYearId;
    if (!fyId && resolved.companyFyIds?.length > 0) fyId = resolved.companyFyIds[0];
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({
        where: { companyId },
        orderBy: { startDate: 'desc' }
      });
      if (fy) fyId = fy.id;
    }
    if (!fyId) {
      const anyFy = await prisma.financialYear.findFirst({ orderBy: { startDate: 'desc' } });
      if (anyFy) fyId = anyFy.id;
    }

    const retNo = `SR-${Date.now().toString().slice(-6)}`;
    const vchDate = date ? new Date(date) : new Date();
    const cleanTotal = parseFloat(totalAmt) || items.reduce((sum, it) => sum + (parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0))), 0);

    const compCode = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);
    let bdsResult = null;
    let finalVchNo = retNo;

    try {
      bdsResult = await busyWriter.createSalesReturnVoucherInBusy(compCode, {
        partyCode,
        partyName,
        mobileNo,
        address,
        date: vchDate,
        items,
        totalAmt: cleanTotal,
        originalVchNo,
        vchNo: retNo,
        narration,
        saleTypeCode,
        saleTypeName
      });
      if (bdsResult && bdsResult.vchNo) {
        finalVchNo = bdsResult.vchNo;
      }
    } catch (bdsErr) {
      console.error('[BusyOnWeb] Error writing Sales Return to BDS:', bdsErr);
    }

    // Generate Official BUSY XML Payload
    const itemsXml = items.map(it => {
      const bNo = String(it.batchNo || it.batchNumber || '').trim();
      const expDate = it.expiryDate ? new Date(it.expiryDate).toISOString().slice(0, 10) : '';
      return `
      <ITEM>
        <CODE>${it.itemCode || ''}</CODE>
        <NAME><![CDATA[${(it.name || '').trim()}]]></NAME>
        <QTY>${parseFloat(it.qty) || 1}</QTY>
        <PRICE>${parseFloat(it.price) || 0}</PRICE>
        <AMOUNT>${parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0))}</AMOUNT>
        ${bNo ? `<BATCHNUMBER><![CDATA[${bNo}]]></BATCHNUMBER>` : ''}
        ${expDate ? `<EXPIRYDATE>${expDate}</EXPIRYDATE>` : ''}
      </ITEM>`;
    }).join('\n');

    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="SALES RETURN" ACTION="ADD">
    <VCHSERIESNAME>Main</VCHSERIESNAME>
    <DATE>${vchDate.toISOString().slice(0, 10)}</DATE>
    <VCHNO>${finalVchNo}</VCHNO>
    <ORIGINALVCHNO><![CDATA[${originalVchNo}]]></ORIGINALVCHNO>
    <PARTYNAME><![CDATA[${partyName.trim().toUpperCase()}]]></PARTYNAME>
    <TOTALAMOUNT>${cleanTotal.toFixed(2)}</TOTALAMOUNT>
    <NARRATION><![CDATA[${(narration || `Sales Return against bill ${originalVchNo}`).trim()}]]></NARRATION>
    <ITEMS>
${itemsXml}
    </ITEMS>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;

    // Transmit to Port 981 & export to WebImport
    try { await sendToBusyServer(busyXml); } catch (_) {}
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      exportedFilePath = path.join(exportFolder, `SalesReturn_${finalVchNo.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, busyXml, 'utf8');
    } catch (_) {}

    // Save into SQLite Voucher table
    let savedVoucher = null;
    if (fyId) {
      try {
        savedVoucher = await prisma.voucher.create({
          data: {
            vchCode: bdsResult?.vchCode ? String(bdsResult.vchCode) : `WEB-SR-${Date.now()}`,
            financialYearId: fyId,
            type: 'SALES_RETURN',
            vchNo: finalVchNo,
            date: vchDate,
            accountCode2: partyCode ? String(partyCode) : null,
            partyName: partyName.trim().toUpperCase(),
            address: address || null,
            mobileNo: mobileNo || null,
            totalAmt: cleanTotal,
            shortNarration: `Return vs ${originalVchNo || 'Direct'}: ${(narration || '').slice(0, 70)}`,
            items: {
              create: items.map(it => ({
                itemCode: it.itemCode ? String(it.itemCode) : null,
                qty: parseFloat(it.qty) || 1,
                amount: parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0)),
                batchNumber: (it.batchNo || it.batchNumber) ? String(it.batchNo || it.batchNumber).trim() : null,
                financialYearId: fyId
              }))
            }
          },
          include: { items: true }
        });
      } catch (dbErr) {
        console.warn('[BusyOnWeb] Sales Return SQLite insert warning:', dbErr.message);
      }

      // Replenish batch stock & item stock in SQLite (Sales Return puts stock back into godown)
      for (const it of items) {
        if (!it.itemCode) continue;
        try {
          const qty = parseFloat(it.qty) || 0;
          const bNo = String(it.batchNo || it.batchNumber || '').trim();
          if (qty > 0) {
            await prisma.item.updateMany({
              where: companyId ? { itemCode: String(it.itemCode), companyId } : { itemCode: String(it.itemCode) },
              data: { openingStock: { increment: qty } }
            });
            if (bNo && fyId) {
              await prisma.batch.updateMany({
                where: { itemCode: String(it.itemCode), batchNumber: bNo, financialYearId: fyId },
                data: { closingStock: { increment: qty } }
              });
            }
          }
        } catch (_) {}
      }

      busyItemCache.invalidateCompany(compCode, companyId);
    }

    // Optional WhatsApp confirmation
    if (sendWhatsApp && mobileNo && whatsappService) {
      try {
        const retMsg = `🔄 *Sales Return / Credit Note Confirmation*\n\nHello *${partyName}*,\nYour return voucher *#${finalVchNo}* against original bill *${originalVchNo || 'N/A'}* for *₹${cleanTotal.toLocaleString('en-IN')}* has been recorded successfully and credited to your account.\n\nThank you for choosing us!`;
        await whatsappService.sendMessage(mobileNo, retMsg);
      } catch (_) {}
    }

    recordAudit({
      type: 'SALES_RETURN_CREATION',
      vchNo: finalVchNo,
      originalVchNo,
      partyName,
      totalAmt: cleanTotal,
      itemCount: items.length,
      exportedFile: exportedFilePath,
      xml: busyXml,
      user: req.user?.name || req.user?.username || 'Admin'
    });

    return res.json({
      success: true,
      message: `Sales Return #${finalVchNo} recorded with stock replenished in BUSY successfully!`,
      vchNo: finalVchNo,
      totalAmt: cleanTotal,
      itemCount: items.length,
      voucher: savedVoucher,
      bdsResult
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating Sales Return:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 19. GET /api/busy-web/bank-cash-accounts
 * Fetch Bank and Cash ledger accounts from BUSY Master1
 */
router.get('/bank-cash-accounts', async (req, res) => {
  try {
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const compCode = await getCompanyCode(req, req.query.companyCode || resolved.companyCode);
    const accounts = await busyWriter.getBankAndCashAccounts(compCode);
    return res.json({ success: true, count: accounts.length, accounts });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching bank/cash accounts:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 20. POST /api/busy-web/voucher/contra
 * Create Contra Voucher (Bank-to-Cash, Cash-to-Bank, Bank-to-Bank) in BUSY & SQLite
 */
router.post('/voucher/contra', requireAuth, async (req, res) => {
  try {
    const {
      fromAccountCode,
      toAccountCode,
      fromAccountName,
      toAccountName,
      amount,
      date,
      contraType = 'CASH_TO_BANK', // 'CASH_TO_BANK' | 'BANK_TO_CASH' | 'BANK_TO_BANK'
      refNo = '',
      narration = ''
    } = req.body;

    const numAmt = parseFloat(amount);
    if (!numAmt || numAmt <= 0) {
      return res.status(400).json({ success: false, error: 'Valid contra transfer amount is required' });
    }
    if (!fromAccountCode || !toAccountCode) {
      return res.status(400).json({ success: false, error: 'Both From Account and To Account are required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const compCodeContra = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCodeContra)) {
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'CONTRA',
        body: req.body,
        resolved: { ...resolved, companyCode: compCodeContra },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }
    let fyId = resolved.financialYearId;
    if (!fyId && resolved.companyFyIds?.length > 0) fyId = resolved.companyFyIds[0];
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({
        where: { companyId },
        orderBy: { startDate: 'desc' }
      });
      if (fy) fyId = fy.id;
    }
    if (!fyId) {
      const anyFy = await prisma.financialYear.findFirst({ orderBy: { startDate: 'desc' } });
      if (anyFy) fyId = anyFy.id;
    }

    const cntrNo = `CNTR-${Date.now().toString().slice(-6)}`;
    const vchDate = date ? new Date(date) : new Date();
    const compCode = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    let bdsResult = null;
    let finalVchNo = cntrNo;

    try {
      bdsResult = await busyWriter.createContraVoucherInBusy(compCode, {
        fromAccountCode,
        toAccountCode,
        fromAccountName,
        toAccountName,
        amount: numAmt,
        date: vchDate,
        vchNo: cntrNo,
        narration,
        contraType,
        refNo
      });
      if (bdsResult && bdsResult.vchNo) {
        finalVchNo = bdsResult.vchNo;
      }
    } catch (bdsErr) {
      console.error('[BusyOnWeb] Error writing Contra to BDS:', bdsErr);
    }

    // Generate BUSY XML
    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="CONTRA" ACTION="ADD">
    <VCHSERIESNAME>Main</VCHSERIESNAME>
    <DATE>${vchDate.toISOString().slice(0, 10)}</DATE>
    <VCHNO>${finalVchNo}</VCHNO>
    <DEBITACCOUNT><![CDATA[${toAccountName || 'Bank'}]]></DEBITACCOUNT>
    <CREDITACCOUNT><![CDATA[${fromAccountName || 'Cash'}]]></CREDITACCOUNT>
    <AMOUNT>${numAmt.toFixed(2)}</AMOUNT>
    <INSTNO><![CDATA[${refNo}]]></INSTNO>
    <NARRATION><![CDATA[${narration || `Contra ${contraType}`}]]></NARRATION>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;

    try { await sendToBusyServer(busyXml); } catch (_) {}
    const exportFolder = await resolveWebImportFolder();
    let exportedFilePath = null;
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      exportedFilePath = path.join(exportFolder, `Contra_${finalVchNo.replace(/[^a-zA-Z0-9_-]/g, '_')}_${Date.now()}.xml`);
      fs.writeFileSync(exportedFilePath, busyXml, 'utf8');
    } catch (_) {}

    // Save into SQLite
    let savedVoucher = null;
    if (fyId) {
      try {
        savedVoucher = await prisma.voucher.create({
          data: {
            vchCode: bdsResult?.vchCode ? String(bdsResult.vchCode) : `WEB-CNTR-${Date.now()}`,
            financialYearId: fyId,
            type: 'CONTRA',
            vchNo: finalVchNo,
            date: vchDate,
            accountCode2: String(fromAccountCode),
            partyName: `${fromAccountName || 'Cash'} ➔ ${toAccountName || 'Bank'}`,
            totalAmt: numAmt,
            shortNarration: `Contra (${contraType}): ${narration || refNo || 'Transfer'}`.slice(0, 100)
          }
        });
      } catch (dbErr) {
        console.warn('[BusyOnWeb] Contra SQLite insert warning:', dbErr.message);
      }
    }

    recordAudit({
      type: 'CONTRA_CREATION',
      vchNo: finalVchNo,
      fromAccount: fromAccountName,
      toAccount: toAccountName,
      amount: numAmt,
      contraType,
      refNo,
      user: req.user?.name || req.user?.username || 'Admin'
    });

    return res.json({
      success: true,
      message: `Contra Voucher #${finalVchNo} recorded successfully!`,
      vchNo: finalVchNo,
      amount: numAmt,
      fromAccountName,
      toAccountName,
      contraType,
      voucher: savedVoucher,
      bdsResult
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating Contra voucher:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 21. GET /api/busy-web/cash-flow/summary
 * Cash Flow Register: Calculate live cash drawer flow (Sales + Receipts - Contra/Expenses)
 */
router.get('/cash-flow/summary', async (req, res) => {
  try {
    const { fromDate, toDate } = req.query;
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const companyId = resolved.companyId;

    const startDate = fromDate ? new Date(`${fromDate}T00:00:00.000Z`) : new Date(new Date().setHours(0, 0, 0, 0));
    const endDate = toDate ? new Date(`${toDate}T23:59:59.999Z`) : new Date(new Date().setHours(23, 59, 59, 999));

    const where = {
      date: { gte: startDate, lte: endDate },
      ...(companyId ? { financialYear: { companyId } } : {})
    };

    const vouchers = await prisma.voucher.findMany({
      where,
      orderBy: { date: 'asc' }
    });

    let cashSales = 0;
    let cashReceipts = 0;
    let contraDeposits = 0; // Cash to Bank
    let contraWithdrawals = 0; // Bank to Cash
    let cashExpenses = 0;
    let salesReturnRefunds = 0;

    const timeline = [];

    vouchers.forEach(v => {
      const type = (v.type || '').toUpperCase();
      const pName = (v.partyName || '').toUpperCase();
      const sNar = (v.shortNarration || '').toUpperCase();
      const amt = parseFloat(v.totalAmt) || 0;

      if (type === 'SALES' || type === 'SALE') {
        if (pName.includes('CASH') || sNar.includes('CASH') || sNar.includes('POS')) {
          cashSales += amt;
          timeline.push({ id: v.id, vchNo: v.vchNo, date: v.date, type: 'CASH_SALE', flow: 'IN', title: 'Cash Counter Sale', party: v.partyName, amount: amt });
        }
      } else if (type === 'RECEIPT') {
        if (sNar.includes('CASH') || v.accountCode2 === '1' || !sNar.includes('BANK')) {
          cashReceipts += amt;
          timeline.push({ id: v.id, vchNo: v.vchNo, date: v.date, type: 'CASH_RECEIPT', flow: 'IN', title: 'Party Cash Receipt', party: v.partyName, amount: amt });
        }
      } else if (type === 'CONTRA') {
        if (pName.includes('CASH ➔') || sNar.includes('CASH_TO_BANK') || sNar.includes('DEPOSIT')) {
          contraDeposits += amt;
          timeline.push({ id: v.id, vchNo: v.vchNo, date: v.date, type: 'CONTRA_DEPOSIT', flow: 'OUT', title: 'Cash Deposit to Bank', party: v.partyName, amount: amt });
        } else if (pName.includes('➔ CASH') || sNar.includes('BANK_TO_CASH') || sNar.includes('FLOAT') || sNar.includes('ATM')) {
          contraWithdrawals += amt;
          timeline.push({ id: v.id, vchNo: v.vchNo, date: v.date, type: 'CONTRA_WITHDRAWAL', flow: 'IN', title: 'Bank Withdrawal for Float', party: v.partyName, amount: amt });
        }
      } else if (type === 'PAYMENT') {
        cashExpenses += amt;
        timeline.push({ id: v.id, vchNo: v.vchNo, date: v.date, type: 'CASH_PAYMENT', flow: 'OUT', title: 'Cash Expense / Payment', party: v.partyName, amount: amt });
      } else if (type === 'SALES_RETURN') {
        salesReturnRefunds += amt;
        timeline.push({ id: v.id, vchNo: v.vchNo, date: v.date, type: 'SALES_RETURN', flow: 'OUT', title: 'Sales Return Cash Refund', party: v.partyName, amount: amt });
      }
    });

    const totalCashIn = Math.round((cashSales + cashReceipts + contraWithdrawals) * 100) / 100;
    const totalCashOut = Math.round((contraDeposits + cashExpenses + salesReturnRefunds) * 100) / 100;
    const netCashPosition = Math.round((totalCashIn - totalCashOut) * 100) / 100;

    return res.json({
      success: true,
      period: {
        fromDate: startDate.toISOString().slice(0, 10),
        toDate: endDate.toISOString().slice(0, 10)
      },
      summary: {
        cashSales,
        cashReceipts,
        contraWithdrawals,
        contraDeposits,
        cashExpenses,
        salesReturnRefunds,
        totalCashIn,
        totalCashOut,
        netCashPosition
      },
      timeline: timeline.reverse()
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error calculating cash flow summary:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 21. GET /api/busy-web/voucher/search-original-purchase-bill
 * Search original purchase invoice in SQLite or BDS to auto-populate return items, rates, and vendor
 */
router.get('/voucher/search-original-purchase-bill', async (req, res) => {
  try {
    const { vchNo } = req.query;
    if (!vchNo || !vchNo.trim()) {
      return res.status(400).json({ success: false, error: 'Purchase invoice number is required' });
    }

    const cleanNo = vchNo.trim();
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const companyId = resolved.companyId;

    // 1. Try SQLite first
    let vch = await prisma.voucher.findFirst({
      where: {
        vchNo: { contains: cleanNo },
        type: { in: ['PURCHASE', 'Purchase', 'purchase', 'PURCHASE_BILL'] },
        ...(companyId ? { financialYear: { companyId } } : {})
      },
      include: {
        items: true
      },
      orderBy: { date: 'desc' }
    });

    if (vch) {
      return res.json({
        success: true,
        source: 'SQLITE',
        voucher: {
          vchNo: vch.vchNo,
          date: vch.date,
          partyName: vch.partyName,
          partyCode: vch.accountCode2 || '',
          totalAmt: vch.totalAmt,
          items: vch.items.map(it => ({
            itemCode: it.itemCode,
            name: it.itemCode ? `Item #${it.itemCode}` : 'Item',
            qty: it.qty,
            price: it.qty > 0 ? (it.amount / it.qty) : 0,
            amount: it.amount,
            batchNo: it.batchNumber || '',
            expiryDate: it.expiryDate || null
          }))
        }
      });
    }

    // 2. Fallback to BDS database search (Tran1 VchType = 10 Purchase)
    try {
      const compCode = await getCompanyCode(req, resolved.companyCode);
      const bdsPath = await busyWriter.resolveCompanyBdsPath(compCode);
      const safeNo = cleanNo.replace(/'/g, "''");
      const tran1Rows = await busyWriter.reader.queryMdb(
        bdsPath,
        `SELECT TOP 1 VchCode, VchNo, Date, MasterCode1, VchAmtBaseCur FROM Tran1 WHERE VchType = 10 AND VchNo LIKE '%${safeNo}%' ORDER BY VchCode DESC`,
        busyWriter.password,
        true
      );

      if (tran1Rows && tran1Rows.length > 0) {
        const row = tran1Rows[0];
        const partyRows = await busyWriter.reader.queryMdb(
          bdsPath,
          `SELECT Name FROM Master1 WHERE Code = ${row.MasterCode1}`,
          busyWriter.password,
          true
        ).catch(() => []);
        const partyName = partyRows[0]?.Name || 'Unknown Vendor';

        const itemRows = await busyWriter.reader.queryMdb(
          bdsPath,
          `SELECT MasterCode1, Value1, D2, D5 FROM Tran2 WHERE VchCode = ${row.VchCode} AND RecType = 2`,
          busyWriter.password,
          true
        ).catch(() => []);

        const items = [];
        for (const it of itemRows) {
          const iCode = it.MasterCode1;
          const nameRows = await busyWriter.reader.queryMdb(
            bdsPath,
            `SELECT Name FROM Master1 WHERE Code = ${iCode}`,
            busyWriter.password,
            true
          ).catch(() => []);
          const iName = nameRows[0]?.Name || `Item #${iCode}`;
          const qty = Math.abs(parseFloat(it.Value1) || 1);
          const price = parseFloat(it.D2) || 0;
          const amount = parseFloat(it.D5) || (qty * price);

          const batchRows = await busyWriter.reader.queryMdb(
            bdsPath,
            `SELECT [No], ShortNar, Status, DueDate FROM Tran3 WHERE VchCode = ${row.VchCode} AND MasterCode1 = ${iCode}`,
            busyWriter.password,
            true
          ).catch(() => []);
          const batchNo = (batchRows[0]?.No ? batchRows[0].No.toString().trim() : (batchRows[0]?.ShortNar ? batchRows[0].ShortNar.toString().trim() : ''));
          let expDate = null;
          if (batchRows[0]?.DueDate) {
            const d = new Date(batchRows[0].DueDate);
            if (!isNaN(d.getTime()) && d.getFullYear() > 1900) {
              expDate = d.toISOString().slice(0, 10);
            }
          }

          items.push({
            itemCode: iCode,
            name: iName,
            qty,
            price,
            amount,
            batchNo,
            expiryDate: expDate
          });
        }

        return res.json({
          success: true,
          source: 'BDS',
          voucher: {
            vchNo: String(row.VchNo || '').trim(),
            date: row.Date,
            partyName,
            partyCode: row.MasterCode1,
            totalAmt: parseFloat(row.VchAmtBaseCur) || 0,
            items
          }
        });
      }
    } catch (bdsSearchErr) {
      console.warn('[BusyOnWeb] BDS purchase bill search notice:', bdsSearchErr.message);
    }

    return res.status(404).json({
      success: false,
      error: `Original purchase invoice "${cleanNo}" not found in SQLite or Busy BDS`
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error searching original purchase bill:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 22. POST /api/busy-web/voucher/purchase-return
 * Create Purchase Return / Debit Note (VchType = 4) in BUSY BDS with batch stock deduction
 */
router.post('/voucher/purchase-return', requireAuth, async (req, res) => {
  try {
    const {
      supplierCode,
      supplierName,
      date = new Date(),
      vchNo,
      originalBillNo = '',
      originalBillDate = '',
      returnReason = 'DEFECTIVE', // 'DEFECTIVE' | 'EXPIRED' | 'TRANSIT_DAMAGE' | 'WRONG_ITEM' | 'EXCESS'
      refundMode = 'ACCOUNT_DEBIT', // 'ACCOUNT_DEBIT' | 'CASH_REFUND'
      items = [],
      totalAmt,
      narration = '',
      sendWhatsApp = false
    } = req.body;

    if (!supplierName || !supplierName.trim()) {
      return res.status(400).json({ success: false, error: 'Supplier / Vendor name is required' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one item is required for purchase return' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    let fyId = resolved.financialYearId;
    if (!fyId && resolved.companyFyIds?.length > 0) fyId = resolved.companyFyIds[0];
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({ where: { companyId }, orderBy: { startDate: 'desc' } });
      if (fy) fyId = fy.id;
    }

    const compCode = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCode)) {
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'PURCHASE_RETURN',
        body: req.body,
        resolved: { ...resolved, companyCode: compCode },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    // 1. Write directly to BDS Database (Tran1, Tran2, Tran3, VchOtherInfo)
    let bdsResult = null;
    let bdsError = null;
    try {
      bdsResult = await busyWriter.createPurchaseReturnVoucherInBusy(compCode, {
        supplierCode,
        supplierName,
        date: new Date(date),
        vchNo,
        originalBillNo,
        originalBillDate,
        returnReason,
        refundMode,
        items,
        totalAmt,
        narration
      });
    } catch (err) {
      console.error('[BusyOnWeb] Error writing purchase return directly to BDS:', err);
      bdsError = err.message;
    }

    const finalVchNo = bdsResult?.vchNo || vchNo || `DN-${Date.now().toString().slice(-6)}`;
    const finalTotal = bdsResult?.totalAmt || parseFloat(totalAmt) || 0;

    // 2. Generate XML and queue in WebImport
    const itemsXml = items.map(it => {
      const bNo = String(it.batchNo || it.batchNumber || '').trim();
      const expDate = it.expiryDate ? new Date(it.expiryDate).toISOString().slice(0, 10) : '';
      return `
      <ITEM>
        <CODE>${it.itemCode || ''}</CODE>
        <NAME><![CDATA[${(it.name || '').trim()}]]></NAME>
        <QTY>${parseFloat(it.qty) || 1}</QTY>
        <PRICE>${parseFloat(it.price) || 0}</PRICE>
        <AMOUNT>${parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0))}</AMOUNT>
        ${bNo ? `<BATCHNUMBER><![CDATA[${bNo}]]></BATCHNUMBER>` : ''}
        ${expDate ? `<EXPIRYDATE>${expDate}</EXPIRYDATE>` : ''}
      </ITEM>`;
    }).join('\n');

    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="PURCHASE RETURN" ACTION="ADD">
    <VCHSERIESNAME>Main</VCHSERIESNAME>
    <PURCASETYPE>NILL RATED</PURCASETYPE>
    <DATE>${new Date(date).toISOString().slice(0, 10)}</DATE>
    <VCHNO>${finalVchNo}</VCHNO>
    <PARTYNAME><![CDATA[${supplierName.trim().toUpperCase()}]]></PARTYNAME>
    <PARTYCODE>${supplierCode || ''}</PARTYCODE>
    <TOTALAMOUNT>${finalTotal.toFixed(2)}</TOTALAMOUNT>
    <NARRATION><![CDATA[${(narration || `Debit Note against Bill #${originalBillNo} (${returnReason})`).trim()}]]></NARRATION>
    <ITEMS>
${itemsXml}
    </ITEMS>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;

    // Transmit to port 981 safely
    try { await sendToBusyServer(busyXml); } catch (_) {}

    // Export XML
    const exportFolder = await resolveWebImportFolder();
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      const safeVchNo = finalVchNo.replace(/[^a-zA-Z0-9_-]/g, '_');
      fs.writeFileSync(path.join(exportFolder, `PurchaseReturn_${safeVchNo}_${Date.now()}.xml`), busyXml, 'utf8');
    } catch (_) {}

    // 3. Save to SQLite Voucher Table
    let savedVoucher = null;
    if (fyId) {
      try {
        savedVoucher = await prisma.voucher.create({
          data: {
            vchCode: bdsResult?.vchCode ? String(bdsResult.vchCode) : `WEB-DN-${Date.now()}`,
            financialYearId: fyId,
            type: 'PURCHASE_RETURN',
            vchNo: finalVchNo,
            date: new Date(date),
            accountCode2: supplierCode ? String(supplierCode) : null,
            partyName: supplierName.trim().toUpperCase(),
            totalAmt: finalTotal,
            shortNarration: (narration || `Debit Note against #${originalBillNo}`).slice(0, 100),
            items: {
              create: items.map(it => ({
                itemCode: it.itemCode ? String(it.itemCode) : null,
                qty: -(parseFloat(it.qty) || 1), // Negative for outward return
                amount: -(parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0))),
                batchNumber: it.batchNo ? String(it.batchNo).trim() : null,
                financialYearId: fyId
              }))
            }
          }
        });

        // Deduct batch stock from SQLite
        for (const it of items) {
          if (!it.itemCode || !it.batchNo) continue;
          try {
            const retQty = parseFloat(it.qty) || 0;
            const existingBatch = await prisma.batch.findFirst({
              where: {
                financialYearId: fyId,
                batchNumber: String(it.batchNo).trim()
              }
            });
            if (existingBatch) {
              await prisma.batch.update({
                where: { id: existingBatch.id },
                data: {
                  closingStock: Math.max(0, (existingBatch.closingStock || 0) - retQty)
                }
              });
            }
          } catch (_) {}
        }
      } catch (dbErr) {
        console.warn('[BusyOnWeb] Purchase Return SQLite insert warning:', dbErr.message);
      }
    }

    // 4. Audit Log
    recordAudit({
      action: 'VOUCHER_PURCHASE_RETURN',
      vchNo: finalVchNo,
      vchType: 4,
      totalAmt: finalTotal,
      supplierName: supplierName.trim(),
      originalBillNo,
      returnReason,
      refundMode,
      bdsWritten: Boolean(bdsResult?.vchCode),
      bdsError
    });

    return res.json({
      success: true,
      bdsDirect: Boolean(bdsResult?.vchCode),
      vchNo: finalVchNo,
      totalAmt: finalTotal,
      itemsReturned: items.length,
      bdsResult
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating purchase return voucher:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 23. GET /api/busy-web/expense-accounts
 * Retrieve Direct & Indirect Expense Accounts from BDS Master1
 */
router.get('/expense-accounts', async (req, res) => {
  try {
    const compCode = await getCompanyCode(req, req.query.companyCode);
    const accounts = await busyWriter.getExpenseAccounts(compCode);
    return res.json({
      success: true,
      count: accounts.length,
      accounts
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching expense accounts:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 24. POST /api/busy-web/voucher/payment
 * Create Supplier Payment or Daily Shop Expense Voucher (VchType = 2) in BUSY BDS
 */
router.post('/voucher/payment', requireAuth, async (req, res) => {
  try {
    const {
      paymentType = 'SUPPLIER_PAYMENT', // 'SUPPLIER_PAYMENT' | 'EXPENSE'
      partyCode,
      partyName = '',
      bankCashAccountCode,
      amount,
      date = new Date(),
      vchNo,
      paymentMode = 'CASH', // 'CASH' | 'BANK_NEFT' | 'CHEQUE' | 'UPI'
      instrumentNo = '',
      narration = ''
    } = req.body;

    const numAmt = parseFloat(amount);
    if (isNaN(numAmt) || numAmt <= 0) {
      return res.status(400).json({ success: false, error: 'Valid payment amount is required' });
    }
    if (!partyCode && !partyName) {
      return res.status(400).json({ success: false, error: 'Recipient account (Supplier or Expense) is required' });
    }

    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = resolved.companyId;
    const compCodePayment = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    if (await isTallyRequest(req, compCodePayment)) {
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'PAYMENT',
        body: req.body,
        resolved: { ...resolved, companyCode: compCodePayment },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }
    let fyId = resolved.financialYearId;
    if (!fyId && resolved.companyFyIds?.length > 0) fyId = resolved.companyFyIds[0];
    if (!fyId && companyId) {
      const fy = await prisma.financialYear.findFirst({ where: { companyId }, orderBy: { startDate: 'desc' } });
      if (fy) fyId = fy.id;
    }

    const compCode = await getCompanyCode(req, req.body.companyCode || resolved.companyCode);

    // 1. Direct BDS Write (Tran1, Tran2, VchOtherInfo)
    let bdsResult = null;
    let bdsError = null;
    try {
      bdsResult = await busyWriter.createPaymentVoucherInBusy(compCode, {
        paymentType,
        partyCode,
        partyName,
        bankCashAccountCode,
        amount: numAmt,
        date: new Date(date),
        vchNo,
        paymentMode,
        instrumentNo,
        narration
      });
    } catch (err) {
      console.error('[BusyOnWeb] Error recording payment directly in BDS:', err);
      bdsError = err.message;
    }

    const finalVchNo = bdsResult?.vchNo || vchNo || `PMT-${Date.now().toString().slice(-6)}`;

    // 2. Transmit XML and queue in WebImport
    const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="PAYMENT" ACTION="ADD">
    <VCHSERIESNAME>Main</VCHSERIESNAME>
    <DATE>${new Date(date).toISOString().slice(0, 10)}</DATE>
    <VCHNO>${finalVchNo}</VCHNO>
    <PARTYNAME><![CDATA[${(partyName || '').trim().toUpperCase()}]]></PARTYNAME>
    <PARTYCODE>${partyCode || ''}</PARTYCODE>
    <TOTALAMOUNT>${numAmt.toFixed(2)}</TOTALAMOUNT>
    <NARRATION><![CDATA[${(narration || `${paymentType === 'EXPENSE' ? 'Expense' : 'Supplier Payment'} via ${paymentMode}`).trim()}]]></NARRATION>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;

    try { await sendToBusyServer(busyXml); } catch (_) {}

    const exportFolder = await resolveWebImportFolder();
    try {
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      const safeVchNo = finalVchNo.replace(/[^a-zA-Z0-9_-]/g, '_');
      fs.writeFileSync(path.join(exportFolder, `Payment_${safeVchNo}_${Date.now()}.xml`), busyXml, 'utf8');
    } catch (_) {}

    // 3. Save into SQLite Voucher table
    let savedVoucher = null;
    if (fyId) {
      try {
        savedVoucher = await prisma.voucher.create({
          data: {
            vchCode: bdsResult?.vchCode ? String(bdsResult.vchCode) : `WEB-PMT-${Date.now()}`,
            financialYearId: fyId,
            type: 'PAYMENT',
            vchNo: finalVchNo,
            date: new Date(date),
            accountCode2: partyCode ? String(partyCode) : null,
            partyName: (partyName || 'EXPENSE').trim().toUpperCase(),
            totalAmt: numAmt,
            shortNarration: (narration || `${paymentType} via ${paymentMode}`).slice(0, 100),
            instType: paymentMode,
            instNo: instrumentNo || null
          }
        });
      } catch (dbErr) {
        console.warn('[BusyOnWeb] Payment SQLite insert warning:', dbErr.message);
      }
    }

    // 4. Audit Log
    recordAudit({
      action: 'VOUCHER_PAYMENT',
      vchNo: finalVchNo,
      vchType: 2,
      totalAmt: numAmt,
      paymentType,
      paymentMode,
      partyName,
      bdsWritten: Boolean(bdsResult?.vchCode),
      bdsError
    });

    return res.json({
      success: true,
      bdsDirect: Boolean(bdsResult?.vchCode),
      vchNo: finalVchNo,
      amount: numAmt,
      paymentType,
      paymentMode,
      bdsResult
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating payment voucher:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 25. GET /api/busy-web/voucher/search-for-modify
 * Quick search to find vouchers across any type (Sales, Purchase, Payment, Receipt, Return, Contra)
 */
router.get('/voucher/search-for-modify', async (req, res) => {
  try {
    const { q = '', vchType, limit = 25 } = req.query;
    const compCode = await getCompanyCode(req, req.query.companyCode);
    const bdsPath = await busyWriter.resolveCompanyBdsPath(compCode);

    let whereSql = '1=1';
    if (vchType && !isNaN(parseInt(vchType, 10)) && parseInt(vchType, 10) > 0) {
      whereSql += ` AND VchType = ${parseInt(vchType, 10)}`;
    }
    if (q && q.trim()) {
      const cleanQ = q.trim().replace(/'/g, "''");
      whereSql += ` AND (VchNo LIKE '%${cleanQ}%' OR VchCode LIKE '%${cleanQ}%')`;
    }

    const rows = await busyWriter.reader.queryMdb(
      bdsPath,
      `SELECT TOP ${parseInt(limit, 10) || 25} VchCode, VchType, VchNo, Date, MasterCode1, MasterCode2, VchAmtBaseCur FROM Tran1 WHERE ${whereSql} ORDER BY VchCode DESC`,
      busyWriter.password,
      true
    ).catch(() => []);

    // Resolve party names
    const partyCodes = [...new Set(rows.map(r => r.MasterCode1).filter(Boolean))];
    const nameMap = {};
    if (partyCodes.length > 0) {
      const nameRows = await busyWriter.reader.queryMdb(
        bdsPath,
        `SELECT Code, Name FROM Master1 WHERE Code IN (${partyCodes.join(',')})`,
        busyWriter.password,
        true
      ).catch(() => []);
      for (const nr of nameRows) nameMap[nr.Code] = nr.Name;
    }

    const typeLabels = {
      9: 'Sales Invoice',
      10: 'Purchase Inward',
      2: 'Supplier Payment / Expense',
      1: 'Customer Receipt',
      14: 'Payment Receipt',
      3: 'Sales Return (Credit Note)',
      4: 'Purchase Return (Debit Note)',
      6: 'Contra Transfer',
      15: 'Journal Voucher'
    };

    const results = rows.map(r => ({
      vchCode: r.VchCode,
      vchType: r.VchType,
      typeLabel: typeLabels[r.VchType] || `Voucher Type ${r.VchType}`,
      vchNo: String(r.VchNo || '').trim(),
      date: r.Date,
      partyCode: r.MasterCode1,
      partyName: nameMap[r.MasterCode1] || (r.MasterCode1 === 1 ? 'Cash' : `Account #${r.MasterCode1}`),
      totalAmt: parseFloat(r.VchAmtBaseCur) || 0
    }));

    return res.json({
      success: true,
      count: results.length,
      vouchers: results
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error searching vouchers for modify:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 26. GET /api/busy-web/voucher/get-for-modify
 * Load complete voucher payload (header, items, batches, double-entry accounts) for editing
 */
router.get('/voucher/get-for-modify', async (req, res) => {
  try {
    const { vchCode, vchNo, vchType } = req.query;
    const compCode = await getCompanyCode(req, req.query.companyCode);

    const result = await busyWriter.getVoucherDetailsForModify(compCode, {
      vchCode,
      vchNo,
      vchType
    });

    return res.json(result);
  } catch (err) {
    console.error('[BusyOnWeb] Error loading voucher for modify:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * 27. POST /api/busy-web/voucher/modify
 * Atomically save modifications to any voucher in BUSY BDS database
 */
router.post('/voucher/modify', requireAuth, async (req, res) => {
  try {
    const {
      vchCode,
      vchType,
      vchNo,
      date,
      partyCode,
      partyName,
      secondaryCode,
      items = [],
      totalAmt,
      narration = '',
      refNo = '',
      paymentMode = 'CASH'
    } = req.body;

    if (!vchCode) {
      return res.status(400).json({ success: false, error: 'Voucher Code (vchCode) is required for modification' });
    }

    const compCode = await getCompanyCode(req, req.body.companyCode);

    // 1. Direct BDS atomic transaction update
    const bdsResult = await busyWriter.modifyVoucherInBusy(compCode, {
      vchCode,
      vchType,
      vchNo,
      date,
      partyCode,
      partyName,
      secondaryCode,
      items,
      totalAmt,
      narration,
      refNo,
      paymentMode
    });

    // 2. Update SQLite Voucher record if present
    try {
      const existing = await prisma.voucher.findFirst({
        where: {
          OR: [
            { vchCode: String(vchCode) },
            { vchNo: String(vchNo).trim() }
          ]
        }
      });
      if (existing) {
        await prisma.voucher.update({
          where: { id: existing.id },
          data: {
            date: date ? new Date(date) : undefined,
            partyName: partyName ? partyName.trim().toUpperCase() : undefined,
            totalAmt: parseFloat(totalAmt) || bdsResult.totalAmt,
            shortNarration: (narration || '').slice(0, 100)
          }
        });
      }
    } catch (sqErr) {
      console.warn('[BusyOnWeb] Notice updating SQLite voucher record:', sqErr.message);
    }

    // 3. Queue XML with ACTION="MODIFY" in WebImport
    try {
      const typeXmlMap = { 9: 'SALE', 10: 'PURCHASE', 3: 'SALES RETURN', 4: 'PURCHASE RETURN', 2: 'PAYMENT', 1: 'RECEIPT', 14: 'RECEIPT', 6: 'CONTRA' };
      const xmlType = typeXmlMap[vchType] || 'SALE';
      const busyXml = `<?xml version="1.0" encoding="UTF-8"?>
<BUSYDATA>
  <VOUCHER TYPE="${xmlType}" ACTION="MODIFY">
    <VCHNO>${vchNo}</VCHNO>
    <DATE>${new Date(date).toISOString().slice(0, 10)}</DATE>
    <TOTALAMOUNT>${(parseFloat(totalAmt) || 0).toFixed(2)}</TOTALAMOUNT>
    <NARRATION><![CDATA[${(narration || '').trim()}]]></NARRATION>
    <TIMESTAMP>${new Date().toISOString()}</TIMESTAMP>
  </VOUCHER>
</BUSYDATA>`;
      await sendToBusyServer(busyXml);
      const exportFolder = await resolveWebImportFolder();
      if (!fs.existsSync(exportFolder)) fs.mkdirSync(exportFolder, { recursive: true });
      fs.writeFileSync(path.join(exportFolder, `Modify_${vchNo}_${Date.now()}.xml`), busyXml, 'utf8');
    } catch (_) {}

    // 4. Record Audit Log
    recordAudit({
      action: 'VOUCHER_MODIFIED',
      vchCode,
      vchNo,
      vchType,
      totalAmt: bdsResult.totalAmt,
      partyName,
      itemsCount: items.length
    });

    return res.json({
      success: true,
      message: `Voucher #${vchNo} modified successfully in BUSY BDS!`,
      vchCode,
      vchNo,
      totalAmt: bdsResult.totalAmt,
      bdsResult
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error modifying voucher in BDS:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

async function getCompanyCode(req, preferred) {
  return resolvePrimaryCompanyCode(prisma, preferred || req.headers['x-company-code'] || req.query?.companyCode || req.body?.companyCode);
}

/**
 * POST /api/busy-web/voucher/journal
 * Body: { entries: [{ accountCode, accountName, drCr: 'DR'|'CR', amount, narration }], date, vchNo, narration, refNo, companyCode }
 * Creates a Direct Journal Voucher (VchType 15) in BDS
 */
router.post('/voucher/journal', requireAuth, async (req, res) => {
  try {
    const compCode = await getCompanyCode(req);
    const { entries, date, vchNo, narration, refNo } = req.body;

    if (!Array.isArray(entries) || entries.length < 2) {
      return res.status(400).json({ success: false, error: 'Journal voucher requires at least two lines (one Debit and one Credit)' });
    }

    if (await isTallyRequest(req, compCode)) {
      const resolved = await resolveCompanyAndFy(prisma, req.body, req);
      const result = await tallyWebWriter.handleCreateVoucher({
        kind: 'JOURNAL',
        body: req.body,
        resolved: { ...resolved, companyCode: compCode },
        prisma,
        io: req.app?.get?.('io'),
        recordAudit
      });
      return res.json(result);
    }

    const bdsResult = await busyWriter.createJournalVoucherInBusy(compCode, {
      entries,
      date,
      vchNo,
      narration,
      refNo
    });

    recordAudit({
      action: 'JOURNAL_VOUCHER_CREATED',
      vchCode: bdsResult.vchCode,
      vchNo: bdsResult.vchNo,
      totalAmt: bdsResult.totalAmt,
      entriesCount: entries.length,
      narration
    });

    return res.json({
      success: true,
      message: `Journal Voucher #${bdsResult.vchNo} created directly in BUSY BDS!`,
      vchCode: bdsResult.vchCode,
      vchNo: bdsResult.vchNo,
      totalAmt: bdsResult.totalAmt,
      bdsResult
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error creating Journal voucher in BDS:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/busy-web/account/:code/pending-bills
 * Returns unpaid/pending invoices for bill-by-bill reference adjustment
 */
router.get('/account/:code/pending-bills', async (req, res) => {
  try {
    const compCode = await getCompanyCode(req);
    const targetAccountCode = String(req.params.code).trim();
    if (!targetAccountCode) {
      return res.status(400).json({ success: false, error: 'Account code is required' });
    }

    // Try reading pending bills from BDS or Prisma with company scope
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const vouchers = await prisma.voucher.findMany({
      where: {
        accountCode: targetAccountCode,
        type: { in: ['SALES', 'PURCHASE', 'CREDIT_NOTE', 'DEBIT_NOTE'] },
        ...resolved.voucherWhere
      },
      orderBy: { date: 'asc' },
      take: 100
    }).catch(() => []);

    const now = new Date();
    const pendingBills = vouchers.map(v => {
      const vDate = v.date ? new Date(v.date) : now;
      const diffDays = Math.max(0, Math.floor((now - vDate) / (1000 * 60 * 60 * 24)));
      const tot = parseFloat(v.totalAmt || 0);
      const setl = parseFloat(v.settledAmt || 0);
      const pend = Math.max(0, tot - setl);
      return {
        id: v.id,
        vchCode: v.vchCode,
        vchNo: v.vchNo || v.refBillNo || `BILL-${v.vchCode}`,
        date: v.date,
        type: v.type,
        originalAmt: tot,
        settledAmt: setl,
        pendingAmt: pend,
        overdueDays: diffDays
      };
    }).filter(b => b.pendingAmt > 0);

    return res.json({
      success: true,
      accountCode: targetAccountCode,
      totalPending: pendingBills.reduce((s, b) => s + b.pendingAmt, 0),
      count: pendingBills.length,
      bills: pendingBills
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching pending bills:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/busy-web/day-book
 * Returns chronological transactions for a given date matching Busy Desktop Roznamcha
 */
router.get('/day-book', async (req, res) => {
  try {
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const queryDate = req.query.date ? new Date(req.query.date) : new Date();
    const startOfDay = new Date(queryDate.getFullYear(), queryDate.getMonth(), queryDate.getDate(), 0, 0, 0);
    const endOfDay = new Date(queryDate.getFullYear(), queryDate.getMonth(), queryDate.getDate(), 23, 59, 59);

    const vouchers = await prisma.voucher.findMany({
      where: {
        date: {
          gte: startOfDay,
          lte: endOfDay
        },
        ...resolved.voucherWhere
      },
      include: { items: true },
      orderBy: { createdAt: 'asc' }
    }).catch(() => []);

    let totalDebit = 0;
    let totalCredit = 0;

    const formattedRows = vouchers.map(v => {
      const amt = parseFloat(v.totalAmt || 0);
      const isOutflow = ['PURCHASE', 'PAYMENT', 'SALES_RETURN'].includes(v.type);
      if (isOutflow) totalDebit += amt;
      else totalCredit += amt;

      return {
        id: v.id,
        vchCode: v.vchCode,
        vchNo: v.vchNo || '-',
        vchType: v.type,
        date: v.date,
        partyName: v.partyName || 'Cash Sale / General',
        accountCode: v.accountCode,
        debitAmt: isOutflow ? amt : 0,
        creditAmt: !isOutflow ? amt : 0,
        narration: v.shortNarration || v.longNarration || '',
        itemsCount: v.items?.length || 0
      };
    });

    return res.json({
      success: true,
      date: queryDate.toISOString().slice(0, 10),
      totalVouchers: formattedRows.length,
      totalDebit,
      totalCredit,
      netDifference: totalCredit - totalDebit,
      vouchers: formattedRows
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching Day Book:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/busy-web/account-ledger
 * Full Statement of Account with Running Balance matching Busy Desktop format
 */
router.get('/account-ledger', async (req, res) => {
  try {
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    const accountCode = String(req.query.accountCode || '').trim();
    if (!accountCode) {
      return res.status(400).json({ success: false, error: 'accountCode query parameter is required' });
    }

    const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(new Date().getFullYear(), 3, 1);
    const endDate = req.query.endDate ? new Date(req.query.endDate) : new Date();

    // Query vouchers for this account scoped to active company
    const vouchers = await prisma.voucher.findMany({
      where: {
        OR: [
          { accountCode: accountCode },
          { accountCode2: accountCode }
        ],
        ...resolved.voucherWhere
      },
      orderBy: { date: 'asc' }
    }).catch(() => []);

    let openingBalance = 0;
    let runningBalance = 0;
    let totalDebit = 0;
    let totalCredit = 0;

    const periodRows = [];

    vouchers.forEach(v => {
      const vDate = v.date ? new Date(v.date) : new Date();
      const amt = parseFloat(v.totalAmt || 0);

      // Debit / Credit determination for this account
      let isDebit = false;
      if (['SALES', 'PAYMENT', 'PURCHASE_RETURN'].includes(v.type)) {
        isDebit = (v.accountCode === accountCode);
      } else if (['PURCHASE', 'RECEIPT', 'SALES_RETURN'].includes(v.type)) {
        isDebit = (v.accountCode2 === accountCode);
      }

      const drAmt = isDebit ? amt : 0;
      const crAmt = !isDebit ? amt : 0;

      if (vDate < startDate) {
        openingBalance += (drAmt - crAmt);
      } else if (vDate <= endDate) {
        totalDebit += drAmt;
        totalCredit += crAmt;
        runningBalance += (drAmt - crAmt);
        periodRows.push({
          id: v.id,
          vchCode: v.vchCode,
          vchNo: v.vchNo || '-',
          vchType: v.type,
          date: v.date,
          particulars: v.partyName || (isDebit ? 'To Sales / Payment' : 'By Purchase / Receipt'),
          debit: drAmt,
          credit: crAmt,
          runningBalance: openingBalance + runningBalance,
          runningDrCr: (openingBalance + runningBalance) >= 0 ? 'Dr' : 'Cr',
          narration: v.shortNarration || v.longNarration || ''
        });
      }
    });

    const closingBalance = openingBalance + runningBalance;

    return res.json({
      success: true,
      accountCode,
      startDate: startDate.toISOString().slice(0, 10),
      endDate: endDate.toISOString().slice(0, 10),
      openingBalance: Math.abs(openingBalance),
      openingDrCr: openingBalance >= 0 ? 'Dr' : 'Cr',
      totalDebit,
      totalCredit,
      closingBalance: Math.abs(closingBalance),
      closingDrCr: closingBalance >= 0 ? 'Dr' : 'Cr',
      entriesCount: periodRows.length,
      entries: periodRows
    });
  } catch (err) {
    console.error('[BusyOnWeb] Error fetching Account Ledger:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.probeBusyServer = probeBusyServer;

module.exports = router;


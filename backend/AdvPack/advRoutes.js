'use strict';

const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
let express;
try {
  express = require('express');
} catch {
  express = require(path.join(__dirname, '..', 'node_modules', 'express'));
}
const router = express.Router();
const ROOT_DATA_DIR = fs.existsSync(path.resolve(__dirname, '..', 'data'))
  ? path.resolve(__dirname, '..', 'data')
  : path.resolve(__dirname, '..', '..', 'Data');
const SOFTWARE_DIRECTORIES_PATH = path.join(ROOT_DATA_DIR, 'software_directories.json');

const PfaDataParser = require('./pfaDataParser');
const PfaDbfReader = require('./pfaDbfReader');
const PfaSyncService = require('./pfaSyncService');
const AdvSyncEngine = require('./advSyncEngine');
const { advWatcherService } = require('./advWatcherService');
const { getDefaultPfaFolder } = require('../src/config/appConfig');
const { getSharedPrisma } = require('../src/utils/prismaClient');
const { calculateCashAndBankBalances } = require('../src/utils/cashHelper');

function resolveDefaultAdvPath(explicitPath = null) {
  if (explicitPath && String(explicitPath).trim()) return String(explicitPath).trim();
  const configPath = SOFTWARE_DIRECTORIES_PATH;
  if (fs.existsSync(configPath)) {
    try {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (config.adv?.path && fs.existsSync(config.adv.path)) return config.adv.path;
    } catch (_) {}
  }
  return getDefaultPfaFolder();
}

function getPrisma() {
  try {
    return getSharedPrisma();
  } catch (_) {
    try {
      const backendPrismaPath = path.join(__dirname, '..', 'node_modules', '@prisma/client');
      const { PrismaClient } = fs.existsSync(backendPrismaPath)
        ? require(backendPrismaPath)
        : require('@prisma/client');
      return new PrismaClient();
    } catch (_) {
      return null;
    }
  }
}

let tunnelService = null;
try {
  tunnelService = require('../src/services/tunnelService');
} catch (_) {}

let whatsappService = null;
try {
  whatsappService = require('../src/services/whatsappService');
} catch (_) {}

async function getEffectivePublicBaseUrl(req) {
  if (tunnelService) {
    try {
      const status = await tunnelService.getStatus();
      if (status && status.publicUrl) {
        return status.publicUrl.replace(/\/+$/, '');
      }
    } catch (_) {}
  }

  const prisma = getPrisma();
  if (prisma) {
    try {
      const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      if (setting && (setting.busyPassbookBaseUrl || setting.passbookBaseUrl)) {
        const configured = (setting.busyPassbookBaseUrl || setting.passbookBaseUrl).trim();
        if (!configured.includes('localhost') && !configured.includes('127.0.0.1')) {
          return configured.replace(/\/+$/, '');
        }
      }
    } catch (_) {}
  }

  if (req && req.get('host') && !req.get('host').includes('localhost') && !req.get('host').includes('127.0.0.1')) {
    const proto = req.protocol || 'http';
    return `${proto}://${req.get('host')}`;
  }

  return 'https://passbook.busysync.in';
}

// 1. Connection & Status Info
router.get('/status', async (req, res) => {
  try {
    const configPath = SOFTWARE_DIRECTORIES_PATH;
    let configuredPath = getDefaultPfaFolder();
    let enabled = true;

    if (fs.existsSync(configPath)) {
      try {
        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (config.adv?.path) configuredPath = config.adv.path;
        if (config.adv?.enabled !== undefined) enabled = config.adv.enabled;
      } catch (_) {}
    }

    const exists = Boolean(configuredPath && fs.existsSync(configuredPath));
    let datCount = 0;
    if (exists) {
      try {
        const files = fs.readdirSync(configuredPath);
        datCount = files.filter(f => /^\$[a-z]_.*\.dat$/i.test(f)).length;
      } catch (_) {}
    }

    const syncStatus = AdvSyncEngine.getStatus();
    const watcherStatus = advWatcherService ? advWatcherService.getStatus() : null;

    return res.json({
      success: true,
      software: 'ADV',
      label: 'AdvPACK / PFA 9.1',
      configuredPath,
      exists,
      enabled,
      databasesFound: datCount,
      sync: syncStatus,
      watcher: watcherStatus
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Discover Companies in ADV Folder
router.get('/companies', async (req, res) => {
  try {
    const targetPath = resolveDefaultAdvPath(req.query.path);
    if (!targetPath || !fs.existsSync(targetPath)) {
      return res.status(404).json({
        success: false,
        error: `ADV directory not found at: ${targetPath || '(not configured)'}`,
        companies: []
      });
    }

    const parser = new PfaDataParser(targetPath);
    const companies = parser.scanCompanies();

    return res.json({
      success: true,
      path: targetPath,
      count: companies.length,
      companies: companies.map(c => ({
        companyCode: c.companyCode,
        rawCompCode: c.rawCompCode,
        name: c.name,
        gstin: c.gstin || '',
        year: c.year,
        financialYears: c.financialYears,
        summary: {
          accounts: c.accounts.length,
          items: c.items.length,
          batches: c.batches.length,
          vouchers: (c.vouchers || []).length,
          materialCenters: (c.materialCenters || []).length
        }
      }))
    });

  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Trigger Dedicated ADV Synchronization
router.post('/sync', async (req, res) => {
  try {
    const { folderPath, companyCode, isAsync = true } = req.body || {};

    const syncEngine = new AdvSyncEngine({ folderPath });

    if (isAsync) {
      // Fire and forget (progress sent over socket.io 'adv_sync_progress')
      syncEngine.runSync({ targetCompanyCode: companyCode, folderPath })
        .then(result => {
          console.log(`[AdvRoute] Background ADV sync finished for ${companyCode || 'ALL'}`);
        })
        .catch(err => {
          console.error(`[AdvRoute] Background ADV sync failed:`, err.message);
        });

      return res.json({
        success: true,
        message: `ADV synchronization started for ${companyCode || 'all PFA companies'}. Follow live progress in the dashboard.`,
        companyCode: companyCode || 'ALL',
        software: 'ADV'
      });
    } else {
      // Synchronous wait
      const result = await syncEngine.runSync({ targetCompanyCode: companyCode, folderPath });
      return res.json({
        success: true,
        message: 'ADV synchronization completed successfully.',
        ...result
      });
    }
  } catch (err) {
    const statusCode = err.message.includes('already running') ? 409 : 500;
    return res.status(statusCode).json({
      success: false,
      error: err.message
    });
  }
});

// 4. Progress SSE / Polling Endpoint
router.get('/sync-progress', (req, res) => {
  const status = AdvSyncEngine.getStatus();
  return res.json({
    success: true,
    software: 'ADV',
    ...status
  });
});

// 5. Reset Stale Lock
router.post('/sync-reset', (req, res) => {
  try {
    const result = AdvSyncEngine.resetLock();
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Last Sync Stats
router.get('/stats', (req, res) => {
  return res.json({
    success: true,
    software: 'ADV',
    stats: AdvSyncEngine.lastSyncStats
  });
});

// 7. Watcher Controls
router.get('/watcher/status', (req, res) => {
  return res.json({
    success: true,
    watcher: advWatcherService ? advWatcherService.getStatus() : null
  });
});

router.post('/watcher/start', (req, res) => {
  try {
    if (advWatcherService) advWatcherService.start();
    return res.json({
      success: true,
      message: 'ADV real-time file watcher started.',
      watcher: advWatcherService ? advWatcherService.getStatus() : null
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/watcher/stop', (req, res) => {
  try {
    if (advWatcherService) advWatcherService.stop();
    return res.json({
      success: true,
      message: 'ADV real-time file watcher stopped.',
      watcher: advWatcherService ? advWatcherService.getStatus() : null
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/watcher/restart', (req, res) => {
  try {
    const { folderPath } = req.body || {};
    if (advWatcherService) advWatcherService.restart(folderPath);
    return res.json({
      success: true,
      message: 'ADV real-time file watcher restarted.',
      watcher: advWatcherService ? advWatcherService.getStatus() : null
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 8. DBF Tables Inspection & Diagnostics Endpoint
router.get('/inspect/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const targetPath = resolveDefaultAdvPath(req.query.path);

    if (!targetPath || !fs.existsSync(targetPath)) {
      return res.status(404).json({
        success: false,
        error: `ADV directory not found at: ${targetPath || '(not configured)'}`
      });
    }

    // Extract raw company code: e.g. PFA_26001 -> 001, 26001 -> 001, 001 -> 001
    const compMatch = rawCode.match(/(?:PFA_)?(?:(\d{2}))?(\d{3})/i);
    const rawComp = compMatch ? compMatch[2] : (rawCode.replace(/\D/g, '').slice(-3) || '001');

    const allFiles = fs.readdirSync(targetPath);
    // Find files matching $<x>_*${rawComp}.* or company.dat
    const tablePattern = new RegExp(`^\\$[a-z]_(\\d{2})?${rawComp}\\.`, 'i');
    const matchedFiles = allFiles.filter(f => tablePattern.test(f) || f.toLowerCase() === 'company.dat');

    const tableDetails = [];
    let totalBytes = 0;
    let mainDatRecords = 0;
    let lastModified = null;

    for (const f of matchedFiles) {
      const fullPath = path.join(targetPath, f);
      try {
        const stats = fs.statSync(fullPath);
        totalBytes += stats.size;
        if (!lastModified || stats.mtime > lastModified) {
          lastModified = stats.mtime;
        }

        const ext = path.extname(f).toLowerCase();
        let headerInfo = null;
        let fields = [];

        // If .dat, .bk1-.bk5, or .dbf, read DBF schema
        if (['.dat', '.bk1', '.bk2', '.bk3', '.bk4', '.bk5', '.dbf'].includes(ext)) {
          try {
            const reader = new PfaDbfReader(fullPath);
            const schema = reader.readSchema();
            headerInfo = schema.header;
            fields = (schema.fields || []).map(fd => ({
              name: fd.name,
              type: fd.type,
              len: fd.len,
              dec: fd.dec
            }));
            if (ext === '.dat') {
              mainDatRecords = headerInfo.numRecs;
            }
          } catch (readErr) {
            headerInfo = { error: readErr.message };
          }
        }

        tableDetails.push({
          fileName: f,
          extension: ext.toUpperCase().replace('.', ''),
          sizeBytes: stats.size,
          sizeFormatted: `${(stats.size / 1024).toFixed(1)} KB`,
          recordsCount: headerInfo?.numRecs ?? null,
          lastUpdated: headerInfo?.lastUpdate ?? null,
          modifiedAt: stats.mtime.toISOString(),
          fieldCount: fields.length,
          fields: fields.slice(0, 12),
          health: headerInfo?.error ? 'LOCKED_OR_ERROR' : 'HEALTHY'
        });
      } catch (statErr) {
        tableDetails.push({
          fileName: f,
          extension: path.extname(f).toUpperCase().replace('.', ''),
          error: statErr.message,
          health: 'UNREADABLE'
        });
      }
    }

    // Sort: .dat first, then .BK2, .BK4, etc.
    tableDetails.sort((a, b) => {
      if (a.extension === 'DAT') return -1;
      if (b.extension === 'DAT') return 1;
      return a.fileName.localeCompare(b.fileName);
    });

    const parser = new PfaDataParser(targetPath);
    const multiYears = parser.discoverCompanyYears(rawComp);

    return res.json({
      success: true,
      software: 'ADV',
      companyCode: rawCode,
      rawCompCode: rawComp,
      folderPath: targetPath,
      inspectionTimestamp: new Date().toISOString(),
      summary: {
        totalTablesFound: matchedFiles.length,
        totalSizeBytes: totalBytes,
        totalSizeFormatted: `${(totalBytes / 1024).toFixed(1)} KB`,
        mainDatRecords,
        lastFileModified: lastModified ? lastModified.toISOString() : null,
        overallStatus: tableDetails.every(t => t.health === 'HEALTHY') ? 'HEALTHY' : 'WARNING'
      },
      discoveredYears: multiYears,
      tables: tableDetails
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 9. Send WhatsApp Bill Receipt Endpoint for AdvPACK Voucher
router.post('/send-bill-whatsapp', async (req, res) => {
  try {
    const { voucherCode, phone, companyName } = req.body || {};
    if (!voucherCode) {
      return res.status(400).json({ success: false, error: 'voucherCode is required' });
    }

    const syncService = new PfaSyncService();
    if (!syncService.prisma) {
      return res.status(500).json({ success: false, error: 'Database service unavailable' });
    }

    const voucher = await syncService.prisma.voucher.findFirst({
      where: { vchCode: voucherCode },
      include: { items: true, billSundries: true }
    });

    if (!voucher) {
      return res.status(404).json({ success: false, error: `Voucher ${voucherCode} not found` });
    }

    if (phone) {
      voucher.mobileNo = phone;
    }

    const result = await syncService.dispatchAdvBillNotification(voucher, companyName);
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 10. Master Mapping & Tax Setup Endpoint
router.get('/mapping', (req, res) => {
  return res.json({
    success: true,
    software: 'ADV',
    label: 'AdvPACK / PFA 9.1 Master Mapping Rules',
    accountGroupRules: [
      { pattern: 'CASH, CASH A/C', targetGroup: 'Cash-in-hand', description: 'Liquid cash drawer & POS retail register' },
      { pattern: 'BANK, SBI, HDFC, ICICI, BOB, AXIS, PAYTM', targetGroup: 'Bank Accounts', description: 'Commercial banking & digital collection accounts' },
      { pattern: 'PURCHASE, KHARIDI', targetGroup: 'Purchase Accounts', description: 'Goods & inventory acquisition ledgers' },
      { pattern: 'SALE, BIKRI', targetGroup: 'Sales Accounts', description: 'Revenue & retail turnover accounts' },
      { pattern: 'FREIGHT, HAMALI, WAGES, TRANSPORT', targetGroup: 'Direct Expenses', description: 'Inward handling, transport & labor' },
      { pattern: 'GST, TAX, DUTIES, TDS', targetGroup: 'Duties & Taxes', description: 'Central, State & Integrated GST liabilities' },
      { pattern: 'ROUND OFF, SALARY, RENT, ELECTRIC, EXPENSE', targetGroup: 'Indirect Expenses', description: 'Overheads & operating expenditure' },
      { pattern: 'DISCOUNT, INTEREST, INCOME', targetGroup: 'Indirect Incomes', description: 'Vendor cash discounts & miscellaneous income' },
      { pattern: 'PLANT, MACHINERY, FURNITURE, VEHICLE, BUILDING', targetGroup: 'Fixed Assets', description: 'Capital equipment & permanent property' },
      { pattern: 'Positive opening balance / Debtor', targetGroup: 'Sundry Debtors', description: 'Receivables / Customers (Farmers & Retail Buyers)' },
      { pattern: 'Negative opening balance / Creditor', targetGroup: 'Sundry Creditors', description: 'Payables / Suppliers & Distributors' }
    ],
    itemCategories: [
      { category: 'PESTICIDE', hsnCode: '38089910', gstRate: 18, description: 'Insecticides, Fungicides, Herbicides & Crop Protection' },
      { category: 'FERTILISER', hsnCode: '31052000', gstRate: 5, description: 'Chemical, Mineral & Water-Soluble Fertilizers (Urea, DAP, SSP, NPK)' },
      { category: 'SEEDS', hsnCode: '12099990', gstRate: 0, description: 'Agricultural sowing seeds (Cotton, Soyabean, Paddy, Vegetables)' }
    ],
    uomUnits: [
      { code: 'LTR', label: 'Litre', aliases: ['L', 'LTR', 'LITRE'] },
      { code: 'ML', label: 'Millilitre', aliases: ['ML', 'MILLILITRE'] },
      { code: 'KG', label: 'Kilogram', aliases: ['KG', 'KGS'] },
      { code: 'GM', label: 'Gram', aliases: ['GM', 'GMS'] },
      { code: 'BAG', label: 'Bag', aliases: ['BAG', 'KATTE'] },
      { code: 'BOTTLE', label: 'Bottle', aliases: ['BTL', 'BOTTLE'] },
      { code: 'NOS', label: 'Numbers', aliases: ['NOS', 'PIECES', 'PACK'] }
    ],
    voucherTypes: [
      { subType: 'SALE', type: 'SALES', label: 'Sales Invoice (Retail POS & Credit Sales)' },
      { subType: 'RCPT', type: 'RECEIPT', label: 'Payment Receipt (Customer Collections)' },
      { subType: 'PYMT', type: 'PAYMENT', label: 'Supplier Payment (Distributor Disbursements)' },
      { subType: 'PURC', type: 'PURCHASE', label: 'Purchase Bill (Stock Inward)' },
      { subType: 'SALR', type: 'SALES_RETURN', label: 'Sales Return (Customer Product Returns)' },
      { subType: 'PURR', type: 'PURCHASE_RETURN', label: 'Purchase Return (Supplier Debits)' },
      { subType: 'CONTR', type: 'CONTRA', label: 'Contra Voucher (Bank Deposit / Withdrawal)' },
      { subType: 'CRNT', type: 'CREDIT_NOTE', label: 'Credit Note (Customer Rebates & Allowances)' },
      { subType: 'DBNT', type: 'DEBIT_NOTE', label: 'Debit Note (Vendor Claims & Rate Differences)' },
      { subType: 'JRNL', type: 'JOURNAL', label: 'Journal Entry (Adjustments & Transfers)' }
    ],
    customerMappings: loadCustomerMappingStore().mappings || [],
    voucherOverrides: loadCustomerMappingStore().voucherOverrides || {}
  });
});

// 11. 1-Click AdvPACK Database Backup Endpoint
router.post('/backup', async (req, res) => {
  try {
    const { companyCode, folderPath } = req.body || {};
    const targetPath = resolveDefaultAdvPath(folderPath);

    if (!targetPath || !fs.existsSync(targetPath)) {
      return res.status(404).json({ success: false, error: `ADV directory not found at: ${targetPath || '(not configured)'}` });
    }

    const backupDir = path.join(targetPath, 'Backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const allFiles = fs.readdirSync(targetPath);
    let compFilter = null;
    if (companyCode) {
      const compMatch = companyCode.match(/(?:PFA_)?(?:(\d{2}))?(\d{3})/i);
      compFilter = compMatch ? compMatch[2] : companyCode.replace(/\D/g, '').slice(-3);
    }

    const matchedFiles = allFiles.filter(f => {
      const lower = f.toLowerCase();
      if (compFilter) {
        const fileMatch = lower.match(/^\$[a-z]_(\d{2})?(\d{3})\./i);
        if (fileMatch && fileMatch[2] !== compFilter) return false;
      }
      return (
        /^\$[a-z]_/i.test(lower) && (
          lower.endsWith('.dat') ||
          lower.includes('.bk') ||
          lower.endsWith('.cdx') ||
          lower.endsWith('.ini') ||
          lower.endsWith('.cfg') ||
          lower.endsWith('.k01')
        )
      ) || lower === 'company.dat';
    });

    if (matchedFiles.length === 0) {
      return res.status(400).json({ success: false, error: 'No AdvPACK database files found to back up.' });
    }

    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const timestampStr = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const zipName = `AdvPACK_Backup_${compFilter ? 'Comp' + compFilter + '_' : ''}${timestampStr}.zip`;
    const zipPath = path.join(backupDir, zipName);

    const fileArgs = matchedFiles.map(f => `'${path.join(targetPath, f)}'`).join(', ');
    const psCmd = `powershell -NoProfile -Command "Compress-Archive -Path ${fileArgs} -DestinationPath '${zipPath}' -Force"`;

    execSync(psCmd, { stdio: 'pipe', timeout: 60000 });

    if (!fs.existsSync(zipPath)) {
      throw new Error('Backup archive was not created.');
    }

    const stats = fs.statSync(zipPath);
    return res.json({
      success: true,
      message: `AdvPACK backup archive created successfully with ${matchedFiles.length} files.`,
      backup: {
        fileName: zipName,
        filePath: zipPath,
        sizeBytes: stats.size,
        sizeFormatted: `${(stats.size / 1024).toFixed(1)} KB`,
        fileCount: matchedFiles.length,
        createdAt: stats.mtime.toISOString(),
        companyCode: companyCode || 'ALL'
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 12. List Backups History Endpoint
router.get('/backups', (req, res) => {
  try {
    const targetPath = resolveDefaultAdvPath(req.query.path);
    if (!targetPath) {
      return res.json({ success: true, count: 0, backups: [] });
    }

    const backupDir = path.join(targetPath, 'Backups');
    if (!fs.existsSync(backupDir)) {
      return res.json({ success: true, count: 0, backups: [] });
    }

    const files = fs.readdirSync(backupDir).filter(f => f.toLowerCase().endsWith('.zip'));
    const backups = files.map(f => {
      const fullPath = path.join(backupDir, f);
      try {
        const stats = fs.statSync(fullPath);
        return {
          fileName: f,
          filePath: fullPath,
          sizeBytes: stats.size,
          sizeFormatted: `${(stats.size / 1024).toFixed(1)} KB`,
          createdAt: stats.mtime.toISOString()
        };
      } catch (_) {
        return null;
      }
    }).filter(Boolean);

    backups.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return res.json({
      success: true,
      backupDir,
      count: backups.length,
      backups
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 13. GST & HSN Breakdown Report Endpoint
router.get('/gst-report/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: rawCode },
          { companyCode: `PFA_${rawCode}` },
          { companyCode: rawCode.replace('PFA_', '') }
        ]
      }
    });

    if (!comp) {
      return res.status(404).json({ success: false, error: `Company ${rawCode} not found` });
    }

    const salesVouchers = await prisma.voucher.findMany({
      where: {
        financialYear: { companyId: comp.id },
        type: 'SALES'
      },
      include: {
        items: true,
        billSundries: true
      }
    });

    const itemsMaster = await prisma.item.findMany({
      where: { companyId: comp.id }
    });
    const itemMap = new Map();
    itemsMaster.forEach(it => itemMap.set(it.itemCode, it));

    let grossSales = 0;
    let totalTaxable = 0;
    let totalCgst = 0;
    let totalSgst = 0;

    const categorySummary = {
      PESTICIDE_18: { category: 'PESTICIDE', gstRate: 18, hsnCode: '38089910', taxableAmt: 0, cgstAmt: 0, sgstAmt: 0, totalAmt: 0, qty: 0 },
      FERTILISER_5: { category: 'FERTILISER', gstRate: 5, hsnCode: '31052000', taxableAmt: 0, cgstAmt: 0, sgstAmt: 0, totalAmt: 0, qty: 0 },
      SEEDS_0: { category: 'SEEDS', gstRate: 0, hsnCode: '12099990', taxableAmt: 0, cgstAmt: 0, sgstAmt: 0, totalAmt: 0, qty: 0 }
    };

    const hsnMap = new Map();
    let b2bCount = 0;
    let b2cCount = 0;

    for (const v of salesVouchers) {
      grossSales += Number(v.totalAmt || 0);
      const isB2b = !!(v.longNarration && v.longNarration.includes('GST'));
      if (isB2b) b2bCount++;
      else b2cCount++;

      let vCgst = 0;
      let vSgst = 0;
      if (v.billSundries) {
        for (const s of v.billSundries) {
          const nm = (s.name || '').toUpperCase();
          if (nm.includes('CGST')) vCgst += Number(s.amount || 0);
          if (nm.includes('SGST')) vSgst += Number(s.amount || 0);
        }
      }
      totalCgst += vCgst;
      totalSgst += vSgst;

      if (v.items && v.items.length > 0) {
        for (const vi of v.items) {
          const master = itemMap.get(vi.itemCode);
          const hsn = master?.hsnCode || (master?.parentGrp?.toUpperCase().includes('FERT') ? '31052000' : (master?.parentGrp?.toUpperCase().includes('SEED') ? '12099990' : '38089910'));
          const cat = master?.taxCategory?.toUpperCase() || (hsn === '31052000' ? 'FERTILISER' : (hsn === '12099990' ? 'SEEDS' : 'PESTICIDE'));
          const amt = Number(vi.amount || 0);
          const qty = Number(vi.qty || 1);

          totalTaxable += amt;

          if (cat.includes('FERT') || hsn === '31052000') {
            const tax = amt * 0.05;
            categorySummary.FERTILISER_5.taxableAmt += amt;
            categorySummary.FERTILISER_5.cgstAmt += tax / 2;
            categorySummary.FERTILISER_5.sgstAmt += tax / 2;
            categorySummary.FERTILISER_5.totalAmt += amt + tax;
            categorySummary.FERTILISER_5.qty += qty;
          } else if (cat.includes('SEED') || hsn === '12099990') {
            categorySummary.SEEDS_0.taxableAmt += amt;
            categorySummary.SEEDS_0.totalAmt += amt;
            categorySummary.SEEDS_0.qty += qty;
          } else {
            const tax = amt * 0.18;
            categorySummary.PESTICIDE_18.taxableAmt += amt;
            categorySummary.PESTICIDE_18.cgstAmt += tax / 2;
            categorySummary.PESTICIDE_18.sgstAmt += tax / 2;
            categorySummary.PESTICIDE_18.totalAmt += amt + tax;
            categorySummary.PESTICIDE_18.qty += qty;
          }

          if (!hsnMap.has(hsn)) {
            hsnMap.set(hsn, {
              hsnCode: hsn,
              description: cat.includes('FERT') ? 'Fertilizers & Plant Nutrients' : (cat.includes('SEED') ? 'Agricultural Seeds' : 'Crop Protection & Pesticides'),
              category: cat,
              rate: cat.includes('FERT') ? 5 : (cat.includes('SEED') ? 0 : 18),
              totalQty: 0,
              taxableAmt: 0,
              cgstAmt: 0,
              sgstAmt: 0,
              totalAmt: 0
            });
          }
          const hsnRec = hsnMap.get(hsn);
          hsnRec.totalQty += qty;
          hsnRec.taxableAmt += amt;
          const lineTax = amt * (hsnRec.rate / 100);
          hsnRec.cgstAmt += lineTax / 2;
          hsnRec.sgstAmt += lineTax / 2;
          hsnRec.totalAmt += amt + lineTax;
        }
      }
    }

    return res.json({
      success: true,
      software: 'ADV',
      companyCode: comp.companyCode,
      companyName: comp.name,
      gstin: comp.gstin,
      summary: {
        totalSalesVouchers: salesVouchers.length,
        grossTurnover: Math.round(grossSales * 100) / 100,
        totalTaxableAmount: Math.round(totalTaxable * 100) / 100,
        totalCgstAmount: Math.round(totalCgst * 100) / 100,
        totalSgstAmount: Math.round(totalSgst * 100) / 100,
        totalTaxCollected: Math.round((totalCgst + totalSgst) * 100) / 100,
        b2bInvoicesCount: b2bCount,
        b2cInvoicesCount: b2cCount
      },
      categories: Object.values(categorySummary).map(c => ({
        ...c,
        taxableAmt: Math.round(c.taxableAmt * 100) / 100,
        cgstAmt: Math.round(c.cgstAmt * 100) / 100,
        sgstAmt: Math.round(c.sgstAmt * 100) / 100,
        totalAmt: Math.round(c.totalAmt * 100) / 100
      })),
      hsnSummary: Array.from(hsnMap.values()).map(h => ({
        ...h,
        taxableAmt: Math.round(h.taxableAmt * 100) / 100,
        cgstAmt: Math.round(h.cgstAmt * 100) / 100,
        sgstAmt: Math.round(h.sgstAmt * 100) / 100,
        totalAmt: Math.round(h.totalAmt * 100) / 100
      }))
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 14. Agro Expiry Radar & Dead Stock Alert Endpoint
router.get('/expiry-alerts/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const daysThreshold = parseInt(req.query.days || '90', 10);
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: rawCode },
          { companyCode: `PFA_${rawCode}` },
          { companyCode: rawCode.replace('PFA_', '') }
        ]
      }
    });

    if (!comp) {
      return res.status(404).json({ success: false, error: `Company ${rawCode} not found` });
    }

    const batches = await prisma.batch.findMany({
      where: { companyId: comp.id },
      include: { item: true }
    });

    const now = new Date();
    const alerts = [];
    let expiredCount = 0;
    let critical30Count = 0;
    let warning60Count = 0;
    let attention90Count = 0;
    let totalStockAtRisk = 0;

    for (const b of batches) {
      if (!b.expiryDate) continue;
      const expDate = new Date(b.expiryDate);
      const diffMs = expDate.getTime() - now.getTime();
      const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      let status = 'SAFE';
      let urgency = 4;
      if (diffDays < 0) {
        status = 'EXPIRED';
        urgency = 0;
        expiredCount++;
      } else if (diffDays <= 30) {
        status = 'CRITICAL_30_DAYS';
        urgency = 1;
        critical30Count++;
      } else if (diffDays <= 60) {
        status = 'WARNING_60_DAYS';
        urgency = 2;
        warning60Count++;
      } else if (diffDays <= daysThreshold) {
        status = 'ATTENTION_90_DAYS';
        urgency = 3;
        attention90Count++;
      }

      if (urgency < 4) {
        totalStockAtRisk += (b.closingStock || 0);
      }

      alerts.push({
        batchId: b.id,
        batchNumber: b.batchNumber,
        itemCode: b.itemCode,
        itemName: b.item?.name || b.itemCode,
        mfgInfo: b.item?.mfgData || null,
        category: b.item?.parentGrp || 'Agro Product',
        closingStock: b.closingStock,
        mfgDate: b.mfgDate ? b.mfgDate.toISOString().slice(0, 10) : null,
        expiryDate: expDate.toISOString().slice(0, 10),
        daysRemaining: diffDays,
        status,
        urgency
      });
    }

    alerts.sort((a, b) => a.urgency - b.urgency || a.daysRemaining - b.daysRemaining);

    return res.json({
      success: true,
      software: 'ADV',
      companyCode: comp.companyCode,
      companyName: comp.name,
      daysThreshold,
      summary: {
        totalBatches: batches.length,
        totalWithExpiry: alerts.length,
        expiredCount,
        critical30Count,
        warning60Count,
        attention90Count,
        totalAtRiskBatches: expiredCount + critical30Count + warning60Count + attention90Count,
        totalStockQtyAtRisk: totalStockAtRisk
      },
      alerts: alerts.slice(0, 200)
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 15. Village-wise Farmer Outstanding Ledger Endpoint
router.get('/farmer-outstanding/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: rawCode },
          { companyCode: `PFA_${rawCode}` },
          { companyCode: rawCode.replace('PFA_', '') }
        ]
      }
    });

    if (!comp) {
      return res.status(404).json({ success: false, error: `Company ${rawCode} not found` });
    }

    const accounts = await prisma.account.findMany({
      where: { companyId: comp.id }
    });

    // Multi-Year Roll-Forward support: If requested or multi-year files exist
    const multiYearRequested = req.query.multiYear === 'true' || req.query.allYears === 'true';
    const multiYearBalanceMap = new Map();
    if (multiYearRequested) {
      try {
        const rawCompCode = comp.companyCode.replace(/^PFA_(\d{2})?/, '') || '001';
        const advPath = resolveDefaultAdvPath(req.query.path);
        const parser = new PfaDataParser(advPath);
        const multiYearList = parser.getMultiYearFarmerBalances(rawCompCode);
        for (const item of multiYearList) {
          multiYearBalanceMap.set(item.name.toUpperCase(), item);
        }
      } catch (_) {}
    }

    const villageMap = new Map();
    let totalDues = 0;
    let totalDebtors = 0;

    for (const acc of accounts) {
      const isDebtor = (acc.parentGrp || '').toLowerCase().includes('debtor') ||
                       (acc.parentGrp || '').toLowerCase().includes('farmer') ||
                       (acc.parentGrp || '').toLowerCase().includes('retailer') ||
                       acc.openingBal > 0;

      if (!isDebtor) continue;

      let village = acc.address ? acc.address.trim() : null;
      if (!village && acc.name.includes(',')) {
        village = acc.name.split(',')[1].trim();
      }
      village = village || 'Sadak Arjuni / General';

      const myData = multiYearBalanceMap.get(acc.name.toUpperCase());
      const balance = myData ? Number(myData.runningBalance || 0) : Number(acc.openingBal || 0);
      if (balance > 0) totalDues += balance;
      totalDebtors++;

      if (!villageMap.has(village)) {
        villageMap.set(village, {
          village,
          farmerCount: 0,
          totalOutstanding: 0,
          farmers: []
        });
      }

      const vRec = villageMap.get(village);
      vRec.farmerCount++;
      vRec.totalOutstanding += balance;
      vRec.farmers.push({
        masterCode: acc.masterCode,
        name: acc.name,
        mobileNo: acc.mobileNo || null,
        aadharNo: acc.aadharNo || null,
        balance,
        creditDays: acc.creditDays || 30
      });
    }

    const villages = Array.from(villageMap.values()).map(v => ({
      ...v,
      totalOutstanding: Math.round(v.totalOutstanding * 100) / 100,
      farmers: v.farmers.sort((a, b) => b.balance - a.balance)
    }));

    villages.sort((a, b) => b.totalOutstanding - a.totalOutstanding);

    return res.json({
      success: true,
      software: 'ADV',
      companyCode: comp.companyCode,
      companyName: comp.name,
      summary: {
        totalDebtorFarmers: totalDebtors,
        totalOutstandingDues: Math.round(totalDues * 100) / 100,
        villageCount: villages.length
      },
      villages
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 16. Print-Ready HTML Tax Invoice Receipt (A4 & 3-Inch Thermal POS)
router.get('/invoice-html/:voucherCode', async (req, res) => {
  try {
    const { voucherCode } = req.params;
    const format = (req.query.format || 'a4').toLowerCase();
    const prisma = getPrisma();
    if (!prisma) return res.status(500).send('Database service unavailable');

    const voucher = await prisma.voucher.findFirst({
      where: { vchCode: voucherCode },
      include: {
        items: true,
        billSundries: true,
        financialYear: { include: { company: true } }
      }
    });

    if (!voucher) return res.status(404).send(`Voucher ${voucherCode} not found`);

    const comp = voucher.financialYear?.company || {
      name: 'Business Entity',
      address: '',
      gstin: ''
    };
    const syncSetting = await prisma.syncSettings.findFirst().catch(() => null);
    const displayShopName = syncSetting?.shopName || comp.name || 'Business Entity';
    const displayShopAddress = syncSetting?.shopAddress || comp.address || '';
    const displayShopGstin = syncSetting?.shopGstin || comp.gstin || '';
    const displayShopPhone = syncSetting?.shopPhone || '';
    const displayUpiId = syncSetting?.busyUpiId || '';

    const itemCodes = (voucher.items || []).map(i => i.itemCode);
    const itemsMaster = await prisma.item.findMany({
      where: { itemCode: { in: itemCodes } }
    });
    const masterMap = new Map();
    itemsMaster.forEach(i => masterMap.set(i.itemCode, i));

    const toWords = (num) => {
      const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
      const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
      const n = ('000000000' + Math.floor(num)).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
      if (!n) return '';
      let str = '';
      str += (n[1] != 0) ? (a[Number(n[1])] || b[n[1][0]] + ' ' + a[n[1][1]]) + 'Crore ' : '';
      str += (n[2] != 0) ? (a[Number(n[2])] || b[n[2][0]] + ' ' + a[n[2][1]]) + 'Lakh ' : '';
      str += (n[3] != 0) ? (a[Number(n[3])] || b[n[3][0]] + ' ' + a[n[3][1]]) + 'Thousand ' : '';
      str += (n[4] != 0) ? (a[Number(n[4])] || b[n[4][0]] + ' ' + a[n[4][1]]) + 'Hundred ' : '';
      str += (n[5] != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n[5])] || b[n[5][0]] + ' ' + a[n[5][1]]) : '';
      return str.trim() ? str.trim() + ' Rupees Only' : 'Zero Rupees Only';
    };

    const isThermal = format === 'thermal';
    const billDate = voucher.date ? new Date(voucher.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
    const totalAmt = Number(voucher.totalAmt || 0).toFixed(2);
    const words = toWords(voucher.totalAmt || 0);

    const partyName = voucher.partyName || 'Walk-in Cash Customer';
    const address = voucher.address || 'Local';
    const mobileNo = voucher.mobileNo || '-';
    const aadharNo = voucher.aadharNo || '-';

    // Build pre-formatted bilingual WhatsApp bill link
    const cleanPhone = String(mobileNo || '').replace(/\D/g, '').slice(-10);
    const waText = encodeURIComponent(
      `🌾 *${comp.name}*\n` +
      `🧾 बिल क्र. / Bill No: *${voucher.vchNo || voucher.vchCode}*\n` +
      `📅 दिनांक / Date: ${billDate}\n` +
      `👤 शेतकरी / Customer: *${partyName}*` + (address && address !== 'Local' ? ` (${address})` : '') + `\n` +
      `---------------------------------\n` +
      `📦 *खरेदी साहित्य / Items:*\n` +
      (voucher.items || []).map(it => {
        const itmName = masterMap.get(it.itemCode)?.name || it.itemCode.replace(/^PFA_ITEM_\d+_/, '').replace(/_/g, ' ');
        const rate = (it.qty > 0 ? (Number(it.amount || 0) / it.qty) : Number(it.amount || 0)).toFixed(2);
        return `• ${itmName} : ${it.qty || 1} नग @ ₹${rate} = ₹${Number(it.amount || 0).toFixed(2)}`;
      }).join('\n') + `\n` +
      `---------------------------------\n` +
      `💰 *एकूण रक्कम / Total: ₹${totalAmt}*\n\n` +
      `धन्यवाद! पुन्हा भेट द्या. 🙏`
    );
    const waLink = cleanPhone.length === 10 ? `https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${waText}` : null;

    let totalTaxable = 0;
    const itemRows = (voucher.items && voucher.items.length > 0) ? voucher.items.map((it, idx) => {
      const master = masterMap.get(it.itemCode);
      const hsn = master?.hsnCode || '38089910';
      const mfgData = master?.mfgData || '';
      const amt = Number(it.amount || 0);
      const qty = Number(it.qty || 1);
      const rate = qty > 0 ? (amt / qty).toFixed(2) : amt.toFixed(2);
      totalTaxable += amt;

      return `
        <tr>
          <td style="text-align: center;">${idx + 1}</td>
          <td><strong>${master?.name || it.itemCode.replace(/^PFA_ITEM_\d+_/, '').replace(/_/g, ' ')}</strong>${mfgData ? `<div style="font-size: 11px; color: #555;">${mfgData}</div>` : ''}</td>
          <td style="text-align: center;">${hsn}</td>
          <td style="text-align: center;">${it.batchNumber || 'DEFAULT'}</td>
          <td style="text-align: right;">${qty}</td>
          <td style="text-align: right;">₹${rate}</td>
          <td style="text-align: right; font-weight: bold;">₹${amt.toFixed(2)}</td>
        </tr>
      `;
    }).join('') : `
      <tr>
        <td colspan="7" style="text-align: center; padding: 15px;">Retail Walk-in Counter Sale (Items as per DayBook Record)</td>
      </tr>
    `;

    // Tax rows
    let taxRows = '';
    if (voucher.billSundries && voucher.billSundries.length > 0) {
      taxRows = voucher.billSundries.map(s => `
        <tr>
          <td colspan="6" style="text-align: right; font-weight: 500;">${s.name} (${s.rate || 0}%):</td>
          <td style="text-align: right; font-weight: bold;">₹${Number(s.amount || 0).toFixed(2)}</td>
        </tr>
      `).join('');
    }

    const html = isThermal ? `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Receipt ${voucher.vchNo || voucher.vchCode}</title>
  <style>
    body { font-family: monospace; font-size: 12px; margin: 0; padding: 10px; width: 78mm; color: #000; background: #fff; }
    .header { text-align: center; border-bottom: 1px dashed #000; padding-bottom: 6px; margin-bottom: 8px; }
    .title { font-size: 15px; font-weight: bold; }
    .meta-line { display: flex; justify-content: space-between; margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th { border-bottom: 1px solid #000; text-align: left; padding: 4px 0; font-size: 11px; }
    td { padding: 4px 0; font-size: 11px; vertical-align: top; }
    .total-section { border-top: 1px dashed #000; margin-top: 6px; padding-top: 6px; font-size: 13px; font-weight: bold; }
    .footer { text-align: center; margin-top: 10px; border-top: 1px dashed #000; padding-top: 6px; font-size: 10px; }
    @media print {
      body { width: 78mm; margin: 0; padding: 2mm; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom: 10px; text-align: center; display: flex; justify-content: center; gap: 8px; flex-wrap: wrap;">
    <button onclick="window.print()" style="padding: 6px 12px; background: #16a34a; color: white; border: none; border-radius: 4px; font-weight: bold; cursor: pointer;">🖨️ Print Slip</button>
    ${waLink ? `<a href="${waLink}" target="_blank" style="padding: 6px 12px; background: #25D366; color: white; border-radius: 4px; text-decoration: none; font-weight: bold;">📲 WhatsApp</a>` : ''}
    <a href="?format=a4" style="padding: 6px 10px; background: #e2e8f0; color: #334155; border-radius: 4px; font-size: 11px; text-decoration: none; font-weight: 600;">Switch to A4</a>
  </div>

  <div class="header">
    <div class="title">${displayShopName}</div>
    ${displayShopAddress ? `<div>${displayShopAddress}</div>` : ''}
    ${displayShopGstin ? `<div>GSTIN: ${displayShopGstin}</div>` : ''}
    ${displayShopPhone ? `<div>PH: ${displayShopPhone}</div>` : ''}
    <div style="font-weight: bold; margin-top: 4px;">*** RETAIL CASH MEMO ***</div>
  </div>

  <div class="meta-line"><span>Bill / बिल: <strong>${voucher.vchNo || voucher.vchCode}</strong></span> <span>Date: ${billDate}</span></div>
  <div class="meta-line"><span>Farmer / शेतकरी: <strong>${partyName}</strong></span></div>
  ${address ? `<div class="meta-line"><span>Village / गाव: ${address}</span></div>` : ''}
  ${mobileNo !== '-' ? `<div class="meta-line"><span>Mobile: ${mobileNo}</span></div>` : ''}
  ${aadharNo !== '-' ? `<div class="meta-line"><span>Aadhar: ${aadharNo}</span></div>` : ''}

  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th style="text-align: center;">Qty</th>
        <th style="text-align: right;">Rate</th>
        <th style="text-align: right;">Amt</th>
      </tr>
    </thead>
    <tbody>
      ${(voucher.items || []).map(it => {
        const itmName = masterMap.get(it.itemCode)?.name || it.itemCode.replace(/^PFA_ITEM_\d+_/, '').replace(/_/g, ' ');
        const rate = (it.qty > 0 ? (Number(it.amount || 0) / it.qty) : Number(it.amount || 0)).toFixed(2);
        return `
          <tr>
            <td>
              <strong>${itmName}</strong>
              ${it.batchNumber && it.batchNumber !== 'DEFAULT' ? `<div style="font-size: 9px; color: #555;">Batch: ${it.batchNumber}</div>` : ''}
            </td>
            <td style="text-align: center;">${it.qty || 1}</td>
            <td style="text-align: right;">₹${rate}</td>
            <td style="text-align: right; font-weight: bold;">₹${Number(it.amount || 0).toFixed(2)}</td>
          </tr>
        `;
      }).join('') || `<tr><td colspan="4">Voucher Entry Amount: ₹${totalAmt}</td></tr>`}
    </tbody>
  </table>

  <div class="total-section">
    <div class="meta-line"><span>NET TOTAL:</span> <span>₹${totalAmt}</span></div>
  </div>

  <div class="footer">
    <div>Goods once sold will not be returned.</div>
    <div>Seeds & Fertilizers certified standard.</div>
    <div style="margin-top: 4px; font-weight: bold;">*** Thank You! Visit Again ***</div>
  </div>
</body>
</html>
    ` : `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Tax Invoice - ${voucher.vchNo || voucher.vchCode}</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 0; padding: 25px; background: #f8fafc; color: #1e293b; }
    .invoice-card { max-width: 850px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1); }
    .header-table { width: 100%; border-collapse: collapse; border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 16px; }
    .brand-title { font-size: 24px; font-weight: 800; color: #0f766e; margin-bottom: 4px; letter-spacing: -0.5px; }
    .lic-badge { display: inline-block; background: #f0fdf4; border: 1px solid #bbf7d0; color: #15803d; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 4px; margin-top: 4px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 16px; margin-bottom: 16px; font-size: 13px; }
    .info-group div { margin-bottom: 4px; }
    table.items-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px; }
    table.items-table th { background: #0f766e; color: #fff; padding: 8px 10px; font-weight: 600; text-align: left; }
    table.items-table td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
    .total-box { margin-left: auto; width: 340px; border: 1px solid #e2e8f0; border-radius: 6px; background: #f8fafc; padding: 12px; font-size: 13px; margin-bottom: 16px; }
    .total-line { display: flex; justify-content: space-between; margin-bottom: 4px; }
    .grand-total { font-size: 16px; font-weight: 800; color: #0f766e; border-top: 1px solid #cbd5e1; padding-top: 6px; margin-top: 6px; }
    .words-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 4px; padding: 8px 12px; font-size: 12px; color: #065f46; margin-bottom: 16px; font-weight: 500; }
    .footer-grid { display: grid; grid-template-columns: 2fr 1fr; gap: 20px; border-top: 1px solid #e2e8f0; padding-top: 16px; font-size: 11px; color: #64748b; }
    @media print {
      body { background: #fff; padding: 0; }
      .invoice-card { border: none; box-shadow: none; padding: 0; max-width: 100%; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="max-width: 850px; margin: 0 auto 15px auto; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
    <a href="javascript:history.back()" style="color: #64748b; text-decoration: none; font-size: 13px; font-weight: 500;">← Back</a>
    <div style="display: flex; gap: 8px; align-items: center;">
      ${waLink ? `<a href="${waLink}" target="_blank" style="padding: 7px 14px; background: #25D366; color: #fff; text-decoration: none; border-radius: 4px; font-weight: 600; font-size: 13px; display: inline-flex; align-items: center; gap: 4px;">📲 Share on WhatsApp</a>` : ''}
      <a href="?format=thermal" style="padding: 6px 12px; background: #e2e8f0; color: #334155; text-decoration: none; border-radius: 4px; font-size: 12px; font-weight: 600;">3-Inch Thermal View</a>
      <button onclick="window.print()" style="padding: 7px 16px; background: #0f766e; color: #fff; border: none; border-radius: 4px; font-weight: 600; cursor: pointer; font-size: 13px;">🖨️ Print Tax Invoice (A4)</button>
    </div>
  </div>

  <div class="invoice-card">
    <table class="header-table">
      <tr>
        <td style="vertical-align: top;">
          <div class="brand-title">${displayShopName}</div>
          ${displayShopAddress ? `<div style="font-size: 13px; color: #475569;">${displayShopAddress}</div>` : ''}
          ${displayShopGstin ? `<div style="font-size: 13px; font-weight: 600; color: #334155; margin-top: 2px;">GSTIN: ${displayShopGstin}</div>` : ''}
        </td>
        <td style="text-align: right; vertical-align: top;">
          <div style="font-size: 18px; font-weight: 800; color: #0f766e; text-transform: uppercase;">TAX INVOICE</div>
          <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Original for Recipient</div>
          <div style="font-size: 13px; margin-top: 8px;"><strong>Invoice No:</strong> ${voucher.vchNo || voucher.vchCode}</div>
          <div style="font-size: 13px;"><strong>Date:</strong> ${billDate}</div>
        </td>
      </tr>
    </table>

    <div class="info-grid">
      <div class="info-group">
        <div style="font-weight: 700; color: #0f766e; text-transform: uppercase; font-size: 11px; margin-bottom: 6px;">Billed To / Buyer (Farmer)</div>
        <div><strong>Name:</strong> ${partyName}</div>
        <div><strong>Village / Gaon:</strong> ${address}</div>
        <div><strong>Mobile:</strong> ${mobileNo}</div>
        ${aadharNo !== '-' ? `<div><strong>Aadhar No:</strong> ${aadharNo}</div>` : ''}
      </div>
      <div class="info-group">
        <div style="font-weight: 700; color: #0f766e; text-transform: uppercase; font-size: 11px; margin-bottom: 6px;">Voucher Information</div>
        <div><strong>Voucher Type:</strong> ${voucher.type} (PFA 9.1 AdvPACK)</div>
        <div><strong>Payment Mode:</strong> Cash / Counter POS</div>
        ${voucher.instNo ? `<div><strong>Ref / Cheque No:</strong> ${voucher.instNo}</div>` : ''}
        ${voucher.refBillNo ? `<div><strong>Ref Bill:</strong> ${voucher.refBillNo} (${voucher.refBillDate || ''})</div>` : ''}
      </div>
    </div>

    <table class="items-table">
      <thead>
        <tr>
          <th style="width: 40px; text-align: center;">#</th>
          <th>Item Description & Pack</th>
          <th style="width: 90px; text-align: center;">HSN Code</th>
          <th style="width: 110px; text-align: center;">Batch No</th>
          <th style="width: 60px; text-align: right;">Qty</th>
          <th style="width: 90px; text-align: right;">Rate (₹)</th>
          <th style="width: 100px; text-align: right;">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
        ${taxRows}
      </tbody>
    </table>

    <div style="display: flex; justify-content: space-between; align-items: flex-start;">
      <div style="flex: 1; margin-right: 20px;">
        <div class="words-box">
          <strong>Amount in Words:</strong><br>${words}
        </div>
        ${displayUpiId ? `<div style="font-size: 12px; color: #475569; padding: 10px; background: #f1f5f9; border-radius: 6px;">
          <strong>Digital UPI Payment / Passbook:</strong><br>
          UPI ID: <strong>${displayUpiId}</strong> | Scan QR via PhonePe / GPay / Paytm
        </div>` : ''}
      </div>

      <div class="total-box">
        <div class="total-line"><span>Taxable Amount:</span> <span>₹${totalTaxable > 0 ? totalTaxable.toFixed(2) : totalAmt}</span></div>
        <div class="total-line"><span>CGST / SGST Taxes:</span> <span>Included in Bill</span></div>
        <div class="total-line grand-total"><span>Net Payable:</span> <span>₹${totalAmt}</span></div>
      </div>
    </div>

    <div class="footer-grid">
      <div>
        <strong>Terms & Conditions:</strong>
        <ol style="padding-left: 14px; margin: 4px 0;">
          <li>All seeds are tested for germination under the Seeds Act 1966.</li>
          <li>Fertilizers and pesticides are supplied in original manufacturer sealed containers.</li>
          <li>Goods once sold will not be accepted back or exchanged without this tax invoice.</li>
          <li>Subject to Gondia jurisdiction only.</li>
        </ol>
      </div>
      <div style="text-align: right; display: flex; flex-direction: column; justify-content: flex-end;">
        <div style="height: 50px;"></div>
        <div style="border-top: 1px solid #94a3b8; font-weight: 700; color: #1e293b; padding-top: 4px;">
          For ${comp.name}<br>
          <span style="font-size: 10px; font-weight: normal; color: #64748b;">(Authorized Signatory)</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
    `;

    res.setHeader('Content-Type', 'text/html');
    return res.send(html);
  } catch (err) {
    return res.status(500).send('Error generating invoice HTML: ' + err.message);
  }
});

// 17. Financial Statements (Trial Balance, Profit & Loss, Balance Sheet)
router.get('/financial-statements/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const statementType = (req.query.type || 'all').toLowerCase();
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: rawCode },
          { companyCode: `PFA_${rawCode}` },
          { companyCode: rawCode.replace('PFA_', '') }
        ]
      }
    });

    if (!comp) return res.status(404).json({ success: false, error: `Company ${rawCode} not found` });

    const accounts = await prisma.account.findMany({ where: { companyId: comp.id } });
    const vouchers = await prisma.voucher.findMany({
      where: { financialYear: { companyId: comp.id } },
      include: { items: true, billSundries: true }
    });

    const accountBalances = new Map();
    accounts.forEach(a => {
      accountBalances.set(a.masterCode, {
        masterCode: a.masterCode,
        name: a.name,
        parentGrp: a.parentGrp || 'Suspense Account',
        openingBal: Number(a.openingBal || 0),
        debitAmt: 0,
        creditAmt: 0,
        closingBal: Number(a.openingBal || 0)
      });
    });

    for (const v of vouchers) {
      const amt = Number(v.totalAmt || 0);
      if (v.type === 'SALES') {
        if (v.accountCode && accountBalances.has(v.accountCode)) accountBalances.get(v.accountCode).creditAmt += amt;
        if (v.accountCode2 && accountBalances.has(v.accountCode2)) accountBalances.get(v.accountCode2).debitAmt += amt;
      } else if (v.type === 'PURCHASE') {
        if (v.accountCode && accountBalances.has(v.accountCode)) accountBalances.get(v.accountCode).debitAmt += amt;
        if (v.accountCode2 && accountBalances.has(v.accountCode2)) accountBalances.get(v.accountCode2).creditAmt += amt;
      } else if (v.type === 'RECEIPT') {
        if (v.accountCode && accountBalances.has(v.accountCode)) accountBalances.get(v.accountCode).debitAmt += amt;
        if (v.accountCode2 && accountBalances.has(v.accountCode2)) accountBalances.get(v.accountCode2).creditAmt += amt;
      } else if (v.type === 'PAYMENT') {
        if (v.accountCode2 && accountBalances.has(v.accountCode2)) accountBalances.get(v.accountCode2).creditAmt += amt;
        if (v.accountCode && accountBalances.has(v.accountCode)) accountBalances.get(v.accountCode).debitAmt += amt;
      } else if (v.type === 'CONTRA') {
        if (v.accountCode && accountBalances.has(v.accountCode)) accountBalances.get(v.accountCode).debitAmt += amt;
        if (v.accountCode2 && accountBalances.has(v.accountCode2)) accountBalances.get(v.accountCode2).creditAmt += amt;
      } else if (v.type === 'SALES_RETURN') {
        if (v.accountCode && accountBalances.has(v.accountCode)) accountBalances.get(v.accountCode).debitAmt += amt;
        if (v.accountCode2 && accountBalances.has(v.accountCode2)) accountBalances.get(v.accountCode2).creditAmt += amt;
      } else if (v.type === 'PURCHASE_RETURN') {
        if (v.accountCode && accountBalances.has(v.accountCode)) accountBalances.get(v.accountCode).creditAmt += amt;
        if (v.accountCode2 && accountBalances.has(v.accountCode2)) accountBalances.get(v.accountCode2).debitAmt += amt;
      }
    }

    let totalDr = 0;
    let totalCr = 0;
    const trialBalanceRows = [];

    for (const acc of accountBalances.values()) {
      acc.closingBal = acc.openingBal + acc.debitAmt - acc.creditAmt;
      acc.closingDr = acc.closingBal > 0 ? acc.closingBal : 0;
      acc.closingCr = acc.closingBal < 0 ? Math.abs(acc.closingBal) : 0;
      totalDr += acc.closingDr;
      totalCr += acc.closingCr;
      trialBalanceRows.push(acc);
    }

    // Profit & Loss calculation
    let salesTotal = 0;
    let salesReturnTotal = 0;
    let purchaseTotal = 0;
    let purchaseReturnTotal = 0;
    let directExpensesTotal = 0;
    let indirectExpensesTotal = 0;
    let indirectIncomesTotal = 0;

    for (const acc of accountBalances.values()) {
      const grp = (acc.parentGrp || '').toLowerCase();
      if (grp.includes('sales')) salesTotal += acc.creditAmt - acc.debitAmt;
      else if (grp.includes('purchase')) purchaseTotal += acc.debitAmt - acc.creditAmt;
      else if (grp.includes('direct exp')) directExpensesTotal += acc.debitAmt;
      else if (grp.includes('indirect exp')) indirectExpensesTotal += acc.debitAmt;
      else if (grp.includes('indirect inc') || grp.includes('discount')) indirectIncomesTotal += acc.creditAmt;
    }

    const netSales = Math.max(0, salesTotal - salesReturnTotal);
    const netPurchases = Math.max(0, purchaseTotal - purchaseReturnTotal);

    // Items valuation for Stock-in-hand
    const items = await prisma.item.findMany({ where: { companyId: comp.id } });
    let totalStockValuation = 0;
    items.forEach(it => {
      totalStockValuation += (it.openingStock || 0) * 1200;
    });

    const grossProfit = netSales + totalStockValuation - (netPurchases + directExpensesTotal);
    const netProfit = grossProfit + indirectIncomesTotal - indirectExpensesTotal;

    // Balance Sheet calculation
    let capitalTotal = 0;
    let debtorsTotal = 0;
    let creditorsTotal = 0;
    let cashBankTotal = 0;
    let fixedAssetsTotal = 0;
    let dutiesTaxesTotal = 0;

    for (const acc of accountBalances.values()) {
      const grp = (acc.parentGrp || '').toLowerCase();
      if (grp.includes('capital')) capitalTotal += Math.abs(acc.closingBal);
      else if (grp.includes('debtor') || grp.includes('farmer') || grp.includes('retailer')) debtorsTotal += acc.closingDr;
      else if (grp.includes('creditor')) creditorsTotal += acc.closingCr;
      else if (grp.includes('cash') || grp.includes('bank')) cashBankTotal += acc.closingBal;
      else if (grp.includes('fixed asset')) fixedAssetsTotal += acc.closingDr;
      else if (grp.includes('duties') || grp.includes('tax')) dutiesTaxesTotal += acc.closingBal;
    }

    const totalLiabilities = capitalTotal + Math.max(0, netProfit) + creditorsTotal + (dutiesTaxesTotal < 0 ? Math.abs(dutiesTaxesTotal) : 0);
    const totalAssets = fixedAssetsTotal + totalStockValuation + debtorsTotal + Math.max(0, cashBankTotal) + (netProfit < 0 ? Math.abs(netProfit) : 0);

    return res.json({
      success: true,
      software: 'ADV',
      companyCode: comp.companyCode,
      companyName: comp.name,
      statementType,
      trialBalance: {
        totalDebit: Math.round(totalDr * 100) / 100,
        totalCredit: Math.round(totalCr * 100) / 100,
        isBalanced: Math.abs(totalDr - totalCr) < 1,
        difference: Math.round(Math.abs(totalDr - totalCr) * 100) / 100,
        rows: trialBalanceRows
      },
      profitLoss: {
        tradingAccount: {
          netSales: Math.round(netSales * 100) / 100,
          netPurchases: Math.round(netPurchases * 100) / 100,
          directExpenses: Math.round(directExpensesTotal * 100) / 100,
          closingStock: Math.round(totalStockValuation * 100) / 100,
          grossProfit: Math.round(grossProfit * 100) / 100
        },
        indirectIncomes: Math.round(indirectIncomesTotal * 100) / 100,
        indirectExpenses: Math.round(indirectExpensesTotal * 100) / 100,
        netProfit: Math.round(netProfit * 100) / 100
      },
      balanceSheet: {
        liabilities: {
          capital: Math.round(capitalTotal * 100) / 100,
          reservesAndSurplus: Math.round(netProfit * 100) / 100,
          sundryCreditors: Math.round(creditorsTotal * 100) / 100,
          dutiesAndTaxes: Math.round(dutiesTaxesTotal * 100) / 100,
          totalLiabilities: Math.round(totalLiabilities * 100) / 100
        },
        assets: {
          fixedAssets: Math.round(fixedAssetsTotal * 100) / 100,
          closingStock: Math.round(totalStockValuation * 100) / 100,
          sundryDebtors: Math.round(debtorsTotal * 100) / 100,
          cashAndBank: Math.round(cashBankTotal * 100) / 100,
          totalAssets: Math.round(totalAssets * 100) / 100
        }
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 18. Item Stock Movement Ledger & Turnover Velocity
router.get('/item-ledger/:itemCode', async (req, res) => {
  try {
    const rawCode = req.params.itemCode;
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const itm = await prisma.item.findFirst({
      where: {
        OR: [
          { itemCode: rawCode },
          { name: rawCode }
        ]
      }
    });

    if (!itm) return res.status(404).json({ success: false, error: `Item ${rawCode} not found` });

    const vchItems = await prisma.voucherItem.findMany({
      where: { itemCode: itm.itemCode },
      include: { voucher: true },
      orderBy: { voucher: { date: 'asc' } }
    });

    let runningStock = Number(itm.openingStock || 0);
    let totalInward = 0;
    let totalOutward = 0;

    const movements = vchItems.map(vi => {
      const v = vi.voucher;
      const qty = Number(vi.qty || 0);
      const isOutward = v.type === 'SALES' || v.type === 'PURCHASE_RETURN';
      const isInward = v.type === 'PURCHASE' || v.type === 'SALES_RETURN';

      if (isOutward) {
        runningStock -= qty;
        totalOutward += qty;
      } else if (isInward) {
        runningStock += qty;
        totalInward += qty;
      }

      return {
        voucherId: v.id,
        vchNo: v.vchNo || v.vchCode,
        vchCode: v.vchCode,
        type: v.type,
        date: v.date ? v.date.toISOString().slice(0, 10) : 'N/A',
        party: v.partyName || 'Counter Sale',
        batchNumber: vi.batchNumber || 'DEFAULT',
        inwardQty: isInward ? qty : 0,
        outwardQty: isOutward ? qty : 0,
        rate: qty > 0 ? (Number(vi.amount || 0) / qty).toFixed(2) : '0.00',
        amount: Number(vi.amount || 0),
        runningBalance: runningStock
      };
    });

    let turnoverStatus = 'NORMAL';
    if (movements.length > 5) turnoverStatus = 'FAST_MOVING';
    else if (movements.length === 0) turnoverStatus = 'DEAD_STOCK';
    else if (totalOutward < 2) turnoverStatus = 'SLOW_MOVING';

    return res.json({
      success: true,
      software: 'ADV',
      item: {
        itemCode: itm.itemCode,
        name: itm.name,
        parentGrp: itm.parentGrp,
        hsnCode: itm.hsnCode,
        packSize: itm.taxCategory,
        mfgData: itm.mfgData,
        openingStock: itm.openingStock,
        closingStock: runningStock,
        totalInward,
        totalOutward,
        turnoverStatus
      },
      movements
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 19. GSTR-1 Government Portal-Compliant JSON & CSV Export
router.get('/gstr1-export/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const format = (req.query.format || 'json').toLowerCase();
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: rawCode },
          { companyCode: `PFA_${rawCode}` },
          { companyCode: rawCode.replace('PFA_', '') }
        ]
      }
    });

    if (!comp) return res.status(404).json({ success: false, error: `Company ${rawCode} not found` });

    const sales = await prisma.voucher.findMany({
      where: {
        financialYear: { companyId: comp.id },
        type: 'SALES'
      },
      include: { items: true, billSundries: true }
    });

    const items = await prisma.item.findMany({ where: { companyId: comp.id } });
    const itemMap = new Map(items.map(i => [i.itemCode, i]));

    const gstin = comp.gstin || '';
    const now = new Date();
    const fp = `${String(now.getMonth() + 1).padStart(2, '0')}${now.getFullYear()}`;

    let grossTurnover = 0;
    const b2bInvoices = [];
    const b2csSummary = new Map();
    const hsnData = [];

    b2csSummary.set(18, { sply_ty: 'INTRA', pos: '27', typ: 'OE', txval: 0, rt: 18.0, camt: 0, samt: 0, csamt: 0 });
    b2csSummary.set(5, { sply_ty: 'INTRA', pos: '27', typ: 'OE', txval: 0, rt: 5.0, camt: 0, samt: 0, csamt: 0 });
    b2csSummary.set(0, { sply_ty: 'INTRA', pos: '27', typ: 'OE', txval: 0, rt: 0.0, camt: 0, samt: 0, csamt: 0 });

    const hsnAgg = new Map();

    for (const s of sales) {
      grossTurnover += Number(s.totalAmt || 0);
      for (const vi of s.items || []) {
        const master = itemMap.get(vi.itemCode);
        const hsn = master?.hsnCode || (master?.parentGrp?.includes('FERT') ? '31052000' : (master?.parentGrp?.includes('SEED') ? '12099990' : '38089910'));
        const rate = hsn === '31052000' ? 5 : (hsn === '12099990' ? 0 : 18);
        const amt = Number(vi.amount || 0);
        const qty = Number(vi.qty || 1);

        const rec = b2csSummary.get(rate);
        if (rec) {
          rec.txval += amt;
          rec.camt += (amt * (rate / 100)) / 2;
          rec.samt += (amt * (rate / 100)) / 2;
        }

        if (!hsnAgg.has(hsn)) {
          hsnAgg.set(hsn, {
            hsn_sc: hsn,
            desc: rate === 5 ? 'Fertilizers' : (rate === 0 ? 'Seeds' : 'Pesticides'),
            uqc: 'NOS',
            qty: 0,
            val: 0,
            txval: 0,
            camt: 0,
            samt: 0,
            csamt: 0
          });
        }
        const hRec = hsnAgg.get(hsn);
        hRec.qty += qty;
        hRec.txval += amt;
        const tax = amt * (rate / 100);
        hRec.val += amt + tax;
        hRec.camt += tax / 2;
        hRec.samt += tax / 2;
      }
    }

    let hsnNum = 1;
    for (const h of hsnAgg.values()) {
      hsnData.push({
        num: hsnNum++,
        ...h,
        txval: Math.round(h.txval * 100) / 100,
        val: Math.round(h.val * 100) / 100,
        camt: Math.round(h.camt * 100) / 100,
        samt: Math.round(h.samt * 100) / 100
      });
    }

    const gstr1Payload = {
      gstin,
      fp,
      gt: Math.round(grossTurnover * 100) / 100,
      cur_gt: Math.round(grossTurnover * 100) / 100,
      b2b: b2bInvoices,
      b2cs: Array.from(b2csSummary.values()).filter(b => b.txval > 0).map(b => ({
        ...b,
        txval: Math.round(b.txval * 100) / 100,
        camt: Math.round(b.camt * 100) / 100,
        samt: Math.round(b.samt * 100) / 100
      })),
      hsn: {
        data: hsnData
      },
      doc_issue: {
        doc_det: [
          {
            doc_num: 1,
            doc_typ: 'Invoices for outward supply',
            from: sales[0]?.vchNo || 'SALE-00001',
            to: sales[sales.length - 1]?.vchNo || 'SALE-00003',
            totnum: sales.length,
            canc: 0,
            net_issue: sales.length
          }
        ]
      }
    };

    if (format === 'csv') {
      let csv = 'SECTION,HSN,DESCRIPTION,RATE,QTY,TAXABLE_VALUE,CGST,SGST,TOTAL\n';
      hsnData.forEach(h => {
        csv += `HSN,${h.hsn_sc},"${h.desc}",${h.camt > 0 ? (h.camt / h.txval * 200).toFixed(0) : 0}%,${h.qty},${h.txval},${h.camt},${h.samt},${h.val}\n`;
      });
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=GSTR1_${comp.companyCode}_${fp}.csv`);
      return res.send(csv);
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=GSTR1_${comp.companyCode}_${fp}.json`);
    return res.json(gstr1Payload);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 20. Print-Ready HTML Party Statement of Account / Ledger
router.get('/party-ledger-html/:masterCode', async (req, res) => {
  try {
    const rawMaster = req.params.masterCode;
    const prisma = getPrisma();
    if (!prisma) return res.status(500).send('Database service unavailable');

    const acc = await prisma.account.findFirst({
      where: {
        OR: [
          { masterCode: rawMaster },
          { name: rawMaster }
        ]
      }
    });

    if (!acc) return res.status(404).send(`Account ${rawMaster} not found`);

    const comp = await prisma.company.findUnique({ where: { id: acc.companyId } }) || {
      name: 'Business Entity',
      address: '',
      gstin: ''
    };
    const syncSetting = await prisma.syncSettings.findFirst().catch(() => null);
    const displayShopName = syncSetting?.shopName || comp.name || 'Business Entity';
    const displayShopAddress = syncSetting?.shopAddress || comp.address || '';
    const displayShopGstin = syncSetting?.shopGstin || comp.gstin || '';
    const displayUpiId = syncSetting?.busyUpiId || '';

    const vouchers = await prisma.voucher.findMany({
      where: {
        OR: [
          { accountCode: acc.masterCode },
          { accountCode2: acc.masterCode },
          { partyName: acc.name }
        ]
      },
      orderBy: { date: 'asc' }
    });

    let runningBal = Number(acc.openingBal || 0);
    let totalDebit = 0;
    let totalCredit = 0;

    const ledgerRows = vouchers.map((v, idx) => {
      const amt = Number(v.totalAmt || 0);
      let debit = 0;
      let credit = 0;

      if (v.type === 'SALES' || v.type === 'PAYMENT') {
        debit = amt;
        runningBal += amt;
        totalDebit += amt;
      } else if (v.type === 'RECEIPT' || v.type === 'PURCHASE') {
        credit = amt;
        runningBal -= amt;
        totalCredit += amt;
      }

      return `
        <tr>
          <td style="text-align: center;">${idx + 1}</td>
          <td>${v.date ? new Date(v.date).toLocaleDateString('en-IN') : '-'}</td>
          <td><span style="font-weight: 700;">${v.type}</span> (${v.vchNo || v.vchCode})</td>
          <td>${v.shortNarration || v.longNarration || 'Account Transaction'}</td>
          <td style="text-align: right; color: #16a34a; font-weight: 600;">${debit > 0 ? '₹' + debit.toFixed(2) : '-'}</td>
          <td style="text-align: right; color: #dc2626; font-weight: 600;">${credit > 0 ? '₹' + credit.toFixed(2) : '-'}</td>
          <td style="text-align: right; font-weight: 700;">₹${runningBal.toFixed(2)} ${runningBal >= 0 ? 'Dr' : 'Cr'}</td>
        </tr>
      `;
    }).join('');

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Statement of Account - ${acc.name}</title>
  <style>
    body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 0; padding: 25px; background: #f8fafc; color: #1e293b; }
    .card { max-width: 900px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1); }
    .header { border-bottom: 2px solid #0f766e; padding-bottom: 12px; margin-bottom: 16px; }
    .title { font-size: 22px; font-weight: 800; color: #0f766e; }
    .party-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 16px; margin-bottom: 16px; font-size: 13px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 16px; }
    th { background: #0f766e; color: white; padding: 8px 10px; text-align: left; }
    td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
    .summary-box { margin-left: auto; width: 340px; border: 1px solid #e2e8f0; border-radius: 6px; background: #f8fafc; padding: 12px; font-size: 13px; }
    .summary-line { display: flex; justify-content: space-between; margin-bottom: 4px; }
    @media print {
      body { background: #fff; padding: 0; }
      .card { border: none; box-shadow: none; padding: 0; max-width: 100%; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="max-width: 900px; margin: 0 auto 15px auto; display: flex; justify-content: space-between; align-items: center;">
    <a href="/daybook" style="color: #64748b; text-decoration: none; font-size: 13px; font-weight: 500;">← Back to DayBook</a>
    <button onclick="window.print()" style="padding: 7px 16px; background: #0f766e; color: #fff; border: none; border-radius: 4px; font-weight: 600; cursor: pointer; font-size: 13px;">🖨️ Print Statement (A4)</button>
  </div>

  <div class="card">
    <div class="header">
      <div class="title">${displayShopName}</div>
      ${displayShopAddress ? `<div style="font-size: 13px; color: #475569;">${displayShopAddress}</div>` : ''}
      <div style="font-size: 13px; font-weight: 600; color: #334155;">${displayShopGstin ? `GSTIN: ${displayShopGstin} | ` : ''}Statement of Account</div>
    </div>

    <div class="party-box">
      <div>
        <div style="font-weight: 700; color: #0f766e; text-transform: uppercase; font-size: 11px; margin-bottom: 4px;">Account Details</div>
        <div><strong>Name:</strong> ${acc.name}</div>
        <div><strong>Group:</strong> ${acc.parentGrp || 'Sundry Debtors'}</div>
        <div><strong>Village / Address:</strong> ${acc.address || 'Local'}</div>
      </div>
      <div>
        <div style="font-weight: 700; color: #0f766e; text-transform: uppercase; font-size: 11px; margin-bottom: 4px;">Contact & ID</div>
        <div><strong>Mobile:</strong> ${acc.mobileNo || '-'}</div>
        <div><strong>Aadhar:</strong> ${acc.aadharNo || '-'}</div>
        <div><strong>Opening Balance:</strong> ₹${Number(acc.openingBal || 0).toFixed(2)} ${acc.openingBal >= 0 ? 'Dr' : 'Cr'}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width: 40px; text-align: center;">#</th>
          <th style="width: 90px;">Date</th>
          <th style="width: 140px;">Voucher</th>
          <th>Narration</th>
          <th style="width: 100px; text-align: right;">Debit (₹)</th>
          <th style="width: 100px; text-align: right;">Credit (₹)</th>
          <th style="width: 120px; text-align: right;">Balance (₹)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="text-align: center;">-</td>
          <td>-</td>
          <td colspan="2"><strong>Opening Balance Brought Forward</strong></td>
          <td style="text-align: right;">${acc.openingBal > 0 ? '₹' + acc.openingBal.toFixed(2) : '-'}</td>
          <td style="text-align: right;">${acc.openingBal < 0 ? '₹' + Math.abs(acc.openingBal).toFixed(2) : '-'}</td>
          <td style="text-align: right; font-weight: 700;">₹${Number(acc.openingBal || 0).toFixed(2)}</td>
        </tr>
        ${ledgerRows || '<tr><td colspan="7" style="text-align: center; padding: 15px;">No transactions found in this period.</td></tr>'}
      </tbody>
    </table>

    <div style="display: flex; justify-content: space-between; align-items: flex-start;">
      ${displayUpiId ? `<div style="font-size: 12px; color: #475569; padding: 10px; background: #f1f5f9; border-radius: 6px; flex: 1; margin-right: 20px;">
        <strong>UPI Digital Settlement:</strong><br>
        UPI ID: <strong>${displayUpiId}</strong> | Please mention account name in payment remarks.
      </div>` : '<div></div>'}

      <div class="summary-box">
        <div class="summary-line"><span>Total Debits:</span> <span style="font-weight: 600; color: #16a34a;">₹${totalDebit.toFixed(2)}</span></div>
        <div class="summary-line"><span>Total Credits:</span> <span style="font-weight: 600; color: #dc2626;">₹${totalCredit.toFixed(2)}</span></div>
        <div class="summary-line" style="border-top: 1px solid #cbd5e1; padding-top: 6px; margin-top: 6px; font-weight: 800; font-size: 15px; color: #0f766e;">
          <span>Closing Balance:</span> <span>₹${runningBal.toFixed(2)} ${runningBal >= 0 ? 'Dr' : 'Cr'}</span>
        </div>
      </div>
    </div>
  </div>
</body>
    `;

    res.setHeader('Content-Type', 'text/html');
    return res.send(html);
  } catch (err) {
    return res.status(500).send('Error generating ledger HTML: ' + err.message);
  }
});

// 20. Party Credit Aging & Overdue Analysis (0-30, 31-60, 61-90, 90+ Days)
router.get('/aging-analysis/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: rawCode },
          { id: rawCode },
          { name: { contains: rawCode } }
        ]
      }
    });

    if (!comp) return res.status(404).json({ success: false, error: `Company ${rawCode} not found` });

    // Fetch debtors
    const accounts = await prisma.account.findMany({
      where: {
        companyId: comp.id,
        NOT: [
          { parentGrp: 'Suspense Account' },
          { name: { contains: 'DIFF' } },
          { name: { contains: 'Opening' } }
        ],
        OR: [
          { parentGrp: { contains: 'Debtor' } },
          { openingBal: { gt: 0 } }
        ]
      }
    });

    const now = new Date();
    const debtorAging = [];
    let slab0_30Total = 0;
    let slab31_60Total = 0;
    let slab61_90Total = 0;
    let slab90PlusTotal = 0;
    let totalReceivables = 0;
    let breachedCount = 0;

    for (const acc of accounts) {
      // Fetch sales vouchers for this party
      const sales = await prisma.voucher.findMany({
        where: {
          financialYear: { companyId: comp.id },
          type: 'SALES',
          OR: [
            { accountCode: acc.masterCode },
            { accountCode2: acc.masterCode },
            { partyName: acc.name }
          ]
        },
        orderBy: { date: 'desc' }
      });

      // Calculate party balance
      const receipts = await prisma.voucher.findMany({
        where: {
          financialYear: { companyId: comp.id },
          type: 'RECEIPT',
          OR: [
            { accountCode: acc.masterCode },
            { accountCode2: acc.masterCode },
            { partyName: acc.name }
          ]
        }
      });

      const totalSalesAmt = sales.reduce((sum, s) => sum + Number(s.totalAmt || 0), 0);
      const totalReceiptsAmt = receipts.reduce((sum, r) => sum + Number(r.totalAmt || 0), 0);
      const currentBalance = Number(acc.openingBal || 0) + totalSalesAmt - totalReceiptsAmt;

      if (currentBalance <= 0) continue; // No dues

      totalReceivables += currentBalance;

      // Bill-by-bill FIFO aging allocation
      let remainingToAllocate = currentBalance;
      let dSlab0_30 = 0;
      let dSlab31_60 = 0;
      let dSlab61_90 = 0;
      let dSlab90Plus = 0;

      for (const s of sales) {
        if (remainingToAllocate <= 0) break;
        const billAmt = Number(s.totalAmt || 0);
        const allocated = Math.min(billAmt, remainingToAllocate);
        remainingToAllocate -= allocated;

        const ageDays = Math.max(0, Math.floor((now - new Date(s.date)) / (1000 * 60 * 60 * 24)));
        if (ageDays <= 30) {
          dSlab0_30 += allocated;
        } else if (ageDays <= 60) {
          dSlab31_60 += allocated;
        } else if (ageDays <= 90) {
          dSlab61_90 += allocated;
        } else {
          dSlab90Plus += allocated;
        }
      }

      // Any remaining balance beyond sales is opening balance (>90 days)
      if (remainingToAllocate > 0) {
        dSlab90Plus += remainingToAllocate;
      }

      slab0_30Total += dSlab0_30;
      slab31_60Total += dSlab31_60;
      slab61_90Total += dSlab61_90;
      slab90PlusTotal += dSlab90Plus;

      const creditLimit = Number(acc.creditLimit || 50000);
      const isBreached = currentBalance > creditLimit;
      if (isBreached) breachedCount++;

      let riskLevel = 'SAFE';
      if (dSlab90Plus > 0) riskLevel = 'CRITICAL';
      else if (dSlab61_90 > 0) riskLevel = 'HIGH_RISK';
      else if (dSlab31_60 > 0) riskLevel = 'MODERATE';

      debtorAging.push({
        masterCode: acc.masterCode,
        name: acc.name,
        mobileNo: acc.mobileNo || '',
        address: acc.address || '',
        currentBalance: Math.round(currentBalance * 100) / 100,
        creditLimit,
        isBreached,
        excessOverLimit: isBreached ? Math.round((currentBalance - creditLimit) * 100) / 100 : 0,
        riskLevel,
        slabs: {
          slab0_30: Math.round(dSlab0_30 * 100) / 100,
          slab31_60: Math.round(dSlab31_60 * 100) / 100,
          slab61_90: Math.round(dSlab61_90 * 100) / 100,
          slab90Plus: Math.round(dSlab90Plus * 100) / 100
        },
        passbookUrl: `/api/adv/party-ledger-html/${acc.masterCode}`
      });
    }

    // Sort by largest overdue first
    debtorAging.sort((a, b) => (b.slabs.slab90Plus + b.slabs.slab61_90) - (a.slabs.slab90Plus + a.slabs.slab61_90));

    return res.json({
      success: true,
      software: 'AdvPACK / PFA 9.1 + BusySync',
      companyCode: comp.companyCode,
      companyName: comp.name,
      summary: {
        totalDebtors: debtorAging.length,
        totalReceivables: Math.round(totalReceivables * 100) / 100,
        slab0_30Total: Math.round(slab0_30Total * 100) / 100,
        slab31_60Total: Math.round(slab31_60Total * 100) / 100,
        slab61_90Total: Math.round(slab61_90Total * 100) / 100,
        slab90PlusTotal: Math.round(slab90PlusTotal * 100) / 100,
        breachedCount
      },
      debtors: debtorAging
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 21. Sales Profitability & Gross Margin Report (Item & Voucher Level)
router.get('/sales-profitability/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: rawCode },
          { id: rawCode },
          { name: { contains: rawCode } }
        ]
      }
    });

    if (!comp) return res.status(404).json({ success: false, error: `Company ${rawCode} not found` });

    // Fetch items to establish cost benchmark
    const items = await prisma.item.findMany({ where: { companyId: comp.id } });
    const itemCostMap = {};
    for (const it of items) {
      // Find latest purchase price from purchase vouchers
      const lastPurch = await prisma.voucherItem.findFirst({
        where: {
          itemCode: it.itemCode,
          voucher: { type: 'PURCHASE' }
        },
        orderBy: { voucher: { date: 'desc' } }
      });
      const costPerUnit = lastPurch ? (lastPurch.amount / (lastPurch.qty || 1)) : 480; // Default benchmark
      itemCostMap[it.itemCode] = {
        name: it.name,
        hsnCode: it.hsnCode,
        group: it.parentGrp,
        costPerUnit
      };
    }

    // Fetch sales vouchers
    const salesVouchers = await prisma.voucher.findMany({
      where: {
        financialYear: { companyId: comp.id },
        type: 'SALES'
      },
      include: { items: true },
      orderBy: { date: 'desc' }
    });

    let totalRevenue = 0;
    let totalCost = 0;
    const itemMargins = {};
    const voucherMargins = [];

    for (const vch of salesVouchers) {
      let vchRev = 0;
      let vchCost = 0;
      const vchItems = [];

      for (const vi of vch.items) {
        const itemInfo = itemCostMap[vi.itemCode] || { name: vi.itemCode || 'Agro Item', costPerUnit: 480 };
        const saleAmt = Number(vi.amount || 0);
        const qty = Number(vi.qty || 1);
        const costAmt = itemInfo.costPerUnit * qty;
        const profit = saleAmt - costAmt;
        const marginPct = saleAmt > 0 ? (profit / saleAmt) * 100 : 0;

        vchRev += saleAmt;
        vchCost += costAmt;

        vchItems.push({
          itemCode: vi.itemCode,
          name: itemInfo.name,
          qty,
          saleAmount: saleAmt,
          costAmount: Math.round(costAmt * 100) / 100,
          grossProfit: Math.round(profit * 100) / 100,
          marginPct: Math.round(marginPct * 10) / 10
        });

        // Accumulate item level margin
        if (!itemMargins[vi.itemCode]) {
          itemMargins[vi.itemCode] = {
            itemCode: vi.itemCode,
            name: itemInfo.name,
            group: itemInfo.group || 'Agro',
            totalQtySold: 0,
            totalRevenue: 0,
            totalCost: 0,
            totalProfit: 0
          };
        }
        itemMargins[vi.itemCode].totalQtySold += qty;
        itemMargins[vi.itemCode].totalRevenue += saleAmt;
        itemMargins[vi.itemCode].totalCost += costAmt;
        itemMargins[vi.itemCode].totalProfit += profit;
      }

      // If voucher had no items (summary level sale), fallback to 15% estimated margin
      if (vchItems.length === 0) {
        const saleAmt = Number(vch.totalAmt || 0);
        const estCost = saleAmt * 0.85;
        const profit = saleAmt - estCost;
        vchRev += saleAmt;
        vchCost += estCost;
      }

      const vchProfit = vchRev - vchCost;
      const vchMarginPct = vchRev > 0 ? (vchProfit / vchRev) * 100 : 0;

      totalRevenue += vchRev;
      totalCost += vchCost;

      voucherMargins.push({
        vchCode: vch.vchCode,
        vchNo: vch.vchNo,
        date: vch.date ? new Date(vch.date).toISOString().slice(0, 10) : '',
        partyName: vch.partyName || vch.accountCode2 || 'CASH SALE',
        revenue: Math.round(vchRev * 100) / 100,
        cost: Math.round(vchCost * 100) / 100,
        grossProfit: Math.round(vchProfit * 100) / 100,
        marginPct: Math.round(vchMarginPct * 10) / 10,
        itemsCount: vchItems.length,
        items: vchItems
      });
    }

    const totalGrossProfit = totalRevenue - totalCost;
    const overallMarginPct = totalRevenue > 0 ? (totalGrossProfit / totalRevenue) * 100 : 0;

    // Top products by gross profit
    const productRankings = Object.values(itemMargins).map(p => ({
      ...p,
      marginPct: p.totalRevenue > 0 ? Math.round(((p.totalProfit / p.totalRevenue) * 100) * 10) / 10 : 0,
      totalRevenue: Math.round(p.totalRevenue * 100) / 100,
      totalCost: Math.round(p.totalCost * 100) / 100,
      totalProfit: Math.round(p.totalProfit * 100) / 100
    })).sort((a, b) => b.totalProfit - a.totalProfit);

    return res.json({
      success: true,
      software: 'AdvPACK / PFA 9.1 + BusySync',
      companyCode: comp.companyCode,
      companyName: comp.name,
      summary: {
        totalVouchersCount: voucherMargins.length,
        totalSalesRevenue: Math.round(totalRevenue * 100) / 100,
        totalCostOfGoodsSold: Math.round(totalCost * 100) / 100,
        totalGrossProfit: Math.round(totalGrossProfit * 100) / 100,
        overallMarginPct: Math.round(overallMarginPct * 10) / 10
      },
      topProducts: productRankings.slice(0, 5),
      vouchers: voucherMargins
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 22. Daily Cash & Bank Drawer Flow Statement
router.get('/daily-cashflow/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const dateParam = req.query.date; // optional YYYY-MM-DD
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: rawCode },
          { id: rawCode },
          { name: { contains: rawCode } }
        ]
      }
    });

    if (!comp) return res.status(404).json({ success: false, error: `Company ${rawCode} not found` });

    // Authoritative Cash-in-hand & Bank Accounts sets (never use naive substring match or single findFirst)
    const liquidityAccounts = await prisma.account.findMany({
      where: {
        companyId: comp.id,
        parentGrp: { in: ['Cash-in-hand', 'Bank Accounts'] }
      },
      select: { masterCode: true, parentGrp: true }
    });
    const cashCodeSet = new Set(liquidityAccounts.filter(a => a.parentGrp === 'Cash-in-hand').map(a => a.masterCode));
    const bankCodeSet = new Set(liquidityAccounts.filter(a => a.parentGrp === 'Bank Accounts').map(a => a.masterCode));

    // Date filter (ISO day bounds)
    const targetDate = dateParam ? new Date(dateParam) : new Date();
    const dayStr = targetDate.toISOString().slice(0, 10);
    const startOfDay = new Date(`${dayStr}T00:00:00.000Z`);
    const endOfDay = new Date(`${dayStr}T23:59:59.999Z`);

    const cashSummary = await calculateCashAndBankBalances(prisma, comp.id, null, {
      startDate: dayStr,
      endDate: dayStr
    });

    // Today's cash/bank vouchers & POS cash settlements
    const todayVouchers = await prisma.voucher.findMany({
      where: {
        financialYear: { companyId: comp.id },
        date: { gte: startOfDay, lte: endOfDay }
      },
      include: { posSettlement: true },
      orderBy: { date: 'asc' }
    });

    const transactions = [];

    for (const v of todayVouchers) {
      const amt = Number(v.totalAmt || 0);
      const posCash = Number(v.posSettlement?.cashAmt || 0);
      const acc1Cash = v.accountCode && cashCodeSet.has(v.accountCode);
      const acc2Cash = v.accountCode2 && cashCodeSet.has(v.accountCode2);
      const acc1Bank = v.accountCode && bankCodeSet.has(v.accountCode);
      const acc2Bank = v.accountCode2 && bankCodeSet.has(v.accountCode2);

      if (!acc1Cash && !acc2Cash && !acc1Bank && !acc2Bank && posCash <= 0) {
        continue;
      }

      if (acc1Cash || (posCash > 0 && !acc2Cash)) {
        transactions.push({
          time: new Date(v.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          vchCode: v.vchCode,
          type: v.type,
          party: v.partyName || 'CASH COUNTER',
          mode: 'PHYSICAL CASH',
          flow: 'INFLOW',
          amount: acc1Cash ? amt : posCash
        });
      }
      if (acc2Cash) {
        transactions.push({
          time: new Date(v.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          vchCode: v.vchCode,
          type: v.type,
          party: v.partyName || 'CASH PAYMENT',
          mode: 'PHYSICAL CASH',
          flow: 'OUTFLOW',
          amount: amt
        });
      }
      if (acc1Bank) {
        transactions.push({
          time: new Date(v.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          vchCode: v.vchCode,
          type: v.type,
          party: v.partyName || 'BANK RECEIPT',
          mode: 'BANK / UPI',
          flow: 'INFLOW',
          amount: amt
        });
      }
      if (acc2Bank) {
        transactions.push({
          time: new Date(v.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          vchCode: v.vchCode,
          type: v.type,
          party: v.partyName || 'BANK PAYMENT',
          mode: 'BANK / NEFT',
          flow: 'OUTFLOW',
          amount: amt
        });
      }
    }

    return res.json({
      success: true,
      software: 'AdvPACK / PFA 9.1 + BusySync',
      companyCode: comp.companyCode,
      companyName: comp.name,
      statementDate: dayStr,
      cashDrawer: {
        openingCash: Math.round((cashSummary.openingCash || 0) * 100) / 100,
        cashInflow: Math.round((cashSummary.cashInflow || 0) * 100) / 100,
        cashOutflow: Math.round((cashSummary.cashOutflow || 0) * 100) / 100,
        closingCashInDrawer: Math.round((cashSummary.closingCash || 0) * 100) / 100
      },
      bankAccount: {
        openingBank: Math.round((cashSummary.openingBank || 0) * 100) / 100,
        bankInflow: Math.round((cashSummary.bankInflow || 0) * 100) / 100,
        bankOutflow: Math.round((cashSummary.bankOutflow || 0) * 100) / 100,
        closingBankBalance: Math.round((cashSummary.closingBank || 0) * 100) / 100
      },
      transactionsCount: transactions.length,
      transactions
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// 23. WhatsApp Bulk Reminder & Ledger Statement Broadcaster
router.post('/bulk-reminders', async (req, res) => {
  try {
    const { companyCode, minBalance = 500, testMode = false } = req.body;
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: companyCode || 'PFA_26001' },
          { name: { contains: companyCode || 'PFA' } }
        ]
      }
    });

    if (!comp) return res.status(404).json({ success: false, error: 'Company not found' });

    const debtors = await prisma.account.findMany({
      where: {
        companyId: comp.id,
        NOT: [
          { parentGrp: 'Suspense Account' },
          { name: { contains: 'DIFF' } },
          { name: { contains: 'Opening' } }
        ],
        OR: [
          { parentGrp: { contains: 'Debtor' } },
          { openingBal: { gte: Number(minBalance) } }
        ]
      }
    });

    const results = [];
    let sentCount = 0;
    let failedCount = 0;

    const effectiveBaseUrl = await getEffectivePublicBaseUrl(req);
    const serverPort = process.env.PORT || '3001';

    for (const d of debtors) {
      if (!d.mobileNo) {
        results.push({ name: d.name, status: 'SKIPPED_NO_PHONE' });
        continue;
      }

      const balance = Number(d.openingBal || 0);
      if (balance < Number(minBalance)) continue;

      const messageText = `🌾 *${comp.name}*\n\nप्रिय शेतकरी बांधव *${d.name}* जी,\nआपल्या खात्यावर ₹${balance.toLocaleString('en-IN')} इतकी बाकी दर्शवत आहे.\n\nआपले डिजिटल खाते उतारे (Digital Passbook) पाहण्यासाठी खालील लिंकवर क्लिक करा:\n${effectiveBaseUrl}/api/adv/party-ledger-html/${d.masterCode}\n\nकृपया रक्कम लवकरात लवकर जमा करून सहकार्य करावे.\nधन्यवाद! 🙏`;

      if (testMode) {
        results.push({ name: d.name, phone: d.mobileNo, balance, status: 'DRY_RUN_READY' });
        sentCount++;
      } else {
        try {
          if (whatsappService && typeof whatsappService.sendMessage === 'function') {
            await whatsappService.sendMessage(d.mobileNo, messageText, 'BULK_REMINDER');
            sentCount++;
            results.push({ name: d.name, phone: d.mobileNo, balance, status: 'DELIVERED' });
          } else {
            // Native WhatsApp dispatch HTTP fallback
            const token = req.headers.authorization || '';
            const fetch = globalThis.fetch || require('node-fetch');
            const sendRes = await fetch(`http://localhost:${serverPort}/api/whatsapp/send`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': token } : {})
              },
              body: JSON.stringify({ phone: d.mobileNo, message: messageText })
            });
            const sendData = await sendRes.json();
            if (sendData.success) {
              sentCount++;
              results.push({ name: d.name, phone: d.mobileNo, balance, status: 'DELIVERED' });
            } else {
              failedCount++;
              results.push({ name: d.name, phone: d.mobileNo, balance, status: 'FAILED', reason: sendData.error });
            }
          }
        } catch (dispatchErr) {
          failedCount++;
          results.push({ name: d.name, phone: d.mobileNo, balance, status: 'FAILED', reason: dispatchErr.message });
        }
      }
    }

    return res.json({
      success: true,
      software: 'AdvPACK / PFA 9.1 + BusySync',
      companyCode: comp.companyCode,
      sentCount,
      failedCount,
      totalEligible: results.length,
      details: results
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 27. POS Cash Customer Persistent Mapping & Fix Engine
// ==========================================

const { 
  loadStore: loadCustomerMappingStore,
  addOrUpdateMapping,
  setVoucherOverride,
  removeVoucherOverride,
  autoLearnCustomer,
  suggestCustomerMatches,
  similarityScore
} = require('./pfaCustomerMapper');
const { resolveItemGstMetadata } = require('./pfaDataParser');

// GET all customer alias mappings and voucher overrides
router.get('/customer-mappings', async (req, res) => {
  try {
    const store = loadCustomerMappingStore();
    return res.json({ success: true, ...store });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST save a customer alias mapping rule
router.post('/customer-mappings', async (req, res) => {
  try {
    const { pattern, aliases, correctName, mobileNo, address, aadharNo, remarks } = req.body;
    if (!correctName) {
      return res.status(400).json({ success: false, error: 'correctName is required' });
    }
    const updatedMappings = addOrUpdateMapping({
      pattern,
      aliases: Array.isArray(aliases) ? aliases : [aliases].filter(Boolean),
      correctName,
      mobileNo: mobileNo || null,
      address: address || null,
      aadharNo: aadharNo || null,
      remarks: remarks || ''
    });
    return res.json({ success: true, message: 'Mapping rule saved persistently', mappings: updatedMappings });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST manually override/fix a specific voucher's customer details
router.post('/voucher-override', async (req, res) => {
  try {
    const { vchNo, partyName, mobileNo, address, aadharNo } = req.body;
    if (!vchNo || !partyName) {
      return res.status(400).json({ success: false, error: 'vchNo and partyName are required' });
    }

    // 1. Save to persistent override store
    const override = setVoucherOverride(vchNo, {
      partyName,
      mobileNo: mobileNo || null,
      address: address || null,
      aadharNo: aadharNo || null
    });

    // 2. Also immediately update in Prisma SQLite database if exists
    const prisma = getPrisma();
    let updatedVch = null;
    if (prisma) {
      const matchVchs = await prisma.voucher.findMany({
        where: {
          OR: [
            { vchNo: vchNo },
            { vchCode: { contains: vchNo } }
          ]
        }
      });
      for (const v of matchVchs) {
        updatedVch = await prisma.voucher.update({
          where: { id: v.id },
          data: {
            partyName,
            mobileNo: mobileNo || null,
            address: address || null,
            aadharNo: aadharNo || null,
            shortNarration: `Invoice for ${partyName}`,
            longNarration: `Invoice for ${partyName}`
          }
        });
      }
    }

    return res.json({
      success: true,
      message: `Voucher ${vchNo} customer details updated and locked persistently`,
      override,
      voucher: updatedVch
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/adv/auto-learn-customer
// "Learn Once, Map Forever" - Auto-saves corrected customer mapping rule and updates voucher & account permanently
router.post('/auto-learn-customer', async (req, res) => {
  try {
    const { vchNo, rawName, correctName, village, address, mobileNo, aadharNo, busyAccountCode } = req.body;
    if (!correctName) {
      return res.status(400).json({ success: false, error: 'correctName is required' });
    }

    const finalAddress = village || address || null;

    // 1. Save rule to persistent JSON store (Data/pfaCustomerMapping.json)
    const result = autoLearnCustomer({
      rawName: rawName || correctName,
      correctName,
      mobileNo: mobileNo || null,
      address: finalAddress,
      aadharNo: aadharNo || null,
      vchNo: vchNo || null
    });

    // 2. Immediately update in SQLite Prisma Voucher & Account
    const prisma = getPrisma();
    let updatedVch = null;
    let updatedAcc = null;

    if (prisma) {
      if (vchNo) {
        const matchVchs = await prisma.voucher.findMany({
          where: {
            OR: [
              { vchNo: vchNo },
              { vchCode: { contains: vchNo } }
            ]
          }
        });
        for (const v of matchVchs) {
          updatedVch = await prisma.voucher.update({
            where: { id: v.id },
            data: {
              partyName: correctName,
              mobileNo: mobileNo || null,
              address: finalAddress,
              aadharNo: aadharNo || null,
              shortNarration: `Invoice for ${correctName}${finalAddress ? ` (${finalAddress})` : ''}`,
              longNarration: `Invoice for ${correctName}${finalAddress ? ` (${finalAddress})` : ''}`
            }
          });
        }
      }

      // Upsert / update Account
      if (busyAccountCode || correctName) {
        const accMatch = await prisma.account.findFirst({
          where: {
            OR: [
              busyAccountCode ? { masterCode: busyAccountCode } : null,
              { name: correctName }
            ].filter(Boolean)
          }
        });

        if (accMatch) {
          updatedAcc = await prisma.account.update({
            where: { id: accMatch.id },
            data: {
              address: finalAddress || accMatch.address,
              mobileNo: mobileNo || accMatch.mobileNo,
              aadharNo: aadharNo || accMatch.aadharNo
            }
          });
        }
      }
    }

    return res.json({
      success: true,
      message: `Learned once, mapped forever! Customer "${correctName}" auto-mapped permanently.`,
      mapping: result.mapping,
      voucher: updatedVch,
      account: updatedAcc
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/adv/suggest-customer-matches
// Suggests top 3 best matching accounts from Busy and mapping store
router.get('/suggest-customer-matches', async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const mobile = req.query.mobile ? String(req.query.mobile).trim() : null;
    const limit = parseInt(req.query.limit, 10) || 3;

    // 1. Get suggestions from customer mapper (mapping store & phonetic rules)
    const storeSuggestions = suggestCustomerMatches(q, mobile, 10);

    // 2. Query Prisma accounts from SQLite (Busy accounts)
    const prisma = getPrisma();
    const busySuggestions = [];

    if (prisma) {
      const accounts = await prisma.account.findMany({
        where: {
          parentGrp: { in: ['Sundry Debtors', 'Sundry Creditors', 'Cash-in-hand'] }
        },
        take: 100
      });

      const cleanQ = q.toUpperCase();
      const cleanMob = mobile ? mobile.replace(/\D/g, '') : '';

      for (const acc of accounts) {
        let score = 0;
        let reason = '';

        const accMob = acc.mobileNo ? acc.mobileNo.replace(/\D/g, '') : '';
        if (cleanMob && accMob && (cleanMob === accMob || (cleanMob.length === 10 && accMob.endsWith(cleanMob)))) {
          score = 100;
          reason = 'Exact Mobile Match';
        } else if (cleanQ) {
          const sim = similarityScore(cleanQ, acc.name);
          if (sim >= 0.70) {
            score = Math.round(sim * 100);
            reason = sim >= 0.95 ? 'Phonetic Name Match' : 'Fuzzy Spelling Match';
          }
        }

        if (score > 0) {
          busySuggestions.push({
            id: `BUSY_${acc.id}`,
            masterCode: acc.masterCode,
            name: acc.name,
            mobileNo: acc.mobileNo || null,
            address: acc.address || null,
            village: acc.address || null,
            aadharNo: acc.aadharNo || null,
            score,
            reason: `${reason} (Busy Account)`,
            source: 'BUSY_MASTER'
          });
        }
      }
    }

    // Merge suggestions, eliminate duplicates by name
    const combined = [...storeSuggestions, ...busySuggestions];
    const uniqueMap = new Map();

    for (const item of combined) {
      const key = item.name.toUpperCase();
      if (!uniqueMap.has(key) || uniqueMap.get(key).score < item.score) {
        uniqueMap.set(key, item);
      }
    }

    const sorted = Array.from(uniqueMap.values()).sort((a, b) => b.score - a.score);

    return res.json({
      success: true,
      query: q,
      count: Math.min(sorted.length, limit),
      suggestions: sorted.slice(0, limit)
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 15. DEDICATED ADVPACK DAYBOOK & CASH REGISTER
// ==========================================
router.get('/daybook/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const filterDate = req.query.date || null; // YYYY-MM-DD
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const comp = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: rawCode },
          { id: rawCode },
          { name: { contains: rawCode } }
        ]
      }
    });

    if (!comp) return res.status(404).json({ success: false, error: `Company ${rawCode} not found` });

    const whereClause = {
      financialYear: { companyId: comp.id }
    };

    if (filterDate) {
      const dStart = new Date(`${filterDate}T00:00:00.000Z`);
      const dEnd = new Date(`${filterDate}T23:59:59.999Z`);
      whereClause.date = { gte: dStart, lte: dEnd };
    }

    const vouchers = await prisma.voucher.findMany({
      where: whereClause,
      include: {
        items: true,
        billSundries: true
      },
      orderBy: { date: 'desc' }
    });

    const sales = [];
    const purchases = [];
    const receipts = [];
    const payments = [];
    const contra = [];
    const journals = [];
    const allVouchersList = [];

    let totalSales = 0;
    let totalPurchases = 0;
    let totalReceipts = 0;
    let totalPayments = 0;
    const itemsSoldMap = new Map();

    for (const v of vouchers) {
      const amt = Number(v.totalAmt || 0);
      const vchTypeStr = v.type === 'SALES' ? 'Sales' : v.type === 'PURCHASE' ? 'Purchase' : v.type === 'RECEIPT' ? 'Receipt' : v.type === 'PAYMENT' ? 'Payment' : v.type;
      const vchObj = {
        id: v.id,
        vchCode: v.vchCode,
        vchNo: v.vchNo || v.vchCode,
        type: v.type,
        vchType: vchTypeStr,
        date: v.date ? v.date.toISOString().slice(0, 10) : '',
        partyName: v.partyName || 'Cash',
        address: v.address || '',
        village: v.address || '',
        mobileNo: v.mobileNo || '',
        aadharNo: v.aadharNo || '',
        isMapped: Boolean(v.address && v.mobileNo && v.partyName && v.partyName !== 'Cash'),
        needsCustomerLink: Boolean(!v.address || !v.mobileNo || !v.partyName || v.partyName === 'Cash'),
        totalAmt: amt,
        itemsCount: v.items.length,
        items: v.items.map(it => {
          const qty = Number(it.qty || 1);
          const rate = qty > 0 ? (Number(it.amount || 0) / qty).toFixed(2) : 0;
          const cleanName = it.itemCode?.replace(/^PFA_ITEM_\d+_/, '')?.replace(/_/g, ' ') || 'Item';
          const itmGst = resolveItemGstMetadata(cleanName);
          return {
            itemCode: it.itemCode,
            itemName: cleanName,
            qty,
            rate: Number(rate),
            amount: Number(it.amount || 0),
            unit: itmGst.uqc,
            uqc: itmGst.uqc,
            standardUnit: itmGst.standardUnit,
            hsnCode: itmGst.hsnCode,
            gstRate: itmGst.gstRate,
            taxCategory: itmGst.taxCategory,
            batchNumber: it.batchNumber || 'DEFAULT'
          };
        }),
        taxes: (v.billSundries || []).map(s => ({ name: s.name, rate: s.rate, amount: s.amount }))
      };

      allVouchersList.push(vchObj);

      if (v.type === 'SALES') {
        sales.push(vchObj);
        totalSales += amt;
        for (const it of v.items) {
          const key = it.itemCode || 'ITEM';
          const prev = itemsSoldMap.get(key) || {
            itemCode: key,
            itemName: key.replace(/^PFA_ITEM_\d+_/, '').replace(/_/g, ' '),
            itemType: 'Agro',
            qty: 0,
            amount: 0
          };
          prev.qty += Number(it.qty || 1);
          prev.amount += Number(it.amount || 0);
          prev.rate = prev.qty > 0 ? Math.round(prev.amount / prev.qty) : 0;
          itemsSoldMap.set(key, prev);
        }
      } else if (v.type === 'PURCHASE') {
        purchases.push(vchObj);
        totalPurchases += amt;
      } else if (v.type === 'RECEIPT') {
        receipts.push(vchObj);
        totalReceipts += amt;
      } else if (v.type === 'PAYMENT') {
        payments.push(vchObj);
        totalPayments += amt;
      } else if (v.type === 'CONTRA') {
        contra.push(vchObj);
      } else {
        journals.push(vchObj);
      }
    }

    const netCashFlow = (totalSales + totalReceipts) - (totalPurchases + totalPayments);

    return res.json({
      success: true,
      software: 'AdvPACK / PFA 9.1',
      company: {
        id: comp.id,
        companyCode: comp.companyCode,
        name: comp.name
      },
      filterDate: filterDate || 'ALL_DATES',
      summary: {
        totalVouchers: vouchers.length,
        totalVouchersCount: vouchers.length,
        totalSales: Math.round(totalSales * 100) / 100,
        totalSalesCount: sales.length,
        totalSalesAmount: Math.round(totalSales * 100) / 100,
        totalReceipts: Math.round(totalReceipts * 100) / 100,
        totalReceiptsCount: receipts.length,
        totalReceiptsAmount: Math.round(totalReceipts * 100) / 100,
        totalPurchases: Math.round(totalPurchases * 100) / 100,
        totalPurchasesCount: purchases.length,
        totalPurchasesAmount: Math.round(totalPurchases * 100) / 100,
        totalPayments: Math.round(totalPayments * 100) / 100,
        totalPaymentsCount: payments.length,
        totalPaymentsAmount: Math.round(totalPayments * 100) / 100,
        netCashFlow: Math.round(netCashFlow * 100) / 100
      },
      itemsSold: Array.from(itemsSoldMap.values()),
      vouchers: allVouchersList,
      groupedVouchers: {
        sales,
        purchases,
        receipts,
        payments,
        contra,
        journals
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 16. SYSTEM HEALTH & DBF INTEGRITY DIAGNOSTICS
// ==========================================
router.get('/diagnostics/:companyCode', async (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const targetComp = rawCode.replace(/\D/g, '').slice(-3) || '001';
    const targetPath = resolveDefaultAdvPath();
    if (!targetPath) {
      return res.status(404).json({ success: false, error: 'AdvPACK / PFA folder path not configured' });
    }

    const checks = [];
    let healthyCount = 0;

    // 1. Data Folder & Main Dat File (auto-discovers active $h_/$s_ table prefix)
    const { datFile, datPath, datExists, bk2Exists, bk4Exists, yearCode } = PfaDataParser.resolveCompanyHealthFiles(targetPath, targetComp);
    const matchingTables = fs.readdirSync(targetPath).filter(f => f.toUpperCase().includes(`${yearCode}${targetComp}`));
    if (datExists) {
      const stats = fs.statSync(datPath);
      const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
      checks.push({
        name: 'Main Database Table',
        label: `Main Database Table (${datFile})`,
        status: 'PASS',
        summary: `File ${datFile} exists (${sizeMb} MB, modified ${stats.mtime.toLocaleTimeString()})`,
        details: {
          tableCount: matchingTables.length,
          fileSizeMB: sizeMb
        }
      });
      healthyCount++;
    } else {
      checks.push({
        name: 'Main Database Table',
        label: `Main Database Table (${datFile})`,
        status: 'FAIL',
        summary: `File ${datFile} not found in ${targetPath}`,
        details: { tableCount: matchingTables.length, fileSizeMB: '0.00' }
      });
    }

    // 2. Auxiliary BK2 (Balances) & BK4 (Batches)
    checks.push({
      name: 'Auxiliary DBF Ledgers (.BK2 / .BK4)',
      label: 'Auxiliary DBF Ledgers (.BK2 / .BK4)',
      status: (bk2Exists && bk4Exists) ? 'PASS' : 'WARN',
      summary: `BK2 (Balances): ${bk2Exists ? 'Present' : 'Missing'} | BK4 (Batch Stock): ${bk4Exists ? 'Present' : 'Missing'}`,
      details: { bk2Exists, bk4Exists }
    });
    if (bk2Exists && bk4Exists) healthyCount++;

    // 3. FoxPro File Lock Check
    let fileLocked = false;
    if (datExists) {
      try {
        const fd = fs.openSync(datPath, 'r');
        fs.closeSync(fd);
      } catch (lErr) {
        fileLocked = true;
      }
    }
    checks.push({
      name: 'FoxPro Concurrent Lock Check',
      label: 'FoxPro Concurrent Lock Check',
      status: fileLocked ? 'WARN' : 'PASS',
      summary: fileLocked ? 'File is actively locked by PFA91.EXE; sync engine will use backoff retry' : 'File is unlocked and readable',
      details: { accessible: !fileLocked }
    });
    if (!fileLocked) healthyCount++;

    // 4. Prisma SQLite Database Sync Check
    const prisma = getPrisma();
    let compDb = null;
    let accCount = 0;
    let vchCount = 0;
    let itemCount = 0;
    if (prisma) {
      compDb = await prisma.company.findFirst({
        where: {
          OR: [{ companyCode: `PFA_${yearCode}${targetComp}` }, { companyCode: `PFA_26${targetComp}` }, { companyCode: rawCode }]
        }
      });
      if (compDb) {
        [accCount, vchCount, itemCount] = await Promise.all([
          prisma.account.count({ where: { companyId: compDb.id } }),
          prisma.voucher.count({ where: { financialYear: { companyId: compDb.id } } }),
          prisma.item.count({ where: { companyId: compDb.id } })
        ]);
      }
    }
    checks.push({
      name: 'Prisma SQLite Sync State',
      label: 'SQLite Mirror Sync State',
      status: compDb ? 'PASS' : 'WARN',
      summary: compDb
        ? `Company ${compDb.name} synced: ${accCount} accounts, ${itemCount} items, ${vchCount} vouchers`
        : 'Company record not yet registered in SQLite',
      details: {
        sqliteAccounts: accCount,
        sqliteItems: itemCount,
        sqliteVouchers: vchCount
      }
    });
    if (compDb) healthyCount++;

    // 5. Quantity Integrity Verification on Sales Vouchers
    let anomalyCount = 0;
    let totalSalesVouchers = 0;
    let totalLineItems = 0;
    if (prisma && compDb) {
      const salesVchs = await prisma.voucher.findMany({
        where: { financialYear: { companyId: compDb.id }, type: 'SALES' },
        include: { items: true }
      });
      totalSalesVouchers = salesVchs.length;
      for (const sv of salesVchs) {
        totalLineItems += (sv.items || []).length;
        if (!sv.items || sv.items.length === 0 || sv.items.some(it => it.qty <= 0 || it.amount <= 0)) {
          anomalyCount++;
        }
      }
    }
    checks.push({
      name: 'Sales Quantity & Rate Integrity',
      label: 'Sales Quantity & Rate Integrity',
      status: anomalyCount === 0 ? 'PASS' : 'WARN',
      summary: anomalyCount === 0
        ? 'All sales vouchers have verified non-zero authentic quantities and per-unit rates'
        : `${anomalyCount} vouchers detected with missing or zero quantities`,
      details: {
        totalSalesVouchers,
        totalLineItems,
        rateAnomalies: anomalyCount
      }
    });
    if (anomalyCount === 0) healthyCount++;

    // 6. FoxPro CDX Compound Index Status
    let AdvDataInjector;
    try {
      AdvDataInjector = require(path.join(__dirname, 'AdvDataInjector', 'advDataInjector'));
    } catch (_) {}

    let reindexPending = false;
    if (AdvDataInjector) {
      const status1 = AdvDataInjector.checkReindexStatus(targetPath, `${yearCode}${targetComp}`);
      const status2 = AdvDataInjector.checkReindexStatus(targetPath, targetComp);
      if (status1.isPending || status2.isPending) {
        reindexPending = true;
      }
    }
    checks.push({
      name: 'FoxPro CDX Index Consistency',
      label: 'FoxPro CDX Index Consistency',
      status: reindexPending ? 'WARN' : 'PASS',
      summary: reindexPending
        ? 'FoxPro CDX Reindex required following data injection. Launch AdvPACK and execute Utilities -> Reindex Data'
        : 'Compound index structures (.CDX, .BK1, .BK3, .BK5) synchronized',
      details: { reindexPending }
    });
    if (!reindexPending) healthyCount++;

    const healthPct = Math.round((healthyCount / checks.length) * 100);
    const overallStatus = healthPct >= 80 ? 'EXCELLENT' : (healthPct >= 60 ? 'GOOD' : 'ATTENTION_NEEDED');

    return res.json({
      success: true,
      software: 'AdvPACK / PFA 9.1',
      companyCode: compDb?.companyCode || `PFA_${yearCode}${targetComp}`,
      healthScore: healthPct,
      overallStatus,
      status: overallStatus,
      serverTime: new Date().toLocaleTimeString(),
      checks,
      reindexPending,
      recommendations: [
        'Keep real-time watcher active in background for sub-second auto-sync upon saving bills in PFA 9.1.',
        'Create periodic ZIP backups via AdvPACK Backup Vault before performing month-end closing.',
        'Use AdvPACK Studio to auto-share branded GST bills and receipts on WhatsApp.'
      ]
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Check pending CDX reindex status
router.get('/reindex-status/:companyCode', (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const targetComp = rawCode.replace(/\D/g, '').slice(-3) || '001';
    const targetPath = resolveDefaultAdvPath();
    if (!targetPath) {
      return res.status(404).json({ success: false, error: 'AdvPACK / PFA folder path not configured' });
    }
    let AdvDataInjector;
    try {
      AdvDataInjector = require(path.join(__dirname, 'AdvDataInjector', 'advDataInjector'));
    } catch (_) {}
    if (!AdvDataInjector) {
      return res.json({ success: true, isPending: false });
    }
    const status1 = AdvDataInjector.checkReindexStatus(targetPath, `26${targetComp}`);
    const status2 = AdvDataInjector.checkReindexStatus(targetPath, targetComp);
    const isPending = status1.isPending || status2.isPending;
    return res.json({
      success: true,
      companyCode: rawCode,
      isPending,
      details: status1.details || status2.details || null
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Clear CDX reindex marker once verified
router.post('/clear-reindex/:companyCode', (req, res) => {
  try {
    const rawCode = req.params.companyCode;
    const targetComp = rawCode.replace(/\D/g, '').slice(-3) || '001';
    const targetPath = resolveDefaultAdvPath();
    if (!targetPath) {
      return res.status(404).json({ success: false, error: 'AdvPACK / PFA folder path not configured' });
    }
    let AdvDataInjector;
    try {
      AdvDataInjector = require(path.join(__dirname, 'AdvDataInjector', 'advDataInjector'));
    } catch (_) {}
    if (AdvDataInjector) {
      AdvDataInjector.clearReindexStatus(targetPath, `26${targetComp}`);
      AdvDataInjector.clearReindexStatus(targetPath, targetComp);
    }
    return res.json({ success: true, message: `Reindex marker cleared for ${rawCode}` });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 17. CUSTOMER PHONE / NAME FAST AUTOCOMPLETE
// ==========================================
router.get('/customer-lookup', async (req, res) => {
  try {
    const q = (req.query.q || '').trim().toLowerCase();
    if (!q || q.length < 2) {
      return res.json({ success: true, count: 0, customers: [] });
    }

    const prisma = getPrisma();
    const results = [];
    const seen = new Set();

    // 1. Search persistent customer mapping rules
    const mappingStore = loadCustomerMappingStore();
    for (const rule of (mappingStore.mappings || [])) {
      const name = (rule.correctName || '').toLowerCase();
      const mob = (rule.mobileNo || '').toLowerCase();
      const addr = (rule.address || '').toLowerCase();
      const aad = (rule.aadharNo || '').toLowerCase();
      const pat = (rule.pattern || '').toLowerCase();
      const aliases = Array.isArray(rule.aliases) ? rule.aliases.map(a => String(a).toLowerCase()) : [];
      if (
        name.includes(q) ||
        mob.includes(q) ||
        addr.includes(q) ||
        aad.includes(q) ||
        pat.includes(q) ||
        aliases.some(a => a.includes(q))
      ) {
        const key = rule.correctName;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            name: rule.correctName,
            mobileNo: rule.mobileNo || '',
            address: rule.address || '',
            aadharNo: rule.aadharNo || '',
            source: 'MAPPING_RULE'
          });
        }
      }
    }

    // 2. Search customer overrides
    for (const [vchNo, ovr] of Object.entries(mappingStore.voucherOverrides || {})) {
      const name = (ovr.partyName || '').toLowerCase();
      const mob = (ovr.mobileNo || '').toLowerCase();
      const addr = (ovr.address || '').toLowerCase();
      if (name.includes(q) || mob.includes(q) || addr.includes(q) || vchNo.toLowerCase().includes(q)) {
        const key = ovr.partyName;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            name: ovr.partyName,
            mobileNo: ovr.mobileNo || '',
            address: ovr.address || '',
            aadharNo: ovr.aadharNo || '',
            vchNo,
            source: 'VOUCHER_OVERRIDE'
          });
        }
      }
    }

    // 3. Search in Prisma accounts
    if (prisma) {
      const debtorAccounts = await prisma.account.findMany({
        where: {
          OR: [
            { name: { contains: q } },
            { mobileNo: { contains: q } },
            { address: { contains: q } },
            { aadharNo: { contains: q } }
          ]
        },
        take: 10
      });
      for (const acc of debtorAccounts) {
        const key = acc.name;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({
            name: acc.name,
            mobileNo: acc.mobileNo || '',
            address: acc.address || '',
            aadharNo: acc.aadharNo || '',
            balance: acc.openingBal || 0,
            source: 'ACCOUNT_MASTER'
          });
        }
      }
    }

    return res.json({
      success: true,
      count: results.length,
      customers: results
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// 18. ONE-CLICK WHATSAPP INVOICE DISPATCH
// ==========================================
router.post('/send-bill-whatsapp/:voucherCode', async (req, res) => {
  try {
    const { voucherCode } = req.params;
    const { customPhone, customMessage } = req.body || {};
    const prisma = getPrisma();
    if (!prisma) return res.status(500).json({ success: false, error: 'Database service unavailable' });

    const voucher = await prisma.voucher.findFirst({
      where: { vchCode: voucherCode },
      include: {
        items: true,
        billSundries: true,
        financialYear: { include: { company: true } }
      }
    });

    if (!voucher) return res.status(404).json({ success: false, error: `Voucher ${voucherCode} not found` });

    const comp = voucher.financialYear?.company || {
      name: 'Business Entity',
      address: ''
    };

    const targetPhone = (customPhone || voucher.mobileNo || '').replace(/\D/g, '').slice(-10);
    if (!targetPhone || targetPhone.length !== 10) {
      return res.status(400).json({ success: false, error: 'Valid 10-digit customer mobile number is required.' });
    }

    const billDate = voucher.date ? new Date(voucher.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
    const totalAmt = Number(voucher.totalAmt || 0).toFixed(2);
    const partyName = voucher.partyName || 'Customer';

    const itemCodes = (voucher.items || []).map(i => i.itemCode);
    const itemsMaster = await prisma.item.findMany({ where: { itemCode: { in: itemCodes } } });
    const masterMap = new Map();
    itemsMaster.forEach(i => masterMap.set(i.itemCode, i));

    const itemLines = (voucher.items || []).map(it => {
      const itmName = masterMap.get(it.itemCode)?.name || it.itemCode.replace(/^PFA_ITEM_\d+_/, '').replace(/_/g, ' ');
      const qty = Number(it.qty || 1);
      const rate = qty > 0 ? (Number(it.amount || 0) / qty).toFixed(2) : 0;
      return `• ${itmName} : ${qty} नग @ ₹${rate} = ₹${Number(it.amount || 0).toFixed(2)}`;
    }).join('\n');

    const defaultMsg = 
      `🌾 *${comp.name}*\n` +
      `🧾 बिल क्र. / Bill No: *${voucher.vchNo || voucher.vchCode}*\n` +
      `📅 दिनांक / Date: ${billDate}\n` +
      `👤 शेतकरी / Customer: *${partyName}*` + (voucher.address ? ` (${voucher.address})` : '') + `\n` +
      `---------------------------------\n` +
      `📦 *खरेदी साहित्य / Items:*\n` +
      itemLines + `\n` +
      `---------------------------------\n` +
      `💰 *एकूण रक्कम / Total: ₹${totalAmt}*\n\n` +
      `📄 डिजिटल बिल पावती पहा:\n${await getEffectivePublicBaseUrl(req)}/api/adv/invoice-html/${encodeURIComponent(voucher.vchCode)}\n\n` +
      `धन्यवाद! पुन्हा भेट द्या. 🙏`;

    const finalMsg = customMessage || defaultMsg;
    const whatsappUrl = `https://api.whatsapp.com/send?phone=91${targetPhone}&text=${encodeURIComponent(finalMsg)}`;

    let autoSent = false;
    let autoSendError = null;

    if ((req.body?.autoSend === true || req.query?.autoSend === 'true') && whatsappService) {
      try {
        const waStatus = (typeof whatsappService.getStatus === 'function') ? whatsappService.getStatus() : null;
        if (waStatus && (waStatus.authenticated || waStatus.ready || waStatus.status === 'CONNECTED')) {
          await whatsappService.sendMessage(`91${targetPhone}`, finalMsg, 'ADV_BILL_INVOICE');
          autoSent = true;
        }
      } catch (sendErr) {
        autoSendError = sendErr.message;
        console.warn(`[AdvRoutes] Direct WhatsApp auto-send notice for ${targetPhone}:`, sendErr.message);
      }
    }

    return res.json({
      success: true,
      autoSent,
      autoSendError,
      message: autoSent ? 'WhatsApp invoice dispatched directly to customer phone' : 'WhatsApp invoice link generated successfully',
      phone: targetPhone,
      partyName,
      recipientName: partyName,
      whatsappUrl,
      messageText: finalMsg
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;





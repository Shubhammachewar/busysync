'use strict';

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const VyaparClient = require('./vyaparClient');
const VyaparSyncEngine = require('./vyaparSyncEngine');

// Temporary upload storage for backups and Excel sheets
const uploadDir = path.resolve(__dirname, '../../uploads/vyapar');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const clean = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `${clean}_${Date.now()}${ext}`);
  }
});
const upload = multer({ storage });

/**
 * GET /api/vyapar/status
 * Check Vyapar detection status and search paths
 */
router.get('/status', (req, res) => {
  try {
    const defaultPaths = VyaparClient.getDefaultSearchPaths();
    return res.json({
      success: true,
      software: 'VYAPAR',
      softwareLabel: 'Vyapar Accounting App',
      installed: defaultPaths.length > 0,
      searchPaths: defaultPaths
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/vyapar/scan
 * Scans a folder or system defaults for Vyapar company databases & backups
 */
router.post('/scan', async (req, res) => {
  try {
    const { path: targetPath } = req.body || {};
    const result = await VyaparClient.scanDirectory(targetPath);
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/vyapar/sync
 * Syncs a specific SQLite database or .vyapar backup file into BusySync
 */
router.post('/sync', async (req, res) => {
  try {
    const { path: sourcePath, companyCode } = req.body || {};
    if (!sourcePath) {
      return res.status(400).json({ success: false, error: 'Source path is required (SQLite file or .vyapar archive).' });
    }

    const syncResult = await VyaparSyncEngine.syncCompanyData(sourcePath, { companyCode });
    return res.json({
      success: true,
      message: `Successfully synchronized Vyapar data!`,
      ...syncResult
    });
  } catch (err) {
    console.error('[VyaparRoutes] Sync error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/vyapar/upload-backup
 * Direct file upload of a .vyapar or .zip backup archive
 */
router.post('/upload-backup', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded. Please upload a .vyapar backup file.' });
    }

    const uploadedPath = req.file.path;
    const syncResult = await VyaparSyncEngine.syncCompanyData(uploadedPath);

    return res.json({
      success: true,
      message: `Vyapar backup file (${req.file.originalname}) uploaded and synced successfully!`,
      fileName: req.file.originalname,
      ...syncResult
    });
  } catch (err) {
    console.error('[VyaparRoutes] Upload backup error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/vyapar/upload-excel
 * Direct file upload of an exported Vyapar Excel spreadsheet (.xlsx / .xls / .csv)
 */
router.post('/upload-excel', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded. Please upload an Excel/CSV file.' });
    }

    const uploadedPath = req.file.path;
    const syncResult = await VyaparSyncEngine.syncFromExcel(uploadedPath);

    return res.json({
      success: true,
      message: `Vyapar Excel report (${req.file.originalname}) imported successfully!`,
      fileName: req.file.originalname,
      ...syncResult
    });
  } catch (err) {
    console.error('[VyaparRoutes] Upload Excel error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/vyapar/preview
 * Previews parties, items, and vouchers from a Vyapar database or backup path without syncing
 */
router.post('/preview', async (req, res) => {
  try {
    const { path: sourcePath } = req.body || {};
    if (!sourcePath || !fs.existsSync(sourcePath)) {
      return res.status(400).json({ success: false, error: 'Valid source file or folder path required.' });
    }

    const VyaparParser = require('./vyaparParser');
    const isBackup = sourcePath.toLowerCase().endsWith('.vyapar') || sourcePath.toLowerCase().endsWith('.zip');
    let extracted = null;
    let dbPath = sourcePath;

    if (isBackup) {
      extracted = VyaparParser.extractVyaparBackup(sourcePath);
      dbPath = extracted.dbPath;
    }

    const data = await VyaparParser.parseDatabase(dbPath);

    if (extracted && extracted.cleanup) {
      extracted.cleanup();
    }

    return res.json({
      success: true,
      partiesCount: data.parties?.length || 0,
      itemsCount: data.items?.length || 0,
      vouchersCount: data.transactions?.length || 0,
      partiesSample: (data.parties || []).slice(0, 10),
      itemsSample: (data.items || []).slice(0, 10),
      vouchersSample: (data.transactions || []).slice(0, 10)
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;


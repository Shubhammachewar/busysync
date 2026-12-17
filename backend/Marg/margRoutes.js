'use strict';

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const MargClient = require('./margClient');
const MargSyncEngine = require('./margSyncEngine');
const MargParser = require('./margParser');

const uploadDir = path.resolve(__dirname, '../../uploads/marg');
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
 * GET /api/marg/status
 */
router.get('/status', (req, res) => {
  try {
    const defaultPaths = MargClient.getDefaultSearchPaths();
    return res.json({
      success: true,
      software: 'MARG',
      softwareLabel: 'Marg ERP 9+',
      installed: defaultPaths.length > 0,
      searchPaths: defaultPaths
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/marg/scan
 */
router.post('/scan', async (req, res) => {
  try {
    const { path: targetPath } = req.body || {};
    const result = await MargClient.scanDirectory(targetPath);
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/marg/sync
 */
router.post('/sync', async (req, res) => {
  try {
    const { path: sourcePath, companyCode } = req.body || {};
    if (!sourcePath) {
      return res.status(400).json({ success: false, error: 'Source directory path is required.' });
    }

    const syncResult = await MargSyncEngine.syncDirectory(sourcePath, { companyCode });
    return res.json({
      success: true,
      message: `Successfully synchronized Marg ERP data!`,
      ...syncResult
    });
  } catch (err) {
    console.error('[MargRoutes] Sync error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/marg/preview
 */
router.post('/preview', async (req, res) => {
  try {
    const { path: sourcePath } = req.body || {};
    if (!sourcePath || !fs.existsSync(sourcePath)) {
      return res.status(400).json({ success: false, error: 'Valid Marg data path required.' });
    }

    const data = MargParser.parseDirectory(sourcePath);
    return res.json({
      success: true,
      partiesCount: data.parties?.length || 0,
      itemsCount: data.items?.length || 0,
      vouchersCount: data.vouchers?.length || 0,
      partiesSample: (data.parties || []).slice(0, 10),
      itemsSample: (data.items || []).slice(0, 10),
      vouchersSample: (data.vouchers || []).slice(0, 10)
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/marg/upload-excel
 */
router.post('/upload-excel', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded. Please upload an Excel/CSV file.' });
    }

    const uploadedPath = req.file.path;
    const syncResult = await MargSyncEngine.syncFromExcel(uploadedPath);

    return res.json({
      success: true,
      message: `Marg ERP Excel file (${req.file.originalname}) imported successfully!`,
      fileName: req.file.originalname,
      ...syncResult
    });
  } catch (err) {
    console.error('[MargRoutes] Upload Excel error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;


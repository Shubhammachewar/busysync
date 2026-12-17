'use strict';

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const MyBillBookClient = require('./myBillBookClient');
const MyBillBookSyncEngine = require('./myBillBookSyncEngine');
const MyBillBookParser = require('./myBillBookParser');

const uploadDir = path.resolve(__dirname, '../../uploads/mybillbook');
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

router.get('/status', (req, res) => {
  try {
    const defaultPaths = MyBillBookClient.getDefaultSearchPaths();
    return res.json({
      success: true,
      software: 'MYBILLBOOK',
      softwareLabel: 'myBillBook (FloBiz)',
      installed: defaultPaths.length > 0,
      searchPaths: defaultPaths
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/scan', async (req, res) => {
  try {
    const { path: targetPath } = req.body || {};
    const result = await MyBillBookClient.scanDirectory(targetPath);
    return res.json({ success: true, ...result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/sync', async (req, res) => {
  try {
    const { path: sourcePath, companyCode } = req.body || {};
    if (!sourcePath) {
      return res.status(400).json({ success: false, error: 'Source database or backup path is required.' });
    }

    const syncResult = await MyBillBookSyncEngine.syncSource(sourcePath, { companyCode });
    return res.json({
      success: true,
      message: `Successfully synchronized myBillBook data!`,
      ...syncResult
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/preview', async (req, res) => {
  try {
    const { path: sourcePath } = req.body || {};
    if (!sourcePath || !fs.existsSync(sourcePath)) {
      return res.status(400).json({ success: false, error: 'Valid myBillBook database or backup path required.' });
    }

    let dbPath = sourcePath;
    let extracted = null;
    const isBackup = sourcePath.toLowerCase().endsWith('.mbb') || sourcePath.toLowerCase().endsWith('.zip');
    if (isBackup) {
      extracted = MyBillBookParser.extractBackup(sourcePath);
      dbPath = extracted.dbPath;
    }

    const data = await MyBillBookParser.parseDatabase(dbPath);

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

router.post('/upload-backup', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded.' });
    }

    const syncResult = await MyBillBookSyncEngine.syncSource(req.file.path);
    return res.json({
      success: true,
      message: `myBillBook backup (${req.file.originalname}) uploaded and synced successfully!`,
      fileName: req.file.originalname,
      ...syncResult
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/upload-excel', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded.' });
    }

    const syncResult = await MyBillBookSyncEngine.syncFromExcel(req.file.path);
    return res.json({
      success: true,
      message: `myBillBook Excel file (${req.file.originalname}) imported successfully!`,
      fileName: req.file.originalname,
      ...syncResult
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;


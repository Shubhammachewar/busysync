'use strict';

const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const UniversalParser = require('./universalParser');
const UniversalSyncEngine = require('./universalSyncEngine');

const uploadDir = path.resolve(__dirname, '../../uploads/universal');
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
 * POST /api/universal-sync/analyze
 * Inspects uploaded Excel/CSV file, detects column headers & auto-maps fields
 */
router.post('/analyze', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded.' });
    }

    const analysis = UniversalParser.analyzeFile(req.file.path);
    return res.json({
      success: true,
      filePath: req.file.path,
      fileName: req.file.originalname,
      ...analysis
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/universal-sync/import
 * Imports data using user-confirmed column mappings
 */
router.post('/import', async (req, res) => {
  try {
    const { filePath, mappings, companyCode, companyName } = req.body || {};
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(400).json({ success: false, error: 'Valid analyzed file path is required.' });
    }

    const syncResult = await UniversalSyncEngine.syncFileWithMappings(filePath, mappings || {}, {
      companyCode: companyCode || 'UNIV_CUSTOM',
      companyName: companyName || 'Universal ERP Import'
    });

    return res.json({
      success: true,
      message: 'File imported and synced successfully into BusySync!',
      ...syncResult
    });
  } catch (err) {
    console.error('[UniversalSync] Import error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/universal-sync/webhook
 * Direct REST Webhook endpoint for cloud ERPs (Zoho Books, QuickBooks, custom apps)
 * to push vouchers, customers, and inventory in real time
 */
router.post('/webhook', async (req, res) => {
  try {
    const payload = req.body || {};
    const { companyCode, companyName, parties, items, vouchers, source } = payload;

    if (!companyCode) {
      return res.status(400).json({ success: false, error: 'companyCode is required in webhook payload.' });
    }

    const syncResult = await UniversalSyncEngine.syncData({
      parties: Array.isArray(parties) ? parties : [],
      items: Array.isArray(items) ? items : [],
      vouchers: Array.isArray(vouchers) ? vouchers : []
    }, {
      companyCode,
      companyName: companyName || `Cloud ERP (${companyCode})`,
      source: source || 'WEBHOOK_API'
    });

    return res.json({
      success: true,
      message: 'Webhook payload processed and synced successfully!',
      ...syncResult
    });
  } catch (err) {
    console.error('[UniversalSync] Webhook error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/universal-sync/webhook-info
 * Returns webhook documentation and sample curl snippet
 */
router.get('/webhook-info', (req, res) => {
  const host = req.get('host') || `localhost:${process.env.PORT || 3001}`;
  const proto = req.protocol || 'http';
  const webhookUrl = `${proto}://${host}/api/universal-sync/webhook`;

  return res.json({
    success: true,
    webhookUrl,
    samplePayload: {
      companyCode: "ZOHO_STORE_01",
      companyName: "Zoho Online Store",
      source: "ZOHO_BOOKS",
      parties: [
        { partyCode: "CUST101", name: "Sample Customer", mobileNo: "", gstin: "", openingBal: 0 }
      ],
      items: [
        { itemCode: "ITM101", name: "Premium Widget", hsnCode: "8471", salesPrice: 1500, stock: 100, taxRate: 18 }
      ],
      vouchers: [
        {
          vchNo: "INV-2026-001",
          type: "Sales",
          date: "2026-11-07",
          partyName: "Sample Customer",
          mobileNo: "",
          totalAmt: 1770,
          lines: [
            { itemCode: "ITM101", name: "Premium Widget", qty: 1, rate: 1500, amount: 1500 }
          ]
        }
      ]
    }
  });
});

module.exports = router;


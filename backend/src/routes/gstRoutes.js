const express = require('express');
const router = express.Router();
const multer = require('multer');
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }
});
const gstService = require('../services/gstService');
const gstr2bService = require('../services/gstr2bService');

// GET /api/gst/summary - Aggregated GSTR-1, HSN, GSTR-3B and Audit Data
router.get('/summary', async (req, res) => {
  try {
    const { companyId, fyId, month, quarter, startDate, endDate } = req.query;
    const summary = await gstService.getGstSummary({
      companyId,
      fyId,
      month,
      quarter,
      startDate,
      endDate
    });
    res.json({
      success: true,
      data: summary
    });
  } catch (err) {
    console.error('[GstRoutes] Error in /summary:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to generate GST summary',
      details: err.message
    });
  }
});

// GET /api/gst/export/json - Download Official Government GSTR-1 JSON Payload
router.get('/export/json', async (req, res) => {
  try {
    const { companyId, fyId, month, quarter, startDate, endDate } = req.query;
    const gstr1Payload = await gstService.generateGstr1Json({
      companyId,
      fyId,
      month,
      quarter,
      startDate,
      endDate
    });

    const filename = `GSTR1_${gstr1Payload.gstin}_${gstr1Payload.fp || 'period'}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(gstr1Payload, null, 2));
  } catch (err) {
    console.error('[GstRoutes] Error in /export/json:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to generate GSTR-1 JSON export',
      details: err.message
    });
  }
});

// GET /api/gst/export/excel - Download Multi-Sheet CA Audit Excel Workbook
router.get('/export/excel', async (req, res) => {
  try {
    const { companyId, fyId, month, quarter, startDate, endDate } = req.query;
    const excelBuffer = await gstService.generateGstExcel({
      companyId,
      fyId,
      month,
      quarter,
      startDate,
      endDate
    });

    const periodStr = month || quarter || 'audit';
    const filename = `GST_Audit_Report_${periodStr}_${Date.now()}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(excelBuffer);
  } catch (err) {
    console.error('[GstRoutes] Error in /export/excel:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to generate GST Excel export',
      details: err.message
    });
  }
});

// ─── GSTR-2B RECONCILIATION ROUTES ──────────────────────────────────────────

// POST /api/gst/gstr2b/upload - Upload and reconcile GSTR-2B JSON or Excel file
router.post('/gstr2b/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'Please select a GSTR-2B file (.json or .xlsx) downloaded from the GST Portal.'
      });
    }

    const { startDate, endDate, month, fyId } = req.body;
    const originalName = req.file.originalname.toLowerCase();
    let gstr2bInvoices = [];

    if (originalName.endsWith('.json')) {
      gstr2bInvoices = gstr2bService.parseGstr2bJson(req.file.buffer);
    } else if (originalName.endsWith('.xlsx') || originalName.endsWith('.xls')) {
      gstr2bInvoices = gstr2bService.parseGstr2bExcel(req.file.buffer);
    } else {
      return res.status(400).json({
        success: false,
        error: 'Unsupported file format. Please upload a .json or .xlsx file downloaded from the GST Portal.'
      });
    }

    const reconResult = await gstr2bService.reconcile({
      gstr2bInvoices,
      startDate,
      endDate,
      month,
      fyId
    });

    res.json({
      success: true,
      data: reconResult
    });
  } catch (err) {
    console.error('[GstRoutes] Error in /gstr2b/upload:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to process GSTR-2B file',
      details: err.message
    });
  }
});

// GET /api/gst/gstr2b/sample - Generate realistic sample GSTR-2B portal data for instant demo
router.get('/gstr2b/sample', async (req, res) => {
  try {
    const { startDate, endDate, month, fyId } = req.query;
    const reconResult = await gstr2bService.generateSampleGstr2b({
      startDate,
      endDate,
      month,
      fyId
    });

    res.json({
      success: true,
      data: reconResult
    });
  } catch (err) {
    console.error('[GstRoutes] Error in /gstr2b/sample:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to generate sample GSTR-2B reconciliation',
      details: err.message
    });
  }
});

// POST /api/gst/gstr2b/send-reminder - Dispatches statutory WhatsApp reminder to supplier
router.post('/gstr2b/send-reminder', async (req, res) => {
  try {
    const { supplierName, supplierGstin, invoiceNo, invoiceDate, invoiceValue, taxAmount, mobileNo } = req.body;
    
    if (!mobileNo) {
      return res.status(400).json({
        success: false,
        error: 'Supplier mobile number is required to send a WhatsApp reminder.'
      });
    }

    const result = await gstr2bService.sendVendorReminder({
      supplierName,
      supplierGstin,
      invoiceNo,
      invoiceDate,
      invoiceValue,
      taxAmount,
      mobileNo
    });

    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    console.error('[GstRoutes] Error in /gstr2b/send-reminder:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to send WhatsApp reminder to supplier',
      details: err.message
    });
  }
});

// POST /api/gst/gstr2b/export-excel - Download multi-sheet CA Reconciliation Report
router.post('/gstr2b/export-excel', express.json(), async (req, res) => {
  try {
    const reconResult = req.body;
    if (!reconResult || !reconResult.rows) {
      return res.status(400).json({
        success: false,
        error: 'Reconciliation data is required to generate the report.'
      });
    }

    const buffer = gstr2bService.generateReconciliationExcel(reconResult);
    const periodStr = reconResult.period?.label ? reconResult.period.label.replace(/\s+/g, '_') : 'period';
    const filename = `GSTR2B_Reconciliation_${periodStr}_${Date.now()}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    console.error('[GstRoutes] Error in /gstr2b/export-excel:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to generate reconciliation Excel',
      details: err.message
    });
  }
});

module.exports = router;

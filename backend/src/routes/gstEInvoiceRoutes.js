'use strict';

const express = require('express');
const router = express.Router();
const gstEInvoiceService = require('../services/gstEInvoiceService');

// 1. Generate NIC E-Invoice & E-Way Bill JSON for Voucher
router.get('/generate/:voucherId', async (req, res) => {
  try {
    const result = await gstEInvoiceService.generateEInvoiceJson(req.params.voucherId, req.query);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 2. Download JSON File for 1-Click NIC Portal Upload
router.get('/download/:voucherId', async (req, res) => {
  try {
    const result = await gstEInvoiceService.generateEInvoiceJson(req.params.voucherId, req.query);
    const jsonStr = JSON.stringify(result.eInvoicePayload, null, 2);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="EInvoice_${result.voucherNo || 'VOUCHER'}.json"`);
    res.send(jsonStr);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;

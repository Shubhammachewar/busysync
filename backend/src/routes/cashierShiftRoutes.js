'use strict';

const express = require('express');
const router = express.Router();
const cashierShiftService = require('../services/cashierShiftService');
const { getSharedPrisma } = require('../utils/prismaClient');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

// 1. Get Current Active Shift Session
router.get('/current', async (req, res) => {
  try {
    const counterNo = req.query.counterNo || 'Counter 1';
    const companyCode = await resolvePrimaryCompanyCode(getSharedPrisma(), req.query.companyCode);
    const session = await cashierShiftService.getCurrentSession(counterNo, companyCode);
    res.json({ success: true, session });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Open Cashier Shift
router.post('/open', async (req, res) => {
  try {
    const result = await cashierShiftService.openSession(req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 3. Close Cashier Shift & Generate Z-Report
router.post('/close/:sessionId', async (req, res) => {
  try {
    const result = await cashierShiftService.closeSession(req.params.sessionId, req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 4. View Shift Z-Report
router.get('/z-report/:sessionId', async (req, res) => {
  try {
    const report = await cashierShiftService.getZReport(req.params.sessionId);
    res.json({ success: true, report });
  } catch (err) {
    res.status(404).json({ success: false, error: err.message });
  }
});

// 5. Shift History List
router.get('/history', async (req, res) => {
  try {
    const companyCode = await resolvePrimaryCompanyCode(getSharedPrisma(), req.query.companyCode);
    const history = await cashierShiftService.getSessionHistory(companyCode, req.query.limit);
    res.json({ success: true, history });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

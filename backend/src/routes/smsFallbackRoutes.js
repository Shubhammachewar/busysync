'use strict';

const express = require('express');
const router = express.Router();
const smsFallbackService = require('../services/smsFallbackService');

// 1. Get Recent SMS Fallback Logs
router.get('/logs', async (req, res) => {
  try {
    const logs = await smsFallbackService.getRecentLogs(req.query.limit);
    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Trigger Manual or Test SMS Fallback
router.post('/send', async (req, res) => {
  try {
    const result = await smsFallbackService.sendSmsFallback(req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;

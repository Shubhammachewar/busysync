'use strict';

const express = require('express');
const router = express.Router();
const outwardSyncService = require('../services/outwardSyncService');
const { getSharedPrisma } = require('../utils/prismaClient');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

// 1. Get Outward Queue Status
router.get('/queue', async (req, res) => {
  try {
    const companyCode = await resolvePrimaryCompanyCode(getSharedPrisma(), req.query.companyCode);
    const status = await outwardSyncService.getQueueStatus(companyCode);
    res.json(status);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Enqueue Outward Item
router.post('/enqueue', async (req, res) => {
  try {
    const { entityType = 'VOUCHER', action = 'CREATE', payload, targetSystem = 'BUSY', companyCode } = req.body;
    const resolvedCode = await resolvePrimaryCompanyCode(getSharedPrisma(), companyCode);
    const result = await outwardSyncService.enqueueOutward(entityType, action, payload, targetSystem, resolvedCode);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 3. Export Tally XML
router.post('/tally-xml', (req, res) => {
  try {
    const xml = outwardSyncService.generateTallyXml(req.body);
    res.setHeader('Content-Type', 'application/xml');
    res.send(xml);
  } catch (err) {
    res.status(400).send('<ERROR>' + err.message + '</ERROR>');
  }
});

module.exports = router;

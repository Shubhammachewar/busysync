'use strict';

const express = require('express');
const router = express.Router();
const manufacturingService = require('../services/manufacturingService');
const { requireAuth } = require('../middleware/authMiddleware');
const { getSharedPrisma } = require('../utils/prismaClient');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

// Get overview metrics & KPIs
router.get('/overview', requireAuth, async (req, res) => {
  try {
    const companyId = await resolvePrimaryCompanyCode(getSharedPrisma(), req.query.companyId || req.query.companyCode || req.user?.companyCode);
    const overview = await manufacturingService.getOverview(companyId);
    res.json({ success: true, ...overview });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// List all BOM recipes
router.get('/boms', requireAuth, async (req, res) => {
  try {
    const companyId = await resolvePrimaryCompanyCode(getSharedPrisma(), req.query.companyId || req.query.companyCode || req.user?.companyCode);
    const boms = await manufacturingService.getBOMs(companyId);
    res.json({ success: true, boms });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get a single BOM by ID
router.get('/boms/:id', requireAuth, async (req, res) => {
  try {
    const bom = await manufacturingService.getBOMById(req.params.id);
    if (!bom) return res.status(404).json({ success: false, error: 'BOM not found' });
    res.json({ success: true, bom });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Save or update a BOM recipe
router.post('/boms', requireAuth, async (req, res) => {
  try {
    const saved = await manufacturingService.saveBOM(req.body);
    res.json({ success: true, bom: saved });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Clone / duplicate a BOM recipe
router.post('/boms/:id/clone', requireAuth, async (req, res) => {
  try {
    const cloned = await manufacturingService.cloneBOM(req.params.id);
    res.json({ success: true, bom: cloned });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete a BOM recipe
router.delete('/boms/:id', requireAuth, async (req, res) => {
  try {
    await manufacturingService.deleteBOM(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Check stock availability & shortage before production run
router.post('/check-stock', requireAuth, async (req, res) => {
  try {
    const report = await manufacturingService.checkStockAvailability(req.body.rawMaterials || []);
    res.json({ success: true, ...report });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// List past Production Orders
router.get('/orders', requireAuth, async (req, res) => {
  try {
    const companyId = await resolvePrimaryCompanyCode(getSharedPrisma(), req.query.companyId || req.query.companyCode || req.user?.companyCode);
    const orders = await manufacturingService.getProductionOrders(companyId);
    res.json({ success: true, orders });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Execute a Production Run
router.post('/orders', requireAuth, async (req, res) => {
  try {
    const result = await manufacturingService.createProductionOrder(req.body);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Autocomplete inventory items for BOM and Production
router.get('/items', requireAuth, async (req, res) => {
  try {
    const items = await manufacturingService.getInventoryItems(req.query.q || '');
    res.json({ success: true, items });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Company Info for Job Card / Production Slip
router.get('/company-info', requireAuth, async (req, res) => {
  try {
    const company = await manufacturingService.getCompanyInfo();
    res.json({ success: true, company });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

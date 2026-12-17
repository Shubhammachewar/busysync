'use strict';
const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { requireAuth } = require('../middleware/authMiddleware');

// GET /api/v1/organizations
router.get('/', requireAuth, async (req, res) => {
  try {
    const orgs = await prisma.organization.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: {
        companies: {
          include: { organization: false }
        },
        _count: { select: { companies: true } }
      }
    });
    res.json({ success: true, organizations: orgs });
  } catch (err) {
    console.error('[Org] list error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/organizations
router.post('/', requireAuth, async (req, res) => {
  try {
    const { name, pan, phone, address } = req.body;
    if (!name) return res.status(400).json({ success: false, error: 'Organization name is required.' });
    const org = await prisma.organization.create({ data: { name: name.trim(), pan, phone, address } });
    res.json({ success: true, organization: org });
  } catch (err) {
    console.error('[Org] create error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/organizations/:id
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const org = await prisma.organization.findUnique({
      where: { id: req.params.id },
      include: { companies: true, consolidationGroups: true }
    });
    if (!org) return res.status(404).json({ success: false, error: 'Organization not found.' });
    res.json({ success: true, organization: org });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH /api/v1/organizations/:id
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const { name, pan, phone, address, isActive } = req.body;
    const org = await prisma.organization.update({
      where: { id: req.params.id },
      data: { ...(name && { name }), ...(pan !== undefined && { pan }), ...(phone !== undefined && { phone }), ...(address !== undefined && { address }), ...(isActive !== undefined && { isActive }) }
    });
    res.json({ success: true, organization: org });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/organizations/:id/companies
router.get('/:id/companies', requireAuth, async (req, res) => {
  try {
    const links = await prisma.companyOrg.findMany({
      where: { organizationId: req.params.id }
    });
    const companyIds = links.map(l => l.companyId);
    const companies = await prisma.company.findMany({ where: { id: { in: companyIds } } });
    res.json({ success: true, companies });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/organizations/:id/link-company  — link existing company to org
router.post('/:id/link-company', requireAuth, async (req, res) => {
  try {
    const { companyId } = req.body;
    if (!companyId) return res.status(400).json({ success: false, error: 'companyId required.' });
    const link = await prisma.companyOrg.upsert({
      where: { companyId_organizationId: { companyId, organizationId: req.params.id } },
      create: { companyId, organizationId: req.params.id },
      update: {}
    });
    res.json({ success: true, link });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/organizations/:id/consolidation-groups
router.get('/:id/consolidation-groups', requireAuth, async (req, res) => {
  try {
    const groups = await prisma.consolidationGroup.findMany({ where: { organizationId: req.params.id } });
    res.json({ success: true, groups });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/organizations/:id/consolidation-groups
router.post('/:id/consolidation-groups', requireAuth, async (req, res) => {
  try {
    const { name, companyIds } = req.body;
    if (!name) return res.status(400).json({ success: false, error: 'Group name required.' });
    const group = await prisma.consolidationGroup.create({
      data: { organizationId: req.params.id, name, companyIds: JSON.stringify(companyIds || []) }
    });
    res.json({ success: true, group });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

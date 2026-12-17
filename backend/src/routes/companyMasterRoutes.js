'use strict';
const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { requireAuth } = require('../middleware/authMiddleware');
const { injectCompanyContext } = require('../middleware/companyContextMiddleware');
const { setCustomCompanyName, syncCompanyJsonName } = require('../utils/companyNameResolver');

// GET /api/v1/company-master  — list all companies
router.get('/', requireAuth, async (req, res) => {
  try {
    const companies = await prisma.company.findMany({
      orderBy: { name: 'asc' },
      include: { financialYears: { orderBy: { startDate: 'desc' }, take: 1 } }
    });
    res.json({ success: true, companies });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/v1/company-master/:companyId
router.get('/:companyId', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.companyId },
      include: { financialYears: { orderBy: { startDate: 'desc' } } }
    });
    if (!company) return res.status(404).json({ success: false, error: 'Company not found.' });
    res.json({ success: true, company });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH /api/v1/company-master/:companyId  — update company details
router.patch('/:companyId', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const { name, address, gstin, industryType, legalName, pan, exciseLicenseNo, exciseCategory, entityType } = req.body;
    const update = {};
    const cleanName = typeof name === 'string' && name.trim() ? name.trim() : null;
    if (cleanName) update.name = cleanName;
    if (address !== undefined) update.address = address;
    if (gstin !== undefined) update.gstin = gstin;
    if (industryType) update.industryType = industryType;
    // Store extra ERP fields in industryLicenses JSON field (non-breaking)
    const existing = await prisma.company.findUnique({ where: { id: req.params.companyId } });
    if (!existing) return res.status(404).json({ success: false, error: 'Company not found.' });
    let meta = {};
    try { meta = JSON.parse(existing.industryLicenses || '{}'); } catch { meta = {}; }
    if (legalName !== undefined) meta.legalName = legalName;
    if (pan !== undefined) meta.pan = pan;
    if (exciseLicenseNo !== undefined) meta.exciseLicenseNo = exciseLicenseNo;
    if (exciseCategory !== undefined) meta.exciseCategory = exciseCategory;
    if (entityType !== undefined) meta.entityType = entityType;
    update.industryLicenses = JSON.stringify(meta);

    const company = await prisma.company.update({ where: { id: req.params.companyId }, data: update });
    if (cleanName && company?.companyCode) {
      setCustomCompanyName(company.companyCode, cleanName);
      syncCompanyJsonName(company.companyCode, cleanName);
      await prisma.syncSettings.updateMany({
        where: { id: 'default', targetCompanyCode: company.companyCode },
        data: { companyName: cleanName }
      }).catch(() => {});
      try { require('./authRoutes').invalidateCompaniesCache?.(); } catch (_) {}
    }
    res.json({ success: true, company });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Branches ──────────────────────────────────────────────────

// GET /api/v1/company-master/:companyId/branches
router.get('/:companyId/branches', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const branches = await prisma.branch.findMany({
      where: { companyId: req.params.companyId, isActive: true },
      orderBy: { name: 'asc' }
    });
    res.json({ success: true, branches });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/company-master/:companyId/branches
router.post('/:companyId/branches', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const { name, address, phone } = req.body;
    if (!name) return res.status(400).json({ success: false, error: 'Branch name required.' });
    const branch = await prisma.branch.create({ data: { companyId: req.params.companyId, name, address, phone } });
    res.json({ success: true, branch });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH /api/v1/company-master/:companyId/branches/:branchId
router.patch('/:companyId/branches/:branchId', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const { name, address, phone, isActive } = req.body;
    const branch = await prisma.branch.update({
      where: { id: req.params.branchId },
      data: { ...(name && { name }), ...(address !== undefined && { address }), ...(phone !== undefined && { phone }), ...(isActive !== undefined && { isActive }) }
    });
    res.json({ success: true, branch });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Godowns ──────────────────────────────────────────────────

// GET /api/v1/company-master/:companyId/godowns
router.get('/:companyId/godowns', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const godowns = await prisma.godown.findMany({
      where: { companyId: req.params.companyId, isActive: true },
      orderBy: { name: 'asc' }
    });
    res.json({ success: true, godowns });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/company-master/:companyId/godowns
router.post('/:companyId/godowns', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const { name, location, branchId, licenseId } = req.body;
    if (!name) return res.status(400).json({ success: false, error: 'Godown name required.' });
    const godown = await prisma.godown.create({ data: { companyId: req.params.companyId, name, location, branchId, licenseId } });
    res.json({ success: true, godown });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Company Users / RBAC ─────────────────────────────────────

// GET /api/v1/company-master/:companyId/users
router.get('/:companyId/users', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const assignments = await prisma.companyUser.findMany({
      where: { companyId: req.params.companyId, isActive: true }
    });
    // Enrich with user details
    const userIds = [...new Set(assignments.map(a => a.userId))];
    const users = await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, username: true, name: true, role: true } });
    const userMap = Object.fromEntries(users.map(u => [u.id, u]));
    const result = assignments.map(a => ({ ...a, user: userMap[a.userId] || null }));
    res.json({ success: true, users: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/v1/company-master/:companyId/users  — assign user to company
router.post('/:companyId/users', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const { userId, role, branchId, permissions } = req.body;
    if (!userId || !role) return res.status(400).json({ success: false, error: 'userId and role required.' });
    const validRoles = ['ORG_OWNER', 'GROUP_ADMIN', 'COMPANY_ADMIN', 'ACCOUNTANT', 'CASHIER', 'INVENTORY_MANAGER', 'GODOWN_MANAGER', 'EXCISE_OFFICER', 'AUDITOR'];
    if (!validRoles.includes(role)) return res.status(400).json({ success: false, error: `Invalid role. Valid: ${validRoles.join(', ')}` });
    const assignment = await prisma.companyUser.upsert({
      where: { userId_companyId: { userId, companyId: req.params.companyId } },
      create: { userId, companyId: req.params.companyId, role, branchId: branchId || null, permissions: JSON.stringify(permissions || {}), isActive: true },
      update: { role, branchId: branchId || null, permissions: JSON.stringify(permissions || {}), isActive: true }
    });
    // Audit log
    await prisma.erpAuditLog.create({ data: { companyId: req.params.companyId, userId: req.user?.id || 'system', action: 'USER_ASSIGNED', entityType: 'CompanyUser', entityId: userId, newData: JSON.stringify({ role }), ipAddress: req.ip } }).catch(() => {});
    res.json({ success: true, assignment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/v1/company-master/:companyId/users/:userId  — revoke access
router.delete('/:companyId/users/:userId', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    await prisma.companyUser.updateMany({
      where: { userId: req.params.userId, companyId: req.params.companyId },
      data: { isActive: false }
    });
    await prisma.erpAuditLog.create({ data: { companyId: req.params.companyId, userId: req.user?.id || 'system', action: 'USER_REVOKED', entityType: 'CompanyUser', entityId: req.params.userId, ipAddress: req.ip } }).catch(() => {});
    res.json({ success: true, message: 'User access revoked.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── Audit Log ─────────────────────────────────────────────────

// GET /api/v1/company-master/:companyId/audit-log
router.get('/:companyId/audit-log', requireAuth, injectCompanyContext, async (req, res) => {
  try {
    const logs = await prisma.erpAuditLog.findMany({
      where: { companyId: req.params.companyId },
      orderBy: { createdAt: 'desc' },
      take: 200
    });
    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

'use strict';
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();

/**
 * Injects req.companyContext = { companyId, userId, role }
 * Validates the user is authorised for the requested company.
 *
 * Priority order for companyId:
 *   1. req.params.companyId
 *   2. req.body.companyId
 *   3. req.query.companyId
 *   4. req.headers['x-company-id']
 *   5. req.user.selectedCompanyId (from JWT)
 *
 * Access rules (matching existing BusySync auth approach):
 *   - ADMIN / SUPERADMIN can access ANY company (they manage the server)
 *   - All other roles: must have a CompanyUser record for that companyId
 *   - If no companyId found anywhere, pass through (route will handle it)
 */
async function injectCompanyContext(req, res, next) {
  try {
    const companyId =
      req.params.companyId ||
      (req.body && req.body.companyId) ||
      req.query.companyId ||
      req.headers['x-company-id'] ||
      (req.user && req.user.selectedCompanyId) ||
      null;

    if (!companyId) {
      req.companyContext = null;
      return next();
    }

    const userId = req.user ? req.user.id || req.user.userId : null;
    const userRole = req.user ? req.user.role : null;

    // ADMIN / SUPERADMIN bypass: they own the server
    if (userRole === 'ADMIN' || userRole === 'SUPERADMIN') {
      req.companyContext = { companyId, userId, role: userRole, isAdmin: true };
      return next();
    }

    // For local/LAN requests without a real user record, pass through
    if (!userId) {
      req.companyContext = { companyId, userId: null, role: userRole, isAdmin: false };
      return next();
    }

    // Check CompanyUser assignment
    const assignment = await prisma.companyUser.findUnique({
      where: { userId_companyId: { userId, companyId } }
    }).catch(() => null);

    if (!assignment || !assignment.isActive) {
      return res.status(403).json({
        success: false,
        error: 'CompanyAccessDenied',
        message: 'You do not have access to this company.'
      });
    }

    req.companyContext = {
      companyId,
      userId,
      role: assignment.role,
      permissions: (() => { try { return JSON.parse(assignment.permissions || '{}'); } catch { return {}; } })(),
      isAdmin: false
    };

    return next();
  } catch (err) {
    console.error('[CompanyContext]', err.message);
    return next(); // non-fatal: let route handle missing context
  }
}

/**
 * Hard guard: returns 403 if req.companyContext is missing or access denied.
 * Use AFTER injectCompanyContext.
 */
function requireCompanyAccess(req, res, next) {
  if (!req.companyContext) {
    return res.status(403).json({
      success: false,
      error: 'CompanyContextMissing',
      message: 'Company context is required for this action.'
    });
  }
  return next();
}

/**
 * Require COMPANY_ADMIN or higher (ADMIN/SUPERADMIN)
 */
function requireCompanyAdmin(req, res, next) {
  const ctx = req.companyContext;
  if (!ctx) return res.status(403).json({ success: false, error: 'Forbidden', message: 'Company context required.' });
  const adminRoles = ['ADMIN', 'SUPERADMIN', 'ORG_OWNER', 'GROUP_ADMIN', 'COMPANY_ADMIN'];
  if (!adminRoles.includes(ctx.role)) {
    return res.status(403).json({ success: false, error: 'Forbidden', message: 'Company administrator access required.' });
  }
  return next();
}

/**
 * Require ORG_OWNER or GROUP_ADMIN for group-level reports
 */
function requireGroupAccess(req, res, next) {
  const userRole = req.user ? req.user.role : null;
  const ctxRole = req.companyContext ? req.companyContext.role : null;
  const groupRoles = ['ADMIN', 'SUPERADMIN', 'ORG_OWNER', 'GROUP_ADMIN'];
  if (!groupRoles.includes(userRole) && !groupRoles.includes(ctxRole)) {
    return res.status(403).json({ success: false, error: 'Forbidden', message: 'Group-level access required.' });
  }
  return next();
}

module.exports = { injectCompanyContext, requireCompanyAccess, requireCompanyAdmin, requireGroupAccess };

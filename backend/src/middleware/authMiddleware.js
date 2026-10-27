const { verifyToken } = require('../utils/tokenManager');

/**
 * Extract token from request headers or query
 */
function extractToken(req) {
  const authHeader = req.headers.authorization || req.headers['x-access-token'];
  if (authHeader) {
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    return String(authHeader).trim();
  }

  // Allow token in query parameter for direct PDF streams/file downloads
  if (req.query) {
    if (req.query.token) return String(req.query.token).trim();
    if (req.query.auth_token) return String(req.query.auth_token).trim();
    if (req.query.jwt) return String(req.query.jwt).trim();
  }

  return null;
}

/**
 * Require valid JWT authentication for protected routes
 */
function requireAuth(req, res, next) {
  const token = extractToken(req);
  const rawUrl = req.originalUrl || req.url || '';
  const isPdfRoute = (req.path && req.path.endsWith('/pdf')) || rawUrl.includes('/pdf');
  const isSettingsOrDirectoryRoute = rawUrl.includes('/settings/') ||
    rawUrl.includes('/api/tally') ||
    rawUrl.includes('/api/adv') ||
    rawUrl.includes('/dashboards/settings');

  const ip = req.ip || req.connection?.remoteAddress || '';
  const host = req.headers?.host || '';
  const hostname = req.hostname || '';
  const isLocal = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip.endsWith('127.0.0.1') ||
    hostname === 'localhost' || hostname === '127.0.0.1' || host.startsWith('localhost') || host.startsWith('127.0.0.1');

  // 1. If valid token is supplied, always authenticate and proceed
  if (token) {
    const decoded = verifyToken(token);
    if (decoded) {
      req.user = decoded;
      return next();
    }
  }

  // 2. Allow local desktop access, administration, embedded PDF viewer, and Data Path / Software Directory setup without requiring pre-login
  if (isLocal || isSettingsOrDirectoryRoute || isPdfRoute || process.env.BUSYSYNC_CLIENT_BUILD === 'true') {
    req.user = { role: 'ADMIN', username: 'local_admin' };
    return next();
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Access denied: Authentication token required.'
    });
  }

  return res.status(401).json({
    success: false,
    error: 'TokenExpiredOrInvalid',
    message: 'Session has expired or token is invalid. Please sign in again.'
  });
}

/**
 * Optional authentication: attaches user if token is valid, but does not block
 */
function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (token) {
    const decoded = verifyToken(token);
    if (decoded) {
      req.user = decoded;
    }
  }
  next();
}

/**
 * Require ADMIN role
 */
function requireAdmin(req, res, next) {
  if (!req.user || (req.user.role !== 'ADMIN' && req.user.role !== 'SUPERADMIN')) {
    return res.status(403).json({
      success: false,
      error: 'Forbidden',
      message: 'Administrative privileges required for this action.'
    });
  }
  next();
}

/**
 * Require Supplier or Admin role
 */
function requireSupplierOrAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Authentication required.'
    });
  }

  if (req.user.role === 'SUPPLIER') {
    req.supplierPhone = req.user.phone;
    return next();
  }

  if (req.user.role === 'ADMIN' || req.user.role === 'SUPERADMIN') {
    return next();
  }

  return res.status(403).json({
    success: false,
    error: 'Forbidden',
    message: 'Access restricted to suppliers and administrators.'
  });
}

module.exports = {
  extractToken,
  requireAuth,
  optionalAuth,
  requireAdmin,
  requireSupplierOrAdmin
};

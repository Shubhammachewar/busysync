const { verifyToken } = require('../utils/tokenManager');

// Rate limiting in-memory storage
const ipHitBuckets = new Map();
const loginAttemptBuckets = new Map();
const otpAttemptBuckets = new Map();

// Periodic cleanup of stale rate-limit buckets every 10 minutes
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  const cleanup = (map, windowMs) => {
    for (const [key, record] of map.entries()) {
      if (now - record.resetTime > windowMs) {
        map.delete(key);
      }
    }
  };
  cleanup(ipHitBuckets, 60 * 1000);
  cleanup(loginAttemptBuckets, 15 * 60 * 1000);
  cleanup(otpAttemptBuckets, 15 * 60 * 1000);
}, 10 * 60 * 1000);

if (cleanupTimer.unref) {
  cleanupTimer.unref();
}

/**
 * Get client IP address accurately behind tunnels and proxies
 */
function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  if (cfIp) return String(cfIp).trim();

  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const list = String(forwarded).split(',');
    return list[0].trim();
  }

  return req.ip || req.socket.remoteAddress || 'unknown';
}

/**
 * Check if request originated from public tunnel or external internet
 */
function isTunnelOrExternalRequest(req) {
  const host = (req.headers.host || '').toLowerCase();
  if (
    host.includes('trycloudflare.com') ||
    host.includes('.loca.lt') ||
    req.headers['cf-ray'] ||
    req.headers['cf-connecting-ip']
  ) {
    return true;
  }

  // Check client IP if available
  const ip = getClientIp(req);
  if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'localhost') {
    return false;
  }

  // Check private LAN IPs (192.168.x.x, 10.x.x.x, 172.16-31.x.x)
  if (
    ip.startsWith('192.168.') ||
    ip.startsWith('10.') ||
    ip.startsWith('172.16.') ||
    ip.startsWith('172.17.') ||
    ip.startsWith('172.18.') ||
    ip.startsWith('172.19.') ||
    ip.startsWith('172.2') ||
    ip.startsWith('172.3')
  ) {
    return false;
  }

  // Any other IP is considered external
  return true;
}

/**
 * Apply Sliding Window Rate Limiter
 */
function checkRateLimit(bucketMap, key, maxHits, windowMs) {
  const now = Date.now();
  let record = bucketMap.get(key);

  if (!record || now > record.resetTime) {
    record = { count: 1, resetTime: now + windowMs };
    bucketMap.set(key, record);
    return { allowed: true, remaining: maxHits - 1 };
  }

  record.count += 1;
  if (record.count > maxHits) {
    const retryAfter = Math.ceil((record.resetTime - now) / 1000);
    return { allowed: false, retryAfter };
  }

  return { allowed: true, remaining: maxHits - record.count };
}

/**
 * Public Tunnel Guard & Rate Limiter Middleware
 */
function tunnelGuard(req, res, next) {
  const clientIp = getClientIp(req);
  const isExternal = isTunnelOrExternalRequest(req);
  const path = req.path || '';

  // 1. General Rate Limiting for all external/tunnel requests
  if (isExternal) {
    const generalLimit = checkRateLimit(ipHitBuckets, clientIp, 180, 60 * 1000); // 180 req/min
    if (!generalLimit.allowed) {
      return res.status(429).json({
        success: false,
        error: 'TooManyRequests',
        message: 'Rate limit exceeded. Please wait a moment before trying again.',
        retryAfter: generalLimit.retryAfter
      });
    }
  }

  // 2. Strict Rate Limiting for Sensitive Auth Endpoints
  if (path.includes('/api/auth/login')) {
    const loginLimit = checkRateLimit(loginAttemptBuckets, clientIp, 15, 15 * 60 * 1000); // 15 attempts / 15 min
    if (!loginLimit.allowed) {
      return res.status(429).json({
        success: false,
        error: 'TooManyAttempts',
        message: 'Too many login attempts. For security, please wait 15 minutes before retrying.',
        retryAfter: loginLimit.retryAfter
      });
    }
  }

  if (path.includes('/api/auth/supplier/send-otp') || path.includes('/api/auth/demo/send-otp')) {
    const otpLimit = checkRateLimit(otpAttemptBuckets, clientIp, 5, 10 * 60 * 1000); // 5 OTPs / 10 min
    if (!otpLimit.allowed) {
      return res.status(429).json({
        success: false,
        error: 'OtpRateLimitExceeded',
        message: 'Maximum OTP requests reached. Please wait 10 minutes before requesting a new OTP.',
        retryAfter: otpLimit.retryAfter
      });
    }
  }

  // 2b. Block installer distribution binaries over public tunnels
  if (isExternal && (path.startsWith('/dist_installer') || path.endsWith('.exe') || path.endsWith('.msi'))) {
    return res.status(403).json({
      success: false,
      error: 'InstallerDownloadsRestricted',
      message: 'Access to software setup executables is restricted to local installation management.'
    });
  }

  // 3. Endpoint Access Policy for External / Tunnel Traffic
  if (isExternal && path.startsWith('/api/')) {
    const host = (req.headers.host || '').toLowerCase();
    const isPassbookHost = host.startsWith('passbook.');

    // If accessing via passbook domain, strictly block non-public ERP administrative endpoints
    if (isPassbookHost && !path.startsWith('/api/passbook') && !path.startsWith('/api/supplier') && !path.startsWith('/api/store') && path !== '/health') {
      return res.status(403).json({
        success: false,
        error: 'PassbookDomainRestricted',
        message: 'This domain (passbook.busysync.in) is dedicated for customer passbooks only. For administrative ERP access, please use app.busysync.in.'
      });
    }

    // Whitelisted Public API endpoints on tunnel:
    const isPublicEndpoint =
      path.startsWith('/api/passbook') ||
      path.startsWith('/api/store') ||
      path.startsWith('/api/auth/login') ||
      path.startsWith('/api/auth/companies') ||
      path.startsWith('/api/auth/me') ||
      path.startsWith('/api/auth/supplier') ||
      path.startsWith('/api/supplier') ||
      path === '/health';

    if (!isPublicEndpoint) {
      // Any other ERP route coming through tunnel REQUIRES valid administrative JWT authentication
      const authHeader = req.headers?.authorization || req.headers?.['x-access-token'];
      const token = authHeader ? (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader) : (req.query?.token || null);
      const decoded = token ? verifyToken(token) : null;

      if (!decoded || decoded.role === 'DEMO' || decoded.isDemo || decoded.username === 'demo') {
        return res.status(401).json({
          success: false,
          error: 'ExternalAccessUnauthorized',
          message: 'Access to administrative ERP endpoints requires active administrative authentication.'
        });
      }
    }
  }

  next();
}

module.exports = {
  tunnelGuard,
  getClientIp,
  isTunnelOrExternalRequest,
  checkRateLimit
};

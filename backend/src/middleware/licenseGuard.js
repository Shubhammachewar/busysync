const licenseService = require('../services/licenseService');

// Map URL prefixes to toggleable feature IDs
const ROUTE_FEATURE_MAP = [
  { prefix: '/api/cfo', feature: 'ai_cfo' },
  { prefix: '/api/discount-planner', feature: 'discount_planner' },
  { prefix: '/api/loyalty', feature: 'loyalty' },
  { prefix: '/api/crop-scheduler', feature: 'crop_scheduler' },
  { prefix: '/api/supplier', feature: 'supplier_portal' },
  { prefix: '/api/retention', feature: 'customer_retention' },
  { prefix: '/api/sathi', feature: 'sathi_integration' }
];

function licenseGuard(req, res, next) {
  const url = req.originalUrl || req.url || '';

  // 0. Bypass in automated test environment or explicit bypass
  if (process.env.NODE_ENV === 'test' || process.env.BYPASS_LICENSE === 'true') {
    return next();
  }

  // 1. Bypass whitelist (always accessible regardless of lock)
  if (
    url.startsWith('/api/license') ||
    url.startsWith('/health') ||
    url.startsWith('/api/system') ||
    url.startsWith('/api/auth') ||
    url.startsWith('/dist_installer') ||
    url.startsWith('/uploads') ||
    url.startsWith('/api/dashboards/settings/ship') ||
    url.startsWith('/api/dashboards/settings/license')
  ) {
    return next();
  }

  // 2. Query system license status
  const licenseInfo = licenseService.getActiveLicense();

  // 3. System Lock Check
  if (!licenseInfo.isLicensed) {
    if (licenseInfo.status === 'CLOCK_ROLLBACK_DETECTED' || licenseInfo.clockTamper) {
      return res.status(403).json({
        error: 'TIME_TAMPER_DETECTED',
        reason: 'CLOCK_ROLLBACK_DETECTED',
        hwid: licenseInfo.hwid,
        message: licenseInfo.message || 'System clock rollback detected! Your computer clock was moved backward to bypass license expiration.',
        details: licenseInfo.details || null
      });
    }

    if (licenseInfo.status === 'LICENSE_REVOKED' || licenseInfo.revoked) {
      return res.status(403).json({
        error: 'LICENSE_REVOKED',
        reason: 'REVOKED',
        hwid: licenseInfo.hwid,
        message: licenseInfo.message || 'This software license has been REVOKED or SUSPENDED. Please contact your vendor for reactivation.',
        details: licenseInfo.details || null
      });
    }

    return res.status(403).json({
      error: 'SYSTEM_LOCKED',
      reason: licenseInfo.status, // 'UNLICENSED' | 'EXPIRED' | 'HWID_MISMATCH'
      hwid: licenseInfo.hwid,
      message: licenseInfo.message || 'BusySync system is locked to hardware. Machine activation required.',
      details: licenseInfo.details || null
    });
  }

  // 4. Feature Toggle Check for licensed system
  const disabledFeatures = licenseInfo.disabledFeatures || [];
  if (disabledFeatures.length > 0) {
    for (const mapping of ROUTE_FEATURE_MAP) {
      if (url.startsWith(mapping.prefix) && disabledFeatures.includes(mapping.feature)) {
        return res.status(403).json({
          error: 'FEATURE_DISABLED',
          feature: mapping.feature,
          message: `The '${mapping.feature}' module is disabled under your license profile.`
        });
      }
    }
  }

  // 5. LAN Multi-User Seat Check
  const maxUsers = Number(licenseInfo.maxUsers) || 5;
  const seatCheck = licenseService.registerOrHeartbeatSeat(req, maxUsers);
  if (!seatCheck.allowed) {
    return res.status(403).json({
      error: 'SEAT_LIMIT_EXCEEDED',
      reason: 'SEAT_LIMIT_EXCEEDED',
      message: seatCheck.message,
      currentSeats: seatCheck.currentSeats,
      maxSeats: seatCheck.maxSeats,
      clientIp: seatCheck.clientIp
    });
  }

  // Attach license info and seat info to req for downstream usage
  req.license = licenseInfo;
  req.seat = seatCheck.seat;
  next();
}

module.exports = { licenseGuard };

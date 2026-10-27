const crypto = require('crypto');

const JWT_SECRET = process.env.JWT_SECRET || 'busysync_production_secret_key_2026_@gricultural';
const JWT_EXPIRES_IN_SECONDS = 7 * 24 * 60 * 60; // 7 days default
const SUPPLIER_EXPIRES_IN_SECONDS = 24 * 60 * 60; // 24 hours for supplier portal

/**
 * Base64URL Encoding & Decoding Helpers
 */
function base64UrlEncode(str) {
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return Buffer.from(base64, 'base64').toString('utf8');
}

/**
 * Generate HMAC SHA256 Signature
 */
function signSignature(data, secret = JWT_SECRET) {
  return crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

/**
 * Sign JWT Token
 * @param {Object} payload 
 * @param {number} expiresInSeconds 
 * @returns {string} token
 */
function signToken(payload, expiresInSeconds = JWT_EXPIRES_IN_SECONDS) {
  const header = {
    alg: 'HS256',
    typ: 'JWT'
  };

  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iat: now,
    exp: now + expiresInSeconds
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = signSignature(`${encodedHeader}.${encodedPayload}`);

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

/**
 * Verify and decode JWT Token
 * @param {string} token 
 * @returns {Object|null} decoded payload or null if invalid/expired
 */
function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, signature] = parts;

  // Verify signature using timingSafeEqual
  const expectedSignature = signSignature(`${encodedHeader}.${encodedPayload}`);
  const sigBuffer = Buffer.from(signature);
  const expectedSigBuffer = Buffer.from(expectedSignature);

  if (sigBuffer.length !== expectedSigBuffer.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(sigBuffer, expectedSigBuffer)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    const now = Math.floor(Date.now() / 1000);

    // Check expiration
    if (payload.exp && payload.exp < now) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

/**
 * Modern Salted Password Hashing using scrypt
 * Format: scrypt:<salt>:<derivedKeyHex>
 */
function hashPasswordSecure(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `scrypt:${salt}:${derivedKey.toString('hex')}`;
}

/**
 * Legacy HMAC password hash (for backwards compatibility)
 */
function hashPasswordLegacy(password, salt = 'busysync_salt_2026') {
  return crypto.createHmac('sha256', salt).update(password).digest('hex');
}

/**
 * Verify password against stored hash (supports both modern scrypt and legacy HMAC-SHA256)
 * @returns {{ valid: boolean, needsRehash: boolean }}
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || !password) return { valid: false, needsRehash: false };

  // Plain default password fallback for setup
  if (storedHash === 'admin123' && password === 'admin123') {
    return { valid: true, needsRehash: true };
  }

  // Modern scrypt format: scrypt:<salt>:<key>
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length === 3) {
      const salt = parts[1];
      const key = parts[2];
      const derivedKey = crypto.scryptSync(password, salt, 64);
      const isMatch = crypto.timingSafeEqual(Buffer.from(derivedKey.toString('hex')), Buffer.from(key));
      return { valid: isMatch, needsRehash: false };
    }
  }

  // Legacy SHA256 match
  const legacyHash = hashPasswordLegacy(password);
  if (legacyHash === storedHash) {
    return { valid: true, needsRehash: true }; // Flag to auto-upgrade to scrypt
  }

  return { valid: false, needsRehash: false };
}

module.exports = {
  signToken,
  verifyToken,
  hashPasswordSecure,
  hashPasswordLegacy,
  verifyPassword,
  JWT_EXPIRES_IN_SECONDS,
  SUPPLIER_EXPIRES_IN_SECONDS
};

const crypto = require('crypto');
const { getJwtSecret, getLegacyPasswordSalt } = require('../config/appConfig');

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
function signSignature(data, secret = getJwtSecret()) {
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
function hashPasswordLegacy(password, salt = getLegacyPasswordSalt()) {
  return crypto.createHmac('sha256', salt).update(password).digest('hex');
}

/**
 * Verify password against stored hash (supports both modern scrypt and legacy HMAC-SHA256)
 * @returns {{ valid: boolean, needsRehash: boolean }}
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || !password) return { valid: false, needsRehash: false };

  try {
    const rawPass = typeof password === 'string' ? password : String(password);
    const rawHash = typeof storedHash === 'string' ? storedHash.trim() : String(storedHash);

    // Modern scrypt format: scrypt:<salt>:<key>
    if (rawHash.startsWith('scrypt:')) {
      const parts = rawHash.split(':');
      if (parts.length === 3) {
        const salt = parts[1];
        const key = parts[2];
        const derivedKey = crypto.scryptSync(rawPass, salt, 64);
        const derivedBuf = Buffer.from(derivedKey.toString('hex'));
        const keyBuf = Buffer.from(key);

        // Crucial: timingSafeEqual throws uncaught RangeError if buffer lengths differ
        if (derivedBuf.length !== keyBuf.length) {
          return { valid: false, needsRehash: false };
        }

        const isMatch = crypto.timingSafeEqual(derivedBuf, keyBuf);
        return { valid: isMatch, needsRehash: false };
      }
    }

    // Legacy SHA256 match
    const legacyHash = hashPasswordLegacy(rawPass);
    if (legacyHash === rawHash) {
      return { valid: true, needsRehash: true }; // Flag to auto-upgrade to scrypt
    }

    return { valid: false, needsRehash: false };
  } catch (err) {
    console.error('[AUTH] Safe password verification error:', err.message);
    return { valid: false, needsRehash: false };
  }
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

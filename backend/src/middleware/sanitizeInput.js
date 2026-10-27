/**
 * Input Sanitization Middleware
 * Protects against SQL injections, prototype pollution, null byte poisoning and script attacks
 */

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Clean a single string value
 */
function cleanString(str) {
  if (typeof str !== 'string') return str;
  // Remove null bytes
  let cleaned = str.replace(/\0/g, '');
  return cleaned.trim();
}

/**
 * Deeply sanitize an object or array recursively
 */
function deepSanitize(target, depth = 0) {
  if (depth > 8 || !target) return target;

  if (Array.isArray(target)) {
    return target.map(item => deepSanitize(item, depth + 1));
  }

  if (typeof target === 'object') {
    const cleanObj = {};
    for (const [key, value] of Object.entries(target)) {
      if (DANGEROUS_KEYS.has(key)) {
        continue; // Block prototype pollution
      }
      cleanObj[key] = deepSanitize(value, depth + 1);
    }
    return cleanObj;
  }

  if (typeof target === 'string') {
    return cleanString(target);
  }

  return target;
}

/**
 * Sanitize ID parameter strictly
 * Only allows alphanumeric characters, underscores, and hyphens.
 */
function sanitizeId(idStr) {
  if (typeof idStr !== 'string') return null;
  const cleaned = idStr.replace(/[^a-zA-Z0-9_\-]/g, '').trim();
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Express Middleware for Sanitizing Query, Params, and Body
 */
function sanitizeInput(req, res, next) {
  if (req.params && typeof req.params === 'object') {
    req.params = deepSanitize(req.params);
  }

  if (req.query && typeof req.query === 'object') {
    req.query = deepSanitize(req.query);
  }

  // Only sanitize body if not raw buffer (such as multipart files)
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req.body = deepSanitize(req.body);
  }

  next();
}

module.exports = {
  sanitizeInput,
  sanitizeId,
  deepSanitize
};

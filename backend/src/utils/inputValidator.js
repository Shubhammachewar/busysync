'use strict';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const AADHAAR_REGEX = /^\d{12}$/;
const HSN_REGEX = /^\d{4}(\d{2})?(\d{2})?$/;
const SAFE_CODE_REGEX = /^[a-zA-Z0-9_-]+$/;
const INDIAN_MOBILE_10_REGEX = /^[6-9]\d{9}$/;

/**
 * Strips ASCII control characters, trims, and caps string length.
 */
function sanitizeText(raw, maxLen = 250) {
  if (raw === null || raw === undefined) return '';
  const cleaned = String(raw).replace(/[\x00-\x1F\x7F]/g, '').trim();
  return maxLen > 0 && cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

/**
 * Validates and normalizes an Indian mobile number.
 * Accepts 10-digit (6-9 start) or 12-digit (91 + 10-digit). Rejects repeating dummy numbers.
 */
function normalizeIndianMobile(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  let digits10 = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    digits10 = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits10 = digits.slice(1);
  }

  if (!INDIAN_MOBILE_10_REGEX.test(digits10)) {
    return { valid: false, normalized: null, digits10: null, error: 'Enter a valid 10-digit Indian mobile number starting with 6-9.' };
  }
  if (/^(\d)\1{9}$/.test(digits10)) {
    return { valid: false, normalized: null, digits10: null, error: 'Invalid repeating dummy mobile number.' };
  }
  return { valid: true, normalized: `91${digits10}`, digits10, error: null };
}

function validateGstin(raw, { required = false } = {}) {
  const val = sanitizeText(raw, 20).toUpperCase();
  if (!val) return required ? { valid: false, value: '', error: 'GSTIN is required.' } : { valid: true, value: '', error: null };
  if (!GSTIN_REGEX.test(val)) return { valid: false, value: val, error: 'Invalid 15-character GSTIN format.' };
  return { valid: true, value: val, error: null };
}

function validatePan(raw, { required = false } = {}) {
  const val = sanitizeText(raw, 15).toUpperCase();
  if (!val) return required ? { valid: false, value: '', error: 'PAN is required.' } : { valid: true, value: '', error: null };
  if (!PAN_REGEX.test(val)) return { valid: false, value: val, error: 'Invalid 10-character PAN format.' };
  return { valid: true, value: val, error: null };
}

function validateAadhaar(raw, { required = false } = {}) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return required ? { valid: false, value: '', error: 'Aadhaar is required.' } : { valid: true, value: '', error: null };
  if (!AADHAAR_REGEX.test(digits) || /^(\d)\1{11}$/.test(digits)) {
    return { valid: false, value: digits, error: 'Invalid 12-digit Aadhaar number.' };
  }
  return { valid: true, value: digits, error: null };
}

function validateHsn(raw, { required = false } = {}) {
  const val = sanitizeText(raw, 12);
  if (!val) return required ? { valid: false, value: '', error: 'HSN/SAC code is required.' } : { valid: true, value: '', error: null };
  if (!HSN_REGEX.test(val)) return { valid: false, value: val, error: 'HSN/SAC must be 4, 6, or 8 digits.' };
  return { valid: true, value: val, error: null };
}

function validateFiniteAmount(raw, { min = 0, max = 1e11, allowNegative = false } = {}) {
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return { valid: false, value: 0, error: 'Amount must be a finite number.' };
  }
  if (!allowNegative && num < min) {
    return { valid: false, value: num, error: `Amount must be at least ${min}.` };
  }
  if (num > max) {
    return { valid: false, value: num, error: `Amount exceeds maximum limit (${max}).` };
  }
  return { valid: true, value: Math.round((num + Number.EPSILON) * 100) / 100, error: null };
}

function validatePositiveQty(raw, { min = 0.0001, max = 1e9 } = {}) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) {
    return { valid: false, value: 0, error: `Quantity must be between ${min} and ${max}.` };
  }
  return { valid: true, value: num, error: null };
}

function validateDateRange(startStr, endStr) {
  if (!startStr && !endStr) return { valid: true, start: null, end: null, error: null };
  const start = startStr ? new Date(startStr) : null;
  const end = endStr ? new Date(endStr) : null;
  if (start && Number.isNaN(start.getTime())) return { valid: false, start: null, end: null, error: 'Invalid startDate.' };
  if (end && Number.isNaN(end.getTime())) return { valid: false, start: null, end: null, error: 'Invalid endDate.' };
  if (start && end && start > end) return { valid: false, start, end, error: 'startDate cannot be after endDate.' };
  return { valid: true, start, end, error: null };
}

function sanitizeCode(raw, maxLen = 64) {
  const val = sanitizeText(raw, maxLen);
  if (!val || !SAFE_CODE_REGEX.test(val)) {
    return { valid: false, value: '', error: 'Identifier may only contain letters, digits, underscores, or hyphens.' };
  }
  return { valid: true, value: val, error: null };
}

module.exports = {
  sanitizeText,
  normalizeIndianMobile,
  validateGstin,
  validatePan,
  validateAadhaar,
  validateHsn,
  validateFiniteAmount,
  validatePositiveQty,
  validateDateRange,
  sanitizeCode
};

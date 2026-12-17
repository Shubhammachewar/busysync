const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const AADHAAR_REGEX = /^\d{12}$/;
const HSN_REGEX = /^\d{4}(\d{2})?(\d{2})?$/;
const INDIAN_MOBILE_10_REGEX = /^[6-9]\d{9}$/;

export function sanitizeText(raw, maxLen = 250) {
  if (raw === null || raw === undefined) return '';
  const cleaned = String(raw).replace(/[\x00-\x1F\x7F]/g, '').trim();
  return maxLen > 0 && cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

export function validateIndianMobile(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  let digits10 = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    digits10 = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits10 = digits.slice(1);
  }

  if (!INDIAN_MOBILE_10_REGEX.test(digits10)) {
    return { valid: false, digits10: null, normalized: null, error: 'Enter a valid 10-digit mobile number starting with 6-9.' };
  }
  if (/^(\d)\1{9}$/.test(digits10)) {
    return { valid: false, digits10: null, normalized: null, error: 'Invalid repeating dummy mobile number.' };
  }
  return { valid: true, digits10, normalized: `91${digits10}`, error: null };
}

export function validateGstin(raw, { required = false } = {}) {
  const val = sanitizeText(raw, 20).toUpperCase();
  if (!val) return required ? { valid: false, value: '', error: 'GSTIN is required.' } : { valid: true, value: '', error: null };
  if (!GSTIN_REGEX.test(val)) return { valid: false, value: val, error: 'Invalid 15-character GSTIN format.' };
  return { valid: true, value: val, error: null };
}

export function validatePan(raw, { required = false } = {}) {
  const val = sanitizeText(raw, 15).toUpperCase();
  if (!val) return required ? { valid: false, value: '', error: 'PAN is required.' } : { valid: true, value: '', error: null };
  if (!PAN_REGEX.test(val)) return { valid: false, value: val, error: 'Invalid 10-character PAN format.' };
  return { valid: true, value: val, error: null };
}

export function validateAadhaar(raw, { required = false } = {}) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return required ? { valid: false, value: '', error: 'Aadhaar is required.' } : { valid: true, value: '', error: null };
  if (!AADHAAR_REGEX.test(digits) || /^(\d)\1{11}$/.test(digits)) {
    return { valid: false, value: digits, error: 'Invalid 12-digit Aadhaar number.' };
  }
  return { valid: true, value: digits, error: null };
}

export function validateHsn(raw, { required = false } = {}) {
  const val = sanitizeText(raw, 12);
  if (!val) return required ? { valid: false, value: '', error: 'HSN/SAC code is required.' } : { valid: true, value: '', error: null };
  if (!HSN_REGEX.test(val)) return { valid: false, value: val, error: 'HSN/SAC must be 4, 6, or 8 digits.' };
  return { valid: true, value: val, error: null };
}

export function validateAmount(raw, { min = 0, max = 1e11 } = {}) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) {
    return { valid: false, value: 0, error: `Amount must be between ${min} and ${max}.` };
  }
  return { valid: true, value: Math.round((num + Number.EPSILON) * 100) / 100, error: null };
}

export function validateDateRange(startStr, endStr) {
  if (!startStr && !endStr) return { valid: true, error: null };
  const start = startStr ? new Date(startStr) : null;
  const end = endStr ? new Date(endStr) : null;
  if (start && Number.isNaN(start.getTime())) return { valid: false, error: 'Invalid start date.' };
  if (end && Number.isNaN(end.getTime())) return { valid: false, error: 'Invalid end date.' };
  if (start && end && start > end) return { valid: false, error: 'Start date cannot be after end date.' };
  return { valid: true, error: null };
}

'use strict';

const {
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
} = require('../../src/utils/inputValidator');

describe('Input Validator Suite', () => {
  test('normalizeIndianMobile accepts valid numbers and rejects invalid/dummy ones', () => {
    expect(normalizeIndianMobile('9876543210')).toEqual({
      valid: true,
      normalized: '919876543210',
      digits10: '9876543210',
      error: null
    });
    expect(normalizeIndianMobile('+91 98765-43210').normalized).toBe('919876543210');
    expect(normalizeIndianMobile('09876543210').normalized).toBe('919876543210');
    expect(normalizeIndianMobile('9999999999').valid).toBe(false);
    expect(normalizeIndianMobile('1234567890').valid).toBe(false);
    expect(normalizeIndianMobile('98765').valid).toBe(false);
  });

  test('validateGstin, validatePan, validateAadhaar, validateHsn enforce statutory formats', () => {
    expect(validateGstin('27abcde1234f1z5')).toEqual({ valid: true, value: '27ABCDE1234F1Z5', error: null });
    expect(validateGstin('BADGSTIN').valid).toBe(false);
    expect(validateGstin('', { required: false }).valid).toBe(true);

    expect(validatePan('abcde1234f')).toEqual({ valid: true, value: 'ABCDE1234F', error: null });
    expect(validatePan('12345').valid).toBe(false);

    expect(validateAadhaar('1234 5678 9012')).toEqual({ valid: true, value: '123456789012', error: null });
    expect(validateAadhaar('111111111111').valid).toBe(false);

    expect(validateHsn('310210').valid).toBe(true);
    expect(validateHsn('310').valid).toBe(false);
  });

  test('validateFiniteAmount and validatePositiveQty reject NaN/Infinity/out-of-bounds', () => {
    expect(validateFiniteAmount('123.456')).toEqual({ valid: true, value: 123.46, error: null });
    expect(validateFiniteAmount(-10).valid).toBe(false);
    expect(validateFiniteAmount(NaN).valid).toBe(false);
    expect(validatePositiveQty(0).valid).toBe(false);
    expect(validatePositiveQty(2.5).valid).toBe(true);
  });

  test('validateDateRange, sanitizeCode, and sanitizeText protect inputs', () => {
    expect(validateDateRange('2026-04-01', '2026-04-30').valid).toBe(true);
    expect(validateDateRange('2026-05-01', '2026-04-30').valid).toBe(false);
    expect(sanitizeCode('COMP0001').valid).toBe(true);
    expect(sanitizeCode('../etc/passwd').valid).toBe(false);
    expect(sanitizeText('  Hello\x00World  ', 5)).toBe('Hello');
  });
});

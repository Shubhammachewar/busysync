'use strict';

/**
 * Precision Math & Financial Rounding Engine for BusySync
 * Eliminates JavaScript binary floating point anomalies (0.1 + 0.2 = 0.30000000000000004)
 * Ensures 100% compliance with Indian Accounting Standards and BIS Jewellery Hallmarking.
 */

/**
 * Robust mathematical round to `decimals` decimal places (Half-Up).
 * Uses exponential notation to prevent floating-point representation bugs like 1.005.toFixed(2) -> 1.00.
 *
 * @param {number|string} val
 * @param {number} decimals
 * @returns {number}
 */
function roundTo(val, decimals = 2) {
  const num = Number(val);
  if (isNaN(num) || !isFinite(num)) return 0;
  return Number(Math.round(Number(num + 'e' + decimals)) + 'e-' + decimals);
}

/**
 * Formats/rounds currency amounts strictly to 2 decimal places.
 * @param {number|string} val
 * @returns {number}
 */
function roundCurrency(val) {
  return roundTo(val, 2);
}

/**
 * Formats/rounds physical item weights (Gold, Silver, Grain) to 3 decimal places (milligrams).
 * @param {number|string} val
 * @param {number} decimals Defaults to 3
 * @returns {number}
 */
function roundWeight(val, decimals = 3) {
  return roundTo(val, decimals);
}

/**
 * Safely sums an array or list of numbers avoiding floating-point precision drift.
 * @param {...(number|string)} numbers
 * @returns {number}
 */
function safeAdd(...numbers) {
  const sum = numbers.reduce((acc, curr) => {
    const val = Number(curr) || 0;
    return (acc * 10000 + val * 10000) / 10000;
  }, 0);
  return roundTo(sum, 4);
}

/**
 * Safely subtracts `b` from `a`.
 * @param {number|string} a
 * @param {number|string} b
 * @returns {number}
 */
function safeSub(a, b) {
  const numA = Number(a) || 0;
  const numB = Number(b) || 0;
  return roundTo((numA * 10000 - numB * 10000) / 10000, 4);
}

/**
 * Safely multiplies `a` and `b` with rounding.
 * @param {number|string} a
 * @param {number|string} b
 * @param {number} decimals
 * @returns {number}
 */
function safeMul(a, b, decimals = 2) {
  const numA = Number(a) || 0;
  const numB = Number(b) || 0;
  return roundTo(numA * numB, decimals);
}

/**
 * Safely divides `a` by `b`. Returns 0 if division by zero.
 * @param {number|string} a
 * @param {number|string} b
 * @param {number} decimals
 * @returns {number}
 */
function safeDiv(a, b, decimals = 2) {
  const numA = Number(a) || 0;
  const numB = Number(b) || 0;
  if (numB === 0) return 0;
  return roundTo(numA / numB, decimals);
}

/**
 * Computes exact GST breakdown (CGST, SGST, IGST) ensuring:
 * CGST + SGST === Total Tax and Taxable + Total Tax === Grand Total without 1-paisa mismatches.
 *
 * @param {number|string} taxableAmount
 * @param {number|string} gstRatePercent e.g. 3, 5, 12, 18, 28
 * @param {boolean} isInterstate If true, applies IGST; if false, splits equally into CGST & SGST
 * @returns {{ taxable: number, cgst: number, sgst: number, igst: number, totalTax: number, grandTotal: number }}
 */
function calculateGst(taxableAmount, gstRatePercent, isInterstate = false) {
  const taxable = roundCurrency(taxableAmount);
  const rate = Number(gstRatePercent) || 0;

  if (rate <= 0 || taxable <= 0) {
    return {
      taxable,
      cgst: 0,
      sgst: 0,
      igst: 0,
      totalTax: 0,
      grandTotal: taxable
    };
  }

  if (isInterstate) {
    const igst = roundCurrency((taxable * rate) / 100);
    return {
      taxable,
      cgst: 0,
      sgst: 0,
      igst,
      totalTax: igst,
      grandTotal: roundCurrency(taxable + igst)
    };
  } else {
    // For intra-state, CGST and SGST must each be half of the total rate
    const halfRate = rate / 2;
    const cgst = roundCurrency((taxable * halfRate) / 100);
    const sgst = cgst; // Guaranteed symmetric
    const totalTax = roundCurrency(cgst + sgst);
    return {
      taxable,
      cgst,
      sgst,
      igst: 0,
      totalTax,
      grandTotal: roundCurrency(taxable + totalTax)
    };
  }
}

/**
 * Verifies double-entry balance equality.
 * @param {number} totalDebit
 * @param {number} totalCredit
 * @param {number} tolerance Max allowed difference (default 0.01)
 * @returns {{ isBalanced: boolean, difference: number }}
 */
function verifyDoubleEntry(totalDebit, totalCredit, tolerance = 0.01) {
  const diff = Math.abs(roundCurrency(totalDebit) - roundCurrency(totalCredit));
  return {
    isBalanced: diff <= tolerance,
    difference: roundCurrency(diff)
  };
}

module.exports = {
  roundTo,
  roundCurrency,
  roundWeight,
  safeAdd,
  safeSub,
  safeMul,
  safeDiv,
  calculateGst,
  verifyDoubleEntry
};


/**
 * Precision Math & Financial Rounding Engine for BusySync Frontend
 * Eliminates JavaScript binary floating point anomalies (0.1 + 0.2 = 0.30000000000000004)
 * Guarantees exact currency rounding (2 decimals) and jewellery weight accuracy (3 decimals).
 */

export function roundTo(val, decimals = 2) {
  const num = Number(val);
  if (isNaN(num) || !isFinite(num)) return 0;
  return Number(Math.round(Number(num + 'e' + decimals)) + 'e-' + decimals);
}

export function roundCurrency(val) {
  return roundTo(val, 2);
}

export function roundWeight(val, decimals = 3) {
  return roundTo(val, decimals);
}

export function formatCurrencyINR(val) {
  const rounded = roundCurrency(val);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(rounded);
}

export function formatWeightGms(val, decimals = 3) {
  const rounded = roundWeight(val, decimals);
  return `${rounded.toFixed(decimals)} g`;
}

export function safeAdd(...numbers) {
  const sum = numbers.reduce((acc, curr) => {
    const val = Number(curr) || 0;
    return (acc * 10000 + val * 10000) / 10000;
  }, 0);
  return roundTo(sum, 4);
}

export function safeSub(a, b) {
  const numA = Number(a) || 0;
  const numB = Number(b) || 0;
  return roundTo((numA * 10000 - numB * 10000) / 10000, 4);
}

export function safeMul(a, b, decimals = 2) {
  const numA = Number(a) || 0;
  const numB = Number(b) || 0;
  return roundTo(numA * numB, decimals);
}

export function safeDiv(a, b, decimals = 2) {
  const numA = Number(a) || 0;
  const numB = Number(b) || 0;
  if (numB === 0) return 0;
  return roundTo(numA / numB, decimals);
}

export function calculateGst(taxableAmount, gstRatePercent, isInterstate = false) {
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
    const halfRate = rate / 2;
    const cgst = roundCurrency((taxable * halfRate) / 100);
    const sgst = cgst;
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


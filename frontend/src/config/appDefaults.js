/**
 * Centralized frontend configuration defaults.
 * Avoids hardcoding personal contact numbers, company codes, or developer paths.
 */

export function getSupportPhone() {
  return String(import.meta.env.VITE_SUPPORT_WHATSAPP || '').trim();
}

export function getSupportWhatsAppUrl(text = '', phoneOverride = '') {
  const digits = String(phoneOverride || getSupportPhone()).replace(/\D/g, '');
  const fullDigits = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(text);
  return fullDigits
    ? `https://wa.me/${fullDigits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function resolveSelectedCompanyCode(selectedCompany, fallback = '') {
  if (selectedCompany?.companyCode) return selectedCompany.companyCode;
  if (selectedCompany?.code) return selectedCompany.code;
  if (typeof window !== 'undefined') {
    const stored = sessionStorage.getItem('selectedCompanyCode') || localStorage.getItem('selectedCompanyCode');
    if (stored) return stored;
  }
  return fallback;
}

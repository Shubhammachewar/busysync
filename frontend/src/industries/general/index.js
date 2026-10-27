/**
 * General Trade & Retail Industry Vertical Module
 * Domain: FMCG, Departmental Stores, Supermarkets, Universal Barcode POS
 */

export const generalProfile = {
  code: 'GENERAL',
  label: 'General Trade & Retail',
  shortLabel: 'General Retail',
  icon: '🏢',
  themeColor: '#8b5cf6',
  bgTint: 'rgba(139, 92, 246, 0.12)',
  borderColor: 'rgba(139, 92, 246, 0.45)',
  tagline: 'Multi-Category Retail, Barcode Billing, Trade Licences, Gumasta',
  signatureFeatures: [
    { name: 'Barcode Fast Checkout', desc: 'Fast scanner billing and receipt printing', icon: '⚡' },
    { name: 'Universal Inventory', desc: 'Departmental store multi-group categorisation', icon: '📦' },
    { name: 'Customer Loyalty Points', desc: 'Store purchase reward wallet and cashback redemption', icon: '🎁' }
  ],
  terminology: {
    customer: 'Customer',
    customerPlural: 'Customers',
    item: 'Product / Item',
    cycle: 'Daily Turnover'
  },
  defaultLicenses: [
    { id: 'tradeLicence', label: 'Municipal Trade Licence No.', shortLabel: 'TRADE LIC', placeholder: 'e.g. TRD-2024-8812', show: true },
    { id: 'shopEstLicence', label: 'Shop & Establishment (Gumasta) No.', shortLabel: 'GUMASTA', placeholder: 'e.g. GUM-2023-1120', show: true },
    { id: 'fssaiLicence', label: 'FSSAI Food Business Licence No.', shortLabel: 'FSSAI LIC', placeholder: 'e.g. 115230000123', show: true },
    { id: 'msmeUdyamNo', label: 'MSME / Udyam Registration No.', shortLabel: 'UDYAM REG', placeholder: 'e.g. UDYAM-MH-00129', show: true }
  ]
};

export const generalModules = [
  { id: 'barcode-pos', name: 'High-Speed Barcode POS', icon: '⚡', badge: 'Fast Scan', desc: 'Instant barcode lookup, thermal receipt printing, and multiple payment split drawer.' },
  { id: 'universal-catalog', name: 'Multi-Group Inventory', icon: '📦', badge: 'Catalog', desc: 'Departmental hierarchy categories, shelf locations, and low-stock reorder triggers.' }
];

export default {
  profile: generalProfile,
  modules: generalModules
};

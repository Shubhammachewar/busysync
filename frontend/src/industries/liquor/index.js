/**
 * Retail Liquor & Beverages Industry Vertical Module
 * Domain: State Excise (FL-2/CL-3), Bonded Warehouses, Transit Passes, Carton-to-Bottle SKU breakdown
 */

export const liquorProfile = {
  code: 'LIQUOR',
  label: 'Liquor',
  shortLabel: 'Liquor',
  icon: '',
  themeColor: '#3b82f6',
  bgTint: 'rgba(59, 130, 246, 0.12)',
  borderColor: 'rgba(59, 130, 246, 0.45)',
  tagline: 'State Excise (FL-2/CL-3), Bottle Sizes (750/375/180ml)',
  signatureFeatures: [
    { name: 'Report Generator', desc: 'Custom Date & Period Stock Register with Category selection & 750/180/90ml breakup', icon: '📊' },
    { name: 'Item Configuration', desc: 'Configure Busy items with Brand, Category, Subcategory & Bottle Size', icon: '🏷️' },
    { name: 'Bottle Sizes (750/375/180ml)', desc: 'Nips, Pints, Quarts, and master carton breakdown', icon: '🍾' },
    { name: 'Liquor Master Configuration', desc: 'Brand master, categories, subcategories, and excise statutory parameters', icon: '⚙️' }
  ],
  terminology: {
    customer: 'Customer',
    customerPlural: 'Customers',
    item: 'Brand / Liquor SKU',
    cycle: 'Daily Turnover'
  },
  defaultLicenses: [
    { id: 'exciseLicence', label: 'State Excise Licence No.', shortLabel: 'EXCISE LIC', placeholder: 'e.g. FL-2/MH/2024/0981 or CL-3/2024/4421', defaultValue: 'FL-2/MH/2024/0981', show: true },
    { id: 'exciseVendCode', label: 'Excise Vend / Depot Code', shortLabel: 'VEND CODE', placeholder: 'e.g. VEND-PUN-0842', defaultValue: 'VEND-PUN-0842', show: true },
    { id: 'fssaiLicence', label: 'FSSAI Food Safety Licence No.', shortLabel: 'FSSAI LIC', placeholder: 'e.g. 11521045000123', defaultValue: '11521045000123', show: true },
    { id: 'barEatingHouseLicence', label: 'Bar & Restaurant / Eating House Licence', shortLabel: 'BAR LIC', placeholder: 'e.g. BEH/MUM/2023/182', defaultValue: 'BEH/MUM/2023/182', show: true },
    { id: 'liquorTradeLicence', label: 'Municipal Trade / Health NOC', shortLabel: 'TRADE LIC', placeholder: 'e.g. MCGM-TRD-44810', defaultValue: 'MCGM-TRD-44810', show: true },
    { id: 'policeNoc', label: 'Police Clearance / Fire Safety NOC', shortLabel: 'POLICE NOC', placeholder: 'e.g. POL-NOC-7731', defaultValue: 'POL-NOC-7731', show: true }
  ]
};

export const liquorModules = [
  { id: 'pricelist-master', name: 'Price List Master', icon: '🏷️', category: 'Billing & POS', badge: 'Price A | B | C', desc: 'Brand-wise Multi-Tier Pricing (Price A, B, C) and Debtor Account price list linking.' },
  { id: 'report-generator', name: 'Excise Stock Reports', icon: '📊', category: 'Excise & Compliance', badge: 'FL-2 / CL-3', desc: 'Custom Date & Period Stock Register, Inward TP, Sales, and Closing report with category selection.' },
  { id: 'scm-sale', name: 'SCM Daily Sale', icon: '📈', category: 'Excise & Compliance', badge: 'Excel Offtake', desc: 'Download State Excise SCM daily sale Excel file in statutory format (Cases & Loose bottles).' },
  { id: 'scm-mapping', name: 'SCM Code Mapping', icon: '🏛️', category: 'Excise & Compliance', badge: 'Beer SCM (56)', desc: 'Official State Excise Supply Chain Management (SCM) item code mapping & Busy ERP link for Beer & Liquor.' },
  { id: 'itemconfigure', name: 'Item Configuration', icon: '🏷️', category: 'Inventory & Setup', badge: 'Busy Mapping', desc: 'Configure Busy items with Brand Name, Liquor Category, Subcategory, Bottle Size, In Case, and State Excise SCM Code.' },
  { id: 'bottle-sizes', name: 'Bottle Sizes & Breakup', icon: '🍾', category: 'Inventory & Setup', badge: '750 / 375 / 180ml', desc: 'Master carton packing breakup into Quarts (750ml), Pints (375ml), and Nips (180ml) SKU ledgers.' },
  { id: 'liquor-master', name: 'Master Configuration', icon: '⚙️', category: 'Inventory & Setup', badge: 'Brands & Categories', desc: 'Configure Liquor Categories, Subcategories, Brands, Bottle Sizes, and Statutory Master parameters.' }
];

export default {
  profile: liquorProfile,
  modules: liquorModules
};


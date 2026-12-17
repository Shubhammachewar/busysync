/**
 * Unified Multi-Document PDF Configuration & Resolution Utilities
 * Supports per-document headers, paper formats (A4/A5/80mm), accents,
 * section toggles, columns, bank details, stamp/signature & regional labels.
 */

const TRADING_VOUCHER_COLUMNS = [
  { id: 'sr', key: 'sr', label: '#', defaultLabel: '#', visible: true, width: '28px', align: 'center', canHide: true, desc: 'Serial Number' },
  { id: 'item', key: 'item', label: 'Item Description', defaultLabel: 'Item Description', visible: true, width: 'auto', align: 'left', canHide: false, showMfg: false, desc: 'Item Name & Description' },
  { id: 'mfg', key: 'mfg', label: 'Manufacturer', defaultLabel: 'Manufacturer', visible: true, width: '85px', align: 'left', canHide: true, desc: 'Brand / Manufacturer' },
  { id: 'hsn', key: 'hsn', label: 'HSN Code', defaultLabel: 'HSN Code', visible: true, width: '68px', align: 'center', canHide: true, desc: 'HSN / SAC Code' },
  { id: 'batch', key: 'batch', label: 'Batch / Exp', defaultLabel: 'Batch / Exp', visible: true, width: '76px', align: 'left', canHide: true, desc: 'Batch No & Expiry' },
  { id: 'gst', key: 'gst', label: 'GST %', defaultLabel: 'GST %', visible: true, width: '52px', align: 'center', canHide: true, desc: 'GST Tax Rate' },
  { id: 'qty', key: 'qty', label: 'Qty', defaultLabel: 'Qty', visible: true, width: '60px', align: 'center', canHide: true, desc: 'Billed Quantity & Unit' },
  { id: 'rate', key: 'rate', label: 'Rate (₹)', defaultLabel: 'Rate (₹)', visible: true, width: '70px', align: 'right', canHide: true, desc: 'Unit Price' },
  { id: 'disc', key: 'disc', label: 'Disc (₹)', defaultLabel: 'Disc (₹)', visible: false, width: '58px', align: 'right', canHide: true, desc: 'Discount (Optional)' },
  { id: 'taxable', key: 'taxable', label: 'Taxable (₹)', defaultLabel: 'Taxable (₹)', visible: false, width: '75px', align: 'right', canHide: true, desc: 'Taxable Value (Optional)' },
  { id: 'amount', key: 'amount', label: 'Amount (₹)', defaultLabel: 'Amount (₹)', visible: true, width: '80px', align: 'right', canHide: true, desc: 'Line Total Amount' }
];

const DOCUMENT_TYPES = [
  { key: 'sales_invoice', label: 'Sales Bill / Tax Invoice', shortLabel: 'Sales Bill', group: 'Vouchers' },
  { key: 'receipt', label: 'Payment Receipt Voucher', shortLabel: 'Receipt', group: 'Vouchers' },
  { key: 'credit_note', label: 'Sales Return / Credit Note', shortLabel: 'Credit Note', group: 'Vouchers' },
  { key: 'purchase', label: 'Purchase & Payment Advice', shortLabel: 'Purchase / Pay', group: 'Vouchers' },
  { key: 'party_ledger', label: 'Party Account Ledger', shortLabel: 'Party Ledger', group: 'Statements' },
  { key: 'item_ledger', label: 'Item Stock Ledger', shortLabel: 'Item Ledger', group: 'Statements' },
  { key: 'daywise_sales', label: 'Day-Wise Sales Report', shortLabel: 'Day-Wise Sales', group: 'Reports' },
  { key: 'govt_register', label: 'Govt Stock Register', shortLabel: 'Govt Register', group: 'Reports' },
  { key: 'transit_slip', label: 'Transit / Dispatch Slip', shortLabel: 'Transit Slip', group: 'Logistics' },
  { key: 'analytics_report', label: 'Stock Alerts & Analytics PDF', shortLabel: 'Analytics PDF', group: 'Reports' }
];

const DOCUMENT_DEFAULTS = {
  sales_invoice: {
    headerMode: 'global',
    showLicencesOverride: 'inherit',
    paperSize: 'A5',
    marginPreset: 'standard',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: '',
    docSubTitle: 'TAX INVOICE / VOUCHER',
    showWatermark: true,
    watermarkText: '',
    showPlaceOfSupply: true,
    placeOfSupply: 'Maharashtra (27)',
    showPartyPhone: true,
    showPartyAddress: true,
    showNarration: true,
    showSettlement: true,
    showAmountWords: true,
    showPassbookQr: true,
    showUpiQr: false,
    showBankDetails: false,
    bankDetailsText: '',
    showGstSummary: false,
    showTotalQtyRow: false,
    showSignatory: true,
    signatoryTitle: 'Authorized Signatory',
    signatureStampUrl: '',
    customTerms: 'Goods once sold will not be taken back. Interest @ 18% p.a. charged after due date.',
    showFooter: true,
    columns: TRADING_VOUCHER_COLUMNS
  },
  receipt: {
    headerMode: 'compact',
    showLicencesOverride: 'hide',
    paperSize: 'A5',
    marginPreset: 'standard',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: 'OFFICIAL RECEIPT VOUCHER',
    docSubTitle: 'OFFICIAL ACKNOWLEDGEMENT',
    showWatermark: true,
    watermarkText: 'PAYMENT RECEIVED',
    showPartyPhone: true,
    showPartyAddress: true,
    showNarration: true,
    showAmountWords: true,
    showPassbookQr: true,
    showDoubleEntryBox: true,
    showRefBill: true,
    showOutstandingSummary: true,
    showSignatory: true,
    signatoryTitle: 'Authorized Signatory',
    signatureStampUrl: '',
    customTerms: 'Thank you for your payment! Subject to realization of cheque/digital transfer.',
    showFooter: true,
    columns: [
      { id: 'particulars', label: 'Settlement Particulars', defaultLabel: 'Settlement Particulars', visible: true, width: 'auto', align: 'left', canHide: false, desc: 'Mode & Narration' },
      { id: 'prev_due', label: 'Previous Due (₹)', defaultLabel: 'Previous Due (₹)', visible: true, width: '105px', align: 'right', canHide: true, desc: 'Balance before payment' },
      { id: 'received', label: 'Amount Received (₹)', defaultLabel: 'Amount Received (₹)', visible: true, width: '115px', align: 'right', canHide: false, desc: 'Received amount' },
      { id: 'closing_bal', label: 'Outstanding Bal (₹)', defaultLabel: 'Outstanding Bal (₹)', visible: true, width: '115px', align: 'right', canHide: true, desc: 'Net due after payment' }
    ]
  },
  credit_note: {
    headerMode: 'global',
    showLicencesOverride: 'inherit',
    paperSize: 'A5',
    marginPreset: 'standard',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: 'CREDIT NOTE (SALE RETURN)',
    docSubTitle: 'SALE RETURN / ADJUSTMENT',
    showWatermark: true,
    watermarkText: 'CREDIT NOTE',
    showPlaceOfSupply: true,
    placeOfSupply: 'Maharashtra (27)',
    showPartyPhone: true,
    showPartyAddress: true,
    showNarration: true,
    showAmountWords: true,
    showPassbookQr: true,
    showSignatory: true,
    signatoryTitle: 'Authorized Signatory',
    signatureStampUrl: '',
    customTerms: 'Credit adjusted directly against customer ledger account.',
    showFooter: true,
    columns: TRADING_VOUCHER_COLUMNS
  },
  purchase: {
    headerMode: 'compact',
    showLicencesOverride: 'hide',
    paperSize: 'A5',
    marginPreset: 'standard',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: '',
    docSubTitle: 'PURCHASE / SUPPLIER ADVICE',
    showWatermark: true,
    watermarkText: '',
    showPlaceOfSupply: false,
    placeOfSupply: 'Maharashtra (27)',
    showPartyPhone: true,
    showPartyAddress: true,
    showNarration: true,
    showAmountWords: true,
    showDoubleEntryBox: true,
    showRefBill: true,
    showBankDetails: false,
    bankDetailsText: '',
    showSignatory: true,
    signatoryTitle: 'Authorized Signatory',
    signatureStampUrl: '',
    customTerms: '',
    showFooter: true,
    columns: TRADING_VOUCHER_COLUMNS
  },
  party_ledger: {
    headerMode: 'global',
    showLicencesOverride: 'inherit',
    paperSize: 'A4_portrait',
    marginPreset: 'wide',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: 'PARTY STATEMENT & ACCOUNT LEDGER',
    docSubTitle: 'ACCOUNT STATEMENT',
    showWatermark: false,
    watermarkText: 'STATEMENT',
    showPartyPhone: true,
    showPartyAddress: true,
    showAadhaar: true,
    showNarration: true,
    showSummaryCards: true,
    showSignatory: false,
    signatoryTitle: 'Authorized Signatory',
    signatureStampUrl: '',
    showPassbookQr: false,
    showPageNumbers: true,
    customTerms: '',
    showFooter: true,
    columns: [
      { id: 'date', label: 'Date', defaultLabel: 'Date', visible: true, width: '82px', align: 'center', canHide: false, desc: 'Transaction date' },
      { id: 'vchNo', label: 'Voucher No', defaultLabel: 'Voucher No', visible: true, width: '90px', align: 'left', canHide: true, desc: 'Bill / Voucher ref' },
      { id: 'type', label: 'Type', defaultLabel: 'Type', visible: true, width: '80px', align: 'left', canHide: true, desc: 'Sale / Receipt / Payment' },
      { id: 'debit', label: 'Debit (₹)', defaultLabel: 'Debit (₹)', visible: true, width: '110px', align: 'right', canHide: false, desc: 'Receivable increase' },
      { id: 'credit', label: 'Credit (₹)', defaultLabel: 'Credit (₹)', visible: true, width: '110px', align: 'right', canHide: false, desc: 'Payments / Credits' },
      { id: 'balance', label: 'Running Balance (₹)', defaultLabel: 'Running Balance (₹)', visible: true, width: '120px', align: 'right', canHide: false, desc: 'Cumulative balance' }
    ]
  },
  item_ledger: {
    headerMode: 'global',
    showLicencesOverride: 'inherit',
    paperSize: 'A4_portrait',
    marginPreset: 'wide',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: 'ITEM STOCK MOVEMENT & LEDGER',
    docSubTitle: 'INVENTORY STATEMENT',
    showWatermark: false,
    watermarkText: 'STOCK LEDGER',
    showSummaryCards: true,
    showCasePills: true,
    showBatchInfo: true,
    showPageNumbers: true,
    showSignatory: false,
    signatoryTitle: 'Store Incharge',
    signatureStampUrl: '',
    customTerms: '',
    showFooter: true,
    columns: [
      { id: 'date', label: 'Date', defaultLabel: 'Date', visible: true, width: '80px', align: 'center', canHide: false, desc: 'Movement date' },
      { id: 'particulars', label: 'Account / Particulars', defaultLabel: 'Account / Particulars', visible: true, width: 'auto', align: 'left', canHide: false, desc: 'Party / Voucher details' },
      { id: 'station', label: 'Station / Town', defaultLabel: 'Station / Town', visible: true, width: '100px', align: 'left', canHide: true, desc: 'Party address / village' },
      { id: 'mobile', label: 'Mobile No', defaultLabel: 'Mobile No', visible: true, width: '95px', align: 'left', canHide: true, desc: 'Customer mobile' },
      { id: 'inward', label: 'Inward (+)', defaultLabel: 'Inward (+)', visible: true, width: '75px', align: 'right', canHide: false, desc: 'Purchase / Returns in' },
      { id: 'outward', label: 'Outward (-)', defaultLabel: 'Outward (-)', visible: true, width: '75px', align: 'right', canHide: false, desc: 'Sales / Out' },
      { id: 'balance', label: 'Closing Stock', defaultLabel: 'Closing Stock', visible: true, width: '85px', align: 'right', canHide: false, desc: 'Running stock qty' }
    ]
  },
  daywise_sales: {
    headerMode: 'global',
    showLicencesOverride: 'hide',
    paperSize: 'A4_portrait',
    marginPreset: 'standard',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: 'DAY-WISE FULL DAY SALES',
    docSubTitle: 'SALES SUMMARY REGISTER',
    showWatermark: false,
    watermarkText: '',
    showSummaryCards: true,
    showPreparedBy: true,
    showSignatory: true,
    signatoryTitle: 'Authorized Signatory / Proprietor',
    signatureStampUrl: '',
    showPageNumbers: true,
    customTerms: '',
    showFooter: true,
    columns: [
      { id: 'sr', label: '#', defaultLabel: '#', visible: true, width: '35px', align: 'center', canHide: true, desc: 'Row number' },
      { id: 'date', label: 'Date', defaultLabel: 'Date', visible: true, width: '110px', align: 'left', canHide: false, desc: 'Calendar date' },
      { id: 'day', label: 'Day', defaultLabel: 'Day', visible: true, width: '50px', align: 'center', canHide: true, desc: 'Weekday name' },
      { id: 'amount', label: 'Full Day Sale Amount (₹)', defaultLabel: 'Full Day Sale Amount (₹)', visible: true, width: '140px', align: 'right', canHide: false, desc: 'Total daily sales' },
      { id: 'bills', label: 'Invoices / Bills', defaultLabel: 'Invoices / Bills', visible: true, width: '90px', align: 'center', canHide: true, desc: 'Invoice count' },
      { id: 'avg', label: 'Avg Bill Value (₹)', defaultLabel: 'Avg Bill Value (₹)', visible: true, width: '120px', align: 'right', canHide: true, desc: 'Mean value per bill' }
    ]
  },
  govt_register: {
    headerMode: 'global',
    showLicencesOverride: 'show',
    paperSize: 'A4_landscape',
    marginPreset: 'standard',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: 'GOVERNMENT STOCK REGISTER',
    docSubTitle: 'COMPREHENSIVE STOCK MOVEMENT',
    showWatermark: false,
    watermarkText: '',
    showPeriodBanner: true,
    showBroughtForward: true,
    showPageNumbers: true,
    showSignatory: false,
    signatoryTitle: 'Proprietor / Licence Holder',
    signatureStampUrl: '',
    customTerms: '',
    showFooter: true,
    columns: [
      { id: 'sr', label: 'SR NO', defaultLabel: 'SR NO', visible: true, width: '50px', align: 'center', canHide: true, desc: 'Serial number' },
      { id: 'item', label: 'ITEM NAME', defaultLabel: 'ITEM NAME', visible: true, width: 'auto', align: 'left', canHide: false, desc: 'Product name' },
      { id: 'mfg', label: 'MANUFACTURER', defaultLabel: 'MANUFACTURER', visible: true, width: '140px', align: 'left', canHide: true, desc: 'Company / Brand' },
      { id: 'opening', label: 'OPENING BALANCE', defaultLabel: 'OPENING BALANCE', visible: true, width: '110px', align: 'right', canHide: true, desc: 'Opening qty' },
      { id: 'purchase', label: 'PURCHASE', defaultLabel: 'PURCHASE', visible: true, width: '110px', align: 'right', canHide: true, desc: 'Inward qty' },
      { id: 'sale', label: 'SALE', defaultLabel: 'SALE', visible: true, width: '110px', align: 'right', canHide: true, desc: 'Outward qty' },
      { id: 'closing', label: 'CLOSING', defaultLabel: 'CLOSING', visible: true, width: '120px', align: 'right', canHide: false, desc: 'Closing stock' }
    ]
  },
  transit_slip: {
    headerMode: 'global',
    showLicencesOverride: 'hide',
    paperSize: 'A4_portrait',
    marginPreset: 'standard',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: 'DELIVERY CHALLAN / TRANSIT SLIP',
    docSubTitle: 'DISPATCH & ROUTE MANIFEST',
    showWatermark: false,
    watermarkText: '',
    showPartyPhone: true,
    showPartyAddress: true,
    showClickableLinks: true,
    showBatchInfo: true,
    showPayments: true,
    showSignatory: true,
    signatoryTitle: 'Warehouse Dispatcher',
    signatureStampUrl: '',
    showPageNumbers: true,
    customTerms: '',
    showFooter: true,
    columns: [
      { id: 'stop', label: 'Stop', defaultLabel: 'Stop', visible: true, width: '40px', align: 'center', canHide: true, desc: 'Route stop order' },
      { id: 'party', label: 'Party Name', defaultLabel: 'Party Name', visible: true, width: '22%', align: 'left', canHide: false, desc: 'Customer name' },
      { id: 'items', label: 'Items - Qty', defaultLabel: 'Items - Qty', visible: true, width: '30%', align: 'left', canHide: false, desc: 'Item breakdown' },
      { id: 'address', label: 'Address of Party', defaultLabel: 'Address of Party', visible: true, width: '18%', align: 'left', canHide: true, desc: 'Village / Delivery point' },
      { id: 'mobile', label: 'Mobile Number', defaultLabel: 'Mobile Number', visible: true, width: '12%', align: 'left', canHide: true, desc: 'Tap-to-call phone' },
      { id: 'qty', label: 'Total Qty', defaultLabel: 'Total Qty', visible: true, width: '12%', align: 'right', canHide: false, desc: 'Stop total units' },
      { id: 'payment', label: 'Payment Due', defaultLabel: 'Payment Due', visible: true, width: '14%', align: 'right', canHide: true, desc: 'COD collection' }
    ]
  },
  analytics_report: {
    headerMode: 'global',
    showLicencesOverride: 'hide',
    paperSize: 'A4_landscape',
    marginPreset: 'standard',
    tableFontSize: 'medium',
    accentColorOverride: '',
    docTitle: 'ANALYTICS & STOCK DIGEST REPORT',
    docSubTitle: 'AUDIT SUMMARY',
    showWatermark: false,
    watermarkText: '',
    showSummaryCards: true,
    showPageNumbers: true,
    showSignatory: false,
    signatoryTitle: 'Authorized Signatory',
    signatureStampUrl: '',
    customTerms: '',
    showFooter: true,
    columns: [
      { id: 'sr', label: 'Sr', defaultLabel: 'Sr', visible: true, width: '35px', align: 'center', canHide: true, desc: 'Row number' },
      { id: 'item', label: 'Item Name / Description', defaultLabel: 'Item Name / Description', visible: true, width: 'auto', align: 'left', canHide: false, desc: 'Product name' },
      { id: 'mfg', label: 'Brand / Group', defaultLabel: 'Brand / Group', visible: true, width: '110px', align: 'left', canHide: true, desc: 'Category / Brand' },
      { id: 'unit', label: 'Unit', defaultLabel: 'Unit', visible: true, width: '45px', align: 'center', canHide: true, desc: 'Stock UOM' },
      { id: 'opening', label: 'Opening', defaultLabel: 'Opening', visible: true, width: '65px', align: 'right', canHide: true, desc: 'Opening qty' },
      { id: 'inward', label: 'Inward (+)', defaultLabel: 'Inward (+)', visible: true, width: '65px', align: 'right', canHide: true, desc: 'Inward qty' },
      { id: 'outward', label: 'Outward (-)', defaultLabel: 'Outward (-)', visible: true, width: '65px', align: 'right', canHide: true, desc: 'Outward qty' },
      { id: 'balance', label: 'Balance', defaultLabel: 'Balance', visible: true, width: '75px', align: 'right', canHide: false, desc: 'Current balance' },
      { id: 'status', label: 'Status', defaultLabel: 'Status', visible: true, width: '95px', align: 'center', canHide: true, desc: 'Healthy / Low / Out' }
    ]
  }
};

function voucherTypeToDocKey(vchType = '') {
  const t = String(vchType || '').toUpperCase();
  if (t === 'RECEIPT') return 'receipt';
  if (t === 'SALES_RETURN' || t === 'CREDIT_NOTE') return 'credit_note';
  if (t === 'PURCHASE' || t === 'PURCHASE_RETURN' || t === 'DEBIT_NOTE' || t === 'PAYMENT') return 'purchase';
  return 'sales_invoice';
}

function normalizeDocColumns(defaultCols = [], userCols = null, toggles = {}) {
  const baseDefaults = Array.isArray(defaultCols) ? defaultCols : [];
  const raw = Array.isArray(userCols) && userCols.length > 0 ? userCols : baseDefaults;
  const existingMap = new Map();
  raw.forEach(c => { if (c && c.id) existingMap.set(c.id, c); });

  const merged = raw.map(c => {
    const def = baseDefaults.find(d => d.id === c.id);
    return def ? { ...def, ...c } : c;
  });

  baseDefaults.forEach(def => {
    if (!existingMap.has(def.id)) merged.push({ ...def });
  });

  return merged.map(c => {
    if (c.id === 'hsn' && (toggles.showHsnColumn !== undefined || toggles.showHsn !== undefined)) {
      const v = toggles.showHsnColumn !== undefined ? toggles.showHsnColumn : toggles.showHsn;
      return { ...c, visible: v !== false && v !== 'false' };
    }
    if (c.id === 'batch' && (toggles.showBatchColumn !== undefined || toggles.showBatch !== undefined)) {
      const v = toggles.showBatchColumn !== undefined ? toggles.showBatchColumn : toggles.showBatch;
      return { ...c, visible: v !== false && v !== 'false' };
    }
    if (c.id === 'gst' && (toggles.showGstColumn !== undefined || toggles.showGst !== undefined)) {
      const v = toggles.showGstColumn !== undefined ? toggles.showGstColumn : toggles.showGst;
      return { ...c, visible: v !== false && v !== 'false' };
    }
    if ((c.id === 'mfg' || c.id === 'manufacturer') && (toggles.showMfgColumn !== undefined || toggles.showMfg !== undefined)) {
      const v = toggles.showMfgColumn !== undefined ? toggles.showMfgColumn : toggles.showMfg;
      return { ...c, visible: v !== false && v !== 'false' };
    }
    if (c.id === 'disc' && toggles.showDiscColumn !== undefined) {
      return { ...c, visible: toggles.showDiscColumn !== false && toggles.showDiscColumn !== 'false' };
    }
    if (c.id === 'taxable' && toggles.showTaxableColumn !== undefined) {
      return { ...c, visible: toggles.showTaxableColumn !== false && toggles.showTaxableColumn !== 'false' };
    }
    return c;
  });
}

function resolveDocumentConfig(shopInfo = {}, docKey = 'sales_invoice', runtimeOverrides = {}) {
  const key = DOCUMENT_DEFAULTS[docKey] ? docKey : 'sales_invoice';
  const defaults = DOCUMENT_DEFAULTS[key];
  const rootCfg = shopInfo.reportHeaderConfig || {};
  const docsMap = rootCfg.documents || {};
  const savedDoc = docsMap[key] || {};

  // Backwards compatibility: sales_invoice inherits legacy rootCfg.voucherSettings when saved
  const legacyVoucher = (key === 'sales_invoice' || key === 'credit_note' || key === 'receipt' || key === 'purchase')
    ? (key === 'sales_invoice' ? (rootCfg.voucherSettings || {}) : {})
    : {};

  const merged = {
    ...defaults,
    ...legacyVoucher,
    ...savedDoc,
    ...(runtimeOverrides || {})
  };

  if (!merged.signatureStampUrl && rootCfg.signatureStampUrl) {
    merged.signatureStampUrl = rootCfg.signatureStampUrl;
  }

  merged.columns = normalizeDocColumns(
    defaults.columns,
    runtimeOverrides?.columns || savedDoc?.columns || (key === 'sales_invoice' ? legacyVoucher?.columns : null),
    merged
  );

  // Coerce string booleans passed via query/body
  Object.keys(merged).forEach(k => {
    if (merged[k] === 'true') merged[k] = true;
    else if (merged[k] === 'false') merged[k] = false;
  });

  return merged;
}

function applyDocStylingToShopInfo(shopInfo = {}, docCfg = {}) {
  const accentOverride = docCfg.accentColorOverride && String(docCfg.accentColorOverride).trim();
  const licOverride = docCfg.showLicencesOverride || 'inherit';
  const showLicences = licOverride === 'show'
    ? true
    : (licOverride === 'hide' || docCfg.headerMode === 'minimal' ? false : shopInfo.reportHeaderShowLicences !== false);

  return {
    ...shopInfo,
    reportHeaderAccentColor: accentOverride || shopInfo.reportHeaderAccentColor || '#3b82f6',
    reportHeaderShowLicences: showLicences,
    reportHeaderLayout: docCfg.headerMode === 'minimal' ? 'minimal-text' : (shopInfo.reportHeaderLayout || 'centered')
  };
}

function resolvePaperAndFont(docCfg = {}, fallbackPaper = 'A4_portrait') {
  const size = (!docCfg.paperSize || docCfg.paperSize === 'auto') ? fallbackPaper : docCfg.paperSize;
  const marginMap = { compact: 4, standard: 8, wide: 14 };
  const baseMarginMm = marginMap[docCfg.marginPreset] ?? (size === 'A5' ? 4 : (size === 'A4_landscape' ? 6 : 10));

  let renderOptions;
  let pageCssSize;
  if (size === '80mm') {
    renderOptions = {
      width: '76mm',
      margin: { top: '3mm', bottom: '6mm', left: '3mm', right: '3mm' },
      printBackground: true,
      preferCSSPageSize: true
    };
    pageCssSize = '76mm auto';
  } else if (size === 'A5') {
    const m = `${docCfg.marginPreset ? baseMarginMm : 4}mm`;
    renderOptions = { format: 'A5', landscape: true, margin: { top: m, bottom: m, left: m, right: m }, printBackground: true, preferCSSPageSize: true };
    pageCssSize = 'A5 landscape';
  } else if (size === 'A4_landscape') {
    const m = `${docCfg.marginPreset ? baseMarginMm : 6}mm`;
    renderOptions = { format: 'A4', landscape: true, margin: { top: m, bottom: m, left: m, right: m }, printBackground: true, preferCSSPageSize: true };
    pageCssSize = 'A4 landscape';
  } else {
    const m = `${docCfg.marginPreset ? baseMarginMm : 8}mm`;
    renderOptions = { format: 'A4', landscape: false, margin: { top: m, bottom: m, left: m, right: m }, printBackground: true, preferCSSPageSize: true };
    pageCssSize = 'A4 portrait';
  }

  const fontSizeMap = {
    A4_portrait: { small: '9.5px', medium: '11px', large: '12.5px' },
    A4_landscape: { small: '9px', medium: '10.5px', large: '12px' },
    A5: { small: '8.5px', medium: '10px', large: '11.5px' },
    '80mm': { small: '8px', medium: '9px', large: '10px' }
  };
  const chosenDensity = docCfg.tableFontSize || 'medium';
  const tableFontPx = fontSizeMap[size]?.[chosenDensity] || '10.5px';

  return { size, renderOptions, pageCssSize, tableFontPx, marginMm: baseMarginMm };
}

function buildSignatoryHtml(docCfg = {}, shopInfo = {}, fallbackTitle = 'Authorized Signatory') {
  if (docCfg.showSignatory === false) return '';
  const stampImg = docCfg.signatureStampUrl
    ? `<img src="${docCfg.signatureStampUrl}" style="max-height: 36px; max-width: 110px; object-fit: contain; display: block; margin: 2px auto;" />`
    : `<div style="height: 22px;"></div>`;
  const title = docCfg.signatoryTitle || fallbackTitle;
  return `
    <div class="sign-block" style="text-align: center;">
      <div style="font-size: 8.5px; color: #64748b;">For <strong>${shopInfo.shopName || 'Business'}</strong></div>
      ${stampImg}
      <div style="width: 130px; border-top: 1px solid #64748b; margin: 2px auto 3px;"></div>
      <div style="font-size: 9.5px; font-weight: 700; color: #334155;">${title}</div>
    </div>
  `;
}

module.exports = {
  TRADING_VOUCHER_COLUMNS,
  DOCUMENT_TYPES,
  DOCUMENT_DEFAULTS,
  voucherTypeToDocKey,
  normalizeDocColumns,
  resolveDocumentConfig,
  applyDocStylingToShopInfo,
  resolvePaperAndFont,
  buildSignatoryHtml
};

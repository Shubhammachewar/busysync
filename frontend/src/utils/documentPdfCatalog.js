/**
 * Canonical Document PDF Catalog, Regional Packs & Helper Functions for Report Header Designer
 */

import { DEFAULT_VOUCHER_COLUMNS, DEFAULT_VOUCHER_SETTINGS } from '../components/ReportHeaderDesignerComponents';

export const DOCUMENT_PROFILES = [
  { key: 'sales_invoice', label: 'Sales Bill / Invoice', shortLabel: 'Sales Bill', group: 'Vouchers', icon: '🧾' },
  { key: 'receipt', label: 'Payment Receipt', shortLabel: 'Receipt', group: 'Vouchers', icon: '💵' },
  { key: 'credit_note', label: 'Sales Return / Credit Note', shortLabel: 'Credit Note', group: 'Vouchers', icon: '🔄' },
  { key: 'purchase', label: 'Purchase & Payment Advice', shortLabel: 'Purchase / Pay', group: 'Vouchers', icon: '📥' },
  { key: 'party_ledger', label: 'Party Account Ledger', shortLabel: 'Party Ledger', group: 'Statements', icon: '📒' },
  { key: 'item_ledger', label: 'Item Stock Ledger', shortLabel: 'Item Ledger', group: 'Statements', icon: '📦' },
  { key: 'daywise_sales', label: 'Day-Wise Sales Report', shortLabel: 'Day-Wise Sales', group: 'Reports', icon: '📊' },
  { key: 'govt_register', label: 'Govt Stock Register', shortLabel: 'Govt Register', group: 'Reports', icon: '🏛️' },
  { key: 'transit_slip', label: 'Transit / Dispatch Slip', shortLabel: 'Transit Slip', group: 'Logistics', icon: '🚚' },
  { key: 'analytics_report', label: 'Analytics & Stock PDFs', shortLabel: 'Analytics PDF', group: 'Reports', icon: '📈' }
];

export const DOCUMENT_DEFAULTS_MAP = {
  sales_invoice: {
    ...DEFAULT_VOUCHER_SETTINGS,
    headerMode: 'global',
    showLicencesOverride: 'inherit',
    marginPreset: 'standard',
    accentColorOverride: '',
    showUpiQr: false,
    showBankDetails: false,
    bankDetailsText: '',
    showGstSummary: false,
    showTotalQtyRow: false,
    signatureStampUrl: '',
    showFooter: true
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
    columns: DEFAULT_VOUCHER_COLUMNS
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
    columns: DEFAULT_VOUCHER_COLUMNS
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

export const DOCUMENT_SECTIONS_META = {
  sales_invoice: [
    { key: 'showPlaceOfSupply', label: 'Place of Supply', desc: 'Display state / code' },
    { key: 'showPartyPhone', label: 'Party Mobile No', desc: 'Show billing contact' },
    { key: 'showPartyAddress', label: 'Party Town / Address', desc: 'Show billing address' },
    { key: 'showSettlement', label: 'POS Settlement Box', desc: 'Cash/UPI/Cheque split' },
    { key: 'showNarration', label: 'Narration & Remarks', desc: 'Short / long notes' },
    { key: 'showAmountWords', label: 'Amount in Words', desc: 'Convert total to words' },
    { key: 'showTotalQtyRow', label: 'Total Quantity Footer', desc: 'Sum qty / bags row' },
    { key: 'showGstSummary', label: 'GST Tax Breakup', desc: 'Taxable & GST totals' },
    { key: 'showBankDetails', label: 'Bank Account Box', desc: 'Print Bank / IFSC details' },
    { key: 'showPassbookQr', label: 'Digital Passbook QR', desc: 'Scan to view ledger' },
    { key: 'showUpiQr', label: 'Dynamic UPI Pay QR', desc: 'Scan to pay bill amount' },
    { key: 'showSignatory', label: 'Signatory Stamp Box', desc: 'Authorized signature' }
  ],
  receipt: [
    { key: 'showPartyPhone', label: 'Party Mobile No', desc: 'Show farmer/party phone' },
    { key: 'showPartyAddress', label: 'Party Town / Address', desc: 'Show village / town' },
    { key: 'showDoubleEntryBox', label: 'Dr/Cr Accounting Flow', desc: 'Double-entry visual box' },
    { key: 'showRefBill', label: 'Reference Bill Box', desc: 'Adjusted bill reference' },
    { key: 'showOutstandingSummary', label: 'Settlement Bal Summary', desc: 'Cleared / Pending badge' },
    { key: 'showNarration', label: 'Narration & Remarks', desc: 'Payment remarks' },
    { key: 'showAmountWords', label: 'Amount in Words', desc: 'Currency in words' },
    { key: 'showPassbookQr', label: 'Digital Passbook QR', desc: 'Customer passbook QR' },
    { key: 'showSignatory', label: 'Signatory Stamp Box', desc: 'Receiver signature' }
  ],
  credit_note: [
    { key: 'showPlaceOfSupply', label: 'Place of Supply', desc: 'Display state / code' },
    { key: 'showPartyPhone', label: 'Party Mobile No', desc: 'Customer phone' },
    { key: 'showPartyAddress', label: 'Party Town / Address', desc: 'Customer address' },
    { key: 'showNarration', label: 'Return Reason / Note', desc: 'Credit remarks' },
    { key: 'showAmountWords', label: 'Amount in Words', desc: 'Total credit in words' },
    { key: 'showPassbookQr', label: 'Digital Passbook QR', desc: 'Customer passbook QR' },
    { key: 'showSignatory', label: 'Signatory Stamp Box', desc: 'Authorized signature' }
  ],
  purchase: [
    { key: 'showPartyPhone', label: 'Supplier Mobile No', desc: 'Vendor phone' },
    { key: 'showPartyAddress', label: 'Supplier Address', desc: 'Vendor city / GST' },
    { key: 'showDoubleEntryBox', label: 'Dr/Cr Payment Flow', desc: 'Source / Beneficiary flow' },
    { key: 'showRefBill', label: 'Reference Bill Box', desc: 'Inward bill reference' },
    { key: 'showNarration', label: 'Narration & Remarks', desc: 'UTR / remarks' },
    { key: 'showBankDetails', label: 'Bank Account Box', desc: 'Print own Bank / IFSC' },
    { key: 'showAmountWords', label: 'Amount in Words', desc: 'Total in words' },
    { key: 'showSignatory', label: 'Signatory Stamp Box', desc: 'Authorized signature' }
  ],
  party_ledger: [
    { key: 'showSummaryCards', label: '4 KPI Balance Cards', desc: 'Opening / Debit / Credit / Closing' },
    { key: 'showPartyPhone', label: 'Party Mobile No', desc: 'Show mobile in banner' },
    { key: 'showPartyAddress', label: 'Party Address', desc: 'Show address in banner' },
    { key: 'showAadhaar', label: 'Show Aadhaar Number', desc: 'Display Aadhaar on statement' },
    { key: 'showPassbookQr', label: 'Digital Passbook QR', desc: 'Scan QR for live passbook' },
    { key: 'showPageNumbers', label: 'Page X of Y Footer', desc: 'Bottom pagination bar' },
    { key: 'showSignatory', label: 'Signatory Box', desc: 'Proprietor seal at bottom' },
    { key: 'showFooter', label: 'Universal PDF Footer', desc: 'Print global footer note' }
  ],
  item_ledger: [
    { key: 'showSummaryCards', label: '4 Stock KPI Cards', desc: 'Opening / Inward / Outward / Closing' },
    { key: 'showCasePills', label: 'Case + Loose Pills', desc: 'Case pack breakdown tags' },
    { key: 'showBatchInfo', label: 'Batch & Mfg Badges', desc: 'Show brand & batch tags' },
    { key: 'showPageNumbers', label: 'Page X of Y Footer', desc: 'Bottom pagination bar' },
    { key: 'showSignatory', label: 'Signatory Box', desc: 'Store Incharge seal' },
    { key: 'showFooter', label: 'Universal PDF Footer', desc: 'Print global footer note' }
  ],
  daywise_sales: [
    { key: 'showSummaryCards', label: '4 KPI Summary Cards', desc: 'Total / Avg / Bills / Peak Day' },
    { key: 'showPreparedBy', label: 'Prepared By Line', desc: 'Day Book Audit Executive' },
    { key: 'showSignatory', label: 'Signatory Box', desc: 'Authorized Signatory' },
    { key: 'showPageNumbers', label: 'Page X of Y Footer', desc: 'Bottom pagination bar' },
    { key: 'showFooter', label: 'Universal PDF Footer', desc: 'Print footer timestamp' }
  ],
  govt_register: [
    { key: 'showPeriodBanner', label: 'Period & Type Strip', desc: 'Date range & register badge' },
    { key: 'showBroughtForward', label: 'Page Carry-Forward Rows', desc: 'B/F & C/F across pages' },
    { key: 'showPageNumbers', label: 'Page X of Y Footer', desc: 'Statutory pagination' },
    { key: 'showSignatory', label: 'Licence Holder Seal', desc: 'Authorized signature at end' },
    { key: 'showFooter', label: 'Universal PDF Footer', desc: 'Bottom footer strip' }
  ],
  transit_slip: [
    { key: 'showPartyPhone', label: 'Party & Salesman Phone', desc: 'Show contact numbers' },
    { key: 'showPartyAddress', label: 'Delivery Stop Address', desc: 'Show party village/address' },
    { key: 'showClickableLinks', label: 'Clickable Tel / Map Links', desc: 'Interactive PDF tap links' },
    { key: 'showBatchInfo', label: 'Batch Number Tags', desc: 'Display item batch numbers' },
    { key: 'showPayments', label: 'COD / Payment Due', desc: 'Show cash collection column' },
    { key: 'showSignatory', label: '3-Column Signature Block', desc: 'Salesman / Driver / Dispatcher' },
    { key: 'showPageNumbers', label: 'Page X of Y Footer', desc: 'Bottom pagination' }
  ],
  analytics_report: [
    { key: 'showSummaryCards', label: 'Health Summary KPIs', desc: 'Monitored / Healthy / Low / Out' },
    { key: 'showPageNumbers', label: 'Page X of Y Footer', desc: 'Bottom pagination bar' },
    { key: 'showSignatory', label: 'Signatory Box', desc: 'Authorized Signatory' },
    { key: 'showFooter', label: 'Universal PDF Footer', desc: 'Print global footer note' }
  ]
};

export const DOCUMENT_LOCALES = {
  EN: {
    sales_invoice: { docTitle: 'TAX INVOICE / CASH BILL', docSubTitle: 'TAX INVOICE / VOUCHER', signatoryTitle: 'Authorized Signatory' },
    receipt: { docTitle: 'OFFICIAL RECEIPT VOUCHER', docSubTitle: 'OFFICIAL ACKNOWLEDGEMENT', signatoryTitle: 'Receiver Signature' },
    credit_note: { docTitle: 'CREDIT NOTE (SALE RETURN)', docSubTitle: 'SALE RETURN / ADJUSTMENT', signatoryTitle: 'Authorized Signatory' },
    purchase: { docTitle: 'PURCHASE / PAYMENT ADVICE', docSubTitle: 'SUPPLIER REMITTANCE', signatoryTitle: 'Authorized Signatory' },
    party_ledger: { docTitle: 'PARTY STATEMENT & ACCOUNT LEDGER', docSubTitle: 'ACCOUNT STATEMENT', signatoryTitle: 'Accountant / Signatory' },
    item_ledger: { docTitle: 'ITEM STOCK MOVEMENT & LEDGER', docSubTitle: 'INVENTORY STATEMENT', signatoryTitle: 'Store Keeper' },
    daywise_sales: { docTitle: 'DAY-WISE FULL DAY SALES', docSubTitle: 'DAILY SALES REGISTER', signatoryTitle: 'Proprietor / Signatory' },
    govt_register: { docTitle: 'GOVERNMENT STOCK REGISTER', docSubTitle: 'STATUTORY REGISTER', signatoryTitle: 'Licence Holder' },
    transit_slip: { docTitle: 'DELIVERY CHALLAN / TRANSIT SLIP', docSubTitle: 'ROUTE MANIFEST', signatoryTitle: 'Warehouse Dispatcher' },
    analytics_report: { docTitle: 'STOCK DIGEST & ANALYTICS REPORT', docSubTitle: 'AUDIT SUMMARY', signatoryTitle: 'Authorized Signatory' }
  },
  MR: {
    sales_invoice: { docTitle: 'कर बीजक / विक्री बिल', docSubTitle: 'अधिकृत विक्री पावती', signatoryTitle: 'अधिकृत स्वाक्षरी' },
    receipt: { docTitle: 'रक्कम जमा पावती', docSubTitle: 'अधिकृत जमा पावती', signatoryTitle: 'रोखपाल / स्वाक्षरी' },
    credit_note: { docTitle: 'क्रेडिट नोट (माल परत)', docSubTitle: 'माल परत पावती', signatoryTitle: 'अधिकृत स्वाक्षरी' },
    purchase: { docTitle: 'खरेदी बिल / पेमेंट सल्ला', docSubTitle: 'पुरवठादार विवरण', signatoryTitle: 'अधिकृत स्वाक्षरी' },
    party_ledger: { docTitle: 'खातेदार हिशोब उतारा', docSubTitle: 'खाते स्टेटमेंट', signatoryTitle: 'अधिकृत स्वाक्षरी' },
    item_ledger: { docTitle: 'वस्तू साठा नोंदवही', docSubTitle: 'स्टॉक लेजर', signatoryTitle: 'गोदाम प्रमुख' },
    daywise_sales: { docTitle: 'दैनिक विक्री अहवाल', docSubTitle: 'दिवसनिहाय विक्री नोंद', signatoryTitle: 'मालक / स्वाक्षरी' },
    govt_register: { docTitle: 'शासकीय साठा नोंदवही', docSubTitle: 'अधिकृत स्टॉक रजिस्टर', signatoryTitle: 'परवानाधारक स्वाक्षरी' },
    transit_slip: { docTitle: 'माल वितरण यादी / चालान', docSubTitle: 'वाहतूक नोंदपत्रक', signatoryTitle: 'वितरण प्रमुख' },
    analytics_report: { docTitle: 'साठा व विक्री विश्लेषण अहवाल', docSubTitle: 'अहवाल सारांश', signatoryTitle: 'अधिकृत स्वाक्षरी' }
  },
  HI: {
    sales_invoice: { docTitle: 'टैक्स इनवॉइस / नकद बिल', docSubTitle: 'अधिकृत बिक्री रसीद', signatoryTitle: 'अधिकृत हस्ताक्षर' },
    receipt: { docTitle: 'भुगतान प्राप्ति रसीद', docSubTitle: 'अधिकृत जमा पावती', signatoryTitle: 'प्राप्तकर्ता हस्ताक्षर' },
    credit_note: { docTitle: 'क्रेडिट नोट (बिक्री वापसी)', docSubTitle: 'माल वापसी रसीद', signatoryTitle: 'अधिकृत हस्ताक्षर' },
    purchase: { docTitle: 'खरीद बिल / भुगतान सलाह', docSubTitle: 'सप्लायर भुगतान विवरण', signatoryTitle: 'अधिकृत हस्ताक्षर' },
    party_ledger: { docTitle: 'ग्राहक खाता विवरण (लेजर)', docSubTitle: 'खाता स्टेटमेंट', signatoryTitle: 'अधिकृत हस्ताक्षर' },
    item_ledger: { docTitle: 'स्टॉक मूवमेंट एवं लेजर', docSubTitle: 'इन्वेंटरी स्टेटमेंट', signatoryTitle: 'स्टोर प्रभारी' },
    daywise_sales: { docTitle: 'दैनिक बिक्री रजिस्टर', docSubTitle: 'तिथिवार बिक्री सारांश', signatoryTitle: 'संचालक हस्ताक्षर' },
    govt_register: { docTitle: 'शासकीय स्टॉक रजिस्टर', docSubTitle: 'वैधानिक स्टॉक पंजिका', signatoryTitle: 'लाइसेंस धारक हस्ताक्षर' },
    transit_slip: { docTitle: 'डिलीवरी चालान / ट्रांजिट स्लिप', docSubTitle: 'डिस्पैच मेनिफेस्ट', signatoryTitle: 'गोदाम प्रभारी' },
    analytics_report: { docTitle: 'स्टॉक एवं एनालिटिक्स रिपोर्ट', docSubTitle: 'ऑडिट सारांश', signatoryTitle: 'अधिकृत हस्ताक्षर' }
  }
};

export const normalizeDocColumns = (defaultCols = [], userCols = null, toggles = {}) => {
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
      return { ...c, visible: v !== false };
    }
    if (c.id === 'batch' && (toggles.showBatchColumn !== undefined || toggles.showBatch !== undefined)) {
      const v = toggles.showBatchColumn !== undefined ? toggles.showBatchColumn : toggles.showBatch;
      return { ...c, visible: v !== false };
    }
    if (c.id === 'gst' && (toggles.showGstColumn !== undefined || toggles.showGst !== undefined)) {
      const v = toggles.showGstColumn !== undefined ? toggles.showGstColumn : toggles.showGst;
      return { ...c, visible: v !== false };
    }
    if ((c.id === 'mfg' || c.id === 'manufacturer') && (toggles.showMfgColumn !== undefined || toggles.showMfg !== undefined)) {
      const v = toggles.showMfgColumn !== undefined ? toggles.showMfgColumn : toggles.showMfg;
      return { ...c, visible: v !== false };
    }
    if (c.id === 'disc' && toggles.showDiscColumn !== undefined) {
      return { ...c, visible: toggles.showDiscColumn !== false };
    }
    if (c.id === 'taxable' && toggles.showTaxableColumn !== undefined) {
      return { ...c, visible: toggles.showTaxableColumn !== false };
    }
    return c;
  });
};

export const getDocConfigForKey = (reportHeaderConfig = {}, docKey = 'sales_invoice') => {
  const defaults = DOCUMENT_DEFAULTS_MAP[docKey] || DOCUMENT_DEFAULTS_MAP.sales_invoice;
  const savedDoc = reportHeaderConfig?.documents?.[docKey] || {};
  const legacyVoucher = docKey === 'sales_invoice' ? (reportHeaderConfig?.voucherSettings || {}) : {};
  const merged = { ...defaults, ...legacyVoucher, ...savedDoc };
  if (!merged.signatureStampUrl && reportHeaderConfig?.signatureStampUrl) {
    merged.signatureStampUrl = reportHeaderConfig.signatureStampUrl;
  }
  merged.columns = normalizeDocColumns(
    defaults.columns,
    savedDoc.columns || (docKey === 'sales_invoice' ? legacyVoucher.columns : null),
    merged
  );
  return merged;
};

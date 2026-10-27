/**
 * BusySync Excel Export Utility
 * Provides styled, multi-sheet XLSX export for dashboard pages.
 * Uses the SheetJS (xlsx) library.
 */

import * as XLSX from 'xlsx';

/**
 * exportToExcel — Generic single-sheet Excel export
 * @param {Array<Object>} data        - Array of row objects
 * @param {string}        filename    - Output filename (without .xlsx)
 * @param {string}        sheetName   - Sheet tab name
 */
export function exportToExcel(data, filename, sheetName = 'Sheet1') {
  if (!data || data.length === 0) return;

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(data);

  // Auto-size columns
  const colWidths = Object.keys(data[0] || {}).map(key => ({
    wch: Math.max(key.length, ...data.map(row => String(row[key] ?? '').length)) + 2,
  }));
  ws['!cols'] = colWidths;

  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${filename}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/**
 * exportMultiSheetExcel — Multi-sheet workbook export
 * @param {Array<{ name: string, data: Array<Object> }>} sheets
 * @param {string} filename - Output filename (without .xlsx)
 */
export function exportMultiSheetExcel(sheets, filename) {
  if (!sheets || sheets.length === 0) return;

  const wb = XLSX.utils.book_new();

  sheets.forEach(({ name, data }) => {
    if (!data || data.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(data);

    // Auto-size columns
    const colWidths = Object.keys(data[0] || {}).map(key => ({
      wch: Math.max(key.length, ...data.map(row => String(row[key] ?? '').length)) + 2,
    }));
    ws['!cols'] = colWidths;

    XLSX.utils.book_append_sheet(wb, ws, (name || 'Sheet').slice(0, 31));
  });

  XLSX.writeFile(wb, `${filename}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// ─── Sales-specific exports ───────────────────────────────────────────────────

export function exportSalesItemsToExcel(items, extraLabel = '') {
  if (!items || items.length === 0) return;
  const data = items.map((it, idx) => ({
    'Sr No': idx + 1,
    'Item Name': it.name || '',
    'Category': it.category || it.parentGrp || '',
    'Manufacturer / Brand': it.brand || it.mfgData || '',
    'Sold Qty': it.qty || 0,
    'Avg Unit Rate (₹)': it.avgRate || 0,
    'Taxable Amount (₹)': it.taxableAmount || 0,
    'Total Revenue (₹)': it.amount || 0,
    'Sales Share %': it.percentage || 0,
  }));
  exportToExcel(data, `sales_itemwise_register${extraLabel}`, 'Item-wise Sales');
}

export function exportSalesCustomersToExcel(customers, extraLabel = '') {
  if (!customers || customers.length === 0) return;
  const data = customers.map((c, idx) => ({
    'Sr No': idx + 1,
    'Customer Name': c.name || '',
    'City / Location': c.address || '',
    'Mobile': c.mobileNo || '',
    'Total Sales Revenue (₹)': c.sales || 0,
    'Sales Share %': c.percentage || 0,
  }));
  exportToExcel(data, `sales_customerwise_register${extraLabel}`, 'Customer-wise Sales');
}

export function exportSalesCategoriesToExcel(categories, extraLabel = '') {
  if (!categories || categories.length === 0) return;
  const data = categories.map((c, idx) => ({
    'Sr No': idx + 1,
    'Category Name': c.name || '',
    'Total SKUs Sold': c.itemCount || 0,
    'Sold Qty': c.qty || 0,
    'Total Revenue (₹)': c.amount || 0,
    'Revenue Share %': c.percentage || 0,
  }));
  exportToExcel(data, `sales_categorywise_register${extraLabel}`, 'Category-wise Sales');
}

export function exportSalesInvoicesToExcel(invoices, extraLabel = '') {
  if (!invoices || invoices.length === 0) return;
  const data = invoices.map((v, idx) => ({
    'Sr No': idx + 1,
    'Invoice No': v.vchNo || '',
    'Date': v.vchDate || v.date || '',
    'Customer': v.partyName || v.customerName || '',
    'City': v.address || '',
    'Mobile': v.mobileNo || '',
    'Payment Mode': v.modeDisplay || v.primaryMode || '',
    'Amount (₹)': v.amount || v.grandTotal || 0,
  }));
  exportToExcel(data, `sales_invoices${extraLabel}`, 'Sales Invoices');
}

/** Full multi-sheet export for Sales dashboard */
export function exportSalesFullReport(data, label = '') {
  const sheets = [];

  const items = data?.itemsRegister || [];
  if (items.length > 0) {
    sheets.push({
      name: 'Item-wise',
      data: items.map((it, idx) => ({
        'Sr No': idx + 1,
        'Item Name': it.name || '',
        'Category': it.category || it.parentGrp || '',
        'Brand': it.brand || it.mfgData || '',
        'Sold Qty': it.qty || 0,
        'Avg Rate (₹)': it.avgRate || 0,
        'Taxable (₹)': it.taxableAmount || 0,
        'Revenue (₹)': it.amount || 0,
        'Share %': it.percentage || 0,
      })),
    });
  }

  const customers = data?.customersRegister || [];
  if (customers.length > 0) {
    sheets.push({
      name: 'Customer-wise',
      data: customers.map((c, idx) => ({
        'Sr No': idx + 1,
        'Customer Name': c.name || '',
        'City': c.address || '',
        'Mobile': c.mobileNo || '',
        'Revenue (₹)': c.sales || 0,
        'Share %': c.percentage || 0,
      })),
    });
  }

  const categories = data?.categoriesRegister || data?.topCategories || [];
  if (categories.length > 0) {
    sheets.push({
      name: 'Category-wise',
      data: categories.map((c, idx) => ({
        'Sr No': idx + 1,
        'Category': c.name || '',
        'SKUs': c.itemCount || 0,
        'Qty': c.qty || 0,
        'Revenue (₹)': c.amount || 0,
        'Share %': c.percentage || 0,
      })),
    });
  }

  const invoices = data?.recentSales || data?.recentTransactions || [];
  if (invoices.length > 0) {
    sheets.push({
      name: 'Recent Invoices',
      data: invoices.map((v, idx) => ({
        'Sr No': idx + 1,
        'Invoice No': v.vchNo || '',
        'Date': v.vchDate || v.date || '',
        'Customer': v.partyName || v.customerName || '',
        'City': v.address || '',
        'Mobile': v.mobileNo || '',
        'Mode': v.modeDisplay || v.primaryMode || '',
        'Amount (₹)': v.amount || v.grandTotal || 0,
      })),
    });
  }

  exportMultiSheetExcel(sheets, `sales_full_report${label}`);
}

// ─── Purchase-specific exports ────────────────────────────────────────────────

export function exportPurchaseItemsToExcel(items, extraLabel = '') {
  if (!items || items.length === 0) return;
  const data = items.map((it, idx) => ({
    'Sr No': idx + 1,
    'Item Name': it.name || '',
    'Category': it.category || '',
    'Manufacturer / Brand': it.brand || '',
    'Purchased Qty': it.totalQty || it.qty || 0,
    'Avg Landed Rate (₹)': it.avgRate || 0,
    'Total Spend (₹)': it.totalAmount || it.amount || 0,
    'Spend Share %': it.percentage || 0,
  }));
  exportToExcel(data, `purchase_itemwise_register${extraLabel}`, 'Item-wise Purchase');
}

export function exportPurchaseSuppliersToExcel(suppliers, extraLabel = '') {
  if (!suppliers || suppliers.length === 0) return;
  const data = suppliers.map((s, idx) => ({
    'Sr No': idx + 1,
    'Supplier Name': s.name || '',
    'City / Location': s.address || '',
    'Mobile': s.mobileNo || '',
    'Bills Count': s.invoicesCount || 0,
    'Gross Spend (₹)': s.gross || 0,
    'Debit Returns (₹)': s.returns || 0,
    'Net Realized Spend (₹)': s.netPurchase || 0,
    'Spend Share %': s.percentage || 0,
  }));
  exportToExcel(data, `purchase_supplierwise_register${extraLabel}`, 'Supplier-wise Purchase');
}

export function exportPurchaseCategoriesToExcel(categories, extraLabel = '') {
  if (!categories || categories.length === 0) return;
  const data = categories.map((c, idx) => ({
    'Sr No': idx + 1,
    'Category Name': c.name || '',
    'Total SKUs Sourced': c.itemCount || 0,
    'Purchased Qty': c.qty || 0,
    'Total Spend (₹)': c.amount || 0,
    'Spend Share %': c.percentage || 0,
  }));
  exportToExcel(data, `purchase_categorywise_register${extraLabel}`, 'Category-wise Purchase');
}

export function exportPurchaseInvoicesToExcel(invoices, extraLabel = '') {
  if (!invoices || invoices.length === 0) return;
  const data = invoices.map((v, idx) => ({
    'Sr No': idx + 1,
    'Invoice No': v.vchNo || '',
    'Date': v.vchDate || v.date || '',
    'Supplier': v.partyName || '',
    'City': v.address || '',
    'Mobile': v.mobileNo || '',
    'Amount (₹)': v.amount || v.grandTotal || 0,
  }));
  exportToExcel(data, `purchase_invoices${extraLabel}`, 'Purchase Invoices');
}

/** Full multi-sheet export for Purchase dashboard */
export function exportPurchaseFullReport(data, label = '') {
  const sheets = [];

  const items = data?.itemsRegister || [];
  if (items.length > 0) {
    sheets.push({
      name: 'Item-wise',
      data: items.map((it, idx) => ({
        'Sr No': idx + 1,
        'Item Name': it.name || '',
        'Category': it.category || '',
        'Brand': it.brand || '',
        'Qty': it.totalQty || it.qty || 0,
        'Avg Rate (₹)': it.avgRate || 0,
        'Total Spend (₹)': it.totalAmount || it.amount || 0,
        'Share %': it.percentage || 0,
      })),
    });
  }

  const suppliers = data?.suppliersRegister || [];
  if (suppliers.length > 0) {
    sheets.push({
      name: 'Supplier-wise',
      data: suppliers.map((s, idx) => ({
        'Sr No': idx + 1,
        'Supplier': s.name || '',
        'City': s.address || '',
        'Mobile': s.mobileNo || '',
        'Bills': s.invoicesCount || 0,
        'Gross (₹)': s.gross || 0,
        'Returns (₹)': s.returns || 0,
        'Net Spend (₹)': s.netPurchase || 0,
        'Share %': s.percentage || 0,
      })),
    });
  }

  const categories = data?.categoriesRegister || data?.topCategories || [];
  if (categories.length > 0) {
    sheets.push({
      name: 'Category-wise',
      data: categories.map((c, idx) => ({
        'Sr No': idx + 1,
        'Category': c.name || '',
        'SKUs': c.itemCount || 0,
        'Qty': c.qty || 0,
        'Spend (₹)': c.amount || 0,
        'Share %': c.percentage || 0,
      })),
    });
  }

  exportMultiSheetExcel(sheets, `purchase_full_report${label}`);
}

// ─── Outstanding-specific exports ────────────────────────────────────────────

export function exportOutstandingPartiesToExcel(parties, tab = 'receivables') {
  if (!parties || parties.length === 0) return;
  const label = tab === 'receivables' ? 'Receivables' : 'Payables';
  const data = parties.map((p, idx) => ({
    'Sr No': idx + 1,
    'Party Name': p.name || '',
    'Account Code': p.accountCode || '',
    'Group': p.parentGrp || '',
    'City': p.address || '',
    'Mobile': p.mobileNo || '',
    'Balance (₹)': Math.round(p.balance || 0),
    '0-30 Days (₹)': Math.round(p.b0_30 || 0),
    '31-60 Days (₹)': Math.round(p.b31_60 || 0),
    '61-90 Days (₹)': Math.round(p.b61_90 || 0),
    '90+ Days (₹)': Math.round(p.b90_plus || 0),
  }));
  exportToExcel(data, `outstanding_${tab}_${new Date().toISOString().slice(0, 10)}`, label);
}

export function exportBillPayablesToExcel(bills) {
  if (!bills || bills.length === 0) return;
  const data = bills.map((b, idx) => ({
    'Sr No': idx + 1,
    'Invoice No': b.vchNo || '',
    'Ref Bill No': b.refBillNo || '',
    'Supplier': b.partyName || '',
    'Bill Date': b.billDate || '',
    'Due Date': b.dueDate || '',
    'Outstanding (₹)': Math.round(b.outstandingAmount || 0),
    'Overdue Days': b.overdueDays || 0,
    'Discount Available (₹)': Math.round(b.discount?.discountAmount || 0),
    'Discount Expires In (Days)': b.discount?.expiresInDays ?? '',
    'Score': b.score || 0,
    'Status': b.isOverdue ? 'Overdue' : 'Current',
  }));
  exportToExcel(data, `bill_payables_${new Date().toISOString().slice(0, 10)}`, 'Bill Payables');
}

export function exportBillReceivablesToExcel(bills) {
  if (!bills || bills.length === 0) return;
  const data = bills.map((b, idx) => ({
    'Sr No': idx + 1,
    'Invoice No': b.vchNo || '',
    'Customer': b.partyName || '',
    'Mobile': b.mobileNo || '',
    'Bill Date': b.billDate || '',
    'Due Date': b.dueDate || '',
    'Outstanding (₹)': Math.round(b.outstandingAmount || 0),
    'Overdue Days': b.overdueDays || 0,
    'Slab': b.slab || '',
    'Risk Level': b.risk?.level || '',
  }));
  exportToExcel(data, `bill_receivables_${new Date().toISOString().slice(0, 10)}`, 'Bill Receivables');
}

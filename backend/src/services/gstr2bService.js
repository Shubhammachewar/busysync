const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const xlsx = require('xlsx');
const whatsappService = require('./whatsappService');

function round2(num) {
  return Math.round((Number(num) || 0) * 100) / 100;
}

/**
 * Normalizes an invoice number for resilient cross-matching.
 * Strips slashes, dashes, spaces, underscores, and leading zeros.
 * Example: 'S/NA/25-26/0004' -> 'SNA25264'
 */
function normalizeInvoiceNo(invNo) {
  if (!invNo) return '';
  return String(invNo)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^0+/, '');
}

/**
 * Normalizes party names for secondary matching.
 */
function normalizeName(name) {
  if (!name) return '';
  return String(name)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Parses GST rate from category string.
 */
function parseGstRateFromCategory(category) {
  if (!category || typeof category !== 'string') return 0;
  const lower = category.toLowerCase();
  if (lower.includes('18%') || lower.includes('18')) return 18;
  if (lower.includes('12%') || lower.includes('12')) return 12;
  if (lower.includes('5%') || lower.includes('5')) return 5;
  if (lower.includes('28%') || lower.includes('28')) return 28;
  if (lower.includes('0%') || lower.includes('nil') || lower.includes('exempt')) return 0;
  return 18;
}

class Gstr2bService {

  /**
   * Parses official GSTN GSTR-2B JSON payload.
   * Handles both the GST Portal format (data.docdata.b2b) and flat schema.
   */
  parseGstr2bJson(input) {
    let json;
    if (Buffer.isBuffer(input)) {
      json = JSON.parse(input.toString('utf8'));
    } else if (typeof input === 'string') {
      json = JSON.parse(input);
    } else {
      json = input;
    }

    const invoices = [];
    const b2bList = json?.data?.docdata?.b2b || json?.b2b || (Array.isArray(json) ? json : []);

    for (const supplier of b2bList) {
      const supplierGstin = (supplier.ctin || supplier.supplierGstin || '').trim().toUpperCase();
      const supplierName = supplier.trdnm || supplier.lgnm || supplier.supplierName || supplier.name || 'Vendor';
      const invArray = supplier.inv || supplier.invoices || [];

      for (const inv of invArray) {
        const rawInvNo = String(inv.inum || inv.invoiceNo || '').trim();
        const invDate = inv.idt || inv.invoiceDate || '';
        const invVal = Number(inv.val || inv.invoiceValue) || 0;
        const pos = String(inv.pos || '27').trim();
        const rchrg = String(inv.rchrg || 'N').toUpperCase();
        const itcAvailable = String(inv.itcavl || inv.itcAvailable || 'Y').toUpperCase();
        const reason = inv.rsn || '';

        // Aggregate line item taxes
        let taxableValue = 0;
        let igst = 0;
        let cgst = 0;
        let sgst = 0;
        let rate = 18;

        const items = inv.itms || inv.items || [];
        if (items.length > 0) {
          for (const itm of items) {
            const det = itm.itm_det || itm;
            taxableValue += Number(det.txval) || 0;
            igst += Number(det.iamt) || 0;
            cgst += Number(det.camt) || 0;
            sgst += Number(det.samt) || 0;
            if (det.rt) rate = Number(det.rt);
          }
        } else {
          taxableValue = Number(inv.taxableValue) || (invVal / 1.18);
          igst = Number(inv.igst) || 0;
          cgst = Number(inv.cgst) || (taxableValue * 0.09);
          sgst = Number(inv.sgst) || (taxableValue * 0.09);
        }

        const totalTax = round2(igst + cgst + sgst);

        invoices.push({
          source: 'GSTR2B',
          supplierGstin,
          supplierName,
          invoiceNo: rawInvNo,
          normalizedInvoiceNo: normalizeInvoiceNo(rawInvNo),
          invoiceDate: invDate,
          invoiceValue: round2(invVal),
          taxableValue: round2(taxableValue),
          cgst: round2(cgst),
          sgst: round2(sgst),
          igst: round2(igst),
          totalTax,
          pos,
          reverseCharge: rchrg,
          itcAvailable,
          reason,
          rate
        });
      }
    }

    return invoices;
  }

  /**
   * Parses official GST Portal GSTR-2B Excel workbook (.xlsx).
   * Reads sheet 'B2B' or first sheet with supplier GSTIN headers.
   */
  parseGstr2bExcel(buffer) {
    const workbook = xlsx.read(buffer, { type: 'buffer' });
    
    // Find B2B sheet
    let targetSheetName = workbook.SheetNames.find(s => 
      s.toUpperCase().includes('B2B') || s.toUpperCase().includes('INWARD')
    ) || workbook.SheetNames[0];

    const sheet = workbook.Sheets[targetSheetName];
    if (!sheet) return [];

    // Convert to JSON with header detection
    const rawRows = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!rawRows || rawRows.length < 2) return [];

    // Detect header row (usually contains 'GSTIN' or 'Invoice')
    let headerRowIdx = 0;
    for (let i = 0; i < Math.min(10, rawRows.length); i++) {
      const rowStr = rawRows[i].map(c => String(c).toLowerCase()).join(' ');
      if (rowStr.includes('gstin') && (rowStr.includes('invoice') || rowStr.includes('supplier'))) {
        headerRowIdx = i;
        break;
      }
    }

    const headers = rawRows[headerRowIdx].map(h => String(h).trim());
    const dataRows = rawRows.slice(headerRowIdx + 1);

    // Map column indices
    const colMap = {};
    headers.forEach((h, idx) => {
      const lower = h.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (lower.includes('gstin')) colMap.gstin = idx;
      else if (lower.includes('legal') || lower.includes('trade') || lower.includes('suppliername')) colMap.name = idx;
      else if (lower.includes('invoicenumber') || lower.includes('invoiceno') || lower === 'inum') colMap.invNo = idx;
      else if (lower.includes('invoicedate') || lower.includes('invdate') || lower === 'idt') colMap.invDate = idx;
      else if (lower.includes('invoicevalue') || lower.includes('invval') || lower === 'val') colMap.invVal = idx;
      else if (lower.includes('taxablevalue') || lower.includes('taxableamt') || lower === 'txval') colMap.taxable = idx;
      else if (lower.includes('integratedtax') || lower.includes('igst') || lower === 'iamt') colMap.igst = idx;
      else if (lower.includes('centraltax') || lower.includes('cgst') || lower === 'camt') colMap.cgst = idx;
      else if (lower.includes('statetax') || lower.includes('sgst') || lower === 'samt') colMap.sgst = idx;
      else if (lower.includes('pos') || lower.includes('placeofsupply')) colMap.pos = idx;
      else if (lower.includes('itcavailability') || lower.includes('itcavl')) colMap.itcAvailable = idx;
      else if (lower.includes('rate') || lower === 'rt') colMap.rate = idx;
    });

    const invoices = [];

    for (const row of dataRows) {
      const gstin = String(colMap.gstin !== undefined ? row[colMap.gstin] : '').trim().toUpperCase();
      const invNo = String(colMap.invNo !== undefined ? row[colMap.invNo] : '').trim();
      
      // Skip empty or total rows
      if (!gstin || !invNo || gstin.toLowerCase().includes('total') || invNo.toLowerCase().includes('total')) {
        continue;
      }

      const name = String(colMap.name !== undefined ? row[colMap.name] : 'Vendor').trim();
      const invDate = String(colMap.invDate !== undefined ? row[colMap.invDate] : '').trim();
      const invVal = Number(colMap.invVal !== undefined ? row[colMap.invVal] : 0) || 0;
      const taxable = Number(colMap.taxable !== undefined ? row[colMap.taxable] : 0) || 0;
      const igst = Number(colMap.igst !== undefined ? row[colMap.igst] : 0) || 0;
      const cgst = Number(colMap.cgst !== undefined ? row[colMap.cgst] : 0) || 0;
      const sgst = Number(colMap.sgst !== undefined ? row[colMap.sgst] : 0) || 0;
      const pos = String(colMap.pos !== undefined ? row[colMap.pos] : '27').trim();
      const itcAvailable = String(colMap.itcAvailable !== undefined ? row[colMap.itcAvailable] : 'Y').toUpperCase();
      const rate = Number(colMap.rate !== undefined ? row[colMap.rate] : 18) || 18;

      invoices.push({
        source: 'GSTR2B',
        supplierGstin: gstin,
        supplierName: name || 'Vendor',
        invoiceNo: invNo,
        normalizedInvoiceNo: normalizeInvoiceNo(invNo),
        invoiceDate: invDate,
        invoiceValue: round2(invVal),
        taxableValue: round2(taxable),
        cgst: round2(cgst),
        sgst: round2(sgst),
        igst: round2(igst),
        totalTax: round2(igst + cgst + sgst),
        pos,
        reverseCharge: 'N',
        itcAvailable,
        reason: '',
        rate
      });
    }

    return invoices;
  }

  /**
   * Main Reconciliation Engine: Cross-checks GSTR-2B Invoices against BUSY Purchase Vouchers
   */
  async reconcile({ gstr2bInvoices = [], startDate, endDate, month, fyId } = {}) {
    // 1. Fetch Company Settings
    const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
    const defaultComp = await prisma.company.findFirst().catch(() => null);
    const shopGstin = (syncSettings.shopGstin || defaultComp?.gstin || '').trim().toUpperCase();
    const shopName = syncSettings.shopName || syncSettings.companyName || defaultComp?.name || 'Our Company';

    // 2. Resolve Date Range
    let start, end;
    if (startDate && endDate) {
      start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
    } else if (month) {
      let y = new Date().getFullYear();
      let m = parseInt(month, 10);
      if (month.includes('-')) {
        const parts = month.split('-');
        y = parseInt(parts[0], 10);
        m = parseInt(parts[1], 10);
      }
      start = new Date(y, m - 1, 1, 0, 0, 0, 0);
      end = new Date(y, m, 0, 23, 59, 59, 999);
    } else {
      const now = new Date();
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    }

    // 3. Fetch BUSY Purchase Vouchers
    const voucherWhere = {
      type: { contains: 'PURC' },
      date: { gte: start, lte: end }
    };
    if (fyId && fyId !== 'all' && fyId !== 'ALL') {
      voucherWhere.financialYearId = fyId;
    }

    const purchaseVouchers = await prisma.voucher.findMany({
      where: voucherWhere,
      include: {
        items: true,
        billSundries: true
      },
      orderBy: { date: 'asc' }
    });

    // 4. Preload Accounts for Vendor GSTIN & Mobile Lookup
    const accounts = await prisma.account.findMany({
      select: {
        masterCode: true,
        name: true,
        gstNo: true,
        mobileNo: true,
        parentGrp: true
      }
    });

    const accountMapByCode = new Map();
    const accountMapByName = new Map();
    accounts.forEach(acc => {
      if (acc.masterCode) accountMapByCode.set(String(acc.masterCode).trim(), acc);
      if (acc.name) accountMapByName.set(String(acc.name).trim().toUpperCase(), acc);
    });

    // Helper to resolve party
    const isInternal = a => a?.parentGrp && (a.parentGrp.toLowerCase().includes('sale') || a.parentGrp.toLowerCase().includes('purchase'));
    const resolveVendor = vch => {
      const a1 = vch.accountCode ? accountMapByCode.get(String(vch.accountCode).trim()) : null;
      const a2 = vch.accountCode2 ? accountMapByCode.get(String(vch.accountCode2).trim()) : null;
      const an = vch.partyName ? accountMapByName.get(String(vch.partyName).trim().toUpperCase()) : null;

      if (a1?.gstNo && a1.gstNo.trim().length >= 15) return a1;
      if (a2?.gstNo && a2.gstNo.trim().length >= 15) return a2;
      if (an?.gstNo && an.gstNo.trim().length >= 15) return an;

      if (a1 && !isInternal(a1)) return a1;
      if (a2 && !isInternal(a2)) return a2;
      return an || a1 || a2 || null;
    };

    // 5. Transform BUSY Purchases into Normalized Book Purchase Invoices
    const bookPurchases = [];

    for (const vch of purchaseVouchers) {
      const vendorAcc = resolveVendor(vch);
      const supplierGstin = (vendorAcc?.gstNo || '').trim().toUpperCase();
      const supplierName = vch.partyName || vendorAcc?.name || 'Vendor';
      const supplierMobile = vendorAcc?.mobileNo || vch.mobileNo || '';

      // Determine Invoice Number: prefer refBillNo, fallback to vchNo
      const rawInvoiceNo = String(vch.refBillNo || vch.vchNo || `PUR-${vch.id}`).trim();

      // Extract Taxes from bill sundries or line items
      let taxableValue = 0;
      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      let sundryCgst = 0, sundrySgst = 0, sundryIgst = 0;
      if (vch.billSundries && vch.billSundries.length > 0) {
        for (const s of vch.billSundries) {
          const sName = String(s.name || '').toUpperCase();
          const amt = Number(s.amount) || 0;
          if (sName.includes('CGST')) sundryCgst += amt;
          else if (sName.includes('SGST')) sundrySgst += amt;
          else if (sName.includes('IGST')) sundryIgst += amt;
        }
      }

      for (const itm of vch.items) {
        const itmAmt = Number(itm.amount) || 0;
        taxableValue += itmAmt;
      }

      if ((sundryCgst + sundrySgst + sundryIgst) > 0) {
        cgst = sundryCgst;
        sgst = sundrySgst;
        igst = sundryIgst;
      } else {
        // Approximate 18% GST on purchase if sundry wasn't itemized
        cgst = round2(taxableValue * 0.09);
        sgst = round2(taxableValue * 0.09);
      }

      const totalTax = round2(cgst + sgst + igst);
      const totalAmount = round2(vch.totalAmt || (taxableValue + totalTax));

      bookPurchases.push({
        id: vch.id,
        source: 'BUSY',
        vchNo: vch.vchNo,
        supplierGstin,
        supplierName,
        supplierMobile,
        invoiceNo: rawInvoiceNo,
        normalizedInvoiceNo: normalizeInvoiceNo(rawInvoiceNo),
        invoiceDate: vch.refBillDate || new Date(vch.date).toLocaleDateString('en-GB').replace(/\//g, '-'),
        rawDate: vch.date,
        taxableValue: round2(taxableValue),
        cgst: round2(cgst),
        sgst: round2(sgst),
        igst: round2(igst),
        totalTax,
        invoiceValue: totalAmount
      });
    }

    // 6. Cross-Matching Engine
    // Index GSTR-2B invoices by:
    // a) `${gstin}_${normalizedInvoiceNo}`
    // b) `${normalizedName}_${normalizedInvoiceNo}`
    // c) `${normalizedInvoiceNo}`
    const gstr2bByGstinAndNo = new Map();
    const gstr2bByNameAndNo = new Map();
    const gstr2bByInvNoOnly = new Map();
    const matched2bIndices = new Set();

    gstr2bInvoices.forEach((gInv, idx) => {
      if (gInv.supplierGstin && gInv.normalizedInvoiceNo) {
        gstr2bByGstinAndNo.set(`${gInv.supplierGstin}_${gInv.normalizedInvoiceNo}`, { gInv, idx });
      }
      if (gInv.supplierName && gInv.normalizedInvoiceNo) {
        gstr2bByNameAndNo.set(`${normalizeName(gInv.supplierName)}_${gInv.normalizedInvoiceNo}`, { gInv, idx });
      }
      if (gInv.normalizedInvoiceNo) {
        gstr2bByInvNoOnly.set(gInv.normalizedInvoiceNo, { gInv, idx });
      }
    });

    const reconciliationRows = [];

    // Match each book purchase against GSTR-2B
    for (const book of bookPurchases) {
      let matched2b = null;
      let matchedIdx = -1;

      // Match Strategy 1: GSTIN + Normalized Invoice No
      if (book.supplierGstin && book.normalizedInvoiceNo) {
        const key = `${book.supplierGstin}_${book.normalizedInvoiceNo}`;
        if (gstr2bByGstinAndNo.has(key)) {
          const entry = gstr2bByGstinAndNo.get(key);
          matched2b = entry.gInv;
          matchedIdx = entry.idx;
        }
      }

      // Match Strategy 2: Name + Normalized Invoice No
      if (!matched2b && book.supplierName && book.normalizedInvoiceNo) {
        const key = `${normalizeName(book.supplierName)}_${book.normalizedInvoiceNo}`;
        if (gstr2bByNameAndNo.has(key)) {
          const entry = gstr2bByNameAndNo.get(key);
          matched2b = entry.gInv;
          matchedIdx = entry.idx;
        }
      }

      // Match Strategy 3: Normalized Invoice No Only
      if (!matched2b && book.normalizedInvoiceNo) {
        if (gstr2bByInvNoOnly.has(book.normalizedInvoiceNo)) {
          const entry = gstr2bByInvNoOnly.get(book.normalizedInvoiceNo);
          matched2b = entry.gInv;
          matchedIdx = entry.idx;
        }
      }

      if (matched2b) {
        matched2bIndices.add(matchedIdx);

        // Check for Tax / Value Discrepancy
        const taxDiff = round2(Math.abs(book.totalTax - matched2b.totalTax));
        const valDiff = round2(Math.abs(book.invoiceValue - matched2b.invoiceValue));
        const taxableDiff = round2(Math.abs(book.taxableValue - matched2b.taxableValue));

        if (taxDiff <= 5 && valDiff <= 10) {
          reconciliationRows.push({
            id: `matched_${book.id}`,
            status: 'MATCHED',
            statusLabel: 'Matched ITC',
            statusColor: '#10b981',
            statusBadge: 'badge-success',
            supplierName: book.supplierName || matched2b.supplierName,
            supplierGstin: book.supplierGstin || matched2b.supplierGstin,
            supplierMobile: book.supplierMobile,
            invoiceNo: book.invoiceNo,
            invoiceDate: book.invoiceDate,
            bookTaxable: book.taxableValue,
            portalTaxable: matched2b.taxableValue,
            bookTax: book.totalTax,
            portalTax: matched2b.totalTax,
            taxDifference: round2(book.totalTax - matched2b.totalTax),
            bookValue: book.invoiceValue,
            portalValue: matched2b.invoiceValue,
            valueDifference: round2(book.invoiceValue - matched2b.invoiceValue),
            itcAvailable: matched2b.itcAvailable || 'Y',
            pos: matched2b.pos || '27',
            actionRecommended: 'Claim in GSTR-3B Table 4(A)(5)',
            canSendReminder: false
          });
        } else {
          reconciliationRows.push({
            id: `tax_diff_${book.id}`,
            status: 'TAX_MISMATCH',
            statusLabel: 'Tax / Value Mismatch',
            statusColor: '#f59e0b',
            statusBadge: 'badge-warning',
            supplierName: book.supplierName || matched2b.supplierName,
            supplierGstin: book.supplierGstin || matched2b.supplierGstin,
            supplierMobile: book.supplierMobile,
            invoiceNo: book.invoiceNo,
            invoiceDate: book.invoiceDate,
            bookTaxable: book.taxableValue,
            portalTaxable: matched2b.taxableValue,
            bookTax: book.totalTax,
            portalTax: matched2b.totalTax,
            taxDifference: round2(book.totalTax - matched2b.totalTax),
            bookValue: book.invoiceValue,
            portalValue: matched2b.invoiceValue,
            valueDifference: round2(book.invoiceValue - matched2b.invoiceValue),
            itcAvailable: matched2b.itcAvailable || 'Y',
            pos: matched2b.pos || '27',
            actionRecommended: `Vendor reported diff of ₹${taxDiff}. Request amendment in GSTR-1.`,
            canSendReminder: true
          });
        }
      } else {
        // Present in BUSY, but missing in GSTR-2B
        reconciliationRows.push({
          id: `missing_2b_${book.id}`,
          status: 'MISSING_IN_2B',
          statusLabel: 'Missing in GSTR-2B',
          statusColor: '#ef4444',
          statusBadge: 'badge-danger',
          supplierName: book.supplierName,
          supplierGstin: book.supplierGstin || 'NO GSTIN',
          supplierMobile: book.supplierMobile,
          invoiceNo: book.invoiceNo,
          invoiceDate: book.invoiceDate,
          bookTaxable: book.taxableValue,
          portalTaxable: 0,
          bookTax: book.totalTax,
          portalTax: 0,
          taxDifference: book.totalTax,
          bookValue: book.invoiceValue,
          portalValue: 0,
          valueDifference: book.invoiceValue,
          itcAvailable: 'N',
          pos: '27',
          actionRecommended: 'Vendor has not filed GSTR-1 yet. Send WhatsApp reminder to claim ITC.',
          canSendReminder: Boolean(book.supplierMobile)
        });
      }
    }

    // Invoices in GSTR-2B not matched in BUSY books (Unclaimed ITC!)
    gstr2bInvoices.forEach((gInv, idx) => {
      if (!matched2bIndices.has(idx)) {
        reconciliationRows.push({
          id: `missing_busy_${idx}`,
          status: 'MISSING_IN_BUSY',
          statusLabel: 'Missing in BUSY Books',
          statusColor: '#3b82f6',
          statusBadge: 'badge-info',
          supplierName: gInv.supplierName,
          supplierGstin: gInv.supplierGstin,
          supplierMobile: '',
          invoiceNo: gInv.invoiceNo,
          invoiceDate: gInv.invoiceDate,
          bookTaxable: 0,
          portalTaxable: gInv.taxableValue,
          bookTax: 0,
          portalTax: gInv.totalTax,
          taxDifference: -gInv.totalTax,
          bookValue: 0,
          portalValue: gInv.invoiceValue,
          valueDifference: -gInv.invoiceValue,
          itcAvailable: gInv.itcAvailable || 'Y',
          pos: gInv.pos || '27',
          actionRecommended: 'Purchase bill not booked in BUSY. Enter invoice to claim eligible ITC.',
          canSendReminder: false
        });
      }
    });

    // 7. Calculate Summary Reconciliation Metrics
    const matched = reconciliationRows.filter(r => r.status === 'MATCHED');
    const missingIn2b = reconciliationRows.filter(r => r.status === 'MISSING_IN_2B');
    const taxMismatch = reconciliationRows.filter(r => r.status === 'TAX_MISMATCH');
    const missingInBusy = reconciliationRows.filter(r => r.status === 'MISSING_IN_BUSY');

    const totalBookTax = bookPurchases.reduce((acc, b) => acc + b.totalTax, 0);
    const totalBookValue = bookPurchases.reduce((acc, b) => acc + b.invoiceValue, 0);
    const totalBookTaxable = bookPurchases.reduce((acc, b) => acc + b.taxableValue, 0);

    const total2bTax = gstr2bInvoices.reduce((acc, g) => acc + g.totalTax, 0);
    const total2bValue = gstr2bInvoices.reduce((acc, g) => acc + g.invoiceValue, 0);
    const total2bTaxable = gstr2bInvoices.reduce((acc, g) => acc + g.taxableValue, 0);

    const safeClaimableItc = matched.reduce((acc, r) => acc + r.portalTax, 0);
    const atRiskItc = missingIn2b.reduce((acc, r) => acc + r.bookTax, 0);
    const unclaimedItc = missingInBusy.reduce((acc, r) => acc + r.portalTax, 0);

    const reconciliationScore = totalBookTax > 0 
      ? Math.round((safeClaimableItc / totalBookTax) * 100)
      : 100;

    return {
      period: {
        startDate: start.toISOString().split('T')[0],
        endDate: end.toISOString().split('T')[0],
        label: `${start.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}`
      },
      shopProfile: {
        gstin: shopGstin,
        name: shopName
      },
      metrics: {
        totalBookPurchasesCount: bookPurchases.length,
        totalBookTaxable: round2(totalBookTaxable),
        totalBookTax: round2(totalBookTax),
        totalBookValue: round2(totalBookValue),
        total2bInvoicesCount: gstr2bInvoices.length,
        total2bTaxable: round2(total2bTaxable),
        total2bTax: round2(total2bTax),
        total2bValue: round2(total2bValue),
        matchedCount: matched.length,
        matchedTax: round2(safeClaimableItc),
        missingIn2bCount: missingIn2b.length,
        missingIn2bTax: round2(atRiskItc),
        taxMismatchCount: taxMismatch.length,
        missingInBusyCount: missingInBusy.length,
        missingInBusyTax: round2(unclaimedItc),
        reconciliationScore
      },
      rows: reconciliationRows
    };
  }

  /**
   * Generates realistic sample GSTR-2B portal data based on SQLite purchases.
   * Enables instant 1-click preview without needing to log in to the GST Portal.
   */
  async generateSampleGstr2b({ startDate, endDate, month, fyId } = {}) {
    // 1. Fetch real purchases from SQLite
    let start, end;
    if (startDate && endDate) {
      start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
    } else if (month) {
      let y = new Date().getFullYear();
      let m = parseInt(month, 10);
      if (month.includes('-')) {
        const parts = month.split('-');
        y = parseInt(parts[0], 10);
        m = parseInt(parts[1], 10);
      }
      start = new Date(y, m - 1, 1, 0, 0, 0, 0);
      end = new Date(y, m, 0, 23, 59, 59, 999);
    } else {
      const now = new Date();
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    }

    const purchases = await prisma.voucher.findMany({
      where: {
        type: { contains: 'PURC' },
        date: { gte: start, lte: end }
      },
      include: { items: true, billSundries: true }
    });

    const accounts = await prisma.account.findMany();
    const accMap = new Map(accounts.map(a => [String(a.name).trim().toUpperCase(), a]));

    const gstr2bInvoices = [];

    // Simulate 75% matched, 15% missing in 2B, 10% tax mismatch
    purchases.forEach((p, idx) => {
      const acc = accMap.get(String(p.partyName || '').trim().toUpperCase());
      const gstin = acc?.gstNo || `27AABCU96${idx + 10}0A1Z5`;
      const invNo = p.refBillNo || p.vchNo || `INV-${p.id}`;

      // Leave 15% out to simulate vendor who hasn't filed GSTR-1
      if (idx % 6 === 0) {
        return;
      }

      let taxable = 0;
      p.items.forEach(itm => { taxable += Number(itm.amount) || 0; });
      let tax = round2(taxable * 0.18);
      let invVal = round2(p.totalAmt || (taxable + tax));

      // Introduce slight rounding difference on 10% of invoices to simulate tax mismatch
      if (idx % 7 === 0) {
        tax = round2(tax - 45); // Vendor filed lower tax!
        invVal = round2(taxable + tax);
      }

      gstr2bInvoices.push({
        source: 'GSTR2B',
        supplierGstin: gstin,
        supplierName: p.partyName || acc?.name || 'Vendor Partner',
        invoiceNo: invNo,
        normalizedInvoiceNo: normalizeInvoiceNo(invNo),
        invoiceDate: p.refBillDate || new Date(p.date).toLocaleDateString('en-GB').replace(/\//g, '-'),
        invoiceValue: invVal,
        taxableValue: taxable,
        cgst: round2(tax / 2),
        sgst: round2(tax / 2),
        igst: 0,
        totalTax: tax,
        pos: '27',
        reverseCharge: 'N',
        itcAvailable: 'Y',
        reason: '',
        rate: 18
      });
    });

    // Add 1 extra invoice present in GSTR-2B but missing in BUSY (Unclaimed credit!)
    gstr2bInvoices.push({
      source: 'GSTR2B',
      supplierGstin: '27AAACA5035G1Z1',
      supplierName: 'ARIES AGRO LIMITED',
      invoiceNo: 'S/NA/26-27/9981',
      normalizedInvoiceNo: normalizeInvoiceNo('S/NA/26-27/9981'),
      invoiceDate: '15-09-2026',
      invoiceValue: 18500,
      taxableValue: 15678,
      cgst: 1411,
      sgst: 1411,
      igst: 0,
      totalTax: 2822,
      pos: '27',
      reverseCharge: 'N',
      itcAvailable: 'Y',
      reason: '',
      rate: 18
    });

    // Perform reconciliation
    return this.reconcile({
      gstr2bInvoices,
      startDate,
      endDate,
      month,
      fyId
    });
  }

  /**
   * Dispatches WhatsApp Reminder to Vendor regarding Missing GSTR-2B Invoice
   */
  async sendVendorReminder({ supplierName, supplierGstin, invoiceNo, invoiceDate, invoiceValue, taxAmount, mobileNo }) {
    if (!mobileNo) {
      throw new Error('Supplier mobile number is missing. Please update account mobile number in BUSY.');
    }

    const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
    const defaultComp = await prisma.company.findFirst().catch(() => null);
    const shopName = syncSettings.shopName || syncSettings.companyName || defaultComp?.name || 'Our Company';
    const shopGstin = syncSettings.shopGstin || defaultComp?.gstin || '';

    const message = `*URGENT: GST Input Tax Credit (ITC) Filing Reminder*

Dear *${supplierName || 'Valued Vendor'}*,
Greetings from *${shopName}* (GSTIN: \`${shopGstin}\`).

During our monthly statutory GSTR-2B reconciliation, we noticed that your invoice has *NOT* yet been reflected on the GST Portal:

📄 *Invoice No:* ${invoiceNo}
📅 *Invoice Date:* ${invoiceDate || '—'}
💰 *Invoice Amount:* ₹${invoiceValue || 0}
🏛️ *Tax Credit (ITC):* ₹${taxAmount || 0}

⚠️ *Statutory Implication:*
Under Section 16(2)(aa) of the CGST Act, Input Tax Credit (ITC) cannot be claimed by buyers unless the supplier timely files it in GSTR-1 / IFF.

Kindly check your filing status and ensure this invoice is uploaded in your upcoming GSTR-1 return to prevent credit blockage.

Thank you for your prompt cooperation!
_${shopName}_`;

    const sendResult = await whatsappService.sendMessage(mobileNo, message, 'GSTR2B_REMINDER');

    return {
      success: true,
      recipient: mobileNo,
      supplierName,
      invoiceNo,
      message,
      sendResult
    };
  }

  /**
   * Generates a Multi-Sheet Excel Workbook of the Reconciliation Report
   */
  generateReconciliationExcel(reconResult) {
    const wb = xlsx.utils.book_new();

    // Sheet 1: Executive Summary
    const summaryData = [
      ['GSTR-2B INWARD PURCHASE RECONCILIATION REPORT'],
      ['Business Name', reconResult.shopProfile?.name || 'Shop'],
      ['GSTIN', reconResult.shopProfile?.gstin || '—'],
      ['Reconciliation Period', reconResult.period?.label || 'Period'],
      ['Generated On', new Date().toLocaleString('en-IN')],
      [],
      ['METRIC', 'PURCHASE REGISTER (BUSY BOOKS)', 'GSTR-2B (GST PORTAL)', 'VARIANCE / STATUS'],
      ['Total Inward Invoices Count', reconResult.metrics?.totalBookPurchasesCount || 0, reconResult.metrics?.total2bInvoicesCount || 0, '—'],
      ['Total Taxable Value (₹)', reconResult.metrics?.totalBookTaxable || 0, reconResult.metrics?.total2bTaxable || 0, round2((reconResult.metrics?.totalBookTaxable || 0) - (reconResult.metrics?.total2bTaxable || 0))],
      ['Total Input Tax Credit (₹)', reconResult.metrics?.totalBookTax || 0, reconResult.metrics?.total2bTax || 0, round2((reconResult.metrics?.totalBookTax || 0) - (reconResult.metrics?.total2bTax || 0))],
      ['Total Invoice Value (₹)', reconResult.metrics?.totalBookValue || 0, reconResult.metrics?.total2bValue || 0, round2((reconResult.metrics?.totalBookValue || 0) - (reconResult.metrics?.total2bValue || 0))],
      [],
      ['RECONCILIATION SUMMARY', 'COUNT', 'ITC AMOUNT (₹)', 'ACTION RECOMMENDED'],
      ['1. Matched ITC (100% Safe)', reconResult.metrics?.matchedCount || 0, reconResult.metrics?.matchedTax || 0, 'Claim safely in GSTR-3B Table 4(A)(5)'],
      ['2. Missing in GSTR-2B (At-Risk ITC)', reconResult.metrics?.missingIn2bCount || 0, reconResult.metrics?.missingIn2bTax || 0, 'Vendor hasn\'t filed GSTR-1. Send WhatsApp reminder.'],
      ['3. Tax / Value Mismatch', reconResult.metrics?.taxMismatchCount || 0, '—', 'Discrepancy between bill and portal. Request GSTR-1 amendment.'],
      ['4. Missing in BUSY Books (Unclaimed ITC)', reconResult.metrics?.missingInBusyCount || 0, reconResult.metrics?.missingInBusyTax || 0, 'Enter purchase bill in BUSY to claim eligible ITC.']
    ];
    const wsSummary = xlsx.utils.aoa_to_sheet(summaryData);
    xlsx.utils.book_append_sheet(wb, wsSummary, 'Recon Summary');

    // Helper to format rows
    const formatRows = rows => [
      ['Status', 'Supplier GSTIN', 'Supplier Name', 'Invoice No', 'Invoice Date', 'Book Taxable (₹)', 'Portal Taxable (₹)', 'Book Tax (₹)', 'Portal Tax (₹)', 'Tax Diff (₹)', 'Book Value (₹)', 'Portal Value (₹)', 'Action Recommended'],
      ...rows.map(r => [
        r.statusLabel,
        r.supplierGstin,
        r.supplierName,
        r.invoiceNo,
        r.invoiceDate,
        r.bookTaxable,
        r.portalTaxable,
        r.bookTax,
        r.portalTax,
        r.taxDifference,
        r.bookValue,
        r.portalValue,
        r.actionRecommended
      ])
    ];

    // Sheet 2: All Records
    const wsAll = xlsx.utils.aoa_to_sheet(formatRows(reconResult.rows || []));
    xlsx.utils.book_append_sheet(wb, wsAll, 'All Records');

    // Sheet 3: Missing in 2B (At Risk)
    const missingRows = (reconResult.rows || []).filter(r => r.status === 'MISSING_IN_2B');
    const wsMissing = xlsx.utils.aoa_to_sheet(formatRows(missingRows));
    xlsx.utils.book_append_sheet(wb, wsMissing, 'Missing in 2B (At-Risk)');

    // Sheet 4: Tax Mismatches
    const mismatchRows = (reconResult.rows || []).filter(r => r.status === 'TAX_MISMATCH');
    const wsMismatch = xlsx.utils.aoa_to_sheet(formatRows(mismatchRows));
    xlsx.utils.book_append_sheet(wb, wsMismatch, 'Tax Discrepancies');

    return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
  }
}

module.exports = new Gstr2bService();

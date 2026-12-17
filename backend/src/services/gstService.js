const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const xlsx = require('xlsx');

// Statutory Indian State Codes for GST
const STATE_CODES = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory'
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i;

function parseGstRateFromCategory(category) {
  if (!category || typeof category !== 'string') return 0;
  const lower = category.toLowerCase();
  if (lower.includes('nil') || lower.includes('exempt') || lower.includes('zero')) return 0;
  const match = category.match(/(\d+(?:\.\d+)?)\s*%/);
  if (match) return parseFloat(match[1]);
  if (lower.includes('18')) return 18;
  if (lower.includes('12')) return 12;
  if (lower.includes('5')) return 5;
  if (lower.includes('28')) return 28;
  return 0;
}

function resolveStateCodeAndName(gstin, fallbackCode = '27') {
  if (gstin && typeof gstin === 'string' && gstin.length >= 2) {
    const code = gstin.substring(0, 2);
    if (STATE_CODES[code]) {
      return { code, name: STATE_CODES[code] };
    }
  }
  return { code: fallbackCode, name: STATE_CODES[fallbackCode] || 'Maharashtra' };
}

function round2(num) {
  return Math.round((Number(num) || 0) * 100) / 100;
}

/**
 * Intelligent Party Account Resolver for BUSY Accounting Vouchers.
 * In BUSY:
 * - vch.accountCode is MasterCode1 (Debtor/Creditor/Party)
 * - vch.accountCode2 is MasterCode2 (Sales/Purchase internal ledger, e.g. 'Sales of INS')
 * - vch.partyName is the Party Display Name
 * This resolver guarantees registered B2B parties with statutory GSTINs are prioritized
 * and never shadowed by internal nominal sales/purchase accounts.
 */
function resolvePartyAccount(vch, accountMapByCode, accountMapByName) {
  const acc1 = vch.accountCode ? accountMapByCode.get(String(vch.accountCode).trim()) : null;
  const acc2 = vch.accountCode2 ? accountMapByCode.get(String(vch.accountCode2).trim()) : null;
  const accName = vch.partyName ? accountMapByName.get(String(vch.partyName).trim().toUpperCase()) : null;

  // 1. Priority 1: Any linked account holding a valid statutory GSTIN (>= 15 chars)
  if (acc1?.gstNo && acc1.gstNo.trim().length >= 15) return acc1;
  if (acc2?.gstNo && acc2.gstNo.trim().length >= 15) return acc2;
  if (accName?.gstNo && accName.gstNo.trim().length >= 15) return accName;

  // 2. Priority 2: Exclude nominal sales/purchase ledgers (e.g. parentGrp 'Sales Accounts', 'Purchase Accounts')
  const isInternalLedger = a => a?.parentGrp && (
    a.parentGrp.toLowerCase().includes('sale') || 
    a.parentGrp.toLowerCase().includes('purchase')
  );

  if (acc1 && !isInternalLedger(acc1)) return acc1;
  if (acc2 && !isInternalLedger(acc2)) return acc2;

  // 3. Fallback to party name match, acc1, or acc2
  return accName || acc1 || acc2 || null;
}

class GstService {
  /**
   * Resolve Period Dates based on inputs: month, quarter, or custom startDate/endDate
   */
  resolvePeriod({ fyId, startDate, endDate, month, quarter }) {
    let start, end, label, filingMonth;

    if (startDate && endDate) {
      start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      label = `${start.toLocaleDateString('en-IN')} - ${end.toLocaleDateString('en-IN')}`;
      filingMonth = `${String(end.getMonth() + 1).padStart(2, '0')}${end.getFullYear()}`;
      return { start, end, label, filingMonth };
    }

    const now = new Date();
    const currentYear = now.getFullYear();

    if (month) {
      // month format 'YYYY-MM' or 'MM'
      let y = currentYear;
      let m = parseInt(month, 10);
      if (month.includes('-')) {
        const parts = month.split('-');
        y = parseInt(parts[0], 10);
        m = parseInt(parts[1], 10);
      }
      start = new Date(y, m - 1, 1, 0, 0, 0, 0);
      end = new Date(y, m, 0, 23, 59, 59, 999);
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      label = `${monthNames[m - 1]} ${y}`;
      filingMonth = `${String(m).padStart(2, '0')}${y}`;
      return { start, end, label, filingMonth };
    }

    if (quarter) {
      // Q1 (Apr-Jun), Q2 (Jul-Sep), Q3 (Oct-Dec), Q4 (Jan-Mar)
      const qNum = parseInt(quarter.replace(/[^0-9]/g, ''), 10) || 1;
      let y = currentYear;
      let mStart = 3; // Apr
      let mEnd = 5;   // Jun
      if (qNum === 1) { mStart = 3; mEnd = 5; }
      else if (qNum === 2) { mStart = 6; mEnd = 8; }
      else if (qNum === 3) { mStart = 9; mEnd = 11; }
      else if (qNum === 4) { mStart = 0; mEnd = 2; y = currentYear; }
      
      start = new Date(y, mStart, 1, 0, 0, 0, 0);
      end = new Date(y, mEnd + 1, 0, 23, 59, 59, 999);
      label = `Q${qNum} (${start.toLocaleDateString('en-IN', { month: 'short' })} - ${end.toLocaleDateString('en-IN', { month: 'short' })} ${y})`;
      filingMonth = `${String(mEnd + 1).padStart(2, '0')}${y}`;
      return { start, end, label, filingMonth };
    }

    // Default to current month
    start = new Date(currentYear, now.getMonth(), 1, 0, 0, 0, 0);
    end = new Date(currentYear, now.getMonth() + 1, 0, 23, 59, 59, 999);
    label = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    filingMonth = `${String(now.getMonth() + 1).padStart(2, '0')}${currentYear}`;
    return { start, end, label, filingMonth };
  }

  /**
   * Main GST Aggregation Engine: GSTR-1, HSN, GSTR-3B, and Pre-Filing Audit
   */
  async getGstSummary(params = {}) {
    const { start, end, label, filingMonth } = this.resolvePeriod(params);

    // 1. Resolve Company & Shop GST Profile
    const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
    const defaultComp = await prisma.company.findFirst().catch(() => null);
    const shopGstin = (syncSettings.shopGstin || defaultComp?.gstin || '').trim().toUpperCase();
    const shopStateInfo = resolveStateCodeAndName(shopGstin, '27');
    const shopName = syncSettings.shopName || syncSettings.companyName || defaultComp?.name || 'Our Company';

    // 2. Fetch Vouchers in Period
    const voucherWhere = {
      date: {
        gte: start,
        lte: end
      }
    };
    if (params.fyId && params.fyId !== 'all' && params.fyId !== 'ALL') {
      voucherWhere.financialYearId = params.fyId;
    }

    const vouchers = await prisma.voucher.findMany({
      where: voucherWhere,
      include: {
        items: true,
        billSundries: true
      },
      orderBy: { date: 'asc' }
    });

    // 3. Preload all Accounts & Items for Fast In-Memory Lookup
    const accounts = await prisma.account.findMany({
      select: {
        masterCode: true,
        name: true,
        gstNo: true,
        panNo: true,
        address: true,
        parentGrp: true
      }
    });
    const accountMapByCode = new Map();
    const accountMapByName = new Map();
    accounts.forEach(acc => {
      if (acc.masterCode) accountMapByCode.set(String(acc.masterCode).trim(), acc);
      if (acc.name) accountMapByName.set(String(acc.name).trim().toUpperCase(), acc);
    });

    const items = await prisma.item.findMany({
      select: {
        itemCode: true,
        name: true,
        hsnCode: true,
        taxCategory: true,
        parentGrp: true
      }
    });
    const itemMap = new Map();
    items.forEach(itm => {
      if (itm.itemCode) itemMap.set(String(itm.itemCode).trim(), itm);
    });

    // Data Structures for GSTR-1
    const b2bInvoicesMap = new Map(); // key: recipient GSTIN
    const b2clInvoices = [];          // Inter-state unregistered > 2.5L
    const b2csMap = new Map();        // key: POS_Rate (e.g. 27_18)
    const cdnrList = [];              // Credit/Debit notes registered
    const cdnurList = [];             // Credit/Debit notes unregistered
    let nilRatedSupplies = {
      interStateReg: 0,
      intraStateReg: 0,
      interStateUnreg: 0,
      intraStateUnreg: 0,
      totalNilRated: 0
    };

    // Data Structures for HSN Summary (Table 12)
    const hsnMap = new Map(); // key: HSN code

    // Data Structures for GSTR-3B
    let gstr3bOutward = {
      taxableAmount: 0,
      igst: 0,
      cgst: 0,
      sgst: 0,
      cess: 0,
      totalTax: 0,
      nilExempt: 0
    };

    let gstr3bInwardItc = {
      taxableAmount: 0,
      igst: 0,
      cgst: 0,
      sgst: 0,
      cess: 0,
      totalTax: 0
    };

    // Document Issue Summary (Table 13)
    let docSummary = {
      invoices: { from: '', to: '', total: 0, cancelled: 0, net: 0 },
      creditNotes: { from: '', to: '', total: 0, cancelled: 0, net: 0 },
      debitNotes: { from: '', to: '', total: 0, cancelled: 0, net: 0 }
    };

    // Rate-wise Summary Tracker
    const rateWiseMap = new Map();
    [0, 5, 12, 18, 28].forEach(r => {
      rateWiseMap.set(r, {
        rate: r,
        rateLabel: `${r}% Slab`,
        outwardTaxable: 0, outwardCgst: 0, outwardSgst: 0, outwardIgst: 0, outwardTax: 0,
        inwardTaxable: 0, inwardCgst: 0, inwardSgst: 0, inwardIgst: 0, inwardTax: 0
      });
    });

    // Place of Supply Tracker
    const posMap = new Map();

    // Inward Vouchers Tracker
    let purchaseVouchersCount = 0;
    let debitNotesCount = 0;
    let debitTaxable = 0;
    let debitTax = 0;

    // Audit Issue Tracker
    const auditIssues = [];
    const seenInvoiceNumbers = new Set();
    const invoiceNumberSeries = [];

    // 4. Process Each Voucher
    for (const vch of vouchers) {
      const vchType = String(vch.type || '').toUpperCase();
      const isSales = vchType === 'SALES' || vchType.includes('SALE');
      const isPurchase = vchType === 'PURCHASE' || vchType.includes('PURC');
      const isCreditNote = vchType === 'CREDIT_NOTE' || vchType === 'SALES_RETURN';
      const isDebitNote = vchType === 'DEBIT_NOTE' || vchType === 'PURCHASE_RETURN';

      if (!isSales && !isPurchase && !isCreditNote && !isDebitNote) {
        continue;
      }

      // Resolve Party Account (ensuring customer account with GSTIN is prioritized over internal sales ledgers)
      const partyAcc = resolvePartyAccount(vch, accountMapByCode, accountMapByName);

      const rawGstin = (partyAcc?.gstNo || '').trim().toUpperCase();
      const isValidGstin = Boolean(rawGstin && GSTIN_REGEX.test(rawGstin));
      const hasGstinFormatIssue = Boolean(rawGstin && !GSTIN_REGEX.test(rawGstin));
      const isRegistered = Boolean(rawGstin && rawGstin.length >= 15);

      const partyStateInfo = resolveStateCodeAndName(rawGstin, shopStateInfo.code);
      const isInterState = partyStateInfo.code !== shopStateInfo.code;

      // Calculate voucher tax breakdown from line items and bill sundries
      let vchTaxableAmt = 0;
      let vchIgst = 0;
      let vchCgst = 0;
      let vchSgst = 0;
      let vchNilAmt = 0;

      // Extract taxes from bill sundries if present
      let sundryCgst = 0;
      let sundrySgst = 0;
      let sundryIgst = 0;

      if (vch.billSundries && vch.billSundries.length > 0) {
        for (const s of vch.billSundries) {
          const sName = String(s.name || '').toUpperCase();
          const amt = Number(s.amount) || 0;
          if (sName.includes('CGST')) sundryCgst += amt;
          else if (sName.includes('SGST')) sundrySgst += amt;
          else if (sName.includes('IGST')) sundryIgst += amt;
        }
      }

      const hasSundryTaxes = (sundryCgst + sundrySgst + sundryIgst) > 0;

      // Process Line Items for HSN and Tax computation
      const lineItemsDetail = [];

      for (const itm of vch.items) {
        const itemInfo = itm.itemCode ? itemMap.get(String(itm.itemCode).trim()) : null;
        const hsnCode = (itemInfo?.hsnCode || '38089290').trim();
        const taxRate = parseGstRateFromCategory(itemInfo?.taxCategory);
        const itemAmt = Number(itm.amount) || 0;
        const qty = Number(itm.qty) || 0;
        const itemName = itemInfo?.name || 'Item';
        const uqc = 'NOS'; // Unit Quantity Code

        // Missing HSN Audit check for Outward sales
        if (isSales && (!itemInfo?.hsnCode || itemInfo.hsnCode.trim().length < 2)) {
          auditIssues.push({
            id: `hsn_${vch.id}_${itm.id}`,
            voucherId: vch.id,
            voucherNo: vch.vchNo || '—',
            date: vch.date,
            partyName: vch.partyName || partyAcc?.name || 'Customer',
            amount: itemAmt,
            type: 'MISSING_HSN',
            severity: 'WARNING',
            description: `Item "${itemName}" is missing statutory HSN/SAC code.`,
            suggestion: `Update HSN code for "${itemName}" in Item Master in BUSY.`
          });
        }

        let itemTaxable = 0;
        let itemTax = 0;

        if (taxRate === 0) {
          itemTaxable = itemAmt;
          itemTax = 0;
          vchNilAmt += itemTaxable;
        } else {
          // If bill sundries exist, item amount is typically taxable
          if (hasSundryTaxes) {
            itemTaxable = itemAmt;
            itemTax = round2(itemTaxable * (taxRate / 100));
          } else {
            // Tax-inclusive POS bills: Taxable = Gross / (1 + Rate/100)
            itemTaxable = round2(itemAmt / (1 + (taxRate / 100)));
            itemTax = round2(itemAmt - itemTaxable);
          }
        }

        vchTaxableAmt += itemTaxable;

        let itemIgst = 0;
        let itemCgst = 0;
        let itemSgst = 0;

        if (isInterState) {
          itemIgst = itemTax;
        } else {
          itemCgst = round2(itemTax / 2);
          itemSgst = round2(itemTax / 2);
        }

        vchIgst += itemIgst;
        vchCgst += itemCgst;
        vchSgst += itemSgst;

        lineItemsDetail.push({
          hsnCode,
          itemName,
          qty,
          uqc,
          rate: taxRate,
          taxableValue: itemTaxable,
          igst: itemIgst,
          cgst: itemCgst,
          sgst: itemSgst,
          totalTax: itemTax,
          totalValue: itemAmt
        });

        // Accumulate into Rate-wise summary
        if (!rateWiseMap.has(taxRate)) {
          rateWiseMap.set(taxRate, {
            rate: taxRate,
            rateLabel: `${taxRate}% Slab`,
            outwardTaxable: 0, outwardCgst: 0, outwardSgst: 0, outwardIgst: 0, outwardTax: 0,
            inwardTaxable: 0, inwardCgst: 0, inwardSgst: 0, inwardIgst: 0, inwardTax: 0
          });
        }
        const rwRow = rateWiseMap.get(taxRate);
        if (isSales) {
          rwRow.outwardTaxable += itemTaxable;
          rwRow.outwardCgst += itemCgst;
          rwRow.outwardSgst += itemSgst;
          rwRow.outwardIgst += itemIgst;
          rwRow.outwardTax += itemTax;
        } else if (isCreditNote) {
          rwRow.outwardTaxable -= itemTaxable;
          rwRow.outwardCgst -= itemCgst;
          rwRow.outwardSgst -= itemSgst;
          rwRow.outwardIgst -= itemIgst;
          rwRow.outwardTax -= itemTax;
        } else if (isPurchase) {
          rwRow.inwardTaxable += itemTaxable;
          rwRow.inwardCgst += itemCgst;
          rwRow.inwardSgst += itemSgst;
          rwRow.inwardIgst += itemIgst;
          rwRow.inwardTax += itemTax;
        } else if (isDebitNote) {
          rwRow.inwardTaxable -= itemTaxable;
          rwRow.inwardCgst -= itemCgst;
          rwRow.inwardSgst -= itemSgst;
          rwRow.inwardIgst -= itemIgst;
          rwRow.inwardTax -= itemTax;
        }

        // Accumulate into HSN Summary (for Sales & Credit Notes)
        if (isSales || isCreditNote) {
          const mult = isCreditNote ? -1 : 1;
          const hsnKey = `${hsnCode}_${taxRate}`;
          if (!hsnMap.has(hsnKey)) {
            hsnMap.set(hsnKey, {
              hsnCode,
              description: itemName,
              uqc,
              rate: taxRate,
              totalQty: 0,
              totalValue: 0,
              taxableValue: 0,
              igst: 0,
              cgst: 0,
              sgst: 0,
              totalTax: 0
            });
          }
          const hRow = hsnMap.get(hsnKey);
          hRow.totalQty += mult * qty;
          hRow.totalValue += mult * itemAmt;
          hRow.taxableValue += mult * itemTaxable;
          hRow.igst += mult * itemIgst;
          hRow.cgst += mult * itemCgst;
          hRow.sgst += mult * itemSgst;
          hRow.totalTax += mult * itemTax;
        }
      }

      // If sundry taxes exist, use precise billed taxes
      if (hasSundryTaxes) {
        vchCgst = sundryCgst;
        vchSgst = sundrySgst;
        vchIgst = sundryIgst;
      }

      const totalVchTax = round2(vchIgst + vchCgst + vchSgst);
      const totalInvoiceValue = round2(vchTaxableAmt + totalVchTax + vchNilAmt);

      // Pre-filing Audit Checks
      if (vch.vchNo) {
        if (seenInvoiceNumbers.has(vch.vchNo)) {
          auditIssues.push({
            id: `dup_${vch.id}`,
            voucherId: vch.id,
            voucherNo: vch.vchNo,
            date: vch.date,
            partyName: vch.partyName || partyAcc?.name || 'Customer',
            amount: vch.totalAmt,
            type: 'DUPLICATE_INVOICE_NO',
            severity: 'CRITICAL',
            description: `Duplicate Invoice Number "${vch.vchNo}" detected in period.`,
            suggestion: 'Ensure invoice numbers are unique per financial year.'
          });
        } else {
          seenInvoiceNumbers.add(vch.vchNo);
          invoiceNumberSeries.push(vch.vchNo);
        }
      }

      // Check Invalid GSTIN format
      if (hasGstinFormatIssue) {
        auditIssues.push({
          id: `gstin_fmt_${vch.id}`,
          voucherId: vch.id,
          voucherNo: vch.vchNo || '—',
          date: vch.date,
          partyName: vch.partyName || partyAcc?.name || 'Customer',
          amount: vch.totalAmt,
          type: 'INVALID_GSTIN',
          severity: 'CRITICAL',
          description: `Party "${vch.partyName || partyAcc?.name}" has invalid GSTIN "${rawGstin}".`,
          suggestion: 'Update party with a valid 15-digit statutory GSTIN (e.g. 27AAAAA0000A1Z5).'
        });
      }

      // Check Missing GSTIN on B2B / High Value Deals
      const isCorporateGroup = partyAcc?.parentGrp && ['COMPANY', 'DEALERS', 'SUNDRY DEBTORS'].some(g => String(partyAcc.parentGrp).toUpperCase().includes(g));
      if (isSales && !rawGstin && isCorporateGroup && totalInvoiceValue > 100000) {
        auditIssues.push({
          id: `missing_gstin_${vch.id}`,
          voucherId: vch.id,
          voucherNo: vch.vchNo || '—',
          date: vch.date,
          partyName: vch.partyName || partyAcc?.name || 'Customer',
          amount: vch.totalAmt,
          type: 'MISSING_GSTIN',
          severity: 'WARNING',
          description: `High-value corporate sales voucher (₹${round2(totalInvoiceValue)}) has no customer GSTIN.`,
          suggestion: 'If the customer is registered, update their GSTIN in BUSY Account Master to claim B2B input.'
        });
      }

      // Check State Code Mismatch
      if (rawGstin && isValidGstin && vch.address) {
        const addrLower = vch.address.toLowerCase();
        if (partyStateInfo.code === '27' && (addrLower.includes('gujarat') || addrLower.includes('indore') || addrLower.includes('bhopal'))) {
          auditIssues.push({
            id: `state_mismatch_${vch.id}`,
            voucherId: vch.id,
            voucherNo: vch.vchNo || '—',
            date: vch.date,
            partyName: vch.partyName || partyAcc?.name || 'Customer',
            amount: vch.totalAmt,
            type: 'STATE_MISMATCH',
            severity: 'WARNING',
            description: `GSTIN starts with ${partyStateInfo.code} (Maharashtra), but address indicates an inter-state location.`,
            suggestion: 'Verify Place of Supply (POS) and recipient state.'
          });
        }
      }

      // Check Tax Discrepancy (> ₹2 difference between totalAmt and calculated taxable + tax)
      if (Math.abs(vch.totalAmt - totalInvoiceValue) > 5) {
        auditIssues.push({
          id: `tax_diff_${vch.id}`,
          voucherId: vch.id,
          voucherNo: vch.vchNo || '—',
          date: vch.date,
          partyName: vch.partyName || partyAcc?.name || 'Customer',
          amount: vch.totalAmt,
          type: 'TAX_CALC_DISCREPANCY',
          severity: 'WARNING',
          description: `Billed Total (₹${round2(vch.totalAmt)}) differs from item taxable + tax sum (₹${totalInvoiceValue}).`,
          suggestion: 'Check for unmapped bill sundries, rounding adjustments, or extra discounts.'
        });
      }

      // ─── CLASSIFY VOUCHER INTO GSTR-1 & GSTR-3B ──────────────────────

      if (isSales) {
        docSummary.invoices.total++;

        // Add to GSTR-3B Outward
        gstr3bOutward.taxableAmount += vchTaxableAmt;
        gstr3bOutward.igst += vchIgst;
        gstr3bOutward.cgst += vchCgst;
        gstr3bOutward.sgst += vchSgst;
        gstr3bOutward.nilExempt += vchNilAmt;
        gstr3bOutward.totalTax += totalVchTax;

        // Accumulate into Place of Supply (POS) map
        const pCode = partyStateInfo.code;
        if (!posMap.has(pCode)) {
          posMap.set(pCode, {
            code: pCode,
            name: partyStateInfo.name,
            isInterState,
            taxableValue: 0,
            cgst: 0,
            sgst: 0,
            igst: 0,
            totalTax: 0,
            invoiceCount: 0
          });
        }
        const pPos = posMap.get(pCode);
        pPos.taxableValue += vchTaxableAmt;
        pPos.cgst += vchCgst;
        pPos.sgst += vchSgst;
        pPos.igst += vchIgst;
        pPos.totalTax += totalVchTax;
        pPos.invoiceCount++;

        if (isRegistered && isValidGstin) {
          // B2B Invoice
          if (!b2bInvoicesMap.has(rawGstin)) {
            b2bInvoicesMap.set(rawGstin, {
              recipientGstin: rawGstin,
              recipientName: partyAcc?.name || vch.partyName || 'Registered Buyer',
              pos: `${partyStateInfo.code}-${partyStateInfo.name}`,
              invoices: []
            });
          }
          b2bInvoicesMap.get(rawGstin).invoices.push({
            id: vch.id,
            vchNo: vch.vchNo || `VCH-${vch.id}`,
            date: vch.date,
            totalAmt: totalInvoiceValue,
            taxableValue: vchTaxableAmt,
            igst: vchIgst,
            cgst: vchCgst,
            sgst: vchSgst,
            totalTax: totalVchTax,
            pos: `${partyStateInfo.code}-${partyStateInfo.name}`,
            reverseCharge: 'N',
            invType: 'R',
            items: lineItemsDetail
          });
        } else if (isInterState && totalInvoiceValue > 250000) {
          // B2C Large (Inter-state unregistered > 2.5L)
          b2clInvoices.push({
            id: vch.id,
            vchNo: vch.vchNo || `VCH-${vch.id}`,
            date: vch.date,
            totalAmt: totalInvoiceValue,
            pos: `${partyStateInfo.code}-${partyStateInfo.name}`,
            taxableValue: vchTaxableAmt,
            igst: vchIgst,
            rate: lineItemsDetail[0]?.rate || 18,
            partyName: vch.partyName || 'Consumer'
          });
        } else {
          // B2C Small (Consolidated by POS and Rate)
          for (const item of lineItemsDetail) {
            const b2csKey = `${partyStateInfo.code}_${item.rate}`;
            if (!b2csMap.has(b2csKey)) {
              b2csMap.set(b2csKey, {
                pos: `${partyStateInfo.code}-${partyStateInfo.name}`,
                rate: item.rate,
                taxableValue: 0,
                igst: 0,
                cgst: 0,
                sgst: 0,
                cess: 0,
                type: 'OE' // Other than E-Commerce
              });
            }
            const bRow = b2csMap.get(b2csKey);
            bRow.taxableValue += item.taxableValue;
            bRow.igst += item.igst;
            bRow.cgst += item.cgst;
            bRow.sgst += item.sgst;
          }
        }

        // Nil Rated classification
        if (vchNilAmt > 0) {
          nilRatedSupplies.totalNilRated += vchNilAmt;
          if (isRegistered) {
            if (isInterState) nilRatedSupplies.interStateReg += vchNilAmt;
            else nilRatedSupplies.intraStateReg += vchNilAmt;
          } else {
            if (isInterState) nilRatedSupplies.interStateUnreg += vchNilAmt;
            else nilRatedSupplies.intraStateUnreg += vchNilAmt;
          }
        }
      } else if (isCreditNote) {
        docSummary.creditNotes.total++;

        // Deduct from GSTR-3B Outward
        gstr3bOutward.taxableAmount -= vchTaxableAmt;
        gstr3bOutward.igst -= vchIgst;
        gstr3bOutward.cgst -= vchCgst;
        gstr3bOutward.sgst -= vchSgst;
        gstr3bOutward.totalTax -= totalVchTax;

        const noteObj = {
          id: vch.id,
          recipientGstin: rawGstin || 'UNREGISTERED',
          recipientName: partyAcc?.name || vch.partyName || 'Customer',
          noteNo: vch.vchNo || `CRN-${vch.id}`,
          noteDate: vch.date,
          noteType: 'C', // C for Credit Note
          originalInvoiceNo: vch.refBillNo || 'REF-PREV',
          originalInvoiceDate: vch.refBillDate || vch.date,
          noteValue: totalInvoiceValue,
          taxableValue: vchTaxableAmt,
          igst: vchIgst,
          cgst: vchCgst,
          sgst: vchSgst,
          pos: `${partyStateInfo.code}-${partyStateInfo.name}`
        };

        if (isRegistered && isValidGstin) {
          cdnrList.push(noteObj);
        } else {
          cdnurList.push(noteObj);
        }
      } else if (isPurchase) {
        purchaseVouchersCount++;
        // GSTR-3B Table 4: Eligible Input Tax Credit (ITC)
        gstr3bInwardItc.taxableAmount += vchTaxableAmt;
        gstr3bInwardItc.igst += vchIgst;
        gstr3bInwardItc.cgst += vchCgst;
        gstr3bInwardItc.sgst += vchSgst;
        gstr3bInwardItc.totalTax += totalVchTax;
      } else if (isDebitNote) {
        debitNotesCount++;
        debitTaxable += vchTaxableAmt;
        debitTax += totalVchTax;
        docSummary.debitNotes.total++;
        // Purchase return / Debit note reduces Eligible ITC
        gstr3bInwardItc.taxableAmount -= vchTaxableAmt;
        gstr3bInwardItc.igst -= vchIgst;
        gstr3bInwardItc.cgst -= vchCgst;
        gstr3bInwardItc.sgst -= vchSgst;
        gstr3bInwardItc.totalTax -= totalVchTax;
      }
    }

    // Set Document Range Series
    if (invoiceNumberSeries.length > 0) {
      docSummary.invoices.from = invoiceNumberSeries[0];
      docSummary.invoices.to = invoiceNumberSeries[invoiceNumberSeries.length - 1];
    }
    docSummary.invoices.net = docSummary.invoices.total - docSummary.invoices.cancelled;
    docSummary.creditNotes.net = docSummary.creditNotes.total - docSummary.creditNotes.cancelled;
    docSummary.debitNotes.net = docSummary.debitNotes.total - docSummary.debitNotes.cancelled;

    // Convert B2B map to array
    const b2bArray = Array.from(b2bInvoicesMap.values()).map(party => {
      let partyTaxable = 0;
      let partyTax = 0;
      let partyTotal = 0;
      party.invoices.forEach(inv => {
        partyTaxable += inv.taxableValue;
        partyTax += inv.totalTax;
        partyTotal += inv.totalAmt;
      });
      return {
        ...party,
        invoiceCount: party.invoices.length,
        totalTaxable: round2(partyTaxable),
        totalTax: round2(partyTax),
        totalAmount: round2(partyTotal)
      };
    });

    // Convert B2CS map to array
    const b2csArray = Array.from(b2csMap.values()).map(r => ({
      ...r,
      taxableValue: round2(r.taxableValue),
      igst: round2(r.igst),
      cgst: round2(r.cgst),
      sgst: round2(r.sgst),
      totalTax: round2(r.igst + r.cgst + r.sgst)
    }));

    // Convert HSN map to array
    const hsnArray = Array.from(hsnMap.values()).map(h => ({
      ...h,
      totalQty: round2(h.totalQty),
      totalValue: round2(h.totalValue),
      taxableValue: round2(h.taxableValue),
      igst: round2(h.igst),
      cgst: round2(h.cgst),
      sgst: round2(h.sgst),
      totalTax: round2(h.totalTax)
    }));

    // Round GSTR-3B values
    const roundGstr3b = obj => ({
      taxableAmount: round2(obj.taxableAmount),
      igst: round2(obj.igst),
      cgst: round2(obj.cgst),
      sgst: round2(obj.sgst),
      cess: round2(obj.cess),
      totalTax: round2(obj.totalTax),
      ...(obj.nilExempt !== undefined ? { nilExempt: round2(obj.nilExempt) } : {})
    });

    const finalOutward3B = roundGstr3b(gstr3bOutward);
    const finalInwardItc = roundGstr3b(gstr3bInwardItc);

    // GSTR-3B Net Liability vs ITC Offset Comparison
    // Rule: IGST credit offsets IGST, then CGST/SGST. CGST credit offsets CGST/IGST. SGST offsets SGST/IGST.
    const netIgst = round2(finalOutward3B.igst - finalInwardItc.igst);
    const netCgst = round2(finalOutward3B.cgst - finalInwardItc.cgst);
    const netSgst = round2(finalOutward3B.sgst - finalInwardItc.sgst);
    const netTotalLiability = round2(finalOutward3B.totalTax - finalInwardItc.totalTax);

    const comparison = {
      igst: { outward: finalOutward3B.igst, itc: finalInwardItc.igst, netPayable: Math.max(0, netIgst), excessItc: Math.max(0, -netIgst) },
      cgst: { outward: finalOutward3B.cgst, itc: finalInwardItc.cgst, netPayable: Math.max(0, netCgst), excessItc: Math.max(0, -netCgst) },
      sgst: { outward: finalOutward3B.sgst, itc: finalInwardItc.sgst, netPayable: Math.max(0, netSgst), excessItc: Math.max(0, -netSgst) },
      total: {
        outwardTax: finalOutward3B.totalTax,
        eligibleItc: finalInwardItc.totalTax,
        netCashPayable: Math.max(0, netTotalLiability),
        excessItcCarryForward: Math.max(0, -netTotalLiability),
        isPayable: netTotalLiability > 0
      }
    };

    // Calculate Audit Health Score
    const totalProcessedVouchers = vouchers.length || 1;
    const criticalIssuesCount = auditIssues.filter(i => i.severity === 'CRITICAL').length;
    const warningIssuesCount = auditIssues.filter(i => i.severity === 'WARNING').length;
    const auditScore = Math.max(60, Math.min(100, Math.round(100 - (criticalIssuesCount * 5) - (warningIssuesCount * 1.5))));

    // Calculate Grand Totals
    let totalB2bVal = 0;
    let b2bTotalTaxable = 0, b2bTotalIgst = 0, b2bTotalCgst = 0, b2bTotalSgst = 0, b2bTotalTax = 0;
    b2bArray.forEach(p => { 
      totalB2bVal += p.totalAmount;
      p.invoices.forEach(inv => {
        b2bTotalTaxable += inv.taxableValue || 0;
        b2bTotalIgst += inv.igst || 0;
        b2bTotalCgst += inv.cgst || 0;
        b2bTotalSgst += inv.sgst || 0;
        b2bTotalTax += inv.totalTax || 0;
      });
    });

    let totalB2csVal = 0;
    let b2csTotalTaxable = 0, b2csTotalIgst = 0, b2csTotalCgst = 0, b2csTotalSgst = 0, b2csTotalTax = 0;
    b2csArray.forEach(p => { 
      totalB2csVal += p.taxableValue + p.totalTax;
      b2csTotalTaxable += p.taxableValue || 0;
      b2csTotalIgst += p.igst || 0;
      b2csTotalCgst += p.cgst || 0;
      b2csTotalSgst += p.sgst || 0;
      b2csTotalTax += p.totalTax || 0;
    });

    let totalB2clVal = 0;
    let b2clTotalTaxable = 0, b2clTotalIgst = 0;
    b2clInvoices.forEach(p => { 
      totalB2clVal += p.totalAmt;
      b2clTotalTaxable += p.taxableValue || 0;
      b2clTotalIgst += p.igst || 0;
    });

    let cdnrTotalTaxable = 0, cdnrTotalTax = 0, cdnrTotalVal = 0;
    cdnrList.forEach(c => {
      cdnrTotalTaxable += c.taxableValue || 0;
      cdnrTotalTax += (c.igst + c.cgst + c.sgst) || 0;
      cdnrTotalVal += c.noteValue || 0;
    });

    let cdnurTotalTaxable = 0, cdnurTotalTax = 0, cdnurTotalVal = 0;
    cdnurList.forEach(c => {
      cdnurTotalTaxable += c.taxableValue || 0;
      cdnurTotalTax += (c.igst + c.cgst + c.sgst) || 0;
      cdnurTotalVal += c.noteValue || 0;
    });

    // Rate-wise Summary Array
    const rateWiseSummary = Array.from(rateWiseMap.values())
      .map(rw => ({
        ...rw,
        outwardTaxable: round2(rw.outwardTaxable),
        outwardCgst: round2(rw.outwardCgst),
        outwardSgst: round2(rw.outwardSgst),
        outwardIgst: round2(rw.outwardIgst),
        outwardTax: round2(rw.outwardTax),
        inwardTaxable: round2(rw.inwardTaxable),
        inwardCgst: round2(rw.inwardCgst),
        inwardSgst: round2(rw.inwardSgst),
        inwardIgst: round2(rw.inwardIgst),
        inwardTax: round2(rw.inwardTax),
        netTaxable: round2(rw.outwardTaxable - rw.inwardTaxable),
        netTax: round2(rw.outwardTax - rw.inwardTax)
      }))
      .filter(rw => (rw.outwardTaxable !== 0 || rw.inwardTaxable !== 0 || [0, 5, 12, 18, 28].includes(rw.rate)))
      .sort((a, b) => a.rate - b.rate);

    // POS Summary Array
    const posSummary = Array.from(posMap.values())
      .map(p => ({
        ...p,
        taxableValue: round2(p.taxableValue),
        cgst: round2(p.cgst),
        sgst: round2(p.sgst),
        igst: round2(p.igst),
        totalTax: round2(p.totalTax)
      }))
      .sort((a, b) => b.taxableValue - a.taxableValue);

    const b2bInvoicesCount = b2bArray.reduce((acc, p) => acc + p.invoiceCount, 0);

    // Consolidated GST Executive Summary
    const gstSummaryData = {
      period: { start, end, label, filingMonth },
      shop: {
        gstin: shopGstin,
        name: shopName,
        stateCode: shopStateInfo.code,
        stateName: shopStateInfo.name
      },
      outward: {
        b2b: {
          table: '4A, 4B, 4C, 6B, 6C',
          label: 'B2B Invoices',
          count: b2bInvoicesCount,
          partiesCount: b2bArray.length,
          taxable: round2(b2bTotalTaxable),
          cgst: round2(b2bTotalCgst),
          sgst: round2(b2bTotalSgst),
          igst: round2(b2bTotalIgst),
          tax: round2(b2bTotalTax),
          total: round2(totalB2bVal)
        },
        b2cl: {
          table: '5A, 5B',
          label: 'B2C Large (> 2.5L Inter-state)',
          count: b2clInvoices.length,
          taxable: round2(b2clTotalTaxable),
          cgst: 0,
          sgst: 0,
          igst: round2(b2clTotalIgst),
          tax: round2(b2clTotalIgst),
          total: round2(totalB2clVal)
        },
        b2cs: {
          table: '7',
          label: 'B2C Small (Retail / Intra-state)',
          count: Math.max(0, docSummary.invoices.total - b2bInvoicesCount - b2clInvoices.length),
          ratesCount: b2csArray.length,
          taxable: round2(b2csTotalTaxable),
          cgst: round2(b2csTotalCgst),
          sgst: round2(b2csTotalSgst),
          igst: round2(b2csTotalIgst),
          tax: round2(b2csTotalTax),
          total: round2(totalB2csVal)
        },
        cdnr: {
          table: '9B',
          label: 'Credit / Debit Notes (Registered)',
          count: cdnrList.length,
          taxable: round2(cdnrTotalTaxable),
          tax: round2(cdnrTotalTax),
          total: round2(cdnrTotalVal)
        },
        cdnur: {
          table: '9B',
          label: 'Credit / Debit Notes (Unregistered)',
          count: cdnurList.length,
          taxable: round2(cdnurTotalTaxable),
          tax: round2(cdnurTotalTax),
          total: round2(cdnurTotalVal)
        },
        nil: {
          table: '8',
          label: 'Nil Rated / Exempt Supplies',
          totalNil: round2(nilRatedSupplies.totalNilRated)
        },
        total: {
          table: 'Table 3.1',
          label: 'Total Outward Supplies',
          taxable: finalOutward3B.taxableAmount,
          cgst: finalOutward3B.cgst,
          sgst: finalOutward3B.sgst,
          igst: finalOutward3B.igst,
          tax: finalOutward3B.totalTax,
          total: round2(finalOutward3B.taxableAmount + finalOutward3B.totalTax + (finalOutward3B.nilExempt || 0))
        }
      },
      inward: {
        itcAvailable: {
          table: '4(A)(5)',
          label: 'All Other ITC (Purchases)',
          count: purchaseVouchersCount,
          taxable: finalInwardItc.taxableAmount,
          cgst: finalInwardItc.cgst,
          sgst: finalInwardItc.sgst,
          igst: finalInwardItc.igst,
          tax: finalInwardItc.totalTax
        },
        itcReversed: {
          table: '4(B)',
          label: 'ITC Reversed / Debit Notes',
          count: debitNotesCount,
          taxable: round2(debitTaxable),
          tax: round2(debitTax)
        },
        netItc: {
          table: '4(C)',
          label: 'Net ITC Available (4A - 4B)',
          taxable: finalInwardItc.taxableAmount,
          cgst: finalInwardItc.cgst,
          sgst: finalInwardItc.sgst,
          igst: finalInwardItc.igst,
          tax: finalInwardItc.totalTax
        }
      },
      settlement: comparison,
      rateWise: rateWiseSummary,
      posSummary,
      hsnCount: hsnArray.length,
      docSummary
    };

    return {
      period: {
        start,
        end,
        label,
        filingMonth
      },
      shopProfile: {
        gstin: shopGstin,
        name: shopName,
        stateCode: shopStateInfo.code,
        stateName: shopStateInfo.name
      },
      metrics: {
        totalOutwardTaxable: finalOutward3B.taxableAmount,
        totalOutwardTax: finalOutward3B.totalTax,
        totalInwardTaxable: finalInwardItc.taxableAmount,
        totalEligibleItc: finalInwardItc.totalTax,
        netTaxPayable: comparison.total.netCashPayable,
        excessItcBalance: comparison.total.excessItcCarryForward,
        totalB2bAmount: round2(totalB2bVal),
        totalB2cAmount: round2(totalB2csVal + totalB2clVal),
        b2bCount: b2bInvoicesCount,
        b2csCount: b2csArray.length,
        b2clCount: b2clInvoices.length,
        cdnrCount: cdnrList.length,
        cdnurCount: cdnurList.length,
        hsnCount: hsnArray.length,
        auditScore
      },
      gstSummary: gstSummaryData,
      rateWiseSummary,
      posSummary,
      gstr1: {
        b2b: b2bArray,
        b2cl: b2clInvoices,
        b2cs: b2csArray,
        cdnr: cdnrList,
        cdnur: cdnurList,
        nilRated: nilRatedSupplies,
        docSummary
      },
      hsnSummary: hsnArray,
      gstr3b: {
        table31: finalOutward3B,
        table4: finalInwardItc,
        comparison
      },
      audit: {
        score: auditScore,
        totalIssues: auditIssues.length,
        criticalCount: criticalIssuesCount,
        warningCount: warningIssuesCount,
        issues: auditIssues
      }
    };
  }

  /**
   * Generate Government-Compliant GSTR-1 JSON Payload
   * Follows the GSTN Portal GSTR-1 Offline Tool specification
   */
  async generateGstr1Json(params = {}) {
    const summary = await this.getGstSummary(params);
    const { shopProfile, period, gstr1, hsnSummary } = summary;

    const payload = {
      gstin: shopProfile.gstin,
      fp: period.filingMonth,
      version: 'GSTR1_V1.0',
      hash: 'hash',
      cur_gt: summary.metrics.totalOutwardTaxable + summary.metrics.totalOutwardTax,
      gt: summary.metrics.totalOutwardTaxable + summary.metrics.totalOutwardTax,
      b2b: gstr1.b2b.map(party => ({
        ctin: party.recipientGstin,
        inv: party.invoices.map(inv => ({
          inum: String(inv.vchNo),
          idt: new Date(inv.date).toLocaleDateString('en-GB').replace(/\//g, '-'),
          val: inv.totalAmt,
          pos: inv.pos.split('-')[0],
          rchrg: inv.reverseCharge,
          inv_typ: inv.invType,
          itms: (inv.items || []).map((itm, idx) => ({
            num: idx + 1,
            itm_det: {
              rt: itm.rate,
              txval: itm.taxableValue,
              iamt: itm.igst,
              camt: itm.cgst,
              samt: itm.sgst,
              csamt: 0
            }
          }))
        }))
      })),
      b2cl: gstr1.b2cl.map(b => ({
        pos: b.pos.split('-')[0],
        inv: [{
          inum: String(b.vchNo),
          idt: new Date(b.date).toLocaleDateString('en-GB').replace(/\//g, '-'),
          val: b.totalAmt,
          itms: [{
            num: 1,
            itm_det: {
              rt: b.rate,
              txval: b.taxableValue,
              iamt: b.igst,
              csamt: 0
            }
          }]
        }]
      })),
      b2cs: gstr1.b2cs.map(b => ({
        sply_ty: b.igst > 0 ? 'INTER' : 'INTRA',
        pos: b.pos.split('-')[0],
        typ: b.type,
        rt: b.rate,
        txval: b.taxableValue,
        iamt: b.igst,
        camt: b.cgst,
        samt: b.sgst,
        csamt: 0
      })),
      cdnr: gstr1.cdnr.map(c => ({
        ctin: c.recipientGstin,
        nt: [{
          ntty: c.noteType,
          nt_num: c.noteNo,
          nt_dt: new Date(c.noteDate).toLocaleDateString('en-GB').replace(/\//g, '-'),
          inum: c.originalInvoiceNo,
          idt: new Date(c.originalInvoiceDate).toLocaleDateString('en-GB').replace(/\//g, '-'),
          val: c.noteValue,
          itms: [{
            num: 1,
            itm_det: {
              rt: 18,
              txval: c.taxableValue,
              iamt: c.igst,
              camt: c.cgst,
              samt: c.sgst,
              csamt: 0
            }
          }]
        }]
      })),
      nil: {
        inv: [{
          nil_amt: gstr1.nilRated.interStateReg,
          expt_amt: 0,
          ngsup_amt: 0,
          sply_ty: 'INTRAB2B'
        }, {
          nil_amt: gstr1.nilRated.intraStateUnreg,
          expt_amt: 0,
          ngsup_amt: 0,
          sply_ty: 'INTRAB2C'
        }]
      },
      hsn: {
        data: hsnSummary.map((h, idx) => ({
          num: idx + 1,
          hsn_sc: h.hsnCode,
          desc: h.description,
          uqc: h.uqc,
          qty: h.totalQty,
          val: h.totalValue,
          txval: h.taxableValue,
          iamt: h.igst,
          camt: h.cgst,
          samt: h.sgst,
          csamt: 0
        }))
      },
      doc_issue: {
        doc_det: [{
          doc_num: 1,
          doc_typ: 'Invoices for outward supply',
          from: gstr1.docSummary.invoices.from,
          to: gstr1.docSummary.invoices.to,
          totnum: gstr1.docSummary.invoices.total,
          canc: gstr1.docSummary.invoices.cancelled,
          net_issue: gstr1.docSummary.invoices.net
        }, {
          doc_num: 2,
          doc_typ: 'Credit Notes',
          from: gstr1.docSummary.creditNotes.from,
          to: gstr1.docSummary.creditNotes.to,
          totnum: gstr1.docSummary.creditNotes.total,
          canc: gstr1.docSummary.creditNotes.cancelled,
          net_issue: gstr1.docSummary.creditNotes.net
        }]
      }
    };

    return payload;
  }

  /**
   * Generate Complete Multi-Sheet CA Audit Excel Workbook (.xlsx)
   */
  async generateGstExcel(params = {}) {
    const summary = await this.getGstSummary(params);
    const { shopProfile, period, metrics, gstr1, hsnSummary, gstr3b, audit } = summary;

    const wb = xlsx.utils.book_new();

    // ── Sheet 1: Executive Summary & GSTR-3B ──
    const s1Data = [
      ['BUSYSYNC GST COMPLIANCE & AUDIT REPORT'],
      [`Trade Name: ${shopProfile.name}`, '', `GSTIN: ${shopProfile.gstin}`],
      [`Period: ${period.label}`, '', `Filing Month: ${period.filingMonth}`],
      [],
      ['1. EXECUTIVE GST SUMMARY METRICS'],
      ['Metric Description', 'Amount (₹) / Count'],
      ['Total Outward Taxable Value', metrics.totalOutwardTaxable],
      ['Total Outward Tax Liability (CGST + SGST + IGST)', metrics.totalOutwardTax],
      ['Total Inward Taxable Value (Purchases)', metrics.totalInwardTaxable],
      ['Total Eligible Input Tax Credit (ITC)', metrics.totalEligibleItc],
      ['Net Tax Payable in Cash', metrics.netTaxPayable],
      ['Excess ITC Carried Forward', metrics.excessItcBalance],
      ['Pre-Filing Audit Health Score', `${metrics.auditScore}%`],
      ['Total Pre-Filing Audit Issues', audit.totalIssues],
      [],
      ['2. GSTR-3B TABLE 3.1 & TABLE 4 TAX BREAKDOWN'],
      ['Tax Head', 'Table 3.1 Outward Liability (₹)', 'Table 4 Eligible ITC (₹)', 'Net Payable in Cash (₹)', 'Excess ITC Carryover (₹)'],
      ['IGST (Integrated Tax)', gstr3b.table31.igst, gstr3b.table4.igst, gstr3b.comparison.igst.netPayable, gstr3b.comparison.igst.excessItc],
      ['CGST (Central Tax)', gstr3b.table31.cgst, gstr3b.table4.cgst, gstr3b.comparison.cgst.netPayable, gstr3b.comparison.cgst.excessItc],
      ['SGST (State Tax)', gstr3b.table31.sgst, gstr3b.table4.sgst, gstr3b.comparison.sgst.netPayable, gstr3b.comparison.sgst.excessItc],
      ['TOTAL TAX', gstr3b.table31.totalTax, gstr3b.table4.totalTax, gstr3b.comparison.total.netCashPayable, gstr3b.comparison.total.excessItcCarryForward]
    ];
    const ws1 = xlsx.utils.aoa_to_sheet(s1Data);
    xlsx.utils.book_append_sheet(wb, ws1, 'GSTR-3B Summary');

    // ── Sheet 2: GSTR-1 B2B Invoices ──
    const s2Data = [
      ['GSTR-1 B2B INVOICES (SUPPLIES TO REGISTERED PERSONS)'],
      ['GSTIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice Date', 'Invoice Value (₹)', 'Place of Supply', 'Reverse Charge', 'Taxable Value (₹)', 'Rate (%)', 'IGST (₹)', 'CGST (₹)', 'SGST (₹)', 'Total Tax (₹)']
    ];
    gstr1.b2b.forEach(party => {
      party.invoices.forEach(inv => {
        const firstItm = (inv.items && inv.items[0]) || {};
        s2Data.push([
          party.recipientGstin,
          party.recipientName,
          inv.vchNo,
          new Date(inv.date).toLocaleDateString('en-IN'),
          inv.totalAmt,
          inv.pos,
          inv.reverseCharge,
          inv.taxableValue,
          firstItm.rate || 18,
          inv.igst,
          inv.cgst,
          inv.sgst,
          inv.totalTax
        ]);
      });
    });
    const ws2 = xlsx.utils.aoa_to_sheet(s2Data);
    xlsx.utils.book_append_sheet(wb, ws2, 'GSTR-1 B2B');

    // ── Sheet 3: GSTR-1 B2CS Consolidated ──
    const s3Data = [
      ['GSTR-1 B2CS (SUPPLIES TO UNREGISTERED CONSUMERS)'],
      ['Type', 'Place of Supply (POS)', 'Applicable Rate (%)', 'Taxable Value (₹)', 'Integrated Tax (IGST)', 'Central Tax (CGST)', 'State Tax (SGST)', 'Total Tax (₹)']
    ];
    gstr1.b2cs.forEach(r => {
      s3Data.push([
        r.type,
        r.pos,
        r.rate,
        r.taxableValue,
        r.igst,
        r.cgst,
        r.sgst,
        r.totalTax
      ]);
    });
    const ws3 = xlsx.utils.aoa_to_sheet(s3Data);
    xlsx.utils.book_append_sheet(wb, ws3, 'GSTR-1 B2CS');

    // ── Sheet 4: HSN/SAC Summary (Table 12) ──
    const s4Data = [
      ['GSTR-1 TABLE 12: HSN/SAC-WISE OUTWARD SUMMARY'],
      ['HSN Code', 'Description', 'UQC', 'Total Quantity', 'Total Value (₹)', 'Taxable Value (₹)', 'Rate (%)', 'IGST (₹)', 'CGST (₹)', 'SGST (₹)', 'Total Tax (₹)']
    ];
    hsnSummary.forEach(h => {
      s4Data.push([
        h.hsnCode,
        h.description,
        h.uqc,
        h.totalQty,
        h.totalValue,
        h.taxableValue,
        h.rate,
        h.igst,
        h.cgst,
        h.sgst,
        h.totalTax
      ]);
    });
    const ws4 = xlsx.utils.aoa_to_sheet(s4Data);
    xlsx.utils.book_append_sheet(wb, ws4, 'HSN Summary');

    // ── Sheet 5: Credit/Debit Notes (CDNR & CDNUR) ──
    const s5Data = [
      ['GSTR-1 9B: CREDIT & DEBIT NOTES REGISTERED & UNREGISTERED'],
      ['Note Type', 'Note Number', 'Note Date', 'Recipient GSTIN', 'Recipient Name', 'Orig. Inv No', 'Orig. Inv Date', 'Note Value (₹)', 'Taxable Value (₹)', 'IGST (₹)', 'CGST (₹)', 'SGST (₹)']
    ];
    [...gstr1.cdnr, ...gstr1.cdnur].forEach(c => {
      s5Data.push([
        c.noteType === 'C' ? 'Credit Note' : 'Debit Note',
        c.noteNo,
        new Date(c.noteDate).toLocaleDateString('en-IN'),
        c.recipientGstin,
        c.recipientName,
        c.originalInvoiceNo,
        new Date(c.originalInvoiceDate).toLocaleDateString('en-IN'),
        c.noteValue,
        c.taxableValue,
        c.igst,
        c.cgst,
        c.sgst
      ]);
    });
    const ws5 = xlsx.utils.aoa_to_sheet(s5Data);
    xlsx.utils.book_append_sheet(wb, ws5, 'Credit Debit Notes');

    // ── Sheet 6: Pre-Filing Audit & Error Checker ──
    const s6Data = [
      ['PRE-FILING GST AUDIT & DISCREPANCY REPORT'],
      ['Severity', 'Issue Type', 'Voucher No', 'Date', 'Party Name', 'Amount (₹)', 'Discrepancy Description', 'Recommended Fix in BUSY']
    ];
    audit.issues.forEach(iss => {
      s6Data.push([
        iss.severity,
        iss.type,
        iss.voucherNo,
        new Date(iss.date).toLocaleDateString('en-IN'),
        iss.partyName,
        iss.amount,
        iss.description,
        iss.suggestion
      ]);
    });
    const ws6 = xlsx.utils.aoa_to_sheet(s6Data);
    xlsx.utils.book_append_sheet(wb, ws6, 'Audit Issues');

    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return buffer;
  }
}

module.exports = new GstService();

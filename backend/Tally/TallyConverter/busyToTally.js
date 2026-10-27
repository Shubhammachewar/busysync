'use strict';

const fs = require('fs');
const path = require('path');

/**
 * XML safety escaper for TallyPrime (strips illegal XML 1.0 control characters and escapes entities)
 */
function escapeXml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Format Date to Tally Date format (YYYYMMDD) in Indian Standard Time (Asia/Kolkata)
 */
function formatTallyDate(dateVal) {
  if (!dateVal) return '20260401';
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return '20260401';
  
  // Format accurately to Indian Standard Time (IST)
  const istStr = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  if (istStr && istStr.length === 10) {
    return istStr.replace(/-/g, '');
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/**
 * Standard group mapper: Maps Busy parent groups to standard Tally groups
 * Uses word-boundary matching so words like 'account' or 'good' don't trigger CC / OD
 */
function mapBusyGroupToTally(busyGroup = '', ledgerName = '', options = {}) {
  const g = String(busyGroup).toLowerCase().trim();
  const n = String(ledgerName).toLowerCase().trim();

  // First prioritize primary operational groups
  if (g.includes('cash-in-hand') || g.includes('cash in hand') || n === 'cash' || n === 'cash a/c' || n === 'cash account') {
    return 'Cash-in-hand';
  }
  if (g.includes('purchase')) return 'Purchase Accounts';
  if (g.includes('sale')) return 'Sales Accounts';
  if (g.includes('debtor') || g.includes('customer') || g.includes('farmer') || g.includes('retailer')) return 'Sundry Debtors';
  if (g.includes('creditor') || g.includes('supplier') || g.includes('company') || g.includes('distributor')) return 'Sundry Creditors';
  if (g.includes('tax') || g.includes('duties') || g.includes('gst') || g.includes('cgst') || g.includes('sgst') || g.includes('igst')) return 'Duties & Taxes';

  // Bank OCC / OD check with strict word boundaries (prevents false matches on 'account', 'access', 'godown')
  const isOdOrCc = /\b(cc|od|cash credit|overdraft)\b/i.test(n) || /\b(cc|od|cash credit|overdraft)\b/i.test(g);
  if (options.mapOdAsLiability && isOdOrCc) {
    return 'Bank OCC A/c';
  }

  if (g.includes('bank account') || g.includes('bank') || n.includes('bank') || n.includes('sbi') || n.includes('paytm')) return 'Bank Accounts';
  if (g.includes('direct exp') || g.includes('hamali') || g.includes('freight')) return 'Direct Expenses';
  if (g.includes('indirect exp') || g.includes('admn') || g.includes('salary') || g.includes('office') || g.includes('interest')) return 'Indirect Expenses';
  if (g.includes('direct inc')) return 'Direct Incomes';
  if (g.includes('indirect inc') || g.includes('discount received') || g.includes('interest rec')) return 'Indirect Incomes';
  if (g.includes('capital') || g.includes('equity') || g.includes('reserves')) return 'Capital Account';
  if (g.includes('fixed asset') || g.includes('furniture') || g.includes('machinery')) return 'Fixed Assets';
  if (g.includes('current asset') || g.includes('deposit')) return 'Current Assets';
  if (g.includes('current liab') || g.includes('provisions')) return 'Current Liabilities';
  if (g.includes('secured loan') || g.includes('bank loan')) return 'Secured Loans';
  if (g.includes('unsecured loan')) return 'Unsecured Loans';
  if (g.includes('investment')) return 'Investments';

  return busyGroup || 'Suspense A/c';
}

/**
 * Standard unit mapper using exact token & word-boundary matching
 */
function cleanUnit(unit = 'PCS') {
  const u = String(unit).trim().toUpperCase();
  if (/^(NOS?|NUMBERS?|PCS?|PIECES?)$/i.test(u)) return 'NOS';
  if (/^(BTLS?|BOTTLES?)$/i.test(u)) return 'BTL';
  if (/^(LTRS?|LITRES?|LIT|L)$/i.test(u)) return 'LTR';
  if (/^(KGS?|KILOS?|KILOGRAMS?)$/i.test(u)) return 'KGS';
  if (/^(GMS?|GRAMS?|GR)$/i.test(u)) return 'GMS';
  if (/^(BAGS?|PKTS?|PACKETS?)$/i.test(u)) return 'BAGS';
  if (/^(BOX|BOXES|CTN|CARTONS?)$/i.test(u)) return 'BOX';
  if (/^(MTRS?|METERS?|METRES?)$/i.test(u)) return 'MTR';
  if (/^(ROLL|ROLLS)$/i.test(u)) return 'ROLL';
  return u || 'PCS';
}

/**
 * Core Busy to Tally Converter Engine
 */
class BusyToTallyConverter {
  constructor(options = {}) {
    this.options = {
      autoFixContra: true, // Auto-convert Cash Deposit Journals to Tally Contra
      mapOdAsLiability: true, // Map CC/OD accounts to Bank OCC A/c
      includeVouchers: true,
      maxVouchers: options.maxVouchers || 50000,
      ...options
    };
  }

  /**
   * Convert Busy data object into Tally XML Masters & Vouchers
   * @param {object} busyData - Company dataset containing accounts, items, vouchers
   * @returns {object} { mastersXml, vouchersXml, completeXml, stats }
   */
  convert(busyData) {
    const companyName = busyData.companyName || busyData.Name || 'SHUBHAM KRUSHI KENDRA';
    const accounts = busyData.accounts || [];
    const items = busyData.items || [];
    const vouchers = busyData.vouchers || [];

    const stats = {
      companyName,
      totalAccounts: accounts.length,
      totalItems: items.length,
      totalVouchers: vouchers.length,
      unitsCreated: 0,
      stockGroupsCreated: 0,
      ledgersCreated: 0,
      itemsCreated: 0,
      vouchersConverted: 0,
      contraFixesApplied: 0,
      contraAmountFixed: 0,
      voucherBreakdown: {}
    };

    // 1. Build Units
    const unitsSet = new Set(['PCS', 'NOS', 'KGS', 'LTR', 'BAGS', 'BOX', 'BTL', 'GMS', 'MTR', 'ROLL']);
    items.forEach(itm => {
      if (itm.unit) unitsSet.add(cleanUnit(itm.unit));
    });

    // 2. Build Masters XML
    let mastersXml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
`;

    // Add Units of Measurement
    for (const unit of unitsSet) {
      mastersXml += `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <UNIT NAME="${escapeXml(unit)}" ACTION="Create">
            <NAME>${escapeXml(unit)}</NAME>
            <ISSIMPLEUNIT>Yes</ISSIMPLEUNIT>
          </UNIT>
        </TALLYMESSAGE>\n`;
      stats.unitsCreated++;
    }

    // Add Stock Groups before stock items
    const stockGroups = new Set();
    items.forEach(itm => {
      if (itm.parentGrp && itm.parentGrp.trim() && itm.parentGrp.toLowerCase() !== 'primary') {
        stockGroups.add(itm.parentGrp.trim());
      }
    });

    for (const grp of stockGroups) {
      mastersXml += `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <STOCKGROUP NAME="${escapeXml(grp)}" ACTION="Create">
            <NAME.LIST>
              <NAME>${escapeXml(grp)}</NAME>
            </NAME.LIST>
            <PARENT/>
          </STOCKGROUP>
        </TALLYMESSAGE>\n`;
      stats.stockGroupsCreated++;
    }

    // Add Ledgers
    for (const acc of accounts) {
      const name = acc.name || `Account_${acc.masterCode || acc.id}`;
      const parentGrp = mapBusyGroupToTally(acc.parentGrp, name, this.options);
      const rawBal = Number(acc.openingBal) || 0;
      const openingBal = Math.abs(rawBal) < 0.001 ? 0 : rawBal;
      
      // In Tally: Dr is negative in <OPENINGBALANCE>, Cr is positive
      // For Assets / Expenses: positive balance is Dr (negative in Tally XML)
      // For Liabilities / Income: positive balance is Cr (positive in Tally XML)
      let tallyOpeningBal = 0;
      let isDeemedPositive = 'No';

      if (['Cash-in-hand', 'Bank Accounts', 'Sundry Debtors', 'Current Assets', 'Fixed Assets'].includes(parentGrp)) {
        tallyOpeningBal = openingBal > 0 ? -openingBal : (openingBal < 0 ? Math.abs(openingBal) : 0);
        isDeemedPositive = openingBal >= 0 ? 'Yes' : 'No';
      } else {
        tallyOpeningBal = openingBal > 0 ? openingBal : (openingBal < 0 ? -Math.abs(openingBal) : 0);
        isDeemedPositive = openingBal >= 0 ? 'No' : 'Yes';
      }

      mastersXml += `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <LEDGER NAME="${escapeXml(name)}" ACTION="Create">
            <NAME.LIST>
              <NAME>${escapeXml(name)}</NAME>
            </NAME.LIST>
            <PARENT>${escapeXml(parentGrp)}</PARENT>
            <OPENINGBALANCE>${tallyOpeningBal.toFixed(2)}</OPENINGBALANCE>
            <ISDEEMEDPOSITIVE>${isDeemedPositive}</ISDEEMEDPOSITIVE>
            ${acc.gstNo ? `<PARTYGSTIN>${escapeXml(acc.gstNo)}</PARTYGSTIN>` : ''}
            ${acc.panNo ? `<INCOMETAXNUMBER>${escapeXml(acc.panNo)}</INCOMETAXNUMBER>` : ''}
            ${acc.state ? `<STATENAME>${escapeXml(acc.state)}</STATENAME>` : '<STATENAME>Maharashtra</STATENAME>'}
            ${acc.pincode ? `<PINCODE>${escapeXml(acc.pincode)}</PINCODE>` : ''}
            ${acc.address ? `<ADDRESS.LIST><ADDRESS>${escapeXml(acc.address)}</ADDRESS></ADDRESS.LIST>` : ''}
            ${acc.mobileNo ? `<LEDGERMOBILE>${escapeXml(acc.mobileNo)}</LEDGERMOBILE>` : ''}
          </LEDGER>
        </TALLYMESSAGE>\n`;
      stats.ledgersCreated++;
    }

    // Add Stock Items
    for (const item of items) {
      const name = item.name || `Item_${item.itemCode || item.id}`;
      const unit = cleanUnit(item.unit);
      const opStock = Number(item.openingStock) || 0;
      const stdPrice = Number(item.standardPrice || item.mrp || 0);
      const opVal = opStock * stdPrice;

      mastersXml += `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <STOCKITEM NAME="${escapeXml(name)}" ACTION="Create">
            <NAME.LIST>
              <NAME>${escapeXml(name)}</NAME>
            </NAME.LIST>
            <PARENT>${escapeXml(item.parentGrp || 'Primary')}</PARENT>
            <BASEUNITS>${escapeXml(unit)}</BASEUNITS>
            ${item.hsnCode ? `<HSNCODE>${escapeXml(item.hsnCode)}</HSNCODE>` : ''}
            ${opStock > 0 ? `<OPENINGBALANCE>${opStock} ${escapeXml(unit)}</OPENINGBALANCE>` : ''}
            ${opVal > 0 ? `<OPENINGVALUE>-${opVal.toFixed(2)}</OPENINGVALUE>` : ''}
            ${stdPrice > 0 ? `<STANDARDPRICELIST.LIST><DATE>20260401</DATE><RATE>${stdPrice.toFixed(2)}/${escapeXml(unit)}</RATE></STANDARDPRICELIST.LIST>` : ''}
          </STOCKITEM>
        </TALLYMESSAGE>\n`;
      stats.itemsCreated++;
    }

    mastersXml += `      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

    // 3. Build Vouchers XML
    let vouchersXml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
`;

    // Process each voucher
    const accountLookup = {};
    accounts.forEach(a => {
      accountLookup[String(a.masterCode || a.code || a.id)] = a.name;
    });

    const itemLookup = {};
    items.forEach(it => {
      itemLookup[String(it.itemCode || it.id)] = it;
    });

    const vchLimit = Math.min(vouchers.length, this.options.maxVouchers);

    for (let i = 0; i < vchLimit; i++) {
      const v = vouchers[i];
      let vchType = v.type || 'Journal';
      const vchDate = formatTallyDate(v.date);
      const vchNo = v.vchNo || `VCH_${v.id || i + 1}`;
      const narration = v.shortNarration || v.longNarration || '';

      // Parse accounting entries
      let entries = [];
      if (v.accountingEntries) {
        entries = typeof v.accountingEntries === 'string'
          ? (JSON.parse(v.accountingEntries || '[]') || [])
          : v.accountingEntries;
      }

      // Check if this is a Cash Deposit / Cash-Bank transfer entered as JOURNAL in Busy
      let isContraConversion = false;
      if (this.options.autoFixContra && (vchType === 'JOURNAL' || vchType === 'Journal')) {
        const hasCash = entries.some(e => {
          const name = String(e.accountName || accountLookup[String(e.accountCode)] || '').toLowerCase();
          return name === 'cash' || String(e.accountCode) === '1';
        });
        const hasBank = entries.some(e => {
          const name = String(e.accountName || accountLookup[String(e.accountCode)] || '').toLowerCase();
          return name.includes('bank') || name.includes('sbi') || name.includes('paytm') || ['1386', '1702', '1703', '1704', '1939'].includes(String(e.accountCode));
        });

        if (hasCash && hasBank) {
          vchType = 'Contra';
          isContraConversion = true;
          stats.contraFixesApplied++;
          stats.contraAmountFixed += (Number(v.totalAmt) || 0);
        }
      }

      // Map standard Busy voucher types to Tally Voucher Type names
      let tallyVchType = 'Journal';
      if (vchType === 'SALES' || vchType === 'Sales') tallyVchType = 'Sales';
      else if (vchType === 'PURCHASE' || vchType === 'Purchase') tallyVchType = 'Purchase';
      else if (vchType === 'RECEIPT' || vchType === 'Receipt') tallyVchType = 'Receipt';
      else if (vchType === 'PAYMENT' || vchType === 'Payment') tallyVchType = 'Payment';
      else if (vchType === 'CONTRA' || vchType === 'Contra') tallyVchType = 'Contra';
      else if (vchType === 'CREDIT_NOTE' || vchType === 'Credit Note') tallyVchType = 'Credit Note';
      else if (vchType === 'DEBIT_NOTE' || vchType === 'Debit Note') tallyVchType = 'Debit Note';

      stats.voucherBreakdown[tallyVchType] = (stats.voucherBreakdown[tallyVchType] || 0) + 1;

      const isInvoice = (tallyVchType === 'Sales' || tallyVchType === 'Purchase');

      // Build Voucher Message
      vouchersXml += `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="${escapeXml(tallyVchType)}" ACTION="Create">
            <DATE>${vchDate}</DATE>
            <VOUCHERTYPENAME>${escapeXml(tallyVchType)}</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${escapeXml(vchNo)}</VOUCHERNUMBER>
            ${isInvoice ? `<ISINVOICE>Yes</ISINVOICE>\n            <PERSISTEDVIEW>Invoice View</PERSISTEDVIEW>` : ''}
            ${v.partyName ? `<PARTYLEDGERNAME>${escapeXml(v.partyName)}</PARTYLEDGERNAME>` : ''}
            <NARRATION>${escapeXml(narration + (isContraConversion ? ' (Auto-mapped to Contra from BusySync)' : ''))}</NARRATION>
`;

      // If voucher has line entries
      if (entries && entries.length > 0) {
        for (const e of entries) {
          const accName = e.accountName || accountLookup[String(e.accountCode)] || `Account_${e.accountCode}`;
          const isDr = (e.type === 'Dr' || Number(e.debitAmount) > 0);
          const amt = Number(e.debitAmount || e.creditAmount || e.amount || 0);
          
          // In Tally: Dr is negative (-amt) with ISDEEMEDPOSITIVE=Yes
          // Cr is positive (+amt) with ISDEEMEDPOSITIVE=No
          const tallyAmt = isDr ? -Math.abs(amt) : Math.abs(amt);
          const isDeemedPositive = isDr ? 'Yes' : 'No';

          vouchersXml += `            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${escapeXml(accName)}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>${isDeemedPositive}</ISDEEMEDPOSITIVE>
              <AMOUNT>${tallyAmt.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>\n`;
        }
      } else {
        // Fallback: Use accountCode / accountCode2 or party with correct double-entry Dr/Cr
        const total = Number(v.totalAmt) || 0;
        const party = v.partyName || accountLookup[String(v.accountCode)] || 'Cash';
        
        // Correct Dr/Cr designation per voucher type
        // Sales: Party is Dr, Sales is Cr
        // Purchase: Purchase is Dr, Party is Cr
        // Receipt: Bank/Cash is Dr, Party is Cr
        // Payment: Party is Dr, Bank/Cash is Cr
        // Credit Note: Sales Return is Dr, Party is Cr
        // Debit Note: Party is Dr, Purchase Return is Cr
        let drName = party;
        let crName = 'Sales';

        if (tallyVchType === 'Sales') {
          drName = party;
          crName = accountLookup[String(v.accountCode2)] || 'Sales Accounts';
        } else if (tallyVchType === 'Purchase') {
          drName = accountLookup[String(v.accountCode)] || 'Purchase Accounts';
          crName = party;
        } else if (tallyVchType === 'Receipt') {
          drName = accountLookup[String(v.accountCode)] || 'Cash';
          crName = party;
        } else if (tallyVchType === 'Payment') {
          drName = party;
          crName = accountLookup[String(v.accountCode2)] || 'Cash';
        } else if (tallyVchType === 'Credit Note') {
          drName = accountLookup[String(v.accountCode)] || 'Sales Accounts';
          crName = party;
        } else if (tallyVchType === 'Debit Note') {
          drName = party;
          crName = accountLookup[String(v.accountCode2)] || 'Purchase Accounts';
        } else {
          drName = accountLookup[String(v.accountCode)] || party;
          crName = accountLookup[String(v.accountCode2)] || 'General Ledger';
        }

        vouchersXml += `            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${escapeXml(drName)}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>-${total.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${escapeXml(crName)}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>${total.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>\n`;
      }

      // If voucher has inventory line items, generate ALLINVENTORYENTRIES.LIST
      if (v.items && v.items.length > 0) {
        for (const itm of v.items) {
          const itemMaster = itemLookup[String(itm.itemCode)];
          const itemName = itm.itemName || itemMaster?.name || `Item_${itm.itemCode}`;
          const unit = cleanUnit(itm.unit || itemMaster?.unit || 'NOS');
          const qty = Number(itm.qty) || 1;
          const amt = Number(itm.amount) || 0;
          const rate = qty > 0 ? (amt / qty) : amt;
          const isInvPositive = tallyVchType === 'Purchase' || tallyVchType === 'Sales Return' ? 'Yes' : 'No';
          const tallyInvAmt = isInvPositive === 'Yes' ? -Math.abs(amt) : Math.abs(amt);

          vouchersXml += `            <ALLINVENTORYENTRIES.LIST>
              <STOCKITEMNAME>${escapeXml(itemName)}</STOCKITEMNAME>
              <ISDEEMEDPOSITIVE>${isInvPositive}</ISDEEMEDPOSITIVE>
              <RATE>${rate.toFixed(2)}/${escapeXml(unit)}</RATE>
              <AMOUNT>${tallyInvAmt.toFixed(2)}</AMOUNT>
              <ACTUALQTY>${qty} ${escapeXml(unit)}</ACTUALQTY>
              <BILLEDQTY>${qty} ${escapeXml(unit)}</BILLEDQTY>
              ${itm.batchNumber ? `
              <BATCHALLOCATIONS.LIST>
                <BATCHNAME>${escapeXml(itm.batchNumber)}</BATCHNAME>
                <AMOUNT>${tallyInvAmt.toFixed(2)}</AMOUNT>
                <ACTUALQTY>${qty} ${escapeXml(unit)}</ACTUALQTY>
                <BILLEDQTY>${qty} ${escapeXml(unit)}</BILLEDQTY>
              </BATCHALLOCATIONS.LIST>` : ''}
            </ALLINVENTORYENTRIES.LIST>\n`;
        }
      }

      vouchersXml += `          </VOUCHER>
        </TALLYMESSAGE>\n`;
      stats.vouchersConverted++;
    }

    vouchersXml += `      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

    // 4. Combined All-in-One XML
    // Properly combine masters and vouchers within a single well-formed REQUESTDATA container
    const mastersBody = mastersXml.replace(/<\/REQUESTDATA>[\s\S]*$/, '');
    const vouchersBody = vouchersXml.replace(/<\?xml[\s\S]*?<REQUESTDATA>\s*/, '').replace(/<\/REQUESTDATA>[\s\S]*$/, '');
    const completeXml = `${mastersBody}${vouchersBody}\n      </REQUESTDATA>\n    </IMPORTDATA>\n  </BODY>\n</ENVELOPE>`;

    return {
      mastersXml,
      vouchersXml,
      completeXml,
      stats
    };
  }
}

module.exports = {
  BusyToTallyConverter,
  escapeXml,
  formatTallyDate,
  mapBusyGroupToTally,
  cleanUnit
};

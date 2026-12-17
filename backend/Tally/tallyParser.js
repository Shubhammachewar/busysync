'use strict';

const { getCurrentIndianFy } = require('../src/utils/fyHelper');

/**
 * High-performance, zero-dependency Tally XML Parser.
 * Accurately translates Tally's hierarchical XML structure into clean JavaScript objects.
 */

// Helper to decode XML entities and strip non-printable control characters
function decodeXml(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num, 10)))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim();
}

/**
 * Simple recursive XML element parser
 */
function parseXmlToJs(xmlString) {
  // Strip XML declaration, comments, and CDATA wrappers
  let cleaned = xmlString.replace(/<\?xml[\s\S]*?\?>/gi, '');
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');
  cleaned = cleaned.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, cdata) => escapeTemporary(cdata));

  return parseNode(cleaned);
}

function escapeTemporary(str) {
  return str.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Extracts inner content of matching top-level tags
 */
function extractTags(xml, tagName) {
  const results = [];
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  let match;
  while ((match = regex.exec(xml)) !== null) {
    results.push(match[1]);
  }
  return results;
}

/**
 * Extracts a single tag's text content or attribute value
 */
function getTagValue(xml, tagName, defaultValue = '') {
  if (!xml) return defaultValue;

  // First check tag attributes: e.g. <LEDGER NAME="ABC"> or <STOCKITEM NAME="XYZ">
  const attrRegex = new RegExp(`<[^>]+?\\s${tagName}=["']([^"']+)["']`, 'i');
  const attrMatch = attrRegex.exec(xml);
  if (attrMatch && attrMatch[1] && !attrMatch[1].startsWith('$')) {
    return decodeXml(attrMatch[1]);
  }

  // Next check exact tag: <TAG>value</TAG> or <TAG attr="x">value</TAG>
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = regex.exec(xml);
  if (!match) return defaultValue;

  let val = match[1];
  // If val contains nested tag of the same name, extract inner
  if (val.includes(`<${tagName}`)) {
    const inner = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i').exec(val);
    if (inner) val = inner[1];
  }

  // Clean any remaining inner XML tags if it was a compound block
  if (val.includes('<') && val.includes('>')) {
    val = val.replace(/<[^>]+>/g, '').trim();
  }

  return decodeXml(val);
}

/**
 * Extracts all repeated tag values into an array
 */
function getTagValues(xml, tagName) {
  const results = [];
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  let match;
  while ((match = regex.exec(xml)) !== null) {
    let val = match[1];
    if (val.includes('<') && val.includes('>')) {
      val = val.replace(/<[^>]+>/g, '').trim();
    }
    results.push(decodeXml(val));
  }
  return results;
}

/**
 * Parses numeric amount from Tally (which might have 'Dr', 'Cr', or negative numbers)
 * Example: '-1200.50' or '1200.50 Dr' -> 1200.50
 */
function parseTallyAmount(val) {
  if (!val) return 0;
  const cleaned = String(val).replace(/,/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : Math.abs(num);
}

/**
 * Normalizes Tally dates (e.g. '20260401' or '2026-04-01') to ISO Date object or string
 */
function parseTallyDate(val) {
  if (!val) return null;
  const str = String(val).trim();
  if (str.length === 8 && /^\d{8}$/.test(str)) {
    const y = str.slice(0, 4);
    const m = str.slice(4, 6);
    const d = str.slice(6, 8);
    const dt = new Date(`${y}-${m}-${d}T00:00:00.000Z`);
    return isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(str);
  return isNaN(dt.getTime()) ? null : dt;
}

/**
 * Normalizes 10-digit Indian Mobile Numbers
 */
function cleanMobile(mobileStr) {
  if (!mobileStr) return null;
  const digits = String(mobileStr).replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
  if (digits.length > 10 && digits.startsWith('0')) return digits.slice(-10);
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

/**
 * TallyParser class converts Tally XML responses into structured data
 */
class TallyParser {
  /**
   * Parses list of companies from Tally XML
   * @param {string} xmlString
   * @returns {Array<object>}
   */
  static parseCompanies(xmlString) {
    const companies = [];
    if (!xmlString) return companies;

    const companyBlocks = extractTags(xmlString, 'COMPANY');

    // If no <COMPANY> tags, check for <STATICVARIABLES><SVCURRENTCOMPANY> or <COMPANYNAME>
    if (companyBlocks.length === 0) {
      const currentComp = getTagValue(xmlString, 'SVCURRENTCOMPANY') || getTagValue(xmlString, 'CURRENTCOMPANY');
      if (currentComp) {
        companies.push({
          name: currentComp,
          companyCode: 'TALLY_' + currentComp.replace(/[^A-Za-z0-9]/g, '_').slice(0, 10).toUpperCase(),
          formalName: currentComp,
          startingFrom: getCurrentIndianFy().startDate,
          endingAt: getCurrentIndianFy().endDate,
          gstin: '',
          address: '',
          state: '',
          pincode: '',
          phone: '',
          email: ''
        });
      }
      return companies;
    }

    for (const block of companyBlocks) {
      const name = getTagValue(block, 'NAME');
      if (!name) continue;

      const compNumber = getTagValue(block, 'COMPANYNUMBER');
      const companyCode = compNumber ? `TALLY_${compNumber}` : `TALLY_${name.replace(/[^A-Za-z0-9]/g, '_').slice(0, 10).toUpperCase()}`;

      // Address can have multiple <ADDRESS> lines
      const addrLines = getTagValues(block, 'ADDRESS').filter(Boolean);

      companies.push({
        companyCode,
        name,
        formalName: getTagValue(block, 'BASICCOMPANYFORMALNAME') || name,
        startingFrom: parseTallyDate(getTagValue(block, 'STARTINGFROM')) || getCurrentIndianFy().startDate,
        endingAt: parseTallyDate(getTagValue(block, 'ENDINGAT')) || getCurrentIndianFy().endDate,
        gstin: getTagValue(block, 'GSTREGISTRATIONNUMBER') || getTagValue(block, 'PARTYGSTIN'),
        address: addrLines.join(', ') || getTagValue(block, 'ADDRESS'),
        state: getTagValue(block, 'STATENAME'),
        pincode: getTagValue(block, 'PINCODE'),
        phone: getTagValue(block, 'PHONENUMBER'),
        email: getTagValue(block, 'EMAIL'),
        guid: getTagValue(block, 'GUID')
      });
    }

    return companies;
  }

  /**
   * Parses Ledgers into BusySync Account format
   * @param {string} xmlString
   * @returns {Array<object>}
   */
  static parseLedgers(xmlString) {
    const ledgers = [];
    if (!xmlString) return ledgers;

    const ledgerBlocks = extractTags(xmlString, 'LEDGER');

    for (const block of ledgerBlocks) {
      const name = getTagValue(block, 'NAME');
      if (!name) continue;

      const parent = getTagValue(block, 'PARENT') || 'General';
      const pUpper = parent.toUpperCase();

      const isCustomer = pUpper.includes('DEBTOR') || pUpper.includes('CUSTOMER');
      const isVendor = pUpper.includes('CREDITOR') || pUpper.includes('SUPPLIER');
      const isBankCash = pUpper.includes('BANK') || pUpper.includes('CASH');

      const addrLines = getTagValues(block, 'ADDRESS').filter(Boolean);
      const phone = getTagValue(block, 'LEDGERPHONE') || getTagValue(block, 'PHONENUMBER');
      const mobile = cleanMobile(getTagValue(block, 'LEDGERMOBILE') || phone);

      const openingBal = parseTallyAmount(getTagValue(block, 'OPENINGBALANCE'));
      const closingBal = parseTallyAmount(getTagValue(block, 'CLOSINGBALANCE'));
      const creditLimit = parseTallyAmount(getTagValue(block, 'CREDITLIMIT'));

      const creditDaysMatch = (getTagValue(block, 'BILLCREDITPERIOD') || '').match(/\d+/);
      const creditDays = creditDaysMatch ? parseInt(creditDaysMatch[0], 10) : 30;

      ledgers.push({
        masterCode: getTagValue(block, 'GUID') || `LED_${name.replace(/[^A-Za-z0-9]/g, '_').slice(0, 20)}`,
        name,
        parentGrp: parent,
        address: addrLines.join(', '),
        state: getTagValue(block, 'STATENAME'),
        pincode: getTagValue(block, 'PINCODE'),
        phone,
        mobileNo: mobile,
        email: getTagValue(block, 'EMAIL'),
        gstNo: getTagValue(block, 'PARTYGSTIN'),
        panNo: getTagValue(block, 'INCOMETAXNUMBER'),
        openingBal,
        closingBal,
        creditLimit,
        creditDays,
        isCustomer,
        isVendor,
        isBankCash,
        guid: getTagValue(block, 'GUID')
      });
    }

    return ledgers;
  }

  /**
   * Parses Stock Items into BusySync Item & Batch format
   * @param {string} xmlString
   * @returns {Array<object>}
   */
  static parseStockItems(xmlString) {
    const items = [];
    if (!xmlString) return items;

    const itemBlocks = extractTags(xmlString, 'STOCKITEM');

    for (const block of itemBlocks) {
      const name = getTagValue(block, 'NAME');
      if (!name) continue;

      const itemCode = getTagValue(block, 'GUID') || `ITEM_${name.replace(/[^A-Za-z0-9]/g, '_').slice(0, 20)}`;
      const parent = getTagValue(block, 'PARENT') || 'General';
      const unit = getTagValue(block, 'BASEUNITS') || 'NOS';
      const hsn = getTagValue(block, 'HSNDETAILS') || getTagValue(block, 'HSNCODE') || '';

      const openingStock = parseTallyAmount(getTagValue(block, 'OPENINGBALANCE'));
      const closingStock = parseTallyAmount(getTagValue(block, 'CLOSINGBALANCE'));
      const standardCost = parseTallyAmount(getTagValue(block, 'STANDARDCOST'));
      const standardPrice = parseTallyAmount(getTagValue(block, 'STANDARDPRICE'));

      // Check for batch allocations
      const batches = [];
      const batchBlocks = extractTags(block, 'BATCHALLOCATIONS.LIST');
      for (const bb of batchBlocks) {
        const batchNum = getTagValue(bb, 'BATCHNAME');
        if (batchNum && batchNum !== 'Primary Batch') {
          batches.push({
            batchNumber: batchNum,
            closingStock: parseTallyAmount(getTagValue(bb, 'CLOSINGBALANCE') || getTagValue(bb, 'ACTUALQTY')),
            expiryDate: parseTallyDate(getTagValue(bb, 'EXPIRYDATE')),
            mfgDate: parseTallyDate(getTagValue(bb, 'MFGDATE'))
          });
        }
      }

      items.push({
        itemCode,
        name,
        parentGrp: parent,
        unit,
        hsnCode: hsn,
        openingStock,
        closingStock,
        standardCost,
        standardPrice,
        batches,
        guid: getTagValue(block, 'GUID')
      });
    }

    return items;
  }

  /**
   * Parses Vouchers into BusySync Voucher & VoucherItem format
   * @param {string} xmlString
   * @returns {Array<object>}
   */
  static parseVouchers(xmlString) {
    const vouchers = [];
    if (!xmlString) return vouchers;

    const voucherBlocks = extractTags(xmlString, 'VOUCHER');

    for (const block of voucherBlocks) {
      const date = parseTallyDate(getTagValue(block, 'DATE'));
      if (!date) continue;

      const vchType = (getTagValue(block, 'VOUCHERTYPENAME') || 'Journal').toUpperCase();
      const vchNo = getTagValue(block, 'VOUCHERNUMBER') || '';
      const partyName = getTagValue(block, 'PARTYLEDGERNAME') || getTagValue(block, 'BASICBUYERNAME') || '';
      const totalAmt = parseTallyAmount(getTagValue(block, 'AMOUNT'));
      const narration = getTagValue(block, 'NARRATION');
      const reference = getTagValue(block, 'REFERENCE');
      const guid = getTagValue(block, 'GUID') || `VCH_${date.getTime()}_${vchNo || Math.floor(Math.random() * 10000)}`;

      // Parse Ledger Entries (Accounting breakdown)
      const ledgerEntries = [];
      const ledgerBlocks = extractTags(block, 'ALLLEDGERENTRIES.LIST').concat(extractTags(block, 'LEDGERENTRIES.LIST'));
      for (const lb of ledgerBlocks) {
        const lName = getTagValue(lb, 'LEDGERNAME');
        const lAmt = parseTallyAmount(getTagValue(lb, 'AMOUNT'));
        const isDeemedPos = getTagValue(lb, 'ISDEEMEDPOSITIVE') === 'Yes';
        if (lName) {
          ledgerEntries.push({
            ledgerName: lName,
            amount: lAmt,
            isDebit: isDeemedPos
          });
        }
      }

      // Parse Inventory Items
      const inventoryItems = [];
      const invBlocks = extractTags(block, 'ALLINVENTORYENTRIES.LIST').concat(extractTags(block, 'INVENTORYENTRIES.LIST'));
      for (const ib of invBlocks) {
        const iName = getTagValue(ib, 'STOCKITEMNAME');
        const iRate = parseTallyAmount(getTagValue(ib, 'RATE'));
        const iAmt = parseTallyAmount(getTagValue(ib, 'AMOUNT'));
        const iQty = parseTallyAmount(getTagValue(ib, 'ACTUALQTY') || getTagValue(ib, 'BILLEDQTY'));

        // Batch details inside inventory entry if present
        let batchNumber = null;
        let expiryDate = null;
        const bAlloc = extractTags(ib, 'BATCHALLOCATIONS.LIST');
        if (bAlloc.length > 0) {
          batchNumber = getTagValue(bAlloc[0], 'BATCHNAME');
          expiryDate = parseTallyDate(getTagValue(bAlloc[0], 'EXPIRYDATE'));
        }

        if (iName) {
          inventoryItems.push({
            itemName: iName,
            qty: iQty || 1,
            rate: iRate,
            amount: iAmt,
            batchNumber: batchNumber || 'DEFAULT',
            expiryDate
          });
        }
      }

      vouchers.push({
        vchCode: guid,
        type: normalizeVoucherType(vchType),
        vchNo,
        date,
        partyName,
        totalAmt,
        reference,
        narration,
        guid,
        ledgerEntries,
        items: inventoryItems
      });
    }

    return vouchers;
  }

  /**
   * Parses Bill-wise outstanding balances
   * @param {string} xmlString
   * @returns {Array<object>}
   */
  static parseBillsOutstanding(xmlString) {
    const bills = [];
    if (!xmlString) return bills;

    const billBlocks = extractTags(xmlString, 'BILL');
    for (const bb of billBlocks) {
      const billNo = getTagValue(bb, 'NAME');
      const ledgerName = getTagValue(bb, 'LEDGERNAME');
      const closingBal = parseTallyAmount(getTagValue(bb, 'CLOSINGBALANCE'));
      const billDate = parseTallyDate(getTagValue(bb, 'BILLDATE'));
      const dueDate = parseTallyDate(getTagValue(bb, 'DUEDATE'));

      if (billNo && ledgerName) {
        bills.push({
          billNo,
          ledgerName,
          amount: closingBal,
          billDate,
          dueDate
        });
      }
    }
    return bills;
  }
}

/**
 * Normalizes Tally voucher types to match BusySync standard types
 */
function normalizeVoucherType(tallyType) {
  const t = String(tallyType).toUpperCase();
  if (t.includes('SALES') && !t.includes('RETURN') && !t.includes('ORDER')) return 'SALES';
  if (t.includes('PURCHASE') && !t.includes('RETURN') && !t.includes('ORDER')) return 'PURCHASE';
  if (t.includes('CREDIT NOTE') || (t.includes('SALES') && t.includes('RETURN'))) return 'CREDIT_NOTE';
  if (t.includes('DEBIT NOTE') || (t.includes('PURCHASE') && t.includes('RETURN'))) return 'DEBIT_NOTE';
  if (t.includes('RECEIPT')) return 'RECEIPT';
  if (t.includes('PAYMENT')) return 'PAYMENT';
  if (t.includes('CONTRA')) return 'CONTRA';
  if (t.includes('JOURNAL')) return 'JOURNAL';
  if (t.includes('SALES ORDER')) return 'SALES_ORDER';
  if (t.includes('PURCHASE ORDER')) return 'PURCHASE_ORDER';
  return tallyType;
}

module.exports = TallyParser;

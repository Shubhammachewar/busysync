'use strict';

/**
 * Escapes characters for XML payload safety
 */
function escapeXml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Formats a JavaScript Date or YYYY-MM-DD string into Tally date format (YYYYMMDD)
 * @param {Date|string} d
 * @returns {string} e.g. 20260401
 */
function formatTallyDate(d) {
  if (!d) return '';
  const dateObj = d instanceof Date ? d : new Date(d);
  if (isNaN(dateObj.getTime())) return '';
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/**
 * Generates XML / TDL query envelopes for TallyPrime
 */
class TallyXmlBuilder {
  /**
   * Builds an envelope to retrieve all currently loaded/opened companies in TallyPrime
   */
  static buildCompanyListQuery() {
    return `<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Collection</TYPE>
    <ID>CompanyList</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
      </STATICVARIABLES>
      <TDL>
        <TDLMESSAGE>
          <COLLECTION NAME="CompanyList">
            <TYPE>Company</TYPE>
            <FETCH>NAME, STARTINGFROM, ENDINGAT, GSTREGISTRATIONNUMBER, BASICCOMPANYFORMALNAME, STATENAME, ADDRESS, PINCODE, PHONENUMBER, EMAIL, GUID, COMPANYNUMBER</FETCH>
          </COLLECTION>
        </TDLMESSAGE>
      </TDL>
    </DESC>
  </BODY>
</ENVELOPE>`;
  }

  /**
   * Builds an envelope to retrieve all ledger accounts (Debtors, Creditors, Bank, Cash, etc.)
   * @param {string} [companyName] - Optional active company name
   */
  static buildLedgerQuery(companyName) {
    const compTag = companyName ? `<SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>` : '';
    return `<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Collection</TYPE>
    <ID>LedgerMasters</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
        ${compTag}
      </STATICVARIABLES>
      <TDL>
        <TDLMESSAGE>
          <COLLECTION NAME="LedgerMasters">
            <TYPE>Ledger</TYPE>
            <FETCH>NAME, PARENT, OPENINGBALANCE, CLOSINGBALANCE, ADDRESS, STATENAME, PINCODE, LEDGERPHONE, LEDGERMOBILE, EMAIL, PARTYGSTIN, INCOMETAXNUMBER, CREDITLIMIT, BILLCREDITPERIOD, GUID, ISDEEMEDPOSITIVE</FETCH>
          </COLLECTION>
        </TDLMESSAGE>
      </TDL>
    </DESC>
  </BODY>
</ENVELOPE>`;
  }

  /**
   * Builds an envelope to retrieve all stock item inventory masters
   * @param {string} [companyName] - Optional active company name
   */
  static buildStockItemQuery(companyName) {
    const compTag = companyName ? `<SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>` : '';
    return `<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Collection</TYPE>
    <ID>StockItemMasters</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
        ${compTag}
      </STATICVARIABLES>
      <TDL>
        <TDLMESSAGE>
          <COLLECTION NAME="StockItemMasters">
            <TYPE>StockItem</TYPE>
            <FETCH>NAME, PARENT, BASEUNITS, OPENINGBALANCE, CLOSINGBALANCE, OPENINGVALUE, CLOSINGVALUE, STANDARDCOST, STANDARDPRICE, HSNDETAILS, GSTAPPLICABLE, GSTTYPEOFSUPPLY, BATCHALLOCATIONS, GUID</FETCH>
          </COLLECTION>
        </TDLMESSAGE>
      </TDL>
    </DESC>
  </BODY>
</ENVELOPE>`;
  }

  /**
   * Builds an envelope to retrieve financial vouchers (Sales, Purchases, Receipts, etc.)
   * @param {object} options
   * @param {string} [options.companyName]
   * @param {Date|string} [options.fromDate]
   * @param {Date|string} [options.toDate]
   * @param {string} [options.voucherType] - Optional filter for specific voucher type (e.g. 'Sales')
   */
  static buildVoucherQuery(options = {}) {
    const compTag = options.companyName ? `<SVCURRENTCOMPANY>${escapeXml(options.companyName)}</SVCURRENTCOMPANY>` : '';
    const fromTag = options.fromDate ? `<SVFROMDATE>${formatTallyDate(options.fromDate)}</SVFROMDATE>` : '';
    const toTag = options.toDate ? `<SVTODATE>${formatTallyDate(options.toDate)}</SVTODATE>` : '';

    let filterTag = '';
    if (options.voucherType) {
      filterTag = `<FILTER>TypeFilter</FILTER>`;
    }

    return `<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Collection</TYPE>
    <ID>VoucherCollection</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
        ${compTag}
        ${fromTag}
        ${toTag}
      </STATICVARIABLES>
      <TDL>
        <TDLMESSAGE>
          <COLLECTION NAME="VoucherCollection">
            <TYPE>Voucher</TYPE>
            ${filterTag}
            <FETCH>DATE, VOUCHERTYPENAME, VOUCHERNUMBER, REFERENCE, NARRATION, AMOUNT, PARTYLEDGERNAME, BASICBUYERNAME, BASICBUYERADDRESS, ALLLEDGERENTRIES, ALLINVENTORYENTRIES, GUID, ISINVOICE, PERSISTEDVIEW</FETCH>
          </COLLECTION>
          ${options.voucherType ? `
          <SYSTEM TYPE="Formulae" NAME="TypeFilter">
            $VoucherTypeName = "${escapeXml(options.voucherType)}"
          </SYSTEM>` : ''}
        </TDLMESSAGE>
      </TDL>
    </DESC>
  </BODY>
</ENVELOPE>`;
  }

  /**
   * Builds query for bill-by-bill pending receivables/payables
   * @param {string} [companyName]
   */
  static buildOutstandingQuery(companyName) {
    const compTag = companyName ? `<SVCURRENTCOMPANY>${escapeXml(companyName)}</SVCURRENTCOMPANY>` : '';
    return `<ENVELOPE>
  <HEADER>
    <VERSION>1</VERSION>
    <TALLYREQUEST>Export</TALLYREQUEST>
    <TYPE>Collection</TYPE>
    <ID>BillsOutstanding</ID>
  </HEADER>
  <BODY>
    <DESC>
      <STATICVARIABLES>
        <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
        ${compTag}
      </STATICVARIABLES>
      <TDL>
        <TDLMESSAGE>
          <COLLECTION NAME="BillsOutstanding">
            <TYPE>Bills</TYPE>
            <FETCH>NAME, BILLDATE, CLOSINGBALANCE, DUEDATE, BILLCREDITPERIOD, LEDGERNAME</FETCH>
          </COLLECTION>
        </TDLMESSAGE>
      </TDL>
    </DESC>
  </BODY>
</ENVELOPE>`;
  }
}

module.exports = {
  TallyXmlBuilder,
  escapeXml,
  formatTallyDate
};

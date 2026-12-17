'use strict';

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

/**
 * Universal Intelligent Column Fuzzy Matcher for any Accounting/ERP data export
 */
class UniversalParser {
  static detectColumnMappings(headers = []) {
    const clean = (str) => String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    const patterns = {
      partyName: ['partyname', 'customername', 'customer', 'party', 'ledgername', 'clientname', 'accountname', 'name'],
      mobileNo: ['mobile', 'phone', 'contact', 'telephoneno', 'mobileno', 'phonenumber', 'contactno', 'cell'],
      gstin: ['gstin', 'gstno', 'gstnumber', 'tinno', 'tin', 'taxnumber', 'vatno', 'gst'],
      address: ['address', 'billingaddress', 'street', 'city', 'location', 'addr'],
      openingBal: ['openingbalance', 'openingbal', 'opbal', 'opening', 'prevbal'],
      vchNo: ['invoiceno', 'invoicenumber', 'billno', 'billnumber', 'voucherno', 'vchno', 'docno', 'vch'],
      vchDate: ['invoicedate', 'billdate', 'voucherdate', 'date', 'docdate', 'vchdate'],
      totalAmt: ['totalamount', 'grandtotal', 'netamount', 'total', 'billamount', 'amount', 'netamt', 'finalamount'],
      itemName: ['itemname', 'productname', 'item', 'product', 'description', 'partname', 'goods'],
      itemCode: ['itemcode', 'productcode', 'partcode', 'sku', 'code', 'barcode'],
      hsnCode: ['hsncode', 'hsn', 'sac', 'saccode', 'tariff'],
      qty: ['quantity', 'qty', 'billedqty', 'units', 'pieces', 'pcs'],
      rate: ['rate', 'unitprice', 'salesrate', 'price', 'salerate', 'mrp', 'cost'],
      taxPercent: ['taxpercent', 'taxrate', 'gstrate', 'gst', 'tax', 'sgst', 'cgst']
    };

    const suggested = {};

    for (const [field, fieldAliases] of Object.entries(patterns)) {
      for (const h of headers) {
        const cleanedH = clean(h);
        if (fieldAliases.includes(cleanedH) || fieldAliases.some(alias => cleanedH.includes(alias))) {
          if (!suggested[field]) {
            suggested[field] = h;
            break;
          }
        }
      }
    }

    return suggested;
  }

  static analyzeFile(filePath) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (rawRows.length === 0) {
      return {
        headers: [],
        suggestedMappings: {},
        sampleRows: [],
        totalRows: 0,
        detectedType: 'UNKNOWN'
      };
    }

    const headers = Object.keys(rawRows[0]);
    const suggestedMappings = this.detectColumnMappings(headers);

    let detectedType = 'MIXED';
    if (suggestedMappings.partyName && !suggestedMappings.vchNo && !suggestedMappings.itemName) {
      detectedType = 'PARTIES';
    } else if (suggestedMappings.itemName && !suggestedMappings.vchNo) {
      detectedType = 'ITEMS';
    } else if (suggestedMappings.vchNo) {
      detectedType = 'VOUCHERS';
    }

    return {
      sheetName,
      headers,
      suggestedMappings,
      sampleRows: rawRows.slice(0, 5),
      totalRows: rawRows.length,
      detectedType
    };
  }

  static parseWithMappings(filePath, mappings = {}) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    const parties = [];
    const items = [];
    const vouchers = [];

    const getVal = (row, key) => (key && row[key] !== undefined ? String(row[key]).trim() : '');

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];

      const pName = getVal(row, mappings.partyName);
      const vchNo = getVal(row, mappings.vchNo);
      const iName = getVal(row, mappings.itemName);

      if (pName && !vchNo && !iName) {
        parties.push({
          partyCode: getVal(row, mappings.partyCode) || `PARTY_${i + 1}`,
          name: pName,
          mobileNo: getVal(row, mappings.mobileNo).replace(/[^0-9]/g, ''),
          gstin: getVal(row, mappings.gstin).toUpperCase(),
          address: getVal(row, mappings.address),
          openingBal: parseFloat(getVal(row, mappings.openingBal) || 0) || 0,
          parentGrp: 'Sundry Debtors'
        });
      } else if (iName && !vchNo) {
        items.push({
          itemCode: getVal(row, mappings.itemCode) || `ITEM_${i + 1}`,
          name: iName,
          hsnCode: getVal(row, mappings.hsnCode),
          salesPrice: parseFloat(getVal(row, mappings.rate) || 0) || 0,
          stock: parseFloat(getVal(row, mappings.qty) || 0) || 0,
          taxRate: parseFloat(getVal(row, mappings.taxPercent) || 0) || 0
        });
      } else if (vchNo) {
        const existing = vouchers.find(v => v.vchNo === vchNo);
        const lineItem = iName ? {
          itemCode: getVal(row, mappings.itemCode) || 'GENERAL',
          name: iName,
          qty: parseFloat(getVal(row, mappings.qty) || 1) || 1,
          rate: parseFloat(getVal(row, mappings.rate) || 0) || 0,
          amount: parseFloat(getVal(row, mappings.totalAmt) || 0) || 0
        } : null;

        if (existing) {
          if (lineItem) existing.lines.push(lineItem);
        } else {
          vouchers.push({
            vchNo,
            type: 'Sales',
            date: getVal(row, mappings.vchDate) || new Date().toISOString().split('T')[0],
            partyName: pName || 'Customer',
            mobileNo: getVal(row, mappings.mobileNo).replace(/[^0-9]/g, ''),
            totalAmt: parseFloat(getVal(row, mappings.totalAmt) || 0) || 0,
            lines: lineItem ? [lineItem] : []
          });
        }
      }
    }

    return { parties, items, vouchers };
  }
}

module.exports = UniversalParser;


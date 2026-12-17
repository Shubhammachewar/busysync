'use strict';

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const MargDbfReader = require('./margDbfReader');

/**
 * Universal Marg ERP 9+ Data Parser
 * Supports:
 * 1. Direct Marg FoxPro DBF files (LEDGER.DBF, PROD.DBF, BILL.DBF, etc.)
 * 2. Marg company directories containing multiple DBF tables
 * 3. Marg exported Excel / CSV spreadsheets
 */
class MargParser {
  /**
   * Reads a single DBF table safely
   */
  static readDbfFile(filePath) {
    if (!fs.existsSync(filePath)) return [];
    try {
      const reader = new MargDbfReader(filePath);
      const res = reader.read();
      return res.records || [];
    } catch (err) {
      console.warn(`[MargParser] Notice reading ${path.basename(filePath)}:`, err.message);
      return [];
    }
  }

  /**
   * Helper to locate DBF files case-insensitively
   */
  static findFileInDir(dirPath, patterns = []) {
    if (!fs.existsSync(dirPath)) return null;
    try {
      const entries = fs.readdirSync(dirPath);
      for (const pattern of patterns) {
        const found = entries.find(e => e.toLowerCase() === pattern.toLowerCase());
        if (found) return path.join(dirPath, found);
      }
    } catch (_) {}
    return null;
  }

  /**
   * Parses all entities (parties, items, vouchers) from a Marg ERP folder
   */
  static parseDirectory(dirPath) {
    if (!fs.existsSync(dirPath)) {
      throw new Error(`Marg directory not found: ${dirPath}`);
    }

    const parties = [];
    const items = [];
    const vouchers = [];

    // 1. Locate and parse Ledger DBF
    const ledgerFile = this.findFileInDir(dirPath, [
      'ledger.dbf', 'account.dbf', 'party.dbf', 'am_acc.dbf', 'am_mst.dbf', 'mst_acc.dbf'
    ]);
    if (ledgerFile) {
      const recs = this.readDbfFile(ledgerFile);
      for (const r of recs) {
        const code = String(r.CODE || r.ACC_CODE || r.PARTY_CODE || r.AC_CODE || '').trim();
        const name = String(r.NAME || r.PARTY_NAME || r.ACC_NAME || r.PARTY || '').trim();
        if (!name && !code) continue;

        const address = [r.ADDRESS1, r.ADDRESS2, r.ADDRESS3, r.CITY, r.STATE, r.PIN]
          .filter(Boolean)
          .join(', ');

        parties.push({
          partyCode: code || `MARG_${parties.length + 1}`,
          name: name || code,
          mobileNo: String(r.MOBILE || r.PHONE || r.TEL || r.CONTACT || '').replace(/[^0-9]/g, ''),
          gstin: String(r.GSTNO || r.GSTIN || r.TIN_NO || '').trim().toUpperCase(),
          address,
          parentGrp: String(r.GROUP || r.GRP_NAME || r.TYPE || 'Sundry Debtors').trim(),
          openingBal: parseFloat(r.OP_BAL || r.OPENING || 0) || 0,
          currentBal: parseFloat(r.CL_BAL || r.CLOSING || r.BALANCE || 0) || 0,
          creditLimit: parseFloat(r.LIMIT || r.CREDIT_LIM || 0) || 0
        });
      }
    }

    // 2. Locate and parse Product / Item DBF
    const prodFile = this.findFileInDir(dirPath, [
      'prod.dbf', 'item.dbf', 'product.dbf', 'am_prod.dbf', 'mst_item.dbf', 'master.dbf'
    ]);
    if (prodFile) {
      const recs = this.readDbfFile(prodFile);
      for (const r of recs) {
        const code = String(r.PCODE || r.ICODE || r.CODE || r.ITEM_CODE || '').trim();
        const name = String(r.PNAME || r.INAME || r.NAME || r.ITEM_NAME || r.PRODUCT || '').trim();
        if (!name && !code) continue;

        items.push({
          itemCode: code || `MARG_ITEM_${items.length + 1}`,
          name: name || code,
          pack: String(r.PACK || r.PACKING || '').trim(),
          mrp: parseFloat(r.MRP || 0) || 0,
          purchaseRate: parseFloat(r.RATE || r.PUR_RATE || r.PRATE || 0) || 0,
          saleRate: parseFloat(r.SRATE || r.SALE_RATE || r.A_RATE || 0) || 0,
          taxPercent: parseFloat(r.TAX_PER || r.GST || r.SGST || 0) || 0,
          hsnCode: String(r.HSN_CODE || r.HSN || '').trim(),
          companyName: String(r.COMPANY || r.MFG || r.MFR || '').trim(),
          rack: String(r.RACK || r.RACK_NO || '').trim(),
          stock: parseFloat(r.STOCK || r.CLOSING || r.QTY || 0) || 0,
          batchNo: String(r.BATCH || r.BATCH_NO || '').trim(),
          expiry: String(r.EXPIRY || r.EXP_DATE || '').trim()
        });
      }
    }

    // 3. Locate and parse Sale Bill / Invoice DBF
    const billFile = this.findFileInDir(dirPath, [
      'bill.dbf', 'sale.dbf', 'invoice.dbf', 'am_bill.dbf', 'tran.dbf', 'trans.dbf'
    ]);
    const billItemFile = this.findFileInDir(dirPath, [
      'billitem.dbf', 'saleitem.dbf', 'invitem.dbf', 'am_tran.dbf'
    ]);

    const itemMap = new Map();
    if (billItemFile) {
      const itemRecs = this.readDbfFile(billItemFile);
      for (const ir of itemRecs) {
        const billNo = String(ir.BILL_NO || ir.VCH_NO || ir.BILLNO || '').trim();
        if (!billNo) continue;
        if (!itemMap.has(billNo)) itemMap.set(billNo, []);
        itemMap.get(billNo).push({
          itemCode: String(ir.ITEM_CODE || ir.PCODE || ir.ICODE || '').trim(),
          name: String(ir.ITEM_NAME || ir.PNAME || '').trim(),
          qty: parseFloat(ir.QTY || ir.QUANTITY || 0) || 0,
          rate: parseFloat(ir.RATE || ir.PRICE || 0) || 0,
          amount: parseFloat(ir.AMOUNT || ir.NET_AMT || 0) || 0,
          batchNo: String(ir.BATCH || ir.BATCH_NO || '').trim(),
          expiry: String(ir.EXPIRY || '').trim()
        });
      }
    }

    if (billFile) {
      const billRecs = this.readDbfFile(billFile);
      for (const b of billRecs) {
        const billNo = String(b.BILL_NO || b.VCH_NO || b.INV_NO || b.BILLNO || '').trim();
        if (!billNo) continue;

        const partyName = String(b.PARTY_NAME || b.NAME || b.PARTY || '').trim();
        const dateStr = b.DATE || b.BILL_DATE || new Date().toISOString().split('T')[0];
        const lines = itemMap.get(billNo) || [];

        vouchers.push({
          vchNo: billNo,
          type: 'Sales',
          date: dateStr,
          partyName,
          partyCode: String(b.PARTY_CODE || b.CODE || '').trim(),
          mobileNo: String(b.MOBILE || b.PHONE || '').replace(/[^0-9]/g, ''),
          totalAmt: parseFloat(b.AMOUNT || b.NET_AMT || b.TOTAL || 0) || 0,
          taxAmt: parseFloat(b.TAX_AMT || b.GST_AMT || 0) || 0,
          discount: parseFloat(b.DISCOUNT || b.DISC || 0) || 0,
          lines
        });
      }
    }

    return {
      parties,
      items,
      vouchers,
      summary: {
        partiesCount: parties.length,
        itemsCount: items.length,
        vouchersCount: vouchers.length
      }
    };
  }

  /**
   * Parses exported Marg Excel or CSV spreadsheets
   */
  static parseExcel(filePath) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`Marg Excel file not found: ${filePath}`);
    }

    const workbook = XLSX.readFile(filePath);
    const parties = [];
    const items = [];
    const vouchers = [];

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      if (!rows.length) continue;

      const firstRow = rows[0];
      const keys = Object.keys(firstRow).map(k => k.toLowerCase().trim());

      const isPartySheet = keys.some(k => k.includes('party') || k.includes('ledger') || k.includes('customer') || k.includes('debtor'));
      const isItemSheet = keys.some(k => k.includes('item') || k.includes('product') || k.includes('stock') || k.includes('mrp'));
      const isVoucherSheet = keys.some(k => k.includes('bill') || k.includes('invoice') || k.includes('voucher') || k.includes('sale'));

      for (const row of rows) {
        const getVal = (fields) => {
          for (const key of Object.keys(row)) {
            const cleanKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
            for (const f of fields) {
              if (cleanKey.includes(f)) return row[key];
            }
          }
          return '';
        };

        if (isPartySheet || (!isItemSheet && !isVoucherSheet && getVal(['customer', 'party', 'ledger']))) {
          const name = String(getVal(['partyname', 'customername', 'ledgername', 'name', 'party'])).trim();
          if (name) {
            parties.push({
              partyCode: String(getVal(['code', 'partycode', 'id'])).trim() || `MARG_${parties.length + 1}`,
              name,
              mobileNo: String(getVal(['mobile', 'phone', 'contact'])).replace(/[^0-9]/g, ''),
              gstin: String(getVal(['gst', 'gstin', 'tin'])).trim().toUpperCase(),
              address: String(getVal(['address', 'city', 'location'])).trim(),
              openingBal: parseFloat(getVal(['opening', 'balance', 'opbal']) || 0) || 0,
              parentGrp: 'Sundry Debtors'
            });
          }
        } else if (isItemSheet) {
          const name = String(getVal(['itemname', 'productname', 'item', 'product', 'name'])).trim();
          if (name) {
            items.push({
              itemCode: String(getVal(['itemcode', 'code', 'productcode'])).trim() || `MARG_ITEM_${items.length + 1}`,
              name,
              mrp: parseFloat(getVal(['mrp']) || 0) || 0,
              saleRate: parseFloat(getVal(['rate', 'salerate', 'price']) || 0) || 0,
              hsnCode: String(getVal(['hsn', 'hsncode'])).trim(),
              stock: parseFloat(getVal(['stock', 'qty', 'quantity']) || 0) || 0
            });
          }
        } else if (isVoucherSheet) {
          const vchNo = String(getVal(['billno', 'invoiceno', 'vchno', 'no'])).trim();
          if (vchNo) {
            vouchers.push({
              vchNo,
              type: 'Sales',
              date: String(getVal(['date', 'billdate']) || new Date().toISOString().split('T')[0]),
              partyName: String(getVal(['party', 'customer', 'partyname'])).trim(),
              totalAmt: parseFloat(getVal(['amount', 'total', 'netamount']) || 0) || 0,
              lines: []
            });
          }
        }
      }
    }

    return { parties, items, vouchers };
  }
}

module.exports = MargParser;


'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const sqlite3 = require('sqlite3').verbose();
const XLSX = require('xlsx');

/**
 * Universal myBillBook (FloBiz) Data Parser
 * Supports:
 * 1. Direct SQLite database files (.db)
 * 2. myBillBook backup archives (.mbb / .zip)
 * 3. Exported Excel / CSV reports (Parties, Stock, Invoices)
 */
class MyBillBookParser {
  static querySqlite(dbPath, sql, params = []) {
    return new Promise((resolve, reject) => {
      const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
        if (err) return reject(err);
      });

      db.all(sql, params, (err, rows) => {
        db.close();
        if (err) return reject(err);
        resolve(rows || []);
      });
    });
  }

  static extractBackup(backupFilePath) {
    if (!fs.existsSync(backupFilePath)) {
      throw new Error(`myBillBook backup file not found: ${backupFilePath}`);
    }

    const tempDir = path.join(path.dirname(backupFilePath), `mbb_extracted_${Date.now()}`);
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    try {
      let extracted = false;
      try {
        execSync(`tar -xf "${backupFilePath}" -C "${tempDir}"`, { stdio: 'ignore', timeout: 30000 });
        extracted = true;
      } catch (_) {}

      if (!extracted) {
        execSync(
          `powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Path '${backupFilePath}' -DestinationPath '${tempDir}' -Force"`,
          { stdio: 'ignore', timeout: 45000 }
        );
      }

      // Find .db file inside extracted contents
      let foundDb = null;
      const scanForDb = (dir) => {
        const files = fs.readdirSync(dir, { withFileTypes: true });
        for (const file of files) {
          const full = path.join(dir, file.name);
          if (file.isDirectory()) {
            scanForDb(full);
          } else if (file.name.toLowerCase().endsWith('.db') || file.name.toLowerCase().endsWith('.sqlite')) {
            foundDb = full;
            return;
          }
        }
      };
      scanForDb(tempDir);

      return {
        extractedDir: tempDir,
        dbPath: foundDb,
        cleanup: () => {
          try {
            fs.rmSync(tempDir, { recursive: true, force: true });
          } catch (_) {}
        }
      };
    } catch (err) {
      throw new Error(`Failed to extract myBillBook backup archive: ${err.message}`);
    }
  }

  static async parseDatabase(dbPath) {
    if (!fs.existsSync(dbPath)) {
      throw new Error(`SQLite database not found: ${dbPath}`);
    }

    const tableRows = await this.querySqlite(dbPath, "SELECT name FROM sqlite_master WHERE type='table'");
    const tableNames = tableRows.map(r => r.name.toLowerCase());

    const parties = [];
    const items = [];
    const transactions = [];

    // 1. Parties / Customers
    const partyTable = tableNames.find(t =>
      t.includes('party') || t.includes('customer') || t.includes('contact') || t.includes('client')
    );
    if (partyTable) {
      try {
        const pRows = await this.querySqlite(dbPath, `SELECT * FROM "${partyTable}"`);
        for (const r of pRows) {
          const name = r.name || r.party_name || r.customer_name || r.title || '';
          if (!name) continue;

          parties.push({
            partyId: String(r.id || r._id || r.party_id || parties.length + 1),
            name: String(name).trim(),
            mobileNo: String(r.phone || r.mobile || r.phone_number || r.contact_number || '').replace(/[^0-9]/g, ''),
            gstin: String(r.gstin || r.gst_number || r.gst_no || '').trim().toUpperCase(),
            address: [r.address, r.billing_address, r.city, r.state, r.pincode].filter(Boolean).join(', '),
            openingBal: parseFloat(r.opening_balance || r.balance || 0) || 0,
            creditLimit: parseFloat(r.credit_limit || 0) || 0,
            parentGrp: r.party_type ? String(r.party_type) : 'Sundry Debtors'
          });
        }
      } catch (err) {
        console.warn('[MyBillBookParser] Party extraction warning:', err.message);
      }
    }

    // 2. Items / Products
    const itemTable = tableNames.find(t =>
      t.includes('item') || t.includes('product') || t.includes('stock')
    );
    if (itemTable) {
      try {
        const iRows = await this.querySqlite(dbPath, `SELECT * FROM "${itemTable}"`);
        for (const r of iRows) {
          const name = r.name || r.item_name || r.product_name || r.title || '';
          if (!name) continue;

          items.push({
            itemId: String(r.id || r._id || r.item_id || items.length + 1),
            name: String(name).trim(),
            itemCode: String(r.item_code || r.code || r.sku || `MBB_${items.length + 1}`),
            hsnCode: String(r.hsn || r.hsn_code || r.hsn_sac || '').trim(),
            salesPrice: parseFloat(r.sales_price || r.price || r.rate || r.selling_price || 0) || 0,
            purchasePrice: parseFloat(r.purchase_price || r.cost_price || 0) || 0,
            stock: parseFloat(r.stock || r.current_stock || r.quantity || 0) || 0,
            taxRate: parseFloat(r.tax_rate || r.gst_rate || r.tax_percentage || 0) || 0,
            unit: String(r.unit || r.measuring_unit || 'PCS').trim()
          });
        }
      } catch (err) {
        console.warn('[MyBillBookParser] Item extraction warning:', err.message);
      }
    }

    // 3. Transactions / Invoices
    const vchTable = tableNames.find(t =>
      t.includes('invoice') || t.includes('voucher') || t.includes('transaction') || t.includes('sale')
    );
    if (vchTable) {
      try {
        const vRows = await this.querySqlite(dbPath, `SELECT * FROM "${vchTable}" ORDER BY rowid DESC LIMIT 500`);
        for (const r of vRows) {
          const vchNo = String(r.invoice_number || r.voucher_no || r.bill_number || r.invoice_no || r.id || '').trim();
          if (!vchNo) continue;

          transactions.push({
            vchNo,
            type: 'Sales',
            date: r.date || r.invoice_date || r.created_at || new Date().toISOString().split('T')[0],
            partyName: String(r.party_name || r.customer_name || 'Customer').trim(),
            mobileNo: String(r.phone || r.mobile || '').replace(/[^0-9]/g, ''),
            totalAmt: parseFloat(r.total_amount || r.total || r.grand_total || r.amount || 0) || 0,
            lines: []
          });
        }
      } catch (err) {
        console.warn('[MyBillBookParser] Voucher extraction warning:', err.message);
      }
    }

    return { parties, items, transactions };
  }

  static parseExcel(filePath) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`myBillBook Excel file not found: ${filePath}`);
    }

    const workbook = XLSX.readFile(filePath);
    const parties = [];
    const items = [];
    const transactions = [];

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      if (!rows.length) continue;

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

        const partyName = String(getVal(['partyname', 'customername', 'party', 'customer'])).trim();
        const itemName = String(getVal(['itemname', 'productname', 'item', 'product'])).trim();
        const vchNo = String(getVal(['invoiceno', 'billno', 'voucherno'])).trim();

        if (partyName && !itemName && !vchNo) {
          parties.push({
            partyId: `MBB_P_${parties.length + 1}`,
            name: partyName,
            mobileNo: String(getVal(['mobile', 'phone', 'contact'])).replace(/[^0-9]/g, ''),
            gstin: String(getVal(['gstin', 'gst', 'taxnumber'])).trim().toUpperCase(),
            address: String(getVal(['address', 'city', 'state'])).trim(),
            openingBal: parseFloat(getVal(['opening', 'balance']) || 0) || 0,
            parentGrp: 'Sundry Debtors'
          });
        } else if (itemName) {
          items.push({
            itemId: `MBB_I_${items.length + 1}`,
            name: itemName,
            itemCode: String(getVal(['itemcode', 'code', 'sku'])).trim() || `MBB_ITEM_${items.length + 1}`,
            hsnCode: String(getVal(['hsn', 'hsncode'])).trim(),
            salesPrice: parseFloat(getVal(['salesprice', 'salerate', 'rate', 'price']) || 0) || 0,
            stock: parseFloat(getVal(['stock', 'quantity', 'qty']) || 0) || 0
          });
        } else if (vchNo) {
          transactions.push({
            vchNo,
            type: 'Sales',
            date: String(getVal(['date', 'invoicedate']) || new Date().toISOString().split('T')[0]),
            partyName: String(getVal(['party', 'customer'])).trim() || 'Customer',
            totalAmt: parseFloat(getVal(['totalamount', 'total', 'amount']) || 0) || 0,
            lines: []
          });
        }
      }
    }

    return { parties, items, transactions };
  }
}

module.exports = MyBillBookParser;


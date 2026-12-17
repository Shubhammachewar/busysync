'use strict';

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const sqlite3 = require('sqlite3').verbose();
const XLSX = require('xlsx');

/**
 * Universal Vyapar Software Data Parser
 * Supports:
 * 1. Direct Vyapar SQLite databases (.db / company.db)
 * 2. Vyapar backup archives (.vyapar / .zip)
 * 3. Vyapar exported Excel spreadsheets (.xlsx / .xls / .csv)
 */
class VyaparParser {
  /**
   * Helper to open and query an SQLite database using Promises
   */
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

  /**
   * Extracts a .vyapar (or .zip) backup archive into a temporary folder
   * and locates the internal SQLite database.
   */
  static extractVyaparBackup(backupFilePath) {
    if (!fs.existsSync(backupFilePath)) {
      throw new Error(`Vyapar backup file not found: ${backupFilePath}`);
    }

    const tempDir = path.join(path.dirname(backupFilePath), `vyapar_extracted_${Date.now()}`);
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

    try {
      // Use Windows built-in tar or PowerShell Expand-Archive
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

      // Find the SQLite database file (.db, .sqlite, .sqlite3, or company files)
      const findDbFile = (dir) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const e of entries) {
          const full = path.join(dir, e.name);
          if (e.isDirectory()) {
            const found = findDbFile(full);
            if (found) return found;
          } else {
            const lower = e.name.toLowerCase();
            if (lower.endsWith('.db') || lower.endsWith('.sqlite') || lower.endsWith('.sqlite3') || lower === 'database' || lower === 'company') {
              return full;
            }
          }
        }
        return null;
      };

      const foundDb = findDbFile(tempDir);
      if (!foundDb) {
        throw new Error('No SQLite database found inside the .vyapar backup archive.');
      }

      return {
        tempDir,
        dbPath: foundDb,
        cleanup: () => {
          try {
            fs.rmSync(tempDir, { recursive: true, force: true });
          } catch (_) {}
        }
      };
    } catch (err) {
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (_) {}
      throw err;
    }
  }

  /**
   * Introspects SQLite database tables to determine schema variant
   */
  static async getTableSchema(dbPath) {
    const tables = await this.querySqlite(dbPath, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
    const tableNames = tables.map(t => t.name.toLowerCase());
    return {
      tableNames,
      rawTables: tables.map(t => t.name)
    };
  }

  /**
   * Intelligently reads Company Profile from Vyapar SQLite database
   */
  static async parseCompany(dbPath) {
    const { tableNames, rawTables } = await this.getTableSchema(dbPath);

    const compTable = rawTables.find(t => {
      const lower = t.toLowerCase();
      return lower.includes('company') || lower.includes('business') || lower.includes('firm') || lower.includes('profile');
    });

    let companyName = path.basename(dbPath, path.extname(dbPath));
    let address = '';
    let gstin = '';
    let phone = '';
    let email = '';

    if (compTable) {
      try {
        const rows = await this.querySqlite(dbPath, `SELECT * FROM "${compTable}" LIMIT 1`);
        if (rows.length > 0) {
          const r = rows[0];
          companyName = r.business_name || r.company_name || r.name || r.firm_name || r.title || companyName;
          address = r.address || r.business_address || r.billing_address || r.addr || '';
          gstin = r.gstin || r.gst_number || r.gst_no || r.tax_number || '';
          phone = r.phone || r.mobile || r.contact_number || r.phone_number || '';
          email = r.email || r.email_id || '';
        }
      } catch (_) {}
    }

    const companyCode = `VYAPAR_${companyName.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase().slice(0, 16)}`;

    return {
      companyCode,
      name: companyName,
      address,
      gstin,
      phone,
      email,
      software: 'VYAPAR',
      softwareLabel: 'Vyapar Accounting App',
      path: dbPath
    };
  }

  /**
   * Intelligently reads Parties / Customers / Suppliers from Vyapar SQLite database
   */
  static async parseParties(dbPath) {
    const { rawTables } = await this.getTableSchema(dbPath);

    const partyTable = rawTables.find(t => {
      const lower = t.toLowerCase();
      return lower.includes('part') || lower.includes('customer') || lower.includes('contact') || lower.includes('client');
    });

    if (!partyTable) return [];

    try {
      const rows = await this.querySqlite(dbPath, `SELECT * FROM "${partyTable}"`);
      return rows.map((r, idx) => {
        const name = (r.name || r.party_name || r.customer_name || r.contact_name || `Party ${idx + 1}`).trim();
        const mobile = (r.phone_number || r.mobile || r.phone || r.contact_number || r.mobile_no || '').toString().trim();
        const address = (r.address || r.billing_address || r.party_address || '').toString().trim();
        const gstin = (r.gstin || r.gst_number || r.gst_no || '').toString().trim();
        const partyType = (r.party_type || r.type || 'CUSTOMER').toString().toUpperCase();
        const openingBal = parseFloat(r.opening_balance || r.balance || r.opening_bal || 0) || 0;
        const closingBal = parseFloat(r.closing_balance || r.current_balance || r.current_bal || openingBal) || 0;
        const creditLimit = parseFloat(r.credit_limit || 0) || 0;
        const email = (r.email || r.email_id || '').toString().trim();

        return {
          masterCode: `VY_ACC_${r.id || idx + 1}`,
          name,
          printName: name,
          mobileNo: mobile,
          address,
          gstin,
          parentGrp: partyType.includes('SUPPLIER') || partyType.includes('VENDOR') ? 'Sundry Creditors' : 'Sundry Debtors',
          openingBal,
          closingBal,
          creditLimit,
          email
        };
      });
    } catch (err) {
      console.warn('[VyaparParser] Notice reading parties table:', err.message);
      return [];
    }
  }

  /**
   * Intelligently reads Products / Items from Vyapar SQLite database
   */
  static async parseItems(dbPath) {
    const { rawTables } = await this.getTableSchema(dbPath);

    const itemTable = rawTables.find(t => {
      const lower = t.toLowerCase();
      return lower.includes('item') || lower.includes('product') || lower.includes('good') || lower.includes('inventory');
    });

    if (!itemTable) return [];

    try {
      const rows = await this.querySqlite(dbPath, `SELECT * FROM "${itemTable}"`);
      return rows.map((r, idx) => {
        const name = (r.name || r.item_name || r.product_name || `Item ${idx + 1}`).trim();
        const itemCode = (r.item_code || r.code || r.sku || r.barcode || `VY_ITEM_${r.id || idx + 1}`).toString().trim();
        const salesPrice = parseFloat(r.sale_price || r.sales_price || r.price || r.mrp || 0) || 0;
        const purchasePrice = parseFloat(r.purchase_price || r.cost_price || 0) || 0;
        const taxRate = parseFloat(r.tax_rate || r.gst_rate || r.tax_percentage || 0) || 0;
        const hsnCode = (r.hsn_code || r.hsn || r.sac_code || '').toString().trim();
        const unit = (r.unit || r.measuring_unit || 'PCS').toString().trim().toUpperCase();
        const openingStock = parseFloat(r.opening_stock || r.opening_quantity || 0) || 0;
        const currentStock = parseFloat(r.current_stock || r.quantity || r.stock || openingStock) || 0;
        const category = (r.category || r.category_name || r.group_name || 'General').toString().trim();

        return {
          itemCode,
          name,
          printName: name,
          alias: itemCode,
          parentGrp: category,
          hsnCode,
          unit,
          salesPrice,
          purchasePrice,
          taxRate,
          openingStock,
          currentStock
        };
      });
    } catch (err) {
      console.warn('[VyaparParser] Notice reading items table:', err.message);
      return [];
    }
  }

  /**
   * Intelligently reads Sales, Purchases, Receipts, and Payments from Vyapar SQLite database
   */
  static async parseTransactions(dbPath) {
    const { rawTables } = await this.getTableSchema(dbPath);

    const txnTable = rawTables.find(t => {
      const lower = t.toLowerCase();
      return lower.includes('transaction') || lower.includes('invoice') || lower.includes('sale') || lower.includes('voucher') || lower.includes('order');
    });

    if (!txnTable) return [];

    // Check if separate line items table exists
    const itemTable = rawTables.find(t => {
      const lower = t.toLowerCase();
      return (lower.includes('invoice_item') || lower.includes('transaction_item') || lower.includes('order_item') || lower.includes('sale_item'));
    });

    let lineItemsMap = new Map();
    if (itemTable) {
      try {
        const itemRows = await this.querySqlite(dbPath, `SELECT * FROM "${itemTable}"`);
        for (const item of itemRows) {
          const foreignKey = item.invoice_id || item.transaction_id || item.order_id || item.txn_id || item.vch_id;
          if (foreignKey) {
            const list = lineItemsMap.get(String(foreignKey)) || [];
            list.push({
              itemCode: item.item_code || item.code || `ITEM_${item.id || list.length + 1}`,
              itemName: item.item_name || item.name || item.description || 'Item',
              qty: parseFloat(item.quantity || item.qty || 1) || 1,
              rate: parseFloat(item.rate || item.unit_price || item.price || 0) || 0,
              amount: parseFloat(item.amount || item.total || 0) || 0,
              taxRate: parseFloat(item.tax_rate || item.gst_rate || 0) || 0,
              unit: (item.unit || 'PCS').toString().toUpperCase()
            });
            lineItemsMap.set(String(foreignKey), list);
          }
        }
      } catch (_) {}
    }

    try {
      const rows = await this.querySqlite(dbPath, `SELECT * FROM "${txnTable}" ORDER BY rowid DESC`);
      return rows.map((r, idx) => {
        const txnId = r.id || r.invoice_id || r.transaction_id || idx + 1;
        const vchNo = (r.invoice_number || r.invoice_no || r.bill_no || r.vch_no || r.order_number || `VY-${txnId}`).toString().trim();
        const rawType = (r.transaction_type || r.type || r.invoice_type || 'SALE').toString().toUpperCase();

        let type = 'SALES';
        if (rawType.includes('PURCHASE')) type = 'PURCHASE';
        else if (rawType.includes('PAYMENT_IN') || rawType.includes('RECEIPT')) type = 'RECEIPT';
        else if (rawType.includes('PAYMENT_OUT') || rawType.includes('PAYMENT')) type = 'PAYMENT';
        else if (rawType.includes('CREDIT_NOTE')) type = 'CREDIT_NOTE';
        else if (rawType.includes('DEBIT_NOTE')) type = 'DEBIT_NOTE';

        const date = r.date || r.invoice_date || r.created_at || new Date().toISOString().slice(0, 10);
        const totalAmt = parseFloat(r.total_amount || r.total || r.grand_total || r.amount || 0) || 0;
        const partyName = (r.party_name || r.customer_name || r.party || 'Cash Customer').toString().trim();
        const mobileNo = (r.phone_number || r.mobile || r.phone || '').toString().trim();
        const paymentType = (r.payment_type || r.payment_mode || 'CREDIT').toString().toUpperCase();

        const vchCode = `VY_${vchNo.replace(/[^a-zA-Z0-9_-]/g, '_')}_${date.replace(/[^0-9]/g, '')}_${idx}`;
        const items = lineItemsMap.get(String(txnId)) || [];

        return {
          vchCode,
          vchNo,
          type,
          date: new Date(date).toISOString().slice(0, 10),
          totalAmt,
          partyName,
          mobileNo,
          paymentType,
          items
        };
      });
    } catch (err) {
      console.warn('[VyaparParser] Notice reading transactions table:', err.message);
      return [];
    }
  }

  /**
   * Ingests and parses Vyapar Excel exports (.xlsx / .xls / .csv)
   */
  static parseExcelReport(filePath) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const workbook = XLSX.readFile(filePath);
    const sheetNames = workbook.SheetNames;
    const result = {
      parties: [],
      items: [],
      sales: []
    };

    for (const sName of sheetNames) {
      const lower = sName.toLowerCase();
      const sheet = workbook.Sheets[sName];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: '' });

      if (lower.includes('part') || lower.includes('customer') || lower.includes('all parties')) {
        result.parties = json.map((row, idx) => ({
          masterCode: `VY_XLS_ACC_${idx + 1}`,
          name: row['Party Name'] || row['Name'] || row['Customer Name'] || `Party ${idx + 1}`,
          printName: row['Party Name'] || row['Name'] || `Party ${idx + 1}`,
          mobileNo: String(row['Phone Number'] || row['Mobile'] || row['Phone'] || '').trim(),
          address: String(row['Address'] || '').trim(),
          gstin: String(row['GSTIN'] || row['GST No'] || '').trim(),
          parentGrp: String(row['Party Type'] || '').toUpperCase().includes('SUPPLIER') ? 'Sundry Creditors' : 'Sundry Debtors',
          openingBal: parseFloat(row['Opening Balance'] || 0) || 0,
          closingBal: parseFloat(row['Closing Balance'] || row['Receivable'] || 0) || 0
        }));
      } else if (lower.includes('item') || lower.includes('product') || lower.includes('stock')) {
        result.items = json.map((row, idx) => ({
          itemCode: String(row['Item Code'] || row['Code'] || `VY_XLS_ITEM_${idx + 1}`).trim(),
          name: row['Item Name'] || row['Name'] || `Item ${idx + 1}`,
          printName: row['Item Name'] || row['Name'] || `Item ${idx + 1}`,
          salesPrice: parseFloat(row['Sale Price'] || row['MRP'] || 0) || 0,
          purchasePrice: parseFloat(row['Purchase Price'] || 0) || 0,
          taxRate: parseFloat(row['Tax Rate'] || row['GST %'] || 0) || 0,
          hsnCode: String(row['HSN Code'] || row['HSN'] || '').trim(),
          unit: String(row['Unit'] || 'PCS').toUpperCase(),
          currentStock: parseFloat(row['Current Stock'] || row['Quantity'] || 0) || 0
        }));
      } else if (lower.includes('sale') || lower.includes('daybook') || lower.includes('invoice')) {
        result.sales = json.map((row, idx) => ({
          vchCode: `VY_XLS_SALE_${row['Invoice No'] || row['Bill No'] || idx + 1}`,
          vchNo: String(row['Invoice No'] || row['Bill No'] || `VY-${idx + 1}`).trim(),
          type: 'SALES',
          date: row['Date'] || new Date().toISOString().slice(0, 10),
          partyName: row['Party Name'] || row['Customer Name'] || 'Cash Customer',
          totalAmt: parseFloat(row['Total Amount'] || row['Total'] || row['Amount'] || 0) || 0,
          mobileNo: String(row['Phone Number'] || row['Mobile'] || '').trim()
        }));
      }
    }

    return result;
  }
}

module.exports = VyaparParser;


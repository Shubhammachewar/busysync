'use strict';

const fs = require('fs');
const path = require('path');
const { resolvePrimaryCompanyCode } = require('../../src/utils/companyHelper');

// Try loading XLSX from backend or frontend node_modules
let XLSX;
try {
  const backendXlsx = path.join(__dirname, '..', '..', 'node_modules', 'xlsx');
  XLSX = fs.existsSync(backendXlsx) ? require(backendXlsx) : require('xlsx');
} catch {
  try {
    const frontendXlsx = path.join(__dirname, '..', '..', '..', 'frontend', 'node_modules', 'xlsx');
    XLSX = require(frontendXlsx);
  } catch (err) {
    console.warn('[AdvExportGenerator] Notice: xlsx package not found, Excel exports will fallback to CSV.', err.message);
    XLSX = null;
  }
}

// Try loading PrismaClient from backend
let PrismaClient;
try {
  const backendPrisma = path.join(__dirname, '..', '..', 'node_modules', '@prisma/client');
  const prismaPkg = fs.existsSync(backendPrisma) ? require(backendPrisma) : require('@prisma/client');
  PrismaClient = prismaPkg.PrismaClient;
} catch {
  PrismaClient = null;
}

/**
 * Standard group mapper: Maps BUSY account parent groups to AdvPACK / PFA 9.1 standard ledger groups
 */
function mapBusyGroupToAdv(busyGroup = '') {
  const g = String(busyGroup).toLowerCase().trim();
  if (g.includes('debtor') || g.includes('customer')) return 'Sundry Debtors';
  if (g.includes('creditor') || g.includes('supplier')) return 'Sundry Creditors';
  if (g.includes('bank account') || g.includes('bank')) return 'Bank Accounts';
  if (g.includes('cash')) return 'Cash-in-hand';
  if (g.includes('direct exp') || g.includes('hamali') || g.includes('freight')) return 'Direct Expenses';
  if (g.includes('indirect exp') || g.includes('admn') || g.includes('welfare') || g.includes('salary')) return 'Indirect Expenses';
  if (g.includes('direct inc')) return 'Direct Incomes';
  if (g.includes('indirect inc')) return 'Indirect Incomes';
  if (g.includes('purchase')) return 'Purchase Accounts';
  if (g.includes('sale')) return 'Sales Accounts';
  if (g.includes('tax') || g.includes('duties') || g.includes('gst')) return 'Duties & Taxes';
  if (g.includes('capital') || g.includes('equity') || g.includes('reserves')) return 'Capital Account';
  if (g.includes('fixed asset')) return 'Fixed Assets';
  if (g.includes('current asset')) return 'Current Assets';
  if (g.includes('current liab')) return 'Current Liabilities';
  if (g.includes('loan') || g.includes('borrow')) return 'Secured / Unsecured Loans';
  return busyGroup || 'General Ledger';
}

/**
 * Standard tax rate extractor from BUSY tax category string
 */
function extractTaxRate(taxCategory = '') {
  const str = String(taxCategory);
  const match = str.match(/(\d+(\.\d+)?)%/);
  if (match) return parseFloat(match[1]);
  if (str.includes('18')) return 18;
  if (str.includes('12')) return 12;
  if (str.includes('5')) return 5;
  if (str.includes('28')) return 28;
  return 0;
}

/**
 * Formats a Date object to DD/MM/YYYY or YYYY-MM-DD
 */
function formatDate(d, format = 'DD/MM/YYYY') {
  if (!d) return '';
  const date = new Date(d);
  if (isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  if (format === 'YYYY-MM-DD') return `${year}-${month}-${day}`;
  return `${day}/${month}/${year}`;
}

/**
 * Helper: Escapes CSV fields properly
 */
function csvEscape(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * AdvExportGenerator: Generates AdvPACK / PFA 9.1 formatted import files
 * in Excel (.xlsx), CSV (.csv), and XML (.xml) formats.
 */
class AdvExportGenerator {
  constructor(options = {}) {
    this.options = options;
    this.prisma = null;
    if (PrismaClient) {
      try {
        this.prisma = new PrismaClient();
      } catch {
        this.prisma = null;
      }
    }
  }

  /**
   * Loads complete company data from Prisma SQLite DB or local Data/ JSON fallback
   */
  async loadCompanyData(companyCode = '') {
    companyCode = await resolvePrimaryCompanyCode(this.prisma, companyCode);
    let company = null;
    let accounts = [];
    let items = [];
    let batches = [];
    let vouchers = [];

    // 1. Try loading from Prisma SQLite
    if (this.prisma) {
      try {
        company = await this.prisma.company.findUnique({
          where: { companyCode },
          include: { financialYears: true }
        });

        if (company) {
          const fyIds = (company.financialYears || []).map(fy => fy.id);

          const [accList, itemList, batchList, vchList] = await Promise.all([
            this.prisma.account.findMany({ where: { companyId: company.id } }),
            this.prisma.item.findMany({ where: { companyId: company.id } }),
            this.prisma.batch.findMany({ where: { companyId: company.id } }),
            this.prisma.voucher.findMany({
              where: { financialYearId: { in: fyIds } },
              take: this.options.maxVouchers || 1000,
              orderBy: { date: 'asc' },
              include: { items: true, billSundries: true }
            })
          ]);

          accounts = accList;
          items = itemList;
          batches = batchList;
          vouchers = vchList;
        }
      } catch (err) {
        console.warn(`[AdvExportGenerator] Prisma load note: ${err.message}. Trying local JSON fallback...`);
      }
    }

    // 2. Fallback to local Data/{companyCode} JSON if Prisma returned empty or unavailable
    if (!company) {
      const dataDir = fs.existsSync(path.join(__dirname, '..', '..', 'data', companyCode))
        ? path.join(__dirname, '..', '..', 'data', companyCode)
        : path.join(__dirname, '..', '..', '..', 'Data', companyCode);
      const companyJsonPath = path.join(dataDir, 'company.json');
      const companyDataJsonPath = path.join(dataDir, 'company_data.json');
      const mastersJsonPath = path.join(dataDir, 'masters.json');

      if (fs.existsSync(companyJsonPath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(companyJsonPath, 'utf8'));
          company = {
            companyCode,
            name: raw.Name || raw.PrintName || `Company ${companyCode}`,
            gstin: raw.GSTNo || '',
            address: raw.Address1 || ''
          };
        } catch (_) {}
      }

      if (fs.existsSync(mastersJsonPath)) {
        try {
          const m = JSON.parse(fs.readFileSync(mastersJsonPath, 'utf8'));
          accounts = m.accounts || [];
          items = m.items || [];
          batches = m.batches || [];
        } catch (_) {}
      }

      if (fs.existsSync(companyDataJsonPath) && accounts.length === 0) {
        try {
          const cd = JSON.parse(fs.readFileSync(companyDataJsonPath, 'utf8'));
          if (cd.masters) {
            accounts = cd.masters.accounts || [];
            items = cd.masters.items || [];
          }
        } catch (_) {}
      }
    }

    if (!company) {
      company = {
        companyCode,
        name: `Company ${companyCode}`,
        gstin: '',
        address: ''
      };
    }

    return {
      company,
      accounts,
      items,
      batches,
      vouchers
    };
  }

  /**
   * Prepares normalized rows for AdvPACK / PFA 9.1 import
   */
  prepareAdvDataset(rawData) {
    const { company, accounts, items, batches, vouchers } = rawData;

    // 1. Normalized Accounts
    const advAccounts = accounts.map((acc, idx) => {
      const opBal = acc.openingBal || 0;
      return {
        'Account_ID': acc.masterCode || `ACC_${idx + 1}`,
        'Account_Name': acc.name,
        'Adv_Group': mapBusyGroupToAdv(acc.parentGrp),
        'Original_Group': acc.parentGrp || '',
        'Opening_Balance': Math.abs(opBal),
        'Balance_Type': opBal >= 0 ? 'Dr' : 'Cr',
        'GSTIN': acc.gstNo || acc.gstin || '',
        'PAN': acc.panNo || (acc.gstin ? acc.gstin.slice(2, 12) : ''),
        'State_Code': (acc.gstin && acc.gstin.length >= 2) ? acc.gstin.slice(0, 2) : '27',
        'Address': acc.address || '',
        'Mobile': acc.mobile || acc.phone || ''
      };
    });

    // 2. Normalized Items & Inventory
    const advItems = items.map((itm, idx) => {
      const taxRate = extractTaxRate(itm.taxCategory);
      return {
        'Item_Code': itm.itemCode || `ITEM_${idx + 1}`,
        'Item_Name': itm.name,
        'Category_Group': itm.parentGrp || 'PESTICIDE',
        'Primary_Unit': itm.unit || 'Nos',
        'Tax_Category': itm.taxCategory || 'GST 18%',
        'GST_Rate_Pct': taxRate,
        'HSN_Code': itm.hsnCode || '38089199',
        'Opening_Stock_Qty': itm.openingStock || 0,
        'Opening_Stock_Rate': itm.openingRate || 0,
        'Manufacturer': itm.mfgData || itm.mfg || itm.manufacturer || '',
        'Location': 'Main Location'
      };
    });

    // Build quick lookup for item names by itemCode
    const itemMap = new Map();
    for (const itm of items) {
      if (itm.itemCode) itemMap.set(String(itm.itemCode), itm.name);
    }

    // 3. Normalized Batches
    const advBatches = batches.map((b, idx) => {
      const itmName = b.itemName || itemMap.get(String(b.itemCode)) || '';
      return {
        'Item_Code': b.itemCode || '',
        'Item_Name': itmName,
        'Batch_Number': b.batchNumber || `BATCH_${idx + 1}`,
        'Closing_Stock': b.closingStock || b.openingStock || 0,
        'MRP': b.mrp || 0,
        'Cost_Rate': b.costRate || b.purchaseRate || 0,
        'Sale_Rate': b.saleRate || b.mrp || 0,
        'Mfg_Date': formatDate(b.mfgDate, 'DD/MM/YYYY'),
        'Expiry_Date': formatDate(b.expiryDate, 'DD/MM/YYYY'),
        'Location': 'Main Location'
      };
    });

    // If batches is empty but items exist, create default batch for items with stock
    if (advBatches.length === 0 && advItems.length > 0) {
      for (const itm of advItems) {
        if (itm.Opening_Stock_Qty > 0) {
          advBatches.push({
            'Item_Code': itm.Item_Code,
            'Item_Name': itm.Item_Name,
            'Batch_Number': 'DEFAULT-BATCH',
            'Closing_Stock': itm.Opening_Stock_Qty,
            'MRP': itm.Opening_Stock_Rate || 1000,
            'Cost_Rate': itm.Opening_Stock_Rate || 1000,
            'Sale_Rate': itm.Opening_Stock_Rate || 1000,
            'Mfg_Date': '01/04/2025',
            'Expiry_Date': '31/03/2027',
            'Location': 'Main Location'
          });
        }
      }
    }

    // 4. Normalized Vouchers Summary
    const advVouchers = vouchers.map(v => ({
      'Voucher_No': v.vchNo,
      'Voucher_Type': v.type || 'SALES',
      'Voucher_Date': formatDate(v.date, 'DD/MM/YYYY'),
      'Party_Name': v.partyName || 'Cash',
      'Total_Amount': v.totalAmt || 0,
      'Settled_Amount': v.settledAmt || v.totalAmt || 0,
      'Narration': v.shortNarration || v.longNarration || '',
      'Items_Count': (v.items || []).length
    }));

    // 5. Normalized Voucher Item Lines (Detail Level for AdvPACK entry)
    const advVoucherLines = [];
    for (const v of vouchers) {
      if (Array.isArray(v.items)) {
        for (const line of v.items) {
          advVoucherLines.push({
            'Voucher_No': v.vchNo,
            'Voucher_Type': v.type || 'SALES',
            'Date': formatDate(v.date, 'DD/MM/YYYY'),
            'Party_Name': v.partyName || 'Cash',
            'Item_Name': line.itemName || line.itemCode || 'Agri Item',
            'Batch_No': line.batchNo || 'DEFAULT',
            'Quantity': line.qty || 1,
            'Unit': line.unit || 'Nos',
            'Rate': line.price || line.rate || 0,
            'Item_Amount': line.amount || 0,
            'Tax_Rate': line.taxRate || 18,
            'Tax_Amount': line.taxAmt || 0
          });
        }
      }
    }

    return {
      company,
      accounts: advAccounts,
      items: advItems,
      batches: advBatches,
      vouchers: advVouchers,
      voucherLines: advVoucherLines
    };
  }

  /**
   * Generates Excel file (.xlsx) with multiple sheets
   */
  async exportExcel(dataset, outputPath) {
    if (!XLSX) {
      throw new Error('XLSX package is not available to create .xlsx files.');
    }

    const wb = XLSX.utils.book_new();

    // Sheet 1: Company Profile
    const compRows = [
      { 'Property': 'Company Code', 'Value': dataset.company.companyCode },
      { 'Property': 'Company Name', 'Value': dataset.company.name },
      { 'Property': 'GSTIN', 'Value': dataset.company.gstin || '' },
      { 'Property': 'Address', 'Value': dataset.company.address || '' },
      { 'Property': 'Target Software', 'Value': 'AdvPACK / PFA 9.1' },
      { 'Property': 'Export Date', 'Value': new Date().toISOString() },
      { 'Property': 'Total Accounts', 'Value': dataset.accounts.length },
      { 'Property': 'Total Items', 'Value': dataset.items.length },
      { 'Property': 'Total Batches', 'Value': dataset.batches.length },
      { 'Property': 'Total Vouchers', 'Value': dataset.vouchers.length }
    ];
    const wsComp = XLSX.utils.json_to_sheet(compRows);
    XLSX.utils.book_append_sheet(wb, wsComp, 'Company_Info');

    // Sheet 2: Accounts
    const wsAcc = XLSX.utils.json_to_sheet(dataset.accounts);
    XLSX.utils.book_append_sheet(wb, wsAcc, 'Accounts_Master');

    // Sheet 3: Items
    const wsItm = XLSX.utils.json_to_sheet(dataset.items);
    XLSX.utils.book_append_sheet(wb, wsItm, 'Items_Master');

    // Sheet 4: Batches
    const wsBat = XLSX.utils.json_to_sheet(dataset.batches);
    XLSX.utils.book_append_sheet(wb, wsBat, 'Batches_Stock');

    // Sheet 5: Vouchers (if any)
    if (dataset.vouchers.length > 0) {
      const wsVch = XLSX.utils.json_to_sheet(dataset.vouchers);
      XLSX.utils.book_append_sheet(wb, wsVch, 'Vouchers_Summary');
    }

    // Sheet 6: Voucher Lines (if any)
    if (dataset.voucherLines.length > 0) {
      const wsLines = XLSX.utils.json_to_sheet(dataset.voucherLines.slice(0, 5000));
      XLSX.utils.book_append_sheet(wb, wsLines, 'Voucher_Details');
    }

    const targetDir = path.dirname(outputPath);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    XLSX.writeFile(wb, outputPath);
    return outputPath;
  }

  /**
   * Generates CSV files for Accounts, Items, Batches, and Vouchers
   */
  exportCsv(dataset, outputDir) {
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const results = {};

    // 1. Accounts CSV
    if (dataset.accounts.length > 0) {
      const headers = Object.keys(dataset.accounts[0]);
      const rows = [headers.join(',')];
      for (const a of dataset.accounts) {
        rows.push(headers.map(h => csvEscape(a[h])).join(','));
      }
      const p = path.join(outputDir, 'Adv_Accounts_Import.csv');
      fs.writeFileSync(p, rows.join('\r\n'), 'utf8');
      results.accounts = p;
    }

    // 2. Items CSV
    if (dataset.items.length > 0) {
      const headers = Object.keys(dataset.items[0]);
      const rows = [headers.join(',')];
      for (const itm of dataset.items) {
        rows.push(headers.map(h => csvEscape(itm[h])).join(','));
      }
      const p = path.join(outputDir, 'Adv_Items_Import.csv');
      fs.writeFileSync(p, rows.join('\r\n'), 'utf8');
      results.items = p;
    }

    // 3. Batches CSV
    if (dataset.batches.length > 0) {
      const headers = Object.keys(dataset.batches[0]);
      const rows = [headers.join(',')];
      for (const b of dataset.batches) {
        rows.push(headers.map(h => csvEscape(b[h])).join(','));
      }
      const p = path.join(outputDir, 'Adv_Batches_Import.csv');
      fs.writeFileSync(p, rows.join('\r\n'), 'utf8');
      results.batches = p;
    }

    // 4. Vouchers CSV
    if (dataset.vouchers.length > 0) {
      const headers = Object.keys(dataset.vouchers[0]);
      const rows = [headers.join(',')];
      for (const v of dataset.vouchers) {
        rows.push(headers.map(h => csvEscape(v[h])).join(','));
      }
      const p = path.join(outputDir, 'Adv_Vouchers_Import.csv');
      fs.writeFileSync(p, rows.join('\r\n'), 'utf8');
      results.vouchers = p;
    }

    return results;
  }

  /**
   * Generates standard XML file (.xml) structured for AdvPACK data import
   */
  exportXml(dataset, outputPath) {
    const targetDir = path.dirname(outputPath);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const escapeXml = (str) => String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

    const xmlLines = [];
    xmlLines.push('<?xml version="1.0" encoding="UTF-8"?>');
    xmlLines.push('<AdvPACKDataImport xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" version="9.1">');

    // Company Header
    xmlLines.push('  <CompanyHeader>');
    xmlLines.push(`    <CompanyCode>${escapeXml(dataset.company.companyCode)}</CompanyCode>`);
    xmlLines.push(`    <CompanyName>${escapeXml(dataset.company.name)}</CompanyName>`);
    xmlLines.push(`    <GSTIN>${escapeXml(dataset.company.gstin)}</GSTIN>`);
    xmlLines.push(`    <Address>${escapeXml(dataset.company.address)}</Address>`);
    xmlLines.push(`    <ExportTimestamp>${new Date().toISOString()}</ExportTimestamp>`);
    xmlLines.push('  </CompanyHeader>');

    // Accounts Master
    xmlLines.push(`  <AccountsMaster count="${dataset.accounts.length}">`);
    for (const a of dataset.accounts) {
      xmlLines.push('    <Account>');
      xmlLines.push(`      <ID>${escapeXml(a.Account_ID)}</ID>`);
      xmlLines.push(`      <Name>${escapeXml(a.Account_Name)}</Name>`);
      xmlLines.push(`      <Group>${escapeXml(a.Adv_Group)}</Group>`);
      xmlLines.push(`      <OpeningBalance>${a.Opening_Balance}</OpeningBalance>`);
      xmlLines.push(`      <BalanceType>${escapeXml(a.Balance_Type)}</BalanceType>`);
      xmlLines.push(`      <GSTIN>${escapeXml(a.GSTIN)}</GSTIN>`);
      xmlLines.push(`      <StateCode>${escapeXml(a.State_Code)}</StateCode>`);
      xmlLines.push('    </Account>');
    }
    xmlLines.push('  </AccountsMaster>');

    // Items Master
    xmlLines.push(`  <ItemsMaster count="${dataset.items.length}">`);
    for (const itm of dataset.items) {
      xmlLines.push('    <Item>');
      xmlLines.push(`      <Code>${escapeXml(itm.Item_Code)}</Code>`);
      xmlLines.push(`      <Name>${escapeXml(itm.Item_Name)}</Name>`);
      xmlLines.push(`      <Group>${escapeXml(itm.Category_Group)}</Group>`);
      xmlLines.push(`      <Unit>${escapeXml(itm.Primary_Unit)}</Unit>`);
      xmlLines.push(`      <TaxRate>${itm.GST_Rate_Pct}</TaxRate>`);
      xmlLines.push(`      <HSN>${escapeXml(itm.HSN_Code)}</HSN>`);
      xmlLines.push(`      <OpeningStock>${itm.Opening_Stock_Qty}</OpeningStock>`);
      xmlLines.push('    </Item>');
    }
    xmlLines.push('  </ItemsMaster>');

    // Batches
    xmlLines.push(`  <BatchesMaster count="${dataset.batches.length}">`);
    for (const b of dataset.batches) {
      xmlLines.push('    <Batch>');
      xmlLines.push(`      <ItemName>${escapeXml(b.Item_Name)}</ItemName>`);
      xmlLines.push(`      <BatchNumber>${escapeXml(b.Batch_Number)}</BatchNumber>`);
      xmlLines.push(`      <Quantity>${b.Closing_Stock}</Quantity>`);
      xmlLines.push(`      <MRP>${b.MRP}</MRP>`);
      xmlLines.push(`      <CostRate>${b.Cost_Rate}</CostRate>`);
      xmlLines.push(`      <MfgDate>${escapeXml(b.Mfg_Date)}</MfgDate>`);
      xmlLines.push(`      <ExpiryDate>${escapeXml(b.Expiry_Date)}</ExpiryDate>`);
      xmlLines.push('    </Batch>');
    }
    xmlLines.push('  </BatchesMaster>');

    // Vouchers (Sample / Top items)
    xmlLines.push(`  <Vouchers count="${dataset.vouchers.length}">`);
    for (const v of dataset.vouchers.slice(0, 500)) {
      xmlLines.push('    <Voucher>');
      xmlLines.push(`      <VoucherNo>${escapeXml(v.Voucher_No)}</VoucherNo>`);
      xmlLines.push(`      <Type>${escapeXml(v.Voucher_Type)}</Type>`);
      xmlLines.push(`      <Date>${escapeXml(v.Voucher_Date)}</Date>`);
      xmlLines.push(`      <Party>${escapeXml(v.Party_Name)}</Party>`);
      xmlLines.push(`      <Amount>${v.Total_Amount}</Amount>`);
      xmlLines.push('    </Voucher>');
    }
    xmlLines.push('  </Vouchers>');

    xmlLines.push('</AdvPACKDataImport>');

    fs.writeFileSync(outputPath, xmlLines.join('\n'), 'utf8');
    return outputPath;
  }

  /**
   * Main entry point: Generates all export formats (Excel, CSV, XML) for a company
   */
  async generateAll(companyCode = '', outputDir = null) {
    companyCode = await resolvePrimaryCompanyCode(this.prisma, companyCode);
    const targetDir = outputDir || path.join(__dirname, 'output', companyCode || 'DEFAULT');
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    console.log(`[AdvExportGenerator] 🚀 Loading BUSY data for company: ${companyCode}…`);
    const rawData = await this.loadCompanyData(companyCode);
    const dataset = this.prepareAdvDataset(rawData);

    console.log(`[AdvExportGenerator] 📦 Dataset prepared:`);
    console.log(`  - Company : ${dataset.company.name} (${dataset.company.companyCode})`);
    console.log(`  - Accounts: ${dataset.accounts.length}`);
    console.log(`  - Items   : ${dataset.items.length}`);
    console.log(`  - Batches : ${dataset.batches.length}`);
    console.log(`  - Vouchers: ${dataset.vouchers.length}`);

    const manifest = {
      companyCode,
      companyName: dataset.company.name,
      generatedAt: new Date().toISOString(),
      counts: {
        accounts: dataset.accounts.length,
        items: dataset.items.length,
        batches: dataset.batches.length,
        vouchers: dataset.vouchers.length,
        voucherLines: dataset.voucherLines.length
      },
      files: {}
    };

    // 1. Export Excel (.xlsx)
    if (XLSX) {
      const excelFile = path.join(targetDir, `AdvPACK_${companyCode}_Import.xlsx`);
      await this.exportExcel(dataset, excelFile);
      manifest.files.excel = excelFile;
      console.log(`  ✓ Excel generated: ${excelFile}`);
    }

    // 2. Export CSV (.csv)
    const csvFiles = this.exportCsv(dataset, path.join(targetDir, 'csv'));
    manifest.files.csv = csvFiles;
    console.log(`  ✓ CSV files generated in: ${path.join(targetDir, 'csv')}`);

    // 3. Export XML (.xml)
    const xmlFile = path.join(targetDir, `AdvPACK_${companyCode}_Import.xml`);
    this.exportXml(dataset, xmlFile);
    manifest.files.xml = xmlFile;
    console.log(`  ✓ XML generated: ${xmlFile}`);

    // 4. Export JSON metadata summary
    const jsonFile = path.join(targetDir, 'manifest.json');
    fs.writeFileSync(jsonFile, JSON.stringify(manifest, null, 2), 'utf8');

    if (this.prisma) {
      await this.prisma.$disconnect().catch(() => {});
    }

    return manifest;
  }
}

module.exports = AdvExportGenerator;

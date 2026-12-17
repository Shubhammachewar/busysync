'use strict';

const fs = require('fs');
const path = require('path');
const { BusyToTallyConverter } = require('./busyToTally');
const { TallyToBusyConverter } = require('./tallyToBusy');
const TallyClient = require('../tallyClient');
const { resolvePrimaryCompanyCode } = require('../../src/utils/companyHelper');
const { getSharedPrisma } = require('../../src/utils/prismaClient');

const ROOT_DATA_DIR = fs.existsSync(path.resolve(__dirname, '..', '..', 'data'))
  ? path.resolve(__dirname, '..', '..', 'data')
  : path.resolve(__dirname, '../../..', 'Data');
const OUTPUT_DIR = path.join(__dirname, 'output');

/**
 * List all available Busy companies in Data folder
 */
function listAvailableBusyCompanies() {
  const dataDir = ROOT_DATA_DIR;
  if (!fs.existsSync(dataDir)) return [];

  const companies = [];
  const entries = fs.readdirSync(dataDir, { withFileTypes: true });

  for (const ent of entries) {
    if (ent.isDirectory() && ent.name !== 'node_modules' && !ent.name.startsWith('.')) {
      const compDir = path.join(dataDir, ent.name);
      const companyJsonPath = path.join(compDir, 'company.json');
      const companyDataJsonPath = path.join(compDir, 'company_data.json');

      let name = ent.name;
      let hasData = false;

      if (fs.existsSync(companyJsonPath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(companyJsonPath, 'utf8'));
          name = raw.Name || raw.PrintName || name;
          hasData = true;
        } catch (_) {}
      }

      if (fs.existsSync(companyDataJsonPath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(companyDataJsonPath, 'utf8'));
          name = raw.companyName || name;
          hasData = true;
        } catch (_) {}
      }

      if (hasData) {
        companies.push({
          companyCode: ent.name,
          name,
          hasFullData: fs.existsSync(companyDataJsonPath)
        });
      }
    }
  }

  return companies;
}

/**
 * Loads company data from Data/<companyCode> or database
 */
function loadBusyCompanyData(companyCode = '') {
  const effectiveCode = String(companyCode || '').trim();
  const dataDir = path.join(ROOT_DATA_DIR, effectiveCode);
  const companyDataJsonPath = path.join(dataDir, 'company_data.json');
  const mastersJsonPath = path.join(dataDir, 'masters.json');
  const companyJsonPath = path.join(dataDir, 'company.json');

  if (fs.existsSync(companyDataJsonPath)) {
    try {
      return JSON.parse(fs.readFileSync(companyDataJsonPath, 'utf8'));
    } catch (e) {
      console.warn(`Error reading ${companyDataJsonPath}:`, e.message);
    }
  }

  let accounts = [];
  let items = [];
  let name = companyCode;

  if (fs.existsSync(companyJsonPath)) {
    try {
      const c = JSON.parse(fs.readFileSync(companyJsonPath, 'utf8'));
      name = c.Name || c.PrintName || name;
    } catch (_) {}
  }

  if (fs.existsSync(mastersJsonPath)) {
    try {
      const m = JSON.parse(fs.readFileSync(mastersJsonPath, 'utf8'));
      accounts = m.accounts || [];
      items = m.items || [];
    } catch (_) {}
  }

  return {
    companyCode,
    companyName: name,
    accounts,
    items,
    vouchers: []
  };
}

/**
 * High-level API: Convert Busy Company Data to Tally XML
 */
function convertBusyToTally(companyCode = '', customOptions = {}) {
  const busyData = loadBusyCompanyData(companyCode);
  const converter = new BusyToTallyConverter(customOptions);
  const result = converter.convert(busyData);

  // Save generated files
  const effectiveCode = busyData.companyCode || companyCode || 'DEFAULT';
  const compOutputDir = path.join(OUTPUT_DIR, effectiveCode);
  if (!fs.existsSync(compOutputDir)) {
    fs.mkdirSync(compOutputDir, { recursive: true });
  }

  const mastersPath = path.join(compOutputDir, 'Tally_Masters.xml');
  const vouchersPath = path.join(compOutputDir, 'Tally_Vouchers.xml');
  const completePath = path.join(compOutputDir, 'Tally_Complete.xml');
  const manifestPath = path.join(compOutputDir, 'manifest.json');

  fs.writeFileSync(mastersPath, result.mastersXml, 'utf8');
  fs.writeFileSync(vouchersPath, result.vouchersXml, 'utf8');
  fs.writeFileSync(completePath, result.completeXml, 'utf8');

  const manifest = {
    companyCode,
    companyName: result.stats.companyName,
    generatedAt: new Date().toISOString(),
    stats: result.stats,
    files: {
      masters: mastersPath,
      vouchers: vouchersPath,
      complete: completePath
    }
  };

  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  return {
    success: true,
    manifest,
    files: manifest.files,
    stats: result.stats
  };
}

/**
 * High-level API: Convert Tally XML to Busy Format
 */
function convertTallyToBusy(tallyXmlString, targetCompanyCode = null) {
  const converter = new TallyToBusyConverter();
  const result = converter.convert(tallyXmlString);

  const compCode = targetCompanyCode || result.busyData.companyCode;
  result.busyData.companyCode = compCode;

  // Save into Data/<compCode>
  const dataDir = path.join(ROOT_DATA_DIR, compCode);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const companyJsonPath = path.join(dataDir, 'company.json');
  const companyDataJsonPath = path.join(dataDir, 'company_data.json');
  const mastersJsonPath = path.join(dataDir, 'masters.json');

  fs.writeFileSync(companyJsonPath, JSON.stringify({
    Name: result.busyData.companyName,
    PrintName: result.busyData.companyName,
    Source: 'TALLY_PRIME_CONVERSION',
    ConvertedAt: new Date().toISOString()
  }, null, 2), 'utf8');

  fs.writeFileSync(mastersJsonPath, JSON.stringify({
    accounts: result.busyData.accounts,
    items: result.busyData.items,
    syncedAt: new Date().toISOString()
  }, null, 2), 'utf8');

  fs.writeFileSync(companyDataJsonPath, JSON.stringify(result.busyData, null, 2), 'utf8');

  return {
    success: true,
    companyCode: compCode,
    companyName: result.busyData.companyName,
    stats: result.stats,
    savedPaths: {
      companyJson: companyJsonPath,
      mastersJson: mastersJsonPath,
      companyDataJson: companyDataJsonPath
    }
  };
}

/**
 * High-level API: Get Rich Summary & Data Preview of a Busy Company
 */
function getBusyCompanySummary(companyCode = '') {
  const data = loadBusyCompanyData(companyCode);
  const accounts = data.accounts || [];
  const items = data.items || [];
  const vouchers = data.vouchers || [];

  const accMap = {};
  accounts.forEach(a => {
    const code = String(a.masterCode || a.code || a.id);
    accMap[code] = {
      code,
      name: a.name,
      parentGrp: a.parentGrp || 'General',
      opening: Number(a.openingBal) || 0,
      dr: 0,
      cr: 0
    };
  });

  const voucherTypes = {};
  let contraFixCount = 0;
  let contraFixAmt = 0;

  vouchers.forEach(v => {
    voucherTypes[v.type] = (voucherTypes[v.type] || 0) + 1;

    let entries = [];
    if (v.accountingEntries) {
      entries = typeof v.accountingEntries === 'string'
        ? (JSON.parse(v.accountingEntries || '[]') || [])
        : v.accountingEntries;
    }

    if (Array.isArray(entries)) {
      // Check cash-bank in journal
      if (v.type === 'JOURNAL') {
        const hasCash = entries.some(e => {
          const acc = accMap[String(e.accountCode)];
          const grp = String(acc?.parentGrp || '').toLowerCase();
          return String(e.accountCode) === '1' || (e.accountName || '').toLowerCase() === 'cash' || grp.includes('cash') || grp === '118';
        });
        const hasBank = entries.some(e => {
          const acc = accMap[String(e.accountCode)];
          const grp = String(acc?.parentGrp || '').toLowerCase();
          const name = (e.accountName || '').toLowerCase();
          return name.includes('bank') || grp.includes('bank') || grp === '112' || grp === '113';
        });
        if (hasCash && hasBank) {
          contraFixCount++;
          contraFixAmt += (Number(v.totalAmt) || 0);
        }
      }

      entries.forEach(e => {
        const c = String(e.accountCode);
        if (accMap[c]) {
          const dr = Number(e.debitAmount) || (e.type === 'Dr' ? Number(e.amount) || 0 : 0);
          const cr = Number(e.creditAmount) || (e.type === 'Cr' ? Number(e.amount) || 0 : 0);
          accMap[c].dr += dr;
          accMap[c].cr += cr;
        }
      });
    }
  });

  // Calculate Cash & Bank ledgers
  const cashBankLedgers = Object.values(accMap).filter(a => {
    const p = (a.parentGrp || '').toLowerCase();
    const n = (a.name || '').toLowerCase();
    return p.includes('cash') || p.includes('bank') || n === 'cash' || n.includes('bank') || n.includes('sbi') || n.includes('paytm');
  }).map(a => {
    const closing = a.opening + a.dr - a.cr;
    return {
      code: a.code,
      name: a.name,
      parentGrp: a.parentGrp,
      opening: a.opening,
      debit: a.dr,
      credit: a.cr,
      closing,
      isNegative: closing < 0
    };
  });

  return {
    companyCode: data.companyCode || companyCode,
    companyName: data.companyName,
    accountsCount: accounts.length,
    itemsCount: items.length,
    vouchersCount: vouchers.length,
    cashBankLedgers,
    voucherTypes,
    contraFixOpportunities: {
      count: contraFixCount,
      amount: contraFixAmt
    },
    sampleAccounts: accounts.slice(0, 25).map(a => ({
      name: a.name,
      parentGrp: a.parentGrp,
      openingBal: a.openingBal,
      gstNo: a.gstNo,
      city: a.city || a.state || ''
    })),
    sampleItems: items.slice(0, 25).map(i => ({
      name: i.name,
      parentGrp: i.parentGrp,
      unit: i.unit,
      hsnCode: i.hsnCode,
      standardPrice: i.standardPrice || i.mrp || 0
    })),
    sampleVouchers: vouchers.slice(0, 25).map(v => ({
      date: v.date ? v.date.slice(0, 10) : '',
      type: v.type,
      vchNo: v.vchNo,
      partyName: v.partyName,
      totalAmt: v.totalAmt
    }))
  };
}

/**
 * High-level API: Push generated Tally XML directly into TallyPrime via port 9000
 */
async function pushXmlToTally(xmlString, host = '127.0.0.1', port = 9000) {
  const client = new TallyClient({ host, port });
  const test = await client.testConnection();
  if (!test.online) {
    throw new Error(`Cannot push to Tally: ${test.message}`);
  }

  const response = await client.sendXml(xmlString, { timeout: 120000 });
  return {
    success: true,
    responsePreview: String(response).slice(0, 500),
    rawResponse: response
  };
}

module.exports = {
  BusyToTallyConverter,
  TallyToBusyConverter,
  listAvailableBusyCompanies,
  loadBusyCompanyData,
  getBusyCompanySummary,
  convertBusyToTally,
  convertTallyToBusy,
  pushXmlToTally,
  OUTPUT_DIR
};



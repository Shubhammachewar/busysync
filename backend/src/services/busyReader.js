'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const ADODB = require('node-adodb');
const { getDefaultBusyDataFolder, getDefaultBusyPassword } = require('../config/appConfig');

// Setup ADODB for 64-bit/32-bit environments if needed
ADODB.debug = process.env.NODE_ENV !== 'production';

// Process-wide cached OLEDB providers so subsequent queries avoid repeating the 6-provider cascade
let cachedAdodbProvider = null; // { name, x64 }
let cachedBatchProvider = null; // { cscript, provider }

const ADODB_PROVIDERS = [
  { name: 'Microsoft.ACE.OLEDB.12.0', x64: true },
  { name: 'Microsoft.ACE.OLEDB.16.0', x64: true },
  { name: 'Microsoft.ACE.OLEDB.12.0', x64: false },
  { name: 'Microsoft.ACE.OLEDB.16.0', x64: false },
  { name: 'Microsoft.Jet.OLEDB.4.0', x64: false },
  { name: 'Microsoft.Jet.OLEDB.4.0', x64: true }
];

function isLockCollision(err) {
  if (!err) return false;
  const msg = (err.message || String(err)).toLowerCase();
  const code = String(err.code || '');
  if (
    msg.includes('unrecognized database format') ||
    msg.includes('not a valid password') ||
    msg.includes('could not find file') ||
    msg.includes('could not find installable isam') ||
    msg.includes('no such table') ||
    msg.includes('syntax error')
  ) {
    return false;
  }
  return (
    msg.includes('file already in use') ||
    msg.includes('cannot open database') ||
    msg.includes('exclusively locked') ||
    msg.includes('placed in a state') ||
    msg.includes('could not lock') ||
    msg.includes('could not use') ||
    msg.includes('table is locked') ||
    msg.includes('record is locked') ||
    msg.includes('ebusy') ||
    msg.includes('3211') ||
    msg.includes('3045') ||
    msg.includes('3197') ||
    code === '3211' ||
    code === '3045'
  );
}

function isDriverMissingError(err) {
  if (!err) return false;
  const msg = (err.message || String(err)).toLowerCase();
  return (
    msg.includes('provider cannot be found') ||
    msg.includes('800a0e7a') ||
    msg.includes('not be properly installed') ||
    msg.includes('class not registered') ||
    msg.includes('80040154')
  );
}

function isProviderRetryableError(err) {
  if (!err) return false;
  if (isLockCollision(err)) return false;
  const msg = (err.message || String(err)).toLowerCase();
  if (
    msg.includes('no such table') ||
    msg.includes('syntax error') ||
    msg.includes('could not find') ||
    msg.includes('too few parameters') ||
    msg.includes('data type mismatch') ||
    msg.includes('no value given')
  ) {
    return false;
  }
  return isDriverMissingError(err) || msg.includes('activex') || msg.includes('unspecified error');
}

function createMissingDriverError(originalMsg) {
  const friendlyErr = new Error(
    `[BUSY Sync Driver Missing] Microsoft Access Database Engine (64-bit/32-bit) is required to read BUSY BDS files, but is not installed on this system.\n` +
    `Solution: Install Microsoft Access Database Engine 2016 Redistributable (x64) or run setup_prerequisites.bat.`
  );
  friendlyErr.code = 'MISSING_OLEDB_PROVIDER';
  friendlyErr.originalError = originalMsg;
  return friendlyErr;
}

async function withLockRetries(mdbPath, fn, label = 'BusyReader Lock Resilience') {
  const maxRetries = 4;
  const retryDelays = [200, 500, 1200, 2500];

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt < maxRetries && isLockCollision(err)) {
        const delay = retryDelays[attempt] + Math.floor(Math.random() * 100);
        console.warn(`[${label}] BDS file lock detected on ${path.basename(mdbPath)}. Retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})...`);
        await new Promise(res => setTimeout(res, delay));
        continue;
      }
      throw err;
    }
  }
}

function getOrderedBatchProviders() {
  const sysRoot = process.env.SystemRoot || 'C:\\Windows';
  const cscript64 = path.join(sysRoot, 'System32', 'cscript.exe');
  const cscript32Raw = path.join(sysRoot, 'SysWOW64', 'cscript.exe');
  const cscript32 = fs.existsSync(cscript32Raw) ? cscript32Raw : cscript64;

  const base = [
    { cscript: cscript64, provider: 'Microsoft.ACE.OLEDB.12.0' },
    { cscript: cscript64, provider: 'Microsoft.ACE.OLEDB.16.0' },
    { cscript: cscript32, provider: 'Microsoft.ACE.OLEDB.12.0' },
    { cscript: cscript32, provider: 'Microsoft.ACE.OLEDB.16.0' },
    { cscript: cscript32, provider: 'Microsoft.Jet.OLEDB.4.0' },
    { cscript: cscript64, provider: 'Microsoft.Jet.OLEDB.4.0' }
  ];

  if (!cachedBatchProvider) return base;
  return [
    cachedBatchProvider,
    ...base.filter(p => !(p.cscript === cachedBatchProvider.cscript && p.provider === cachedBatchProvider.provider))
  ];
}

/**
 * Service to read data from BUSY MS Access Databases
 */
class BusyReaderService {
  constructor(baseDataFolder) {
    this.baseDataFolder = baseDataFolder;
  }

  static clearProviderCache() {
    cachedAdodbProvider = null;
    cachedBatchProvider = null;
  }

  /**
   * Scan for all companies and their financial years
   * @param {Object} [options]
   * @param {string} [options.targetCompanyCode] - Optional filter to scan only one target company
   */
  async scanDataFolder(options = {}) {
    const companies = [];
    if (!fs.existsSync(this.baseDataFolder)) {
      throw new Error(`BUSY data folder not found: ${this.baseDataFolder}`);
    }

    const targetCodeUpper = options?.targetCompanyCode
      ? String(options.targetCompanyCode).trim().toUpperCase()
      : null;

    let entries;
    try {
      entries = fs.readdirSync(this.baseDataFolder, { withFileTypes: true });
    } catch (err) {
      throw new Error(`Unable to read directory (Permission Denied?): ${err.message}`);
    }

    // 0. Check if current folder contains PFA (AdvPACK) databases ($s_*.dat)
    try {
      const pfaFiles = entries.filter(e => !e.isDirectory() && /^\$[a-z]_.*\.dat$/i.test(e.name));
      if (pfaFiles.length > 0 && (!targetCodeUpper || targetCodeUpper.startsWith('PFA_'))) {
        const advPath = fs.existsSync(path.join(__dirname, '..', '..', 'AdvPack'))
          ? path.join(__dirname, '..', '..', 'AdvPack')
          : path.join(__dirname, '..', '..', '..', 'Adv');
        if (fs.existsSync(advPath)) {
          const { PfaDataParser } = require(advPath);
          const pfaParser = new PfaDataParser(this.baseDataFolder);
          const pfaCompanies = pfaParser.scanCompanies();
          for (const pc of pfaCompanies) {
            if (targetCodeUpper && pc.companyCode?.toUpperCase() !== targetCodeUpper) continue;
            companies.push({
              companyCode: pc.companyCode,
              name: pc.name,
              address: pc.address || '',
              gstin: pc.gstin,
              source: 'PFA_91',
              financialYears: pc.financialYears
            });
          }
        }
      }
    } catch (pfaErr) {
      console.warn('[BusyReader] PFA Scan Notice:', pfaErr.message);
    }

    const dirEntries = entries.filter(e => e.isDirectory());
    // When targetCompanyCode is specified, scan only that directory first to avoid inspecting unrelated companies
    const matchedDirs = targetCodeUpper
      ? dirEntries.filter(e => e.name.toUpperCase() === targetCodeUpper)
      : [];
    const dirsToScan = matchedDirs.length > 0 ? matchedDirs : dirEntries;

    const pendingDbLookups = [];

    for (const entry of dirsToScan) {
      const compFolder = path.join(this.baseDataFolder, entry.name);

      let yearEntries = [];
      try {
        yearEntries = fs.readdirSync(compFolder, { withFileTypes: true });
      } catch {
        continue; // Skip inaccessible folders
      }

      const financialYears = [];

      // 1. Check for databases directly inside the COMPXXXX folder (Modern BUSY structure)
      const rootMdbFiles = yearEntries
        .filter(f => !f.isDirectory())
        .map(f => f.name)
        .filter(name => {
          const lower = name.toLowerCase();
          return (lower.endsWith('.mdb') || lower.endsWith('.bds')) && !lower.endsWith('.ldb') && !lower.startsWith('tmp');
        });

      if (rootMdbFiles.length > 0) {
        const dataFiles = rootMdbFiles.filter(f => /\d+/.test(f)); // e.g., db12024.bds, db12025.bds

        if (dataFiles.length > 0) {
          dataFiles.forEach(file => {
            const yearMatch = file.match(/\d+/);
            const yearSuffix = yearMatch ? yearMatch[0] : file;
            financialYears.push({
              folderName: `FY ${yearSuffix}`,
              fullPath: compFolder,
              mdbFiles: [file]
            });
          });
        } else {
          financialYears.push({
            folderName: 'Main Database (Root)',
            fullPath: compFolder,
            mdbFiles: rootMdbFiles
          });
        }
      }

      // 2. Check for databases inside subfolders (Older BUSY structure / financial year folders)
      for (const yearEntry of yearEntries) {
        if (yearEntry.isDirectory() && yearEntry.name !== 'Rubbish') {
          const yearFolder = path.join(compFolder, yearEntry.name);
          let mdbFiles = [];
          try {
            mdbFiles = fs.readdirSync(yearFolder).filter(f => {
              const name = (typeof f === 'string' ? f : f.name).toLowerCase();
              return (name.endsWith('.mdb') || name.endsWith('.bds')) && !name.endsWith('.ldb') && !name.startsWith('tmp');
            }).map(f => typeof f === 'string' ? f : f.name);
          } catch {
            continue;
          }

          if (mdbFiles.length > 0) {
            financialYears.push({
              folderName: yearEntry.name,
              fullPath: yearFolder,
              mdbFiles
            });
          }
        }
      }

      if (financialYears.length > 0) {
        const compRecord = {
          companyCode: entry.name,
          name: `Company ${entry.name}`,
          address: null,
          gstin: null,
          financialYears
        };
        companies.push(compRecord);

        const rootDb = path.join(compFolder, 'db.bds');
        if (fs.existsSync(rootDb)) {
          pendingDbLookups.push(async () => {
            try {
              const compRows = await this.queryMdb(rootDb, 'SELECT Name, PrintName, Address1, GSTNo FROM Company', getDefaultBusyPassword(), true);
              if (compRows && compRows.length > 0) {
                const row = compRows[0];
                compRecord.name = (row.PrintName || row.Name || '').trim() || compRecord.name;
                compRecord.address = (row.Address1 || '').trim() || null;
                compRecord.gstin = (row.GSTNo || '').trim() || null;
              }
            } catch (_) {}
          });
        }
      }
    }

    // Fetch company headers in parallel instead of sequentially
    if (pendingDbLookups.length > 0) {
      await Promise.all(pendingDbLookups.map(fn => fn()));
    }

    return companies;
  }

  /**
   * Helper to open ADODB connection with cached provider preference, bitness fallback, lock retry, and query timeout
   */
  async executeAdodb(mdbPath, password, callback, timeoutMs = 45000) {
    const effectivePwd = (password && String(password).trim().length > 0) ? String(password).trim() : getDefaultBusyPassword();
    const pwdStr = `Jet OLEDB:Database Password=${effectivePwd};Mode=Share Deny None;`;

    const runSingleAttempt = async () => {
      const runWithTimeout = async (conn) => {
        let timer;
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`ADODB Query timed out after ${timeoutMs / 1000}s on ${path.basename(mdbPath)}`));
          }, timeoutMs);
        });

        try {
          return await Promise.race([callback(conn), timeoutPromise]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      };

      const providers = cachedAdodbProvider
        ? [
            cachedAdodbProvider,
            ...ADODB_PROVIDERS.filter(p => !(p.name === cachedAdodbProvider.name && p.x64 === cachedAdodbProvider.x64))
          ]
        : ADODB_PROVIDERS;

      let lastErr = null;
      for (const p of providers) {
        try {
          const conn = ADODB.open(`Provider=${p.name};Data Source=${mdbPath};${pwdStr}`, p.x64);
          const result = await runWithTimeout(conn);
          cachedAdodbProvider = p;
          return result;
        } catch (err) {
          lastErr = err;
          if (
            cachedAdodbProvider &&
            cachedAdodbProvider.name === p.name &&
            cachedAdodbProvider.x64 === p.x64 &&
            isDriverMissingError(err)
          ) {
            cachedAdodbProvider = null;
          }
          if (!isProviderRetryableError(err)) {
            throw err;
          }
        }
      }

      const finalMsg = lastErr?.message || String(lastErr);
      if (isDriverMissingError(lastErr)) {
        throw createMissingDriverError(finalMsg);
      }
      throw lastErr;
    };

    return await withLockRetries(mdbPath, runSingleAttempt, 'BusyReader Lock Resilience');
  }

  /**
   * Internal runner for cscript-based ADODB batch scripts (both read and write)
   */
  async _executeCscriptBatch(mdbPath, runnerPath, payloadObj, password = '', timeoutMs = 45000, useUnicode = false, lockLabel = 'BusyReader Batch Lock Resilience') {
    const effectivePwd = (password && String(password).trim().length > 0) ? String(password).trim() : getDefaultBusyPassword();
    const pwdStr = `Jet OLEDB:Database Password=${effectivePwd};Mode=Share Deny None;`;

    const runScript = (cscriptPath, connStr) => {
      return new Promise((resolve, reject) => {
        let timer;
        const args = useUnicode
          ? ['//Nologo', '//E:JScript', '//U', '//B', runnerPath]
          : ['//Nologo', '//E:JScript', runnerPath];

        const child = spawn(cscriptPath, args, {
          windowsHide: true,
          stdio: ['pipe', 'pipe', 'pipe']
        });

        const stdoutChunks = [];
        const stderrChunks = [];

        child.stdout.on('data', d => stdoutChunks.push(d));
        child.stderr.on('data', d => stderrChunks.push(d));

        timer = setTimeout(() => {
          try { child.kill(); } catch (_) {}
          reject(new Error(`Batch ADODB execution timed out after ${timeoutMs / 1000}s on ${path.basename(mdbPath)}`));
        }, timeoutMs);

        child.on('close', code => {
          if (timer) clearTimeout(timer);
          const enc = useUnicode ? 'utf16le' : 'utf8';
          const stdout = Buffer.concat(stdoutChunks).toString(enc).trim();
          const stderr = Buffer.concat(stderrChunks).toString(enc).trim();

          if (code === 0 && stdout) {
            try {
              return resolve(JSON.parse(stdout));
            } catch (_) {
              if (!useUnicode) return resolve({ success: true });
            }
          }

          let errObj = null;
          try {
            if (stderr) errObj = JSON.parse(stderr);
          } catch (_) {}

          const msg = errObj?.message || stderr || `Batch cscript process exited with code ${code}`;
          const err = new Error(msg);
          if (errObj?.code) err.code = errObj.code;
          if (errObj?.failedSql) err.failedSql = errObj.failedSql;
          reject(err);
        });

        child.on('error', err => {
          if (timer) clearTimeout(timer);
          reject(err);
        });

        const payload = JSON.stringify({
          connection: connStr,
          ...payloadObj,
          timeout: Math.round(timeoutMs / 1000)
        })
          .replace(/\u2028/g, '\\u2028')
          .replace(/\u2029/g, '\\u2029');

        child.stdin.end(payload, useUnicode ? 'utf16le' : 'utf8');
      });
    };

    const runSingleBatchAttempt = async () => {
      const batchProviders = getOrderedBatchProviders();

      let lastBatchErr = null;
      for (const bp of batchProviders) {
        try {
          const result = await runScript(bp.cscript, `Provider=${bp.provider};Data Source=${mdbPath};${pwdStr}`);
          cachedBatchProvider = bp;
          return result;
        } catch (err) {
          lastBatchErr = err;
          if (
            cachedBatchProvider &&
            cachedBatchProvider.cscript === bp.cscript &&
            cachedBatchProvider.provider === bp.provider &&
            isDriverMissingError(err)
          ) {
            cachedBatchProvider = null;
          }
          if (!isProviderRetryableError(err)) {
            throw err;
          }
        }
      }

      const msg = lastBatchErr?.message || String(lastBatchErr);
      if (isDriverMissingError(lastBatchErr)) {
        throw createMissingDriverError(msg);
      }
      throw lastBatchErr;
    };

    return await withLockRetries(mdbPath, runSingleBatchAttempt, lockLabel);
  }

  /**
   * High-Performance Multi-Statement Write Batch SQL Runner
   * Executes an array of SQL statements in a single connection and single atomic transaction.
   */
  async executeBatchAdodb(mdbPath, sqls = [], password = '', useTransaction = true, timeoutMs = 45000) {
    if (!Array.isArray(sqls) || sqls.length === 0) {
      return { success: true, count: 0 };
    }

    const cleanSqls = sqls
      .map(s => (typeof s === 'string' ? s.trim() : ''))
      .filter(s => s.length > 0);

    if (cleanSqls.length === 0) {
      return { success: true, count: 0 };
    }

    const runnerPath = path.join(__dirname, '..', 'utils', 'adodbBatchRunner.js');
    const res = await this._executeCscriptBatch(
      mdbPath,
      runnerPath,
      { useTransaction, sqls: cleanSqls },
      password,
      timeoutMs,
      false,
      'BusyReader Batch Lock Resilience'
    );
    return res && typeof res === 'object' ? res : { success: true, count: cleanSqls.length };
  }

  /**
   * High-Performance Multi-Query Read Batch Runner
   * Executes multiple SELECT queries (each with optional fallback SQL list)
   * over ONE cscript.exe spawn and ONE ADODB.Connection with lossless UTF-16LE JSON output.
   *
   * @param {string} mdbPath
   * @param {Array<{ key: string, sql: string, fallbacks?: string[], optional?: boolean }>} queries
   * @param {string} [password]
   * @param {boolean} [silent]
   * @param {number} [timeoutMs]
   * @returns {Promise<{ results: Record<string, Array>, errors: Record<string, string> }>}
   */
  async queryBatchMdb(mdbPath, queries = [], password = '', silent = false, timeoutMs = 60000) {
    if (!Array.isArray(queries) || queries.length === 0) {
      return { results: {}, errors: {} };
    }

    const runnerPath = path.join(__dirname, '..', 'utils', 'adodbReadBatchRunner.js');
    try {
      const payload = await this._executeCscriptBatch(
        mdbPath,
        runnerPath,
        { queries },
        password,
        timeoutMs,
        true,
        'BusyReader ReadBatch Lock Resilience'
      );
      return {
        results: (payload && payload.results) || {},
        errors: (payload && payload.errors) || {}
      };
    } catch (error) {
      if (!silent) console.error(`Error batch-querying ${mdbPath}:`, error.message);
      throw error;
    }
  }

  /**
   * Execute a raw SQL query on the MDB
   */
  async queryMdb(mdbPath, sql, password = '', silent = false) {
    try {
      return await this.executeAdodb(mdbPath, password, (conn) => conn.query(sql));
    } catch (error) {
      if (!silent) console.error(`Error querying ${mdbPath}:`, error.message);
      throw error;
    }
  }

  /**
   * Dynamically fetch schema tables to reverse engineer
   */
  async getTables(mdbPath, password = '') {
    try {
      const schema = await this.executeAdodb(mdbPath, password, (conn) => conn.schema(20)); // 20 is for adSchemaTables
      return schema.filter(t => t.TABLE_TYPE === 'TABLE');
    } catch (error) {
      console.error(`Error getting schema from ${mdbPath}:`, error.message);
      throw error;
    }
  }
}

module.exports = BusyReaderService;

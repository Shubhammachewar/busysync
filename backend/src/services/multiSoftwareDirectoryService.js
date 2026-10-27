'use strict';

const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const BusyReaderService = require('./busyReader');

const CONFIG_FILE = fs.existsSync(path.join(__dirname, '..', '..', 'data'))
  ? path.join(__dirname, '..', '..', 'data', 'software_directories.json')
  : path.join(process.cwd(), 'data', 'software_directories.json');

/**
 * Service to manage separate data directories and multi-directory company auto-detection
 * for BUSY ERP, TALLY PRIME, and ADV (AdvPACK / PFA 9.1).
 */
class MultiSoftwareDirectoryService {
  /**
   * Retrieves saved software directory configurations with sane defaults
   */
  static getDirectories() {
    const defaults = {
      busy: {
        path: 'C:\\Busy Data',
        label: 'Busy Accounting ERP',
        enabled: true,
        description: 'Directory containing COMPXXXX folders with .bds / .mdb Access databases'
      },
      tally: {
        path: 'C:\\Program Files\\TallyPrime\\Data',
        host: '127.0.0.1',
        port: 9000,
        label: 'TallyPrime / Tally.ERP 9',
        enabled: true,
        description: 'TallyPrime XML Gateway (Port 9000) or local Tally data repository'
      },
      adv: {
        path: 'C:\\pfa91',
        label: 'AdvPACK / PFA 9.1',
        enabled: true,
        description: 'Directory containing PFA 9.1 DBF files ($s_*.dat)'
      }
    };

    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          busy: { ...defaults.busy, ...(parsed.busy || {}) },
          tally: { ...defaults.tally, ...(parsed.tally || {}) },
          adv: { ...defaults.adv, ...(parsed.adv || {}) }
        };
      }
    } catch (err) {
      console.warn('[MultiSoftwareDirectory] Notice reading config:', err.message);
    }

    return defaults;
  }

  /**
   * Saves updated software directory configurations
   */
  static saveDirectories(newConfig = {}) {
    const current = this.getDirectories();
    const merged = {
      busy: { ...current.busy, ...(newConfig.busy || {}) },
      tally: { ...current.tally, ...(newConfig.tally || {}) },
      adv: { ...current.adv, ...(newConfig.adv || {}) },
      updatedAt: new Date().toISOString()
    };

    try {
      const dataDir = path.dirname(CONFIG_FILE);
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf8');

      // Keep default SyncSettings targetFolderPath aligned with busy path
      if (merged.busy?.path) {
        prisma.syncSettings.upsert({
          where: { id: 'default' },
          update: { targetFolderPath: merged.busy.path },
          create: { id: 'default', targetFolderPath: merged.busy.path }
        }).catch(() => {});
      }
    } catch (err) {
      console.error('[MultiSoftwareDirectory] Error saving config:', err);
      throw err;
    }

    return merged;
  }

  /**
   * Scans a specific BUSY ERP data directory
   */
  static async scanBusyDirectory(targetPath) {
    const cleanPath = (targetPath || '').trim() || 'C:\\Busy Data';
    if (!fs.existsSync(cleanPath)) {
      return {
        software: 'BUSY',
        path: cleanPath,
        exists: false,
        error: `BUSY data directory not found at: ${cleanPath}`,
        companies: []
      };
    }

    try {
      const reader = new BusyReaderService(cleanPath);
      const rawCompanies = await reader.scanDataFolder();

      const formatted = rawCompanies.map(c => ({
        companyCode: c.companyCode,
        name: c.name,
        address: c.address || 'Local Busy Data',
        gstin: c.gstin || '',
        software: 'BUSY',
        softwareLabel: 'Busy ERP',
        path: path.join(cleanPath, c.companyCode),
        financialYears: c.financialYears || []
      }));

      return {
        software: 'BUSY',
        path: cleanPath,
        exists: true,
        count: formatted.length,
        companies: formatted
      };
    } catch (err) {
      return {
        software: 'BUSY',
        path: cleanPath,
        exists: true,
        error: err.message,
        companies: []
      };
    }
  }

  /**
   * Scans TALLY PRIME via XML Gateway and/or disk folder
   */
  static async scanTally(options = {}) {
    const host = options.host || '127.0.0.1';
    const port = parseInt(options.port || 9000, 10);
    const diskPath = (options.path || '').trim();

    const companies = [];
    let liveConnected = false;
    let liveLatency = null;

    // 1. Check live TallyPrime XML Gateway via backend/Tally
    try {
      const tallyConnPath = fs.existsSync(path.join(__dirname, '..', '..', 'Tally'))
        ? path.join(__dirname, '..', '..', 'Tally')
        : path.join(__dirname, '..', '..', '..', 'TALLYConnections');
      if (fs.existsSync(tallyConnPath)) {
        const { testTallyConnection, listOpenCompanies } = require(tallyConnPath);
        const testRes = await testTallyConnection(host, port);
        if (testRes.online) {
          liveConnected = true;
          liveLatency = testRes.latencyMs;
          const openCompanies = await listOpenCompanies(host, port);
          for (const oc of openCompanies) {
            companies.push({
              companyCode: oc.companyCode,
              name: oc.name,
              formalName: oc.formalName || oc.name,
              address: oc.address || 'TallyPrime Server',
              gstin: oc.gstin || '',
              software: 'TALLY',
              softwareLabel: 'TallyPrime (Live)',
              path: `http://${host}:${port}`,
              isLive: true,
              guid: oc.guid,
              financialYears: [
                {
                  folderName: `FY ${oc.startingFrom ? new Date(oc.startingFrom).getFullYear() : '2025'}-${oc.endingAt ? new Date(oc.endingAt).getFullYear() : '2026'}`,
                  startDate: oc.startingFrom,
                  endDate: oc.endingAt
                }
              ]
            });
          }
        }
      }
    } catch (tallyLiveErr) {
      console.warn('[MultiSoftwareDirectory] Tally live scan note:', tallyLiveErr.message);
    }

    // 2. Scan disk folder for offline Tally companies if path exists
    if (diskPath && fs.existsSync(diskPath)) {
      try {
        const entries = fs.readdirSync(diskPath, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory() && /^\d{5}$/.test(entry.name)) {
            const compCode = `TALLY_${entry.name}`;
            if (!companies.some(c => c.companyCode === compCode)) {
              companies.push({
                companyCode: compCode,
                name: `Tally Company ${entry.name}`,
                address: diskPath,
                gstin: '',
                software: 'TALLY',
                softwareLabel: 'TallyPrime (Disk Folder)',
                path: path.join(diskPath, entry.name),
                isLive: false,
                financialYears: []
              });
            }
          }
        }
      } catch (diskErr) {
        console.warn('[MultiSoftwareDirectory] Tally disk scan note:', diskErr.message);
      }
    }

    return {
      software: 'TALLY',
      path: diskPath || `http://${host}:${port}`,
      liveConnected,
      liveLatency,
      host,
      port,
      count: companies.length,
      companies
    };
  }

  /**
   * Scans an ADV (AdvPACK / PFA 9.1) directory
   */
  static async scanAdvDirectory(targetPath) {
    const cleanPath = (targetPath || '').trim() || 'C:\\pfa91';
    if (!fs.existsSync(cleanPath)) {
      return {
        software: 'ADV',
        path: cleanPath,
        exists: false,
        error: `ADV (PFA 9.1) directory not found at: ${cleanPath}`,
        companies: []
      };
    }

    const companies = [];
    try {
      const advPath = fs.existsSync(path.join(__dirname, '..', '..', 'AdvPack'))
        ? path.join(__dirname, '..', '..', 'AdvPack')
        : path.join(__dirname, '..', '..', '..', 'Adv');
      if (fs.existsSync(advPath)) {
        const { PfaDataParser } = require(advPath);
        const pfaParser = new PfaDataParser(cleanPath);
        const pfaCompanies = pfaParser.scanCompanies();

        for (const pc of pfaCompanies) {
          companies.push({
            companyCode: pc.companyCode,
            name: pc.name,
            address: 'PFA 9.1 Data Directory',
            gstin: pc.gstin || '',
            software: 'ADV',
            softwareLabel: 'AdvPACK / PFA 9.1',
            path: cleanPath,
            financialYears: pc.financialYears || []
          });
        }
      }
    } catch (err) {
      return {
        software: 'ADV',
        path: cleanPath,
        exists: true,
        error: err.message,
        companies: []
      };
    }

    return {
      software: 'ADV',
      path: cleanPath,
      exists: true,
      count: companies.length,
      companies
    };
  }

  /**
   * Scans all configured software directories in parallel
   */
  static async scanAllSoftwares(overrideConfig = null) {
    const config = overrideConfig || this.getDirectories();

    const [busyResult, tallyResult, advResult] = await Promise.all([
      config.busy?.enabled !== false ? this.scanBusyDirectory(config.busy?.path) : Promise.resolve({ count: 0, companies: [] }),
      config.tally?.enabled !== false ? this.scanTally(config.tally) : Promise.resolve({ count: 0, companies: [] }),
      config.adv?.enabled !== false ? this.scanAdvDirectory(config.adv?.path) : Promise.resolve({ count: 0, companies: [] })
    ]);

    const allCompanies = [
      ...(busyResult.companies || []),
      ...(tallyResult.companies || []),
      ...(advResult.companies || [])
    ];

    return {
      success: true,
      software: 'ALL',
      count: allCompanies.length,
      timestamp: new Date().toISOString(),
      directories: {
        busy: { path: config.busy?.path, count: busyResult.count || 0, exists: busyResult.exists, error: busyResult.error },
        tally: { path: config.tally?.path, host: config.tally?.host, port: config.tally?.port, count: tallyResult.count || 0, liveConnected: tallyResult.liveConnected },
        adv: { path: config.adv?.path, count: advResult.count || 0, exists: advResult.exists, error: advResult.error }
      },
      summary: {
        total: allCompanies.length,
        busyCount: busyResult.companies?.length || 0,
        tallyCount: tallyResult.companies?.length || 0,
        advCount: advResult.companies?.length || 0
      },
      companies: allCompanies
    };
  }

  /**
   * Auto-registers discovered companies from any software into Prisma and Data folders
   */
  static async autoRegisterCompanies(companiesList) {
    if (!Array.isArray(companiesList) || companiesList.length === 0) {
      return { count: 0, registered: [] };
    }

    const registered = [];
    const rootDataDir = fs.existsSync(path.join(__dirname, '..', '..', 'data'))
      ? path.join(__dirname, '..', '..', 'data')
      : path.join(process.cwd(), 'data');

    for (const comp of companiesList) {
      if (!comp.companyCode || !comp.name) continue;

      const cleanCode = String(comp.companyCode).trim().toUpperCase();
      const compFolder = path.join(rootDataDir, cleanCode);
      if (!fs.existsSync(compFolder)) {
        fs.mkdirSync(compFolder, { recursive: true });
      }

      // Write metadata company.json
      const companyJsonPath = path.join(compFolder, 'company.json');
      if (!fs.existsSync(companyJsonPath)) {
        const meta = {
          Name: comp.name,
          PrintName: comp.formalName || comp.name,
          Address1: comp.address || `${comp.softwareLabel || comp.software || 'Software'} Directory`,
          GSTNo: comp.gstin || '',
          ProductName: comp.software === 'TALLY' ? 'TallyPrime' : (comp.software === 'ADV' ? 'PFA91 (AdvPACK)' : 'BUSY'),
          Source: comp.software === 'TALLY' ? 'TALLY_PRIME' : (comp.software === 'ADV' ? 'PFA_91' : 'BUSY_ACCESS')
        };
        fs.writeFileSync(companyJsonPath, JSON.stringify(meta, null, 2), 'utf8');
      }

      // Upsert into Prisma Company
      const dbCompany = await prisma.company.upsert({
        where: { companyCode: cleanCode },
        update: {
          name: comp.name,
          address: comp.address || null,
          gstin: comp.gstin || null
        },
        create: {
          companyCode: cleanCode,
          name: comp.name,
          address: comp.address || null,
          gstin: comp.gstin || null
        }
      });

      // Upsert Financial Years if present
      if (Array.isArray(comp.financialYears)) {
        for (const fy of comp.financialYears) {
          const folderName = fy.folderName || 'FY 2025-2026';
          const existingFy = await prisma.financialYear.findFirst({
            where: { companyId: dbCompany.id, folderName }
          });
          if (!existingFy) {
            await prisma.financialYear.create({
              data: {
                companyId: dbCompany.id,
                folderName,
                startDate: fy.startDate ? new Date(fy.startDate) : new Date('2025-04-01'),
                endDate: fy.endDate ? new Date(fy.endDate) : new Date('2026-03-31'),
                path: comp.path || null
              }
            }).catch(() => {});
          }
        }
      }

      registered.push(dbCompany);
    }

    return {
      count: registered.length,
      registered
    };
  }
}

module.exports = MultiSoftwareDirectoryService;

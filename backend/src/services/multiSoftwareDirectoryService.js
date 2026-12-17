'use strict';

const fs = require('fs');
const path = require('path');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();

const BusyReaderService = require('./busyReader');
const { getDefaultBusyDataFolder, getDefaultPfaFolder } = require('../config/appConfig');
const { getCurrentIndianFy } = require('../utils/fyHelper');
const {
  resolvePreservedCompanyName,
  syncCompanyJsonName
} = require('../utils/companyNameResolver');

const CONFIG_FILE = path.join(path.resolve(__dirname, '../../data'), 'software_directories.json');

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
        path: getDefaultBusyDataFolder(),
        label: 'Busy Accounting ERP',
        enabled: true,
        description: 'Directory containing company folders with .bds / .mdb Access databases'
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
        path: getDefaultPfaFolder() || '',
        label: 'AdvPACK / PFA 9.1',
        enabled: true,
        description: 'Directory containing PFA 9.1 DBF files ($s_*.dat)'
      },
      vyapar: {
        path: process.env.APPDATA ? path.join(process.env.APPDATA, 'Vyapar') : 'C:\\Vyapar',
        label: 'Vyapar Accounting App',
        enabled: true,
        description: 'Vyapar desktop SQLite databases (%APPDATA%\\Vyapar) or .vyapar backup archives'
      },
      marg: {
        path: 'C:\\MargERP\\Data',
        label: 'Marg ERP 9+',
        enabled: true,
        description: 'Marg ERP company data directories containing FoxPro DBF files (LEDGER.DBF, PROD.DBF, BILL.DBF)'
      },
      mybillbook: {
        path: process.env.APPDATA ? path.join(process.env.APPDATA, 'mybillbook') : 'C:\\mybillbook',
        label: 'myBillBook (FloBiz)',
        enabled: true,
        description: 'myBillBook desktop SQLite databases (%APPDATA%\\mybillbook) or .mbb backup files'
      },
      universal: {
        path: path.resolve(__dirname, '../../uploads/universal'),
        label: 'Universal / Cloud ERP',
        enabled: true,
        description: 'Universal Excel, CSV & REST Webhook sync for Zoho Books, QuickBooks & Custom ERPs'
      }
    };

    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          busy: { ...defaults.busy, ...(parsed.busy || {}) },
          tally: { ...defaults.tally, ...(parsed.tally || {}) },
          adv: { ...defaults.adv, ...(parsed.adv || {}) },
          vyapar: { ...defaults.vyapar, ...(parsed.vyapar || {}) },
          marg: { ...defaults.marg, ...(parsed.marg || {}) },
          mybillbook: { ...defaults.mybillbook, ...(parsed.mybillbook || {}) },
          universal: { ...defaults.universal, ...(parsed.universal || {}) }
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
      vyapar: { ...current.vyapar, ...(newConfig.vyapar || {}) },
      marg: { ...current.marg, ...(newConfig.marg || {}) },
      mybillbook: { ...current.mybillbook, ...(newConfig.mybillbook || {}) },
      universal: { ...current.universal, ...(newConfig.universal || {}) },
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
    let cleanPath = (targetPath || '').trim() || getDefaultBusyDataFolder();
    if (!targetPath && (!cleanPath || !fs.existsSync(cleanPath))) {
      const busyFallbacks = ['C:\\BusyWin\\Data', 'D:\\BusyData', 'C:\\Busy Data', 'D:\\Busy Data', 'C:\\BUSYW\\Data', 'C:\\BUSY18\\Data', 'C:\\BUSY21\\Data', 'D:\\BUSYW\\Data'];
      const hit = busyFallbacks.find(p => fs.existsSync(p));
      if (hit) cleanPath = hit;
    }
    if (!cleanPath || !fs.existsSync(cleanPath)) {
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
    let cleanPath = (targetPath || '').trim() || getDefaultPfaFolder();
    if (!targetPath && (!cleanPath || !fs.existsSync(cleanPath))) {
      const advFallbacks = [getDefaultPfaFolder(), 'C:\\pfa91', 'D:\\pfa91', 'C:\\AdvPACK', 'D:\\AdvPACK'].filter(Boolean);
      const hit = advFallbacks.find(p => fs.existsSync(p));
      if (hit) cleanPath = hit;
    }
    if (!cleanPath || !fs.existsSync(cleanPath)) {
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
   * Scans a VYAPAR accounting directory or default desktop database locations
   */
  static async scanVyaparDirectory(targetPath) {
    try {
      const vyaparClientPath = path.join(__dirname, '..', '..', 'Vyapar');
      if (fs.existsSync(vyaparClientPath)) {
        const { VyaparClient } = require(vyaparClientPath);
        return await VyaparClient.scanDirectory(targetPath);
      }
    } catch (err) {
      return {
        software: 'VYAPAR',
        path: targetPath,
        exists: false,
        error: err.message,
        companies: []
      };
    }

    return {
      software: 'VYAPAR',
      path: targetPath,
      exists: false,
      count: 0,
      companies: []
    };
  }

  /**
   * Scans a MARG ERP 9+ directory or default installation paths
   */
  static async scanMargDirectory(targetPath) {
    try {
      const margClientPath = path.join(__dirname, '..', '..', 'Marg');
      if (fs.existsSync(margClientPath)) {
        const { MargClient } = require(margClientPath);
        return await MargClient.scanDirectory(targetPath);
      }
    } catch (err) {
      return {
        software: 'MARG',
        path: targetPath,
        exists: false,
        error: err.message,
        companies: []
      };
    }

    return {
      software: 'MARG',
      path: targetPath,
      exists: false,
      count: 0,
      companies: []
    };
  }

  /**
   * Scans a myBillBook (FloBiz) directory or default installation paths
   */
  static async scanMyBillBookDirectory(targetPath) {
    try {
      const mbbClientPath = path.join(__dirname, '..', '..', 'MyBillBook');
      if (fs.existsSync(mbbClientPath)) {
        const { MyBillBookClient } = require(mbbClientPath);
        return await MyBillBookClient.scanDirectory(targetPath);
      }
    } catch (err) {
      return {
        software: 'MYBILLBOOK',
        path: targetPath,
        exists: false,
        error: err.message,
        companies: []
      };
    }

    return {
      software: 'MYBILLBOOK',
      path: targetPath,
      exists: false,
      count: 0,
      companies: []
    };
  }

  /**
   * Scans all configured software directories in parallel
   */
  static async scanAllSoftwares(overrideConfig = null) {
    const config = overrideConfig || this.getDirectories();

    const [busyResult, tallyResult, advResult, vyaparResult, margResult, mbbResult] = await Promise.all([
      config.busy?.enabled !== false ? this.scanBusyDirectory(config.busy?.path) : Promise.resolve({ count: 0, companies: [] }),
      config.tally?.enabled !== false ? this.scanTally(config.tally) : Promise.resolve({ count: 0, companies: [] }),
      config.adv?.enabled !== false ? this.scanAdvDirectory(config.adv?.path) : Promise.resolve({ count: 0, companies: [] }),
      config.vyapar?.enabled !== false ? this.scanVyaparDirectory(config.vyapar?.path) : Promise.resolve({ count: 0, companies: [] }),
      config.marg?.enabled !== false ? this.scanMargDirectory(config.marg?.path) : Promise.resolve({ count: 0, companies: [] }),
      config.mybillbook?.enabled !== false ? this.scanMyBillBookDirectory(config.mybillbook?.path) : Promise.resolve({ count: 0, companies: [] })
    ]);

    const allCompanies = [
      ...(busyResult.companies || []),
      ...(tallyResult.companies || []),
      ...(advResult.companies || []),
      ...(vyaparResult.companies || []),
      ...(margResult.companies || []),
      ...(mbbResult.companies || [])
    ];

    return {
      success: true,
      software: 'ALL',
      count: allCompanies.length,
      timestamp: new Date().toISOString(),
      directories: {
        busy: { path: config.busy?.path, count: busyResult.count || 0, exists: busyResult.exists, error: busyResult.error },
        tally: { path: config.tally?.path, host: config.tally?.host, port: config.tally?.port, count: tallyResult.count || 0, liveConnected: tallyResult.liveConnected },
        adv: { path: config.adv?.path, count: advResult.count || 0, exists: advResult.exists, error: advResult.error },
        vyapar: { path: config.vyapar?.path, count: vyaparResult.count || 0, exists: vyaparResult.count > 0, error: vyaparResult.error },
        marg: { path: config.marg?.path, count: margResult.count || 0, exists: margResult.count > 0, error: margResult.error },
        mybillbook: { path: config.mybillbook?.path, count: mbbResult.count || 0, exists: mbbResult.count > 0, error: mbbResult.error }
      },
      summary: {
        total: allCompanies.length,
        busyCount: busyResult.companies?.length || 0,
        tallyCount: tallyResult.companies?.length || 0,
        advCount: advResult.companies?.length || 0,
        vyaparCount: vyaparResult.companies?.length || 0,
        margCount: margResult.companies?.length || 0,
        mybillbookCount: mbbResult.companies?.length || 0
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
    const rootDataDir = path.resolve(__dirname, '../../data');

    for (const comp of companiesList) {
      if (!comp.companyCode || !comp.name) continue;

      const cleanCode = String(comp.companyCode).trim().toUpperCase();
      const compFolder = path.join(rootDataDir, cleanCode);
      if (!fs.existsSync(compFolder)) {
        fs.mkdirSync(compFolder, { recursive: true });
      }

      const existingDbCompany = typeof prisma?.company?.findUnique === 'function'
        ? await prisma.company.findUnique({
            where: { companyCode: cleanCode },
            select: { name: true, address: true, gstin: true }
          }).catch(() => null)
        : null;

      const isPfaComp = comp.software === 'ADV' || cleanCode.startsWith('PFA_') || cleanCode.startsWith('ADV_');
      const resolvedName = resolvePreservedCompanyName({
        companyCode: cleanCode,
        existingName: existingDbCompany?.name || null,
        discoveredName: comp.name,
        isPfa: isPfaComp
      });
      const incomingAddr = comp.address ? String(comp.address).trim() : '';
      const isGenericPfaAddr = /^PFA(?:\s*9\.1)?\s+Data\s+Directory$/i.test(incomingAddr);
      const resolvedAddress = (isGenericPfaAddr && existingDbCompany?.address)
        ? existingDbCompany.address
        : (incomingAddr || existingDbCompany?.address || null);
      const resolvedGstin = (comp.gstin && String(comp.gstin).trim()) || existingDbCompany?.gstin || null;

      // Write metadata company.json
      const companyJsonPath = path.join(compFolder, 'company.json');
      if (!fs.existsSync(companyJsonPath)) {
        let productName = 'BUSY';
        let source = 'BUSY_ACCESS';
        if (comp.software === 'TALLY') {
          productName = 'TallyPrime';
          source = 'TALLY_PRIME';
        } else if (comp.software === 'ADV') {
          productName = 'PFA91 (AdvPACK)';
          source = 'PFA_91';
        } else if (comp.software === 'VYAPAR') {
          productName = 'Vyapar App';
          source = 'VYAPAR_SQLITE';
        } else if (comp.software === 'MARG') {
          productName = 'Marg ERP 9+';
          source = 'MARG_DBF';
        } else if (comp.software === 'MYBILLBOOK') {
          productName = 'myBillBook (FloBiz)';
          source = 'MYBILLBOOK_APP';
        }

        const meta = {
          Name: resolvedName,
          PrintName: resolvedName,
          Address1: resolvedAddress || `${comp.softwareLabel || comp.software || 'Software'} Directory`,
          GSTNo: resolvedGstin || '',
          ProductName: productName,
          Source: source
        };
        fs.writeFileSync(companyJsonPath, JSON.stringify(meta, null, 2), 'utf8');
      } else {
        syncCompanyJsonName(cleanCode, resolvedName);
      }

      // Upsert into Prisma Company
      const dbCompany = await prisma.company.upsert({
        where: { companyCode: cleanCode },
        update: {
          name: resolvedName,
          address: resolvedAddress,
          gstin: resolvedGstin
        },
        create: {
          companyCode: cleanCode,
          name: resolvedName,
          address: resolvedAddress,
          gstin: resolvedGstin
        }
      });

      // Upsert Financial Years if present
      if (Array.isArray(comp.financialYears)) {
        const currentFy = getCurrentIndianFy();
        for (const fy of comp.financialYears) {
          const folderName = fy.folderName || currentFy.fullLabel;
          const existingFy = await prisma.financialYear.findFirst({
            where: { companyId: dbCompany.id, folderName }
          });
          if (!existingFy) {
            await prisma.financialYear.create({
              data: {
                companyId: dbCompany.id,
                folderName,
                startDate: fy.startDate ? new Date(fy.startDate) : currentFy.startDate,
                endDate: fy.endDate ? new Date(fy.endDate) : currentFy.endDate,
                path: comp.path || null
              }
            }).catch(() => {});
          }
        }
      }

      registered.push(dbCompany);
    }

    try {
      require('../routes/authRoutes').invalidateCompaniesCache?.();
    } catch (_) {}

    return {
      count: registered.length,
      registered
    };
  }
}

module.exports = MultiSoftwareDirectoryService;

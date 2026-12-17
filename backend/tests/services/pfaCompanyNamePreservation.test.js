'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

describe('PFA Company Name Preservation Across Restarts & Syncs', () => {
  const dataDir = path.resolve(__dirname, '../../data');
  const customNamesFile = path.join(dataDir, 'company_custom_names.json');
  const mtimesFile = path.join(dataDir, 'unified_sync_mtimes.json');

  let originalCustomNames = null;
  let originalCustomNamesExisted = false;
  let originalMtimes = null;
  let originalMtimesExisted = false;
  const tempDirs = [];

  beforeAll(() => {
    if (fs.existsSync(customNamesFile)) {
      originalCustomNamesExisted = true;
      originalCustomNames = fs.readFileSync(customNamesFile, 'utf8');
    }
    if (fs.existsSync(mtimesFile)) {
      originalMtimesExisted = true;
      originalMtimes = fs.readFileSync(mtimesFile, 'utf8');
    }
  });

  afterAll(async () => {
    // Restore original persisted JSON state files so workspace stays clean
    try {
      if (originalCustomNamesExisted) {
        fs.writeFileSync(customNamesFile, originalCustomNames, 'utf8');
      } else if (fs.existsSync(customNamesFile)) {
        fs.unlinkSync(customNamesFile);
      }
    } catch (_) {}

    try {
      if (originalMtimesExisted) {
        fs.writeFileSync(mtimesFile, originalMtimes, 'utf8');
      } else if (fs.existsSync(mtimesFile)) {
        fs.unlinkSync(mtimesFile);
      }
    } catch (_) {}

    for (const d of tempDirs) {
      try {
        fs.rmSync(d, { recursive: true, force: true });
      } catch (_) {}
    }

    // Clean any temporary PFA_99001 test folder if created
    const testCompDir = path.join(dataDir, 'PFA_99001');
    if (fs.existsSync(testCompDir)) {
      try { fs.rmSync(testCompDir, { recursive: true, force: true }); } catch (_) {}
    }
  });

  test('1. companyNameResolver preserves custom names and prevents duplicate (PFA 9.1) suffixes', () => {
    const resolver = require('../../src/utils/companyNameResolver');

    expect(resolver.isGenericCompanyName('PFA Company 001')).toBe(true);
    expect(resolver.isGenericCompanyName('PFA Company 001 (PFA 9.1)')).toBe(true);
    expect(resolver.isGenericCompanyName('PFA Company 001 (PFA 9.1) (PFA 9.1)')).toBe(true);
    expect(resolver.isGenericCompanyName('Mahalaxmi Krushi Kendra')).toBe(false);

    expect(resolver.dedupePfaSuffix('Firm (PFA 9.1) (PFA 9.1)')).toBe('Firm (PFA 9.1)');
    expect(resolver.dedupePfaSuffix('Shubham Agro Traders')).toBe('Shubham Agro Traders');

    expect(
      resolver.resolvePreservedCompanyName({
        companyCode: 'PFA_99001',
        existingName: 'Mahalaxmi Krushi Kendra',
        discoveredName: 'PFA Company 001',
        isPfa: true
      })
    ).toBe('Mahalaxmi Krushi Kendra');

    // Explicit user override takes highest precedence over any scan name
    resolver.setCustomCompanyName('PFA_99001', 'Kisan Seva Kendra');
    expect(
      resolver.resolvePreservedCompanyName({
        companyCode: 'PFA_99001',
        existingName: 'PFA Company 001 (PFA 9.1)',
        discoveredName: 'PFA Company 001',
        isPfa: true
      })
    ).toBe('Kisan Seva Kendra');
  });

  test('2. PfaSyncService.resolveCompanyName and syncCompanyToBusySync preserve custom names & address across restarts', async () => {
    const PfaSyncService = require('../../AdvPack/pfaSyncService');
    const resolver = require('../../src/utils/companyNameResolver');

    // Clear test override first to test DB preservation path independently
    if (fs.existsSync(customNamesFile)) {
      const m = JSON.parse(fs.readFileSync(customNamesFile, 'utf8'));
      delete m.PFA_99001;
      fs.writeFileSync(customNamesFile, JSON.stringify(m, null, 2), 'utf8');
    }

    const dbState = {
      PFA_99001: {
        id: 'mock-pfa-99001',
        companyCode: 'PFA_99001',
        name: 'Kisan Agro Agency',
        gstin: '27TESTG1234A1Z5',
        address: 'Main Market Yard, Hinganghat'
      },
      COMP0001: {
        id: 'mock-comp-1',
        companyCode: 'COMP0001',
        name: 'Sister Firm Busy',
        gstin: '27SISTER123A1Z5',
        address: 'Nagpur'
      },
      PFA_99002: {
        id: 'mock-pfa-99002',
        companyCode: 'PFA_99002',
        name: 'PFA Company 002 (PFA 9.1)',
        gstin: '27UNIQUE002A1Z5',
        address: ''
      }
    };

    const mockPrisma = {
      company: {
        findUnique: async ({ where }) => {
          const code = String(where.companyCode || '').toUpperCase();
          return dbState[code] ? { ...dbState[code] } : null;
        },
        findFirst: async ({ where }) => {
          const vals = Object.values(dbState);
          const excluded = new Set(where?.companyCode?.notIn || []);
          return vals.find(c => c.gstin === where.gstin && !excluded.has(c.companyCode)) || null;
        },
        upsert: async ({ where, update, create }) => {
          const code = String(where.companyCode || '').toUpperCase();
          if (dbState[code]) {
            dbState[code] = { ...dbState[code], ...update };
          } else {
            dbState[code] = { id: `mock-${code}`, ...create };
          }
          return { ...dbState[code] };
        }
      },
      financialYear: {
        findFirst: async () => ({ id: 'mock-fy-1', folderName: 'FY 2026-2027' }),
        update: async () => ({ id: 'mock-fy-1', folderName: 'FY 2026-2027' })
      },
      account: { findMany: async () => [], upsert: async () => ({}), create: async () => ({}) },
      item: { findMany: async () => [], upsert: async () => ({}), create: async () => ({}) },
      batch: { findMany: async () => [], upsert: async () => ({}), create: async () => ({}) },
      voucher: { findMany: async () => [], findFirst: async () => null, deleteMany: async () => ({}), create: async () => ({ id: 1 }) },
      voucherItem: { deleteMany: async () => ({}), createMany: async () => ({}) },
      $executeRawUnsafe: async () => 0,
      $queryRawUnsafe: async () => []
    };

    const svc = new PfaSyncService(os.tmpdir(), mockPrisma);

    const parsedCustom = {
      companyCode: 'PFA_99001',
      rawCompCode: '001',
      name: 'PFA Company 001',
      gstin: '27TESTG1234A1Z5',
      address: '',
      year: 2027,
      accounts: [],
      items: [],
      batches: [],
      vouchers: [],
      financialYears: [{
        folderName: 'FY 2026-2027',
        fullPath: os.tmpdir(),
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T23:59:59.999Z')
      }]
    };

    // Custom DB name & address survive sync untouched (no "(PFA 9.1)" appended)
    const result1 = await svc.syncCompanyToBusySync(parsedCustom);
    expect(result1.name).toBe('Kisan Agro Agency');
    expect(dbState.PFA_99001.name).toBe('Kisan Agro Agency');
    expect(dbState.PFA_99001.address).toBe('Main Market Yard, Hinganghat');

    const compJson = JSON.parse(fs.readFileSync(path.join(dataDir, 'PFA_99001', 'company.json'), 'utf8'));
    expect(compJson.Name).toBe('Kisan Agro Agency');
    expect(compJson.PrintName).toBe('Kisan Agro Agency');

    // Generic PFA_99002 never matches itself by GSTIN or accumulates "(PFA 9.1) (PFA 9.1)"
    const genericName = await svc.resolveCompanyName({
      companyCode: 'PFA_99002',
      rawCompCode: '002',
      name: 'PFA Company 002',
      gstin: '27UNIQUE002A1Z5'
    });
    expect(genericName).toBe('PFA Company 002 (PFA 9.1)');

    // Brand-new PFA company with sister GSTIN adopts friendly name once, then preserves it
    const sisterName = await svc.resolveCompanyName({
      companyCode: 'PFA_99003',
      rawCompCode: '003',
      name: 'PFA Company 003',
      gstin: '27SISTER123A1Z5'
    });
    expect(sisterName).toBe('Sister Firm Busy (PFA 9.1)');

    // Even if custom override was explicitly saved via rename API
    resolver.setCustomCompanyName('PFA_99001', 'New Sunrise Farm Store');
    const result2 = await svc.syncCompanyToBusySync(parsedCustom);
    expect(result2.name).toBe('New Sunrise Farm Store');
    expect(dbState.PFA_99001.name).toBe('New Sunrise Farm Store');
  });

  test('3. UnifiedSyncScheduler persists folder mtimes across restarts so unchanged PFA files do not re-trigger sync', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'busysync-pfa-mtime-'));
    tempDirs.push(tmpDir);
    const datFile = path.join(tmpDir, '$h_26001.dat');
    fs.writeFileSync(datFile, 'initial', 'utf8');

    const { UnifiedSyncScheduler } = require('../../src/services/unifiedSyncScheduler');

    // First instance sees unrecorded directory -> marks baseline mtime & saves to disk
    const firstBoot = new UnifiedSyncScheduler();
    const firstCheck = await firstBoot.hasModifiedSince(tmpDir);
    expect(firstCheck).toBe(true);
    expect(fs.existsSync(mtimesFile)).toBe(true);

    // Simulated server/PC restart creates a fresh instance -> must NOT re-trigger for unchanged files
    const secondBoot = new UnifiedSyncScheduler();
    const restartCheck = await secondBoot.hasModifiedSince(tmpDir);
    expect(restartCheck).toBe(false);

    // Real modification on disk triggers sync cleanly on next check
    const futureTime = new Date(Date.now() + 5000);
    fs.utimesSync(datFile, futureTime, futureTime);
    const modifiedCheck = await secondBoot.hasModifiedSince(tmpDir);
    expect(modifiedCheck).toBe(true);
  });

  test('4. authRoutes exports invalidateCompaniesCache and route modules load cleanly', () => {
    const authRouter = require('../../src/routes/authRoutes');
    const companyMasterRouter = require('../../src/routes/companyMasterRoutes');
    const AdvSyncEngine = require('../../AdvPack/advSyncEngine');

    expect(typeof authRouter.invalidateCompaniesCache).toBe('function');
    expect(() => authRouter.invalidateCompaniesCache()).not.toThrow();
    expect(companyMasterRouter).toBeDefined();
    expect(AdvSyncEngine).toBeDefined();
  });
});

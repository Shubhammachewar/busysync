'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const { getSharedPrisma } = require('../../src/utils/prismaClient');
const {
  SQLITE_MAX_PARAMS,
  toSqlDateMs,
  toSqlParam,
  chunkArray,
  bulkUpsert,
  bulkInsert
} = require('../../src/utils/sqliteBulkHelper');
const BusyReaderService = require('../../src/services/busyReader');
const SyncEngine = require('../../src/services/syncEngine');
const { UnifiedSyncScheduler } = require('../../src/services/unifiedSyncScheduler');
const { PfaSyncService } = require('../../AdvPack');

describe('Sync Speed Optimizations Suite', () => {
  let tempDirs = [];

  const makeTempDir = (prefix = 'busysync-speed-test-') => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    for (const dir of tempDirs) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
    }
    try { await getSharedPrisma().$disconnect(); } catch (_) {}
  });

  // ── 1. Shared PrismaClient Singleton ───────────────────────────────────────
  test('1. getSharedPrisma returns the same singleton instance', () => {
    const p1 = getSharedPrisma();
    const p2 = getSharedPrisma();
    expect(p1).toBeDefined();
    expect(p1).toBe(p2);
  });

  // ── 2. SQLite Parameterized Bulk Persistence Helpers ───────────────────────
  test('2. sqliteBulkHelper normalizes Dates, BigInt, Booleans and chunks safely below 900 params', async () => {
    const dt = new Date('2026-06-15T10:20:30.000Z');
    expect(toSqlDateMs(dt)).toBe(dt.getTime());
    expect(toSqlDateMs(1781518830000n)).toBe(1781518830000);
    expect(toSqlDateMs('2026-06-15T10:20:30.000Z')).toBe(dt.getTime());
    expect(toSqlDateMs(null)).toBeNull();
    expect(toSqlDateMs('')).toBeNull();

    expect(toSqlParam(true)).toBe(1);
    expect(toSqlParam(false)).toBe(0);
    expect(toSqlParam(123n)).toBe(123);
    expect(toSqlParam(Number.NaN)).toBe(0);

    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkArray([], 5)).toEqual([]);

    const executedCalls = [];
    const mockTx = {
      $executeRawUnsafe: jest.fn(async (sql, ...params) => {
        executedCalls.push({ sql, params });
        return params.length / 5;
      })
    };
    const mockPrisma = {
      $transaction: jest.fn(async (fn) => await fn(mockTx))
    };

    expect(await bulkUpsert(mockPrisma, { table: 'Account', columns: ['a'], rows: [] })).toBe(0);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();

    // 450 rows x 5 cols = 2250 params -> max floor(900/5)=180 rows per batch -> 3 SQL batches inside 1 transaction
    const rows = Array.from({ length: 450 }, (_, i) => ({
      masterCode: `M_${i}`,
      name: `Party ${i}`,
      companyId: 'COMP1',
      createdAt: 1700000000000n,
      updatedAt: dt
    }));

    const affected = await bulkUpsert(mockPrisma, {
      table: 'Account',
      columns: ['masterCode', 'name', 'companyId', 'createdAt', 'updatedAt'],
      conflictColumns: ['masterCode'],
      updateColumns: ['name', 'updatedAt'],
      rows
    });

    expect(affected).toBe(450);
    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(executedCalls.length).toBe(3);
    for (const c of executedCalls) {
      expect(c.params.length).toBeLessThanOrEqual(SQLITE_MAX_PARAMS);
      expect(c.sql).toContain('INSERT INTO "Account"');
      expect(c.sql).toContain('ON CONFLICT("masterCode") DO UPDATE SET "name" = excluded."name", "updatedAt" = excluded."updatedAt"');
    }

    // bulkInsert ignoreDuplicates inside active transaction avoids nested $transaction
    executedCalls.length = 0;
    const inserted = await bulkInsert(mockTx, {
      table: 'LoyaltyTransaction',
      columns: ['voucherId', 'accountCode', 'pointsAdded', 'createdAt', 'updatedAt'],
      rows: [{ voucherId: '1', accountCode: 'A1', pointsAdded: 10, createdAt: 1000, updatedAt: 1000 }],
      ignoreDuplicates: true,
      inTransaction: true
    });
    expect(inserted).toBe(1);
    expect(executedCalls[0].sql).toContain('INSERT OR IGNORE INTO "LoyaltyTransaction"');
  });

  // ── 3. BusyReaderService Batch Runner, UTF-16LE WSH Bridge & Folder Scan ───
  test('3. BusyReaderService queryBatchMdb short-circuits empty list and scanDataFolder filters targetCompanyCode', async () => {
    const dataRoot = makeTempDir('busysync-data-');
    for (const code of ['COMP0001', 'COMP0002', 'COMP0003']) {
      const compDir = path.join(dataRoot, code);
      const fyDir = path.join(compDir, 'FY2025');
      fs.mkdirSync(fyDir, { recursive: true });
      fs.writeFileSync(path.join(compDir, 'db.bds'), 'MOCK_ROOT_BDS');
      fs.writeFileSync(path.join(fyDir, 'db12025.bds'), 'MOCK_BDS');
    }

    const reader = new BusyReaderService(dataRoot);
    const emptyRes = await reader.queryBatchMdb(path.join(dataRoot, 'COMP0002', 'FY2025', 'db12025.bds'), []);
    expect(emptyRes).toEqual({ results: {}, errors: {} });

    const queriedPaths = [];
    jest.spyOn(reader, 'queryMdb').mockImplementation(async (mdbPath) => {
      queriedPaths.push(mdbPath);
      return [{ Name: 'Filtered Co', PrintName: 'Filtered Co', Address1: 'Addr', GSTNo: '27AAA' }];
    });

    const filtered = await reader.scanDataFolder({ targetCompanyCode: 'COMP0002' });
    expect(filtered.length).toBe(1);
    expect(filtered[0].companyCode).toBe('COMP0002');
    expect(filtered[0].name).toBe('Filtered Co');
    expect(queriedPaths.length).toBe(1);
    expect(queriedPaths[0]).toContain('COMP0002');
  });

  test('4. Live cscript.exe //U UTF-16LE bridge handles regional Unicode text and adodbReadBatchRunner errors cleanly', async () => {
    if (process.platform !== 'win32') return;

    const tempDir = makeTempDir('busysync-wsh-');
    const unicodeTestScript = path.join(tempDir, 'unicodeEcho.js');
    fs.writeFileSync(
      unicodeTestScript,
      [
        'var input = WScript.StdIn.ReadAll();',
        'var obj = eval("(" + input + ")");',
        'WScript.StdOut.Write("{\\"echo\\":\\"" + obj.text + "\\",\\"ok\\":true}");'
      ].join('\n'),
      'utf8'
    );

    const reader = new BusyReaderService(tempDir);
    const dummyMdb = path.join(tempDir, 'db12025.bds');
    fs.writeFileSync(dummyMdb, '');

    const wshRes = await reader._executeCscriptBatch(
      dummyMdb,
      unicodeTestScript,
      { text: 'शुभम कृषी केंद्र' },
      '',
      15000,
      true
    );
    expect(wshRes.ok).toBe(true);
    expect(wshRes.echo).toBe('शुभम कृषी केंद्र');

    // Verify adodbReadBatchRunner fails fast without lock-retry stall on invalid MDB
    const runnerPath = path.resolve(__dirname, '../../src/utils/adodbReadBatchRunner.js');
    const errStart = Date.now();
    await expect(
      reader._executeCscriptBatch(dummyMdb, runnerPath, { queries: [{ key: 'k1', sql: 'SELECT 1' }] }, '', 15000, true)
    ).rejects.toThrow();
    expect(Date.now() - errStart).toBeLessThan(4000);
  }, 15000);

  // ── 4. SyncEngine Delta Voucher & Batch Diffing ─────────────────────────────
  test('5. SyncEngine._syncVouchers skips all writes on unchanged delta and updates only changed child/header vouchers', async () => {
    const prisma = getSharedPrisma();
    const engine = new SyncEngine('C:\\Busy Data');
    const dbFy = { id: 'fy-test-1', companyId: 'comp-test-1', folderName: 'FY2025', endDate: new Date('2099-03-31') };
    const vchDate = new Date('2026-11-20T00:00:00.000Z');

    const mockBatchData = {
      results: {
        vch: [
          {
            VchCode: 101, VchType: 9, Date: vchDate.toISOString(), VchNo: 'S-101',
            MasterCode1: 10, MasterCode2: 20, VchAmtBaseCur: 1500,
            BillingPartyName: 'Ramesh Patil', BillingAddress: 'Wardha', BillingMobile: '9876543210'
          }
        ],
        t2Acc: [{ VchCode: 101, MasterCode1: 10, Value1: -1500, ShortNar: 'Sale bill' }],
        sMasters: [{ Code: 901, Name: 'SGST', PrintName: 'SGST 9%', MasterType: 9 }],
        orgSalePurc: [],
        t2Items: [{ VchCode: 101, MasterCode1: 500, Value1: -2, Value3: -1500 }],
        t3Rows: [{ VchCode: 101, MasterCode1: 500, batchNo: 'B-01', expiryDate: '2028-04-01T00:00:00.000Z' }],
        posRows: [],
        sundryRows: []
      },
      errors: {}
    };

    jest.spyOn(engine.reader, 'queryBatchMdb').mockResolvedValue(mockBatchData);
    jest.spyOn(prisma.account, 'findMany').mockResolvedValue([{ masterCode: '10', name: 'Ramesh Patil', parentGrp: 'Sundry Debtors', aadharNo: null, mobileNo: '9876543210' }]);
    jest.spyOn(prisma.voucher, 'findMany').mockResolvedValue([
      {
        id: 777,
        vchCode: '101-fy-test-1',
        type: 'SALES',
        vchNo: 'S-101',
        date: vchDate,
        accountCode: '10',
        accountCode2: '20',
        partyName: 'Ramesh Patil',
        address: 'Wardha',
        mobileNo: '9876543210',
        aadharNo: null,
        totalAmt: 1500,
        settledAmt: 0,
        shortNarration: 'Sale bill',
        longNarration: null,
        instType: null,
        instNo: null,
        refBillNo: null,
        refBillDate: null,
        refBillAmount: null
      }
    ]);
    jest.spyOn(prisma, '$queryRawUnsafe').mockImplementation(async (sql) => {
      if (sql.includes('"VoucherItem"')) {
        return [{
          voucherId: 777,
          itemCode: '500',
          qty: 2,
          amount: 1500,
          batchNumber: 'B-01',
          expiryDate: BigInt(new Date('2028-04-01T00:00:00.000Z').getTime())
        }];
      }
      return [];
    });

    const txSpy = jest.spyOn(prisma, '$transaction');
    const syncSettingsSpy = jest.spyOn(prisma.syncSettings, 'updateMany').mockResolvedValue({ count: 1 });

    // Run A: Exact match across header + BigInt-dated child item -> 0 changed, 0 deleted, 0 transaction writes
    const unchangedStats = await engine._syncVouchers('dummy.bds', dbFy, () => {}, 30, 85, { mode: 'incremental', days: 15 });
    expect(unchangedStats).toEqual({ changedCount: 0, deletedCount: 0 });
    expect(txSpy).not.toHaveBeenCalled();

    // Run B: Change ONLY item quantity (2 -> 3) while header totalAmt remains identical -> detects mutation!
    mockBatchData.results.t2Items[0].Value1 = -3;
    const execCalls = [];
    const mockTx = {
      voucherItem: { deleteMany: jest.fn(async () => ({ count: 1 })) },
      voucherBillSundry: { deleteMany: jest.fn(async () => ({ count: 0 })) },
      posSettlement: { deleteMany: jest.fn(async () => ({ count: 0 })) },
      voucher: {
        deleteMany: jest.fn(async () => ({ count: 0 })),
        findMany: jest.fn(async () => [{ id: 777, vchCode: '101-fy-test-1' }])
      },
      $executeRawUnsafe: jest.fn(async (sql, ...params) => {
        execCalls.push({ sql, params });
        return 1;
      })
    };
    txSpy.mockImplementation(async (fn) => await fn(mockTx));
    jest.spyOn(engine, '_auditVoucherIntegrity').mockResolvedValue(undefined);

    const changedStats = await engine._syncVouchers('dummy.bds', dbFy, () => {}, 30, 85, { mode: 'incremental', days: 15 });
    expect(changedStats).toEqual({ changedCount: 1, deletedCount: 0 });
    expect(txSpy).toHaveBeenCalledTimes(1);
    expect(execCalls.some(c => c.sql.includes('INSERT INTO "Voucher"'))).toBe(true);
    expect(execCalls.some(c => c.sql.includes('INSERT INTO "VoucherItem"'))).toBe(true);
    expect(syncSettingsSpy).toHaveBeenCalled();
  });

  test('6. SyncEngine._syncBatches skips unchanged batches and bulk-upserts modified batches with UUIDs', async () => {
    const prisma = getSharedPrisma();
    const engine = new SyncEngine('C:\\Busy Data');
    const expDate = new Date('2028-05-01T00:00:00.000Z');

    jest.spyOn(engine.reader, 'queryMdb').mockResolvedValue([
      { MasterCode1: 500, batchNo: 'BATCH-A', expiryDate: expDate.toISOString(), Value1: 25 }
    ]);
    jest.spyOn(prisma.item, 'findMany').mockResolvedValue([{ itemCode: '500' }]);
    const batchFindSpy = jest.spyOn(prisma.batch, 'findMany').mockResolvedValue([
      { id: 'uuid-1', itemCode: '500', batchNumber: 'BATCH-A', expiryDate: expDate, closingStock: 25, financialYearId: 'fy-1' }
    ]);
    const txSpy = jest.spyOn(prisma, '$transaction');

    await engine._syncBatches('dummy.bds', { id: 'comp-1' }, { id: 'fy-1', folderName: 'FY2025' });
    expect(txSpy).not.toHaveBeenCalled();

    // Now simulate changed stock (25 -> 40)
    batchFindSpy.mockResolvedValue([
      { id: 'uuid-1', itemCode: '500', batchNumber: 'BATCH-A', expiryDate: expDate, closingStock: 40, financialYearId: 'fy-1' }
    ]);
    const batchSqlCalls = [];
    txSpy.mockImplementation(async (fn) => await fn({
      $executeRawUnsafe: async (sql, ...params) => {
        batchSqlCalls.push({ sql, params });
        return 1;
      }
    }));

    await engine._syncBatches('dummy.bds', { id: 'comp-1' }, { id: 'fy-1', folderName: 'FY2025' });
    expect(batchSqlCalls.length).toBe(1);
    expect(batchSqlCalls[0].sql).toContain('INSERT INTO "Batch"');
    expect(batchSqlCalls[0].sql).toContain('ON CONFLICT("itemCode", "batchNumber") DO UPDATE SET');
  });

  // ── 5. UnifiedSyncScheduler Async mtime & Parallel Dispatch ────────────────
  test('7. UnifiedSyncScheduler detects async mtime changes cleanly', async () => {
    const dir = makeTempDir('busysync-sched-');
    const targetFile = path.join(dir, 'sample.db');
    fs.writeFileSync(targetFile, 'v1');

    const scheduler = new UnifiedSyncScheduler();
    expect(await scheduler.hasModifiedSince(path.join(dir, 'missing.db'))).toBe(false);
    expect(await scheduler.hasModifiedSince(targetFile)).toBe(true);
    expect(await scheduler.hasModifiedSince(targetFile)).toBe(false);

    // Advance file mtime explicitly
    const future = new Date(Date.now() + 5000);
    fs.utimesSync(targetFile, future, future);
    expect(await scheduler.hasModifiedSince(targetFile)).toBe(true);
  });

  // ── 6. PfaSyncService Async Folder Write + O(1) Enrichment + Bulk Tx ───────
  test('8. PfaSyncService uses O(1) customer indexing and single transaction bulk upserts', async () => {
    const outDir = makeTempDir('busysync-pfa-');
    const execCalls = [];
    const mockTx = {
      voucher: {
        findMany: jest.fn(async () => [{ id: 901, vchCode: 'PFA_VCH_1' }])
      },
      voucherItem: { deleteMany: jest.fn(async () => ({ count: 0 })) },
      voucherBillSundry: { deleteMany: jest.fn(async () => ({ count: 0 })) },
      $executeRawUnsafe: jest.fn(async (sql, ...params) => {
        execCalls.push({ sql, params });
        return 1;
      })
    };
    const mockPrisma = {
      company: {
        findFirst: jest.fn(async () => null),
        upsert: jest.fn(async () => ({ id: 'pfa-comp-1', companyCode: 'PFA_TEST', name: 'PFA Co', gstin: '' }))
      },
      financialYear: {
        findFirst: jest.fn(async () => ({ id: 'pfa-fy-1', folderName: 'FY 2025-2026', startDate: new Date('2025-04-01') })),
        update: jest.fn(async ({ data }) => ({ id: 'pfa-fy-1', folderName: 'FY 2025-2026', ...data }))
      },
      account: {
        deleteMany: jest.fn(async () => ({ count: 0 })),
        findMany: jest.fn(async () => [
          { masterCode: 'A1', name: 'SURESH PATEL', address: 'HINGANGHAT', mobileNo: '9876500001', aadharNo: null }
        ])
      },
      item: { findMany: jest.fn(async () => []) },
      batch: { findMany: jest.fn(async () => []) },
      voucher: {
        findMany: jest.fn(async () => []),
        upsert: jest.fn(async () => ({ id: 999 }))
      },
      voucherItem: {
        deleteMany: jest.fn(async () => ({ count: 0 })),
        createMany: jest.fn(async () => ({ count: 0 }))
      },
      $executeRawUnsafe: jest.fn(async (sql, ...params) => {
        execCalls.push({ sql, params });
        return 1;
      }),
      $transaction: jest.fn(async (fn) => await fn(mockTx))
    };

    const pfa = new PfaSyncService(outDir, mockPrisma);
    jest.spyOn(pfa, 'ensureCompanyDataFolder').mockResolvedValue(outDir);

    const res = await pfa.syncCompanyToBusySync({
      companyCode: 'PFA_TEST',
      rawCompCode: '001',
      name: 'PFA Test Firm',
      gstin: '',
      year: 2026,
      financialYears: [{ folderName: 'FY 2025-2026', fullPath: outDir, startDate: new Date('2025-04-01'), endDate: new Date('2026-03-31') }],
      accounts: [{ masterCode: 'A1', name: 'SURESH PATEL', parentGrp: 'Farmer', openingBal: 0, address: 'HINGANGHAT', mobileNo: '9876500001' }],
      items: [{ itemCode: 'I1', name: 'Urea 45kg', parentGrp: 'Fertilizer', openingStock: 10, mrp: 266 }],
      batches: [{ itemCode: 'I1', batchNumber: 'B9', closingStock: 10, mfgDate: null, expiryDate: new Date('2028-01-01') }],
      vouchers: [
        {
          vchCode: 'PFA_VCH_1',
          vchNo: '1',
          type: 'SALES',
          date: new Date('2026-06-01'),
          partyName: 'SURESH PATEL',
          address: '',
          mobileNo: '',
          totalAmt: 532,
          settledAmt: 532,
          items: [{ itemCode: 'I1', qty: 2, amount: 532 }]
        }
      ]
    });

    expect(res.success).toBe(true);
    expect(res.stats.accountsSynced).toBe(1);
    expect(res.stats.itemsSynced).toBe(1);
    expect(res.stats.batchesSynced).toBe(1);
    expect(res.stats.vouchersSynced).toBe(1);
    expect(execCalls.some(c => c.sql.includes('INSERT INTO "Account"'))).toBe(true);
    expect(execCalls.some(c => c.sql.includes('INSERT INTO "Item"'))).toBe(true);
    expect(execCalls.some(c => c.sql.includes('INSERT INTO "Batch"'))).toBe(true);
    expect(execCalls.some(c => c.sql.includes('INSERT INTO "Voucher"'))).toBe(true);
    expect(execCalls.some(c => c.sql.includes('INSERT INTO "VoucherItem"'))).toBe(true);
  });

  test('8. SyncEngine._syncAccounts skips SQLite upsert when 0 accounts changed', async () => {
    const prisma = getSharedPrisma();
    const engine = new SyncEngine('C:\\Busy Data');

    const mockBatch = {
      results: {
        accounts: [
          {
            Code: 101,
            Name: 'Ramesh Traders',
            ParentGrp: 10,
            Mobile: '9876543210',
            Address1: 'Main Road',
            Address2: '',
            Address3: '',
            Address4: '',
            GSTNo: '27ABCDE1234F1Z5',
            ITPAN: '',
            D1: 0,
            D2: 0,
            CreditLimit: 50000,
            CreditDays: 30
          }
        ],
        groups: [{ Code: 10, Name: 'Sundry Debtors' }],
        masterSupport: [],
        billingAadhaar: []
      }
    };

    jest.spyOn(engine.reader, 'queryBatchMdb').mockResolvedValue(mockBatch);
    jest.spyOn(prisma.account, 'findMany').mockResolvedValue([
      {
        masterCode: '101',
        name: 'Ramesh Traders',
        parentGrp: 'Sundry Debtors',
        mobileNo: '9876543210',
        aadharNo: null,
        panNo: null,
        gstNo: '27ABCDE1234F1Z5',
        dob: null,
        anniversary: null,
        address: 'Main Road',
        openingBal: 0,
        creditLimit: 50000,
        creditDays: 30
      }
    ]);
    const txSpy = jest.spyOn(prisma, '$transaction');

    const statsUnchanged = await engine._syncAccounts('dummy.bds', 'comp-1', false, { skipFullBillingAadhaar: true });
    expect(statsUnchanged).toEqual({ changedCount: 0, totalCount: 1 });
    expect(txSpy).not.toHaveBeenCalled();

    // Mutate Mobile -> triggers single-row bulkUpsert
    mockBatch.results.accounts[0].Mobile = '9876543211';
    const execCalls = [];
    txSpy.mockImplementation(async (fn) => await fn({
      $executeRawUnsafe: jest.fn(async (sql, ...params) => {
        execCalls.push({ sql, params });
        return 1;
      })
    }));

    const statsChanged = await engine._syncAccounts('dummy.bds', 'comp-1', false, { skipFullBillingAadhaar: true });
    expect(statsChanged).toEqual({ changedCount: 1, totalCount: 1 });
    expect(txSpy).toHaveBeenCalledTimes(1);
    expect(execCalls.some(c => c.sql.includes('INSERT INTO "Account"'))).toBe(true);
  });

  test('9. SyncEngine._syncItems skips SQLite upsert when 0 items changed', async () => {
    const prisma = getSharedPrisma();
    const engine = new SyncEngine('C:\\Busy Data');

    const mockBatch = {
      results: {
        items: [
          {
            Code: 501,
            Name: 'Urea 45kg',
            PrintName: 'Urea 45kg',
            ParentGrp: 20,
            OF1: 'IFFCO',
            OF2: '50',
            HSNCode: '3102',
            TaxCatName: 'GST 5%'
          }
        ],
        groups: [{ Code: 20, Name: 'Fertilizer' }],
        tran4: [{ MasterCode1: 501, Tran4Stock: 100 }]
      }
    };

    jest.spyOn(engine.reader, 'queryBatchMdb').mockResolvedValue(mockBatch);
    jest.spyOn(prisma.financialYear, 'findFirst').mockResolvedValue({ folderName: 'FY 12026' });
    jest.spyOn(prisma.item, 'findMany').mockResolvedValue([
      {
        itemCode: '501',
        name: 'Urea 45kg',
        parentGrp: 'Fertilizer',
        mfgData: 'IFFCO',
        optField2: '50',
        caseSize: 50,
        hsnCode: '3102',
        taxCategory: 'GST 5%',
        openingStock: 100
      }
    ]);
    const txSpy = jest.spyOn(prisma, '$transaction');

    const statsUnchanged = await engine._syncItems('dummy.bds', 'comp-1');
    expect(statsUnchanged).toEqual({ changedCount: 0, totalCount: 1 });
    expect(txSpy).not.toHaveBeenCalled();

    // Mutate HSNCode -> triggers single-row bulkUpsert
    mockBatch.results.items[0].HSNCode = '310210';
    const execCalls = [];
    txSpy.mockImplementation(async (fn) => await fn({
      $executeRawUnsafe: jest.fn(async (sql, ...params) => {
        execCalls.push({ sql, params });
        return 1;
      })
    }));

    const statsChanged = await engine._syncItems('dummy.bds', 'comp-1');
    expect(statsChanged).toEqual({ changedCount: 1, totalCount: 1 });
    expect(txSpy).toHaveBeenCalledTimes(1);
    expect(execCalls.some(c => c.sql.includes('INSERT INTO "Item"'))).toBe(true);
  });
});

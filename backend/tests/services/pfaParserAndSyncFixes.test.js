'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

describe('PFA Parser, Sync, and AdvRoutes Bug Fixes', () => {
  test('1. resolveItemGstMetadata and resolveAgroBrand accurately classify Seeds, Fertilisers, and Gateway herbicide', () => {
    const { resolveItemGstMetadata, resolveAgroBrand } = require('../../AdvPack/pfaDataParser');

    // Herbicide Gateway (Rallis India) & Almix (Corteva) & JK Seeds
    expect(resolveAgroBrand('', 'GATEWAY GR 4KG X 6(RALLIS)')).toBe('Rallis India');
    expect(resolveAgroBrand('', 'ALMIX')).toBe('Corteva');
    expect(resolveAgroBrand('', 'CORIANDER ANAND 500GM(JK)')).toBe('JK Seeds');

    // Seeds -> HSN 120999 @ 0%
    const gramSeed = resolveItemGstMetadata('GRAM PHULE VIKRAM C/S 20KG');
    expect(gramSeed.group).toBe('SEEDS');
    expect(gramSeed.gstRate).toBe(0);

    const corianderSeed = resolveItemGstMetadata('CORIANDER ANAND 500GM(JK)');
    expect(corianderSeed.group).toBe('SEEDS');
    expect(corianderSeed.gstRate).toBe(0);

    const chilliSeed = resolveItemGstMetadata('CHILLI HYBRIT STAR JET F1');
    expect(chilliSeed.group).toBe('SEEDS');
    expect(chilliSeed.gstRate).toBe(0);

    // Fertilisers & Micronutrients -> HSN 310520 @ 5%
    const ammSulphate = resolveItemGstMetadata('AMMONIUM SULPHATE 50KG');
    expect(ammSulphate.group).toBe('FERTILISER');
    expect(ammSulphate.gstRate).toBe(5);

    const chelatedIron = resolveItemGstMetadata('CHELATED IRON AS FE EDITA');
    expect(chelatedIron.group).toBe('FERTILISER');
    expect(chelatedIron.gstRate).toBe(5);

    const calcNitrate = resolveItemGstMetadata('CALCIUM NITRATE 1KG X 25NS');
    expect(calcNitrate.group).toBe('FERTILISER');
    expect(calcNitrate.gstRate).toBe(5);

    // Herbicide / Pesticide stays PESTICIDE @ 18%
    const gateway = resolveItemGstMetadata('GATEWAY GR 4KG X 6(RALLIS)');
    expect(gateway.group).toBe('PESTICIDE');
    expect(gateway.gstRate).toBe(18);
  });

  test('2. PfaSyncService purges stale Batch records and legacy OP-01 zero-qty Journal pollution', async () => {
    const PfaSyncService = require('../../AdvPack/pfaSyncService');
    const batchesInDb = [
      { id: 'b-keep', itemCode: 'PFA_ITEM_999_GATEWAY', batchNumber: 'GW101' },
      { id: 'b-stale', itemCode: 'PFA_ITEM_999_GATEWAY', batchNumber: 'DEFAULT' }
    ];
    const deletedBatchIds = [];
    const deletedOpVoucherIds = [];
    const rawSqlCalls = [];

    const mockPrisma = {
      company: {
        findUnique: async () => ({ id: 'c-999', companyCode: 'PFA_99999', name: 'Test PFA Store', address: '', gstin: null }),
        findFirst: async () => null,
        upsert: async () => ({ id: 'c-999', companyCode: 'PFA_99999', name: 'Test PFA Store', address: '', gstin: null })
      },
      financialYear: {
        findFirst: async () => ({ id: 'fy-999', folderName: 'FY 2026-2027', startDate: new Date('2026-04-01T00:00:00.000Z') }),
        update: async () => ({ id: 'fy-999', folderName: 'FY 2026-2027' })
      },
      account: { findMany: async () => [], upsert: async () => ({}) },
      item: {
        findMany: async () => [],
        upsert: async ({ create }) => create
      },
      batch: {
        findMany: async () => batchesInDb,
        deleteMany: async ({ where }) => {
          deletedBatchIds.push(...(where.id?.in || []));
          return { count: deletedBatchIds.length };
        },
        upsert: async () => ({})
      },
      voucher: {
        findMany: async ({ where }) => {
          if (where.vchCode === 'PFA_VCH_999_OP') return [{ id: 88801 }];
          return [];
        },
        deleteMany: async ({ where }) => {
          deletedOpVoucherIds.push(...(where.id?.in || []));
          return { count: 1 };
        },
        create: async () => ({ id: 1 })
      },
      voucherItem: {
        deleteMany: async () => ({ count: 0 }),
        createMany: async () => ({ count: 0 })
      },
      $executeRawUnsafe: async (sql, ...args) => {
        rawSqlCalls.push({ sql, args });
        return 1;
      },
      $queryRawUnsafe: async () => [],
      $transaction: async (cb) => cb(mockPrisma)
    };

    const svc = new PfaSyncService(os.tmpdir(), mockPrisma);
    await svc.syncCompanyToBusySync({
      companyCode: 'PFA_99999',
      rawCompCode: '999',
      name: 'Test PFA Store',
      year: 2027,
      accounts: [],
      items: [{
        itemCode: 'PFA_ITEM_999_GATEWAY',
        name: 'GATEWAY GR 4KG X 6(RALLIS)',
        parentGrp: 'PESTICIDE',
        mfg: 'Rallis India',
        caseSize: 6,
        hsnCode: '380891',
        taxCategory: 'GST 18%',
        openingStock: 0,
        mrp: 500
      }],
      batches: [{
        itemCode: 'PFA_ITEM_999_GATEWAY',
        batchNumber: 'GW101',
        closingStock: 10,
        mfgDate: null,
        expiryDate: null
      }],
      vouchers: [],
      financialYears: [{
        folderName: 'FY 2026-2027',
        fullPath: os.tmpdir(),
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T23:59:59.999Z')
      }]
    });

    expect(deletedBatchIds).toEqual(['b-stale']);
    expect(deletedOpVoucherIds).toContain(88801);
    const itemBulkCall = rawSqlCalls.find(c => /INSERT INTO "?Item"?/i.test(c.sql));
    expect(itemBulkCall).toBeDefined();
    expect(itemBulkCall.sql).toMatch(/"caseSize"/);
    expect(itemBulkCall.args).toContain(6);

    const testDir = path.resolve(__dirname, '../../data/PFA_99999');
    if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
  });

  test('3. PfaSyncService never copies mobile/address across unrelated farmers sharing only 1 surname/village word', async () => {
    const PfaSyncService = require('../../AdvPack/pfaSyncService');
    const voucherSqlCalls = [];

    const mockPrisma = {
      company: {
        findUnique: async () => ({ id: 'c-998', companyCode: 'PFA_99888', name: 'Test Store', address: '', gstin: null }),
        upsert: async () => ({ id: 'c-998', companyCode: 'PFA_99888', name: 'Test Store', address: '', gstin: null })
      },
      financialYear: {
        findFirst: async () => ({ id: 'fy-998', folderName: 'FY 2026-2027', startDate: new Date('2026-04-01T00:00:00.000Z') }),
        update: async () => ({ id: 'fy-998', folderName: 'FY 2026-2027' })
      },
      account: {
        findMany: async () => [
          {
            masterCode: 'PFA_ACC_998_PRAKASH_MACHEWAR',
            name: 'PRAKASH MACHEWAR',
            parentGrp: 'Sundry Debtors',
            mobileNo: '7020954451',
            address: 'BHANDARA',
            aadharNo: null
          }
        ],
        upsert: async () => ({})
      },
      item: { findMany: async () => [], upsert: async () => ({}) },
      batch: { findMany: async () => [], deleteMany: async () => ({}), upsert: async () => ({}) },
      voucher: {
        findMany: async () => [],
        create: async ({ data }) => ({ id: 1, ...data })
      },
      voucherItem: { deleteMany: async () => ({}), createMany: async () => ({}) },
      $executeRawUnsafe: async (sql, ...args) => {
        if (/INSERT INTO "?Voucher"?/i.test(sql)) {
          voucherSqlCalls.push({ sql, args });
        }
        return 1;
      },
      $queryRawUnsafe: async () => [],
      $transaction: async (cb) => cb(mockPrisma)
    };

    const svc = new PfaSyncService(os.tmpdir(), mockPrisma);
    await svc.syncCompanyToBusySync({
      companyCode: 'PFA_99888',
      rawCompCode: '998',
      name: 'Test Store',
      year: 2027,
      accounts: [],
      items: [],
      batches: [],
      vouchers: [{
        vchCode: 'PFA_VCH_998_SALEF_00001',
        vchNo: 'SALEF-00001',
        type: 'SALES',
        date: new Date('2026-12-15T00:00:00.000Z'),
        accountCode: 'PFA_ACC_998_CASH',
        accountCode2: 'PFA_ACC_998_SALES',
        partyName: 'SHUBHAM MACHEWAR',
        address: null,
        mobileNo: null,
        totalAmt: 105,
        settledAmt: 105,
        shortNarration: 'Invoice for SHUBHAM MACHEWAR',
        items: [],
        billSundries: []
      }],
      financialYears: [{
        folderName: 'FY 2026-2027',
        fullPath: os.tmpdir(),
        startDate: new Date('2026-04-01T00:00:00.000Z'),
        endDate: new Date('2027-03-31T23:59:59.999Z')
      }]
    });

    expect(voucherSqlCalls.length).toBe(1);
    expect(voucherSqlCalls[0].args).toContain('SHUBHAM MACHEWAR');
    expect(voucherSqlCalls[0].args).not.toContain('7020954451');
    expect(voucherSqlCalls[0].args).not.toContain('BHANDARA');

    const testDir = path.resolve(__dirname, '../../data/PFA_99888');
    if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
  });

  test('4. Real PFA parser misclassified-account check against C:\\pfa91 returns zero farmer/entity false positives', () => {
    const PfaDataParser = require('../../AdvPack/pfaDataParser');
    const pfaDir = 'C:\\pfa91';
    if (!fs.existsSync(path.join(pfaDir, '$h_26001.dat'))) return;

    const parser = new PfaDataParser(pfaDir);
    const parsed = parser.parseCompany(path.join(pfaDir, '$h_26001.dat'));

    const banks = parsed.accounts.filter(a => a.parentGrp === 'Bank Accounts');
    expect(banks.some(b => /BANKAR|BOBADE/i.test(b.name))).toBe(false);
    expect(banks.length).toBe(3);

    const salesAccs = parsed.accounts.filter(a => a.parentGrp === 'Sales Accounts');
    expect(salesAccs.some(s => /SALEBARDI|RISHIKA|BHASKAR AGRO/i.test(s.name))).toBe(false);

    const gateway = parsed.items.find(i => /GATEWAY/i.test(i.name));
    expect(gateway).toBeDefined();
    expect(gateway.mfg).toBe('Rallis India');
    expect(gateway.caseSize).toBe(6);

    // Multi-godown extraction from DAT 112 + BK4 [50..69]
    const mcCodes = (parsed.materialCenters || []).map(m => m.code);
    expect(mcCodes).toEqual(expect.arrayContaining(['MAIN', 'KHARBI', 'GOWARI']));
    const exponus = parsed.items.find(i => i.name === 'EXPONUS');
    expect(exponus).toBeDefined();
    expect(exponus.openingByMc?.KHARBI).toBe(5);

    // Authentic S=101 Groups & PAN numbers, S=131 GST slabs, S=111 Deactivated exclusion, & RefBillNo/Date
    const panAccounts = parsed.accounts.filter(a => a.panNo && /^[A-Z]{5}\d{4}[A-Z]$/.test(a.panNo));
    expect(panAccounts.length).toBeGreaterThanOrEqual(70);
    const coromandel = parsed.accounts.find(a => a.name === 'COROMANDEL INTERNATIONAL LTD PUNE (SND)');
    expect(coromandel?.panNo).toBe('AAACC7852K');
    expect(parsed.accounts.some(a => a.parentGrp === 'Loans & Advances (Asset)')).toBe(true);

    const taxCats = new Set(parsed.items.map(i => i.taxCategory));
    expect(taxCats.has('Exempt / Nil')).toBe(true);
    expect(taxCats.has('GST 12%')).toBe(true);
    expect(taxCats.has('GST 28%')).toBe(true);

    const vchsWithRef = parsed.vouchers.filter(v => v.refBillNo && v.refBillDate);
    expect(vchsWithRef.length).toBeGreaterThanOrEqual(900);
    const sampleCnot = vchsWithRef.find(v => v.vchNo === 'CNOTF-00001');
    expect(sampleCnot?.refBillNo).toBe('SALEP11027');
    expect(sampleCnot?.refBillDate).toBe('12-09-2025');
  });

  test('5. advRoutes module loads cleanly and exports Express router', () => {
    const advRoutes = require('../../AdvPack/advRoutes');
    expect(typeof advRoutes).toBe('function');
  });

  test('6. PfaSyncService preserves _BK4_ADJ_ godown transfers across pre-sync cleanup and clears inventory cache', async () => {
    const PfaSyncService = require('../../AdvPack/pfaSyncService');
    const inventoryDashboardService = require('../../src/services/inventoryDashboardService');
    const clearSpy = jest.spyOn(inventoryDashboardService, 'clearInventoryCache');
    const queriedWheres = [];

    const mockPrisma = {
      company: {
        findUnique: async () => ({ id: 'comp-pfa-bk4', companyCode: 'PFA_99998', name: 'Test Store', address: '', gstin: null }),
        findFirst: async () => null,
        upsert: async () => ({ id: 'comp-pfa-bk4', companyCode: 'PFA_99998', name: 'Test Store', address: '', gstin: null })
      },
      financialYear: {
        findFirst: async () => ({ id: 'fy-pfa-bk4', companyId: 'comp-pfa-bk4', folderName: 'FY 2026-2027', startDate: new Date('2026-04-01T00:00:00.000Z') }),
        update: async () => ({ id: 'fy-pfa-bk4', folderName: 'FY 2026-2027' })
      },
      account: { findMany: async () => [], upsert: async () => ({}) },
      item: { findMany: async () => [], upsert: async ({ create }) => create },
      batch: { findMany: async () => [], upsert: async () => ({}), deleteMany: async () => ({ count: 0 }) },
      voucher: {
        findMany: async (args) => {
          queriedWheres.push(args?.where || {});
          return [];
        },
        deleteMany: async () => ({ count: 0 }),
        create: async () => ({ id: 1 })
      },
      voucherItem: { deleteMany: async () => ({ count: 0 }), createMany: async () => ({ count: 0 }) },
      $executeRawUnsafe: async () => 1,
      $queryRawUnsafe: async () => [],
      $transaction: async (cb) => cb(mockPrisma)
    };

    const svc = new PfaSyncService(os.tmpdir(), mockPrisma);
    await svc.syncCompanyToBusySync({
      companyCode: 'PFA_99998',
      rawCompCode: '998',
      name: 'Test Store',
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
    });

    const memoCleanupQuery = queriedWheres.find(w => Array.isArray(w?.OR));
    expect(memoCleanupQuery).toBeDefined();
    expect(JSON.stringify(memoCleanupQuery.OR)).not.toContain('_BK4_ADJ_');
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();

    const testDir = path.resolve(__dirname, '../../data/PFA_99998');
    if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
  });
});

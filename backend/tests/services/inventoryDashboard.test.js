'use strict';

const mockPrisma = {
  syncSettings: { findUnique: jest.fn() },
  financialYear: { findUnique: jest.fn() },
  company: { findUnique: jest.fn() },
  voucherItem: { findMany: jest.fn() },
  item: { findMany: jest.fn() },
  batch: { findMany: jest.fn() },
  $queryRawUnsafe: jest.fn()
};

jest.mock('../../src/utils/prismaClient', () => ({
  getSharedPrisma: () => mockPrisma
}));

const inventoryDashboardService = require('../../src/services/inventoryDashboardService');

describe('InventoryDashboardService — Stock Valuation & Aging Fixes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    inventoryDashboardService.clearInventoryCache();
    mockPrisma.syncSettings.findUnique.mockResolvedValue({ id: 'default', hideZeroTxnMasters: false });
    mockPrisma.company.findUnique.mockResolvedValue({ id: 'comp-1', companyCode: 'COMP0001' });
    mockPrisma.financialYear.findUnique.mockResolvedValue({
      id: 'fy-1',
      companyId: 'comp-1',
      startDate: new Date('2026-04-01T00:00:00.000Z'),
      endDate: new Date('2027-03-31T00:00:00.000Z')
    });
    mockPrisma.batch.findMany.mockResolvedValue([]);
    mockPrisma.$queryRawUnsafe.mockResolvedValue([]);
  });

  test('1. caches dashboard responses by company/FY/MC key and clears on clearInventoryCache()', async () => {
    mockPrisma.item.findMany.mockResolvedValue([
      { itemCode: 'ITM1', name: 'Urea 45kg', parentGrp: 'Fertiliser', openingStock: 5 }
    ]);
    mockPrisma.voucherItem.findMany.mockResolvedValue([]);

    const first = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1');
    const second = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1');
    expect(mockPrisma.voucherItem.findMany).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);

    // Distinct MC query triggers fresh computation
    await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1', { materialCenterCode: 'MC_MAIN' });
    expect(mockPrisma.voucherItem.findMany).toHaveBeenCalledTimes(2);

    // Clearing cache invalidates prior entry
    inventoryDashboardService.clearInventoryCache();
    await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1');
    expect(mockPrisma.voucherItem.findMany).toHaveBeenCalledTimes(3);
  });

  test('2. isolates pure PURCHASE cost from SALES_RETURN and separates purchasedQtyIn from salesReturnQtyIn', async () => {
    const purDate = new Date();
    purDate.setDate(purDate.getDate() - 10);
    const saleDate = new Date();
    saleDate.setDate(saleDate.getDate() - 5);

    mockPrisma.item.findMany.mockResolvedValue([
      {
        itemCode: 'ITM_CHEM',
        name: 'Roundup 1L',
        parentGrp: 'Herbicide',
        mfgData: 'Bayer',
        openingStock: 10,
        caseSize: 12,
        hsnCode: '3808'
      }
    ]);

    mockPrisma.voucherItem.findMany.mockResolvedValue([
      {
        itemCode: 'ITM_CHEM',
        qty: 10,
        amount: 1200,
        voucher: {
          type: 'PURCHASE',
          date: purDate,
          vchNo: 'PUR-0042',
          partyName: 'Agro Distributors'
        }
      },
      {
        itemCode: 'ITM_CHEM',
        qty: 5,
        amount: 1000,
        voucher: {
          type: 'SALES',
          date: saleDate,
          vchNo: 'INV-0101',
          partyName: 'Kisan Agro'
        }
      },
      {
        itemCode: 'ITM_CHEM',
        qty: 2,
        amount: 400,
        voucher: {
          type: 'SALES_RETURN',
          date: saleDate,
          vchNo: 'CN-0011',
          partyName: 'Kisan Agro'
        }
      }
    ]);

    const res = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1');
    expect(res.stockStatus).toHaveLength(1);
    const item = res.stockStatus[0];

    expect(item.openingStock).toBe(10);
    expect(item.purchasedQtyIn).toBe(12);
    expect(item.qtyOut).toBe(5);
    expect(item.openingStock + item.purchasedQtyIn - item.qtyOut).toBe(item.currentQty);
    expect(item.currentQty).toBe(17);

    // Pure PURCHASE cost = 1200 / 10 = 120 (not distorted to 1600 / 12 = 133.33 by SALES_RETURN)
    expect(item.costPrice).toBe(120);
    expect(item.lastPurchaseBillNo).toBe('PUR-0042');
    expect(item.lastPurchaseParty).toBe('Agro Distributors');
    expect(item.caseSize).toBe(12);
    expect(item.hsnCode).toBe('3808');
    expect(item.stockValueAtCost).toBe(17 * 120);
    expect(res.agingBuckets.b0_30.marginValue).toBeGreaterThanOrEqual(0);
  });

  test('3. anchors opening stock age to FY start date instead of cutoffYear - 1', async () => {
    const recentFyStart = new Date();
    recentFyStart.setDate(recentFyStart.getDate() - 45);
    mockPrisma.financialYear.findUnique.mockResolvedValue({
      id: 'fy-recent',
      companyId: 'comp-1',
      startDate: recentFyStart
    });

    mockPrisma.item.findMany.mockResolvedValue([
      {
        itemCode: 'ITM_FY',
        name: 'Fresh Seed Packet',
        parentGrp: 'Seeds',
        openingStock: 20
      }
    ]);
    mockPrisma.voucherItem.findMany.mockResolvedValue([]);

    const res = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-recent');
    const item = res.stockStatus[0];

    // ~45 days old -> ACTIVE bracket, NOT 180+ DEAD_CAPITAL
    expect(item.avgAgeDays).toBeGreaterThanOrEqual(40);
    expect(item.avgAgeDays).toBeLessThan(65);
    expect(item.agingCategory).toBe('ACTIVE');
    expect(item.isDeadStock).toBe(false);
  });

  test('4. prevents cross-godown duplication and scopes totals when filtering by materialCenterCode', async () => {
    mockPrisma.$queryRawUnsafe.mockImplementation(async (sql) => {
      if (String(sql).includes('FROM "MaterialCenter"')) {
        return [
          { code: 'MC1', name: 'Main Shop' },
          { code: 'MC2', name: 'Village Godown' }
        ];
      }
      if (String(sql).includes('FROM "ItemMaterialCenterOpening"')) {
        return [
          { itemCode: 'ITM_MC', materialCenterCode: 'MC1', openingStock: 4, openingValuation: 2000 },
          { itemCode: 'ITM_MC', materialCenterCode: 'MC2', openingStock: 6, openingValuation: 3000 }
        ];
      }
      return [];
    });

    mockPrisma.item.findMany.mockResolvedValue([
      {
        itemCode: 'ITM_MC',
        name: 'DAP 50kg Bag',
        parentGrp: 'Fertiliser',
        openingStock: 10
      }
    ]);
    mockPrisma.voucherItem.findMany.mockResolvedValue([]);

    const allMcs = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1');
    expect(allMcs.stockStatus[0].currentQty).toBe(10);
    expect(allMcs.stockStatus[0].costPrice).toBe(500);
    expect(allMcs.stockStatus[0].costSource).toBe('OPENING_VALUATION');
    const mc1 = allMcs.materialCenters.find(m => m.code === 'MC1');
    const mc2 = allMcs.materialCenters.find(m => m.code === 'MC2');
    expect(mc1.totalStockQty).toBe(4);
    expect(mc2.totalStockQty).toBe(6);

    const onlyMc2 = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1', { materialCenterCode: 'MC2' });
    expect(onlyMc2.stockStatus[0].currentQty).toBe(6);
    expect(onlyMc2.stockStatus[0].openingStock).toBe(6);
    expect(onlyMc2.kpis.totalCostValuation).toBe(6 * 500);
    // All Material Centre summary cards remain intact when filtering one MC (even with hideZeroTxnMasters=true)
    const filteredMc1 = onlyMc2.materialCenters.find(m => m.code === 'MC1');
    const filteredMc2 = onlyMc2.materialCenters.find(m => m.code === 'MC2');
    expect(filteredMc1.totalStockQty).toBe(4);
    expect(filteredMc1.costValuation).toBe(2000);
    expect(filteredMc2.totalStockQty).toBe(6);
    expect(filteredMc2.costValuation).toBe(3000);

    // Re-check with hideZeroTxnMasters = true and an item only in MC1 (opening MC1=4, MC2=0)
    mockPrisma.syncSettings.findUnique.mockResolvedValueOnce({ id: 'default', hideZeroTxnMasters: true });
    mockPrisma.$queryRawUnsafe.mockImplementation(async (sql) => {
      if (String(sql).includes('FROM "MaterialCenter"')) {
        return [
          { code: 'MC1', name: 'Main Shop' },
          { code: 'MC2', name: 'Village Godown' }
        ];
      }
      if (String(sql).includes('FROM "ItemMaterialCenterOpening"')) {
        return [
          { itemCode: 'ITM_MC_ONLY1', materialCenterCode: 'MC1', openingStock: 4, openingValuation: 2000 }
        ];
      }
      return [];
    });
    mockPrisma.item.findMany.mockResolvedValueOnce([
      { itemCode: 'ITM_MC_ONLY1', name: 'Main-Only Seed', parentGrp: 'Seeds', openingStock: 4 }
    ]);
    inventoryDashboardService.clearInventoryCache();
    const mc2WithHideZero = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1', { materialCenterCode: 'MC2' });
    expect(mc2WithHideZero.stockStatus).toHaveLength(0);
    expect(mc2WithHideZero.materialCenters.find(m => m.code === 'MC1').totalStockQty).toBe(4);
    expect(mc2WithHideZero.materialCenters.find(m => m.code === 'MC1').costValuation).toBe(2000);
  });

  test('5. aggregates expired and expiring-soon Batch stock into KPI and item expiry fields', async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 10);
    const soonDate = new Date();
    soonDate.setDate(soonDate.getDate() + 20);
    const farDate = new Date();
    farDate.setDate(farDate.getDate() + 180);

    mockPrisma.$queryRawUnsafe.mockImplementation(async (sql) => {
      if (String(sql).includes('FROM "ItemMaterialCenterOpening"')) {
        return [
          { itemCode: 'ITM_BATCH', materialCenterCode: 'MAIN', openingStock: 12, openingValuation: 6000 }
        ];
      }
      return [];
    });

    mockPrisma.item.findMany.mockResolvedValue([
      {
        itemCode: 'ITM_BATCH',
        name: 'Hybrid Cotton Seed',
        parentGrp: 'Seeds',
        openingStock: 12
      }
    ]);
    mockPrisma.voucherItem.findMany.mockResolvedValue([]);
    mockPrisma.batch.findMany.mockResolvedValue([
      { itemCode: 'ITM_BATCH', batchNumber: 'B-OLD', closingStock: 3, expiryDate: pastDate },
      { itemCode: 'ITM_BATCH', batchNumber: 'B-SOON', closingStock: 4, expiryDate: soonDate },
      { itemCode: 'ITM_BATCH', batchNumber: 'B-OK', closingStock: 5, expiryDate: farDate }
    ]);

    const res = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1');
    const item = res.stockStatus[0];

    expect(item.expiredQty).toBe(3);
    expect(item.expiringSoonQty).toBe(4);
    expect(item.expiredValue).toBe(1500);
    expect(item.expiringSoonValue).toBe(2000);
    expect(res.kpis.expiringSoonCount).toBe(1);
    expect(res.kpis.expiredValue).toBe(1500);
    expect(res.kpis.expiringSoonValue).toBe(2000);
  });

  test('6. getStockAging uses active FY start date and isolates pure PURCHASE cost from SALES_RETURN', async () => {
    const recentFyStart = new Date();
    recentFyStart.setDate(recentFyStart.getDate() - 20);
    mockPrisma.financialYear.findUnique.mockResolvedValue({
      id: 'fy-aging',
      companyId: 'comp-1',
      startDate: recentFyStart
    });

    const purDate = new Date();
    purDate.setDate(purDate.getDate() - 10);

    mockPrisma.item.findMany.mockResolvedValue([
      {
        itemCode: 'ITM_AG',
        name: 'Coragen 150ml',
        parentGrp: 'Pesticide',
        openingStock: 5
      }
    ]);
    mockPrisma.voucherItem.findMany.mockResolvedValue([
      {
        itemCode: 'ITM_AG',
        qty: 5,
        amount: 4000,
        voucher: { type: 'PURCHASE', date: purDate }
      },
      {
        itemCode: 'ITM_AG',
        qty: 2,
        amount: 2400,
        voucher: { type: 'SALES_RETURN', date: purDate }
      }
    ]);

    const agingRes = await inventoryDashboardService.getStockAging('comp-1', 'fy-aging', {});
    expect(agingRes.items).toHaveLength(1);
    const agItem = agingRes.items[0];
    expect(agItem.currentStock).toBe(12);
    expect(agItem.valuationRate).toBe(800);
    expect(agItem.stockValue).toBe(12 * 800);
    expect(agItem.avgAgeDays).toBeLessThanOrEqual(25);
  });

  test('7. keeps godown summary cards & non-selected MC values invariant when filtering a single godown without purchases', async () => {
    const purDate = new Date();
    purDate.setDate(purDate.getDate() - 8);
    const saleDate = new Date();
    saleDate.setDate(saleDate.getDate() - 2);

    mockPrisma.$queryRawUnsafe.mockImplementation(async (sql) => {
      if (String(sql).includes('FROM "MaterialCenter"')) {
        return [
          { code: 'MAIN', name: 'Main Location' },
          { code: 'KHARBI', name: 'KHARBI' }
        ];
      }
      if (String(sql).includes('FROM "ItemMaterialCenterOpening"')) {
        return [
          { itemCode: 'ITM_GSSP', materialCenterCode: 'MAIN', openingStock: 2, openingValuation: 1600 },
          { itemCode: 'ITM_GSSP', materialCenterCode: 'KHARBI', openingStock: 10, openingValuation: 8000 }
        ];
      }
      return [];
    });

    mockPrisma.item.findMany.mockResolvedValue([
      { itemCode: 'ITM_GSSP', name: 'G S S P GRO-PLUS', parentGrp: 'Fertiliser', openingStock: 12 }
    ]);

    mockPrisma.voucherItem.findMany.mockResolvedValue([
      {
        itemCode: 'ITM_GSSP',
        qty: 8,
        amount: 4800,
        materialCenterCode: 'MAIN',
        voucher: { type: 'PURCHASE', date: purDate, vchNo: 'PUR-1', materialCenterCode: 'MAIN' }
      },
      {
        itemCode: 'ITM_GSSP',
        qty: 2,
        amount: 1600,
        materialCenterCode: 'KHARBI',
        voucher: { type: 'SALES', date: saleDate, vchNo: 'INV-1', materialCenterCode: 'KHARBI' }
      }
    ]);

    const allRes = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1');
    const kharbiRes = await inventoryDashboardService.getInventoryDashboard('comp-1', 'fy-1', { materialCenterCode: 'KHARBI' });

    // Real purchase cost = 4800 / 8 = 600; sale price = 1600 / 2 = 800
    expect(allRes.stockStatus[0].costPrice).toBe(600);
    expect(allRes.stockStatus[0].mc_MAIN_qty).toBe(10);
    expect(allRes.stockStatus[0].mc_KHARBI_qty).toBe(8);

    expect(kharbiRes.stockStatus[0].currentQty).toBe(8);
    expect(kharbiRes.stockStatus[0].costPrice).toBe(600);
    expect(kharbiRes.stockStatus[0].mc_MAIN_val).toBe(10 * 600);
    expect(kharbiRes.stockStatus[0].mc_KHARBI_val).toBe(8 * 600);
    expect(kharbiRes.materialCenters).toEqual(allRes.materialCenters);
  });
});

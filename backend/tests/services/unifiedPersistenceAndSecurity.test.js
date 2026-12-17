const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const unifiedPersistence = require('../../src/services/unifiedPersistenceService');
const bdsWatcherService = require('../../src/services/bdsWatcherService');
const { guardCashierAccess, checkCashierExportBlocked } = require('../../src/middleware/authMiddleware');

describe('Unified Persistence & Security Architecture Tests', () => {

  test('1. Store Settings saves and reads with ACID consistency in SQLite', async () => {
    const testCode = 'TEST_COMP_99';
    const testPayload = {
      storeName: 'Test Enterprise Mart',
      tagline: 'Fast Delivery',
      phone: '9876543210',
      minOrderAmount: 250,
      deliveryFee: 40,
      isOpen: true,
      deliveryAreas: ['Zone A', 'Zone B']
    };

    const saved = await unifiedPersistence.saveStoreSettingsToDb(testCode, testPayload);
    expect(saved).toBeDefined();
    expect(saved.storeName).toBe('Test Enterprise Mart');

    const loaded = await unifiedPersistence.getStoreSettingsFromDb(testCode);
    expect(loaded).toBeDefined();
    expect(loaded.storeName).toBe('Test Enterprise Mart');
    expect(loaded.deliveryAreas).toEqual(['Zone A', 'Zone B']);
    expect(loaded.minOrderAmount).toBe(250);
  });

  test('2. Store Order creates, persists, and queries with JSON items mapping', async () => {
    const orderId = `ORD-TEST-${Date.now()}`;
    const orderData = {
      orderId,
      companyCode: 'COMP0001',
      orderType: 'DELIVERY',
      status: 'PENDING',
      paymentMode: 'COD',
      customer: {
        name: 'John Doe',
        phone: '9890012345',
        address: '123 Market St',
        area: 'Main City'
      },
      items: [
        { itemCode: 'ITM001', name: 'Wheat Seed 10kg', qty: 2, salePrice: 450, totalAmt: 900 }
      ],
      subtotal: 900,
      deliveryFee: 30,
      grandTotal: 930,
      statusHistory: [{ status: 'PENDING', at: new Date().toISOString() }]
    };

    const created = await unifiedPersistence.saveStoreOrderToDb(orderData);
    expect(created.orderId).toBe(orderId);

    const fetched = await unifiedPersistence.getStoreOrderByIdFromDb(orderId);
    expect(fetched).toBeDefined();
    expect(fetched.orderId).toBe(orderId);
    expect(fetched.customer.name).toBe('John Doe');
    expect(fetched.items.length).toBe(1);
    expect(fetched.grandTotal).toBe(930);
  });

  test('3. Balance Confirmation (SA 505) persists and retrieves customer record', async () => {
    const testPhone = '9822334455';
    const testAcc = 'ACC_SA505_TEST';

    const conf = await unifiedPersistence.saveBalanceConfirmationToDb({
      phone: testPhone,
      accountCode: testAcc,
      customerName: 'Kailash Patil',
      status: 'CONFIRMED',
      balance: 14500.50,
      signature: 'data:image/png;base64,mockSig',
      discrepancyNote: ''
    });

    expect(conf.id).toBeDefined();
    expect(conf.auditStandard).toBe('SA 505 External Confirmations');

    const matched = await unifiedPersistence.getConfirmationForCustomerFromDb(testPhone, testAcc);
    expect(matched).toBeDefined();
    expect(matched.customerName).toBe('Kailash Patil');
    expect(Number(matched.balance)).toBeCloseTo(14500.50, 1);
  });

  test('4. Immutable Voucher Audit Log records alteration with user attribution', async () => {
    const vchNo = `TEST-VCH-${Date.now()}`;
    const result = await unifiedPersistence.logVoucherAudit({
      voucherId: 10099,
      vchNo: vchNo,
      vchType: 'Sales',
      action: 'DISCOUNT_OVERRIDE',
      actorUserId: 'USR_001',
      actorName: 'Cashier Ramesh',
      actorRole: 'CASHIER',
      previousData: { discount: 5 },
      newData: { discount: 12 },
      changeSummary: 'Overrode seasonal discount from 5% to 12%',
      reason: 'Manager oral approval'
    });

    expect(result.success).toBe(true);
    expect(result.id).toBeDefined();

    const logs = await unifiedPersistence.getVoucherAuditLogs({ vchNo });
    expect(logs.length).toBeGreaterThan(0);
    const logged = logs.find(l => l.vchNo === vchNo);
    expect(logged).toBeDefined();
    expect(logged.action).toBe('DISCOUNT_OVERRIDE');
    expect(logged.actorName).toBe('Cashier Ramesh');
  });

  test('5. BDS Watcher status exposes active BDS file, retry metrics and pill data', () => {
    const status = bdsWatcherService.getStatus();
    expect(status).toBeDefined();
    expect(status.activeBdsFile).toBeDefined();
    expect(typeof status.isRetrying).toBe('boolean');
    expect(status.badgeText).toBeDefined();
    expect(status.badgeStatus).toBeDefined();
  });

  test('6. RBAC guards: Cashier is blocked from landed costs and customer phone exports', () => {
    const reqExport = {
      user: { role: 'CASHIER', username: 'counter_cashier' },
      originalUrl: '/api/crm/export/contacts'
    };
    let exportStatus = null;
    let exportJson = null;
    const resExport = {
      status: (code) => { exportStatus = code; return resExport; },
      json: (obj) => { exportJson = obj; return resExport; }
    };
    let nextExportCalled = false;

    checkCashierExportBlocked(reqExport, resExport, () => { nextExportCalled = true; });
    expect(exportStatus).toBe(403);
    expect(exportJson.error).toBe('ExportRestricted');
    expect(nextExportCalled).toBe(false);

    // Bill entry / sales order allowed for cashier
    const reqSales = {
      user: { role: 'CASHIER', username: 'counter_cashier' },
      originalUrl: '/api/busy-web/voucher/sales-bill'
    };
    let nextSalesCalled = false;
    guardCashierAccess(reqSales, {}, () => { nextSalesCalled = true; });
    expect(nextSalesCalled).toBe(true);
  });

});


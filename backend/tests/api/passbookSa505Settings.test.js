const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const request = require('supertest');
const express = require('express');
const fs = require('fs');

// Services & routes
const passbookRoutes = require('../../src/routes/passbookRoutes');
const storeRoutes = require('../../src/routes/storeRoutes');
const storeService = require('../../src/services/storeService');
const { generatePassbookToken } = require('../../src/services/passbookService');

describe('Passbook SA 505 Audit & Guides Permanent Removal', () => {
  let app;
  const storeSettingsPath = path.resolve(__dirname, '../../data/store_settings.json');
  let originalStoreSettings = null;

  let originalCompSettings = null;

  beforeEach(async () => {
    try {
      if (fs.existsSync(storeSettingsPath)) {
        originalStoreSettings = fs.readFileSync(storeSettingsPath, 'utf8');
      }
      originalCompSettings = await storeService.getStoreSettings('COMP0001');
    } catch {}

    app = express();
    app.use(express.json());
    app.use('/api/passbook', passbookRoutes);
    app.use('/api/store', storeRoutes);
  });

  afterEach(async () => {
    try {
      if (originalCompSettings) {
        await storeService.updateStoreSettings('COMP0001', originalCompSettings);
      }
      if (originalStoreSettings !== null) {
        fs.writeFileSync(storeSettingsPath, originalStoreSettings, 'utf8');
      }
    } catch {}
  });

  it('1. Keeps enableSa505Audit and showGuidesTab disabled even if previously saved true', async () => {
    await storeService.updateStoreSettings('COMP0001', {
      passbookDisplay: {
        enableSa505Audit: true,
        showGuidesTab: true
      }
    });

    const res = await request(app)
      .get('/api/passbook/demo')
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.enableSa505Audit).toBe(false);
    expect(res.body.data.settings.enableSa505Audit).toBe(false);
    expect(res.body.data.settings.showGuidesTab).toBe(false);

    const statusRes = await request(app)
      .get('/api/passbook/demo/confirm-balance/status')
      .expect(200);

    expect(statusRes.body.success).toBe(true);
    expect(statusRes.body.enabled).toBe(false);
    expect(statusRes.body.hasConfirmed).toBe(false);
  });

  it('2. Rejects SA 505 balance confirmation submissions with 403', async () => {
    const confirmRes = await request(app)
      .post('/api/passbook/demo/confirm-balance')
      .send({
        status: 'CONFIRMED',
        balance: 5000,
        signature: 'data:image/png;base64,mock'
      })
      .expect(403);

    expect(confirmRes.body.success).toBe(false);
    expect(confirmRes.body.error).toContain('disabled');
  });

  it('3. Store catalog and settings endpoints force showGuidesTab and enableSa505Audit false', async () => {
    const updateRes = await request(app)
      .post('/api/store/settings')
      .send({
        companyCode: 'COMP0001',
        passbookDisplay: {
          enableSa505Audit: true,
          showGuidesTab: true
        }
      })
      .expect(200);

    expect(updateRes.body.success).toBe(true);
    expect(updateRes.body.settings.passbookDisplay.enableSa505Audit).toBe(false);
    expect(updateRes.body.settings.passbookDisplay.showGuidesTab).toBe(false);
  });

  it('4. Mini-Store groups endpoint and catalog filtering respect hiddenGroups, hideZeroPrice, and sortBy', async () => {
    const groupsRes = await request(app)
      .get('/api/store/groups?companyCode=COMP0001')
      .expect(200);

    expect(groupsRes.body.success).toBe(true);
    expect(Array.isArray(groupsRes.body.groups)).toBe(true);

    const firstGroup = groupsRes.body.groups[0]?.name;

    await request(app)
      .post('/api/store/settings')
      .send({
        companyCode: 'COMP0001',
        isOpen: false,
        minOrderAmount: 250,
        passbookDisplay: {
          showItemCode: true,
          showManufacturer: true,
          hideZeroPrice: true,
          sortBy: 'NAME_ASC',
          enableOrdering: false,
          hiddenGroups: firstGroup ? [firstGroup] : []
        }
      })
      .expect(200);

    const catalogRes = await request(app)
      .get('/api/store/COMP0001/catalog?inStockOnly=true')
      .expect(200);

    expect(catalogRes.body.success).toBe(true);
    expect(catalogRes.body.store.isOpen).toBe(false);
    expect(catalogRes.body.store.minOrderAmount).toBe(250);
    expect(catalogRes.body.store.passbookDisplay.showItemCode).toBe(true);
    expect(catalogRes.body.store.passbookDisplay.showManufacturer).toBe(true);
    expect(catalogRes.body.store.passbookDisplay.enableOrdering).toBe(false);

    if (firstGroup) {
      const leaked = catalogRes.body.items.filter(it => it.category === firstGroup);
      expect(leaked.length).toBe(0);
    }
    const zeroPriced = catalogRes.body.items.filter(it => Number(it.salePrice) <= 0);
    expect(zeroPriced.length).toBe(0);

    const passbookDemo = await request(app)
      .get('/api/passbook/demo')
      .expect(200);
    const demoCompCode = passbookDemo.body.data.shop.companyCode;

    // Also update DEMO_ACC's resolved company to verify per-company passbook settings sync
    await request(app)
      .post('/api/store/settings')
      .send({
        companyCode: demoCompCode,
        isOpen: false,
        minOrderAmount: 0,
        passbookDisplay: {
          showItemCode: true,
          enableOrdering: false
        }
      })
      .expect(200);

    const passbookRes = await request(app)
      .get('/api/passbook/demo')
      .expect(200);
    expect(passbookRes.body.data.settings.showItemCode).toBe(true);
    expect(passbookRes.body.data.settings.enableOrdering).toBe(false);
    expect(passbookRes.body.data.settings.isOpen).toBe(false);
    expect(passbookRes.body.data.settings.minOrderAmount).toBe(0);

    // Restore demo company settings cleanly
    await storeService.updateStoreSettings(demoCompCode, {
      isOpen: true,
      minOrderAmount: 100,
      passbookDisplay: { showItemCode: false, enableOrdering: true }
    });
  });
});

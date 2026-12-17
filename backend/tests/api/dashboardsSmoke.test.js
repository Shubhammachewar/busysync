'use strict';

const request = require('supertest');
const express = require('express');
const dashboardRoutes = require('../../src/routes/dashboardRoutes');
const cfoDashboardRoutes = require('../../src/routes/cfoDashboardRoutes');

describe('Dashboard API Smoke Tests', () => {
  const app = express();
  app.use(express.json());
  app.use('/api/dashboards', dashboardRoutes);
  app.use('/api/cfo', cfoDashboardRoutes);

  test('GET /api/dashboards/suppliers responds without ReferenceError (200)', async () => {
    const res = await request(app).get('/api/dashboards/suppliers');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('kpis');
    expect(Array.isArray(res.body.topSuppliers || res.body.supplierDirectory || [])).toBe(true);
  });

  test('GET /api/dashboards/customers responds with 200 and kpis', async () => {
    const res = await request(app).get('/api/dashboards/customers');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('kpis');
  });

  test('GET /api/dashboards/sales responds with 200 and caches subsequent HITs until invalidated', async () => {
    const { invalidateDashboardResponseCache } = require('../../src/utils/dashboardResponseCache');
    invalidateDashboardResponseCache();

    const first = await request(app).get('/api/dashboards/sales');
    expect(first.status).toBe(200);
    expect(first.headers['x-busysync-cache']).toBe('MISS');

    const second = await request(app).get('/api/dashboards/sales');
    expect(second.status).toBe(200);
    expect(second.headers['x-busysync-cache']).toBe('HIT');

    invalidateDashboardResponseCache();
    const third = await request(app).get('/api/dashboards/sales');
    expect(third.status).toBe(200);
    expect(third.headers['x-busysync-cache']).toBe('MISS');
  });

  test('GET /api/dashboards/executive, purchase, inventory, outstanding respond 200', async () => {
    const [execRes, purcRes, invRes, outRes] = await Promise.all([
      request(app).get('/api/dashboards/executive'),
      request(app).get('/api/dashboards/purchase'),
      request(app).get('/api/dashboards/inventory'),
      request(app).get('/api/dashboards/outstanding')
    ]);
    expect(execRes.status).toBe(200);
    expect(purcRes.status).toBe(200);
    expect(invRes.status).toBe(200);
    expect(outRes.status).toBe(200);
  });

  test('GET /api/cfo/bill-payables and /api/cfo/bill-receivables respond 200 with bills array', async () => {
    const [payRes, recRes] = await Promise.all([
      request(app).get('/api/cfo/bill-payables'),
      request(app).get('/api/cfo/bill-receivables')
    ]);
    expect(payRes.status).toBe(200);
    expect(Array.isArray(payRes.body.bills)).toBe(true);
    expect(recRes.status).toBe(200);
    expect(Array.isArray(recRes.body.bills)).toBe(true);
  });
});

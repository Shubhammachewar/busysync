const request = require('supertest');
const express = require('express');

describe('API 404 & JSON Guard Architecture', () => {
  let app;

  beforeAll(() => {
    app = express();
    app.use(express.json());

    // Sample valid API route
    app.get('/api/test-route', (req, res) => {
      res.json({ success: true, message: 'Valid route' });
    });

    // Sample route throwing an error
    app.get('/api/test-error', (req, res, next) => {
      next(new Error('Simulated runtime error'));
    });

    // 1. Explicit 404 handler for any unmatched /api requests (matches all HTTP methods and subpaths under /api)
    app.use('/api', (req, res) => {
      res.status(404).json({
        success: false,
        error: `API endpoint not found: ${req.method} ${req.originalUrl || req.path}`,
        method: req.method,
        path: req.originalUrl || req.path
      });
    });

    // 2. Global Error Handler
    const errorHandler = require('../../src/middleware/errorHandler');
    app.use(errorHandler);

    // 3. Fallback for non-API routes
    app.use((req, res) => {
      res.status(404).json({
        success: false,
        error: `Resource not found: ${req.method} ${req.originalUrl || req.path}`
      });
    });
  });

  it('should return valid JSON on existing endpoints', async () => {
    const res = await request(app).get('/api/test-route');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.success).toBe(true);
  });

  it('should return 404 JSON (NOT HTML) on unmatched GET /api/* endpoint', async () => {
    const res = await request(app).get('/api/non-existent-subpath-xyz');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toContain('API endpoint not found');
    expect(res.text).not.toContain('<!DOCTYPE');
  });

  it('should return 404 JSON (NOT HTML) on unmatched POST /api/* endpoint', async () => {
    const res = await request(app).post('/api/unmatched-action').send({ data: 123 });
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.success).toBe(false);
    expect(res.text).not.toContain('<!DOCTYPE');
  });

  it('should return 500 JSON (NOT HTML) when an API route throws an error', async () => {
    const res = await request(app).get('/api/test-error');
    expect(res.status).toBe(500);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toBe('Error');
    expect(res.text).not.toContain('<!DOCTYPE');
  });
});

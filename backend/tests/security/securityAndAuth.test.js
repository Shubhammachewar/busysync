const { extractToken, requireAuth, requireAdmin } = require('../../src/middleware/authMiddleware');
const { signToken } = require('../../src/utils/tokenManager');
const { tunnelGuard, checkRateLimit } = require('../../src/middleware/tunnelGuard');
const { sanitizeInput, sanitizeId, deepSanitize } = require('../../src/middleware/sanitizeInput');

describe('Security & Route Protection Tests', () => {

  describe('Input Sanitization & Injection Prevention', () => {
    test('sanitizeId strictly allows only alphanumeric, hyphen and underscore', () => {
      expect(sanitizeId('FY2025-2026_01')).toBe('FY2025-2026_01');
      expect(sanitizeId("comp1' OR 1=1 --")).toBe('comp1OR11--'); // Dangerous SQL punctuation stripped
      expect(sanitizeId('   valid-id-123   ')).toBe('valid-id-123');
      expect(sanitizeId('')).toBeNull();
      expect(sanitizeId(null)).toBeNull();
      expect(sanitizeId(123)).toBeNull();
    });

    test('deepSanitize strips null byte poisoning and trims strings', () => {
      const malicious = {
        fileName: 'invoice\0.pdf.exe',
        nested: {
          username: '   farmer_john   ',
          path: '/etc/passwd\0'
        }
      };

      const cleaned = deepSanitize(malicious);
      expect(cleaned.fileName).toBe('invoice.pdf.exe');
      expect(cleaned.nested.username).toBe('farmer_john');
      expect(cleaned.nested.path).toBe('/etc/passwd');
    });

    test('deepSanitize blocks prototype pollution keys', () => {
      const payload = JSON.parse('{"__proto__": {"admin": true}, "validKey": "ok"}');
      const sanitized = deepSanitize(payload);
      expect(sanitized.__proto__).toBe(Object.prototype);
      expect(sanitized.validKey).toBe('ok');
    });

    test('sanitizeInput middleware sanitizes req.query and req.body', () => {
      const req = {
        query: { company: ' COMP0001\0 ' },
        body: { note: '  Important payment note  ' }
      };
      const res = {};
      const next = jest.fn();

      sanitizeInput(req, res, next);
      expect(req.query.company).toBe('COMP0001');
      expect(req.body.note).toBe('Important payment note');
      expect(next).toHaveBeenCalled();
    });
  });

  describe('JWT Authentication Middleware', () => {
    test('requireAuth allows requests with valid JWT', () => {
      const token = signToken({ userId: 'user-1', username: 'admin', role: 'ADMIN' }, 3600);
      const req = {
        headers: { authorization: `Bearer ${token}` }
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      requireAuth(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
      expect(req.user.username).toBe('admin');
      expect(req.user.role).toBe('ADMIN');
    });

    test('requireAuth rejects requests without token with 401', () => {
      const req = { headers: {} };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      requireAuth(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Unauthorized' }));
      expect(next).not.toHaveBeenCalled();
    });

    test('requireAdmin rejects non-admin users with 403', () => {
      const req = { user: { role: 'USER' } };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      requireAdmin(req, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Forbidden' }));
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Tunnel Guard & Rate Limiter', () => {
    test('checkRateLimit allows within threshold and blocks beyond', () => {
      const testBucket = new Map();
      const ip = '203.0.113.195';

      // 3 allowed hits
      expect(checkRateLimit(testBucket, ip, 3, 5000).allowed).toBe(true);
      expect(checkRateLimit(testBucket, ip, 3, 5000).allowed).toBe(true);
      expect(checkRateLimit(testBucket, ip, 3, 5000).allowed).toBe(true);

      // 4th hit blocked
      const blocked = checkRateLimit(testBucket, ip, 3, 5000);
      expect(blocked.allowed).toBe(false);
      expect(blocked.retryAfter).toBeGreaterThan(0);
    });

    test('tunnelGuard rejects unauthenticated ERP requests through public tunnel', () => {
      const req = {
        path: '/api/dashboards/executive',
        headers: {
          host: 'agriculture-erp.trycloudflare.com',
          'cf-connecting-ip': '198.51.100.25'
        }
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      tunnelGuard(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'ExternalAccessUnauthorized'
      }));
      expect(next).not.toHaveBeenCalled();
    });

    test('tunnelGuard allows public passbook requests through tunnel', () => {
      const req = {
        path: '/api/passbook/9876543210-hmac-token',
        headers: {
          host: 'agriculture-erp.trycloudflare.com',
          'cf-connecting-ip': '198.51.100.25'
        }
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      tunnelGuard(req, res, next);
      expect(next).toHaveBeenCalled();
    });

    test('tunnelGuard allows backup download and backup creation through public tunnel', () => {
      const downloadReq = {
        path: '/api/backup/download/BusySync_Backup_2026.zip',
        headers: {
          host: 'agriculture-erp.trycloudflare.com',
          'cf-connecting-ip': '198.51.100.25'
        },
        query: {}
      };
      const runReq = {
        path: '/api/backup/run',
        headers: {
          host: 'agriculture-erp.trycloudflare.com',
          'cf-connecting-ip': '198.51.100.25'
        },
        query: {}
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next1 = jest.fn();
      const next2 = jest.fn();

      tunnelGuard(downloadReq, res, next1);
      expect(next1).toHaveBeenCalled();

      tunnelGuard(runReq, res, next2);
      expect(next2).toHaveBeenCalled();
    });

    test('tunnelGuard accepts authentication token from query parameter on tunnel', () => {
      const token = signToken({ userId: 'u1', username: 'admin', role: 'ADMIN' }, 3600);
      const req = {
        path: '/api/dashboards/settings/custom',
        headers: {
          host: 'agriculture-erp.trycloudflare.com',
          'cf-connecting-ip': '198.51.100.25'
        },
        query: { token }
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      tunnelGuard(req, res, next);
      expect(next).toHaveBeenCalled();
    });
  });

});

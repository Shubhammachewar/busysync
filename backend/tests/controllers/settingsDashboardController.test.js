const request = require('supertest');
const express = require('express');
const settingsDashboardController = require('../../src/controllers/settingsDashboardController');
const settingsDashboardService = require('../../src/services/settingsDashboardService');

// Mock the service
jest.mock('../../src/services/settingsDashboardService');

const app = express();
app.use(express.json());

// Routes to test
app.get('/settings/local-ip', settingsDashboardController.getLocalIp);
app.get('/settings/terminal-logs', settingsDashboardController.getTerminalLogs);
app.get('/settings/server-status', settingsDashboardController.getServerStatus);

describe('SettingsDashboardController', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.serverLogBuffer = ['Log 1', 'Log 2'];
  });

  describe('GET /settings/local-ip', () => {
    it('should return the local IP', async () => {
      settingsDashboardService.getLocalIp.mockReturnValue({ ip: '192.168.1.5' });

      const response = await request(app).get('/settings/local-ip');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ ip: '192.168.1.5' });
      expect(settingsDashboardService.getLocalIp).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /settings/terminal-logs', () => {
    it('should return global server logs', async () => {
      const response = await request(app).get('/settings/terminal-logs');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ logs: ['Log 1', 'Log 2'] });
    });
  });

  describe('GET /settings/server-status', () => {
    it('should return the server status', async () => {
      const mockStatus = { backendRunning: true, uptime: 100 };
      settingsDashboardService.getServerStatus.mockReturnValue(mockStatus);

      const response = await request(app).get('/settings/server-status');

      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockStatus);
      expect(settingsDashboardService.getServerStatus).toHaveBeenCalledTimes(1);
    });
  });
});

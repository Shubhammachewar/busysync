const settingsDashboardService = require('../services/settingsDashboardService');

class SettingsDashboardController {
  getLocalIp(req, res) {
    try {
      res.json(settingsDashboardService.getLocalIp());
    } catch (error) {
      console.error('Error fetching local IP:', error);
      res.status(500).json({ error: error.message });
    }
  }

  getTerminalLogs(req, res) {
    try {
      res.json({ logs: global.serverLogBuffer || [] });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  clearTerminalLogs(req, res) {
    try {
      if (global.serverLogBuffer) {
        global.serverLogBuffer.length = 0;
      }
      res.json({ success: true, message: 'Terminal logs cleared' });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  getServerStatus(req, res) {
    try {
      res.json(settingsDashboardService.getServerStatus());
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async startBackend(req, res) {
    try {
      const payload = await settingsDashboardService.startBackend();
      res.json(payload);
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async startFrontend(req, res) {
    try {
      const payload = await settingsDashboardService.startFrontend();
      res.json(payload);
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  }

  stopAll(req, res) {
    try {
      res.json(settingsDashboardService.stopAll());
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  toggleStartup(req, res) {
    try {
      const { enable } = req.body || {};
      res.json(settingsDashboardService.toggleStartup(enable));
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async createBackup(req, res) {
    try {
      const { companyCode } = req.body;
      const payload = await settingsDashboardService.createBackup(companyCode);
      res.json(payload);
    } catch (error) {
      const status = error.message.includes('not found') ? 404 : (error.message.includes('required') ? 400 : 500);
      res.status(status).json({ error: 'Failed to create company backup: ' + error.message });
    }
  }

  async listBackups(req, res) {
    try {
      const { companyCode } = req.query;
      const payload = await settingsDashboardService.listBackups(companyCode);
      res.json(payload);
    } catch (error) {
      const status = error.message.includes('required') ? 400 : 500;
      res.status(status).json({ error: 'Failed to list backup files: ' + error.message });
    }
  }

  async restoreBackup(req, res) {
    try {
      const { companyCode, fileName } = req.body || {};
      const payload = await settingsDashboardService.restoreBackup(companyCode, fileName);
      res.json(payload);
    } catch (error) {
      const status = error.message.includes('required') || error.message.includes('Unsupported') ? 400 : (error.message.includes('not found') ? 404 : 500);
      res.status(status).json({ error: 'Failed to restore backup: ' + error.message });
    }
  }

  async getSyncHealth(req, res) {
    try {
      const payload = await settingsDashboardService.getSyncHealth();
      res.json(payload);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  async getCompanyHealthAudit(req, res) {
    try {
      const payload = await settingsDashboardService.getCompanyHealthAudit();
      res.json(payload);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  getActivationKeys(req, res) {
    try {
      res.json(settingsDashboardService.getActivationKeys());
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }

  generateActivationKey(req, res) {
    try {
      res.json(settingsDashboardService.generateActivationKey(req.body));
    } catch (error) {
      const status = error.message.includes('required') ? 400 : 500;
      res.status(status).json({ error: error.message });
    }
  }

  async buildExe(req, res) {
    try {
      const payload = await settingsDashboardService.buildExe(req.headers.host);
      res.json(payload);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new SettingsDashboardController();

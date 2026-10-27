const itemDashboardService = require('../services/itemDashboardService');

class ItemDashboardController {

  async getExpiryManagement(req, res) {
    try {
      const payload = await itemDashboardService.getExpiryManagement(req.resolved);
      res.json(payload);
    } catch (error) {
      console.error('Error fetching expiry data:', error);
      res.status(500).json({ error: 'Failed to fetch batch data' });
    }
  }

  async getItemAnalytics(req, res) {
    try {
      const payload = await itemDashboardService.getItemAnalytics(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      console.error('Error fetching item analytics:', error);
      if (error.message === 'Item code is required') return res.status(400).json({ error: error.message });
      if (error.message === 'Item not found') return res.status(404).json({ error: error.message });
      res.status(500).json({ error: error.message });
    }
  }

  async getItems(req, res) {
    try {
      const payload = await itemDashboardService.getItems(req.resolved);
      res.json(payload);
    } catch (error) {
      console.error("Error fetching items:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async updateSmartMessage(req, res) {
    try {
      const payload = await itemDashboardService.updateSmartMessage(req.params.id, req.body);
      res.json(payload);
    } catch (error) {
      console.error("Error updating item smart message:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async updateOpeningStock(req, res) {
    try {
      const payload = await itemDashboardService.updateOpeningStock(req.params.id, req.body);
      res.json(payload);
    } catch (error) {
      console.error("Error updating item opening stock:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async exportSmartMessages(req, res) {
    try {
      const buffer = await itemDashboardService.exportSmartMessages();
      res.setHeader('Content-Disposition', 'attachment; filename="smart_messaging_items.xlsx"');
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.send(buffer);
    } catch (error) {
      console.error("Error exporting smart messages:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async importSmartMessages(req, res) {
    try {
      const payload = await itemDashboardService.importSmartMessages(req.file);
      res.json(payload);
    } catch (error) {
      console.error("Error importing smart messages:", error);
      res.status(500).json({ error: error.message || 'Failed to parse Excel file' });
    }
  }

  async testSmartMessage(req, res) {
    try {
      const payload = await itemDashboardService.testSmartMessage(req.params.id, req.body || req.parsedBody || {});
      res.json(payload);
    } catch (error) {
      console.error("Error testing smart message:", error);
      if (error.message === 'testPhoneNumber is required') return res.status(400).json({ error: error.message });
      if (error.message === 'Item not found or no smart message configured') return res.status(404).json({ error: error.message });
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new ItemDashboardController();

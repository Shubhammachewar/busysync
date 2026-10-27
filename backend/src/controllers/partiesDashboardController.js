const partiesDashboardService = require('../services/partiesDashboardService');

class PartiesDashboardController {
  async getCustomers(req, res) {
    try {
      const payload = await partiesDashboardService.getCustomers(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      console.error("[Parties Dashboard Controller - Customers] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }


  async getPartyAnalytics(req, res) {
    try {
      const payload = await partiesDashboardService.getPartyAnalytics(req.query);
      res.json(payload);
    } catch (error) {
      console.error("Error fetching party analytics:", error);
      if (error.message === 'accountCode is required') return res.status(400).json({ error: error.message });
      if (error.message === 'Account not found') return res.status(404).json({ error: error.message });
      res.status(500).json({ error: error.message });
    }
  }

  async getAccounts(req, res) {
    try {
      const payload = await partiesDashboardService.getAccounts(req.resolved);
      res.json(payload);
    } catch (error) {
      console.error("Error fetching accounts:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async getSuppliers(req, res) {
    try {
      const payload = await partiesDashboardService.getSuppliers(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      console.error("[Parties Dashboard Controller - Suppliers] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new PartiesDashboardController();

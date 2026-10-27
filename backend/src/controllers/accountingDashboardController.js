const accountingDashboardService = require('../services/accountingDashboardService');

class AccountingDashboardController {

  async getNetSalesSummary(req, res) {
    try {
      const payload = await accountingDashboardService.getNetSalesSummary(req.query);
      res.json(payload);
    } catch (error) {
      console.error('Error in /net-sales-summary:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async getOutstanding(req, res) {
    try {
      const payload = await accountingDashboardService.getOutstanding(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      console.error('Error in /outstanding:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async getBillPayables(req, res) {
    try {
      const payload = await accountingDashboardService.getBillPayables(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      console.error('Error in /outstanding/bill-payables:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async getBillReceivables(req, res) {
    try {
      const payload = await accountingDashboardService.getBillReceivables(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      console.error('Error in /outstanding/bill-receivables:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async getBalanceSheet(req, res) {
    try {
      const payload = await accountingDashboardService.getBalanceSheet(req);
      res.json(payload);
    } catch (error) {
      console.error('Error calculating balance sheet:', error);
      res.status(500).json({ error: error.message });
    }
  }


  async sendReminder(req, res) {
    try {
      const payload = await accountingDashboardService.sendReminder(req.body, req.resolved, req.query);
      res.json(payload);
    } catch (error) {
      console.error('Error sending payment reminder:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async getPnl(req, res) {
    try {
      const payload = await accountingDashboardService.getPnl(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      console.error("[Accounting Dashboard Controller - PNL] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async getCashFlow(req, res) {
    try {
      const payload = await accountingDashboardService.getCashFlow(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      console.error("[Accounting Dashboard Controller - Cash Flow] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new AccountingDashboardController();

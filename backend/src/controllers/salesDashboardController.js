const salesDashboardService = require('../services/salesDashboardService');
const { parseDateRangeFilter } = require('../utils/dashboardHelper');
const { resolveCompanyAndFy } = require('../utils/companyHelper');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();

class SalesDashboardController {
  async getSalesDashboard(req, res) {
    try {
      let resolved = req.resolved;
      if (!resolved) {
        resolved = await resolveCompanyAndFy(prisma, req.query).catch(() => null);
      }
      const companyId = req.query.companyId || resolved?.companyId;
      
      // We must pass the parsed filter to the service
      let filter = {};
      try {
        filter = parseDateRangeFilter(req.query, resolved);
      } catch  {
        console.warn('parseDateRangeFilter failed or missing, using empty filter');
      }

      const selectedMode = (req.query.mode || 'ALL').toUpperCase();

      const payload = await salesDashboardService.getSalesDashboard(companyId, filter, selectedMode);
      res.json(payload);
    } catch (error) {
      console.error("[Sales Dashboard Controller] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async getManufacturerSales(req, res) {
    try {
      const payload = await salesDashboardService.getManufacturerSales(req);
      res.json(payload);
    } catch (error) {
      console.error("[Sales Dashboard Controller] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async shareManufacturerSales(req, res) {
    try {
      const payload = await salesDashboardService.shareManufacturerSales(req.body);
      res.json(payload);
    } catch (error) {
      console.error('Error sharing manufacturer sales report:', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

}

module.exports = new SalesDashboardController();

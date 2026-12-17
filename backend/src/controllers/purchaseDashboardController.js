const purchaseDashboardService = require('../services/purchaseDashboardService');
const { parseDateRangeFilter } = require('../utils/dashboardHelper');
const { resolveCompanyAndFy } = require('../utils/companyHelper');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();

class PurchaseDashboardController {
  async getPurchaseDashboard(req, res) {
    try {
      let resolved = req.resolved;
      if (!resolved) {
        resolved = await resolveCompanyAndFy(prisma, req.query).catch(() => null);
      }

      let filter = {};
      try {
        filter = parseDateRangeFilter(req.query, resolved);
      } catch  {
        console.warn('parseDateRangeFilter failed, using empty filter');
      }

      const selectedMode = (req.query.mode || 'ALL').toUpperCase();

      const payload = await purchaseDashboardService.getPurchaseDashboard(filter, selectedMode);
      res.json(payload);
    } catch (error) {
      console.error("[Purchase Dashboard Controller] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new PurchaseDashboardController();

const inventoryDashboardService = require('../services/inventoryDashboardService');
const { resolveCompanyAndFy } = require('../utils/companyHelper');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();

class InventoryDashboardController {
  async getInventoryDashboard(req, res) {
    try {
      let resolved = req.resolved;
      if (!resolved) {
        resolved = await resolveCompanyAndFy(prisma, req.query).catch(() => null);
      }
      const companyId = req.query.companyId || resolved?.companyId;
      const rawFyId = req.query.financialYearId || req.query.fyId;
      const financialYearId = (rawFyId && rawFyId !== 'all' && rawFyId !== 'ALL') ? rawFyId : resolved?.financialYearId;

      const payload = await inventoryDashboardService.getInventoryDashboard(companyId, financialYearId, req.query);
      res.json(payload);
    } catch (error) {
      console.error("[Inventory Dashboard Controller] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async getStockAging(req, res) {
    try {
      const resolved = req.resolved || {};
      const companyId = req.query.companyId || resolved.companyId;
      const rawFyId = req.query.financialYearId || req.query.fyId;
      const financialYearId = (rawFyId && rawFyId !== 'all' && rawFyId !== 'ALL') ? rawFyId : resolved.financialYearId;
      
      const filters = {
        asOfDate: req.query.asOfDate,
        parentGrp: req.query.parentGrp,
        manufacturer: req.query.manufacturer,
        movementStatus: req.query.movementStatus,
        search: req.query.search
      };

      const payload = await inventoryDashboardService.getStockAging(companyId, financialYearId, filters);
      res.json(payload);
    } catch (error) {
      console.error("[Stock Aging Controller] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async getInventoryPlanner(req, res) {
    try {
      const { companyId, targetMonth, targetYear, bufferPercent } = req.query; 
      const payload = await inventoryDashboardService.getInventoryPlanner(companyId, targetMonth, targetYear, bufferPercent);
      res.json(payload);
    } catch (error) {
      console.error("[Inventory Planner Controller] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }


  async getStockMovement(req, res) {
    try {
      const payload = await inventoryDashboardService.getStockMovement(req.query);
      res.json(payload);
    } catch (error) {
      console.error("[Stock Movement Controller] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }

}

module.exports = new InventoryDashboardController();

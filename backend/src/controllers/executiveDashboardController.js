const executiveDashboardService = require('../services/executiveDashboardService');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const { sanitizeId } = require('../middleware/sanitizeInput');

function getRawFyWhere(req) {
  const resolved = req.resolved || {};
  const fyId = (req.query && (req.query.financialYearId || req.query.fyId)) || resolved.financialYearId;
  
  if (fyId && fyId !== 'all' && fyId !== 'ALL') {
    const cleanFyId = sanitizeId(fyId);
    return cleanFyId ? `v.financialYearId = '${cleanFyId}'` : '1=1';
  }
  
  if (resolved.companyFyIds && Array.isArray(resolved.companyFyIds) && resolved.companyFyIds.length > 0) {
    const listStr = resolved.companyFyIds
      .map(id => sanitizeId(id))
      .filter(Boolean)
      .map(id => `'${id}'`)
      .join(',');
    return listStr ? `v.financialYearId IN (${listStr})` : '1=1';
  }
  
  return '1=1';
}

class ExecutiveDashboardController {
  async getExecutiveDashboard(req, res) {
    try {
      const fyId = (req.query && (req.query.financialYearId || req.query.fyId)) || (req.resolved ? req.resolved.financialYearId : null);
      const compId = req.resolved?.companyId || req.query.companyId || 'all';
      const rawFyWhere = getRawFyWhere(req);

      let cumulativeFyIds = [];
      if (fyId && fyId !== 'all') {
        const allFys = await prisma.financialYear.findMany({ orderBy: { folderName: 'asc' } });
        const targetIdx = allFys.findIndex(f => f.id === fyId);
        if (targetIdx !== -1) {
          cumulativeFyIds = allFys.slice(0, targetIdx + 1).map(f => f.id);
        } else {
          cumulativeFyIds = [fyId];
        }
      }

      const payload = await executiveDashboardService.getExecutiveDashboard(fyId, compId, rawFyWhere, cumulativeFyIds);
      res.json(payload);
    } catch (error) {
      console.error('[Executive Dashboard Controller] Error:', error.message);
      res.status(500).json({ error: error.message });
    }
  }

  async getExecutiveHealth(req, res) {
    try {
      const fyId = (req.query && (req.query.financialYearId || req.query.fyId)) || (req.resolved ? req.resolved.financialYearId : null);
      const compId = req.resolved?.companyId || req.query.companyId || null;
      const rawFyWhere = getRawFyWhere(req);

      let cumulativeFyIds = [];
      if (fyId && fyId !== 'all' && fyId !== 'ALL') {
        const allFys = await prisma.financialYear.findMany({ orderBy: { startDate: 'asc' } });
        const targetFy = allFys.find(f => f.id === fyId);
        if (targetFy) {
          cumulativeFyIds = allFys.filter(f => (!compId || f.companyId === compId) && new Date(f.startDate) <= new Date(targetFy.startDate)).map(f => f.id);
        } else {
          cumulativeFyIds = [fyId];
        }
      }

      const payload = await executiveDashboardService.getExecutiveHealth(fyId, compId, rawFyWhere, cumulativeFyIds);
      res.json(payload);
    } catch (error) {
      console.error('[Executive Health Controller] Error:', error.message, error.stack);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new ExecutiveDashboardController();

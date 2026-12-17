const executiveDashboardService = require('../services/executiveDashboardService');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();

const { sanitizeId } = require('../middleware/sanitizeInput');

function getRawFyWhere(req) {
  const resolved = req.resolved || {};
  const targetCompanyId = req.headers?.['x-company-id'] || req.query?.companyId || resolved.companyId;
  const fyId = (req.query && (req.query.financialYearId || req.query.fyId)) || resolved.financialYearId;

  if (fyId && fyId !== 'all' && fyId !== 'ALL' && (!resolved.companyFyIds || resolved.companyFyIds.length === 0 || resolved.companyFyIds.includes(fyId))) {
    const cleanFyId = sanitizeId(fyId);
    return cleanFyId ? `v.financialYearId = '${cleanFyId}'` : '1=0';
  }

  if (resolved.companyFyIds && Array.isArray(resolved.companyFyIds) && resolved.companyFyIds.length > 0) {
    const listStr = resolved.companyFyIds
      .map(id => sanitizeId(id))
      .filter(Boolean)
      .map(id => `'${id}'`)
      .join(',');
    return listStr ? `v.financialYearId IN (${listStr})` : '1=0';
  }

  if (targetCompanyId && targetCompanyId !== 'all' && targetCompanyId !== 'ALL') {
    const cleanCompanyId = sanitizeId(targetCompanyId);
    return cleanCompanyId ? `v.financialYearId IN (SELECT id FROM FinancialYear WHERE companyId = '${cleanCompanyId}')` : '1=0';
  }

  return '1=0';
}

class ExecutiveDashboardController {
  async getExecutiveDashboard(req, res) {
    try {
      const targetCompanyId = req.headers?.['x-company-id'] || req.query?.companyId || req.resolved?.companyId || null;
      if (targetCompanyId && targetCompanyId !== req.resolved?.companyId) {
        const { resolveCompanyAndFy } = require('../utils/companyHelper');
        req.resolved = await resolveCompanyAndFy(prisma, req.query, req);
      }
      const fyId = (req.query && (req.query.financialYearId || req.query.fyId)) || (req.resolved ? req.resolved.financialYearId : null);
      const compId = req.resolved?.companyId || targetCompanyId || 'all';
      const rawFyWhere = getRawFyWhere(req);

      let cumulativeFyIds = [];
      if (fyId && fyId !== 'all' && fyId !== 'ALL') {
        const whereClause = (compId && compId !== 'all') ? { companyId: compId } : {};
        const allFys = await prisma.financialYear.findMany({ where: whereClause, orderBy: { folderName: 'asc' } });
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
      const targetCompanyId = req.headers?.['x-company-id'] || req.query?.companyId || req.resolved?.companyId || null;
      if (targetCompanyId && targetCompanyId !== req.resolved?.companyId) {
        const { resolveCompanyAndFy } = require('../utils/companyHelper');
        req.resolved = await resolveCompanyAndFy(prisma, req.query, req);
      }
      const fyId = (req.query && (req.query.financialYearId || req.query.fyId)) || (req.resolved ? req.resolved.financialYearId : null);
      const compId = req.resolved?.companyId || targetCompanyId || null;
      const rawFyWhere = getRawFyWhere(req);

      let cumulativeFyIds = [];
      if (fyId && fyId !== 'all' && fyId !== 'ALL') {
        const whereClause = (compId && compId !== 'all') ? { companyId: compId } : {};
        const allFys = await prisma.financialYear.findMany({ where: whereClause, orderBy: { folderName: 'asc' } });
        const targetIdx = allFys.findIndex(f => f.id === fyId);
        if (targetIdx !== -1) {
          cumulativeFyIds = allFys.slice(0, targetIdx + 1).map(f => f.id);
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

const cfoService = require('../services/cfoDashboardService');

const getOverview = async (req, res, next) => {
  try {
    const { companyId, financialYears } = req.resolved || {};
    const allowedFyIds = financialYears ? financialYears.map(fy => fy.id) : null;
    
    const overview = await cfoService.getCfoMetrics(companyId, allowedFyIds);
    res.json(overview);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getOverview
};

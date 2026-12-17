const crmService = require('../services/crmService');

const getCustomerStats = async (req, res, next) => {
  try {
    const companyId = req.query.companyId || req.headers['x-company-id'] || req.resolved?.companyId || null;
    const stats = await crmService.getStats(companyId);
    res.json(stats);
  } catch (error) {
    next(error); // Passes to global errorHandler
  }
};

const getAccountSegmentation = async (req, res, next) => {
  try {
    const companyId = req.query.companyId || req.headers['x-company-id'] || req.resolved?.companyId || null;
    let allowedFyIds = null;
    if (req.query.financialYearId && req.query.financialYearId !== 'all') {
      allowedFyIds = [req.query.financialYearId];
    }
    const segments = await crmService.getSegmentation(companyId, allowedFyIds);
    res.json(segments);
  } catch (error) {
    next(error);
  }
};


const getContactManager = async (req, res) => {
  try {
    const companyId = req.query.companyId || req.headers['x-company-id'] || req.resolved?.companyId || null;
    const data = await crmService.getContactManager(companyId);
    res.json(data);
  } catch (error) {
    console.error("Error fetching contact manager data:", error);
    res.status(500).json({ error: error.message });
  }
};

const exportContactManager = async (req, res) => {
  try {
    const companyId = req.query.companyId || req.headers['x-company-id'] || req.resolved?.companyId || null;
    const buffer = await crmService.exportContactManager(companyId);
    res.setHeader('Content-Disposition', 'attachment; filename="contact_manager.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (error) {
    console.error("Error exporting contact manager data:", error);
    res.status(500).json({ error: error.message });
  }
};

const exportGoogleContactsCsv = async (req, res) => {
  try {
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    const googleContactsService = require('../services/googleContactsService');
    const csvData = await googleContactsService.exportGoogleContactsCsv(prisma, req.query);
    const dateStr = new Date().toISOString().split('T')[0];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="google_contacts_directory_${dateStr}.csv"`);
    res.send(csvData);
  } catch (error) {
    console.error("Error exporting Google Contacts CSV:", error);
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  getContactManager,
  exportContactManager,
  exportGoogleContactsCsv,
  getCustomerStats,
  getAccountSegmentation
};

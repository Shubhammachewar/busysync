'use strict';

const profitabilityService = require('../services/profitabilityService');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class ProfitabilityController {

  async getSummary(req, res) {
    try {
      const summary = await profitabilityService.getProfitabilitySummary(req.query);
      res.json({ success: true, data: summary });
    } catch (err) {
      console.error('[ProfitabilityController - Summary] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async getProducts(req, res) {
    try {
      const result = await profitabilityService.getProductProfitability(req.query);
      res.json({ success: true, ...result });
    } catch (err) {
      console.error('[ProfitabilityController - Products] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async getCategories(req, res) {
    try {
      const result = await profitabilityService.getCategoryProfitability(req.query);
      res.json({ success: true, ...result });
    } catch (err) {
      console.error('[ProfitabilityController - Categories] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async getCustomers(req, res) {
    try {
      const result = await profitabilityService.getCustomerProfitability(req.query);
      res.json({ success: true, ...result });
    } catch (err) {
      console.error('[ProfitabilityController - Customers] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async getDeadStock(req, res) {
    try {
      const result = await profitabilityService.getDeadStockCapitalBleed(req.query);
      res.json({ success: true, data: result });
    } catch (err) {
      console.error('[ProfitabilityController - DeadStock] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async exportExcel(req, res) {
    try {
      const buffer = await profitabilityService.generateProfitabilityExcel(req.query);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=Profitability_Report_${Date.now()}.xlsx`);
      res.send(buffer);
    } catch (err) {
      console.error('[ProfitabilityController - ExportExcel] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async shareWhatsAppDigest(req, res) {
    try {
      const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
      const shopName = syncSetting?.shopName || 'BusySync Merchant';
      const digestText = await profitabilityService.formatWhatsAppDigest(shopName, req.query);

      const targetPhone = req.body?.phoneNumber || syncSetting?.ownerPhone || syncSetting?.shopPhone;
      if (!targetPhone) {
        return res.json({ success: true, previewOnly: true, preview: digestText, message: 'No phone number configured. Displaying preview.' });
      }

      try {
        const whatsappService = require('../services/whatsappService');
        await whatsappService.sendMessage(targetPhone, digestText, 'PROFITABILITY_DIGEST');
        return res.json({ success: true, message: `Profitability digest sent to ${targetPhone}`, preview: digestText });
      } catch (waErr) {
        return res.json({ success: true, sent: false, preview: digestText, message: `WhatsApp notice: ${waErr.message}. Displaying digest text.` });
      }
    } catch (err) {
      console.error('[ProfitabilityController - WhatsAppDigest] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }
}

const profitabilityController = new ProfitabilityController();
module.exports = profitabilityController;

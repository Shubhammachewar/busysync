'use strict';

const vyapaarCreditService = require('../services/vyapaarCreditService');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

class VyapaarCreditController {
  async getSummary(req, res) {
    try {
      const summary = await vyapaarCreditService.getPortfolioSummary(req.query);
      res.json({ success: true, data: summary });
    } catch (err) {
      console.error('[VyapaarCreditController - Summary] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async getCustomers(req, res) {
    try {
      const result = await vyapaarCreditService.getCustomersList(req.query);
      res.json({ success: true, ...result });
    } catch (err) {
      console.error('[VyapaarCreditController - Customers] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async getCustomerProfile(req, res) {
    try {
      const { accountCode } = req.params;
      const profile = await vyapaarCreditService.getCustomerCreditProfile(accountCode, req.query.companyId);
      res.json({ success: true, data: profile });
    } catch (err) {
      console.error('[VyapaarCreditController - Profile] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async checkPartyStatus(req, res) {
    try {
      const { accountCode } = req.params;
      const { newBillAmount = 0 } = req.query;
      const status = await vyapaarCreditService.checkPartyCreditStatus(accountCode, newBillAmount, req.query.companyId);
      res.json({ success: true, data: status });
    } catch (err) {
      console.error('[VyapaarCreditController - CheckStatus] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async updateOverride(req, res) {
    try {
      const result = await vyapaarCreditService.updateCreditOverride(req.body);
      res.json(result);
    } catch (err) {
      console.error('[VyapaarCreditController - UpdateOverride] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async sendWhatsAppAdvisory(req, res) {
    try {
      const { accountCode } = req.body;
      if (!accountCode) return res.status(400).json({ success: false, error: 'Account code is required' });

      const profile = await vyapaarCreditService.getCustomerCreditProfile(accountCode, req.query.companyId);
      const syncSetting = await prisma.syncSettings.findFirst({ where: { id: 'default' } });
      const shopName = syncSetting?.shopName || 'BusySync Merchant';
      const upiId = syncSetting?.upiId || '';

      const messageText = await vyapaarCreditService.formatWhatsAppAdvisory(profile, shopName, upiId);

      const targetPhone = req.body.phoneNumber || profile.mobileNo;
      if (!targetPhone) {
        return res.json({
          success: true,
          sent: false,
          previewOnly: true,
          preview: messageText,
          message: 'No mobile number found. Displaying WhatsApp message preview.'
        });
      }

      try {
        const whatsappService = require('../services/whatsappService');
        await whatsappService.sendMessage(targetPhone, messageText, 'CREDIT_ADVISORY');
        return res.json({ success: true, sent: true, message: `Credit statement dispatched to ${targetPhone}`, preview: messageText });
      } catch (waErr) {
        return res.json({ success: true, sent: false, preview: messageText, message: `WhatsApp engine: ${waErr.message}. Displaying advisory text.` });
      }
    } catch (err) {
      console.error('[VyapaarCreditController - WhatsAppAdvisory] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }

  async exportExcel(req, res) {
    try {
      const buffer = await vyapaarCreditService.generateCreditExcelReport(req.query);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=Vyapaar_Credit_Audit_${Date.now()}.xlsx`);
      res.send(buffer);
    } catch (err) {
      console.error('[VyapaarCreditController - ExportExcel] Error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  }
}

const vyapaarCreditController = new VyapaarCreditController();
module.exports = vyapaarCreditController;


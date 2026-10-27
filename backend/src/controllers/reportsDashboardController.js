const reportsDashboardService = require('../services/reportsDashboardService');
const pdfService = require('../services/pdfService');
const whatsappService = require('../services/whatsappService');
const fs = require('fs');

class ReportsDashboardController {
  async getGovernmentReport(req, res) {
    try {
      const payload = await reportsDashboardService.getGovernmentReport(req.query);
      res.json(payload);
    } catch (error) {
      console.error("[Reports Dashboard Controller] Error:", error);
      res.status(500).json({ error: error.message });
    }
  }

  async generateGovernmentReportPdf(req, res) {
    try {
      const { rows, totals, filters } = req.body;
      const { pdfBuffer } = await pdfService.generateGovernmentReportPdf(rows, totals, filters);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename=Government_Statutory_Report_${Date.now()}.pdf`);
      res.send(pdfBuffer);
    } catch (error) {
      console.error('Error generating Govt Report PDF:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async shareGovernmentReportWhatsApp(req, res) {
    try {
      const { phone, rows, totals, filters } = req.body;
      if (!phone) {
        return res.status(400).json({ error: 'Recipient phone number is required' });
      }

      const { pdfBuffer } = await pdfService.generateGovernmentReportPdf(rows, totals, filters);
      
      const tmpPath = require('path').join(__dirname, '..', '..', 'tmp_govt_report_share_' + Date.now() + '.pdf');
      require('fs').writeFileSync(tmpPath, pdfBuffer);

      const categoryName = (filters?.category || 'ALL').toUpperCase();
      const caption = `📊 *MONTHLY STOCK REGISTER REPORT*\\n` +
        `🏷️ *Category:* ${categoryName}\\n` +
        `📅 *Period:* ${filters?.startDate || '01-04-2025'} to ${filters?.endDate || new Date().toLocaleDateString('en-IN')}\\n` +
        `📦 *Total Items:* ${rows?.length || 0}\\n\\n` +
        `Please find attached official government statutory stock register PDF.`;

      await whatsappService.sendMediaMessage(phone, tmpPath, caption, 'GOVT_REPORT');

      try { require('fs').unlinkSync(tmpPath); } catch  {}

      res.json({ success: true, message: `Report successfully sent to +91 ${phone} via WhatsApp!` });
    } catch (error) {
      console.error('Error sharing report via WhatsApp:', error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new ReportsDashboardController();

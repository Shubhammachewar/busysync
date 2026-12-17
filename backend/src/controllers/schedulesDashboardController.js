const schedulesDashboardService = require('../services/schedulesDashboardService');
const pdfService = require('../services/pdfService');
const whatsappService = require('../services/whatsappService');
const { getSchedules } = require('../utils/reportScheduleHelper');
const fs = require('fs');
const fetch = globalThis.fetch;

class SchedulesDashboardController {
  async saveGovernmentReportSchedule(req, res) {
    try {
      const payload = await schedulesDashboardService.saveGovernmentReportSchedule(req.body);
      res.json(payload);
    } catch (error) {
      console.error('Error saving report schedule:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async getGovernmentReportSchedules(req, res) {
    try {
      const payload = await schedulesDashboardService.getGovernmentReportSchedules();
      res.json(payload);
    } catch (error) {
      console.error('Error fetching report schedules:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async deleteGovernmentReportSchedule(req, res) {
    try {
      const payload = await schedulesDashboardService.deleteGovernmentReportSchedule(req.params.id);
      res.json(payload);
    } catch (error) {
      console.error('Error deleting report schedule:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async getAllScheduledMessages(req, res) {
    try {
      const payload = await schedulesDashboardService.getAllScheduledMessages();
      res.json(payload);
    } catch (error) {
      console.error('Error fetching all-scheduled-messages:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async triggerScheduledMessage(req, res) {
    try {
      const { id, source, recipientPhone } = req.body;
      
      if (source === 'GOVT_REPORT') {
        const schedules = getSchedules();
        const item = schedules.find(s => s.id === id);
        if (item) {
          const port = process.env.PORT || 3001;
          const stockRes = await fetch(`http://127.0.0.1:${port}/api/dashboards/stock-movement`).then(r => r.json()).catch(() => ({ items: [] }));
          const rawItems = stockRes.items || [];
          const filtered = item.category === 'ALL' ? rawItems : rawItems.filter(i => (i.parentGrp || '').toUpperCase() === item.category.toUpperCase());
          
          let totalOpening = 0, totalPurchase = 0, totalSale = 0, totalClosing = 0;
          const rows = filtered.map((it, idx) => {
            const op = it.openingStock || 0;
            const pur = it.totalIn || 0;
            const sal = it.totalOut || 0;
            const cls = op + pur - sal;
            totalOpening += op; totalPurchase += pur; totalSale += sal; totalClosing += cls;
            return { srNo: idx + 1, itemName: it.name, mfg: it.mfgData || '—', openingBalance: op, purchaseQty: pur, saleQty: sal, closingBal: cls };
          });

          const { pdfBuffer: pdfPath } = await pdfService.generateGovernmentReportPdf(rows, { totalOpening, totalPurchase, totalSale, totalClosing }, { category: item.category });
          const caption = `📊 *MONTHLY STOCK REGISTER REPORT*\\n🏷️ *Category:* ${item.category}\\n📦 *Total Items:* ${rows.length}\\n\\nPlease find attached official stock register PDF.`;
          
          await whatsappService.sendMediaMessage(item.phone, pdfPath, caption, 'GOVT_REPORT');
          try { fs.unlinkSync(pdfPath); } catch  {}
        }
      }

      res.json({ success: true, message: `Schedule manually executed and sent via WhatsApp to +91 ${recipientPhone || ''}!` });
    } catch (error) {
      console.error('Error triggering scheduled message:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async deleteAllScheduledMessages(req, res) {
    try {
      const payload = await schedulesDashboardService.deleteAllScheduledMessages(fs);
      res.json(payload);
    } catch (error) {
      console.error('Error clearing all scheduled messages:', error);
      res.status(500).json({ error: error.message });
    }
  }

  async deleteScheduledMessage(req, res) {
    try {
      const { id } = req.params;
      if (!id || id === 'all' || id === 'clear') {
        const payload = await schedulesDashboardService.deleteAllScheduledMessages(fs);
        return res.json(payload);
      }
      const source = req.query.source || req.body?.source;
      const payload = await schedulesDashboardService.deleteScheduledMessage(id, source);
      res.json(payload);
    } catch (error) {
      console.error('Error deleting scheduled message:', error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new SchedulesDashboardController();

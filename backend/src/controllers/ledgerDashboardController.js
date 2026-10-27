const ledgerDashboardService = require('../services/ledgerDashboardService');

class LedgerDashboardController {

  async getPartyLedgerPdf(req, res) {
    try {
      const payload = await ledgerDashboardService.getPartyLedgerPdf(req.query, req.resolved);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="Party_Ledger_${(payload.partyName || 'Ledger').replace(/[^a-z0-9]/gi, '_')}.pdf"`);
      res.send(payload.pdfBuffer);
    } catch (error) {
      console.error('Error generating party ledger PDF:', error);
      if (error.message === 'accountCode or partyName parameter required') return res.status(400).send(error.message);
      res.status(500).send('Failed to generate PDF statement: ' + error.message);
    }
  }

  async sharePartyLedger(req, res) {
    try {
      const payload = await ledgerDashboardService.sharePartyLedger(req.body);
      res.json(payload);
    } catch (error) {
      console.error('Error sharing party ledger:', error);
      const status = error.message.includes('required') ? 400 : 500;
      res.status(status).json({ success: false, error: error.message });
    }
  }

  async getItemLedgerPdf(req, res) {
    try {
      const payload = await ledgerDashboardService.getItemLedgerPdf(req.query, req.resolved);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="Item_Ledger_${(payload.itemName || 'Ledger').replace(/[^a-z0-9]/gi, '_')}.pdf"`);
      res.send(payload.pdfBuffer);
    } catch (error) {
      console.error('Error generating item ledger PDF:', error);
      if (error.message === 'itemCode required') return res.status(400).send(error.message);
      if (error.message === 'Item not found') return res.status(404).send(error.message);
      res.status(500).send('Failed to generate PDF report: ' + error.message);
    }
  }

  async shareItemLedger(req, res) {
    try {
      const payload = await ledgerDashboardService.shareItemLedger(req.body);
      res.json(payload);
    } catch (error) {
      console.error('Error sharing item ledger:', error);
      const status = error.message.includes('required') ? 400 : 500;
      res.status(status).json({ success: false, error: error.message });
    }
  }

  async getItemLedger(req, res) {
    try {
      const payload = await ledgerDashboardService.getItemLedger(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      if (error.message.includes('required') || error.message.includes('itemCode')) {
        return res.status(400).json({ error: error.message });
      }
      if (error.message === 'Item not found') {
        return res.status(404).json({ error: 'Item not found' });
      }
      res.status(500).json({ error: error.message });
    }
  }

  async getPartyLedger(req, res) {
    try {
      const payload = await ledgerDashboardService.getPartyLedger(req.query, req.resolved);
      res.json(payload);
    } catch (error) {
      console.error('Error in /party-ledger:', error);
      if (error.message.includes('required') || error.message.includes('accountCode')) {
        return res.status(400).json({ error: error.message });
      }
      if (error.message === 'Account not found') {
        return res.status(404).json({ error: 'Account not found' });
      }
      res.status(500).json({ error: error.message });
    }
  }

  async updatePartyInfo(req, res) {
    try {
      const payload = await ledgerDashboardService.updatePartyInfo(req.body);
      res.json(payload);
    } catch (error) {
      console.error('Error updating party info:', error);
      const status = error.message.includes('required') || error.message.includes('accountCode') ? 400 : (error.message.includes('not found') ? 404 : 500);
      res.status(status).json({ success: false, error: error.message });
    }
  }
}

module.exports = new LedgerDashboardController();

const voucherDashboardService = require('../services/voucherDashboardService');
const fs = require('fs');

class VoucherDashboardController {
  async shareVoucherWhatsApp(req, res) {
    try {
      const payload = await voucherDashboardService.shareVoucherWhatsApp(req.body);
      res.json(payload);
    } catch (error) {
      console.error('[Voucher WhatsApp Share Error]', error);
      res.status(500).json({ success: false, error: error.message });
    }
  }

  async getVoucherPdf(req, res) {
    try {
      const options = { ...(req.query || {}), ...(req.body || {}) };
      const result = await voucherDashboardService.getVoucherPdfPath(req.params.id, options);
      const fileName = `Voucher_${req.params.id}.pdf`;

      // Strong no-cache headers to guarantee freshly rendered PDF on every update
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      // 1. Direct Buffer delivery (fastest, zero disk latency)
      if (result && result.pdfBuffer && Buffer.isBuffer(result.pdfBuffer)) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
        return res.send(result.pdfBuffer);
      }
      if (Buffer.isBuffer(result)) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
        return res.send(result);
      }

      // 2. File Stream delivery
      const filePath = typeof result === 'string' ? result : (result && result.pdfPath);
      if (filePath && fs.existsSync(filePath)) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
        const fileStream = fs.createReadStream(filePath);
        return fileStream.pipe(res);
      }

      throw new Error('PDF document could not be generated.');
    } catch (error) {
      console.error('Error generating voucher PDF:', error);
      res.setHeader('Content-Type', 'application/json');
      res.status(500).json({ error: error.message });
    }
  }

  async getVoucherDetails(req, res) {
    try {
      const payload = await voucherDashboardService.getVoucherDetails(req.params.id);
      res.json(payload);
    } catch (error) {
      if (error.message === 'Voucher not found') {
        return res.status(404).json({ error: 'Voucher not found' });
      }
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new VoucherDashboardController();

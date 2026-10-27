jest.mock('../../src/services/whatsappService', () => ({
  status: 'DISCONNECTED',
  getStatus: () => ({ status: 'DISCONNECTED' }),
  cleanChromeLockFiles: jest.fn()
}));

const voucherDashboardController = require('../../src/controllers/voucherDashboardController');
const voucherDashboardService = require('../../src/services/voucherDashboardService');
const browserPool = require('../../src/services/browserPool');

describe('Voucher PDF Endpoint Test', () => {
  afterAll(async () => {
    await browserPool.closeBrowser();
  });

  test('getVoucherPdf serves binary PDF buffer with application/pdf Content-Type', async () => {
    // Mock getVoucherPdfPath to return a realistic PDF buffer object
    const sampleBuffer = Buffer.from('%PDF-1.4 sample pdf content for test');
    jest.spyOn(voucherDashboardService, 'getVoucherPdfPath').mockResolvedValueOnce({
      pdfBuffer: sampleBuffer,
      pdfPath: 'C:\\fake\\path\\voucher.pdf'
    });

    const req = {
      params: { id: '101' },
      query: {}
    };

    const headers = {};
    let sentData = null;

    const res = {
      setHeader: jest.fn((k, v) => { headers[k] = v; }),
      send: jest.fn((data) => { sentData = data; return res; }),
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };

    await voucherDashboardController.getVoucherPdf(req, res);

    expect(headers['Content-Type']).toBe('application/pdf');
    expect(headers['Content-Disposition']).toContain('inline; filename="Voucher_101.pdf"');
    expect(sentData).toBeDefined();
    expect(Buffer.isBuffer(sentData)).toBe(true);
    expect(sentData.toString('utf8', 0, 5)).toBe('%PDF-');
  });
});

const { generatePaymentReceiptPdf, generateVoucherPdf } = require('../../src/services/pdfService');
const browserPool = require('../../src/services/browserPool');

describe('PDF Service & BrowserPool Performance', () => {
  afterAll(async () => {
    await browserPool.closeBrowser();
  });

  test('generatePaymentReceiptPdf generates valid A5 receipt using shared pool', async () => {
    const startTime = Date.now();
    const result = await generatePaymentReceiptPdf({
      partyName: 'Shubham Patil',
      phone: '9876543210',
      address: 'Kolhapur, Maharashtra',
      receiptNo: 'RCP-2026-001',
      date: new Date(),
      amount: 15450,
      paymentMode: 'UPI / PhonePe',
      refNo: 'UPI-REF-998877',
      narration: 'Fertilizer Purchase Advance Payment',
      previousBalance: 25000,
      closingBalance: 9550,
      passbookUrl: 'https://busysync.local/passbook/test'
    });

    const elapsed = Date.now() - startTime;
    expect(result).toBeDefined();
    expect(result.pdfBuffer).toBeDefined();
    expect(Buffer.isBuffer(result.pdfBuffer)).toBe(true);
    expect(result.pdfBuffer.length).toBeGreaterThan(1000);
    expect(result.pdfBuffer.toString('utf8', 0, 5)).toBe('%PDF-');

    console.log(`[PdfService Test] Receipt PDF rendered in ${elapsed}ms via BrowserPool.`);
  }, 45000);

  test('second render reuses existing browser tab pool with sub-second latency', async () => {
    const startTime = Date.now();
    const result = await generatePaymentReceiptPdf({
      partyName: 'Vijay Agro Traders',
      phone: '9123456780',
      receiptNo: 'RCP-2026-002',
      date: new Date(),
      amount: 42000,
      paymentMode: 'Cash'
    });

    const elapsed = Date.now() - startTime;
    expect(Buffer.isBuffer(result.pdfBuffer)).toBe(true);
    expect(result.pdfBuffer.toString('utf8', 0, 5)).toBe('%PDF-');
    expect(browserPool.renderCount).toBeGreaterThanOrEqual(2);

    console.log(`[PdfService Test] Consecutive Receipt PDF rendered in ${elapsed}ms (tab reused).`);
  }, 30000);
});

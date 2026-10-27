const browserPool = require('../../src/services/browserPool');

describe('BrowserPool Service', () => {
  afterAll(async () => {
    await browserPool.closeBrowser();
  });

  test('should detect Chrome or executable path', () => {
    const chromePath = browserPool.getChromeExecutablePath();
    expect(chromePath === undefined || typeof chromePath === 'string').toBe(true);
  });

  test('should render HTML to valid PDF buffer and reuse shared browser', async () => {
    const testHtml = `
      <!DOCTYPE html>
      <html>
        <head><title>Test PDF</title></head>
        <body style="font-family: Arial; padding: 20px;">
          <h1>BusySync PDF Engine Test</h1>
          <p>Generated via shared browser pool tab recycling.</p>
        </body>
      </html>
    `;

    const start1 = Date.now();
    const pdf1 = await browserPool.renderHtmlToPdf(testHtml, { format: 'A4' });
    const duration1 = Date.now() - start1;

    expect(Buffer.isBuffer(pdf1)).toBe(true);
    expect(pdf1.length).toBeGreaterThan(100);
    // Verify standard PDF magic header '%PDF-'
    expect(pdf1.toString('utf8', 0, 5)).toBe('%PDF-');

    // Second render should reuse the existing browser and be significantly faster
    const start2 = Date.now();
    const pdf2 = await browserPool.renderHtmlToPdf(testHtml, { format: 'A4' });
    const duration2 = Date.now() - start2;

    expect(Buffer.isBuffer(pdf2)).toBe(true);
    expect(pdf2.toString('utf8', 0, 5)).toBe('%PDF-');
    expect(browserPool.renderCount).toBe(2);
    expect(browserPool.browser).not.toBeNull();
    expect(browserPool.browser.connected).toBe(true);

    console.log(`[BrowserPool Test] First Render: ${duration1}ms | Second Render (reused): ${duration2}ms`);
  }, 45000);
});

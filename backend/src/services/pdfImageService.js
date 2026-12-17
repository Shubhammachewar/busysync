const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const browserPool = require('./browserPool');
const adsenseService = require('./adsenseService');

class PdfImageService {
  constructor() {
    this.browser = null;
    this.pdfJsCode = null;
    this.pdfWorkerCode = null;
    this.loadAssets();
  }

  loadAssets() {
    try {
      const assetsDir = path.resolve(__dirname, '../assets/pdfjs');
      const pdfJsPath = path.join(assetsDir, 'pdf.min.js');
      const pdfWorkerPath = path.join(assetsDir, 'pdf.worker.min.js');

      if (fs.existsSync(pdfJsPath) && fs.existsSync(pdfWorkerPath)) {
        this.pdfJsCode = fs.readFileSync(pdfJsPath, 'utf8');
        this.pdfWorkerCode = fs.readFileSync(pdfWorkerPath, 'utf8');
        console.log('[PdfImageService] Offline PDF.js assets loaded successfully.');
      } else {
        console.warn('[PdfImageService] Offline PDF.js assets not found in', assetsDir);
      }
    } catch (err) {
      console.error('[PdfImageService] Failed to load offline PDF.js assets:', err.message);
    }
  }

  async getBrowser() {
    return await browserPool.getBrowser();
  }

  /**
   * Fast page count detection from PDF buffer or file path.
   * Checks standard PDF page tree dictionaries (/Type /Pages /Count N) and /Type /Page objects.
   * @param {string|Buffer} pdfPathOrBuffer
   * @returns {number} Number of pages detected (defaults to 1)
   */
  getPdfPageCount(pdfPathOrBuffer) {
    try {
      let buf;
      if (Buffer.isBuffer(pdfPathOrBuffer)) {
        buf = pdfPathOrBuffer;
      } else if (typeof pdfPathOrBuffer === 'string' && fs.existsSync(pdfPathOrBuffer)) {
        buf = fs.readFileSync(pdfPathOrBuffer);
      } else {
        return 1;
      }
      const str = buf.toString('latin1');
      // 1. Check for standard /Type/Pages ... /Count N
      const countMatches = [...str.matchAll(/\/Type\s*\/\s*Pages[\s\S]*?\/Count\s+(\d+)/g)];
      if (countMatches.length > 0) {
        const counts = countMatches.map(m => parseInt(m[1], 10)).filter(n => !isNaN(n));
        if (counts.length > 0) {
          return Math.max(...counts);
        }
      }
      // 2. Count distinct /Type/Page objects (not /Pages)
      const pageMatches = [...str.matchAll(/\/Type\s*\/\s*Page(?![s\w])/g)];
      if (pageMatches.length > 0) {
        return pageMatches.length;
      }
    } catch (e) {
      console.warn('[PdfImageService] Page count detection notice:', e.message);
    }
    return 1;
  }

  /**
   * Convert Busy Invoice PDF into high-resolution JPG image with custom matter overlays.
   * If PDF has more than 1 page, returns isMultiPage: true and skips conversion.
   * @param {Object} options
   * @param {string} [options.pdfPath] - Absolute path to PDF
   * @param {Buffer} [options.pdfBuffer] - Raw Buffer of PDF
   * @param {Object} [options.settings] - WhatsApp / Image Settings
   * @param {Object} [options.voucherData] - Metadata (voucherNo, partyName, totalAmount, cash, credit, upiId)
   * @returns {Promise<{ imagePath: string|null, filename?: string, sizeBytes?: number, isMultiPage?: boolean, pageCount?: number }>}
   */
  async convertBusyPdfToImage({ pdfPath, pdfBuffer, settings = {}, voucherData = {}, advanceAd = true }) {
    if (!this.pdfJsCode || !this.pdfWorkerCode) {
      this.loadAssets();
      if (!this.pdfJsCode) {
        throw new Error('PDF.js offline assets are missing.');
      }
    }

    let buffer = pdfBuffer;
    if (!buffer && pdfPath && fs.existsSync(pdfPath)) {
      buffer = fs.readFileSync(pdfPath);
    }

    if (!buffer || buffer.length === 0) {
      throw new Error('Invalid or empty PDF input provided.');
    }

    // Fast check: If PDF is known to have multiple pages, automatically skip image conversion
    const fastPageCount = this.getPdfPageCount(buffer);
    if (fastPageCount > 1) {
      console.log(`[PdfImageService] Multi-page PDF detected (${fastPageCount} pages). Skipping image conversion to preserve all pages as PDF.`);
      return {
        isMultiPage: true,
        pageCount: fastPageCount,
        imagePath: null
      };
    }

    const pdfBase64 = buffer.toString('base64');

    const docType = String(voucherData.docType || 'INVOICE').toUpperCase();

    // Prepare Dynamic Settings & Values
    const headerEnabled = settings.busyImageHeaderEnabled !== false;
    const headerTitle = (settings.busyImageHeaderTitle || settings.busyShopName || 'Tax Invoice').trim();
    const headerSubtitle = (settings.busyImageHeaderSubtitle || (settings.busyShopPhone ? `मो. ${settings.busyShopPhone}` : '')).trim();
    const logoUrl = settings.busyImageLogoUrl ? settings.busyImageLogoUrl.trim() : '';

    const footerEnabled = settings.busyImageFooterEnabled !== false;
    let footerText = (settings.busyImageFooterText || '🙏 आमच्या दुकानाला भेट दिल्याबद्दल मनापासून धन्यवाद! पुन्हा या!').trim();
    let footerNote = (settings.busyImageFooterNote || 'टीप: विकलेला माल ७ दिवसांच्या आत योग्य स्थितीत बदलून मिळेल.').trim();

    // Bifurcate Footer text for non-invoice document types unless explicitly customized
    if (!settings.overrideFooterText) {
      if (docType === 'RECEIPT') {
        footerText = 'Thank you for your payment! Your account has been credited and updated.';
        footerNote = 'Note: This payment receipt has been officially recorded and credited to your account.';
      } else if (docType === 'PAYMENT') {
        footerText = 'Thank you for your business and valued partnership!';
        footerNote = 'Note: This payment has been successfully debited and transferred to your account. Please verify.';
      } else if (docType === 'REMINDER') {
        footerText = '🙏 कृपया वरील बाकी रक्कम लवकरात लवकर जमा करून सहकार्य करावे ही विनंती.';
        footerNote = 'नोंद: काही अडचण किंवा प्रश्न असल्यास कृपया दुकानाशी त्वरित संपर्क साधावा.';
      } else if (docType === 'PURCHASE') {
        footerText = '🙏 आमच्या दुकानाला दर्जेदार माल पुरवठा केल्याबद्दल मनःपूर्वक धन्यवाद!';
        footerNote = 'नोंद: खरेदी बिल आपल्या खात्यात यशस्वीरीत्या नोंदवले (Credited) आहे.';
      } else if (docType === 'SALE_RETURN') {
        footerText = '🙏 आमच्या सेवेबद्दल काही सूचना असल्यास नक्की कळवा.';
        footerNote = 'नोंद: विक्री परत (Sale Return / Credit Note) खात्यात यशस्वीरीत्या नोंदवले आहे.';
      }
    }

    const showUpiQr = settings.busyImageShowUpiQr !== false;
    const upiId = (settings.busyUpiId || '').trim();

    // Check Paid-in-full logic
    const isPaidFull = voucherData.isPaidFull || (
      voucherData.cash > 0 &&
      voucherData.totalAmount > 0 &&
      Number(voucherData.cash) >= Number(voucherData.totalAmount) &&
      (!voucherData.credit || Number(voucherData.credit) === 0)
    );

    // Bifurcated Header Badge
    let badgeText = '✓ अधिकृत कर बिल (Tax Invoice)';
    if (docType === 'RECEIPT') {
      badgeText = '✓ OFFICIAL PAYMENT RECEIPT (CUSTOMER ACKNOWLEDGEMENT)';
    } else if (docType === 'PAYMENT') {
      badgeText = '✓ OFFICIAL PAYMENT ADVICE (SUPPLIER VOUCHER)';
    } else if (docType === 'REMINDER') {
      badgeText = '⏰ पेमेंट स्मरणपत्र (Payment Reminder)';
    } else if (docType === 'PURCHASE') {
      badgeText = '📦 खरेदी बिल (Purchase Inward / Bill)';
    } else if (docType === 'SALE_RETURN') {
      badgeText = '🔄 विक्री परत (Sale Return / Credit Note)';
    }

    // Bifurcated Stamp
    const showStamp = settings.busyImageShowStamp !== false;
    let stampHtml = '';

    if (showStamp) {
      if (docType === 'RECEIPT') {
        const recAmt = voucherData.totalAmount ? ` : ₹${Number(voucherData.totalAmount).toLocaleString('en-IN')}` : '';
        const recMode = (voucherData.instType || voucherData.paymentMode) ? ` (${voucherData.instType || voucherData.paymentMode})` : '';
        stampHtml = `
          <div class="stamp stamp-paid">
            <div class="stamp-icon">✓</div>
            <div>
              <div class="stamp-main">PAYMENT RECEIVED</div>
              <div class="stamp-sub">Amount Received${recAmt}${recMode}</div>
            </div>
          </div>
        `;
      } else if (docType === 'PAYMENT') {
        const pmtAmt = voucherData.totalAmount ? ` : ₹${Number(voucherData.totalAmount).toLocaleString('en-IN')}` : '';
        const pmtMode = (voucherData.instType || voucherData.paymentMode) ? ` (${voucherData.instType || voucherData.paymentMode})` : '';
        stampHtml = `
          <div class="stamp stamp-paid" style="background: #f0f9ff; border-color: #0284c7; color: #0369a1;">
            <div class="stamp-icon" style="color: #0284c7;">✓</div>
            <div>
              <div class="stamp-main" style="color: #0369a1;">PAYMENT DISBURSED</div>
              <div class="stamp-sub" style="color: #0284c7;">Amount Paid${pmtAmt}${pmtMode}</div>
            </div>
          </div>
        `;
      } else if (docType === 'REMINDER') {
        const dueAmt = voucherData.totalAmount || voucherData.credit ? `₹${Number(voucherData.totalAmount || voucherData.credit).toLocaleString('en-IN')}` : '';
        stampHtml = `
          <div class="stamp stamp-due">
            <div class="stamp-icon">⏰</div>
            <div>
              <div class="stamp-main">DUE PAYMENT</div>
              <div class="stamp-sub">उधारी बाकी: ${dueAmt}</div>
            </div>
          </div>
        `;
      } else if (docType === 'PURCHASE') {
        const purcAmt = voucherData.totalAmount ? ` : ₹${Number(voucherData.totalAmount).toLocaleString('en-IN')}` : '';
        stampHtml = `
          <div class="stamp stamp-paid" style="background: #f0fdf4; border-color: #16a34a; color: #15803d;">
            <div class="stamp-icon" style="color: #16a34a;">📦</div>
            <div>
              <div class="stamp-main" style="color: #15803d;">PURCHASE INWARD</div>
              <div class="stamp-sub" style="color: #16a34a;">खरेदी नोंद${purcAmt}</div>
            </div>
          </div>
        `;
      } else if (docType === 'SALE_RETURN') {
        const retAmt = voucherData.totalAmount ? ` : ₹${Number(voucherData.totalAmount).toLocaleString('en-IN')}` : '';
        stampHtml = `
          <div class="stamp stamp-due" style="background: #fef2f2; border-color: #ef4444; color: #dc2626;">
            <div class="stamp-icon" style="color: #ef4444;">🔄</div>
            <div>
              <div class="stamp-main" style="color: #dc2626;">SALE RETURN</div>
              <div class="stamp-sub" style="color: #ef4444;">माल परत नोंद${retAmt}</div>
            </div>
          </div>
        `;
      } else {
        // INVOICE
        if (isPaidFull) {
          stampHtml = `
            <div class="stamp stamp-paid">
              <div class="stamp-icon">✓</div>
              <div>
                <div class="stamp-main">PAID IN FULL</div>
                <div class="stamp-sub">पूर्ण रोख जमा</div>
              </div>
            </div>
          `;
        } else if (voucherData.credit && Number(voucherData.credit) > 0) {
          stampHtml = `
            <div class="stamp stamp-due">
              <div class="stamp-icon">!</div>
              <div>
                <div class="stamp-main">CREDIT DUE</div>
                <div class="stamp-sub">उधारी बाकी: ₹${Number(voucherData.credit).toLocaleString('en-IN')}</div>
              </div>
            </div>
          `;
        }
      }
    }

    // Dynamic UPI QR Code Generation
    // Rules:
    // - PAYMENT: Never show UPI QR collection code on a disbursement voucher!
    // - PURCHASE: Never show UPI QR collection code on vendor inward purchases!
    // - SALE_RETURN: Never show UPI QR collection code on return credits!
    // - RECEIPT: Only show if remaining balance exists, otherwise suppress
    // - INVOICE / REMINDER: Show if unpaid or if credit exists
    let qrDataUrl = '';
    const allowUpiForDocType = docType !== 'PAYMENT' && docType !== 'PURCHASE' && docType !== 'SALE_RETURN' && (docType !== 'RECEIPT' || !isPaidFull);
    if (showUpiQr && upiId && allowUpiForDocType && (!isPaidFull || !settings.busyHideOutstandingIfPaidFull)) {
      try {
        const amt = (!isPaidFull && voucherData.credit && Number(voucherData.credit) > 0)
          ? Number(voucherData.credit)
          : (voucherData.totalAmount ? Number(voucherData.totalAmount) : 0);
        
        let upiLink = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(headerTitle.replace(/[^\w\s]/gi, '').trim() || 'BusySync')}&cu=INR`;
        if (amt > 0) {
          upiLink += `&am=${amt.toFixed(2)}`;
        }
        qrDataUrl = await QRCode.toDataURL(upiLink, {
          margin: 1,
          width: 140,
          color: {
            dark: '#0f172a',
            light: '#ffffff'
          }
        });
      } catch (qrErr) {
        console.warn('[PdfImageService] QR code generation notice:', qrErr.message);
      }
    }

    let bannerUrl = settings.busyImageBannerUrl ? settings.busyImageBannerUrl.trim() : '';
    let bannerFit = 'cover';
    let adPlacement = 'below_invoice';

    // Integrate with AdSense Sponsor Queue Engine unless disabled or custom banner pinned
    if (settings.disableAdsense) {
      bannerUrl = '';
    } else if (!(settings.preferCustomBanner && bannerUrl)) {
      try {
        const activeAd = await adsenseService.getActiveAd(null, { advance: advanceAd });
        if (activeAd && activeAd.image_data) {
          bannerUrl = activeAd.image_data;
          adPlacement = activeAd.ad_placement || 'below_invoice';
          const fit = activeAd.image_fit || 'fill';
          if (fit === 'fit') bannerFit = 'contain';
          else if (fit === 'stretch') bannerFit = 'fill';
          else if (fit === 'center') bannerFit = 'none';
          else bannerFit = 'cover';
        }
      } catch (adErr) {
        console.warn('[PdfImageService] Notice querying AdSense active ad:', adErr.message);
      }
    }

    const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          background: #ffffff;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          display: flex;
          justify-content: center;
          padding: 0;
        }
        #invoice-container {
          width: 1040px;
          background: #ffffff;
          position: relative;
          box-sizing: border-box;
        }

        /* ─── Custom Header ────────────────────────────────────────────── */
        ${headerEnabled ? `
        .header-bar {
          background: linear-gradient(135deg, #0f2744 0%, #1e3a8a 50%, #2563eb 100%);
          color: #ffffff;
          padding: 20px 28px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 3px solid #3b82f6;
        }
        .header-left {
          display: flex;
          align-items: center;
          gap: 16px;
        }
        .header-logo {
          width: 64px;
          height: 64px;
          border-radius: 12px;
          object-fit: cover;
          background: #ffffff;
          padding: 4px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        }
        .header-title {
          font-size: 24px;
          font-weight: 800;
          letter-spacing: 0.3px;
          color: #ffffff;
        }
        .header-subtitle {
          font-size: 13px;
          color: #bfdbfe;
          margin-top: 4px;
          font-weight: 500;
        }
        .header-right {
          display: flex;
          align-items: center;
          gap: 14px;
        }
        .badge-tax {
          background: rgba(255, 255, 255, 0.15);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 255, 255, 0.3);
          color: #ffffff;
          padding: 6px 14px;
          border-radius: 20px;
          font-size: 13px;
          font-weight: 700;
        }
        ` : ''}

        /* ─── PDF Canvas ───────────────────────────────────────────────── */
        #canvas-wrapper {
          width: 100%;
          position: relative;
          background: #ffffff;
        }
        #pdf-canvas {
          width: 100%;
          height: auto;
          display: block;
        }

        /* ─── Stamp Overlays ────────────────────────────────────────────── */
        .stamp-wrapper {
          position: absolute;
          bottom: ${docType === 'RECEIPT' || docType === 'PAYMENT' ? '20px' : '30px'};
          right: ${docType === 'RECEIPT' || docType === 'PAYMENT' ? '230px' : '36px'};
          z-index: 10;
          pointer-events: none;
        }
        .stamp {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 20px;
          border-radius: 10px;
          transform: rotate(-6deg);
          box-shadow: 0 8px 24px rgba(0,0,0,0.12);
        }
        .stamp-paid {
          background: #ecfdf5;
          border: 3px solid #059669;
          color: #065f46;
        }
        .stamp-paid .stamp-icon {
          font-size: 26px;
          font-weight: 900;
          color: #059669;
        }
        .stamp-paid .stamp-main {
          font-size: 18px;
          font-weight: 900;
          letter-spacing: 1px;
        }
        .stamp-paid .stamp-sub {
          font-size: 12px;
          font-weight: 700;
          color: #047857;
        }

        .stamp-due {
          background: #fef2f2;
          border: 3px solid #dc2626;
          color: #991b1b;
        }
        .stamp-due .stamp-icon {
          font-size: 26px;
          font-weight: 900;
          color: #dc2626;
        }
        .stamp-due .stamp-main {
          font-size: 18px;
          font-weight: 900;
          letter-spacing: 1px;
        }
        .stamp-due .stamp-sub {
          font-size: 12px;
          font-weight: 700;
          color: #b91c1c;
        }

        /* ─── Custom Footer Matter ──────────────────────────────────────── */
        ${footerEnabled ? `
        .footer-matter {
          background: #f8fafc;
          border-top: 2px dashed #cbd5e1;
          padding: 18px 28px;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .footer-left {
          flex: 1;
        }
        .footer-greeting {
          font-size: 15px;
          font-weight: 800;
          color: #1e293b;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .footer-terms {
          font-size: 12px;
          color: #64748b;
          margin-top: 6px;
          line-height: 1.4;
          font-weight: 500;
        }
        .footer-tagline {
          font-size: 11px;
          color: #2563eb;
          margin-top: 4px;
          font-weight: 700;
        }
        .footer-right {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-left: 24px;
        }
        .upi-qr-card {
          display: flex;
          align-items: center;
          gap: 12px;
          background: #ffffff;
          padding: 8px 14px;
          border-radius: 10px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 2px 6px rgba(0,0,0,0.04);
        }
        .upi-qr-img {
          width: 80px;
          height: 80px;
          display: block;
        }
        .upi-info {
          text-align: left;
        }
        .upi-lbl {
          font-size: 10px;
          font-weight: 700;
          color: #64748b;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .upi-id-text {
          font-size: 13px;
          font-weight: 800;
          color: #1e3a8a;
          margin: 2px 0;
        }
        .upi-hint {
          font-size: 10px;
          color: #10b981;
          font-weight: 700;
        }
        ` : ''}

        /* ─── Promotional Banner (Large & High-Impact) ─────────────────── */
        ${bannerUrl ? `
        .promo-banner-container {
          width: 100%;
          min-height: 260px;
          max-height: 460px;
          background: #ffffff;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 6px 0;
        }
        .promo-below-invoice {
          border-top: 3px solid #cbd5e1;
          background: #ffffff;
        }
        .promo-above-invoice {
          border-bottom: 3px solid #cbd5e1;
        }
        .promo-below-items {
          border-top: 2px dashed #cbd5e1;
          border-bottom: 2px dashed #cbd5e1;
        }
        .promo-banner {
          width: 100%;
          height: 100%;
          min-height: 260px;
          max-height: 460px;
          display: block;
          object-fit: ${bannerFit};
        }
        ` : ''}
      </style>
    </head>
    <body>
      <div id="invoice-container">
        <!-- 1. HEADER SPACE -->
        ${bannerUrl && adPlacement === 'above_invoice' ? `
        <div class="promo-banner-container promo-above-invoice">
          <img src="${bannerUrl}" class="promo-banner" alt="Promotion" />
        </div>
        ` : ''}

        ${headerEnabled ? `
        <div class="header-bar">
          <div class="header-left">
            ${logoUrl ? `<img src="${logoUrl}" class="header-logo" alt="Logo" />` : ''}
            <div>
              <div class="header-title">${headerTitle}</div>
              ${headerSubtitle ? `<div class="header-subtitle">${headerSubtitle}</div>` : ''}
            </div>
          </div>
          <div class="header-right">
            <span class="badge-tax">${badgeText}</span>
          </div>
        </div>
        ` : ''}

        <!-- 2. INVOICE BODY -->
        <div id="canvas-wrapper">
          <canvas id="pdf-canvas"></canvas>
          ${stampHtml ? `<div class="stamp-wrapper">${stampHtml}</div>` : ''}
        </div>

        <!-- 3. ADSENSE IMAGE (BELOW INVOICE) -->
        ${bannerUrl && adPlacement !== 'above_invoice' ? `
        <div class="promo-banner-container promo-below-invoice">
          <img src="${bannerUrl}" class="promo-banner" alt="Promotion" />
        </div>
        ` : ''}

        <!-- 4. FOOTER -->
        ${footerEnabled ? `
        <div class="footer-matter">
          <div class="footer-left">
            <div class="footer-greeting">${footerText}</div>
            ${footerNote ? `<div class="footer-terms">${footerNote}</div>` : ''}
            ${settings.busyTagline ? `<div class="footer-tagline">${settings.busyTagline}</div>` : ''}
          </div>
          ${qrDataUrl ? `
          <div class="footer-right">
            <div class="upi-qr-card">
              <img src="${qrDataUrl}" class="upi-qr-img" alt="UPI QR" />
              <div class="upi-info">
                <div class="upi-lbl">${docType === 'REMINDER' ? 'Pay Due Balance' : 'Scan & Pay via UPI'}</div>
                <div class="upi-id-text">${upiId}</div>
                <div class="upi-hint">Google Pay / PhonePe / Paytm</div>
              </div>
            </div>
          </div>
          ` : ''}
        </div>
        ` : ''}
      </div>

      <script>${this.pdfJsCode}</script>
      <script>
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'data:application/javascript;base64,' + '${Buffer.from(this.pdfWorkerCode).toString('base64')}';
        
        const rawPdfData = atob('${pdfBase64}');
        const uint8 = new Uint8Array(rawPdfData.length);
        for (let i = 0; i < rawPdfData.length; i++) {
          uint8[i] = rawPdfData.charCodeAt(i);
        }

        window.renderPdfPromise = (async () => {
          const loadingTask = pdfjsLib.getDocument({ data: uint8 });
          const pdfDoc = await loadingTask.promise;
          const numPages = pdfDoc.numPages;
          if (numPages > 1) {
            return { isMultiPage: true, pageCount: numPages };
          }
          const page = await pdfDoc.getPage(1);
          
          // 2.0x scale for crisp print quality
          const viewport = page.getViewport({ scale: 2.0 });
          const canvas = document.getElementById('pdf-canvas');
          const ctx = canvas.getContext('2d');
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          await page.render({
            canvasContext: ctx,
            viewport: viewport
          }).promise;

          // Intelligently detect and trim excessive trailing white space below invoice content & detect blank pages
          try {
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imgData.data;
            let lastContentY = 0;
            let totalNonWhitePixels = 0;
            const threshold = 240; // pixel considered background white if r,g,b > 240
            
            // Scan through canvas to measure content and detect completely blank pages
            for (let y = 0; y < canvas.height; y += 3) {
              for (let x = 0; x < canvas.width; x += 3) {
                const idx = (y * canvas.width + x) * 4;
                if (data[idx] < threshold || data[idx + 1] < threshold || data[idx + 2] < threshold) {
                  totalNonWhitePixels++;
                  if (y > lastContentY) {
                    lastContentY = y;
                  }
                }
              }
            }

            // If less than 20 non-white sampled pixels exist across the entire canvas, the PDF is completely blank!
            if (totalNonWhitePixels < 20) {
              console.warn('[PdfImageService] Canvas rendered with 0 content pixels! The input PDF is BLANK.');
              return { isBlank: true, isMultiPage: false, pageCount: 1 };
            }

            // Intelligently crop excess trailing dead white space (below last content + 30px padding)
            if (lastContentY > 200 && (canvas.height - lastContentY) > 60) {
              const cropHeight = Math.min(canvas.height, lastContentY + 30);
              const tempCanvas = document.createElement('canvas');
              tempCanvas.width = canvas.width;
              tempCanvas.height = cropHeight;
              const tempCtx = tempCanvas.getContext('2d');
              tempCtx.drawImage(canvas, 0, 0, canvas.width, cropHeight, 0, 0, canvas.width, cropHeight);
              
              canvas.height = cropHeight;
              ctx.drawImage(tempCanvas, 0, 0);
            }
          } catch (e) {
            console.warn('[PdfImageService] Canvas trim notice:', e);
          }

          return { isBlank: false, isMultiPage: false, pageCount: 1 };
        })();
      </script>
    </body>
    </html>
    `;

    const browser = await this.getBrowser();
    const page = await browser.newPage();

    try {
      await page.setViewport({ width: 1100, height: 1600, deviceScaleFactor: 1 });
      await page.setContent(htmlContent, { waitUntil: 'domcontentloaded', timeout: 20000 });
      const renderResult = await page.evaluate(() => window.renderPdfPromise);

      if (renderResult && renderResult.isBlank) {
        console.warn(`[PdfImageService] ⚠️ PDF "${path.basename(pdfPath || '')}" was detected as 100% BLANK white! Rejecting blank image conversion.`);
        return {
          isBlank: true,
          isMultiPage: false,
          pageCount: 1,
          imagePath: null
        };
      }

      if (renderResult && renderResult.isMultiPage) {
        console.log(`[PdfImageService] PDF.js confirmed multi-page PDF (${renderResult.pageCount} pages). Skipping image conversion.`);
        return {
          isMultiPage: true,
          pageCount: renderResult.pageCount,
          imagePath: null
        };
      }

      const invoiceElement = await page.$('#invoice-container');
      if (!invoiceElement) {
        throw new Error('Could not locate #invoice-container element');
      }

      const uploadsDir = path.resolve(__dirname, '../../uploads');
      if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

      const timestamp = Date.now();
      const filename = `invoice_img_${timestamp}.jpg`;
      const outPath = path.join(uploadsDir, filename);

      await invoiceElement.screenshot({
        path: outPath,
        type: 'jpeg',
        quality: 95
      });

      const stats = fs.statSync(outPath);
      console.log(`[PdfImageService] Successfully converted PDF to HD image (${stats.size} bytes): ${outPath}`);

      return {
        imagePath: outPath,
        filename,
        sizeBytes: stats.size,
        isMultiPage: false,
        pageCount: 1
      };
    } finally {
      await page.close().catch(() => {});
    }
  }

  async closeBrowser() {
    if (this.browser) {
      try {
        await this.browser.close();
      } catch  {}
      this.browser = null;
    }
  }
}

module.exports = new PdfImageService();

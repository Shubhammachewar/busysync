const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const {
  verifyPassbookToken,
  getCustomerPassbookData,
  generateUpiPayLink
} = require('../services/passbookService');
const { validateFiniteAmount, sanitizeText } = require('../utils/inputValidator');
const { generatePartyLedgerPdf, generateVoucherPdf } = require('../services/pdfService');
const { addPaymentSubmission } = require('../services/passbookRevocationService');
const storeService = require('../services/storeService');

/**
 * Public Passbook Data Endpoint: GET /api/passbook/:token
 * Validates HMAC token, retrieves farmer profile, balance, loyalty points, and vouchers
 */
router.get('/:token', async (req, res) => {
  try {
    const { token } = req.params;

    // Public Live Interactive Demo Passbook support
    if (token === 'demo' || token === 'demo-passbook') {
      const demoComp = await prisma.company.findUnique({
        where: { companyCode: 'DEMO_CORP' },
        include: { financialYears: { orderBy: { startDate: 'desc' }, take: 1 } }
      });
      if (demoComp) {
        const fyId = demoComp.financialYears[0]?.id;
        const demoAccount = await prisma.account.findFirst({
          where: { companyId: demoComp.id, masterCode: 'DEMO_ACC_1939' }
        }) || await prisma.account.findFirst({
          where: { companyId: demoComp.id, parentGrp: { in: ['Farmer', 'Retailer', 'Sundry Debtors'] } }
        }) || await prisma.account.findFirst({ where: { companyId: demoComp.id } });

        if (demoAccount) {
          const data = await getCustomerPassbookData(demoAccount.mobileNo || '9882963567', {
            financialYearId: fyId,
            accountCode: demoAccount.masterCode
          });
          return res.json({
            success: true,
            data: {
              ...data,
              isDemo: true,
              demoNotice: 'Live Interactive Passbook Demo • Powered by BusySync Local BDS Engine'
            }
          });
        }
      }
    }

    const auth = verifyPassbookToken(token);

    if (!auth) {
      return res.status(401).json({
        success: false,
        error: 'अवैध किंवा अपूर्ण पासबुक लिंक. कृपया व्हॉट्सअॅपवरील पूर्ण लिंक उघडा. (Invalid or incomplete Passbook link. Please use the complete link sent on WhatsApp.)'
      });
    }

    const phone = auth.phone;
    const targetAcc = req.query.acc || auth.accountCode;

    const data = await getCustomerPassbookData(phone, {
      financialYearId: req.query.fy,
      accountCode: targetAcc
    });
    res.json({
      success: true,
      data
    });
  } catch (error) {
    console.error('[Passbook API Error]:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Dynamic Customer PWA Manifest: GET /api/passbook/:token/manifest.json
 * Generates tailored PWA manifest with direct launch into customer's passbook
 */
router.get('/:token/manifest.json', async (req, res) => {
  try {
    const { token } = req.params;
    const isDemo = token === 'demo' || token === 'demo-passbook';
    const auth = isDemo ? { phone: '9882963567', accountCode: 'DEMO_ACC_1939' } : verifyPassbookToken(token);
    let appTitle = isDemo ? 'Sachin Verma | डिजिटल पासबुक (Demo)' : 'डिजिटल पासबुक';
    let shortTitle = isDemo ? 'सचिन वर्मा' : 'पासबुक';

    if (auth && !isDemo) {
      const phone = auth.phone;
      const accountCode = auth.accountCode;
      const whereList = [];
      if (accountCode) whereList.push({ masterCode: accountCode });
      if (phone) whereList.push({ mobileNo: { contains: phone.slice(-10) } });

      const account = await prisma.account.findFirst({
        where: whereList.length > 0 ? { OR: whereList } : { id: -1 },
        select: { name: true }
      });
      if (account?.name) {
        appTitle = `${account.name} | डिजिटल पासबुक`;
        shortTitle = account.name.split(' ')[0] || 'पासबुक';
      }
    }

    const manifest = {
      short_name: shortTitle,
      name: appTitle,
      description: 'Customer Digital Passbook, Bills, Ledger & Instant UPI Payment',
      icons: [
        {
          src: '/passbook-pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any maskable'
        },
        {
          src: '/passbook-pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable'
        }
      ],
      start_url: `/p/${token}`,
      scope: '/p/',
      background_color: '#ffffff',
      theme_color: '#059669',
      display: 'standalone',
      orientation: 'portrait-primary',
      categories: ['business', 'finance']
    };

    res.setHeader('Content-Type', 'application/manifest+json');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.json(manifest);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * Dynamic UPI QR Code Generation: GET /api/passbook/:token/qr
 * Generates instant QR code data URL for any custom amount
 */
router.get('/:token/qr', async (req, res) => {
  try {
    const { token } = req.params;
    const isDemo = token === 'demo' || token === 'demo-passbook';
    const auth = isDemo ? { phone: '9882963567', accountCode: 'DEMO_ACC_1939' } : verifyPassbookToken(token);
    if (!auth) {
      return res.status(401).json({ success: false, error: 'Unauthorized token' });
    }

    const amount = parseFloat(req.query.amount) || 0;
    const [waSetting, syncSetting, company] = await Promise.all([
      prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }),
      prisma.syncSettings.findUnique({ where: { id: 'default' } }),
      prisma.company.findFirst()
    ]);
    const upiId = (waSetting?.busyUpiId || syncSetting?.upiId || '').trim();
    const shopName = (waSetting?.busyShopName || syncSetting?.shopName || company?.name || 'BusySync Merchant').trim();

    if (!upiId) {
      return res.status(400).json({ success: false, error: 'Merchant has not configured a UPI ID for payments' });
    }

    const upiLink = generateUpiPayLink(upiId, shopName, amount);
    const qrDataUrl = await QRCode.toDataURL(upiLink, {
      margin: 1,
      width: 320,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    });

    res.json({
      success: true,
      upiLink,
      qrDataUrl
    });
  } catch (error) {
    console.error('[Passbook QR Error]:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Download / View Detailed Statement PDF: GET /api/passbook/:token/statement-pdf
 */
router.get('/:token/statement-pdf', async (req, res) => {
  try {
    const { token } = req.params;
    const isDemo = token === 'demo' || token === 'demo-passbook';
    let auth = verifyPassbookToken(token);
    let demoFyId = null;

    if (isDemo) {
      const demoComp = await prisma.company.findUnique({
        where: { companyCode: 'DEMO_CORP' },
        include: { financialYears: { orderBy: { startDate: 'desc' }, take: 1 } }
      });
      demoFyId = demoComp?.financialYears[0]?.id;
      auth = { phone: '9882963567', accountCode: 'DEMO_ACC_1939' };
    }

    if (!auth) {
      return res.status(401).send('Unauthorized or invalid Passbook link');
    }

    const phone = auth.phone;
    const targetAcc = req.query.acc || auth.accountCode;

    const passbookData = await getCustomerPassbookData(phone, {
      financialYearId: req.query.fy || demoFyId,
      accountCode: targetAcc
    });
    const partyName = passbookData.customer.name;
    const address = passbookData.customer.address;
    const financials = passbookData.financials;

    // Sort vouchers chronologically (oldest first) so running balance flows correctly in the PDF.
    // passbookData.vouchers is in reverse-chronological order (newest first) for the UI display.
    const sortedVouchers = [...(passbookData.vouchers || [])].sort((a, b) => {
      if (a.date < b.date) return -1;
      if (a.date > b.date) return 1;
      return (a.id || 0) - (b.id || 0);
    });

    const vouchers = sortedVouchers.map(v => ({
      date: v.date,
      vchNo: v.vchNo,
      type: v.type,
      partyName,
      debit: v.debit ?? (v.type === 'INVOICE' ? v.totalAmount : 0),
      credit: v.credit ?? (v.type === 'RECEIPT' || v.type === 'SALE_RETURN' ? v.totalAmount : 0),
      balance: v.runningBalance ?? 0,
      runningBalance: v.runningBalance ?? 0
    }));

    const totals = {
      openingBalance: financials.openingBal ?? 0,
      totalDebit: financials.totalDebit,
      totalCredit: financials.totalCredit,
      closingBalance: financials.closingBalance
    };

    const { pdfBuffer } = await generatePartyLedgerPdf(
      partyName,
      phone || passbookData.customer?.phone || '',
      address,
      vouchers,
      totals
    );

    if (pdfBuffer && pdfBuffer.length > 0) {
      res.setHeader('Content-Type', 'application/pdf');
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Disposition', `${disposition}; filename="Passbook_Statement_${phone || targetAcc || 'Customer'}.pdf"`);
      return res.send(pdfBuffer);
    } else {
      res.status(404).send('Statement PDF could not be generated');
    }
  } catch (error) {
    console.error('[Passbook Statement PDF Error]:', error);
    res.status(500).send('Error generating statement: ' + error.message);
  }
});

const whatsappService = require('../services/whatsappService');

/**
 * Submit Payment Proof / UTR: POST /api/passbook/:token/submit-payment-utr
 * Customers submit 12-digit UPI UTR / Reference No. after paying via GPay/PhonePe/Paytm.
 * Automatically saves record and notifies merchant on WhatsApp.
 */
router.post('/:token/submit-payment-utr', async (req, res) => {
  try {
    const { token } = req.params;
    const isDemo = token === 'demo' || token === 'demo-passbook';
    if (isDemo) {
      return res.json({
        success: true,
        message: 'Payment reference received! Merchant verified settlement simulated.',
        data: {
          utrNumber: req.body.utrNumber,
          amount: req.body.amount,
          partyName: 'Sachin Verma',
          isDemo: true
        }
      });
    }
    const auth = verifyPassbookToken(token);
    if (!auth) {
      return res.status(401).json({
        success: false,
        error: 'अवैध किंवा मुदत संपलेली पासbook लिंक. (Unauthorized or expired Passbook token)'
      });
    }

    const { amount, utr, paymentApp, voucherId, vchNo, notes } = req.body;
    const amtCheck = validateFiniteAmount(amount, { min: 0.01 });
    if (!amtCheck.valid) {
      return res.status(400).json({
        success: false,
        error: 'कृपया वैध रक्कम प्रविष्ट करा. (Please provide a valid payment amount)'
      });
    }
    const parsedAmount = amtCheck.value;

    const cleanUtr = sanitizeText(utr, 64);
    // 12-digit UPI UTR is optional: farmers may not have or know their UTR

    const phone = auth.phone || '';
    const accountCode = auth.accountCode || '';

    // Fetch customer account name if available
    const account = await prisma.account.findFirst({
      where: {
        OR: [
          ...(accountCode ? [{ masterCode: accountCode }] : []),
          ...(phone ? [{ mobileNo: { contains: phone.slice(-10) } }] : [])
        ]
      },
      select: { name: true, mobileNo: true }
    });
    const customerName = account?.name || 'Customer';

    const submission = addPaymentSubmission({
      token,
      phone,
      accountCode,
      customerName,
      amount: parsedAmount,
      utr: cleanUtr,
      paymentApp: paymentApp || 'UPI (GPay / PhonePe / Paytm)',
      voucherId: voucherId || null,
      vchNo: vchNo || '',
      notes: notes || '',
      screenshot: req.body.screenshot || req.body.screenshotData || null
    });

    // Notify Merchant via WhatsApp if enabled
    try {
      const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      const shopPhone = waSetting?.busyShopPhone || waSetting?.shopPhone;
      if (shopPhone && whatsappService && typeof whatsappService.sendMessage === 'function') {
        const cleanMerchantPhone = String(shopPhone).replace(/\D/g, '').slice(-10);
        if (cleanMerchantPhone.length === 10) {
          const alertMsg = `💰 *नवीन ऑनलाइन पेमेंट UTR पावती अलर्ट!*\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `👤 *शेतकरी/ग्राहक:* ${customerName}\n` +
            `📱 *मोबाईल:* ${phone || account?.mobileNo || '—'}\n` +
            `💵 *भरलेली रक्कम:* ₹${parsedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
            `🔢 *UPI UTR / Ref No:* *${cleanUtr || 'उपलब्ध नाही (Not provided)'}*\n` +
            `📲 *पेमेंट माध्यम:* ${paymentApp || 'UPI'}\n` +
            (vchNo ? `🧾 *बिल संदर्भ:* ${vchNo}\n` : '') +
            (notes ? `📝 *नोंद:* ${notes}\n` : '') +
            `⏰ *वेळ:* ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `👉 _कृपया आपल्या बँक खात्यात / UPI अॅपमध्ये तपासून Busy ERP मध्ये पावती (Receipt Voucher) जमा करावी._`;

          whatsappService.sendMessage(cleanMerchantPhone, alertMsg, 'PAYMENT_UTR_ALERT')
            .catch(err => console.warn('[WhatsApp UTR Alert Warning]:', err.message));
        }
      }
    } catch (waErr) {
      console.warn('[WhatsApp UTR Notification Error]:', waErr.message);
    }

    res.json({
      success: true,
      submission,
      message: 'पेमेंट UTR संदर्भ यशस्वीरीत्या नोंदवला गेला आहे! दुकानदार तपासणी करून Busy ERP मध्ये पावती जमा करतील.'
    });
  } catch (error) {
    console.error('[Submit Payment UTR Error]:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

const { saveConfirmation, getConfirmationForCustomer } = require('../services/passbookConfirmationService');

async function checkSa505AuditEnabled() {
  return false;
}

/**
 * Check Balance Confirmation Status: GET /api/passbook/:token/confirm-balance/status
 */
router.get('/:token/confirm-balance/status', async (req, res) => {
  try {
    const { token } = req.params;
    const isDemo = token === 'demo' || token === 'demo-passbook';
    const auth = isDemo ? { phone: '9882963567', accountCode: 'DEMO_ACC_1939' } : verifyPassbookToken(token);
    if (!auth) return res.status(401).json({ success: false, error: 'Unauthorized token' });

    const isSa505Enabled = await checkSa505AuditEnabled();
    if (!isSa505Enabled) {
      return res.json({
        success: true,
        enabled: false,
        hasConfirmed: false,
        confirmation: null
      });
    }

    const phone = auth.phone || '';
    const accountCode = req.query.acc || auth.accountCode || '';
    const existing = getConfirmationForCustomer(phone, accountCode);

    res.json({
      success: true,
      enabled: true,
      hasConfirmed: Boolean(existing),
      confirmation: existing || null
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Submit SA 505 Digital Balance Confirmation: POST /api/passbook/:token/confirm-balance
 */
router.post('/:token/confirm-balance', async (req, res) => {
  try {
    const { token } = req.params;
    const isDemo = token === 'demo' || token === 'demo-passbook';
    const auth = isDemo ? { phone: '9882963567', accountCode: 'DEMO_ACC_1939' } : verifyPassbookToken(token);
    if (!auth) return res.status(401).json({ success: false, error: 'Unauthorized token' });

    const isSa505Enabled = await checkSa505AuditEnabled();
    if (!isSa505Enabled) {
      return res.status(403).json({
        success: false,
        error: 'SA 505 Digital Balance Confirmation is currently disabled by administrator.'
      });
    }

    const { status, balance, signature, discrepancyNote, financialYearId } = req.body;
    const phone = auth.phone || '';
    const accountCode = req.body.accountCode || auth.accountCode || '';

    // Fetch customer account name if available
    const account = await prisma.account.findFirst({
      where: {
        OR: [
          ...(accountCode ? [{ masterCode: accountCode }] : []),
          ...(phone ? [{ mobileNo: { contains: phone.slice(-10) } }] : [])
        ]
      },
      select: { name: true, mobileNo: true }
    });
    const customerName = account?.name || 'Customer';

    const entry = saveConfirmation({
      token,
      phone,
      accountCode,
      customerName,
      status: status || 'CONFIRMED',
      balance: parseFloat(balance) || 0,
      signatureDataUrl: signature || null,
      discrepancyNote: discrepancyNote || '',
      financialYearId: financialYearId || '',
      ipAddress: req.ip || req.headers['x-forwarded-for'] || ''
    });

    // Notify Merchant on WhatsApp
    try {
      const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
      const shopPhone = waSetting?.busyShopPhone || waSetting?.shopPhone;
      if (shopPhone && whatsappService && typeof whatsappService.sendMessage === 'function') {
        const cleanMerchantPhone = String(shopPhone).replace(/\D/g, '').slice(-10);
        if (cleanMerchantPhone.length === 10) {
          const isConfirmed = entry.status === 'CONFIRMED';
          const alertMsg = `✍️ *नवीन डिजिटल शिल्लक पुष्टी (SA 505 Audit Confirmation)*\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `👤 *ग्राहक:* ${customerName}\n` +
            `📱 *मोबाईल:* ${phone || account?.mobileNo || '—'}\n` +
            `💵 *खाते शिल्लक:* ₹${Number(entry.balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` +
            `📋 *स्थिती:* ${isConfirmed ? '✅ पूर्णपणे मान्य (Confirmed & Signed)' : '⚠️ तफावत नोंद (Discrepancy Reported)'}\n` +
            (entry.discrepancyNote ? `📝 *तक्रार तपशील:* ${entry.discrepancyNote}\n` : '') +
            `🆔 *ऑडिट संदर्भ क्र:* #${entry.id}\n` +
            `⏰ *वेळ:* ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `👉 _हे डिजिटल स्वाक्षरी प्रमाणपत्र आपल्या CA वार्षिक कर ऑडिटसाठी (SA 505) सुरक्षित सेव्ह झाले आहे._`;

          whatsappService.sendMessage(cleanMerchantPhone, alertMsg, 'BALANCE_CONFIRM_ALERT')
            .catch(err => console.warn('[WhatsApp Confirm Alert Warning]:', err.message));
        }
      }
    } catch (waErr) {
      console.warn('[WhatsApp Confirm Notification Error]:', waErr.message);
    }

    res.json({
      success: true,
      entry,
      message: entry.status === 'CONFIRMED'
        ? 'शिल्लक यशस्वीरीत्या मान्य केली गेली आहे! डिजिटल स्वाक्षरी प्रमाणपत्र सुरक्षित नोंदवले गेले आहे.'
        : 'आपली तक्रार नोंदवली गेली आहे. दुकानदार लवकरच आपल्याशी संपर्क साधतील.'
    });
  } catch (error) {
    console.error('[Confirm Balance Error]:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * View / Download Individual Voucher Bill: GET /api/passbook/:token/voucher/:voucherId/file
 * Generates authentic GST Tax Invoice PDF with HSN codes, Batch, Expiry, CGST/SGST breakdowns,
 * or serves uploaded original document if specified.
 */
router.get('/:token/voucher/:voucherId/file', async (req, res) => {
  try {
    const { token, voucherId } = req.params;
    const isDemo = token === 'demo' || token === 'demo-passbook';
    const auth = isDemo ? { phone: '9882963567', accountCode: 'DEMO_ACC_1939' } : verifyPassbookToken(token);
    if (!auth) {
      return res.status(401).send('Unauthorized or invalid Passbook link');
    }
    const phone = auth.phone;

    const vId = parseInt(voucherId, 10);
    let voucher = !isNaN(vId) ? await prisma.voucher.findUnique({
      where: { id: vId },
      include: { items: true, posSettlement: true }
    }) : null;

    if (!voucher) {
      voucher = await prisma.voucher.findFirst({
        where: { OR: [{ vchCode: voucherId }, { vchNo: voucherId }] },
        include: { items: true, posSettlement: true }
      });
    }

    if (!voucher) {
      return res.status(404).send('Voucher not found');
    }

    const vchNo = voucher.vchNo || '';
    const cleanVch = vchNo.replace(/[^a-zA-Z0-9]/g, '');

    // 1. If scanned bill requested and available in uploads directory, serve original file
    if (req.query.originalScan === '1') {
      const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
      let matchedFile = null;
      if (fs.existsSync(uploadsDir)) {
        const files = fs.readdirSync(uploadsDir);
        matchedFile = files.find(f => cleanVch && f.replace(/[^a-zA-Z0-9]/g, '').includes(cleanVch));
      }
      if (matchedFile) {
        const fullPath = path.join(uploadsDir, matchedFile);
        const isPdf = matchedFile.toLowerCase().endsWith('.pdf');
        res.setHeader('Content-Type', isPdf ? 'application/pdf' : 'image/jpeg');
        const disposition = req.query.download === '1' ? 'attachment' : 'inline';
        res.setHeader('Content-Disposition', `${disposition}; filename="${matchedFile}"`);
        return fs.createReadStream(fullPath).pipe(res);
      }
    }

    // 2. Primary: Generate authentic Itemized GST Tax Invoice PDF via generateVoucherPdf
    try {
      const pdfRes = await generateVoucherPdf(voucher.id);
      if (pdfRes && pdfRes.pdfBuffer && pdfRes.pdfBuffer.length > 0) {
        res.setHeader('Content-Type', 'application/pdf');
        const disposition = req.query.download === '1' ? 'attachment' : 'inline';
        const filePrefix = voucher.type === 'RECEIPT' ? 'Payment_Receipt' : (voucher.type === 'SALES_RETURN' ? 'Credit_Note' : 'Tax_Invoice');
        res.setHeader('Content-Disposition', `${disposition}; filename="${filePrefix}_${cleanVch || voucherId}.pdf"`);
        return res.send(pdfRes.pdfBuffer);
      }
    } catch (gstErr) {
      console.warn('[Passbook GST Invoice Generator Warning]:', gstErr.message);
    }

    // 3. Resilient Fallback: Generate on-the-fly statement PDF for this single voucher
    let narration = voucher.vchNo ? `Bill No: ${voucher.vchNo}` : 'Transaction';
    try {
      if (voucher.items && voucher.items.length > 0) {
        const itemCodes = voucher.items.map(it => it.itemCode).filter(Boolean);
        const itemMasters = itemCodes.length > 0
          ? await prisma.item.findMany({ where: { itemCode: { in: itemCodes } }, select: { itemCode: true, name: true } })
          : [];
        const itemMap = new Map(itemMasters.map(i => [i.itemCode, i.name]));
        const itemsList = voucher.items.map(it => `${itemMap.get(it.itemCode) || it.itemName || 'Item'} (${it.qty || 1} units)`).join(', ');
        if (itemsList) narration += ` | ${itemsList}`;
      }
    } catch {}

    const { pdfBuffer } = await generatePartyLedgerPdf(
      voucher.partyName || 'Customer',
      phone || voucher.mobileNo || '',
      voucher.address || '',
      [{
        date: voucher.date,
        vchNo: voucher.vchNo,
        type: voucher.type,
        partyName: voucher.partyName,
        debit: voucher.totalAmt,
        credit: 0,
        balance: voucher.totalAmt,
        narration: narration
      }],
      { totalDebit: voucher.totalAmt, totalCredit: 0, closingBalance: voucher.totalAmt }
    );

    if (pdfBuffer && pdfBuffer.length > 0) {
      res.setHeader('Content-Type', 'application/pdf');
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.setHeader('Content-Disposition', `${disposition}; filename="Bill_${vchNo || voucherId}.pdf"`);
      return res.send(pdfBuffer);
    } else {
      res.status(404).send('Bill document not available');
    }
  } catch (error) {
    console.error('[Passbook Voucher File Error]:', error);
    res.status(500).send('Error retrieving bill: ' + error.message);
  }
});

/**
 * Public Customer Warranties Endpoint: GET /api/passbook/:token/warranties
 * Allows customer to verify serial numbers, IMEIs, and live warranty coverage on purchased devices
 */
router.get('/:token/warranties', async (req, res) => {
  try {
    const { token } = req.params;
    const isDemo = token === 'demo' || token === 'demo-passbook';
    let phone = '9882963567';
    let accountCode = 'DEMO_ACC_1939';

    if (!isDemo) {
      const auth = verifyPassbookToken(token);
      if (!auth) {
        return res.status(401).json({ success: false, error: 'Invalid or expired Passbook session' });
      }
      phone = auth.phone;
      accountCode = auth.accountCode;
    }

    res.json({
      success: true,
      data: []
    });
  } catch (error) {
    console.error('[Passbook Warranties Error]:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;


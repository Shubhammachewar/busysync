const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const router = express.Router();
const db = new sqlite3.Database(path.resolve(__dirname, '../../prisma/dev.db'));

const dbRun = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, function (err) {
    if (err) reject(err);
    else resolve({ changes: this.changes, lastID: this.lastID });
  });
});
const dbGet = (sql, params = []) => new Promise((resolve, reject) => {
  db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
});
const dbAll = (sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
});

function ensureTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS erp_autoshare_settings (
      company_id TEXT PRIMARY KEY,
      enabled INTEGER DEFAULT 0,
      erp_source TEXT DEFAULT 'tally',
      tally_url TEXT DEFAULT 'http://localhost:9000',
      watch_folder TEXT DEFAULT '',
      voucher_types_json TEXT DEFAULT '{"sale":true,"purchase":false,"sale_return":true,"purchase_return":false,"payment":true,"receipt":true,"journal":false}',
      attach_pdf INTEGER DEFAULT 1,
      auto_send INTEGER DEFAULT 1,
      never_resend_on_edit INTEGER DEFAULT 1,
      cutoff_timestamp TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS erp_whatsapp_dispatch_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id TEXT NOT NULL,
      erp_source TEXT NOT NULL,
      voucher_type TEXT NOT NULL,
      voucher_no TEXT NOT NULL,
      fy_id TEXT NOT NULL DEFAULT 'all',
      party_name TEXT DEFAULT '',
      party_phone TEXT DEFAULT '',
      amount REAL DEFAULT 0,
      payload_hash TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING',
      error_message TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      sent_at TEXT DEFAULT ''
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_erp_dispatch_idempotency
      ON erp_whatsapp_dispatch_log(company_id, erp_source, voucher_type, voucher_no, fy_id);
  `);
  db.run(`ALTER TABLE erp_autoshare_settings ADD COLUMN message_templates_json TEXT DEFAULT '{}'`, () => {});
  db.run(`ALTER TABLE erp_autoshare_settings ADD COLUMN extra_config_json TEXT DEFAULT '{}'`, () => {});
}

try {
  ensureTables();
} catch (err) {
  console.error('[ErpAutoShare] Table init error:', err.message);
}

const DEFAULT_PFA_EXTRA = {
  send_mode: 'IMAGE_AND_PDF', // 'IMAGE_ONLY' | 'IMAGE_AND_PDF' | 'PDF_ONLY' | 'TEXT_ONLY'
  preferred_language: 'MR', // 'MR' | 'HI' | 'EN' | 'BI'
  skip_cash_bills: false,
  hide_outstanding_if_paid_full: true,
  hide_upi_if_paid_full: true,
  burst_protection_enabled: true,
  min_delay_sec: 8,
  max_delay_sec: 16,
  burst_batch_limit: 5,
  burst_cooloff_sec: 45,
  flood_cap_limit: 15,
  max_bill_age_hours: 48,
  same_phone_cooldown_sec: 30,
  quiet_hours_enabled: false,
  quiet_start: '21:00',
  quiet_end: '08:00',
  series_prefs: { SALEF: true, SALEP: true, RCPTF: true, RCPTB: true, CNOTP: true },
  upi_id: '',
  include_upi: true,
  upi_mode: 'BILL_AMOUNT', // 'BILL_AMOUNT' | 'DUE_AMOUNT' | 'AUTO'
  upi_template: '',
  include_outstanding: true,
  outstanding_template: '',
  include_ledger_pdf: true,
  items_format: 'DETAILED', // 'DETAILED' | 'COMPACT'
  items_max_lines: 6,
  show_upi_qr: true,
  show_status_stamp: true,
  image_header_enabled: true,
  image_footer_enabled: true,
  image_footer_greeting: '',
  image_footer_note: '',
  promo_banner_mode: 'ADSENSE', // 'ADSENSE' | 'CUSTOM' | 'NONE'
  promo_banner_url: ''
};

const pfaBurstState = {
  activeWorkers: 0,
  queuedVouchers: 0,
  lastDispatchedAt: 0,
  consecutiveInBurst: 0,
  coolingUntil: 0,
  lastPausedFloodCount: 0,
  recentPhoneSentAt: new Map(),
  inFlightVchKeys: new Set()
};

let pfaDispatchChain = Promise.resolve();

function enqueuePfaDispatchTask(taskFn) {
  const next = pfaDispatchChain.then(taskFn, taskFn);
  pfaDispatchChain = next.catch(() => {});
  return next;
}

const waitMs = (ms) => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));

function mergePfaExtraConfig(rawExtra = {}, attachPdfFallback = true) {
  const merged = {
    ...DEFAULT_PFA_EXTRA,
    ...(rawExtra || {}),
    series_prefs: {
      ...DEFAULT_PFA_EXTRA.series_prefs,
      ...((rawExtra && rawExtra.series_prefs) || {})
    }
  };
  if (!rawExtra?.send_mode) {
    merged.send_mode = attachPdfFallback ? 'IMAGE_AND_PDF' : 'TEXT_ONLY';
  }
  return merged;
}

router.get('/config', async (req, res) => {
  try {
    ensureTables();
    const companyId = req.query.companyId || req.headers['x-company-id'] || 'default';
    const row = await dbGet('SELECT * FROM erp_autoshare_settings WHERE company_id = ?', [companyId]);
    if (!row) {
      return res.json({
        success: true,
        config: {
          company_id: companyId,
          enabled: false,
          erp_source: 'tally',
          tally_url: 'http://localhost:9000',
          watch_folder: '',
          voucher_types: {
            sale: true,
            purchase: false,
            sale_return: true,
            purchase_return: false,
            payment: true,
            receipt: true,
            journal: false
          },
          attach_pdf: true,
          auto_send: true,
          never_resend_on_edit: true,
          cutoff_timestamp: '',
          extra_config: { ...DEFAULT_PFA_EXTRA }
        }
      });
    }
    let voucherTypes = {};
    let messageTemplates = {};
    let extraConfig = {};
    try { voucherTypes = JSON.parse(row.voucher_types_json || '{}'); } catch { voucherTypes = {}; }
    try { messageTemplates = JSON.parse(row.message_templates_json || '{}'); } catch { messageTemplates = {}; }
    try { extraConfig = JSON.parse(row.extra_config_json || '{}'); } catch { extraConfig = {}; }
    const attachPdfBool = Boolean(row.attach_pdf);
    return res.json({
      success: true,
      config: {
        ...row,
        enabled: Boolean(row.enabled),
        attach_pdf: attachPdfBool,
        auto_send: Boolean(row.auto_send),
        never_resend_on_edit: Boolean(row.never_resend_on_edit),
        voucher_types: voucherTypes,
        message_templates: messageTemplates,
        extra_config: mergePfaExtraConfig(extraConfig, attachPdfBool)
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/config', async (req, res) => {
  try {
    ensureTables();
    const companyId = req.body.companyId || req.headers['x-company-id'] || 'default';
    const {
      enabled = false,
      erp_source = 'tally',
      tally_url = 'http://localhost:9000',
      watch_folder = '',
      voucher_types = {},
      message_templates = {},
      extra_config = {},
      attach_pdf = true,
      auto_send = true,
      never_resend_on_edit = true
    } = req.body;

    const existing = await dbGet('SELECT cutoff_timestamp, enabled FROM erp_autoshare_settings WHERE company_id = ?', [companyId]);
    const cutoffTimestamp = (enabled && (!existing || !existing.enabled || !existing.cutoff_timestamp))
      ? new Date().toISOString()
      : (existing?.cutoff_timestamp || '');

    await dbRun(`
      INSERT INTO erp_autoshare_settings (
        company_id, enabled, erp_source, tally_url, watch_folder,
        voucher_types_json, message_templates_json, extra_config_json, attach_pdf, auto_send, never_resend_on_edit, cutoff_timestamp, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(company_id) DO UPDATE SET
        enabled = excluded.enabled,
        erp_source = excluded.erp_source,
        tally_url = excluded.tally_url,
        watch_folder = excluded.watch_folder,
        voucher_types_json = excluded.voucher_types_json,
        message_templates_json = excluded.message_templates_json,
        extra_config_json = excluded.extra_config_json,
        attach_pdf = excluded.attach_pdf,
        auto_send = excluded.auto_send,
        never_resend_on_edit = excluded.never_resend_on_edit,
        cutoff_timestamp = excluded.cutoff_timestamp,
        updated_at = datetime('now')
    `, [
      companyId,
      enabled ? 1 : 0,
      erp_source,
      tally_url,
      watch_folder,
      JSON.stringify(voucher_types),
      JSON.stringify(message_templates),
      JSON.stringify(extra_config || {}),
      attach_pdf ? 1 : 0,
      auto_send ? 1 : 0,
      never_resend_on_edit ? 1 : 0,
      cutoffTimestamp
    ]);

    return res.json({ success: true, cutoff_timestamp: cutoffTimestamp });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/logs', async (req, res) => {
  try {
    ensureTables();
    const companyId = req.query.companyId || req.headers['x-company-id'] || 'default';
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const search = String(req.query.search || '').trim();
    const logs = search
      ? await dbAll(
          'SELECT * FROM erp_whatsapp_dispatch_log WHERE company_id = ? AND (voucher_no LIKE ? OR party_name LIKE ?) ORDER BY id DESC LIMIT ?',
          [companyId, `%${search}%`, `%${search}%`, limit]
        )
      : await dbAll(
          'SELECT * FROM erp_whatsapp_dispatch_log WHERE company_id = ? ORDER BY id DESC LIMIT ?',
          [companyId, limit]
        );

    const stats = (await dbGet(`
      SELECT
        COALESCE(SUM(CASE WHEN status = 'SENT' AND date(sent_at) = date('now') THEN 1 ELSE 0 END), 0) AS sentToday,
        COALESCE(SUM(CASE WHEN status = 'SKIPPED_NO_PHONE' THEN 1 ELSE 0 END), 0) AS skippedNoPhone,
        COALESCE(SUM(CASE WHEN status = 'PAUSED_BURST_GUARD' THEN 1 ELSE 0 END), 0) AS pausedBurst,
        COUNT(*) AS totalLogged
      FROM erp_whatsapp_dispatch_log
      WHERE company_id = ?
    `, [companyId])) || { sentToday: 0, skippedNoPhone: 0, pausedBurst: 0, totalLogged: 0 };

    return res.json({
      success: true,
      logs,
      stats,
      burstState: {
        activeWorkers: pfaBurstState.activeWorkers,
        queuedVouchers: pfaBurstState.queuedVouchers,
        consecutiveInBurst: pfaBurstState.consecutiveInBurst,
        coolingUntil: pfaBurstState.coolingUntil,
        isCoolingDown: pfaBurstState.coolingUntil > Date.now(),
        lastPausedFloodCount: pfaBurstState.lastPausedFloodCount
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/auto-detect', (req, res) => {
  const candidates = [
    { erp: 'tally', path: 'C:\\TallyPrime\\Data' },
    { erp: 'tally', path: 'D:\\TallyPrime\\Data' },
    { erp: 'marg', path: 'C:\\MargERP' },
    { erp: 'marg', path: 'D:\\MargERP' },
    { erp: 'advpack', path: 'C:\\AdvPACK' },
    { erp: 'advpack', path: 'D:\\AdvPACK' }
  ];
  const detected = candidates.filter(c => fs.existsSync(c.path));
  return res.json({ success: true, detected });
});

router.post('/test-send', async (req, res) => {
  try {
    const {
      phone = '',
      message = '',
      templateType = '',
      seriesCode = '',
      templateText = '',
      templates: reqTemplates = null,
      extraConfig: reqExtraConfig = null,
      voucherId = null,
      companyId = req.headers['x-company-id'] || 'default',
      attachPdf
    } = req.body || {};
    const digits = String(phone).replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      return res.status(400).json({ success: false, error: 'Enter a valid 10-digit WhatsApp number' });
    }

    const whatsappService = require('../services/whatsappService');
    const passbookService = require('../services/passbookService');
    const { getSharedPrisma } = require('../utils/prismaClient');
    const prisma = getSharedPrisma();

    const savedCfg = await dbGet('SELECT attach_pdf, message_templates_json, extra_config_json FROM erp_autoshare_settings WHERE company_id = ?', [companyId])
      || await dbGet('SELECT attach_pdf, message_templates_json, extra_config_json FROM erp_autoshare_settings WHERE company_id = ?', ['default']);

    let savedTemplates = {};
    let savedExtra = {};
    try { savedTemplates = JSON.parse(savedCfg?.message_templates_json || '{}'); } catch (_) {}
    try { savedExtra = JSON.parse(savedCfg?.extra_config_json || '{}'); } catch (_) {}

    const mergedTemplates = { ...savedTemplates, ...(reqTemplates || {}) };
    const effectiveAttach = attachPdf !== undefined ? Boolean(attachPdf) : (savedCfg ? Boolean(savedCfg.attach_pdf) : true);
    const mergedExtra = mergePfaExtraConfig({ ...savedExtra, ...(reqExtraConfig || {}) }, effectiveAttach);

    const [waSetting, syncSetting] = await Promise.all([
      prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null),
      prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null)
    ]);

    let sampleVoucher = null;
    if (voucherId) {
      sampleVoucher = await prisma.voucher.findUnique({
        where: { id: Number(voucherId) },
        include: { items: true, posSettlement: true }
      }).catch(() => null);
    }
    if (!sampleVoucher) {
      const { resolveCompanyAndFy } = require('../utils/companyHelper');
      const resolved = await resolveCompanyAndFy(prisma, { companyId }, req).catch(() => null);
      sampleVoucher = await prisma.voucher.findFirst({
        where: {
          ...(resolved?.companyId ? { financialYear: { companyId: resolved.companyId } } : {}),
          type: { in: ['SALES', 'RECEIPT', 'SALES_RETURN', 'CREDIT_NOTE', 'PURCHASE', 'PAYMENT'] }
        },
        orderBy: { date: 'desc' },
        include: { items: true, posSettlement: true }
      }).catch(() => null);
    }

    const baseUrl = resolvePassbookBaseUrl(waSetting);
    const shopName = syncSetting?.shopName || 'Krushi Kendra';
    const shopPhone = resolvePfaShopPhone(syncSetting);
    const upiVpa = resolvePfaUpiVpa(waSetting, syncSetting, mergedExtra);
    const resolvedTypeKey = templateType || (sampleVoucher ? (PFA_TYPE_TO_KEY[String(sampleVoucher.type || '').toUpperCase()] || 'sale') : 'sale');

    let cleanMsg = String(message || '').trim();
    if (!cleanMsg && sampleVoucher) {
      const built = await buildPfaMessageAndMeta({
        v: sampleVoucher,
        typeKey: resolvedTypeKey,
        templates: mergedTemplates,
        shopName,
        shopPhone,
        baseUrl,
        upiVpa,
        rawDigits: digits,
        companyId,
        fyId: sampleVoucher.financialYearId,
        prisma,
        extraConfig: mergedExtra,
        forceTemplateText: templateText,
        overrideSeriesCode: seriesCode
      });
      cleanMsg = built.msg;
    } else if (!cleanMsg) {
      cleanMsg = 'BusySync PFA Auto-Share test message.';
    }

    const realPassbookUrl = buildPfaPassbookLink({
      baseUrl,
      phone: sampleVoucher?.mobileNo || digits,
      accountCode: sampleVoucher?.accountCode,
      accountCode2: sampleVoucher?.accountCode2,
      passbookService
    }).passbookUrl;
    const amt = Math.abs(Number(sampleVoucher?.totalAmt || 0));
    const realUpiPayUrl = upiVpa
      ? `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(shopName)}&am=${amt.toFixed(2)}&cu=INR`
      : realPassbookUrl;

    cleanMsg = cleanMsg
      .replace(/https?:\/\/[^\s]*\/p\/demo\b/gi, realPassbookUrl)
      .replace(/\{passbook_link\}/g, realPassbookUrl)
      .replace(/upi:\/\/pay\?pa=shop@upi[^\s]*/gi, realUpiPayUrl)
      .replace(/\{upi_pay_link\}/g, realUpiPayUrl);

    const dispatchRes = await dispatchPfaMessageOrPdf({
      normalizedPhone: `91${digits}`,
      msg: cleanMsg,
      voucherObj: sampleVoucher,
      attachPdf: effectiveAttach && mergedExtra.send_mode !== 'TEXT_ONLY',
      extraConfig: { ...mergedExtra, quiet_hours_enabled: false },
      prisma,
      syncSetting,
      waSetting,
      shopName,
      upiVpa,
      isTest: true,
      isInteractive: true
    });

    return res.json({
      success: true,
      hasPdf: Boolean(dispatchRes?.sentWithPdf),
      hasImage: Boolean(dispatchRes?.sentWithImage),
      sendMode: mergedExtra.send_mode,
      passbookUrl: realPassbookUrl,
      message: dispatchRes?.sentWithImage && dispatchRes?.sentWithPdf
        ? `Test HD Bill Photo + PDF sent to +91${digits}`
        : (dispatchRes?.sentWithImage
          ? `Test HD Bill Photo sent to +91${digits}`
          : (dispatchRes?.sentWithPdf ? `Test bill + PDF sent to +91${digits}` : `Test message sent to +91${digits}`)),
      preview: cleanMsg
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message || 'Failed to send test message' });
  }
});

// Atomic idempotent claim-before-send endpoint: guarantees an invoice/voucher is NEVER dual-shared twice
router.post('/dispatch', async (req, res) => {
  try {
    ensureTables();
    const companyId = req.body.companyId || req.headers['x-company-id'] || 'default';
    const {
      erp_source = 'tally',
      voucher_type,
      voucher_no,
      fy_id = 'all',
      party_name = '',
      party_phone = '',
      amount = 0
    } = req.body;

    if (!voucher_type || !voucher_no) {
      return res.status(400).json({ success: false, error: 'voucher_type and voucher_no are required' });
    }

    const digits = String(party_phone || '').replace(/\D/g, '');
    const normalizedPhone = digits.length === 10 ? `91${digits}` : digits;

    const payloadHash = crypto
      .createHash('sha256')
      .update(`${normalizedPhone}|${amount}|${voucher_type}|${voucher_no}`)
      .digest('hex')
      .slice(0, 16);

    const info = await dbRun(`
      INSERT OR IGNORE INTO erp_whatsapp_dispatch_log (
        company_id, erp_source, voucher_type, voucher_no, fy_id, party_name, party_phone, amount, payload_hash, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
    `, [companyId, erp_source, voucher_type, voucher_no, fy_id, party_name, normalizedPhone, Number(amount) || 0, payloadHash]);

    if (info.changes === 0) {
      return res.json({
        success: true,
        claimed: false,
        duplicate: true,
        message: `Skipped duplicate: ${erp_source.toUpperCase()} ${voucher_type} #${voucher_no} was already dispatched.`
      });
    }

    if (!normalizedPhone || normalizedPhone.length < 10) {
      await dbRun(`UPDATE erp_whatsapp_dispatch_log SET status = 'SKIPPED_NO_PHONE', error_message = 'Missing valid mobile number' WHERE id = ?`, [info.lastID]);
      return res.json({ success: true, claimed: true, skipped: true, reason: 'SKIPPED_NO_PHONE', id: info.lastID });
    }

    await dbRun(`UPDATE erp_whatsapp_dispatch_log SET status = 'SENT', sent_at = datetime('now') WHERE id = ?`, [info.lastID]);
    return res.json({
      success: true,
      claimed: true,
      duplicate: false,
      id: info.lastID
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/test-connection', (req, res) => {
  const { erp_source = 'tally', tally_url = 'http://localhost:9000', watch_folder = '' } = req.body || {};
  if (erp_source === 'tally') {
    try {
      const url = new URL(tally_url);
      const reqHttp = http.request(
        { hostname: url.hostname, port: url.port || 9000, path: '/', method: 'GET', timeout: 2500 },
        (resp) => {
          resp.resume();
          res.json({ success: true, reachable: true, message: `Tally XML Server reachable (HTTP ${resp.statusCode})` });
        }
      );
      reqHttp.on('timeout', () => { reqHttp.destroy(); res.json({ success: false, reachable: false, message: 'Tally XML Server timed out (port 9000)' }); });
      reqHttp.on('error', (e) => { res.json({ success: false, reachable: false, message: `Cannot reach Tally XML Server: ${e.message}` }); });
      reqHttp.end();
      return;
    } catch (e) {
      return res.json({ success: false, reachable: false, message: `Invalid Tally URL: ${e.message}` });
    }
  }
  if (!watch_folder || !fs.existsSync(watch_folder)) {
    return res.json({ success: false, reachable: false, message: 'Folder does not exist on this machine' });
  }
  try {
    const files = fs.readdirSync(watch_folder).filter(f => /\.(dbf|mdb|accdb|db|xml|dat)$/i.test(f));
    return res.json({ success: true, reachable: true, message: `Folder accessible (${files.length} ERP data files found)` });
  } catch (e) {
    return res.json({ success: false, reachable: false, message: e.message });
  }
});

const PFA_TYPE_TO_KEY = {
  SALES: 'sale',
  PURCHASE: 'purchase',
  SALES_RETURN: 'sale_return',
  CREDIT_NOTE: 'sale_return',
  PURCHASE_RETURN: 'purchase_return',
  DEBIT_NOTE: 'purchase_return',
  PAYMENT: 'payment',
  RECEIPT: 'receipt'
};

const PFA_TO_IMG_DOCTYPE = {
  sale: 'INVOICE',
  receipt: 'RECEIPT',
  sale_return: 'SALE_RETURN',
  purchase: 'PURCHASE',
  purchase_return: 'SALE_RETURN',
  payment: 'PAYMENT'
};

const DEFAULT_PFA_TEMPLATES = {
  sale: 'नमस्कार *{party_name}* ({village}) 🙏\n\n*{shop_name}* कडून आपले {voucher_type} *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* नोंदवले गेले आहे.\n{items_list}\n{outstanding_section}\n\n{upi_section}\n\n👉 डिजिटल पासबुक व बिल PDF पहा:\n{passbook_link}\n\nधन्यवाद! 🌱',
  receipt: 'नमस्कार *{party_name}* ({village}) 🙏\n\n*{shop_name}* कडे आपल्या खात्यात जमा पावती *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* प्राप्त झाली आहे.\n{outstanding_section}\n\n👉 डिजिटल पासबुक पहा:\n{passbook_link}\n\nधन्यवाद! 🌱',
  sale_return: 'नमस्कार *{party_name}* ({village}) 🙏\n\n*{shop_name}* येथे आपली विक्री परत / क्रेडिट नोट *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* नोंदवली गेली आहे.\n{items_list}\n{outstanding_section}\n\n👉 पासबुक व नोंदी पहा:\n{passbook_link}',
  purchase: 'नमस्कार *{party_name}* 🙏\n\n*{shop_name}* येथे खरेदी बिल *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* नोंदवले गेले आहे.\n{items_list}',
  purchase_return: 'नमस्कार *{party_name}* 🙏\n\n*{shop_name}* कडून खरेदी परत (Debit Note) *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* पाठवली आहे.',
  payment: 'नमस्कार *{party_name}* 🙏\n\n*{shop_name}* कडून देयक (Payment Advice) *#{voucher_no}* (दि. {date}) रक्कम *₹{amount}* अदा केली आहे.\n{outstanding_section}'
};

function isInQuietHours(extraConfig = {}) {
  if (!extraConfig?.quiet_hours_enabled) return false;
  const nowH = new Date().getHours();
  const startH = parseInt(String(extraConfig.quiet_start || '21:00').split(':')[0], 10);
  const endH = parseInt(String(extraConfig.quiet_end || '08:00').split(':')[0], 10);
  if (Number.isNaN(startH) || Number.isNaN(endH)) return false;
  if (startH > endH) return nowH >= startH || nowH < endH;
  return nowH >= startH && nowH < endH;
}

async function resolvePartyOutstandingBalance({ v, companyId, fyId, prisma, outstandingCacheMap }) {
  try {
    let map = outstandingCacheMap;
    if (!map && prisma && companyId) {
      const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
      map = await calculateOutstandingBalances({ prisma, companyId, financialYearId: fyId && fyId !== 'all' ? fyId : undefined });
    }
    if (map && typeof map.get === 'function') {
      const candidates = [
        v.accountCode,
        v.accountCode2,
        String(v.partyName || '').trim().toUpperCase()
      ].filter(Boolean);
      for (const k of candidates) {
        const hit = map.get(k);
        if (hit && hit.balance !== undefined) return Number(hit.balance);
      }
      for (const val of map.values()) {
        if (val?.name && v.partyName && val.name.trim().toUpperCase() === v.partyName.trim().toUpperCase()) {
          return Number(val.balance || 0);
        }
      }
    }
  } catch (_) {}
  return Math.abs(Number(v.totalAmt || 0));
}

function resolveReadableItemName(it = {}, itemNameMap = null) {
  const mapped = it.itemCode && itemNameMap && typeof itemNameMap.get === 'function'
    ? itemNameMap.get(String(it.itemCode))
    : '';
  const raw = it.itemName || it.name || mapped;
  if (raw && String(raw).trim()) return String(raw).trim();
  if (it.itemCode) {
    return String(it.itemCode).replace(/^PFA_ITEM_[A-Za-z0-9]+_/i, '').replace(/_/g, ' ').trim() || String(it.itemCode);
  }
  return 'Item';
}

async function buildItemNameMap(prisma, vouchers = []) {
  const map = new Map();
  if (!prisma || !Array.isArray(vouchers) || vouchers.length === 0) return map;
  const codes = new Set();
  for (const v of vouchers) {
    for (const it of (v?.items || [])) {
      if (it?.itemCode) codes.add(String(it.itemCode));
    }
  }
  if (codes.size === 0) return map;
  try {
    const dbItems = await prisma.item.findMany({
      where: { itemCode: { in: Array.from(codes) } },
      select: { itemCode: true, name: true }
    });
    for (const row of dbItems) {
      if (row.itemCode && row.name) map.set(String(row.itemCode), String(row.name));
    }
  } catch (_) {}
  return map;
}

const PFA_VOUCHER_TYPE_LABELS = {
  MR: {
    sale: 'विक्री बिल',
    receipt: 'जमा पावती',
    sale_return: 'विक्री परत / क्रेडिट नोट',
    purchase: 'खरेदी बिल',
    purchase_return: 'खरेदी परत',
    payment: 'देयक (Payment Advice)'
  },
  HI: {
    sale: 'बिक्री बिल',
    receipt: 'जमा रसीद',
    sale_return: 'बिक्री वापसी / क्रेडिट नोट',
    purchase: 'खरीद बिल',
    purchase_return: 'खरीद वापसी',
    payment: 'भुगतान रसीद'
  },
  EN: {
    sale: 'Sales Bill',
    receipt: 'Payment Receipt',
    sale_return: 'Sales Return / Credit Note',
    purchase: 'Purchase Bill',
    purchase_return: 'Purchase Return',
    payment: 'Payment Advice'
  }
};

function formatReadableVoucherType(typeKey = 'sale', lang = 'MR') {
  const dict = PFA_VOUCHER_TYPE_LABELS[lang === 'HI' || lang === 'EN' ? lang : 'MR'] || PFA_VOUCHER_TYPE_LABELS.MR;
  return dict[typeKey] || PFA_VOUCHER_TYPE_LABELS.EN[typeKey] || 'Voucher';
}

function formatPfaItemsList(items = [], itemNameMap = null, { format = 'DETAILED', maxLines = 6 } = {}) {
  if (!Array.isArray(items) || items.length === 0) return '';
  const limit = Math.max(1, Math.min(25, Number(maxLines) || 6));
  const lines = items.slice(0, limit).map(it => {
    const name = resolveReadableItemName(it, itemNameMap);
    const qty = it.qty || it.quantity || 1;
    if (format === 'COMPACT') {
      return `• ${name}${Number(qty) > 1 ? ` × ${qty}` : ''}`;
    }
    const amt = Number(it.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `• ${name} × ${qty} = ₹${amt}`;
  });
  if (items.length > limit) lines.push(`... +${items.length - limit} more`);
  return `\n📦 *Items:*\n${lines.join('\n')}\n`;
}

function resolvePfaShopPhone(syncSetting) {
  let hdrCfg = syncSetting?.reportHeaderConfig || {};
  if (typeof hdrCfg === 'string') {
    try { hdrCfg = JSON.parse(hdrCfg); } catch (_) { hdrCfg = {}; }
  }
  return String(hdrCfg?.headerPhone || syncSetting?.shopPhone || '').trim();
}

function resolvePassbookBaseUrl(waSetting) {
  const raw = String(waSetting?.busyPassbookBaseUrl || '').trim().replace(/\/+$/, '');
  if (raw && !raw.includes('localhost') && !raw.includes('127.0.0.1')) return raw;
  return 'https://passbook.busysync.in';
}

function resolveUpiVpa(waSetting, syncSetting) {
  return String(waSetting?.busyUpiId || syncSetting?.upiId || syncSetting?.upiVpa || '').trim();
}

function resolvePfaUpiVpa(waSetting, syncSetting, extraConfig = {}) {
  const customUpi = String(extraConfig?.upi_id || '').trim();
  return customUpi || resolveUpiVpa(waSetting, syncSetting);
}

function resolvePfaTemplate({ templates = {}, typeKey = 'sale', seriesCode = '', forceTemplateText = '', explicitGroupOnly = false }) {
  if (forceTemplateText && String(forceTemplateText).trim()) {
    return forceTemplateText;
  }
  const sc = String(seriesCode || '').trim().toUpperCase();
  if (!explicitGroupOnly && sc && templates?.[sc] && String(templates[sc]).trim()) {
    return templates[sc];
  }
  if (templates?.[typeKey] && String(templates[typeKey]).trim()) {
    return templates[typeKey];
  }
  return DEFAULT_PFA_TEMPLATES[typeKey] || DEFAULT_PFA_TEMPLATES.sale;
}

function buildPfaImageSettings({ syncSetting, waSetting, extraConfig = {}, shopName = '' }) {
  const effectiveExtra = mergePfaExtraConfig(extraConfig, true);
  let hdrCfg = syncSetting?.reportHeaderConfig || {};
  if (typeof hdrCfg === 'string') {
    try { hdrCfg = JSON.parse(hdrCfg); } catch (_) { hdrCfg = {}; }
  }
  const title = syncSetting?.reportHeaderTitle || syncSetting?.shopName || shopName || 'Krushi Kendra';
  const phone = hdrCfg?.headerPhone || syncSetting?.shopPhone || '';
  const addr = hdrCfg?.headerAddress || syncSetting?.shopAddress || '';
  const subtitle = [addr, phone ? `Ph: ${phone}` : ''].filter(Boolean).join(' • ');
  const upiId = resolvePfaUpiVpa(waSetting, syncSetting, effectiveExtra);
  const bannerMode = effectiveExtra.promo_banner_mode || 'ADSENSE';

  return {
    busyShopName: title,
    busyShopPhone: phone,
    busyUpiId: upiId,
    busyHideOutstandingIfPaidFull: effectiveExtra.hide_outstanding_if_paid_full !== false,
    busyImageHeaderEnabled: effectiveExtra.image_header_enabled !== false,
    busyImageHeaderTitle: title,
    busyImageHeaderSubtitle: subtitle,
    busyImageLogoUrl: syncSetting?.shopLogoUrl || '',
    busyImageFooterEnabled: effectiveExtra.image_footer_enabled !== false,
    overrideFooterText: Boolean(effectiveExtra.image_footer_greeting || effectiveExtra.image_footer_note),
    busyImageFooterText: effectiveExtra.image_footer_greeting || '🙏 आमच्या दुकानाला भेट दिल्याबद्दल मनापासून धन्यवाद!',
    busyImageFooterNote: effectiveExtra.image_footer_note || syncSetting?.universalPdfFooterText || 'टीप: डिजिटल पासबुक व बिलासाठी QR स्कॅन करा.',
    busyImageShowUpiQr: effectiveExtra.show_upi_qr !== false,
    busyImageShowStamp: effectiveExtra.show_status_stamp !== false,
    disableAdsense: bannerMode === 'NONE',
    preferCustomBanner: bannerMode === 'CUSTOM' && Boolean(effectiveExtra.promo_banner_url),
    busyImageBannerUrl: bannerMode === 'CUSTOM' ? (effectiveExtra.promo_banner_url || '') : ''
  };
}

function buildPfaPassbookLink({ baseUrl, phone, accountCode, accountCode2, passbookService }) {
  const digits = String(phone || '').replace(/\D/g, '').slice(-10);
  const tokenKey = (digits.length === 10 && /^[6-9]/.test(digits))
    ? digits
    : (digits.length === 10 ? digits : (accountCode2 || accountCode || ''));
  const pbToken = tokenKey ? passbookService.generatePassbookToken(tokenKey) : '';
  return {
    pbToken,
    passbookUrl: pbToken ? `${baseUrl}/p/${pbToken}` : baseUrl,
    ledgerPdfUrl: pbToken ? `${baseUrl}/api/passbook/${pbToken}/statement-pdf` : baseUrl
  };
}

async function buildPfaMessageAndMeta({ v, typeKey, templates, shopName, shopPhone = '', baseUrl, upiVpa, rawDigits, companyId, fyId, prisma, outstandingMap, itemNameMap = null, extraConfig = {}, forceTemplateText = '', overrideSeriesCode = '', explicitGroupOnly = false }) {
  const passbookService = require('../services/passbookService');
  const effectiveExtra = mergePfaExtraConfig(extraConfig, true);
  const effectiveUpiVpa = effectiveExtra.upi_id ? String(effectiveExtra.upi_id).trim() : upiVpa;

  const amount = Math.abs(Number(v.totalAmt || 0));
  const settledAmt = Number(v.settledAmt ?? v.posSettlement?.cashAmt ?? (typeKey === 'receipt' ? amount : 0));
  const paidAmt = Math.min(amount, Math.max(0, settledAmt));
  const creditDue = typeKey === 'sale' ? Math.max(0, amount - paidAmt) : 0;
  const isPaidFull = amount > 0 && creditDue === 0;
  const netBalance = await resolvePartyOutstandingBalance({ v, companyId, fyId, prisma, outstandingCacheMap: outstandingMap });
  const absBalance = Math.abs(Number(netBalance || 0));

  const pbLinks = buildPfaPassbookLink({
    baseUrl,
    phone: rawDigits || v.mobileNo,
    accountCode: v.accountCode,
    accountCode2: v.accountCode2,
    passbookService
  });
  const passbookLink = pbLinks.passbookUrl;
  const ledgerPdfLink = (effectiveExtra.include_ledger_pdf !== false) ? pbLinks.ledgerPdfUrl : passbookLink;

  // UPI target amount per customizer rule
  let upiTargetAmt = amount;
  if (effectiveExtra.upi_mode === 'DUE_AMOUNT') {
    upiTargetAmt = creditDue > 0 ? creditDue : absBalance;
  } else if (effectiveExtra.upi_mode === 'AUTO') {
    upiTargetAmt = creditDue > 0 ? creditDue : amount;
  }

  const isSupplierOrReturn = ['purchase', 'sale_return', 'purchase_return', 'payment'].includes(typeKey);
  const hiddenUpiForCash = Boolean(effectiveExtra.hide_upi_if_paid_full) && typeKey === 'sale' && isPaidFull;
  let upiReason = '';
  if (effectiveExtra.include_upi === false) upiReason = 'UPI Link disabled in UPI Section';
  else if (isSupplierOrReturn) upiReason = `UPI auto-suppressed on ${typeKey.replace('_', ' ')} vouchers`;
  else if (!effectiveUpiVpa) upiReason = 'No UPI VPA configured (set VPA in UPI Section or Settings)';
  else if (hiddenUpiForCash) upiReason = 'UPI Link hidden (Bill Paid Full Cash)';
  else if (upiTargetAmt <= 0) upiReason = 'UPI hidden (₹0 target amount)';

  const allowUpiLink = !upiReason;
  const upiPayLink = allowUpiLink
    ? `upi://pay?pa=${encodeURIComponent(effectiveUpiVpa)}&pn=${encodeURIComponent(shopName)}&am=${upiTargetAmt.toFixed(2)}&cu=INR`
    : passbookLink;

  const fmtNum = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // Custom / Default UPI Section (supports clean single-brace tokens + legacy double-brace aliases)
  let upiSection = '';
  if (allowUpiLink) {
    const upiTpl = String(effectiveExtra.upi_template || '').trim();
    upiSection = upiTpl
      ? upiTpl
          .replace(/\{\{?upi_?(?:pay_)?link\}?\}/gi, upiPayLink)
          .replace(/\{\{?amount\}?\}/gi, fmtNum(upiTargetAmt))
          .replace(/\{\{?shop_?name\}?\}/gi, shopName)
          .replace(/\{\{?upi_?id\}?\}/gi, effectiveUpiVpa)
      : `💳 *UPI द्वारे पेमेंट करा (GPay / PhonePe):*\n${upiPayLink}`;
  }

  // Custom / Default Outstanding Section (auto-hides on full cash bills if configured)
  let outstandingSection = '';
  let outstandingReason = '';
  const shouldHideCashOutstanding = effectiveExtra.hide_outstanding_if_paid_full !== false && typeKey === 'sale' && isPaidFull && absBalance <= 0;
  if (effectiveExtra.include_outstanding === false) {
    outstandingReason = 'Outstanding section disabled';
  } else if (shouldHideCashOutstanding) {
    outstandingSection = '✅ *पूर्ण रोख जमा (Paid in Full)*';
    outstandingReason = 'Showing Paid in Full badge (Net balance ₹0)';
  } else {
    const outTpl = String(effectiveExtra.outstanding_template || '').trim();
    outstandingSection = outTpl
      ? outTpl
          .replace(/\{\{?outstanding(?:_balance)?\}?\}|\{\{?balance\}?\}/gi, fmtNum(absBalance))
          .replace(/\{\{?amount\}?\}/gi, fmtNum(amount))
          .replace(/\{\{?(?:party|customer)_?name\}?\}/gi, v.partyName || 'Farmer')
      : `🔹 *एकूण थकबाकी (Total Due):* ₹${fmtNum(absBalance)}`;
  }

  const village = String(v.address || '').split(',')[0].trim() || '—';
  const dateStr = v.date ? new Date(v.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
  const resolvedItemMap = itemNameMap || (v?.items?.length ? await buildItemNameMap(prisma, [v]) : null);
  const itemsList = formatPfaItemsList(v.items || [], resolvedItemMap, {
    format: effectiveExtra.items_format || 'DETAILED',
    maxLines: effectiveExtra.items_max_lines || 6
  });
  const voucherSeries = String(overrideSeriesCode || String(v.vchNo || v.vchCode || '').split('-')[0] || typeKey).toUpperCase();
  const partyMobile = String(rawDigits || v.mobileNo || '').replace(/\D/g, '').slice(-10) || '—';
  const readableVoucherType = formatReadableVoucherType(typeKey, effectiveExtra.preferred_language || 'MR');

  const tpl = resolvePfaTemplate({
    templates,
    typeKey,
    seriesCode: voucherSeries,
    forceTemplateText,
    explicitGroupOnly
  });
  let msg = String(tpl)
    .replace(/\{party_name\}/g, v.partyName || 'Farmer')
    .replace(/\{party_mobile\}/g, partyMobile)
    .replace(/\{village\}/g, village)
    .replace(/\{voucher_type\}/g, readableVoucherType)
    .replace(/\{voucher_no\}/g, String(v.vchNo || v.vchCode || ''))
    .replace(/\{voucher_series\}/g, voucherSeries)
    .replace(/\{amount\}/g, fmtNum(amount))
    .replace(/\{paid_amount\}/g, fmtNum(paidAmt))
    .replace(/\{credit_due\}/g, fmtNum(creditDue))
    .replace(/\{outstanding_balance\}/g, fmtNum(absBalance))
    .replace(/\{outstanding_section\}/g, outstandingSection)
    .replace(/\{items_list\}/g, itemsList)
    .replace(/\{item_count\}/g, String((v.items || []).length))
    .replace(/\{date\}/g, dateStr)
    .replace(/\{passbook_link\}/g, passbookLink)
    .replace(/\{ledger_pdf_link\}/g, ledgerPdfLink)
    .replace(/\{upi_pay_link\}/g, upiPayLink)
    .replace(/\{upi_section\}/g, upiSection)
    .replace(/\{shop_name\}/g, shopName)
    .replace(/\{shop_phone\}/g, shopPhone || '');

  msg = msg.replace(/\n{3,}/g, '\n\n').trim();
  return {
    msg, amount, paidAmt, creditDue, isPaidFull, absBalance,
    passbookLink, ledgerPdfLink, upiPayLink, seriesCode: voucherSeries,
    upiReason, outstandingReason
  };
}

async function resolveVoucherAndGeneratePdf({ voucherObj, attachPdf, prisma }) {
  if (!attachPdf || !voucherObj) return { pdfPath: null, resolvedVoucher: voucherObj };

  let target = voucherObj;
  if (!target.id && prisma && (target.vchCode || target.vchNo)) {
    const where = target.vchCode ? { vchCode: String(target.vchCode) } : { vchNo: String(target.vchNo) };
    const dbMatch = await prisma.voucher.findFirst({
      where,
      include: { items: true, posSettlement: true }
    }).catch(() => null);
    if (dbMatch) target = dbMatch;
  }

  if (!(target.id || target.vchNo || target.items?.length > 0)) {
    return { pdfPath: null, resolvedVoucher: target };
  }

  try {
    const pdfService = require('../services/pdfService');
    if (typeof pdfService.generateVoucherPdf === 'function') {
      const res = await pdfService.generateVoucherPdf(target);
      if (res?.pdfPath && fs.existsSync(res.pdfPath)) {
        return { pdfPath: res.pdfPath, resolvedVoucher: target };
      }
    }
  } catch (pdfErr) {
    console.warn(`[PfaAutoShare] PDF attach failed for ${target.vchNo || target.id || 'voucher'} (falling back to text):`, pdfErr.message);
  }
  return { pdfPath: null, resolvedVoucher: target };
}

async function renderPfaVoucherImage({ pdfPath, voucherObj, syncSetting, waSetting, extraConfig, shopName, isPreview = false }) {
  const pdfImageService = require('../services/pdfImageService');
  const typeKey = PFA_TYPE_TO_KEY[String(voucherObj?.type || '').toUpperCase()] || 'sale';
  const docType = PFA_TO_IMG_DOCTYPE[typeKey] || 'INVOICE';
  const totalAmount = Math.abs(Number(voucherObj?.totalAmt || 0));
  const settled = Number(voucherObj?.settledAmt ?? voucherObj?.posSettlement?.cashAmt ?? (typeKey === 'receipt' ? totalAmount : 0));
  const cash = Math.min(totalAmount, Math.max(0, settled));
  const credit = docType === 'INVOICE' ? Math.max(0, totalAmount - cash) : 0;
  const imgSettings = buildPfaImageSettings({ syncSetting, waSetting, extraConfig, shopName });

  return await pdfImageService.convertBusyPdfToImage({
    pdfPath,
    settings: imgSettings,
    advanceAd: !isPreview,
    voucherData: {
      docType,
      voucherNo: voucherObj?.vchNo || 'BILL',
      partyName: voucherObj?.partyName || 'Farmer',
      totalAmount,
      cash,
      credit,
      isPaidFull: totalAmount > 0 && credit === 0,
      paymentMode: voucherObj?.instType || 'Cash',
      instType: voucherObj?.instType || '',
      instNo: voucherObj?.instNo || '',
      narration: voucherObj?.longNarration || voucherObj?.shortNarration || ''
    }
  });
}

async function dispatchPfaMessageOrPdf({ normalizedPhone, msg, voucherObj, attachPdf, extraConfig, prisma, syncSetting = null, waSetting = null, shopName = '', isTest = false, isInteractive = false }) {
  const whatsappService = require('../services/whatsappService');
  const effectiveExtra = mergePfaExtraConfig(extraConfig, attachPdf !== false);
  const sendMode = attachPdf === false ? 'TEXT_ONLY' : effectiveExtra.send_mode;

  let pdfPath = null;
  let imagePath = null;

  if (sendMode !== 'TEXT_ONLY') {
    const pdfRes = await resolveVoucherAndGeneratePdf({ voucherObj, attachPdf: true, prisma });
    pdfPath = pdfRes?.pdfPath || null;
    if (pdfPath && (sendMode === 'IMAGE_ONLY' || sendMode === 'IMAGE_AND_PDF')) {
      try {
        const sSet = syncSetting || (prisma ? await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null) : null);
        const wSet = waSetting || (prisma ? await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null) : null);
        const imgRes = await renderPfaVoucherImage({
          pdfPath,
          voucherObj: pdfRes.resolvedVoucher || voucherObj,
          syncSetting: sSet,
          waSetting: wSet,
          extraConfig: effectiveExtra,
          shopName: shopName || sSet?.shopName || 'Krushi Kendra',
          isPreview: isTest
        });
        if (imgRes?.imagePath && fs.existsSync(imgRes.imagePath)) {
          imagePath = imgRes.imagePath;
        }
      } catch (imgErr) {
        console.warn('[PfaAutoShare] HD image conversion failed (falling back cleanly to PDF):', imgErr.message);
      }
    }
  }

  try {
    if (isInQuietHours(effectiveExtra) && typeof whatsappService.queueOfflineMessage === 'function') {
      await whatsappService.queueOfflineMessage({
        phone: normalizedPhone,
        message: msg,
        mediaUrl: imagePath || pdfPath || null,
        customerName: voucherObj?.partyName || 'Farmer',
        type: 'PFA_ERP_AUTOSHARE_QUIET'
      });
      return { sentWithPdf: Boolean(pdfPath), sentWithImage: Boolean(imagePath), queued: true };
    }

    const tag = isTest ? 'ERP_AUTOSHARE_TEST' : 'PFA_ERP_AUTOSHARE';
    const sendOpts = { isTest, isInteractive };
    if (imagePath && sendMode === 'IMAGE_ONLY') {
      await whatsappService.sendMediaMessage(normalizedPhone, imagePath, msg, tag, sendOpts);
      return { sentWithPdf: false, sentWithImage: true, queued: false };
    }
    if (imagePath && sendMode === 'IMAGE_AND_PDF' && pdfPath) {
      await whatsappService.sendMediaMessage(normalizedPhone, imagePath, msg, tag, sendOpts);
      // Human breathing pause so HD photo arrives above PDF without double-media burst
      const gapMs = isTest ? 550 : (1600 + Math.floor(Math.random() * 850));
      await waitMs(gapMs);
      await whatsappService.sendMediaMessage(normalizedPhone, pdfPath, `📄 ${voucherObj?.vchNo || 'Bill'} (PDF Copy)`, tag, { ...sendOpts, isFollowupMedia: true });
      return { sentWithPdf: true, sentWithImage: true, queued: false };
    }
    if (pdfPath) {
      await whatsappService.sendMediaMessage(normalizedPhone, pdfPath, msg, tag, sendOpts);
      return { sentWithPdf: true, sentWithImage: false, queued: false };
    }
    await whatsappService.sendMessage(normalizedPhone, msg, tag, sendOpts);
    return { sentWithPdf: false, sentWithImage: false, queued: false };
  } finally {
    if (pdfPath) { try { fs.unlinkSync(pdfPath); } catch (_) {} }
    if (imagePath) { try { fs.unlinkSync(imagePath); } catch (_) {} }
  }
}

router.get('/pfa/preview-vouchers', async (req, res) => {
  try {
    const { getSharedPrisma } = require('../utils/prismaClient');
    const prisma = getSharedPrisma();
    const { resolveCompanyAndFy } = require('../utils/companyHelper');
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);

    let recentVouchers = [];
    if (resolved?.financialYearId || resolved?.companyId) {
      const fyScope = resolved.financialYearId
        ? { financialYearId: resolved.financialYearId }
        : { financialYear: { companyId: resolved.companyId } };
      const [custVouchers, suppVouchers] = await Promise.all([
        prisma.voucher.findMany({
          where: { ...fyScope, type: { in: ['SALES', 'RECEIPT', 'SALES_RETURN', 'CREDIT_NOTE'] } },
          orderBy: { date: 'desc' },
          take: 14,
          include: { items: true, posSettlement: true }
        }),
        prisma.voucher.findMany({
          where: { ...fyScope, type: { in: ['PURCHASE', 'PURCHASE_RETURN', 'DEBIT_NOTE', 'PAYMENT'] } },
          orderBy: { date: 'desc' },
          take: 8,
          include: { items: true, posSettlement: true }
        })
      ]);
      const seenIds = new Set();
      recentVouchers = [...custVouchers, ...suppVouchers]
        .filter(v => {
          if (seenIds.has(v.id)) return false;
          seenIds.add(v.id);
          return true;
        })
        .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    }

    const [waSetting, syncSetting] = await Promise.all([
      prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null),
      prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null)
    ]);
    const passbookService = require('../services/passbookService');
    const passbookBaseUrl = resolvePassbookBaseUrl(waSetting);
    const shopName = syncSetting?.shopName || resolved?.companyName || 'Krushi Kendra';
    const shopPhone = resolvePfaShopPhone(syncSetting);
    const upiVpa = resolveUpiVpa(waSetting, syncSetting);

    let outstandingMap = null;
    if (resolved?.companyId) {
      try {
        const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
        outstandingMap = await calculateOutstandingBalances({
          prisma,
          companyId: resolved.companyId,
          financialYearId: resolved.financialYearId || undefined
        });
      } catch (_) {}
    }

    const previewItemMap = await buildItemNameMap(prisma, recentVouchers);
    recentVouchers = await Promise.all(recentVouchers.map(async v => {
      const pbLinks = buildPfaPassbookLink({
        baseUrl: passbookBaseUrl,
        phone: v.mobileNo,
        accountCode: v.accountCode,
        accountCode2: v.accountCode2,
        passbookService
      });
      const outstandingBalance = await resolvePartyOutstandingBalance({
        v,
        companyId: resolved?.companyId,
        fyId: v.financialYearId,
        prisma,
        outstandingCacheMap: outstandingMap
      });
      const amt = Math.abs(Number(v.totalAmt || 0));
      const upiPayUrl = upiVpa
        ? `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(shopName)}&am=${amt.toFixed(2)}&cu=INR`
        : pbLinks.passbookUrl;
      const typeKey = PFA_TYPE_TO_KEY[String(v.type || '').toUpperCase()] || 'sale';
      const seriesCode = String(v.vchNo || v.vchCode || '').split('-')[0]?.toUpperCase() || '';
      return {
        ...v,
        typeKey,
        seriesCode,
        passbookUrl: pbLinks.passbookUrl,
        ledgerPdfUrl: pbLinks.ledgerPdfUrl,
        outstandingBalance,
        upiPayUrl,
        items: (v.items || []).map(it => ({
          ...it,
          itemName: resolveReadableItemName(it, previewItemMap)
        }))
      };
    }));

    let watcherStatus = { isWatching: false, folderPath: 'C:\\pfa91', lastChangeDetectedAt: null, lastDurationMs: null, lastError: null };
    try {
      const advWatcher = require('../../AdvPack/advWatcherService');
      if (advWatcher?.getStatus) watcherStatus = advWatcher.getStatus();
    } catch (_) {}

    return res.json({
      success: true,
      vouchers: recentVouchers,
      headerPreview: {
        shopName,
        shopPhone,
        title: syncSetting?.reportHeaderTitle || shopName,
        layout: syncSetting?.reportHeaderLayout || 'CLASSIC',
        accentColor: syncSetting?.reportHeaderAccentColor || '#10b981',
        footerText: syncSetting?.universalPdfFooterText || '',
        passbookBaseUrl,
        upiVpa
      },
      watcherStatus
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/pfa/preview-message', async (req, res) => {
  try {
    const { getSharedPrisma } = require('../utils/prismaClient');
    const prisma = getSharedPrisma();
    const { resolveCompanyAndFy } = require('../utils/companyHelper');
    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const {
      voucherId = null,
      templateType = 'sale',
      seriesCode = '',
      templateText = '',
      templates = {},
      extraConfig = {}
    } = req.body || {};

    const [waSetting, syncSetting] = await Promise.all([
      prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null),
      prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null)
    ]);

    let v = null;
    if (voucherId) {
      v = await prisma.voucher.findUnique({
        where: { id: Number(voucherId) },
        include: { items: true, posSettlement: true }
      }).catch(() => null);
    }
    if (!v && (resolved?.companyId || resolved?.financialYearId)) {
      v = await prisma.voucher.findFirst({
        where: resolved.financialYearId
          ? { financialYearId: resolved.financialYearId }
          : { financialYear: { companyId: resolved.companyId } },
        orderBy: { date: 'desc' },
        include: { items: true, posSettlement: true }
      }).catch(() => null);
    }
    if (!v) {
      v = {
        vchNo: 'SALEF-05970',
        type: 'SALES',
        partyName: 'Shubham Machewar',
        address: 'Mahadula, Hingna',
        mobileNo: '8928313708',
        date: new Date(),
        totalAmt: 1450,
        settledAmt: 0,
        items: [{ itemName: 'IFFCO DAP 50KG', qty: 1, amount: 1450 }]
      };
    }

    const baseUrl = resolvePassbookBaseUrl(waSetting);
    const shopName = syncSetting?.shopName || resolved?.companyName || 'Krushi Kendra';
    const shopPhone = resolvePfaShopPhone(syncSetting);
    const mergedTemplates = { ...templates };
    if (templateText && String(templateText).trim()) {
      const overrideKey = seriesCode ? seriesCode.toUpperCase() : templateType;
      mergedTemplates[overrideKey] = templateText;
    }

    const upiVpa = resolvePfaUpiVpa(waSetting, syncSetting, extraConfig);
    const built = await buildPfaMessageAndMeta({
      v,
      typeKey: templateType || 'sale',
      templates: mergedTemplates,
      shopName,
      shopPhone,
      baseUrl,
      upiVpa,
      rawDigits: v.mobileNo,
      companyId: resolved?.companyId,
      fyId: v.financialYearId,
      prisma,
      extraConfig,
      forceTemplateText: templateText,
      overrideSeriesCode: seriesCode,
      explicitGroupOnly: !seriesCode
    });

    return res.json({
      success: true,
      preview: built.msg,
      meta: {
        voucherNo: v.vchNo,
        partyName: v.partyName,
        seriesCode: built.seriesCode,
        amount: built.amount,
        paidAmt: built.paidAmt,
        creditDue: built.creditDue,
        isPaidFull: built.isPaidFull,
        outstandingBalance: built.absBalance,
        passbookLink: built.passbookLink,
        ledgerPdfLink: built.ledgerPdfLink,
        upiPayLink: built.upiPayLink,
        upiReason: built.upiReason,
        outstandingReason: built.outstandingReason
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/pfa/preview-image', async (req, res) => {
  let tmpPdfPath = null;
  try {
    const { getSharedPrisma } = require('../utils/prismaClient');
    const prisma = getSharedPrisma();
    const { resolveCompanyAndFy } = require('../utils/companyHelper');
    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const { voucherId = null, templateType = 'sale', extraConfig = {} } = req.body || {};

    const [waSetting, syncSetting] = await Promise.all([
      prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null),
      prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null)
    ]);

    let v = null;
    if (voucherId) {
      v = await prisma.voucher.findUnique({
        where: { id: Number(voucherId) },
        include: { items: true, posSettlement: true }
      }).catch(() => null);
    }
    if (!v && (resolved?.companyId || resolved?.financialYearId)) {
      v = await prisma.voucher.findFirst({
        where: resolved.financialYearId
          ? { financialYearId: resolved.financialYearId }
          : { financialYear: { companyId: resolved.companyId } },
        orderBy: { date: 'desc' },
        include: { items: true, posSettlement: true }
      }).catch(() => null);
    }
    if (!v) {
      const sampleTypeMap = { sale: 'SALES', receipt: 'RECEIPT', sale_return: 'SALES_RETURN', purchase: 'PURCHASE', purchase_return: 'PURCHASE_RETURN', payment: 'PAYMENT' };
      v = {
        vchNo: 'SALEF-05970',
        type: sampleTypeMap[templateType] || 'SALES',
        partyName: 'Shubham Machewar',
        address: 'Mahadula, Hingna',
        mobileNo: '8928313708',
        date: new Date(),
        totalAmt: 1450,
        settledAmt: 0,
        items: [{ itemName: 'IFFCO DAP 50KG', qty: 1, amount: 1450 }]
      };
    }

    const { pdfPath, resolvedVoucher } = await resolveVoucherAndGeneratePdf({ voucherObj: v, attachPdf: true, prisma });
    tmpPdfPath = pdfPath;
    if (!tmpPdfPath) {
      return res.status(500).json({ success: false, error: 'Failed to render PFA voucher PDF' });
    }

    const shopName = syncSetting?.shopName || resolved?.companyName || 'Krushi Kendra';
    const imgRes = await renderPfaVoucherImage({
      pdfPath: tmpPdfPath,
      voucherObj: resolvedVoucher || v,
      syncSetting,
      waSetting,
      extraConfig,
      shopName,
      isPreview: true
    });

    if (imgRes?.isMultiPage) {
      return res.json({
        success: true,
        isMultiPage: true,
        pageCount: imgRes.pageCount,
        imageUrl: null,
        message: `Multi-page voucher (${imgRes.pageCount} pages) — sent directly as branded PDF.`
      });
    }

    if (!imgRes?.filename) {
      return res.status(500).json({ success: false, error: 'HD image conversion returned empty output' });
    }

    return res.json({
      success: true,
      isMultiPage: false,
      pageCount: 1,
      imageUrl: `/uploads/${imgRes.filename}`,
      voucherNo: resolvedVoucher?.vchNo || v.vchNo
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  } finally {
    if (tmpPdfPath) { try { fs.unlinkSync(tmpPdfPath); } catch (_) {} }
  }
});

router.post('/pfa/manual-dispatch', async (req, res) => {
  try {
    ensureTables();
    const { getSharedPrisma } = require('../utils/prismaClient');
    const prisma = getSharedPrisma();
    const { resolveCompanyAndFy } = require('../utils/companyHelper');
    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const companyId = req.body.companyId || resolved?.companyId || 'default';
    const vchNo = String(req.body.vchNo || '').trim();
    const overridePhone = String(req.body.overridePhone || '').replace(/\D/g, '').slice(-10);

    if (!vchNo) return res.status(400).json({ success: false, error: 'Voucher number is required' });

    const v = await prisma.voucher.findFirst({
      where: {
        vchNo: { equals: vchNo },
        ...(resolved?.companyId ? { financialYear: { companyId: resolved.companyId } } : {})
      },
      include: { items: true, posSettlement: true }
    });
    if (!v) return res.status(404).json({ success: false, error: `Voucher #${vchNo} not found` });

    const targetDigits = overridePhone.length === 10
      ? overridePhone
      : String(v.mobileNo || '').replace(/\D/g, '').slice(-10);
    if (targetDigits.length !== 10 || !/^[6-9]/.test(targetDigits)) {
      return res.status(400).json({ success: false, error: 'Valid 10-digit mobile number required' });
    }
    if (overridePhone.length === 10 && v.mobileNo !== overridePhone) {
      await prisma.voucher.update({ where: { id: v.id }, data: { mobileNo: overridePhone } }).catch(() => {});
    }

    const cfg = await dbGet('SELECT * FROM erp_autoshare_settings WHERE company_id = ?', [companyId])
      || await dbGet('SELECT * FROM erp_autoshare_settings WHERE company_id = ?', ['default']) || {};
    let templates = {};
    let extraConfig = {};
    try { templates = JSON.parse(cfg.message_templates_json || '{}'); } catch (_) {}
    try { extraConfig = JSON.parse(cfg.extra_config_json || '{}'); } catch (_) {}

    const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
    const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
    const baseUrl = resolvePassbookBaseUrl(waSetting);
    const shopName = syncSetting?.shopName || resolved?.companyName || 'Krushi Kendra';
    const shopPhone = resolvePfaShopPhone(syncSetting);
    const upiVpa = resolvePfaUpiVpa(waSetting, syncSetting, extraConfig);
    const typeKey = PFA_TYPE_TO_KEY[String(v.type || '').toUpperCase()] || 'sale';
    const normalizedPhone = `91${targetDigits}`;

    const { msg, amount } = await buildPfaMessageAndMeta({
      v, typeKey, templates, shopName, shopPhone, baseUrl, upiVpa, rawDigits: targetDigits,
      companyId: resolved?.companyId || companyId, fyId: v.financialYearId, prisma, extraConfig
    });

    const dispatchRes = await dispatchPfaMessageOrPdf({
      normalizedPhone,
      msg,
      voucherObj: v,
      attachPdf: cfg.attach_pdf !== 0,
      extraConfig: { ...extraConfig, quiet_hours_enabled: false },
      prisma,
      syncSetting,
      waSetting,
      shopName,
      isInteractive: true
    });

    const payloadHash = crypto.createHash('sha256').update(`${normalizedPhone}|${amount}|${typeKey}|${v.vchNo}`).digest('hex').slice(0, 16);
    await dbRun(`
      INSERT INTO erp_whatsapp_dispatch_log (
        company_id, erp_source, voucher_type, voucher_no, fy_id, party_name, party_phone, amount, payload_hash, status, error_message, sent_at
      ) VALUES (?, 'advpack', ?, ?, ?, ?, ?, ?, ?, 'SENT', '', datetime('now'))
      ON CONFLICT(company_id, erp_source, voucher_type, voucher_no, fy_id) DO UPDATE SET
        party_phone = excluded.party_phone,
        status = 'SENT',
        error_message = '',
        sent_at = datetime('now')
    `, [companyId, typeKey, v.vchNo, String(v.financialYearId || 'all'), v.partyName || '', normalizedPhone, amount, payloadHash]);

    return res.json({
      success: true,
      hasPdf: Boolean(dispatchRes?.sentWithPdf),
      message: dispatchRes?.sentWithPdf ? `Sent ${v.vchNo} + PDF to +${normalizedPhone}` : `Sent ${v.vchNo} (text only) to +${normalizedPhone}`
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/retry/:id', async (req, res) => {
  try {
    ensureTables();
    const id = Number(req.params.id);
    const row = await dbGet('SELECT * FROM erp_whatsapp_dispatch_log WHERE id = ?', [id]);
    if (!row) return res.status(404).json({ success: false, error: 'Log entry not found' });

    const overridePhone = String(req.body?.overridePhone || '').replace(/\D/g, '').slice(-10);
    const digits = overridePhone.length === 10
      ? overridePhone
      : String(row.party_phone || '').replace(/\D/g, '').slice(-10);
    if (digits.length !== 10 || !/^[6-9]/.test(digits)) {
      return res.status(400).json({ success: false, error: 'Valid 10-digit WhatsApp number required for retry' });
    }
    const targetPhone = `91${digits}`;

    const { getSharedPrisma } = require('../utils/prismaClient');
    const prisma = getSharedPrisma();
    const cfg = await dbGet('SELECT * FROM erp_autoshare_settings WHERE company_id = ?', [row.company_id])
      || await dbGet('SELECT * FROM erp_autoshare_settings WHERE company_id = ?', ['default']) || {};
    let templates = {};
    let extraConfig = {};
    try { templates = JSON.parse(cfg.message_templates_json || '{}'); } catch (_) {}
    try { extraConfig = JSON.parse(cfg.extra_config_json || '{}'); } catch (_) {}

    const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
    const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
    const baseUrl = resolvePassbookBaseUrl(waSetting);
    const shopName = syncSetting?.shopName || 'Krushi Kendra';
    const shopPhone = resolvePfaShopPhone(syncSetting);
    const upiVpa = resolvePfaUpiVpa(waSetting, syncSetting, extraConfig);

    const dbVoucher = await prisma.voucher.findFirst({
      where: { vchNo: String(row.voucher_no) },
      include: { items: true, posSettlement: true }
    }).catch(() => null);

    const vObj = dbVoucher || {
      vchNo: row.voucher_no,
      type: row.voucher_type,
      partyName: row.party_name,
      totalAmt: row.amount,
      items: []
    };

    const { msg } = await buildPfaMessageAndMeta({
      v: vObj, typeKey: row.voucher_type || 'sale', templates, shopName, shopPhone, baseUrl, upiVpa,
      rawDigits: digits, companyId: row.company_id, fyId: row.fy_id, prisma, extraConfig
    });

    const retryRes = await dispatchPfaMessageOrPdf({
      normalizedPhone: targetPhone,
      msg,
      voucherObj: dbVoucher || vObj,
      attachPdf: cfg.attach_pdf !== 0,
      extraConfig: { ...extraConfig, quiet_hours_enabled: false },
      prisma,
      syncSetting,
      waSetting,
      shopName,
      isInteractive: true
    });

    await dbRun(
      `UPDATE erp_whatsapp_dispatch_log SET party_phone = ?, status = 'SENT', error_message = '', sent_at = datetime('now') WHERE id = ?`,
      [targetPhone, id]
    );
    return res.json({ success: true, id, phone: targetPhone, hasPdf: Boolean(retryRes?.sentWithPdf) });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/pfa/burst-status', async (req, res) => {
  try {
    ensureTables();
    const companyId = req.query.companyId || req.headers['x-company-id'] || 'default';
    const row = await dbGet(`
      SELECT
        SUM(CASE WHEN status = 'PAUSED_BURST_GUARD' THEN 1 ELSE 0 END) AS pausedCount,
        SUM(CASE WHEN status = 'SENT' AND datetime(sent_at) >= datetime('now', '-5 minutes') THEN 1 ELSE 0 END) AS sentLast5Min
      FROM erp_whatsapp_dispatch_log
      WHERE company_id = ? AND erp_source = 'advpack'
    `, [companyId]) || {};
    return res.json({
      success: true,
      burstState: {
        activeWorkers: pfaBurstState.activeWorkers,
        queuedVouchers: pfaBurstState.queuedVouchers,
        consecutiveInBurst: pfaBurstState.consecutiveInBurst,
        coolingUntil: pfaBurstState.coolingUntil,
        isCoolingDown: pfaBurstState.coolingUntil > Date.now(),
        lastPausedFloodCount: pfaBurstState.lastPausedFloodCount,
        pausedCount: Number(row.pausedCount || 0),
        sentLast5Min: Number(row.sentLast5Min || 0)
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/pfa/resume-paused', async (req, res) => {
  try {
    ensureTables();
    const companyId = req.body.companyId || req.headers['x-company-id'] || 'default';
    const pausedRows = await dbAll(`
      SELECT id, voucher_no, party_phone, party_name
      FROM erp_whatsapp_dispatch_log
      WHERE company_id = ? AND erp_source = 'advpack' AND status = 'PAUSED_BURST_GUARD'
      ORDER BY id ASC LIMIT 25
    `, [companyId]);

    if (pausedRows.length === 0) {
      return res.json({ success: true, queuedCount: 0, message: 'No burst-paused bills waiting.' });
    }

    const { getSharedPrisma } = require('../utils/prismaClient');
    const prisma = getSharedPrisma();

    // Background paced resume (does not block HTTP response)
    enqueuePfaDispatchTask(async () => {
      pfaBurstState.activeWorkers++;
      try {
        const cfg = await dbGet('SELECT * FROM erp_autoshare_settings WHERE company_id = ?', [companyId])
          || await dbGet("SELECT * FROM erp_autoshare_settings WHERE company_id = 'default'") || {};
        let templates = {};
        let extraConfig = {};
        try { templates = JSON.parse(cfg.message_templates_json || '{}'); } catch (_) {}
        try { extraConfig = JSON.parse(cfg.extra_config_json || '{}'); } catch (_) {}
        const effectiveExtra = mergePfaExtraConfig(extraConfig, cfg.attach_pdf !== 0);

        const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
        const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
        const baseUrl = resolvePassbookBaseUrl(waSetting);
        const shopName = syncSetting?.shopName || 'Krushi Kendra';
        const shopPhone = resolvePfaShopPhone(syncSetting);
        const upiVpa = resolvePfaUpiVpa(waSetting, syncSetting, effectiveExtra);

        for (let i = 0; i < pausedRows.length; i++) {
          const r = pausedRows[i];
          const digits = String(r.party_phone || '').replace(/\D/g, '').slice(-10);
          if (digits.length !== 10 || !/^[6-9]/.test(digits)) {
            await dbRun(`UPDATE erp_whatsapp_dispatch_log SET status = 'SKIPPED_NO_PHONE', error_message = 'Missing valid 10-digit mobile' WHERE id = ?`, [r.id]);
            continue;
          }
          const targetPhone = `91${digits}`;
          await enforcePfaAntiBurstWait({ normalizedPhone: targetPhone, effectiveExtra, isFirstInBatch: i === 0 });

          const dbVoucher = await prisma.voucher.findFirst({
            where: { vchNo: String(r.voucher_no) },
            include: { items: true, posSettlement: true }
          }).catch(() => null);
          if (!dbVoucher) {
            await dbRun(`UPDATE erp_whatsapp_dispatch_log SET status = 'FAILED', error_message = 'Voucher no longer found in DB' WHERE id = ?`, [r.id]);
            continue;
          }

          const typeKey = PFA_TYPE_TO_KEY[String(dbVoucher.type || '').toUpperCase()] || 'sale';
          try {
            const { msg } = await buildPfaMessageAndMeta({
              v: dbVoucher, typeKey, templates, shopName, shopPhone, baseUrl, upiVpa,
              rawDigits: digits, companyId, fyId: dbVoucher.financialYearId, prisma, extraConfig: effectiveExtra
            });
            await dispatchPfaMessageOrPdf({
              normalizedPhone: targetPhone,
              msg,
              voucherObj: dbVoucher,
              attachPdf: cfg.attach_pdf !== 0,
              extraConfig: { ...effectiveExtra, quiet_hours_enabled: false },
              prisma, syncSetting, waSetting, shopName
            });
            await dbRun(`UPDATE erp_whatsapp_dispatch_log SET status = 'SENT', error_message = '', sent_at = datetime('now') WHERE id = ?`, [r.id]);
            recordPfaBurstDispatch(targetPhone);
          } catch (err) {
            await dbRun(`UPDATE erp_whatsapp_dispatch_log SET status = 'FAILED', error_message = ? WHERE id = ?`, [err.message || 'Send failed', r.id]);
          }
        }
      } finally {
        pfaBurstState.activeWorkers = Math.max(0, pfaBurstState.activeWorkers - 1);
      }
    }).catch(() => {});

    return res.json({
      success: true,
      queuedCount: pausedRows.length,
      message: `Safely dispatching ${pausedRows.length} paused bill(s) in paced background queue.`
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

async function enforcePfaAntiBurstWait({ normalizedPhone, effectiveExtra = {}, isFirstInBatch = false }) {
  if (effectiveExtra.burst_protection_enabled === false) return 0;

  const minSec = Math.max(2, Number(effectiveExtra.min_delay_sec) || 8);
  const maxSec = Math.max(minSec, Number(effectiveExtra.max_delay_sec) || 16);
  const batchLimit = Math.max(2, Number(effectiveExtra.burst_batch_limit) || 5);
  const coolOffSec = Math.max(10, Number(effectiveExtra.burst_cooloff_sec) || 45);
  const phoneCooldownMs = Math.max(0, (Number(effectiveExtra.same_phone_cooldown_sec) || 30) * 1000);

  let waitNeededMs = 0;

  // 1. Mini-batch cool-off pause after every batchLimit bills
  if (pfaBurstState.consecutiveInBurst >= batchLimit) {
    const jitterCoolMs = (coolOffSec * 1000) + Math.floor(Math.random() * 8000);
    pfaBurstState.coolingUntil = Date.now() + jitterCoolMs;
    console.log(`[PfaAutoShare Anti-Burst] 🛡️ Mini-batch limit (${pfaBurstState.consecutiveInBurst}/${batchLimit}) reached — cooling off for ${(jitterCoolMs / 1000).toFixed(1)}s...`);
    await waitMs(jitterCoolMs);
    pfaBurstState.consecutiveInBurst = 0;
    pfaBurstState.coolingUntil = 0;
    return jitterCoolMs;
  }

  // 2. Randomized inter-bill pacing (also enforced across closely-spaced sync triggers)
  const targetGapMs = (minSec * 1000) + Math.floor(Math.random() * ((maxSec - minSec) * 1000 + 500));
  const sinceLastMs = pfaBurstState.lastDispatchedAt ? (Date.now() - pfaBurstState.lastDispatchedAt) : Number.MAX_SAFE_INTEGER;
  if (!isFirstInBatch || sinceLastMs < targetGapMs) {
    const remainingGap = Math.max(0, targetGapMs - sinceLastMs);
    waitNeededMs = isFirstInBatch ? remainingGap : Math.max(remainingGap, minSec * 1000);
  }

  // 3. Same-customer phone cooldown (prevents hitting the exact same farmer back-to-back in <30s)
  if (normalizedPhone && phoneCooldownMs > 0) {
    const lastPhoneTs = pfaBurstState.recentPhoneSentAt.get(normalizedPhone) || 0;
    const phoneElapsed = Date.now() - lastPhoneTs;
    if (lastPhoneTs > 0 && phoneElapsed < phoneCooldownMs) {
      waitNeededMs = Math.max(waitNeededMs, phoneCooldownMs - phoneElapsed);
    }
  }

  if (waitNeededMs > 0) {
    console.log(`[PfaAutoShare Anti-Burst] ⏱️ Pacing next bill (${normalizedPhone}) for ${(waitNeededMs / 1000).toFixed(1)}s...`);
    await waitMs(waitNeededMs);
  }
  return waitNeededMs;
}

function recordPfaBurstDispatch(normalizedPhone) {
  const now = Date.now();
  pfaBurstState.lastDispatchedAt = now;
  pfaBurstState.consecutiveInBurst = (pfaBurstState.consecutiveInBurst || 0) + 1;
  if (normalizedPhone) {
    pfaBurstState.recentPhoneSentAt.set(normalizedPhone, now);
    if (pfaBurstState.recentPhoneSentAt.size > 500) {
      const oldest = pfaBurstState.recentPhoneSentAt.keys().next().value;
      if (oldest) pfaBurstState.recentPhoneSentAt.delete(oldest);
    }
  }
}

async function processPfaAutoShareVouchers({ companyId, fyId = 'all', companyName = 'Krushi Kendra', vouchers = [], prisma, dryRun = false }) {
  if (!companyId || !Array.isArray(vouchers) || vouchers.length === 0) return { processed: 0, sent: 0 };

  ensureTables();
  const cfg = await dbGet(`SELECT * FROM erp_autoshare_settings WHERE company_id = ?`, [companyId])
    || await dbGet(`SELECT * FROM erp_autoshare_settings WHERE company_id = 'default'`);
  if (!cfg || !cfg.enabled || String(cfg.erp_source || '').toLowerCase() !== 'advpack') {
    return { processed: 0, sent: 0, skipped: 'Auto-share disabled' };
  }

  let voucherTypes = {};
  let templates = {};
  let extraConfig = {};
  try { voucherTypes = JSON.parse(cfg.voucher_types_json || '{}'); } catch (_) {}
  try { templates = JSON.parse(cfg.message_templates_json || '{}'); } catch (_) {}
  try { extraConfig = JSON.parse(cfg.extra_config_json || '{}'); } catch (_) {}
  const effectiveExtra = mergePfaExtraConfig(extraConfig, cfg.attach_pdf !== 0);

  const cutoffMs = cfg.cutoff_timestamp ? new Date(cfg.cutoff_timestamp).getTime() : 0;
  const maxAgeHours = Math.max(0, Number(effectiveExtra.max_bill_age_hours) || 48);
  // Allow midnight voucher date slack (+24h) so yesterday/today DBF bills pass cleanly while older backdated imports are blocked
  const maxAgeCutoffMs = maxAgeHours > 0 ? (Date.now() - (maxAgeHours * 3600000 + 86400000)) : 0;
  const seriesPrefs = effectiveExtra.series_prefs || {};

  // Filter eligible vouchers & dedupe in-flight queue before taking serial execution slot
  const candidates = [];
  let skippedStale = 0;
  const seenInBatch = new Set();

  for (const v of vouchers) {
    const typeKey = PFA_TYPE_TO_KEY[String(v.type || '').toUpperCase()];
    if (!typeKey || !voucherTypes[typeKey]) continue;

    const vchNo = String(v.vchNo || v.vchCode || '').trim();
    if (!vchNo || seenInBatch.has(vchNo)) continue;
    seenInBatch.add(vchNo);

    const seriesPrefix = vchNo.split('-')[0]?.toUpperCase();
    if (seriesPrefix && Object.prototype.hasOwnProperty.call(seriesPrefs, seriesPrefix) && seriesPrefs[seriesPrefix] === false) {
      continue;
    }

    if (effectiveExtra.skip_cash_bills && typeKey === 'sale' && Number(v.settledAmt || 0) >= Math.abs(Number(v.totalAmt || 0))) {
      continue;
    }

    if (v.date) {
      const vDateMs = new Date(v.date).getTime();
      if (!Number.isNaN(vDateMs)) {
        if (cutoffMs && (vDateMs + 86400000) < cutoffMs) continue;
        if (maxAgeCutoffMs && vDateMs < maxAgeCutoffMs) {
          skippedStale++;
          continue;
        }
      }
    }

    const lockKey = `${companyId}|${vchNo}`;
    if (!dryRun && pfaBurstState.inFlightVchKeys.has(lockKey)) continue;
    candidates.push({ v, typeKey, vchNo, lockKey });
  }

  if (candidates.length === 0) {
    return { processed: vouchers.length, sent: 0, skippedStale, pausedFlood: 0 };
  }

  // Chronological sort so customer bills go out in order
  candidates.sort((a, b) => new Date(a.v.date || 0) - new Date(b.v.date || 0));

  // Filter out bills already present in dispatch log BEFORE flood-cap sizing
  const loggedRows = await dbAll(
    `SELECT voucher_no FROM erp_whatsapp_dispatch_log WHERE company_id = ? AND erp_source = 'advpack' AND fy_id = ?`,
    [companyId, String(fyId || 'all')]
  );
  const alreadyLoggedSet = new Set(loggedRows.map(r => String(r.voucher_no || '').trim()));
  const netNew = candidates.filter(c => !alreadyLoggedSet.has(c.vchNo));

  if (netNew.length === 0) {
    return { processed: vouchers.length, sent: 0, skippedStale, pausedFlood: 0 };
  }

  const burstEnabled = effectiveExtra.burst_protection_enabled !== false;
  const floodCapLimit = burstEnabled ? Math.max(3, Number(effectiveExtra.flood_cap_limit) || 15) : netNew.length;
  const toDispatch = netNew.slice(0, floodCapLimit);
  const overflowHold = netNew.slice(floodCapLimit);

  if (dryRun) {
    return {
      processed: vouchers.length,
      eligibleCount: netNew.length,
      willDispatchCount: toDispatch.length,
      willPauseFloodCount: overflowHold.length,
      skippedStale,
      burstEnabled
    };
  }

  // Record excess spike bills safely as PAUSED_BURST_GUARD (never blasted)
  if (overflowHold.length > 0) {
    pfaBurstState.lastPausedFloodCount = overflowHold.length;
    console.warn(`[PfaAutoShare Anti-Burst] 🛑 Flood Cap Guard triggered! Received ${netNew.length} bills (cap ${floodCapLimit}). Dispatching ${toDispatch.length} paced & holding ${overflowHold.length} as PAUSED_BURST_GUARD.`);
    for (const item of overflowHold) {
      const rawDigits = String(item.v.mobileNo || '').replace(/\D/g, '').slice(-10);
      const normalizedPhone = rawDigits.length === 10 && /^[6-9]/.test(rawDigits) ? `91${rawDigits}` : '';
      const amount = Math.abs(Number(item.v.totalAmt || 0));
      const payloadHash = crypto.createHash('sha256').update(`${normalizedPhone}|${amount}|${item.typeKey}|${item.vchNo}`).digest('hex').slice(0, 16);
      await dbRun(`
        INSERT OR IGNORE INTO erp_whatsapp_dispatch_log (
          company_id, erp_source, voucher_type, voucher_no, fy_id, party_name, party_phone, amount, payload_hash, status, error_message
        ) VALUES (?, 'advpack', ?, ?, ?, ?, ?, ?, ?, 'PAUSED_BURST_GUARD', ?)
      `, [companyId, item.typeKey, item.vchNo, String(fyId || 'all'), item.v.partyName || '', normalizedPhone, amount, payloadHash, `Held by Anti-Burst Flood Cap (>${floodCapLimit} bills in single sync)`]);
    }
    if (global.io) {
      global.io.emit('adv_burst_paused', {
        companyId,
        pausedCount: overflowHold.length,
        floodCapLimit
      });
    }
  }

  for (const item of toDispatch) pfaBurstState.inFlightVchKeys.add(item.lockKey);
  pfaBurstState.queuedVouchers += toDispatch.length;

  return enqueuePfaDispatchTask(async () => {
    pfaBurstState.activeWorkers++;
    let sent = 0;
    try {
      // Seed lastDispatchedAt from SQLite if process freshly booted
      if (!pfaBurstState.lastDispatchedAt) {
        const lastRow = await dbGet(`SELECT sent_at FROM erp_whatsapp_dispatch_log WHERE company_id = ? AND status = 'SENT' AND sent_at != '' ORDER BY id DESC LIMIT 1`, [companyId]).catch(() => null);
        if (lastRow?.sent_at) {
          const parsed = new Date(lastRow.sent_at.replace(' ', 'T') + 'Z').getTime();
          if (!Number.isNaN(parsed)) pfaBurstState.lastDispatchedAt = parsed;
        }
      }

      let waSetting = null;
      let syncSetting = null;
      let outstandingMap = null;
      let batchItemNameMap = null;
      if (prisma) {
        waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
        syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
        batchItemNameMap = await buildItemNameMap(prisma, toDispatch.map(c => c.v));
        try {
          const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
          outstandingMap = await calculateOutstandingBalances({
            prisma,
            companyId,
            financialYearId: fyId && fyId !== 'all' ? fyId : undefined
          });
        } catch (_) {}
      }
      const baseUrl = resolvePassbookBaseUrl(waSetting);
      const shopName = syncSetting?.shopName || companyName || 'Krushi Kendra';
      const shopPhone = resolvePfaShopPhone(syncSetting);
      const upiVpa = resolvePfaUpiVpa(waSetting, syncSetting, effectiveExtra);

      for (let idx = 0; idx < toDispatch.length; idx++) {
        const { v, typeKey, vchNo, lockKey } = toDispatch[idx];
        try {
          const rawDigits = String(v.mobileNo || '').replace(/\D/g, '').slice(-10);
          const normalizedPhone = rawDigits.length === 10 && /^[6-9]/.test(rawDigits) ? `91${rawDigits}` : '';
          const amount = Math.abs(Number(v.totalAmt || 0));
          const payloadHash = crypto.createHash('sha256').update(`${normalizedPhone}|${amount}|${typeKey}|${vchNo}`).digest('hex').slice(0, 16);

          const claim = await dbRun(`
            INSERT OR IGNORE INTO erp_whatsapp_dispatch_log (
              company_id, erp_source, voucher_type, voucher_no, fy_id, party_name, party_phone, amount, payload_hash, status
            ) VALUES (?, 'advpack', ?, ?, ?, ?, ?, ?, ?, 'PENDING')
          `, [companyId, typeKey, vchNo, String(fyId || 'all'), v.partyName || '', normalizedPhone, amount, payloadHash]);

          if (!claim || claim.changes === 0) continue; // Duplicate guard

          if (!normalizedPhone) {
            await dbRun(`UPDATE erp_whatsapp_dispatch_log SET status = 'SKIPPED_NO_PHONE', error_message = 'Missing valid 10-digit mobile' WHERE id = ?`, [claim.lastID]);
            continue;
          }

          await enforcePfaAntiBurstWait({ normalizedPhone, effectiveExtra, isFirstInBatch: idx === 0 });

          try {
            const { msg } = await buildPfaMessageAndMeta({
              v, typeKey, templates, shopName, shopPhone, baseUrl, upiVpa, rawDigits, companyId, fyId, prisma, outstandingMap, itemNameMap: batchItemNameMap, extraConfig: effectiveExtra
            });
            await dispatchPfaMessageOrPdf({
              normalizedPhone,
              msg,
              voucherObj: v,
              attachPdf: cfg ? cfg.attach_pdf !== 0 : true,
              extraConfig: effectiveExtra,
              prisma,
              syncSetting,
              waSetting,
              shopName
            });
            await dbRun(`UPDATE erp_whatsapp_dispatch_log SET status = 'SENT', sent_at = datetime('now') WHERE id = ?`, [claim.lastID]);
            recordPfaBurstDispatch(normalizedPhone);
            sent += 1;
          } catch (sendErr) {
            await dbRun(`UPDATE erp_whatsapp_dispatch_log SET status = 'FAILED', error_message = ? WHERE id = ?`, [sendErr.message || 'Send failed', claim.lastID]);
          }
        } finally {
          pfaBurstState.inFlightVchKeys.delete(lockKey);
          pfaBurstState.queuedVouchers = Math.max(0, pfaBurstState.queuedVouchers - 1);
        }
      }
      return { processed: vouchers.length, sent, skippedStale, pausedFlood: overflowHold.length };
    } catch (err) {
      for (const item of toDispatch) pfaBurstState.inFlightVchKeys.delete(item.lockKey);
      pfaBurstState.queuedVouchers = Math.max(0, pfaBurstState.queuedVouchers - toDispatch.length);
      console.warn('[PfaAutoShare] Dispatch notice:', err.message);
      return { processed: 0, sent: 0, error: err.message };
    } finally {
      pfaBurstState.activeWorkers = Math.max(0, pfaBurstState.activeWorkers - 1);
    }
  });
}

router.processPfaAutoShareVouchers = processPfaAutoShareVouchers;
module.exports = router;

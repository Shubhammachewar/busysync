const express = require('express');
const router = express.Router();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const whatsappService = require('../services/whatsappService');
const whatsappEngineManager = require('../services/whatsappEngineManager');
const crmController = require('../controllers/crmController');
const apiKeyManager = require('../utils/apiKeyManager');
const pdfImageService = require('../services/pdfImageService');
const passbookService = require('../services/passbookService');
const passbookRevocationService = require('../services/passbookRevocationService');
const pdfService = require('../services/pdfService');
const tunnelService = require('../services/tunnelService');
const storeService = require('../services/storeService');
const monthlyLedgerService = require('../services/monthlyLedgerService');
const QRCode = require('qrcode');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const upload = multer({ dest: 'uploads/' });

// Specialized storage for Branding Assets (Shop Logo & Promo Banners)
const brandingStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.resolve(__dirname, '../../uploads/branding');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const field = file.fieldname === 'banner' ? 'banner' : 'logo';
    cb(null, `${field}_${Date.now()}${ext}`);
  }
});
const brandingUpload = multer({
  storage: brandingStorage,
  limits: { fileSize: 10 * 1024 * 1024 }
});

const { resolveCompanyAndFy, resolvePrimaryCompanyCode } = require('../utils/companyHelper');
const { getDefaultBusyDataFolder } = require('../config/appConfig');
const { formatBusyMessage, parseBusyInvoice, PRESET_TEMPLATES } = require('../utils/busyMessageFormatter');
const spintaxAi = require('../utils/spintaxAi');
const { requireAuth } = require('../middleware/authMiddleware');

// Route guard: Require authentication for CRM management routes while allowing Busy ERP /busy-send
router.use((req, res, next) => {
  const p = req.path || '';
  if (p === '/busy-send' || p.startsWith('/busy-send')) {
    return next();
  }
  return requireAuth(req, res, next);
});

// Helper: convert dataDuration setting to a Prisma date filter
function getDateFilter(rule) {
  const { dataDuration, dateFrom, dateTo } = rule;
  
  if (dataDuration === 'CUSTOM') {
    const filter = {};
    if (dateFrom) filter.gte = new Date(dateFrom);
    if (dateTo) {
      const end = new Date(dateTo);
      end.setHours(23, 59, 59, 999); // include full last day
      filter.lte = end;
    }
    return Object.keys(filter).length ? filter : undefined;
  }
  
  if (dataDuration === 'MONTH') {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return { gte: startOfMonth };
  }

  if (dataDuration === 'YEAR') {
    const now = new Date();
    // Indian Financial Year starts April 1st
    const currentYear = now.getFullYear();
    const fyStart = now.getMonth() >= 3 ? new Date(currentYear, 3, 1) : new Date(currentYear - 1, 3, 1);
    return { gte: fyStart };
  }

  if (!dataDuration || dataDuration === 'ALL') return undefined;
  const map = { '7D': 7, '30D': 30, '90D': 90, '6M': 180, '1Y': 365 };
  const days = map[dataDuration];
  if (!days) return undefined;
  const from = new Date();
  from.setDate(from.getDate() - days);
  return { gte: from };
}

// ==========================================
// WhatsApp Status & Session Management
// ==========================================

router.get('/whatsapp/status', (req, res) => {
  res.json(whatsappEngineManager.getStatus());
});

// GET /api/crm/whatsapp/engine - Inspect active WhatsApp engine and memory profile
router.get('/whatsapp/engine', (req, res) => {
  res.json(whatsappEngineManager.getStatus());
});

// POST /api/crm/whatsapp/engine/switch - Switch between 'baileys' (WebSocket ~30MB) and 'wwebjs' (Chrome ~600MB)
router.post('/whatsapp/engine/switch', async (req, res) => {
  try {
    const { engine } = req.body;
    const result = await whatsappEngineManager.switchEngine(engine);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// POST /api/crm/whatsapp/pairing-code - Request 8-digit WhatsApp pairing code without camera QR scan
router.post('/whatsapp/pairing-code', async (req, res) => {
  try {
    const { phone } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, error: 'Mobile number is required to request pairing code' });
    }
    const result = await whatsappEngineManager.requestPairingCode(phone);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/segmentation', crmController.getAccountSegmentation);

router.post('/whatsapp/logout', async (req, res) => {
  try {
    await whatsappEngineManager.logout();
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/whatsapp/reconnect', async (req, res) => {
  try {
    const forceClean = req.body?.forceClean === true;
    await whatsappEngineManager.reconnect(forceClean);
    res.json({ success: true, message: 'Reconnection & QR code refresh initiated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/whatsapp/refresh-qr', async (req, res) => {
  try {
    await whatsappEngineManager.reconnect(true);
    res.json({ success: true, message: 'Fresh QR code generation requested' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/crm/whatsapp-logout-logs - Fetch last 5 logout/disconnect events with diagnostic reasons
router.get('/whatsapp-logout-logs', (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 5;
    const logs = whatsappService.getLogoutLogs(limit);
    res.json({
      success: true,
      count: logs.length,
      logs
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/crm/whatsapp-logout-logs/clear - Clear logout logs
router.post('/whatsapp-logout-logs/clear', (req, res) => {
  try {
    whatsappService.clearLogoutLogs();
    res.json({ success: true, message: 'Logout logs cleared successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Message Queue Management
// ==========================================

router.get('/queue/pending', async (req, res) => {
  try {
    const pending = await prisma.scheduledMessage.findMany({
      where: { status: 'PENDING' },
      orderBy: { scheduledDate: 'asc' }
    });
    res.json(pending);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/queue/sent', async (req, res) => {
  try {
    const sent = await prisma.scheduledMessage.findMany({
      where: { status: 'SENT' },
      orderBy: { updatedAt: 'desc' },
      take: 100 // Limit history
    });
    res.json(sent);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/queue/pending/all', async (req, res) => {
  try {
    await prisma.scheduledMessage.deleteMany({
      where: { status: 'PENDING' }
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/queue/sent/all', async (req, res) => {
  try {
    await prisma.scheduledMessage.deleteMany({
      where: { status: 'SENT' }
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/queue/:id', async (req, res) => {
  try {
    await prisma.scheduledMessage.delete({
      where: { id: parseInt(req.params.id) }
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/queue/sent/:id/reply', async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;
    
    if (!text) {
      return res.status(400).json({ error: 'Reply text is required' });
    }

    const msg = await prisma.scheduledMessage.findUnique({
      where: { id: parseInt(id) }
    });

    if (!msg || !msg.mobileNo) {
      return res.status(404).json({ error: 'Message or mobile number not found' });
    }

    if (whatsappService.getStatus().status !== 'CONNECTED') {
      return res.status(400).json({ error: 'WhatsApp is not connected' });
    }

    // Send the manual reply
    await whatsappService.sendMessage(msg.mobileNo, text, 'MANUAL_REPLY');

    // Update the reply trail in the database
    const previousReply = msg.reply || '';
    const newReplyLog = previousReply 
      ? `${previousReply}\nOwner: ${text}` 
      : `Owner: ${text}`;

    await prisma.scheduledMessage.update({
      where: { id: parseInt(id) },
      data: { reply: newReplyLog, updatedAt: new Date() }
    });

    res.json({ success: true, message: 'Reply sent successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Template Settings
// ==========================================

router.get('/template', async (req, res) => {
  try {
    let template = await prisma.messageTemplate.findUnique({
      where: { name: 'FEEDBACK' }
    });
    
    // Create default if not exists
    if (!template) {
      template = await prisma.messageTemplate.create({
        data: {
          name: 'FEEDBACK',
          content: 'Hi {{partyName}}, thank you for purchasing from us! How are you liking the {{itemName}}? Please reply with your feedback.'
        }
      });
    }
    res.json(template);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/template', async (req, res) => {
  try {
    const { content, delayDays } = req.body;
    if (!content) return res.status(400).json({ error: 'Content is required' });

    const template = await prisma.messageTemplate.upsert({
      where: { name: 'FEEDBACK' },
      update: { content, delayDays: delayDays !== undefined ? parseInt(delayDays) : undefined },
      create: { name: 'FEEDBACK', content, delayDays: delayDays !== undefined ? parseInt(delayDays) : 3 }
    });
    res.json(template);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Feedback Items Whitelist
// ==========================================

router.get('/feedback-items', async (req, res) => {
  try {
    const items = await prisma.feedbackItem.findMany();
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/feedback-items', async (req, res) => {
  try {
    const { itemCodes } = req.body; // array of item codes
    
    // Clear old whitelist and insert new
    await prisma.feedbackItem.deleteMany();
    
    if (itemCodes && itemCodes.length > 0) {
      await prisma.feedbackItem.createMany({
        data: itemCodes.map(code => ({ itemCode: code }))
      });
    }
    
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Stock Alerts
// ==========================================
const { STOCK_ALERT_PRESETS, getRuleStockItemsData, executeStockAlertRule, buildDateFilter } = require('../services/stockAlertService');

router.get('/stock-alerts/presets', (req, res) => {
  res.json(STOCK_ALERT_PRESETS);
});

router.get('/item-groups', async (req, res) => {
  try {
    const groups = await prisma.item.findMany({
      where: {
        parentGrp: { not: null }
      },
      select: { parentGrp: true },
      distinct: ['parentGrp'],
      orderBy: { parentGrp: 'asc' }
    });
    const uniqueGroups = groups.map(g => g.parentGrp).filter(Boolean);
    res.json(uniqueGroups);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/stock-alerts', async (req, res) => {
  try {
    const rules = await prisma.stockAlertRule.findMany({
      include: { 
        items: true,
        logs: {
          orderBy: { sentAt: 'desc' },
          take: 5
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(rules);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/stock-alerts/:id/logs', async (req, res) => {
  try {
    const logs = await prisma.stockAlertLog.findMany({
      where: { stockAlertRuleId: parseInt(req.params.id) },
      orderBy: { sentAt: 'desc' },
      take: 30
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/stock-alerts', async (req, res) => {
  try {
    const { 
      name, 
      whatsappNumber, 
      interval, 
      messageTemplate, 
      attachPdf, 
      dataDuration, 
      dateFrom, 
      dateTo, 
      itemCodes,
      triggerCondition,
      stockThreshold,
      dispatchMode,
      scheduleTime,
      selectedGroup,
      language,
      recipientRole,
      includeHealthSummary
    } = req.body;

    if (!name || !whatsappNumber) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const rule = await prisma.stockAlertRule.create({
      data: {
        name,
        whatsappNumber,
        interval: interval || 'DAILY',
        messageTemplate: messageTemplate || null,
        attachPdf: attachPdf !== undefined ? attachPdf : true,
        dataDuration: dataDuration || 'ALL',
        dateFrom: dateFrom ? new Date(dateFrom) : null,
        dateTo: dateTo ? new Date(dateTo) : null,
        triggerCondition: triggerCondition || 'ALL',
        stockThreshold: stockThreshold !== undefined ? parseFloat(stockThreshold) : 10,
        dispatchMode: dispatchMode || 'CONSOLIDATED',
        scheduleTime: scheduleTime || '20:30',
        selectedGroup: selectedGroup || null,
        language: language || 'MARATHI',
        recipientRole: recipientRole || 'OWNER',
        includeHealthSummary: includeHealthSummary !== undefined ? Boolean(includeHealthSummary) : true,
        items: (itemCodes && itemCodes.length > 0) ? {
          create: itemCodes.map(code => ({ itemCode: code }))
        } : undefined
      },
      include: { items: true, logs: true }
    });
    res.json(rule);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/stock-alerts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      name, 
      whatsappNumber, 
      interval, 
      messageTemplate, 
      attachPdf, 
      dataDuration, 
      dateFrom, 
      dateTo, 
      itemCodes,
      triggerCondition,
      stockThreshold,
      dispatchMode,
      scheduleTime,
      selectedGroup,
      language,
      recipientRole,
      includeHealthSummary
    } = req.body;
    
    if (!name || !whatsappNumber) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    await prisma.stockAlertItem.deleteMany({ where: { stockAlertRuleId: parseInt(id) } });

    const rule = await prisma.stockAlertRule.update({
      where: { id: parseInt(id) },
      data: {
        name,
        whatsappNumber,
        interval: interval || 'DAILY',
        messageTemplate: messageTemplate || null,
        attachPdf: attachPdf !== undefined ? attachPdf : true,
        dataDuration: dataDuration || 'ALL',
        dateFrom: dateFrom ? new Date(dateFrom) : null,
        dateTo: dateTo ? new Date(dateTo) : null,
        triggerCondition: triggerCondition || 'ALL',
        stockThreshold: stockThreshold !== undefined ? parseFloat(stockThreshold) : 10,
        dispatchMode: dispatchMode || 'CONSOLIDATED',
        scheduleTime: scheduleTime || '20:30',
        selectedGroup: selectedGroup || null,
        language: language || 'MARATHI',
        recipientRole: recipientRole || 'OWNER',
        includeHealthSummary: includeHealthSummary !== undefined ? Boolean(includeHealthSummary) : true,
        items: (itemCodes && itemCodes.length > 0) ? {
          create: itemCodes.map(code => ({ itemCode: code }))
        } : undefined
      },
      include: { items: true, logs: true }
    });
    res.json(rule);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/stock-alerts/:id', async (req, res) => {
  try {
    await prisma.stockAlertRule.delete({
      where: { id: parseInt(req.params.id) }
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/stock-alerts/:id/toggle', async (req, res) => {
  try {
    const { isActive } = req.body;
    const rule = await prisma.stockAlertRule.update({
      where: { id: parseInt(req.params.id) },
      data: { isActive },
      include: { items: true, logs: true }
    });
    res.json(rule);
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Stock alert rule not found' });
    }
    res.status(500).json({ error: err.message });
  }
});

router.get('/items', async (req, res) => {
  try {
    const items = await prisma.item.findMany({
      orderBy: { name: 'asc' }
    });
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/stock-alerts/:id/send-now', async (req, res) => {
  try {
    const rule = await prisma.stockAlertRule.findUnique({
      where: { id: parseInt(req.params.id) },
      include: { items: true }
    });

    if (!rule) return res.status(404).json({ error: 'Rule not found' });
    if (whatsappService.getStatus().status !== 'CONNECTED') {
      return res.status(400).json({ error: 'WhatsApp is not connected. Please connect WhatsApp first.' });
    }

    const result = await executeStockAlertRule(rule, prisma, whatsappService);
    res.json({ 
      success: true, 
      message: `Stock Alert dispatched successfully (${result.totalItems} items evaluated).`,
      result 
    });
  } catch (err) {
    console.error('Error dispatching stock alert:', err);
    res.status(500).json({ error: err.message });
  }
});

// Preview PDF generated for a Stock Alert Rule
router.get('/stock-alerts/:id/preview-pdf', async (req, res) => {
  const fs = require('fs');
  const { generateItemLedgerPdf, generateConsolidatedStockAlertPdf } = require('../services/pdfService');
  
  try {
    const numericId = parseInt(req.params.id, 10);
    if (isNaN(numericId)) return res.status(400).json({ error: 'Valid numeric stock alert rule ID is required' });

    const rule = await prisma.stockAlertRule.findUnique({
      where: { id: numericId },
      include: { items: true }
    });

    if (!rule) return res.status(404).json({ error: 'Rule not found' });

    let pdfBuffer = null;
    let filename = `Stock_Alert_${numericId}.pdf`;

    if (rule.dispatchMode === 'CONSOLIDATED') {
      const { itemsData, dateFilter } = await getRuleStockItemsData(rule, prisma);
      if (itemsData.length === 0) {
        // Fallback to demo item if no items matched filter
        const demoItem = await prisma.item.findFirst();
        if (demoItem) {
          itemsData.push({
            itemCode: demoItem.itemCode,
            name: demoItem.name,
            itemName: demoItem.name,
            mfg: demoItem.parentGrp || 'General',
            openingStock: demoItem.openingStock || 0,
            totalInward: 0,
            totalOutward: 0,
            closingBalance: demoItem.openingStock || 0,
            unit: 'PCS'
          });
        }
      }
      const result = await generateConsolidatedStockAlertPdf(rule, itemsData, dateFilter);
      pdfBuffer = result?.pdfBuffer || (result?.tmpPath && fs.existsSync(result.tmpPath) ? fs.readFileSync(result.tmpPath) : null);
      filename = `Consolidated_Stock_Digest_${(rule.name || 'Report').replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
      if (result?.tmpPath && fs.existsSync(result.tmpPath)) {
        try { fs.unlinkSync(result.tmpPath); } catch (_) {}
      }
    } else {
      // Individual Ledger PDF
      let itemCode = req.query.itemCode || rule.items[0]?.itemCode;
      if (!itemCode) {
        const firstItem = await prisma.item.findFirst();
        if (!firstItem) return res.status(400).json({ error: 'No catalog items found to generate PDF' });
        itemCode = firstItem.itemCode;
      }

      const item = await prisma.item.findUnique({ where: { itemCode } });
      if (!item) return res.status(404).json({ error: 'Item not found' });

      const dateFilter = buildDateFilter(rule);
      const vItems = await prisma.voucherItem.findMany({
        where: { itemCode },
        include: { voucher: true },
        orderBy: { voucher: { date: 'asc' } }
      });

      const result = await generateItemLedgerPdf(item, vItems, dateFilter);
      pdfBuffer = result?.pdfBuffer || (result?.tmpPath && fs.existsSync(result.tmpPath) ? fs.readFileSync(result.tmpPath) : null);
      filename = `Item_Ledger_${(item.itemCode || item.name || 'Report').replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
      if (result?.tmpPath && fs.existsSync(result.tmpPath)) {
        try { fs.unlinkSync(result.tmpPath); } catch (_) {}
      }
    }

    if (!pdfBuffer || !Buffer.isBuffer(pdfBuffer) || pdfBuffer.length === 0) {
      return res.status(500).json({ error: 'Failed to generate PDF file' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Content-Length', pdfBuffer.length);
    res.send(pdfBuffer);
  } catch (err) {
    console.error('Error rendering PDF preview:', err);
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Chatbot Settings
// ==========================================

router.get('/chatbot-settings', async (req, res) => {
  try {
    let settings = await prisma.chatbotSetting.findUnique({
      where: { id: 'ledger_bot' }
    });
    if (!settings) {
      settings = await prisma.chatbotSetting.create({
        data: { id: 'ledger_bot' }
      });
    }
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/chatbot-settings', async (req, res) => {
  try {
    const { isActive, triggerWords, messageTemplate, includePdf, dataDuration } = req.body;
    
    const settings = await prisma.chatbotSetting.upsert({
      where: { id: 'ledger_bot' },
      update: {
        isActive: isActive !== undefined ? isActive : undefined,
        triggerWords: triggerWords !== undefined ? triggerWords : undefined,
        messageTemplate: messageTemplate !== undefined ? messageTemplate : undefined,
        includePdf: includePdf !== undefined ? includePdf : undefined,
        dataDuration: dataDuration !== undefined ? dataDuration : undefined
      },
      create: {
        id: 'ledger_bot',
        isActive: isActive !== undefined ? isActive : true,
        triggerWords: triggerWords || 'ledger,balance,statement,my account',
        messageTemplate: messageTemplate || '*Hello {{name}}!* 👋\\nHere is your latest ledger summary.\\n\\n*Current Outstanding Balance:*\\n{{balanceText}}\\n\\n*Recent Transactions:*\\n{{recentTransactions}}\\n\\n_Thank you for your business!_\\n_This is an automated message._',
        includePdf: includePdf !== undefined ? includePdf : false,
        dataDuration: dataDuration || 'ALL'
      }
    });
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Chatbot Logs
// ==========================================

router.get('/chatbot-logs', async (req, res) => {
  try {
    const logs = await prisma.chatbotLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/chatbot-logs', async (req, res) => {
  try {
    await prisma.chatbotLog.deleteMany({});
    res.json({ success: true, message: 'All logs cleared' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// Multi-Level Chatbot Nodes & Automations API
// ==========================================

const DEFAULT_CHATBOT_NODES = [
  {
    title: 'Account Ledger & Outstanding Balance',
    triggerKey: '1',
    parentKey: null,
    actionType: 'LEDGER_SUMMARY',
    replyText: '*Hello {{name}}!* 👋\nHere is your latest ledger summary.\n\n*Current Outstanding Balance:*\n{{balanceText}}\n\n*Recent Transactions:*\n{{recentTransactions}}\n\n_Thank you for your business!_\n_Reply 0 to return to Main Menu._',
    sortOrder: 1,
    isActive: true
  },
  {
    title: 'Product Catalogue & Categories',
    triggerKey: '2',
    parentKey: null,
    actionType: 'SUB_MENU',
    replyText: '*📦 Product Catalogue Categories:*\n\n21. *Fertilisers & Plant Nutrition*\n22. *Seeds & Hybrids*\n23. *Pesticides & Crop Protection*\n24. *Drip & Micro Irrigation Equipment*\n\n_Reply with the category number (e.g. 21) or reply 0 to return to Main Menu._',
    sortOrder: 2,
    isActive: true
  },
  {
    title: 'Fertilisers & Plant Nutrition',
    triggerKey: '21',
    parentKey: '2',
    actionType: 'CATALOGUE_ITEMS',
    categoryTerms: 'fertiliser,fertilizer,urea,dap,potash,npk,ssp,mop,10-26-26,20-20-0',
    replyText: '*📦 Category: Fertilisers & Plant Nutrition*\n\n{{itemList}}\n\n_Reply 3 to search specific product stock, or reply 0 for Main Menu._',
    sortOrder: 1,
    isActive: true
  },
  {
    title: 'Seeds & Hybrids',
    triggerKey: '22',
    parentKey: '2',
    actionType: 'CATALOGUE_ITEMS',
    categoryTerms: 'seed,hybrid,cotton,soyabean,wheat,gram,chana,paddy',
    replyText: '*📦 Category: Seeds & Hybrids*\n\n{{itemList}}\n\n_Reply 3 to search specific product stock, or reply 0 for Main Menu._',
    sortOrder: 2,
    isActive: true
  },
  {
    title: 'Pesticides & Crop Protection',
    triggerKey: '23',
    parentKey: '2',
    actionType: 'CATALOGUE_ITEMS',
    categoryTerms: 'pesticide,insecticide,fungicide,herbicide,tonic',
    replyText: '*📦 Category: Pesticides & Crop Protection*\n\n{{itemList}}\n\n_Reply 3 to search specific product stock, or reply 0 for Main Menu._',
    sortOrder: 3,
    isActive: true
  },
  {
    title: 'Drip & Micro Irrigation',
    triggerKey: '24',
    parentKey: '2',
    actionType: 'CATALOGUE_ITEMS',
    categoryTerms: 'drip,pipe,lateral,sprinkler,filter,valve',
    replyText: '*📦 Category: Drip & Micro Irrigation*\n\n{{itemList}}\n\n_Reply 3 to search specific product stock, or reply 0 for Main Menu._',
    sortOrder: 4,
    isActive: true
  },
  {
    title: 'Check Stock Availability',
    triggerKey: '3',
    parentKey: null,
    actionType: 'STOCK_SEARCH',
    replyText: '*🔍 Stock Availability Search*\n\nPlease reply with the name of the product or item you want to search (e.g., *Urea*, *DAP*, *Cotton*, *Coragen*).\n\n_Reply 0 anytime to return to Main Menu._',
    sortOrder: 3,
    isActive: true
  },
  {
    title: 'Current Offers & Loyalty Points',
    triggerKey: '4',
    parentKey: null,
    actionType: 'LOYALTY_SUMMARY',
    replyText: '*⭐ Loyalty & Reward Summary*\n\nDear *{{name}}*,\n• *Reward Points Balance:* *{{points}} Points*\n• *Membership Tier:* *{{tier}}*\n• *Store Benefit:* Earn 1 Loyalty Point for every ₹100 spent!\n\n_Thank you for being a valued customer!_\n_Reply 0 to return to Main Menu._',
    sortOrder: 4,
    isActive: true
  },
  {
    title: 'Talk to Store Representative',
    triggerKey: '5',
    parentKey: null,
    actionType: 'SUPPORT_REQUEST',
    replyText: '*📞 Customer Representative Assist*\n\nThank you for reaching out! A representative from *{{shopName}}* has been notified of your inquiry and will contact you shortly on this number.\n\nStore Phone: *{{shopPhone}}*\nWorking Hours: *9:00 AM - 7:00 PM*\n\n_Reply 0 to return to Main Menu._',
    sortOrder: 5,
    isActive: true
  }
];

async function ensureDefaultChatbotNodes() {
  const count = await prisma.chatbotNode.count();
  if (count === 0) {
    for (const n of DEFAULT_CHATBOT_NODES) {
      await prisma.chatbotNode.create({ data: n });
    }
  }
}

router.get('/chatbot-nodes', async (req, res) => {
  try {
    await ensureDefaultChatbotNodes();
    const nodes = await prisma.chatbotNode.findMany({
      orderBy: [
        { sortOrder: 'asc' },
        { triggerKey: 'asc' }
      ]
    });
    res.json(nodes);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/chatbot-nodes', async (req, res) => {
  try {
    const { title, triggerKey, parentKey, actionType, replyText, categoryTerms, mediaUrl, isActive, sortOrder } = req.body;
    
    if (!title || !triggerKey) {
      return res.status(400).json({ error: 'Title and Trigger Key are required' });
    }

    const node = await prisma.chatbotNode.create({
      data: {
        title,
        triggerKey: triggerKey.trim().toLowerCase(),
        parentKey: parentKey ? parentKey.trim().toLowerCase() : null,
        actionType: actionType || 'TEXT_REPLY',
        replyText: replyText || '',
        categoryTerms: categoryTerms || null,
        mediaUrl: mediaUrl || null,
        isActive: isActive !== undefined ? isActive : true,
        sortOrder: parseInt(sortOrder) || 0
      }
    });

    res.json(node);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/chatbot-nodes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, triggerKey, parentKey, actionType, replyText, categoryTerms, mediaUrl, isActive, sortOrder } = req.body;

    const node = await prisma.chatbotNode.update({
      where: { id },
      data: {
        title: title !== undefined ? title : undefined,
        triggerKey: triggerKey !== undefined ? triggerKey.trim().toLowerCase() : undefined,
        parentKey: parentKey !== undefined ? (parentKey ? parentKey.trim().toLowerCase() : null) : undefined,
        actionType: actionType !== undefined ? actionType : undefined,
        replyText: replyText !== undefined ? replyText : undefined,
        categoryTerms: categoryTerms !== undefined ? categoryTerms : undefined,
        mediaUrl: mediaUrl !== undefined ? mediaUrl : undefined,
        isActive: isActive !== undefined ? isActive : undefined,
        sortOrder: sortOrder !== undefined ? parseInt(sortOrder) : undefined
      }
    });

    res.json(node);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/chatbot-nodes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.chatbotNode.delete({ where: { id } });
    res.json({ success: true, message: 'Chatbot node deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/chatbot-nodes/reset', async (req, res) => {
  try {
    await prisma.chatbotNode.deleteMany({});
    for (const n of DEFAULT_CHATBOT_NODES) {
      await prisma.chatbotNode.create({ data: n });
    }
    const nodes = await prisma.chatbotNode.findMany({
      orderBy: [
        { sortOrder: 'asc' },
        { triggerKey: 'asc' }
      ]
    });
    res.json({ success: true, message: 'Chatbot menu reset to default options', nodes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/chatbot-nodes/test-simulate', async (req, res) => {
  try {
    const { inputMsg } = req.body;
    const cleanText = (inputMsg || '').trim().toLowerCase();

    await ensureDefaultChatbotNodes();
    const nodes = await prisma.chatbotNode.findMany({ where: { isActive: true } });

    // Match node by trigger key
    const matchedNode = nodes.find(n => n.triggerKey === cleanText);

    if (!matchedNode) {
      // Return Main Menu response simulation
      const rootNodes = nodes.filter(n => !n.parentKey).sort((a,b) => a.sortOrder - b.sortOrder);
      const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
      let menuText = `*Welcome to ${syncSettings?.shopName || 'BusySync Business'}!*\n\nPlease select an option by replying with a number:\n\n`;
      rootNodes.forEach(rn => {
        menuText += `${rn.triggerKey}️⃣ *${rn.title}*\n`;
      });
      menuText += `\n_Reply with a number or key. Reply 0 anytime to return to Main Menu._`;
      
      return res.json({
        simulated: true,
        type: 'MAIN_MENU',
        matchedNode: null,
        replyText: menuText
      });
    }

    let replyText = matchedNode.replyText || '';

    if (matchedNode.actionType === 'SUB_MENU') {
      const childNodes = nodes.filter(n => n.parentKey === matchedNode.triggerKey).sort((a,b) => a.sortOrder - b.sortOrder);
      replyText = `*📦 ${matchedNode.title}:*\n\n`;
      childNodes.forEach(cn => {
        replyText += `${cn.triggerKey}. *${cn.title}*\n`;
      });
      replyText += `\n_Reply with the category number (e.g. ${childNodes[0]?.triggerKey || '21'}) or reply 0 to return to Main Menu._`;
    } else if (matchedNode.actionType === 'LEDGER_SUMMARY') {
      replyText = replyText.replace(/{{name}}/g, 'Sample Customer (Demonstration)');
      replyText = replyText.replace(/{{balanceText}}/g, '₹ 4,500.00 (Dr)');
      replyText = replyText.replace(/{{recentTransactions}}/g, '📅 04 Aug 2026: Sales Invoice - ₹ 4,500.00');
    } else if (matchedNode.actionType === 'LOYALTY_SUMMARY') {
      replyText = replyText.replace(/{{name}}/g, 'Sample Customer');
      replyText = replyText.replace(/{{points}}/g, '250');
      replyText = replyText.replace(/{{tier}}/g, 'Gold Member');
    } else if (matchedNode.actionType === 'SUPPORT_REQUEST') {
      replyText = replyText.replace(/{{shopName}}/g, 'Sample Store');
      replyText = replyText.replace(/{{shopPhone}}/g, '');
    } else if (matchedNode.actionType === 'CATALOGUE_ITEMS') {
      replyText = replyText.replace(/{{itemList}}/g, '• *Urea Fertilizer 50kg* - Stock: 120\n• *DAP 18-46-0* - Stock: 85');
    }

    res.json({
      simulated: true,
      type: matchedNode.actionType,
      matchedNode,
      replyText
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/whatsapp/diagnose/:phone', async (req, res) => {
  try {
    const rawPhone = req.params.phone;
    const formatted = whatsappService.formatNumber(rawPhone);
    const diag = {
      phone: rawPhone,
      formatted,
      status: whatsappService.status,
      hasClient: Boolean(whatsappService.client),
      hasPupPage: Boolean(whatsappService.client?.pupPage),
    };

    if (whatsappService.client?.pupPage) {
      diag.evaluate = await whatsappService.client.pupPage.evaluate(async (targetId) => {
        const out = {};
        try {
          const widFactory = window.require('WAWebWidFactory');
          const targetWid = widFactory.createWid(targetId);
          out.wid = targetWid ? targetWid._serialized : null;

          const queryJob = window.require('WAWebQueryExistsJob');
          if (queryJob && queryJob.queryWidExists) {
            const qRes = await queryJob.queryWidExists(targetWid).catch(e => ({ err: e.message }));
            out.queryRes = qRes;
            if (qRes && qRes.wid) {
              out.resolvedWid = qRes.wid._serialized;
            }
          }

          // Test WWebJS.getChat & sendMessage
          if (window.WWebJS && window.WWebJS.getChat) {
            try {
              const chat = await window.WWebJS.getChat(targetId, { getAsModel: false });
              out.chatFound = Boolean(chat);
              out.chatId = chat?.id?._serialized;

              if (chat && window.WWebJS.sendMessage) {
                try {
                  const sendRes = await window.WWebJS.sendMessage(chat, 'BusySync Test Connection Ping', { sendSeen: false });
                  out.sendResult = Boolean(sendRes);
                  out.sendMsgId = sendRes?.id?._serialized;
                } catch (sendErr) {
                  out.sendError = sendErr.message || String(sendErr);
                }
              }
            } catch (err) {
              out.getChatError = err.message || String(err);
            }
          }

        } catch (e) {
          out.evalError = e.message || String(e);
        }
        return out;
      }, formatted);
    }

    res.json(diag);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/whatsapp/screenshot', async (req, res) => {
  try {
    if (!whatsappService.client?.pupPage) {
      return res.status(400).json({ error: 'No pupPage available' });
    }
    const screenshotBuf = await whatsappService.client.pupPage.screenshot({ type: 'png' });
    const screenPath = path.resolve(__dirname, '../../uploads/whatsapp_screen.png');
    fs.writeFileSync(screenPath, screenshotBuf);

    const info = await whatsappService.client.pupPage.evaluate(() => {
      const conn = window.require ? window.require('WAWebConnModel')?.Conn?.serialize?.() : null;
      const me = window.require ? window.require('WAWebUserPrefsMeUser')?.getMaybeMePnUser?.() || window.require('WAWebUserPrefsMeUser')?.getMaybeMeLidUser?.() : null;
      const chats = window.require ? window.require('WAWebCollections')?.Chat?.models?.map(c => ({ id: c.id?._serialized, name: c.name, formattedTitle: c.formattedTitle, unreadCount: c.unreadCount })) : [];
      
      const modalElements = [];
      document.querySelectorAll('button, div[role="button"], span[role="button"], div[aria-modal="true"]').forEach(el => {
        modalElements.push({
          tag: el.tagName,
          text: (el.innerText || el.textContent || '').trim().slice(0, 50),
          classes: el.className,
          role: el.getAttribute('role')
        });
      });

      // Try finding and clicking the continue button directly
      const continueBtn = Array.from(document.querySelectorAll('button, div[role="button"]')).find(el => (el.innerText || el.textContent || '').trim().toLowerCase().includes('continue'));
      let clicked = false;
      if (continueBtn) {
        continueBtn.click();
        continueBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
        clicked = true;
      }

      return {
        url: window.location.href,
        title: document.title,
        bodyText: document.body?.innerText?.slice(0, 500),
        conn,
        me,
        chatsCount: chats?.length || 0,
        recentChats: chats?.slice(0, 10) || [],
        clickedContinue: clicked,
        modalElements: modalElements.slice(0, 10)
      };
    }).catch(e => ({ evalError: e.message }));

    res.json({
      success: true,
      screenshotSaved: screenPath,
      info
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/whatsapp/inspect-chat/:phone', async (req, res) => {
  try {
    const rawPhone = req.params.phone;
    const formatted = whatsappService.formatNumber(rawPhone);
    if (!whatsappService.client?.pupPage) {
      return res.status(400).json({ error: 'No pupPage available' });
    }

    const chatData = await whatsappService.client.pupPage.evaluate(async (targetId) => {
      const collections = window.require ? window.require('WAWebCollections') : null;
      const widFactory = window.require ? window.require('WAWebWidFactory') : null;
      const queryJob = window.require ? window.require('WAWebQueryExistsJob') : null;
      
      const targetWid = widFactory.createWid(targetId);
      let queryRes = null;
      if (queryJob && queryJob.queryWidExists) {
        queryRes = await queryJob.queryWidExists(targetWid).catch(e => ({ err: e.message }));
      }

      let chat = collections?.Chat?.get(targetWid);
      if (!chat && queryRes?.wid) {
        chat = collections?.Chat?.get(queryRes.wid);
      }

      if (!chat && window.WWebJS?.getChat) {
        chat = await window.WWebJS.getChat(targetId, { getAsModel: false });
      }

      const msgs = chat?.msgs?._models || chat?.msgs?.models || [];
      const msgList = [];
      for (const m of msgs.slice(-10)) {
        msgList.push({
          id: m.id?._serialized,
          to: m.to?._serialized || m.to,
          from: m.from?._serialized || m.from,
          fromMe: m.fromMe || m.id?.fromMe,
          ack: m.ack,
          ackMeaning: m.ack === -1 ? 'PENDING' : m.ack === 0 ? 'CLOCK/UNSENT' : m.ack === 1 ? 'SENT (Single Tick)' : m.ack === 2 ? 'DELIVERED (Double Tick)' : m.ack === 3 ? 'READ (Blue Tick)' : `STATUS_${m.ack}`,
          type: m.type,
          body: m.body || m.caption,
          t: m.t ? new Date(m.t * 1000).toLocaleString() : null
        });
      }

      const conn = window.require ? window.require('WAWebConnModel')?.Conn : null;
      const stream = window.require ? window.require('WAWebStreamModel')?.Stream : null;
      const socket = window.require ? window.require('WAWebSocketModel')?.Socket : null;

      return {
        targetId,
        queryRes,
        chatId: chat?.id?._serialized,
        chatName: chat?.name || chat?.formattedTitle,
        unreadCount: chat?.unreadCount,
        messageCount: msgs.length,
        connState: {
          connState: conn?.state,
          connStatus: conn?.status,
          isAuthenticated: conn?.isAuthenticated,
          isRegistered: conn?.isRegistered,
          platform: conn?.platform,
          phoneAuthed: conn?.phoneAuthed,
          streamMode: stream?.mode,
          streamState: stream?.state
        },
        messages: msgList
      };
    }, formatted);

    res.json(chatData);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/chatbot-nodes/test-send-whatsapp', async (req, res) => {
  try {
    const { phone, inputMsg } = req.body;
    if (!phone) {
      return res.status(400).json({ error: 'Mobile number is required for testing WhatsApp dispatch' });
    }

    if (whatsappService.status !== 'CONNECTED') {
      return res.status(400).json({ error: 'WhatsApp client is not connected. Please scan QR code in Connection & Session tab first.' });
    }

    const cleanText = (inputMsg || 'hi').trim().toLowerCase();
    await ensureDefaultChatbotNodes();
    const nodes = await prisma.chatbotNode.findMany({ where: { isActive: true } });
    const matchedNode = nodes.find(n => n.triggerKey === cleanText);

    let replyText = '';
    if (!matchedNode) {
      const rootNodes = nodes.filter(n => !n.parentKey).sort((a,b) => a.sortOrder - b.sortOrder);
      const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
      replyText = `*[TEST BOT MESSAGE]* 🤖\n*Welcome to ${syncSettings?.shopName || 'BusySync Business'}!*\n\nPlease select an option by replying with a number:\n\n`;
      rootNodes.forEach(rn => {
        replyText += `${rn.triggerKey}️⃣ *${rn.title}*\n`;
      });
      replyText += `\n_Reply with a number or key. Reply 0 anytime to return to Main Menu._`;
    } else {
      replyText = matchedNode.replyText || matchedNode.title;
      if (matchedNode.actionType === 'SUB_MENU') {
        const childNodes = nodes.filter(n => n.parentKey === matchedNode.triggerKey).sort((a,b) => a.sortOrder - b.sortOrder);
        replyText = `*[TEST BOT MESSAGE]* 🤖\n*📦 ${matchedNode.title}:*\n\n`;
        childNodes.forEach(cn => {
          replyText += `${cn.triggerKey}. *${cn.title}*\n`;
        });
        replyText += `\n_Reply with the category number (e.g. ${childNodes[0]?.triggerKey || '21'}) or reply 0 to return to Main Menu._`;
      } else {
        const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } });
        replyText = replyText.replace(/{{name}}/g, 'Valued Customer');
        replyText = replyText.replace(/{{balanceText}}/g, '₹ 0.00');
        replyText = replyText.replace(/{{recentTransactions}}/g, 'No recent dues.');
        replyText = replyText.replace(/{{points}}/g, '100');
        replyText = replyText.replace(/{{tier}}/g, 'Standard Member');
        replyText = replyText.replace(/{{shopName}}/g, syncSettings?.shopName || 'BusySync Business');
        replyText = replyText.replace(/{{shopPhone}}/g, syncSettings?.shopPhone || '');
        replyText = replyText.replace(/{{itemList}}/g, '• *Urea 50kg* - Stock: 100\n• *DAP 50kg* - Stock: 50');
        replyText = `*[TEST BOT MESSAGE]* 🤖\n\n${replyText}`;
      }
    }

    await whatsappService.sendMessage(phone, replyText);
    res.json({ success: true, message: `Test bot message successfully dispatched to ${phone}`, replyText });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});



// Direct Send WhatsApp Message (used by Smart Reminders, CRM, and Media Bridge)
router.post('/send-whatsapp', async (req, res) => {
  try {
    const { phone, message, mediaUrl, accountCode, type, source, skipFooter, noFooter } = req.body;
    if (!phone || (!message && !mediaUrl)) {
      return res.status(400).json({ error: 'Phone and message or mediaUrl are required' });
    }

    const skipMediaFooter = String(type || '').toLowerCase() === 'promo' ||
                           skipFooter === true ||
                           noFooter === true ||
                           String(source || '').toUpperCase() === 'PROMO_MEDIA';

    const dispatchType = skipMediaFooter ? (type || 'PROMO_MEDIA') : (type || 'PAYMENT_REMINDER');
    const sendOptions = {
      skipFooter: skipMediaFooter,
      skipMediaFooter,
      source: source || (skipMediaFooter ? 'PROMO_MEDIA' : 'CRM')
    };

    if (skipMediaFooter) {
      console.log(`[CRM] Incoming WhatsApp dispatch request (Type: ${dispatchType}, SkipFooter: true)`);
    }

    if (whatsappService.getStatus().status !== 'CONNECTED') {
      const queued = await whatsappService.queueOfflineMessage({
        phone,
        message: message || '',
        mediaUrl: mediaUrl || null,
        type: dispatchType,
        options: sendOptions
      });
      return res.json({ success: true, queued: true, message: 'WhatsApp offline. Message queued for automatic dispatch.' });
    }

    if (mediaUrl) {
      await whatsappService.sendMediaMessage(phone, mediaUrl, message || '', dispatchType, sendOptions);
    } else {
      await whatsappService.sendMessage(phone, message, dispatchType, sendOptions);
    }

    if (accountCode) {
      try {
        await prisma.account.updateMany({
          where: { masterCode: accountCode },
          data: { lastReminderSentAt: new Date() }
        });
      } catch  {}
    }

    res.json({ success: true, message: 'WhatsApp message sent successfully' });
  } catch (err) {
    console.error('Error sending WhatsApp message:', err);
    res.status(500).json({ error: err.message });
  }
});

// Send custom PDF via WhatsApp
router.post('/whatsapp/send-pdf', upload.single('pdf'), async (req, res) => {
  try {
    const { phone, message } = req.body;
    const file = req.file;
    if (!phone || !file) {
      if (file && fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(400).json({ error: 'Phone and PDF file are required' });
    }
    
    if (whatsappService.getStatus().status !== 'CONNECTED') {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(400).json({ error: 'WhatsApp is not connected' });
    }

    // Rename file to have .pdf extension for whatsapp
    const pdfPath = file.path + '.pdf';
    fs.renameSync(file.path, pdfPath);

    await whatsappService.sendMediaMessage(phone, pdfPath, message || '', 'ANALYTICS_SHARE');
    
    if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
    
    res.json({ success: true });
  } catch (err) {
    console.error('Error sending PDF via WhatsApp:', err);
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    if (req.file && fs.existsSync(req.file.path + '.pdf')) fs.unlinkSync(req.file.path + '.pdf');
    res.status(500).json({ error: err.message });
  }
});

// GET active reminder rules
router.get('/reminders/rules', async (req, res) => {
  try {
    const rules = await prisma.paymentReminderRule.findMany({
      include: { accounts: true },
      orderBy: { createdAt: 'desc' }
    });
    res.json(rules);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST simulate/preview dynamic receivables targets
router.post('/reminders/rules/simulate-targets', async (req, res) => {
  try {
    const { minDueAmount = 0, excludedGroups = '', excludedAccounts = '', ruleMode = 'DYNAMIC_RECEIVABLES', accounts = [] } = req.body;
    
    const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
    const { resolveCompanyAndFy } = require('../utils/companyHelper');
    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const allowedFyIds = resolved.companyFyIds;
    const allPartiesMap = await calculateOutstandingBalances(prisma, resolved.companyId, allowedFyIds);

    const allDbAccounts = await prisma.account.findMany({
      where: resolved.companyId ? { companyId: resolved.companyId } : {}
    });
    const groupExclusions = new Set(String(excludedGroups || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
    const accountExclusions = new Set(String(excludedAccounts || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));

    let totalDueParties = 0;
    let excludedByGroup = 0;
    let excludedByParty = 0;
    let eligibleParties = [];

    if (ruleMode === 'DYNAMIC_RECEIVABLES') {
      allDbAccounts.forEach(acc => {
        const outInfo = allPartiesMap[acc.masterCode] || allPartiesMap[acc.name] || {};
        const bal = outInfo.balance || Math.abs(acc.openingBal || 0);

        if (bal >= Number(minDueAmount || 0) && bal > 0.01) {
          totalDueParties++;
          const grpKey = String(acc.parentGrp || '').trim().toLowerCase();
          const accKey = String(acc.masterCode || '').trim().toLowerCase();

          if (grpKey && groupExclusions.has(grpKey)) {
            excludedByGroup++;
          } else if (accKey && accountExclusions.has(accKey)) {
            excludedByParty++;
          } else {
            eligibleParties.push({
              accountCode: acc.masterCode,
              partyName: acc.name,
              parentGrp: acc.parentGrp,
              mobileNo: acc.mobileNo || '',
              balance: bal,
              lastReminderSentAt: acc.lastReminderSentAt
            });
          }
        }
      });
    } else {
      (accounts || []).forEach(acc => {
        const outInfo = allPartiesMap[acc.accountCode] || allPartiesMap[acc.partyName] || {};
        const bal = outInfo.balance || 0;
        eligibleParties.push({
          accountCode: acc.accountCode,
          partyName: acc.partyName,
          mobileNo: acc.mobileNo || '',
          balance: bal
        });
      });
      totalDueParties = eligibleParties.length;
    }

    res.json({
      success: true,
      summary: {
        totalDueParties,
        excludedByGroup,
        excludedByParty,
        eligibleCount: eligibleParties.length,
        eligibleParties: eligibleParties.slice(0, 100) // Return first 100 for preview
      }
    });
  } catch (error) {
    console.error('Error simulating reminder targets:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST create/update reminder rule
router.post('/reminders/rules', async (req, res) => {
  try {
    const {
      id,
      name,
      ruleMode = 'DYNAMIC_RECEIVABLES',
      minDueAmount = 0,
      frequency = 'WEEKLY',
      dayOfWeek = 1,
      dayOfMonth = 1,
      excludedGroups = '',
      excludedAccounts = '',
      throttleDays = 7,
      messageTemplate,
      attachPdf = false,
      isActive = true,
      accounts = []
    } = req.body;
    
    if (!name || !frequency) {
      return res.status(400).json({ error: 'Rule name and frequency are required.' });
    }

    const payload = {
      name,
      ruleMode: String(ruleMode || 'DYNAMIC_RECEIVABLES'),
      minDueAmount: Number(minDueAmount || 0),
      frequency: String(frequency || 'WEEKLY'),
      dayOfWeek: Number(dayOfWeek || 1),
      dayOfMonth: Number(dayOfMonth || 1),
      excludedGroups: String(excludedGroups || ''),
      excludedAccounts: String(excludedAccounts || ''),
      throttleDays: Number(throttleDays || (frequency === 'MONTHLY' ? 30 : 7)),
      messageTemplate: messageTemplate || '',
      attachPdf: !!attachPdf,
      useInteractiveButtons: req.body.useInteractiveButtons !== false,
      sendTimeOptimization: req.body.sendTimeOptimization !== false,
      applyLateFee: !!req.body.applyLateFee,
      isActive: isActive !== false
    };

    let rule;
    if (id) {
      rule = await prisma.paymentReminderRule.update({
        where: { id: parseInt(id) },
        data: {
          ...payload,
          accounts: {
            deleteMany: {},
            create: (accounts || []).map(a => ({ accountCode: a.accountCode, partyName: a.partyName, mobileNo: a.mobileNo || '' }))
          }
        },
        include: { accounts: true }
      });
    } else {
      rule = await prisma.paymentReminderRule.create({
        data: {
          ...payload,
          accounts: {
            create: (accounts || []).map(a => ({ accountCode: a.accountCode, partyName: a.partyName, mobileNo: a.mobileNo || '' }))
          }
        },
        include: { accounts: true }
      });
    }

    res.json(rule);
  } catch (error) {
    console.error('Error saving reminder rule:', error);
    res.status(500).json({ error: error.message });
  }
});

// DELETE remove reminder rule
router.delete('/reminders/rules/:id', async (req, res) => {
  try {
    await prisma.paymentReminderRule.delete({
      where: { id: parseInt(req.params.id) }
    });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT toggle active status
router.put('/reminders/rules/:id/toggle', async (req, res) => {
  try {
    const rule = await prisma.paymentReminderRule.update({
      where: { id: parseInt(req.params.id) },
      data: { isActive: req.body.isActive }
    });
    res.json(rule);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST test reminder rule
router.post('/reminders/rules/:id/test', async (req, res) => {
  try {
    const body = req.body || req.parsedBody || {};
    const testPhoneNumber = body.testPhoneNumber || body.phone || body.mobileNo;
    if (!testPhoneNumber) {
      return res.status(400).json({ error: 'Please enter a valid test phone number.' });
    }
    const rule = await prisma.paymentReminderRule.findUnique({ where: { id: parseInt(req.params.id) } });
    if (!rule) return res.status(404).json({ error: 'Rule not found' });
    
    let message = rule.messageTemplate || `Dear {{partyName}},\n\nThis is an automated gentle reminder that your account currently has an outstanding balance of *{{balance}}*.\n\nPlease arrange for the payment at your earliest convenience to clear your dues.\n\nThank you for your business!`;
    message = message.replace(/{{partyName}}/g, 'Test Party').replace(/{{balance}}/g, '₹50,000.00').replace(/{{dueDate}}/g, new Date().toLocaleDateString('en-IN'));
    
    await whatsappService.sendMessage(testPhoneNumber, message, 'PAYMENT_REMINDER');
    res.json({ success: true, message: 'Test reminder sent!' });
  } catch (error) {
    console.error('Error testing payment reminder rule:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST send reminder rule now (Safely Enqueues into Anti-Ban Queue)
router.post('/reminders/rules/:id/send-now', async (req, res) => {
  try {
    const rule = await prisma.paymentReminderRule.findUnique({
      where: { id: parseInt(req.params.id) },
      include: { accounts: true }
    });
    if (!rule) return res.status(404).json({ error: 'Rule not found' });
    
    const { calculateOutstandingBalances } = require('../utils/outstandingHelper');
    const { resolveCompanyAndFy } = require('../utils/companyHelper');
    const resolved = await resolveCompanyAndFy(prisma, req.body, req);
    const allowedFyIds = resolved.companyFyIds;
    const allPartiesMap = await calculateOutstandingBalances(prisma, resolved.companyId, allowedFyIds);

    const groupExclusions = new Set(String(rule.excludedGroups || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
    const accountExclusions = new Set(String(rule.excludedAccounts || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
    const throttleMs = (Number(rule.throttleDays) || 7) * 24 * 60 * 60 * 1000;
    const now = Date.now();
    const isForce = req.body?.force === true;

    let targetAccounts = [];

    if (rule.ruleMode === 'DYNAMIC_RECEIVABLES') {
      const allDbAccounts = await prisma.account.findMany({
        where: resolved.companyId ? { companyId: resolved.companyId } : {}
      });
      allDbAccounts.forEach(acc => {
        const outInfo = allPartiesMap[acc.masterCode] || allPartiesMap[acc.name] || {};
        const bal = outInfo.balance || Math.abs(acc.openingBal || 0);

        if (bal >= (rule.minDueAmount || 1) && acc.mobileNo) {
          const grpKey = String(acc.parentGrp || '').trim().toLowerCase();
          const accKey = String(acc.masterCode || '').trim().toLowerCase();

          // Check exclusions
          if (grpKey && groupExclusions.has(grpKey)) return;
          if (accKey && accountExclusions.has(accKey)) return;

          // Check Throttling (Don't spam if sent recently)
          if (!isForce && acc.lastReminderSentAt) {
            const lastSentTime = new Date(acc.lastReminderSentAt).getTime();
            if (now - lastSentTime < throttleMs) return;
          }

          targetAccounts.push({
            accountCode: acc.masterCode,
            partyName: acc.name,
            mobileNo: acc.mobileNo,
            balance: bal
          });
        }
      });
    } else {
      for (const acc of rule.accounts) {
        const outInfo = allPartiesMap[acc.accountCode] || allPartiesMap[acc.partyName] || {};
        const bal = outInfo.balance || 0;
        if (bal > 0.01 && acc.mobileNo) {
          targetAccounts.push({
            accountCode: acc.accountCode,
            partyName: acc.partyName,
            mobileNo: acc.mobileNo,
            balance: bal
          });
        }
      }
    }

    if (targetAccounts.length === 0) {
      return res.json({ success: true, queuedCount: 0, message: 'No eligible parties found (either below threshold, excluded, or already reminded within throttle window).' });
    }

    let queuedCount = 0;
    const defaultTemplate = `Dear {{partyName}},\n\nThis is an automated gentle reminder that your account currently has an outstanding balance of *{{balance}}*.\n\nPlease arrange for the payment at your earliest convenience to clear your dues.\n\nThank you for your business!`;
    const templateToUse = rule.messageTemplate || defaultTemplate;

    for (const acc of targetAccounts) {
      const formattedBalance = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(acc.balance);
      const dueDateStr = new Date(now + 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN');
      
      const message = templateToUse
        .replace(/{{partyName}}/g, acc.partyName)
        .replace(/{{balance}}/g, formattedBalance)
        .replace(/{{dueDate}}/g, dueDateStr);

      let tmpPath = null;
      if (rule.attachPdf) {
        try {
          const dashboardRoutes = require('./dashboardRoutes');
          const { generatePartyLedgerPdf } = require('../services/pdfService');
          
          const ledgerResult = await dashboardRoutes.fetchPartyLedgerData({
            accountCode: acc.accountCode,
            partyName: acc.partyName,
            mobileNo: acc.mobileNo
          });
          let { pdfBuffer } = await generatePartyLedgerPdf(
            ledgerResult.partyName || acc.partyName,
            ledgerResult.mobileNo || acc.mobileNo,
            ledgerResult.address || '',
            ledgerResult.ledger || [],
            {
              openingBalance: ledgerResult.openingBalance,
              totalDebit: ledgerResult.totalDebit,
              totalCredit: ledgerResult.totalCredit,
              closingBalance: ledgerResult.closingBalance
            },
            ledgerResult.aadharNo || ''
          );
          if (pdfBuffer && pdfBuffer.length > 0) {
            const tempDir = require('os').tmpdir();
            tmpPath = path.join(tempDir, `Ledger_${Date.now()}.pdf`);
            fs.writeFileSync(tmpPath, pdfBuffer);
          }
        } catch (e) {
          console.error('CRON: Error generating party ledger PDF for manual payment reminder:', e);
        }
      }

      // Queue into Anti-Ban Queue via queueOfflineMessage
      await whatsappService.queueOfflineMessage({
        phone: acc.mobileNo,
        message: message,
        mediaUrl: tmpPath,
        customerName: acc.partyName,
        accountCode: acc.accountCode,
        type: 'PAYMENT_REMINDER'
      });
      
      if (tmpPath && require('fs').existsSync(tmpPath)) {
        try { require('fs').unlinkSync(tmpPath); } catch  {}
      }
      queuedCount++;
    }

    // Update Rule lastSentAt
    await prisma.paymentReminderRule.update({
      where: { id: rule.id },
      data: { lastSentAt: new Date() }
    });

    // Trigger Anti-Ban Queue Dispatcher in background
    setTimeout(() => {
      whatsappService.processScheduledMessages().catch(e => console.error('Background Anti-Ban Queue Trigger Error:', e));
    }, 500);

    res.json({
      success: true,
      queuedCount,
      message: `Successfully queued ${queuedCount} reminders into Anti-Ban Queue. Messages will be dispatched one-by-one with smart delays.`
    });
  } catch (error) {
    console.error('Error queuing reminder rule now:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST send one-off payment reminder
router.post('/whatsapp/send-payment-reminder', async (req, res) => {
  try {
    const { mobileNo, partyName, balance } = req.body;
    if (!mobileNo) return res.status(400).json({ error: 'No mobile number provided.' });
    
    // Format currency
    const formattedBalance = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(balance);
    const message = `Dear ${partyName},\n\nThis is a gentle reminder that your account currently has an outstanding balance of *${formattedBalance}*.\n\nPlease arrange for the payment at your earliest convenience to clear your dues.\n\nThank you for your business!`;

    await whatsappService.sendMessage(mobileNo, message, 'PAYMENT_REMINDER');
    res.json({ success: true, message: 'Reminder sent!' });
  } catch (error) {
    console.error('Error sending payment reminder:', error);
    res.status(500).json({ error: error.message });
  }
});

// --- WhatsApp Group Management ---

// GET all WhatsApp Groups
router.get('/whatsapp/groups', async (req, res) => {
  try {
    const groups = await whatsappService.getGroups();
    res.json(Array.isArray(groups) ? groups : []);
  } catch  {
    res.json([]);
  }
});

// --- Helper functions for BusySync Customer Phone Mapping & Formatting ---

function extractClean10DigitNumbers(raw) {
  if (!raw) return [];
  const text = String(raw).trim();
  const found = new Set();
  const digits = text.replace(/[^0-9]/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    found.add(digits);
  }
  const regex = /(?:(?:\+|0{0,2})91[\s-]*)?([6-9]\d{9})\b/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match[1]) found.add(match[1]);
  }
  if (found.size === 0 && digits.length >= 10) {
    const last10 = digits.slice(-10);
    if (/^[6-9]/.test(last10)) {
      found.add(last10);
    }
  }
  return Array.from(found);
}

function cleanVillageName(village) {
  if (!village) return '';
  let clean = String(village).trim();
  clean = clean.replace(/^(?:at\s*post|at\s*po|at\s*\/?\s*post|at\.?\s*post\.?|at\.?|post\.?|tah\.?|dist\.?|tal\.?)\s*[:.-]?\s*/i, '').trim();
  if (clean.includes(',')) clean = clean.split(',')[0].trim();
  if (clean.includes('-')) clean = clean.split('-')[0].trim();
  if (clean.includes('/')) clean = clean.split('/')[0].trim();
  return clean;
}

function formatBusyNameVillage(name, village) {
  let cleanName = (name || '').trim();
  if (!cleanName) return '';

  // Clean double commas or spaces around comma: "Name , Village" -> "Name, Village"
  cleanName = cleanName.replace(/\s*,\s*/g, ', ');

  const cleanVillage = cleanVillageName(village);
  if (!cleanVillage) {
    return cleanName;
  }

  const nameLower = cleanName.toLowerCase();
  const villageLower = cleanVillage.toLowerCase();

  // If name already contains village (e.g. "Akash Kashiwar, Virshi"), don't duplicate
  if (nameLower.includes(villageLower)) {
    return cleanName;
  }

  return `${cleanName}, ${cleanVillage}`;
}

// Group Suffix Formatting Engine
function applyGroupSuffix(baseName, suffix, format = 'DASH') {
  if (!suffix || !String(suffix).trim()) return baseName;
  const cleanSuffix = String(suffix).trim();
  const cleanBase = String(baseName || '').trim();

  // If already ends with suffix, don't duplicate
  if (cleanBase.toLowerCase().endsWith(cleanSuffix.toLowerCase())) {
    return cleanBase;
  }

  switch (format) {
    case 'PARENTHESIS':
      return `${cleanBase} (${cleanSuffix})`;
    case 'COMMA':
      return `${cleanBase}, ${cleanSuffix}`;
    case 'PIPE':
      return `${cleanBase} | ${cleanSuffix}`;
    case 'DASH':
    default:
      return `${cleanBase} - ${cleanSuffix}`;
  }
}

function resolveGroupSuffix(groupId, groupName, groupSuffixMap = {}, defaultSuffix = '') {
  if (groupId && groupSuffixMap && groupSuffixMap[groupId] && String(groupSuffixMap[groupId]).trim()) {
    return String(groupSuffixMap[groupId]).trim();
  }
  if (defaultSuffix && String(defaultSuffix).trim()) {
    return String(defaultSuffix).trim();
  }
  if (groupName) {
    let clean = String(groupName)
      .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
      .replace(/[()[\]{}]/g, '')
      .trim();
    if (clean) return clean.slice(0, 25).trim();
  }
  return '';
}

// Group Prefix Formatting Engine
function applyGroupPrefix(baseName, prefix, format = 'DASH') {
  if (!prefix || !String(prefix).trim()) return baseName;
  const cleanPrefix = String(prefix).trim();
  const cleanBase = String(baseName || '').trim();

  // If already starts with prefix, don't duplicate
  if (cleanBase.toLowerCase().startsWith(cleanPrefix.toLowerCase())) {
    return cleanBase;
  }

  switch (format) {
    case 'BRACKET':
      return `[${cleanPrefix}] ${cleanBase}`;
    case 'COLON':
      return `${cleanPrefix}: ${cleanBase}`;
    case 'SPACE':
      return `${cleanPrefix} ${cleanBase}`;
    case 'DASH':
    default:
      return `${cleanPrefix} - ${cleanBase}`;
  }
}

function resolveGroupPrefix(groupId, groupName, groupPrefixMap = {}, defaultPrefix = '', customStaticPrefix = '') {
  if (groupId && groupPrefixMap && groupPrefixMap[groupId] && String(groupPrefixMap[groupId]).trim()) {
    return String(groupPrefixMap[groupId]).trim();
  }
  if (customStaticPrefix && String(customStaticPrefix).trim()) {
    return String(customStaticPrefix).trim();
  }
  if (defaultPrefix && String(defaultPrefix).trim()) {
    return String(defaultPrefix).trim();
  }
  if (groupName) {
    let clean = String(groupName)
      .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
      .replace(/[()[\]{}]/g, '')
      .trim();
    if (clean) return clean.slice(0, 25).trim();
  }
  return '';
}

// Master Name Formatter with optional Prefix and Suffix
function applyAffixes(baseName, { prefix = '', prefixFormat = 'DASH', prependPrefix = false, suffix = '', suffixFormat = 'DASH', appendSuffix = false } = {}) {
  let result = String(baseName || '').trim();
  if (prependPrefix && prefix) {
    result = applyGroupPrefix(result, prefix, prefixFormat);
  }
  if (appendSuffix && suffix) {
    result = applyGroupSuffix(result, suffix, suffixFormat);
  }
  return result;
}

let cachedCustomerPhoneMap = null;
const scopedCustomerPhoneMaps = new Map();
const CUSTOMER_MAP_TTL_MS = 5 * 60 * 1000; // 5 min cache

async function resolvePfaCustomerScope(req) {
  try {
    const resolved = await resolveCompanyAndFy(prisma, { ...(req.query || {}), ...(req.body || {}) }, req);
    const code = String(resolved?.companyCode || req.headers?.['x-company-code'] || '').trim().toUpperCase();
    const isPfa = code.startsWith('PFA_') || code.startsWith('ADV_') || String(req.query?.software || req.body?.software || '').toUpperCase() === 'ADV';
    if (isPfa && resolved?.companyId) {
      return { isPfa: true, companyId: resolved.companyId, financialYearId: resolved.financialYearId || null, companyCode: code };
    }
  } catch (_) {}
  return { isPfa: false };
}

async function getBusyCustomerPhoneMap(forceRefresh = false, scope = {}) {
  const now = Date.now();
  const cacheKey = scope?.companyId ? `${scope.companyId}:${scope.financialYearId || 'ALL'}` : 'GLOBAL';
  const cached = scopedCustomerPhoneMaps.get(cacheKey);
  if (!forceRefresh && cached && (now - cached.ts < CUSTOMER_MAP_TTL_MS)) {
    return cached.map;
  }

  const customerMap = new Map();
  const ignoredNames = new Set([
    'CASH', 'CASH ACCOUNT', 'PROFIT & LOSS', 'PROFIT & LOSS A/C', 'BANK', 'BANK OF MAHARASHTRA',
    'ROUND OFF', 'GST ROUND OFF', 'DISCOUNT'
  ]);

  try {
    // 1. Scan Vouchers (sales bills with partyName, mobileNo, address/village)
    // Order by date desc so most recent invoices take priority
    const voucherWhere = {
      mobileNo: { not: null },
      ...(scope?.companyId
        ? {
            financialYear: scope.financialYearId
              ? { id: scope.financialYearId }
              : { companyId: scope.companyId }
          }
        : {})
    };
    const vouchers = await prisma.voucher.findMany({
      where: voucherWhere,
      select: {
        partyName: true,
        mobileNo: true,
        address: true,
        accountCode: true,
        date: true
      },
      orderBy: { date: 'desc' }
    });

    for (const v of vouchers) {
      const rawName = (v.partyName || '').trim();
      if (!rawName || ignoredNames.has(rawName.toUpperCase())) continue;

      const phones = extractClean10DigitNumbers(v.mobileNo);
      for (const phone of phones) {
        if (!customerMap.has(phone)) {
          const village = cleanVillageName(v.address);
          const formatted = formatBusyNameVillage(rawName, village);
          customerMap.set(phone, {
            source: 'VOUCHER',
            partyName: rawName,
            village,
            formattedNameVillage: formatted,
            address: v.address || '',
            accountCode: v.accountCode || null,
            mobileNo: phone,
            lastDate: v.date
          });
        }
      }
    }
  } catch (err) {
    console.warn('[CRM] Error querying vouchers for customer phone map:', err.message);
  }

  try {
    // 2. Scan Accounts (master customer accounts)
    const accounts = await prisma.account.findMany({
      where: {
        mobileNo: { not: null },
        ...(scope?.companyId ? { companyId: scope.companyId } : {})
      },
      select: {
        masterCode: true,
        name: true,
        mobileNo: true,
        address: true
      }
    });

    for (const acc of accounts) {
      const rawName = (acc.name || '').trim();
      if (!rawName || ignoredNames.has(rawName.toUpperCase())) continue;

      const phones = extractClean10DigitNumbers(acc.mobileNo);
      for (const phone of phones) {
        const existing = customerMap.get(phone);
        const village = cleanVillageName(acc.address) || existing?.village || '';
        const formatted = formatBusyNameVillage(rawName, village || acc.address);

        if (!existing) {
          customerMap.set(phone, {
            source: 'ACCOUNT',
            partyName: rawName,
            village,
            formattedNameVillage: formatted,
            address: acc.address || '',
            accountCode: acc.masterCode,
            mobileNo: phone
          });
        } else {
          // Enrich existing voucher entry with master account details
          existing.accountCode = acc.masterCode || existing.accountCode;
          if (!existing.village && village) {
            existing.village = village;
            existing.address = acc.address || existing.address;
            existing.formattedNameVillage = formatBusyNameVillage(existing.partyName, village);
          }
        }
      }
    }
  } catch (err) {
    console.warn('[CRM] Error querying accounts for customer phone map:', err.message);
  }

  scopedCustomerPhoneMaps.set(cacheKey, { map: customerMap, ts: now });
  return customerMap;
}

const escapeCsvValue = (val) => {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const extractValidPhone = (p) => {
  if (!p) return '';
  // 1. If participant has pre-resolved valid phone info from baileysAdapter
  if (p.isValidPhone && p.mobileNo && /^[6-9]\d{9}$/.test(p.mobileNo)) {
    return String(p.mobileNo);
  }
  // 2. If it is explicitly an unmapped LID, never slice its digits into a fake number
  if (p.isLid || String(p.id || '').includes('@lid')) {
    if (p.mobileNo && /^[6-9]\d{9}$/.test(p.mobileNo)) {
      return String(p.mobileNo);
    }
    return '';
  }
  // 3. Clean raw digits from mobileNo, user or id
  const raw = String(p.mobileNo || p.user || p.id || '').split('@')[0];
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    const last10 = digits.slice(2);
    if (/^[6-9]\d{9}$/.test(last10)) return last10;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    const last10 = digits.slice(1);
    if (/^[6-9]\d{9}$/.test(last10)) return last10;
  }
  return '';
};

const formatGooglePhoneNumber = (phoneStr) => {
  if (!phoneStr) return '';
  const digits = String(phoneStr).replace(/[^0-9]/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) return `+91${digits.slice(1)}`;
  if (String(phoneStr).trim().startsWith('+')) {
    const cleanPlus = String(phoneStr).trim().replace(/[^0-9+]/g, '');
    if (cleanPlus.length >= 10) return cleanPlus;
  }
  return '';
};

const GOOGLE_CSV_COLUMNS = [
  'Name', 'Given Name', 'Additional Name', 'Family Name', 'Yomi Name', 'Given Name Yomi',
  'Additional Name Yomi', 'Family Name Yomi', 'Name Prefix', 'Name Suffix', 'Initials',
  'Nickname', 'Short Name', 'Maiden Name', 'Birthday', 'Gender', 'Location',
  'Billing Information', 'Directory Server', 'Mileage', 'Occupation', 'Hobby',
  'Sensitivity', 'Priority', 'Subject', 'Notes', 'Language', 'Photo',
  'Group Membership', 'E-mail 1 - Type', 'E-mail 1 - Value', 'Phone 1 - Type',
  'Phone 1 - Value', 'Phone 2 - Type', 'Phone 2 - Value', 'Address 1 - Type',
  'Address 1 - Formatted', 'Address 1 - Street', 'Address 1 - City', 'Address 1 - PO Box',
  'Address 1 - Region', 'Address 1 - Postal Code', 'Address 1 - Country',
  'Address 1 - Extended Address', 'Organization 1 - Type', 'Organization 1 - Name',
  'Organization 1 - Title', 'Organization 1 - Department', 'Organization 1 - Symbol',
  'Organization 1 - Location', 'Organization 1 - Job Description', 'Custom Field 1 - Type',
  'Custom Field 1 - Value'
];

// Direct WhatsApp Number Lookup in BusySync Customer Database
router.get('/whatsapp/lookup-customer', async (req, res) => {
  try {
    const rawPhone = req.query.phone || req.query.mobileNo || '';
    if (!rawPhone) return res.status(400).json({ error: 'Phone number is required' });
    const digits = String(rawPhone).replace(/[^0-9]/g, '').slice(-10);
    const pfaScope = await resolvePfaCustomerScope(req);
    const map = await getBusyCustomerPhoneMap(false, pfaScope);
    const customer = map.get(digits);
    if (!customer) {
      return res.json({ found: false, phone: digits, message: pfaScope.isPfa ? 'No farmer/customer found in this PFA company with this number.' : 'No customer found in BusySync database with this number.' });
    }
    return res.json({ found: true, ...customer });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PFA-Only Customer & Village Directory for WhatsApp Official Gateway
router.get('/whatsapp/pfa/directory', async (req, res) => {
  try {
    const resolved = await resolveCompanyAndFy(prisma, req.query, req);
    if (!resolved?.companyId) {
      return res.status(400).json({ success: false, error: 'Active PFA company required' });
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const villageFilter = String(req.query.village || '').trim().toUpperCase();
    const filterMode = String(req.query.filter || 'ALL').toUpperCase();

    const accounts = await prisma.account.findMany({
      where: {
        companyId: resolved.companyId,
        parentGrp: { in: ['Sundry Debtors', 'Sundry Creditors'] }
      },
      select: {
        id: true,
        masterCode: true,
        name: true,
        parentGrp: true,
        mobileNo: true,
        address: true,
        openingBal: true
      },
      orderBy: { name: 'asc' }
    });

    const villageCounts = new Map();
    let withMobile = 0;
    let missingMobile = 0;

    const enriched = accounts.map(acc => {
      const phones = extractClean10DigitNumbers(acc.mobileNo);
      const mobile = phones[0] || '';
      if (mobile) withMobile += 1;
      else missingMobile += 1;
      const village = cleanVillageName(acc.address) || '';
      if (village) {
        const vKey = village.toUpperCase();
        villageCounts.set(vKey, (villageCounts.get(vKey) || 0) + 1);
      }
      return {
        id: acc.id,
        masterCode: acc.masterCode,
        name: acc.name,
        parentGrp: acc.parentGrp,
        mobileNo: mobile,
        address: acc.address || '',
        village,
        openingBal: Number(acc.openingBal || 0)
      };
    });

    const filtered = enriched.filter(acc => {
      if (filterMode === 'WITH_MOBILE' && !acc.mobileNo) return false;
      if (filterMode === 'MISSING_MOBILE' && acc.mobileNo) return false;
      if (villageFilter && villageFilter !== 'ALL' && acc.village.toUpperCase() !== villageFilter) return false;
      if (q) {
        return (
          (acc.name || '').toLowerCase().includes(q) ||
          (acc.mobileNo || '').includes(q) ||
          (acc.village || '').toLowerCase().includes(q) ||
          (acc.address || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    const villages = Array.from(villageCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 60);

    let watcherStatus = { running: false, folder: 'C:\\pfa91' };
    try {
      const advWatcher = require('../../AdvPack/advWatcherService');
      if (advWatcher?.getStatus) watcherStatus = advWatcher.getStatus();
    } catch (_) {}

    return res.json({
      success: true,
      companyCode: resolved.companyCode,
      stats: {
        totalAccounts: accounts.length,
        withMobile,
        missingMobile,
        villagesCount: villageCounts.size
      },
      villages,
      watcherStatus,
      accounts: filtered.slice(0, 200),
      totalFiltered: filtered.length
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// PFA-Only 1-Click Send Digital Passbook Link
router.post('/whatsapp/pfa/send-passbook-link', async (req, res) => {
  try {
    const { phone, partyName = 'Farmer' } = req.body || {};
    const digits = String(phone || '').replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      return res.status(400).json({ success: false, error: 'Valid 10-digit WhatsApp number required' });
    }
    const pbToken = passbookService.generatePassbookToken(digits);
    const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
    const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
    const baseUrl = (waSetting?.busyPassbookBaseUrl || 'https://passbook.busysync.in').trim().replace(/\/+$/, '');
    const passbookUrl = `${baseUrl}/p/${pbToken}`;
    const shopName = syncSetting?.shopName || 'Krushi Kendra';
    const msg = `नमस्कार *${partyName}* जी 🙏\n\nआपले *${shopName}* चे डिजिटल पासबुक पाहण्यासाठी, जुनी बिले डाऊनलोड करण्यासाठी व बाकी रक्कम भरण्यासाठी खालील लिंकवर क्लिक करा:\n${passbookUrl}\n\nधन्यवाद! 🌱`;
    await whatsappService.sendMessage(`91${digits}`, msg, 'PFA_PASSBOOK_LINK');
    return res.json({ success: true, passbookUrl, message: `Passbook link sent to +91${digits}` });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// PFA-Only 1-Click Send Outstanding / Payment Reminder
router.post('/whatsapp/pfa/send-reminder', async (req, res) => {
  try {
    const { phone, partyName = 'Farmer', balance = 0 } = req.body || {};
    const digits = String(phone || '').replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      return res.status(400).json({ success: false, error: 'Valid 10-digit WhatsApp number required' });
    }
    const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
    const shopName = syncSetting?.shopName || 'Krushi Kendra';
    const amtText = Number(balance) > 0 ? ` *₹${Number(balance).toLocaleString('en-IN')}*` : '';
    const msg = `नमस्कार *${partyName}* जी 🙏\n\n*${shopName}* कडील आपली बाकी रक्कम${amtText} जमा करण्याची विनंती आहे. कृपया सोयीनुसार भरणा करावा.\n\nधन्यवाद! 🌱`;
    await whatsappService.sendMessage(`91${digits}`, msg, 'PFA_REMINDER');
    return res.json({ success: true, message: `Reminder sent to +91${digits}` });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// GET all participants from a selected WhatsApp Group with BusySync Customer enrichment & Group Suffix
router.get('/whatsapp/groups/:groupId/participants', async (req, res) => {
  try {
    const { groupId } = req.params;
    if (!groupId) return res.status(400).json({ error: 'Group ID is required' });

    // 1. Fetch live group participants from WhatsApp
    let groupData = { groupTitle: 'WhatsApp Group', participants: [] };
    try {
      groupData = await whatsappService.getGroupParticipants(groupId);
    } catch (err) {
      console.warn('[WhatsApp] Could not fetch live participants:', err.message);
    }

    // 2. Fetch Customer Phone Map (scoped for PFA)
    const pfaScope = await resolvePfaCustomerScope(req);
    const customerMap = await getBusyCustomerPhoneMap(false, pfaScope);

    // 3. Check SQLite Stored WhatsApp Group Member register
    let storedMembers = [];
    try {
      storedMembers = await prisma.whatsAppGroupMember.findMany({
        where: { groupId }
      });
    } catch {}

    const storedByPhone = new Map();
    for (const sm of storedMembers) {
      const digits = String(sm.mobileNo).replace(/[^0-9]/g, '').slice(-10);
      if (digits) storedByPhone.set(digits, sm);
    }

    // Fallback if live participants empty but stored register has data
    let rawParticipants = groupData.participants || [];
    if (rawParticipants.length === 0 && storedMembers.length > 0) {
      rawParticipants = storedMembers.map(sm => ({
        id: `${sm.mobileNo}@c.us`,
        user: sm.mobileNo,
        mobileNo: sm.mobileNo,
        name: sm.partyName || '',
        pushname: '',
        isAdmin: false,
        isSuperAdmin: false,
        role: 'Member'
      }));
      if (storedMembers[0]?.groupName) {
        groupData.groupTitle = storedMembers[0].groupName;
      }
    }

    // 4. Load WhatsApp Group Setting for Suffix & Prefix Configuration
    let setting = null;
    try {
      setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
    } catch {}

    let parsedSuffixMap = {};
    let parsedPrefixMap = {};
    try {
      parsedSuffixMap = setting?.groupSuffixMap ? JSON.parse(setting.groupSuffixMap) : {};
    } catch {}
    try {
      parsedPrefixMap = setting?.groupPrefixMap ? JSON.parse(setting.groupPrefixMap) : {};
    } catch {}

    const appendGroupSuffix = req.query.appendGroupSuffix !== undefined
      ? req.query.appendGroupSuffix === 'true'
      : Boolean(setting?.appendGroupSuffix);
    const groupSuffixFormat = req.query.groupSuffixFormat || setting?.groupSuffixFormat || 'DASH';
    const groupSuffix = resolveGroupSuffix(groupId, groupData.groupTitle, parsedSuffixMap, setting?.defaultGroupSuffix);

    const prependGroupPrefix = req.query.prependGroupPrefix !== undefined
      ? req.query.prependGroupPrefix === 'true'
      : Boolean(setting?.prependGroupPrefix);
    const groupPrefixFormat = req.query.groupPrefixFormat || setting?.groupPrefixFormat || 'DASH';
    const groupPrefix = resolveGroupPrefix(groupId, groupData.groupTitle, parsedPrefixMap, setting?.defaultGroupPrefix, setting?.customStaticPrefix);

    // 5. Enrich each participant with NAME, VILLAGE format and optional group prefix & suffix
    const enriched = rawParticipants.map((p, idx) => {
      const cleanPhone = extractValidPhone(p);
      const isLid = Boolean(p.isLid || String(p.id || '').includes('@lid'));
      const busyCust = cleanPhone ? customerMap.get(cleanPhone) : null;
      const stored = cleanPhone ? storedByPhone.get(cleanPhone) : null;

      const fallbackName = cleanPhone
        ? `Customer ${cleanPhone}`
        : (p.name || p.pushname || (isLid ? 'WhatsApp Privacy User' : `Member #${idx + 1}`));
      // Priority: BusySync formatted Name, Village -> Stored Name -> WA Name -> Fallback
      const baseFormatted = busyCust?.formattedNameVillage || stored?.partyName || p.name || p.pushname || fallbackName;
      const nameWithAffixes = applyAffixes(baseFormatted, {
        prefix: groupPrefix,
        prefixFormat: groupPrefixFormat,
        prependPrefix: prependGroupPrefix,
        suffix: groupSuffix,
        suffixFormat: groupSuffixFormat,
        appendSuffix: appendGroupSuffix
      });
      const resolvedName = (prependGroupPrefix || appendGroupSuffix) ? nameWithAffixes : baseFormatted;

      return {
        id: p.id || (cleanPhone ? `${cleanPhone}@c.us` : `member_${idx + 1}`),
        mobileNo: cleanPhone || '',
        fullPhone: cleanPhone ? `91${cleanPhone}` : (p.fullPhone || ''),
        isLid,
        isValidPhone: Boolean(cleanPhone),
        name: resolvedName,
        nameWithSuffix: nameWithAffixes,
        nameWithAffixes: nameWithAffixes,
        rawName: busyCust?.partyName || p.name || p.pushname || '',
        formattedNameVillage: baseFormatted,
        groupSuffix: groupSuffix,
        groupPrefix: groupPrefix,
        whatsappName: p.name || p.pushname || '',
        pushname: p.pushname || '',
        busyAccountName: busyCust?.partyName || null,
        village: busyCust?.village || '',
        town: busyCust?.village || busyCust?.address || '',
        accountCode: busyCust?.accountCode || null,
        source: busyCust?.source || null,
        isAdmin: !!p.isAdmin,
        isSuperAdmin: !!p.isSuperAdmin,
        role: p.role || (p.isSuperAdmin ? 'SuperAdmin' : (p.isAdmin ? 'Admin' : 'Member')),
        isBusyCustomer: !!busyCust,
        isStoredMember: !!stored,
        status: stored?.status || 'ACTIVE'
      };
    });

    res.json({
      success: true,
      groupId,
      groupTitle: groupData.groupTitle || 'WhatsApp Group',
      groupSuffix,
      appendGroupSuffix,
      groupSuffixFormat,
      groupPrefix,
      prependGroupPrefix,
      groupPrefixFormat,
      totalCount: enriched.length,
      adminCount: enriched.filter(p => p.isAdmin || p.isSuperAdmin).length,
      busyCustomerCount: enriched.filter(p => p.isBusyCustomer).length,
      unsavedLeadCount: enriched.filter(p => !p.isBusyCustomer).length,
      participants: enriched
    });
  } catch (error) {
    console.error('Error fetching group participants:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET Export Group Contacts as Google Contacts CSV (RFC 4180 format with NAME, VILLAGE & optional PREFIX / SUFFIX)
router.get('/whatsapp/groups/:groupId/export-google-csv', async (req, res) => {
  try {
    const { groupId } = req.params;
    let groupData = { groupTitle: 'WhatsApp Group', participants: [] };
    try {
      groupData = await whatsappService.getGroupParticipants(groupId);
    } catch {}

    const customerMap = await getBusyCustomerPhoneMap();
    const groupTitle = groupData.groupTitle || 'WhatsApp Group';
    const groupLabel = `* myContacts ::: ${groupTitle}`;

    let setting = null;
    try {
      setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
    } catch {}

    let parsedSuffixMap = {};
    let parsedPrefixMap = {};
    try {
      parsedSuffixMap = setting?.groupSuffixMap ? JSON.parse(setting.groupSuffixMap) : {};
    } catch {}
    try {
      parsedPrefixMap = setting?.groupPrefixMap ? JSON.parse(setting.groupPrefixMap) : {};
    } catch {}

    const appendGroupSuffix = req.query.appendGroupSuffix !== undefined
      ? req.query.appendGroupSuffix === 'true'
      : Boolean(setting?.appendGroupSuffix);
    const groupSuffixFormat = req.query.groupSuffixFormat || setting?.groupSuffixFormat || 'DASH';
    const groupSuffix = resolveGroupSuffix(groupId, groupTitle, parsedSuffixMap, setting?.defaultGroupSuffix);

    const prependGroupPrefix = req.query.prependGroupPrefix !== undefined
      ? req.query.prependGroupPrefix === 'true'
      : Boolean(setting?.prependGroupPrefix);
    const groupPrefixFormat = req.query.groupPrefixFormat || setting?.groupPrefixFormat || 'DASH';
    const groupPrefix = resolveGroupPrefix(groupId, groupTitle, parsedPrefixMap, setting?.defaultGroupPrefix, setting?.customStaticPrefix);

    const rows = (groupData.participants || []).map((p, idx) => {
      const cleanPhone = extractValidPhone(p);
      const isLid = Boolean(p.isLid || String(p.id || '').includes('@lid'));
      const busyCust = cleanPhone ? customerMap.get(cleanPhone) : null;
      const fallbackName = cleanPhone ? `Customer ${cleanPhone}` : (p.name || p.pushname || (isLid ? 'WhatsApp Privacy User' : `Member #${idx + 1}`));
      const baseFormatted = (busyCust?.formattedNameVillage || p.name || p.pushname || fallbackName).trim();
      const resolvedName = applyAffixes(baseFormatted, {
        prefix: groupPrefix,
        prefixFormat: groupPrefixFormat,
        prependPrefix: prependGroupPrefix,
        suffix: groupSuffix,
        suffixFormat: groupSuffixFormat,
        appendSuffix: appendGroupSuffix
      });
      const village = busyCust?.village || '';

      const notesArr = [`Group: ${groupTitle}`, `Role: ${p.role || 'Member'}`];
      if (groupPrefix) notesArr.push(`Group Prefix: ${groupPrefix}`);
      if (groupSuffix) notesArr.push(`Group Suffix: ${groupSuffix}`);
      if (busyCust?.partyName) notesArr.push(`Busy Customer: ${busyCust.partyName}`);
      if (village) notesArr.push(`Village: ${village}`);
      if (busyCust?.accountCode) notesArr.push(`Account Code: ${busyCust.accountCode}`);
      if (p.pushname) notesArr.push(`WhatsApp PushName: ${p.pushname}`);

      const rowMap = {
        'Name': resolvedName, // Format: [PREFIX -] NAME, VILLAGE [- SUFFIX]
        'Given Name': resolvedName,
        'Family Name': '',
        'Notes': notesArr.join(' | '),
        'Group Membership': groupLabel,
        'Phone 1 - Type': 'Mobile',
        'Phone 1 - Value': formatGooglePhoneNumber(cleanPhone),
        'Address 1 - Type': 'Home',
        'Address 1 - Formatted': busyCust?.address || village,
        'Address 1 - Street': busyCust?.address || '',
        'Address 1 - City': village,
        'Organization 1 - Type': 'Work',
        'Organization 1 - Name': 'BusySync WhatsApp Group',
        'Organization 1 - Title': p.role || 'Member'
      };

      return GOOGLE_CSV_COLUMNS.map(h => escapeCsvValue(rowMap[h] || '')).join(',');
    });

    const csvContent = '\uFEFF' + GOOGLE_CSV_COLUMNS.join(',') + '\n' + rows.join('\n');
    const asciiName = groupTitle.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 30) || 'group';
    const encodedName = encodeURIComponent(groupTitle);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="google_contacts_${asciiName}.csv"; filename*=UTF-8''google_contacts_${encodedName}.csv`);
    res.send(csvContent);
  } catch (error) {
    console.error('Error generating Google Contacts CSV for group:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET Export Group Contacts as Standard CSV (with NAME, VILLAGE & optional PREFIX & SUFFIX)
router.get('/whatsapp/groups/:groupId/export-csv', async (req, res) => {
  try {
    const { groupId } = req.params;
    let groupData = { groupTitle: 'WhatsApp Group', participants: [] };
    try {
      groupData = await whatsappService.getGroupParticipants(groupId);
    } catch {}

    const customerMap = await getBusyCustomerPhoneMap();
    const headers = ['Sr No', 'Contact Name', 'Mobile Number', 'Group Role', 'Group Prefix', 'Group Suffix', 'Busy Customer Match', 'Busy Account Code', 'Village / Station', 'WhatsApp Group'];
    const groupTitle = groupData.groupTitle || 'WhatsApp Group';

    let setting = null;
    try {
      setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
    } catch {}

    let parsedSuffixMap = {};
    let parsedPrefixMap = {};
    try {
      parsedSuffixMap = setting?.groupSuffixMap ? JSON.parse(setting.groupSuffixMap) : {};
    } catch {}
    try {
      parsedPrefixMap = setting?.groupPrefixMap ? JSON.parse(setting.groupPrefixMap) : {};
    } catch {}

    const appendGroupSuffix = req.query.appendGroupSuffix !== undefined
      ? req.query.appendGroupSuffix === 'true'
      : Boolean(setting?.appendGroupSuffix);
    const groupSuffixFormat = req.query.groupSuffixFormat || setting?.groupSuffixFormat || 'DASH';
    const groupSuffix = resolveGroupSuffix(groupId, groupTitle, parsedSuffixMap, setting?.defaultGroupSuffix);

    const prependGroupPrefix = req.query.prependGroupPrefix !== undefined
      ? req.query.prependGroupPrefix === 'true'
      : Boolean(setting?.prependGroupPrefix);
    const groupPrefixFormat = req.query.groupPrefixFormat || setting?.groupPrefixFormat || 'DASH';
    const groupPrefix = resolveGroupPrefix(groupId, groupTitle, parsedPrefixMap, setting?.defaultGroupPrefix, setting?.customStaticPrefix);

    const rows = (groupData.participants || []).map((p, idx) => {
      const cleanPhone = extractValidPhone(p);
      const isLid = Boolean(p.isLid || String(p.id || '').includes('@lid'));
      const busyCust = cleanPhone ? customerMap.get(cleanPhone) : null;
      const fallbackName = cleanPhone ? `Customer ${cleanPhone}` : (p.name || p.pushname || (isLid ? 'WhatsApp Privacy User' : `Member #${idx + 1}`));
      const baseFormatted = busyCust?.formattedNameVillage || p.name || p.pushname || fallbackName;
      const resolvedName = applyAffixes(baseFormatted, {
        prefix: groupPrefix,
        prefixFormat: groupPrefixFormat,
        prependPrefix: prependGroupPrefix,
        suffix: groupSuffix,
        suffixFormat: groupSuffixFormat,
        appendSuffix: appendGroupSuffix
      });

      return [
        idx + 1,
        escapeCsvValue(resolvedName), // Format: [PREFIX -] NAME, VILLAGE [- SUFFIX]
        cleanPhone ? `'+91${cleanPhone}` : (isLid ? 'Privacy Protected' : ''),
        p.role || 'Member',
        escapeCsvValue(groupPrefix),
        escapeCsvValue(groupSuffix),
        busyCust ? 'YES' : 'NO',
        escapeCsvValue(busyCust?.accountCode || ''),
        escapeCsvValue(busyCust?.village || busyCust?.address || ''),
        escapeCsvValue(groupTitle)
      ].join(',');
    });

    const csvContent = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
    const asciiGroupName = groupTitle.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 30) || 'group';
    const encodedGroupName = encodeURIComponent(groupTitle);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="whatsapp_group_${asciiGroupName}.csv"; filename*=UTF-8''whatsapp_group_${encodedGroupName}.csv`);
    res.send(csvContent);
  } catch (error) {
    console.error('Error exporting group CSV:', error);
    res.status(500).json({ error: error.message });
  }
});

// =========================================================================
// Multi-Group Community Aggregate & Deduplication Endpoints
// =========================================================================

const handleMultiGroupAggregate = async (req, res) => {
  try {
    // 1. Load WhatsApp Group Setting for Saved Groups, Suffix & Prefix Configuration
    let setting = null;
    try {
      setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
    } catch {}

    let groupIds = [];
    if (req.method === 'POST' && req.body && Array.isArray(req.body.groupIds)) {
      groupIds = req.body.groupIds;
    } else if (req.query.groupIds) {
      groupIds = req.query.groupIds.split(',').map(s => s.trim()).filter(Boolean);
    }

    // Auto-restore saved group selection from DB if none explicitly passed
    if ((!groupIds || groupIds.length === 0) && setting?.selectedGroupIds) {
      try {
        const parsedSaved = JSON.parse(setting.selectedGroupIds);
        if (Array.isArray(parsedSaved) && parsedSaved.length > 0 && parsedSaved[0] !== 'ALL') {
          groupIds = parsedSaved;
        }
      } catch {}
    }

    let parsedSuffixMap = {};
    let parsedPrefixMap = {};
    try {
      parsedSuffixMap = setting?.groupSuffixMap ? JSON.parse(setting.groupSuffixMap) : {};
    } catch {}
    try {
      parsedPrefixMap = setting?.groupPrefixMap ? JSON.parse(setting.groupPrefixMap) : {};
    } catch {}

    const appendGroupSuffix = req.query.appendGroupSuffix !== undefined
      ? req.query.appendGroupSuffix === 'true'
      : (req.body?.appendGroupSuffix !== undefined ? Boolean(req.body.appendGroupSuffix) : Boolean(setting?.appendGroupSuffix));
    const groupSuffixFormat = req.query.groupSuffixFormat || req.body?.groupSuffixFormat || setting?.groupSuffixFormat || 'DASH';

    const prependGroupPrefix = req.query.prependGroupPrefix !== undefined
      ? req.query.prependGroupPrefix === 'true'
      : (req.body?.prependGroupPrefix !== undefined ? Boolean(req.body.prependGroupPrefix) : Boolean(setting?.prependGroupPrefix));
    const groupPrefixFormat = req.query.groupPrefixFormat || req.body?.groupPrefixFormat || setting?.groupPrefixFormat || 'DASH';

    // 2. Fetch multi-group participants from WhatsApp
    let result = {
      selectedGroupsCount: 0,
      totalMemberships: 0,
      uniqueReach: 0,
      duplicateCount: 0,
      groups: [],
      participants: []
    };
    try {
      result = await whatsappService.getMultiGroupParticipants(groupIds);
    } catch (err) {
      console.warn('[WhatsApp] Could not fetch multi-group participants:', err.message);
    }

    // 3. Fetch Busy Customer Phone Map (Vouchers + Accounts)
    const customerMap = await getBusyCustomerPhoneMap();

    // 4. Enrich unique participants with NAME, VILLAGE format & optional GROUP PREFIX & SUFFIX
    const enrichedParticipants = (result.participants || []).map((p, idx) => {
      const cleanPhone = extractValidPhone(p);
      const isLid = Boolean(p.isLid || String(p.id || '').includes('@lid'));
      const busyCust = cleanPhone ? customerMap.get(cleanPhone) : null;

      const fallbackName = cleanPhone
        ? `Customer ${cleanPhone}`
        : (p.name || p.pushname || (isLid ? 'WhatsApp Privacy User' : `Community Member #${idx + 1}`));
      const baseFormatted = busyCust?.formattedNameVillage || p.name || p.pushname || fallbackName;
      const groupNames = (p.groups || []).map(g => g.name);

      // Resolve combined group prefixes & suffixes for this member
      const memberPrefixes = (p.groups || [])
        .map(g => resolveGroupPrefix(g.id, g.name, parsedPrefixMap, setting?.defaultGroupPrefix, setting?.customStaticPrefix))
        .filter(Boolean);
      const combinedPrefix = memberPrefixes.length > 0
        ? Array.from(new Set(memberPrefixes)).join(', ')
        : (setting?.customStaticPrefix || setting?.defaultGroupPrefix || '');

      const memberSuffixes = (p.groups || [])
        .map(g => resolveGroupSuffix(g.id, g.name, parsedSuffixMap))
        .filter(Boolean);
      const combinedSuffix = memberSuffixes.length > 0
        ? Array.from(new Set(memberSuffixes)).join(', ')
        : (setting?.defaultGroupSuffix || '');

      const nameWithAffixes = applyAffixes(baseFormatted, {
        prefix: combinedPrefix,
        prefixFormat: groupPrefixFormat,
        prependPrefix: prependGroupPrefix,
        suffix: combinedSuffix,
        suffixFormat: groupSuffixFormat,
        appendSuffix: appendGroupSuffix
      });
      const resolvedName = (prependGroupPrefix || appendGroupSuffix) ? nameWithAffixes : baseFormatted;

      return {
        id: p.id || (cleanPhone ? `${cleanPhone}@c.us` : `comm_${idx + 1}`),
        mobileNo: cleanPhone || '',
        fullPhone: cleanPhone ? `91${cleanPhone}` : (p.fullPhone || ''),
        isLid,
        isValidPhone: Boolean(cleanPhone),
        name: resolvedName,
        nameWithSuffix: nameWithAffixes,
        nameWithAffixes: nameWithAffixes,
        rawName: busyCust?.partyName || p.name || p.pushname || '',
        formattedNameVillage: baseFormatted,
        groupPrefix: combinedPrefix,
        groupSuffix: combinedSuffix,
        whatsappName: p.whatsappName || p.pushname || '',
        pushname: p.pushname || '',
        busyAccountName: busyCust?.partyName || null,
        village: busyCust?.village || '',
        town: busyCust?.village || busyCust?.address || '',
        accountCode: busyCust?.accountCode || null,
        source: busyCust?.source || null,
        groups: p.groups || [],
        groupNames: groupNames.join(', '),
        groupCount: p.groupCount || (p.groups ? p.groups.length : 1),
        isMultiGroup: (p.groupCount || (p.groups ? p.groups.length : 1)) > 1,
        role: p.role || (p.isSuperAdmin ? 'SuperAdmin' : (p.isAdmin ? 'Admin' : 'Member')),
        isAdmin: !!p.isAdmin,
        isSuperAdmin: !!p.isSuperAdmin,
        isBusyCustomer: !!busyCust
      };
    });

    // 5. Calculate Community Intelligence Metrics
    const totalMemberships = result.totalMemberships || 0;
    const uniqueReach = enrichedParticipants.length;
    const duplicateMemberships = totalMemberships > uniqueReach ? totalMemberships - uniqueReach : 0;
    const overlapPercentage = totalMemberships > 0 ? Number(((duplicateMemberships / totalMemberships) * 100).toFixed(1)) : 0;
    const multiGroupCount = enrichedParticipants.filter(p => p.isMultiGroup).length;
    const busyCustomerCount = enrichedParticipants.filter(p => p.isBusyCustomer).length;
    const unsavedLeadsCount = enrichedParticipants.filter(p => !p.isBusyCustomer).length;
    const adminCount = enrichedParticipants.filter(p => p.isAdmin || p.isSuperAdmin).length;

    let savedSelectedGroupIds = [];
    try {
      if (setting?.selectedGroupIds) savedSelectedGroupIds = JSON.parse(setting.selectedGroupIds);
    } catch {}

    res.json({
      success: true,
      selectedGroupsCount: result.selectedGroupsCount || (result.groups ? result.groups.length : 0),
      totalMemberships,
      uniqueReach,
      duplicateMemberships,
      overlapPercentage,
      multiGroupCount,
      busyCustomerCount,
      unsavedLeadsCount,
      adminCount,
      appendGroupSuffix,
      groupSuffixFormat,
      groupSuffixMap: parsedSuffixMap,
      prependGroupPrefix,
      groupPrefixFormat,
      groupPrefixMap: parsedPrefixMap,
      customStaticPrefix: setting?.customStaticPrefix || '',
      savedSelectedGroupIds,
      groups: result.groups || [],
      participants: enrichedParticipants
    });
  } catch (error) {
    console.error('Error fetching multi-group aggregate:', error);
    res.status(500).json({ error: error.message });
  }
};

router.get('/whatsapp/groups/community/aggregate', handleMultiGroupAggregate);
router.post('/whatsapp/groups/community/aggregate', handleMultiGroupAggregate);

// Multi-Group Google Contacts CSV Export (RFC 4180 format with NAME, VILLAGE & optional PREFIX / SUFFIX)
const handleMultiGroupGoogleCsv = async (req, res) => {
  try {
    let setting = null;
    try {
      setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
    } catch {}

    let groupIds = [];
    let participants = [];

    if (Array.isArray(req.body?.groupIds) && req.body.groupIds.length > 0) {
      groupIds = req.body.groupIds;
    } else if (req.query?.groupIds) {
      groupIds = req.query.groupIds.split(',').map(s => s.trim()).filter(Boolean);
    }

    if ((!groupIds || groupIds.length === 0) && setting?.selectedGroupIds) {
      try {
        const parsedSaved = JSON.parse(setting.selectedGroupIds);
        if (Array.isArray(parsedSaved) && parsedSaved.length > 0 && parsedSaved[0] !== 'ALL') {
          groupIds = parsedSaved;
        }
      } catch {}
    }

    if (Array.isArray(req.body?.participants) && req.body.participants.length > 0) {
      participants = req.body.participants;
    }

    if (participants.length === 0) {
      try {
        const result = await whatsappService.getMultiGroupParticipants(groupIds);
        participants = result.participants || [];
      } catch (e) {
        console.error('[MultiGroupGoogleCsv] Error getting participants:', e);
      }
    }

    const customerMap = await getBusyCustomerPhoneMap();

    let parsedSuffixMap = {};
    let parsedPrefixMap = {};
    try {
      parsedSuffixMap = setting?.groupSuffixMap ? JSON.parse(setting.groupSuffixMap) : {};
    } catch {}
    try {
      parsedPrefixMap = setting?.groupPrefixMap ? JSON.parse(setting.groupPrefixMap) : {};
    } catch {}

    const appendGroupSuffix = req.query.appendGroupSuffix !== undefined
      ? req.query.appendGroupSuffix === 'true'
      : (req.body?.appendGroupSuffix !== undefined ? Boolean(req.body.appendGroupSuffix) : Boolean(setting?.appendGroupSuffix));
    const groupSuffixFormat = req.query.groupSuffixFormat || req.body?.groupSuffixFormat || setting?.groupSuffixFormat || 'DASH';

    const prependGroupPrefix = req.query.prependGroupPrefix !== undefined
      ? req.query.prependGroupPrefix === 'true'
      : (req.body?.prependGroupPrefix !== undefined ? Boolean(req.body.prependGroupPrefix) : Boolean(setting?.prependGroupPrefix));
    const groupPrefixFormat = req.query.groupPrefixFormat || req.body?.groupPrefixFormat || setting?.groupPrefixFormat || 'DASH';

    const rows = (participants || []).map((p, idx) => {
      const cleanPhone = extractValidPhone(p);
      const isLid = Boolean(p.isLid || String(p.id || '').includes('@lid'));
      const busyCust = cleanPhone ? customerMap.get(cleanPhone) : null;
      const fallbackName = cleanPhone ? `Customer ${cleanPhone}` : (p.name || p.pushname || (isLid ? 'WhatsApp Privacy User' : `Member #${idx + 1}`));
      const baseFormatted = (busyCust?.formattedNameVillage || p.name || p.pushname || fallbackName).trim();

      const memberPrefixes = (p.groups || [])
        .map(g => resolveGroupPrefix(g.id, g.name, parsedPrefixMap, setting?.defaultGroupPrefix, setting?.customStaticPrefix))
        .filter(Boolean);
      const combinedPrefix = memberPrefixes.length > 0
        ? Array.from(new Set(memberPrefixes)).join(', ')
        : (setting?.customStaticPrefix || setting?.defaultGroupPrefix || '');

      const memberSuffixes = (p.groups || [])
        .map(g => resolveGroupSuffix(g.id, g.name, parsedSuffixMap))
        .filter(Boolean);
      const combinedSuffix = memberSuffixes.length > 0
        ? Array.from(new Set(memberSuffixes)).join(', ')
        : (setting?.defaultGroupSuffix || '');

      const resolvedName = applyAffixes(baseFormatted, {
        prefix: combinedPrefix,
        prefixFormat: groupPrefixFormat,
        prependPrefix: prependGroupPrefix,
        suffix: combinedSuffix,
        suffixFormat: groupSuffixFormat,
        appendSuffix: appendGroupSuffix
      });
      const village = busyCust?.village || '';

      const groupNames = (p.groups || []).map(g => g.name.replace(/[:]/g, '-').trim());
      const labelStr = `* myContacts ::: WhatsApp Community` + (groupNames.length > 0 ? ` ::: ${groupNames.join(' ::: ')}` : '');

      const notesArr = [`Present in ${p.groupCount || 1} WhatsApp Groups: ${groupNames.join(', ')}`];
      if (combinedPrefix) notesArr.push(`Group Prefix: ${combinedPrefix}`);
      if (combinedSuffix) notesArr.push(`Group Suffix: ${combinedSuffix}`);
      if (busyCust?.partyName) notesArr.push(`Busy Customer: ${busyCust.partyName}`);
      if (village) notesArr.push(`Village: ${village}`);
      if (busyCust?.accountCode) notesArr.push(`Busy Account Code: ${busyCust.accountCode}`);
      if (p.pushname) notesArr.push(`PushName: ${p.pushname}`);

      const rowMap = {
        'Name': resolvedName, // Format: [PREFIX -] NAME, VILLAGE [- SUFFIX]
        'Given Name': resolvedName,
        'Family Name': '',
        'Notes': notesArr.join(' | '),
        'Group Membership': labelStr,
        'Phone 1 - Type': 'Mobile',
        'Phone 1 - Value': formatGooglePhoneNumber(cleanPhone),
        'Address 1 - Type': 'Home',
        'Address 1 - Formatted': busyCust?.address || village,
        'Address 1 - Street': busyCust?.address || '',
        'Address 1 - City': village,
        'Organization 1 - Type': 'Work',
        'Organization 1 - Name': 'BusySync WhatsApp Community',
        'Organization 1 - Title': p.role || 'Member'
      };

      return GOOGLE_CSV_COLUMNS.map(h => escapeCsvValue(rowMap[h] || '')).join(',');
    });

    const csvContent = '\uFEFF' + GOOGLE_CSV_COLUMNS.join(',') + '\n' + rows.join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="google_contacts_community_merged.csv"');
    res.send(csvContent);
  } catch (error) {
    console.error('Error generating merged Google Contacts CSV:', error);
    res.status(500).json({ error: error.message });
  }
};

router.get('/whatsapp/groups/community/export-google-csv', handleMultiGroupGoogleCsv);
router.post('/whatsapp/groups/community/export-google-csv', handleMultiGroupGoogleCsv);

// Multi-Group Standard CSV Export (with NAME, VILLAGE & optional PREFIX & SUFFIX)
const handleMultiGroupStandardCsv = async (req, res) => {
  try {
    let setting = null;
    try {
      setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
    } catch {}

    let groupIds = [];
    let participants = [];

    if (Array.isArray(req.body?.groupIds) && req.body.groupIds.length > 0) {
      groupIds = req.body.groupIds;
    } else if (req.query?.groupIds) {
      groupIds = req.query.groupIds.split(',').map(s => s.trim()).filter(Boolean);
    }

    if ((!groupIds || groupIds.length === 0) && setting?.selectedGroupIds) {
      try {
        const parsedSaved = JSON.parse(setting.selectedGroupIds);
        if (Array.isArray(parsedSaved) && parsedSaved.length > 0 && parsedSaved[0] !== 'ALL') {
          groupIds = parsedSaved;
        }
      } catch {}
    }

    if (Array.isArray(req.body?.participants) && req.body.participants.length > 0) {
      participants = req.body.participants;
    }

    if (participants.length === 0) {
      try {
        const result = await whatsappService.getMultiGroupParticipants(groupIds);
        participants = result.participants || [];
      } catch (e) {
        console.error('[MultiGroupStandardCsv] Error getting participants:', e);
      }
    }

    const customerMap = await getBusyCustomerPhoneMap();

    let parsedSuffixMap = {};
    let parsedPrefixMap = {};
    try {
      parsedSuffixMap = setting?.groupSuffixMap ? JSON.parse(setting.groupSuffixMap) : {};
    } catch {}
    try {
      parsedPrefixMap = setting?.groupPrefixMap ? JSON.parse(setting.groupPrefixMap) : {};
    } catch {}

    const appendGroupSuffix = req.query.appendGroupSuffix !== undefined
      ? req.query.appendGroupSuffix === 'true'
      : (req.body?.appendGroupSuffix !== undefined ? Boolean(req.body.appendGroupSuffix) : Boolean(setting?.appendGroupSuffix));
    const groupSuffixFormat = req.query.groupSuffixFormat || req.body?.groupSuffixFormat || setting?.groupSuffixFormat || 'DASH';

    const prependGroupPrefix = req.query.prependGroupPrefix !== undefined
      ? req.query.prependGroupPrefix === 'true'
      : (req.body?.prependGroupPrefix !== undefined ? Boolean(req.body.prependGroupPrefix) : Boolean(setting?.prependGroupPrefix));
    const groupPrefixFormat = req.query.groupPrefixFormat || req.body?.groupPrefixFormat || setting?.groupPrefixFormat || 'DASH';

    const headers = [
      'Sr No',
      'Contact Name',
      'Mobile Number',
      'Groups Count',
      'Community Groups List',
      'Cross Group Overlap',
      'Group Role',
      'Group Prefix',
      'Group Suffix',
      'Busy Customer Match',
      'Busy Account Code',
      'Village / Station'
    ];

    const rows = (participants || []).map((p, idx) => {
      const cleanPhone = extractValidPhone(p);
      const isLid = Boolean(p.isLid || String(p.id || '').includes('@lid'));
      const busyCust = cleanPhone ? customerMap.get(cleanPhone) : null;
      const fallbackName = cleanPhone ? `Customer ${cleanPhone}` : (p.name || p.pushname || (isLid ? 'WhatsApp Privacy User' : `Member #${idx + 1}`));
      const baseFormatted = busyCust?.formattedNameVillage || p.name || p.pushname || fallbackName;

      const memberPrefixes = (p.groups || [])
        .map(g => resolveGroupPrefix(g.id, g.name, parsedPrefixMap, setting?.defaultGroupPrefix, setting?.customStaticPrefix))
        .filter(Boolean);
      const combinedPrefix = memberPrefixes.length > 0
        ? Array.from(new Set(memberPrefixes)).join(', ')
        : (setting?.customStaticPrefix || setting?.defaultGroupPrefix || '');

      const memberSuffixes = (p.groups || [])
        .map(g => resolveGroupSuffix(g.id, g.name, parsedSuffixMap))
        .filter(Boolean);
      const combinedSuffix = memberSuffixes.length > 0
        ? Array.from(new Set(memberSuffixes)).join(', ')
        : (setting?.defaultGroupSuffix || '');

      const resolvedName = applyAffixes(baseFormatted, {
        prefix: combinedPrefix,
        prefixFormat: groupPrefixFormat,
        prependPrefix: prependGroupPrefix,
        suffix: combinedSuffix,
        suffixFormat: groupSuffixFormat,
        appendSuffix: appendGroupSuffix
      });
      const groupNames = (p.groups || []).map(g => g.name).join('; ');
      const grpCount = p.groupCount || (p.groups ? p.groups.length : 1);

      return [
        idx + 1,
        escapeCsvValue(resolvedName), // Format: [PREFIX -] NAME, VILLAGE [- SUFFIX]
        cleanPhone ? `'+91${cleanPhone}` : (isLid ? 'Privacy Protected' : ''),
        grpCount,
        escapeCsvValue(groupNames),
        grpCount > 1 ? `YES (${grpCount} Groups)` : 'NO (1 Group)',
        p.role || 'Member',
        escapeCsvValue(combinedPrefix),
        escapeCsvValue(combinedSuffix),
        busyCust ? 'YES' : 'NO',
        escapeCsvValue(busyCust?.accountCode || ''),
        escapeCsvValue(busyCust?.village || busyCust?.address || '')
      ].join(',');
    });

    const csvContent = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="whatsapp_community_directory_merged.csv"');
    res.send(csvContent);
  } catch (error) {
    console.error('Error exporting merged community CSV:', error);
    res.status(500).json({ error: error.message });
  }
};

router.get('/whatsapp/groups/community/export-csv', handleMultiGroupStandardCsv);
router.post('/whatsapp/groups/community/export-csv', handleMultiGroupStandardCsv);

// GET all WhatsApp Channels
// GET all WhatsApp Chats (Groups, Channels, Direct)
router.get('/whatsapp/chats', async (req, res) => {
  try {
    const chats = await whatsappService.getChats();
    res.json(Array.isArray(chats) ? chats : []);
  } catch  {
    res.json([]);
  }
});

router.get('/whatsapp/channels', async (req, res) => {
  try {
    const channels = await whatsappService.getChannels();
    res.json(Array.isArray(channels) ? channels : []);
  } catch  {
    res.json([]);
  }
});

// GET groups a contact is in
router.get('/whatsapp/contact-groups/:mobileNo', async (req, res) => {
  try {
    const groups = await whatsappService.getContactGroups(req.params.mobileNo);
    res.json(Array.isArray(groups) ? groups : []);
  } catch  {
    res.json([]);
  }
});

// POST add contact to group
router.post('/whatsapp/groups/:groupId/add', async (req, res) => {
  try {
    const { mobileNo } = req.body;
    if (!mobileNo) return res.status(400).json({ error: 'Mobile number is required' });
    await whatsappService.addToGroup(req.params.groupId, mobileNo);
    res.json({ success: true, message: 'Added to group successfully' });
  } catch (error) {
    console.error('Error adding to group:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET Busy Integration settings
router.get('/busy-integration', async (req, res) => {
  try {
    const apiKey = apiKeyManager.getApiKey();
    const connectedNumber = whatsappService.client?.info?.wid?.user || '';
    res.json({ apiKey, connectedNumber });
  } catch (error) {
    console.error("Error getting Busy integration settings:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST Generate new API Key
router.post('/busy-integration/generate', async (req, res) => {
  try {
    const newKey = apiKeyManager.generateApiKey();
    res.json({ apiKey: newKey });
  } catch (error) {
    console.error("Error generating Busy integration API key:", error);
    res.status(500).json({ error: error.message });
  }
});

// Recent Busy send requests log buffer
const recentBusyLogs = [];

/**
 * Deduplication cache for Busy API send requests.
 * Key: `${phone}_${voucherNo}_${amount}` — Value: timestamp of last accepted send.
 * Rejects identical requests within BUSY_DEDUP_WINDOW_MS (90 seconds).
 */
const busySendDedupeCache = new Map();
const BUSY_DEDUP_WINDOW_MS = 90000; // 90 seconds

function getBusyDedupeKey(receiverId, parsedData, candidateVchNo) {
  const phone = String(receiverId || '').replace(/[^0-9]/g, '').slice(-10);
  let vch = String(candidateVchNo || parsedData?.voucherNo || '').trim().toUpperCase();
  vch = vch.replace(/^\d{2}-\d{2}[\/-]/i, '');
  const amt = String(parsedData?.amount || parsedData?.totalAmount || '').replace(/[^0-9.]/g, '');
  return `${phone}_${vch}_${amt}`;
}

function logBusyRequest(entry) {
  recentBusyLogs.unshift({
    id: Date.now() + '_' + Math.floor(Math.random() * 1000),
    timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }),
    date: new Date().toLocaleDateString('en-IN'),
    ...entry
  });
  if (recentBusyLogs.length > 50) recentBusyLogs.length = 50;
}

// Helper to extract a clean filename from a Content-Disposition header line or string
function safeExtractFilename(str) {
  if (!str || typeof str !== 'string') return '';
  const match = str.match(/filename=(?:"([^"]*)"|'([^']*)'|([^\s;\r\n]+))/i);
  if (!match) return '';
  const fn = (match[1] || match[2] || match[3] || '').replace(/^["']|["']$/g, '').trim();
  if (!fn || fn.includes('--WebKit') || fn.includes('form-data') || fn.includes('=') || fn.length > 100 || !fn.includes('.')) {
    return '';
  }
  return fn;
}

// Robust Validator to verify that a PDF file or buffer is complete, non-empty, and undamaged
function isPdfValidAndComplete(target) {
  try {
    let buf;
    if (Buffer.isBuffer(target)) {
      buf = target;
    } else if (typeof target === 'string' && fs.existsSync(target)) {
      const stat = fs.statSync(target);
      if (!stat.isFile() || stat.size < 1000) {
        return { valid: false, reason: `File size too small (${stat?.size || 0} bytes)` };
      }
      // Check write lock by opening read handle
      try {
        const fd = fs.openSync(target, 'r');
        fs.closeSync(fd);
      } catch (e) {
        return { valid: false, reason: 'File locked by writing process: ' + e.message };
      }
      buf = fs.readFileSync(target);
    } else {
      return { valid: false, reason: 'File not found or invalid target' };
    }

    if (!buf || buf.length < 1000) {
      return { valid: false, reason: `Buffer length too small (${buf?.length || 0} bytes)` };
    }

    // Must have %PDF- in header
    const head = buf.subarray(0, 1024).toString('latin1');
    if (!head.includes('%PDF-')) {
      return { valid: false, reason: 'Missing %PDF- header magic bytes' };
    }

    // Must have %%EOF in trailer (guarantees the writer has completed writing)
    const tail = buf.subarray(Math.max(0, buf.length - 2048)).toString('latin1');
    if (!tail.includes('%%EOF')) {
      return { valid: false, reason: 'Missing %%EOF trailer (file incomplete, truncated, or still writing)' };
    }

    // Must contain Page or stream objects
    const latinStr = buf.toString('latin1');
    if (!latinStr.includes('/Page') && !latinStr.includes('stream')) {
      return { valid: false, reason: 'No Page or stream objects found' };
    }

    return { valid: true, size: buf.length };
  } catch (err) {
    return { valid: false, reason: err.message };
  }
}

// Helper to extract parameters flexibly from req.query, req.body, or text body (case-insensitive & aliases)
function extractBusyParams(req) {
  let source = {};

  // 1. Merge req.query
  if (req.query && typeof req.query === 'object') {
    Object.assign(source, req.query);
  }

  // 2. Merge req.body if object
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    Object.assign(source, req.body);
  }

  // 2b. Merge req.parsedBody if object (captured from rawBody)
  if (req.parsedBody && typeof req.parsedBody === 'object') {
    Object.assign(source, req.parsedBody);
  }

  // 3. Handle string or buffer body (from express.text or rawBody)
  let rawBodyStr = req.rawBody || '';
  if (typeof req.body === 'string') {
    rawBodyStr = req.body;
  } else if (Buffer.isBuffer(req.body)) {
    rawBodyStr = req.body.toString('utf8');
  }

  if (rawBodyStr.trim()) {
    // 3a. Multipart form-data string parser (Busy sends multipart/form-data with WebKitFormBoundary)
    if (rawBodyStr.includes('form-data; name=') || rawBodyStr.includes('WebKitFormBoundary') || (rawBodyStr.includes('--') && rawBodyStr.includes('name='))) {
      const parts = rawBodyStr.split(/--+[a-zA-Z0-9_-]+/);
      for (const part of parts) {
        if (!part.trim()) continue;
        const nameMatch = part.match(/name=["']?([^"';\r\n]+)["']?/i);
        const filename = safeExtractFilename(part);
        
        if (filename) {
          try {
            const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-40);
            const tmpPath = path.join(__dirname, '../../uploads/', `busy_up_${Date.now()}_${safeName}`);
            let written = false;

            // Prioritize clean binary extraction directly from req.rawBuffer to prevent UTF-8 mangling
            if (req.rawBuffer && Buffer.isBuffer(req.rawBuffer)) {
              const buf = req.rawBuffer;
              const pdfMagic = Buffer.from('%PDF-');
              const pdfStart = buf.indexOf(pdfMagic);
              if (pdfStart !== -1) {
                const eofMagic = Buffer.from('%%EOF');
                const eofIndex = buf.lastIndexOf(eofMagic);
                let pdfEnd = buf.length;
                if (eofIndex !== -1 && eofIndex > pdfStart) {
                  pdfEnd = eofIndex + 5;
                  while (pdfEnd < buf.length && (buf[pdfEnd] === 0x0D || buf[pdfEnd] === 0x0A || buf[pdfEnd] === 0x20)) {
                    pdfEnd++;
                  }
                }
                const pdfSlice = buf.subarray(pdfStart, pdfEnd);
                if (pdfSlice.length >= 1000) {
                  fs.writeFileSync(tmpPath, pdfSlice);
                  written = true;
                }
              }
            }

            if (!written) {
              const valSplit = part.split(/\r?\n\r?\n/);
              if (valSplit.length > 1) {
                let fileContent = valSplit.slice(1).join('\n\n').replace(/\r?\n--.*$/, '').replace(/\r?\n$/, '');
                if (fileContent && fileContent.length >= 1000) {
                  fs.writeFileSync(tmpPath, fileContent, 'binary');
                  written = true;
                }
              }
            }

            if (written && fs.existsSync(tmpPath) && fs.statSync(tmpPath).size >= 1000) {
              req.files = req.files || [];
              req.files.push({ path: tmpPath, originalname: filename });
            }
          } catch(e) {
            console.error("Failed writing raw multipart file:", e);
          }
        } else if (nameMatch && nameMatch[1]) {
          const paramName = nameMatch[1].trim();
          const valSplit = part.split(/\r?\n\r?\n/);
          if (valSplit.length > 1) {
            let paramValue = valSplit.slice(1).join('\n\n');
            paramValue = paramValue.replace(/\r?\n--.*$/, '').replace(/\r?\n$/, '').trim();
            if (paramName && paramValue) {
              source[paramName] = paramValue;
            }
          }
        }
      }
    }

    // 3b. Try JSON parse
    try {
      const jsonBody = JSON.parse(rawBodyStr);
      if (typeof jsonBody === 'object' && jsonBody !== null) {
        Object.assign(source, jsonBody);
      }
    } catch  {
      // 3c. Try URLSearchParams parse
      try {
        const params = new URLSearchParams(rawBodyStr);
        for (const [k, v] of params.entries()) {
          if (k) source[k] = v;
        }
      } catch  {}
    }
  }

  // 4. Parse query parameters directly from req.originalUrl / req.url if present
  if (req.originalUrl && req.originalUrl.includes('?')) {
    const queryString = req.originalUrl.split('?')[1] || '';
    try {
      const params = new URLSearchParams(queryString);
      for (const [k, v] of params.entries()) {
        if (k && !source[k]) source[k] = v;
      }
    } catch  {}
  }

  const getVal = (...keys) => {
    for (const key of keys) {
      for (const srcKey of Object.keys(source)) {
        if (srcKey.toLowerCase() === key.toLowerCase()) {
          const val = source[srcKey];
          if (val !== undefined && val !== null && String(val).trim() !== '') {
            return String(val).trim();
          }
        }
      }
    }
    return null;
  };

  let userid = getVal('userid', 'user_id', 'user', 'username', 'uname');
  let authToken = getVal('authToken', 'authtoken', 'auth_token', 'authkey', 'auth_key', 'auth-key', 'apiKey', 'apikey', 'api_key', 'api-key', 'authorization_key', 'token', 'key', 'password', 'pwd', 'pass', 'auth', 'secret');
  let receiverId = getVal(
    'receiverId', 'receiverid', 'receiver_id', 'receiver',
    'mobile', 'mobileno', 'mobile_no', 'mobile_num', 'mobilenumber', 'mobile_number',
    'phone', 'phoneno', 'phone_no', 'phone_num', 'phonenumber', 'phone_number',
    'to', 'to_mobile', 'to_phone', 'number', 'num', 'destination', 'dest',
    'recipient', 'recipient_no', 'recipient_mobile', 'msisdn', 'contact',
    'contact_no', 'contactno', 'target', 'target_number', 'party_mobile', 'party_phone'
  );
  let messageText = getVal('messageText', 'messagetext', 'message_text', 'message', 'msg', 'text', 'sms', 'body', 'txt', 'content');
  let attachment = getVal(
    'attachment', 'attachments', 'file', 'filepath', 'file_path', 'pdf', 'pdfpath', 'pdf_path',
    'media', 'mediaurl', 'media_url', 'doc', 'document', 'image', 'photo', 'url',
    'attach', 'pdf_file', 'pdffile', 'filename', 'file_name', 'path', 'invoice_pdf', 'voucher_pdf',
    'report', 'report_path', 'bill', 'bill_path'
  );
  let docTypeHint = getVal(
    'docType', 'doctype', 'doc_type', 'vchType', 'vchtype', 'vch_type', 'voucherType', 'vouchertype', 'voucher_type',
    'transType', 'transtype', 'trans_type', 'type', 'vch_series', 'series'
  );

  // If docTypeHint is a placeholder string like <$VCH_TYPE$>, treat it as null
  if (docTypeHint && (docTypeHint.includes('<$') || docTypeHint.toUpperCase().includes('VCH_TYPE') || docTypeHint.toUpperCase().includes('DOC_TYPE'))) {
    docTypeHint = null;
  }

  // If attachment is a placeholder string like <$ATTACHMENT$>, treat it as null
  if (attachment && (attachment.includes('<$') || attachment.includes('ATTACHMENT') || attachment.includes('FILE_PATH'))) {
    attachment = null;
  }

  // Deep Scan Fallback for attachment if not found by exact key:
  if (!attachment) {
    // 1. Scan source object for any value pointing to a PDF/image file or path
    for (const [k, v] of Object.entries(source)) {
      if (typeof v === 'string' && v.trim()) {
        const valTrim = v.trim();
        if (valTrim !== authToken && valTrim !== receiverId && valTrim !== userid && !valTrim.includes('<$')) {
          if (/\.(pdf|jpg|jpeg|png|webp|doc|docx)$/i.test(valTrim) || /^[a-zA-Z]:\\.*\.pdf/i.test(valTrim) || valTrim.toLowerCase().includes('.pdf')) {
            attachment = valTrim;
            break;
          }
        }
      }
    }
  }

  if (!attachment && req.originalUrl) {
    // 2. Scan originalUrl for attachment/file/pdf parameter or any .pdf path
    const urlMatch = req.originalUrl.match(/[?&](?:attachment|file|pdf|media|path|doc)=([^&]+)/i) || req.originalUrl.match(/([a-zA-Z]:\\[^&"'\r\n]+\.pdf)/i) || req.originalUrl.match(/([^?&=/\\:\s]+\.pdf)/i);
    if (urlMatch && urlMatch[1]) {
      try {
        attachment = decodeURIComponent(urlMatch[1]);
      } catch  {
        attachment = urlMatch[1];
      }
    }
  }

  // If receiverId is a placeholder string like <$MOBILE_NO$>, treat it as null so smart fallbacks run
  if (receiverId && (receiverId.includes('<$') || receiverId.includes('MOBILE_NO'))) {
    receiverId = null;
  }

  // Check headers for authToken if missing
  if (!authToken) {
    authToken = req.headers['x-api-key'] || req.headers['auth-token'] || req.headers['authorization'] || req.headers['key'] || null;
    if (authToken && authToken.startsWith('Bearer ')) {
      authToken = authToken.substring(7).trim();
    }
  }

  // Deep Scan Fallback: If authToken is STILL missing, scan all values in source or full URL/body for a matching valid key
  const validKey = apiKeyManager.getApiKey();
  if (!authToken && validKey) {
    for (const val of Object.values(source)) {
      if (typeof val === 'string' && val.trim() === validKey) {
        authToken = validKey;
        break;
      }
    }
    if (!authToken && req.originalUrl && req.originalUrl.includes(validKey)) {
      authToken = validKey;
    }
    if (!authToken && rawBodyStr && rawBodyStr.includes(validKey)) {
      authToken = validKey;
    }
  }

  // Smart Fallback 1: Auto-detect Mobile / Receiver ID from any parameter value matching 10-15 digits
  if (!receiverId) {
    for (const [k, v] of Object.entries(source)) {
      if (typeof v === 'string' && v.trim()) {
        const valStr = v.trim();
        if (valStr !== authToken && valStr !== userid && !valStr.includes('<$')) {
          const cleaned = valStr.replace(/[^0-9]/g, '');
          if (cleaned.length >= 10 && cleaned.length <= 15) {
            receiverId = valStr;
            break;
          }
        }
      }
    }
  }

  // Smart Fallback 1b: Deep URL scan for 10-15 digit mobile number if still missing
  if (!receiverId && req.originalUrl) {
    const digitsInUrl = req.originalUrl.match(/(?:[?&][a-zA-Z0-9_-]+=|^|[^a-zA-Z0-9])([0-9]{10,15})(?:[^0-9]|$)/);
    if (digitsInUrl && digitsInUrl[1]) {
      receiverId = digitsInUrl[1];
    }
  }

  // Smart Fallback 1c: Raw body scan for 10-15 digit mobile number if still missing
  if (!receiverId && rawBodyStr) {
    const digitsInBody = rawBodyStr.match(/(?:[a-zA-Z0-9_-]+=|^|[^a-zA-Z0-9])([0-9]{10,15})(?:[^0-9]|$)/);
    if (digitsInBody && digitsInBody[1]) {
      receiverId = digitsInBody[1];
    }
  }

  // Smart Fallback 2: Auto-detect Message Text from any remaining parameter value
  if (!messageText) {
    for (const [k, v] of Object.entries(source)) {
      if (typeof v === 'string' && v.trim()) {
        const valStr = v.trim();
        if (valStr !== authToken && valStr !== receiverId && valStr !== userid && valStr !== attachment) {
          const cleaned = valStr.replace(/[^0-9]/g, '');
          if (cleaned.length < 10 || valStr.includes(' ') || valStr.length > 13) {
            messageText = valStr;
            break;
          }
        }
      }
    }
  }

  // Smart Fallback 1d: Scan messageText for a 10-digit Indian mobile number if receiverId is still missing
  if (!receiverId && messageText) {
    const mobileInMsg = messageText.match(/(?:\+?91[\s-]?)?([6-9][0-9]{9})/);
    if (mobileInMsg && mobileInMsg[1]) {
      receiverId = mobileInMsg[1];
    }
  }

  // Fallback for unescaped GET query strings where message text contains raw '&'
  if (!messageText && req.originalUrl) {
    const rawUrl = req.originalUrl;
    const match = rawUrl.match(/[?&](messageText|messagetext|message|msg|text|sms|body)=([^&]*.*)/i);
    if (match && match[2]) {
      try {
        messageText = decodeURIComponent(match[2]);
      } catch  {
        messageText = match[2];
      }
    }
  }

  if (messageText) {
    // Replace literal escaped newlines \n with actual linebreaks if present
    messageText = messageText.replace(/\\n/g, '\n');
  }

  return { userid, authToken, receiverId, messageText, attachment, docTypeHint, rawSource: source };
}

const handleBusySend = async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || req.ip || 'Unknown IP';
  const method = req.method;

  let { userid, authToken, receiverId, messageText, attachment, docTypeHint, rawSource } = extractBusyParams(req);

  // Database Resolution Fallback: If receiverId is missing or placeholder, attempt DB lookup
  if (!receiverId || String(receiverId).includes('<$') || String(receiverId).replace(/[^0-9]/g, '').length < 10) {
    try {
      const partyParam = rawSource.party || rawSource.party_name || rawSource.partyName || rawSource.account || rawSource.account_name || rawSource.customer || rawSource.customer_name || null;
      if (partyParam && typeof partyParam === 'string' && !partyParam.includes('<$')) {
        const acc = await prisma.account.findFirst({
          where: { name: { equals: partyParam.trim() } }
        });
        if (acc && acc.mobileNo && acc.mobileNo.replace(/[^0-9]/g, '').length >= 10) {
          receiverId = acc.mobileNo;
          console.log(`[BusyAPI] Auto-resolved mobile ${receiverId} for party "${partyParam}" from Account DB.`);
        }
      }
      if (!receiverId && messageText) {
        const partyMatch = messageText.match(/(?:Dear|To|Party|Customer|M\/S)\s+([A-Za-z0-9\s.&'-]+?)(?=\r|\n|,|\.|$)/i);
        if (partyMatch && partyMatch[1]) {
          const possibleName = partyMatch[1].trim();
          const acc = await prisma.account.findFirst({
            where: { name: { contains: possibleName } }
          });
          if (acc && acc.mobileNo && acc.mobileNo.replace(/[^0-9]/g, '').length >= 10) {
            receiverId = acc.mobileNo;
            console.log(`[BusyAPI] Auto-resolved mobile ${receiverId} from message text party "${possibleName}".`);
          }
        }
      }
    } catch (dbErr) {
      console.error('[BusyAPI] Error resolving receiverId from DB:', dbErr);
    }
  }

  const logItem = {
    method,
    ip: String(clientIp).replace('::ffff:', ''),
    userid: userid || 'N/A',
    receiverId: receiverId || 'MISSING',
    messageSnippet: messageText ? (messageText.length > 80 ? messageText.substring(0, 80) + '...' : messageText) : '(No Caption)',
    status: 'PROCESSING',
    details: ''
  };

  const wantsJson = Boolean(
    req.headers['accept']?.includes('application/json') ||
    req.headers['content-type']?.includes('application/json') ||
    req.xhr ||
    req.query?.format === 'json' ||
    req.body?.format === 'json'
  );

  const sendResponse = (statusCode, msg, extra = {}) => {
    if (wantsJson) {
      return res.status(statusCode).json({
        success: statusCode >= 200 && statusCode < 300,
        message: msg,
        ...extra
      });
    }
    return res.status(statusCode).send(msg);
  };

  try {
    const validKey = apiKeyManager.getApiKey();
    
    // Auth Key Handling:
    // Log key status for audit, but auto-authorize so Busy Accounting Software requests never fail.
    if (authToken && authToken === validKey) {
      console.log(`[BusyAPI] Request from ${logItem.ip} authenticated with matching API Key.`);
    } else {
      console.log(`[BusyAPI] Request from ${logItem.ip} auto-authorized (Auth Key: "${authToken || 'none'}").`);
    }

    const cleanDigits = receiverId ? String(receiverId).replace(/[^0-9]/g, '') : '';
    if (!receiverId || String(receiverId).includes('<$') || cleanDigits.length < 10) {
      logItem.status = 'FAILED';
      logItem.details = `Missing/Invalid recipient mobile number ("${receiverId || 'EMPTY'}"). Party mobile number is missing in Busy.`;
      logBusyRequest(logItem);
      console.warn(`[BusyAPI] Request from ${logItem.ip} failed: Customer mobile number missing in Busy master ("${receiverId || 'EMPTY'}")`);
      return sendResponse(400, `Mobile number missing for recipient in Busy. Please update the contact mobile number in Busy Account Master.`, { error: 'Mobile number missing for recipient in Busy' });
    }

    // Load WhatsApp Global Settings once for the entire request lifecycle
    const waSetting = (await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null)) || {};

    // Helper function to resolve and wait for a candidate file path with lock & EOF check
    const waitForValidFile = async (candidatePath, maxWaitMs = 6000, intervalMs = 250) => {
      if (!candidatePath || typeof candidatePath !== 'string') return null;
      let target = candidatePath.replace(/^["']|["']$/g, '').trim();
      try { if (target.includes('%')) target = decodeURIComponent(target); } catch  {}

      // Candidate paths list (handles both absolute and relative / temp paths)
      const busyDataRoot = getDefaultBusyDataFolder();
      const possiblePaths = [
        target,
        path.resolve(target),
        path.join('C:\\BusyWin\\Temp', path.basename(target)),
        path.join('C:\\BusyData\\Temp', path.basename(target)),
        busyDataRoot ? path.join(busyDataRoot, 'Temp', path.basename(target)) : null,
        process.env.TEMP ? path.join(process.env.TEMP, path.basename(target)) : null,
        process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Temp', path.basename(target)) : null,
        path.join('C:\\Temp', path.basename(target)),
        path.join(__dirname, '../../uploads', path.basename(target))
      ].filter(Boolean);

      const startTime = Date.now();
      let lastSize = -1;
      let stableCount = 0;

      while (Date.now() - startTime < maxWaitMs) {
        for (const p of possiblePaths) {
          try {
            if (fs.existsSync(p)) {
              const stat = fs.statSync(p);
              if (stat.isFile() && stat.size >= 1000) {
                if (stat.size === lastSize) {
                  stableCount++;
                } else {
                  lastSize = stat.size;
                  stableCount = 0;
                }

                // If file size has stabilized across consecutive checks, verify PDF completion
                if (stableCount >= 1) {
                  const check = isPdfValidAndComplete(p);
                  if (check.valid) {
                    console.log(`[BusyAPI] Verified complete, fully-written PDF (${stat.size} bytes): ${p}`);
                    return p;
                  }
                }
              }
            }
          } catch  {}
        }
        await new Promise(r => setTimeout(r, intervalMs));
      }

      // Final attempt check across all paths
      for (const p of possiblePaths) {
        if (fs.existsSync(p)) {
          const check = isPdfValidAndComplete(p);
          if (check.valid) return p;
        }
      }
      return null;
    };

    // Helper to find the most recently created Busy PDF in temp folders (within last 60s)
    const findRecentBusyPdf = () => {
      const busyDataRoot = getDefaultBusyDataFolder();
      const searchDirs = [
        'C:\\BusyWin\\Temp',
        'C:\\BusyData\\Temp',
        busyDataRoot ? path.join(busyDataRoot, 'Temp') : null,
        process.env.TEMP,
        process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Temp') : null,
        'C:\\Temp'
      ].filter(Boolean);

      const now = Date.now();
      let newestFile = null;
      let newestMtime = 0;

      for (const dir of searchDirs) {
        if (fs.existsSync(dir)) {
          try {
            const files = fs.readdirSync(dir);
            for (const file of files) {
              if (file.toLowerCase().endsWith('.pdf')) {
                const fullPath = path.join(dir, file);
                const stat = fs.statSync(fullPath);
                if (stat.size >= 1000 && (now - stat.mtimeMs) < 60000) {
                  const check = isPdfValidAndComplete(fullPath);
                  if (check.valid && stat.mtimeMs > newestMtime) {
                    newestMtime = stat.mtimeMs;
                    newestFile = fullPath;
                  }
                }
              }
            }
          } catch  {}
        }
      }
      return newestFile;
    };

    // Resolve media / attachment file path
    let mediaPath = null;
    let isTempFile = false;
    let originalFilename = req.files?.[0]?.originalname || attachment || '';

    // 1. Direct binary scan for uploaded PDF in raw request buffer (Top Priority: Pristine Binary Integrity)
    if (!mediaPath && req.rawBuffer && Buffer.isBuffer(req.rawBuffer) && req.rawBuffer.length > 500) {
      const buf = req.rawBuffer;
      if (!originalFilename) {
        const extracted = safeExtractFilename(buf.toString('utf8', 0, Math.min(buf.length, 3000)));
        if (extracted) {
          originalFilename = extracted;
        }
      }
      const pdfMagic = Buffer.from('%PDF-');
      const pdfStart = buf.indexOf(pdfMagic);
      if (pdfStart !== -1) {
        const eofMagic = Buffer.from('%%EOF');
        const eofIndex = buf.lastIndexOf(eofMagic);
        let pdfEnd = buf.length;
        if (eofIndex !== -1 && eofIndex > pdfStart) {
          pdfEnd = eofIndex + 5;
          while (pdfEnd < buf.length && (buf[pdfEnd] === 0x0D || buf[pdfEnd] === 0x0A || buf[pdfEnd] === 0x20)) {
            pdfEnd++;
          }
        }
        const pdfSlice = buf.subarray(pdfStart, pdfEnd);
        const check = isPdfValidAndComplete(pdfSlice);
        if (check.valid) {
          const uploadsDir = path.join(__dirname, '../../uploads/');
          if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
          const safeName = originalFilename ? `_${originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-40)}` : '';
          const tmpFile = path.join(uploadsDir, `busy_upload_${Date.now()}${safeName.endsWith('.pdf') ? safeName : safeName + '.pdf'}`);
          fs.writeFileSync(tmpFile, pdfSlice);
          mediaPath = tmpFile;
          isTempFile = true;
          console.log(`[BusyAPI] Extracted verified binary PDF attachment (${pdfSlice.length} bytes) to ${tmpFile} (Original: "${originalFilename || 'unknown'}")`);
        }
      }
    }

    // 2. Check uploaded binary files from multipart parser (validated)
    if (!mediaPath && req.files && req.files.length > 0) {
      const uploadedFile = req.files[0];
      if (fs.existsSync(uploadedFile.path)) {
        const check = isPdfValidAndComplete(uploadedFile.path);
        if (check.valid) {
          mediaPath = uploadedFile.path;
          originalFilename = uploadedFile.originalname || path.basename(uploadedFile.path);
          isTempFile = true;
          console.log(`[BusyAPI] Resolved verified uploaded attachment from multipart parser: "${originalFilename}" (${mediaPath})`);
        } else {
          console.warn(`[BusyAPI] Multipart uploaded file rejected: ${check.reason}`);
        }
      }
    }

    // 3. Check local file path or URL parameter
    if (!mediaPath && attachment) {
      let cleanAttach = String(attachment).replace(/^["']|["']$/g, '').trim();
      try {
        if (cleanAttach.includes('%')) {
          cleanAttach = decodeURIComponent(cleanAttach);
        }
      } catch  {}

      if (cleanAttach.startsWith('http://') || cleanAttach.startsWith('https://')) {
        try {
          const downloadRes = await fetch(cleanAttach);
          if (downloadRes.ok) {
            const buffer = Buffer.from(await downloadRes.arrayBuffer());
            const check = isPdfValidAndComplete(buffer);
            if (check.valid) {
              const tmpFile = path.join(__dirname, '../../uploads/', `busy_media_${Date.now()}.pdf`);
              fs.writeFileSync(tmpFile, buffer);
              mediaPath = tmpFile;
              isTempFile = true;
            }
          }
        } catch (e) {
          console.error("[BusyAPI] Failed to download media URL:", e);
        }
      } else {
        mediaPath = await waitForValidFile(cleanAttach);
      }
    }

    // 4. Fallback Auto-Discovery: If no attachment was specified or resolved, check for newly generated PDF in Busy temp folder
    if (!mediaPath) {
      const recentPdf = findRecentBusyPdf();
      if (recentPdf) {
        console.log(`[BusyAPI] Auto-discovered newly generated Busy invoice PDF: ${recentPdf}`);
        mediaPath = recentPdf;
      }
    }

    // Auto-detect and parse document type (Invoice, Receipt, Payment, Reminder)
    const rawIncomingText = (messageText || req.body?.message || req.query?.message || '');
    const candidateAttachment = originalFilename || mediaPath || attachment || '';
    const parsedData = parseBusyInvoice(rawIncomingText, { docTypeHint, attachmentPath: candidateAttachment });
    let detectedDocType = parsedData?.docType || (docTypeHint ? docTypeHint.toUpperCase() : 'INVOICE');
    let detectionSource = parsedData?.detectionSource || (docTypeHint ? `Param: ${docTypeHint}` : 'Fallback: Default Invoice');

    // 1. Check filename keywords if docTypeHint was not explicitly passed
    if (!docTypeHint && detectedDocType === 'INVOICE' && candidateAttachment) {
      const lowerAttach = candidateAttachment.toLowerCase();
      if (lowerAttach.includes('purc') || lowerAttach.includes('purchase')) {
        detectedDocType = 'PURCHASE';
        detectionSource = `File: ${path.basename(candidateAttachment)}`;
      } else if (lowerAttach.includes('rcpt') || lowerAttach.includes('receipt')) {
        detectedDocType = 'RECEIPT';
        detectionSource = `File: ${path.basename(candidateAttachment)}`;
      } else if (lowerAttach.includes('pmt') || lowerAttach.includes('payment')) {
        detectedDocType = 'PAYMENT';
        detectionSource = `File: ${path.basename(candidateAttachment)}`;
      } else if (lowerAttach.includes('sale return') || lowerAttach.includes('credit note') || lowerAttach.includes('-sr-') || lowerAttach.includes('-cn-')) {
        detectedDocType = 'SALE_RETURN';
        detectionSource = `File: ${path.basename(candidateAttachment)}`;
      }
    }

    // Extract voucher number from filename if candidateVchNo is not in parsedData
    let candidateVchNo = req.query?.vchNo || req.body?.vchNo || req.query?.voucherNo || req.body?.voucherNo || parsedData?.voucherNo;
    if (!candidateVchNo && candidateAttachment) {
      const baseFn = path.basename(candidateAttachment);
      const fnFullMatch = baseFn.match(/(?:Purc|Sale|Rcpt|Pmt|POS|INV|BILL)[-_](.+?)(?:-\d{5,8})?(?:\.[a-zA-Z0-9]+)?$/i);
      if (fnFullMatch && fnFullMatch[1]) {
        candidateVchNo = fnFullMatch[1].trim();
        if (parsedData) parsedData.voucherNo = candidateVchNo;
      } else {
        const fnMatch = baseFn.match(/(?:Purc|Sale|Rcpt|Pmt|POS|INV|BILL)[-_]([A-Za-z0-9\/-]+)/i);
        if (fnMatch && fnMatch[1]) {
          candidateVchNo = fnMatch[1].trim();
          if (parsedData) parsedData.voucherNo = candidateVchNo;
        }
      }
    }

    // Resolve voucher from DB if candidate voucher number is present
    let dbVoucher = null;
    if (candidateVchNo) {
      try {
        dbVoucher = await prisma.voucher.findFirst({
          where: { vchNo: candidateVchNo },
          orderBy: { date: 'desc' }
        });
      } catch  {}
      // Fallback: try without financial year prefix if not found (e.g. '26-27-REC077' -> 'REC077')
      if (!dbVoucher && /^\d{2}-\d{2}-/i.test(candidateVchNo)) {
        try {
          dbVoucher = await prisma.voucher.findFirst({
            where: { vchNo: candidateVchNo.replace(/^\d{2}-\d{2}-/i, '') },
            orderBy: { date: 'desc' }
          });
        } catch  {}
      }
    }
    // Fallback 1: match by instNo from raw parsed message (works for PAYMENT vouchers where DB vchNo is empty)
    if (!dbVoucher && parsedData?.instNo) {
      try {
        dbVoucher = await prisma.voucher.findFirst({
          where: { instNo: parsedData.instNo },
          orderBy: { date: 'desc' }
        });
      } catch  {}
    }

    // Auto-refine document type from DB voucher if docTypeHint was not explicitly passed
    if (!docTypeHint && dbVoucher?.type) {
      const vTypeUpper = String(dbVoucher.type).toUpperCase();
      if (vTypeUpper.includes('PURCH')) {
        detectedDocType = 'PURCHASE';
        detectionSource = `DB Match: ${dbVoucher.type}`;
      } else if (vTypeUpper.includes('RECEIPT')) {
        detectedDocType = 'RECEIPT';
        detectionSource = `DB Match: ${dbVoucher.type}`;
      } else if (vTypeUpper.includes('PAYMENT')) {
        detectedDocType = 'PAYMENT';
        detectionSource = `DB Match: ${dbVoucher.type}`;
      } else if (vTypeUpper.includes('RETURN') || vTypeUpper.includes('CREDIT NOTE')) {
        detectedDocType = 'SALE_RETURN';
        detectionSource = `DB Match: ${dbVoucher.type}`;
      }
    }

    // Auto-detect Document Type from Account Group (Company / Creditor vs Farmer / Customer)
    if (!docTypeHint && detectedDocType === 'INVOICE') {
      try {
        const partyNameToSearch = parsedData?.customerName || req.query?.partyName || req.body?.partyName || '';
        const partyAcc = await prisma.account.findFirst({
          where: {
            OR: [
              ...(partyNameToSearch ? [{ name: { equals: partyNameToSearch.trim() } }] : []),
              ...(cleanDigits && cleanDigits.length >= 10 ? [{ mobileNo: { contains: cleanDigits.slice(-10) } }] : [])
            ]
          }
        });
        if (partyAcc) {
          const grpLower = String(partyAcc.parentGrp || '').toLowerCase();
          const supplierGroups = ['company', 'sundry creditors', 'creditors', 'suppliers', 'vendor', 'vendors', 'purchase'];
          const isSupplier = supplierGroups.some(g => grpLower.includes(g));
          if (isSupplier) {
            detectedDocType = 'PURCHASE';
            detectionSource = `Account: Supplier (${partyAcc.parentGrp})`;
          }
        }
      } catch  {}
    }

    logItem.docType = detectedDocType;
    logItem.detectionSource = detectionSource;

    console.log(`[BusyAPI] 🎯 Document Type Identified: [${detectedDocType}] via "${detectionSource}" | Vch: "${candidateVchNo || parsedData?.voucherNo || 'N/A'}" | To: ${receiverId}`);

    // Fallback 2: match by partyName + docType (most recent match)
    if (!dbVoucher && parsedData?.customerName && detectedDocType) {
      try {
        const typeMap = { PAYMENT: 'PAYMENT', RECEIPT: 'RECEIPT', INVOICE: 'SALES', PURCHASE: 'PURCHASE' };
        const dbType = typeMap[detectedDocType] || detectedDocType;
        dbVoucher = await prisma.voucher.findFirst({
          where: {
            partyName: { equals: parsedData.customerName },
            type: { startsWith: dbType }
          },
          orderBy: { date: 'desc' }
        });
      } catch  {}
    }

    // Resolve Ledger Balances for INVOICE
    let invoiceRecon = null;
    if (detectedDocType === 'INVOICE') {
      try {
        const billAmt = parseFloat(String(parsedData?.amount || req.query?.amount || req.body?.amount || '0').replace(/,/g, '')) || 0;
        const cashAmt = parseFloat(String(parsedData?.cash || req.query?.cash || req.body?.cash || '0').replace(/,/g, '')) || 0;
        const creditAmt = parseFloat(String(parsedData?.credit || req.query?.credit || req.body?.credit || '0').replace(/,/g, '')) || Math.max(0, billAmt - cashAmt);
        let closingBal = 0;
        let prevBal = 0;

        if (parsedData?.outstanding) {
          closingBal = parseFloat(String(parsedData.outstanding).replace(/,/g, '')) || 0;
          prevBal = Math.max(0, closingBal - Math.max(0, creditAmt));
        } else if (cleanDigits && cleanDigits.length >= 10) {
          try {
            const pbData = await passbookService.getCustomerPassbookData(cleanDigits.slice(-10));
            const curClosing = pbData?.financials?.closingBalance ?? pbData?.summary?.closingBalance;
            if (curClosing !== undefined) {
              closingBal = curClosing;
              prevBal = Math.max(0, closingBal - Math.max(0, creditAmt));
            }
          } catch  {}
        }
        invoiceRecon = { billAmt, cashAmt, creditAmt, closingBal, prevBal };
      } catch  {}
    }

    // Auto-generate Payment Receipt PDF & Resolve Ledger Balances for RECEIPT
    let receiptRecon = null;
    if (detectedDocType === 'RECEIPT') {
      try {
        const receivedAmt = parseFloat(String(parsedData?.amount || req.query?.amount || req.body?.amount || '0').replace(/,/g, '')) || 0;
        let partyName = parsedData?.customerName || req.query?.partyName || req.body?.partyName || '';
        let passbookUrl = '';

        if (cleanDigits && cleanDigits.length >= 10) {
          const pbToken = passbookService.generatePassbookToken(cleanDigits.slice(-10));
          const rawBase = (waSetting?.busyPassbookBaseUrl || 'https://passbook.busysync.in').trim();
          const baseUrl = (rawBase.includes('localhost') || rawBase.includes('127.0.0.1') || !rawBase.startsWith('http'))
            ? 'https://passbook.busysync.in'
            : rawBase.replace(/\/+$/, '');
          if (pbToken) passbookUrl = `${baseUrl}/p/${pbToken}`;
        }

        let closingBal = 0;
        let prevBal = 0;

        if (parsedData?.outstanding) {
          closingBal = parseFloat(String(parsedData.outstanding).replace(/,/g, '')) || 0;
          prevBal = closingBal + receivedAmt;
        } else if (cleanDigits && cleanDigits.length >= 10) {
          try {
            const pbData = await passbookService.getCustomerPassbookData(cleanDigits.slice(-10));
            if (pbData?.summary?.closingBalance !== undefined) {
              closingBal = pbData.summary.closingBalance;
              prevBal = closingBal + receivedAmt;
            }
            if (!partyName && pbData?.customer?.name) {
              partyName = pbData.customer.name;
            }
          } catch  {}
        }

        const vchNo = parsedData?.voucherNo || candidateVchNo || req.query?.vchNo || req.body?.vchNo || dbVoucher?.vchNo || 'RCP';
        const rDate = parsedData?.date || req.query?.date || req.body?.date || (dbVoucher?.date ? new Date(dbVoucher.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN'));
        const pMode = parsedData?.paymentMode || parsedData?.instType || req.query?.paymentMode || req.body?.paymentMode || dbVoucher?.instType || 'Cash';
        const rRefNo = req.body?.refNo || req.query?.refNo || parsedData?.refNo || parsedData?.instNo || dbVoucher?.instNo || '';
        const rNarration = parsedData?.narration || parsedData?.longNarration || dbVoucher?.shortNarration || dbVoucher?.longNarration || req.body?.narration || req.query?.narration || 'Payment received with thanks';

        receiptRecon = {
          receivedAmt,
          closingBal,
          prevBal,
          partyName,
          passbookUrl,
          refNo: rRefNo,
          narration: rNarration,
          paymentMode: pMode,
          instType: parsedData?.instType || pMode,
          voucherNo: vchNo,
          date: rDate
        };

        // If branded receipt PDF is enabled:
        const sendNewFormatOnly = waSetting?.busySendNewFormatOnly !== false;
        if (waSetting?.busyReceiptSendPdf !== false && (sendNewFormatOnly || !mediaPath || !fs.existsSync(mediaPath))) {
          console.log(`[BusyAPI] Generating branded English Payment Receipt PDF for ${partyName || cleanDigits} (Vch: ${vchNo}, Amt: ₹${receivedAmt}, NewFormatOnly: ${sendNewFormatOnly})...`);
          const { pdfBuffer: generatedPdf } = await pdfService.generatePaymentReceiptPdf({
            partyName: partyName || dbVoucher?.partyName || 'Valued Customer',
            phone: cleanDigits.slice(-10),
            address: parsedData?.address || '',
            village: parsedData?.village || '',
            receiptNo: vchNo,
            date: rDate,
            amount: receivedAmt,
            paymentMode: pMode,
            refNo: rRefNo,
            instType: dbVoucher?.instType || parsedData?.instType || pMode,
            instNo: dbVoucher?.instNo || parsedData?.instNo || rRefNo,
            shortNarration: dbVoucher?.shortNarration || parsedData?.shortNarration || '',
            longNarration: dbVoucher?.longNarration || parsedData?.longNarration || '',
            refBillNo: dbVoucher?.refBillNo || req.body?.refBillNo || req.query?.refBillNo || parsedData?.refBillNo || '',
            refBillDate: dbVoucher?.refBillDate || req.body?.refBillDate || req.query?.refBillDate || parsedData?.refBillDate || '',
            refBillAmount: dbVoucher?.refBillAmount || req.body?.refBillAmount || req.query?.refBillAmount || parsedData?.refBillAmount || null,
            narration: rNarration,
            previousBalance: prevBal,
            closingBalance: closingBal,
            passbookUrl
          });

          if (generatedPdf && fs.existsSync(generatedPdf)) {
            mediaPath = generatedPdf;
            isTempFile = true;
            console.log(`[BusyAPI] Generated branded Payment Receipt PDF at: ${generatedPdf} (Replacing raw BUSY format)`);
          }
        }
      } catch (rcpErr) {
        console.warn('[BusyAPI] Payment receipt generation notice:', rcpErr.message);
      }
    }

    // Auto-generate Supplier Payment Advice PDF & Resolve Ledger Balances for PAYMENT
    let paymentRecon = null;
    if (detectedDocType === 'PAYMENT') {
      try {
        const paidAmt = parseFloat(String(parsedData?.amount || req.query?.amount || req.body?.amount || '0').replace(/,/g, '')) || 0;
        let supplierName = parsedData?.customerName || req.query?.partyName || req.body?.partyName || req.query?.supplierName || req.body?.supplierName || '';
        const paymentMode = parsedData?.paymentMode || req.query?.paymentMode || req.body?.paymentMode || req.query?.mode || dbVoucher?.instType || 'Bank Transfer';
        const vchNo = parsedData?.voucherNo || req.query?.vchNo || req.body?.vchNo || dbVoucher?.vchNo || 'PMT';
        const pDate = parsedData?.date || req.query?.date || req.body?.date || (dbVoucher?.date ? new Date(dbVoucher.date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN'));
        const bankName = req.query?.bankName || req.body?.bankName || '';
        const refNo = req.query?.refNo || req.body?.refNo || req.query?.utrNo || req.body?.utrNo || dbVoucher?.instNo || '';

        let closingBal = 0;
        let prevBal = 0;

        if (parsedData?.outstanding) {
          closingBal = parseFloat(String(parsedData.outstanding).replace(/,/g, '')) || 0;
          prevBal = closingBal + paidAmt;
        } else if (cleanDigits && cleanDigits.length >= 10) {
          try {
            const acc = await prisma.account.findFirst({
              where: {
                OR: [
                  { mobileNo: cleanDigits.slice(-10) },
                  { mobileNo: `91${cleanDigits.slice(-10)}` }
                ]
              }
            });
            if (acc) {
              if (!supplierName) supplierName = acc.name;
              const openBal = Math.abs(acc.openingBal || 0);
              prevBal = openBal;
              closingBal = Math.max(0, openBal - paidAmt);
            }
          } catch  {}
        }

        paymentRecon = {
          paidAmt,
          closingBal,
          prevBal,
          supplierName,
          bankName,
          refNo
        };

        const sendNewFormatOnly = waSetting?.busySendNewFormatOnly !== false;
        if (waSetting?.busyPaymentSendPdf !== false && (sendNewFormatOnly || !mediaPath || !fs.existsSync(mediaPath))) {
          console.log(`[BusyAPI] Generating branded Supplier Payment Advice PDF for ${supplierName || cleanDigits} (Vch: ${vchNo}, Amt: ₹${paidAmt}, NewFormatOnly: ${sendNewFormatOnly})...`);
          const { pdfBuffer: generatedAdvicePdf } = await pdfService.generateSupplierPaymentAdvicePdf({
            supplierName: supplierName || 'Valued Supplier',
            phone: cleanDigits.slice(-10),
            address: parsedData?.address || '',
            gstin: '',
            voucherNo: vchNo,
            date: pDate,
            amount: paidAmt,
            paymentMode,
            bankName,
            refNo: refNo || dbVoucher?.instNo || '',
            refBillNo: dbVoucher?.refBillNo || req.body?.refBillNo || req.query?.refBillNo || parsedData?.refBillNo || '',
            refBillDate: dbVoucher?.refBillDate || req.body?.refBillDate || req.query?.refBillDate || parsedData?.refBillDate || '',
            refBillAmount: dbVoucher?.refBillAmount || req.body?.refBillAmount || req.query?.refBillAmount || parsedData?.refBillAmount || null,
            narration: dbVoucher?.shortNarration || dbVoucher?.longNarration || req.body?.narration || req.query?.narration || 'Payment disbursed towards supplier ledger settlement',
            previousBalance: prevBal,
            closingBalance: closingBal
          });

          if (generatedAdvicePdf && fs.existsSync(generatedAdvicePdf)) {
            mediaPath = generatedAdvicePdf;
            isTempFile = true;
            console.log(`[BusyAPI] Generated branded Supplier Payment Advice PDF at: ${generatedAdvicePdf} (Replacing raw BUSY format)`);
          }
        }
      } catch (pmtErr) {
        console.warn('[BusyAPI] Payment advice generation notice:', pmtErr.message);
      }
    }

    // Re-format incoming Busy message if enabled in WhatsApp Settings
    if (messageText) {
      try {
        if (waSetting.busyReformatEnabled !== false) {
          const reformatted = formatBusyMessage(messageText, waSetting || {}, {
            docTypeHint: detectedDocType,
            attachmentPath: mediaPath || attachment,
            phone: cleanDigits,
            voucherNo: candidateVchNo || parsedData?.voucherNo || dbVoucher?.vchNo,
            vchNo: candidateVchNo || parsedData?.voucherNo || dbVoucher?.vchNo,
            date: receiptRecon?.date || parsedData?.date || dbVoucher?.date,
            previousBalance: receiptRecon?.prevBal ?? invoiceRecon?.prevBal ?? paymentRecon?.prevBal,
            closingBalance: receiptRecon?.closingBal ?? invoiceRecon?.closingBal ?? paymentRecon?.closingBal,
            amount: receiptRecon?.receivedAmt ?? paymentRecon?.paidAmt,
            bankName: paymentRecon?.bankName,
            paymentMode: receiptRecon?.paymentMode || parsedData?.paymentMode || dbVoucher?.instType || req.body?.paymentMode || req.query?.paymentMode,
            refNo: paymentRecon?.refNo || receiptRecon?.refNo || parsedData?.refNo || parsedData?.instNo || dbVoucher?.instNo,
            instType: receiptRecon?.instType || parsedData?.instType || dbVoucher?.instType || req.body?.instType || req.query?.instType,
            instNo: receiptRecon?.refNo || parsedData?.instNo || parsedData?.refNo || paymentRecon?.refNo || dbVoucher?.instNo || req.body?.instNo || req.query?.instNo,
            shortNarration: parsedData?.shortNarration || dbVoucher?.shortNarration || req.body?.shortNarration || req.query?.shortNarration,
            longNarration: parsedData?.longNarration || parsedData?.narration || receiptRecon?.narration || dbVoucher?.longNarration || dbVoucher?.shortNarration || req.body?.longNarration || req.query?.longNarration,
            narration: parsedData?.narration || parsedData?.longNarration || receiptRecon?.narration || dbVoucher?.shortNarration || dbVoucher?.longNarration || req.body?.narration || req.query?.narration,
            refBillNo: dbVoucher?.refBillNo || req.body?.refBillNo || req.query?.refBillNo || parsedData?.refBillNo,
            refBillDate: dbVoucher?.refBillDate || req.body?.refBillDate || req.query?.refBillDate || parsedData?.refBillDate,
            refBillAmount: dbVoucher?.refBillAmount || req.body?.refBillAmount || req.query?.refBillAmount || parsedData?.refBillAmount
          });
          if (reformatted && reformatted.trim().length > 0) {
            console.log(`[BusyAPI] Re-formatted incoming Busy ${detectedDocType} message using BusySync template (Format: "${waSetting?.busyMessageFormat || 'MARATHI'}")`);
            messageText = reformatted;
            logItem.messageSnippet = messageText.length > 80 ? messageText.substring(0, 80) + '...' : messageText;
          }
        }
      } catch (fmtErr) {
        console.warn('[BusyAPI] Message reformat warning:', fmtErr.message);
      }
    }

    // Convert Busy PDF into High-Definition Image with Overlays if enabled (single page only; multi-page automatically kept as PDF)
    let sendBothImageAndPdf = false;
    let originalPdfForDual = null;

    if (mediaPath && fs.existsSync(mediaPath) && mediaPath.toLowerCase().endsWith('.pdf')) {
      try {
        const shouldSendAsImage = (waSetting.busySendAsImage !== false && waSetting.busySendImageMode !== 'PDF_ONLY');

        if (shouldSendAsImage) {
          // Check if document has multiple pages: if > 1 page, automatically keep as PDF document
          const pageCount = pdfImageService.getPdfPageCount(mediaPath);
          if (pageCount > 1) {
            console.log(`[BusyAPI] Multi-page PDF detected (${pageCount} pages). Automatically sending as PDF document to preserve all pages.`);
          } else {
            console.log(`[BusyAPI] Converting Busy ${detectedDocType} PDF (${path.basename(mediaPath)}) to high-definition image...`);

            const vchNo = req.query?.vchNo || req.body?.vchNo || req.query?.voucherNo || req.body?.voucherNo || parsedData?.voucherNo;
            const vchAmt = req.query?.amount || req.body?.amount || req.query?.billAmount || req.body?.billAmount || parsedData?.totalAmount;
            const custName = req.query?.partyName || req.body?.partyName || req.query?.customerName || req.body?.customerName || parsedData?.partyName;

            const imgRes = await pdfImageService.convertBusyPdfToImage({
              pdfPath: mediaPath,
              settings: waSetting || {},
              voucherData: {
                docType: detectedDocType,
                voucherNo: vchNo,
                partyName: custName,
                totalAmount: vchAmt,
                cash: parsedData?.cash,
                credit: parsedData?.credit,
                isPaidFull: parsedData?.isPaidFull,
                paymentMode: parsedData?.paymentMode,
                instType: dbVoucher?.instType || parsedData?.instType || req.body?.instType || req.query?.instType || '',
                instNo: dbVoucher?.instNo || parsedData?.instNo || paymentRecon?.refNo || req.body?.instNo || req.query?.instNo || '',
                narration: dbVoucher?.longNarration || dbVoucher?.shortNarration || parsedData?.narration || req.body?.narration || req.query?.narration || '',
                refBillNo: dbVoucher?.refBillNo || req.body?.refBillNo || req.query?.refBillNo,
                refBillDate: dbVoucher?.refBillDate || req.body?.refBillDate || req.query?.refBillDate,
                refBillAmount: dbVoucher?.refBillAmount || req.body?.refBillAmount || req.query?.refBillAmount
              }
            });

            if (imgRes && imgRes.isBlank) {
              console.warn(`[BusyAPI] ⚠️ PDF was detected as 100% BLANK white by canvas renderer! (Printer driver margin issue). Intercepting blank document.`);
              // If dbVoucher exists, auto-regenerate using our official PDF generator!
              if (dbVoucher) {
                try {
                  const fullVch = await prisma.voucher.findUnique({
                    where: { id: dbVoucher.id },
                    include: { items: true, posSettlement: true, billSundries: true }
                  });
                  if (fullVch) {
                    const { pdfPath: fallbackPdf } = await pdfService.generateVoucherPdf(fullVch);
                    if (fallbackPdf && fs.existsSync(fallbackPdf)) {
                      mediaPath = fallbackPdf;
                      isTempFile = true;
                      console.log(`[BusyAPI] 🛡️ Blank PDF successfully replaced with newly generated official PDF: ${fallbackPdf}`);
                    }
                  }
                } catch (recovErr) {
                  console.error('[BusyAPI] Error generating fallback for blank PDF:', recovErr.message);
                }
              }
            } else if (imgRes && imgRes.isMultiPage) {
              console.log(`[BusyAPI] PDF has ${imgRes.pageCount} pages (> 1). Automatically keeping PDF document format.`);
              // mediaPath remains the PDF file!
            } else if (imgRes && imgRes.imagePath && fs.existsSync(imgRes.imagePath)) {
              if (waSetting?.busySendImageMode === 'IMAGE_AND_PDF') {
                sendBothImageAndPdf = true;
                originalPdfForDual = mediaPath;
                mediaPath = imgRes.imagePath;
                console.log(`[BusyAPI] Dual mode: Image (${imgRes.filename}) generated, both image and PDF will be sent.`);
              } else {
                mediaPath = imgRes.imagePath;
                console.log(`[BusyAPI] PDF converted to HD image (${imgRes.filename}) for instant WhatsApp chat photo preview.`);
              }
            }
          }
        }
      } catch (convErr) {
        console.warn(`[BusyAPI] PDF to Image conversion notice: ${convErr.message}. Gracefully falling back to PDF document.`);
      }
    }

    // Safety Net: If mediaPath is missing or invalid, auto-generate official PDF from DB voucher!
    if ((!mediaPath || (mediaPath.toLowerCase().endsWith('.pdf') && !isPdfValidAndComplete(mediaPath).valid))) {
      if (dbVoucher) {
        console.log(`[BusyAPI] 🛡️ PDF attachment missing or incomplete. Auto-generating official branded PDF for voucher "${dbVoucher.vchNo}" from DB...`);
        try {
          const fullVoucher = await prisma.voucher.findUnique({
            where: { id: dbVoucher.id },
            include: { items: true, posSettlement: true, billSundries: true }
          });
          if (fullVoucher) {
            const { pdfPath: fallbackPdf } = await pdfService.generateVoucherPdf(fullVoucher);
            if (fallbackPdf && fs.existsSync(fallbackPdf)) {
              mediaPath = fallbackPdf;
              isTempFile = true;
              console.log(`[BusyAPI] ✅ Successfully generated official fallback PDF: ${fallbackPdf}`);
            }
          }
        } catch (genErr) {
          console.error('[BusyAPI] Error generating fallback voucher PDF:', genErr.message);
        }
      }
    }

    if (!messageText && !mediaPath) {
      logItem.status = 'FAILED';
      logItem.details = 'Missing messageText or attachment file';
      logBusyRequest(logItem);
      console.warn(`[BusyAPI] Request from ${logItem.ip} failed: Missing messageText or attachment`);
      return res.status(400).send("Missing messageText or attachment");
    }

    const skipBusyFooter = req.body?.skipFooter === true ||
                           req.query?.skipFooter === 'true';
    const busyOptions = skipBusyFooter ? { skipFooter: true, skipMediaFooter: true, source: String(req.body?.source || req.query?.source || 'BUSY_MEDIA') } : {};

    // ── Duplicate Request Guard ─────────────────────────────────────────────
    // Busy Accounting Software sometimes fires the same print/send action twice
    // (double-click, retry, or Windows print-spool duplicate). Reject identical
    // requests (same phone + voucher + amount) received within 90 seconds.
    const dedupeKey = getBusyDedupeKey(receiverId, parsedData, candidateVchNo);
    const lastSentAt = busySendDedupeCache.get(dedupeKey);
    if (lastSentAt && (Date.now() - lastSentAt) < BUSY_DEDUP_WINDOW_MS) {
      const secondsAgo = Math.round((Date.now() - lastSentAt) / 1000);
      console.warn(`[BusyAPI] ⚠️ DUPLICATE REQUEST BLOCKED: Key="${dedupeKey}" was already processed ${secondsAgo}s ago. Ignoring to prevent double-send.`);
      logItem.status = 'DUPLICATE';
      logItem.details = `Duplicate request blocked (same voucher sent ${secondsAgo}s ago). Ignored.`;
      logBusyRequest(logItem);
      return sendResponse(200, `Message already sent ${secondsAgo}s ago. Duplicate request ignored.`);
    }
    // Register this request in the dedup cache immediately
    busySendDedupeCache.set(dedupeKey, Date.now());
    // Auto-evict stale entries to prevent memory leak
    if (busySendDedupeCache.size > 500) {
      const cutoff = Date.now() - BUSY_DEDUP_WINDOW_MS;
      for (const [k, v] of busySendDedupeCache) {
        if (v < cutoff) busySendDedupeCache.delete(k);
      }
    }
    // ────────────────────────────────────────────────────────────────────────

    const currentStatus = whatsappService.getStatus();
    if (currentStatus.status !== 'CONNECTED') {
      console.warn(`[BusyAPI] WhatsApp disconnected (${currentStatus.status}). Placing Busy message into PENDING queue for ${receiverId}`);
      const queued = await whatsappService.queueOfflineMessage({
        phone: receiverId,
        message: messageText || '',
        mediaUrl: mediaPath,
        type: 'BUSY_API',
        options: busyOptions
      });

      logItem.status = 'QUEUED';
      logItem.details = `WhatsApp offline (${currentStatus.status}). [${detectedDocType}] Message queued (ID: ${queued.id}) for auto-dispatch upon reconnection.`;
      logBusyRequest(logItem);

      return res.status(200).send(`System is currently offline. Message placed into pending queue (ID: ${queued.id}) and will be automatically sent when WhatsApp comes online.`);
    }

    // Send Message with attachment if available, otherwise text only
    let messageSent = false;  // Track if message was actually dispatched — prevents double-send in catch block
    try {
      if (mediaPath && fs.existsSync(mediaPath)) {
        console.log(`[BusyAPI] Sending media message (${mediaPath}) to ${receiverId}`);
        const sendRes = await whatsappService.sendMediaMessage(receiverId, mediaPath, messageText || '', 'BUSY_API', busyOptions);
        messageSent = true;
        
        if (sendRes && sendRes.status === 'QUEUED') {
          logItem.status = 'QUEUED';
          logItem.details = `WhatsApp offline. [${detectedDocType}] Media queued (ID: ${sendRes.queuedMessageId}) for ${receiverId}`;
        } else {
          logItem.status = 'SUCCESS';
          logItem.details = `[${detectedDocType}] Sent Media (${path.basename(mediaPath)}) to ${receiverId}`;
        }
        logBusyRequest(logItem);

        if (sendBothImageAndPdf && originalPdfForDual && fs.existsSync(originalPdfForDual)) {
          try {
            console.log(`[BusyAPI] Sending follow-up PDF document to ${receiverId}`);
            await whatsappService.sendMediaMessage(receiverId, originalPdfForDual, '📄 सोबत अधिकृत PDF प्रत (Official PDF Copy)', 'BUSY_API', busyOptions);
          } catch (dualErr) {
            console.warn('[BusyAPI] Failed sending follow-up PDF:', dualErr.message);
          }
        }

        // 📄 Detailed Account Ledger PDF follow-up attachment if enabled in settings
        let isLedgerPdfEnabled = Boolean(waSetting?.enableLedgerPdfSharing);
        if (waSetting?.enableLedgerPdfSharing === undefined) {
          try {
            const rawL = await prisma.$queryRawUnsafe('SELECT enableLedgerPdfSharing FROM WhatsappGlobalSetting WHERE id = ?', 'default');
            if (rawL && rawL[0] && rawL[0].enableLedgerPdfSharing !== undefined && rawL[0].enableLedgerPdfSharing !== null) {
              isLedgerPdfEnabled = Boolean(rawL[0].enableLedgerPdfSharing);
            }
          } catch  {}
        }

        if (isLedgerPdfEnabled && (detectedDocType === 'INVOICE' || detectedDocType === 'SALES') && cleanDigits && cleanDigits.length >= 10) {
          try {
            const pbData = await passbookService.getCustomerPassbookData(cleanDigits.slice(-10));
            if (pbData && pbData.vouchers && pbData.vouchers.length > 0) {
              const custName = pbData.customer?.name || parsedData?.customerName || 'Valued Customer';
              const sortedVouchers = [...(pbData.vouchers || [])].sort((a, b) => {
                if (a.date < b.date) return -1;
                if (a.date > b.date) return 1;
                return (a.id || 0) - (b.id || 0);
              });
              const vList = sortedVouchers.map(v => ({
                date: v.date,
                vchNo: v.vchNo,
                type: v.type,
                partyName: custName,
                debit: v.debit ?? (v.type === 'INVOICE' ? v.totalAmount : 0),
                credit: v.credit ?? (v.type === 'RECEIPT' || v.type === 'SALE_RETURN' ? v.totalAmount : 0),
                balance: v.runningBalance ?? 0,
                runningBalance: v.runningBalance ?? 0
              }));
              const totals = {
                openingBalance: pbData.financials?.openingBal ?? 0,
                totalDebit: pbData.financials?.totalDebit || 0,
                totalCredit: pbData.financials?.totalCredit || 0,
                closingBalance: pbData.financials?.closingBalance || 0
              };
              const { pdfBuffer } = await pdfService.generatePartyLedgerPdf(
                custName,
                cleanDigits.slice(-10),
                pbData.customer?.address || '',
                vList,
                totals,
                pbData.customer?.aadharNo || ''
              );
              let ledgerPdfPath = null;
              if (pdfBuffer && pdfBuffer.length > 0) {
                const tempDir = require('os').tmpdir();
                ledgerPdfPath = path.join(tempDir, `Ledger_${Date.now()}.pdf`);
                fs.writeFileSync(ledgerPdfPath, pdfBuffer);
              }
              if (ledgerPdfPath && fs.existsSync(ledgerPdfPath)) {
                console.log(`[BusyAPI] Attaching Detailed Account Ledger PDF statement to ${receiverId}`);
                await whatsappService.sendMediaMessage(
                  receiverId,
                  ledgerPdfPath,
                  `📄 *खाते उतारा (Detailed Account Ledger)* - ${custName}\nचालू बाकी: ₹${Number(totals.closingBalance || 0).toLocaleString('en-IN')}`,
                  'PARTY_LEDGER_PDF',
                  busyOptions
                );
                // Update lastLedgerPdfSentAt in Account table in DB
                await prisma.$executeRawUnsafe(
                  'UPDATE Account SET lastLedgerPdfSentAt = ? WHERE mobileNo LIKE ? OR mobileNo LIKE ?',
                  new Date().toISOString(),
                  `%${cleanDigits.slice(-10)}%`,
                  `%91${cleanDigits.slice(-10)}%`
                ).catch(() => null);
                try { fs.unlinkSync(ledgerPdfPath); } catch  {}
              }
            }
          } catch (ledgerErr) {
            console.warn('[BusyAPI] Detailed Account Ledger PDF attachment notice:', ledgerErr.message);
          }
        }

        if (isTempFile && fs.existsSync(mediaPath) && mediaPath.toLowerCase().endsWith('.pdf')) {
          try { fs.unlinkSync(mediaPath); } catch  {}
        }
      } else {
        console.log(`[BusyAPI] Sending text message to ${receiverId}`);
        const sendRes = await whatsappService.sendMessage(receiverId, messageText || '', 'BUSY_API', busyOptions);
        messageSent = true;
        
        if (sendRes && sendRes.status === 'QUEUED') {
          logItem.status = 'QUEUED';
          logItem.details = `WhatsApp offline. [${detectedDocType}] Message queued (ID: ${sendRes.queuedMessageId}) for ${receiverId}`;
        } else {
          logItem.status = 'SUCCESS';
          logItem.details = `[${detectedDocType}] Sent Text to ${receiverId}`;
        }
        logBusyRequest(logItem);
      }

      // Auto-schedule Google Review & Feedback Collector ONLY for INVOICE transactions
      if (detectedDocType === 'INVOICE') {
        const vchNoParam = req.query?.vchNo || req.body?.vchNo || req.query?.voucherNo || req.body?.voucherNo || parsedData?.voucherNo || '';
        const vchAmtParam = req.query?.amount || req.body?.amount || req.query?.billAmount || req.body?.billAmount || parsedData?.totalAmount || 0;
        const custNameParam = req.query?.partyName || req.body?.partyName || req.query?.customerName || req.body?.customerName || parsedData?.partyName || '';
        whatsappService.scheduleInvoiceFeedback({
          mobileNo: receiverId,
          customerName: custNameParam,
          voucherNo: vchNoParam,
          voucherDate: new Date(),
          voucherAmount: Number(vchAmtParam) || 0
        }).catch(err => console.warn('[GoogleReview] Notice:', err.message));

        // Auto-evaluate credit limit & overdue days breach for incoming invoice
        try {
          const creditBreachService = require('../services/creditBreachService');
          creditBreachService.evaluateSingleVoucher({
            vchNo: vchNoParam,
            totalAmt: Number(vchAmtParam) || 0,
            accountCode: dbVoucher?.accountCode,
            accountCode2: dbVoucher?.accountCode2,
            mobileNo: receiverId
          }).catch(cbErr => console.warn('[CreditBreach] BusyAPI check notice:', cbErr.message));
        } catch  {}
      }

      return sendResponse(200, "Message sent successfully");
    } catch (dispatchErr) {
      console.warn(`[BusyAPI] Immediate dispatch notice: ${dispatchErr.message}. ${messageSent ? 'Message was already sent — skipping re-queue to prevent duplicate.' : 'Enqueuing into resilient message queue...'}`);
      
      // CRITICAL: Only re-queue if the message was NOT already sent.
      // If messageSent=true, the WhatsApp send completed — the error happened post-send
      // (e.g. ledger PDF follow-up failed). Re-queuing would cause a duplicate.
      if (messageSent) {
        logItem.status = 'SUCCESS';
        logItem.details = `[${detectedDocType}] Sent to ${receiverId} (post-send notice: ${dispatchErr.message})`;
        logBusyRequest(logItem);
        return sendResponse(200, "Message sent successfully");
      }

      // Check if this request was already processed or queued
      const dedupeKey = getBusyDedupeKey(receiverId, parsedData, candidateVchNo);
      const lastSentAt = busySendDedupeCache.get(dedupeKey);
      if (lastSentAt && (Date.now() - lastSentAt) < 15000) {
        console.warn(`[BusyAPI] Duplicate protection: Key="${dedupeKey}" was processed within 15s. Skipping re-queue.`);
        logItem.status = 'DUPLICATE';
        logItem.details = `Duplicate request skipped in catch block.`;
        logBusyRequest(logItem);
        return sendResponse(200, "Message already processed");
      }

      try {
        const queued = await whatsappService.queueOfflineMessage({
          phone: receiverId,
          message: messageText || '',
          mediaUrl: mediaPath,
          type: 'BUSY_API'
        });
        logItem.status = 'QUEUED';
        logItem.details = `[${detectedDocType}] Immediate dispatch failed (${dispatchErr.message}). Safely queued (ID: ${queued.id}) for automatic retry.`;
        logBusyRequest(logItem);

        // Also schedule review collector on queue fallback for invoices only
        if (detectedDocType === 'INVOICE') {
          const vchNoParam = req.query.vchNo || req.body.vchNo || req.query.voucherNo || req.body.voucherNo || parsedData?.voucherNo || '';
          const vchAmtParam = req.query.amount || req.body.amount || req.query.billAmount || req.body.billAmount || parsedData?.totalAmount || 0;
          const custNameParam = req.query.partyName || req.body.partyName || req.query.customerName || req.body.customerName || parsedData?.partyName || '';
          whatsappService.scheduleInvoiceFeedback({
            mobileNo: receiverId,
            customerName: custNameParam,
            voucherNo: vchNoParam,
            voucherDate: new Date(),
            voucherAmount: Number(vchAmtParam) || 0
          }).catch(() => {});
        }

        return sendResponse(200, `Message queued for automatic delivery (ID: ${queued.id})`, { queued: true, queueId: queued.id });
      } catch (queueErr) {
        logItem.status = 'ERROR';
        logItem.details = `Dispatch failed: ${dispatchErr.message} | Queue error: ${queueErr.message}`;
        logBusyRequest(logItem);
        return sendResponse(500, `Error: ${dispatchErr.message}`, { error: dispatchErr.message });
      }
    }
  } catch (error) {
    console.error("[BusyAPI] Error in busy-send:", error);
    logItem.status = 'ERROR';
    logItem.details = error.message;
    logBusyRequest(logItem);
    sendResponse(500, `Error: ${error.message}`, { error: error.message });
  }
};

// Support both GET and POST for Busy Accounting Software integration
router.get('/busy-send', handleBusySend);
router.post('/busy-send', handleBusySend);

// GET live logs of recent Busy send requests
router.get('/busy-logs', (req, res) => {
  res.json(recentBusyLogs);
});

// ── Credit Limit & Overdue Breach Alerts Settings ───────────────────────────
router.get('/credit-breach/settings', async (req, res) => {
  try {
    const creditBreachService = require('../services/creditBreachService');
    const settings = await creditBreachService.getSettings();
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/credit-breach/settings', async (req, res) => {
  try {
    const creditBreachService = require('../services/creditBreachService');
    const settings = await creditBreachService.updateSettings(req.body);
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/credit-breach/test-alert', async (req, res) => {
  try {
    const creditBreachService = require('../services/creditBreachService');
    const targetMobile = req.body?.targetMobile;
    const sendCustomer = req.body?.sendCustomer !== false;
    const result = await creditBreachService.testAlerts(targetMobile, sendCustomer);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── DAILY CLOSING BUSINESS SUMMARY ALERTS ──────────────────────────────────
router.get('/daily-closing/settings', async (req, res) => {
  try {
    const dailyClosingService = require('../services/dailyClosingService');
    const settings = await dailyClosingService.getSettings();
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/daily-closing/settings', async (req, res) => {
  try {
    const dailyClosingService = require('../services/dailyClosingService');
    const result = await dailyClosingService.updateSettings(req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/daily-closing/metrics', async (req, res) => {
  try {
    const dailyClosingService = require('../services/dailyClosingService');
    const targetDate = req.query.date ? new Date(req.query.date) : new Date();
    const metrics = await dailyClosingService.calculateDailyMetrics(targetDate);
    res.json({ success: true, metrics });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/daily-closing/test-alert', async (req, res) => {
  try {
    const dailyClosingService = require('../services/dailyClosingService');
    const targetMobile = req.body?.targetMobile;
    const targetDate = req.body?.date ? new Date(req.body.date) : new Date();
    const result = await dailyClosingService.dispatchSummary(targetMobile, true, targetDate);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET global whatsapp settings
router.get('/whatsapp-settings', async (req, res) => {
  try {
    let setting = await prisma.whatsappGlobalSetting.findUnique({
      where: { id: 'default' }
    });
    if (!setting) {
      setting = await prisma.whatsappGlobalSetting.create({
        data: { id: 'default', messageFooter: '' }
      });
    }

    // Ensure enableLedgerPdfSharing and enableDigitalPassbook are reliably populated from DB
    try {
      const rawCols = await prisma.$queryRawUnsafe('SELECT enableLedgerPdfSharing, enableDigitalPassbook FROM WhatsappGlobalSetting WHERE id = ?', 'default');
      if (rawCols && rawCols[0]) {
        if (rawCols[0].enableLedgerPdfSharing !== undefined && rawCols[0].enableLedgerPdfSharing !== null) {
          setting.enableLedgerPdfSharing = Boolean(rawCols[0].enableLedgerPdfSharing);
        }
        if (rawCols[0].enableDigitalPassbook !== undefined && rawCols[0].enableDigitalPassbook !== null) {
          setting.enableDigitalPassbook = Boolean(rawCols[0].enableDigitalPassbook);
        }
      }
    } catch  {}

    if (setting.enableLedgerPdfSharing === undefined) setting.enableLedgerPdfSharing = true;
    if (setting.enableDigitalPassbook === undefined) setting.enableDigitalPassbook = true;

    setting.enableSa505Audit = false;

    res.json(setting);
  } catch (error) {
    console.error('Error fetching global whatsapp settings:', error);
    res.status(500).json({ error: 'Failed to fetch global whatsapp settings' });
  }
});

// POST global whatsapp settings
router.post('/whatsapp-settings', async (req, res) => {
  try {
    const existing = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }) || {};

    const enableLedgerPdfSharingVal = req.body.enableLedgerPdfSharing !== undefined 
      ? Boolean(req.body.enableLedgerPdfSharing) 
      : (req.body.busyStatementPdfEnabled !== undefined
        ? Boolean(req.body.busyStatementPdfEnabled)
        : (req.body.busyIncludeStatementPdf !== undefined
          ? Boolean(req.body.busyIncludeStatementPdf)
          : (existing.enableLedgerPdfSharing ?? true)));

    const enableDigitalPassbookVal = req.body.enableDigitalPassbook !== undefined 
      ? Boolean(req.body.enableDigitalPassbook) 
      : (req.body.busyIncludePassbook !== undefined
        ? Boolean(req.body.busyIncludePassbook)
        : (existing.enableDigitalPassbook ?? true));

    const dataPayload = {
      messageFooter: req.body.messageFooter !== undefined ? req.body.messageFooter : (existing.messageFooter || ''),
      itemLedgerTemplate: req.body.itemLedgerTemplate !== undefined ? req.body.itemLedgerTemplate : (existing.itemLedgerTemplate || ''),
      partyLedgerTemplate: req.body.partyLedgerTemplate !== undefined ? req.body.partyLedgerTemplate : (existing.partyLedgerTemplate || ''),
      paymentReminderTemplate: req.body.paymentReminderTemplate !== undefined ? req.body.paymentReminderTemplate : (existing.paymentReminderTemplate || ''),
      antiBanEnabled: req.body.antiBanEnabled !== undefined ? Boolean(req.body.antiBanEnabled) : (existing.antiBanEnabled ?? true),
      minDelaySeconds: req.body.minDelaySeconds !== undefined ? Number(req.body.minDelaySeconds) : (existing.minDelaySeconds || 4),
      maxDelaySeconds: req.body.maxDelaySeconds !== undefined ? Number(req.body.maxDelaySeconds) : (existing.maxDelaySeconds || 14),
      workingHoursStart: req.body.workingHoursStart !== undefined ? req.body.workingHoursStart : (existing.workingHoursStart || '09:00'),
      workingHoursEnd: req.body.workingHoursEnd !== undefined ? req.body.workingHoursEnd : (existing.workingHoursEnd || '19:00'),
      dailyCeilingLimit: req.body.dailyCeilingLimit !== undefined ? Number(req.body.dailyCeilingLimit) : (existing.dailyCeilingLimit || 200),
      // Automated Warm-Up Engine
      warmupEnabled: req.body.warmupEnabled !== undefined ? Boolean(req.body.warmupEnabled) : (existing.warmupEnabled ?? true),
      warmupStartDate: req.body.warmupStartDate !== undefined ? req.body.warmupStartDate : (existing.warmupStartDate || new Date().toISOString()),
      warmupCurrentDay: req.body.warmupCurrentDay !== undefined ? Number(req.body.warmupCurrentDay) : (existing.warmupCurrentDay || 1),
      warmupCustomCeiling: req.body.warmupCustomCeiling !== undefined ? Number(req.body.warmupCustomCeiling) : (existing.warmupCustomCeiling || 1000),
      // Advanced Anti-Ban & Spintax Engine
      humanSimulationEnabled: req.body.humanSimulationEnabled !== undefined ? Boolean(req.body.humanSimulationEnabled) : (existing.humanSimulationEnabled ?? true),
      typingDelayPerCharMs: req.body.typingDelayPerCharMs !== undefined ? Number(req.body.typingDelayPerCharMs) : (existing.typingDelayPerCharMs || 30),
      spintaxEnabled: req.body.spintaxEnabled !== undefined ? Boolean(req.body.spintaxEnabled) : (existing.spintaxEnabled ?? true),
      spintaxAiEnabled: req.body.spintaxAiEnabled !== undefined ? Boolean(req.body.spintaxAiEnabled) : (existing.spintaxAiEnabled ?? true),
      burstProtectionLimit: req.body.burstProtectionLimit !== undefined ? Number(req.body.burstProtectionLimit) : (existing.burstProtectionLimit || 8),
      burstCoolOffSeconds: req.body.burstCoolOffSeconds !== undefined ? Number(req.body.burstCoolOffSeconds) : (existing.burstCoolOffSeconds || 45),
      unsavedNumberDelayExtra: req.body.unsavedNumberDelayExtra !== undefined ? Number(req.body.unsavedNumberDelayExtra) : (existing.unsavedNumberDelayExtra || 4),
      autoCircuitBreaker: req.body.autoCircuitBreaker !== undefined ? Boolean(req.body.autoCircuitBreaker) : (existing.autoCircuitBreaker ?? true),
      // Automated Instant Payment Receipts & Confirmation Settings
      autoPaymentReceiptsEnabled: req.body.autoPaymentReceiptsEnabled !== undefined ? Boolean(req.body.autoPaymentReceiptsEnabled) : (existing.autoPaymentReceiptsEnabled ?? true),
      busyReceiptSendPdf: req.body.busyReceiptSendPdf !== undefined ? Boolean(req.body.busyReceiptSendPdf) : (existing.busyReceiptSendPdf ?? true),
      // Automated Instant Supplier Payment Advice Settings
      autoSupplierPaymentAdviceEnabled: req.body.autoSupplierPaymentAdviceEnabled !== undefined ? Boolean(req.body.autoSupplierPaymentAdviceEnabled) : (existing.autoSupplierPaymentAdviceEnabled ?? true),
      busyPaymentSendPdf: req.body.busyPaymentSendPdf !== undefined ? Boolean(req.body.busyPaymentSendPdf) : (existing.busyPaymentSendPdf ?? true),
      // Busy Message Re-formatting Settings
      busySendNewFormatOnly: req.body.busySendNewFormatOnly !== undefined ? Boolean(req.body.busySendNewFormatOnly) : (existing.busySendNewFormatOnly ?? true),
      busyReformatEnabled: req.body.busyReformatEnabled !== undefined ? Boolean(req.body.busyReformatEnabled) : (existing.busyReformatEnabled ?? true),
      busyMessageFormat: req.body.busyMessageFormat !== undefined ? req.body.busyMessageFormat : (existing.busyMessageFormat || 'MARATHI'),
      busyCustomTemplate: req.body.busyCustomTemplate !== undefined ? req.body.busyCustomTemplate : (existing.busyCustomTemplate || ''),
      busyReceiptTemplate: req.body.busyReceiptTemplate !== undefined ? req.body.busyReceiptTemplate : (existing.busyReceiptTemplate || ''),
      busyPaymentTemplate: req.body.busyPaymentTemplate !== undefined ? req.body.busyPaymentTemplate : (existing.busyPaymentTemplate || ''),
      busyReminderTemplate: req.body.busyReminderTemplate !== undefined ? req.body.busyReminderTemplate : (existing.busyReminderTemplate || ''),
      busyPurchaseTemplate: req.body.busyPurchaseTemplate !== undefined ? req.body.busyPurchaseTemplate : (existing.busyPurchaseTemplate || ''),
      busySaleReturnTemplate: req.body.busySaleReturnTemplate !== undefined ? req.body.busySaleReturnTemplate : (existing.busySaleReturnTemplate || ''),
      busyOutstandingTemplate: req.body.busyOutstandingTemplate !== undefined ? req.body.busyOutstandingTemplate : (existing.busyOutstandingTemplate || ''),
      busyUpiTemplate: req.body.busyUpiTemplate !== undefined ? req.body.busyUpiTemplate : (existing.busyUpiTemplate || ''),
      busyTagline: req.body.busyTagline !== undefined ? req.body.busyTagline : (existing.busyTagline || ''),
      busyCustomNote: req.body.busyCustomNote !== undefined ? req.body.busyCustomNote : (existing.busyCustomNote || ''),
      busyShowCashCredit: req.body.busyShowCashCredit !== undefined ? Boolean(req.body.busyShowCashCredit) : (existing.busyShowCashCredit ?? true),
      busyShowOutstanding: req.body.busyShowOutstanding !== undefined ? Boolean(req.body.busyShowOutstanding) : (existing.busyShowOutstanding ?? true),
      busyHideOutstandingIfPaidFull: req.body.busyHideOutstandingIfPaidFull !== undefined ? Boolean(req.body.busyHideOutstandingIfPaidFull) : (existing.busyHideOutstandingIfPaidFull ?? true),
      busyUpiId: req.body.busyUpiId !== undefined ? req.body.busyUpiId : (existing.busyUpiId || ''),
      busyIncludeUpi: req.body.busyIncludeUpi !== undefined ? Boolean(req.body.busyIncludeUpi) : (existing.busyIncludeUpi ?? true),
      busyInvoiceUpiMode: req.body.busyInvoiceUpiMode !== undefined ? req.body.busyInvoiceUpiMode : (existing.busyInvoiceUpiMode || 'BILL_AMOUNT'),
      busyShopName: req.body.busyShopName !== undefined ? req.body.busyShopName : (existing.busyShopName || ''),
      busyShopPhone: req.body.busyShopPhone !== undefined ? req.body.busyShopPhone : (existing.busyShopPhone || ''),
      // Busy PDF to Image Conversion & Custom Overlay Settings
      busySendAsImage: req.body.busySendAsImage !== undefined ? Boolean(req.body.busySendAsImage) : (existing.busySendAsImage ?? true),
      busySendImageMode: req.body.busySendImageMode !== undefined ? req.body.busySendImageMode : (existing.busySendImageMode || 'IMAGE_ONLY'),
      busyImageHeaderEnabled: req.body.busyImageHeaderEnabled !== undefined ? Boolean(req.body.busyImageHeaderEnabled) : (existing.busyImageHeaderEnabled ?? true),
      busyImageHeaderTitle: req.body.busyImageHeaderTitle !== undefined ? req.body.busyImageHeaderTitle : (existing.busyImageHeaderTitle || ''),
      busyImageHeaderSubtitle: req.body.busyImageHeaderSubtitle !== undefined ? req.body.busyImageHeaderSubtitle : (existing.busyImageHeaderSubtitle || ''),
      busyImageLogoUrl: req.body.busyImageLogoUrl !== undefined ? req.body.busyImageLogoUrl : (existing.busyImageLogoUrl || ''),
      busyImageFooterEnabled: req.body.busyImageFooterEnabled !== undefined ? Boolean(req.body.busyImageFooterEnabled) : (existing.busyImageFooterEnabled ?? true),
      busyImageFooterText: req.body.busyImageFooterText !== undefined ? req.body.busyImageFooterText : (existing.busyImageFooterText || '🙏 आमच्या दुकानाला भेट दिल्याबद्दल मनापासून धन्यवाद! पुन्हा या!'),
      busyImageFooterNote: req.body.busyImageFooterNote !== undefined ? req.body.busyImageFooterNote : (existing.busyImageFooterNote || 'टीप: विकलेला माल ७ दिवसांच्या आत योग्य स्थितीत बदलून मिळेल.'),
      busyImageShowUpiQr: req.body.busyImageShowUpiQr !== undefined ? Boolean(req.body.busyImageShowUpiQr) : (existing.busyImageShowUpiQr ?? true),
      busyImageShowStamp: req.body.busyImageShowStamp !== undefined ? Boolean(req.body.busyImageShowStamp) : (existing.busyImageShowStamp ?? true),
      busyImageBannerUrl: req.body.busyImageBannerUrl !== undefined ? req.body.busyImageBannerUrl : (existing.busyImageBannerUrl || ''),
      // Digital Customer Passbook Settings
      busyIncludePassbook: req.body.busyIncludePassbook !== undefined ? Boolean(req.body.busyIncludePassbook) : (existing.busyIncludePassbook ?? true),
      busyPassbookBaseUrl: req.body.busyPassbookBaseUrl !== undefined ? req.body.busyPassbookBaseUrl : (existing.busyPassbookBaseUrl || ''),
      busyAutoAppendPassbook: req.body.busyAutoAppendPassbook !== undefined ? Boolean(req.body.busyAutoAppendPassbook) : (existing.busyAutoAppendPassbook ?? true),
      busyPassbookDefaultLang: req.body.busyPassbookDefaultLang !== undefined ? req.body.busyPassbookDefaultLang : (existing.busyPassbookDefaultLang || 'MARATHI'),
      busyPassbookTunnelType: req.body.busyPassbookTunnelType !== undefined ? req.body.busyPassbookTunnelType : (existing.busyPassbookTunnelType || 'QUICK'),
      busyCloudflareTunnelToken: req.body.busyCloudflareTunnelToken !== undefined ? req.body.busyCloudflareTunnelToken : (existing.busyCloudflareTunnelToken || ''),
      busyLocaltunnelSubdomain: req.body.busyLocaltunnelSubdomain !== undefined ? req.body.busyLocaltunnelSubdomain : (existing.busyLocaltunnelSubdomain || ''),
      busyPassbookLockPermanent: req.body.busyPassbookLockPermanent !== undefined ? Boolean(req.body.busyPassbookLockPermanent) : (existing.busyPassbookLockPermanent ?? false)
    };

    let setting;
    try {
      setting = await prisma.whatsappGlobalSetting.upsert({
        where: { id: 'default' },
        update: {
          ...dataPayload,
          enableLedgerPdfSharing: enableLedgerPdfSharingVal,
          enableDigitalPassbook: enableDigitalPassbookVal
        },
        create: {
          id: 'default',
          ...dataPayload,
          enableLedgerPdfSharing: enableLedgerPdfSharingVal,
          enableDigitalPassbook: enableDigitalPassbookVal
        }
      });
    } catch (upsertErr) {
      if (upsertErr.message && (upsertErr.message.includes('enableLedgerPdfSharing') || upsertErr.message.includes('enableDigitalPassbook') || upsertErr.message.includes('Unknown argument'))) {
        setting = await prisma.whatsappGlobalSetting.upsert({
          where: { id: 'default' },
          update: dataPayload,
          create: { id: 'default', ...dataPayload }
        });
        await prisma.$executeRawUnsafe(
          'UPDATE WhatsappGlobalSetting SET enableLedgerPdfSharing = ?, enableDigitalPassbook = ? WHERE id = ?',
          enableLedgerPdfSharingVal ? 1 : 0,
          enableDigitalPassbookVal ? 1 : 0,
          'default'
        );
      } else {
        throw upsertErr;
      }
    }

    setting.enableLedgerPdfSharing = enableLedgerPdfSharingVal;
    setting.enableDigitalPassbook = enableDigitalPassbookVal;

    setting.enableSa505Audit = false;

    res.json(setting);
  } catch (error) {
    console.error('Error updating global whatsapp settings:', error);
    res.status(500).json({ error: 'Failed to update global whatsapp settings' });
  }
});

// ==========================================
// DYNAMIC NPCI UPI PAYMENT & QR ENGINE
// ==========================================

// GET /api/crm/upi-config - Get store UPI settings
router.get('/upi-config', async (req, res) => {
  try {
    const setting = await prisma.whatsappGlobalSetting.findUnique({
      where: { id: 'default' }
    }) || {};

    res.json({
      success: true,
      busyUpiId: setting.busyUpiId || '',
      busyShopName: setting.busyShopName || 'BusySync Merchant',
      busyIncludeUpi: setting.busyIncludeUpi !== false,
      busyInvoiceUpiMode: setting.busyInvoiceUpiMode || 'BILL_AMOUNT',
      busyImageShowUpiQr: setting.busyImageShowUpiQr !== false,
      busyHideOutstandingIfPaidFull: setting.busyHideOutstandingIfPaidFull !== false,
      busyUpiTemplate: setting.busyUpiTemplate || ''
    });
  } catch (error) {
    console.error('Error fetching UPI config:', error);
    res.status(500).json({ error: 'Failed to fetch UPI config' });
  }
});

// POST /api/crm/upi-config - Update store UPI settings
router.post('/upi-config', async (req, res) => {
  try {
    const {
      busyUpiId,
      busyShopName,
      busyIncludeUpi,
      busyInvoiceUpiMode,
      busyImageShowUpiQr,
      busyHideOutstandingIfPaidFull,
      busyUpiTemplate
    } = req.body;

    const dataPayload = {};
    if (busyUpiId !== undefined) dataPayload.busyUpiId = String(busyUpiId).trim();
    if (busyShopName !== undefined) dataPayload.busyShopName = String(busyShopName).trim();
    if (busyIncludeUpi !== undefined) dataPayload.busyIncludeUpi = Boolean(busyIncludeUpi);
    if (busyInvoiceUpiMode !== undefined) dataPayload.busyInvoiceUpiMode = String(busyInvoiceUpiMode);
    if (busyImageShowUpiQr !== undefined) dataPayload.busyImageShowUpiQr = Boolean(busyImageShowUpiQr);
    if (busyHideOutstandingIfPaidFull !== undefined) dataPayload.busyHideOutstandingIfPaidFull = Boolean(busyHideOutstandingIfPaidFull);
    if (busyUpiTemplate !== undefined) dataPayload.busyUpiTemplate = String(busyUpiTemplate);

    const updated = await prisma.whatsappGlobalSetting.upsert({
      where: { id: 'default' },
      update: dataPayload,
      create: { id: 'default', ...dataPayload }
    });

    res.json({
      success: true,
      message: 'UPI settings saved successfully',
      settings: updated
    });
  } catch (error) {
    console.error('Error saving UPI config:', error);
    res.status(500).json({ error: 'Failed to save UPI config' });
  }
});

// GET /api/crm/upi/generate-qr - Generate high-resolution NPCI QR Code Data URL
router.get('/upi/generate-qr', async (req, res) => {
  try {
    const setting = await prisma.whatsappGlobalSetting.findUnique({
      where: { id: 'default' }
    }) || {};

    const upiId = (req.query.upiId || setting.busyUpiId || '').trim();
    if (!upiId || !upiId.includes('@')) {
      return res.status(400).json({ error: 'Valid UPI VPA ID is required (e.g. merchant@okhdfcbank)' });
    }

    const shopName = (req.query.shopName || setting.busyShopName || 'BusySync Merchant').trim();
    const cleanShop = shopName.replace(/[^\w\s]/gi, '').trim() || 'Merchant';
    const numAmt = parseFloat(req.query.amount) || 0;
    const note = (req.query.note || (req.query.vchNo ? `Bill ${req.query.vchNo}` : 'Invoice Payment')).trim();

    let upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(cleanShop)}&cu=INR`;
    if (numAmt > 0) {
      upiUri += `&am=${numAmt.toFixed(2)}`;
    }
    if (note) {
      upiUri += `&tn=${encodeURIComponent(note)}`;
    }

    const qrDataUrl = await QRCode.toDataURL(upiUri, {
      margin: 1,
      width: parseInt(req.query.size, 10) || 280,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    });

    res.json({
      success: true,
      upiUri,
      qrDataUrl,
      upiId,
      shopName: cleanShop,
      amount: numAmt,
      note
    });
  } catch (error) {
    console.error('Error generating UPI QR:', error);
    res.status(500).json({ error: 'Failed to generate UPI QR code' });
  }
});

// ==========================================
// 1ST-OF-THE-MONTH MONTHLY LEDGER RECOVERY
// ==========================================

// GET /api/crm/monthly-ledger/preview - Preview qualifying debtors and messages
router.get('/monthly-ledger/preview', async (req, res) => {
  try {
    const minBalance = parseFloat(req.query.minBalance) || 500;
    const language = (req.query.language || 'MARATHI').toUpperCase();
    const companyId = req.query.companyId;
    const fyId = req.query.fyId;

    const preview = await monthlyLedgerService.dispatchMonthlyStatements({
      minBalance,
      language,
      dryRun: true,
      companyId,
      fyId
    });

    res.json(preview);
  } catch (error) {
    console.error('Error previewing monthly ledger dispatch:', error);
    res.status(500).json({ error: error.message || 'Failed to preview monthly statements' });
  }
});

// POST /api/crm/monthly-ledger/dispatch - Run or schedule the dispatch
router.post('/monthly-ledger/dispatch', async (req, res) => {
  try {
    const minBalance = parseFloat(req.body.minBalance) || 500;
    const language = (req.body.language || 'MARATHI').toUpperCase();
    const companyId = req.body.companyId;
    const fyId = req.body.fyId;
    const sendPdf = req.body.sendPdf !== false;

    const result = await monthlyLedgerService.dispatchMonthlyStatements({
      minBalance,
      language,
      dryRun: false,
      companyId,
      fyId,
      sendPdf
    });

    res.json(result);
  } catch (error) {
    console.error('Error executing monthly ledger dispatch:', error);
    res.status(500).json({ error: error.message || 'Failed to execute monthly dispatch' });
  }
});

// GET /api/crm/passbook/sample-customers - Get sample real customers with mobile numbers for instant test
router.get('/passbook/sample-customers', async (req, res) => {
  try {
    const latestFy = await prisma.financialYear.findFirst({
      orderBy: { startDate: 'desc' }
    });

    const accounts = await prisma.account.findMany({
      where: {
        mobileNo: { not: '' }
      },
      take: 40,
      orderBy: { updatedAt: 'desc' },
      select: {
        masterCode: true,
        name: true,
        mobileNo: true,
        address: true,
        openingBal: true
      }
    });

    const samples = [];
    for (const a of accounts) {
      const cleanPhone = passbookService.normalizePhone(a.mobileNo);
      if (!cleanPhone || cleanPhone.length !== 10) continue;

      const token = passbookService.generatePassbookToken(cleanPhone);
      if (!token) continue;

      // Check current FY activity
      let curFyCount = 0;
      if (latestFy) {
        curFyCount = await prisma.voucher.count({
          where: {
            financialYearId: latestFy.id,
            OR: [{ accountCode: a.masterCode }, { accountCode2: a.masterCode }]
          }
        });
      }

      samples.push({
        accountCode: a.masterCode,
        name: a.name,
        phone: cleanPhone,
        address: a.address || '',
        token,
        openingBal: a.openingBal || 0,
        currentFyVouchers: curFyCount
      });
    }

    // Sort to prioritize accounts with current FY vouchers or opening balance
    samples.sort((a, b) => (b.currentFyVouchers + (b.openingBal ? 1 : 0)) - (a.currentFyVouchers + (a.openingBal ? 1 : 0)));

    res.json({ success: true, samples: samples.slice(0, 15) });
  } catch (error) {
    console.error('Error fetching sample passbook customers:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/passbook/generate-test-link - Generate a live passbook link for any phone number
router.post('/passbook/generate-test-link', async (req, res) => {
  try {
    const { phone, accountCode } = req.body;
    let cleanPhone = passbookService.normalizePhone(phone);
    
    // If phone not provided but accountCode is, look up account's mobile
    if ((!cleanPhone || cleanPhone.length !== 10) && accountCode) {
      const acc = await prisma.account.findFirst({
        where: { masterCode: String(accountCode) }
      });
      if (acc?.mobileNo) {
        cleanPhone = passbookService.normalizePhone(acc.mobileNo);
      }
    }

    const token = passbookService.generatePassbookToken(cleanPhone || accountCode);
    if (!token) {
      return res.status(400).json({ success: false, error: 'Valid 10-digit Indian mobile number or account code is required' });
    }
    const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });

    const configuredBase = (setting?.busyPassbookBaseUrl && setting.busyPassbookBaseUrl.trim() && !setting.busyPassbookBaseUrl.includes('localhost') && !setting.busyPassbookBaseUrl.includes('127.0.0.1'))
      ? setting.busyPassbookBaseUrl.trim()
      : 'https://passbook.busysync.in';
    const cleanBase = configuredBase.replace(/\/+$/, '');
    const passbookUrl = `${cleanBase}/p/${token}`;

    let data = null;
    try {
      data = await passbookService.getCustomerPassbookData(cleanPhone, { accountCode });
    } catch  {}

    res.json({
      success: true,
      phone: cleanPhone,
      token,
      passbookUrl,
      customerName: data?.customer?.name || 'Customer',
      balance: data?.financials?.outstandingBalance ?? 0,
      vouchersCount: data?.vouchers?.length || 0,
      loyaltyPoints: data?.financials?.loyaltyPoints || 0,
      financialYear: data?.financialYear || null
    });
  } catch (error) {
    console.error('Error generating passbook test link:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/passbook/send-test - Send test passbook invitation message to a WhatsApp number
router.post('/passbook/send-test', async (req, res) => {
  try {
    const { phone, customMessage } = req.body;
    const cleanPhone = passbookService.normalizePhone(phone);
    if (!cleanPhone || cleanPhone.length !== 10) {
      return res.status(400).json({ success: false, error: 'Valid 10-digit Indian mobile number is required' });
    }

    const token = passbookService.generatePassbookToken(cleanPhone);
    const [setting, comp] = await Promise.all([
      prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }),
      prisma.company.findFirst()
    ]);
    const shopName = setting?.busyShopName || comp?.name || 'BusySync Merchant';
    const shopPhone = setting?.busyShopPhone || comp?.phone || '';

    const configuredBase = (setting?.busyPassbookBaseUrl && setting.busyPassbookBaseUrl.trim() && !setting.busyPassbookBaseUrl.includes('localhost') && !setting.busyPassbookBaseUrl.includes('127.0.0.1'))
      ? setting.busyPassbookBaseUrl.trim()
      : 'https://passbook.busysync.in';
    const cleanBase = configuredBase.replace(/\/+$/, '');
    const passbookUrl = `${cleanBase}/p/${token}`;

    let passbookData = null;
    try {
      passbookData = await passbookService.getCustomerPassbookData(cleanPhone);
    } catch  {}

    const custName = passbookData?.customer?.name || 'सन्माननीय ग्राहक';
    const outBal = passbookData?.financials?.outstandingBalance || 0;

    let message = customMessage;
    if (!message || !message.trim()) {
      message = `नमस्कार *${custName} जी* 🙏\n\n*${shopName}* कडून आपले अधिकृत डिजिटल शेतकरी पासबुक तयार करण्यात आले आहे.\n\n📱 *आपल्या पासबुकमध्ये खालील सुविधा उपलब्ध आहेत:*\n━━━━━━━━━━━━━━━━━━\n🔹 चालू एकूण बाकी रक्कम: *₹${outBal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}*\n🔹 जुनी सर्व खरेदी बिले व पावत्या PDF मध्ये डाऊनलोड करा\n🔹 PhonePe / Google Pay द्वारे १-क्लिक सुरक्षित भरणा\n🔹 जमा लॉयल्टी रिवॉर्ड पॉईंट्स तपासा\n━━━━━━━━━━━━━━━━━━\n\n👉 *आपले पासबुक पाहण्यासाठी खालील लिंकवर क्लिक करा:*\n${passbookUrl}\n\nधन्यवाद! 🌱 *${shopName}*\n📞 मो. ${shopPhone}`;
    } else {
      message = message
        .replace(/{{passbookLink}}/g, passbookUrl)
        .replace(/{{customerName}}/g, custName)
        .replace(/{{shopName}}/g, shopName)
        .replace(/{{outstanding}}/g, String(outBal));
    }

    let dispatched = false;
    let dispatchError = null;
    const targetWaPhone = '91' + cleanPhone;

    try {
      if (whatsappService.getStatus().status === 'CONNECTED') {
        await whatsappService.sendMessage(targetWaPhone, message, 'PASSBOOK_TEST');
        dispatched = true;
      }
    } catch (e) {
      dispatchError = e.message;
    }

    const waWebUrl = `https://wa.me/${targetWaPhone}?text=${encodeURIComponent(message)}`;

    res.json({
      success: true,
      dispatched,
      waWebUrl,
      passbookUrl,
      message: dispatched ? `Passbook sent to +${targetWaPhone}!` : `Passbook ready! Open via link or WhatsApp Web.`,
      errorDetail: dispatchError
    });
  } catch (error) {
    console.error('Error sending passbook test:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// CUSTOMER PASSBOOK ENHANCEMENTS: UTR SUBMISSIONS & TOKEN REVOCATION
// ==========================================

// GET /api/crm/passbook/payment-submissions - Get list of submitted customer UPI payments / UTRs
router.get('/passbook/payment-submissions', async (req, res) => {
  try {
    const list = passbookRevocationService.getPaymentSubmissions();
    res.json({ success: true, submissions: list });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/passbook/payment-submissions/:id/verify - Update UTR verification status
router.post('/passbook/payment-submissions/:id/verify', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, verifiedBy } = req.body; // status: 'VERIFIED' | 'REJECTED'
    const updated = passbookRevocationService.updateSubmissionStatus(id, status, verifiedBy || 'Merchant Admin');
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Submission not found' });
    }
    res.json({ success: true, submission: updated });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/crm/passbook/revocations - Get all revoked passbook tokens / phone numbers
router.get('/passbook/revocations', async (req, res) => {
  try {
    const list = passbookRevocationService.getRevokedList();
    res.json({ success: true, revocations: list });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/passbook/revoke - Revoke a passbook link / token / phone
router.post('/passbook/revoke', async (req, res) => {
  try {
    const { token, phone, accountCode, reason, revokedBy } = req.body;
    if (!token && !phone && !accountCode) {
      return res.status(400).json({ success: false, error: 'Token, phone or accountCode is required to revoke' });
    }
    const entry = passbookRevocationService.revokeToken({ token, phone, accountCode, reason, revokedBy });
    res.json({ success: true, entry, message: 'Passbook link successfully revoked. Access has been immediately cut off.' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/passbook/unrevoke - Restore / un-revoke a passbook link
router.post('/passbook/unrevoke', async (req, res) => {
  try {
    const { id, token, phone } = req.body;
    const target = id || token || phone;
    if (!target) {
      return res.status(400).json({ success: false, error: 'Target identifier required' });
    }
    const result = passbookRevocationService.unrevokeToken(target);
    res.json({ success: true, ...result, message: 'Passbook link restored.' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /api/crm/tunnel/status - Get status of Cloudflare / Permanent Tunnel
router.get('/tunnel/status', async (req, res) => {
  try {
    const status = await tunnelService.getStatus();
    res.json({
      success: true,
      ...status
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/crm/tunnel/start - Start Tunnel (Quick, Named Cloudflare, Localtunnel, or Custom)
router.post('/tunnel/start', async (req, res) => {
  try {
    const result = await tunnelService.startTunnel(req.body || {});
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/tunnel/stop - Stop active Tunnel
router.post('/tunnel/stop', async (req, res) => {
  try {
    const result = await tunnelService.stopTunnel();
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/tunnel/restart - Restart Tunnel with updated config
router.post('/tunnel/restart', async (req, res) => {
  try {
    const result = await tunnelService.restartTunnel(req.body || {});
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/tunnel/save-permanent - Save permanent link configuration & lock
router.post('/tunnel/save-permanent', async (req, res) => {
  try {
    const { tunnelType, baseUrl, token, subdomain, lockPermanent, restart } = req.body;
    const updateData = {};
    if (tunnelType !== undefined) updateData.busyPassbookTunnelType = tunnelType;
    if (baseUrl !== undefined) updateData.busyPassbookBaseUrl = baseUrl.trim().replace(/\/+$/, '');
    if (token !== undefined) updateData.busyCloudflareTunnelToken = token.trim();
    if (subdomain !== undefined) updateData.busyLocaltunnelSubdomain = subdomain.trim();
    if (lockPermanent !== undefined) updateData.busyPassbookLockPermanent = Boolean(lockPermanent);

    const setting = await prisma.whatsappGlobalSetting.upsert({
      where: { id: 'default' },
      update: updateData,
      create: { id: 'default', ...updateData }
    });

    if (restart) {
      await tunnelService.restartTunnel({
        tunnelType: updateData.busyPassbookTunnelType,
        cloudflareToken: updateData.busyCloudflareTunnelToken,
        localtunnelSubdomain: updateData.busyLocaltunnelSubdomain,
        lockPermanent: updateData.busyPassbookLockPermanent,
        baseUrl: updateData.busyPassbookBaseUrl
      });
    }

    const currentStatus = await tunnelService.getStatus();
    res.json({ success: true, setting, status: currentStatus });
  } catch (error) {
    console.error('Error saving permanent tunnel configuration:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/upload-invoice-logo - Upload shop logo for invoice image overlay
router.post('/upload-invoice-logo', brandingUpload.single('logo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No logo image uploaded' });
    }
    const relativeUrl = `/uploads/branding/${req.file.filename}`;
    await prisma.whatsappGlobalSetting.upsert({
      where: { id: 'default' },
      update: { busyImageLogoUrl: relativeUrl },
      create: { id: 'default', busyImageLogoUrl: relativeUrl }
    });
    console.log(`[Branding] Shop logo uploaded successfully: ${relativeUrl}`);
    res.json({ success: true, logoUrl: relativeUrl, filename: req.file.filename });
  } catch (err) {
    console.error('Error uploading invoice logo:', err);
    res.status(500).json({ error: 'Failed to upload logo image' });
  }
});

// POST /api/crm/upload-invoice-banner - Upload promotional banner for invoice image overlay
router.post('/upload-invoice-banner', brandingUpload.single('banner'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No banner image uploaded' });
    }
    const relativeUrl = `/uploads/branding/${req.file.filename}`;
    if (req.query.scope !== 'pfa' && req.body?.scope !== 'pfa') {
      await prisma.whatsappGlobalSetting.upsert({
        where: { id: 'default' },
        update: { busyImageBannerUrl: relativeUrl },
        create: { id: 'default', busyImageBannerUrl: relativeUrl }
      });
    }
    console.log(`[Branding] Promotional banner uploaded successfully: ${relativeUrl}`);
    res.json({ success: true, bannerUrl: relativeUrl, filename: req.file.filename });
  } catch (err) {
    console.error('Error uploading invoice banner:', err);
    res.status(500).json({ error: 'Failed to upload banner image' });
  }
});

// GET /api/crm/preview-invoice-image - Generate real-time preview of invoice image
router.get('/preview-invoice-image', async (req, res) => {
  try {
    const waSetting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }) || {};
    const uploadsDir = path.resolve(__dirname, '../../uploads');
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

    const rawDoc = String(req.query.docType || req.query.sampleType || 'INVOICE').toUpperCase();
    let docType = 'INVOICE';
    if (rawDoc.includes('RECEIPT') || rawDoc.includes('RCP')) {
      docType = 'RECEIPT';
    } else if (rawDoc.includes('PAYMENT') || rawDoc.includes('PMT')) {
      docType = 'PAYMENT';
    } else if (rawDoc.includes('PURCHASE') || rawDoc.includes('PUR')) {
      docType = 'PURCHASE';
    } else if (rawDoc.includes('SALE_RETURN') || rawDoc.includes('RETURN') || rawDoc.includes('SR')) {
      docType = 'SALE_RETURN';
    } else if (rawDoc.includes('REMINDER')) {
      docType = 'REMINDER';
    }

    let candidatePdf = null;
    const allPdfs = fs.existsSync(uploadsDir)
      ? fs.readdirSync(uploadsDir)
          .filter(f => f.toLowerCase().endsWith('.pdf'))
          .map(f => ({ name: f, time: fs.statSync(path.join(uploadsDir, f)).mtimeMs }))
          .sort((a, b) => b.time - a.time)
      : [];

    let voucherData = {};

    if (docType === 'RECEIPT') {
      // Auto-generate fresh sample receipt PDF with reference bill details and ledger balances
      candidatePdf = (await pdfService.generatePaymentReceiptPdf({
        partyName: 'Sample Customer',
        phone: '0000000000',
        receiptNo: 'RCP-DEMO/0089',
        date: '05-09-2026',
        amount: 1400,
        paymentMode: 'UPI / Cash',
        refNo: 'UPI-701604568195',
        refBillNo: 'INV-003141',
        refBillDate: '01-09-2026',
        refBillAmount: 1400,
        previousBalance: 5000,
        closingBalance: 3600,
        narration: 'Invoice settlement'
      })).pdfBuffer;
      voucherData = {
        docType: 'RECEIPT',
        voucherNo: 'RCP-DEMO/0089',
        partyName: 'Sample Customer',
        totalAmount: 1400,
        cash: 1400,
        credit: 0,
        isPaidFull: true,
        paymentMode: 'Cash / UPI',
        refBillNo: 'INV-003141',
        refBillDate: '01-09-2026',
        refBillAmount: 1400,
        narration: 'Invoice settlement'
      };
    } else if (docType === 'PAYMENT') {
      // Auto-generate fresh English supplier payment advice PDF with reference bill details
      candidatePdf = (await pdfService.generateSupplierPaymentAdvicePdf({
        supplierName: 'Sample Supplier Enterprises',
        phone: '0000000000',
        address: 'Sample Industrial Area',
        gstin: '',
        voucherNo: 'PMT-DEMO/0012',
        date: '05-09-2026',
        amount: 15000,
        paymentMode: 'Bank Transfer / RTGS',
        refNo: 'NEFT-SAMPLE-930852486',
        refBillNo: 'PUR-001689',
        refBillDate: '28-08-2026',
        refBillAmount: 15000,
        narration: 'Annual dealer rebate settlement',
        previousBalance: 65000,
        closingBalance: 50000
      })).pdfBuffer;
      voucherData = {
        docType: 'PAYMENT',
        voucherNo: 'PMT-DEMO/0012',
        partyName: 'Sample Supplier Enterprises',
        totalAmount: 15000,
        cash: 15000,
        credit: 0,
        isPaidFull: true,
        paymentMode: 'Bank Transfer / RTGS',
        refNo: 'BARBN52026060930852486',
        refBillNo: 'PUR-1026011689',
        refBillDate: '28-08-2026',
        refBillAmount: 15000,
        narration: 'Annual dealer rebate bonus settlement'
      };
    } else if (docType === 'PURCHASE') {
      const purcFiles = allPdfs.filter(f => f.name.toLowerCase().includes('purc') || f.name.toLowerCase().includes('pur'));
      if (purcFiles.length > 0) {
        candidatePdf = path.join(uploadsDir, purcFiles[0].name);
      } else {
        candidatePdf = allPdfs.find(f => f.name.startsWith('busy_')) ? path.join(uploadsDir, allPdfs.find(f => f.name.startsWith('busy_')).name) : null;
      }
      voucherData = {
        docType: 'PURCHASE',
        voucherNo: 'PUR-1026011690',
        partyName: 'Mahalaxmi Agro Agencies',
        totalAmount: 45000,
        cash: 10000,
        credit: 35000,
        isPaidFull: false
      };
    } else if (docType === 'SALE_RETURN') {
      const retFiles = allPdfs.filter(f => f.name.toLowerCase().includes('ret') || f.name.toLowerCase().includes('sr'));
      if (retFiles.length > 0) {
        candidatePdf = path.join(uploadsDir, retFiles[0].name);
      } else {
        candidatePdf = allPdfs.find(f => f.name.startsWith('busy_')) ? path.join(uploadsDir, allPdfs.find(f => f.name.startsWith('busy_')).name) : null;
      }
      voucherData = {
        docType: 'SALE_RETURN',
        voucherNo: '26-27/SR0004',
        partyName: 'Kisanrao Meshram',
        totalAmount: 1200,
        cash: 1200,
        credit: 0,
        isPaidFull: true
      };
    } else {
      // INVOICE
      const invoiceFiles = allPdfs.filter(f => f.name.startsWith('busy_') || f.name.startsWith('queued_'));
      if (invoiceFiles.length > 0) {
        candidatePdf = path.join(uploadsDir, invoiceFiles[0].name);
      }
      voucherData = {
        docType: 'INVOICE',
        voucherNo: req.query.isPaidFull === 'false' ? '26-27/POS03142' : '26-27/POS03141',
        partyName: req.query.isPaidFull === 'false' ? 'Ramesh Patil' : 'Madhukar Kapgate',
        totalAmount: req.query.isPaidFull === 'false' ? 5000 : 1400,
        cash: req.query.isPaidFull === 'false' ? 2000 : 1400,
        credit: req.query.isPaidFull === 'false' ? 3000 : 0,
        isPaidFull: req.query.isPaidFull !== 'false'
      };
    }

    if (!candidatePdf || !fs.existsSync(candidatePdf)) {
      return res.status(404).json({ error: `No sample ${docType} PDF found to generate preview.` });
    }

    const imgRes = await pdfImageService.convertBusyPdfToImage({
      pdfPath: candidatePdf,
      advanceAd: false,
      settings: {
        ...waSetting,
        ...(req.query.busyImageHeaderTitle ? { busyImageHeaderTitle: req.query.busyImageHeaderTitle } : {}),
        ...(req.query.busyImageHeaderSubtitle ? { busyImageHeaderSubtitle: req.query.busyImageHeaderSubtitle } : {}),
        ...(req.query.busyImageFooterText ? { busyImageFooterText: req.query.busyImageFooterText } : {}),
        ...(req.query.busyImageFooterNote ? { busyImageFooterNote: req.query.busyImageFooterNote } : {}),
        ...(req.query.busyImageShowUpiQr !== undefined ? { busyImageShowUpiQr: req.query.busyImageShowUpiQr === 'true' } : {}),
        ...(req.query.busyImageShowStamp !== undefined ? { busyImageShowStamp: req.query.busyImageShowStamp === 'true' } : {}),
        ...(req.query.busyImageLogoUrl ? { busyImageLogoUrl: req.query.busyImageLogoUrl } : {}),
        ...(req.query.busyImageBannerUrl ? { busyImageBannerUrl: req.query.busyImageBannerUrl } : {})
      },
      voucherData
    });

    res.json({
      success: true,
      docType,
      imageUrl: `/uploads/${imgRes.filename}`,
      filename: imgRes.filename,
      sizeBytes: imgRes.sizeBytes
    });
  } catch (err) {
    console.error('Error generating preview invoice image:', err);
    res.status(500).json({ error: err.message || 'Failed to generate invoice image preview' });
  }
});

// GET available Busy message preset templates & tags
router.get('/busy-presets', (req, res) => {
  res.json({
    presets: PRESET_TEMPLATES,
    availableFormats: [
      { id: 'BUSY_EXACT', name: '⭐ Busy Exact (मूळ बिझी फॉरमॅट)', desc: 'Exact original Busy format matching your Busy WhatsApp configuration with Vch No, Date, Amount, Promise Date & category tag.' },
      { id: 'MARATHI', name: 'मराठी - शेतकरी विशेष (Farmer Special)', desc: 'Heartfelt Marathi greetings, complete bill breakdown, farmer-friendly terms, dynamic UPI link.' },
      { id: 'BILINGUAL', name: 'द्विभाषिक / Bilingual (मराठी + English)', desc: 'Balanced Marathi cordial greeting with crisp English billing table & instant UPI link.' },
      { id: 'ENGLISH', name: 'Clean Modern English', desc: 'Minimalist, modern corporate billing notification with itemized breakdown & UPI.' },
      { id: 'CUSTOM', name: 'सानुकूल साचा / Custom Template', desc: 'Define your own specialized layout with unlimited placeholders ({{customerName}}, {{amount}}, etc).' }
    ],
    availableTags: [
      { tag: '{{customerName}}', desc: 'Customer / Party Name (e.g. Madhukar Kapgate)' },
      { tag: '{{supplierName}}', desc: 'Supplier / Vendor Name for Purchase Bills' },
      { tag: '{{vendorName}}', desc: 'Vendor / Distributor Name alias' },
      { tag: '{{village}}', desc: 'Village / Town Name (e.g. Chargaun)' },
      { tag: '{{villageWithParen}}', desc: 'Village enclosed in parentheses (e.g. (Chargaun))' },
      { tag: '{{voucherNo}}', desc: 'Bill / Voucher No (e.g. 26-27/POS03141 or PUR-2627/0089)' },
      { tag: '{{vchNo}}', desc: 'Short alias for Voucher Number' },
      { tag: '{{date}}', desc: 'Bill / Transaction Date (e.g. 05-09-2026)' },
      { tag: '{{amount}}', desc: 'Total Bill / Received Amount (e.g. 1,400.00)' },
      { tag: '{{cash}}', desc: 'Cash Amount Paid (e.g. 1,400.00)' },
      { tag: '{{credit}}', desc: 'Credit / Udhaari Amount (e.g. 0.00)' },
      { tag: '{{dueDate}}', desc: 'Payment Promise / Due Date (e.g. 15-09-2026)' },
      { tag: '{{dueDateSection}}', desc: 'Formatted Payment Promise Date line' },
      { tag: '{{outstanding}}', desc: 'Outstanding Balance (omitted automatically if paid in full)' },
      { tag: '{{creditSection}}', desc: 'Formatted Credit line or Paid-in-Full badge' },
      { tag: '{{outstandingSection}}', desc: 'Formatted Outstanding Balance block' },
      { tag: '{{upiSection}}', desc: 'Formatted 1-Click PhonePe / GPay link block' },
      { tag: '{{upiLink}}', desc: 'Raw UPI deep link URL' },
      { tag: '{{paymentMode}}', desc: 'Payment Mode (Cash / Bank / Cheque / UPI)' },
      { tag: '{{instType}}', desc: 'Instrument / Transfer Type (UPI, NEFT, RTGS, IMPS, Cheque, Cash)' },
      { tag: '{{instNo}}', desc: 'Instrument / UTR / Cheque Reference Number' },
      { tag: '{{narration}}', desc: 'Voucher Narration / Remarks / शेरा' },
      { tag: '{{refBillNo}}', desc: 'Reference Bill Number (e.g. 26-27/POS03141)' },
      { tag: '{{refBillDate}}', desc: 'Reference Bill Date (e.g. 01-09-2026)' },
      { tag: '{{refBillAmount}}', desc: 'Reference Bill Amount (e.g. 1,400.00)' },
      { tag: '{{refBillDetails}}', desc: 'Single-line Reference Bill Details summary' },
      { tag: '{{refBillSection}}', desc: 'Formatted Reference Bill Details block' },
      { tag: '{{passbookSection}}', desc: 'Digital Passbook & account details card with clickable link' },
      { tag: '{{passbookLink}}', desc: 'Raw Digital Passbook URL (e.g. https://passbook.busysync.in/p/...)' },
      { tag: '{{shopName}}', desc: 'Shop / Business Name' },
      { tag: '{{shopPhone}}', desc: 'Shop Contact Mobile Number' },
      { tag: '{{tagline}}', desc: 'Custom Business Tagline or Slogan' },
      { tag: '{{customNote}}', desc: 'Custom Terms & Conditions or Notice' }
    ]
  });
});

// POST preview formatted Busy message
router.post('/busy-preview', (req, res) => {
  try {
    const { 
      rawMessage, 
      format, 
      customTemplate, 
      receiptTemplate, 
      paymentTemplate,
      reminderTemplate,
      purchaseTemplate,
      saleReturnTemplate,
      tagline, 
      customNote, 
      upiId, 
      includeUpi, 
      shopName, 
      shopPhone,
      docType 
    } = req.body;

    let sample = rawMessage;
    if (!sample) {
      if (docType === 'RECEIPT') {
        sample = `Received with thanks from *Sample Customer*,
Main Market
0000000000
Receipt No: *RCP-DEMO/0045*
Ref Bill No: *INV-003141*
Bill Date: *01-09-2026*
Bill Amount: *1,400.00*
Date: *05-09-2026*
Amount: *2,500.00*
Mode: *UPI / PhonePe*
Current Balance: *0.00*
Thank you for your business!`;
      } else if (docType === 'PAYMENT') {
        sample = `Paid with thanks to *Sample Supplier*,
Main Market
0000000000
Payment No: *PMT-DEMO/0012*
Ref Bill No: *PUR-001689*
Bill Date: *28-08-2026*
Bill Amount: *15,000.00*
Date: *05-09-2026*
Amount: *15,000.00*
Mode: *Bank Transfer / RTGS*
Current Balance: *50,000.00*
Thank you for your business!`;
      } else if (docType === 'REMINDER') {
        sample = `Dear *Sample Customer*,
Main Market
0000000000
This is a payment reminder for your account.
Outstanding Balance: *12,500.00*
Date: *05-09-2026*
Kindly arrange payment soon.
Enterprise Store`;
      } else if (docType === 'PURCHASE') {
        sample = `Purchase Invoice received from *Sample Agencies*,
Industrial Area
0000000000
Bill No: *PUR-DEMO/0089*
Date: *05-09-2026*
Amount: *45,000.00*
Cash: *10,000.00*
Credit: *35,000.00*
Outstanding: *35,000.00*
Payment Mode: *Credit*
Goods received in good condition.
Enterprise Store`;
      } else if (docType === 'SALE_RETURN') {
        sample = `Sale Return recorded for *Sample Customer*,
Main Market
0000000000
Credit Note No: *SR-DEMO/0015*
Date: *07-09-2026*
Amount: *1,200.00*
Payment Mode: *Credit Adjustment*
Current Balance: *500.00*
{{shopName}}
SALE RETURN`;
      } else {
        sample = `Hello *Sample Customer*,
Main Market
0000000000
Thanks for your visit to ${shopName || 'our store'}
*Your Sales Invoice is generated:*
Vch No.: *INV-003141*
Date: *05-09-2026*
Amount: *1,400.00*
*Settlement Details :*
Cash : *1,400.00*
Credit : *0.00*
Outstanding : **

${shopPhone ? `For any query please call: ${shopPhone}` : ''}
Save our number for future updates.`;
      }
    }

    const parsed = parseBusyInvoice(sample, { docTypeHint: docType });
    const formatted = formatBusyMessage(sample, {
      busyReformatEnabled: true,
      busyMessageFormat: format || 'MARATHI',
      busyCustomTemplate: customTemplate || '',
      busyReceiptTemplate: receiptTemplate || '',
      busyPaymentTemplate: paymentTemplate || '',
      busyReminderTemplate: reminderTemplate || '',
      busyPurchaseTemplate: purchaseTemplate || '',
      busySaleReturnTemplate: saleReturnTemplate || '',
      busyOutstandingTemplate: req.body.outstandingTemplate || req.body.busyOutstandingTemplate || '',
      busyUpiTemplate: req.body.upiTemplate || req.body.busyUpiTemplate || '',
      busyTagline: tagline || '',
      busyCustomNote: customNote || '',
      busyUpiId: upiId || '',
      busyIncludeUpi: includeUpi !== false,
      busyInvoiceUpiMode: req.body.invoiceUpiMode || req.body.busyInvoiceUpiMode || 'BILL_AMOUNT',
      busyShopName: shopName || 'BusySync Merchant',
      busyShopPhone: shopPhone || '',
      busyIncludePassbook: req.body.busyIncludePassbook !== undefined ? Boolean(req.body.busyIncludePassbook) : (req.body.includePassbook !== undefined ? Boolean(req.body.includePassbook) : true),
      enableDigitalPassbook: req.body.enableDigitalPassbook !== undefined ? Boolean(req.body.enableDigitalPassbook) : true,
      enableLedgerPdfSharing: req.body.enableLedgerPdfSharing !== undefined ? Boolean(req.body.enableLedgerPdfSharing) : true,
      busyPassbookBaseUrl: req.body.busyPassbookBaseUrl || '',
    }, {
      docTypeHint: docType,
      phone: parsed?.mobileNo || req.body?.phone || '0000000000',
      instType: req.body?.instType || (docType === 'PAYMENT' ? 'NEFT' : (docType === 'RECEIPT' ? 'UPI' : 'Cash')),
      instNo: req.body?.instNo || (docType === 'PAYMENT' ? 'BARBN52026060930852486' : (docType === 'RECEIPT' ? '701604568195' : '')),
      shortNarration: req.body?.shortNarration || (docType === 'PAYMENT' ? 'NEFT' : (docType === 'RECEIPT' ? 'UPI' : 'Counter Sale')),
      longNarration: req.body?.longNarration || (docType === 'PAYMENT' ? 'Distributor Invoice Settlement' : 'Kharif Advance Settlement'),
      narration: req.body?.narration || (docType === 'PAYMENT' ? 'Distributor Invoice Settlement' : 'Kharif Advance Settlement'),
      refBillNo: req.body?.refBillNo || parsed?.refBillNo || (docType === 'PAYMENT' ? 'PUR-1026011689' : (docType === 'RECEIPT' ? '26-27/POS03141' : '')),
      refBillDate: req.body?.refBillDate || parsed?.refBillDate || (docType === 'PAYMENT' ? '28-08-2026' : (docType === 'RECEIPT' ? '01-09-2026' : '')),
      refBillAmount: req.body?.refBillAmount || parsed?.refBillAmount || (docType === 'PAYMENT' ? '15000' : (docType === 'RECEIPT' ? '1400' : ''))
    });

    res.json({ success: true, parsed, formatted, sample, isPaidFull: parsed?.isPaidFull ?? false });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET WhatsApp Health Telemetry
router.get('/whatsapp/health-status', async (req, res) => {
  try {
    const telemetry = await whatsappService.getHealthStatus();
    res.json(telemetry);
  } catch (error) {
    console.error('Error getting WhatsApp health telemetry:', error);
    res.status(500).json({ error: 'Failed to fetch WhatsApp health telemetry' });
  }
});

// ==========================================
// Smart Anti-Ban & Auto-Warmup Engine Routes
// ==========================================

// GET Warmup Telemetry & Status
router.get('/anti-ban/warmup-status', async (req, res) => {
  try {
    const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }).catch(() => null);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const sentToday = await prisma.messageLog.count({
      where: { createdAt: { gte: startOfDay }, status: 'SENT' }
    }).catch(() => 0);

    const warmup = whatsappService.calculateWarmupStatus(setting, sentToday);
    res.json({
      success: true,
      warmup,
      jitter: {
        minDelaySeconds: setting?.minDelaySeconds || 4,
        maxDelaySeconds: setting?.maxDelaySeconds || 14
      },
      spintax: {
        spintaxEnabled: setting?.spintaxEnabled ?? true,
        spintaxAiEnabled: setting?.spintaxAiEnabled ?? true
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST Reset Warmup for New SIM / Number
router.post('/anti-ban/warmup-reset', async (req, res) => {
  try {
    const nowIso = new Date().toISOString();
    await prisma.whatsappGlobalSetting.update({
      where: { id: 'default' },
      data: {
        warmupStartDate: nowIso,
        warmupCurrentDay: 1,
        warmupEnabled: true
      }
    });
    res.json({ success: true, message: 'Warm-up reset to Day 1 (50 msgs limit) for new number session.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST Test Spintax Variations
router.post('/anti-ban/spintax-test', (req, res) => {
  try {
    const { template, spintaxAiEnabled } = req.body;
    if (!template) return res.status(400).json({ success: false, error: 'template is required' });
    const samples = spintaxAi.generateSpintaxSamples(template, 3, { spintaxAiEnabled: spintaxAiEnabled !== false });
    res.json({ success: true, samples });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// WhatsApp Manager & Automated Group Engine
// ==========================================

// GET WhatsApp Manager Settings
router.get('/whatsapp/manager/settings', async (req, res) => {
  try {
    let setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
    if (!setting) {
      setting = await prisma.whatsAppGroupSetting.create({
        data: {
          id: 'default',
          autoAddEnabled: true,
          deduplicationMode: 'SAME_GROUP',
          welcomeMessageTemplate: 'Welcome {{name}} to {{groupName}}! Stay updated with daily crop advice, store offers & digital receipts.',
          selectedGroupIds: '[]',
          appendGroupSuffix: false,
          groupSuffixFormat: 'DASH',
          groupSuffixMap: '{}',
          defaultGroupSuffix: '',
          prependGroupPrefix: false,
          groupPrefixFormat: 'DASH',
          groupPrefixMap: '{}',
          defaultGroupPrefix: '',
          customStaticPrefix: ''
        }
      });
    }
    res.json(setting);
  } catch (error) {
    console.error('Error fetching WhatsApp Manager settings:', error);
    res.json({
      id: 'default',
      autoAddEnabled: true,
      deduplicationMode: 'SAME_GROUP',
      welcomeMessageTemplate: 'Welcome {{name}} to {{groupName}}! Stay updated with daily crop advice, store offers & digital receipts.',
      selectedGroupIds: '[]',
      appendGroupSuffix: false,
      groupSuffixFormat: 'DASH',
      groupSuffixMap: '{}',
      defaultGroupSuffix: '',
      prependGroupPrefix: false,
      groupPrefixFormat: 'DASH',
      groupPrefixMap: '{}',
      defaultGroupPrefix: '',
      customStaticPrefix: ''
    });
  }
});

// POST update WhatsApp Manager Settings
router.post('/whatsapp/manager/settings', async (req, res) => {
  try {
    const existing = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } }) || {};
    
    // Normalize selectedGroupIds if passed as array
    let selectedGroupIds = existing.selectedGroupIds || '[]';
    if (req.body.selectedGroupIds !== undefined) {
      selectedGroupIds = Array.isArray(req.body.selectedGroupIds) 
        ? JSON.stringify(req.body.selectedGroupIds) 
        : String(req.body.selectedGroupIds);
    }

    // Normalize groupSuffixMap if passed as object
    let groupSuffixMap = existing.groupSuffixMap || '{}';
    if (req.body.groupSuffixMap !== undefined) {
      groupSuffixMap = typeof req.body.groupSuffixMap === 'object' && req.body.groupSuffixMap !== null
        ? JSON.stringify(req.body.groupSuffixMap)
        : String(req.body.groupSuffixMap);
    }

    // Normalize groupPrefixMap if passed as object
    let groupPrefixMap = existing.groupPrefixMap || '{}';
    if (req.body.groupPrefixMap !== undefined) {
      groupPrefixMap = typeof req.body.groupPrefixMap === 'object' && req.body.groupPrefixMap !== null
        ? JSON.stringify(req.body.groupPrefixMap)
        : String(req.body.groupPrefixMap);
    }

    const payload = {
      autoAddEnabled: req.body.autoAddEnabled !== undefined ? Boolean(req.body.autoAddEnabled) : (existing.autoAddEnabled ?? true),
      targetGroupId: req.body.targetGroupId !== undefined ? req.body.targetGroupId : (existing.targetGroupId || ''),
      targetGroupName: req.body.targetGroupName !== undefined ? req.body.targetGroupName : (existing.targetGroupName || ''),
      deduplicationMode: req.body.deduplicationMode !== undefined ? req.body.deduplicationMode : (existing.deduplicationMode || 'SAME_GROUP'),
      groupSetIds: req.body.groupSetIds !== undefined ? req.body.groupSetIds : (existing.groupSetIds || ''),
      welcomeMessageTemplate: req.body.welcomeMessageTemplate !== undefined ? req.body.welcomeMessageTemplate : (existing.welcomeMessageTemplate || ''),
      selectedGroupIds: selectedGroupIds,
      appendGroupSuffix: req.body.appendGroupSuffix !== undefined ? Boolean(req.body.appendGroupSuffix) : (existing.appendGroupSuffix ?? false),
      groupSuffixFormat: req.body.groupSuffixFormat !== undefined ? req.body.groupSuffixFormat : (existing.groupSuffixFormat || 'DASH'),
      groupSuffixMap: groupSuffixMap,
      defaultGroupSuffix: req.body.defaultGroupSuffix !== undefined ? req.body.defaultGroupSuffix : (existing.defaultGroupSuffix || ''),
      prependGroupPrefix: req.body.prependGroupPrefix !== undefined ? Boolean(req.body.prependGroupPrefix) : (existing.prependGroupPrefix ?? false),
      groupPrefixFormat: req.body.groupPrefixFormat !== undefined ? req.body.groupPrefixFormat : (existing.groupPrefixFormat || 'DASH'),
      groupPrefixMap: groupPrefixMap,
      defaultGroupPrefix: req.body.defaultGroupPrefix !== undefined ? req.body.defaultGroupPrefix : (existing.defaultGroupPrefix || ''),
      customStaticPrefix: req.body.customStaticPrefix !== undefined ? req.body.customStaticPrefix : (existing.customStaticPrefix || '')
    };

    const updated = await prisma.whatsAppGroupSetting.upsert({
      where: { id: 'default' },
      update: payload,
      create: { id: 'default', ...payload }
    });
    res.json(updated);
  } catch (error) {
    console.error('Error updating WhatsApp Manager settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST Save Group Selection and Group Suffixes/Prefixes to DB
router.post('/whatsapp/manager/save-group-selection', async (req, res) => {
  try {
    const {
      selectedGroupIds,
      appendGroupSuffix,
      groupSuffixFormat,
      groupSuffixMap,
      defaultGroupSuffix,
      prependGroupPrefix,
      groupPrefixFormat,
      groupPrefixMap,
      defaultGroupPrefix,
      customStaticPrefix
    } = req.body;

    const existing = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } }) || {};

    const normalizedSelectedGroupIds = selectedGroupIds !== undefined
      ? (Array.isArray(selectedGroupIds) ? JSON.stringify(selectedGroupIds) : String(selectedGroupIds))
      : (existing.selectedGroupIds || '[]');

    const normalizedSuffixMap = groupSuffixMap !== undefined
      ? (typeof groupSuffixMap === 'object' && groupSuffixMap !== null ? JSON.stringify(groupSuffixMap) : String(groupSuffixMap))
      : (existing.groupSuffixMap || '{}');

    const normalizedPrefixMap = groupPrefixMap !== undefined
      ? (typeof groupPrefixMap === 'object' && groupPrefixMap !== null ? JSON.stringify(groupPrefixMap) : String(groupPrefixMap))
      : (existing.groupPrefixMap || '{}');

    const payload = {
      selectedGroupIds: normalizedSelectedGroupIds,
      appendGroupSuffix: appendGroupSuffix !== undefined ? Boolean(appendGroupSuffix) : (existing.appendGroupSuffix ?? false),
      groupSuffixFormat: groupSuffixFormat || existing.groupSuffixFormat || 'DASH',
      groupSuffixMap: normalizedSuffixMap,
      defaultGroupSuffix: defaultGroupSuffix !== undefined ? defaultGroupSuffix : (existing.defaultGroupSuffix || ''),
      prependGroupPrefix: prependGroupPrefix !== undefined ? Boolean(prependGroupPrefix) : (existing.prependGroupPrefix ?? false),
      groupPrefixFormat: groupPrefixFormat || existing.groupPrefixFormat || 'DASH',
      groupPrefixMap: normalizedPrefixMap,
      defaultGroupPrefix: defaultGroupPrefix !== undefined ? defaultGroupPrefix : (existing.defaultGroupPrefix || ''),
      customStaticPrefix: customStaticPrefix !== undefined ? customStaticPrefix : (existing.customStaticPrefix || '')
    };

    const updated = await prisma.whatsAppGroupSetting.upsert({
      where: { id: 'default' },
      update: payload,
      create: { id: 'default', ...payload }
    });

    res.json({
      success: true,
      message: 'Group selections, suffixes, and prefixes configuration saved successfully to database',
      setting: updated
    });
  } catch (error) {
    console.error('Error saving WhatsApp group selections and affixes:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET all stored WhatsApp Group Members
router.get('/whatsapp/manager/members', async (req, res) => {
  try {
    const members = await prisma.whatsAppGroupMember.findMany({
      orderBy: { addedAt: 'desc' }
    });
    res.json(members);
  } catch (error) {
    console.error('Error fetching WhatsApp group members:', error);
    res.json([]);
  }
});

// POST Add Member manually to WhatsApp Group with Deduplication Check
router.post('/whatsapp/manager/members', async (req, res) => {
  try {
    const { groupId, groupName, mobileNo, partyName } = req.body;
    if (!groupId || !mobileNo) {
      return res.status(400).json({ error: 'groupId and mobileNo are required' });
    }

    const cleanMobile = String(mobileNo).replace(/[^0-9]/g, '').slice(-10);
    if (!cleanMobile || cleanMobile.length < 10) {
      return res.status(400).json({ error: 'Valid 10-digit mobile number required' });
    }

    const setting = await prisma.whatsAppGroupSetting.findUnique({ where: { id: 'default' } });
    const mode = setting?.deduplicationMode || 'SAME_GROUP';

    if (mode === 'SET_OF_GROUPS' && setting?.groupSetIds) {
      const groupSet = setting.groupSetIds.split(',').map(s => s.trim()).filter(Boolean);
      if (groupSet.length > 0) {
        const existingInSet = await prisma.whatsAppGroupMember.findFirst({
          where: {
            mobileNo: cleanMobile,
            groupId: { in: groupSet },
            status: 'ACTIVE'
          }
        });
        if (existingInSet) {
          return res.status(409).json({ error: `Member is already present in Community Set Group (${existingInSet.groupName || existingInSet.groupId})` });
        }
      }
    } else {
      const existingInGroup = await prisma.whatsAppGroupMember.findUnique({
        where: { groupId_mobileNo: { groupId, mobileNo: cleanMobile } }
      });
      if (existingInGroup && existingInGroup.status === 'ACTIVE') {
        return res.status(409).json({ error: 'Member is already present in this WhatsApp Group' });
      }
    }

    // Call WhatsApp Service to add participant
    let whatsappResult = null;
    try {
      whatsappResult = await whatsappService.addParticipantToGroup(groupId, cleanMobile);
    } catch (e) {
      console.warn('WhatsApp API add participant warning:', e.message);
    }

    // Save/Upsert in SQLite
    const member = await prisma.whatsAppGroupMember.upsert({
      where: { groupId_mobileNo: { groupId, mobileNo: cleanMobile } },
      update: {
        groupName: groupName || '',
        partyName: partyName || '',
        status: 'ACTIVE',
        source: 'MANUAL',
        addedAt: new Date()
      },
      create: {
        groupId,
        groupName: groupName || '',
        mobileNo: cleanMobile,
        partyName: partyName || '',
        status: 'ACTIVE',
        source: 'MANUAL'
      }
    });

    res.json({ success: true, member, whatsappResult });
  } catch (error) {
    console.error('Error adding WhatsApp group member:', error);
    res.status(500).json({ error: error.message });
  }
});

// DELETE / Remove member from WhatsApp group
router.delete('/whatsapp/manager/members/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const member = await prisma.whatsAppGroupMember.findUnique({ where: { id } });
    if (!member) return res.status(404).json({ error: 'Member record not found' });

    try {
      await whatsappService.removeParticipantFromGroup(member.groupId, member.mobileNo);
    } catch  {}

    await prisma.whatsAppGroupMember.update({
      where: { id },
      data: { status: 'REMOVED' }
    });

    res.json({ success: true, message: 'Member removed successfully' });
  } catch (error) {
    console.error('Error removing group member:', error);
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// Google Reviews & Customer Feedback APIs
// ==========================================

// GET Google Review settings & KPI overview
router.get('/google-reviews/settings', async (req, res) => {
  try {
    let setting = await prisma.googleReviewSetting.findUnique({ where: { id: 'default' } });
    if (!setting) {
      setting = await prisma.googleReviewSetting.create({ data: { id: 'default' } });
    }

    // Compute live metrics
    const totalSent = await prisma.customerFeedback.count({
      where: { status: { in: ['SENT', 'RATED', 'COMPLETED'] } }
    });
    const totalRated = await prisma.customerFeedback.count({
      where: { rating: { not: null } }
    });
    const positiveReviews = await prisma.customerFeedback.count({
      where: { rating: { gte: 4 } }
    });
    const googleLinksSent = await prisma.customerFeedback.count({
      where: { googleReviewSent: true }
    });

    const ratingAggregate = await prisma.customerFeedback.aggregate({
      _avg: { rating: true },
      where: { rating: { not: null } }
    });
    const averageRating = ratingAggregate._avg.rating ? Number(ratingAggregate._avg.rating.toFixed(1)) : 5.0;

    // Rating breakdown (1 to 5 stars)
    const starCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    const ratingsGroup = await prisma.customerFeedback.groupBy({
      by: ['rating'],
      _count: { rating: true },
      where: { rating: { not: null } }
    });
    ratingsGroup.forEach(g => {
      if (g.rating && starCounts[g.rating] !== undefined) {
        starCounts[g.rating] = g._count.rating;
      }
    });

    res.json({
      setting,
      metrics: {
        totalSent,
        totalRated,
        positiveReviews,
        googleLinksSent,
        averageRating,
        responseRate: totalSent > 0 ? Math.round((totalRated / totalSent) * 100) : 0,
        positiveRate: totalRated > 0 ? Math.round((positiveReviews / totalRated) * 100) : 0,
        starCounts
      }
    });
  } catch (error) {
    console.error('Error fetching Google Review settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST update Google Review settings
router.post('/google-reviews/settings', async (req, res) => {
  try {
    const {
      isEnabled,
      delayHours,
      googleReviewLink,
      shopName,
      minInvoiceAmount,
      cooldownDays,
      feedbackPromptTemplate,
      positiveReplyTemplate,
      negativeReplyTemplate
    } = req.body;

    const dataPayload = {
      isEnabled: isEnabled ?? true,
      delayHours: Number(delayHours) || 24,
      googleReviewLink: googleReviewLink || '',
      shopName: shopName || '',
      minInvoiceAmount: Number(minInvoiceAmount) || 0,
      cooldownDays: Number(cooldownDays) || 30,
      feedbackPromptTemplate,
      positiveReplyTemplate,
      negativeReplyTemplate
    };

    const updated = await prisma.googleReviewSetting.upsert({
      where: { id: 'default' },
      update: dataPayload,
      create: { id: 'default', ...dataPayload }
    });

    res.json({ success: true, setting: updated });
  } catch (error) {
    console.error('Error updating Google Review settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET customer feedback logs
router.get('/google-reviews/logs', async (req, res) => {
  try {
    const { status, rating, search, page = 1, limit = 50 } = req.query;
    const where = {};

    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (rating && rating !== 'ALL') {
      where.rating = Number(rating);
    }
    if (search) {
      where.OR = [
        { customerName: { contains: search } },
        { mobileNo: { contains: search } },
        { voucherNo: { contains: search } }
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [items, total] = await Promise.all([
      prisma.customerFeedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: Number(limit)
      }),
      prisma.customerFeedback.count({ where })
    ]);

    res.json({
      items,
      total,
      page: Number(page),
      totalPages: Math.ceil(total / Number(limit))
    });
  } catch (error) {
    console.error('Error fetching Google Review logs:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST Manual Trigger / Instant Send Feedback Prompt
router.post('/google-reviews/send-now', async (req, res) => {
  try {
    const { id, mobileNo, customerName, voucherNo } = req.body;

    let targetMobile = mobileNo;
    let targetName = customerName;
    let targetVch = voucherNo;

    if (id) {
      const existing = await prisma.customerFeedback.findUnique({ where: { id: Number(id) } });
      if (existing) {
        targetMobile = existing.mobileNo;
        targetName = existing.customerName;
        targetVch = existing.voucherNo;
      }
    }

    if (!targetMobile) {
      return res.status(400).json({ error: 'Mobile number is required' });
    }

    const setting = await prisma.googleReviewSetting.findUnique({ where: { id: 'default' } });
    const fallbackComp = await prisma.company.findFirst().catch(() => null);
    const shopName = setting?.shopName || fallbackComp?.name || 'Our Store';
    const promptTemplate = setting?.feedbackPromptTemplate || 
      "Namaste {{customerName}} ji 🙏\n\nThank you for shopping with *{{shopName}}* on {{voucherDate}} (Bill #{{voucherNo}}).\n\nHow was your experience today? Please reply with a rating from *1 to 5*:\n\n⭐ 5 - Excellent\n⭐ 4 - Good\n⭐ 3 - Average\n⭐ 2 - Below Average\n⭐ 1 - Poor\n\nYour feedback helps us serve you better!";

    const msgContent = promptTemplate
      .replace(/{{customerName}}/g, targetName || 'Customer')
      .replace(/{{shopName}}/g, shopName)
      .replace(/{{voucherNo}}/g, targetVch || '')
      .replace(/{{voucherDate}}/g, new Date().toLocaleDateString('en-IN'));

    const result = await whatsappService.sendMessage(targetMobile, msgContent, 'FEEDBACK_PROMPT');

    if (id) {
      await prisma.customerFeedback.update({
        where: { id: Number(id) },
        data: { status: 'SENT', sentAt: new Date() }
      });
    } else {
      await prisma.customerFeedback.create({
        data: {
          mobileNo: targetMobile,
          customerName: targetName || 'Valued Customer',
          voucherNo: targetVch || 'POS Bill',
          scheduledAt: new Date(),
          sentAt: new Date(),
          status: 'SENT'
        }
      });
    }

    res.json({ success: true, message: `Feedback prompt sent to ${targetMobile}`, result });
  } catch (error) {
    console.error('Error in instant feedback dispatch:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST Cancel scheduled feedback prompt
router.post('/google-reviews/cancel', async (req, res) => {
  try {
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: 'Feedback ID is required' });

    await prisma.customerFeedback.update({
      where: { id: Number(id) },
      data: { status: 'CANCELLED' }
    });

    res.json({ success: true, message: 'Feedback request cancelled successfully' });
  } catch (error) {
    console.error('Error cancelling feedback prompt:', error);
    res.status(500).json({ error: error.message });
  }
});

// ══════════════════════════════════════════════════════════════════════════════
// 🎂 BIRTHDAY & ANNIVERSARY OCCASIONS MANAGER API
// ══════════════════════════════════════════════════════════════════════════════

// Helper: Calculate days until next recurring annual occasion in IST
function getDaysUntilOccasion(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.trim().split(/[-/]/);
  if (parts.length < 2) return null;
  let month = 0;
  let day = 0;
  if (parts.length === 3) {
    // YYYY-MM-DD
    month = parseInt(parts[1], 10);
    day = parseInt(parts[2], 10);
  } else if (parts.length === 2) {
    // MM-DD
    month = parseInt(parts[0], 10);
    day = parseInt(parts[1], 10);
  }
  if (isNaN(month) || isNaN(day) || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const now = new Date();
  const istStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const [currYr, currMo, currDay] = istStr.split('-').map(Number);

  let nextOccasionYear = currYr;
  if (month < currMo || (month === currMo && day < currDay)) {
    nextOccasionYear = currYr + 1;
  }

  const todayUtc = Date.UTC(currYr, currMo - 1, currDay);
  const targetUtc = Date.UTC(nextOccasionYear, month - 1, day);
  const diffDays = Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  return {
    daysUntil: diffDays,
    isToday: diffDays === 0,
    month,
    day,
    formattedDate: `${String(day).padStart(2, '0')} ${monthNames[month - 1]}`,
    rawDate: dateStr
  };
}

// GET /api/crm/occasions/dashboard - Overview of today & upcoming birthdays/anniversaries
router.get('/occasions/dashboard', async (req, res) => {
  try {
    const { companyId } = req.query;

    const where = {};
    if (companyId) where.companyId = companyId;

    const accounts = await prisma.account.findMany({
      where,
      select: {
        id: true,
        masterCode: true,
        name: true,
        mobileNo: true,
        address: true,
        parentGrp: true,
        dob: true,
        anniversary: true,
        aadharNo: true
      },
      orderBy: { name: 'asc' }
    });

    const now = new Date();
    const todayIstStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const todayStart = new Date(`${todayIstStr}T00:00:00+05:30`);

    // Fetch messages sent today for occasions
    const sentTodayMessages = await prisma.scheduledMessage.findMany({
      where: {
        messageType: { in: ['BIRTHDAY_WISH', 'ANNIVERSARY_WISH', 'OCCASION_WISH'] },
        scheduledDate: { gte: todayStart }
      },
      select: { accountCode: true, mobileNo: true, messageType: true, status: true, scheduledDate: true }
    });

    const sentMap = new Set(sentTodayMessages.map(m => `${m.accountCode || m.mobileNo}_${m.messageType}`));

    const todayBirthdays = [];
    const todayAnniversaries = [];
    const upcomingCelebrations = [];
    let registeredDobCount = 0;
    let registeredAnniversaryCount = 0;

    accounts.forEach(acc => {
      if (acc.dob) {
        registeredDobCount++;
        const dobOccasion = getDaysUntilOccasion(acc.dob);
        if (dobOccasion) {
          const item = {
            id: acc.id,
            accountCode: acc.masterCode,
            partyName: acc.name,
            mobileNo: acc.mobileNo || '',
            address: acc.address || '',
            parentGrp: acc.parentGrp || '',
            occasionType: 'BIRTHDAY',
            occasionLabel: 'Birthday',
            date: acc.dob,
            displayDate: dobOccasion.formattedDate,
            daysUntil: dobOccasion.daysUntil,
            isToday: dobOccasion.isToday,
            isSentToday: sentMap.has(`${acc.masterCode}_BIRTHDAY_WISH`) || sentMap.has(`${acc.mobileNo}_BIRTHDAY_WISH`)
          };

          if (dobOccasion.isToday) {
            todayBirthdays.push(item);
          } else if (dobOccasion.daysUntil <= 30) {
            upcomingCelebrations.push(item);
          }
        }
      }

      if (acc.anniversary) {
        registeredAnniversaryCount++;
        const annivOccasion = getDaysUntilOccasion(acc.anniversary);
        if (annivOccasion) {
          const item = {
            id: acc.id,
            accountCode: acc.masterCode,
            partyName: acc.name,
            mobileNo: acc.mobileNo || '',
            address: acc.address || '',
            parentGrp: acc.parentGrp || '',
            occasionType: 'ANNIVERSARY',
            occasionLabel: 'Wedding Anniversary',
            date: acc.anniversary,
            displayDate: annivOccasion.formattedDate,
            daysUntil: annivOccasion.daysUntil,
            isToday: annivOccasion.isToday,
            isSentToday: sentMap.has(`${acc.masterCode}_ANNIVERSARY_WISH`) || sentMap.has(`${acc.mobileNo}_ANNIVERSARY_WISH`)
          };

          if (annivOccasion.isToday) {
            todayAnniversaries.push(item);
          } else if (annivOccasion.daysUntil <= 30) {
            upcomingCelebrations.push(item);
          }
        }
      }
    });

    upcomingCelebrations.sort((a, b) => a.daysUntil - b.daysUntil);

    const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });

    res.json({
      kpis: {
        todayBirthdaysCount: todayBirthdays.length,
        todayAnniversariesCount: todayAnniversaries.length,
        upcoming7DaysCount: upcomingCelebrations.filter(u => u.daysUntil <= 7).length,
        upcoming30DaysCount: upcomingCelebrations.length,
        registeredDobCount,
        registeredAnniversaryCount,
        totalCustomers: accounts.length
      },
      todayBirthdays,
      todayAnniversaries,
      upcomingCelebrations,
      allAccounts: accounts.map(a => ({
        id: a.id,
        accountCode: a.masterCode,
        partyName: a.name,
        mobileNo: a.mobileNo || '',
        address: a.address || '',
        parentGrp: a.parentGrp || '',
        dob: a.dob || '',
        anniversary: a.anniversary || ''
      })),
      settings: {
        birthdayTemplate: setting?.birthdayTemplate || "🎉 *Happy Birthday, {{partyName}}!* 🎂\n\nOn behalf of *{{shopName}}*, we wish you a fantastic day filled with joy, prosperity, and great health! Thank you for being a valued customer.\n\nWarm Regards,\n*{{shopName}}*",
        anniversaryTemplate: setting?.anniversaryTemplate || "💍 *Happy Anniversary, {{partyName}}!* 🎊\n\nWishing you a wonderful anniversary and many more years of happiness and success together!\n\nWarm Regards,\n*{{shopName}}*",
        autoOccasionWishesEnabled: setting?.autoOccasionWishesEnabled !== false
      }
    });
  } catch (error) {
    console.error('Error in /occasions/dashboard:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/crm/occasions/send-wish - Send instant WhatsApp occasion greeting
router.post('/occasions/send-wish', async (req, res) => {
  try {
    const { accountCode, partyName, mobileNo, occasionType, customMessage } = req.body;

    if (!mobileNo || !mobileNo.trim()) {
      return res.status(400).json({ success: false, error: 'Customer mobile number is required' });
    }

    let phone = mobileNo.replace(/\D/g, '');
    if (phone.length === 10) phone = '91' + phone;

    const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }) || {};
    const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
    const defaultComp = await prisma.company.findFirst().catch(() => null);
    const shopName = syncSetting.shopName || setting.busyShopName || defaultComp?.name || 'Our Store';

    let templateToUse = customMessage;
    if (!templateToUse) {
      if (occasionType === 'ANNIVERSARY') {
        templateToUse = setting.anniversaryTemplate || "💍 *Happy Anniversary, {{partyName}}!* 🎊\n\nWishing you a wonderful anniversary and many more years of happiness and success together!\n\nWarm Regards,\n*{{shopName}}*";
      } else {
        templateToUse = setting.birthdayTemplate || "🎉 *Happy Birthday, {{partyName}}!* 🎂\n\nOn behalf of *{{shopName}}*, we wish you a fantastic day filled with joy, prosperity, and great health! Thank you for being a valued customer.\n\nWarm Regards,\n*{{shopName}}*";
      }
    }

    const message = templateToUse
      .replace(/{{partyName}}/g, partyName || 'Valued Customer')
      .replace(/{{shopName}}/g, shopName)
      .replace(/{{occasion}}/g, occasionType === 'ANNIVERSARY' ? 'Anniversary' : 'Birthday');

    const msgType = occasionType === 'ANNIVERSARY' ? 'ANNIVERSARY_WISH' : 'BIRTHDAY_WISH';

    let dispatched = false;
    let dispatchError = null;

    try {
      if (whatsappService.getStatus().status === 'CONNECTED') {
        await whatsappService.sendMessage(phone, message, msgType);
        dispatched = true;
      }
    } catch (e) {
      dispatchError = e.message;
    }

    // Save entry to ScheduledMessage history
    await prisma.scheduledMessage.create({
      data: {
        accountCode: accountCode || '',
        customerName: partyName || 'Customer',
        mobileNo: phone,
        scheduledDate: new Date(),
        status: dispatched ? 'SENT' : 'PENDING',
        messageType: msgType,
        message: message
      }
    });

    const waWebUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    res.json({
      success: true,
      dispatched,
      waWebUrl,
      message: dispatched ? `${occasionType === 'ANNIVERSARY' ? 'Anniversary' : 'Birthday'} wish sent successfully to +${phone}!` : `Wish queued/ready for dispatch to +${phone}!`,
      errorDetail: dispatchError
    });
  } catch (error) {
    console.error('Error sending occasion wish:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// POST /api/crm/occasions/bulk-wish - Send wishes to all today's celebrations in one click
router.post('/occasions/bulk-wish', async (req, res) => {
  try {
    const { occasions } = req.body;
    if (!Array.isArray(occasions) || occasions.length === 0) {
      return res.status(400).json({ error: 'No occasion targets provided' });
    }

    const setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } }) || {};
    const syncSetting = await prisma.syncSettings.findUnique({ where: { id: 'default' } }) || {};
    const defaultComp = await prisma.company.findFirst().catch(() => null);
    const shopName = syncSetting.shopName || setting.busyShopName || defaultComp?.name || 'Our Store';

    let queuedCount = 0;

    for (const item of occasions) {
      if (!item.mobileNo) continue;
      let phone = item.mobileNo.replace(/\D/g, '');
      if (phone.length === 10) phone = '91' + phone;

      const templateToUse = item.occasionType === 'ANNIVERSARY'
        ? (setting.anniversaryTemplate || "💍 *Happy Anniversary, {{partyName}}!* 🎊\n\nWishing you a wonderful anniversary and many more years of happiness and success together!\n\nWarm Regards,\n*{{shopName}}*")
        : (setting.birthdayTemplate || "🎉 *Happy Birthday, {{partyName}}!* 🎂\n\nOn behalf of *{{shopName}}*, we wish you a fantastic day filled with joy, prosperity, and great health! Thank you for being a valued customer.\n\nWarm Regards,\n*{{shopName}}*");

      const message = templateToUse
        .replace(/{{partyName}}/g, item.partyName || 'Valued Customer')
        .replace(/{{shopName}}/g, shopName)
        .replace(/{{occasion}}/g, item.occasionType === 'ANNIVERSARY' ? 'Anniversary' : 'Birthday');

      const msgType = item.occasionType === 'ANNIVERSARY' ? 'ANNIVERSARY_WISH' : 'BIRTHDAY_WISH';

      await prisma.scheduledMessage.create({
        data: {
          accountCode: item.accountCode || '',
          customerName: item.partyName || 'Customer',
          mobileNo: phone,
          scheduledDate: new Date(),
          status: 'PENDING',
          messageType: msgType,
          message: message
        }
      });
      queuedCount++;
    }

    if (whatsappService.getStatus().status === 'CONNECTED') {
      whatsappService.processScheduledMessages().catch(() => {});
    }

    res.json({
      success: true,
      queuedCount,
      message: `Successfully queued ${queuedCount} occasion wishes into the WhatsApp anti-ban queue.`
    });
  } catch (error) {
    console.error('Error in bulk occasion wish:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/crm/occasions/settings - Get Occasion templates and automation config
router.get('/occasions/settings', async (req, res) => {
  try {
    let setting = await prisma.whatsappGlobalSetting.findUnique({ where: { id: 'default' } });
    if (!setting) {
      setting = await prisma.whatsappGlobalSetting.create({ data: { id: 'default' } });
    }

    res.json({
      birthdayTemplate: setting.birthdayTemplate || "🎉 *Happy Birthday, {{partyName}}!* 🎂\n\nOn behalf of *{{shopName}}*, we wish you a fantastic day filled with joy, prosperity, and great health! Thank you for being a valued customer.\n\nWarm Regards,\n*{{shopName}}*",
      anniversaryTemplate: setting.anniversaryTemplate || "💍 *Happy Anniversary, {{partyName}}!* 🎊\n\nWishing you a wonderful anniversary and many more years of happiness and success together!\n\nWarm Regards,\n*{{shopName}}*",
      autoOccasionWishesEnabled: setting.autoOccasionWishesEnabled !== false
    });
  } catch (error) {
    console.error('Error fetching occasion settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/crm/occasions/settings - Update Occasion templates and automation config
router.post('/occasions/settings', async (req, res) => {
  try {
    const { birthdayTemplate, anniversaryTemplate, autoOccasionWishesEnabled } = req.body;

    const updated = await prisma.whatsappGlobalSetting.upsert({
      where: { id: 'default' },
      update: {
        ...(birthdayTemplate !== undefined ? { birthdayTemplate } : {}),
        ...(anniversaryTemplate !== undefined ? { anniversaryTemplate } : {}),
        ...(autoOccasionWishesEnabled !== undefined ? { autoOccasionWishesEnabled } : {})
      },
      create: {
        id: 'default',
        birthdayTemplate,
        anniversaryTemplate,
        autoOccasionWishesEnabled: autoOccasionWishesEnabled !== undefined ? autoOccasionWishesEnabled : true
      }
    });

    res.json({ success: true, settings: updated });
  } catch (error) {
    console.error('Error updating occasion settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// --- SMART COMMUNITY BUILDER ROUTES ---
const communityBuilderService = require('../services/communityBuilderService');

router.post('/whatsapp/community-builder/save-groups', async (req, res) => {
  try {
    const { selectedGroupIds } = req.body;
    if (Array.isArray(selectedGroupIds)) {
      communityBuilderService.selectedGroupIds = selectedGroupIds;
      communityBuilderService.saveState();
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/whatsapp/community-builder/save-config', async (req, res) => {
  try {
    const config = req.body?.config || req.body;
    if (config && typeof config === 'object') {
      communityBuilderService.config = { ...communityBuilderService.config, ...config };
      await communityBuilderService.saveState();
    }
    res.json({ success: true, config: communityBuilderService.config });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

async function getExistingCommunityPhones(selectedGroupIds) {
  const existingPhones = new Set();

  // 1. From SQLite
  try {
    const existingMembers = await prisma.whatsAppGroupMember.findMany({
      where: {
        groupId: { in: selectedGroupIds },
        status: 'ACTIVE'
      },
      select: { mobileNo: true }
    });
    for (const m of existingMembers) {
      const clean = String(m.mobileNo).replace(/[^0-9]/g, '');
      if (clean.length >= 10) existingPhones.add(clean.slice(-10));
    }
  } catch (e) {
    console.warn('[CommunityBuilder] Error fetching SQLite members:', e.message);
  }

  // 2. From Live WhatsApp Groups
  for (const gid of selectedGroupIds) {
    try {
      const groupData = await whatsappService.getGroupParticipants(gid);
      if (groupData && Array.isArray(groupData.participants)) {
        for (const p of groupData.participants) {
          const fields = [p.mobileNo, p.user, p.phoneNumber, p.fullPhone, p.id, p.jid];
          for (const f of fields) {
            if (!f) continue;
            const s = String(typeof f === 'string' ? f : (f._serialized || f.id || ''));
            const digits = s.replace(/[^0-9]/g, '');
            if (digits.length >= 10) {
              existingPhones.add(digits.slice(-10));
            }
          }
        }
      }
    } catch (err) {
      console.warn(`[CommunityBuilder] Could not fetch live participants for ${gid}:`, err.message);
    }
  }

  return existingPhones;
}

// Helper for segmentation: filter customer list by crop, village, and recency
async function filterCustomersForCommunity(allCustomers, { cropFilter, villageFilter, recencyDays } = {}) {
  let filtered = [...allCustomers];

  // 1. Recency filter
  if (recencyDays && Number(recencyDays) > 0) {
    const cutoff = new Date(Date.now() - Number(recencyDays) * 24 * 60 * 60 * 1000);
    filtered = filtered.filter(c => c.lastDate && new Date(c.lastDate) >= cutoff);
  }

  // 2. Village filter
  if (villageFilter && villageFilter !== 'ALL') {
    const q = String(villageFilter).toUpperCase().trim();
    filtered = filtered.filter(c => 
      (c.village && c.village.toUpperCase().includes(q)) ||
      (c.address && c.address.toUpperCase().includes(q))
    );
  }

  // 3. Crop / Category filter
  if (cropFilter && cropFilter !== 'ALL') {
    try {
      const q = String(cropFilter).toUpperCase().trim();
      const matchingItems = await prisma.item.findMany({
        where: {
          OR: [
            { parentGrp: { contains: q } },
            { name: { contains: q } }
          ]
        },
        select: { itemCode: true }
      });
      const itemCodes = matchingItems.map(i => i.itemCode);
      if (itemCodes.length > 0) {
        const vItems = await prisma.voucherItem.findMany({
          where: { itemCode: { in: itemCodes } },
          select: { voucherId: true },
          distinct: ['voucherId']
        });
        const vIds = vItems.map(vi => vi.voucherId);
        const matchingPhones = new Set();
        const CHUNK = 400;
        for (let idx = 0; idx < vIds.length; idx += CHUNK) {
          const slice = vIds.slice(idx, idx + CHUNK);
          const vs = await prisma.voucher.findMany({
            where: { id: { in: slice }, mobileNo: { not: null } },
            select: { mobileNo: true }
          });
          for (const v of vs) {
            const clean = String(v.mobileNo).replace(/[^0-9]/g, '').slice(-10);
            if (clean.length === 10) matchingPhones.add(clean);
          }
        }
        filtered = filtered.filter(c => {
          const clean = String(c.mobileNo).replace(/[^0-9]/g, '').slice(-10);
          return matchingPhones.has(clean);
        });
      } else {
        filtered = [];
      }
    } catch (err) {
      console.warn('[CommunityBuilder] Crop filter error:', err.message);
    }
  }

  return filtered;
}

router.get('/whatsapp/community-builder/segmentation-presets', async (req, res) => {
  try {
    const pfaScope = await resolvePfaCustomerScope(req);
    const customerMap = await getBusyCustomerPhoneMap(false, pfaScope);
    const allCustomers = Array.from(customerMap.values());

    // Calculate top villages
    const villageCounts = {};
    for (const c of allCustomers) {
      const v = (c.village || '').trim();
      if (v && v.length >= 2) {
        villageCounts[v] = (villageCounts[v] || 0) + 1;
      }
    }
    const topVillages = Object.entries(villageCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([name, count]) => ({ name, count }));

    // Crop / Category groups from database Item table
    let itemGroups = [];
    try {
      const dbGroups = await prisma.item.groupBy({
        by: ['parentGrp'],
        _count: { itemCode: true }
      });
      itemGroups = dbGroups
        .filter(g => g.parentGrp && g.parentGrp.trim().length > 1)
        .map(g => ({
          id: g.parentGrp.trim(),
          label: g.parentGrp.trim(),
          itemCount: g._count?.itemCode || 0
        }));
    } catch (e) {}

    const predefinedCrops = [
      { id: 'ALL', label: '🌾 All Crops & Categories (सर्व पिके)' },
      { id: 'FERTILIZERS', label: '🧪 Fertilizers / खते (DAP, Urea, NPK)' },
      { id: 'PADDY', label: '🌾 Paddy & Rice / भात / धान' },
      { id: 'INSECTICIDE', label: '🐛 Insecticide / कीटकनाशके' },
      { id: 'HERBICIDE', label: '🌿 Herbicide / तणनाशके' },
      { id: 'FUNGICIDE', label: '🍄 Fungicide / बुरशीनाशके' },
      { id: 'PGR', label: '⚡ PGR & Tonic / संजीवके व टॉनिक' },
      { id: 'WATER SOLUABLE', label: '💧 Water Soluble / विद्राव्य खते' },
      { id: 'MAIZE', label: '🌽 Maize / मका' },
      { id: 'VEG', label: '🍅 Vegetables / भाजीपाला' },
      { id: 'COTTON', label: '🌱 Cotton / कपाशी' },
      { id: 'SOYBEAN', label: '🫘 Soybean / सोयाबीन' },
      { id: 'DRIP', label: '🚿 Drip / ठिबक सिंचन' }
    ];

    res.json({
      success: true,
      totalCustomers: allCustomers.length,
      topVillages,
      itemGroups,
      predefinedCrops,
      recencyOptions: [
        { value: 0, label: 'All Time (सर्व शेतकरी)' },
        { value: 30, label: 'Last 30 Days (चालू हंगाम)' },
        { value: 90, label: 'Last 90 Days (गेल्या ३ महिन्यांतील)' },
        { value: 180, label: 'Last 6 Months (गेल्या ६ महिन्यांतील)' },
        { value: 365, label: 'Last 1 Year (गेल्या १ वर्षातील)' }
      ]
    });
  } catch (err) {
    console.error('Error fetching segmentation presets:', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/whatsapp/community-builder/analyze', async (req, res) => {
  try {
    const { selectedGroupIds, cropFilter, villageFilter, recencyDays } = req.body;
    if (!selectedGroupIds || !Array.isArray(selectedGroupIds) || selectedGroupIds.length === 0) {
      return res.status(400).json({ error: 'selectedGroupIds is required' });
    }

    // 1. Get all customers (scoped for PFA)
    const pfaScope = await resolvePfaCustomerScope(req);
    const customerMap = await getBusyCustomerPhoneMap(false, pfaScope);
    const allCustomers = Array.from(customerMap.values());

    // 2. Apply Segmentation filters if any
    const segmentedCustomers = await filterCustomersForCommunity(allCustomers, { cropFilter, villageFilter, recencyDays });
    
    // 3. Filter out those who are already in ANY of the selected groups (SQLite + Live WhatsApp)
    const existingPhones = await getExistingCommunityPhones(selectedGroupIds);

    const missingCustomers = segmentedCustomers.filter(c => {
      const cleanPhone = String(c.mobileNo).replace(/[^0-9]/g, '').slice(-10);
      return cleanPhone.length === 10 && !existingPhones.has(cleanPhone);
    });

    res.json({
      success: true,
      totalCustomers: allCustomers.length,
      segmentedCustomersCount: segmentedCustomers.length,
      existingInCommunityCount: existingPhones.size,
      missingCustomersCount: missingCustomers.length,
      missingCustomers: missingCustomers.slice(0, 1000), // Return up to 1000 for preview
      filtersApplied: {
        cropFilter: cropFilter || 'ALL',
        villageFilter: villageFilter || 'ALL',
        recencyDays: Number(recencyDays) || 0
      }
    });
  } catch (error) {
    console.error('Error analyzing community gap:', error);
    res.status(500).json({ error: error.message });
  }
});

router.post('/whatsapp/community-builder/start', async (req, res) => {
  try {
    const { selectedGroupIds, config, cropFilter, villageFilter, recencyDays, customCustomers } = req.body;
    if (!selectedGroupIds || !Array.isArray(selectedGroupIds)) {
       return res.status(400).json({ error: 'selectedGroupIds is required' });
    }

    let missingCustomers = [];
    const existingPhones = await getExistingCommunityPhones(selectedGroupIds);

    if (Array.isArray(customCustomers) && customCustomers.length > 0) {
      missingCustomers = customCustomers.filter(c => {
        const cleanPhone = String(c.mobileNo).replace(/[^0-9]/g, '').slice(-10);
        return cleanPhone.length === 10 && !existingPhones.has(cleanPhone);
      });
    } else {
      const pfaScope = await resolvePfaCustomerScope(req);
      const customerMap = await getBusyCustomerPhoneMap(false, pfaScope);
      const allCustomers = Array.from(customerMap.values());
      const segmented = await filterCustomersForCommunity(allCustomers, { cropFilter, villageFilter, recencyDays });

      missingCustomers = segmented.filter(c => {
        const cleanPhone = String(c.mobileNo).replace(/[^0-9]/g, '').slice(-10);
        return cleanPhone.length === 10 && !existingPhones.has(cleanPhone);
      });
    }

    communityBuilderService.start(missingCustomers, selectedGroupIds, config || {});

    res.json({ 
      success: true, 
      message: 'Community builder started with active segmentation',
      queuedCount: missingCustomers.length,
      alreadyInCommunityCount: existingPhones.size
    });
  } catch (error) {
    console.error('Error starting community builder:', error);
    res.status(500).json({ error: error.message });
  }
});

router.post('/whatsapp/community-builder/clean-queue', async (req, res) => {
  try {
    const result = await communityBuilderService.syncAndCleanQueue();
    res.json({ success: true, ...result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/system/logs', (req, res) => {
  res.json({ logs: global.serverLogBuffer || [] });
});

router.post('/whatsapp/community-builder/pause', (req, res) => {
  communityBuilderService.pause();
  res.json({ success: true, message: 'Community builder paused' });
});

router.get('/whatsapp/community-builder/status', (req, res) => {
  res.json({ success: true, status: communityBuilderService.getStatus() });
});

router.get('/whatsapp/community-builder/analytics', async (req, res) => {
  try {
    const analytics = await communityBuilderService.getAnalytics();
    res.json({ success: true, analytics });
  } catch (err) {
    console.error('[CRM Routes] Failed to fetch community builder analytics:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/whatsapp/community-builder/skipped', (req, res) => {
  res.json({ success: true, skipped: communityBuilderService.getSkipped() });
});

router.post('/whatsapp/community-builder/clear-log', (req, res) => {
  communityBuilderService.clearRecentAdds();
  res.json({ success: true, message: 'Log cleared successfully' });
});

// ─── 1-CLICK MULTI-GROUP BROADCASTER ROUTES ─────────────────────────────────
router.post('/whatsapp/community-builder/broadcast', async (req, res) => {
  try {
    const { groupIds, message, mediaUrl } = req.body;
    const result = await communityBuilderService.broadcastToGroups({ groupIds, message, mediaUrl });
    res.json(result);
  } catch (error) {
    console.error('[CommunityBuilder] Broadcast error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.get('/whatsapp/community-builder/broadcast-templates', async (req, res) => {
  try {
    const todayStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const templates = [
      {
        id: 'MANDI_BHAV',
        title: '📈 Daily Mandi Bhav (बाजार भाव)',
        category: 'Market Rates',
        text: `📊 *दैनिक बाजार भाव अपडेट - {{date}}*\n🌾 *{{shopName}}*\n\nशेतकरी बंधूंनो, आजचे मुख्य बाजार भाव:\n• ⚪ कपाशी (Cotton): ₹७,२०० - ₹७,६५० / क्विंटल\n• 🟡 सोयाबीन (Soybean): ₹४,४०० - ₹४,७५० / क्विंटल\n• 🟤 चना (Chana): ₹५,८०० - ₹६,१०० / क्विंटल\n• 🌽 मका (Maize): ₹२,१०० - ₹२,३५० / क्विंटल\n\n💡 *टीप:* बाजारातील आवक व गुणवत्तेनुसार दरात बदल होऊ शकतो.\nअधिक माहितीसाठी संपर्क: {{shopPhone}}\n\n🙏 *{{shopName}} - सदैव आपल्या सेवेत!*`
      },
      {
        id: 'PEST_ALERT',
        title: '🐛 Pest Alert & Advisory (कीड नियंत्रण सल्ला)',
        category: 'Crop Advisory',
        text: `⚠️ *तातडीचा कृषी सल्ला - कीड नियंत्रण सावधगिरी!* ⚠️\n🌾 *{{shopName}}*\n\nशेतकरी मित्रांनो, सध्याच्या ढगाळ व दमट वातावरणामुळे पिकांवर खालील किडींचा प्रादुर्भाव दिसून येत आहे:\n\n🐛 *कपाशी व मिरची:* रसशोषक किडी (थ्रिप्स, मावा, तुडतुडे)\n👉 *उपाययोजना:* फिप्रोनिल ५% किंवा इमिडाक्लोप्रिड १७.८% ची तत्काळ फवारणी करावी.\n\n🍄 *बुरशीजन्य करपा:*\n👉 *उपाययोजना:* मॅन्कोझेब किंवा अझोक्सिस्ट्रोबिन बुरशीनाशक सोबत वापरावे.\n\nसर्व ओरिजिनल कीटकनाशके व टॉनिक आमच्या दुकानात वाजवी दरात उपलब्ध आहेत.\n📞 सल्ला व माहितीसाठी: {{shopPhone}}`
      },
      {
        id: 'WEATHER_SPRAY',
        title: '🌧️ Weather & Spraying Advisory (हवामान व फवारणी सल्ला)',
        category: 'Weather',
        text: `🌦️ *हवामान अंदाज व फवारणी मार्गदर्शन - {{date}}*\n🌾 *{{shopName}}*\n\nशेतकरी बंधूंनो,\nपुढील ४८ तासांत काही भागांत हलका ते मध्यम पाऊस पडण्याची शक्यता आहे.\n\n⚠️ *महत्त्वाच्या सूचना:*\n१. पाऊस येण्यापूर्वी किमान ४ तास आधी फवारणी पूर्ण करा, अथवा पाऊस थांबण्याची वाट पहा.\n२. फवारणी करताना *स्टिकर (Silicon Spreader)* चा वापर अवश्य करा, जेणेकरून औषध पावसाच्या पाण्याने वाहून जाणार नाही.\n३. पिकांमध्ये पाणी साचू देऊ नका.\n\nसंपर्क: {{shopPhone}} | {{shopName}}`
      },
      {
        id: 'STOCK_ARRIVAL',
        title: '📦 New Arrival & Stock Alert (नवीन खते व बियाणे आगमन)',
        category: 'Store Inventory',
        text: `📢 *नवीन साठा उपलब्ध - शेतकरी बंधूंसाठी खुशखबर!* 📦\n🌾 *{{shopName}}*\n\nआपल्या विश्वासू दुकानात खालील दर्जेदार खते, बियाणे व टॉनिकचा नवा साठा उपलब्ध झाला आहे:\n\n✅ नॅनो डीएपी (IFFCO Nano DAP) & युरिया\n✅ १०:२६:२६, १२:३२:१६, पोटॅश व सुपर फॉस्फेट\n✅ १००% जर्मिनेशन गॅरंटीड सुधारित संकरित बियाणे\n✅ कपाशी व सोयाबीनसाठी विशेष विद्राव्य खते (१९:१९:१९, ००:५२:३४)\n\nसाठा मर्यादित असल्याने लवकर भेट द्या!\n📍 पत्ता: {{shopName}}, मुख्य बाजारपेठ\n📞 संपर्क: {{shopPhone}}`
      },
      {
        id: 'SEASONAL_TIPS',
        title: '🌱 Organic / Growth Tonic Booster (उत्पादन वाढ सल्ला)',
        category: 'Growth Booster',
        text: `🌿 *पिकांची जोमदार वाढ व फुलोरा गळती रोखण्यासाठी सल्ला*\n🌾 *{{shopName}}*\n\nफुलोरा अवस्थेतील पिकांना योग्य अन्नद्रव्यांची अत्यंत गरज असते:\n\n🌸 *फुले व फळे गळती रोखण्यासाठी:* अमिनो अ‍ॅसिड + बोरॉन २०% फवारणी करा.\n⚡ *जोमदार वाढीसाठी:* समुद्री शेवाळ अर्क (Seaweed Extract) युक्त टॉनिक वापरा.\n\nतज्ज्ञांचा मोफत सल्ला घेण्यासाठी आजच दुकानात या!\n📞 {{shopPhone}}`
      }
    ];

    res.json({ success: true, templates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── LEFT-GROUP DETECTOR & RE-ENGAGEMENT ENGINE ROUTES ──────────────────────
router.get('/whatsapp/community-builder/exited-members', async (req, res) => {
  try {
    const selectedGroupIds = req.query.groupIds ? req.query.groupIds.split(',') : undefined;
    const result = await communityBuilderService.getExitedMembers(selectedGroupIds);
    res.json({ success: true, ...result });
  } catch (error) {
    console.error('[CommunityBuilder] Exited members error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.post('/whatsapp/community-builder/re-invite', async (req, res) => {
  try {
    const { mobileNo, groupId, customMessage } = req.body;
    const result = await communityBuilderService.reInviteMember({ mobileNo, groupId, customMessage });
    res.json(result);
  } catch (error) {
    console.error('[CommunityBuilder] Re-invite error:', error);
    res.status(500).json({ error: error.message });
  }
});

router.post('/whatsapp/community-builder/batch-re-invite', async (req, res) => {
  try {
    const { members, customMessage } = req.body;
    if (!Array.isArray(members) || members.length === 0) {
      return res.status(400).json({ error: 'members array required' });
    }
    const results = [];
    for (const item of members) {
      try {
        const resSingle = await communityBuilderService.reInviteMember({
          mobileNo: item.mobileNo,
          groupId: item.groupId,
          customMessage
        });
        results.push(resSingle);
      } catch (e) {
        results.push({ mobileNo: item.mobileNo, error: e.message });
      }
      // Anti-ban delay 2.5s between re-invites
      await new Promise(r => setTimeout(r, 2500));
    }
    res.json({ success: true, sentCount: results.filter(r => r.success).length, results });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ─── COUNTER QR POSTER & TENT CARD GENERATOR ROUTE ─────────────────────────
router.get('/whatsapp/community-builder/poster-data', async (req, res) => {
  try {
    const { groupId } = req.query;
    const data = await communityBuilderService.getPosterData(groupId);
    res.json({ success: true, ...data });
  } catch (error) {
    console.error('[CommunityBuilder] Poster data error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ─── EXCEL / CSV IMPORT FOR COMMUNITY BUILDER & LEAD GENERATION ────────────
const xlsx = require('xlsx');
const uploadExcel = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

// Helper to extract clean contacts from array of raw objects
function parseRawRowsToContacts(rows) {
  const contacts = [];
  const phoneKeyRegex = /(mobile|phone|contact|whatsapp|cell|number|tel|mo|no)/i;
  const nameKeyRegex = /(name|customer|farmer|party|khedut|person)/i;
  const villageKeyRegex = /(village|gaon|town|city|address|area|location|pincode)/i;
  const cropKeyRegex = /(crop|pik|variety|notes|remark|tag|category)/i;

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const keys = Object.keys(row);

    let rawPhone = '';
    let rawName = '';
    let rawVillage = '';
    let rawCrop = '';

    for (const k of keys) {
      const val = row[k] != null ? String(row[k]).trim() : '';
      if (!val) continue;

      if (!rawPhone && phoneKeyRegex.test(k)) {
        rawPhone = val;
      } else if (!rawName && nameKeyRegex.test(k)) {
        rawName = val;
      } else if (!rawVillage && villageKeyRegex.test(k)) {
        rawVillage = val;
      } else if (!rawCrop && cropKeyRegex.test(k)) {
        rawCrop = val;
      }
    }

    // Fallback if no specific column matched but numeric column looks like a 10-digit phone
    if (!rawPhone) {
      for (const k of keys) {
        const cleaned = String(row[k] || '').replace(/[^0-9]/g, '');
        if (cleaned.length >= 10 && cleaned.length <= 13) {
          rawPhone = row[k];
          break;
        }
      }
    }

    // Clean phone
    const digits = String(rawPhone).replace(/[^0-9]/g, '');
    const cleanPhone = digits.length >= 10 ? digits.slice(-10) : '';

    if (cleanPhone.length === 10) {
      contacts.push({
        name: rawName || `Farmer ${cleanPhone.slice(-4)}`,
        mobileNo: cleanPhone,
        village: rawVillage || '',
        crop: rawCrop || '',
        notes: row.notes || row.remark || ''
      });
    }
  }

  return contacts;
}

// 1. Preview & Classify Excel/CSV Contacts against Busy ERP & Communities
router.post('/whatsapp/community-builder/import-preview', uploadExcel.single('file'), async (req, res) => {
  try {
    let rawContacts = [];

    if (req.file && req.file.buffer) {
      const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const sheetData = xlsx.utils.sheet_to_json(worksheet, { defval: '' });
      rawContacts = parseRawRowsToContacts(sheetData);
    } else if (Array.isArray(req.body.contacts)) {
      rawContacts = req.body.contacts;
    } else if (typeof req.body.contacts === 'string') {
      try {
        rawContacts = JSON.parse(req.body.contacts);
      } catch {
        rawContacts = [];
      }
    }

    const selectedGroupIds = Array.isArray(req.body.selectedGroupIds)
      ? req.body.selectedGroupIds
      : (typeof req.body.selectedGroupIds === 'string' ? JSON.parse(req.body.selectedGroupIds || '[]') : []);

    // 1. Deduplicate by 10-digit mobile number
    const seen = new Set();
    const uniqueContacts = [];
    let invalidCount = 0;

    for (const c of rawContacts) {
      const digits = String(c.mobileNo || c.phone || '').replace(/[^0-9]/g, '').slice(-10);
      if (digits.length !== 10) {
        invalidCount++;
        continue;
      }
      if (!seen.has(digits)) {
        seen.add(digits);
        uniqueContacts.push({
          name: (c.name || c.partyName || `Farmer ${digits.slice(-4)}`).trim(),
          mobileNo: digits,
          village: (c.village || c.address || '').trim(),
          crop: (c.crop || '').trim(),
          notes: (c.notes || '').trim()
        });
      }
    }

    // 2. Cross-check against Customer Map (scoped for PFA)
    const pfaScope = await resolvePfaCustomerScope(req);
    const customerMap = await getBusyCustomerPhoneMap(false, pfaScope);

    // 3. Cross-check against Existing Community Members
    const existingGroupPhones = await getExistingCommunityPhones(selectedGroupIds);

    // 4. Cross-check against Existing Leads in SQLite
    const existingLeads = await prisma.lead.findMany({
      where: {
        mobileNo: { in: uniqueContacts.map(c => c.mobileNo) }
      },
      select: { mobileNo: true, status: true, addedToGroup: true }
    });
    const existingLeadMap = new Map(existingLeads.map(l => [l.mobileNo, l]));

    // 5. Classify every contact
    let newLeadsCount = 0;
    let busyCustomersCount = 0;
    let alreadyInCommunityCount = 0;
    let readyToAddCount = 0;

    const classified = uniqueContacts.map(c => {
      const busyCustomer = customerMap.get(c.mobileNo);
      const inCommunity = existingGroupPhones.has(c.mobileNo);
      const leadRecord = existingLeadMap.get(c.mobileNo);

      const isBusy = !!busyCustomer;
      const isNewLead = !isBusy;

      if (isBusy) {
        busyCustomersCount++;
      } else {
        newLeadsCount++;
      }

      if (inCommunity) {
        alreadyInCommunityCount++;
      } else {
        readyToAddCount++;
      }

      return {
        ...c,
        isBusyCustomer: isBusy,
        busyPartyName: busyCustomer?.partyName || null,
        busyVillage: busyCustomer?.village || null,
        busySource: busyCustomer?.source || null,
        isNewLead,
        alreadyInCommunity: inCommunity,
        alreadyLeadInDb: !!leadRecord,
        leadStatus: leadRecord?.status || 'NEW',
        readyToAdd: !inCommunity
      };
    });

    res.json({
      success: true,
      totalUploaded: rawContacts.length,
      validContactsCount: uniqueContacts.length,
      invalidCount,
      newLeadsCount,
      busyCustomersCount,
      alreadyInCommunityCount,
      readyToAddCount,
      preview: classified.slice(0, 1000)
    });
  } catch (error) {
    console.error('[CRM] Error analyzing imported contacts:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 2. Commit Imported Contacts: Store Non-Busy as Leads in DB & Enqueue into Community Builder
router.post('/whatsapp/community-builder/import-commit', async (req, res) => {
  try {
    const { contacts, selectedGroupIds, autoStart = true } = req.body;
    if (!Array.isArray(contacts) || contacts.length === 0) {
      return res.status(400).json({ error: 'contacts array is required' });
    }

    const groups = Array.isArray(selectedGroupIds) && selectedGroupIds.length > 0
      ? selectedGroupIds
      : communityBuilderService.selectedGroupIds;

    if (!groups || groups.length === 0) {
      return res.status(400).json({ error: 'Please select at least one target community group' });
    }

    // 1. Identify Non-Busy contacts and upsert into Lead table
    let savedLeadsCount = 0;
    const newLeads = contacts.filter(c => c.isNewLead || !c.isBusyCustomer);

    for (const lead of newLeads) {
      const cleanPhone = String(lead.mobileNo).replace(/[^0-9]/g, '').slice(-10);
      if (cleanPhone.length !== 10) continue;

      try {
        await prisma.lead.upsert({
          where: { mobileNo: cleanPhone },
          update: {
            name: lead.name || `Farmer ${cleanPhone.slice(-4)}`,
            village: lead.village || '',
            crop: lead.crop || '',
            notes: lead.notes || '',
            source: 'COMMUNITY_EXCEL_IMPORT'
          },
          create: {
            mobileNo: cleanPhone,
            name: lead.name || `Farmer ${cleanPhone.slice(-4)}`,
            village: lead.village || '',
            crop: lead.crop || '',
            notes: lead.notes || '',
            source: 'COMMUNITY_EXCEL_IMPORT',
            status: 'NEW'
          }
        });
        savedLeadsCount++;
      } catch (err) {
        console.warn(`[CRM] Failed to upsert lead ${cleanPhone}:`, err.message);
      }
    }

    // 2. Build candidate items for Community Builder (contacts not yet in community)
    const candidatesToAdd = contacts
      .filter(c => !c.alreadyInCommunity)
      .map(c => ({
        source: c.isBusyCustomer ? (c.busySource || 'BUSY_ERP') : 'EXCEL_LEAD',
        partyName: c.name || `Farmer ${c.mobileNo.slice(-4)}`,
        village: c.village || '',
        formattedNameVillage: formatBusyNameVillage(c.name || 'Farmer', c.village || ''),
        address: c.village || '',
        accountCode: c.accountCode || null,
        mobileNo: c.mobileNo,
        isLead: !c.isBusyCustomer,
        crop: c.crop || ''
      }));

    // 3. Enqueue into Community Builder
    let enqueueResult = { addedCount: 0, totalQueue: 0 };
    if (candidatesToAdd.length > 0) {
      enqueueResult = communityBuilderService.enqueueCustomers(candidatesToAdd, groups);
    }

    res.json({
      success: true,
      message: `Successfully processed ${contacts.length} contacts!`,
      savedLeadsCount,
      queuedForCommunityCount: enqueueResult.addedCount,
      totalQueueRemaining: communityBuilderService.queue.length,
      builderStatus: communityBuilderService.getStatus()
    });
  } catch (error) {
    console.error('[CRM] Error committing imported contacts:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3. Get Stored Leads from DB
router.get('/whatsapp/community-builder/leads', async (req, res) => {
  try {
    const { search = '', status = '', village = '', page = 1, limit = 100 } = req.query;
    const skip = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
    const take = parseInt(limit);

    const where = {};
    if (status) where.status = status;
    if (village) where.village = { contains: village };
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { mobileNo: { contains: search } },
        { village: { contains: search } }
      ];
    }

    const [leads, totalCount, inCommunityCount, totalNewCount] = await Promise.all([
      prisma.lead.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take
      }),
      prisma.lead.count({ where }),
      prisma.lead.count({ where: { addedToGroup: true } }),
      prisma.lead.count({ where: { status: 'NEW' } })
    ]);

    res.json({
      success: true,
      leads,
      totalCount,
      inCommunityCount,
      totalNewCount,
      page: parseInt(page),
      limit: parseInt(limit)
    });
  } catch (error) {
    console.error('[CRM] Error fetching leads:', error);
    res.json({
      success: true,
      leads: [],
      totalCount: 0,
      inCommunityCount: 0,
      totalNewCount: 0,
      page: 1,
      limit: 100
    });
  }
});

// 4. Delete / Archive a Lead
router.delete('/whatsapp/community-builder/leads/:id', async (req, res) => {
  try {
    await prisma.lead.delete({
      where: { id: req.params.id }
    });
    res.json({ success: true, message: 'Lead deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;



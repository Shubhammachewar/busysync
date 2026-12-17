const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { getSharedPrisma } = require('../utils/prismaClient');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

const router = express.Router();

const BASE_URL = 'https://seedtrace.gov.in/inv-apis2/billing';
const configPath = path.join(__dirname, '..', '..', 'data', 'sathiConfig.json');
const auditLogPath = path.join(__dirname, '..', '..', 'data', 'sathi-audit.log');

// Persistent Audit Logger
function logSathiAudit(endpoint, requestHeaders, requestBody, responseStatus, responseData) {
  try {
    const timestamp = new Date().toISOString();
    const logEntry = `\n[${timestamp}] ENDPOINT: ${endpoint}
REQUEST_HEADERS: ${JSON.stringify(requestHeaders)}
REQUEST_BODY: ${requestBody}
RESPONSE_STATUS: ${responseStatus}
RESPONSE_DATA: ${JSON.stringify(responseData)}\n---------------------------------------------------------`;
    const dir = path.dirname(auditLogPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(auditLogPath, logEntry, 'utf8');
  } catch (err) {
    console.error('Failed to write sathi-audit.log:', err);
  }
}

function getConfig() {
  try {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch  {}
  return { clientId: '', clientSecret: '', enableAutoPush: false, enableAutoReceive: false };
}

function saveConfig(config) {
  try {
    const dir = path.dirname(configPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save SATHI config', err);
  }
}

function generateSathiHeadersAndBody(apiKeyRaw, clientIdRaw, bodyParams) {
  const apiKey = apiKeyRaw.trim();
  const clientId = clientIdRaw.trim();

  // Convert bodyParams to not have ts or keyHash if they accidentally got passed
  const cleanBody = { ...bodyParams };
  delete cleanBody.ts;
  delete cleanBody.keyHash;

  const ts = Date.now().toString(); // As per PDF: "epoch or ISO format"
  
  // Compute keyHash: SHA-512 of (apiKey + ts)
  const keyHashStr = apiKey + ts;
  const keyHash = crypto.createHash('sha512').update(keyHashStr).digest('hex');
  
  // Add ts and keyHash to bodyParams
  const finalBody = { ...cleanBody, keyHash, ts: Number(ts) }; 
  const bodyString = JSON.stringify(finalBody);
  
  // Compute signature: HMAC-SHA512 of request body using apiKey as secret
  const signature = crypto.createHmac('sha512', apiKey).update(bodyString).digest('hex');
  
  const headers = {
    'Content-Type': 'application/json',
    'signature': signature,
    'clientid': clientId,
    'clientsecret': apiKey // PDF implies clientsecret is the secret key provided by Sathi admin
  };
  
  return { headers, bodyString, finalBody };
}

// Helper to make API call
async function makeSathiCall(endpoint, bodyParams, res) {
  try {
    const config = getConfig();
    if (!config.clientId || !config.clientSecret) {
      return res.status(400).json({ statusCode: 400, status: 'Error', message: 'SATHI API Configuration missing in Settings.' });
    }
    
    const { headers, bodyString, finalBody } = generateSathiHeadersAndBody(config.clientSecret, config.clientId, bodyParams);
    
    // Diagnostic log for SATHI support debugging
    console.log(`[SATHI API] Outgoing to ${endpoint}:`, { headers, body: bodyString });
    
    // Using fetch (available in Node.js 18+)
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      method: 'POST',
      headers,
      body: bodyString
    });
    
    const data = await response.json().catch(() => ({}));
    
    // Log persistently to audit ledger
    logSathiAudit(endpoint, headers, bodyString, response.status, data);
    
    if (response.ok) {
      return res.json({ statusCode: response.status, ...data });
    } else {
      return res.status(response.status).json({ 
        statusCode: response.status, 
        status: 'Error', 
        message: data.message || data.error || 'Failed to communicate with SATHI Portal',
        details: data
      });
    }
  } catch (error) {
    console.error('SATHI API Error:', error);
    res.status(500).json({ statusCode: 500, status: 'Error', message: error.message });
  }
}

// 1. Settings
router.get('/settings', (req, res) => {
  res.json(getConfig());
});

router.post('/settings', (req, res) => {
  const { clientId, clientSecret, enableAutoPush } = req.body;
  const config = getConfig();
  saveConfig({ ...config, clientId, clientSecret, enableAutoPush: !!enableAutoPush });
  res.json({ success: true, message: 'Configuration saved successfully' });
});

// Pushed Sales Tracking
const pushedTrackerPath = path.join(__dirname, '..', '..', 'data', 'sathi-pushed.json');
const errorTrackerPath = path.join(__dirname, '..', '..', 'data', 'sathi-errors.json');

function getPushedSales() {
  try {
    if (fs.existsSync(pushedTrackerPath)) return JSON.parse(fs.readFileSync(pushedTrackerPath, 'utf8'));
  } catch  {}
  return [];
}
function markSalePushed(voucherId) {
  const pushed = getPushedSales();
  if (!pushed.includes(voucherId)) {
    pushed.push(voucherId);
    fs.writeFileSync(pushedTrackerPath, JSON.stringify(pushed), 'utf8');
  }
}

function getSathiErrors() {
  try {
    if (fs.existsSync(errorTrackerPath)) return JSON.parse(fs.readFileSync(errorTrackerPath, 'utf8'));
  } catch  {}
  return {};
}
function logSathiError(voucherId, errorMsg) {
  const errors = getSathiErrors();
  errors[voucherId] = { message: errorMsg, timestamp: new Date().toISOString() };
  fs.writeFileSync(errorTrackerPath, JSON.stringify(errors), 'utf8');
}
function clearSathiError(voucherId) {
  const errors = getSathiErrors();
  if (errors[voucherId]) {
    delete errors[voucherId];
    fs.writeFileSync(errorTrackerPath, JSON.stringify(errors), 'utf8');
  }
}

// 1.5 Pending Sales for Auto-Push
router.get('/pending-sales', async (req, res) => {
  try {
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    const pushedIds = getPushedSales();
    const errors = getSathiErrors();
    
    // Find all SALES & SALES_RETURN vouchers that have items with batch numbers
    const pendingSales = await prisma.voucher.findMany({
      where: {
        type: { in: ['SALES', 'SALES_RETURN', 'CREDIT_NOTE'] },
        id: { notIn: pushedIds },
        items: { some: { batchNumber: { not: null } } }
      },
      include: { items: true },
      orderBy: { date: 'desc' },
      take: 50
    });
    
    // Attach error statuses
    const dataWithErrors = pendingSales.map(sale => ({
      ...sale,
      sathiError: errors[sale.id] || null
    }));
    
    res.json({ success: true, data: dataWithErrors });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Dashboard Status Endpoint
router.get('/status', (req, res) => {
  const pushed = getPushedSales();
  const errors = getSathiErrors();
  res.json({
    success: true,
    totalPushed: pushed.length,
    totalErrors: Object.keys(errors).length
  });
});

// Auto-Push Background Worker (Runs every 2 minutes)
setInterval(async () => {
  const config = getConfig();
  if (!config.enableAutoPush) return;
  
  try {
    const { PrismaClient } = require('@prisma/client');
    const prisma = new PrismaClient();
    const pushedIds = getPushedSales();
    
    const pendingSales = await prisma.voucher.findMany({
      where: { 
        type: { in: ['SALES', 'SALES_RETURN', 'CREDIT_NOTE'] }, 
        id: { notIn: pushedIds }, 
        items: { some: { batchNumber: { not: null } } } 
      },
      include: { items: true },
      take: 5 // Process 5 at a time
    });
    
    for (let sale of pendingSales) {
      const batchedItems = sale.items.filter(i => i.batchNumber);
      if (batchedItems.length === 0) continue;
      
      const isReturn = sale.type === 'SALES_RETURN' || sale.type === 'CREDIT_NOTE';
      
      const payload = {
        buyerCode: sale.mobileNo || sale.partyName || "DEFAULT_BUYER",
        ownerCode: config.clientId,
        locationCode: config.clientId,
        sellerRole: "DEALER",
        isRetailSell: "Y",
        buyerRole: "FARMER",
        discountType: null,
        discount: null,
        saleType: isReturn ? "RETURN" : "NORMAL",
        selfTransfer: "N",
        spaCode: null,
        villageName: sale.address || "Local",
        lotTypeStockDetails: batchedItems.map(i => ({
          lotNum: i.batchNumber,
          quantity: Math.abs(i.qty),
          packingSize: '30'
        }))
      };
      
      const { headers, bodyString } = generateSathiHeadersAndBody(config.clientSecret, config.clientId, payload);
      
      const fetchResp = await fetch(`${BASE_URL}/createSathiSaleOrder`, { method: 'POST', headers, body: bodyString });
      const data = await fetchResp.json().catch(() => ({}));
      
      logSathiAudit(isReturn ? '/createSathiSaleOrder (AUTO RETURN)' : '/createSathiSaleOrder (AUTO PUSH)', headers, bodyString, fetchResp.status, data);
      
      if (fetchResp.ok && data.statusCode === 200) {
        markSalePushed(sale.id);
        clearSathiError(sale.id);
      } else {
        logSathiError(sale.id, data.message || 'Unknown SATHI Error');
      }
    }
  } catch (e) {
    console.error('Auto-push error:', e);
  }
}, 120000); // 2 minutes

// Auto-Receive Background Worker (Runs every 3 hours: 10800000 ms, keeping it 5 mins for testing)
setInterval(async () => {
  const config = getConfig();
  if (!config.enableAutoReceive || !config.clientId || !config.clientSecret) return;
  
  try {
    // 1. Fetch pending orders for this dealer
    const { headers, bodyString } = generateSathiHeadersAndBody(config.clientSecret, config.clientId, { ownerCode: config.clientId, stateCode: "27" });
    const fetchResp = await fetch(`${BASE_URL}/getOrderDetailsByBuyerCode`, { method: 'POST', headers, body: bodyString });
    const data = await fetchResp.json().catch(() => ({}));
    
    if (fetchResp.ok && data.statusCode === 200 && data.data && data.data.length > 0) {
      // 2. Loop through pending orders and mark them as received
      for (let order of data.data) {
        const mrPayload = {
          voucherNumber: order.voucherNumber,
          ownerCode: config.clientId,
          stateCode: "27",
          locationCode: config.clientId
        };
        const mrData = generateSathiHeadersAndBody(config.clientSecret, config.clientId, mrPayload);
        const mrResp = await fetch(`${BASE_URL}/markSathiReceiptByVoucherNumber`, { method: 'POST', headers: mrData.headers, body: mrData.bodyString });
        const mrResData = await mrResp.json().catch(() => ({}));
        logSathiAudit('/markSathiReceiptByVoucherNumber (AUTO RECEIVE)', mrData.headers, mrData.bodyString, mrResp.status, mrResData);
      }
    }
  } catch (e) {
    console.error('Auto-receive error:', e);
  }
}, 300000); // 5 minutes


// 2. getOrderDetailsByBuyerCode
router.post('/getOrderDetailsByBuyerCode', async (req, res) => {
  // Expected body: ownerCode, stateCode
  await makeSathiCall('/getOrderDetailsByBuyerCode', req.body, res);
});

// 3. markSathiReceiptByVoucherNumber
router.post('/markSathiReceiptByVoucherNumber', async (req, res) => {
  // Expected body: voucherNumber, ownerCode, stateCode, locationCode
  await makeSathiCall('/markSathiReceiptByVoucherNumber', req.body, res);
});

// 4. fetchVoucherDetailsByBuyerCode
router.post('/fetchVoucherDetailsByBuyerCode', async (req, res) => {
  // Expected body: voucherNumber, ownerCode, stateCode, locationCode
  await makeSathiCall('/fetchVoucherDetailsByBuyerCode', req.body, res);
});

// 5. createSathiSaleOrder
router.post('/createSathiSaleOrder', async (req, res) => {
  // Expected body: buyerCode, ownerCode, locationCode, sellerRole, isRetailSell, buyerRole, discountType, discount, saleType, selfTransfer, spaCode, lotTypeStockDetails, villageName
  await makeSathiCall('/createSathiSaleOrder', req.body, res);
});

// ─────────────────────────────────────────────────────────────────────────────
// STATUTORY FORM II SEED SALE REGISTER & SATHI QR CODE SCANNER (Seeds Act 1966)
// ─────────────────────────────────────────────────────────────────────────────
const sathiStatutoryService = require('../services/sathiStatutoryService');

// 6. Decode SATHI QR Code on Seed Bag
router.post('/parse-qr', async (req, res) => {
  try {
    const { qrString, companyCode } = req.body;
    const resolvedCode = await resolvePrimaryCompanyCode(getSharedPrisma(), companyCode);
    const result = sathiStatutoryService.parseSathiQr(qrString, resolvedCode);
    res.json(result);
  } catch (err) {
    console.error('Error parsing SATHI QR code:', err);
    res.status(400).json({ success: false, error: err.message || 'Invalid SATHI QR format' });
  }
});

// 7. Get All Registered SATHI Lots
router.get('/lots', async (req, res) => {
  try {
    const companyCode = await resolvePrimaryCompanyCode(getSharedPrisma(), req.query.companyCode);
    const lots = await sathiStatutoryService.getLots(companyCode);
    res.json({ success: true, lots });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Generate Statutory Form II Seed Sales & Stock Register
router.get('/statutory-register', async (req, res) => {
  try {
    const register = await sathiStatutoryService.getStatutoryRegister(req.query);
    res.json(register);
  } catch (err) {
    console.error('Error fetching statutory seed register:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to generate register' });
  }
});

// 9. 1-Click Download Official Form II Excel for Agriculture Inspectors
router.get('/statutory-register/export-excel', async (req, res) => {
  try {
    const buffer = await sathiStatutoryService.exportFormIiExcel(req.query);
    res.setHeader('Content-Disposition', 'attachment; filename="FORM_II_STATUTORY_SEED_REGISTER.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    console.error('Error exporting statutory register excel:', err);
    res.status(500).json({ error: err.message || 'Export failed' });
  }
});

module.exports = router;

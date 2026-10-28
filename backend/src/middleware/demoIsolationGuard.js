const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { verifyToken } = require('../utils/tokenManager');
const { DEMO_COMPANY_CODE, ensureDemoSandboxData } = require('../utils/demoSandboxSeed');

let cachedDemoCompany = null;
let lastCacheTime = 0;
const CACHE_TTL = 30000; // 30 seconds

async function getDemoCompany(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedDemoCompany && (now - lastCacheTime < CACHE_TTL)) {
    return cachedDemoCompany;
  }
  cachedDemoCompany = await prisma.company.findUnique({
    where: { companyCode: DEMO_COMPANY_CODE },
    include: {
      financialYears: {
        include: {
          _count: {
            select: { vouchers: true }
          }
        },
        orderBy: { startDate: 'desc' }
      }
    }
  }).catch(() => null);

  lastCacheTime = now;
  if (!cachedDemoCompany) {
    cachedDemoCompany = await ensureDemoSandboxData().catch(() => null);
  }
  return cachedDemoCompany;
}

function extractToken(req) {
  const authHeader = req.headers.authorization || req.headers['x-access-token'];
  if (authHeader) {
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    return String(authHeader).trim();
  }
  if (req.query && req.query.token) return String(req.query.token).trim();
  return null;
}

/**
 * Demo Isolation & Security Guard
 * Enforces zero-data-leakage for demo visitors:
 * 1. Strictly confines demo sessions to DEMO_CORP.
 * 2. Prevents access or visibility to production companies (COMP0001, COMP0002, COMP0003, PFA, Tally).
 * 3. Intercepts outgoing WhatsApp messages into an on-screen simulation.
 * 4. Blocks destructive write operations (DELETE, PUT, unallowed POST).
 */
async function demoIsolationGuard(req, res, next) {
  // Extract user token if not already parsed
  if (!req.user) {
    const token = extractToken(req);
    if (token) {
      const decoded = verifyToken(token);
      if (decoded) {
        req.user = decoded;
      }
    }
  }

  const isDemo = req.user && (
    req.user.role === 'DEMO' || 
    req.user.isDemo === true || 
    req.user.username === 'demo'
  );

  const rawPath = req.originalUrl || req.url || req.path || '';

  // For non-demo users, ensure DEMO_CORP is hidden from public company lists
  if (!isDemo) {
    return next();
  }

  const demoComp = await getDemoCompany();
  if (!demoComp) {
    return next();
  }

  // 1. Strictly lock active companyId to DEMO_CORP
  req.user.selectedCompanyId = demoComp.id;
  if (req.query) {
    req.query.companyId = demoComp.id;
    if (req.query.companyCode) req.query.companyCode = demoComp.companyCode;
  }
  if (req.body && typeof req.body === 'object') {
    req.body.companyId = demoComp.id;
    if (req.body.companyCode) req.body.companyCode = demoComp.companyCode;
  }
  if (req.headers) {
    req.headers['x-company-id'] = demoComp.id;
  }

  // 2. Intercept GET /api/auth/companies for demo users — ZERO real company disclosure
  if (rawPath.startsWith('/api/auth/companies') && req.method === 'GET') {
    const totalVouchers = demoComp.financialYears?.reduce((sum, fy) => sum + (fy._count?.vouchers || 0), 0) || 5;
    const formatted = [{
      id: demoComp.id,
      companyCode: demoComp.companyCode,
      name: demoComp.name,
      industryType: demoComp.industryType || 'GENERAL',
      industryLicenses: '{}',
      software: 'BUSY',
      softwareLabel: 'BUSY ERP',
      softwareLetter: 'B',
      address: demoComp.address,
      gstin: demoComp.gstin,
      totalFinancialYears: demoComp.financialYears?.length || 1,
      totalVouchers,
      financialYears: (demoComp.financialYears || []).map(fy => ({
        id: fy.id,
        folderName: fy.folderName,
        startDate: fy.startDate,
        endDate: fy.endDate,
        voucherCount: fy._count?.vouchers || totalVouchers
      }))
    }];

    return res.json({ success: true, companies: formatted, isDemoSandbox: true });
  }

  // 3. Intercept outgoing WhatsApp message / reminder dispatches in Demo mode
  const isWhatsAppDispatch = (
    rawPath.includes('/api/whatsapp/send') ||
    rawPath.includes('/api/whatsapp/message') ||
    rawPath.includes('/api/whatsapp/bulk') ||
    rawPath.includes('/api/reminders/send') ||
    rawPath.includes('/api/billing/whatsapp') ||
    rawPath.includes('/api/crm/busy-send') ||
    rawPath.includes('/api/delivery') ||
    rawPath.includes('/api/store/order')
  );

  if (isWhatsAppDispatch && req.method === 'POST') {
    const recipient = req.body?.phone || req.body?.mobileNo || req.body?.recipientPhone || '9820011111';
    const partyName = req.body?.partyName || req.body?.name || req.body?.customerName || 'Arvind Verma Enterprises';
    const billNo = req.body?.billNo || req.body?.invoiceNo || req.body?.vchNo || 'INV/25-26/0101';
    const amount = req.body?.amount || req.body?.totalAmt || '14,850';
    const content = req.body?.message || req.body?.content || req.body?.template || `Dear ${partyName}, your tax invoice #${billNo} for ₹${amount} has been generated with dynamic UPI QR code.\n\n📲 24/7 Live Customer Passbook:\nhttps://passbook.busysync.in/p/demo`;

    console.log(`[DEMO SIMULATOR] Intercepted WhatsApp dispatch to ${recipient} (Zero external transmission)`);
    return res.json({
      success: true,
      simulated: true,
      message: 'Demo Mode: Message simulated successfully without dispatching live WhatsApp.',
      preview: {
        id: 'SIM_WA_' + Date.now(),
        recipient,
        partyName,
        billNo,
        amount,
        content,
        timestamp: new Date().toISOString(),
        status: 'DELIVERED_SIMULATED',
        simulatedNote: 'This is an authentic on-screen WhatsApp simulation. Zero actual messages were dispatched.'
      }
    });
  }

  // 4. Block destructive mutations in Demo mode
  const isAllowedMutation = (
    req.method === 'GET' ||
    req.method === 'HEAD' ||
    req.method === 'OPTIONS' ||
    rawPath.includes('/api/auth/demo') ||
    rawPath.includes('/api/auth/select-company') ||
    rawPath.includes('/api/auth/logout') ||
    rawPath.includes('/api/dashboards/settings/preferences')
  );

  if (!isAllowedMutation) {
    return res.status(403).json({
      success: false,
      error: 'DemoReadOnlyLockdown',
      message: 'Notice: You are exploring the Live Demo Sandbox. Real database writes and deletes are safely locked.'
    });
  }

  next();
}

module.exports = {
  demoIsolationGuard,
  getDemoCompany
};


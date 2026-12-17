'use strict';

const express = require('express');
const router = express.Router();
const os = require('os');
const storeService = require('../services/storeService');
const busyWriter = require('../services/busyWriter');
const tunnelService = require('../services/tunnelService');
const { getSharedPrisma } = require('../utils/prismaClient');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

function getLocalLanIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

// ── PUBLIC DIGITAL STOREFRONT ENDPOINTS (NO AUTH REQUIRED) ─────────────────

/**
 * GET /api/store/:companyCode/catalog
 * Public item catalog & store information for buyers
 */
router.get('/:companyCode/catalog', async (req, res) => {
  try {
    const { companyCode } = req.params;
    const { search, group, inStockOnly, limit, phone, accountCode } = req.query;
    const catalog = await storeService.getStoreCatalog(companyCode, {
      search,
      group,
      inStockOnly,
      limit,
      phone,
      accountCode
    });
    res.json({ success: true, ...catalog });
  } catch (err) {
    console.error('[StoreRoutes Public Catalog Error]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/store/:companyCode/order
 * Customer submits web cart order or logs WhatsApp click order
 */
router.post('/:companyCode/order', async (req, res) => {
  try {
    const { companyCode } = req.params;
    const order = await storeService.createStoreOrder(companyCode, req.body);
    res.json({
      success: true,
      message: 'Order placed successfully!',
      orderId: order.orderId,
      order
    });
  } catch (err) {
    console.error('[StoreRoutes Public Order Placement Error]:', err.message);
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/store/:companyCode/order/:orderId
 * Public order status lookup for customer tracking
 */
/**
 * GET /api/store/:companyCode/customer-orders
 * Fetch past orders for customer passbook
 */
router.get('/:companyCode/customer-orders', async (req, res) => {
  try {
    const { companyCode } = req.params;
    const { phone } = req.query;
    const orders = await storeService.getCustomerOrders(companyCode, phone);
    res.json({ success: true, orders });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/:companyCode/order/:orderId', async (req, res) => {
  try {
    const { companyCode, orderId } = req.params;
    const order = await storeService.getPublicOrder(companyCode, orderId);
    res.json({ success: true, order });
  } catch (err) {
    res.status(404).json({ success: false, error: err.message });
  }
});


// ── MERCHANT STORE MANAGEMENT ENDPOINTS ────────────────────────────────────

/**
 * Helper to resolve merchant company code
 */
async function getMerchantCompanyCode(req) {
  return resolvePrimaryCompanyCode(
    getSharedPrisma(),
    req.body?.companyCode || req.companyCode || req.query.companyCode || req.headers['x-company-code']
  );
}

/**
 * GET /api/store/online-link
 * Get outside-LAN public link and local counter LAN link for Digital Catalog & WhatsApp Mini-Store
 */
router.get('/online-link', async (req, res) => {
  try {
    const compCode = await getMerchantCompanyCode(req);
    const tunnelStatus = await tunnelService.getStatus();
    const lanIp = getLocalLanIp();
    const port = process.env.PORT || '3001';

    let onlineBaseUrl = tunnelStatus.publicUrl || '';
    if (!onlineBaseUrl || onlineBaseUrl.includes('localhost') || onlineBaseUrl.includes('127.0.0.1')) {
      onlineBaseUrl = 'https://passbook.busysync.in';
    }
    onlineBaseUrl = onlineBaseUrl.replace(/\/+$/, '');

    const onlineUrl = `${onlineBaseUrl}/store/${encodeURIComponent(compCode)}`;
    const lanUrl = `http://${lanIp}:${port}/store/${encodeURIComponent(compCode)}`;
    const localUrl = `http://localhost:${port}/store/${encodeURIComponent(compCode)}`;

    const isRunning = Boolean(tunnelStatus.running);
    const isReadyOutsideLan = isRunning && Boolean(tunnelStatus.publicUrl) && !tunnelStatus.publicUrl.includes('localhost');

    res.json({
      success: true,
      companyCode: compCode,
      onlineUrl,
      lanUrl,
      localUrl,
      activeUrl: isReadyOutsideLan ? onlineUrl : lanUrl,
      isOutsideLanReady: isReadyOutsideLan,
      tunnelStatus: {
        running: tunnelStatus.running,
        starting: tunnelStatus.starting,
        publicUrl: tunnelStatus.publicUrl,
        liveTunnelUrl: tunnelStatus.liveTunnelUrl,
        tunnelType: tunnelStatus.tunnelType,
        isPermanent: tunnelStatus.isPermanent,
        isLocked: tunnelStatus.isLocked,
        localtunnelSubdomain: tunnelStatus.localtunnelSubdomain,
        configuredBaseUrl: tunnelStatus.configuredBaseUrl,
        lastLog: tunnelStatus.lastLog,
        error: tunnelStatus.error
      }
    });
  } catch (err) {
    console.error('[StoreRoutes] Error getting store online link:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/store/online-link/generate
 * Trigger Cloudflare Quick Tunnel / Localtunnel to generate fresh public HTTPS link for outside-LAN buyers
 */
router.post('/online-link/generate', async (req, res) => {
  try {
    const compCode = await getMerchantCompanyCode(req);
    const { tunnelType = 'QUICK', subdomain, customUrl } = req.body || {};

    let result;
    if (tunnelType === 'LOCALTUNNEL') {
      result = await tunnelService.restartTunnel({
        tunnelType: 'LOCALTUNNEL',
        localtunnelSubdomain: subdomain || `store-${compCode.toLowerCase()}`
      });
    } else if (tunnelType === 'CUSTOM') {
      result = await tunnelService.startTunnel({
        tunnelType: 'CUSTOM',
        baseUrl: customUrl
      });
    } else {
      result = await tunnelService.restartTunnel({ tunnelType: 'QUICK' });
    }

    const tunnelStatus = await tunnelService.getStatus();
    const lanIp = getLocalLanIp();
    const port = process.env.PORT || '3001';

    let onlineBaseUrl = tunnelStatus.publicUrl || result?.publicUrl || '';
    if (!onlineBaseUrl || onlineBaseUrl.includes('localhost')) {
      onlineBaseUrl = 'https://passbook.busysync.in';
    }
    onlineBaseUrl = onlineBaseUrl.replace(/\/+$/, '');

    const onlineUrl = `${onlineBaseUrl}/store/${encodeURIComponent(compCode)}`;
    const lanUrl = `http://${lanIp}:${port}/store/${encodeURIComponent(compCode)}`;

    res.json({
      success: true,
      onlineUrl,
      lanUrl,
      isOutsideLanReady: Boolean(tunnelStatus.running && tunnelStatus.publicUrl),
      tunnelStatus,
      result
    });
  } catch (err) {
    console.error('[StoreRoutes] Error generating store online link:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/store/online-link/permanent
 * Save and lock permanent domain or fixed subdomain for Digital Catalog & WhatsApp Mini-Store
 */
router.post('/online-link/permanent', async (req, res) => {
  try {
    const compCode = await getMerchantCompanyCode(req);
    const { tunnelType, baseUrl, token, subdomain, lockPermanent } = req.body || {};

    const updateResult = await tunnelService.restartTunnel({
      tunnelType: tunnelType || 'LOCALTUNNEL',
      cloudflareToken: token,
      localtunnelSubdomain: subdomain || `store-${compCode.toLowerCase()}`,
      lockPermanent: lockPermanent !== undefined ? Boolean(lockPermanent) : true,
      baseUrl: baseUrl
    });

    const tunnelStatus = await tunnelService.getStatus();
    const onlineBaseUrl = (tunnelStatus.publicUrl || 'https://passbook.busysync.in').replace(/\/+$/, '');
    const onlineUrl = `${onlineBaseUrl}/store/${encodeURIComponent(compCode)}`;

    res.json({
      success: true,
      onlineUrl,
      tunnelStatus,
      updateResult
    });
  } catch (err) {
    console.error('[StoreRoutes] Error setting permanent store domain:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/store/settings
 * Fetch store settings for merchant dashboard
 */
router.get('/settings', async (req, res) => {
  try {
    const compCode = await getMerchantCompanyCode(req);
    const settings = await storeService.getStoreSettings(compCode);
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/store/groups
 * Fetch item category groups for the selected company
 */
router.get('/groups', async (req, res) => {
  try {
    const compCode = await getMerchantCompanyCode(req);
    const groups = await storeService.getStoreGroups(compCode);
    res.json({ success: true, companyCode: compCode, groups });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/store/settings
 * Update merchant store settings
 */
router.post('/settings', async (req, res) => {
  try {
    const compCode = await getMerchantCompanyCode(req);
    const updated = await storeService.updateStoreSettings(compCode, req.body);
    res.json({ success: true, settings: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/store/orders
 * Fetch all digital store orders for merchant
 */
router.get('/orders', async (req, res) => {
  try {
    const compCode = await getMerchantCompanyCode(req);
    const { status, search, limit } = req.query;
    const orders = await storeService.getStoreOrders(compCode, { status, search, limit });
    res.json({ success: true, orders });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/store/orders/:orderId/status
 * Update order stage (ACCEPTED, PACKED, DISPATCHED, DELIVERED, CANCELLED)
 */
router.patch('/orders/:orderId/status', async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status, note, sendWhatsApp } = req.body;
    const updated = await storeService.updateOrderStatus(orderId, { status, note, sendWhatsApp });
    res.json({ success: true, order: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/store/orders/:orderId/assign-delivery
 * Dispatch store order via Local Delivery Manager & Delivery Boy
 */
router.post('/orders/:orderId/assign-delivery', async (req, res) => {
  try {
    const { orderId } = req.params;
    const result = await storeService.assignToDelivery(orderId, req.body);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/store/orders/:orderId/convert-bds
 * Direct 1-click conversion to BUSY BDS Sales Voucher / Order
 */
router.post('/orders/:orderId/convert-bds', async (req, res) => {
  try {
    const { orderId } = req.params;
    const compCode = await getMerchantCompanyCode(req);
    const orders = await storeService.getStoreOrders(compCode, { limit: 500 });
    const order = orders.find(o => o.orderId === orderId);

    if (!order) {
      return res.status(404).json({ success: false, error: 'Order not found' });
    }

    const itemsForBusy = order.items.map(it => ({
      itemCode: it.itemCode,
      name: it.name,
      qty: it.qty,
      price: it.salePrice,
      amount: it.totalAmt
    }));

    const result = await busyWriter.createSalesVoucherInBusy(compCode, {
      partyName: order.customer.name,
      mobileNo: order.customer.phone,
      address: order.customer.address,
      items: itemsForBusy,
      totalAmt: order.grandTotal,
      vchNo: `ORD-${order.orderId.split('-').slice(-1)[0]}`,
      paymentMode: order.paymentMode === 'COD' ? 'CASH' : 'BANK',
      narration: `Digital Store Order #${order.orderId}`
    });

    const updatedOrder = await storeService.markOrderBusySynced(orderId, result.vchNo || order.orderId);

    res.json({ success: true, result, order: updatedOrder });
  } catch (err) {
    console.error('[StoreRoutes Convert BDS Error]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/store/orders/:orderId/verify-pickup
 * Counter staff enters/scans 4-digit pickup OTP to verify and mark delivered in under 15s
 */
router.post('/orders/:orderId/verify-pickup', async (req, res) => {
  try {
    const { orderId } = req.params;
    const { otp } = req.body;
    const result = await storeService.verifyPickupOtp(orderId, otp);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;

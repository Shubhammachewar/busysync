'use strict';

const express = require('express');
const router = express.Router();
const storeService = require('../services/storeService');
const busyWriter = require('../services/busyWriter');

// ── PUBLIC DIGITAL STOREFRONT ENDPOINTS (NO AUTH REQUIRED) ─────────────────

/**
 * GET /api/store/:companyCode/catalog
 * Public item catalog & store information for buyers
 */
router.get('/:companyCode/catalog', async (req, res) => {
  try {
    const { companyCode } = req.params;
    const { search, group, inStockOnly, limit } = req.query;
    const catalog = await storeService.getStoreCatalog(companyCode, {
      search,
      group,
      inStockOnly,
      limit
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
function getMerchantCompanyCode(req) {
  return req.body?.companyCode || req.companyCode || req.query.companyCode || req.headers['x-company-code'] || 'COMP0001';
}

/**
 * GET /api/store/settings
 * Fetch store settings for merchant dashboard
 */
router.get('/settings', async (req, res) => {
  try {
    const compCode = getMerchantCompanyCode(req);
    const settings = await storeService.getStoreSettings(compCode);
    res.json({ success: true, settings });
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
    const compCode = getMerchantCompanyCode(req);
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
    const compCode = getMerchantCompanyCode(req);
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
    const compCode = getMerchantCompanyCode(req);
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

    order.busyVchNo = result.vchNo || order.orderId;
    order.busySynced = true;

    res.json({ success: true, result });
  } catch (err) {
    console.error('[StoreRoutes Convert BDS Error]:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

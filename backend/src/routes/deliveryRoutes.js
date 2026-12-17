const express = require('express');
const router = express.Router();
const deliveryService = require('../services/deliveryService');

// GET /api/delivery/stats
router.get('/stats', async (req, res) => {
  try {
    const stats = await deliveryService.getDeliveryStats(req.companyId);
    res.json({ success: true, stats });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/delivery/shipments
router.get('/shipments', async (req, res) => {
  try {
    const { status, search, limit } = req.query;
    const shipments = await deliveryService.getShipments({
      companyId: req.companyId,
      companyCode: req.companyCode,
      status,
      search,
      limit
    });
    res.json({ success: true, shipments });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/delivery/vouchers-ready
router.get('/vouchers-ready', async (req, res) => {
  try {
    const { search, limit, voucherId, vchNo } = req.query;
    const vouchers = await deliveryService.getVouchersReadyForShipment({
      companyId: req.companyId,
      companyFyIds: req.resolved?.companyFyIds || [],
      limit: limit ? parseInt(limit) : 50,
      search,
      voucherId,
      vchNo
    });
    res.json({ success: true, vouchers });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/rate-calculator
router.post('/rate-calculator', (req, res) => {
  try {
    const { originPincode, destinationPincode, weightKg, dimensions, paymentMode, codAmount } = req.body;
    if (!destinationPincode) {
      return res.status(400).json({ success: false, error: 'Destination pincode is required' });
    }
    const result = deliveryService.calculateCourierRates({
      originPincode,
      destinationPincode,
      weightKg,
      dimensions,
      paymentMode,
      codAmount
    });
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/create-shipment
router.post('/create-shipment', async (req, res) => {
  try {
    const shipmentData = {
      ...req.body,
      companyId: req.companyId,
      companyCode: req.companyCode
    };

    if (!shipmentData.partyName || !shipmentData.deliveryAddress || !shipmentData.destinationPincode) {
      return res.status(400).json({ 
        success: false, 
        error: 'Party name, delivery address, and destination pincode are required.' 
      });
    }

    const shipment = await deliveryService.createShipment(shipmentData);
    res.json({ 
      success: true, 
      message: `Shipment booked successfully with ${shipment.courierPartner}. AWB: ${shipment.awbNumber}`,
      shipment 
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/delivery/track/:awb
router.get('/track/:awb', async (req, res) => {
  try {
    const { awb } = req.params;
    const shipments = await deliveryService.getShipments({ search: awb, limit: 1 });
    const shipment = shipments.find(s => s.awbNumber === awb || s.id === awb);
    if (!shipment) {
      return res.status(404).json({ success: false, error: `No shipment found for AWB: ${awb}` });
    }
    res.json({ success: true, shipment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/advance-status/:id
router.post('/advance-status/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { newStatus, location, message } = req.body;
    const updated = await deliveryService.advanceShipmentStatus(id, newStatus, { location, message });
    res.json({ success: true, message: `Shipment status updated to ${updated.status}`, shipment: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/send-whatsapp/:id
router.post('/send-whatsapp/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const shipments = await deliveryService.getShipments({});
    const shipment = shipments.find(s => s.id === id || s.awbNumber === id);
    if (!shipment) {
      return res.status(404).json({ success: false, error: 'Shipment not found' });
    }
    const result = await deliveryService.sendWhatsAppDispatchNotification(shipment);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/sync-to-busy/:id
router.post('/sync-to-busy/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const shipments = await deliveryService.getShipments({});
    const shipment = shipments.find(s => s.id === id || s.awbNumber === id);
    if (!shipment) {
      return res.status(404).json({ success: false, error: 'Shipment not found' });
    }
    const result = await deliveryService.syncAwbToBusyVoucher(shipment);
    res.json(result || { success: true, message: 'Synced to BUSY' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/delivery/settings
router.get('/settings', (req, res) => {
  try {
    const settings = deliveryService.readSettings();
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/settings
router.post('/settings', (req, res) => {
  try {
    const updated = deliveryService.saveSettings(req.body);
    res.json({ success: true, message: 'Delivery settings saved successfully', settings: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/delivery/shipments/:id (Delete single shipment)
router.delete('/shipments/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await deliveryService.deleteShipment(id);
    res.json({ success: true, message: `Shipment ${id} deleted successfully`, result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/delete-selected (Delete multiple selected shipments)
router.post('/delete-selected', async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, error: 'No shipment IDs provided' });
    }
    const result = await deliveryService.deleteMultipleShipments(ids);
    res.json({ success: true, message: `Deleted ${result.count} selected shipments`, result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/delete-all (Delete all shipments)
router.post('/delete-all', async (req, res) => {
  try {
    const { scope } = req.body || {};
    const result = await deliveryService.deleteAllShipments({
      companyId: req.companyId,
      scope: scope || 'all'
    });
    res.json({ success: true, message: 'All shipments deleted successfully', result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// LOCAL IN-HOUSE DELIVERY BOYS, DISPATCH & ROUTE RUN-SHEET ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/delivery/drivers
router.get('/drivers', (req, res) => {
  try {
    const drivers = deliveryService.getDrivers(req.companyId);
    res.json({ success: true, drivers });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/drivers
router.post('/drivers', (req, res) => {
  try {
    const driver = deliveryService.saveDriver(req.body);
    res.json({ success: true, message: 'Driver saved successfully', driver });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/delivery/drivers/:id
router.delete('/drivers/:id', (req, res) => {
  try {
    const result = deliveryService.deleteDriver(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/delivery/local-orders/:id (Delete single local delivery log)
router.delete('/local-orders/:id', (req, res) => {
  try {
    const result = deliveryService.deleteLocalDelivery(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST & DELETE /api/delivery/local-orders/delete-selected (Delete multiple local delivery logs)
const handleLocalDeleteSelected = (req, res) => {
  try {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, error: 'No order IDs provided' });
    }
    const result = deliveryService.deleteMultipleLocalDeliveries(ids);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
router.post('/local-orders/delete-selected', handleLocalDeleteSelected);
router.delete('/local-orders/delete-selected', handleLocalDeleteSelected);

// POST & DELETE /api/delivery/local-orders/delete-all (Delete all or filtered local delivery logs)
const handleLocalDeleteAll = (req, res) => {
  try {
    const stage = req.body?.stage || req.query?.stage || 'ALL';
    const driverId = req.body?.driverId || req.query?.driverId || 'ALL';
    const result = deliveryService.deleteAllLocalDeliveries({ stage, driverId });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
router.post('/local-orders/delete-all', handleLocalDeleteAll);
router.delete('/local-orders/delete-all', handleLocalDeleteAll);
router.delete('/local-orders', handleLocalDeleteAll);

// GET /api/delivery/local-orders
router.get('/local-orders', (req, res) => {
  try {
    const { stage, driverId, search } = req.query;
    const orders = deliveryService.getLocalDeliveries({ stage, driverId, search });
    res.json({ success: true, orders });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/local-orders/assign
router.post('/local-orders/assign', (req, res) => {
  try {
    const order = deliveryService.assignLocalDelivery(req.body);
    res.json({ success: true, message: `Order #${order.vchNo} assigned to ${order.driverName}`, order });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/local-orders/:id/status
router.post('/local-orders/:id/status', (req, res) => {
  try {
    const { stage, collectedAmt, collectedMode, failureReason, sendWhatsApp } = req.body;
    const order = deliveryService.updateLocalDeliveryStage(req.params.id, {
      stage,
      collectedAmt,
      collectedMode,
      failureReason,
      sendWhatsApp
    });
    res.json({ success: true, message: `Order status updated to ${stage}`, order });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/local-orders/:id/whatsapp
router.post('/local-orders/:id/whatsapp', async (req, res) => {
  try {
    const { type } = req.body; // 'dispatch' | 'delivered'
    const result = type === 'delivered'
      ? await deliveryService.sendLocalDeliveredWhatsApp(req.params.id)
      : await deliveryService.sendLocalDispatchWhatsApp(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/delivery/run-sheet
router.get('/run-sheet', (req, res) => {
  try {
    const { driverId, area, date } = req.query;
    const runSheet = deliveryService.getRouteRunSheet({ driverId, area, date });
    res.json({ success: true, runSheet });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/delivery/settle-driver
router.post('/settle-driver', (req, res) => {
  try {
    const { driverId, settledAmt, orderIds } = req.body;
    const result = deliveryService.settleDriverCash(driverId, { settledAmt, orderIds });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

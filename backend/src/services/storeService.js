'use strict';

const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const busyItemCache = require('./busyItemCache');

const DATA_DIR = path.join(__dirname, '../../data');
const STORE_SETTINGS_FILE = path.join(DATA_DIR, 'store_settings.json');
const STORE_ORDERS_FILE = path.join(DATA_DIR, 'store_orders.json');

function ensureStoreFiles() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_SETTINGS_FILE)) {
    fs.writeFileSync(STORE_SETTINGS_FILE, JSON.stringify({}, null, 2), 'utf8');
  }
  if (!fs.existsSync(STORE_ORDERS_FILE)) {
    fs.writeFileSync(STORE_ORDERS_FILE, JSON.stringify([], null, 2), 'utf8');
  }
}

function readJsonFile(filePath, defaultValue) {
  try {
    ensureStoreFiles();
    if (!fs.existsSync(filePath)) return defaultValue;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error(`[StoreService] Error reading ${filePath}:`, err.message);
    return defaultValue;
  }
}

function writeJsonFile(filePath, data) {
  try {
    ensureStoreFiles();
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error(`[StoreService] Error writing ${filePath}:`, err.message);
  }
}

class StoreService {
  /**
   * Resolve company by code or fallback to COMP0001
   */
  async resolveCompany(companyCode = 'COMP0001') {
    const code = String(companyCode || 'COMP0001').trim();
    let company = await prisma.company.findFirst({
      where: {
        OR: [
          { companyCode: code },
          { id: code }
        ]
      },
      include: {
        financialYears: {
          orderBy: { startDate: 'desc' },
          take: 1
        }
      }
    });

    if (!company) {
      company = await prisma.company.findFirst({
        orderBy: { createdAt: 'asc' },
        include: {
          financialYears: {
            orderBy: { startDate: 'desc' },
            take: 1
          }
        }
      });
    }

    return company;
  }

  /**
   * Get store settings for a specific company
   */
  async getStoreSettings(companyCode = 'COMP0001') {
    const allSettings = readJsonFile(STORE_SETTINGS_FILE, {});
    const company = await this.resolveCompany(companyCode);
    const code = company ? company.companyCode : (companyCode || 'COMP0001');

    const defaultSettings = {
      storeName: company ? company.name : 'BusySync Digital Mini-Store',
      tagline: 'Fresh Stock & Fast Home Delivery via WhatsApp',
      phone: '8928313708',
      alternatePhone: '',
      address: company?.address || 'Main Road, Market Yard',
      city: 'Akola',
      pincode: '444001',
      upiId: '8928313708@okaxis',
      upiName: company ? company.name : 'BusySync Merchant',
      minOrderAmount: 100,
      deliveryFee: 30,
      freeDeliveryAbove: 500,
      isOpen: true,
      bannerText: '⚡ Fast Express Home Delivery & 1-Click WhatsApp Ordering!',
      deliveryAreas: ['Main Market', 'Civil Lines', 'MIDC Area', 'Shivaji Nagar', 'Station Road', 'Ram Nagar'],
      allowWhatsAppCheckout: true,
      allowDirectWebCheckout: true,
      autoCreateBusySalesOrder: false,
      autoAlertStoreOwnerWhatsApp: true,
      passbookDisplay: {
        showItemCode: true,
        stockDisplay: 'EXACT',
        priceDisplay: 'FULL',
        showPackingSize: true,
        layout: 'GRID',
        announcementText: '📢 खरीप हंगामासाठी खतांचे व औषधांचे बुकिंग सुरू आहे! आजच ऑर्डर करा.',
        announcementActive: false,
        showStoreTab: true,
        showGuidesTab: true,
        showBillsProductsTab: true,
        requireSecurityPin: false,
        pinType: 'LAST_4_MOBILE',
        customPin: '1234'
      }
    };

    const stored = allSettings[code] || {};
    return {
      ...defaultSettings,
      ...stored,
      companyCode: code,
      companyId: company?.id,
      companyGstin: company?.gstin || ''
    };
  }

  /**
   * Save store settings for a company
   */
  async updateStoreSettings(companyCode = 'COMP0001', updates = {}) {
    const allSettings = readJsonFile(STORE_SETTINGS_FILE, {});
    const company = await this.resolveCompany(companyCode);
    const code = company ? company.companyCode : (companyCode || 'COMP0001');

    const current = await this.getStoreSettings(code);
    const updated = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString()
    };

    allSettings[code] = updated;
    writeJsonFile(STORE_SETTINGS_FILE, allSettings);
    return updated;
  }

  /**
   * Public Catalog API: Returns store metadata, category groups, and live inventory
   */
  async getStoreCatalog(companyCode = 'COMP0001', options = {}) {
    const { search = '', group = '', inStockOnly = false, limit = 300 } = options;
    const company = await this.resolveCompany(companyCode);
    const code = company ? company.companyCode : 'COMP0001';
    const settings = await this.getStoreSettings(code);

    const where = {};
    if (company) where.companyId = company.id;

    if (search && search.trim()) {
      where.OR = [
        { name: { contains: search.trim() } },
        { itemCode: { contains: search.trim() } },
        { hsnCode: { contains: search.trim() } }
      ];
    }

    if (group && group !== 'ALL') {
      where.parentGrp = group;
    }

    const fyId = company?.financialYears?.[0]?.id || null;

    let items = await prisma.item.findMany({
      where,
      take: parseInt(limit, 10) || 500,
      orderBy: { name: 'asc' },
      include: {
        batches: fyId ? {
          where: { financialYearId: fyId },
          orderBy: { closingStock: 'desc' }
        } : {
          orderBy: { closingStock: 'desc' }
        }
      }
    });

    // Fallback if 0 items for company
    if (items.length === 0 && company) {
      const altComp = await prisma.company.findFirst({
        where: { id: { not: company.id } }
      });
      if (altComp) {
        items = await prisma.item.findMany({
          where: { companyId: altComp.id },
          take: parseInt(limit, 10) || 300,
          orderBy: { name: 'asc' },
          include: {
            batches: { orderBy: { closingStock: 'desc' } }
          }
        });
      }
    }

    // Load price map from cache or BDS
    let priceMap = busyItemCache.getPriceMap(code) || {};

    // Calculate net transactional movement
    const movementMap = {};
    try {
      const rows = await prisma.$queryRawUnsafe(`
        SELECT 
          vi.itemCode,
          SUM(CASE 
            WHEN UPPER(v.type) IN ('PURCHASE', 'SALES_RETURN', 'STOCK_JOURNAL_IN', 'INWARD') THEN vi.qty
            WHEN UPPER(v.type) IN ('SALES', 'SALE', 'PURCHASE_RETURN', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE', 'OUTWARD') THEN -vi.qty
            ELSE 0 
          END) AS netMovement
        FROM VoucherItem vi
        JOIN Voucher v ON vi.voucherId = v.id
        WHERE ${company ? `v.financialYearId IN (SELECT id FROM FinancialYear WHERE companyId = '${company.id}')` : '1=1'}
        GROUP BY vi.itemCode
      `);
      if (Array.isArray(rows)) {
        rows.forEach(r => {
          if (r.itemCode) movementMap[String(r.itemCode)] = parseFloat(r.netMovement) || 0;
        });
      }
    } catch (_) {}

    // Extract all unique groups
    const rawGroups = await prisma.item.groupBy({
      by: ['parentGrp'],
      where: company ? { companyId: company.id } : {},
      _count: true
    }).catch(() => []);

    const groups = rawGroups
      .filter(g => g.parentGrp && g.parentGrp.trim())
      .map(g => ({
        name: g.parentGrp.trim(),
        count: g._count || 0
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    // Enrich catalog products
    let catalogItems = items.map(it => {
      const opStock = parseFloat(it.openingStock) || 0;
      const netMv = movementMap[String(it.itemCode)] || 0;
      const trueStock = Math.round((opStock + netMv) * 100) / 100;

      const p = priceMap[String(it.itemCode)] || {};
      const d2 = parseFloat(p.D2) || 0; // MRP
      const d3 = parseFloat(p.D3) || 0; // Standard Sale
      const d4 = parseFloat(p.D4) || 0; // Min Sale

      // Realistic retail pricing
      const mrp = d2 > 0 ? d2 : (d3 > 0 ? Math.round(d3 * 1.15) : 100);
      const salePrice = d3 > 0 ? d3 : (d4 > 0 ? d4 : (mrp > 0 ? Math.round(mrp * 0.9) : 90));
      const discountPct = mrp > salePrice ? Math.round(((mrp - salePrice) / mrp) * 100) : 0;
      const savings = mrp > salePrice ? Math.round((mrp - salePrice) * 100) / 100 : 0;

      // Clean unit / pack size
      let unit = it.caseSize ? String(it.caseSize) : '1 Unit';
      if (it.batches && it.batches.length > 0 && it.batches[0].unit) {
        unit = it.batches[0].unit;
      }

      return {
        id: it.id,
        itemCode: it.itemCode,
        name: it.name,
        category: it.parentGrp || 'General Essentials',
        unit: unit,
        mrp: mrp,
        salePrice: salePrice,
        savings: savings,
        discountPct: discountPct,
        stock: trueStock,
        inStock: trueStock > 0,
        hsnCode: it.hsnCode || '',
        mediaUrl: it.mediaUrl || null
      };
    });

    if (inStockOnly === true || inStockOnly === 'true') {
      catalogItems = catalogItems.filter(it => it.stock > 0);
    }

    return {
      store: {
        companyCode: code,
        name: settings.storeName,
        tagline: settings.tagline,
        phone: settings.phone,
        alternatePhone: settings.alternatePhone,
        address: settings.address,
        city: settings.city,
        pincode: settings.pincode,
        gstin: company?.gstin || '',
        upiId: settings.upiId,
        upiName: settings.upiName,
        isOpen: settings.isOpen,
        bannerText: settings.bannerText,
        minOrderAmount: settings.minOrderAmount,
        deliveryFee: settings.deliveryFee,
        freeDeliveryAbove: settings.freeDeliveryAbove,
        deliveryAreas: settings.deliveryAreas,
        passbookDisplay: {
          showItemCode: true,
          stockDisplay: 'EXACT',
          priceDisplay: 'FULL',
          showPackingSize: true,
          layout: 'GRID',
          announcementText: '📢 खरीप हंगामासाठी खतांचे व औषधांचे बुकिंग सुरू आहे! आजच ऑर्डर करा.',
          announcementActive: false,
          showStoreTab: true,
          showGuidesTab: true,
          showBillsProductsTab: true,
          requireSecurityPin: false,
          pinType: 'LAST_4_MOBILE',
          customPin: '1234',
          ...(settings.passbookDisplay || {})
        }
      },
      categories: [{ name: 'ALL', count: catalogItems.length }, ...groups],
      itemsCount: catalogItems.length,
      items: catalogItems
    };
  }

  /**
   * Generate next sequential Order ID: ORD-YYYYMMDD-XXXX
   */
  _generateOrderId() {
    const now = new Date();
    const dStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `ORD-${dStr}-${rand}`;
  }

  /**
   * Submit new cart order from digital storefront or WhatsApp flow
   */
  async createStoreOrder(companyCode = 'COMP0001', payload = {}) {
    const { items = [], paymentMode = 'COD', notes = '', source = 'WEB_CATALOG' } = payload;
    const customer = payload.customer || {
      name: payload.customerName || payload.name,
      phone: payload.customerPhone || payload.phone,
      address: payload.deliveryAddress || payload.address,
      instructions: payload.instructions
    };

    if (!customer.name || !customer.phone) {
      throw new Error('Customer name and 10-digit mobile phone are required');
    }
    if (!items || items.length === 0) {
      throw new Error('Cart must contain at least one item');
    }

    const settings = await this.getStoreSettings(companyCode);
    if (!settings.isOpen) {
      throw new Error('This store is currently not accepting orders. Please try again later.');
    }

    // Compute totals
    let subtotal = 0;
    const orderItems = items.map(it => {
      const qty = Math.max(1, parseFloat(it.qty) || 1);
      const price = parseFloat(it.salePrice || it.price) || 0;
      const mrp = parseFloat(it.mrp) || price;
      const lineTotal = Math.round(qty * price * 100) / 100;
      subtotal += lineTotal;
      return {
        itemCode: it.itemCode || '',
        name: it.name || 'Store Item',
        unit: it.unit || 'Unit',
        qty: qty,
        salePrice: price,
        mrp: mrp,
        totalAmt: lineTotal
      };
    });

    if (subtotal < settings.minOrderAmount) {
      throw new Error(`Minimum order amount is ₹${settings.minOrderAmount}. Current cart total is ₹${subtotal.toFixed(2)}.`);
    }

    const freeThreshold = parseFloat(settings.freeDeliveryAbove) || 500;
    const baseDeliveryFee = parseFloat(settings.deliveryFee) || 30;
    const deliveryFee = (payload.orderType === 'PICKUP' || subtotal >= freeThreshold) ? 0 : baseDeliveryFee;
    const grandTotal = Math.round((subtotal + deliveryFee) * 100) / 100;

    const orderId = this._generateOrderId();
    const cleanPhone = String(customer.phone).replace(/[^0-9]/g, '').slice(-10);

    const newOrder = {
      orderId,
      companyCode: settings.companyCode,
      createdAt: new Date().toISOString(),
      source: source, // 'WEB_CATALOG' | 'WHATSAPP_LINK'
      orderType: payload.orderType || 'DELIVERY', // 'DELIVERY' | 'PICKUP'
      status: 'PENDING', // 'PENDING' | 'ACCEPTED' | 'PACKED' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED'
      customer: {
        name: customer.name.trim(),
        phone: cleanPhone,
        address: (customer.address || '').trim(),
        area: (customer.area || '').trim(),
        pincode: (customer.pincode || settings.pincode || '').trim(),
        instructions: (notes || customer.instructions || '').trim()
      },
      items: orderItems,
      subtotal: Math.round(subtotal * 100) / 100,
      deliveryFee: deliveryFee,
      discountAmt: 0,
      grandTotal: grandTotal,
      paymentMode: paymentMode, // 'COD' | 'UPI_QR' | 'PICKUP' | 'CREDIT'
      paymentStatus: (paymentMode === 'UPI_QR' && payload.isPrepaid) ? 'PAID' : 'PENDING',
      deliveryId: null,
      driverName: null,
      driverPhone: null,
      notes: notes,
      statusHistory: [
        { status: 'PENDING', at: new Date().toISOString(), note: 'Order placed by customer' }
      ]
    };

    const orders = readJsonFile(STORE_ORDERS_FILE, []);
    orders.unshift(newOrder);
    writeJsonFile(STORE_ORDERS_FILE, orders);

    // Auto-alert merchant on WhatsApp
    if (settings.autoAlertStoreOwnerWhatsApp && settings.phone) {
      try {
        const whatsappService = require('./whatsappService');
        const merchantPhone = settings.phone.replace(/[^0-9]/g, '');
        const itemsSummary = orderItems.map((it, idx) => `${idx + 1}. ${it.name} (${it.qty} ${it.unit}) = ₹${it.totalAmt}`).join('\n');
        
        const ownerAlert = 
`🔔 *NEW DIGITAL STORE ORDER!*
━━━━━━━━━━━━━━━━━━━━
Order: *#${newOrder.orderId}*
Customer: *${newOrder.customer.name}*
📞 Phone: ${newOrder.customer.phone}
📍 Address: ${newOrder.customer.address}, ${newOrder.customer.area}
🚚 Type: ${newOrder.orderType === 'PICKUP' ? 'Self Pickup' : 'Home Delivery'}
💳 Payment: *${newOrder.paymentMode}* (₹${newOrder.grandTotal.toFixed(2)})
━━━━━━━━━━━━━━━━━━━━
📦 *Items Ordered:*
${itemsSummary}
━━━━━━━━━━━━━━━━━━━━
*Total: ₹${newOrder.grandTotal.toFixed(2)}*
${newOrder.customer.instructions ? `📝 Note: ${newOrder.customer.instructions}` : ''}

👉 Open BusySync to Accept or Assign Delivery.`;

        whatsappService.sendMessage(merchantPhone, ownerAlert, 'STORE_ORDER_ALERT').catch(err => {
          console.warn('[StoreService] Merchant WhatsApp alert notice:', err.message);
        });
      } catch (err) {
        console.warn('[StoreService] WhatsApp service notification bypassed:', err.message);
      }
    }

    return newOrder;
  }

  /**
   * Get all merchant orders with filtering
   */
  async getStoreOrders(companyCode = 'COMP0001', options = {}) {
    const { status, search, limit = 100 } = options;
    const orders = readJsonFile(STORE_ORDERS_FILE, []);
    const company = await this.resolveCompany(companyCode);
    const code = company ? company.companyCode : (companyCode || 'COMP0001');

    let filtered = orders.filter(o => o.companyCode === code || !o.companyCode);

    if (status && status !== 'ALL') {
      filtered = filtered.filter(o => o.status === status);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      filtered = filtered.filter(o => 
        o.orderId.toLowerCase().includes(q) ||
        o.customer.name.toLowerCase().includes(q) ||
        o.customer.phone.includes(q) ||
        (o.customer.area && o.customer.area.toLowerCase().includes(q))
      );
    }

    return filtered.slice(0, parseInt(limit, 10) || 100);
  }

  /**
   * Public order tracking endpoint for customers
   */
  /**
   * Get orders placed by a specific customer phone
   */
  async getCustomerOrders(companyCode = 'COMP0001', phone = '') {
    const cleanPhone = String(phone || '').replace(/[^0-9]/g, '').slice(-10);
    const orders = readJsonFile(STORE_ORDERS_FILE, []);
    if (!cleanPhone) return [];
    return orders.filter(o => {
      const oPhone = String(o.customer?.phone || '').replace(/[^0-9]/g, '').slice(-10);
      return oPhone && oPhone === cleanPhone;
    });
  }

    async getPublicOrder(companyCode, orderId) {
    const orders = readJsonFile(STORE_ORDERS_FILE, []);
    const order = orders.find(o => o.orderId === orderId);
    if (!order) throw new Error('Order not found');
    return order;
  }

  /**
   * Update order status and optionally send WhatsApp notification to customer
   */
  async updateOrderStatus(orderId, { status, note, sendWhatsApp = true }) {
    const orders = readJsonFile(STORE_ORDERS_FILE, []);
    const idx = orders.findIndex(o => o.orderId === orderId);
    if (idx < 0) throw new Error('Order not found');

    const order = orders[idx];
    order.status = status;
    order.updatedAt = new Date().toISOString();
    if (!order.statusHistory) order.statusHistory = [];
    order.statusHistory.push({
      status,
      at: new Date().toISOString(),
      note: note || `Status updated to ${status}`
    });

    writeJsonFile(STORE_ORDERS_FILE, orders);

    // Send customer WhatsApp notification on status change
    if (sendWhatsApp && order.customer.phone) {
      try {
        const whatsappService = require('./whatsappService');
        const settings = await this.getStoreSettings(order.companyCode);
        const phone = order.customer.phone;

        let statusMsg = '';
        if (status === 'ACCEPTED') {
          statusMsg = `✅ *Order Accepted!*\nDear *${order.customer.name}*, your order *#${order.orderId}* of ₹${order.grandTotal} has been accepted by *${settings.storeName}* and is now being packed.`;
        } else if (status === 'PACKED') {
          statusMsg = `📦 *Order Packed & Ready!*\nDear *${order.customer.name}*, your order *#${order.orderId}* is packed and ready for dispatch.`;
        } else if (status === 'DISPATCHED') {
          statusMsg = `🛵 *Order Out for Delivery!*\nDear *${order.customer.name}*, your order *#${order.orderId}* is out for delivery! Total to pay: ₹${order.grandTotal} (${order.paymentMode}).`;
        } else if (status === 'DELIVERED') {
          statusMsg = `🎉 *Order Delivered!*\nDear *${order.customer.name}*, your order *#${order.orderId}* has been successfully delivered. Thank you for shopping with *${settings.storeName}*!`;
        }

        if (statusMsg) {
          whatsappService.sendMessage(phone, statusMsg, 'STORE_ORDER_UPDATE').catch(err => {
            console.warn('[StoreService] Customer WhatsApp update notice:', err.message);
          });
        }
      } catch (_) {}
    }

    return order;
  }

  /**
   * Assign store order directly to Local Delivery Manager
   */
  async assignToDelivery(orderId, driverData = {}) {
    const deliveryService = require('./deliveryService');
    const orders = readJsonFile(STORE_ORDERS_FILE, []);
    const idx = orders.findIndex(o => o.orderId === orderId);
    if (idx < 0) throw new Error('Store order not found');

    const order = orders[idx];
    const newDelivery = deliveryService.assignLocalDelivery({
      vchNo: order.orderId,
      partyName: order.customer.name,
      partyPhone: order.customer.phone,
      deliveryAddress: order.customer.address,
      area: order.customer.area,
      pincode: order.customer.pincode,
      totalAmt: order.grandTotal,
      paymentMode: order.paymentMode === 'COD' ? 'COD' : 'PREPAID',
      driverId: driverData.driverId,
      driverName: driverData.driverName,
      stage: 'OUT_FOR_DELIVERY',
      sendWhatsApp: driverData.sendWhatsApp !== false,
      notes: `Digital Store Order #${order.orderId}. ${order.customer.instructions || ''}`
    });

    order.status = 'DISPATCHED';
    order.deliveryId = newDelivery.id;
    order.driverName = newDelivery.driverName;
    order.driverPhone = newDelivery.driverPhone;
    order.updatedAt = new Date().toISOString();
    if (!order.statusHistory) order.statusHistory = [];
    order.statusHistory.push({
      status: 'DISPATCHED',
      at: new Date().toISOString(),
      note: `Assigned to driver ${newDelivery.driverName} (${newDelivery.driverPhone || '—'})`
    });

    writeJsonFile(STORE_ORDERS_FILE, orders);
    return { order, delivery: newDelivery };
  }
}

module.exports = new StoreService();

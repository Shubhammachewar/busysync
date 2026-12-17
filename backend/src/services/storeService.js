'use strict';

const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const busyItemCache = require('./busyItemCache');
const unifiedPersistence = require('./unifiedPersistenceService');
const tunnelService = require('./tunnelService');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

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

const DEFAULT_PASSBOOK_DISPLAY = {
  showItemCode: false,
  showManufacturer: false,
  stockDisplay: 'EXACT', // 'EXACT' | 'BADGE_ONLY' | 'HIDDEN'
  priceDisplay: 'FULL',  // 'FULL' | 'SALE_ONLY' | 'ON_REQUEST'
  showPackingSize: true,
  layout: 'GRID',        // 'GRID' | 'LIST'
  sortBy: 'POPULAR',     // 'POPULAR' | 'NAME_ASC' | 'PRICE_ASC' | 'PRICE_DESC'
  hideZeroPrice: false,
  enableOrdering: true,
  hiddenGroups: [],
  announcementText: '📢 खरीप हंगामासाठी खतांचे व औषधांचे बुकिंग सुरू आहे! आजच ऑर्डर करा.',
  announcementTextHi: '',
  announcementTextEn: '',
  announcementActive: false,
  showStoreTab: true,
  showGuidesTab: false,
  showBillsProductsTab: true,
  requireSecurityPin: false,
  pinType: 'LAST_4_MOBILE',
  customPin: '1234',
  enableSa505Audit: false
};

function mergePassbookDisplay(baseDisplay = {}, overrideDisplay = {}) {
  const hiddenGroupsRaw = overrideDisplay.hiddenGroups ?? baseDisplay.hiddenGroups ?? [];
  const hiddenGroups = Array.isArray(hiddenGroupsRaw)
    ? hiddenGroupsRaw.map(g => String(g || '').trim()).filter(Boolean)
    : [];
  return {
    ...DEFAULT_PASSBOOK_DISPLAY,
    ...baseDisplay,
    ...overrideDisplay,
    hiddenGroups,
    showGuidesTab: false,
    enableSa505Audit: false
  };
}

class StoreService {
  /**
   * Resolve company by code or fallback to the primary active company
   */
  async resolveCompany(companyCode = '') {
    const code = await resolvePrimaryCompanyCode(prisma, companyCode);
    let company = code ? await prisma.company.findFirst({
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
    }) : null;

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
  async getStoreSettings(companyCode = '') {
    const company = await this.resolveCompany(companyCode);
    const code = company ? company.companyCode : (companyCode || '');

    const defaultSettings = {
      storeName: company ? company.name : 'BusySync Digital Mini-Store',
      tagline: 'Fresh Stock & Fast Home Delivery via WhatsApp',
      phone: company?.phone || '',
      alternatePhone: '',
      address: company?.address || '',
      city: '',
      pincode: '',
      upiId: '',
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
      passbookDisplay: { ...DEFAULT_PASSBOOK_DISPLAY }
    };

    const dbStored = await unifiedPersistence.getStoreSettingsFromDb(code);
    const allSettings = readJsonFile(STORE_SETTINGS_FILE, {});
    const stored = dbStored || allSettings[code] || {};
    const mergedPassbookDisplay = mergePassbookDisplay(
      defaultSettings.passbookDisplay,
      stored.passbookDisplay || {}
    );

    return {
      ...defaultSettings,
      ...stored,
      passbookDisplay: mergedPassbookDisplay,
      companyCode: code,
      companyId: company?.id,
      companyGstin: company?.gstin || ''
    };
  }

  /**
   * Save store settings for a company
   */
  async updateStoreSettings(companyCode = '', updates = {}) {
    const company = await this.resolveCompany(companyCode);
    const code = company ? company.companyCode : (companyCode || '');

    const current = await this.getStoreSettings(code);
    const mergedPassbookDisplay = mergePassbookDisplay(
      current.passbookDisplay || {},
      updates.passbookDisplay || {}
    );
    const updated = {
      ...current,
      ...updates,
      passbookDisplay: mergedPassbookDisplay,
      updatedAt: new Date().toISOString()
    };

    // 1. ACID Unified Persistence in SQLite & mirror JSON
    await unifiedPersistence.saveStoreSettingsToDb(code, updated);
    return updated;
  }

  /**
   * Lightweight item group list for merchant catalog customization
   */
  async getStoreGroups(companyCode = '') {
    const company = await this.resolveCompany(companyCode);
    const rawGroups = await prisma.item.groupBy({
      by: ['parentGrp'],
      where: company ? { companyId: company.id } : {},
      _count: true
    }).catch(() => []);

    return rawGroups
      .filter(g => g.parentGrp && g.parentGrp.trim())
      .map(g => ({
        name: g.parentGrp.trim(),
        count: g._count || 0
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Public Catalog API: Returns store metadata, category groups, and live inventory
   */
  async getStoreCatalog(companyCode = '', options = {}) {
    const { search = '', group = '', inStockOnly = false, limit = 300, phone = '', accountCode = '' } = options;
    const company = await this.resolveCompany(companyCode);
    const code = company ? company.companyCode : (companyCode || '');
    const settings = await this.getStoreSettings(code);

    // Dynamic Party / Customer Identification (B2B Wholesale / Farmer vs B2C Retail)
    let customerParty = null;
    const cleanPhone = String(phone || '').replace(/[^0-9]/g, '').slice(-10);
    if (cleanPhone || accountCode) {
      try {
        const orClauses = [];
        if (cleanPhone) orClauses.push({ mobileNo: { contains: cleanPhone } });
        if (accountCode) orClauses.push({ masterCode: String(accountCode).trim() });

        if (orClauses.length > 0) {
          const matchedAcc = await prisma.account.findFirst({
            where: {
              AND: [
                company ? { companyId: company.id } : {},
                { OR: orClauses }
              ]
            }
          });

          if (matchedAcc) {
            const pGrp = String(matchedAcc.parentGrp || '').toLowerCase();
            const isFarmer = pGrp.includes('farmer') || pGrp.includes('शेतकरी') || pGrp.includes('agri');
            const isDealer = pGrp.includes('dealer') || pGrp.includes('wholesale') || pGrp.includes('distributor') || pGrp.includes('व्यापारी') || pGrp.includes('debtor');

            customerParty = {
              name: matchedAcc.name,
              masterCode: matchedAcc.masterCode,
              phone: matchedAcc.mobileNo || cleanPhone,
              parentGrp: matchedAcc.parentGrp || 'Sundry Debtors',
              isB2B: true,
              tierName: isFarmer ? 'Farmer Special' : (isDealer ? 'Wholesale Dealer' : 'Registered Partner'),
              discountRatePct: isDealer ? 8 : (isFarmer ? 6 : 5)
            };
          }
        }
      } catch (err) {
        console.warn('[StoreService] Party lookup notice:', err.message);
      }
    }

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

    const maxResultLimit = Math.min(Math.max(parseInt(limit, 10) || 1000, 1), 3000);
    const items = await prisma.item.findMany({
      where,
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

    // Load price map from cache or BDS
    const priceMap = busyItemCache.getPriceMap(code) || {};

    // Calculate net transactional movement + fallback latest sale rate & popularity count
    const movementMap = {};
    const lastSaleRateMap = {};
    const salesPopularityMap = {};
    try {
      const rows = await prisma.$queryRawUnsafe(`
        SELECT 
          vi.itemCode,
          SUM(CASE 
            WHEN UPPER(v.type) IN ('PURCHASE', 'SALES_RETURN', 'STOCK_JOURNAL_IN', 'INWARD') THEN vi.qty
            WHEN UPPER(v.type) IN ('SALES', 'SALE', 'PURCHASE_RETURN', 'STOCK_JOURNAL_OUT', 'MATERIAL_ISSUE', 'OUTWARD') THEN -vi.qty
            ELSE 0 
          END) AS netMovement,
          SUM(CASE
            WHEN UPPER(v.type) IN ('SALES', 'SALE') AND vi.qty > 0 THEN 1
            ELSE 0
          END) AS saleCount,
          (
            SELECT CASE WHEN vi2.qty > 0 THEN ABS(vi2.amount) / vi2.qty ELSE 0 END
            FROM VoucherItem vi2
            JOIN Voucher v2 ON vi2.voucherId = v2.id
            WHERE vi2.itemCode = vi.itemCode
              AND UPPER(v2.type) IN ('SALES', 'SALE')
              AND vi2.qty > 0 AND ABS(vi2.amount) > 0
              ${company ? `AND v2.financialYearId IN (SELECT id FROM FinancialYear WHERE companyId = '${company.id}')` : ''}
            ORDER BY v2.date DESC, vi2.id DESC
            LIMIT 1
          ) AS latestSaleRate
        FROM VoucherItem vi
        JOIN Voucher v ON vi.voucherId = v.id
        WHERE ${company ? `v.financialYearId IN (SELECT id FROM FinancialYear WHERE companyId = '${company.id}')` : '1=1'}
        GROUP BY vi.itemCode
      `);
      if (Array.isArray(rows)) {
        rows.forEach(r => {
          if (!r.itemCode) return;
          const k = String(r.itemCode);
          movementMap[k] = parseFloat(r.netMovement) || 0;
          salesPopularityMap[k] = parseInt(r.saleCount, 10) || 0;
          const rate = parseFloat(r.latestSaleRate) || 0;
          if (rate > 0) lastSaleRateMap[k] = Math.round(rate * 100) / 100;
        });
      }
    } catch (_) { }

    const passbookDisplay = mergePassbookDisplay({}, settings.passbookDisplay || {});
    const hiddenGroupSet = new Set(
      (passbookDisplay.hiddenGroups || []).map(g => String(g).trim().toLowerCase())
    );

    // Enrich catalog products with Real-Time Stock Status & Customer-Specific Pricing
    let catalogItems = items.map(it => {
      const opStock = parseFloat(it.openingStock) || 0;
      const netMv = movementMap[String(it.itemCode)] || 0;
      const trueStock = Math.round((opStock + netMv) * 100) / 100;

      const p = priceMap[String(it.itemCode)] || {};
      const d2 = parseFloat(p.D2) || 0; // MRP
      const d3 = parseFloat(p.D3) || 0; // Standard Retail Sale Price
      const d4 = parseFloat(p.D4) || 0; // Min Sale / Wholesale / Dealer Price
      const fallbackRate = lastSaleRateMap[String(it.itemCode)] || 0;

      // Base retail pricing (avoid fake hardcoded 100/90 when ERP price is 0)
      const retailSalePrice = d3 > 0 ? d3 : (d4 > 0 ? d4 : (d2 > 0 ? d2 : fallbackRate));
      const mrp = d2 > 0 ? d2 : retailSalePrice;

      // Dynamic B2B Wholesale / Farmer discount logic
      let salePrice = retailSalePrice;
      let priceTier = 'RETAIL';
      if (customerParty && customerParty.isB2B && retailSalePrice > 0) {
        if (d4 > 0 && d4 < retailSalePrice) {
          salePrice = d4;
          priceTier = customerParty.tierName;
        } else {
          const tierDiscountFactor = (100 - (customerParty.discountRatePct || 5)) / 100;
          salePrice = Math.round(retailSalePrice * tierDiscountFactor * 100) / 100;
          priceTier = customerParty.tierName;
        }
      }

      const discountPct = mrp > salePrice && mrp > 0 ? Math.round(((mrp - salePrice) / mrp) * 100) : 0;
      const savings = mrp > salePrice ? Math.round((mrp - salePrice) * 100) / 100 : 0;

      // Clean unit / pack size & Godown identifier
      let unit = it.caseSize ? String(it.caseSize) : '';
      let godownName = 'Main Godown';
      if (it.batches && it.batches.length > 0) {
        if (it.batches[0].unit) unit = it.batches[0].unit;
        if (it.batches[0].godown) godownName = it.batches[0].godown;
      }

      // Stock badge status: IN_STOCK (>5) | LOW_STOCK (1-5) | OUT_OF_STOCK (<=0)
      const stockStatus = trueStock > 5 ? 'IN_STOCK' : (trueStock > 0 ? 'LOW_STOCK' : 'OUT_OF_STOCK');

      return {
        id: it.id,
        itemCode: it.itemCode,
        name: it.name,
        category: (it.parentGrp || '').trim() || 'General Essentials',
        mfg: (it.mfgData || '').trim(),
        unit: unit,
        godownName: godownName,
        mrp: mrp,
        salePrice: salePrice,
        retailSalePrice: retailSalePrice,
        priceTier: priceTier,
        isB2BDiscounted: priceTier !== 'RETAIL',
        savings: savings,
        discountPct: discountPct,
        stock: trueStock,
        stockStatus: stockStatus,
        inStock: trueStock > 0,
        saleCount: salesPopularityMap[String(it.itemCode)] || 0,
        hsnCode: it.hsnCode || '',
        mediaUrl: it.mediaUrl || null
      };
    });

    // Exclude owner-hidden groups
    if (hiddenGroupSet.size > 0) {
      catalogItems = catalogItems.filter(it => !hiddenGroupSet.has(String(it.category || '').trim().toLowerCase()));
    }

    if (inStockOnly === true || inStockOnly === 'true') {
      catalogItems = catalogItems.filter(it => it.stock > 0);
    }

    if (passbookDisplay.hideZeroPrice) {
      catalogItems = catalogItems.filter(it => (Number(it.salePrice) || 0) > 0);
    }

    // Apply owner-configured sort order
    const sortMode = passbookDisplay.sortBy || 'POPULAR';
    if (sortMode === 'PRICE_ASC') {
      catalogItems.sort((a, b) => (a.salePrice || 0) - (b.salePrice || 0) || a.name.localeCompare(b.name));
    } else if (sortMode === 'PRICE_DESC') {
      catalogItems.sort((a, b) => (b.salePrice || 0) - (a.salePrice || 0) || a.name.localeCompare(b.name));
    } else if (sortMode === 'NAME_ASC') {
      catalogItems.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      // POPULAR: fastest moving items first, then alphabetical
      catalogItems.sort((a, b) => (b.saleCount || 0) - (a.saleCount || 0) || a.name.localeCompare(b.name));
    }

    // Build accurate category counts AFTER filtering so customer chips match visible stock
    const groupCountMap = new Map();
    catalogItems.forEach(it => {
      const catName = it.category || 'General Essentials';
      groupCountMap.set(catName, (groupCountMap.get(catName) || 0) + 1);
    });
    const groups = Array.from(groupCountMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));

    catalogItems = catalogItems.slice(0, maxResultLimit);

    let publicBaseUrl = 'https://passbook.busysync.in';
    try {
      const tunnelStatus = await tunnelService.getStatus();
      if (tunnelStatus?.publicUrl && !tunnelStatus.publicUrl.includes('localhost') && !tunnelStatus.publicUrl.includes('127.0.0.1')) {
        publicBaseUrl = tunnelStatus.publicUrl.replace(/\/+$/, '');
      }
    } catch (_) {}

    return {
      store: {
        companyCode: code,
        name: settings.storeName,
        tagline: settings.tagline,
        publicBaseUrl: publicBaseUrl,
        publicStoreUrl: `${publicBaseUrl}/store/${encodeURIComponent(code)}`,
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
        allowWhatsAppCheckout: settings.allowWhatsAppCheckout,
        allowDirectWebCheckout: settings.allowDirectWebCheckout,
        passbookDisplay
      },
      customerParty: customerParty,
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
  async createStoreOrder(companyCode = '', payload = {}) {
    const company = await this.resolveCompany(companyCode);
    companyCode = company ? company.companyCode : (companyCode || '');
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
    const isPickup = payload.orderType === 'PICKUP';
    const pickupOtp = isPickup ? (payload.pickupOtp || Math.floor(1000 + Math.random() * 9000).toString()) : null;
    const utrNumber = (payload.utrNumber || '').trim();

    const newOrder = {
      orderId,
      companyCode: settings.companyCode,
      createdAt: new Date().toISOString(),
      source: source, // 'WEB_CATALOG' | 'WHATSAPP_LINK'
      orderType: payload.orderType || 'DELIVERY', // 'DELIVERY' | 'PICKUP'
      pickupOtp: pickupOtp,
      utrNumber: utrNumber || null,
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
    unifiedPersistence.saveStoreOrderToDb(order).catch(err => {
      console.warn('[StoreService] SQLite update order warning:', err.message);
    });

    // 1. ACID Unified Persistence in SQLite
    unifiedPersistence.saveStoreOrderToDb(newOrder).catch(err => {
      console.warn('[StoreService] SQLite save order warning:', err.message);
    });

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
  async getStoreOrders(companyCode = '', options = {}) {
    const { status, search, limit = 100 } = options;
    const company = await this.resolveCompany(companyCode);
    const code = company ? company.companyCode : (companyCode || '');

    try {
      const dbOrders = await unifiedPersistence.getStoreOrdersFromDb(code, { status, search, limit });
      if (dbOrders && dbOrders.length > 0) return dbOrders;
    } catch (err) {
      console.warn('[StoreService] SQLite get orders fallback:', err.message);
    }

    const orders = readJsonFile(STORE_ORDERS_FILE, []);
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
  async getCustomerOrders(companyCode = '', phone = '') {
    const cleanPhone = String(phone || '').replace(/[^0-9]/g, '').slice(-10);
    const orders = readJsonFile(STORE_ORDERS_FILE, []);
    if (!cleanPhone) return [];
    return orders.filter(o => {
      const oPhone = String(o.customer?.phone || '').replace(/[^0-9]/g, '').slice(-10);
      return oPhone && oPhone === cleanPhone;
    });
  }

  async getPublicOrder(companyCode, orderId) {
    const dbOrder = await unifiedPersistence.getStoreOrderByIdFromDb(orderId);
    if (dbOrder) return dbOrder;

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
    unifiedPersistence.saveStoreOrderToDb(order).catch(err => {
      console.warn('[StoreService] SQLite update order warning:', err.message);
    });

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
      } catch (_) { }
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
    unifiedPersistence.saveStoreOrderToDb(order).catch(err => {
      console.warn('[StoreService] SQLite update order warning:', err.message);
    });
    return { order, delivery: newDelivery };
  }
  /**
   * Mark store order as punched/synced in BUSY ERP
   */
  async markOrderBusySynced(orderId, busyVchNo) {
    const orders = readJsonFile(STORE_ORDERS_FILE, []);
    const idx = orders.findIndex(o => o.orderId === orderId);
    if (idx < 0) throw new Error('Order not found');

    orders[idx].busySynced = true;
    orders[idx].busyVchNo = busyVchNo || orders[idx].orderId;
    orders[idx].busySyncedAt = new Date().toISOString();
    if (!orders[idx].statusHistory) orders[idx].statusHistory = [];
    orders[idx].statusHistory.push({
      status: orders[idx].status,
      at: new Date().toISOString(),
      note: `Punched in BUSY ERP as Sales Voucher #${orders[idx].busyVchNo}`
    });

    writeJsonFile(STORE_ORDERS_FILE, orders);
    unifiedPersistence.saveStoreOrderToDb(order).catch(err => {
      console.warn('[StoreService] SQLite update order warning:', err.message);
    });
    return orders[idx];
  }

  /**
   * Verify 4-digit pickup code at store counter and complete handover
   */
  async verifyPickupOtp(orderId, otp) {
    const orders = readJsonFile(STORE_ORDERS_FILE, []);
    const idx = orders.findIndex(o => o.orderId === orderId);
    if (idx < 0) throw new Error('Order not found');

    const order = orders[idx];
    if (order.orderType !== 'PICKUP') {
      throw new Error('This order is not marked for Store Pickup');
    }

    if (!order.pickupOtp || String(order.pickupOtp).trim() !== String(otp).trim()) {
      throw new Error('Invalid Pickup Code. Please check the 4-digit OTP shown on customer screen.');
    }

    order.status = 'DELIVERED';
    order.pickupVerifiedAt = new Date().toISOString();
    order.updatedAt = new Date().toISOString();
    if (!order.statusHistory) order.statusHistory = [];
    order.statusHistory.push({
      status: 'DELIVERED',
      at: new Date().toISOString(),
      note: 'Counter pickup verified via 4-digit OTP. Goods handed over in 15s.'
    });

    writeJsonFile(STORE_ORDERS_FILE, orders);
    unifiedPersistence.saveStoreOrderToDb(order).catch(err => {
      console.warn('[StoreService] SQLite update order warning:', err.message);
    });
    return { success: true, order };
  }
}

module.exports = new StoreService();

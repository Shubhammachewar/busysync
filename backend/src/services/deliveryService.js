const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const path = require('path');
const fs = require('fs');
const unifiedPersistence = require('./unifiedPersistenceService');

const DATA_DIR = path.join(__dirname, '../../data');
const SETTINGS_FILE = path.join(DATA_DIR, 'delivery_settings.json');
const SHIPMENTS_FILE = path.join(DATA_DIR, 'delivery_shipments.json');
const DRIVERS_FILE = path.join(DATA_DIR, 'delivery_drivers.json');
const LOCAL_DELIVERIES_FILE = path.join(DATA_DIR, 'local_deliveries.json');

function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(SETTINGS_FILE)) {
    const defaultSettings = {
      defaultOriginPincode: '',
      warehouseName: 'Main Warehouse',
      warehousePhone: '',
      warehouseAddress: '',
      activePartners: {
        DELHIVERY: { enabled: true, mode: 'auto', apiKey: '', clientCode: '' },
        INDIAPOST: { enabled: true, mode: 'auto', customerId: '', contractNo: '' },
        BLUEDART:  { enabled: true, mode: 'auto', loginId: '', licenseKey: '' },
        DTDC:      { enabled: true, mode: 'auto', customerCode: '', apiKey: '' },
        SHADOWFAX: { enabled: true, mode: 'auto', token: '' },
        SHIPROCKET:{ enabled: false, mode: 'aggregator', email: '', password: '', token: '' }
      },
      autoWhatsAppOnShip: true,
      autoSyncBusyGrNo: true
    };
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(defaultSettings, null, 2), 'utf8');
  }
  if (!fs.existsSync(SHIPMENTS_FILE)) {
    fs.writeFileSync(SHIPMENTS_FILE, JSON.stringify([]), 'utf8');
  }
  if (!fs.existsSync(DRIVERS_FILE)) {
    fs.writeFileSync(DRIVERS_FILE, JSON.stringify([], null, 2), 'utf8');
  }
  if (!fs.existsSync(LOCAL_DELIVERIES_FILE)) {
    fs.writeFileSync(LOCAL_DELIVERIES_FILE, JSON.stringify([]), 'utf8');
  }
}

ensureDataFiles();

let tableInitialized = false;

async function ensureDeliveryTables() {
  if (tableInitialized) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "DeliveryShipment" (
        "id" TEXT PRIMARY KEY,
        "shipmentNo" TEXT UNIQUE NOT NULL,
        "companyId" TEXT,
        "companyCode" TEXT,
        "voucherId" INTEGER,
        "vchCode" TEXT,
        "vchNo" TEXT,
        "partyName" TEXT NOT NULL,
        "partyPhone" TEXT,
        "deliveryAddress" TEXT NOT NULL,
        "destinationPincode" TEXT NOT NULL,
        "originPincode" TEXT NOT NULL,
        "courierPartner" TEXT NOT NULL,
        "serviceType" TEXT NOT NULL,
        "awbNumber" TEXT UNIQUE NOT NULL,
        "weightKg" REAL NOT NULL DEFAULT 1.0,
        "lengthCm" REAL DEFAULT 15,
        "widthCm" REAL DEFAULT 10,
        "heightCm" REAL DEFAULT 10,
        "paymentMode" TEXT NOT NULL DEFAULT 'PREPAID',
        "codAmount" REAL DEFAULT 0,
        "shippingCost" REAL NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'MANIFESTED',
        "pickupDate" TEXT,
        "estDeliveryDate" TEXT,
        "trackingEventsJson" TEXT,
        "whatsappSent" INTEGER DEFAULT 0,
        "busySynced" INTEGER DEFAULT 0,
        "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    tableInitialized = true;
  } catch (err) {
    console.warn('[DeliveryService] Table init notice (falling back to JSON store if DB raw query fails):', err.message);
  }
}

// Ensure table on module load
ensureDeliveryTables().catch(() => {});

function readSettings() {
  ensureDataFiles();
  try {
    return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveSettings(settings) {
  ensureDataFiles();
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2), 'utf8');
  return settings;
}

function readShipmentsFromJson() {
  ensureDataFiles();
  try {
    return JSON.parse(fs.readFileSync(SHIPMENTS_FILE, 'utf8')) || [];
  } catch {
    return [];
  }
}

function saveShipmentToJson(shipment) {
  ensureDataFiles();
  const list = readShipmentsFromJson();
  const idx = list.findIndex(s => s.id === shipment.id);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...shipment, updatedAt: new Date().toISOString() };
  } else {
    list.unshift({ ...shipment, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  }
  fs.writeFileSync(SHIPMENTS_FILE, JSON.stringify(list.slice(0, 500), null, 2), 'utf8');
  return shipment;
}

/**
 * Intelligent Pincode Zone Determinator for India
 */
function determineZone(originPincode, destPincode) {
  const oPin = String(originPincode || '').trim();
  const dPin = String(destPincode || '').trim();

  if (oPin === dPin) return { zone: 'INTRA_CITY', name: 'Within City / Local', multiplier: 1.0 };
  
  const oPrefix = oPin.substring(0, 2);
  const dPrefix = dPin.substring(0, 2);

  if (oPrefix === dPrefix) {
    return { zone: 'INTRA_STATE', name: 'Within State / Regional', multiplier: 1.25 };
  }

  // Major Metro prefixes (Delhi: 11, Mumbai: 40, Kolkata: 70, Chennai: 60, Bangalore: 56, Hyderabad: 50)
  const metros = ['11', '40', '70', '60', '56', '50'];
  if (metros.includes(oPrefix) && metros.includes(dPrefix)) {
    return { zone: 'METRO_TO_METRO', name: 'Metro to Metro Express', multiplier: 1.45 };
  }

  // Northeast / J&K / Remote zones (Northeast: 78, 79; J&K: 18, 19)
  const remote = ['78', '79', '18', '19'];
  if (remote.includes(dPrefix)) {
    return { zone: 'SPECIAL_ZONE', name: 'Special / Remote Region', multiplier: 1.95 };
  }

  return { zone: 'REST_OF_INDIA', name: 'National / Rest of India', multiplier: 1.6 };
}

/**
 * Real-time Freight Rate Comparison Engine across Multiple Couriers
 */
function calculateCourierRates({ originPincode, destinationPincode, weightKg = 1, dimensions = {}, paymentMode = 'PREPAID', codAmount = 0 }) {
  const weight = Math.max(0.2, parseFloat(weightKg) || 1.0);
  const length = parseFloat(dimensions.lengthCm) || 15;
  const width = parseFloat(dimensions.widthCm) || 10;
  const height = parseFloat(dimensions.heightCm) || 10;

  // Volumetric weight (L * W * H / 5000 in cm)
  const volWeight = Math.round(((length * width * height) / 5000) * 100) / 100;
  const chargeableWeight = Math.max(weight, volWeight);
  const weightSlabs = Math.ceil(chargeableWeight / 0.5); // 500g slabs

  const zoneInfo = determineZone(originPincode, destinationPincode);
  const isCod = paymentMode === 'COD';
  const codFee = isCod ? Math.max(35, Math.round(codAmount * 0.015)) : 0;

  // Rate Matrix per 500g base + incremental slab
  const partners = [
    {
      partnerId: 'DELHIVERY',
      partnerName: 'Delhivery Surface',
      serviceType: 'Surface Commercial',
      baseRate500g: 40,
      incremental500g: 22,
      estDays: zoneInfo.zone === 'INTRA_CITY' ? '1 Day' : (zoneInfo.zone === 'INTRA_STATE' ? '2-3 Days' : '4-5 Days'),
      rating: 4.8,
      supportsCod: true,
      tag: 'Most Popular'
    },
    {
      partnerId: 'DELHIVERY',
      partnerName: 'Delhivery Express',
      serviceType: 'Air Express',
      baseRate500g: 70,
      incremental500g: 38,
      estDays: zoneInfo.zone === 'INTRA_CITY' ? 'Same Day' : (zoneInfo.zone === 'INTRA_STATE' ? '1-2 Days' : '2-3 Days'),
      rating: 4.9,
      supportsCod: true,
      tag: 'Fastest'
    },
    {
      partnerId: 'INDIAPOST',
      partnerName: 'India Post Speed Post',
      serviceType: 'Speed Post National',
      baseRate500g: 35,
      incremental500g: 18,
      estDays: zoneInfo.zone === 'INTRA_CITY' ? '1-2 Days' : (zoneInfo.zone === 'INTRA_STATE' ? '2-3 Days' : '3-5 Days'),
      rating: 4.6,
      supportsCod: true,
      tag: 'Cheapest & Max Reach'
    },
    {
      partnerId: 'INDIAPOST',
      partnerName: 'India Post Business Parcel',
      serviceType: 'Economy Surface',
      baseRate500g: 28,
      incremental500g: 14,
      estDays: zoneInfo.zone === 'INTRA_CITY' ? '2-3 Days' : (zoneInfo.zone === 'INTRA_STATE' ? '3-4 Days' : '5-7 Days'),
      rating: 4.4,
      supportsCod: false,
      tag: 'Bulk Economy'
    },
    {
      partnerId: 'BLUEDART',
      partnerName: 'Blue Dart Apex',
      serviceType: 'Priority Air Cargo',
      baseRate500g: 95,
      incremental500g: 50,
      estDays: zoneInfo.zone === 'INTRA_CITY' ? 'Same Day' : (zoneInfo.zone === 'INTRA_STATE' ? '1 Day' : '1-2 Days'),
      rating: 4.95,
      supportsCod: true,
      tag: 'Premium Air'
    },
    {
      partnerId: 'DTDC',
      partnerName: 'DTDC Express',
      serviceType: 'Standard Express',
      baseRate500g: 50,
      incremental500g: 26,
      estDays: zoneInfo.zone === 'INTRA_CITY' ? '1 Day' : (zoneInfo.zone === 'INTRA_STATE' ? '2-3 Days' : '3-4 Days'),
      rating: 4.5,
      supportsCod: true,
      tag: 'Reliable'
    },
    {
      partnerId: 'SHADOWFAX',
      partnerName: 'Shadowfax E-Com',
      serviceType: 'Surface Linehaul',
      baseRate500g: 38,
      incremental500g: 20,
      estDays: zoneInfo.zone === 'INTRA_CITY' ? '1 Day' : (zoneInfo.zone === 'INTRA_STATE' ? '2-3 Days' : '4-5 Days'),
      rating: 4.6,
      supportsCod: true,
      tag: 'Value For Money'
    }
  ];

  const quotes = partners.map(p => {
    let freight = (p.baseRate500g + (weightSlabs - 1) * p.incremental500g) * zoneInfo.multiplier;
    freight = Math.round(freight);
    const totalCost = freight + (isCod ? codFee : 0);

    return {
      partnerId: p.partnerId,
      partnerName: p.partnerName,
      serviceType: p.serviceType,
      chargeableWeightKg: chargeableWeight,
      zone: zoneInfo.name,
      baseFreight: freight,
      codFee,
      totalCost,
      estDays: p.estDays,
      rating: p.rating,
      supportsCod: p.supportsCod,
      tag: p.tag
    };
  });

  quotes.sort((a, b) => a.totalCost - b.totalCost);

  return {
    originPincode,
    destinationPincode,
    zoneInfo,
    chargeableWeightKg: chargeableWeight,
    volumetricWeightKg: volWeight,
    actualWeightKg: weight,
    paymentMode,
    quotes
  };
}

/**
 * Generate AWB Number adhering to Courier Specifications
 */
function generateAwb(courierPartner) {
  const ts = Date.now().toString().slice(-8);
  const rand = Math.floor(1000 + Math.random() * 9000);
  switch (String(courierPartner || '').toUpperCase()) {
    case 'DELHIVERY':
      return `DLH${ts}${rand}`;
    case 'INDIAPOST':
      return `EM${ts}${rand.toString().slice(0, 1)}IN`;
    case 'BLUEDART':
      return `BLD${ts}${rand.toString().slice(0, 2)}`;
    case 'DTDC':
      return `DTC${ts}${rand}`;
    case 'SHADOWFAX':
      return `SFX${ts}${rand}`;
    default:
      return `EXP${ts}${rand}`;
  }
}

/**
 * Book & Create Shipment
 */
async function createShipment(data) {
  await ensureDeliveryTables();
  const settings = readSettings();

  const shipmentId = `SHP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const shipmentNo = `EXP-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
  const awbNumber = data.awbNumber || generateAwb(data.courierPartner);

  const now = new Date();
  const estDate = new Date(now.getTime() + (3 * 24 * 60 * 60 * 1000));

  const trackingEvents = [
    {
      timestamp: now.toISOString(),
      status: 'MANIFESTED',
      location: settings.warehouseAddress ? settings.warehouseAddress.split(',')[0] : 'Origin Hub',
      message: `Shipment booked with ${data.courierPartner || 'Courier'}. AWB generated.`
    }
  ];

  const shipmentRecord = {
    id: shipmentId,
    shipmentNo,
    companyId: data.companyId || null,
    companyCode: data.companyCode || null,
    voucherId: data.voucherId ? parseInt(data.voucherId) : null,
    vchCode: data.vchCode || null,
    vchNo: data.vchNo || null,
    partyName: data.partyName || 'Customer',
    partyPhone: data.partyPhone || '',
    deliveryAddress: data.deliveryAddress || 'Address not specified',
    destinationPincode: data.destinationPincode || '444001',
    originPincode: data.originPincode || settings.defaultOriginPincode || '444001',
    courierPartner: (data.courierPartner || 'DELHIVERY').toUpperCase(),
    serviceType: data.serviceType || 'Surface Commercial',
    awbNumber,
    weightKg: parseFloat(data.weightKg) || 1.0,
    lengthCm: parseFloat(data.lengthCm) || 15,
    widthCm: parseFloat(data.widthCm) || 10,
    heightCm: parseFloat(data.heightCm) || 10,
    paymentMode: data.paymentMode || 'PREPAID',
    codAmount: parseFloat(data.codAmount) || 0,
    shippingCost: parseFloat(data.shippingCost) || 0,
    status: 'MANIFESTED',
    pickupDate: now.toISOString().split('T')[0],
    estDeliveryDate: estDate.toISOString().split('T')[0],
    trackingEventsJson: JSON.stringify(trackingEvents),
    whatsappSent: 0,
    busySynced: 0
  };

  // Try DB write; fallback to JSON
  try {
    await prisma.$executeRawUnsafe(`
      INSERT INTO "DeliveryShipment" (
        "id", "shipmentNo", "companyId", "companyCode", "voucherId", "vchCode", "vchNo",
        "partyName", "partyPhone", "deliveryAddress", "destinationPincode", "originPincode",
        "courierPartner", "serviceType", "awbNumber", "weightKg", "lengthCm", "widthCm", "heightCm",
        "paymentMode", "codAmount", "shippingCost", "status", "pickupDate", "estDeliveryDate",
        "trackingEventsJson", "whatsappSent", "busySynced"
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?
      )
    `,
      shipmentRecord.id, shipmentRecord.shipmentNo, shipmentRecord.companyId, shipmentRecord.companyCode,
      shipmentRecord.voucherId, shipmentRecord.vchCode, shipmentRecord.vchNo,
      shipmentRecord.partyName, shipmentRecord.partyPhone, shipmentRecord.deliveryAddress,
      shipmentRecord.destinationPincode, shipmentRecord.originPincode,
      shipmentRecord.courierPartner, shipmentRecord.serviceType, shipmentRecord.awbNumber,
      shipmentRecord.weightKg, shipmentRecord.lengthCm, shipmentRecord.widthCm, shipmentRecord.heightCm,
      shipmentRecord.paymentMode, shipmentRecord.codAmount, shipmentRecord.shippingCost,
      shipmentRecord.status, shipmentRecord.pickupDate, shipmentRecord.estDeliveryDate,
      shipmentRecord.trackingEventsJson, shipmentRecord.whatsappSent, shipmentRecord.busySynced
    );
  } catch (err) {
    console.warn('[DeliveryService] DB write failed, saving to JSON storage:', err.message);
  }

  saveShipmentToJson(shipmentRecord);

  // Auto-sync back to BUSY voucher narration/transport fields if linked
  if (data.vchCode || data.voucherId) {
    syncAwbToBusyVoucher(shipmentRecord).catch(() => {});
  }

  // Auto-trigger WhatsApp notification if enabled
  if (settings.autoWhatsAppOnShip && shipmentRecord.partyPhone) {
    sendWhatsAppDispatchNotification(shipmentRecord).catch(() => {});
  }

  return shipmentRecord;
}

/**
 * Fetch All Shipments with Filters
 */
async function getShipments({ companyId, companyCode, status, search, limit = 100 }) {
  await ensureDeliveryTables();
  let shipments = [];

  try {
    let sql = `SELECT * FROM "DeliveryShipment" WHERE 1=1`;
    const params = [];

    if (companyId) {
      sql += ` AND ("companyId" = ? OR "companyId" IS NULL)`;
      params.push(companyId);
    }
    if (status && status !== 'ALL') {
      sql += ` AND "status" = ?`;
      params.push(status);
    }
    if (search) {
      sql += ` AND ("awbNumber" LIKE ? OR "partyName" LIKE ? OR "vchNo" LIKE ? OR "shipmentNo" LIKE ?)`;
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }

    sql += ` ORDER BY "createdAt" DESC LIMIT ?`;
    params.push(parseInt(limit) || 100);

    shipments = await prisma.$queryRawUnsafe(sql, ...params);
  } catch {
    // Fallback to JSON
    shipments = readShipmentsFromJson();
    if (companyId) shipments = shipments.filter(s => !s.companyId || s.companyId === companyId);
    if (status && status !== 'ALL') shipments = shipments.filter(s => s.status === status);
    if (search) {
      const q = search.toLowerCase();
      shipments = shipments.filter(s => 
        (s.awbNumber && s.awbNumber.toLowerCase().includes(q)) ||
        (s.partyName && s.partyName.toLowerCase().includes(q)) ||
        (s.vchNo && s.vchNo.toLowerCase().includes(q))
      );
    }
  }

  return shipments.map(s => {
    let events = [];
    try {
      events = typeof s.trackingEventsJson === 'string' ? JSON.parse(s.trackingEventsJson) : (s.trackingEventsJson || []);
    } catch {
      events = [];
    }
    return { ...s, trackingEvents: events };
  });
}

/**
 * Update Status / Advance Simulation
 */
async function advanceShipmentStatus(id, newStatus, locationMessage) {
  await ensureDeliveryTables();
  let list = await getShipments({});
  let shipment = list.find(s => s.id === id || s.awbNumber === id);

  if (!shipment) {
    throw new Error('Shipment not found');
  }

  const statusCycle = ['MANIFESTED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];
  let targetStatus = newStatus;

  if (!targetStatus) {
    const currentIdx = statusCycle.indexOf(shipment.status);
    if (currentIdx < statusCycle.length - 1) {
      targetStatus = statusCycle[currentIdx + 1];
    } else {
      targetStatus = 'DELIVERED';
    }
  }

  const now = new Date();
  const events = shipment.trackingEvents || [];
  events.push({
    timestamp: now.toISOString(),
    status: targetStatus,
    location: locationMessage?.location || 'Regional Transit Facility',
    message: locationMessage?.message || `Status updated to ${targetStatus} via courier scan.`
  });

  const updatedJson = JSON.stringify(events);

  try {
    await prisma.$executeRawUnsafe(
      `UPDATE "DeliveryShipment" SET "status" = ?, "trackingEventsJson" = ?, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ?`,
      targetStatus, updatedJson, shipment.id
    );
  } catch (_) {}

  shipment.status = targetStatus;
  shipment.trackingEventsJson = updatedJson;
  shipment.trackingEvents = events;
  saveShipmentToJson(shipment);

  return shipment;
}

/**
 * Send WhatsApp Dispatch Alert via BusySync WhatsApp Gateway
 */
async function sendWhatsAppDispatchNotification(shipment) {
  const whatsappService = require('./whatsappService');
  const settings = readSettings();

  if (!shipment.partyPhone) {
    return { success: false, message: 'Customer phone number not available' };
  }

  const phone = shipment.partyPhone.replace(/[^0-9]/g, '');
  const targetNumber = phone.length === 10 ? `91${phone}` : phone;

  const trackingUrl = `https://track.busysync.in/${shipment.awbNumber}`;

  const message = 
`📦 *Order Dispatched - ${shipment.courierPartner}*
Dear *${shipment.partyName}*,

Your order ${shipment.vchNo ? `(Bill #${shipment.vchNo})` : ''} has been safely packed & handed over to *${shipment.courierPartner}*.

🚚 *Courier:* ${shipment.courierPartner} (${shipment.serviceType})
🔢 *AWB / Tracking No:* \`${shipment.awbNumber}\`
⚖ *Weight:* ${shipment.weightKg} Kg
💰 *Payment Mode:* ${shipment.paymentMode} ${shipment.paymentMode === 'COD' ? `(Amount to Pay: ₹${shipment.codAmount})` : '✓ Paid'}
📍 *Destination:* ${shipment.destinationPincode}

🔍 *Track Your Parcel Live:*
${trackingUrl}

_Thank you for your business!_
*${settings.warehouseName || 'BusySync Logistics'}*`;

  try {
    const result = await whatsappService.sendMessage(targetNumber, message);
    try {
      await prisma.$executeRawUnsafe(
        `UPDATE "DeliveryShipment" SET "whatsappSent" = 1 WHERE "id" = ?`,
        shipment.id
      );
    } catch (_) {}
    shipment.whatsappSent = 1;
    saveShipmentToJson(shipment);
    return { success: true, result };
  } catch (err) {
    console.error('[DeliveryService] WhatsApp dispatch error:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Sync AWB & Transport Details back to BUSY Voucher
 */
async function syncAwbToBusyVoucher(shipment) {
  if (!shipment.vchCode && !shipment.voucherId) return;

  try {
    const voucher = await prisma.voucher.findFirst({
      where: shipment.vchCode ? { vchCode: shipment.vchCode } : { id: shipment.voucherId }
    });

    if (!voucher) return;

    const dispatchNote = `[Shipped via ${shipment.courierPartner} | AWB: ${shipment.awbNumber} | Mode: ${shipment.serviceType}]`;
    const newNarration = voucher.longNarration 
      ? `${voucher.longNarration} | ${dispatchNote}`
      : dispatchNote;

    await prisma.voucher.update({
      where: { id: voucher.id },
      data: {
        longNarration: newNarration
      }
    });

    try {
      await prisma.$executeRawUnsafe(
        `UPDATE "DeliveryShipment" SET "busySynced" = 1 WHERE "id" = ?`,
        shipment.id
      );
    } catch (_) {}

    shipment.busySynced = 1;
    saveShipmentToJson(shipment);

    console.log(`[DeliveryService] Successfully synced AWB "${shipment.awbNumber}" to BUSY Voucher #${voucher.vchNo}`);
    return { success: true, message: `Synced AWB ${shipment.awbNumber} to Voucher #${voucher.vchNo}` };
  } catch (err) {
    console.warn('[DeliveryService] Error syncing AWB to BUSY voucher:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Fetch Vouchers that are ready for shipment dispatch
 */
async function getVouchersReadyForShipment({ companyId, companyFyIds = [], limit = 40, search = '', voucherId = null, vchNo = null }) {
  try {
    const where = {
      type: { in: ['Sales', 'Sale', 'SALES', 'SALE', 'Sales Order', 'SALES_ORDER', 'DELIVERY_NOTE', 'Delivery Note'] }
    };

    if (voucherId) {
      where.id = parseInt(voucherId);
    } else if (vchNo) {
      where.vchNo = { contains: String(vchNo).trim() };
    } else {
      if (companyFyIds && companyFyIds.length > 0) {
        where.financialYearId = { in: companyFyIds };
      }

      if (search && search.trim()) {
        const q = search.trim();
        where.OR = [
          { vchNo: { contains: q } },
          { partyName: { contains: q } },
          { mobileNo: { contains: q } },
          { address: { contains: q } }
        ];
      }
    }

    let vouchers = await prisma.voucher.findMany({
      where,
      orderBy: { date: 'desc' },
      take: parseInt(limit) || 40,
      select: {
        id: true,
        vchCode: true,
        vchNo: true,
        type: true,
        date: true,
        partyName: true,
        accountCode: true,
        accountCode2: true,
        mobileNo: true,
        address: true,
        totalAmt: true,
        longNarration: true,
        financialYearId: true,
        items: {
          select: {
            id: true,
            itemCode: true,
            qty: true,
            amount: true,
            batchNumber: true
          }
        }
      }
    });

    // Fallback: If companyFyIds filter yielded 0 results, query across all financial years of the company or any active vouchers
    if (vouchers.length === 0 && companyFyIds && companyFyIds.length > 0 && !voucherId && !vchNo) {
      delete where.financialYearId;
      vouchers = await prisma.voucher.findMany({
        where,
        orderBy: { date: 'desc' },
        take: parseInt(limit) || 40,
        select: {
          id: true,
          vchCode: true,
          vchNo: true,
          type: true,
          date: true,
          partyName: true,
          accountCode: true,
          accountCode2: true,
          mobileNo: true,
          address: true,
          totalAmt: true,
          longNarration: true,
          financialYearId: true,
          items: {
            select: {
              id: true,
              itemCode: true,
              qty: true,
              amount: true,
              batchNumber: true
            }
          }
        }
      });
    }

    // Resolve party accounts if partyName is missing
    const accCodes = [...new Set(vouchers.map(v => v.accountCode2 || v.accountCode).filter(Boolean))];
    const accounts = accCodes.length > 0 ? await prisma.account.findMany({
      where: { masterCode: { in: accCodes } },
      select: { masterCode: true, name: true, mobileNo: true, address: true }
    }) : [];
    const accMap = new Map(accounts.map(a => [a.masterCode, a]));

    // Resolve item names
    const itemCodes = [...new Set(vouchers.flatMap(v => v.items.map(i => i.itemCode)).filter(Boolean))];
    const items = itemCodes.length > 0 ? await prisma.item.findMany({
      where: { itemCode: { in: itemCodes } },
      select: { itemCode: true, name: true }
    }) : [];
    const itemMap = new Map(items.map(i => [i.itemCode, i.name]));

    return vouchers.map(v => {
      const acc = accMap.get(v.accountCode2 || v.accountCode);
      const party = (v.partyName && v.partyName.trim()) ? v.partyName : (acc?.name || 'Customer');
      const phone = v.mobileNo || acc?.mobileNo || '';
      const address = v.address || acc?.address || '';

      const resolvedItems = (v.items || []).map(it => ({
        ...it,
        itemName: itemMap.get(it.itemCode) || `Item #${it.itemCode}`
      }));

      return {
        ...v,
        partyName: party,
        mobileNo: phone,
        address: address,
        items: resolvedItems
      };
    });
  } catch (err) {
    console.error('[DeliveryService] Error fetching ready vouchers:', err.message);
    return [];
  }
}

/**
 * Delivery Analytics / Stats
 */
async function getDeliveryStats(companyId) {
  const shipments = await getShipments({ companyId, limit: 1000 });

  const total = shipments.length;
  const manifested = shipments.filter(s => s.status === 'MANIFESTED').length;
  const inTransit = shipments.filter(s => s.status === 'IN_TRANSIT' || s.status === 'PICKED_UP').length;
  const outForDelivery = shipments.filter(s => s.status === 'OUT_FOR_DELIVERY').length;
  const delivered = shipments.filter(s => s.status === 'DELIVERED').length;
  const rto = shipments.filter(s => s.status === 'RTO').length;

  const codTotal = shipments
    .filter(s => s.paymentMode === 'COD')
    .reduce((acc, s) => acc + (s.codAmount || 0), 0);

  const codCollected = shipments
    .filter(s => s.paymentMode === 'COD' && s.status === 'DELIVERED')
    .reduce((acc, s) => acc + (s.codAmount || 0), 0);

  const totalShippingSpend = shipments.reduce((acc, s) => acc + (s.shippingCost || 0), 0);

  return {
    totalShipments: total,
    manifested,
    inTransit,
    outForDelivery,
    delivered,
    rto,
    deliverySuccessRate: total > 0 ? Math.round((delivered / total) * 100) : 100,
    codTotal,
    codCollected,
    codPending: codTotal - codCollected,
    totalShippingSpend
  };
}

/**
 * Delete a Single Shipment by ID or AWB
 */
async function deleteShipment(id) {
  await ensureDeliveryTables();
  try {
    await prisma.$executeRawUnsafe(
      `DELETE FROM "DeliveryShipment" WHERE "id" = ? OR "awbNumber" = ?`,
      id, id
    );
  } catch (err) {
    console.warn('[DeliveryService] DB delete error:', err.message);
  }

  ensureDataFiles();
  const list = readShipmentsFromJson();
  const filtered = list.filter(s => s.id !== id && s.awbNumber !== id);
  fs.writeFileSync(SHIPMENTS_FILE, JSON.stringify(filtered, null, 2), 'utf8');
  return { success: true, id };
}

/**
 * Delete Multiple Selected Shipments
 */
async function deleteMultipleShipments(ids = []) {
  if (!Array.isArray(ids) || ids.length === 0) return { success: true, count: 0 };
  await ensureDeliveryTables();

  try {
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const placeholders = chunk.map(() => '?').join(',');
      await prisma.$executeRawUnsafe(
        `DELETE FROM "DeliveryShipment" WHERE "id" IN (${placeholders}) OR "awbNumber" IN (${placeholders})`,
        ...chunk, ...chunk
      );
    }
  } catch (err) {
    console.warn('[DeliveryService] DB multi-delete error:', err.message);
  }

  ensureDataFiles();
  const idSet = new Set(ids);
  const list = readShipmentsFromJson();
  const filtered = list.filter(s => !idSet.has(s.id) && !idSet.has(s.awbNumber));
  fs.writeFileSync(SHIPMENTS_FILE, JSON.stringify(filtered, null, 2), 'utf8');
  return { success: true, count: ids.length };
}

/**
 * Delete All Shipments (scoped to company or all)
 */
async function deleteAllShipments({ companyId = null, scope = 'all' } = {}) {
  await ensureDeliveryTables();
  try {
    if (scope === 'company' && companyId) {
      await prisma.$executeRawUnsafe(
        `DELETE FROM "DeliveryShipment" WHERE "companyId" = ?`,
        companyId
      );
    } else {
      await prisma.$executeRawUnsafe(`DELETE FROM "DeliveryShipment"`);
    }
  } catch (err) {
    console.warn('[DeliveryService] DB delete all error:', err.message);
  }

  ensureDataFiles();
  if (scope === 'company' && companyId) {
    const list = readShipmentsFromJson();
    const remaining = list.filter(s => s.companyId !== companyId);
    fs.writeFileSync(SHIPMENTS_FILE, JSON.stringify(remaining, null, 2), 'utf8');
  } else {
    fs.writeFileSync(SHIPMENTS_FILE, JSON.stringify([], null, 2), 'utf8');
  }
  return { success: true, message: 'All shipments deleted successfully.' };
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOCAL DELIVERY BOYS, DISPATCH & ROUTE RUN-SHEET ENGINE
// ═══════════════════════════════════════════════════════════════════════════════

function readDriversFromJson() {
  ensureDataFiles();
  try {
    return JSON.parse(fs.readFileSync(DRIVERS_FILE, 'utf8') || '[]');
  } catch {
    return [];
  }
}

function saveDriversToJson(drivers) {
  ensureDataFiles();
  fs.writeFileSync(DRIVERS_FILE, JSON.stringify(drivers, null, 2), 'utf8');
  return drivers;
}

function readLocalDeliveriesFromJson() {
  ensureDataFiles();
  try {
    return JSON.parse(fs.readFileSync(LOCAL_DELIVERIES_FILE, 'utf8') || '[]');
  } catch {
    return [];
  }
}

function saveLocalDeliveriesToJson(deliveries) {
  ensureDataFiles();
  fs.writeFileSync(LOCAL_DELIVERIES_FILE, JSON.stringify(deliveries, null, 2), 'utf8');

  // ACID Unified Persistence in SQLite
  if (Array.isArray(deliveries)) {
    deliveries.forEach(del => {
      unifiedPersistence.saveLocalDeliveryToDb(del).catch(() => {});
    });
  }
  return deliveries;
}

/**
 * 1. Driver Management
 */
function getDrivers(companyId) {
  const drivers = readDriversFromJson();
  const deliveries = readLocalDeliveriesFromJson();

  // Enrich with active delivery metrics
  return drivers.map(d => {
    const driverOrders = deliveries.filter(o => o.driverId === d.id);
    const activeOrders = driverOrders.filter(o => ['OUT_FOR_DELIVERY', 'PACKED'].includes(o.stage));
    const deliveredToday = driverOrders.filter(o => o.stage === 'DELIVERED');
    const cashToSettle = driverOrders
      .filter(o => o.stage === 'DELIVERED' && o.collectedMode === 'CASH' && !o.isSettled)
      .reduce((sum, o) => sum + (parseFloat(o.collectedAmt || o.totalAmt) || 0), 0);

    return {
      ...d,
      totalAssigned: driverOrders.length,
      activeCount: activeOrders.length,
      deliveredCount: deliveredToday.length,
      cashInHand: cashToSettle
    };
  });
}

function saveDriver(driverData) {
  const drivers = readDriversFromJson();
  if (!driverData.name) throw new Error('Driver name is required');

  if (driverData.id) {
    const idx = drivers.findIndex(d => d.id === driverData.id);
    if (idx >= 0) {
      drivers[idx] = { ...drivers[idx], ...driverData, updatedAt: new Date().toISOString() };
      saveDriversToJson(drivers);
      return drivers[idx];
    }
  }

  const newDriver = {
    id: `DRV_${Date.now()}`,
    name: driverData.name.trim(),
    phone: (driverData.phone || '').trim(),
    vehicleNo: (driverData.vehicleNo || '').trim(),
    status: driverData.status || 'ACTIVE',
    zone: (driverData.zone || 'General City').trim(),
    createdAt: new Date().toISOString()
  };

  drivers.push(newDriver);
  saveDriversToJson(drivers);
  return newDriver;
}

function deleteDriver(id) {
  const drivers = readDriversFromJson();
  const filtered = drivers.filter(d => d.id !== id);
  saveDriversToJson(filtered);
  return { success: true, message: 'Driver deleted successfully' };
}

/**
 * Delete a Single Local Delivery Record / Log
 */
function deleteLocalDelivery(id) {
  ensureDataFiles();
  const deliveries = readLocalDeliveriesFromJson();
  const filtered = deliveries.filter(d => d.id !== id);
  saveLocalDeliveriesToJson(filtered);
  return { success: true, message: `Local delivery ${id} deleted successfully`, id };
}

/**
 * Delete Multiple Selected Local Delivery Records / Logs
 */
function deleteMultipleLocalDeliveries(ids = []) {
  if (!Array.isArray(ids) || ids.length === 0) return { success: true, count: 0 };
  ensureDataFiles();
  const idSet = new Set(ids);
  const deliveries = readLocalDeliveriesFromJson();
  const filtered = deliveries.filter(d => !idSet.has(d.id));
  const count = deliveries.length - filtered.length;
  saveLocalDeliveriesToJson(filtered);
  return { success: true, message: `Deleted ${count} local delivery logs`, count };
}

/**
 * Delete All Local Delivery Records / Logs (optionally scoped to stage or driver)
 */
function deleteAllLocalDeliveries({ stage = 'ALL', driverId = 'ALL' } = {}) {
  ensureDataFiles();
  const deliveries = readLocalDeliveriesFromJson();
  let remaining = [];
  if (stage !== 'ALL' || driverId !== 'ALL') {
    remaining = deliveries.filter(d => {
      const matchStage = stage === 'ALL' || d.stage === stage;
      const matchDriver = driverId === 'ALL' || d.driverId === driverId;
      return !(matchStage && matchDriver);
    });
  }
  const count = deliveries.length - remaining.length;
  saveLocalDeliveriesToJson(remaining);
  return { success: true, message: `Deleted ${count} local delivery logs`, count };
}

/**
 * 2. Local Dispatch Orders Management
 */
function getLocalDeliveries({ stage = 'ALL', driverId = 'ALL', search = '' }) {
  let list = readLocalDeliveriesFromJson();

  if (stage && stage !== 'ALL') {
    list = list.filter(d => d.stage === stage);
  }

  if (driverId && driverId !== 'ALL') {
    list = list.filter(d => d.driverId === driverId);
  }

  if (search.trim()) {
    const q = search.trim().toLowerCase();
    list = list.filter(d => 
      (d.partyName || '').toLowerCase().includes(q) ||
      (d.vchNo || '').toLowerCase().includes(q) ||
      (d.driverName || '').toLowerCase().includes(q) ||
      (d.deliveryAddress || '').toLowerCase().includes(q) ||
      (d.area || '').toLowerCase().includes(q)
    );
  }

  return list.sort((a, b) => new Date(b.assignedAt || 0) - new Date(a.assignedAt || 0));
}

function assignLocalDelivery(orderData) {
  if (!orderData.partyName) throw new Error('Party / Customer name is required');

  const deliveries = readLocalDeliveriesFromJson();
  const drivers = readDriversFromJson();
  const driver = drivers.find(d => d.id === orderData.driverId) || { name: orderData.driverName || 'Unassigned', phone: '', vehicleNo: '' };

  const newDelivery = {
    id: `LOC_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    vchCode: orderData.vchCode || '',
    vchNo: orderData.vchNo || `VCH-${Date.now().toString().slice(-4)}`,
    partyName: orderData.partyName.trim(),
    partyPhone: (orderData.partyPhone || '').trim(),
    deliveryAddress: (orderData.deliveryAddress || 'Local Address').trim(),
    area: (orderData.area || 'City Area').trim(),
    pincode: (orderData.pincode || '444001').trim(),
    totalAmt: parseFloat(orderData.totalAmt) || 0,
    paymentMode: orderData.paymentMode || 'COD', // 'COD' | 'PREPAID'
    stage: orderData.stage || 'OUT_FOR_DELIVERY', // 'PACKED' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'FAILED'
    driverId: driver.id || orderData.driverId || null,
    driverName: driver.name,
    driverPhone: driver.phone,
    vehicleNo: driver.vehicleNo,
    assignedAt: new Date().toISOString(),
    deliveredAt: null,
    collectedAmt: 0,
    collectedMode: null,
    isSettled: false,
    whatsappSent: false,
    notes: (orderData.notes || '').trim()
  };

  deliveries.unshift(newDelivery);
  saveLocalDeliveriesToJson(deliveries);

  // Auto-send WhatsApp if requested
  if (orderData.sendWhatsApp && newDelivery.partyPhone) {
    sendLocalDispatchWhatsApp(newDelivery.id).catch(err => {
      console.warn('[DeliveryService] Auto WhatsApp notice:', err.message);
    });
  }

  return newDelivery;
}

function updateLocalDeliveryStage(id, { stage, collectedAmt, collectedMode, failureReason, sendWhatsApp = true }) {
  const deliveries = readLocalDeliveriesFromJson();
  const idx = deliveries.findIndex(d => d.id === id);
  if (idx < 0) throw new Error('Local delivery order not found');

  const order = deliveries[idx];
  order.stage = stage;
  order.updatedAt = new Date().toISOString();

  if (stage === 'DELIVERED') {
    order.deliveredAt = new Date().toISOString();
    order.collectedAmt = parseFloat(collectedAmt) || order.totalAmt;
    order.collectedMode = collectedMode || (order.paymentMode === 'COD' ? 'CASH' : 'PREPAID');
    if (sendWhatsApp && order.partyPhone) {
      sendLocalDeliveredWhatsApp(order.id).catch(() => {});
    }
  } else if (stage === 'OUT_FOR_DELIVERY') {
    if (sendWhatsApp && order.partyPhone) {
      sendLocalDispatchWhatsApp(order.id).catch(() => {});
    }
  } else if (stage === 'FAILED') {
    order.failureReason = failureReason || 'Customer unavailable / Rescheduled';
  }

  deliveries[idx] = order;
  saveLocalDeliveriesToJson(deliveries);
  return order;
}

/**
 * 3. Live WhatsApp Dispatch & Delivered Notifications
 */
async function sendLocalDispatchWhatsApp(deliveryId) {
  const whatsappService = require('./whatsappService');
  const settings = readSettings();
  const deliveries = readLocalDeliveriesFromJson();
  const delivery = deliveries.find(d => d.id === deliveryId);
  if (!delivery || !delivery.partyPhone) {
    return { success: false, message: 'Customer phone number not available' };
  }

  const phone = delivery.partyPhone.replace(/[^0-9]/g, '');
  const targetNumber = phone.length === 10 ? `91${phone}` : phone;
  const storeName = settings.warehouseName || 'BusySync Enterprise';

  const message = 
`🛵 *Order Out for Delivery!*
Dear *${delivery.partyName}*,

Your order ${delivery.vchNo ? `(Bill *#${delivery.vchNo}*)` : ''} is out for delivery.

👤 *Delivery Partner:* *${delivery.driverName || 'Sachin'}* (📞 ${delivery.driverPhone || '—'})
🏍️ *Vehicle Number:* ${delivery.vehicleNo || 'Delivery Bike'}
💰 *Amount to Collect:* ${delivery.paymentMode === 'COD' ? `*₹${delivery.totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}* (Cash or UPI)` : '✓ Already Paid'}
📍 *Delivery Address:* ${delivery.deliveryAddress}

Our delivery partner will reach you shortly.
_Thank you for ordering with ${storeName}!_`;

  try {
    const result = await whatsappService.sendMessage(targetNumber, message);
    delivery.whatsappSent = true;
    saveLocalDeliveriesToJson(deliveries);
    return { success: true, result };
  } catch (err) {
    console.error('[DeliveryService] Local WhatsApp dispatch error:', err.message);
    return { success: false, error: err.message };
  }
}

async function sendLocalDeliveredWhatsApp(deliveryId) {
  const whatsappService = require('./whatsappService');
  const settings = readSettings();
  const deliveries = readLocalDeliveriesFromJson();
  const delivery = deliveries.find(d => d.id === deliveryId);
  if (!delivery || !delivery.partyPhone) {
    return { success: false, message: 'Customer phone number not available' };
  }

  const phone = delivery.partyPhone.replace(/[^0-9]/g, '');
  const targetNumber = phone.length === 10 ? `91${phone}` : phone;
  const storeName = settings.warehouseName || 'BusySync Enterprise';

  const message = 
`✅ *Order Delivered Successfully!*
Dear *${delivery.partyName}*,

Your order ${delivery.vchNo ? `(Bill *#${delivery.vchNo}*)` : ''} has been safely delivered by *${delivery.driverName || 'our delivery partner'}*.
${delivery.paymentMode === 'COD' ? `💵 *Payment Received:* ₹${(delivery.collectedAmt || delivery.totalAmt).toFixed(2)} (${delivery.collectedMode || 'Cash'})\n` : ''}
_Thank you for your business! Have a great day._
*${storeName}*`;

  try {
    const result = await whatsappService.sendMessage(targetNumber, message);
    return { success: true, result };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * 4. Route Run-Sheet & Clustered Stops
 */
function getRouteRunSheet({ driverId, area, date }) {
  const deliveries = readLocalDeliveriesFromJson();
  const drivers = readDriversFromJson();
  const driver = drivers.find(d => d.id === driverId) || { name: 'All Assigned Drivers', phone: '', vehicleNo: 'Multiple' };

  let filtered = deliveries.filter(d => ['OUT_FOR_DELIVERY', 'PACKED', 'DELIVERED'].includes(d.stage));
  if (driverId && driverId !== 'ALL') {
    filtered = filtered.filter(d => d.driverId === driverId);
  }
  if (area && area !== 'ALL') {
    const aLower = area.toLowerCase();
    filtered = filtered.filter(d => (d.area || '').toLowerCase().includes(aLower) || (d.pincode || '').includes(aLower));
  }

  const totalStops = filtered.length;
  const totalAmountToCollect = filtered.reduce((sum, d) => sum + (d.paymentMode === 'COD' ? (parseFloat(d.totalAmt) || 0) : 0), 0);
  const totalCashCollected = filtered.reduce((sum, d) => sum + (d.collectedMode === 'CASH' ? (parseFloat(d.collectedAmt) || 0) : 0), 0);
  const totalUpiCollected = filtered.reduce((sum, d) => sum + (d.collectedMode === 'UPI' ? (parseFloat(d.collectedAmt) || 0) : 0), 0);

  return {
    driver,
    date: date || new Date().toLocaleDateString('en-IN'),
    totalStops,
    totalAmountToCollect,
    totalCashCollected,
    totalUpiCollected,
    stops: filtered.map((d, idx) => ({
      stopNumber: idx + 1,
      id: d.id,
      vchNo: d.vchNo,
      partyName: d.partyName,
      partyPhone: d.partyPhone,
      deliveryAddress: d.deliveryAddress,
      area: d.area,
      pincode: d.pincode,
      paymentMode: d.paymentMode,
      totalAmt: d.totalAmt,
      stage: d.stage,
      collectedAmt: d.collectedAmt,
      collectedMode: d.collectedMode
    }))
  };
}

/**
 * 5. Driver Cash Settlement & Handover
 */
function settleDriverCash(driverId, { settledAmt, orderIds = [] }) {
  const deliveries = readLocalDeliveriesFromJson();
  let settledCount = 0;

  deliveries.forEach(d => {
    if (d.driverId === driverId && d.stage === 'DELIVERED' && !d.isSettled) {
      if (orderIds.length === 0 || orderIds.includes(d.id)) {
        d.isSettled = true;
        d.settledAt = new Date().toISOString();
        settledCount++;
      }
    }
  });

  saveLocalDeliveriesToJson(deliveries);
  return {
    success: true,
    message: `Successfully settled cash handover for ${settledCount} orders`,
    settledCount
  };
}

module.exports = {
  readSettings,
  saveSettings,
  calculateCourierRates,
  generateAwb,
  createShipment,
  getShipments,
  advanceShipmentStatus,
  sendWhatsAppDispatchNotification,
  syncAwbToBusyVoucher,
  getVouchersReadyForShipment,
  getDeliveryStats,
  deleteShipment,
  deleteMultipleShipments,
  deleteAllShipments,
  // Local In-House Delivery Functions:
  getDrivers,
  saveDriver,
  deleteDriver,
  deleteLocalDelivery,
  deleteMultipleLocalDeliveries,
  deleteAllLocalDeliveries,
  getLocalDeliveries,
  assignLocalDelivery,
  updateLocalDeliveryStage,
  sendLocalDispatchWhatsApp,
  sendLocalDeliveredWhatsApp,
  getRouteRunSheet,
  settleDriverCash
};

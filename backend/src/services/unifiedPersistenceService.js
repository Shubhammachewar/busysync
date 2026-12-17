'use strict';

const path = require('path');
const fs = require('fs');
const { getSharedPrisma } = require('../utils/prismaClient');
const prisma = getSharedPrisma();
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

const DATA_DIR = path.join(__dirname, '../../data');
const STORE_SETTINGS_FILE = path.join(DATA_DIR, 'store_settings.json');
const STORE_ORDERS_FILE = path.join(DATA_DIR, 'store_orders.json');
const CONFIRMATIONS_FILE = path.join(DATA_DIR, 'balance_confirmations.json');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'payment_submissions.json');
const LOCAL_DELIVERIES_FILE = path.join(DATA_DIR, 'local_deliveries.json');

let dataDirEnsured = false;
const jsonMirrorCache = new Map();
const pendingMirrorTimers = new Map();
const pendingMirrorChains = new Map();

function ensureDataDir() {
  if (dataDirEnsured) return;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    dataDirEnsured = true;
  } catch {}
}

function readJsonFile(filePath, defaultValue = []) {
  if (jsonMirrorCache.has(filePath)) {
    return jsonMirrorCache.get(filePath);
  }
  try {
    ensureDataDir();
    if (!fs.existsSync(filePath)) {
      jsonMirrorCache.set(filePath, defaultValue);
      return defaultValue;
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    jsonMirrorCache.set(filePath, parsed);
    return parsed;
  } catch {
    return defaultValue;
  }
}

function writeJsonFile(filePath, data) {
  jsonMirrorCache.set(filePath, data);
  scheduleJsonMirrorWrite(filePath, data);
}

function scheduleJsonMirrorWrite(filePath, data) {
  jsonMirrorCache.set(filePath, data);
  if (pendingMirrorTimers.has(filePath)) {
    clearTimeout(pendingMirrorTimers.get(filePath));
  }
  const timer = setTimeout(() => {
    pendingMirrorTimers.delete(filePath);
    const prevChain = pendingMirrorChains.get(filePath) || Promise.resolve();
    const nextChain = prevChain.then(async () => {
      try {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
        await fs.promises.writeFile(filePath, JSON.stringify(jsonMirrorCache.get(filePath) ?? data), 'utf8');
      } catch (err) {
        console.warn(`[UnifiedPersistence] File mirror write warning (${path.basename(filePath)}):`, err.message);
      }
    });
    pendingMirrorChains.set(filePath, nextChain);
  }, 50);
  if (typeof timer.unref === 'function') timer.unref();
  pendingMirrorTimers.set(filePath, timer);
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. STORE SETTINGS
// ─────────────────────────────────────────────────────────────────────────────

async function getStoreSettingsFromDb(companyCode) {
  const code = await resolvePrimaryCompanyCode(prisma, companyCode);
  if (!code) return null;
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "StoreSetting" WHERE "companyCode" = ? LIMIT 1`,
      code
    );
    if (rows && rows.length > 0) {
      const row = rows[0];
      return {
        ...row,
        isOpen: Boolean(row.isOpen),
        allowWhatsAppCheckout: Boolean(row.allowWhatsAppCheckout),
        allowDirectWebCheckout: Boolean(row.allowDirectWebCheckout),
        autoCreateBusySalesOrder: Boolean(row.autoCreateBusySalesOrder),
        autoAlertStoreOwnerWhatsApp: Boolean(row.autoAlertStoreOwnerWhatsApp),
        deliveryAreas: row.deliveryAreas ? JSON.parse(row.deliveryAreas) : [],
        passbookDisplay: row.passbookDisplay ? JSON.parse(row.passbookDisplay) : {}
      };
    }
  } catch (err) {
    console.warn('[UnifiedPersistence] getStoreSettings SQLite fallback:', err.message);
  }
  // Fallback to JSON
  const allJson = readJsonFile(STORE_SETTINGS_FILE, {});
  return allJson[code] || null;
}

async function saveStoreSettingsToDb(companyCode, settings) {
  const code = (await resolvePrimaryCompanyCode(prisma, companyCode)) || 'DEFAULT';
  const id = `SETTING_${code}`;
  const nowIso = new Date().toISOString();

  const deliveryAreasStr = JSON.stringify(settings.deliveryAreas || []);
  const passbookDisplayStr = JSON.stringify(settings.passbookDisplay || {});

  try {
    await prisma.$executeRawUnsafe(
      `CREATE UNIQUE INDEX IF NOT EXISTS "StoreSetting_companyCode_key" ON "StoreSetting"("companyCode")`
    ).catch(() => {});

    await prisma.$executeRawUnsafe(
      `INSERT INTO "StoreSetting" (
        "id", "companyCode", "storeName", "tagline", "phone", "alternatePhone",
        "address", "city", "pincode", "upiId", "upiName", "minOrderAmount",
        "deliveryFee", "freeDeliveryAbove", "isOpen", "bannerText",
        "deliveryAreas", "allowWhatsAppCheckout", "allowDirectWebCheckout",
        "autoCreateBusySalesOrder", "autoAlertStoreOwnerWhatsApp", "passbookDisplay",
        "createdAt", "updatedAt"
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT("id") DO UPDATE SET
        "companyCode" = excluded."companyCode",
        "storeName" = excluded."storeName",
        "tagline" = excluded."tagline",
        "phone" = excluded."phone",
        "alternatePhone" = excluded."alternatePhone",
        "address" = excluded."address",
        "city" = excluded."city",
        "pincode" = excluded."pincode",
        "upiId" = excluded."upiId",
        "upiName" = excluded."upiName",
        "minOrderAmount" = excluded."minOrderAmount",
        "deliveryFee" = excluded."deliveryFee",
        "freeDeliveryAbove" = excluded."freeDeliveryAbove",
        "isOpen" = excluded."isOpen",
        "bannerText" = excluded."bannerText",
        "deliveryAreas" = excluded."deliveryAreas",
        "allowWhatsAppCheckout" = excluded."allowWhatsAppCheckout",
        "allowDirectWebCheckout" = excluded."allowDirectWebCheckout",
        "autoCreateBusySalesOrder" = excluded."autoCreateBusySalesOrder",
        "autoAlertStoreOwnerWhatsApp" = excluded."autoAlertStoreOwnerWhatsApp",
        "passbookDisplay" = excluded."passbookDisplay",
        "updatedAt" = excluded."updatedAt"`,
      id,
      code,
      settings.storeName || '',
      settings.tagline || '',
      settings.phone || '',
      settings.alternatePhone || '',
      settings.address || '',
      settings.city || '',
      settings.pincode || '',
      settings.upiId || '',
      settings.upiName || '',
      settings.minOrderAmount !== undefined ? Number(settings.minOrderAmount) : 100,
      settings.deliveryFee !== undefined ? Number(settings.deliveryFee) : 30,
      settings.freeDeliveryAbove !== undefined ? Number(settings.freeDeliveryAbove) : 500,
      settings.isOpen !== false ? 1 : 0,
      settings.bannerText || '',
      deliveryAreasStr,
      settings.allowWhatsAppCheckout !== false ? 1 : 0,
      settings.allowDirectWebCheckout !== false ? 1 : 0,
      settings.autoCreateBusySalesOrder ? 1 : 0,
      settings.autoAlertStoreOwnerWhatsApp !== false ? 1 : 0,
      passbookDisplayStr,
      settings.createdAt || nowIso,
      nowIso
    );
  } catch (err) {
    console.warn('[UnifiedPersistence] saveStoreSettings SQLite error:', err.message);
  }

  // Mirror write to JSON
  const allJson = readJsonFile(STORE_SETTINGS_FILE, {});
  allJson[code] = { ...settings, companyCode: code, updatedAt: nowIso };
  writeJsonFile(STORE_SETTINGS_FILE, allJson);
  return allJson[code];
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. STORE ORDERS
// ─────────────────────────────────────────────────────────────────────────────

async function saveStoreOrderToDb(order) {
  const id = order.id || `ORD_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const orderId = order.orderId;
  const nowIso = new Date().toISOString();

  const itemsJson = JSON.stringify(order.items || []);
  const statusHistoryJson = JSON.stringify(order.statusHistory || []);

  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "StoreOrder" (
        "id", "orderId", "companyCode", "customerName", "customerPhone",
        "customerAddress", "customerArea", "customerPincode", "customerInstructions",
        "orderType", "source", "status", "paymentMode", "paymentStatus",
        "utrNumber", "pickupOtp", "subtotal", "deliveryFee", "discountAmt",
        "grandTotal", "items", "itemsJson", "statusHistoryJson", "notes",
        "driverName", "driverPhone", "deliveryId", "busySynced", "busyVchNo",
        "busySyncedAt", "createdAt", "updatedAt"
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT("orderId") DO UPDATE SET
        "status" = excluded."status",
        "paymentStatus" = excluded."paymentStatus",
        "utrNumber" = excluded."utrNumber",
        "pickupOtp" = excluded."pickupOtp",
        "items" = excluded."items",
        "statusHistoryJson" = excluded."statusHistoryJson",
        "notes" = excluded."notes",
        "driverName" = excluded."driverName",
        "driverPhone" = excluded."driverPhone",
        "deliveryId" = excluded."deliveryId",
        "busySynced" = excluded."busySynced",
        "busyVchNo" = excluded."busyVchNo",
        "busySyncedAt" = excluded."busySyncedAt",
        "updatedAt" = excluded."updatedAt"`,
      id,
      orderId,
      order.companyCode || await resolvePrimaryCompanyCode(prisma),
      order.customer?.name || order.customerName || '',
      order.customer?.phone || order.customerPhone || '',
      order.customer?.address || order.customerAddress || '',
      order.customer?.area || order.customerArea || '',
      order.customer?.pincode || order.customerPincode || '',
      order.customer?.instructions || order.customerInstructions || '',
      order.orderType || 'DELIVERY',
      order.source || 'WEB_CATALOG',
      order.status || 'PENDING',
      order.paymentMode || 'COD',
      order.paymentStatus || 'PENDING',
      order.utrNumber || null,
      order.pickupOtp || null,
      Number(order.subtotal) || 0,
      Number(order.deliveryFee) || 0,
      Number(order.discountAmt) || 0,
      Number(order.grandTotal) || 0,
      itemsJson,
      itemsJson,
      statusHistoryJson,
      order.notes || '',
      order.driverName || null,
      order.driverPhone || null,
      order.deliveryId || null,
      order.busySynced ? 1 : 0,
      order.busyVchNo || null,
      order.busySyncedAt || null,
      order.createdAt || nowIso,
      order.updatedAt || nowIso
    );
  } catch (err) {
    console.warn('[UnifiedPersistence] saveStoreOrder SQLite warning:', err.message);
  }

  // Mirror write to JSON
  const orders = readJsonFile(STORE_ORDERS_FILE, []);
  const idx = orders.findIndex(o => o.orderId === orderId);
  if (idx >= 0) {
    orders[idx] = { ...orders[idx], ...order, updatedAt: nowIso };
  } else {
    orders.unshift({ ...order, updatedAt: nowIso });
  }
  writeJsonFile(STORE_ORDERS_FILE, orders);
  return order;
}

function _mapDbOrder(row) {
  return {
    id: row.id,
    orderId: row.orderId,
    companyCode: row.companyCode,
    orderType: row.orderType,
    source: row.source,
    status: row.status,
    paymentMode: row.paymentMode,
    paymentStatus: row.paymentStatus,
    utrNumber: row.utrNumber,
    pickupOtp: row.pickupOtp,
    subtotal: Number(row.subtotal),
    deliveryFee: Number(row.deliveryFee),
    discountAmt: Number(row.discountAmt),
    grandTotal: Number(row.grandTotal),
    notes: row.notes,
    driverName: row.driverName,
    driverPhone: row.driverPhone,
    deliveryId: row.deliveryId,
    busySynced: Boolean(row.busySynced),
    busyVchNo: row.busyVchNo,
    busySyncedAt: row.busySyncedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    customer: {
      name: row.customerName,
      phone: row.customerPhone,
      address: row.customerAddress,
      area: row.customerArea,
      pincode: row.customerPincode,
      instructions: row.customerInstructions
    },
    items: row.itemsJson ? JSON.parse(row.itemsJson) : [],
    statusHistory: row.statusHistoryJson ? JSON.parse(row.statusHistoryJson) : []
  };
}

async function getStoreOrdersFromDb(companyCode, options = {}) {
  const code = await resolvePrimaryCompanyCode(prisma, companyCode);
  const { status, search, limit = 100 } = options;

  try {
    let sql = `SELECT * FROM "StoreOrder" WHERE (? = '' OR "companyCode" = ? OR "companyCode" IS NULL)`;
    const params = [code, code];

    if (status && status !== 'ALL') {
      sql += ` AND "status" = ?`;
      params.push(status);
    }

    if (search && search.trim()) {
      const q = `%${search.trim().toLowerCase()}%`;
      sql += ` AND (LOWER("orderId") LIKE ? OR LOWER("customerName") LIKE ? OR "customerPhone" LIKE ? OR LOWER("customerArea") LIKE ?)`;
      params.push(q, q, q, q);
    }

    sql += ` ORDER BY "createdAt" DESC LIMIT ?`;
    params.push(parseInt(limit, 10) || 100);

    const rows = await prisma.$queryRawUnsafe(sql, ...params);
    if (rows && rows.length > 0) {
      return rows.map(_mapDbOrder);
    }
  } catch (err) {
    console.warn('[UnifiedPersistence] getStoreOrders SQLite fallback:', err.message);
  }

  // Fallback to JSON
  const orders = readJsonFile(STORE_ORDERS_FILE, []);
  let filtered = orders.filter(o => o.companyCode === code || !o.companyCode);
  if (status && status !== 'ALL') filtered = filtered.filter(o => o.status === status);
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(o =>
      (o.orderId && o.orderId.toLowerCase().includes(q)) ||
      (o.customer?.name && o.customer.name.toLowerCase().includes(q)) ||
      (o.customer?.phone && o.customer.phone.includes(q))
    );
  }
  return filtered.slice(0, parseInt(limit, 10) || 100);
}

async function getStoreOrderByIdFromDb(orderId) {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "StoreOrder" WHERE "orderId" = ? LIMIT 1`,
      orderId
    );
    if (rows && rows.length > 0) {
      return _mapDbOrder(rows[0]);
    }
  } catch (err) {
    console.warn('[UnifiedPersistence] getStoreOrderById SQLite fallback:', err.message);
  }
  const orders = readJsonFile(STORE_ORDERS_FILE, []);
  return orders.find(o => o.orderId === orderId) || null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. BALANCE CONFIRMATIONS (SA 505)
// ─────────────────────────────────────────────────────────────────────────────

async function saveBalanceConfirmationToDb(confirmation) {
  const id = confirmation.id || `CONF_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
  const nowIso = new Date().toISOString();

  const entry = {
    id,
    token: confirmation.token || '',
    phone: confirmation.phone || '',
    accountCode: confirmation.accountCode || '',
    customerName: confirmation.customerName || 'Valued Customer',
    status: confirmation.status || 'CONFIRMED',
    balance: Number(confirmation.balance) || 0,
    signature: confirmation.signature || confirmation.signatureDataUrl || null,
    discrepancyNote: confirmation.discrepancyNote || '',
    financialYearId: confirmation.financialYearId || '',
    ipAddress: confirmation.ipAddress || '',
    auditStandard: confirmation.auditStandard || 'SA 505 External Confirmations',
    confirmedAt: confirmation.confirmedAt || nowIso
  };

  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "BalanceConfirmation" (
        "id", "token", "phone", "accountCode", "customerName", "status",
        "balance", "signature", "discrepancyNote", "financialYearId",
        "ipAddress", "auditStandard", "confirmedAt", "createdAt", "updatedAt"
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT("id") DO UPDATE SET
        "status" = excluded."status",
        "signature" = excluded."signature",
        "discrepancyNote" = excluded."discrepancyNote",
        "updatedAt" = excluded."updatedAt"`,
      entry.id,
      entry.token,
      entry.phone,
      entry.accountCode,
      entry.customerName,
      entry.status,
      entry.balance,
      entry.signature,
      entry.discrepancyNote,
      entry.financialYearId,
      entry.ipAddress,
      entry.auditStandard,
      entry.confirmedAt,
      nowIso,
      nowIso
    );
  } catch (err) {
    console.warn('[UnifiedPersistence] saveBalanceConfirmation SQLite warning:', err.message);
  }

  // Mirror to JSON
  const list = readJsonFile(CONFIRMATIONS_FILE, []);
  const idx = list.findIndex(c => c.id === entry.id);
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.unshift(entry);
  }
  writeJsonFile(CONFIRMATIONS_FILE, list);
  return entry;
}

async function getConfirmationForCustomerFromDb(phone, accountCode) {
  const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
  const cleanAcc = String(accountCode || '').trim();

  try {
    let rows = [];
    if (cleanAcc) {
      rows = await prisma.$queryRawUnsafe(
        `SELECT * FROM "BalanceConfirmation" WHERE "accountCode" = ? ORDER BY "confirmedAt" DESC LIMIT 1`,
        cleanAcc
      );
    }
    if ((!rows || rows.length === 0) && cleanPhone) {
      rows = await prisma.$queryRawUnsafe(
        `SELECT * FROM "BalanceConfirmation" WHERE "phone" LIKE ? ORDER BY "confirmedAt" DESC LIMIT 1`,
        `%${cleanPhone}%`
      );
    }
    if (rows && rows.length > 0) {
      return rows[0];
    }
  } catch (err) {
    console.warn('[UnifiedPersistence] getConfirmationForCustomer SQLite fallback:', err.message);
  }

  // Fallback to JSON
  const list = readJsonFile(CONFIRMATIONS_FILE, []);
  return list.find(item => {
    if (cleanAcc && item.accountCode === cleanAcc) return true;
    if (cleanPhone && item.phone && item.phone.includes(cleanPhone)) return true;
    return false;
  }) || null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. PAYMENT SUBMISSIONS (UTR PROOFS)
// ─────────────────────────────────────────────────────────────────────────────

async function savePaymentSubmissionToDb(submission) {
  const id = submission.id || `PAY_SUB_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const nowIso = new Date().toISOString();

  const entry = {
    id,
    token: submission.token || '',
    phone: submission.phone || '',
    accountCode: submission.accountCode || '',
    customerName: submission.customerName || 'Customer',
    amount: parseFloat(submission.amount) || 0,
    utr: String(submission.utr || '').trim(),
    paymentApp: submission.paymentApp || 'UPI',
    voucherId: submission.voucherId ? Number(submission.voucherId) : null,
    vchNo: submission.vchNo || '',
    notes: submission.notes || '',
    screenshot: submission.screenshot || null,
    status: submission.status || 'PENDING_VERIFICATION',
    submittedAt: submission.submittedAt || nowIso,
    verifiedAt: submission.verifiedAt || null,
    verifiedBy: submission.verifiedBy || null
  };

  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "PaymentSubmission" (
        "id", "token", "phone", "accountCode", "customerName", "amount",
        "utr", "paymentApp", "voucherId", "vchNo", "notes", "screenshot",
        "status", "submittedAt", "verifiedAt", "verifiedBy", "createdAt", "updatedAt"
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT("id") DO UPDATE SET
        "status" = excluded."status",
        "verifiedAt" = excluded."verifiedAt",
        "verifiedBy" = excluded."verifiedBy",
        "updatedAt" = excluded."updatedAt"`,
      entry.id,
      entry.token,
      entry.phone,
      entry.accountCode,
      entry.customerName,
      entry.amount,
      entry.utr,
      entry.paymentApp,
      entry.voucherId,
      entry.vchNo,
      entry.notes,
      entry.screenshot,
      entry.status,
      entry.submittedAt,
      entry.verifiedAt,
      entry.verifiedBy,
      nowIso,
      nowIso
    );
  } catch (err) {
    console.warn('[UnifiedPersistence] savePaymentSubmission SQLite warning:', err.message);
  }

  // Mirror to JSON
  const list = readJsonFile(SUBMISSIONS_FILE, []);
  const idx = list.findIndex(s => s.id === entry.id);
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.unshift(entry);
  }
  writeJsonFile(SUBMISSIONS_FILE, list.slice(0, 500));
  return entry;
}

async function getPaymentSubmissionsFromDb(limit = 200) {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "PaymentSubmission" ORDER BY "submittedAt" DESC LIMIT ?`,
      parseInt(limit, 10) || 200
    );
    if (rows && rows.length > 0) return rows;
  } catch (err) {
    console.warn('[UnifiedPersistence] getPaymentSubmissions SQLite fallback:', err.message);
  }
  return readJsonFile(SUBMISSIONS_FILE, []);
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. LOCAL DELIVERIES
// ─────────────────────────────────────────────────────────────────────────────

async function saveLocalDeliveryToDb(delivery) {
  const id = delivery.id || `DEL_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const deliveryNo = delivery.deliveryNo || `DEL-${Date.now().toString().slice(-6)}`;
  const nowIso = new Date().toISOString();

  const entry = {
    ...delivery,
    id,
    deliveryNo,
    totalAmt: Number(delivery.totalAmt) || 0,
    collectedAmt: Number(delivery.collectedAmt) || 0,
    isSettled: Boolean(delivery.isSettled),
    createdAt: delivery.createdAt || nowIso,
    updatedAt: nowIso
  };

  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "LocalDelivery" (
        "id", "deliveryNo", "companyId", "companyCode", "vchNo", "partyName",
        "partyPhone", "deliveryAddress", "area", "pincode", "totalAmt",
        "paymentMode", "collectedAmt", "collectedMode", "stage",
        "driverId", "driverName", "driverPhone", "isSettled", "notes",
        "createdAt", "updatedAt"
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT("id") DO UPDATE SET
        "stage" = excluded."stage",
        "collectedAmt" = excluded."collectedAmt",
        "collectedMode" = excluded."collectedMode",
        "driverId" = excluded."driverId",
        "driverName" = excluded."driverName",
        "driverPhone" = excluded."driverPhone",
        "isSettled" = excluded."isSettled",
        "notes" = excluded."notes",
        "updatedAt" = excluded."updatedAt"`,
      entry.id,
      entry.deliveryNo,
      entry.companyId || null,
      entry.companyCode || null,
      entry.vchNo || '',
      entry.partyName || 'Customer',
      entry.partyPhone || '',
      entry.deliveryAddress || '',
      entry.area || '',
      entry.pincode || '',
      entry.totalAmt,
      entry.paymentMode || 'COD',
      entry.collectedAmt,
      entry.collectedMode || null,
      entry.stage || 'ASSIGNED',
      entry.driverId || null,
      entry.driverName || null,
      entry.driverPhone || null,
      entry.isSettled ? 1 : 0,
      entry.notes || '',
      entry.createdAt,
      entry.updatedAt
    );
  } catch (err) {
    console.warn('[UnifiedPersistence] saveLocalDelivery SQLite warning:', err.message);
  }

  // Mirror to JSON
  const list = readJsonFile(LOCAL_DELIVERIES_FILE, []);
  const idx = list.findIndex(d => d.id === entry.id);
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.unshift(entry);
  }
  writeJsonFile(LOCAL_DELIVERIES_FILE, list);
  return entry;
}

async function getLocalDeliveriesFromDb(companyId = null) {
  try {
    let sql = `SELECT * FROM "LocalDelivery"`;
    const params = [];
    if (companyId) {
      sql += ` WHERE "companyId" = ?`;
      params.push(companyId);
    }
    sql += ` ORDER BY "createdAt" DESC LIMIT 500`;
    const rows = await prisma.$queryRawUnsafe(sql, ...params);
    if (rows && rows.length > 0) {
      return rows.map(r => ({ ...r, isSettled: Boolean(r.isSettled) }));
    }
  } catch (err) {
    console.warn('[UnifiedPersistence] getLocalDeliveries SQLite fallback:', err.message);
  }
  return readJsonFile(LOCAL_DELIVERIES_FILE, []);
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. IMMUTABLE VOUCHER AUDIT LOG
// ─────────────────────────────────────────────────────────────────────────────

async function logVoucherAudit({
  voucherId,
  vchNo,
  vchType = 'Sales',
  action, // 'CREATED' | 'UPDATED' | 'DELETED' | 'DISCOUNT_OVERRIDE' | 'PRICE_MODIFIED'
  actorUserId = null,
  actorName = 'System',
  actorRole = 'ADMIN',
  previousData = null,
  newData = null,
  changeSummary = '',
  reason = '',
  ipAddress = ''
}) {
  const id = `AUDIT_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
  const nowIso = new Date().toISOString();

  const prevStr = previousData ? (typeof previousData === 'string' ? previousData : JSON.stringify(previousData)) : null;
  const newStr = newData ? (typeof newData === 'string' ? newData : JSON.stringify(newData)) : null;

  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "VoucherAuditLog" (
        "id", "voucherId", "vchNo", "vchType", "action", "actorUserId",
        "actorName", "actorRole", "previousData", "newData", "changeSummary",
        "reason", "ipAddress", "createdAt"
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      voucherId ? Number(voucherId) : null,
      vchNo || 'VCH-UNKNOWN',
      vchType,
      action || 'UPDATED',
      actorUserId ? String(actorUserId) : null,
      actorName,
      actorRole,
      prevStr,
      newStr,
      changeSummary,
      reason,
      ipAddress,
      nowIso
    );
    return { id, success: true };
  } catch (err) {
    console.error('[UnifiedPersistence] logVoucherAudit SQLite error:', err.message);
    return { id, success: false, error: err.message };
  }
}

async function getVoucherAuditLogs({ voucherId = null, vchNo = null, limit = 100 } = {}) {
  try {
    let sql = `SELECT * FROM "VoucherAuditLog" WHERE 1=1`;
    const params = [];
    if (voucherId) {
      sql += ` AND "voucherId" = ?`;
      params.push(Number(voucherId));
    }
    if (vchNo) {
      sql += ` AND "vchNo" = ?`;
      params.push(String(vchNo));
    }
    sql += ` ORDER BY "createdAt" DESC LIMIT ?`;
    params.push(parseInt(limit, 10) || 100);

    const rows = await prisma.$queryRawUnsafe(sql, ...params);
    return rows || [];
  } catch (err) {
    console.warn('[UnifiedPersistence] getVoucherAuditLogs error:', err.message);
    return [];
  }
}

module.exports = {
  getStoreSettingsFromDb,
  saveStoreSettingsToDb,
  saveStoreOrderToDb,
  getStoreOrdersFromDb,
  getStoreOrderByIdFromDb,
  saveBalanceConfirmationToDb,
  getConfirmationForCustomerFromDb,
  savePaymentSubmissionToDb,
  getPaymentSubmissionsFromDb,
  saveLocalDeliveryToDb,
  getLocalDeliveriesFromDb,
  logVoucherAudit,
  getVoucherAuditLogs
};

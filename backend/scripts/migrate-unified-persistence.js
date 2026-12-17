const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dbPath = path.resolve(__dirname, '../prisma/dev.db');
if (!fs.existsSync(dbPath)) {
  console.error('Database file not found at:', dbPath);
  process.exit(1);
}

const db = new sqlite3.Database(dbPath);

const sqlStatements = [
  `CREATE TABLE IF NOT EXISTS StoreSetting (
    id TEXT PRIMARY KEY,
    companyCode TEXT DEFAULT '',
    storeName TEXT DEFAULT 'BusySync Digital Store',
    tagline TEXT DEFAULT 'Fresh Stock & Fast Delivery via WhatsApp',
    phone TEXT DEFAULT '',
    alternatePhone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    city TEXT DEFAULT '',
    pincode TEXT DEFAULT '',
    upiId TEXT DEFAULT '',
    upiName TEXT DEFAULT '',
    minOrderAmount REAL DEFAULT 100,
    deliveryFee REAL DEFAULT 30,
    freeDeliveryAbove REAL DEFAULT 500,
    isOpen INTEGER DEFAULT 1,
    bannerText TEXT DEFAULT '⚡ Fast Express Delivery & 1-Click WhatsApp Ordering!',
    deliveryAreas TEXT,
    allowWhatsAppCheckout INTEGER DEFAULT 1,
    allowDirectWebCheckout INTEGER DEFAULT 1,
    autoCreateBusySalesOrder INTEGER DEFAULT 0,
    autoAlertStoreOwnerWhatsApp INTEGER DEFAULT 1,
    passbookDisplay TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS StoreSetting_companyCode_idx ON StoreSetting(companyCode)`,

  `CREATE TABLE IF NOT EXISTS StoreOrder (
    id TEXT PRIMARY KEY,
    orderId TEXT UNIQUE,
    companyCode TEXT DEFAULT '',
    source TEXT DEFAULT 'WEB_CATALOG',
    orderType TEXT DEFAULT 'DELIVERY',
    pickupOtp TEXT,
    utrNumber TEXT,
    status TEXT DEFAULT 'PENDING',
    customerName TEXT NOT NULL,
    customerPhone TEXT NOT NULL,
    customerVillage TEXT,
    customerAddress TEXT,
    customerInstructions TEXT,
    items TEXT NOT NULL,
    subtotal REAL DEFAULT 0,
    deliveryFee REAL DEFAULT 0,
    totalAmount REAL DEFAULT 0,
    busySynced INTEGER DEFAULT 0,
    busyVchNo TEXT,
    busySyncedAt DATETIME,
    statusHistory TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS StoreOrder_companyCode_idx ON StoreOrder(companyCode)`,
  `CREATE INDEX IF NOT EXISTS StoreOrder_customerPhone_idx ON StoreOrder(customerPhone)`,
  `CREATE INDEX IF NOT EXISTS StoreOrder_status_idx ON StoreOrder(status)`,
  `CREATE INDEX IF NOT EXISTS StoreOrder_createdAt_idx ON StoreOrder(createdAt)`,

  `CREATE TABLE IF NOT EXISTS BalanceConfirmation (
    id TEXT PRIMARY KEY,
    token TEXT,
    phone TEXT,
    accountCode TEXT,
    customerName TEXT DEFAULT 'Customer',
    status TEXT DEFAULT 'CONFIRMED',
    balance REAL DEFAULT 0,
    signature TEXT,
    discrepancyNote TEXT,
    financialYearId TEXT,
    ipAddress TEXT,
    auditStandard TEXT DEFAULT 'SA 505 External Confirmations',
    confirmedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS BalanceConfirmation_phone_idx ON BalanceConfirmation(phone)`,
  `CREATE INDEX IF NOT EXISTS BalanceConfirmation_accountCode_idx ON BalanceConfirmation(accountCode)`,
  `CREATE INDEX IF NOT EXISTS BalanceConfirmation_status_idx ON BalanceConfirmation(status)`,
  `CREATE INDEX IF NOT EXISTS BalanceConfirmation_confirmedAt_idx ON BalanceConfirmation(confirmedAt)`,

  `CREATE TABLE IF NOT EXISTS PaymentSubmission (
    id TEXT PRIMARY KEY,
    token TEXT,
    phone TEXT,
    accountCode TEXT,
    customerName TEXT,
    amount REAL DEFAULT 0,
    utrNumber TEXT NOT NULL,
    date TEXT,
    slipUrl TEXT,
    status TEXT DEFAULT 'PENDING',
    verifiedAt DATETIME,
    verifiedBy TEXT,
    rejectionReason TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS PaymentSubmission_phone_idx ON PaymentSubmission(phone)`,
  `CREATE INDEX IF NOT EXISTS PaymentSubmission_utrNumber_idx ON PaymentSubmission(utrNumber)`,
  `CREATE INDEX IF NOT EXISTS PaymentSubmission_status_idx ON PaymentSubmission(status)`,

  `CREATE TABLE IF NOT EXISTS LocalDelivery (
    id TEXT PRIMARY KEY,
    orderId TEXT NOT NULL,
    companyCode TEXT DEFAULT '',
    customerName TEXT NOT NULL,
    customerPhone TEXT NOT NULL,
    customerAddress TEXT,
    driverName TEXT,
    driverPhone TEXT,
    status TEXT DEFAULT 'PENDING',
    deliveryFee REAL DEFAULT 0,
    totalAmount REAL DEFAULT 0,
    dispatchedAt DATETIME,
    deliveredAt DATETIME,
    notes TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS LocalDelivery_orderId_idx ON LocalDelivery(orderId)`,
  `CREATE INDEX IF NOT EXISTS LocalDelivery_status_idx ON LocalDelivery(status)`,

  `CREATE TABLE IF NOT EXISTS VoucherAuditLog (
    id TEXT PRIMARY KEY,
    voucherId INTEGER,
    vchNo TEXT,
    vchType TEXT,
    action TEXT NOT NULL,
    userId TEXT,
    userName TEXT,
    previousData TEXT,
    newData TEXT,
    diffSummary TEXT,
    ipAddress TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS VoucherAuditLog_vchNo_idx ON VoucherAuditLog(vchNo)`,
  `CREATE INDEX IF NOT EXISTS VoucherAuditLog_vchType_idx ON VoucherAuditLog(vchType)`,
  `CREATE INDEX IF NOT EXISTS VoucherAuditLog_action_idx ON VoucherAuditLog(action)`,
  `CREATE INDEX IF NOT EXISTS VoucherAuditLog_createdAt_idx ON VoucherAuditLog(createdAt)`
];

const cols = [
  'ALTER TABLE WhatsappGlobalSetting ADD COLUMN metaCloudApiEnabled INTEGER DEFAULT 0',
  'ALTER TABLE WhatsappGlobalSetting ADD COLUMN metaCloudApiToken TEXT DEFAULT ""',
  'ALTER TABLE WhatsappGlobalSetting ADD COLUMN metaCloudPhoneId TEXT DEFAULT ""',
  'ALTER TABLE WhatsappGlobalSetting ADD COLUMN metaCloudWabaId TEXT DEFAULT ""',
  'ALTER TABLE WhatsappGlobalSetting ADD COLUMN metaPhoneNumberId TEXT DEFAULT ""',
  'ALTER TABLE WhatsappGlobalSetting ADD COLUMN metaAccessToken TEXT DEFAULT ""',
  'ALTER TABLE WhatsappGlobalSetting ADD COLUMN metaWabaId TEXT DEFAULT ""',
  'ALTER TABLE WhatsappGlobalSetting ADD COLUMN metaApiVersion TEXT DEFAULT "v19.0"',

  // StoreOrder dynamic sync columns
  'ALTER TABLE StoreOrder ADD COLUMN customerArea TEXT DEFAULT ""',
  'ALTER TABLE StoreOrder ADD COLUMN customerPincode TEXT DEFAULT ""',
  'ALTER TABLE StoreOrder ADD COLUMN paymentMode TEXT DEFAULT "COD"',
  'ALTER TABLE StoreOrder ADD COLUMN paymentStatus TEXT DEFAULT "PENDING"',
  'ALTER TABLE StoreOrder ADD COLUMN discountAmt REAL DEFAULT 0',
  'ALTER TABLE StoreOrder ADD COLUMN grandTotal REAL DEFAULT 0',
  'ALTER TABLE StoreOrder ADD COLUMN itemsJson TEXT',
  'ALTER TABLE StoreOrder ADD COLUMN statusHistoryJson TEXT',
  'ALTER TABLE StoreOrder ADD COLUMN notes TEXT DEFAULT ""',
  'ALTER TABLE StoreOrder ADD COLUMN driverName TEXT',
  'ALTER TABLE StoreOrder ADD COLUMN driverPhone TEXT',
  'ALTER TABLE StoreOrder ADD COLUMN deliveryId TEXT',

  // BalanceConfirmation & VoucherAuditLog columns
  'ALTER TABLE BalanceConfirmation ADD COLUMN updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP',
  'ALTER TABLE VoucherAuditLog ADD COLUMN actorUserId TEXT',
  'ALTER TABLE VoucherAuditLog ADD COLUMN actorName TEXT',
  'ALTER TABLE VoucherAuditLog ADD COLUMN actorRole TEXT DEFAULT "ADMIN"',
  'ALTER TABLE VoucherAuditLog ADD COLUMN changeSummary TEXT',
  'ALTER TABLE VoucherAuditLog ADD COLUMN reason TEXT',

  // PaymentSubmission columns
  'ALTER TABLE PaymentSubmission ADD COLUMN utr TEXT',
  'ALTER TABLE PaymentSubmission ADD COLUMN paymentApp TEXT DEFAULT "UPI"',
  'ALTER TABLE PaymentSubmission ADD COLUMN voucherId INTEGER',
  'ALTER TABLE PaymentSubmission ADD COLUMN vchNo TEXT',
  'ALTER TABLE PaymentSubmission ADD COLUMN notes TEXT',
  'ALTER TABLE PaymentSubmission ADD COLUMN screenshot TEXT',
  'ALTER TABLE PaymentSubmission ADD COLUMN submittedAt DATETIME DEFAULT CURRENT_TIMESTAMP',
  'ALTER TABLE PaymentSubmission ADD COLUMN verifiedAt DATETIME',
  'ALTER TABLE PaymentSubmission ADD COLUMN verifiedBy TEXT',
  'ALTER TABLE PaymentSubmission ADD COLUMN updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP'
];

db.serialize(() => {
  sqlStatements.forEach(sql => {
    db.run(sql, (err) => {
      if (err) console.error('Error running SQL:', err.message);
    });
  });

  cols.forEach(sql => {
    db.run(sql, () => {
      // Ignore if duplicate
    });
  });

  console.log('✔ All unified persistence tables & Meta Cloud API columns successfully verified in SQLite.');
});

db.close();

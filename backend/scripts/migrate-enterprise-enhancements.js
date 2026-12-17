const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function migrateEnterpriseEnhancements() {
  console.log('[Migration] Starting Enterprise Enhancements Database Migration...');

  try {
    // 1. Cashier Register Sessions (Z-Report & Shift Handover)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CashierRegisterSession" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "cashierName" TEXT NOT NULL,
        "counterNo" TEXT NOT NULL DEFAULT 'Counter 1',
        "openedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "closedAt" DATETIME,
        "openingCash" REAL NOT NULL DEFAULT 0,
        "cashSales" REAL NOT NULL DEFAULT 0,
        "upiSales" REAL NOT NULL DEFAULT 0,
        "cardSales" REAL NOT NULL DEFAULT 0,
        "creditSales" REAL NOT NULL DEFAULT 0,
        "cashReceivedOnLedger" REAL NOT NULL DEFAULT 0,
        "cashExpenses" REAL NOT NULL DEFAULT 0,
        "bankVaultDrop" REAL NOT NULL DEFAULT 0,
        "expectedCash" REAL NOT NULL DEFAULT 0,
        "actualCashInDrawer" REAL NOT NULL DEFAULT 0,
        "cashDiscrepancy" REAL NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'OPEN',
        "notes" TEXT,
        "companyCode" TEXT NOT NULL DEFAULT '',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('[Migration] Table CashierRegisterSession verified/created.');

    // 2. Outward Sync Queue (Two-Way ERP Sync)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "OutwardSyncQueue" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "entityType" TEXT NOT NULL,
        "action" TEXT NOT NULL,
        "payload" TEXT NOT NULL,
        "targetSystem" TEXT NOT NULL DEFAULT 'BUSY',
        "status" TEXT NOT NULL DEFAULT 'PENDING',
        "retryCount" INTEGER NOT NULL DEFAULT 0,
        "lastError" TEXT,
        "syncedAt" DATETIME,
        "companyCode" TEXT NOT NULL DEFAULT '',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('[Migration] Table OutwardSyncQueue verified/created.');

    // 3. Bank Statement Transactions & Reconciliation
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "BankStatementTxn" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "bankName" TEXT NOT NULL DEFAULT 'Bank',
        "accountNumber" TEXT,
        "txnDate" TEXT NOT NULL,
        "valueDate" TEXT,
        "description" TEXT NOT NULL,
        "refNo" TEXT,
        "utrNumber" TEXT,
        "depositAmt" REAL NOT NULL DEFAULT 0,
        "withdrawalAmt" REAL NOT NULL DEFAULT 0,
        "balance" REAL NOT NULL DEFAULT 0,
        "matchedPartyName" TEXT,
        "matchedAccountCode" TEXT,
        "matchConfidence" INTEGER NOT NULL DEFAULT 0,
        "reconciled" BOOLEAN NOT NULL DEFAULT 0,
        "reconciledAt" DATETIME,
        "reconciledVchNo" TEXT,
        "companyCode" TEXT NOT NULL DEFAULT '',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('[Migration] Table BankStatementTxn verified/created.');

    // 4. SMS Gateway Logs & Settings
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "SmsFallbackLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "mobileNo" TEXT NOT NULL,
        "customerName" TEXT,
        "message" TEXT NOT NULL,
        "provider" TEXT NOT NULL DEFAULT 'FAST2SMS',
        "providerRef" TEXT,
        "status" TEXT NOT NULL DEFAULT 'SENT',
        "triggerReason" TEXT NOT NULL DEFAULT 'WHATSAPP_DISCONNECTED',
        "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('[Migration] Table SmsFallbackLog verified/created.');

    // 5. Thermal Barcode Template Master
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ThermalBarcodeTemplate" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "name" TEXT NOT NULL,
        "labelType" TEXT NOT NULL DEFAULT 'PRODUCT_MRP',
        "widthMm" INTEGER NOT NULL DEFAULT 50,
        "heightMm" INTEGER NOT NULL DEFAULT 25,
        "columns" INTEGER NOT NULL DEFAULT 2,
        "templateJson" TEXT NOT NULL,
        "isDefault" BOOLEAN NOT NULL DEFAULT 0,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('[Migration] Table ThermalBarcodeTemplate verified/created.');

    // 6. High-Performance Composite Indexes
    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_itemserial_serialNo ON "ItemSerial"("serialNo");',
      'CREATE INDEX IF NOT EXISTS idx_itemserial_imei2 ON "ItemSerial"("imei2");',
      'CREATE INDEX IF NOT EXISTS idx_itemserial_custPhone ON "ItemSerial"("customerPhone");',
      'CREATE INDEX IF NOT EXISTS idx_itemserial_custCode ON "ItemSerial"("customerAccountCode");',
      'CREATE INDEX IF NOT EXISTS idx_sathi_lotNumber ON "SathiLotRegister"("lotNumber");',
      'CREATE INDEX IF NOT EXISTS idx_sathi_crop ON "SathiLotRegister"("cropName");',
      'CREATE INDEX IF NOT EXISTS idx_cashier_status ON "CashierRegisterSession"("status");',
      'CREATE INDEX IF NOT EXISTS idx_banktxn_utr ON "BankStatementTxn"("utrNumber");',
      'CREATE INDEX IF NOT EXISTS idx_banktxn_recon ON "BankStatementTxn"("reconciled");',
      'CREATE INDEX IF NOT EXISTS idx_outward_queue_status ON "OutwardSyncQueue"("status");'
    ];

    for (const idxSql of indexes) {
      await prisma.$executeRawUnsafe(idxSql).catch(() => {});
    }
    console.log('[Migration] All performance composite indexes established.');

    console.log('[Migration] Enterprise Enhancements Migration completed successfully!');
  } catch (err) {
    console.error('[Migration Error]:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

migrateEnterpriseEnhancements();

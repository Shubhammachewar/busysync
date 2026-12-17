'use strict';

const path = require('path');
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:' + path.resolve(__dirname, '../../prisma/dev.db').replace(/\\/g, '/');
}
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const whatsappService = require('./whatsappService');
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

let tablesInitialized = false;

/**
 * Initializes SQLite tables for the Manufacturing & Production Suite
 */
async function ensureTables() {
  if (tablesInitialized) return;

  try {
    // 1. Bill of Materials (BOM) Master
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ManufacturingBOM" (
        "id" TEXT PRIMARY KEY,
        "companyId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "fgItemCode" TEXT NOT NULL,
        "fgItemName" TEXT NOT NULL,
        "fgQty" REAL NOT NULL DEFAULT 1,
        "fgUnit" TEXT NOT NULL DEFAULT 'Pcs',
        "totalRmCost" REAL NOT NULL DEFAULT 0,
        "overheadCost" REAL NOT NULL DEFAULT 0,
        "scrapRecovery" REAL NOT NULL DEFAULT 0,
        "totalCost" REAL NOT NULL DEFAULT 0,
        "costPerUnit" REAL NOT NULL DEFAULT 0,
        "notes" TEXT,
        "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Ensure scrapRecovery column exists if table existed previously
    await prisma.$executeRawUnsafe(`ALTER TABLE "ManufacturingBOM" ADD COLUMN "scrapRecovery" REAL DEFAULT 0;`).catch(() => {});

    // 2. BOM Line Items (Raw Materials, Overheads, Scrap)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ManufacturingBOMItem" (
        "id" TEXT PRIMARY KEY,
        "bomId" TEXT NOT NULL,
        "type" TEXT NOT NULL DEFAULT 'RM',
        "itemCode" TEXT,
        "itemName" TEXT NOT NULL,
        "qty" REAL NOT NULL DEFAULT 0,
        "unit" TEXT DEFAULT 'Pcs',
        "rate" REAL NOT NULL DEFAULT 0,
        "amount" REAL NOT NULL DEFAULT 0,
        "wastagePercent" REAL NOT NULL DEFAULT 0,
        FOREIGN KEY ("bomId") REFERENCES "ManufacturingBOM" ("id") ON DELETE CASCADE
      );
    `);

    // 3. Manufacturing / Production Orders (Vouchers)
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ManufacturingOrder" (
        "id" TEXT PRIMARY KEY,
        "companyId" TEXT NOT NULL,
        "vchNo" TEXT NOT NULL,
        "date" TEXT NOT NULL,
        "bomId" TEXT,
        "bomName" TEXT,
        "fgItemCode" TEXT NOT NULL,
        "fgItemName" TEXT NOT NULL,
        "fgProducedQty" REAL NOT NULL DEFAULT 1,
        "fgUnit" TEXT NOT NULL DEFAULT 'Pcs',
        "totalRmCost" REAL NOT NULL DEFAULT 0,
        "totalExpenses" REAL NOT NULL DEFAULT 0,
        "scrapRecovery" REAL NOT NULL DEFAULT 0,
        "fgTotalCost" REAL NOT NULL DEFAULT 0,
        "fgUnitCost" REAL NOT NULL DEFAULT 0,
        "status" TEXT NOT NULL DEFAULT 'COMPLETED',
        "sourceGodown" TEXT DEFAULT 'Main Store',
        "targetGodown" TEXT DEFAULT 'Finished Goods Warehouse',
        "narration" TEXT,
        "itemsJson" TEXT,
        "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Ensure scrapRecovery column exists in order table
    await prisma.$executeRawUnsafe(`ALTER TABLE "ManufacturingOrder" ADD COLUMN "scrapRecovery" REAL DEFAULT 0;`).catch(() => {});

    // Create indexes for query speed
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "idx_mfg_bom_company" ON "ManufacturingBOM" ("companyId");`).catch(() => {});
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "idx_mfg_bom_items" ON "ManufacturingBOMItem" ("bomId");`).catch(() => {});
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "idx_mfg_order_company" ON "ManufacturingOrder" ("companyId");`).catch(() => {});

    // Seed sample BOM if table is empty
    const bomCountRes = await prisma.$queryRawUnsafe(`SELECT COUNT(*) as count FROM "ManufacturingBOM";`).catch(() => [{ count: 0 }]);
    const count = Number(bomCountRes[0]?.count || 0);

    if (count === 0) {
      const sampleBomId = 'bom-sample-01';
      const defaultCompanyCode = await resolvePrimaryCompanyCode(prisma);
      await prisma.$executeRawUnsafe(`
        INSERT INTO "ManufacturingBOM" (
          "id", "companyId", "name", "fgItemCode", "fgItemName", "fgQty", "fgUnit",
          "totalRmCost", "overheadCost", "scrapRecovery", "totalCost", "costPerUnit", "notes"
        ) VALUES (
          '${sampleBomId}', '${String(defaultCompanyCode || '').replace(/'/g, "''")}', 'Standard Finished Assembly (Pack of 10)',
          'FG-1001', 'Standard Finished Unit', 10, 'Pcs',
          1500, 250, 0, 1750, 175, 'Standard master production recipe with 2 raw materials and labour.'
        );
      `);

      await prisma.$executeRawUnsafe(`
        INSERT INTO "ManufacturingBOMItem" ("id", "bomId", "type", "itemCode", "itemName", "qty", "unit", "rate", "amount", "wastagePercent")
        VALUES ('bomi-1', '${sampleBomId}', 'RM', 'RM-01', 'Raw Material Component A', 10, 'Kg', 100, 1000, 2);
      `);
      await prisma.$executeRawUnsafe(`
        INSERT INTO "ManufacturingBOMItem" ("id", "bomId", "type", "itemCode", "itemName", "qty", "unit", "rate", "amount", "wastagePercent")
        VALUES ('bomi-2', '${sampleBomId}', 'RM', 'RM-02', 'Packaging Material Box', 10, 'Pcs', 50, 500, 0);
      `);
      await prisma.$executeRawUnsafe(`
        INSERT INTO "ManufacturingBOMItem" ("id", "bomId", "type", "itemCode", "itemName", "qty", "unit", "rate", "amount", "wastagePercent")
        VALUES ('bomi-3', '${sampleBomId}', 'OVERHEAD', NULL, 'Labour & Assembly Wages', 1, 'Lot', 250, 250, 0);
      `);
    }

    tablesInitialized = true;
    console.log('[ManufacturingService] ✔ Manufacturing & BOM SQLite tables initialized.');
  } catch (err) {
    console.error('[ManufacturingService] Error initializing tables:', err.message);
  }
}

/**
 * Fetch all BOM recipes with their line items
 */
async function getBOMs(companyId = '') {
  await ensureTables();
  const resolvedId = await resolvePrimaryCompanyCode(prisma, companyId);
  const cleanComp = (resolvedId || '').trim().replace(/'/g, "''");
  const whereClause = cleanComp && cleanComp !== 'ALL' ? `WHERE "companyId" = '${cleanComp}'` : '';
  const boms = await prisma.$queryRawUnsafe(`
    SELECT * FROM "ManufacturingBOM"
    ${whereClause}
    ORDER BY "updatedAt" DESC;
  `);

  const results = [];
  for (const b of boms) {
    const items = await prisma.$queryRawUnsafe(`
      SELECT * FROM "ManufacturingBOMItem"
      WHERE "bomId" = '${b.id}'
      ORDER BY "type" ASC, "id" ASC;
    `);
    results.push({ ...b, items });
  }
  return results;
}

/**
 * Get a single BOM by ID with items
 */
async function getBOMById(id) {
  await ensureTables();
  const boms = await prisma.$queryRawUnsafe(`
    SELECT * FROM "ManufacturingBOM" WHERE "id" = '${id}' LIMIT 1;
  `);
  if (!boms || boms.length === 0) return null;
  const bom = boms[0];
  const items = await prisma.$queryRawUnsafe(`
    SELECT * FROM "ManufacturingBOMItem" WHERE "bomId" = '${bom.id}';
  `);
  return { ...bom, items };
}

/**
 * Save or update a BOM recipe (Includes By-Products / Scrap Deduction)
 */
async function saveBOM(data) {
  await ensureTables();
  const id = data.id || `bom-${Date.now()}`;
  const companyId = await resolvePrimaryCompanyCode(prisma, data.companyId);
  const name = (data.name || 'Untitled BOM').replace(/'/g, "''");
  const fgItemCode = (data.fgItemCode || '').replace(/'/g, "''");
  const fgItemName = (data.fgItemName || '').replace(/'/g, "''");
  const fgQty = parseFloat(data.fgQty) || 1;
  const fgUnit = (data.fgUnit || 'Pcs').replace(/'/g, "''");
  const notes = (data.notes || '').replace(/'/g, "''");

  const items = Array.isArray(data.items) ? data.items : [];
  let totalRmCost = 0;
  let overheadCost = 0;
  let scrapRecovery = 0;

  for (const item of items) {
    const amt = (parseFloat(item.qty) || 0) * (parseFloat(item.rate) || 0);
    if (item.type === 'OVERHEAD' || item.type === 'LABOUR' || item.type === 'EXPENSE') {
      overheadCost += amt;
    } else if (item.type === 'SCRAP' || item.type === 'BYPRODUCT') {
      scrapRecovery += amt;
    } else {
      totalRmCost += amt;
    }
  }

  // Net cost = RM + Overheads - Scrap Recovery
  const totalCost = Math.max(0, Math.round(((totalRmCost + overheadCost) - scrapRecovery) * 100) / 100);
  const costPerUnit = fgQty > 0 ? Math.round((totalCost / fgQty) * 100) / 100 : totalCost;

  // Upsert BOM master
  await prisma.$executeRawUnsafe(`
    INSERT INTO "ManufacturingBOM" (
      "id", "companyId", "name", "fgItemCode", "fgItemName", "fgQty", "fgUnit",
      "totalRmCost", "overheadCost", "scrapRecovery", "totalCost", "costPerUnit", "notes", "updatedAt"
    ) VALUES (
      '${id}', '${companyId}', '${name}', '${fgItemCode}', '${fgItemName}', ${fgQty}, '${fgUnit}',
      ${totalRmCost}, ${overheadCost}, ${scrapRecovery}, ${totalCost}, ${costPerUnit}, '${notes}', CURRENT_TIMESTAMP
    )
    ON CONFLICT("id") DO UPDATE SET
      "name" = excluded."name",
      "fgItemCode" = excluded."fgItemCode",
      "fgItemName" = excluded."fgItemName",
      "fgQty" = excluded."fgQty",
      "fgUnit" = excluded."fgUnit",
      "totalRmCost" = excluded."totalRmCost",
      "overheadCost" = excluded."overheadCost",
      "scrapRecovery" = excluded."scrapRecovery",
      "totalCost" = excluded."totalCost",
      "costPerUnit" = excluded."costPerUnit",
      "notes" = excluded."notes",
      "updatedAt" = CURRENT_TIMESTAMP;
  `);

  // Replace line items
  await prisma.$executeRawUnsafe(`DELETE FROM "ManufacturingBOMItem" WHERE "bomId" = '${id}';`);
  for (const item of items) {
    const itemId = item.id || `bomi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const type = item.type || 'RM';
    const itemCode = (item.itemCode || '').replace(/'/g, "''");
    const itemName = (item.itemName || '').replace(/'/g, "''");
    const qty = parseFloat(item.qty) || 0;
    const unit = (item.unit || 'Pcs').replace(/'/g, "''");
    const rate = parseFloat(item.rate) || 0;
    const amount = qty * rate;
    const wastage = parseFloat(item.wastagePercent) || 0;

    await prisma.$executeRawUnsafe(`
      INSERT INTO "ManufacturingBOMItem" (
        "id", "bomId", "type", "itemCode", "itemName", "qty", "unit", "rate", "amount", "wastagePercent"
      ) VALUES (
        '${itemId}', '${id}', '${type}', '${itemCode}', '${itemName}', ${qty}, '${unit}', ${rate}, ${amount}, ${wastage}
      );
    `);
  }

  return await getBOMById(id);
}

/**
 * Duplicate / Clone a BOM recipe
 */
async function cloneBOM(id) {
  const original = await getBOMById(id);
  if (!original) throw new Error('Original BOM not found.');

  const cloneData = {
    ...original,
    id: `bom-${Date.now()}`,
    name: `${original.name} (Copy)`,
    items: (original.items || []).map(it => ({
      ...it,
      id: `bomi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    }))
  };

  return await saveBOM(cloneData);
}

/**
 * Delete a BOM recipe
 */
async function deleteBOM(id) {
  await ensureTables();
  await prisma.$executeRawUnsafe(`DELETE FROM "ManufacturingBOMItem" WHERE "bomId" = '${id}';`);
  await prisma.$executeRawUnsafe(`DELETE FROM "ManufacturingBOM" WHERE "id" = '${id}';`);
  return { success: true };
}

/**
 * List past Production Orders
 */
async function getProductionOrders(companyId = '') {
  await ensureTables();
  const resolvedId = await resolvePrimaryCompanyCode(prisma, companyId);
  const cleanComp = (resolvedId || '').trim().replace(/'/g, "''");
  const whereClause = cleanComp && cleanComp !== 'ALL' ? `WHERE "companyId" = '${cleanComp}'` : '';
  const orders = await prisma.$queryRawUnsafe(`
    SELECT * FROM "ManufacturingOrder"
    ${whereClause}
    ORDER BY "createdAt" DESC
    LIMIT 100;
  `);

  return orders.map(o => {
    let items = [];
    try {
      items = o.itemsJson ? JSON.parse(o.itemsJson) : [];
    } catch (_) {}
    return { ...o, items };
  });
}

/**
 * Stock Availability & Shortage Intelligence Check
 * Evaluates current stock vs required batch quantities
 */
async function checkStockAvailability(rawMaterials = []) {
  const itemsToCheck = Array.isArray(rawMaterials) ? rawMaterials : [];
  const results = [];
  let hasShortage = false;

  for (const rm of itemsToCheck) {
    const requiredQty = parseFloat(rm.qty) || 0;
    let availableStock = 0;
    let dbItem = null;

    if (rm.itemCode) {
      dbItem = await prisma.item.findFirst({
        where: { itemCode: String(rm.itemCode) },
        select: { itemCode: true, name: true, openingStock: true, parentGrp: true }
      });
    }

    if (!dbItem && rm.itemName) {
      dbItem = await prisma.item.findFirst({
        where: { name: String(rm.itemName) },
        select: { itemCode: true, name: true, openingStock: true, parentGrp: true }
      });
    }

    if (dbItem) {
      availableStock = Number(dbItem.openingStock || 0);
    }

    const shortfall = Math.max(0, requiredQty - availableStock);
    const isShortage = shortfall > 0;
    if (isShortage) hasShortage = true;

    results.push({
      itemCode: rm.itemCode || dbItem?.itemCode || '',
      itemName: rm.itemName || dbItem?.name || '',
      requiredQty,
      unit: rm.unit || 'Pcs',
      availableStock,
      shortfall,
      isShortage,
      stockCoveragePercent: requiredQty > 0 ? Math.min(100, Math.round((availableStock / requiredQty) * 100)) : 100
    });
  }

  return {
    hasShortage,
    materials: results,
    shortageCount: results.filter(r => r.isShortage).length
  };
}

/**
 * Execute a Production Run (Manufacturing Voucher):
 * 1. Decrements Raw Material inventory
 * 2. Increments Finished Good stock with calculated Landed Cost
 * 3. Increments Scrap stock (if applicable)
 * 4. Records persistent ManufacturingOrder
 * 5. Dispatches optional WhatsApp manager notification
 */
async function createProductionOrder(data) {
  await ensureTables();

  const id = `mfg-ord-${Date.now()}`;
  const companyId = await resolvePrimaryCompanyCode(prisma, data.companyId);
  const vchNo = data.vchNo || `MFG-${Date.now().toString().slice(-6)}`;
  const date = data.date || new Date().toISOString().slice(0, 10);
  const bomId = data.bomId || null;
  const bomName = (data.bomName || '').replace(/'/g, "''");
  const fgItemCode = (data.fgItemCode || '').replace(/'/g, "''");
  const fgItemName = (data.fgItemName || '').replace(/'/g, "''");
  const fgProducedQty = parseFloat(data.fgProducedQty) || 1;
  const fgUnit = (data.fgUnit || 'Pcs').replace(/'/g, "''");
  const sourceGodown = (data.sourceGodown || 'Main Store').replace(/'/g, "''");
  const targetGodown = (data.targetGodown || 'Finished Goods Warehouse').replace(/'/g, "''");
  const narration = (data.narration || 'Production Voucher via BusySync Manufacturing Studio').replace(/'/g, "''");

  const rawMaterials = Array.isArray(data.rawMaterials) ? data.rawMaterials : [];
  const expenses = Array.isArray(data.expenses) ? data.expenses : [];
  const byProducts = Array.isArray(data.byProducts) ? data.byProducts : [];

  let totalRmCost = 0;
  for (const rm of rawMaterials) {
    const qty = parseFloat(rm.qty) || 0;
    const rate = parseFloat(rm.rate) || 0;
    totalRmCost += (qty * rate);
  }

  let totalExpenses = 0;
  for (const exp of expenses) {
    totalExpenses += (parseFloat(exp.amount) || 0);
  }

  let scrapRecovery = 0;
  for (const bp of byProducts) {
    const qty = parseFloat(bp.qty) || 0;
    const rate = parseFloat(bp.rate) || 0;
    scrapRecovery += (qty * rate);
  }

  const fgTotalCost = Math.max(0, Math.round(((totalRmCost + totalExpenses) - scrapRecovery) * 100) / 100);
  const fgUnitCost = fgProducedQty > 0 ? Math.round((fgTotalCost / fgProducedQty) * 100) / 100 : fgTotalCost;

  const itemsJson = JSON.stringify({
    rawMaterials,
    expenses,
    byProducts,
    fgProducedQty,
    fgUnitCost,
    scrapRecovery
  }).replace(/'/g, "''");

  // 1. Save ManufacturingOrder in SQLite
  await prisma.$executeRawUnsafe(`
    INSERT INTO "ManufacturingOrder" (
      "id", "companyId", "vchNo", "date", "bomId", "bomName",
      "fgItemCode", "fgItemName", "fgProducedQty", "fgUnit",
      "totalRmCost", "totalExpenses", "scrapRecovery", "fgTotalCost", "fgUnitCost",
      "status", "sourceGodown", "targetGodown", "narration", "itemsJson"
    ) VALUES (
      '${id}', '${companyId}', '${vchNo}', '${date}', ${bomId ? `'${bomId}'` : 'NULL'}, '${bomName}',
      '${fgItemCode}', '${fgItemName}', ${fgProducedQty}, '${fgUnit}',
      ${totalRmCost}, ${totalExpenses}, ${scrapRecovery}, ${fgTotalCost}, ${fgUnitCost},
      'COMPLETED', '${sourceGodown}', '${targetGodown}', '${narration}', '${itemsJson}'
    );
  `);

  // 2. Decrement Raw Material Stock in SQLite Item table
  for (const rm of rawMaterials) {
    if (rm.itemCode) {
      const rmQty = parseFloat(rm.qty) || 0;
      if (rmQty > 0) {
        await prisma.item.updateMany({
          where: { itemCode: String(rm.itemCode) },
          data: { openingStock: { decrement: rmQty } }
        }).catch(() => {});
      }
    }
  }

  // 3. Increment Finished Good Stock in SQLite Item table & update cost
  if (fgItemCode) {
    await prisma.item.updateMany({
      where: { itemCode: String(fgItemCode) },
      data: { openingStock: { increment: fgProducedQty } }
    }).catch(() => {});
  }

  // 4. Increment Scrap / By-Product Stock in SQLite Item table (if itemCode provided)
  for (const bp of byProducts) {
    if (bp.itemCode) {
      const bpQty = parseFloat(bp.qty) || 0;
      if (bpQty > 0) {
        await prisma.item.updateMany({
          where: { itemCode: String(bp.itemCode) },
          data: { openingStock: { increment: bpQty } }
        }).catch(() => {});
      }
    }
  }

  // 5. WhatsApp Management Alert (Optional)
  if (data.sendWhatsApp && data.managerPhone) {
    try {
      const msg = `*🏭 BUSYSYNC PRODUCTION COMPLETED*\n` +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `*Voucher No:* ${vchNo}\n` +
        `*Date:* ${date}\n` +
        `*Recipe (BOM):* ${bomName || 'Ad-hoc Assembly'}\n` +
        `*Finished Good:* ${fgItemName}\n` +
        `*Quantity Produced:* ${fgProducedQty} ${fgUnit}\n` +
        `*Landed Unit Cost:* ₹${fgUnitCost.toLocaleString('en-IN')}\n` +
        `*Total Batch Cost:* ₹${fgTotalCost.toLocaleString('en-IN')}\n` +
        `*Raw Material Cost:* ₹${totalRmCost.toLocaleString('en-IN')}\n` +
        `*Overhead/Labour:* ₹${totalExpenses.toLocaleString('en-IN')}\n` +
        (scrapRecovery > 0 ? `*Scrap Realization:* -₹${scrapRecovery.toLocaleString('en-IN')}\n` : '') +
        `━━━━━━━━━━━━━━━━━━━━\n` +
        `*Target Warehouse:* ${targetGodown}\n` +
        `*Status:* 🟢 Inwarded to Active Stock`;

      await whatsappService.sendTextMessage(data.managerPhone, msg);
    } catch (waErr) {
      console.warn('[ManufacturingService] WhatsApp alert skipped:', waErr.message);
    }
  }

  return {
    success: true,
    id,
    vchNo,
    fgTotalCost,
    fgUnitCost,
    fgProducedQty,
    scrapRecovery
  };
}

/**
 * Autocomplete items from Item table
 */
async function getInventoryItems(query = '') {
  const cleanQ = (query || '').trim();
  const where = cleanQ
    ? {
        OR: [
          { name: { contains: cleanQ } },
          { itemCode: { contains: cleanQ } }
        ]
      }
    : {};

  const items = await prisma.item.findMany({
    where,
    select: {
      id: true,
      itemCode: true,
      name: true,
      parentGrp: true,
      openingStock: true,
      hsnCode: true
    },
    take: 50,
    orderBy: { name: 'asc' }
  });

  return items;
}

/**
 * Get Company Info for Printable Job Card / Production Slip
 */
async function getCompanyInfo() {
  const company = await prisma.company.findFirst({
    where: { companyCode: { not: 'DEMO_CORP' } },
    select: {
      id: true,
      name: true,
      companyCode: true,
      address: true,
      gstin: true,
      industryType: true
    }
  }).catch(() => null);

  return company || {
    name: 'BusySync Business',
    companyCode: '',
    address: '',
    gstin: ''
  };
}

/**
 * Manufacturing KPI Dashboard Overview
 */
async function getOverview(companyId = '') {
  await ensureTables();
  const resolvedId = await resolvePrimaryCompanyCode(prisma, companyId);
  const cleanComp = (resolvedId || '').trim().replace(/'/g, "''");
  const whereClause = cleanComp && cleanComp !== 'ALL' ? `WHERE "companyId" = '${cleanComp}'` : '';

  const totalRunsRes = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*) as count, SUM(fgProducedQty) as totalFg, SUM(fgTotalCost) as totalCost
    FROM "ManufacturingOrder"
    ${whereClause};
  `).catch(() => [{ count: 0, totalFg: 0, totalCost: 0 }]);

  const bomCountRes = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*) as count FROM "ManufacturingBOM"
    ${whereClause};
  `).catch(() => [{ count: 0 }]);

  const recentOrders = await getProductionOrders(companyId);

  return {
    totalProductionRuns: Number(totalRunsRes[0]?.count || 0),
    totalFgProduced: Number(totalRunsRes[0]?.totalFg || 0),
    totalManufacturingCost: Number(totalRunsRes[0]?.totalCost || 0),
    activeBomCount: Number(bomCountRes[0]?.count || 0),
    recentOrders: recentOrders.slice(0, 10)
  };
}

module.exports = {
  ensureTables,
  getBOMs,
  getBOMById,
  saveBOM,
  cloneBOM,
  deleteBOM,
  getProductionOrders,
  createProductionOrder,
  getInventoryItems,
  checkStockAvailability,
  getCompanyInfo,
  getOverview
};

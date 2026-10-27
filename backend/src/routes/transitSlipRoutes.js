const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { resolveParty } = require('../utils/dashboardHelper');

const SLIPS_FILE = path.join(__dirname, '../../data/transit_slips.json');

function ensureSlipsFile() {
  const dir = path.dirname(SLIPS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(SLIPS_FILE)) fs.writeFileSync(SLIPS_FILE, JSON.stringify([]), 'utf8');
}

function readSavedSlips() {
  ensureSlipsFile();
  try {
    const raw = fs.readFileSync(SLIPS_FILE, 'utf8');
    return JSON.parse(raw) || [];
  } catch (err) {
    console.error('[TransitSlip] Error reading slips history:', err);
    return [];
  }
}

function writeSavedSlips(slips) {
  ensureSlipsFile();
  fs.writeFileSync(SLIPS_FILE, JSON.stringify(slips.slice(0, 200), null, 2), 'utf8');
}

let tableEnsured = false;

async function ensureTransitSlipTable() {
  if (tableEnsured) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "TransitSlip" (
        "id" TEXT PRIMARY KEY,
        "slipNo" TEXT UNIQUE NOT NULL,
        "date" TEXT NOT NULL,
        "salesmanName" TEXT,
        "salesmanPhone" TEXT,
        "vehicleNo" TEXT,
        "vehicleCapacityKg" REAL DEFAULT 2500,
        "estWeightKg" REAL DEFAULT 0,
        "notes" TEXT,
        "enableMaps" INTEGER DEFAULT 1,
        "enablePayments" INTEGER DEFAULT 1,
        "enableBatchNumber" INTEGER DEFAULT 1,
        "totalBills" INTEGER DEFAULT 0,
        "grandTotalQty" REAL DEFAULT 0,
        "grandTotalAmt" REAL DEFAULT 0,
        "totalCashToCollect" REAL DEFAULT 0,
        "billsJson" TEXT NOT NULL,
        "loadingSheetJson" TEXT,
        "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Safely add enableBatchNumber column if upgrading existing table
    try {
      await prisma.$executeRawUnsafe(`ALTER TABLE "TransitSlip" ADD COLUMN "enableBatchNumber" INTEGER DEFAULT 1;`);
    } catch {}

    // Auto-migrate any slips from JSON file if table is currently empty
    try {
      const countRes = await prisma.$queryRawUnsafe(`SELECT COUNT(*) as cnt FROM "TransitSlip"`);
      const count = Number(countRes[0]?.cnt || 0);
      if (count === 0 && fs.existsSync(SLIPS_FILE)) {
        const legacySlips = readSavedSlips();
        for (const s of legacySlips) {
          if (!s.slipNo) continue;
          await prisma.$executeRawUnsafe(`
            INSERT OR IGNORE INTO "TransitSlip" (
              "id", "slipNo", "date", "salesmanName", "salesmanPhone", "vehicleNo",
              "vehicleCapacityKg", "estWeightKg", "notes", "enableMaps", "enablePayments", "enableBatchNumber",
              "totalBills", "grandTotalQty", "grandTotalAmt", "totalCashToCollect",
              "billsJson", "loadingSheetJson", "createdAt", "updatedAt"
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `,
            s.id || `TS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            s.slipNo,
            s.date || new Date().toISOString().slice(0, 10),
            s.salesmanName || '',
            s.salesmanPhone || '',
            s.vehicleNo || '',
            Number(s.vehicleCapacityKg) || 2500,
            Number(s.estWeightKg) || 0,
            s.notes || '',
            s.enableMaps !== false ? 1 : 0,
            s.enablePayments !== false ? 1 : 0,
            s.enableBatchNumber !== false ? 1 : 0,
            Number(s.totalBills) || (s.bills ? s.bills.length : 0),
            Number(s.grandTotalQty) || 0,
            Number(s.grandTotalAmt) || 0,
            Number(s.totalCashToCollect) || 0,
            JSON.stringify(s.bills || []),
            JSON.stringify(s.loadingSheet || []),
            s.createdAt || new Date().toISOString(),
            s.createdAt || new Date().toISOString()
          );
        }
      }
    } catch (migErr) {
      console.warn('[TransitSlip] Migration note:', migErr.message);
    }

    tableEnsured = true;
  } catch (err) {
    console.error('[TransitSlip] Failed to ensure database table:', err);
  }
}

async function getSlipsFromDb() {
  await ensureTransitSlipTable();
  try {
    const rows = await prisma.$queryRawUnsafe(`
      SELECT * FROM "TransitSlip"
      ORDER BY datetime(createdAt) DESC
      LIMIT 200
    `);

    return rows.map(r => {
      let bills = [];
      let loadingSheet = [];
      try { bills = JSON.parse(r.billsJson || '[]'); } catch {}
      try { loadingSheet = JSON.parse(r.loadingSheetJson || '[]'); } catch {}

      return {
        id: r.id,
        slipNo: r.slipNo,
        date: r.date,
        salesmanName: r.salesmanName || 'Unassigned',
        salesmanPhone: r.salesmanPhone || '',
        vehicleNo: r.vehicleNo || '—',
        vehicleCapacityKg: r.vehicleCapacityKg,
        estWeightKg: r.estWeightKg,
        notes: r.notes || '',
        enableMaps: r.enableMaps === 1 || r.enableMaps === true,
        enablePayments: r.enablePayments === 1 || r.enablePayments === true,
        enableBatchNumber: r.enableBatchNumber === 1 || r.enableBatchNumber === true || r.enableBatchNumber === null || r.enableBatchNumber === undefined,
        totalBills: r.totalBills,
        grandTotalQty: r.grandTotalQty,
        grandTotalAmt: r.grandTotalAmt,
        totalCashToCollect: r.totalCashToCollect,
        bills,
        loadingSheet,
        createdAt: r.createdAt
      };
    });
  } catch (err) {
    console.error('[TransitSlip] Database read error, falling back to JSON:', err);
    return readSavedSlips();
  }
}

async function saveSlipToDb(slip) {
  await ensureTransitSlipTable();
  try {
    await prisma.$executeRawUnsafe(`
      INSERT INTO "TransitSlip" (
        "id", "slipNo", "date", "salesmanName", "salesmanPhone", "vehicleNo",
        "vehicleCapacityKg", "estWeightKg", "notes", "enableMaps", "enablePayments", "enableBatchNumber",
        "totalBills", "grandTotalQty", "grandTotalAmt", "totalCashToCollect",
        "billsJson", "loadingSheetJson", "createdAt", "updatedAt"
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
      ON CONFLICT("slipNo") DO UPDATE SET
        "date" = excluded."date",
        "salesmanName" = excluded."salesmanName",
        "salesmanPhone" = excluded."salesmanPhone",
        "vehicleNo" = excluded."vehicleNo",
        "vehicleCapacityKg" = excluded."vehicleCapacityKg",
        "estWeightKg" = excluded."estWeightKg",
        "notes" = excluded."notes",
        "enableMaps" = excluded."enableMaps",
        "enablePayments" = excluded."enablePayments",
        "enableBatchNumber" = excluded."enableBatchNumber",
        "totalBills" = excluded."totalBills",
        "grandTotalQty" = excluded."grandTotalQty",
        "grandTotalAmt" = excluded."grandTotalAmt",
        "totalCashToCollect" = excluded."totalCashToCollect",
        "billsJson" = excluded."billsJson",
        "loadingSheetJson" = excluded."loadingSheetJson",
        "updatedAt" = datetime('now')
    `,
      slip.id,
      slip.slipNo,
      slip.date,
      slip.salesmanName || '',
      slip.salesmanPhone || '',
      slip.vehicleNo || '',
      Number(slip.vehicleCapacityKg) || 2500,
      Number(slip.estWeightKg) || 0,
      slip.notes || '',
      slip.enableMaps !== false ? 1 : 0,
      slip.enablePayments !== false ? 1 : 0,
      slip.enableBatchNumber !== false ? 1 : 0,
      Number(slip.totalBills) || 0,
      Number(slip.grandTotalQty) || 0,
      Number(slip.grandTotalAmt) || 0,
      Number(slip.totalCashToCollect) || 0,
      JSON.stringify(slip.bills || []),
      JSON.stringify(slip.loadingSheet || [])
    );
  } catch (err) {
    console.error('[TransitSlip] Database save error:', err);
  }

  // Backup to JSON file
  try {
    const slips = readSavedSlips().filter(s => s.id !== slip.id && s.slipNo !== slip.slipNo);
    slips.unshift(slip);
    writeSavedSlips(slips);
  } catch {}
}

async function deleteSlipFromDb(id) {
  await ensureTransitSlipTable();
  try {
    await prisma.$executeRawUnsafe(`DELETE FROM "TransitSlip" WHERE id = ? OR slipNo = ?`, id, id);
  } catch (err) {
    console.error('[TransitSlip] Database delete error:', err);
  }
  try {
    let slips = readSavedSlips();
    slips = slips.filter(s => s.id !== id && s.slipNo !== id);
    writeSavedSlips(slips);
  } catch {}
}

async function updateStopStatusInDb(slipId, billId, statusData) {
  await ensureTransitSlipTable();
  const rows = await prisma.$queryRawUnsafe(`SELECT * FROM "TransitSlip" WHERE id = ? OR slipNo = ? LIMIT 1`, slipId, slipId);
  if (!rows || rows.length === 0) return null;

  const row = rows[0];
  let bills = [];
  try { bills = JSON.parse(row.billsJson || '[]'); } catch {}

  const bill = bills.find(b => b.id === billId || String(b.id) === String(billId));
  if (bill) {
    bill.deliveryStatus = statusData.deliveryStatus || bill.deliveryStatus || 'DELIVERED';
    if (statusData.paymentCollected !== undefined) bill.paymentCollected = Number(statusData.paymentCollected) || 0;
    if (statusData.paymentMode) bill.paymentMode = statusData.paymentMode;
    if (statusData.deliveryNotes !== undefined) bill.deliveryNotes = statusData.deliveryNotes;
    bill.updatedAt = new Date().toISOString();
  }

  await prisma.$executeRawUnsafe(`
    UPDATE "TransitSlip"
    SET "billsJson" = ?, "updatedAt" = datetime('now')
    WHERE id = ?
  `, JSON.stringify(bills), row.id);

  let loadingSheet = [];
  try { loadingSheet = JSON.parse(row.loadingSheetJson || '[]'); } catch {}

  const updatedSlip = {
    ...row,
    bills,
    loadingSheet
  };

  // Sync to json backup
  try {
    let slips = readSavedSlips();
    const idx = slips.findIndex(s => s.id === row.id || s.slipNo === row.slipNo);
    if (idx !== -1) {
      slips[idx].bills = bills;
      writeSavedSlips(slips);
    }
  } catch {}

  return updatedSlip;
}

/**
 * GET /api/transit-slip/bills
 * Fetches sales vouchers formatted for the transit slip generator.
 */
router.get('/bills', async (req, res) => {
  try {
    const { date, startDate, endDate, financialYearId, companyId, search } = req.query;

    const toUtcDayStart = (dateStr) => new Date(dateStr + 'T00:00:00+05:30');
    const toUtcDayEnd = (dateStr) => new Date(dateStr + 'T23:59:59+05:30');

    let where = {
      type: 'SALES'
    };

    if (date) {
      where.date = { gte: toUtcDayStart(date), lte: toUtcDayEnd(date) };
    } else if (startDate || endDate) {
      where.date = {};
      if (startDate) where.date.gte = toUtcDayStart(startDate);
      if (endDate) where.date.lte = toUtcDayEnd(endDate);
    }

    if (financialYearId && financialYearId.toUpperCase() !== 'ALL' && financialYearId !== 'null' && financialYearId !== 'undefined') {
      where.financialYearId = financialYearId;
    } else if (companyId && companyId !== 'all' && companyId !== 'ALL' && companyId !== 'null' && companyId !== 'undefined') {
      const fys = await prisma.financialYear.findMany({
        where: { companyId: String(companyId) },
        select: { id: true }
      });
      if (fys.length > 0) {
        where.financialYearId = { in: fys.map(f => f.id) };
      }
    }

    let vouchers = await prisma.voucher.findMany({
      where,
      orderBy: [{ date: 'desc' }, { id: 'desc' }],
      take: 400,
      include: {
        items: true,
        posSettlement: true
      }
    });

    // Fallback if 0 records with strict FY constraint
    if (vouchers.length === 0 && where.financialYearId) {
      const fallbackWhere = { ...where };
      delete fallbackWhere.financialYearId;
      vouchers = await prisma.voucher.findMany({
        where: fallbackWhere,
        orderBy: [{ date: 'desc' }, { id: 'desc' }],
        take: 400,
        include: {
          items: true,
          posSettlement: true
        }
      });
    }

    // Resolve accounts for party name, address, and mobile number
    const allAccountCodes = [...new Set(
      vouchers.flatMap(v => [v.accountCode, v.accountCode2].filter(Boolean))
    )];

    let accountMap = new Map();
    if (allAccountCodes.length > 0) {
      const accounts = await prisma.account.findMany({
        where: { masterCode: { in: allAccountCodes } },
        select: { masterCode: true, name: true, address: true, mobileNo: true, parentGrp: true }
      });
      accounts.forEach(a => accountMap.set(a.masterCode, a));
    }

    // Resolve item codes to fetch real item names and units
    const allItemCodes = [...new Set(
      vouchers.flatMap(v => (v.items || []).map(i => i.itemCode).filter(Boolean))
    )];

    let itemMap = new Map();
    if (allItemCodes.length > 0) {
      const items = await prisma.item.findMany({
        where: { itemCode: { in: allItemCodes } },
        select: { itemCode: true, name: true, taxCategory: true, mfgData: true, optField2: true, caseSize: true }
      });
      items.forEach(i => itemMap.set(i.itemCode, i));
    }

    // Enrich vouchers with items and real voucher payment/settlement data
    let formattedBills = vouchers.map(v => {
      const party = resolveParty(v, accountMap);
      const partyName = party.name || v.partyName || 'Cash Customer';
      
      const rawAddress = (v.address && v.address.trim()) || (party.address && party.address.trim()) || '';
      const rawMobile = (v.mobileNo && v.mobileNo.trim()) || (party.mobileNo && party.mobileNo.trim()) || '';

      const items = (v.items || []).map(item => {
        const itemInfo = itemMap.get(item.itemCode);
        const itemName = itemInfo?.name || item.itemName || 'General Item';
        const qty = Math.abs(item.qty || 0);
        const caseSize = itemInfo?.caseSize || (itemInfo?.optField2 ? parseFloat(itemInfo.optField2) : null) || null;
        return {
          id: item.id,
          itemCode: item.itemCode,
          itemName,
          qty,
          amount: item.amount || 0,
          batchNumber: item.batchNumber || null,
          caseSize: caseSize && !isNaN(caseSize) && caseSize > 0 ? caseSize : null,
          mfgData: itemInfo?.mfgData || null
        };
      });

      const totalQty = items.reduce((sum, itm) => sum + itm.qty, 0);

      // Formatted item summary string e.g., "Item A - 10 (2 Cs), Item B - 5"
      const itemsFormatted = items.map(i => {
        let details = [];
        if (i.caseSize && i.caseSize > 0) {
          const fullCases = Math.floor(i.qty / i.caseSize);
          const loose = Math.round((i.qty % i.caseSize) * 100) / 100;
          if (fullCases > 0 && loose > 0) {
            details.push(`${fullCases} Cs + ${loose} Ls`);
          } else if (fullCases > 0) {
            details.push(`${fullCases} Cs`);
          } else if (loose > 0) {
            details.push(`${loose} Ls`);
          }
        }
        if (i.batchNumber) details.push(`B: ${i.batchNumber}`);
        const extra = details.length > 0 ? ` (${details.join(', ')})` : '';
        return `${i.itemName} - ${i.qty}${extra}`;
      });
      const itemsSummary = itemsFormatted.join(', ');

      // Payment & Voucher Settlement Calculation
      const ac1 = accountMap.get(v.accountCode);
      const isCashAccount = (ac1 && (ac1.masterCode === '1' || ac1.parentGrp === 'Cash-in-hand' || /cash/i.test(ac1.name))) || (partyName && /^cash\b/i.test(partyName.trim()));
      const isBankAccount = ac1 && (ac1.parentGrp === 'Bank Accounts' || /bank|sbi|hdfc|icici|axis|paytm|kotak|pnb/i.test(ac1.name));

      const pos = v.posSettlement;
      const posCash = pos ? (Number(pos.cashAmt) || 0) : 0;
      const posCheque = pos ? (Number(pos.chequeAmt) || 0) : 0;
      const posDigital = pos ? ((Number(pos.ccAmt1) || 0) + (Number(pos.ccAmt2) || 0) + (Number(pos.ccAmt3) || 0)) : 0;
      const posTotal = posCash + posCheque + posDigital;
      const settledAmt = Number(v.settledAmt) || 0;
      const totalAmt = Number(v.totalAmt) || 0;

      let paidAmt = 0;
      if (isCashAccount || isBankAccount) {
        paidAmt = totalAmt;
      } else {
        paidAmt = Math.min(totalAmt, Math.max(settledAmt, posTotal));
      }
      const pendingAmt = Math.max(0, Math.round((totalAmt - paidAmt) * 100) / 100);

      let voucherPaymentStatus = 'UNPAID';
      let inferredPaymentMode = 'COD';
      if (pendingAmt <= 0 && totalAmt > 0) {
        voucherPaymentStatus = 'PAID';
        if (posDigital > 0) inferredPaymentMode = 'PAID (UPI/CARD)';
        else if (posCheque > 0) inferredPaymentMode = 'PAID (CHEQUE)';
        else if (isBankAccount) inferredPaymentMode = 'PAID (BANK)';
        else inferredPaymentMode = 'PAID (CASH)';
      } else if (paidAmt > 0 && pendingAmt > 0) {
        voucherPaymentStatus = 'PARTIAL';
        inferredPaymentMode = 'PARTIAL';
      } else {
        voucherPaymentStatus = 'UNPAID';
        inferredPaymentMode = 'COD';
      }

      const defaultPaymentMode = pendingAmt <= 0 ? 'PAID' : 'COD';
      const defaultToCollect = pendingAmt <= 0 ? 0 : pendingAmt;

      return {
        id: v.id,
        vchNo: v.vchNo || `VCH-${v.id}`,
        vchCode: v.vchCode,
        date: v.date,
        partyName,
        address: rawAddress || '—',
        mobileNo: rawMobile || '—',
        totalAmt: v.totalAmt || 0,
        paidAmt,
        pendingAmt,
        voucherPaymentStatus, // 'PAID' | 'PARTIAL' | 'UNPAID'
        inferredPaymentMode,  // 'PAID (CASH)' | 'PAID (BANK)' | 'PAID (UPI/CARD)' | 'PAID (CHEQUE)' | 'PARTIAL' | 'COD'
        defaultPaymentMode,   // 'PAID' | 'COD'
        defaultToCollect,     // 0 if paid, else pendingAmt
        posSettlement: pos ? {
          cashAmt: posCash,
          chequeAmt: posCheque,
          ccAmt: posDigital
        } : null,
        totalQty: totalQty > 0 ? Math.round(totalQty * 100) / 100 : 1, // Fallback to 1 if whole bill without discrete items
        itemCount: items.length,
        items,
        itemsSummary: itemsSummary || 'Standard Sale Goods - 1'
      };
    });

    // Optional Search filter
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      formattedBills = formattedBills.filter(b => 
        (b.partyName && b.partyName.toLowerCase().includes(q)) ||
        (b.vchNo && b.vchNo.toLowerCase().includes(q)) ||
        (b.mobileNo && b.mobileNo.toLowerCase().includes(q)) ||
        (b.address && b.address.toLowerCase().includes(q)) ||
        (b.itemsSummary && b.itemsSummary.toLowerCase().includes(q))
      );
    }

    res.json({
      success: true,
      count: formattedBills.length,
      bills: formattedBills
    });
  } catch (error) {
    console.error('[TransitSlip] Bills fetch error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/transit-slip/history
 * Get previously saved transit slips from database.
 */
router.get('/history', async (req, res) => {
  try {
    const slips = await getSlipsFromDb();
    res.json({ success: true, count: slips.length, slips });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/transit-slip/history
 * Save a newly generated transit slip into SQLite database for future retrieval, delivery tracking, and auditing.
 */
router.post('/history', async (req, res) => {
  try {
    const {
      slipNo,
      date,
      salesmanName,
      salesmanPhone,
      vehicleNo,
      vehicleCapacityKg,
      estWeightKg,
      notes,
      enableMaps = true,
      enablePayments = true,
      enableBatchNumber = true,
      bills,
      loadingSheet,
      totalBills,
      grandTotalQty,
      grandTotalAmt,
      totalCashToCollect
    } = req.body;
    
    if (!bills || !Array.isArray(bills) || bills.length === 0) {
      return res.status(400).json({ success: false, error: 'At least one bill must be included in the transit slip.' });
    }

    const currentSlips = await getSlipsFromDb();
    const newSlip = {
      id: `TS-${Date.now()}`,
      slipNo: slipNo || `TS-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(currentSlips.length + 1).padStart(3, '0')}`,
      date: date || new Date().toISOString().slice(0, 10),
      salesmanName: salesmanName || 'Unassigned',
      salesmanPhone: salesmanPhone || '',
      vehicleNo: vehicleNo || '—',
      vehicleCapacityKg: vehicleCapacityKg || 2500,
      estWeightKg: estWeightKg || 0,
      notes: notes || '',
      enableMaps: enableMaps !== false,
      enablePayments: enablePayments !== false,
      enableBatchNumber: enableBatchNumber !== false,
      bills,
      loadingSheet: loadingSheet || [],
      totalBills: totalBills || bills.length,
      grandTotalQty: grandTotalQty || bills.reduce((acc, b) => acc + (b.totalQty || 0), 0),
      grandTotalAmt: grandTotalAmt || bills.reduce((acc, b) => acc + (b.totalAmt || 0), 0),
      totalCashToCollect: totalCashToCollect || 0,
      createdAt: new Date().toISOString()
    };

    await saveSlipToDb(newSlip);

    res.json({ success: true, slip: newSlip });
  } catch (error) {
    console.error('[TransitSlip] Save error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/transit-slip/history/:id
 * Delete a past transit slip from SQLite database and backup.
 */
router.delete('/history/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await deleteSlipFromDb(id);
    res.json({ success: true, message: 'Transit slip removed' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/transit-slip/salesmen
 * Get list of known salesman names and recent vehicle numbers from database history.
 */
router.get('/salesmen', async (req, res) => {
  try {
    const slips = await getSlipsFromDb();
    const recentSalesmen = [...new Set(slips.map(s => s.salesmanName).filter(Boolean))];
    const recentVehicles = [...new Set(slips.map(s => s.vehicleNo).filter(v => v && v !== '—'))];

    res.json({
      success: true,
      salesmen: recentSalesmen,
      vehicles: recentVehicles
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/transit-slip/pdf
 * Generate and download official Transit Slip PDF document directly
 */
router.post('/pdf', async (req, res) => {
  try {
    const slipData = req.body;
    if (!slipData) {
      return res.status(400).json({ success: false, error: 'Slip data is required' });
    }

    const { generateTransitSlipPdf } = require('../services/transitSlipPdfService');
    const { pdfBuffer, filename } = await generateTransitSlipPdf(slipData);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.end(pdfBuffer);
  } catch (error) {
    console.error('[TransitSlip] PDF download error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/transit-slip/whatsapp-send
 * Send transit manifest & attached official PDF strictly via BusySync Internal WhatsApp Engine
 */
const whatsappService = require('../services/whatsappService');

router.post('/whatsapp-send', async (req, res) => {
  try {
    const { phone, message, type = 'TRANSIT_SLIP', attachPdf = false, slip = null } = req.body;
    if (!phone || !message) {
      return res.status(400).json({ success: false, error: 'Phone and message are required' });
    }

    const cleanPhone = String(phone).replace(/\D/g, '');
    const targetPhone = cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone;

    // Generate Transit Slip PDF attachment if requested
    let mediaPath = null;
    let isTempPdf = false;
    if (attachPdf && slip) {
      try {
        const { generateTransitSlipPdf } = require('../services/transitSlipPdfService');
        const pdfRes = await generateTransitSlipPdf(slip);
        if (pdfRes && pdfRes.pdfPath && fs.existsSync(pdfRes.pdfPath)) {
          mediaPath = pdfRes.pdfPath;
          isTempPdf = true;
        }
      } catch (pdfErr) {
        console.error('[TransitSlip] Failed to generate PDF attachment for WhatsApp:', pdfErr.message);
      }
    }

    // Check if internal WhatsApp client is ready and connected
    const isConnected = whatsappService && whatsappService.status === 'CONNECTED' && !!whatsappService.client;

    if (isConnected) {
      try {
        let result;
        if (mediaPath) {
          const docCaption = `📄 *TRANSIT SLIP & DISPATCH MANIFEST*\nSlip No: *${slip?.slipNo || 'TS-DISPATCH'}*\nVehicle: *${slip?.vehicleNo || '—'}* | Date: *${slip?.date || new Date().toISOString().slice(0, 10)}*\n👤 Salesman: ${slip?.salesmanName || '—'}`;
          
          // Send official PDF document with header caption
          result = await whatsappService.sendMediaMessage(targetPhone, mediaPath, docCaption, type);

          // Follow up with complete text manifest message so recipient has all stops, addresses, and loading summary
          if (message && message.trim()) {
            await new Promise(r => setTimeout(r, 1200));
            await whatsappService.sendMessage(targetPhone, message, type).catch(textErr => {
              console.warn('[TransitSlip] Text manifest follow-up dispatch warning:', textErr.message);
            });
          }
        } else {
          result = await whatsappService.sendMessage(targetPhone, message, type);
        }

        // Clean up temporary generated PDF file after direct dispatch (safe delayed cleanup)
        if (isTempPdf && mediaPath && fs.existsSync(mediaPath)) {
          setTimeout(() => {
            try { if (fs.existsSync(mediaPath)) fs.unlinkSync(mediaPath); } catch {}
          }, 10000);
        }

        return res.json({
          success: true,
          method: mediaPath ? 'internal_whatsapp_media' : 'internal_whatsapp',
          status: 'SENT',
          pdfAttached: !!mediaPath,
          recipient: targetPhone,
          result
        });
      } catch (sendErr) {
        console.warn('[TransitSlip] Direct send failed, queuing into BusySync internal outbox:', sendErr.message);
      }
    }

    // If client is not connected or direct send encountered temporary error, enqueue in offline queue
    try {
      const queuedMsg = await whatsappService.queueOfflineMessage({
        phone: targetPhone,
        message,
        mediaUrl: mediaPath || null,
        type,
        options: { source: 'TRANSIT_SLIP', pdfAttached: !!mediaPath }
      });
      return res.json({
        success: true,
        method: 'internal_whatsapp_queued',
        queued: true,
        status: 'QUEUED',
        pdfAttached: !!mediaPath,
        recipient: targetPhone,
        queueId: queuedMsg?.id,
        info: mediaPath
          ? 'Transit Slip message and PDF document queued into BusySync internal WhatsApp outbox. Will dispatch automatically once session connects.'
          : 'Message queued into BusySync internal WhatsApp outbox. Will dispatch automatically once session connects.'
      });
    } catch (queueErr) {
      console.error('[TransitSlip] Failed to queue into internal WhatsApp:', queueErr.message);
      return res.status(500).json({
        success: false,
        error: 'BusySync internal WhatsApp engine error: ' + queueErr.message
      });
    }
  } catch (error) {
    console.error('[TransitSlip] WhatsApp send error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/transit-slip/notify-customer
 * Notify customer strictly via BusySync Internal WhatsApp Engine
 */
router.post('/notify-customer', async (req, res) => {
  try {
    const {
      phone,
      partyName,
      vchNo,
      salesmanName,
      vehicleNo,
      totalQty,
      amount,
      shopName,
      shopPhone,
      enablePayments = true,
      paymentMode,
      voucherPaymentStatus,
      paidAmt,
      pendingAmt,
      inferredPaymentMode
    } = req.body;
    if (!phone) {
      return res.status(400).json({ success: false, error: 'Customer phone number is required' });
    }

    const cleanPhone = String(phone).replace(/\D/g, '');
    const targetPhone = cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone;

    let msg = `*🚚 DELIVERY DISPATCH ALERT*\n\n`;
    msg += `Namaskar *${partyName || 'Customer'}*,\n`;
    msg += `Your order under Bill No. *${vchNo || '—'}* has been dispatched for delivery.\n\n`;
    if (salesmanName) msg += `👤 *Salesman:* ${salesmanName}\n`;
    if (vehicleNo) msg += `🚛 *Vehicle No:* ${vehicleNo}\n`;
    if (totalQty) msg += `📦 *Total Qty:* ${totalQty}\n`;
    
    if (enablePayments) {
      if (paymentMode === 'PAID' || voucherPaymentStatus === 'PAID') {
        const modeLabel = inferredPaymentMode ? ` (${inferredPaymentMode})` : '';
        msg += `💰 *Payment Status:* Paid in Full${modeLabel} (₹0 Due) ✅\n`;
      } else if (voucherPaymentStatus === 'PARTIAL' || (paidAmt > 0 && amount > 0)) {
        msg += `💰 *Payment Status:* Partially Paid (₹${paidAmt} paid in bill)\n`;
        msg += `💰 *Balance Due on Delivery:* ₹${amount || pendingAmt}\n`;
      } else if (paymentMode === 'CREDIT') {
        msg += `💰 *Payment Status:* Credit (Khata)\n`;
      } else if (amount) {
        msg += `💰 *Cash on Delivery (COD):* ₹${amount}\n`;
      }
    }
    
    msg += `\nThank you for your business!\n`;
    msg += `*${shopName || 'Agri Business Center'}* ${shopPhone ? `(Ph: ${shopPhone})` : ''}`;

    const isConnected = whatsappService && whatsappService.status === 'CONNECTED' && !!whatsappService.client;

    if (isConnected) {
      try {
        const result = await whatsappService.sendMessage(targetPhone, msg, 'CUSTOMER_DISPATCH_ALERT');
        return res.json({
          success: true,
          method: 'internal_whatsapp',
          status: 'SENT',
          partyName,
          recipient: targetPhone,
          result
        });
      } catch (sendErr) {
        console.warn('[TransitSlip] Direct send failed for customer alert, queuing into internal outbox:', sendErr.message);
      }
    }

    // Queue into offline queue
    try {
      const queuedMsg = await whatsappService.queueOfflineMessage({
        phone: targetPhone,
        message: msg,
        customerName: partyName,
        type: 'CUSTOMER_DISPATCH_ALERT',
        options: { source: 'TRANSIT_SLIP_DISPATCH_ALERT' }
      });
      return res.json({
        success: true,
        method: 'internal_whatsapp_queued',
        queued: true,
        status: 'QUEUED',
        partyName,
        recipient: targetPhone,
        queueId: queuedMsg?.id,
        info: 'Alert queued into BusySync internal WhatsApp outbox'
      });
    } catch (queueErr) {
      console.error('[TransitSlip] Failed to queue customer notification:', queueErr.message);
      return res.status(500).json({
        success: false,
        error: 'BusySync internal WhatsApp engine error: ' + queueErr.message
      });
    }
  } catch (error) {
    console.error('[TransitSlip] Customer notify error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PUT /api/transit-slip/history/:id/delivery-status
 * Update status of individual delivery stops in a saved transit slip
 */
router.put('/history/:id/delivery-status', async (req, res) => {
  try {
    const { id } = req.params;
    const { billId, deliveryStatus, paymentCollected, paymentMode, deliveryNotes } = req.body;

    const updatedSlip = await updateStopStatusInDb(id, billId, {
      deliveryStatus,
      paymentCollected,
      paymentMode,
      deliveryNotes
    });

    if (!updatedSlip) {
      return res.status(404).json({ success: false, error: 'Transit slip not found' });
    }

    res.json({ success: true, slip: updatedSlip });
  } catch (error) {
    console.error('[TransitSlip] Update status error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;

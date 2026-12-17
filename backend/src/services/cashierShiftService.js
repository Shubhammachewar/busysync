'use strict';

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

let tablesInitialized = false;

async function ensureTables() {
  if (tablesInitialized) return;
  try {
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
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "idx_cashier_shift_counter" ON "CashierRegisterSession"("counterNo", "companyCode", "status");`).catch(() => {});
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "idx_cashier_shift_opened" ON "CashierRegisterSession"("openedAt");`).catch(() => {});
    tablesInitialized = true;
  } catch (err) {
    console.error('[CashierShiftService] Error ensuring tables:', err.message);
  }
}

class CashierShiftService {
  /**
   * Ensures internal database table is ready
   */
  async ensureTables() {
    return ensureTables();
  }

  /**
   * Retrieves the currently open shift session for a counter or cashier
   */
  async getCurrentSession(counterNo = 'Counter 1', companyCode = '') {
    await ensureTables();
    try {
      const targetCode = await resolvePrimaryCompanyCode(prisma, companyCode);
      const rows = await prisma.$queryRawUnsafe(
        `SELECT * FROM "CashierRegisterSession" 
         WHERE "counterNo" = ? AND (? = '' OR "companyCode" = ?) AND "status" = 'OPEN' 
         ORDER BY "openedAt" DESC LIMIT 1`,
        counterNo, targetCode, targetCode
      );
      if (rows && rows.length > 0) {
        return this.computeLiveTotals(rows[0]);
      }
      return null;
    } catch (err) {
      console.error('[CashierShiftService] getCurrentSession error:', err.message);
      return null;
    }
  }

  /**
   * Computes live sales totals from Vouchers created since session opened
   */
  async computeLiveTotals(session) {
    if (!session) return null;
    try {
      const openedAt = new Date(session.openedAt);

      // Company isolation: scope queries to company financial years
      let companyFilter = {};
      if (session.companyCode) {
        const comp = await prisma.company.findFirst({
          where: { companyCode: session.companyCode },
          select: { id: true }
        });
        if (comp) {
          companyFilter = { financialYear: { companyId: comp.id } };
        }
      }
      
      // Calculate sales vouchers entered during this shift
      const sales = await prisma.voucher.findMany({
        where: {
          date: { gte: openedAt },
          type: { in: ['SALES', 'SALE'] },
          ...companyFilter
        },
        select: {
          totalAmt: true,
          settledAmt: true,
          instType: true,
          accountCode: true,
          accountCode2: true,
          partyName: true,
          posSettlement: true
        }
      });

      let liveCash = 0;
      let liveUpi = 0;
      let liveCard = 0;
      let liveCredit = 0;

      for (const s of sales) {
        const amt = Number(s.totalAmt) || 0;
        const mode = (s.instType || '').toUpperCase();

        if (s.posSettlement) {
          const cash = Number(s.posSettlement.cashAmt || 0);
          const cheque = Number(s.posSettlement.chequeAmt || 0);
          const digital = (Number(s.posSettlement.ccAmt1 || 0)) +
                          (Number(s.posSettlement.ccAmt2 || 0)) +
                          (Number(s.posSettlement.ccAmt3 || 0));
          const credit = Math.max(0, amt - (cash + cheque + digital));

          liveCash += cash;
          liveUpi += digital;
          liveCredit += credit;
        } else {
          const isCash = (s.accountCode === '1' || s.accountCode2 === '1' || String(s.partyName || '').toLowerCase().trim() === 'cash' || mode.includes('CASH'));
          const settled = Math.min(amt, Math.max(0, Number(s.settledAmt || 0)));

          if (isCash) {
            liveCash += amt;
          } else if (settled > 0) {
            liveCash += settled;
            liveCredit += Math.max(0, amt - settled);
          } else if (mode.includes('UPI') || mode.includes('PAYTM') || mode.includes('GPAY') || mode.includes('PHONEPE')) {
            liveUpi += amt;
          } else if (mode.includes('CARD') || mode.includes('DEBIT') || mode.includes('CREDIT CARD')) {
            liveCard += amt;
          } else {
            // Unsettled credit sale to customer
            liveCredit += amt;
          }
        }
      }

      // Calculate cash receipt collections entered during this shift (Account 1 = Cash in Busy)
      const receipts = await prisma.voucher.findMany({
        where: {
          date: { gte: openedAt },
          type: { in: ['RECEIPT', 'PAYMENT_RECEIVED'] },
          OR: [
            { accountCode: '1' },
            { accountCode2: '1' }
          ],
          ...companyFilter
        },
        select: { totalAmt: true }
      });
      const liveReceipts = receipts.reduce((acc, r) => acc + (Number(r.totalAmt) || 0), 0);

      const openingCash = Number(session.openingCash) || 0;
      const cashExpenses = Number(session.cashExpenses) || 0;
      const bankVaultDrop = Number(session.bankVaultDrop) || 0;
      
      const expectedCash = (openingCash + liveCash + liveReceipts) - (cashExpenses + bankVaultDrop);

      return {
        ...session,
        cashSales: Math.round(liveCash * 100) / 100,
        upiSales: Math.round(liveUpi * 100) / 100,
        cardSales: Math.round(liveCard * 100) / 100,
        creditSales: Math.round(liveCredit * 100) / 100,
        cashReceivedOnLedger: Math.round(liveReceipts * 100) / 100,
        totalSales: Math.round((liveCash + liveUpi + liveCard + liveCredit) * 100) / 100,
        expectedCash: Math.round(expectedCash * 100) / 100
      };
    } catch (err) {
      console.warn('[CashierShiftService] computeLiveTotals fallback:', err.message);
      return session;
    }
  }

  /**
   * Opens a new Cashier shift session
   */
  async openSession(data = {}) {
    await ensureTables();
    const {
      cashierName = 'Cashier',
      counterNo = 'Counter 1',
      openingCash = 0,
      notes = '',
      companyCode = ''
    } = data;

    const targetCode = await resolvePrimaryCompanyCode(prisma, companyCode);

    // Check if an open session already exists on this counter
    const existing = await this.getCurrentSession(counterNo, targetCode);
    if (existing) {
      throw new Error(`Counter ${counterNo} already has an active open session started by ${existing.cashierName} at ${new Date(existing.openedAt).toLocaleTimeString()}`);
    }

    const id = `SHIFT_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const openedAt = new Date().toISOString();

    await prisma.$executeRawUnsafe(
      `INSERT INTO "CashierRegisterSession" (
        id, cashierName, counterNo, openedAt, openingCash, status, notes, companyCode, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?)`,
      id, cashierName, counterNo, openedAt, Number(openingCash) || 0, notes || 'Counter Shift Opened', targetCode, openedAt, openedAt
    );

    return {
      success: true,
      message: `Shift opened for ${cashierName} on ${counterNo} with opening float ₹${openingCash}`,
      session: {
        id,
        cashierName,
        counterNo,
        openedAt,
        openingCash: Number(openingCash) || 0,
        status: 'OPEN'
      }
    };
  }

  /**
   * Closes the session and computes cashier excess/shortage
   */
  async closeSession(sessionId, payload = {}) {
    await ensureTables();
    if (!sessionId) throw new Error('Session ID is required');

    let targetSession = null;
    if (sessionId) {
      const rows = await prisma.$queryRawUnsafe(
        `SELECT * FROM "CashierRegisterSession" WHERE id = ? LIMIT 1`,
        sessionId
      );
      if (rows && rows.length > 0) {
        targetSession = await this.computeLiveTotals(rows[0]);
      }
    }
    if (!targetSession) {
      targetSession = await this.getCurrentSession(payload.counterNo || 'Counter 1', await resolvePrimaryCompanyCode(prisma, payload.companyCode));
    }

    if (!targetSession) throw new Error(`Active session ${sessionId} not found`);

    const actualCashInDrawer = Number(payload.actualCashInDrawer) || 0;
    const cashExpenses = Number(payload.cashExpenses !== undefined ? payload.cashExpenses : (targetSession.cashExpenses || 0));
    const bankVaultDrop = Number(payload.bankVaultDrop !== undefined ? payload.bankVaultDrop : (targetSession.bankVaultDrop || 0));
    const notes = payload.notes || 'Shift closed at counter';

    const openingCash = Number(targetSession.openingCash) || 0;
    const liveCash = Number(targetSession.cashSales) || 0;
    const liveReceipts = Number(targetSession.cashReceivedOnLedger) || 0;
    const expectedCash = Math.round(((openingCash + liveCash + liveReceipts) - (cashExpenses + bankVaultDrop)) * 100) / 100;
    const discrepancy = Math.round((actualCashInDrawer - expectedCash) * 100) / 100; // positive = excess, negative = shortage
    const closedAt = new Date().toISOString();

    await prisma.$executeRawUnsafe(
      `UPDATE "CashierRegisterSession" SET
        closedAt = ?,
        cashSales = ?,
        upiSales = ?,
        cardSales = ?,
        creditSales = ?,
        cashReceivedOnLedger = ?,
        cashExpenses = ?,
        bankVaultDrop = ?,
        expectedCash = ?,
        actualCashInDrawer = ?,
        cashDiscrepancy = ?,
        status = 'CLOSED',
        notes = ?,
        updatedAt = ?
      WHERE id = ?`,
      closedAt,
      targetSession?.cashSales || 0,
      targetSession?.upiSales || 0,
      targetSession?.cardSales || 0,
      targetSession?.creditSales || 0,
      targetSession?.cashReceivedOnLedger || 0,
      cashExpenses,
      bankVaultDrop,
      expectedCash,
      actualCashInDrawer,
      discrepancy,
      notes,
      closedAt,
      sessionId
    );

    const zReport = await this.getZReport(sessionId);

    return {
      success: true,
      message: discrepancy === 0 
        ? 'Register balanced perfectly! No excess or shortage.'
        : (discrepancy > 0 
            ? `Register closed with ₹${discrepancy.toFixed(2)} cash EXCESS.` 
            : `Register closed with ₹${Math.abs(discrepancy).toFixed(2)} cash SHORTAGE.`),
      discrepancy,
      zReport
    };
  }

  /**
   * Generates a Day-End Z-Report object and ESC/POS printable receipt text
   */
  async getZReport(sessionId) {
    await ensureTables();
    const rows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "CashierRegisterSession" WHERE id = ? LIMIT 1`,
      sessionId
    );
    if (!rows || rows.length === 0) throw new Error('Session not found');
    const s = rows[0];

    const printSlipText = [
      '========================================',
      '          DAY-END Z-REPORT SLIP         ',
      '         BUSYSYNC RETAIL COUNTER        ',
      '========================================',
      `Session ID:   ${s.id}`,
      `Cashier:      ${s.cashierName}`,
      `Counter:      ${s.counterNo}`,
      `Opened At:    ${new Date(s.openedAt).toLocaleString('en-IN')}`,
      `Closed At:    ${s.closedAt ? new Date(s.closedAt).toLocaleString('en-IN') : 'CURRENT SHIFT'}`,
      '----------------------------------------',
      `Opening Float Cash:      ₹${Number(s.openingCash).toFixed(2)}`,
      `Counter Cash Sales:      ₹${Number(s.cashSales).toFixed(2)}`,
      `UPI / QR Collections:    ₹${Number(s.upiSales).toFixed(2)}`,
      `Card Swipes:             ₹${Number(s.cardSales).toFixed(2)}`,
      `Credit / Udhari Sales:   ₹${Number(s.creditSales).toFixed(2)}`,
      `Ledger Cash Inward:      ₹${Number(s.cashReceivedOnLedger).toFixed(2)}`,
      '----------------------------------------',
      `TOTAL BUSINESS VOLUME:   ₹${(Number(s.cashSales) + Number(s.upiSales) + Number(s.cardSales) + Number(s.creditSales)).toFixed(2)}`,
      '----------------------------------------',
      `Petty Cash Expenses:   - ₹${Number(s.cashExpenses).toFixed(2)}`,
      `Handed to Owner/Vault: - ₹${Number(s.bankVaultDrop).toFixed(2)}`,
      '----------------------------------------',
      `EXPECTED CASH DRAWER:    ₹${Number(s.expectedCash).toFixed(2)}`,
      `ACTUAL CASH COUNTED:     ₹${Number(s.actualCashInDrawer).toFixed(2)}`,
      '----------------------------------------',
      Number(s.cashDiscrepancy) >= 0 
        ? `CASH EXCESS (+):         ₹${Number(s.cashDiscrepancy).toFixed(2)}`
        : `CASH SHORTAGE (-):     - ₹${Math.abs(Number(s.cashDiscrepancy)).toFixed(2)}`,
      '========================================',
      `Status:       ${s.status}`,
      `Audited By:   Admin / Store Manager`,
      '========================================'
    ].join('\n');

    return {
      session: s,
      printableSlip: printSlipText
    };
  }

  /**
   * Shift history listing
   */
  async getSessionHistory(companyCode = '', limit = 50) {
    await ensureTables();
    try {
      const targetCode = await resolvePrimaryCompanyCode(prisma, companyCode);
      const rows = await prisma.$queryRawUnsafe(
        `SELECT * FROM "CashierRegisterSession" 
         WHERE (? = '' OR "companyCode" = ?) 
         ORDER BY "openedAt" DESC LIMIT ?`,
        targetCode, targetCode, Number(limit) || 50
      );
      return rows || [];
    } catch (err) {
      console.error('[CashierShiftService] getSessionHistory error:', err.message);
      return [];
    }
  }
}

module.exports = new CashierShiftService();

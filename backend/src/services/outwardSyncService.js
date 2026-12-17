'use strict';

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { resolvePrimaryCompanyCode } = require('../utils/companyHelper');

let tablesInitialized = false;

async function ensureTables() {
  if (tablesInitialized) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "OutwardSyncQueue" (
        "id" TEXT PRIMARY KEY,
        "entityType" TEXT NOT NULL,
        "action" TEXT NOT NULL,
        "payload" TEXT NOT NULL,
        "targetSystem" TEXT NOT NULL DEFAULT 'BUSY',
        "status" TEXT NOT NULL DEFAULT 'PENDING',
        "companyCode" TEXT NOT NULL,
        "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "idx_outward_queue_status" ON "OutwardSyncQueue"("status");`).catch(() => {});
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "idx_outward_queue_company" ON "OutwardSyncQueue"("companyCode");`).catch(() => {});
    tablesInitialized = true;
  } catch (err) {
    console.error('[OutwardSyncService] Error ensuring tables:', err.message);
  }
}

class OutwardSyncService {
  /**
   * Ensures internal database table is ready
   */
  async ensureTables() {
    return ensureTables();
  }

  /**
   * Enqueues an outward transaction to sync back to the host ERP
   */
  async enqueueOutward(entityType, action, payload, targetSystem = 'BUSY', companyCode = '') {
    await ensureTables();
    const resolvedCode = await resolvePrimaryCompanyCode(prisma, companyCode);
    const id = `OUT_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);

    try {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "OutwardSyncQueue" (
          id, entityType, action, payload, targetSystem, status, companyCode, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, 'PENDING', ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        id, entityType, action, payloadStr, targetSystem, resolvedCode
      );

      console.log(`[OutwardSyncService] Enqueued ${action} ${entityType} for ${targetSystem} (ID: ${id})`);
      return { success: true, queueId: id };
    } catch (err) {
      console.error('[OutwardSyncService] Enqueue error:', err.message);
      return { success: false, error: err.message };
    }
  }

  /**
   * Generates a Tally-compliant XML export for an outward voucher
   */
  generateTallyXml(voucher) {
    const vchDate = new Date(voucher.date || Date.now());
    const tallyDate = `${vchDate.getFullYear()}${String(vchDate.getMonth() + 1).padStart(2, '0')}${String(vchDate.getDate()).padStart(2, '0')}`;

    return [
      '<ENVELOPE>',
      '  <HEADER>',
      '    <TALLYREQUEST>Import Data</TALLYREQUEST>',
      '  </HEADER>',
      '  <BODY>',
      '    <IMPORTDATA>',
      '      <REQUESTDESC>',
      '        <REPORTNAME>Vouchers</REPORTNAME>',
      '      </REQUESTDESC>',
      '      <REQUESTDATA>',
      '        <TALLYMESSAGE xmlns:UDF="TallyUDF">',
      `          <VOUCHER VCHTYPE="${voucher.type === 'RECEIPT' ? 'Receipt' : 'Sales'}" ACTION="Create">`,
      `            <DATE>${tallyDate}</DATE>`,
      `            <VOUCHERNUMBER>${voucher.vchNo || 'POS-001'}</VOUCHERNUMBER>`,
      `            <PARTYLEDGERNAME>${voucher.partyName || 'Cash'}</PARTYLEDGERNAME>`,
      `            <NARRATION>${voucher.narration || 'Synced from BusySync POS'}</NARRATION>`,
      `            <AMOUNT>${voucher.totalAmt || 0}</AMOUNT>`,
      '          </VOUCHER>',
      '        </TALLYMESSAGE>',
      '      </REQUESTDATA>',
      '    </IMPORTDATA>',
      '  </BODY>',
      '</ENVELOPE>'
    ].join('\n');
  }

  /**
   * Retrieves pending outward sync items
   */
  async getQueueStatus(companyCode = '') {
    await ensureTables();
    try {
      const resolvedCode = await resolvePrimaryCompanyCode(prisma, companyCode);
      const items = await prisma.$queryRawUnsafe(
        `SELECT * FROM "OutwardSyncQueue" WHERE (? = '' OR "companyCode" = ?) ORDER BY "createdAt" DESC LIMIT 50`,
        resolvedCode, resolvedCode
      );
      const pendingCount = items.filter(i => i.status === 'PENDING').length;
      const syncedCount = items.filter(i => i.status === 'SYNCED').length;

      return {
        success: true,
        summary: { total: items.length, pending: pendingCount, synced: syncedCount },
        queue: items
      };
    } catch (err) {
      return { success: false, error: err.message, queue: [] };
    }
  }
}

module.exports = new OutwardSyncService();

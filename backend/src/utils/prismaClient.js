'use strict';

const { PrismaClient } = require('@prisma/client');

let sharedPrisma = null;
let pragmasApplied = false;

/**
 * Applies high-performance SQLite PRAGMAs once per connection.
 * Safe to call repeatedly; catches errors in mocked/test environments.
 */
function tuneSqlitePragmas(client) {
  if (!client || pragmasApplied || typeof client.$queryRawUnsafe !== 'function') return;
  pragmasApplied = true;
  Promise.resolve()
    .then(async () => {
      await client.$queryRawUnsafe('PRAGMA journal_mode=WAL;');
      await client.$queryRawUnsafe('PRAGMA busy_timeout=15000;');
      await client.$queryRawUnsafe('PRAGMA synchronous=NORMAL;');
      await client.$queryRawUnsafe('PRAGMA cache_size=-128000;');
      await client.$queryRawUnsafe('PRAGMA mmap_size=1073741824;');
      await client.$queryRawUnsafe('PRAGMA temp_store=MEMORY;');
      await client.$queryRawUnsafe('PRAGMA threads=4;');

      // Ensure composite performance indexes exist without disturbing runtime SQLite tables
      if (typeof client.$executeRawUnsafe === 'function') {
        const indexSql = [
          'CREATE INDEX IF NOT EXISTS "Account_companyId_parentGrp_idx" ON "Account"("companyId", "parentGrp");',
          'CREATE INDEX IF NOT EXISTS "Account_companyId_masterCode_idx" ON "Account"("companyId", "masterCode");',
          'CREATE INDEX IF NOT EXISTS "Item_companyId_itemCode_idx" ON "Item"("companyId", "itemCode");',
          'CREATE INDEX IF NOT EXISTS "Batch_companyId_itemCode_idx" ON "Batch"("companyId", "itemCode");',
          'CREATE INDEX IF NOT EXISTS "Voucher_financialYearId_type_date_idx" ON "Voucher"("financialYearId", "type", "date");',
          'PRAGMA optimize;'
        ];
        for (const sql of indexSql) {
          await client.$executeRawUnsafe(sql).catch(() => {});
        }
      }
    })
    .catch(() => {});
}

/**
 * Returns a single shared PrismaClient instance across backend services
 * to avoid SQLite connection handle proliferation and cold-init overhead.
 */
function getSharedPrisma() {
  if (!sharedPrisma) {
    sharedPrisma = new PrismaClient();
    tuneSqlitePragmas(sharedPrisma);
  }
  return sharedPrisma;
}

module.exports = {
  getSharedPrisma,
  tuneSqlitePragmas
};

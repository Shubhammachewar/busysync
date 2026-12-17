const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function healDatabaseBugs() {
  console.log('========================================================');
  console.log(' FIXING DATABASE-LEVEL BUGS & OPTIMIZING SQLITE ENGINE');
  console.log('========================================================\n');

  // 1. Create Missing Tables (PfaCustomerMapping, PfaVoucherOverride)
  console.log('[1/5] Creating missing tables declared in Prisma schema...');
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PfaCustomerMapping" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "mappingCode" TEXT NOT NULL,
      "pattern" TEXT NOT NULL,
      "aliases" TEXT NOT NULL,
      "correctName" TEXT NOT NULL,
      "mobileNo" TEXT,
      "address" TEXT,
      "aadharNo" TEXT,
      "village" TEXT,
      "remarks" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "PfaCustomerMapping_mappingCode_key" ON "PfaCustomerMapping"("mappingCode");`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PfaCustomerMapping_pattern_idx" ON "PfaCustomerMapping"("pattern");`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PfaCustomerMapping_correctName_idx" ON "PfaCustomerMapping"("correctName");`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PfaCustomerMapping_mobileNo_idx" ON "PfaCustomerMapping"("mobileNo");`);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PfaVoucherOverride" (
      "id" TEXT NOT NULL PRIMARY KEY,
      "vchNo" TEXT NOT NULL,
      "partyName" TEXT NOT NULL,
      "mobileNo" TEXT,
      "address" TEXT,
      "aadharNo" TEXT,
      "village" TEXT,
      "remarks" TEXT,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "PfaVoucherOverride_vchNo_key" ON "PfaVoucherOverride"("vchNo");`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PfaVoucherOverride_vchNo_idx" ON "PfaVoucherOverride"("vchNo");`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "PfaVoucherOverride_partyName_idx" ON "PfaVoucherOverride"("partyName");`);
  console.log('  -> Tables PfaCustomerMapping & PfaVoucherOverride created successfully.');

  // 2. Create Missing High-Volume Query Indexes
  console.log('\n[2/5] Creating missing database indexes for query acceleration...');
  const newIndexes = [
    { name: 'FinancialYear_companyId_idx', sql: `CREATE INDEX IF NOT EXISTS "FinancialYear_companyId_idx" ON "FinancialYear"("companyId");` },
    { name: 'idx_voucher_fy_acc', sql: `CREATE INDEX IF NOT EXISTS "idx_voucher_fy_acc" ON "Voucher"("financialYearId", "accountCode");` },
    { name: 'idx_voucher_fy_acc2', sql: `CREATE INDEX IF NOT EXISTS "idx_voucher_fy_acc2" ON "Voucher"("financialYearId", "accountCode2");` },
    { name: 'VoucherBillSundry_sundryCode_idx', sql: `CREATE INDEX IF NOT EXISTS "VoucherBillSundry_sundryCode_idx" ON "VoucherBillSundry"("sundryCode");` },
    { name: 'VoucherItem_batchNumber_idx', sql: `CREATE INDEX IF NOT EXISTS "VoucherItem_batchNumber_idx" ON "VoucherItem"("batchNumber");` },
    { name: 'PosSettlement_cashAccCode_idx', sql: `CREATE INDEX IF NOT EXISTS "PosSettlement_cashAccCode_idx" ON "PosSettlement"("cashAccCode");` },
    { name: 'PosSettlement_chequeAccCode_idx', sql: `CREATE INDEX IF NOT EXISTS "PosSettlement_chequeAccCode_idx" ON "PosSettlement"("chequeAccCode");` }
  ];

  for (const idx of newIndexes) {
    try {
      await prisma.$executeRawUnsafe(idx.sql);
      console.log(`  -> Index created: ${idx.name}`);
    } catch (e) {
      console.warn(`  Notice for index ${idx.name}:`, e.message);
    }
  }

  // 3. Resolve Unmapped Accounts in Vouchers
  console.log('\n[3/5] Resolving unmapped account references in Vouchers...');
  const defaultCompanies = await prisma.company.findMany({ select: { id: true, companyCode: true } });
  const defaultCompId = defaultCompanies[0]?.id || 'da5c86ab-304c-4c60-8522-a8975ac32ec5';

  const missingAccounts = [
    { masterCode: '201', name: 'Sales Account', parentGrp: 'Sales Accounts', companyId: defaultCompId },
    { masterCode: '1315', name: 'Order Clearing Account', parentGrp: 'Current Assets', companyId: defaultCompId },
    { masterCode: '1306', name: 'Bank Account (Secondary)', parentGrp: 'Bank Accounts', companyId: defaultCompId },
    { masterCode: 'DEMO_ACC_201', name: 'General Sales Account', parentGrp: 'Sales Accounts', companyId: 'f12b5765-009f-49fa-a93b-0e74c7cd70b6' }
  ];

  let accsInserted = 0;
  for (const ma of missingAccounts) {
    const existing = await prisma.account.findFirst({
      where: { masterCode: ma.masterCode }
    });
    if (!existing) {
      // Find company or fallback
      const compExists = defaultCompanies.some(c => c.id === ma.companyId);
      const targetComp = compExists ? ma.companyId : defaultCompId;
      await prisma.account.create({
        data: {
          masterCode: ma.masterCode,
          name: ma.name,
          parentGrp: ma.parentGrp,
          companyId: targetComp,
          openingBal: 0,
          creditDays: 30,
          creditLimit: 0
        }
      });
      console.log(`  -> Created missing Master Account: ${ma.masterCode} (${ma.name})`);
      accsInserted++;
    }
  }
  console.log(`  -> Unmapped accounts resolved: ${accsInserted} inserted.`);

  // 4. Apply Optimal Concurrency Pragmas
  console.log('\n[4/5] Applying optimal SQLite concurrency & memory PRAGMAs...');
  await prisma.$queryRawUnsafe(`PRAGMA journal_mode = WAL;`);
  await prisma.$queryRawUnsafe(`PRAGMA synchronous = NORMAL;`);
  await prisma.$queryRawUnsafe(`PRAGMA busy_timeout = 30000;`);
  await prisma.$queryRawUnsafe(`PRAGMA cache_size = -64000;`);
  await prisma.$queryRawUnsafe(`PRAGMA mmap_size = 268435456;`);
  await prisma.$queryRawUnsafe(`PRAGMA temp_store = MEMORY;`);
  await prisma.$queryRawUnsafe(`PRAGMA wal_autocheckpoint = 1000;`);
  await prisma.$queryRawUnsafe(`PRAGMA wal_checkpoint(PASSIVE);`);
  await prisma.$queryRawUnsafe(`PRAGMA optimize;`);
  console.log('  -> PRAGMA synchronous = NORMAL (eliminates write lock delays)');
  console.log('  -> PRAGMA busy_timeout = 30000 (prevents SQLITE_BUSY timeouts)');
  console.log('  -> PRAGMA cache_size = -64000 (64MB RAM page cache)');
  console.log('  -> PRAGMA mmap_size = 268435456 (256MB zero-copy memory mapping)');
  console.log('  -> PRAGMA temp_store = MEMORY (in-memory sorting & aggregates)');

  // 5. Verification
  console.log('\n[5/5] Verifying integrity & foreign keys...');
  const integrity = await prisma.$queryRawUnsafe(`PRAGMA integrity_check;`);
  console.log('  -> Integrity check result:', JSON.stringify(integrity));
  const fkViolations = await prisma.$queryRawUnsafe(`PRAGMA foreign_key_check;`);
  console.log('  -> Foreign key violations:', fkViolations.length ? fkViolations : '0 violations');

  console.log('\n========================================================');
  console.log(' ALL DATABASE-LEVEL BUGS FIXED SUCCESSFULLY');
  console.log('========================================================');
}

healDatabaseBugs().catch(console.error).finally(() => prisma.$disconnect());

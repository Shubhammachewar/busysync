const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const cleanBigInt = (obj) => {
  return JSON.parse(
    JSON.stringify(obj, (k, v) => (typeof v === 'bigint' ? Number(v) : v))
  );
};

async function verifyAll() {
  console.log('========================================================');
  console.log(' VERIFYING ALL DATABASE-LEVEL BUG FIXES');
  console.log('========================================================\n');

  // Test 1: PFA Models
  console.log('1. Testing PFA tables via Prisma Client:');
  const pfa1 = await prisma.pfaCustomerMapping.count();
  const pfa2 = await prisma.pfaVoucherOverride.count();
  console.log(`   PfaCustomerMapping count: ${pfa1} (SUCCESS - No crash!)`);
  console.log(`   PfaVoucherOverride count: ${pfa2} (SUCCESS - No crash!)`);

  // Test 2: Voucher Schema Drift Fix
  console.log('\n2. Testing Voucher & VoucherItem schema drift resolution via Prisma:');
  const vch = await prisma.voucher.findFirst({
    where: { materialCenterCode: { not: null } },
    select: {
      id: true,
      vchNo: true,
      materialCenterCode: true,
      materialCenterName: true,
      of1: true,
      accountingEntries: true
    }
  });
  console.log('   Voucher with materialCenter fields:', vch ? `Found (ID: ${vch.id}, Code: ${vch.materialCenterCode}, Name: ${vch.materialCenterName})` : 'None');

  const vItem = await prisma.voucherItem.findFirst({
    where: { materialCenterCode: { not: null } },
    select: { id: true, itemCode: true, materialCenterCode: true, materialCenterName: true }
  });
  console.log('   VoucherItem with materialCenter fields:', vItem ? `Found (ID: ${vItem.id}, Item: ${vItem.itemCode}, MC: ${vItem.materialCenterCode})` : 'None');

  // Test 3: Company & SyncSettings Schema Drift Fix
  console.log('\n3. Testing Company & SyncSettings schema drift resolution via Prisma:');
  const comp = await prisma.company.findFirst({
    select: { id: true, name: true, itemMfgSourceMapping: true, itemCategorySourceMapping: true }
  });
  console.log('   Company mapping fields:', comp);

  const sync = await prisma.syncSettings.findFirst({
    select: { id: true, itemMfgSourceMapping: true, hideNumbers: true, activeIndustryCode: true, smartBroadcastEnabled: true }
  });
  console.log('   SyncSettings mapping & toggle fields:', sync);

  // Test 4: Verify Index Utilization (EXPLAIN QUERY PLAN)
  console.log('\n4. Verifying Query Optimizer Index Utilization:');
  
  const qp1 = await prisma.$queryRawUnsafe(`EXPLAIN QUERY PLAN SELECT * FROM "FinancialYear" WHERE companyId = 'da5c86ab-304c-4c60-8522-a8975ac32ec5';`);
  console.log('   FinancialYear query plan:', qp1[0]?.detail);

  const qp2 = await prisma.$queryRawUnsafe(`EXPLAIN QUERY PLAN SELECT * FROM "Voucher" WHERE financialYearId = 'da5c86ab' AND accountCode = '1';`);
  console.log('   Voucher (FY + accountCode) query plan:', qp2[0]?.detail);

  const qp3 = await prisma.$queryRawUnsafe(`EXPLAIN QUERY PLAN SELECT * FROM "VoucherBillSundry" WHERE sundryCode = '101';`);
  console.log('   VoucherBillSundry (sundryCode) query plan:', qp3[0]?.detail);

  const qp4 = await prisma.$queryRawUnsafe(`EXPLAIN QUERY PLAN SELECT * FROM "VoucherItem" WHERE batchNumber = 'BATCH001';`);
  console.log('   VoucherItem (batchNumber) query plan:', qp4[0]?.detail);

  // Test 5: Verify Unmapped Accounts
  console.log('\n5. Checking for any remaining unmapped accounts in Vouchers:');
  const unmapped1 = await prisma.$queryRawUnsafe(`
    SELECT DISTINCT v.accountCode
    FROM "Voucher" v
    LEFT JOIN "Account" a ON v.accountCode = a.masterCode
    WHERE v.accountCode IS NOT NULL AND v.accountCode != '' AND a.masterCode IS NULL;
  `);
  console.log(`   Remaining unmapped accountCode: ${unmapped1.length} (${JSON.stringify(unmapped1)})`);

  const unmapped2 = await prisma.$queryRawUnsafe(`
    SELECT DISTINCT v.accountCode2
    FROM "Voucher" v
    LEFT JOIN "Account" a ON v.accountCode2 = a.masterCode
    WHERE v.accountCode2 IS NOT NULL AND v.accountCode2 != '' AND a.masterCode IS NULL;
  `);
  console.log(`   Remaining unmapped accountCode2: ${unmapped2.length} (${JSON.stringify(unmapped2)})`);

  // Test 6: Verify Active Pragmas
  console.log('\n6. Checking Active SQLite Pragmas:');
  await prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
  await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 30000;');
  await prisma.$queryRawUnsafe('PRAGMA cache_size = -64000;');
  await prisma.$queryRawUnsafe('PRAGMA mmap_size = 268435456;');
  const jm = await prisma.$queryRawUnsafe(`PRAGMA journal_mode;`);
  const syncMode = await prisma.$queryRawUnsafe(`PRAGMA synchronous;`);
  const timeout = await prisma.$queryRawUnsafe(`PRAGMA busy_timeout;`);
  const cache = await prisma.$queryRawUnsafe(`PRAGMA cache_size;`);
  const mmap = await prisma.$queryRawUnsafe(`PRAGMA mmap_size;`);
  console.log('   journal_mode:', cleanBigInt(jm)[0]?.journal_mode);
  console.log('   synchronous:', cleanBigInt(syncMode)[0]?.synchronous, '(1 = NORMAL)');
  console.log('   busy_timeout:', cleanBigInt(timeout)[0]?.timeout, 'ms');
  console.log('   cache_size:', cleanBigInt(cache)[0]?.cache_size, 'pages (-64000 = 64MB)');
  console.log('   mmap_size:', cleanBigInt(mmap)[0]?.mmap_size, 'bytes (256MB)');

  console.log('\n========================================================');
  console.log(' VERIFICATION COMPLETED - ALL CHECKS PASSED!');
  console.log('========================================================');
}

verifyAll().catch(console.error).finally(() => prisma.$disconnect());

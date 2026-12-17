const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Helper to convert BigInts to Number/String for JSON printing
const cleanBigInt = (obj) => {
  return JSON.parse(
    JSON.stringify(obj, (k, v) => (typeof v === 'bigint' ? Number(v) : v))
  );
};

async function deepAudit() {
  console.log('====================================================');
  console.log(' BUSYSYNC DEEP DATABASE-LEVEL FORENSIC AUDIT');
  console.log('====================================================\n');

  // 1. Pragmas & SQLite Connection Performance
  console.log('--- 1. SQLITE PRAGMAS & CONCURRENCY SETTINGS ---');
  const journalMode = await prisma.$queryRawUnsafe(`PRAGMA journal_mode;`);
  const busyTimeout = await prisma.$queryRawUnsafe(`PRAGMA busy_timeout;`);
  const synchronous = await prisma.$queryRawUnsafe(`PRAGMA synchronous;`);
  const walAutoCheckpoint = await prisma.$queryRawUnsafe(`PRAGMA wal_autocheckpoint;`);
  const cacheSize = await prisma.$queryRawUnsafe(`PRAGMA cache_size;`);
  const mmapSize = await prisma.$queryRawUnsafe(`PRAGMA mmap_size;`);

  console.log('PRAGMA journal_mode:', cleanBigInt(journalMode));
  console.log('PRAGMA busy_timeout:', cleanBigInt(busyTimeout));
  console.log('PRAGMA synchronous:', cleanBigInt(synchronous));
  console.log('PRAGMA wal_autocheckpoint:', cleanBigInt(walAutoCheckpoint));
  console.log('PRAGMA cache_size:', cleanBigInt(cacheSize));
  console.log('PRAGMA mmap_size:', cleanBigInt(mmapSize));

  // 2. Unmapped Account Codes in Vouchers
  console.log('\n--- 2. UNMAPPED ACCOUNT CODES IN VOUCHERS ---');
  const unmapped = await prisma.$queryRawUnsafe(`
    SELECT DISTINCT v.accountCode, COUNT(*) as voucherCount, MAX(v.partyName) as sampleParty
    FROM "Voucher" v
    LEFT JOIN "Account" a ON v.accountCode = a.masterCode
    WHERE v.accountCode IS NOT NULL AND v.accountCode != '' AND a.masterCode IS NULL
    GROUP BY v.accountCode;
  `);
  console.log('Unmapped accountCode in Vouchers:', cleanBigInt(unmapped));

  const unmapped2 = await prisma.$queryRawUnsafe(`
    SELECT DISTINCT v.accountCode2, COUNT(*) as voucherCount, MAX(v.partyName) as sampleParty
    FROM "Voucher" v
    LEFT JOIN "Account" a ON v.accountCode2 = a.masterCode
    WHERE v.accountCode2 IS NOT NULL AND v.accountCode2 != '' AND a.masterCode IS NULL
    GROUP BY v.accountCode2;
  `);
  console.log('Unmapped accountCode2 in Vouchers:', cleanBigInt(unmapped2));

  // 3. Voucher & VoucherItem Data Anomalies
  console.log('\n--- 3. DATA ANOMALIES & POLARITY CORRUPTION ---');
  const voucherAnomalies = await prisma.$queryRawUnsafe(`
    SELECT 
      COUNT(CASE WHEN totalAmt IS NULL THEN 1 END) as nullTotalAmt,
      COUNT(CASE WHEN totalAmt < 0 THEN 1 END) as negativeTotalAmt,
      COUNT(CASE WHEN date IS NULL THEN 1 END) as nullDate,
      COUNT(CASE WHEN strftime('%Y', date) < '2000' THEN 1 END) as ancientDates,
      COUNT(CASE WHEN strftime('%Y', date) > '2035' THEN 1 END) as futuristicDates,
      COUNT(CASE WHEN vchCode IS NULL OR trim(vchCode) = '' THEN 1 END) as blankVchCode
    FROM "Voucher";
  `);
  console.log('Voucher Anomalies:', cleanBigInt(voucherAnomalies[0]));

  const itemAnomalies = await prisma.$queryRawUnsafe(`
    SELECT 
      COUNT(CASE WHEN qty IS NULL THEN 1 END) as nullQty,
      COUNT(CASE WHEN amount IS NULL THEN 1 END) as nullAmount,
      COUNT(CASE WHEN voucherId IS NULL THEN 1 END) as nullVoucherId,
      COUNT(CASE WHEN itemCode IS NULL OR trim(itemCode) = '' THEN 1 END) as blankItemCode
    FROM "VoucherItem";
  `);
  console.log('VoucherItem Anomalies:', cleanBigInt(itemAnomalies[0]));

  // Check if blank itemCode VoucherItems exist
  const blankItemItems = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*) as count FROM "VoucherItem" WHERE itemCode IS NULL OR trim(itemCode) = '';
  `);
  console.log('VoucherItems with blank itemCode:', cleanBigInt(blankItemItems[0]));

  // Check if itemCode in VoucherItem is missing from Item table
  const unmappedItems = await prisma.$queryRawUnsafe(`
    SELECT COUNT(DISTINCT vi.itemCode) as distinctMissingItemCodes, COUNT(*) as totalVoucherItemsMissingItem
    FROM "VoucherItem" vi
    LEFT JOIN "Item" i ON vi.itemCode = i.itemCode
    WHERE vi.itemCode IS NOT NULL AND vi.itemCode != '' AND i.itemCode IS NULL;
  `);
  console.log('VoucherItems referencing itemCode NOT in Item table:', cleanBigInt(unmappedItems[0]));

  // 4. Broken Foreign Keys in SQLite
  console.log('\n--- 4. BROKEN / CORRUPTED FOREIGN KEYS ---');
  const fkViolations = await prisma.$queryRawUnsafe(`PRAGMA foreign_key_check;`);
  console.log('PRAGMA foreign_key_check:', cleanBigInt(fkViolations));

  // 5. Schema Comparison: Prisma Schema vs SQLite Table Info
  console.log('\n--- 5. PRISMA SCHEMA VS SQLITE REALITY ---');
  const tables = await prisma.$queryRawUnsafe(`
    SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%';
  `);
  console.log(`Tables in DB (${tables.length}):`, tables.map(t => t.name).join(', '));

  // Check columns for crucial tables
  for (const t of ['Account', 'Voucher', 'Item', 'VoucherItem', 'Company', 'FinancialYear', 'SyncSettings']) {
    const cols = await prisma.$queryRawUnsafe(`PRAGMA table_info("${t}");`);
    console.log(`\nColumns in [${t}] (${cols.length}):`);
    console.log(cols.map(c => `${c.name} (${c.type}${c.notnull ? ' NOT NULL' : ''}${c.dflt_value ? ' DEFAULT ' + c.dflt_value : ''})`).join(', '));
  }

  // 6. Missing Indexes on Foreign Keys / High Frequency Filters
  console.log('\n--- 6. HIGH FREQUENCY QUERY INDEX AUDIT ---');
  const indexList = await prisma.$queryRawUnsafe(`
    SELECT tbl_name, name, sql FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%';
  `);
  const indexesByTable = {};
  for (const idx of indexList) {
    if (!indexesByTable[idx.tbl_name]) indexesByTable[idx.tbl_name] = [];
    indexesByTable[idx.tbl_name].push(idx.name);
  }
  
  console.log('Indexes for FinancialYear:', indexesByTable['FinancialYear']);
  console.log('Indexes for PosSettlement:', indexesByTable['PosSettlement']);
  console.log('Indexes for VoucherBillSundry:', indexesByTable['VoucherBillSundry']);
  console.log('Indexes for VoucherItem:', indexesByTable['VoucherItem']);
  console.log('Indexes for Voucher:', indexesByTable['Voucher']);
  console.log('Indexes for Account:', indexesByTable['Account']);
  console.log('Indexes for Item:', indexesByTable['Item']);

  console.log('\n====================================================');
  console.log(' DEEP AUDIT COMPLETED');
  console.log('====================================================');
}

deepAudit().catch(console.error).finally(() => prisma.$disconnect());

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "VoucherBillSundry" (
      "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      "voucherId" INTEGER NOT NULL,
      "sundryCode" TEXT,
      "name" TEXT,
      "rate" REAL DEFAULT 0,
      "amount" REAL NOT NULL DEFAULT 0,
      "financialYearId" TEXT NOT NULL,
      "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "VoucherBillSundry_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher" ("id") ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "VoucherBillSundry_voucherId_idx" ON "VoucherBillSundry"("voucherId");`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "VoucherBillSundry_financialYearId_idx" ON "VoucherBillSundry"("financialYearId");`);
  console.log('✅ VoucherBillSundry table and indexes created successfully!');
}

main().then(() => process.exit(0)).catch(err => {
  console.error('Error creating table:', err);
  process.exit(1);
});

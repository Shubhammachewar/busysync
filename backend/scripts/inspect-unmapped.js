const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function inspectUnmapped() {
  console.log('--- INSPECTING UNMAPPED VOUCHER ACCOUNTS ---');
  const v1 = await prisma.voucher.findMany({
    where: { accountCode: { in: ['1315', '201'] } },
    select: { id: true, vchNo: true, type: true, date: true, partyName: true, accountCode: true, accountCode2: true, financialYearId: true }
  });
  console.log('Vouchers with accountCode in [1315, 201]:', v1);

  const v2 = await prisma.voucher.findMany({
    where: { accountCode2: { in: ['1306', '201', 'DEMO_ACC_201'] } },
    select: { id: true, vchNo: true, type: true, date: true, partyName: true, accountCode: true, accountCode2: true, financialYearId: true }
  });
  console.log('\nVouchers with accountCode2 in [1306, 201, DEMO_ACC_201]:', v2.slice(0, 10));

  // Check if account 201 or 1315 or 1306 exist in BUSY or if they were deleted/renamed
  const accs = await prisma.account.findMany({
    where: {
      OR: [
        { masterCode: { in: ['1315', '201', '1306', 'DEMO_ACC_201'] } },
        { name: { contains: 'ZAURI' } },
        { name: { contains: 'Harish' } }
      ]
    }
  });
  console.log('\nMatching accounts found:', accs);
}

inspectUnmapped().catch(console.error).finally(() => prisma.$disconnect());

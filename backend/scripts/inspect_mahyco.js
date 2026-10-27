const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const BusyReader = require('../src/services/busyReader');
const path = require('path');

async function inspect() {
  const v = await prisma.voucher.findFirst({
    where: { 
      OR: [
        { vchNo: { contains: '260001135386' } },
        { refBillNo: { contains: '260001135386' } }
      ]
    },
    include: { items: true, billSundries: true, financialYear: true }
  });

  if (!v) {
    console.log('Voucher not found in DB with 260001135386! Searching all vouchers with MAHYCO...');
    const mList = await prisma.voucher.findMany({
      where: { partyName: { contains: 'MAHYCO' } },
      take: 5,
      select: { id: true, vchNo: true, refBillNo: true, partyName: true, totalAmt: true }
    });
    console.log('Sample Mahyco vouchers:', mList);
    return;
  }

  console.log('Voucher found in DB:');
  console.log(`ID: ${v.id}, vchNo: ${v.vchNo}, refBillNo: ${v.refBillNo}, partyName: ${v.partyName}, totalAmt: ${v.totalAmt}`);
  console.log('Items in DB:', v.items);
  console.log('BillSundries in DB:', v.billSundries);

  // Check MDB
  const reader = new BusyReader('C:\\Busy Data');
  const password = process.env.BUSY_MDB_PASSWORD || 'ILoveMyINDIA';
  const yrNum = v.financialYear.folderName.replace(/\D/g, '');
  const mdbPath = path.join(v.financialYear.path, `db${yrNum}.bds`);
  const rawCode = v.vchCode.includes('-') ? v.vchCode.split('-')[0] : v.vchCode;

  const tran2 = await reader.queryMdb(
    mdbPath,
    `SELECT t2.RecType, t2.MasterCode1, t2.Value1, t2.Value2, t2.Value3, m.Name, m.PrintName, m.MasterType 
     FROM Tran2 AS t2 
     LEFT JOIN Master1 AS m ON t2.MasterCode1 = m.Code 
     WHERE t2.VchCode = ${rawCode}`,
    password,
    true
  );
  console.log('\nAll Tran2 rows in Access MDB:');
  console.log(tran2);
}

inspect()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

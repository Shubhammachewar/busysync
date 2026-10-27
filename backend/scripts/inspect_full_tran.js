const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const BusyReader = require('../src/services/busyReader');
const path = require('path');

async function inspect() {
  const v = await prisma.voucher.findUnique({
    where: { id: 21243872 },
    include: { financialYear: true }
  });

  const reader = new BusyReader('C:\\Busy Data');
  const password = process.env.BUSY_MDB_PASSWORD || 'ILoveMyINDIA';
  const yrNum = v.financialYear.folderName.replace(/\D/g, '');
  const mdbPath = path.join(v.financialYear.path, `db${yrNum}.bds`);
  const rawCode = v.vchCode.includes('-') ? v.vchCode.split('-')[0] : v.vchCode;

  // Let's get all columns of Tran2 for this voucher
  const tran2Cols = await reader.queryMdb(
    mdbPath,
    `SELECT * FROM Tran2 WHERE VchCode = ${rawCode}`,
    password,
    true
  );
  console.log('Tran2 Full Columns:');
  console.log(tran2Cols);

  // Let's check Tran1 for this voucher
  const tran1Cols = await reader.queryMdb(
    mdbPath,
    `SELECT * FROM Tran1 WHERE VchCode = ${rawCode}`,
    password,
    true
  );
  console.log('\nTran1 Full Columns:');
  console.log(tran1Cols);
}

inspect().catch(console.error).finally(() => prisma.$disconnect());

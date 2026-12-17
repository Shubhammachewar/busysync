'use strict';

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const BusyReader = require('../src/services/busyReader');
const { getDefaultBusyDataFolder, getDefaultBusyPassword } = require('../src/config/appConfig');
const path = require('path');

async function syncBillSundries() {
  console.log('🚀 Starting Bill Sundry Sync across Financial Years...');
  const reader = new BusyReader(getDefaultBusyDataFolder());
  const password = getDefaultBusyPassword();

  const fys = await prisma.financialYear.findMany();
  console.log(`Found ${fys.length} Financial Years in database.`);

  let grandTotal = 0;

  for (const fy of fys) {
    const yrNum = fy.folderName.replace(/\D/g, ''); // e.g. "12025" or "12026"
    const mdbPath = path.join(fy.path, `db${yrNum}.bds`);

    console.log(`\nChecking FY: ${fy.folderName} (MDB: ${mdbPath})`);
    const fs = require('fs');
    if (!fs.existsSync(mdbPath)) {
      console.warn(`File not found: ${mdbPath}, skipping.`);
      continue;
    }

    // 1. Fetch Bill Sundry Masters (MasterType = 9)
    let sundryMasters = [];
    try {
      sundryMasters = await reader.queryMdb(mdbPath, 'SELECT Code, Name, PrintName FROM Master1 WHERE MasterType = 9', password, true);
    } catch (e) {
      console.error(`Error querying Master1 for sundries in ${fy.folderName}:`, e.message);
    }

    const sundryMap = new Map();
    (sundryMasters || []).forEach(m => {
      const code = String(m.Code);
      const name = (m.PrintName || m.Name || '').trim();
      if (code && name) sundryMap.set(code, name);
    });
    console.log(`Loaded ${sundryMap.size} Bill Sundry master definitions.`);

    // 2. Fetch all vouchers in DB for this FY to map vchCode -> id
    const vouchers = await prisma.voucher.findMany({
      where: { financialYearId: fy.id },
      select: { id: true, vchCode: true }
    });

    const vchMap = new Map();
    vouchers.forEach(v => {
      // vchCode in DB may be "1" or "1-fyid"
      const rawCode = v.vchCode.includes('-') ? v.vchCode.split('-')[0] : v.vchCode;
      vchMap.set(rawCode, v.id);
      vchMap.set(v.vchCode, v.id);
    });
    console.log(`Found ${vouchers.length} vouchers in DB for FY ${fy.folderName}.`);

    // 3. Query Tran2 WHERE RecType = 3 (Bill Sundries)
    let sundryRows = [];
    try {
      sundryRows = await reader.queryMdb(
        mdbPath,
        'SELECT VchCode, MasterCode1, Value1, Value2, Value3 FROM Tran2 WHERE RecType = 3',
        password,
        true
      );
    } catch (e) {
      console.error(`Error querying Tran2 RecType=3 in ${fy.folderName}:`, e.message);
      continue;
    }

    console.log(`Found ${sundryRows.length} Bill Sundry rows in Access MDB.`);

    // 4. Delete existing sundry rows for this FY to prevent duplicates
    await prisma.voucherBillSundry.deleteMany({ where: { financialYearId: fy.id } });

    // 5. Build inserts
    const inserts = [];
    for (const row of sundryRows) {
      const vcStr = String(row.VchCode || '');
      const vchId = vchMap.get(vcStr);
      if (!vchId) continue;

      const scStr = String(row.MasterCode1 || '');
      const sName = sundryMap.get(scStr) || `Sundry ${scStr}`;
      const rate = Number(row.Value1) || 0;
      const amt = Number(row.Value3) || 0;

      inserts.push({
        voucherId: vchId,
        sundryCode: scStr,
        name: sName,
        rate: rate,
        amount: amt,
        financialYearId: fy.id
      });
    }

    // 6. Batch insert in chunks of 500
    const CHUNK_SIZE = 500;
    let fyInserted = 0;
    for (let i = 0; i < inserts.length; i += CHUNK_SIZE) {
      const chunk = inserts.slice(i, i + CHUNK_SIZE);
      const res = await prisma.voucherBillSundry.createMany({ data: chunk });
      fyInserted += res.count;
    }

    console.log(`✅ Successfully synced ${fyInserted} Bill Sundry records for ${fy.folderName}.`);
    grandTotal += fyInserted;
  }

  console.log(`\n🎉 Bill Sundry Sync Complete! Total records inserted: ${grandTotal}`);
}

syncBillSundries().then(() => process.exit(0)).catch(err => {
  console.error('Fatal sync error:', err);
  process.exit(1);
});

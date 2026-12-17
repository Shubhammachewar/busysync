const { PrismaClient } = require('@prisma/client');
const BusyReaderService = require('../src/services/busyReader');
const { getDefaultBusyDataFolder } = require('../src/config/appConfig');
const { resolvePrimaryCompanyCode } = require('../src/utils/companyHelper');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();
const reader = new BusyReaderService();

async function run() {
  console.log('--- Syncing Item HSN Code, Tax Category & Batch Numbers ---');
  const dataFolder = getDefaultBusyDataFolder();
  const companyCode = process.argv[2] || await resolvePrimaryCompanyCode(prisma);
  const compDir = path.join(dataFolder, companyCode);
  const fyDbs = fs.existsSync(compDir)
    ? fs.readdirSync(compDir).filter(f => /^db\d+\.(bds|mdb)$/i.test(f)).sort((a, b) => (parseInt(b.replace(/\D/g, ''), 10) || 0) - (parseInt(a.replace(/\D/g, ''), 10) || 0))
    : [];
  const mdbPath = fyDbs[0] ? path.join(compDir, fyDbs[0]) : path.join(compDir, 'db.bds');
  const mdb2025Path = fyDbs[1] ? path.join(compDir, fyDbs[1]) : mdbPath;

  // 1. Fetch Item HSN & Tax Category
  try {
    const sql = `
      SELECT m.Code, m.HSNCode, tc.Name AS TaxCatName
      FROM Master1 AS m LEFT JOIN Master1 AS tc ON m.CM8 = tc.Code
      WHERE m.MasterType = 6
    `;
    const rows = await reader.queryMdb(mdbPath, sql, '', true);
    console.log(`Found ${rows.length} items in Busy Master1.`);

    let updatedCount = 0;
    for (const r of rows) {
      const code = r.Code ? r.Code.toString() : '';
      if (!code) continue;
      const hsn = (r.HSNCode || '').trim();
      const taxCat = (r.TaxCatName || '').trim();

      await prisma.item.updateMany({
        where: { itemCode: code },
        data: {
          hsnCode: hsn || null,
          taxCategory: taxCat || null
        }
      });
      updatedCount++;
    }
    console.log(`Successfully updated ${updatedCount} items with HSN and Tax Category.`);
  } catch (err) {
    console.error('Error syncing items HSN & Tax:', err);
  }

  // 2. Fetch and Backfill Tran3 Batch Numbers for VoucherItems
  for (const p of [mdbPath, mdb2025Path]) {
    try {
      console.log(`Querying Tran3 batches from ${path.basename(p)}...`);
      const t3SQL = `
        SELECT t3.VchCode, t3.MasterCode1, t3.[No] AS batchNo, t3.DueDate AS expiryDate
        FROM Tran3 AS t3
        WHERE t3.RecType = 2 AND t3.[No] IS NOT NULL
      `;
      const t3Rows = await reader.queryMdb(p, t3SQL, '', true);
      console.log(`Found ${t3Rows.length} batch rows in ${path.basename(p)}.`);

      const fyId = p.includes('12026') ? '12c9ac7a-bccc-4088-be3a-00a511cb9ee3' : 'd5f790a5-ad59-478c-a0ff-1a8dbea6d472';

      let batchUpdated = 0;
      for (const b of t3Rows) {
        const bNo = (b.batchNo || '').toString().trim();
        if (!bNo) continue;
        const vchCode = `${b.VchCode}-${fyId}`;
        const itemCode = b.MasterCode1 ? b.MasterCode1.toString() : '';
        const exp = b.expiryDate ? new Date(b.expiryDate) : null;

        const vch = await prisma.voucher.findUnique({
          where: { vchCode },
          select: { id: true }
        });
        if (!vch) continue;

        const res = await prisma.voucherItem.updateMany({
          where: {
            voucherId: vch.id,
            itemCode: itemCode
          },
          data: {
            batchNumber: bNo,
            expiryDate: exp
          }
        });
        batchUpdated += res.count;
      }
      console.log(`Updated ${batchUpdated} VoucherItem records with batch & expiry from ${path.basename(p)}.`);
    } catch (err) {
      console.error(`Error backfilling batches from ${p}:`, err.message);
    }
  }

  await prisma.$disconnect();
  console.log('--- Sync Completed ---');
}

run();

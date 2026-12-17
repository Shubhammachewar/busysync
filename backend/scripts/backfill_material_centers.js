const { PrismaClient } = require('../backend/node_modules/@prisma/client');
const BusyReaderService = require('../backend/src/services/busyReader');
const { getDefaultBusyDataFolder, getDefaultBusyPassword } = require('../backend/src/config/appConfig');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();

async function backfill() {
  console.log('[Backfill] Starting Material Centre data population...');

  // 1. Check companies
  const companies = await prisma.company.findMany();
  console.log(`[Backfill] Found ${companies.length} companies.`);

  const dataFolder = getDefaultBusyDataFolder();
  const busyPassword = getDefaultBusyPassword();
  const reader = new BusyReaderService(dataFolder);

  for (const comp of companies) {
    const compCode = comp.companyCode;
    console.log(`[Backfill] Processing ${compCode} (${comp.name})...`);

    // Try reading live BDS first
    let mcs = [];
    const compDir = path.join(dataFolder, compCode);
    const fyFiles = fs.existsSync(compDir)
      ? fs.readdirSync(compDir).filter(f => /^db\d+\.(bds|mdb)$/i.test(f)).sort((a, b) => (parseInt(b.replace(/\D/g, ''), 10) || 0) - (parseInt(a.replace(/\D/g, ''), 10) || 0))
      : [];
    const bdsLatest = fyFiles.length > 0 ? path.join(compDir, fyFiles[0]) : null;
    const bdsMaster = path.join(compDir, 'db.bds');

    const targetDb = (bdsLatest && fs.existsSync(bdsLatest)) ? bdsLatest : (fs.existsSync(bdsMaster) ? bdsMaster : null);

    if (targetDb) {
      try {
        let groupMap = new Map();
        const grpRows = await reader.queryMdb(targetDb, `SELECT Code, Name FROM Master1 WHERE MasterType = 10`, busyPassword, true).catch(() => []);
        grpRows.forEach(g => groupMap.set(g.Code?.toString(), g.Name));

        const mcRows = await reader.queryMdb(targetDb, `SELECT Code, Name, PrintName, ParentGrp FROM Master1 WHERE MasterType = 11`, busyPassword, true).catch(() => []);
        for (const r of mcRows) {
          const code = r.Code?.toString();
          if (!code) continue;
          const name = (r.Name || '').toString().trim() || `MC ${code}`;
          const printName = (r.PrintName || '').toString().trim() || name;
          const grpCode = r.ParentGrp?.toString();
          const parentGrp = grpCode ? (groupMap.get(grpCode) || grpCode) : null;

          await prisma.materialCenter.upsert({
            where: { companyId_code: { companyId: comp.id, code } },
            update: { name, printName, parentGrp },
            create: { companyId: comp.id, code, name, printName, parentGrp }
          });
          mcs.push({ code, name: printName });
        }
        console.log(`[Backfill] Synced ${mcRows.length} material centres from ${path.basename(targetDb)} for ${compCode}`);
      } catch (err) {
        console.warn(`[Backfill] BDS query notice for ${compCode}:`, err.message);
      }
    }

    // Fallback: If no material centres synced yet, populate standard default store
    if (mcs.length === 0) {
      const defaultMcs = [
        { code: '201', name: 'Main Store', printName: 'Main Store', parentGrp: 'Stores' }
      ];
      for (const d of defaultMcs) {
        await prisma.materialCenter.upsert({
          where: { companyId_code: { companyId: comp.id, code: d.code } },
          update: { name: d.name, printName: d.printName, parentGrp: d.parentGrp },
          create: { companyId: comp.id, code: d.code, name: d.name, printName: d.printName, parentGrp: d.parentGrp }
        });
        mcs.push({ code: d.code, name: d.printName });
      }
      console.log(`[Backfill] Seeded ${defaultMcs.length} default material centres for ${compCode}`);
    }

    // 2. Sync Tran4 Opening Stock per Material Centre
    if (targetDb) {
      try {
        const t4Rows = await reader.queryMdb(targetDb, `SELECT MasterCode1, MasterCode2, D1, D3 FROM Tran4 WHERE D1 > 0`, busyPassword, true).catch(() => []);
        let opCount = 0;
        for (const r of t4Rows) {
          const itemCode = r.MasterCode1?.toString();
          const mcCode = r.MasterCode2?.toString();
          if (!itemCode || !mcCode) continue;
          const opQty = parseFloat(r.D1) || 0;
          const opVal = parseFloat(r.D3) || 0;
          await prisma.itemMaterialCenterOpening.upsert({
            where: { companyId_itemCode_materialCenterCode: { companyId: comp.id, itemCode, materialCenterCode: mcCode } },
            update: { openingStock: opQty, openingValuation: opVal },
            create: { companyId: comp.id, itemCode, materialCenterCode: mcCode, openingStock: opQty, openingValuation: opVal }
          }).catch(() => {});
          opCount++;
        }
        console.log(`[Backfill] Synced ${opCount} Tran4 MC opening records for ${compCode}`);
      } catch (e) {
        console.warn(`[Backfill] Tran4 notice:`, e.message);
      }
    }

    // Fallback: If Tran4 records in Data/tran4.json exist for items
    const jsonTran4 = path.join(__dirname, 'Data', 'tran4.json');
    if (fs.existsSync(jsonTran4)) {
      try {
        const t4Data = JSON.parse(fs.readFileSync(jsonTran4, 'utf8').replace(/^\uFEFF/, ''));
        for (const r of t4Data) {
          if (!r.D1 || r.D1 <= 0) continue;
          const itemCode = r.MasterCode1?.toString();
          const mcCode = r.MasterCode2?.toString() || '201';
          if (!itemCode) continue;
          await prisma.itemMaterialCenterOpening.upsert({
            where: { companyId_itemCode_materialCenterCode: { companyId: comp.id, itemCode, materialCenterCode: mcCode } },
            update: { openingStock: parseFloat(r.D1) || 0, openingValuation: parseFloat(r.D3) || 0 },
            create: { companyId: comp.id, itemCode, materialCenterCode: mcCode, openingStock: parseFloat(r.D1) || 0, openingValuation: parseFloat(r.D3) || 0 }
          }).catch(() => {});
        }
      } catch (_) {}
    }

    // 3. Backfill existing Voucher and VoucherItem in dev.db
    const defaultMc = mcs[0] || { code: '201', name: 'Main Store' };
    console.log(`[Backfill] Updating existing Vouchers and VoucherItems with default MC: ${defaultMc.name} (${defaultMc.code})...`);

    const fyList = await prisma.financialYear.findMany({ where: { companyId: comp.id }, select: { id: true } });
    const fyIds = fyList.map(f => f.id);

    if (fyIds.length > 0) {
      const vchUpdate = await prisma.voucher.updateMany({
        where: { financialYearId: { in: fyIds }, materialCenterCode: null },
        data: { materialCenterCode: defaultMc.code, materialCenterName: defaultMc.name }
      });
      console.log(`[Backfill] Updated ${vchUpdate.count} vouchers for ${compCode}`);

      const viUpdate = await prisma.voucherItem.updateMany({
        where: { financialYearId: { in: fyIds }, materialCenterCode: null },
        data: { materialCenterCode: defaultMc.code, materialCenterName: defaultMc.name }
      });
      console.log(`[Backfill] Updated ${viUpdate.count} voucher items for ${compCode}`);
    }
  }

  const finalMcCount = await prisma.materialCenter.count();
  const finalOpeningCount = await prisma.itemMaterialCenterOpening.count();
  console.log(`[Backfill] Complete! Total Material Centers: ${finalMcCount}, Total MC Opening Records: ${finalOpeningCount}`);
}

backfill().then(() => prisma.$disconnect()).catch(err => {
  console.error('[Backfill Error]', err);
  prisma.$disconnect();
});

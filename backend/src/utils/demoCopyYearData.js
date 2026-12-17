const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const FIRST_NAMES = [
  'Rajesh', 'Suresh', 'Amit', 'Vijay', 'Manoj', 'Sandeep', 'Deepak', 'Sunil', 'Anand', 'Sachin',
  'Nitin', 'Ajay', 'Sanjay', 'Rahul', 'Pradeep', 'Vikram', 'Mahesh', 'Alok', 'Gaurav', 'Hemant',
  'Arvind', 'Ashish', 'Pankaj', 'Chetan', 'Kailash', 'Dinesh', 'Harish', 'Ramesh', 'Mukesh', 'Girish',
  'Satish', 'Pramod', 'Vinod', 'Santosh', 'Devendra', 'Pravin', 'Bipin', 'Subhash', 'Ashok', 'Kishore'
];

const SURNAMES = [
  'Patel', 'Sharma', 'Verma', 'Gupta', 'Mehta', 'Shah', 'Joshi', 'Kulkarni', 'Deshmukh', 'Patil',
  'Jadhav', 'Shinde', 'Pawar', 'More', 'Choudhary', 'Agarwal', 'Singhania', 'Bansal', 'Jain', 'Mittal',
  'Reddy', 'Rao', 'Bhatia', 'Malhotra', 'Khanna', 'Kapoor', 'Saxena', 'Trivedi', 'Pandey', 'Mishra'
];

const ENTITIES = [
  'Agro Agency', 'Traders', 'Enterprises', 'Kisan Seva Kendra', 'Fertilizers & Seeds',
  'Kirana & General Store', 'Supermarket', 'Brothers', 'Sales Corporation', 'Trading Co.',
  'Mart', 'Distributors', 'Commercial Corp', 'Suppliers', 'Agrovet Centre', 'Farm Solutions'
];

const ADDRESSES = [
  'Plot 42, Market Yard, APMC Market, Pune - 411037',
  'Shop 15, Station Road, Near SBI, Nagpur - 440001',
  'Main Bazaar, Gandhi Chowk, Amravati - 444601',
  'MIDC Industrial Area, Phase 2, Aurangabad - 431005',
  'Shop 8, Wholesale Market Yard, Kolhapur - 416003',
  'Gajanan Market, Civil Lines, Akola - 444001',
  'Market Chowk, Near Bus Stand, Gondia - 441601',
  'APMC Sub-Market Yard, Baramati - 413102',
  'Old Cotton Market Road, Yavatmal - 445001',
  'Merchant Chambers, Ganj Golai, Latur - 413512',
  'Shop 22, Grain Market Yard, Nanded - 431601',
  'Kisan Chowk, Jalgaon Road, Nashik - 422003',
  'Industrial Estate, Ring Road, Solapur - 413006'
];

function hashStr(str) {
  let hash = 0;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash) + s.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function tweakName(rawName) {
  if (!rawName) return 'Walk-in Counter Customer';
  const trimmed = rawName.trim();
  const upper = trimmed.toUpperCase();

  if (/^(CASH|WALK|COUNTER)/i.test(upper)) return 'Cash / Counter Customer';
  if (/^(PROFIT|LOSS|P&L)/i.test(upper)) return 'Profit & Loss A/c';
  if (/^(STOCK|INVENTORY)/i.test(upper)) return 'Stock in Hand';
  if (/^(SALE|REVENUE)/i.test(upper)) return trimmed;
  if (/^(PURCHASE|BUY)/i.test(upper)) return trimmed;
  if (/^(CGST|SGST|IGST|GST|TAX|ROUND|DISCOUNT|FREIGHT|INSURANCE)/i.test(upper)) return trimmed;
  if (/BANK/i.test(upper)) {
    const h = hashStr(trimmed);
    const banks = [
      'HDFC Current A/c - 5020001234',
      'ICICI Bank CC A/c - 0021050098',
      'State Bank of India - CA 38472910',
      'Axis Bank Current A/c - 91802004'
    ];
    return banks[h % banks.length];
  }

  const h = hashStr(trimmed);
  const first = FIRST_NAMES[h % FIRST_NAMES.length];
  const sur = SURNAMES[(h >> 2) % SURNAMES.length];
  const entity = ENTITIES[(h >> 4) % ENTITIES.length];

  const isFirm = /TRADER|AGRO|KENDRA|AGENCY|FERTIL|ENTERPRISE|CORP|CO|PVT|LTD|STORE|BROTHER|SUPPLI|CENT/i.test(upper);
  if (isFirm) {
    return `${first} ${sur} ${entity}`;
  }
  return `${first} ${sur}`;
}

function tweakPhone(rawPhone, nameKey) {
  const h = hashStr(rawPhone || nameKey || 'phone');
  const tail = String(10000000 + (h % 90000000));
  return '98' + tail.slice(0, 8);
}

function tweakAddress(nameKey) {
  const h = hashStr(nameKey);
  return ADDRESSES[h % ADDRESSES.length];
}

function chunkArray(arr, size = 1000) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

/**
 * Copies one full year of realistic accounting data from the primary company to DEMO_CORP
 * with deterministic tweaking of names, phone numbers, addresses, and amounts.
 */
async function copyOneYearDataToDemo(preferredCompanyCode = null) {
  console.log('=== STARTING 1-YEAR DEMO DATA COPY & ANONYMIZATION ===');
  const tStart = Date.now();
  const { resolvePrimaryCompanyCode } = require('./companyHelper');
  const { getPreviousIndianFy } = require('./fyHelper');
  const prevFy = getPreviousIndianFy();

  // 1. Find source company & financial year
  const srcCompanyCode = await resolvePrimaryCompanyCode(prisma, preferredCompanyCode);
  const srcComp = srcCompanyCode
    ? await prisma.company.findUnique({ where: { companyCode: srcCompanyCode } })
    : await prisma.company.findFirst({ where: { companyCode: { not: 'DEMO_CORP' } }, orderBy: { createdAt: 'asc' } });
  if (!srcComp) throw new Error('No source company found to seed demo data.');

  const srcFy = await prisma.financialYear.findFirst({
    where: { companyId: srcComp.id },
    orderBy: { startDate: 'desc' }
  });
  if (!srcFy) throw new Error(`No source financial year found for ${srcComp.companyCode}.`);

  console.log(`[Source] Company: ${srcComp.name} (${srcComp.companyCode}), FY: ${srcFy.folderName} [${srcFy.id}]`);

  // 2. Find or create DEMO_CORP
  let demoComp = await prisma.company.findUnique({
    where: { companyCode: 'DEMO_CORP' },
    include: { financialYears: true }
  });

  if (!demoComp) {
    demoComp = await prisma.company.create({
      data: {
        companyCode: 'DEMO_CORP',
        name: 'Apex Enterprises & Distributors (Demo)',
        address: 'Plot 42, Central Business District, Mumbai - 400051',
        gstin: '27AAACA9999A1Z5'
      },
      include: { financialYears: true }
    });
  }

  // 3. Ensure DEMO_CORP has an active Financial Year
  const targetStartDate = srcFy.startDate || prevFy.startDate;
  const targetEndDate = srcFy.endDate || prevFy.endDate;
  const targetLabel = prevFy.label;
  let demoFy = demoComp.financialYears && demoComp.financialYears.find(f => f.folderName === targetLabel);
  if (!demoFy && demoComp.financialYears && demoComp.financialYears.length > 0) {
    demoFy = await prisma.financialYear.update({
      where: { id: demoComp.financialYears[0].id },
      data: {
        folderName: targetLabel,
        startDate: targetStartDate,
        endDate: targetEndDate
      }
    });
  } else if (!demoFy) {
    demoFy = await prisma.financialYear.create({
      data: {
        companyId: demoComp.id,
        folderName: targetLabel,
        startDate: targetStartDate,
        endDate: targetEndDate
      }
    });
  }

  console.log(`[Target] DEMO_CORP FY: ${demoFy.folderName} [${demoFy.id}]`);

  // 4. Clean up any existing demo data in DEMO_CORP for fresh idempotent seed
  console.log('[Cleanup] Clearing existing DEMO_CORP vouchers and accounts...');
  const existingDemoFyIds = (demoComp.financialYears || []).map(f => f.id);
  if (!existingDemoFyIds.includes(demoFy.id)) existingDemoFyIds.push(demoFy.id);

  await prisma.voucherBillSundry.deleteMany({
    where: { financialYearId: { in: existingDemoFyIds } }
  }).catch(() => {});

  await prisma.voucherItem.deleteMany({
    where: { financialYearId: { in: existingDemoFyIds } }
  }).catch(() => {});

  await prisma.posSettlement.deleteMany({
    where: { voucher: { financialYearId: { in: existingDemoFyIds } } }
  }).catch(() => {});

  await prisma.voucher.deleteMany({
    where: { financialYearId: { in: existingDemoFyIds } }
  }).catch(() => {});

  await prisma.batch.deleteMany({
    where: { companyId: demoComp.id }
  }).catch(() => {});

  await prisma.item.deleteMany({
    where: { companyId: demoComp.id }
  }).catch(() => {});

  await prisma.account.deleteMany({
    where: { companyId: demoComp.id }
  }).catch(() => {});

  console.log('[Cleanup] Finished clearing previous demo data.');

  // 5. Copy & Tweak Accounts
  console.log('[Accounts] Fetching source accounts...');
  const srcAccounts = await prisma.account.findMany({
    where: { companyId: srcComp.id }
  });

  const accountNameMap = new Map();
  const demoAccounts = srcAccounts.map(acc => {
    const tweakedAccName = tweakName(acc.name);
    accountNameMap.set(acc.masterCode, tweakedAccName);
    accountNameMap.set(acc.name, tweakedAccName);

    const h = hashStr(acc.name);
    const balFactor = 1.05 + ((h % 17) - 8) * 0.01;
    const tweakedBal = acc.openingBal ? Math.round(acc.openingBal * balFactor * 100) / 100 : 0;
    const tweakedLimit = acc.creditLimit ? Math.round(acc.creditLimit * balFactor) : 0;

    return {
      masterCode: `DEMO_ACC_${acc.masterCode}`,
      name: tweakedAccName,
      parentGrp: acc.parentGrp,
      address: tweakAddress(acc.name),
      mobileNo: tweakPhone(acc.mobileNo, acc.name),
      aadharNo: null,
      panNo: null,
      gstNo: acc.gstNo ? `27${String(acc.gstNo).slice(2, 12)}1Z${(h % 9)}` : null,
      companyId: demoComp.id,
      openingBal: tweakedBal,
      creditDays: acc.creditDays || 30,
      creditLimit: tweakedLimit
    };
  });

  for (const chunk of chunkArray(demoAccounts, 500)) {
    await prisma.account.createMany({ data: chunk });
  }
  console.log(`[Accounts] Created ${demoAccounts.length} tweaked accounts for DEMO_CORP.`);

  // 6. Copy & Tweak Items
  console.log('[Items] Fetching source items...');
  const srcItems = await prisma.item.findMany({
    where: { companyId: srcComp.id }
  });

  const demoItems = srcItems.map(item => {
    const h = hashStr(item.name);
    const stockFactor = 1.04 + ((h % 13) - 6) * 0.01;
    const tweakedStock = item.openingStock ? Math.round(item.openingStock * stockFactor) : 0;

    return {
      itemCode: `DEMO_ITM_${item.itemCode}`,
      name: item.name,
      parentGrp: item.parentGrp,
      mfgData: item.mfgData,
      optField2: item.optField2,
      caseSize: item.caseSize,
      hsnCode: item.hsnCode,
      taxCategory: item.taxCategory,
      companyId: demoComp.id,
      openingStock: tweakedStock
    };
  });

  for (const chunk of chunkArray(demoItems, 500)) {
    await prisma.item.createMany({ data: chunk });
  }
  console.log(`[Items] Created ${demoItems.length} items for DEMO_CORP.`);

  // 7. Copy Batches
  console.log('[Batches] Fetching source batches...');
  const srcBatches = await prisma.batch.findMany({
    where: { companyId: srcComp.id }
  });

  const demoBatches = srcBatches.map(b => ({
    batchNumber: b.batchNumber,
    itemCode: `DEMO_ITM_${b.itemCode}`,
    expiryDate: b.expiryDate,
    mfgDate: b.mfgDate,
    closingStock: b.closingStock,
    companyId: demoComp.id,
    financialYearId: demoFy.id
  }));

  for (const chunk of chunkArray(demoBatches, 500)) {
    await prisma.batch.createMany({ data: chunk });
  }
  console.log(`[Batches] Created ${demoBatches.length} batches for DEMO_CORP.`);

  // 8. Copy & Tweak Vouchers
  console.log('[Vouchers] Fetching 1-year vouchers from source FY...');
  const srcVouchers = await prisma.voucher.findMany({
    where: {
      financialYearId: srcFy.id,
      date: {
        gte: new Date('2025-04-01T00:00:00.000Z'),
        lte: new Date('2026-03-31T23:59:59.000Z')
      }
    },
    orderBy: { date: 'asc' }
  });

  console.log(`[Vouchers] Found ${srcVouchers.length} vouchers to copy & tweak.`);

  const voucherFactorMap = new Map();
  const demoVouchers = srcVouchers.map(v => {
    const h = hashStr(String(v.id));
    const factor = 1.05 + ((h % 21) - 10) * 0.01; // between 0.95 and 1.15
    voucherFactorMap.set(v.id, factor);

    const tweakedParty = v.partyName ? (accountNameMap.get(v.partyName) || tweakName(v.partyName)) : 'Cash / Counter Customer';
    const tweakedTotal = Math.round(v.totalAmt * factor * 100) / 100;
    const tweakedSettled = v.settledAmt ? Math.round(v.settledAmt * factor * 100) / 100 : 0;

    return {
      vchCode: `DEMO_VCH_${v.id}`,
      financialYearId: demoFy.id,
      type: v.type,
      vchNo: v.vchNo ? `25-26/D-${v.vchNo.replace(/^25-26\//, '')}` : `DEMO-${v.id}`,
      date: v.date,
      accountCode: v.accountCode ? `DEMO_ACC_${v.accountCode}` : null,
      accountCode2: v.accountCode2 ? `DEMO_ACC_${v.accountCode2}` : null,
      partyName: tweakedParty,
      address: tweakAddress(tweakedParty),
      mobileNo: tweakPhone(v.mobileNo, tweakedParty),
      aadharNo: null,
      totalAmt: tweakedTotal,
      settledAmt: tweakedSettled,
      shortNarration: v.shortNarration,
      longNarration: v.longNarration,
      instType: v.instType,
      instNo: v.instNo,
      refBillNo: v.refBillNo,
      refBillDate: v.refBillDate,
      refBillAmount: v.refBillAmount ? Math.round(v.refBillAmount * factor * 100) / 100 : null
    };
  });

  console.log('[Vouchers] Inserting vouchers in batches...');
  for (const chunk of chunkArray(demoVouchers, 1000)) {
    await prisma.voucher.createMany({ data: chunk });
  }

  // Build Map: oldVoucherId -> newVoucherId
  console.log('[Vouchers] Mapping assigned new voucher IDs...');
  const createdDemoVouchers = await prisma.voucher.findMany({
    where: { financialYearId: demoFy.id },
    select: { id: true, vchCode: true }
  });

  const oldIdToNewIdMap = new Map();
  for (const dv of createdDemoVouchers) {
    const rawOldId = dv.vchCode.replace('DEMO_VCH_', '');
    oldIdToNewIdMap.set(Number(rawOldId), dv.id);
  }
  console.log(`[Vouchers] Successfully mapped ${oldIdToNewIdMap.size} vouchers.`);

  // 9. Copy Voucher Items
  console.log('[VoucherItems] Fetching and inserting voucher items...');
  const srcVoucherIds = srcVouchers.map(v => v.id);
  const srcItemChunks = chunkArray(srcVoucherIds, 2000);

  let totalItemsCopied = 0;
  for (const chunkIds of srcItemChunks) {
    const srcItemsBatch = await prisma.voucherItem.findMany({
      where: { voucherId: { in: chunkIds } }
    });

    const demoVoucherItems = srcItemsBatch.map(itm => {
      const newVchId = oldIdToNewIdMap.get(itm.voucherId);
      const factor = voucherFactorMap.get(itm.voucherId) || 1.05;
      const tweakedAmt = Math.round(itm.amount * factor * 100) / 100;

      return {
        voucherId: newVchId,
        itemCode: itm.itemCode ? `DEMO_ITM_${itm.itemCode}` : null,
        qty: itm.qty,
        amount: tweakedAmt,
        batchNumber: itm.batchNumber,
        expiryDate: itm.expiryDate,
        financialYearId: demoFy.id
      };
    }).filter(itm => itm.voucherId);

    for (const chunk of chunkArray(demoVoucherItems, 1000)) {
      await prisma.voucherItem.createMany({ data: chunk });
    }
    totalItemsCopied += demoVoucherItems.length;
  }
  console.log(`[VoucherItems] Created ${totalItemsCopied} voucher items for DEMO_CORP.`);

  // 10. Copy Voucher Bill Sundries
  console.log('[BillSundries] Fetching and inserting bill sundries...');
  let totalBsCopied = 0;
  for (const chunkIds of srcItemChunks) {
    const srcBsBatch = await prisma.voucherBillSundry.findMany({
      where: { voucherId: { in: chunkIds } }
    });

    const demoBs = srcBsBatch.map(bs => {
      const newVchId = oldIdToNewIdMap.get(bs.voucherId);
      const factor = voucherFactorMap.get(bs.voucherId) || 1.05;
      const tweakedAmt = Math.round(bs.amount * factor * 100) / 100;

      return {
        voucherId: newVchId,
        sundryCode: bs.sundryCode,
        name: bs.name,
        rate: bs.rate,
        amount: tweakedAmt,
        financialYearId: demoFy.id
      };
    }).filter(bs => bs.voucherId);

    for (const chunk of chunkArray(demoBs, 1000)) {
      await prisma.voucherBillSundry.createMany({ data: chunk });
    }
    totalBsCopied += demoBs.length;
  }
  console.log(`[BillSundries] Created ${totalBsCopied} bill sundries for DEMO_CORP.`);

  // 11. Copy POS Settlements
  console.log('[PosSettlements] Fetching and inserting POS settlements...');
  let totalPosCopied = 0;
  for (const chunkIds of srcItemChunks) {
    const srcPosBatch = await prisma.posSettlement.findMany({
      where: { voucherId: { in: chunkIds } }
    });

    const demoPos = srcPosBatch.map(pos => {
      const newVchId = oldIdToNewIdMap.get(pos.voucherId);
      const factor = voucherFactorMap.get(pos.voucherId) || 1.05;

      return {
        voucherId: newVchId,
        cashAmt: Math.round(pos.cashAmt * factor * 100) / 100,
        chequeAmt: Math.round(pos.chequeAmt * factor * 100) / 100,
        ccAmt1: Math.round(pos.ccAmt1 * factor * 100) / 100,
        ccAmt2: Math.round(pos.ccAmt2 * factor * 100) / 100,
        ccAmt3: Math.round(pos.ccAmt3 * factor * 100) / 100,
        cashAccCode: pos.cashAccCode ? `DEMO_ACC_${pos.cashAccCode}` : null,
        chequeAccCode: pos.chequeAccCode ? `DEMO_ACC_${pos.chequeAccCode}` : null,
        ccAccCode1: pos.ccAccCode1 ? `DEMO_ACC_${pos.ccAccCode1}` : null,
        ccAccCode2: pos.ccAccCode2 ? `DEMO_ACC_${pos.ccAccCode2}` : null,
        ccAccCode3: pos.ccAccCode3 ? `DEMO_ACC_${pos.ccAccCode3}` : null
      };
    }).filter(pos => pos.voucherId);

    for (const chunk of chunkArray(demoPos, 1000)) {
      await prisma.posSettlement.createMany({ data: chunk });
    }
    totalPosCopied += demoPos.length;
  }
  console.log(`[PosSettlements] Created ${totalPosCopied} POS settlements for DEMO_CORP.`);

  const durationSec = ((Date.now() - tStart) / 1000).toFixed(1);
  console.log(`=== COMPLETED 1-YEAR DEMO DATA COPY IN ${durationSec}s ===`);
  console.log(`Summary:
- Company: DEMO_CORP (${demoComp.name})
- Financial Year: ${demoFy.folderName} (1 Full Year: 2025-04-01 to 2026-03-31)
- Vouchers: ${demoVouchers.length} (Sales, Purchases, Receipts, Payments, etc.)
- Accounts: ${demoAccounts.length} (Sundry Debtors, Creditors, Banks with tweaked names & phones)
- Items: ${demoItems.length} (Tweaked stocks and codes)
- Voucher Items: ${totalItemsCopied}
- Bill Sundries: ${totalBsCopied}
- POS Settlements: ${totalPosCopied}`);

  return {
    success: true,
    company: demoComp,
    financialYear: demoFy,
    voucherCount: demoVouchers.length,
    accountCount: demoAccounts.length,
    itemCount: demoItems.length
  };
}

module.exports = {
  copyOneYearDataToDemo
};

if (require.main === module) {
  copyOneYearDataToDemo()
    .catch(err => {
      console.error('Copy 1-Year data failed:', err);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}


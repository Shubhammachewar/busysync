const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const DEMO_COMPANY_CODE = 'DEMO_CORP';
const DEMO_COMPANY_NAME = 'Apex Enterprises & Distributors (Demo)';

async function ensureDemoSandboxData() {
  try {
    let company = await prisma.company.findUnique({
      where: { companyCode: DEMO_COMPANY_CODE },
      include: { financialYears: true }
    });

    if (!company) {
      console.log('[DemoSandbox] Creating dedicated DEMO_CORP company...');
      company = await prisma.company.create({
        data: {
          companyCode: DEMO_COMPANY_CODE,
          name: DEMO_COMPANY_NAME,
          address: 'Plot 42, Central Business District, Mumbai - 400051',
          gstin: '27AAACA9999A1Z5'
        },
        include: { financialYears: true }
      });
    }

    // Set industryType in sqlite raw table if column exists
    try {
      await prisma.$executeRawUnsafe(
        'UPDATE Company SET industryType = "GENERAL", industryLicenses = ? WHERE companyCode = ?',
        JSON.stringify({ seedLicense: 'DEMO-SEED-2025', fl2Number: 'FL2/DEMO/8892' }),
        DEMO_COMPANY_CODE
      );
    } catch {}

    // Ensure Financial Year
    let fy = company.financialYears && company.financialYears[0];
    if (!fy) {
      fy = await prisma.financialYear.create({
        data: {
          companyId: company.id,
          folderName: 'FY 2024-25',
          startDate: new Date('2024-04-01T00:00:00.000Z'),
          endDate: new Date('2025-03-31T23:59:59.000Z')
        }
      });
    }

    // Seed Demo Accounts (Debtors, Creditors, Bank)
    const demoAccounts = [
      {
        masterCode: 'DEMO_ACC_01',
        name: 'Alpha Supermarket & Retail',
        parentGrp: 'Sundry Debtors',
        address: 'Shop 12, Market Yard, Sector 4',
        mobileNo: '9820011111',
        gstNo: '27ABCDE1234F1Z1',
        companyId: company.id,
        openingBal: 45200,
        creditDays: 30,
        creditLimit: 150000
      },
      {
        masterCode: 'DEMO_ACC_02',
        name: 'Omkar Agro & Pesticide Center',
        parentGrp: 'Sundry Debtors',
        address: 'Near APMC Mandi Gate, NH-6',
        mobileNo: '9820022222',
        gstNo: '27BCDEF2345G1Z2',
        companyId: company.id,
        openingBal: 89400,
        creditDays: 21,
        creditLimit: 200000
      },
      {
        masterCode: 'DEMO_ACC_03',
        name: 'Metro Wines & Spirits Lounge',
        parentGrp: 'Sundry Debtors',
        address: 'Commercial Complex, Station Road',
        mobileNo: '9820033333',
        gstNo: '27CDEFG3456H1Z3',
        companyId: company.id,
        openingBal: 124500,
        creditDays: 15,
        creditLimit: 300000
      },
      {
        masterCode: 'DEMO_ACC_04',
        name: 'Krishna Hardware & Paints',
        parentGrp: 'Sundry Debtors',
        address: 'Industrial Estate, Phase 2',
        mobileNo: '9820044444',
        gstNo: '27DEFGH4567I1Z4',
        companyId: company.id,
        openingBal: 31800,
        creditDays: 45,
        creditLimit: 100000
      },
      {
        masterCode: 'DEMO_ACC_05',
        name: 'Balaji Traders & Provisions',
        parentGrp: 'Sundry Debtors',
        address: 'Main Bazaar, Gandhi Chowk',
        mobileNo: '9820055555',
        gstNo: '27EFGHI5678J1Z5',
        companyId: company.id,
        openingBal: 62750,
        creditDays: 30,
        creditLimit: 150000
      },
      {
        masterCode: 'DEMO_ACC_10',
        name: 'National Crop Nutrition Corp Ltd',
        parentGrp: 'Sundry Creditors',
        address: 'Corporate Towers, Nariman Point',
        mobileNo: '9820090001',
        gstNo: '27FGHIJ6789K1Z6',
        companyId: company.id,
        openingBal: -185000,
        creditDays: 45
      },
      {
        masterCode: 'DEMO_ACC_11',
        name: 'United Breweries & Distilleries Ltd',
        parentGrp: 'Sundry Creditors',
        address: 'UB City, Vittal Mallya Road',
        mobileNo: '9820090002',
        gstNo: '27GHIJK7890L1Z7',
        companyId: company.id,
        openingBal: -240000,
        creditDays: 30
      },
      {
        masterCode: 'DEMO_ACC_12',
        name: 'Hindustan Consumer Staples Pvt Ltd',
        parentGrp: 'Sundry Creditors',
        address: 'FMCG Logistics Hub, Andheri East',
        mobileNo: '9820090003',
        gstNo: '27HIJKL8901M1Z8',
        companyId: company.id,
        openingBal: -92000,
        creditDays: 30
      },
      {
        masterCode: 'DEMO_ACC_20',
        name: 'HDFC Bank Ltd (Current A/c #9012)',
        parentGrp: 'Bank Accounts',
        companyId: company.id,
        openingBal: 345000
      },
      {
        masterCode: 'DEMO_ACC_21',
        name: 'Cash in Hand',
        parentGrp: 'Cash-in-hand',
        companyId: company.id,
        openingBal: 58400
      }
    ];

    for (const acc of demoAccounts) {
      await prisma.account.upsert({
        where: { masterCode: acc.masterCode },
        update: { ...acc, companyId: company.id },
        create: { ...acc, companyId: company.id }
      });
    }

    // Seed Demo Items (Multi-industry)
    const demoItems = [
      {
        itemCode: 'DEMO_ITM_01',
        name: 'Fortune Refined Sunflower Oil (1L Pouch)',
        parentGrp: 'Edible Oils',
        taxCategory: 'GST 5%',
        hsnCode: '1512',
        companyId: company.id,
        openingStock: 120,
        caseSize: 12
      },
      {
        itemCode: 'DEMO_ITM_02',
        name: 'Aashirvaad Superior MP Atta (5kg Bag)',
        parentGrp: 'Flours & Grains',
        taxCategory: 'GST 0%',
        hsnCode: '1101',
        companyId: company.id,
        openingStock: 85,
        caseSize: 6
      },
      {
        itemCode: 'DEMO_ITM_03',
        name: 'Tata Salt Vacuum Evaporated (1kg Pack)',
        parentGrp: 'Spices & Staples',
        taxCategory: 'GST 0%',
        hsnCode: '2501',
        companyId: company.id,
        openingStock: 250,
        caseSize: 24
      },
      {
        itemCode: 'DEMO_ITM_04',
        name: 'Coromandel Gromor NPK 10:26:26 (50kg)',
        parentGrp: 'Fertilizers',
        taxCategory: 'GST 5%',
        hsnCode: '3105',
        companyId: company.id,
        openingStock: 140,
        caseSize: 1
      },
      {
        itemCode: 'DEMO_ITM_05',
        name: 'Mahyco Bollgard II Hybrid Cotton Seeds (450g)',
        parentGrp: 'Hybrid Seeds',
        taxCategory: 'GST 0%',
        hsnCode: '1207',
        companyId: company.id,
        openingStock: 60,
        caseSize: 20
      },
      {
        itemCode: 'DEMO_ITM_06',
        name: 'Bayer Confidor Insecticide (100ml)',
        parentGrp: 'Pesticides',
        taxCategory: 'GST 18%',
        hsnCode: '3808',
        companyId: company.id,
        openingStock: 95,
        caseSize: 10
      },
      {
        itemCode: 'DEMO_ITM_07',
        name: 'Royal Stag Deluxe Whisky (750ml Bottle)',
        parentGrp: 'Indian Made Foreign Liquor',
        taxCategory: 'EXCISE',
        hsnCode: '2208',
        companyId: company.id,
        openingStock: 72,
        caseSize: 12
      },
      {
        itemCode: 'DEMO_ITM_08',
        name: 'Kingfisher Premium Mild Beer (650ml Bottle)',
        parentGrp: 'Mild Beer',
        taxCategory: 'EXCISE',
        hsnCode: '2203',
        companyId: company.id,
        openingStock: 110,
        caseSize: 12
      },
      {
        itemCode: 'DEMO_ITM_09',
        name: 'Old Monk The Legend Rum (180ml Nip)',
        parentGrp: 'Dark Rum',
        taxCategory: 'EXCISE',
        hsnCode: '2208',
        companyId: company.id,
        openingStock: 150,
        caseSize: 48
      }
    ];

    for (const item of demoItems) {
      await prisma.item.upsert({
        where: { itemCode: item.itemCode },
        update: { ...item, companyId: company.id },
        create: { ...item, companyId: company.id }
      });
    }

    // Seed Demo Vouchers (Sales, Receipts, Purchases) - Populate full 1-year data
    const existingVouchersCount = await prisma.voucher.count({
      where: { financialYearId: fy.id }
    });

    if (existingVouchersCount < 100) {
      console.log('[DemoSandbox] Seeding full 1-year accounting data for demo company...');
      try {
        const { copyOneYearDataToDemo } = require('./demoCopyYearData');
        await copyOneYearDataToDemo();
      } catch (copyErr) {
        console.warn('[DemoSandbox] Full 1-year copy fallback warning:', copyErr.message);
      }
    }

    console.log('[DemoSandbox] Sandbox DEMO_CORP verified & ready.');
    return company;
  } catch (err) {
    console.error('[DemoSandbox] Error seeding sandbox:', err.message);
  }
}

module.exports = {
  DEMO_COMPANY_CODE,
  ensureDemoSandboxData
};


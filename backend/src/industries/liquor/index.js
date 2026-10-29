const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

let tableChecked = false;
async function ensureLiquorTable() {
  if (tableChecked) return;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS LiquorMasterSettings (
        companyId TEXT PRIMARY KEY,
        categories TEXT DEFAULT '[]',
        brands TEXT DEFAULT '[]',
        packSizes TEXT DEFAULT '[]',
        itemConfigs TEXT DEFAULT '{}',
        licenceSettings TEXT DEFAULT '{}',
        establishmentName TEXT DEFAULT '',
        address TEXT DEFAULT '',
        scmCodes TEXT DEFAULT '[]',
        itemPriceLists TEXT DEFAULT '{}',
        accountPriceListLinks TEXT DEFAULT '{}',
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    // Ensure all columns exist in case table was created with fewer columns
    await prisma.$executeRawUnsafe(`ALTER TABLE LiquorMasterSettings ADD COLUMN licenceSettings TEXT DEFAULT '{}'`).catch(() => {});
    await prisma.$executeRawUnsafe(`ALTER TABLE LiquorMasterSettings ADD COLUMN establishmentName TEXT DEFAULT ''`).catch(() => {});
    await prisma.$executeRawUnsafe(`ALTER TABLE LiquorMasterSettings ADD COLUMN address TEXT DEFAULT ''`).catch(() => {});
    await prisma.$executeRawUnsafe(`ALTER TABLE LiquorMasterSettings ADD COLUMN scmCodes TEXT DEFAULT '[]'`).catch(() => {});
    await prisma.$executeRawUnsafe(`ALTER TABLE LiquorMasterSettings ADD COLUMN itemPriceLists TEXT DEFAULT '{}'`).catch(() => {});
    await prisma.$executeRawUnsafe(`ALTER TABLE LiquorMasterSettings ADD COLUMN accountPriceListLinks TEXT DEFAULT '{}'`).catch(() => {});
    tableChecked = true;
  } catch (err) {
    console.error('[LiquorMasterSettings Init Error]', err.message);
  }
}

const DEFAULT_CATEGORIES = [
  { id: 'beer', name: 'Beer', color: '#f59e0b', subcategories: ['Fermented Beer', 'Mild Beer', 'Draught Beer'] },
  { id: 'country', name: 'Country Liquor (C.L.)', color: '#3b82f6', subcategories: ['Plain Country Liquor', 'Spiced Country Liquor'] },
  { id: 'imfl', name: 'IMFL (Foreign Liquor)', color: '#8b5cf6', subcategories: ['Whisky', 'Rum', 'Vodka', 'Gin', 'Brandy', 'Scotch'] },
  { id: 'wine', name: 'Wine', color: '#ec4899', subcategories: ['Fortified Wine', 'Table Wine', 'Sparkling Wine'] },
  { id: 'rtd', name: 'Ready to Drink (RTD)', color: '#10b981', subcategories: ['Flavoured RTD', 'Breezer'] }
];

const DEFAULT_BRANDS = [
  // Country Liquor (C.L.)
  { id: 'b-vdb', name: 'VD BLUE', shortName: 'VDB', category: 'Country Liquor (C.L.)', subcategory: 'Plain Country Liquor', alcoholPercentage: 42.8 },
  { id: 'b-tng', name: 'TANGO PUNCH', shortName: 'TP', category: 'Country Liquor (C.L.)', subcategory: 'Spiced Country Liquor', alcoholPercentage: 42.8 },
  { id: 'b-frk', name: 'FIRKI', shortName: 'FRK', category: 'Country Liquor (C.L.)', subcategory: 'Plain Country Liquor', alcoholPercentage: 42.8 },
  { id: 'b-mng', name: 'MANGO', shortName: 'MNG', category: 'Country Liquor (C.L.)', subcategory: 'Spiced Country Liquor', alcoholPercentage: 42.8 },
  { id: 'b-prg', name: 'PREMIUM GOLD', shortName: 'PRG', category: 'Country Liquor (C.L.)', subcategory: 'Plain Country Liquor', alcoholPercentage: 42.8 },
  { id: 'b-rgc', name: 'RANGIT CAPTAN', shortName: 'RGC', category: 'Country Liquor (C.L.)', subcategory: 'Plain Country Liquor', alcoholPercentage: 42.8 },
  { id: 'b-smr', name: 'SOMRAS SOUAF', shortName: 'SMR', category: 'Country Liquor (C.L.)', subcategory: 'Spiced Country Liquor', alcoholPercentage: 42.8 },
  { id: 'b-vkj', name: 'VK JAMUN', shortName: 'VKJ', category: 'Country Liquor (C.L.)', subcategory: 'Spiced Country Liquor', alcoholPercentage: 42.8 },
  { id: 'b-vkm', name: 'VK MANGO', shortName: 'VKM', category: 'Country Liquor (C.L.)', subcategory: 'Spiced Country Liquor', alcoholPercentage: 42.8 },
  { id: 'b-vdk', name: 'VODKA NO1', shortName: 'VDK', category: 'Country Liquor (C.L.)', subcategory: 'Plain Country Liquor', alcoholPercentage: 42.8 },

  // Beer (Fermented & Mild)
  { id: 'b-kf-str', name: 'KINGFISHER STRONG', shortName: 'KFS', category: 'Beer', subcategory: 'Fermented Beer', alcoholPercentage: 7.5 },
  { id: 'b-kf-pre', name: 'KINGFISHER PREMIUM', shortName: 'KFP', category: 'Beer', subcategory: 'Mild Beer', alcoholPercentage: 5.0 },
  { id: 'b-kf-ult', name: 'KINGFISHER ULTRA', shortName: 'KFU', category: 'Beer', subcategory: 'Mild Beer', alcoholPercentage: 5.0 },
  { id: 'b-tbg-str', name: 'TUBORG STRONG', shortName: 'TBGS', category: 'Beer', subcategory: 'Fermented Beer', alcoholPercentage: 7.5 },
  { id: 'b-tbg-cls', name: 'TUBORG CLASSIC', shortName: 'TBGC', category: 'Beer', subcategory: 'Mild Beer', alcoholPercentage: 5.0 },
  { id: 'b-bud-mag', name: 'BUDWEISER MAGNUM', shortName: 'BUDM', category: 'Beer', subcategory: 'Fermented Beer', alcoholPercentage: 7.5 },
  { id: 'b-bud-pre', name: 'BUDWEISER PREMIUM', shortName: 'BUDP', category: 'Beer', subcategory: 'Mild Beer', alcoholPercentage: 5.0 },
  { id: 'b-cb-ele', name: 'CARLSBERG ELEPHANT', shortName: 'CBE', category: 'Beer', subcategory: 'Fermented Beer', alcoholPercentage: 7.2 },
  { id: 'b-cb-sm', name: 'CARLSBERG SMOOTH', shortName: 'CBS', category: 'Beer', subcategory: 'Mild Beer', alcoholPercentage: 5.0 },
  { id: 'b-hay-5000', name: 'HAYWARDS 5000', shortName: 'H5K', category: 'Beer', subcategory: 'Fermented Beer', alcoholPercentage: 7.5 },
  { id: 'b-snj-10k', name: 'SNJ 10000 STRONG', shortName: 'SNJ', category: 'Beer', subcategory: 'Fermented Beer', alcoholPercentage: 7.8 },
  { id: 'b-bira-wht', name: 'BIRA 91 WHITE', shortName: 'BIRA', category: 'Beer', subcategory: 'Mild Beer', alcoholPercentage: 4.9 },
  { id: 'b-bira-bm', name: 'BIRA 91 BOOM', shortName: 'BOOM', category: 'Beer', subcategory: 'Fermented Beer', alcoholPercentage: 7.0 },
  { id: 'b-hnk', name: 'HEINEKEN', shortName: 'HNK', category: 'Beer', subcategory: 'Mild Beer', alcoholPercentage: 5.0 },
  { id: 'b-bro', name: 'BROCODE', shortName: 'BRO', category: 'Beer', subcategory: 'Fermented Beer', alcoholPercentage: 15.0 },
  { id: 'b-cor', name: 'CORONA EXTRA', shortName: 'COR', category: 'Beer', subcategory: 'Mild Beer', alcoholPercentage: 4.5 },
  { id: 'b-gf', name: 'GODFATHER SUPER STRONG', shortName: 'GF', category: 'Beer', subcategory: 'Fermented Beer', alcoholPercentage: 7.8 },

  // IMFL (Foreign Liquor)
  { id: 'b-rs', name: 'ROYAL STAG', shortName: 'RS', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-ib', name: 'IMPERIAL BLUE', shortName: 'IB', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-rc', name: 'ROYAL CHALLENGE', shortName: 'RC', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-bp', name: 'BLENDERS PRIDE', shortName: 'BP', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-mcd', name: "MCDOWELL'S NO.1", shortName: 'MCD', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-oc', name: "OFFICER'S CHOICE", shortName: 'OC', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-8pm', name: '8 PM WHISKY', shortName: '8PM', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-sr-b7', name: 'STERLING RESERVE B7', shortName: 'SR7', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-ab', name: 'ANTIQUITY BLUE', shortName: 'AB', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-sig', name: 'SIGNATURE PREMIER', shortName: 'SIG', category: 'IMFL (Foreign Liquor)', subcategory: 'Whisky', alcoholPercentage: 42.8 },
  { id: 'b-100p', name: '100 PIPERS SCOTCH', shortName: '100P', category: 'IMFL (Foreign Liquor)', subcategory: 'Scotch', alcoholPercentage: 42.8 },
  { id: 'b-bd', name: 'BLACK DOG TRIPLE GOLD', shortName: 'BD', category: 'IMFL (Foreign Liquor)', subcategory: 'Scotch', alcoholPercentage: 42.8 },
  { id: 'b-om', name: 'OLD MONK RUM', shortName: 'OM', category: 'IMFL (Foreign Liquor)', subcategory: 'Rum', alcoholPercentage: 42.8 },
  { id: 'b-bac', name: 'BACARDI CARTA BLANCA', shortName: 'BAC', category: 'IMFL (Foreign Liquor)', subcategory: 'Rum', alcoholPercentage: 42.8 },
  { id: 'b-mm', name: 'MAGIC MOMENTS VODKA', shortName: 'MM', category: 'IMFL (Foreign Liquor)', subcategory: 'Vodka', alcoholPercentage: 42.8 },
  { id: 'b-smr-vod', name: 'SMIRNOFF TRIPLE DISTILLED', shortName: 'SMRN', category: 'IMFL (Foreign Liquor)', subcategory: 'Vodka', alcoholPercentage: 42.8 },
  { id: 'b-bbg', name: 'BOMBAY SAPPHIRE GIN', shortName: 'BSG', category: 'IMFL (Foreign Liquor)', subcategory: 'Gin', alcoholPercentage: 47.0 },
  { id: 'b-msh', name: 'MANSION HOUSE BRANDY', shortName: 'MHB', category: 'IMFL (Foreign Liquor)', subcategory: 'Brandy', alcoholPercentage: 42.8 },

  // Wine & RTD
  { id: 'b-sula-shz', name: 'SULA SHIRAZ CABERNET', shortName: 'SULA', category: 'Wine', subcategory: 'Table Wine', alcoholPercentage: 13.5 },
  { id: 'b-sula-dvk', name: 'SULA DIA WHITE WINE', shortName: 'SDIA', category: 'Wine', subcategory: 'Table Wine', alcoholPercentage: 12.0 },
  { id: 'b-frat-cls', name: 'FRATELLI CLASSIC CHENIN', shortName: 'FRAT', category: 'Wine', subcategory: 'Table Wine', alcoholPercentage: 12.5 },
  { id: 'b-brz-crn', name: 'BREEZER CRANBERRY', shortName: 'BZCR', category: 'Ready to Drink (RTD)', subcategory: 'Breezer', alcoholPercentage: 4.8 },
  { id: 'b-brz-blk', name: 'BREEZER BLACKBERRY', shortName: 'BZBL', category: 'Ready to Drink (RTD)', subcategory: 'Breezer', alcoholPercentage: 4.8 },
  { id: 'b-brz-org', name: 'BREEZER ORANGE', shortName: 'BZOR', category: 'Ready to Drink (RTD)', subcategory: 'Breezer', alcoholPercentage: 4.8 }
];

const DEFAULT_PACK_SIZES = [
  { id: 'size-750', size: '750 ML', inCase: 12, label: '750 ML (Quart - 12 Pcs/Case)' },
  { id: 'size-375', size: '375 ML', inCase: 24, label: '375 ML (Pint - 24 Pcs/Case)' },
  { id: 'size-180', size: '180 ML', inCase: 48, label: '180 ML (Nip - 48 Pcs/Case)' },
  { id: 'size-90', size: '90 ML', inCase: 96, label: '90 ML (Mini - 96 Pcs/Case)' },
  { id: 'size-650', size: '650 ML', inCase: 12, label: '650 ML (Beer Bottle - 12 Pcs/Case)' },
  { id: 'size-500', size: '500 ML', inCase: 24, label: '500 ML (Beer Can - 24 Pcs/Case)' },
  { id: 'size-330', size: '330 ML', inCase: 24, label: '330 ML (Pint Beer - 24 Pcs/Case)' },
  { id: 'size-1000', size: '1000 ML', inCase: 9, label: '1000 ML (1 Litre - 9 Pcs/Case)' }
];

const DEFAULT_BEER_SCM_CODES = [
  { scmCode: 'SCMBR0027087', brandName: 'Budweiser Magnum Super Premium Beer .', size: '330 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0027088', brandName: 'Budweiser Magnum Super Premium Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0027089', brandName: 'Budweiser Magnum Super Premium Beer .', size: '650 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMBR0027104', brandName: 'Budweiser Premium King of Beer .', size: '250 ML (CAN)', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0009735', brandName: 'Budweiser Premium King of Beer .', size: '330 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0009736', brandName: 'Budweiser Premium King of Beer .', size: '330 ML (CAN)', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0018131', brandName: 'Budweiser Premium King of Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0018132', brandName: 'Budweiser Premium King of Beer .', size: '650 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 12 },
  { scmCode: 'SCMBR0023068', brandName: 'Budweiser Premium King of Beer .', size: '15 Ltr', category: 'Beer', subcategory: 'Draught Beer', inCase: 1 },
  { scmCode: 'SCMBR0023069', brandName: 'Budweiser Premium King of Beer .', size: '30 Ltr', category: 'Beer', subcategory: 'Draught Beer', inCase: 1 },
  { scmCode: 'SCMBR0023070', brandName: 'Budweiser Premium King of Beer .', size: '50 Ltr', category: 'Beer', subcategory: 'Draught Beer', inCase: 1 },
  { scmCode: 'SCMBR0018158', brandName: 'Carlsberg Elephant Strong Super Premium Beer .', size: '330 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018159', brandName: 'Carlsberg Elephant Strong Super Premium Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018160', brandName: 'Carlsberg Elephant Strong Super Premium Beer .', size: '650 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMBR0047250', brandName: 'Carlsberg Elephant Strong Super Premium Beer .', size: '20 Ltr', category: 'Beer', subcategory: 'Draught Beer', inCase: 1 },
  { scmCode: 'SCMBR0018961', brandName: 'Carlsberg Smooth Premium Lager .', size: '330 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0018962', brandName: 'Carlsberg Smooth Premium Lager .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0018963', brandName: 'Carlsberg Smooth Premium Lager .', size: '650 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 12 },
  { scmCode: 'SCMBR0047249', brandName: 'Carlsberg Smooth Premium Lager .', size: '20 Ltr', category: 'Beer', subcategory: 'Draught Beer', inCase: 1 },
  { scmCode: 'SCMBR0019431', brandName: 'Haywards 5000 Premium Strong Beer .', size: '330 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0019432', brandName: 'Haywards 5000 Premium Strong Beer .', size: '330 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0019433', brandName: 'Haywards 5000 Premium Strong Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0019436', brandName: 'Haywards 5000 Premium Strong Beer .', size: '650 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMBR0019434', brandName: 'Haywards 5000 Premium Strong Beer .', size: '1000 ML(12)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMBR0019435', brandName: 'Haywards 5000 Premium Strong Beer .', size: '1500 ML (9)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 9 },
  { scmCode: 'SCMBR0042700', brandName: 'KINGFISHER SMOOTH STRONG PREMIUM BEER .', size: '330 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0042702', brandName: 'KINGFISHER SMOOTH STRONG PREMIUM BEER .', size: '330 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0042703', brandName: 'KINGFISHER SMOOTH STRONG PREMIUM BEER .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0042701', brandName: 'KINGFISHER SMOOTH STRONG PREMIUM BEER .', size: '650 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMBR0009847', brandName: 'Kingfisher Strong Premium Beer .', size: '330 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018626', brandName: 'Kingfisher Strong Premium Beer .', size: '330 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018627', brandName: 'Kingfisher Strong Premium Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0009846', brandName: 'Kingfisher Strong Premium Beer .', size: '650 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMBR0018168', brandName: 'Lila Kangaro 10000 Strong Beer .', size: '330 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018169', brandName: 'Lila Kangaro 10000 Strong Beer .', size: '330 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018170', brandName: 'Lila Kangaro 10000 Strong Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018747', brandName: 'Lila Kangaro 10000 Strong Beer .', size: '650 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMBR0018616', brandName: 'London Pilsner Premium Beer .', size: '330 ML (CAN)', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0045525', brandName: 'London Pilsner Premium Beer .', size: '330 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0027936', brandName: 'London Pilsner Premium Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0018150', brandName: 'London Pilsner Premium Beer .', size: '650 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 12 },
  { scmCode: 'SCMBR0041849', brandName: 'Royal Challenge Premium Lager Beer .', size: '330 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0034930', brandName: 'Royal Challenge Premium Lager Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0031780', brandName: 'Royal Challenge Premium Lager Beer .', size: '650 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 12 },
  { scmCode: 'SCMBR0034115', brandName: 'Royal Challenge Premium Super Crisp Lager Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0045484', brandName: 'SNJ 10000 DELUXE STRONG BEER .', size: '500 ML (12)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMBR0042548', brandName: 'SNJ 10000 DELUXE STRONG BEER .', size: '650 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMBR0038451', brandName: 'Tuborg Classic Premium Scotch Beer .', size: '330 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0038452', brandName: 'Tuborg Classic Premium Scotch Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Mild Beer', inCase: 24 },
  { scmCode: 'SCMBR0038450', brandName: 'Tuborg Classic Premium Scotch Beer .', size: '650 ML', category: 'Beer', subcategory: 'Mild Beer', inCase: 12 },
  { scmCode: 'SCMBR0018161', brandName: 'Tuborg Strong Premium Beer .', size: '330 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018162', brandName: 'Tuborg Strong Premium Beer .', size: '330 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018163', brandName: 'Tuborg Strong Premium Beer .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMBR0018164', brandName: 'Tuborg Strong Premium Beer .', size: '650 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 },
  { scmCode: 'SCMKB0042960', brandName: 'Tuborg Strong Premium Beer(OS) .', size: '500 ML (CAN)', category: 'Beer', subcategory: 'Fermented Beer', inCase: 24 },
  { scmCode: 'SCMKB0018204', brandName: 'Tuborg Strong Premium Beer(OS) .', size: '650 ML', category: 'Beer', subcategory: 'Fermented Beer', inCase: 12 }
];

/**
 * Retail Liquor & Beverages Industry Backend Controller
 */

// GET /api/industries/liquor/overview
router.get('/overview', async (req, res) => {
  try {
    res.json({
      success: true,
      industry: 'LIQUOR',
      label: 'Retail Liquor & Beverages',
      features: ['State Excise FL-2/CL-3 Registers', 'Bottle Packing Breakup', 'Transit Gate Passes', 'Fast Counter POS']
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/industries/liquor/bottle-breakup
router.post('/bottle-breakup', async (req, res) => {
  try {
    const { cartonCount = 0, bottleSizeMl = 750 } = req.body || {};
    let bottlesPerCarton = 12;
    if (bottleSizeMl === 375) bottlesPerCarton = 24;
    if (bottleSizeMl === 180) bottlesPerCarton = 48;
    const totalBottles = cartonCount * bottlesPerCarton;
    const totalBulkLitre = (totalBottles * bottleSizeMl) / 1000;

    res.json({
      success: true,
      cartonCount,
      bottleSizeMl,
      bottlesPerCarton,
      totalBottles,
      totalBulkLitre
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/industries/liquor/settings
router.get('/settings', async (req, res) => {
  try {
    await ensureLiquorTable();
    const companyId = req.query.companyId || req.headers['x-company-id'] || req.headers['x-company-code'] || 'default';

    // 1. Fetch company profile & licenses from Company / SyncSettings
    let targetCompany = null;
    if (companyId && companyId !== 'default') {
      const compRows = await prisma.$queryRawUnsafe(`SELECT * FROM Company WHERE id = ? OR companyCode = ? LIMIT 1`, companyId, companyId).catch(() => []);
      if (compRows && compRows.length > 0) targetCompany = compRows[0];
    }
    const defaultSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);

    // 2. Fetch from LiquorMasterSettings
    const rows = await prisma.$queryRawUnsafe(`SELECT * FROM LiquorMasterSettings WHERE companyId = ? LIMIT 1`, companyId).catch(() => []);
    const record = rows && rows.length > 0 ? rows[0] : null;

    let categories = DEFAULT_CATEGORIES;
    let brands = DEFAULT_BRANDS;
    let packSizes = DEFAULT_PACK_SIZES;
    let itemConfigs = {};
    let licenceSettings = {};
    let scmCodes = DEFAULT_BEER_SCM_CODES;
    let establishmentName = targetCompany?.name || defaultSettings?.shopName || '';
    let address = targetCompany?.address || defaultSettings?.shopAddress || '';

    if (record) {
      try {
        const parsedCats = JSON.parse(record.categories || '[]');
        if (Array.isArray(parsedCats) && parsedCats.length > 0) categories = parsedCats;
      } catch (_) {}
      try {
        const parsedBrands = JSON.parse(record.brands || '[]');
        if (Array.isArray(parsedBrands) && parsedBrands.length > 0) brands = parsedBrands;
      } catch (_) {}
      try {
        const parsedPacks = JSON.parse(record.packSizes || '[]');
        if (Array.isArray(parsedPacks) && parsedPacks.length > 0) packSizes = parsedPacks;
      } catch (_) {}
      try {
        const parsedConfigs = JSON.parse(record.itemConfigs || '{}');
        if (parsedConfigs && typeof parsedConfigs === 'object') itemConfigs = parsedConfigs;
      } catch (_) {}
      try {
        const parsedLic = JSON.parse(record.licenceSettings || '{}');
        if (parsedLic && typeof parsedLic === 'object') licenceSettings = parsedLic;
      } catch (_) {}
      try {
        const parsedScm = JSON.parse(record.scmCodes || '[]');
        if (Array.isArray(parsedScm) && parsedScm.length > 0) scmCodes = parsedScm;
      } catch (_) {}
      if (record.establishmentName) establishmentName = record.establishmentName;
      if (record.address) address = record.address;
    }

    // Fallback: parse licenses from Company.industryLicenses if not in record
    if (!licenceSettings || Object.keys(licenceSettings).length === 0) {
      let rawLicenses = targetCompany?.industryLicenses || defaultSettings?.industryLicenses;
      if (rawLicenses) {
        try {
          const parsed = typeof rawLicenses === 'string' ? JSON.parse(rawLicenses) : rawLicenses;
          const list = parsed?.LIQUOR?.licenses || [];
          const cl = list.find(l => /country|cl/i.test(l.label || l.id))?.value || '';
          const br = list.find(l => /beer/i.test(l.label || l.id))?.value || '';
          const imfl = list.find(l => /imfl|foreign|fl/i.test(l.label || l.id))?.value || '';
          licenceSettings = { countryLicence: cl, beerLicence: br, imflLicence: imfl, allLicenses: list };
        } catch (_) {}
      }
    }

    let itemPriceLists = {};
    try { itemPriceLists = record?.itemPriceLists ? JSON.parse(record.itemPriceLists) : {}; } catch (_) {}
    let accountPriceListLinks = {};
    try { accountPriceListLinks = record?.accountPriceListLinks ? JSON.parse(record.accountPriceListLinks) : {}; } catch (_) {}

    res.json({
      success: true,
      companyId,
      categories,
      brands,
      packSizes,
      itemConfigs,
      licenceSettings,
      scmCodes,
      itemPriceLists,
      accountPriceListLinks,
      establishmentName,
      address,
      updatedAt: record?.updatedAt || null
    });
  } catch (err) {
    console.error('[Liquor Settings GET Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/industries/liquor/settings
router.post('/settings', async (req, res) => {
  try {
    await ensureLiquorTable();
    const {
      companyId: bodyCompanyId,
      categories,
      brands,
      packSizes,
      itemConfigs,
      licenceSettings,
      establishmentName,
      address,
      scmCodes,
      itemPriceLists,
      accountPriceListLinks
    } = req.body || {};

    const companyId = bodyCompanyId || req.query.companyId || req.headers['x-company-id'] || req.headers['x-company-code'] || 'default';

    // 1. Fetch current record to merge
    const existingRows = await prisma.$queryRawUnsafe(`SELECT * FROM LiquorMasterSettings WHERE companyId = ? LIMIT 1`, companyId).catch(() => []);
    const existing = existingRows && existingRows.length > 0 ? existingRows[0] : null;

    const finalCategories = categories !== undefined ? JSON.stringify(categories) : (existing?.categories || JSON.stringify(DEFAULT_CATEGORIES));
    const finalBrands = brands !== undefined ? JSON.stringify(brands) : (existing?.brands || JSON.stringify(DEFAULT_BRANDS));
    const finalPackSizes = packSizes !== undefined ? JSON.stringify(packSizes) : (existing?.packSizes || JSON.stringify(DEFAULT_PACK_SIZES));
    const finalItemConfigs = itemConfigs !== undefined ? JSON.stringify(itemConfigs) : (existing?.itemConfigs || '{}');
    const finalLicenceSettings = licenceSettings !== undefined ? JSON.stringify(licenceSettings) : (existing?.licenceSettings || '{}');
    const finalEstName = establishmentName !== undefined ? establishmentName : (existing?.establishmentName || '');
    const finalAddress = address !== undefined ? address : (existing?.address || '');
    const finalScmCodes = scmCodes !== undefined ? JSON.stringify(scmCodes) : (existing?.scmCodes || JSON.stringify(DEFAULT_BEER_SCM_CODES));
    const finalItemPriceLists = itemPriceLists !== undefined ? JSON.stringify(itemPriceLists) : (existing?.itemPriceLists || '{}');
    const finalAccountLinks = accountPriceListLinks !== undefined ? JSON.stringify(accountPriceListLinks) : (existing?.accountPriceListLinks || '{}');

    // 2. Upsert into LiquorMasterSettings
    await prisma.$executeRawUnsafe(`
      INSERT INTO LiquorMasterSettings (companyId, categories, brands, packSizes, itemConfigs, licenceSettings, establishmentName, address, scmCodes, itemPriceLists, accountPriceListLinks, updatedAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(companyId) DO UPDATE SET
        categories = excluded.categories,
        brands = excluded.brands,
        packSizes = excluded.packSizes,
        itemConfigs = excluded.itemConfigs,
        licenceSettings = excluded.licenceSettings,
        establishmentName = excluded.establishmentName,
        address = excluded.address,
        scmCodes = excluded.scmCodes,
        itemPriceLists = excluded.itemPriceLists,
        accountPriceListLinks = excluded.accountPriceListLinks,
        updatedAt = CURRENT_TIMESTAMP
    `, companyId, finalCategories, finalBrands, finalPackSizes, finalItemConfigs, finalLicenceSettings, finalEstName, finalAddress, finalScmCodes, finalItemPriceLists, finalAccountLinks);

    // Sync accountPriceListLinks to account_pricelist_links.json file if provided
    if (accountPriceListLinks && typeof accountPriceListLinks === 'object') {
      try {
        const linkFilePath = path.join(__dirname, '../../../../Data/account_pricelist_links.json');
        const linkDir = path.dirname(linkFilePath);
        if (!fs.existsSync(linkDir)) fs.mkdirSync(linkDir, { recursive: true });
        let fileLinks = {};
        if (fs.existsSync(linkFilePath)) {
          fileLinks = JSON.parse(fs.readFileSync(linkFilePath, 'utf8') || '{}');
        }
        fs.writeFileSync(linkFilePath, JSON.stringify({ ...fileLinks, ...accountPriceListLinks }, null, 2), 'utf8');
      } catch (_) {}
    }

    // 3. Synchronize industryLicenses to Company / SyncSettings if licenceSettings provided
    if (licenceSettings && typeof licenceSettings === 'object') {
      const liquorLicensePayload = {
        LIQUOR: {
          code: 'LIQUOR',
          label: 'Retail Liquor & Beverages',
          licenses: [
            { id: 'countryLicence', label: 'Country Liquor Licence (CL-III)', value: licenceSettings.countryLicence || '', required: true },
            { id: 'beerLicence', label: 'Beer Licence (FL-BR-II)', value: licenceSettings.beerLicence || '', required: true },
            { id: 'imflLicence', label: 'IMFL Licence (FL-II / FL-III)', value: licenceSettings.imflLicence || '', required: false }
          ]
        }
      };

      if (companyId && companyId !== 'default') {
        const comp = await prisma.company.findFirst({ where: { OR: [{ id: companyId }, { companyCode: companyId }] } }).catch(() => null);
        if (comp) {
          let existingCompLicenses = {};
          try { existingCompLicenses = typeof comp.industryLicenses === 'string' ? JSON.parse(comp.industryLicenses) : (comp.industryLicenses || {}); } catch (_) {}
          const merged = { ...existingCompLicenses, ...liquorLicensePayload };
          await prisma.company.update({
            where: { id: comp.id },
            data: {
              industryLicenses: JSON.stringify(merged),
              ...(establishmentName ? { name: establishmentName } : {}),
              ...(address ? { address } : {})
            }
          }).catch(() => {});
        }
      }

      // Also sync SyncSettings default if applicable
      const syncSettings = await prisma.syncSettings.findUnique({ where: { id: 'default' } }).catch(() => null);
      if (syncSettings) {
        let existingSyncLicenses = {};
        try { existingSyncLicenses = typeof syncSettings.industryLicenses === 'string' ? JSON.parse(syncSettings.industryLicenses) : (syncSettings.industryLicenses || {}); } catch (_) {}
        const merged = { ...existingSyncLicenses, ...liquorLicensePayload };
        await prisma.syncSettings.update({
          where: { id: 'default' },
          data: { industryLicenses: JSON.stringify(merged) }
        }).catch(() => {});
      }
    }

    res.json({
      success: true,
      message: 'Liquor settings, brand master, subcategories, pack sizes, item configurations, and SCM codes saved permanently in database!',
      companyId,
      updatedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('[Liquor Settings POST Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/industries/liquor/scm-codes
router.get('/scm-codes', async (req, res) => {
  try {
    await ensureLiquorTable();
    const companyId = req.query.companyId || req.headers['x-company-id'] || req.headers['x-company-code'] || 'default';
    const rows = await prisma.$queryRawUnsafe(`SELECT scmCodes FROM LiquorMasterSettings WHERE companyId = ? LIMIT 1`, companyId).catch(() => []);
    let scmCodes = DEFAULT_BEER_SCM_CODES;
    if (rows && rows.length > 0 && rows[0].scmCodes) {
      try {
        const parsed = JSON.parse(rows[0].scmCodes);
        if (Array.isArray(parsed) && parsed.length > 0) scmCodes = parsed;
      } catch (_) {}
    }
    res.json({ success: true, companyId, scmCodes });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/industries/liquor/scm-codes
router.post('/scm-codes', async (req, res) => {
  try {
    await ensureLiquorTable();
    const { companyId: bodyCompanyId, scmCodes } = req.body || {};
    const companyId = bodyCompanyId || req.query.companyId || req.headers['x-company-id'] || 'default';

    if (!Array.isArray(scmCodes)) {
      return res.status(400).json({ success: false, error: 'scmCodes must be an array' });
    }

    await prisma.$executeRawUnsafe(`
      INSERT INTO LiquorMasterSettings (companyId, scmCodes, updatedAt)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(companyId) DO UPDATE SET
        scmCodes = excluded.scmCodes,
        updatedAt = CURRENT_TIMESTAMP
    `, companyId, JSON.stringify(scmCodes));

    res.json({ success: true, message: 'SCM Code mappings saved successfully!', count: scmCodes.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/industries/liquor/scm-codes/auto-map
router.post('/scm-codes/auto-map', async (req, res) => {
  try {
    await ensureLiquorTable();
    const { companyId: bodyCompanyId, scmCodes: incomingCodes } = req.body || {};
    const companyId = bodyCompanyId || req.query.companyId || req.headers['x-company-id'] || 'default';

    // 1. Fetch current SCM codes
    let currentScmList = Array.isArray(incomingCodes) && incomingCodes.length > 0 ? incomingCodes : [];
    if (currentScmList.length === 0) {
      const rows = await prisma.$queryRawUnsafe(`SELECT scmCodes FROM LiquorMasterSettings WHERE companyId = ? LIMIT 1`, companyId).catch(() => []);
      if (rows && rows.length > 0 && rows[0].scmCodes) {
        try {
          const parsed = JSON.parse(rows[0].scmCodes);
          if (Array.isArray(parsed) && parsed.length > 0) currentScmList = parsed;
        } catch (_) {}
      }
    }
    if (currentScmList.length === 0) currentScmList = DEFAULT_BEER_SCM_CODES;

    // 2. Fetch Busy ERP items
    const busyItems = await prisma.item.findMany({
      where: companyId && companyId !== 'default' ? { companyId } : {},
      select: { itemCode: true, name: true, parentGrp: true }
    });

    let mappedCount = 0;
    const updatedScmList = currentScmList.map(entry => {
      // If already mapped and valid, retain
      if (entry.mappedItemCode && entry.mappedItemName) return entry;

      const brandKeywords = (entry.brandName || '')
        .toUpperCase()
        .replace(/BEER|\.|\(|\)|PREMIUM|SUPER|LAGER|CRISP|DELUXE|STRONG|SMOOTH|CLASSIC|SCOTCH|KING OF/g, '')
        .trim()
        .split(/\s+/)
        .filter(k => k.length >= 3);

      const sizeNum = (entry.size || '').match(/\d+/)?.[0] || '';
      const isCan = /CAN/i.test(entry.size || '');
      const isKeg = /Ltr/i.test(entry.size || '');

      const match = busyItems.find(it => {
        const upper = (it.name || '').toUpperCase();
        const grp = (it.parentGrp || '').toUpperCase();
        // Check brand keyword match
        const matchesBrand = brandKeywords.length > 0 && brandKeywords.every(kw => upper.includes(kw));
        if (!matchesBrand) return false;

        // Check size match
        if (sizeNum && !upper.includes(sizeNum)) return false;
        if (isCan && !(upper.includes('CAN') || upper.includes('TIN'))) return false;
        if (isKeg && !(upper.includes('KEG') || upper.includes('LTR') || upper.includes('DRAUGHT'))) return false;

        return true;
      });

      if (match) {
        mappedCount++;
        return {
          ...entry,
          mappedItemCode: match.itemCode,
          mappedItemName: match.name,
          mappedAt: new Date().toISOString()
        };
      }

      return entry;
    });

    // Save back to DB
    await prisma.$executeRawUnsafe(`
      INSERT INTO LiquorMasterSettings (companyId, scmCodes, updatedAt)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(companyId) DO UPDATE SET
        scmCodes = excluded.scmCodes,
        updatedAt = CURRENT_TIMESTAMP
    `, companyId, JSON.stringify(updatedScmList));

    res.json({
      success: true,
      message: `Auto-mapping completed! Mapped ${mappedCount} SCM codes to Busy ERP items.`,
      mappedCount,
      scmCodes: updatedScmList
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 7. GET /api/industries/liquor/pricelists ──
router.get('/pricelists', async (req, res) => {
  try {
    await ensureLiquorTable();
    const companyId = req.query.companyId || req.headers['x-company-id'] || req.headers['x-company-code'] || 'default';
    const rows = await prisma.$queryRawUnsafe(`SELECT * FROM LiquorMasterSettings WHERE companyId = ? LIMIT 1`, companyId).catch(() => []);
    const record = rows && rows.length > 0 ? rows[0] : null;

    let itemPrices = {};
    try { itemPrices = record?.itemPriceLists ? JSON.parse(record.itemPriceLists) : {}; } catch (_) {}

    let accountLinks = {};
    try { accountLinks = record?.accountPriceListLinks ? JSON.parse(record.accountPriceListLinks) : {}; } catch (_) {}

    // Merge with Data/account_pricelist_links.json if present
    const linkFilePath = path.join(__dirname, '../../../../Data/account_pricelist_links.json');
    if (fs.existsSync(linkFilePath)) {
      try {
        const fileLinks = JSON.parse(fs.readFileSync(linkFilePath, 'utf8') || '{}');
        accountLinks = { ...fileLinks, ...accountLinks };
      } catch (_) {}
    }

    res.json({
      success: true,
      companyId,
      itemPrices,
      accountLinks,
      tierDefinitions: [
        { id: 'PRICE_A', name: 'Price A', label: 'Price A (Retail / Counter)', color: '#3b82f6', desc: 'Standard retail counter rate for walk-in consumers' },
        { id: 'PRICE_B', name: 'Price B', label: 'Price B (Wholesale / Bulk)', color: '#10b981', desc: 'Discounted wholesale rate for bulk buyers & semi-wholesalers' },
        { id: 'PRICE_C', name: 'Price C', label: 'Price C (Bar / Lounge / Special)', color: '#f59e0b', desc: 'Special contracted rate for bars, lounges and permit rooms' }
      ]
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 8. POST /api/industries/liquor/pricelists ──
router.post('/pricelists', async (req, res) => {
  try {
    await ensureLiquorTable();
    const { companyId: bodyCompanyId, itemPrices, accountLinks } = req.body || {};
    const companyId = bodyCompanyId || req.query.companyId || req.headers['x-company-id'] || req.headers['x-company-code'] || 'default';

    const existingRows = await prisma.$queryRawUnsafe(`SELECT * FROM LiquorMasterSettings WHERE companyId = ? LIMIT 1`, companyId).catch(() => []);
    const existing = existingRows && existingRows.length > 0 ? existingRows[0] : null;

    let currentItemPrices = {};
    try { currentItemPrices = existing?.itemPriceLists ? JSON.parse(existing.itemPriceLists) : {}; } catch (_) {}
    if (itemPrices && typeof itemPrices === 'object') {
      currentItemPrices = { ...currentItemPrices, ...itemPrices };
    }

    let currentAccountLinks = {};
    try { currentAccountLinks = existing?.accountPriceListLinks ? JSON.parse(existing.accountPriceListLinks) : {}; } catch (_) {}
    if (accountLinks && typeof accountLinks === 'object') {
      currentAccountLinks = { ...currentAccountLinks, ...accountLinks };
      // Sync to file
      try {
        const linkFilePath = path.join(__dirname, '../../../../Data/account_pricelist_links.json');
        const linkDir = path.dirname(linkFilePath);
        if (!fs.existsSync(linkDir)) fs.mkdirSync(linkDir, { recursive: true });
        let fileLinks = {};
        if (fs.existsSync(linkFilePath)) {
          fileLinks = JSON.parse(fs.readFileSync(linkFilePath, 'utf8') || '{}');
        }
        fs.writeFileSync(linkFilePath, JSON.stringify({ ...fileLinks, ...currentAccountLinks }, null, 2), 'utf8');
      } catch (_) {}
    }

    await prisma.$executeRawUnsafe(`
      INSERT INTO LiquorMasterSettings (companyId, itemPriceLists, accountPriceListLinks, updatedAt)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(companyId) DO UPDATE SET
        itemPriceLists = excluded.itemPriceLists,
        accountPriceListLinks = excluded.accountPriceListLinks,
        updatedAt = CURRENT_TIMESTAMP
    `, companyId, JSON.stringify(currentItemPrices), JSON.stringify(currentAccountLinks));

    res.json({
      success: true,
      message: 'Liquor Price List Master & Account Links saved successfully!',
      itemPrices: currentItemPrices,
      accountLinks: currentAccountLinks
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 9. POST /api/industries/liquor/link-account-pricelist ──
router.post('/link-account-pricelist', async (req, res) => {
  try {
    await ensureLiquorTable();
    const { companyId: bodyCompanyId, links = [], masterCode, accountName, priceList, group } = req.body || {};
    const companyId = bodyCompanyId || req.query.companyId || req.headers['x-company-id'] || req.headers['x-company-code'] || 'default';

    const linkFilePath = path.join(__dirname, '../../../../Data/account_pricelist_links.json');
    const linkDir = path.dirname(linkFilePath);
    if (!fs.existsSync(linkDir)) fs.mkdirSync(linkDir, { recursive: true });

    let currentLinks = {};
    if (fs.existsSync(linkFilePath)) {
      try { currentLinks = JSON.parse(fs.readFileSync(linkFilePath, 'utf8') || '{}'); } catch (_) {}
    }

    let updatedCount = 0;
    if (masterCode && priceList) {
      currentLinks[String(masterCode)] = priceList;
      if (accountName) currentLinks[accountName.toLowerCase()] = priceList;
      updatedCount++;
    }

    if (Array.isArray(links)) {
      links.forEach(l => {
        if (l.masterCode && l.priceList) {
          currentLinks[String(l.masterCode)] = l.priceList;
          if (l.accountName) currentLinks[l.accountName.toLowerCase()] = l.priceList;
          updatedCount++;
        }
      });
    }

    if (group && priceList) {
      const accs = await prisma.account.findMany({
        where: group === 'ALL' ? {} : { parentGrp: group },
        select: { masterCode: true, name: true }
      });
      accs.forEach(a => {
        if (a.masterCode) currentLinks[String(a.masterCode)] = priceList;
        if (a.name) currentLinks[a.name.toLowerCase()] = priceList;
        updatedCount++;
      });
    }

    fs.writeFileSync(linkFilePath, JSON.stringify(currentLinks, null, 2), 'utf8');

    // Also update SQLite LiquorMasterSettings
    await prisma.$executeRawUnsafe(`
      INSERT INTO LiquorMasterSettings (companyId, accountPriceListLinks, updatedAt)
      VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(companyId) DO UPDATE SET
        accountPriceListLinks = excluded.accountPriceListLinks,
        updatedAt = CURRENT_TIMESTAMP
    `, companyId, JSON.stringify(currentLinks));

    res.json({
      success: true,
      message: `Successfully linked ${updatedCount} account(s) to ${priceList || 'Price List'}!`,
      updatedCount,
      links: currentLinks
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── 10. GET /api/industries/liquor/inward-tps (Auto-Detect Transport Permits from Busy Purchase Vouchers) ──
router.get('/inward-tps', async (req, res) => {
  try {
    const { companyId: queryCompId, startDate, endDate } = req.query;
    const companyId = queryCompId || req.headers['x-company-id'] || 'default';

    let sDate = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 86400000);
    let eDate = endDate ? new Date(endDate) : new Date();
    // End of day
    eDate.setHours(23, 59, 59, 999);

    // Fetch purchase vouchers for company in date range
    const vouchers = await prisma.voucher.findMany({
      where: {
        type: { in: ['PURCHASE', 'P', 'Purchase'] },
        date: { gte: sDate, lte: eDate }
      },
      include: {
        items: true
      },
      orderBy: { date: 'desc' }
    });

    const tpRegex = /(?:TP|PERMIT|PASS|T\.P\.?|INWARD\s*PASS)\s*(?:NO\.?|NUM\.?|#|:|-)?\s*([A-Z0-9\/\-]+)/i;
    const tpsByItem = {};
    const detectedVouchers = [];

    for (const vch of vouchers) {
      let detectedTp = '';
      const textToSearch = `${vch.refBillNo || ''} ${vch.instNo || ''} ${vch.shortNarration || ''} ${vch.longNarration || ''} ${vch.vchNo || ''}`;
      const match = textToSearch.match(tpRegex);
      if (match && match[1]) {
        detectedTp = match[1].trim();
      } else if (vch.refBillNo && /^\d+$/.test(vch.refBillNo.trim())) {
        detectedTp = vch.refBillNo.trim();
      }

      if (detectedTp) {
        detectedVouchers.push({
          vchNo: vch.vchNo,
          date: vch.date,
          tpNo: detectedTp,
          partyName: vch.partyName,
          itemsCount: vch.items.length
        });

        for (const item of vch.items) {
          if (item.itemCode) {
            if (!tpsByItem[item.itemCode]) {
              tpsByItem[item.itemCode] = detectedTp;
            } else if (!tpsByItem[item.itemCode].includes(detectedTp)) {
              tpsByItem[item.itemCode] += `, ${detectedTp}`;
            }
          }
        }
      }
    }

    res.json({
      success: true,
      companyId,
      tpsByItem,
      detectedVouchers,
      totalDetected: detectedVouchers.length
    });
  } catch (err) {
    console.error('[Inward TPs API Error]', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

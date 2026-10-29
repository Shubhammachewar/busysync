/**
 * Liquor Categories & Subcategories State Manager
 * Handles default hierarchy (including Beer -> Fermented Beer / Mild Beer)
 * and persistence per active company in both SQLite Database and LocalStorage.
 */

export const DEFAULT_LIQUOR_CATEGORIES = [
  {
    id: 'beer',
    name: 'Beer',
    color: '#f59e0b',
    subcategories: ['Fermented Beer', 'Mild Beer', 'Draught Beer']
  },
  {
    id: 'country',
    name: 'Country Liquor (C.L.)',
    color: '#3b82f6',
    subcategories: ['Plain Country Liquor', 'Spiced Country Liquor']
  },
  {
    id: 'imfl',
    name: 'IMFL (Foreign Liquor)',
    color: '#8b5cf6',
    subcategories: ['Whisky', 'Rum', 'Vodka', 'Gin', 'Brandy', 'Scotch']
  },
  {
    id: 'wine',
    name: 'Wine',
    color: '#ec4899',
    subcategories: ['Fortified Wine', 'Table Wine', 'Sparkling Wine']
  },
  {
    id: 'rtd',
    name: 'Ready to Drink (RTD)',
    color: '#10b981',
    subcategories: ['Flavoured RTD', 'Breezer']
  }
];

export const DEFAULT_LIQUOR_BRANDS = [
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

export const DEFAULT_BOTTLE_PACK_SIZES = [
  { id: 'size-750', size: '750 ML', inCase: 12, label: '750 ML (Quart - 12 Pcs/Case)' },
  { id: 'size-375', size: '375 ML', inCase: 24, label: '375 ML (Pint - 24 Pcs/Case)' },
  { id: 'size-180', size: '180 ML', inCase: 48, label: '180 ML (Nip - 48 Pcs/Case)' },
  { id: 'size-90', size: '90 ML', inCase: 96, label: '90 ML (Mini - 96 Pcs/Case)' },
  { id: 'size-650', size: '650 ML', inCase: 12, label: '650 ML (Beer Bottle - 12 Pcs/Case)' },
  { id: 'size-500', size: '500 ML', inCase: 24, label: '500 ML (Beer Can - 24 Pcs/Case)' },
  { id: 'size-330', size: '330 ML', inCase: 24, label: '330 ML (Pint Beer - 24 Pcs/Case)' },
  { id: 'size-1000', size: '1000 ML', inCase: 9, label: '1000 ML (1 Litre - 9 Pcs/Case)' }
];

export const DEFAULT_BEER_SCM_CODES = [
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

export const getLiquorCategoriesStorageKey = (companyId) => `busysync_liquor_categories_${companyId || 'default'}`;
export const getLiquorBrandsStorageKey = (companyId) => `busysync_liquor_brands_${companyId || 'default'}`;
export const getLiquorPackSizesStorageKey = (companyId) => `busysync_liquor_pack_sizes_${companyId || 'default'}`;
export const getLiquorItemConfigStorageKey = (companyId) => `busysync_liquor_item_config_${companyId || 'default'}`;
export const getLiquorScmCodesStorageKey = (companyId) => `busysync_liquor_scm_codes_${companyId || 'default'}`;
export const getLiquorPriceListsStorageKey = (companyId) => `busysync_liquor_pricelists_${companyId || 'default'}`;
export const getLiquorAccountPriceLinksStorageKey = (companyId) => `busysync_liquor_account_pricelinks_${companyId || 'default'}`;

// Helper to get auth token from storage
function getAuthToken() {
  try {
    return localStorage.getItem('busysync_token') || localStorage.getItem('token') || sessionStorage.getItem('busysync_token') || sessionStorage.getItem('token') || '';
  } catch (_) {
    return '';
  }
}

/**
 * Fetch permanent Liquor Settings, Brand Master, Subcategories, Bottle Pack Sizes, and Item Configs from Database
 */
export async function fetchLiquorSettingsFromDb(companyId) {
  try {
    const activeCompanyId = companyId && companyId !== 'default' 
      ? companyId 
      : (localStorage.getItem('selectedCompanyId') || sessionStorage.getItem('selectedCompanyId') || 'default');
    const compKey = activeCompanyId;
    const token = getAuthToken();
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
    const res = await fetch(`/api/industries/liquor/settings?companyId=${encodeURIComponent(compKey)}`, { headers });
    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        // Cache in LocalStorage for zero-latency instant offline access
        if (data.categories && Array.isArray(data.categories)) {
          localStorage.setItem(getLiquorCategoriesStorageKey(compKey), JSON.stringify(data.categories));
          window.dispatchEvent(new CustomEvent('liquor_categories_updated', { detail: { categories: data.categories } }));
        }
        if (data.brands && Array.isArray(data.brands)) {
          localStorage.setItem(getLiquorBrandsStorageKey(compKey), JSON.stringify(data.brands));
          window.dispatchEvent(new CustomEvent('liquor_brands_updated', { detail: { brands: data.brands } }));
        }
        if (data.packSizes && Array.isArray(data.packSizes)) {
          localStorage.setItem(getLiquorPackSizesStorageKey(compKey), JSON.stringify(data.packSizes));
          window.dispatchEvent(new CustomEvent('liquor_pack_sizes_updated', { detail: { packSizes: data.packSizes } }));
        }
        if (data.itemConfigs && typeof data.itemConfigs === 'object') {
          localStorage.setItem(getLiquorItemConfigStorageKey(compKey), JSON.stringify(data.itemConfigs));
          window.dispatchEvent(new CustomEvent('liquor_item_configs_updated', { detail: { itemConfigs: data.itemConfigs } }));
        }
        if (data.scmCodes && Array.isArray(data.scmCodes)) {
          localStorage.setItem(getLiquorScmCodesStorageKey(compKey), JSON.stringify(data.scmCodes));
          window.dispatchEvent(new CustomEvent('liquor_scm_codes_updated', { detail: { scmCodes: data.scmCodes } }));
        }
        if (data.itemPriceLists && typeof data.itemPriceLists === 'object') {
          localStorage.setItem(getLiquorPriceListsStorageKey(compKey), JSON.stringify(data.itemPriceLists));
          window.dispatchEvent(new CustomEvent('liquor_pricelists_updated', { detail: { itemPriceLists: data.itemPriceLists } }));
        }
        if (data.accountPriceListLinks && typeof data.accountPriceListLinks === 'object') {
          localStorage.setItem(getLiquorAccountPriceLinksStorageKey(compKey), JSON.stringify(data.accountPriceListLinks));
          window.dispatchEvent(new CustomEvent('liquor_account_pricelinks_updated', { detail: { accountPriceListLinks: data.accountPriceListLinks } }));
        }
        return data;
      }
    }
  } catch (err) {
    console.warn('[LiquorMasterSettings] DB fetch fallback to local cache:', err);
  }
  return null;
}

/**
 * Save permanent Liquor Settings, Brand Master, Subcategories, Bottle Pack Sizes, and Item Configs to Database
 */
export async function saveLiquorSettingsToDb(companyId, partialData) {
  try {
    const activeCompanyId = companyId && companyId !== 'default' 
      ? companyId 
      : (localStorage.getItem('selectedCompanyId') || sessionStorage.getItem('selectedCompanyId') || 'default');
    const compKey = activeCompanyId;
    const token = getAuthToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
    const body = {
      companyId: compKey,
      ...partialData
    };
    const res = await fetch('/api/industries/liquor/settings', {
      method: 'POST',
      headers,
      body: JSON.stringify(body)
    });
    if (res.ok) {
      const data = await res.json();
      return data;
    }
  } catch (err) {
    console.error('[LiquorMasterSettings] Error saving to DB:', err);
  }
  return null;
}

// ── Categories & Subcategories ──
export const loadLiquorCategories = (companyId) => {
  try {
    const key = getLiquorCategoriesStorageKey(companyId);
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const beerCat = parsed.find(c => c.name.toLowerCase() === 'beer');
        if (beerCat) {
          if (!beerCat.subcategories.includes('Fermented Beer')) beerCat.subcategories.unshift('Fermented Beer');
          if (!beerCat.subcategories.includes('Mild Beer')) beerCat.subcategories.splice(1, 0, 'Mild Beer');
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Error loading liquor categories:', err);
  }
  return DEFAULT_LIQUOR_CATEGORIES;
};

export const saveLiquorCategories = (companyId, categories) => {
  try {
    const key = getLiquorCategoriesStorageKey(companyId);
    localStorage.setItem(key, JSON.stringify(categories));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('liquor_categories_updated', { detail: { categories } }));
    }
    // Asynchronously save permanently to database
    saveLiquorSettingsToDb(companyId, { categories });
  } catch (err) {
    console.error('Error saving liquor categories:', err);
  }
};

// ── Brand Master ──
export const loadLiquorBrands = (companyId) => {
  try {
    const key = getLiquorBrandsStorageKey(companyId);
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Error loading liquor brands:', err);
  }
  return DEFAULT_LIQUOR_BRANDS;
};

export const saveLiquorBrands = (companyId, brands) => {
  try {
    const key = getLiquorBrandsStorageKey(companyId);
    localStorage.setItem(key, JSON.stringify(brands));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('liquor_brands_updated', { detail: { brands } }));
    }
    // Asynchronously save permanently to database
    saveLiquorSettingsToDb(companyId, { brands });
  } catch (err) {
    console.error('Error saving liquor brands:', err);
  }
};

// ── Bottle Capacities & Pcs Per Case Configuration ──
export const loadLiquorPackSizes = (companyId) => {
  try {
    const key = getLiquorPackSizesStorageKey(companyId);
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Error loading liquor pack sizes:', err);
  }
  return DEFAULT_BOTTLE_PACK_SIZES;
};

export const saveLiquorPackSizes = (companyId, packSizes) => {
  try {
    const key = getLiquorPackSizesStorageKey(companyId);
    localStorage.setItem(key, JSON.stringify(packSizes));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('liquor_pack_sizes_updated', { detail: { packSizes } }));
    }
    // Asynchronously save permanently to database
    saveLiquorSettingsToDb(companyId, { packSizes });
  } catch (err) {
    console.error('Error saving liquor pack sizes:', err);
  }
};

// ── Item Configuration Master ──
export const loadLiquorItemConfigs = (companyId) => {
  try {
    const key = getLiquorItemConfigStorageKey(companyId);
    const saved = localStorage.getItem(key);
    if (saved) {
      return JSON.parse(saved) || {};
    }
  } catch (err) {
    console.warn('Error loading liquor item configs:', err);
  }
  return {};
};

export const saveLiquorItemConfigs = (companyId, itemConfigs) => {
  try {
    const key = getLiquorItemConfigStorageKey(companyId);
    localStorage.setItem(key, JSON.stringify(itemConfigs));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('liquor_item_configs_updated', { detail: { itemConfigs } }));
    }
    // Asynchronously save permanently to database
    saveLiquorSettingsToDb(companyId, { itemConfigs });
  } catch (err) {
    console.error('Error saving liquor item configs:', err);
  }
};

// ── State Excise SCM Item Codes Master ──
export const loadLiquorScmCodes = (companyId) => {
  try {
    const key = getLiquorScmCodesStorageKey(companyId);
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.warn('Error loading liquor SCM codes:', err);
  }
  return DEFAULT_BEER_SCM_CODES;
};

export const saveLiquorScmCodes = (companyId, scmCodes) => {
  try {
    const key = getLiquorScmCodesStorageKey(companyId);
    localStorage.setItem(key, JSON.stringify(scmCodes));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('liquor_scm_codes_updated', { detail: { scmCodes } }));
    }
    // Asynchronously save permanently to database
    saveLiquorSettingsToDb(companyId, { scmCodes });
  } catch (err) {
    console.error('Error saving liquor SCM codes:', err);
  }
};

// ── Multi-Tier Price List Master (Price A | B | C) ──
export const loadLiquorPriceLists = (companyId) => {
  try {
    const key = getLiquorPriceListsStorageKey(companyId);
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved) || {};
  } catch (err) {
    console.warn('Error loading liquor price lists:', err);
  }
  return {};
};

export const saveLiquorPriceLists = (companyId, itemPriceLists) => {
  try {
    const key = getLiquorPriceListsStorageKey(companyId);
    localStorage.setItem(key, JSON.stringify(itemPriceLists));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('liquor_pricelists_updated', { detail: { itemPriceLists } }));
    }
    // Asynchronously save to database
    saveLiquorSettingsToDb(companyId, { itemPriceLists });
  } catch (err) {
    console.error('Error saving liquor price lists:', err);
  }
};

// ── Link Price List to Debtor Accounts ──
export const loadLiquorAccountPriceLinks = (companyId) => {
  try {
    const key = getLiquorAccountPriceLinksStorageKey(companyId);
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved) || {};
  } catch (err) {
    console.warn('Error loading account price links:', err);
  }
  return {};
};

export const saveLiquorAccountPriceLinks = (companyId, accountPriceListLinks) => {
  try {
    const key = getLiquorAccountPriceLinksStorageKey(companyId);
    localStorage.setItem(key, JSON.stringify(accountPriceListLinks));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('liquor_account_pricelinks_updated', { detail: { accountPriceListLinks } }));
    }
    // Asynchronously save to database
    saveLiquorSettingsToDb(companyId, { accountPriceListLinks });
  } catch (err) {
    console.error('Error saving account price links:', err);
  }
};


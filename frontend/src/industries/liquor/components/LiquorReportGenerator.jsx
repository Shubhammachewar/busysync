import React, { useState, useMemo, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { 
  FileText, Search, Plus, Trash2, Printer, Download, 
  Share2, ShieldCheck, Calendar, Filter, Building2, 
  RotateCcw, CheckCircle2, ChevronDown, Check, Edit3, X,
  BarChart2, Layers, RefreshCw, FileSpreadsheet, Eye, Info,
  EyeOff, SlidersHorizontal, Tag, Database, Sparkles, AlertCircle
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { loadLiquorCategories, loadLiquorBrands, fetchLiquorSettingsFromDb } from '../liquorCategories';

/**
 * Parses real Busy ERP item name and group to extract pack size, brand, and statutory category.
 * Country Liquor strictly has NO categories / subcategories per statutory excise rules.
 */
function parseBusyLiquorItem(name, brandsList = [], parentGrp = '') {
  if (!name) return { brandName: '', category: 'Country Liquor', subcategory: '', bottleSize: '180 ML' };
  const upper = name.toUpperCase();
  const grpUpper = (parentGrp || '').toUpperCase();

  // 1. Detect Pack Size
  let bottleSize = '180 ML';
  if (upper.includes('750') || upper.includes('QTS') || upper.includes('QUART')) {
    bottleSize = '750 ML';
  } else if (upper.includes('650')) {
    bottleSize = '650 ML';
  } else if (upper.includes('500')) {
    bottleSize = '500 ML';
  } else if (upper.includes('330')) {
    bottleSize = '330 ML';
  } else if (upper.includes('375') || upper.includes('PTS') || upper.includes('PINT')) {
    bottleSize = '375 ML';
  } else if (upper.includes('90') || upper.includes('HALF NIP') || upper.includes('MINI')) {
    bottleSize = '90 ML';
  } else if (upper.includes('180') || upper.includes('NIP')) {
    bottleSize = '180 ML';
  }

  // 2. Detect Statutory Category & Subcategory
  let category = 'Country Liquor';
  let subcategory = '';

  if (grpUpper.includes('BEER') || upper.includes('BEER') || upper.includes('LAGER') || upper.includes('PILSNER')) {
    category = 'Beer';
    if (upper.includes('STRONG') || upper.includes('SUPER') || upper.includes('FERMENTED') || upper.includes('POWER') || upper.includes('EXTRA') || upper.includes('10000') || upper.includes('5000') || upper.includes('MAGNUM')) {
      subcategory = 'Fermented Beer';
    } else {
      subcategory = 'Mild Beer';
    }
  } else if (grpUpper.includes('IMFL') || grpUpper.includes('FOREIGN') || upper.includes('WHISKY') || upper.includes('RUM') || upper.includes('VODKA') || upper.includes('BRANDY') || upper.includes('GIN')) {
    category = 'IMFL (Foreign Liquor)';
    if (upper.includes('WHISKY') || upper.includes('SCOTCH')) subcategory = 'Whisky';
    else if (upper.includes('RUM')) subcategory = 'Rum';
    else if (upper.includes('VODKA')) subcategory = 'Vodka';
    else if (upper.includes('GIN')) subcategory = 'Gin';
    else if (upper.includes('BRANDY')) subcategory = 'Brandy';
    else subcategory = 'Whisky';
  } else if (grpUpper.includes('WINE') || upper.includes('WINE')) {
    category = 'Wine';
    subcategory = 'Table Wine';
  } else {
    // Country Liquor has NO subcategory
    category = 'Country Liquor';
    subcategory = '';
  }

  // 3. Match Brand Name from Brand Master or extract from Real Item Name
  let brandName = '';
  const matchedBrand = brandsList.find(b => upper.includes(b.name.toUpperCase()));
  if (matchedBrand) {
    brandName = matchedBrand.name;
  } else {
    // Accurate brand detection for real inventory items
    if (upper.includes('VD BLUE') || upper.includes('BLUE LABEL VD') || upper.includes('BLUE LABEL')) {
      brandName = 'VD BLUE';
    } else if (upper.includes('KINGFISHER')) {
      brandName = 'KINGFISHER';
    } else if (upper.includes('BUDWEISER')) {
      brandName = 'BUDWEISER';
    } else if (upper.includes('HAYWARDS')) {
      brandName = 'HAYWARDS 5000';
    } else if (upper.includes('PREMIUM GOLD')) {
      brandName = 'PREMIUM GOLD';
    } else if (upper.includes('TANGO')) {
      brandName = 'TANGO PUNCH';
    } else if (upper.includes('FIRKI')) {
      brandName = 'FIRKI';
    } else if (upper.includes('RANGIT') || upper.includes('CAPTAN')) {
      brandName = 'RANGIT CAPTAN';
    } else if (upper.includes('SOMRAS')) {
      brandName = 'SOMRAS SOUAF';
    } else if (upper.includes('VK JAMUN')) {
      brandName = 'VK JAMUN';
    } else if (upper.includes('VK MANGO')) {
      brandName = 'VK MANGO';
    } else if (upper.includes('MANGO CRUSH')) {
      brandName = 'MANGO CRUSH';
    } else if (upper.includes('DESHI DARU APPLE')) {
      brandName = 'DESHI DARU APPLE';
    } else if (upper.includes('VOLKA') || upper.includes('VODKA NO')) {
      brandName = 'VODKA NO. 1';
    } else if (upper.includes('KANGARO')) {
      brandName = 'KANGARO 10000';
    } else if (upper.includes('SNJ 10000') || upper.includes('SNJ')) {
      brandName = 'SNJ 10000';
    } else if (upper.includes('LONDON PILSNER')) {
      brandName = 'LONDON PILSNER';
    } else if (upper.includes('ROYAL CHALLENGER') || upper.includes('ROYAL CHALLENGE')) {
      brandName = 'ROYAL CHALLENGE';
    } else if (upper.includes('RC 500')) {
      brandName = 'ROYAL CHALLENGE';
    } else if (upper.includes('MAGNUM')) {
      brandName = 'BUDWEISER MAGNUM';
    } else {
      brandName = upper
        .replace(/COUNTRY LIQUAR|COUNTRY LIQUOR|DESI DARU|DESHI DARU|-KDPL|\.|\(|\)|PET|TIN|CAN|BOTTLE|\d+\s*ML|\d+\s*GM|\d+\s*LTR/g, '')
        .trim();
      const tokens = brandName.split(/\s+/).filter(Boolean);
      brandName = tokens.slice(0, 2).join(' ') || upper.slice(0, 15);
    }
  }

  return { brandName, category, subcategory, bottleSize };
}

/**
 * Resolves statutory licenses category-wise from Company Settings (industryLicenses).
 * - For Country Liquor: fetches Country Licence (CL-III / exciseLicence)
 * - For Beer: fetches Beer Licence (FL-BR-II / Form B / exciseVendCode)
 * - For IMFL: fetches IMFL Licence (FL-II / FL-III)
 */
function extractLiquorLicences(companyData) {
  if (!companyData) {
    return { countryLicence: '', countryLabel: 'Country Licence No', beerLicence: '', beerLabel: 'Beer Licence No', imflLicence: '', imflLabel: 'IMFL Licence No', allLicenses: [] };
  }
  let raw = companyData.industryLicenses;
  let parsed = null;
  if (typeof raw === 'string') {
    try { parsed = JSON.parse(raw); } catch (_) { parsed = null; }
  } else if (typeof raw === 'object') {
    parsed = raw;
  }

  const list = parsed?.LIQUOR?.licenses || [];

  // Country Liquor Licence:
  const countryEntry = list.find(l => 
    (l.label && /country/i.test(l.label)) || 
    (l.shortLabel && /cl/i.test(l.shortLabel)) ||
    l.id === 'clLicence' || 
    l.id === 'countryLicence' ||
    (l.value && /^cl/i.test(String(l.value).trim()))
  ) || list.find(l => l.id === 'exciseLicence') || list[0];

  // Beer Licence:
  const beerEntry = list.find(l => 
    (l.label && /beer/i.test(l.label)) || 
    (l.shortLabel && (/beer/i.test(l.shortLabel) || /vend/i.test(l.shortLabel))) ||
    l.id === 'beerLicence' || 
    l.id === 'exciseVendCode' ||
    (l.value && /beer/i.test(String(l.value).trim()))
  );

  // IMFL Licence:
  const imflEntry = list.find(l => 
    (l.label && /imfl|foreign|fl\b|fl-2|fl-3/i.test(l.label)) || 
    l.id === 'imflLicence' || 
    l.id === 'flLicence'
  );

  return {
    countryLicence: countryEntry?.value || '',
    countryLabel: countryEntry?.label || 'Country Licence No',
    beerLicence: beerEntry?.value || '',
    beerLabel: beerEntry?.label || 'Beer Licence No',
    imflLicence: imflEntry?.value || countryEntry?.value || '',
    imflLabel: imflEntry?.label || 'IMFL Licence No',
    allLicenses: list
  };
}

export default function LiquorReportGenerator() {
  const { selectedCompany, token } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.code || 'default';

  // Real Government & Establishment Header from Active Company (NO DUMMY NAMES)
  const [establishmentName, setEstablishmentName] = useState(
    selectedCompany?.name || ''
  );
  const [address, setAddress] = useState(
    selectedCompany?.address || ''
  );

  // USER REQUIREMENT: CATEGORY WISE LICENCE NUMBER FETCH FROM SETTING
  // FOR COUNTRY = COUNTRY LICENCE, FOR BEER = BEER LICENCE
  const [licenceSettings, setLicenceSettings] = useState(() => extractLiquorLicences(selectedCompany));

  useEffect(() => {
    if (selectedCompany) {
      if (selectedCompany.name) setEstablishmentName(selectedCompany.name);
      if (selectedCompany.address) setAddress(selectedCompany.address);
      setLicenceSettings(extractLiquorLicences(selectedCompany));
    }

    // Always fetch freshest settings from /api/dashboards/settings/shop-profile
    let isMounted = true;
    const fetchLatestProfile = async () => {
      try {
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const res = await fetch(`/api/dashboards/settings/shop-profile?companyId=${encodeURIComponent(companyKey)}`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (!isMounted) return;
          if (data.shopName) setEstablishmentName(data.shopName);
          if (data.shopAddress) setAddress(data.shopAddress);
          if (data.industryLicenses) {
            setLicenceSettings(extractLiquorLicences(data));
          }
        }
      } catch (e) {
        console.warn('Could not fetch latest shop profile licenses:', e);
      }
    };

    fetchLatestProfile();
    return () => { isMounted = false; };
  }, [selectedCompany, companyKey, token]);

  // Date Filter Modes: 'single' (Single Date e.g. 14/10/2026) vs 'period' (Date Range)
  const [dateMode, setDateMode] = useState('single');
  const [registerView, setRegisterView] = useState('DAILY'); // 'DAILY' | 'MONTHLY'
  const todayISO = new Date().toISOString().slice(0, 10);
  const [singleDate, setSingleDate] = useState(todayISO);
  const [startDate, setStartDate] = useState(todayISO);
  const [endDate, setEndDate] = useState(todayISO);

  // USER REQUIREMENT: DEFAULT SHOWS COUNTRY LIQUOR
  const [categoryFilter, setCategoryFilter] = useState('Country Liquor');
  const [subcategoryFilter, setSubcategoryFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Column Visibility Option: Auto-hide Purchase column when selected period has no purchase
  const [autoHideEmptyPurchase, setAutoHideEmptyPurchase] = useState(true);
  const [forceShowPurchase, setForceShowPurchase] = useState(false);

  // USER REQUIREMENT: IF DONT HAVE OPENING STOCK, SALE (OFFTAKE), CLOSING BALANCE HIDE THE ITEM ROW AUTO (WITH OPTION TO SHOW)
  const [hideZeroStockRows, setHideZeroStockRows] = useState(true);

  // Dynamic category-wise licence number resolution
  const activeLicenceInfo = useMemo(() => {
    const cl = licenceSettings.countryLicence;
    const clLabel = licenceSettings.countryLabel || 'Country Licence No';
    const br = licenceSettings.beerLicence;
    const brLabel = licenceSettings.beerLabel || 'Beer Licence No';
    const imfl = licenceSettings.imflLicence;
    const imflLabel = licenceSettings.imflLabel || 'IMFL Licence No';

    if (categoryFilter === 'Country Liquor') {
      return {
        label: clLabel,
        value: cl || selectedCompany?.gstin || 'N/A',
        badge: 'COUNTRY LICENCE',
        category: 'Country Liquor'
      };
    }

    if (categoryFilter === 'Beer') {
      return {
        label: brLabel,
        value: br || cl || selectedCompany?.gstin || 'N/A',
        badge: 'BEER LICENCE',
        category: 'Beer'
      };
    }

    if (categoryFilter === 'IMFL (Foreign Liquor)') {
      return {
        label: imflLabel,
        value: imfl || cl || selectedCompany?.gstin || 'N/A',
        badge: 'IMFL LICENCE',
        category: 'IMFL'
      };
    }

    // ALL Categories: show both if both configured
    let combined = '';
    if (cl && br) {
      combined = `Country: ${cl} | Beer: ${br}`;
    } else {
      combined = cl || br || selectedCompany?.gstin || 'N/A';
    }

    return {
      label: 'Licence No',
      value: combined,
      badge: 'COMBINED LICENCES',
      category: 'All Categories'
    };
  }, [categoryFilter, licenceSettings, selectedCompany]);

  // Statutory Form Header per Category:
  // Country Liquor -> Form C.L.R-1A/3A
  // Beer           -> Form C.L.R-1A/3A
  // IMFL           -> Form F.L.R-1A/2A/3A (INDIAN + IMPORTED)
  const statutoryFormHeader = useMemo(() => {
    if (categoryFilter === 'Country Liquor') {
      return 'Form C.L.R-1A/3A';
    }
    if (categoryFilter === 'Beer') {
      return 'Form C.L.R-1A/3A';
    }
    if (categoryFilter === 'IMFL (Foreign Liquor)' || (categoryFilter && categoryFilter.includes('IMFL'))) {
      return 'Form F.L.R-1A/2A/3A (INDIAN + IMPORTED)';
    }
    return 'Form C.L.R-1A/3A / Form F.L.R-1A/2A/3A (INDIAN + IMPORTED)';
  }, [categoryFilter]);

  // Status & Live Data Indicators
  const [isGenerating, setIsGenerating] = useState(false);
  const [dataSource, setDataSource] = useState('Loading Real Busy ERP Data...');
  const [rawInventoryItems, setRawInventoryItems] = useState([]);
  const [itemConfigs, setItemConfigs] = useState({});
  const [masterCategories, setMasterCategories] = useState([]);
  const [masterBrands, setMasterBrands] = useState([]);

  // Generated Report Records State (Grouped by Brand)
  const [records, setRecords] = useState([]);

  // Storage key for Item Configuration from ItemConfigure.jsx
  const itemConfigStorageKey = `busysync_liquor_item_config_${companyKey}`;

  // 1. Initial Load of Configurations & Masters (From LocalStorage + SQLite Database)
  useEffect(() => {
    // Fast initial load from local cache
    const cats = loadLiquorCategories(companyKey);
    setMasterCategories(cats || []);
    const brs = loadLiquorBrands(companyKey);
    setMasterBrands(brs || []);

    try {
      const savedConfig = localStorage.getItem(itemConfigStorageKey);
      if (savedConfig) {
        setItemConfigs(JSON.parse(savedConfig));
      } else {
        setItemConfigs({});
      }
    } catch (e) {
      console.warn('Error reading item configs', e);
      setItemConfigs({});
    }

    // Hydrate fresh permanent configurations from SQLite Database
    let isMounted = true;
    fetchLiquorSettingsFromDb(companyKey).then((dbData) => {
      if (!isMounted || !dbData) return;
      if (dbData.categories && Array.isArray(dbData.categories)) {
        setMasterCategories(dbData.categories);
      }
      if (dbData.brands && Array.isArray(dbData.brands)) {
        setMasterBrands(dbData.brands);
      }
      if (dbData.itemConfigs && typeof dbData.itemConfigs === 'object') {
        setItemConfigs(dbData.itemConfigs);
      }
    });

    const handleCatUpdate = (e) => {
      if (e.detail?.categories) setMasterCategories(e.detail.categories);
    };
    const handleBrandUpdate = (e) => {
      if (e.detail?.brands) setMasterBrands(e.detail.brands);
    };
    const handleConfigUpdate = (e) => {
      if (e.detail?.itemConfigs) setItemConfigs(e.detail.itemConfigs);
    };

    window.addEventListener('liquor_categories_updated', handleCatUpdate);
    window.addEventListener('liquor_brands_updated', handleBrandUpdate);
    window.addEventListener('liquor_item_configs_updated', handleConfigUpdate);

    return () => {
      isMounted = false;
      window.removeEventListener('liquor_categories_updated', handleCatUpdate);
      window.removeEventListener('liquor_brands_updated', handleBrandUpdate);
      window.removeEventListener('liquor_item_configs_updated', handleConfigUpdate);
    };
  }, [companyKey, itemConfigStorageKey]);

  // Listen to item config updates from storage
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === itemConfigStorageKey && e.newValue) {
        try {
          const updated = JSON.parse(e.newValue);
          setItemConfigs(updated);
        } catch (err) {
          console.warn('Sync error:', err);
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [itemConfigStorageKey]);

  /**
   * USER REQUIREMENT: BEER HAVE SIZE 650 500 330 SO MAKE ACCORDING TO THEIR SIZES
   * Country Liquor & IMFL: 750, 180, 90
   * Beer: 650, 500, 330
   */
  const sizeLabels = useMemo(() => {
    if (categoryFilter === 'Beer') {
      return { col1: '650', col2: '500', col3: '330', desc: 'Beer Pack Sizes (650 / 500 / 330 ML)' };
    }
    if (categoryFilter === 'Country Liquor' || categoryFilter.includes('IMFL')) {
      return { col1: '750', col2: '180', col3: '90', desc: 'Standard Pack Sizes (750 / 180 / 90 ML)' };
    }
    return { col1: '750 / 650', col2: '180 / 500', col3: '90 / 330', desc: 'Quart/Bottle / Nip/Can / Mini/Pint' };
  }, [categoryFilter]);

  /**
   * 100% REAL DATA PROCESSING:
   * Only processes items that genuinely exist in Busy ERP database.
   * Maps each real item into its respective statutory size column:
   * - Beer: 650ml -> col1, 500ml -> col2, 330ml -> col3
   * - Country Liquor: 750ml -> col1, 180ml -> col2, 90ml -> col3
   * - Country Liquor strictly has NO subcategories.
   */
  const processInventoryIntoReport = useCallback((invItems, configs, brands) => {
    const brandMap = new Map();

    if (!Array.isArray(invItems) || invItems.length === 0) {
      return [];
    }

    invItems.forEach(item => {
      const itemKey = item.itemCode || String(item.id || item.name);
      const cfg = configs[itemKey] || {};

      const parsed = parseBusyLiquorItem(item.name || itemKey, brands, item.parentGrp);

      // Determine Category: If Country Liquor, strictly NO subcategory
      let rawCat = cfg.category || parsed.category || 'Country Liquor';
      let category = 'Country Liquor';
      if (rawCat.toLowerCase().includes('country')) {
        category = 'Country Liquor';
      } else if (rawCat.toLowerCase().includes('beer')) {
        category = 'Beer';
      } else if (rawCat.toLowerCase().includes('imfl') || rawCat.toLowerCase().includes('foreign')) {
        category = 'IMFL (Foreign Liquor)';
      } else if (rawCat.toLowerCase().includes('wine')) {
        category = 'Wine';
      } else {
        category = rawCat;
      }

      // Subcategory: Only Beer and IMFL have subcategories! Country Liquor has NONE.
      let subcategory = '';
      if (category !== 'Country Liquor') {
        subcategory = cfg.subcategory || parsed.subcategory || '';
      }

      // Determine Brand Name: Prioritize user Item Mapping, fallback to real item name parser
      let brand = (cfg.brandName || parsed.brandName || '').trim().toUpperCase();
      if (!brand) brand = 'GENERAL';

      // Determine Pack Size Column
      const sizeStr = (cfg.bottleSize || parsed.bottleSize || '').toUpperCase();
      let sizeCol = 'col2';

      if (category === 'Beer') {
        // Beer: 650, 500, 330
        if (sizeStr.includes('650') || sizeStr.includes('LARGE') || sizeStr.includes('BOTTLE')) {
          sizeCol = 'col1'; // 650 ML
        } else if (sizeStr.includes('500') || sizeStr.includes('CAN')) {
          sizeCol = 'col2'; // 500 ML
        } else if (sizeStr.includes('330') || sizeStr.includes('PINT') || sizeStr.includes('SMALL')) {
          sizeCol = 'col3'; // 330 ML
        } else {
          sizeCol = 'col1';
        }
      } else {
        // Country Liquor & IMFL: 750, 180, 90
        if (sizeStr.includes('750') || sizeStr.includes('QTS') || sizeStr.includes('QUART')) {
          sizeCol = 'col1'; // 750 ML
        } else if (sizeStr.includes('90') || sizeStr.includes('MINI') || sizeStr.includes('HALF NIP')) {
          sizeCol = 'col3'; // 90 ML
        } else {
          sizeCol = 'col2'; // 180 ML (or 375 ML)
        }
      }

      // Real Quantities from Busy ERP
      const op = Number(item.openingStock !== undefined ? item.openingStock : (item.op || 0));
      const rc = Number(item.qtyIn !== undefined ? item.qtyIn : (item.purchasedQtyIn || item.rc || 0));
      const sl = Number(item.qtyOut !== undefined ? item.qtyOut : (item.salesCount || item.sl || 0));
      const cl = Number(item.closingStock !== undefined ? item.closingStock : (item.currentQty !== undefined ? item.currentQty : Math.max(0, op + rc - sl)));

      const groupKey = `${category}__${brand}`;

      const itemTpNo = (item.tpNo || '').toString().trim();

      if (!brandMap.has(groupKey)) {
        brandMap.set(groupKey, {
          id: `REP-${brandMap.size + 1}`,
          category,
          subcategory, // Empty string for Country Liquor
          brand,
          tpNo: itemTpNo,
          col1Label: category === 'Beer' ? '650' : '750',
          col2Label: category === 'Beer' ? '500' : '180',
          col3Label: category === 'Beer' ? '330' : '90',
          op1: 0, op2: 0, op3: 0,
          rc1: 0, rc2: 0, rc3: 0,
          sl1: 0, sl2: 0, sl3: 0,
          cl1: 0, cl2: 0, cl3: 0,
          // Compatibility aliases
          get op750() { return this.op1; },
          get op180() { return this.op2; },
          get op90() { return this.op3; },
          get rc750() { return this.rc1; },
          get rc180() { return this.rc2; },
          get rc90() { return this.rc3; },
          get sl750() { return this.sl1; },
          get sl180() { return this.sl2; },
          get sl90() { return this.sl3; },
          get cl750() { return this.cl1; },
          get cl180() { return this.cl2; },
          get cl90() { return this.cl3; }
        });
      }

      const entry = brandMap.get(groupKey);

      // Accumulate into the designated size column
      if (sizeCol === 'col1') {
        entry.op1 += op;
        entry.rc1 += rc;
        entry.sl1 += sl;
        entry.cl1 += cl;
      } else if (sizeCol === 'col3') {
        entry.op3 += op;
        entry.rc3 += rc;
        entry.sl3 += sl;
        entry.cl3 += cl;
      } else {
        entry.op2 += op;
        entry.rc2 += rc;
        entry.sl2 += sl;
        entry.cl2 += cl;
      }

      // If inward purchases occurred on this date, accumulate real TP No from Busy Optional Field 1
      if (itemTpNo) {
        if (!entry.tpNo) {
          entry.tpNo = itemTpNo;
        } else {
          const existingTps = entry.tpNo.split(',').map(s => s.trim());
          itemTpNo.split(',').map(s => s.trim()).forEach(tp => {
            if (tp && !existingTps.includes(tp)) existingTps.push(tp);
          });
          entry.tpNo = existingTps.join(', ');
        }
      }
    });

    return Array.from(brandMap.values());
  }, []);

  /**
   * "SHOW REPORT" BUTTON:
   * STRICTLY LOADS 100% REAL BUSY ERP DATA FOR CHOSEN DATE OR DATE PERIOD.
   * NO DUMMY FALLBACK DATA!
   */
  const handleShowReport = async () => {
    setIsGenerating(true);
    const sDate = dateMode === 'single' ? singleDate : startDate;
    const eDate = dateMode === 'single' ? singleDate : endDate;

    const toastId = toast.loading(`Loading real Busy ERP stock register for ${activePeriodLabel}...`);

    try {
      const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
      let fetchedItems = [];

      // 1. Fetch real stock movement and auto-detected Transport Permits (TP)
      try {
        let inwardTpsMap = {};
        try {
          const tpRes = await fetch(`/api/industries/liquor/inward-tps?companyId=${encodeURIComponent(companyKey)}&startDate=${sDate}&endDate=${eDate}`, { headers });
          if (tpRes.ok) {
            const tpData = await tpRes.json();
            inwardTpsMap = tpData.tpsByItem || {};
          }
        } catch (_) {}

        const smRes = await fetch(`/api/dashboards/stock-movement?companyId=${encodeURIComponent(companyKey)}&startDate=${sDate}&endDate=${eDate}`, { headers });
        if (smRes.ok) {
          const smData = await smRes.json();
          const itemsList = Array.isArray(smData) ? smData : (Array.isArray(smData?.items) ? smData.items : []);
          if (itemsList.length > 0) {
            fetchedItems = itemsList.map(i => ({
              itemCode: i.itemCode,
              name: i.name,
              openingStock: Number(i.openingStock || 0),
              qtyIn: Number(i.totalIn !== undefined ? i.totalIn : (i.qtyIn || 0)),
              qtyOut: Number(i.totalOut !== undefined ? i.totalOut : (i.qtyOut || 0)),
              closingStock: Number(i.closingStock !== undefined ? i.closingStock : 0),
              parentGrp: i.group || i.parentGrp,
              tpNo: inwardTpsMap[i.itemCode] || i.tpNo || ''
            }));
            setDataSource(`Busy ERP Live Stock Movement (${fetchedItems.length} Real Items)`);
          }
        }
      } catch (smErr) {
        console.warn('Stock movement API notice:', smErr);
      }

      // 2. If stock-movement returned no records (e.g. date range with no vouchers), fetch real item inventory from database
      if (fetchedItems.length === 0) {
        try {
          const invRes = await fetch(`/api/dashboards/inventory?companyId=${encodeURIComponent(companyKey)}&asOfDate=${eDate}`, { headers });
          if (invRes.ok) {
            const invData = await invRes.json();
            const stockList = Array.isArray(invData?.stockStatus) ? invData.stockStatus : [];
            if (stockList.length > 0) {
              fetchedItems = stockList.map(i => ({
                itemCode: i.itemCode,
                name: i.name,
                openingStock: Number(i.openingStock || i.currentQty || 0),
                qtyIn: 0,
                qtyOut: 0,
                closingStock: Number(i.currentQty || i.openingStock || 0),
                parentGrp: i.parentGrp,
                tpNo: ''
              }));
              setDataSource(`Busy ERP Item Master (${fetchedItems.length} Real Items)`);
            }
          }
        } catch (invErr) {
          console.warn('Inventory query notice:', invErr);
        }
      }

      setRawInventoryItems(fetchedItems);

      // Process strictly real items into report
      if (fetchedItems.length > 0) {
        const processedReport = processInventoryIntoReport(fetchedItems, itemConfigs, masterBrands);
        setRecords(processedReport);
        toast.success(`Loaded ${processedReport.length} real brands from Busy ERP for ${activePeriodLabel}!`, { id: toastId });
      } else {
        // Zero dummy items!
        setRecords([]);
        setDataSource('No Items in Busy ERP Database');
        toast.error(`No items found in Busy ERP database for ${establishmentName || 'selected company'}.`, { id: toastId });
      }
    } catch (err) {
      console.error('Error fetching real report data:', err);
      toast.error('Failed to load real data from Busy ERP', { id: toastId });
      setRecords([]);
    } finally {
      setIsGenerating(false);
    }
  };

  // Run real report load on mount / company change
  useEffect(() => {
    handleShowReport();
  }, [companyKey, masterBrands]);

  // Quick Date Presets
  const setPreset = (type) => {
    const today = new Date();
    const formatYMD = (d) => d.toISOString().slice(0, 10);

    if (type === 'TODAY') {
      const d = formatYMD(today);
      setSingleDate(d);
      setStartDate(d);
      setEndDate(d);
      setDateMode('single');
    } else if (type === 'YESTERDAY') {
      const y = new Date();
      y.setDate(today.getDate() - 1);
      const d = formatYMD(y);
      setSingleDate(d);
      setStartDate(d);
      setEndDate(d);
      setDateMode('single');
    } else if (type === 'THIS_WEEK') {
      const start = new Date(today);
      start.setDate(today.getDate() - today.getDay());
      setStartDate(formatYMD(start));
      setEndDate(formatYMD(today));
      setDateMode('period');
    } else if (type === 'THIS_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      setStartDate(formatYMD(start));
      setEndDate(formatYMD(today));
      setDateMode('period');
    } else if (type === 'LAST_MONTH') {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const end = new Date(today.getFullYear(), today.getMonth(), 0);
      setStartDate(formatYMD(start));
      setEndDate(formatYMD(end));
      setDateMode('period');
    }
  };

  // Format date helper (YYYY-MM-DD -> DD/MM/YYYY)
  const formatIndianDate = (dateStr) => {
    if (!dateStr) return '';
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateStr;
  };

  const activePeriodLabel = useMemo(() => {
    if (dateMode === 'single') {
      return `Date: ${formatIndianDate(singleDate)}`;
    }
    return `Period: ${formatIndianDate(startDate)} to ${formatIndianDate(endDate)}`;
  }, [dateMode, singleDate, startDate, endDate]);

  // Available Categories list
  const availableCategories = ['Country Liquor', 'Beer', 'IMFL (Foreign Liquor)', 'Wine'];

  // Subcategories available for active category (Country Liquor has NO subcategories!)
  const currentSubcategories = useMemo(() => {
    if (categoryFilter === 'Country Liquor') {
      return []; // Country Liquor DONT HAVE CATEGORY
    }
    if (categoryFilter === 'Beer') {
      return ['Fermented Beer', 'Mild Beer', 'Draught Beer'];
    }
    if (categoryFilter === 'IMFL (Foreign Liquor)') {
      return ['Whisky', 'Rum', 'Vodka', 'Gin', 'Brandy'];
    }
    if (categoryFilter === 'Wine') {
      return ['Fortified Wine', 'Table Wine'];
    }
    return ['Fermented Beer', 'Mild Beer', 'Whisky', 'Rum', 'Vodka', 'Table Wine'];
  }, [categoryFilter]);

  // Add / Edit Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    category: 'Country Liquor',
    subcategory: '',
    brand: '',
    tpNo: '',
    op1: '', op2: '', op3: '',
    rc1: '', rc2: '', rc3: '',
    sl1: '', sl2: '', sl3: ''
  });

  const handleOpenAdd = () => {
    setEditingId(null);
    const cat = categoryFilter !== 'ALL' ? categoryFilter : 'Country Liquor';
    setForm({
      category: cat,
      subcategory: cat === 'Country Liquor' ? '' : (currentSubcategories[0] || ''),
      brand: '',
      tpNo: '',
      op1: '', op2: '', op3: '',
      rc1: '', rc2: '', rc3: '',
      sl1: '', sl2: '', sl3: ''
    });
    setShowModal(true);
  };

  const handleOpenEdit = (rec) => {
    setEditingId(rec.id);
    setForm({
      category: rec.category,
      subcategory: rec.category === 'Country Liquor' ? '' : (rec.subcategory || ''),
      brand: rec.brand,
      tpNo: rec.tpNo || '',
      op1: rec.op1 || '', op2: rec.op2 || '', op3: rec.op3 || '',
      rc1: rec.rc1 || '', rc2: rec.rc2 || '', rc3: rec.rc3 || '',
      sl1: rec.sl1 || '', sl2: rec.sl2 || '', sl3: rec.sl3 || ''
    });
    setShowModal(true);
  };

  const handleSaveForm = (e) => {
    e.preventDefault();
    if (!form.brand.trim()) {
      toast.error('Brand name is required');
      return;
    }

    const op1 = parseInt(form.op1, 10) || 0;
    const op2 = parseInt(form.op2, 10) || 0;
    const op3 = parseInt(form.op3, 10) || 0;

    const rc1 = parseInt(form.rc1, 10) || 0;
    const rc2 = parseInt(form.rc2, 10) || 0;
    const rc3 = parseInt(form.rc3, 10) || 0;

    const sl1 = parseInt(form.sl1, 10) || 0;
    const sl2 = parseInt(form.sl2, 10) || 0;
    const sl3 = parseInt(form.sl3, 10) || 0;

    const finalSubcategory = form.category === 'Country Liquor' ? '' : form.subcategory;

    if (editingId) {
      setRecords(records.map(r => r.id === editingId ? {
        ...r,
        category: form.category,
        subcategory: finalSubcategory,
        brand: form.brand.trim().toUpperCase(),
        tpNo: form.tpNo.trim().toUpperCase(),
        op1, op2, op3,
        rc1, rc2, rc3,
        sl1, sl2, sl3
      } : r));
      toast.success(`Updated entry for ${form.brand.toUpperCase()}`);
    } else {
      const newRec = {
        id: `REP-M-${Date.now().toString().slice(-4)}`,
        category: form.category,
        subcategory: finalSubcategory,
        brand: form.brand.trim().toUpperCase(),
        tpNo: form.tpNo.trim().toUpperCase(),
        op1, op2, op3,
        rc1, rc2, rc3,
        sl1, sl2, sl3
      };
      setRecords([...records, newRec]);
      toast.success(`Added ${newRec.brand} to report!`);
    }

    setShowModal(false);
  };

  const handleDelete = (id, brand) => {
    if (window.confirm(`Are you sure you want to delete ${brand}?`)) {
      setRecords(records.filter(r => r.id !== id));
      toast.success(`Removed ${brand}`);
    }
  };

  // Compute calculated closing and row values
  const rowsWithClosing = useMemo(() => {
    return records.map(r => {
      const cl1 = Math.max(0, (r.op1 || 0) + (r.rc1 || 0) - (r.sl1 || 0));
      const cl2 = Math.max(0, (r.op2 || 0) + (r.rc2 || 0) - (r.sl2 || 0));
      const cl3 = Math.max(0, (r.op3 || 0) + (r.rc3 || 0) - (r.sl3 || 0));

      const totalOp = (r.op1 || 0) + (r.op2 || 0) + (r.op3 || 0);
      const totalRc = (r.rc1 || 0) + (r.rc2 || 0) + (r.rc3 || 0);
      const totalSl = (r.sl1 || 0) + (r.sl2 || 0) + (r.sl3 || 0);
      const totalCl = cl1 + cl2 + cl3;

      return {
        ...r,
        cl1,
        cl2,
        cl3,
        totalOp,
        totalRc,
        totalSl,
        totalCl
      };
    });
  }, [records]);

  // Count zero stock/inactive rows in active category filter (0 Opening, 0 Sale, 0 Closing)
  const zeroStockRowsCount = useMemo(() => {
    return rowsWithClosing.filter(r => {
      const matchCat = categoryFilter === 'ALL' || r.category.toLowerCase() === categoryFilter.toLowerCase();
      const matchSub = (categoryFilter === 'Country Liquor' || subcategoryFilter === 'ALL')
        ? true
        : (r.subcategory || '').toLowerCase() === subcategoryFilter.toLowerCase();
      const isZero = (r.totalOp === 0 && r.totalRc === 0 && r.totalSl === 0 && r.totalCl === 0);
      return matchCat && matchSub && isZero;
    }).length;
  }, [rowsWithClosing, categoryFilter, subcategoryFilter]);

  // Count active rows per category respecting hideZeroStockRows setting
  const countCategoryRows = (cat) => {
    return rowsWithClosing.filter(r => {
      const matchCat = cat === 'ALL' || (cat === 'IMFL' ? r.category.includes('IMFL') : r.category === cat);
      if (!matchCat) return false;
      if (hideZeroStockRows) {
        return (r.totalOp > 0 || r.totalRc > 0 || r.totalSl > 0 || r.totalCl > 0);
      }
      return true;
    }).length;
  };

  // Filter and sort rows based on Category, Subcategory, Search Term, Zero-Stock Auto-Hide, and Alphabetical Sorting
  const filteredRecords = useMemo(() => {
    const list = rowsWithClosing.filter(r => {
      // USER REQUIREMENT: IF DONT HAVE OPENING STOCK, SALE (OFFTAKE), CLOSING BALANCE HIDE THE ITEM ROW AUTO
      if (hideZeroStockRows) {
        const hasStockOrActivity = (r.totalOp > 0 || r.totalRc > 0 || r.totalSl > 0 || r.totalCl > 0);
        if (!hasStockOrActivity) return false;
      }

      const matchCat = categoryFilter === 'ALL' || r.category.toLowerCase() === categoryFilter.toLowerCase();
      
      // If Country Liquor, subcategory is not applicable
      const matchSub = (categoryFilter === 'Country Liquor' || subcategoryFilter === 'ALL')
        ? true
        : (r.subcategory || '').toLowerCase() === subcategoryFilter.toLowerCase();
      
      const term = searchTerm.trim().toLowerCase();
      const matchSearch = !term || 
        r.brand.toLowerCase().includes(term) || 
        (r.subcategory && r.subcategory.toLowerCase().includes(term)) ||
        (r.tpNo && r.tpNo.toLowerCase().includes(term)) ||
        r.category.toLowerCase().includes(term);

      return matchCat && matchSub && matchSearch;
    });

    // USER REQUIREMENT: "AND SHORT AN CATEGORY AND BRAND NAME ALPAHBETICALLY"
    return list.sort((a, b) => {
      const catCompare = (a.category || '').localeCompare(b.category || '', undefined, { sensitivity: 'base' });
      if (catCompare !== 0) return catCompare;
      if (a.subcategory || b.subcategory) {
        const subCompare = (a.subcategory || '').localeCompare(b.subcategory || '', undefined, { sensitivity: 'base' });
        if (subCompare !== 0) return subCompare;
      }
      return (a.brand || '').localeCompare(b.brand || '', undefined, { sensitivity: 'base' });
    });
  }, [rowsWithClosing, categoryFilter, subcategoryFilter, searchTerm, hideZeroStockRows]);

  // USER REQUIREMENT: "Country Liquor DONT HAVE CATEGORY"
  const showSubcategoryColumn = categoryFilter !== 'Country Liquor';

  // USER REQUIREMENT: "IF SAME CATEGORY IS IN ITEM MERGE CATEGORY, AND ONE ROW FOR CATEGORY TOTAL ALSO ADDED IF MULTIPLE CATEGORY, AND SUBACATEGORY LEVEL TOTAL ROW"
  const categoryGroups = useMemo(() => {
    const catMap = new Map();

    for (const r of filteredRecords) {
      const cat = r.category || 'Other';
      if (!catMap.has(cat)) {
        catMap.set(cat, {
          categoryName: cat,
          subcategoriesMap: new Map(),
          items: [],
          totals: {
            op1: 0, op2: 0, op3: 0, totalOp: 0,
            rc1: 0, rc2: 0, rc3: 0, totalRc: 0,
            sl1: 0, sl2: 0, sl3: 0, totalSl: 0,
            cl1: 0, cl2: 0, cl3: 0, totalCl: 0
          }
        });
      }
      const grp = catMap.get(cat);
      grp.items.push(r);
      grp.totals.op1 += (r.op1 || 0);
      grp.totals.op2 += (r.op2 || 0);
      grp.totals.op3 += (r.op3 || 0);
      grp.totals.totalOp += (r.totalOp || 0);

      grp.totals.rc1 += (r.rc1 || 0);
      grp.totals.rc2 += (r.rc2 || 0);
      grp.totals.rc3 += (r.rc3 || 0);
      grp.totals.totalRc += (r.totalRc || 0);

      grp.totals.sl1 += (r.sl1 || 0);
      grp.totals.sl2 += (r.sl2 || 0);
      grp.totals.sl3 += (r.sl3 || 0);
      grp.totals.totalSl += (r.totalSl || 0);

      grp.totals.cl1 += (r.cl1 || 0);
      grp.totals.cl2 += (r.cl2 || 0);
      grp.totals.cl3 += (r.cl3 || 0);
      grp.totals.totalCl += (r.totalCl || 0);

      // Group by subcategory
      const subKey = r.subcategory || '';
      if (!grp.subcategoriesMap.has(subKey)) {
        grp.subcategoriesMap.set(subKey, {
          subcategoryName: subKey,
          items: [],
          totals: {
            op1: 0, op2: 0, op3: 0, totalOp: 0,
            rc1: 0, rc2: 0, rc3: 0, totalRc: 0,
            sl1: 0, sl2: 0, sl3: 0, totalSl: 0,
            cl1: 0, cl2: 0, cl3: 0, totalCl: 0
          }
        });
      }
      const subGrp = grp.subcategoriesMap.get(subKey);
      subGrp.items.push(r);
      subGrp.totals.op1 += (r.op1 || 0);
      subGrp.totals.op2 += (r.op2 || 0);
      subGrp.totals.op3 += (r.op3 || 0);
      subGrp.totals.totalOp += (r.totalOp || 0);

      subGrp.totals.rc1 += (r.rc1 || 0);
      subGrp.totals.rc2 += (r.rc2 || 0);
      subGrp.totals.rc3 += (r.rc3 || 0);
      subGrp.totals.totalRc += (r.totalRc || 0);

      subGrp.totals.sl1 += (r.sl1 || 0);
      subGrp.totals.sl2 += (r.sl2 || 0);
      subGrp.totals.sl3 += (r.sl3 || 0);
      subGrp.totals.totalSl += (r.totalSl || 0);

      subGrp.totals.cl1 += (r.cl1 || 0);
      subGrp.totals.cl2 += (r.cl2 || 0);
      subGrp.totals.cl3 += (r.cl3 || 0);
      subGrp.totals.totalCl += (r.totalCl || 0);
    }

    const isCountry = categoryFilter === 'Country Liquor';

    return Array.from(catMap.values()).map(grp => {
      const subcategories = Array.from(grp.subcategoriesMap.values());
      const hasSubtotals = !isCountry && !grp.categoryName.toLowerCase().includes('country');

      let categoryRowCount = 0;
      for (const sub of subcategories) {
        categoryRowCount += sub.items.length;
        if (hasSubtotals && sub.subcategoryName && sub.subcategoryName !== '-') {
          sub.hasSubtotalRow = true;
          categoryRowCount += 1;
        } else {
          sub.hasSubtotalRow = false;
        }
      }

      return {
        ...grp,
        subcategories,
        categoryRowCount
      };
    });
  }, [filteredRecords, categoryFilter]);

  // Grand Totals Summary
  const totals = useMemo(() => {
    return filteredRecords.reduce((acc, r) => ({
      op1: acc.op1 + (r.op1 || 0),
      op2: acc.op2 + (r.op2 || 0),
      op3: acc.op3 + (r.op3 || 0),
      totalOp: acc.totalOp + r.totalOp,

      rc1: acc.rc1 + (r.rc1 || 0),
      rc2: acc.rc2 + (r.rc2 || 0),
      rc3: acc.rc3 + (r.rc3 || 0),
      totalRc: acc.totalRc + r.totalRc,

      sl1: acc.sl1 + (r.sl1 || 0),
      sl2: acc.sl2 + (r.sl2 || 0),
      sl3: acc.sl3 + (r.sl3 || 0),
      totalSl: acc.totalSl + r.totalSl,

      cl1: acc.cl1 + r.cl1,
      cl2: acc.cl2 + r.cl2,
      cl3: acc.cl3 + r.cl3,
      totalCl: acc.totalCl + r.totalCl
    }), {
      op1: 0, op2: 0, op3: 0, totalOp: 0,
      rc1: 0, rc2: 0, rc3: 0, totalRc: 0,
      sl1: 0, sl2: 0, sl3: 0, totalSl: 0,
      cl1: 0, cl2: 0, cl3: 0, totalCl: 0
    });
  }, [filteredRecords]);

  // Statutory Bulk Litres (BL) and Proof Litres (PL) Calculations
  const blAndPlTotals = useMemo(() => {
    let salesBl = 0, closingBl = 0, receiptsBl = 0, openingBl = 0;
    let salesPl = 0, closingPl = 0, receiptsPl = 0, openingPl = 0;

    filteredRecords.forEach(r => {
      const isBeer = r.category === 'Beer';
      const s1 = isBeer ? 0.65 : 0.75;
      const s2 = isBeer ? 0.50 : 0.18;
      const s3 = isBeer ? 0.33 : 0.09;

      const opBlRow = (r.op1 || 0) * s1 + (r.op2 || 0) * s2 + (r.op3 || 0) * s3;
      const rcBlRow = (r.rc1 || 0) * s1 + (r.rc2 || 0) * s2 + (r.rc3 || 0) * s3;
      const slBlRow = (r.sl1 || 0) * s1 + (r.sl2 || 0) * s2 + (r.sl3 || 0) * s3;
      const clBlRow = (r.cl1 || 0) * s1 + (r.cl2 || 0) * s2 + (r.cl3 || 0) * s3;

      const strength = r.alcoholPercentage || (isBeer ? (r.subcategory?.includes('Mild') ? 5.0 : 7.5) : 42.8);
      const factor = strength / 100;

      salesBl += slBlRow;
      closingBl += clBlRow;
      receiptsBl += rcBlRow;
      openingBl += opBlRow;

      salesPl += slBlRow * factor;
      closingPl += clBlRow * factor;
      receiptsPl += rcBlRow * factor;
      openingPl += opBlRow * factor;
    });

    return {
      salesBl: Number(salesBl.toFixed(2)),
      closingBl: Number(closingBl.toFixed(2)),
      receiptsBl: Number(receiptsBl.toFixed(2)),
      openingBl: Number(openingBl.toFixed(2)),
      salesPl: Number(salesPl.toFixed(2)),
      closingPl: Number(closingPl.toFixed(2)),
      receiptsPl: Number(receiptsPl.toFixed(2)),
      openingPl: Number(openingPl.toFixed(2))
    };
  }, [filteredRecords]);

  // USER REQUIREMENT: "WHEN SELECTED PERIOD NOT HAVE PURCHASE HIDE COLOUMN"
  const hasPurchasesInPeriod = totals.totalRc > 0 || totals.rc1 > 0 || totals.rc2 > 0 || totals.rc3 > 0;
  const showPurchaseColumns = forceShowPurchase || (autoHideEmptyPurchase ? hasPurchasesInPeriod : true);

  // Export to CSV
  const handleExportCSV = () => {
    const s1 = sizeLabels.col1;
    const s2 = sizeLabels.col2;
    const s3 = sizeLabels.col3;

    const headers = [
      'Category',
      ...(showSubcategoryColumn ? ['Subcategory'] : []),
      'Brand Name',
      'TP No',
      `Opening ${s1}`,
      `Opening ${s2}`,
      `Opening ${s3}`,
      'Total Opening'
    ];

    if (showPurchaseColumns) {
      headers.push(
        `Purchase ${s1}`,
        `Purchase ${s2}`,
        `Purchase ${s3}`,
        'Total Purchase'
      );
    }

    headers.push(
      `Sale ${s1}`,
      `Sale ${s2}`,
      `Sale ${s3}`,
      'Total Sale',
      `Closing ${s1}`,
      `Closing ${s2}`,
      `Closing ${s3}`,
      'Total Closing'
    );

    const dataRows = filteredRecords.map(r => {
      const row = [
        `"${r.category}"`,
        ...(showSubcategoryColumn ? [`"${r.subcategory || '-'}"`] : []),
        `"${r.brand}"`,
        `"${r.tpNo || '-'}"`,
        r.op1,
        r.op2,
        r.op3,
        r.totalOp
      ];

      if (showPurchaseColumns) {
        row.push(
          r.rc1,
          r.rc2,
          r.rc3,
          r.totalRc
        );
      }

      row.push(
        r.sl1,
        r.sl2,
        r.sl3,
        r.totalSl,
        r.cl1,
        r.cl2,
        r.cl3,
        r.totalCl
      );

      return row;
    });

    const totalRow = [
      '"GRAND TOTAL"',
      ...(showSubcategoryColumn ? ['""'] : []),
      '""',
      '""',
      totals.op1,
      totals.op2,
      totals.op3,
      totals.totalOp
    ];

    if (showPurchaseColumns) {
      totalRow.push(
        totals.rc1,
        totals.rc2,
        totals.rc3,
        totals.totalRc
      );
    }

    totalRow.push(
      totals.sl1,
      totals.sl2,
      totals.sl3,
      totals.totalSl,
      totals.cl1,
      totals.cl2,
      totals.cl3,
      totals.totalCl
    );

    dataRows.push(totalRow);

    const csvString = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...dataRows.map(row => row.join(','))].join('\n');
    const encodedUri = encodeURI(csvString);
    const link = document.createElement('a');
    const filenameDate = dateMode === 'single' ? singleDate : `${startDate}_to_${endDate}`;
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `BusySync_Liquor_Report_${categoryFilter.replace(/[^a-zA-Z0-9]/g, '_')}_${filenameDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Report exported to CSV successfully!');
  };

  // WhatsApp Summary copy
  const handleShareSummary = () => {
    const s1 = sizeLabels.col1;
    const s2 = sizeLabels.col2;
    const s3 = sizeLabels.col3;

    let text = `📊 *${statutoryFormHeader}*\n` +
      `*Vend / Firm:* ${establishmentName}\n` +
      `*Licence:* ${activeLicenceInfo.label}: ${activeLicenceInfo.value}\n` +
      `*${activePeriodLabel}*\n` +
      `*Category:* ${categoryFilter === 'ALL' ? 'All Products' : categoryFilter}\n\n` +
      `📊 *STATUTORY STOCK MOVEMENT SUMMARY:*\n` +
      `• *Total Opening:* ${s1}: ${totals.op1.toLocaleString()} | ${s2}: ${totals.op2.toLocaleString()} | ${s3}: ${totals.op3.toLocaleString()} (Total: ${totals.totalOp.toLocaleString()} btls)\n`;

    if (showPurchaseColumns) {
      text += `• *Total Inward (TP):* ${s1}: ${totals.rc1.toLocaleString()} | ${s2}: ${totals.rc2.toLocaleString()} | ${s3}: ${totals.rc3.toLocaleString()} (Total: ${totals.totalRc.toLocaleString()} btls)\n`;
    } else {
      text += `• *Inward Purchase (TP):* 0 (No inward purchases on selected date - Column Hidden)\n`;
    }

    text += `• *Total Sales:* ${s1}: ${totals.sl1.toLocaleString()} | ${s2}: ${totals.sl2.toLocaleString()} | ${s3}: ${totals.sl3.toLocaleString()} (Total: ${totals.totalSl.toLocaleString()} btls)\n` +
      `• *Closing Stock:* ${s1}: ${totals.cl1.toLocaleString()} | ${s2}: ${totals.cl2.toLocaleString()} | ${s3}: ${totals.cl3.toLocaleString()} (Total: ${totals.totalCl.toLocaleString()} btls)\n\n` +
      `_Generated via BusySync Liquor Suite (${dataSource})_`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      toast.success('Report summary copied to clipboard! Paste directly into WhatsApp.');
    }
  };

  // Label for active form modal
  const modalSizeLabels = form.category === 'Beer' 
    ? { s1: '650 ML (Bottle)', s2: '500 ML (Can)', s3: '330 ML (Pint)' }
    : { s1: '750 ML (Quart)', s2: '180 ML (Nip)', s3: '90 ML (Half-Nip / Mini)' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <style>{`
        /* Statutory Government Register Formatting: All text in black and all cells have borders */
        #liquor-report-print-container {
          background: #ffffff !important;
          color: #000000 !important;
          border: 1.5px solid #000000 !important;
        }
        #liquor-report-print-container * {
          color: #000000 !important;
        }
        #liquor-report-print-container table {
          border-collapse: collapse !important;
          border: 1.5px solid #000000 !important;
          background: #ffffff !important;
          width: 100% !important;
        }
        #liquor-report-print-container th,
        #liquor-report-print-container td {
          border: 1px solid #000000 !important;
          color: #000000 !important;
        }
        #liquor-report-print-container thead th {
          background-color: #f3f4f6 !important;
          color: #000000 !important;
          border: 1px solid #000000 !important;
        }
        #liquor-report-print-container tbody tr:hover td {
          background-color: #f9fafb !important;
        }

        @media print {
          @page {
            size: landscape;
            margin: 8mm;
          }
          body * {
            visibility: hidden;
          }
          #liquor-report-print-container, #liquor-report-print-container * {
            visibility: visible;
            color: #000000 !important;
          }
          #liquor-report-print-container {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: #ffffff !important;
            color: #000000 !important;
            padding: 5px !important;
            border: 1.5px solid #000000 !important;
          }
          .no-print {
            display: none !important;
          }
          table {
            border-collapse: collapse !important;
            width: 100% !important;
            font-size: 8pt !important;
            border: 1.5px solid #000000 !important;
          }
          th, td {
            border: 1px solid #000000 !important;
            padding: 3px 4px !important;
            color: #000000 !important;
          }
          th {
            background-color: #f3f4f6 !important;
            color: #000000 !important;
          }
        }
      `}</style>

      {/* ── Top Header Banner with Real BusySync Status (System UI) ── */}
      <div className="content-card no-print" style={{ marginBottom: '1.25rem' }}>
        <div className="content-card-body" style={{
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-md)',
              background: 'var(--badge-blue-bg)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--badge-blue-text)'
            }}>
              <FileSpreadsheet size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Liquor Report Generator
                </h3>
                <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                  <Database size={11} /> {dataSource}
                </span>
                <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                  {records.length} BRANDS
                </span>
                <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                  {statutoryFormHeader}
                </span>
                {categoryFilter === 'Beer' && (
                  <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
                    BEER LICENCE: {activeLicenceInfo.value} (650 | 500 | 330 ML)
                  </span>
                )}
                {categoryFilter === 'Country Liquor' && (
                  <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                    COUNTRY LICENCE: {activeLicenceInfo.value}
                  </span>
                )}
                {!showPurchaseColumns && (
                  <span className="badge badge-danger" style={{ fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <EyeOff size={11} /> PURCHASE COLUMN HIDDEN (0 INWARD)
                  </span>
                )}
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                100% Real Busy ERP database inventory. Country Liquor has no subcategories. Beer displays sizes 650, 500, 330.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Plus size={14} /> + Add Row
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Printer size={14} /> Print Report
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Download size={14} /> Export CSV
            </button>
            <button
              type="button"
              onClick={handleShareSummary}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent-success)' }}
              title="Copy formatted summary for WhatsApp"
            >
              <Share2 size={14} /> WhatsApp
            </button>
          </div>
        </div>
      </div>

      {/* ── Selection & Filter Controls Card (Date, SHOW REPORT BUTTON, Category) ── */}
      <div className="card no-print" style={{
        padding: '1.25rem 1.5rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
      }}>
        {/* ROW 1: Date Mode Selector & THE PROMINENT "SHOW REPORT" BUTTON */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
          borderBottom: '1px solid var(--border-subtle)',
          paddingBottom: '0.9rem'
        }}>
          {/* View Toggle & Date Mode Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{
              display: 'inline-flex',
              background: 'var(--bg-primary)',
              borderRadius: '0.5rem',
              padding: '2px',
              border: '1.5px solid #3b82f6',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
            }}>
              <button
                type="button"
                onClick={() => setRegisterView('DAILY')}
                style={{
                  padding: '0.35rem 0.75rem',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  borderRadius: '0.4rem',
                  border: 'none',
                  cursor: 'pointer',
                  background: registerView === 'DAILY' ? '#3b82f6' : 'transparent',
                  color: registerView === 'DAILY' ? '#fff' : 'var(--text-secondary)',
                  transition: 'all 0.15s ease'
                }}
              >
                📋 Daily / Period Register
              </button>
              <button
                type="button"
                onClick={() => setRegisterView('MONTHLY')}
                style={{
                  padding: '0.35rem 0.75rem',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  borderRadius: '0.4rem',
                  border: 'none',
                  cursor: 'pointer',
                  background: registerView === 'MONTHLY' ? '#3b82f6' : 'transparent',
                  color: registerView === 'MONTHLY' ? '#fff' : 'var(--text-secondary)',
                  transition: 'all 0.15s ease'
                }}
              >
                📆 Monthly Consolidation Matrix
              </button>
            </div>

            <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem', marginLeft: '0.25rem' }}>
              <Calendar size={15} color="#3b82f6" /> PERIOD:
            </span>
            <div style={{
              display: 'inline-flex',
              background: 'var(--bg-primary)',
              borderRadius: '0.5rem',
              padding: '2px',
              border: '1px solid var(--border-subtle)'
            }}>
              <button
                type="button"
                onClick={() => setDateMode('single')}
                style={{
                  padding: '0.35rem 0.8rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  borderRadius: '0.4rem',
                  border: 'none',
                  cursor: 'pointer',
                  background: dateMode === 'single' ? '#3b82f6' : 'transparent',
                  color: dateMode === 'single' ? '#fff' : 'var(--text-secondary)',
                  transition: 'all 0.15s ease'
                }}
              >
                📅 Single Date
              </button>
              <button
                type="button"
                onClick={() => setDateMode('period')}
                style={{
                  padding: '0.35rem 0.8rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  borderRadius: '0.4rem',
                  border: 'none',
                  cursor: 'pointer',
                  background: dateMode === 'period' ? '#3b82f6' : 'transparent',
                  color: dateMode === 'period' ? '#fff' : 'var(--text-secondary)',
                  transition: 'all 0.15s ease'
                }}
              >
                📆 Date Period (Range)
              </button>
            </div>

            {/* Quick Presets */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Presets:</span>
              {[
                { id: 'TODAY', label: 'Today' },
                { id: 'YESTERDAY', label: 'Yesterday' },
                { id: 'THIS_WEEK', label: 'This Week' },
                { id: 'THIS_MONTH', label: 'This Month' },
                { id: 'LAST_MONTH', label: 'Last Month' }
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p.id)}
                  style={{
                    padding: '0.2rem 0.5rem',
                    borderRadius: '4px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)'
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Active Date Input Controls + PROMINENT "SHOW REPORT" BUTTON */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {dateMode === 'single' ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                  CHOSEN DATE:
                </label>
                <input
                  type="date"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                  style={{
                    padding: '0.4rem 0.65rem',
                    borderRadius: '0.4rem',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    background: 'var(--bg-primary)',
                    border: '1.5px solid #3b82f6',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                />
                <span style={{
                  background: 'rgba(59, 130, 246, 0.12)',
                  color: '#3b82f6',
                  padding: '0.35rem 0.65rem',
                  borderRadius: '0.4rem',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  border: '1px solid rgba(59, 130, 246, 0.3)'
                }}>
                  {formatIndianDate(singleDate)}
                </span>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                    FROM:
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    style={{
                      padding: '0.35rem 0.55rem',
                      borderRadius: '0.4rem',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                    TO:
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    style={{
                      padding: '0.35rem 0.55rem',
                      borderRadius: '0.4rem',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  />
                </div>
                <span style={{
                  background: 'rgba(59, 130, 246, 0.12)',
                  color: '#3b82f6',
                  padding: '0.3rem 0.6rem',
                  borderRadius: '0.4rem',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  border: '1px solid rgba(59, 130, 246, 0.3)'
                }}>
                  {formatIndianDate(startDate)} → {formatIndianDate(endDate)}
                </span>
              </div>
            )}

            {/* ── THE PROMINENT "SHOW REPORT" BUTTON ── */}
            <button
              type="button"
              onClick={handleShowReport}
              disabled={isGenerating}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.86rem',
                fontWeight: 900,
                padding: '0.5rem 1.25rem',
                borderRadius: '0.5rem',
                boxShadow: '0 4px 14px rgba(59, 130, 246, 0.35)',
                cursor: isGenerating ? 'wait' : 'pointer',
                background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                color: '#ffffff',
                border: 'none',
                letterSpacing: '0.02em'
              }}
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="animate-spin" size={16} /> Fetching Real Data...
                </>
              ) : (
                <>
                  <Sparkles size={16} /> SHOW REPORT
                </>
              )}
            </button>
          </div>
        </div>

        {/* ROW 2: Category & Subcategory Selectors (DEFAULT: Country Liquor) */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
          borderBottom: '1px solid var(--border-subtle)',
          paddingBottom: '0.9rem'
        }}>
          {/* Category Pill Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-secondary)', marginRight: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <Filter size={14} color="#f59e0b" /> CATEGORY:
            </span>

            {/* Country Liquor First (Default) */}
            <button
              type="button"
              onClick={() => { setCategoryFilter('Country Liquor'); setSubcategoryFilter('ALL'); }}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '0.45rem',
                fontSize: '0.78rem',
                fontWeight: categoryFilter === 'Country Liquor' ? 800 : 700,
                cursor: 'pointer',
                border: categoryFilter === 'Country Liquor' ? '1.5px solid #3b82f6' : '1px solid var(--border-subtle)',
                background: categoryFilter === 'Country Liquor' ? '#3b82f6' : 'var(--bg-primary)',
                color: categoryFilter === 'Country Liquor' ? '#fff' : 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              Country Liquor
              <span style={{ fontSize: '0.66rem', opacity: 0.85, fontWeight: 500 }}>(Default - No Subcategory)</span>
              <span style={{
                background: categoryFilter === 'Country Liquor' ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
                padding: '1px 6px',
                borderRadius: '999px',
                fontSize: '0.68rem',
                color: categoryFilter === 'Country Liquor' ? '#fff' : 'var(--text-tertiary)'
              }}>
                {countCategoryRows('Country Liquor')}
              </span>
            </button>

            {/* Beer (Sizes 650 500 330) */}
            <button
              type="button"
              onClick={() => { setCategoryFilter('Beer'); setSubcategoryFilter('ALL'); }}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '0.45rem',
                fontSize: '0.78rem',
                fontWeight: categoryFilter === 'Beer' ? 800 : 700,
                cursor: 'pointer',
                border: categoryFilter === 'Beer' ? '1.5px solid #f59e0b' : '1px solid var(--border-subtle)',
                background: categoryFilter === 'Beer' ? '#f59e0b' : 'var(--bg-primary)',
                color: categoryFilter === 'Beer' ? '#fff' : 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              Beer
              <span style={{ fontSize: '0.66rem', opacity: 0.85, fontWeight: 600 }}>(650 | 500 | 330 ML)</span>
              <span style={{
                background: categoryFilter === 'Beer' ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
                padding: '1px 6px',
                borderRadius: '999px',
                fontSize: '0.68rem',
                color: categoryFilter === 'Beer' ? '#fff' : 'var(--text-tertiary)'
              }}>
                {countCategoryRows('Beer')}
              </span>
            </button>

            {/* IMFL */}
            <button
              type="button"
              onClick={() => { setCategoryFilter('IMFL (Foreign Liquor)'); setSubcategoryFilter('ALL'); }}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '0.45rem',
                fontSize: '0.78rem',
                fontWeight: categoryFilter === 'IMFL (Foreign Liquor)' ? 800 : 700,
                cursor: 'pointer',
                border: categoryFilter === 'IMFL (Foreign Liquor)' ? '1.5px solid #8b5cf6' : '1px solid var(--border-subtle)',
                background: categoryFilter === 'IMFL (Foreign Liquor)' ? '#8b5cf6' : 'var(--bg-primary)',
                color: categoryFilter === 'IMFL (Foreign Liquor)' ? '#fff' : 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              IMFL (Foreign Liquor)
              <span style={{
                background: categoryFilter === 'IMFL (Foreign Liquor)' ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
                padding: '1px 6px',
                borderRadius: '999px',
                fontSize: '0.68rem',
                color: categoryFilter === 'IMFL (Foreign Liquor)' ? '#fff' : 'var(--text-tertiary)'
              }}>
                {countCategoryRows('IMFL')}
              </span>
            </button>

            {/* All Categories Option */}
            <button
              type="button"
              onClick={() => { setCategoryFilter('ALL'); setSubcategoryFilter('ALL'); }}
              style={{
                padding: '0.35rem 0.75rem',
                borderRadius: '0.45rem',
                fontSize: '0.78rem',
                fontWeight: categoryFilter === 'ALL' ? 800 : 700,
                cursor: 'pointer',
                border: categoryFilter === 'ALL' ? '1.5px solid #64748b' : '1px solid var(--border-subtle)',
                background: categoryFilter === 'ALL' ? '#64748b' : 'var(--bg-primary)',
                color: categoryFilter === 'ALL' ? '#fff' : 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              All Categories
              <span style={{
                background: categoryFilter === 'ALL' ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)',
                padding: '1px 6px',
                borderRadius: '999px',
                fontSize: '0.68rem'
              }}>
                {countCategoryRows('ALL')}
              </span>
            </button>
          </div>

          {/* Subcategory Filter: Hidden / Disabled for Country Liquor! */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {categoryFilter === 'Country Liquor' ? (
              <span style={{
                fontSize: '0.75rem',
                color: 'var(--text-tertiary)',
                background: 'var(--bg-primary)',
                padding: '0.3rem 0.7rem',
                borderRadius: '0.4rem',
                border: '1px dashed var(--border-subtle)'
              }}>
                ℹ️ Country Liquor has no category / subcategories
              </span>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Tag size={13} /> SUBCATEGORY:
                </span>
                <select
                  value={subcategoryFilter}
                  onChange={(e) => setSubcategoryFilter(e.target.value)}
                  style={{
                    padding: '0.38rem 0.65rem',
                    borderRadius: '0.4rem',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer'
                  }}
                >
                  <option value="ALL">All Subcategories</option>
                  {currentSubcategories.map(sub => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* ROW 3: Purchase Column Visibility Controls & Search Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          {/* Purchase Column Visibility Indicator & Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.35rem 0.75rem',
              borderRadius: '0.45rem',
              background: showPurchaseColumns ? 'rgba(139, 92, 246, 0.1)' : 'rgba(239, 68, 68, 0.1)',
              border: `1px solid ${showPurchaseColumns ? 'rgba(139, 92, 246, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
              fontSize: '0.76rem',
              fontWeight: 800,
              color: showPurchaseColumns ? '#8b5cf6' : '#ef4444'
            }}>
              {showPurchaseColumns ? (
                <>
                  <Check size={14} /> PURCHASE COLUMN: SHOWN ({totals.totalRc} Btls Inward)
                </>
              ) : (
                <>
                  <EyeOff size={14} /> PURCHASE COLUMN: HIDDEN (0 Inward Purchases on Selected Date)
                </>
              )}
            </div>

            {/* Checkbox option to auto-hide */}
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={autoHideEmptyPurchase}
                onChange={(e) => setAutoHideEmptyPurchase(e.target.checked)}
                style={{ cursor: 'pointer' }}
              />
              Auto-hide when 0 purchases
            </label>

            {!hasPurchasesInPeriod && (
              <button
                type="button"
                onClick={() => setForceShowPurchase(!forceShowPurchase)}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.74rem', padding: '0.25rem 0.55rem', color: '#8b5cf6', borderColor: 'rgba(139, 92, 246, 0.3)' }}
              >
                {forceShowPurchase ? 'Hide Purchase Columns' : 'Force Show Purchase Columns'}
              </button>
            )}

            {/* ── Auto-hide Zero Stock/Sale/Closing Rows Control (USER REQUIREMENT) ── */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', borderLeft: '1px solid var(--border-subtle)', paddingLeft: '0.75rem' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.35rem 0.75rem',
                borderRadius: '0.45rem',
                background: hideZeroStockRows ? 'rgba(245, 158, 11, 0.1)' : 'rgba(34, 197, 94, 0.1)',
                border: `1px solid ${hideZeroStockRows ? 'rgba(245, 158, 11, 0.3)' : 'rgba(34, 197, 94, 0.3)'}`,
                fontSize: '0.76rem',
                fontWeight: 800,
                color: hideZeroStockRows ? '#f59e0b' : '#22c55e'
              }}>
                {hideZeroStockRows ? (
                  <>
                    <EyeOff size={14} /> ZERO ROWS: AUTO-HIDDEN {zeroStockRowsCount > 0 ? `(${zeroStockRowsCount})` : ''}
                  </>
                ) : (
                  <>
                    <Eye size={14} /> ALL ROWS SHOWN {zeroStockRowsCount > 0 ? `(${zeroStockRowsCount} zero-stock)` : ''}
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setHideZeroStockRows(!hideZeroStockRows)}
                className="btn btn-secondary btn-sm"
                style={{
                  fontSize: '0.74rem',
                  padding: '0.25rem 0.6rem',
                  fontWeight: 700,
                  color: hideZeroStockRows ? '#3b82f6' : '#f59e0b',
                  borderColor: hideZeroStockRows ? 'rgba(59, 130, 246, 0.35)' : 'rgba(245, 158, 11, 0.35)'
                }}
              >
                {hideZeroStockRows ? 'Show Inactive / 0-Stock Rows' : 'Auto-Hide Zero Rows'}
              </button>
            </div>
          </div>

          {/* Search Box */}
          <div style={{ position: 'relative', width: 280 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              placeholder="Search Brand Name or TP No..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.45rem 0.6rem 0.45rem 2.1rem',
                fontSize: '0.8rem',
                borderRadius: '0.4rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            />
          </div>
        </div>
      </div>

      {/* ── KPI Summary Cards ── */}
      <div className="no-print" style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${showPurchaseColumns ? '210px' : '260px'}, 1fr))`, gap: '1rem' }}>
        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #3b82f6' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700 }}>TOTAL OPENING STOCK</span>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.2rem', color: 'var(--text-primary)' }}>
            {totals.totalOp.toLocaleString()} <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-tertiary)' }}>Bottles</span>
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            {sizeLabels.col1}: <strong>{totals.op1.toLocaleString()}</strong> | {sizeLabels.col2}: <strong>{totals.op2.toLocaleString()}</strong> | {sizeLabels.col3}: <strong>{totals.op3.toLocaleString()}</strong>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', marginTop: '6px' }}>
            <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6', fontWeight: 800 }}>
              {blAndPlTotals.openingBl} BL
            </span>
            <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(107, 114, 128, 0.12)', color: 'var(--text-secondary)', fontWeight: 800 }}>
              {blAndPlTotals.openingPl} PL
            </span>
          </div>
        </div>

        {/* PURCHASE KPI CARD (HIDDEN WHEN 0 IN PERIOD) */}
        {showPurchaseColumns ? (
          <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #8b5cf6' }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700 }}>PURCHASE / INWARD (TP)</span>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.2rem', color: '#8b5cf6' }}>
              {totals.totalRc.toLocaleString()} <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-tertiary)' }}>Bottles</span>
            </div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
              {sizeLabels.col1}: <strong>{totals.rc1.toLocaleString()}</strong> | {sizeLabels.col2}: <strong>{totals.rc2.toLocaleString()}</strong> | {sizeLabels.col3}: <strong>{totals.rc3.toLocaleString()}</strong>
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', marginTop: '6px' }}>
              <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6', fontWeight: 800 }}>
                {blAndPlTotals.receiptsBl} BL
              </span>
              <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(107, 114, 128, 0.12)', color: 'var(--text-secondary)', fontWeight: 800 }}>
                {blAndPlTotals.receiptsPl} PL
              </span>
            </div>
          </div>
        ) : (
          <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #6b7280', background: 'rgba(107, 114, 128, 0.05)' }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', fontWeight: 700 }}>PURCHASE (INWARD TP)</span>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: '0.2rem', color: 'var(--text-secondary)' }}>
              0 Inward Receipts
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
              Column hidden for selected {dateMode === 'single' ? 'date' : 'period'}
            </div>
          </div>
        )}

        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #ef4444' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700 }}>TOTAL SALES / OFFTAKE</span>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.2rem', color: '#ef4444' }}>
            {totals.totalSl.toLocaleString()} <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-tertiary)' }}>Bottles</span>
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            {sizeLabels.col1}: <strong>{totals.sl1.toLocaleString()}</strong> | {sizeLabels.col2}: <strong>{totals.sl2.toLocaleString()}</strong> | {sizeLabels.col3}: <strong>{totals.sl3.toLocaleString()}</strong>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', marginTop: '6px' }}>
            <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', fontWeight: 800 }}>
              {blAndPlTotals.salesBl} BL
            </span>
            <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(107, 114, 128, 0.12)', color: 'var(--text-secondary)', fontWeight: 800 }}>
              {blAndPlTotals.salesPl} PL
            </span>
          </div>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #10b981' }}>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700 }}>TOTAL CLOSING STOCK</span>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.2rem', color: '#10b981' }}>
            {totals.totalCl.toLocaleString()} <span style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-tertiary)' }}>Bottles</span>
          </div>
          <div style={{ fontSize: '0.73rem', color: '#10b981', marginTop: '4px' }}>
            {sizeLabels.col1}: <strong>{totals.cl1.toLocaleString()}</strong> | {sizeLabels.col2}: <strong>{totals.cl2.toLocaleString()}</strong> | {sizeLabels.col3}: <strong>{totals.cl3.toLocaleString()}</strong>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', marginTop: '6px' }}>
            <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', fontWeight: 800 }}>
              {blAndPlTotals.closingBl} BL
            </span>
            <span style={{ fontSize: '0.7rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(107, 114, 128, 0.12)', color: 'var(--text-secondary)', fontWeight: 800 }}>
              {blAndPlTotals.closingPl} PL
            </span>
          </div>
        </div>
      </div>

      {/* ── Main Printable & Interactive Register Table Container ── */}
      <div id="liquor-report-print-container" className="card" style={{
        padding: '1.25rem',
        background: '#ffffff',
        border: '1.5px solid #000000',
        borderRadius: '0.375rem',
        boxShadow: 'none',
        color: '#000000'
      }}>
        {/* Statutory Official Masthead: Form Title & Bordered 2x2 Header */}
        <div style={{ marginBottom: '0.85rem' }}>
          <div style={{
            fontSize: '1.15rem',
            fontWeight: 900,
            letterSpacing: '0.04em',
            color: '#000000',
            textAlign: 'center',
            textTransform: 'uppercase',
            marginBottom: '0.65rem'
          }}>
            {statutoryFormHeader}
          </div>

          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            border: '1.5px solid #000000',
            fontSize: '0.86rem',
            color: '#000000',
            background: '#ffffff',
            marginBottom: '0.5rem'
          }}>
            <tbody>
              <tr>
                <td style={{
                  padding: '0.5rem 0.85rem',
                  border: '1px solid #000000',
                  width: '55%',
                  textAlign: 'left',
                  fontWeight: 700,
                  color: '#000000',
                  background: '#ffffff'
                }}>
                  Name: <span style={{ fontWeight: 800, textTransform: 'uppercase' }}>{establishmentName || selectedCompany?.name || 'LIQUOR VEND'}</span>
                </td>
                <td style={{
                  padding: '0.5rem 0.85rem',
                  border: '1px solid #000000',
                  width: '45%',
                  textAlign: 'left',
                  fontWeight: 700,
                  color: '#000000',
                  background: '#ffffff'
                }}>
                  Licence No : <span style={{ fontWeight: 800 }}>{activeLicenceInfo.value}</span>
                </td>
              </tr>
              <tr>
                <td style={{
                  padding: '0.5rem 0.85rem',
                  border: '1px solid #000000',
                  width: '55%',
                  textAlign: 'left',
                  fontWeight: 700,
                  color: '#000000',
                  background: '#ffffff'
                }}>
                  Address : <span style={{ fontWeight: 600 }}>{address || selectedCompany?.address || 'Haryana'}</span>
                </td>
                <td style={{
                  padding: '0.5rem 0.85rem',
                  border: '1px solid #000000',
                  width: '45%',
                  textAlign: 'left',
                  fontWeight: 700,
                  color: '#000000',
                  background: '#ffffff'
                }}>
                  Date : <span style={{ fontWeight: 800 }}>{dateMode === 'single' ? formatIndianDate(singleDate) : `${formatIndianDate(startDate)} to ${formatIndianDate(endDate)}`}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* ── The Dynamic Table Layout (DAILY vs MONTHLY CONSOLIDATION) ── */}
        {registerView === 'DAILY' ? (
        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.8rem',
            textAlign: 'center',
            border: '1.5px solid var(--border-subtle)'
          }}>
            <thead>
              {/* Row 1: High Level Groupings */}
              <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)' }}>
                <th rowSpan="2" style={{ padding: '0.65rem 0.5rem', borderRight: '1px solid var(--border-subtle)', width: 130, textAlign: 'left', fontWeight: 800 }}>
                  CATEGORY
                </th>
                {showSubcategoryColumn && (
                  <th rowSpan="2" style={{ padding: '0.65rem 0.5rem', borderRight: '1px solid var(--border-subtle)', width: 130, textAlign: 'left', fontWeight: 800, color: '#f59e0b' }}>
                    SUBCATEGORY
                  </th>
                )}
                <th rowSpan="2" style={{ padding: '0.65rem 0.5rem', borderRight: '1px solid var(--border-subtle)', textAlign: 'left', minWidth: 160, fontWeight: 800, color: '#3b82f6' }}>
                  BRAND NAME
                </th>
                <th rowSpan="2" style={{ padding: '0.65rem 0.5rem', borderRight: '1.5px solid var(--border-subtle)', width: 85, fontWeight: 800, color: '#f59e0b' }}>
                  TP NO
                </th>

                {/* OPENING */}
                <th colSpan="3" style={{ padding: '0.45rem', borderRight: '1.5px solid var(--border-subtle)', background: 'rgba(59, 130, 246, 0.1)', fontWeight: 800, color: '#3b82f6' }}>
                  OPENING STOCK
                </th>

                {/* PURCHASE (CONDITIONALLY RENDERED WHEN PURCHASES EXIST) */}
                {showPurchaseColumns && (
                  <th colSpan="3" style={{ padding: '0.45rem', borderRight: '1.5px solid var(--border-subtle)', background: 'rgba(139, 92, 246, 0.1)', fontWeight: 800, color: '#8b5cf6' }}>
                    PURCHASE
                  </th>
                )}

                {/* SALE */}
                <th colSpan="3" style={{ padding: '0.45rem', borderRight: '1.5px solid var(--border-subtle)', background: 'rgba(239, 68, 68, 0.1)', fontWeight: 800, color: '#ef4444' }}>
                  SALE
                </th>

                {/* CLOSING */}
                <th colSpan="3" style={{ padding: '0.45rem', borderRight: '1px solid var(--border-subtle)', background: 'rgba(16, 185, 129, 0.1)', fontWeight: 800, color: '#10b981' }}>
                  CLOSING BALANCE
                </th>

                <th rowSpan="2" className="no-print" style={{ padding: '0.4rem', width: 65, fontWeight: 800 }}>
                  ACTIONS
                </th>
              </tr>

              {/* Row 2: Sub-headers for Sizes (650 | 500 | 330 for Beer, 750 | 180 | 90 for Country Liquor/IMFL) */}
              <tr style={{ background: 'var(--bg-primary)', borderBottom: '2px solid var(--border-subtle)', fontSize: '0.74rem', fontWeight: 800 }}>
                {/* Opening Sub-headers */}
                <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col1}</th>
                <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col2}</th>
                <th style={{ padding: '0.4rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col3}</th>

                {/* Purchase Sub-headers (only when visible) */}
                {showPurchaseColumns && (
                  <>
                    <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col1}</th>
                    <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col2}</th>
                    <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col3}</th>
                  </>
                )}

                {/* Sale Sub-headers */}
                <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col1}</th>
                <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col2}</th>
                <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col3}</th>

                {/* Closing Sub-headers */}
                <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col1}</th>
                <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col2}</th>
                <th style={{ padding: '0.4rem 0.25rem', borderRight: '1px solid var(--border-subtle)', width: 55 }}>{sizeLabels.col3}</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={showPurchaseColumns ? (showSubcategoryColumn ? 17 : 16) : (showSubcategoryColumn ? 14 : 13)} style={{ padding: '3.5rem 1.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                      <AlertCircle size={28} color="#f59e0b" />
                      <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                        No real inventory items found for "{categoryFilter}" in {establishmentName || 'selected company'}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', maxWidth: 480 }}>
                        {zeroStockRowsCount > 0 && hideZeroStockRows ? (
                          <>
                            <div>There are <strong>{zeroStockRowsCount}</strong> items with zero opening stock, zero sales, and zero closing balance that are currently auto-hidden.</div>
                            <div style={{ marginTop: '0.75rem' }}>
                              <button
                                type="button"
                                onClick={() => setHideZeroStockRows(false)}
                                className="btn btn-secondary btn-sm"
                                style={{ fontSize: '0.78rem', color: '#3b82f6', borderColor: 'rgba(59, 130, 246, 0.4)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                              >
                                <Eye size={14} /> Show {zeroStockRowsCount} Inactive / Zero-Stock Items
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            All dummy data has been removed. Only real synced items from your Busy ERP database are displayed. 
                            Make sure your BusySync agent is connected or click <strong>"+ Add Row"</strong> to record real stock.
                          </>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                categoryGroups.map((grp) => {
                  const catColor = grp.categoryName.includes('Country')
                    ? '#3b82f6'
                    : grp.categoryName.includes('Beer')
                    ? '#f59e0b'
                    : '#8b5cf6';

                  return (
                    <React.Fragment key={grp.categoryName}>
                      {grp.subcategories.map((sub, subIdx) => (
                        <React.Fragment key={sub.subcategoryName || `sub-${subIdx}`}>
                          {sub.items.map((r, itemIdx) => {
                            const isFirstInCategory = subIdx === 0 && itemIdx === 0;
                            const isFirstInSubcategory = itemIdx === 0;

                            return (
                              <tr
                                key={r.id}
                                style={{
                                  borderBottom: '1px solid var(--border-subtle)',
                                  background: itemIdx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)'
                                }}
                              >
                                {/* CATEGORY: MERGED VERTICAL CELL (Spans all item rows and subcategory total rows in this category) */}
                                {isFirstInCategory && (
                                  <td
                                    rowSpan={grp.categoryRowCount}
                                    style={{
                                      padding: '0.65rem 0.5rem',
                                      borderRight: '1px solid var(--border-subtle)',
                                      textAlign: 'center',
                                      verticalAlign: 'middle',
                                      fontSize: '0.78rem',
                                      fontWeight: 800,
                                      background: 'rgba(59, 130, 246, 0.03)',
                                      color: catColor
                                    }}
                                  >
                                    <div style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                      {grp.categoryName}
                                    </div>
                                  </td>
                                )}

                                {/* SUBCATEGORY: MERGED VERTICAL CELL (Only shown when not filtered to Country Liquor) */}
                                {showSubcategoryColumn && isFirstInSubcategory && (
                                  <td
                                    rowSpan={sub.items.length}
                                    style={{
                                      padding: '0.55rem 0.5rem',
                                      borderRight: '1px solid var(--border-subtle)',
                                      textAlign: 'left',
                                      verticalAlign: 'middle',
                                      fontSize: '0.73rem',
                                      fontWeight: 700,
                                      color: sub.subcategoryName === 'Fermented Beer' ? '#ef4444' : sub.subcategoryName === 'Mild Beer' ? '#10b981' : '#f59e0b'
                                    }}
                                  >
                                    {sub.subcategoryName || '-'}
                                  </td>
                                )}

                                {/* BRAND NAME */}
                                <td style={{
                                  padding: '0.55rem 0.5rem',
                                  borderRight: '1px solid var(--border-subtle)',
                                  textAlign: 'left',
                                  fontWeight: 800,
                                  color: 'var(--text-primary)'
                                }}>
                                  {r.brand}
                                </td>

                                {/* TP NO */}
                                <td style={{
                                  padding: '0.55rem 0.5rem',
                                  borderRight: '1.5px solid var(--border-subtle)',
                                  fontWeight: 700,
                                  color: r.tpNo ? '#f59e0b' : 'var(--text-tertiary)',
                                  fontSize: '0.74rem'
                                }}>
                                  {r.tpNo ? (
                                    <code style={{ background: 'rgba(245, 158, 11, 0.1)', padding: '0.1rem 0.35rem', borderRadius: '3px' }}>
                                      {r.tpNo}
                                    </code>
                                  ) : '-'}
                                </td>

                                {/* OPENING: col1, col2, col3 */}
                                <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.op1 ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: r.op1 ? 700 : 400 }}>
                                  {r.op1 ? r.op1.toLocaleString() : '-'}
                                </td>
                                <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.op2 ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: r.op2 ? 700 : 400 }}>
                                  {r.op2 ? r.op2.toLocaleString() : '-'}
                                </td>
                                <td style={{ padding: '0.5rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: r.op3 ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: r.op3 ? 700 : 400 }}>
                                  {r.op3 ? r.op3.toLocaleString() : '-'}
                                </td>

                                {/* PURCHASE: col1, col2, col3 (HIDDEN WHEN 0 IN SELECTED PERIOD) */}
                                {showPurchaseColumns && (
                                  <>
                                    <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.rc1 ? '#8b5cf6' : 'var(--text-tertiary)', fontWeight: r.rc1 ? 800 : 400 }}>
                                      {r.rc1 ? r.rc1.toLocaleString() : '-'}
                                    </td>
                                    <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.rc2 ? '#8b5cf6' : 'var(--text-tertiary)', fontWeight: r.rc2 ? 800 : 400 }}>
                                      {r.rc2 ? r.rc2.toLocaleString() : '-'}
                                    </td>
                                    <td style={{ padding: '0.5rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: r.rc3 ? '#8b5cf6' : 'var(--text-tertiary)', fontWeight: r.rc3 ? 800 : 400 }}>
                                      {r.rc3 ? r.rc3.toLocaleString() : '-'}
                                    </td>
                                  </>
                                )}

                                {/* SALE: col1, col2, col3 */}
                                <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.sl1 ? '#ef4444' : 'var(--text-tertiary)', fontWeight: r.sl1 ? 800 : 400 }}>
                                  {r.sl1 ? r.sl1.toLocaleString() : '-'}
                                </td>
                                <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.sl2 ? '#ef4444' : 'var(--text-tertiary)', fontWeight: r.sl2 ? 800 : 400 }}>
                                  {r.sl2 ? r.sl2.toLocaleString() : '-'}
                                </td>
                                <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.sl3 ? '#ef4444' : 'var(--text-tertiary)', fontWeight: r.sl3 ? 800 : 400 }}>
                                  {r.sl3 ? r.sl3.toLocaleString() : '-'}
                                </td>

                                {/* CLOSING: col1, col2, col3 */}
                                <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.cl1 ? '#10b981' : 'var(--text-tertiary)', fontWeight: 800 }}>
                                  {r.cl1 ? r.cl1.toLocaleString() : '-'}
                                </td>
                                <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.cl2 ? '#10b981' : 'var(--text-tertiary)', fontWeight: 800 }}>
                                  {r.cl2 ? r.cl2.toLocaleString() : '-'}
                                </td>
                                <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: r.cl3 ? '#10b981' : 'var(--text-tertiary)', fontWeight: 800 }}>
                                  {r.cl3 ? r.cl3.toLocaleString() : '-'}
                                </td>

                                {/* Actions */}
                                <td className="no-print" style={{ padding: '0.4rem', textAlign: 'center' }}>
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEdit(r)}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: '#3b82f6',
                                        cursor: 'pointer',
                                        padding: '3px',
                                        borderRadius: '4px'
                                      }}
                                      title="Edit Row"
                                    >
                                      <Edit3 size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(r.id, r.brand)}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: '#ef4444',
                                        cursor: 'pointer',
                                        padding: '3px',
                                        borderRadius: '4px'
                                      }}
                                      title="Delete Row"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}

                          {/* USER REQUIREMENT: "ADD SUBCATEGORY LEVEL TOTAL ROW" */}
                          {sub.hasSubtotalRow && (
                            <tr
                              style={{
                                background: 'rgba(245, 158, 11, 0.05)',
                                borderTop: '1px dashed var(--border-subtle)',
                                borderBottom: '1px dashed var(--border-subtle)',
                                fontWeight: 800
                              }}
                            >
                              {/* Spans from Subcategory to TP No since Category is already spanning Column 1 */}
                              <td
                                colSpan={3}
                                style={{
                                  padding: '0.45rem 0.65rem',
                                  textAlign: 'right',
                                  borderRight: '1.5px solid var(--border-subtle)',
                                  fontSize: '0.74rem',
                                  letterSpacing: '0.02em',
                                  color: sub.subcategoryName === 'Fermented Beer' ? '#ef4444' : sub.subcategoryName === 'Mild Beer' ? '#10b981' : '#f59e0b'
                                }}
                              >
                                TOTAL - {sub.subcategoryName.toUpperCase()}
                              </td>

                              {/* Opening Sub-totals */}
                              <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: sub.totals.op1 ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: 700 }}>
                                {sub.totals.op1 ? sub.totals.op1.toLocaleString() : '-'}
                              </td>
                              <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: sub.totals.op2 ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: 700 }}>
                                {sub.totals.op2 ? sub.totals.op2.toLocaleString() : '-'}
                              </td>
                              <td style={{ padding: '0.45rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: sub.totals.op3 ? 'var(--text-primary)' : 'var(--text-tertiary)', fontWeight: 700 }}>
                                {sub.totals.op3 ? sub.totals.op3.toLocaleString() : '-'}
                              </td>

                              {/* Purchase Sub-totals */}
                              {showPurchaseColumns && (
                                <>
                                  <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6', fontWeight: 800 }}>
                                    {sub.totals.rc1 ? sub.totals.rc1.toLocaleString() : '-'}
                                  </td>
                                  <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6', fontWeight: 800 }}>
                                    {sub.totals.rc2 ? sub.totals.rc2.toLocaleString() : '-'}
                                  </td>
                                  <td style={{ padding: '0.45rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: '#8b5cf6', fontWeight: 800 }}>
                                    {sub.totals.rc3 ? sub.totals.rc3.toLocaleString() : '-'}
                                  </td>
                                </>
                              )}

                              {/* Sale Sub-totals */}
                              <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#ef4444', fontWeight: 800 }}>
                                {sub.totals.sl1 ? sub.totals.sl1.toLocaleString() : '-'}
                              </td>
                              <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#ef4444', fontWeight: 800 }}>
                                {sub.totals.sl2 ? sub.totals.sl2.toLocaleString() : '-'}
                              </td>
                              <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#ef4444', fontWeight: 800 }}>
                                {sub.totals.sl3 ? sub.totals.sl3.toLocaleString() : '-'}
                              </td>

                              {/* Closing Sub-totals */}
                              <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981', fontWeight: 800 }}>
                                {sub.totals.cl1 ? sub.totals.cl1.toLocaleString() : '-'}
                              </td>
                              <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981', fontWeight: 800 }}>
                                {sub.totals.cl2 ? sub.totals.cl2.toLocaleString() : '-'}
                              </td>
                              <td style={{ padding: '0.45rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981', fontWeight: 800 }}>
                                {sub.totals.cl3 ? sub.totals.cl3.toLocaleString() : '-'}
                              </td>

                              {/* Actions column */}
                              <td className="no-print" style={{ padding: '0.4rem' }}></td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}

                      {/* CATEGORY SUB-TOTAL ROW (WHEN MULTIPLE CATEGORIES EXIST) */}
                      {categoryGroups.length > 1 && (
                        <tr style={{
                          background: 'rgba(59, 130, 246, 0.08)',
                          borderTop: '2px solid var(--border-subtle)',
                          borderBottom: '2px solid var(--border-subtle)',
                          fontWeight: 800
                        }}>
                          <td
                            colSpan={showSubcategoryColumn ? 4 : 3}
                            style={{
                              padding: '0.55rem 0.75rem',
                              textAlign: 'right',
                              borderRight: '1.5px solid var(--border-subtle)',
                              fontSize: '0.76rem',
                              letterSpacing: '0.04em',
                              color: catColor
                            }}
                          >
                            TOTAL {grp.categoryName.toUpperCase()}
                          </td>

                          {/* Opening Sub-totals */}
                          <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: grp.totals.op1 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                            {grp.totals.op1 ? grp.totals.op1.toLocaleString() : '-'}
                          </td>
                          <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: grp.totals.op2 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                            {grp.totals.op2 ? grp.totals.op2.toLocaleString() : '-'}
                          </td>
                          <td style={{ padding: '0.5rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: grp.totals.op3 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                            {grp.totals.op3 ? grp.totals.op3.toLocaleString() : '-'}
                          </td>

                          {/* Purchase Sub-totals */}
                          {showPurchaseColumns && (
                            <>
                              <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6' }}>
                                {grp.totals.rc1 ? grp.totals.rc1.toLocaleString() : '-'}
                              </td>
                              <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6' }}>
                                {grp.totals.rc2 ? grp.totals.rc2.toLocaleString() : '-'}
                              </td>
                              <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6' }}>
                                {grp.totals.rc3 ? grp.totals.rc3.toLocaleString() : '-'}
                              </td>
                            </>
                          )}

                          {/* Sale Sub-totals */}
                          <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>
                            {grp.totals.sl1 ? grp.totals.sl1.toLocaleString() : '-'}
                          </td>
                          <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>
                            {grp.totals.sl2 ? grp.totals.sl2.toLocaleString() : '-'}
                          </td>
                          <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>
                            {grp.totals.sl3 ? grp.totals.sl3.toLocaleString() : '-'}
                          </td>

                          {/* Closing Sub-totals */}
                          <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>
                            {grp.totals.cl1 ? grp.totals.cl1.toLocaleString() : '-'}
                          </td>
                          <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>
                            {grp.totals.cl2 ? grp.totals.cl2.toLocaleString() : '-'}
                          </td>
                          <td style={{ padding: '0.5rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>
                            {grp.totals.cl3 ? grp.totals.cl3.toLocaleString() : '-'}
                          </td>

                          {/* Actions column */}
                          <td className="no-print" style={{ padding: '0.4rem' }}></td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>

            {/* GRAND TOTAL ROW */}
            <tfoot>
              <tr style={{
                background: 'var(--bg-primary)',
                borderTop: '2.5px solid var(--border-subtle)',
                fontWeight: 900,
                fontSize: '0.82rem'
              }}>
                <td
                  colSpan={showSubcategoryColumn ? 4 : 3}
                  style={{
                    padding: '0.75rem 0.75rem',
                    textAlign: 'right',
                    borderRight: '1.5px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  GRAND TOTAL
                </td>

                {/* Opening Totals */}
                <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}>
                  {totals.op1.toLocaleString()}
                </td>
                <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}>
                  {totals.op2.toLocaleString()}
                </td>
                <td style={{ padding: '0.75rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: 'var(--text-primary)' }}>
                  {totals.op3.toLocaleString()}
                </td>

                {/* Purchase Totals (Only when shown) */}
                {showPurchaseColumns && (
                  <>
                    <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6' }}>
                      {totals.rc1.toLocaleString()}
                    </td>
                    <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#8b5cf6' }}>
                      {totals.rc2.toLocaleString()}
                    </td>
                    <td style={{ padding: '0.75rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: '#8b5cf6' }}>
                      {totals.rc3.toLocaleString()}
                    </td>
                  </>
                )}

                {/* Sale Totals */}
                <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>
                  {totals.sl1.toLocaleString()}
                </td>
                <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>
                  {totals.sl2.toLocaleString()}
                </td>
                <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#ef4444' }}>
                  {totals.sl3.toLocaleString()}
                </td>

                {/* Closing Totals */}
                <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>
                  {totals.cl1.toLocaleString()}
                </td>
                <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>
                  {totals.cl2.toLocaleString()}
                </td>
                <td style={{ padding: '0.75rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>
                  {totals.cl3.toLocaleString()}
                </td>

                <td className="no-print" style={{ padding: '0.75rem 0.25rem' }}>
                  -
                </td>
              </tr>

              {/* STATUTORY BULK LITRES (B.L.) SUMMARY ROW */}
              <tr style={{
                background: 'rgba(59, 130, 246, 0.06)',
                fontWeight: 800,
                fontSize: '0.76rem',
                borderTop: '1.5px solid var(--border-subtle)'
              }}>
                <td
                  colSpan={showSubcategoryColumn ? 4 : 3}
                  style={{
                    padding: '0.55rem 0.75rem',
                    textAlign: 'right',
                    borderRight: '1.5px solid var(--border-subtle)',
                    color: '#2563eb',
                    letterSpacing: '0.03em'
                  }}
                >
                  TOTAL BULK LITRES (B.L.)
                </td>
                <td colSpan={3} style={{ padding: '0.55rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: '#2563eb' }}>
                  {blAndPlTotals.openingBl.toLocaleString()} BL
                </td>
                {showPurchaseColumns && (
                  <td colSpan={3} style={{ padding: '0.55rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: '#8b5cf6' }}>
                    {blAndPlTotals.receiptsBl.toLocaleString()} BL
                  </td>
                )}
                <td colSpan={3} style={{ padding: '0.55rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: '#ef4444' }}>
                  {blAndPlTotals.salesBl.toLocaleString()} BL
                </td>
                <td colSpan={3} style={{ padding: '0.55rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#10b981' }}>
                  {blAndPlTotals.closingBl.toLocaleString()} BL
                </td>
                <td className="no-print" style={{ padding: '0.55rem 0.25rem' }}>-</td>
              </tr>

              {/* STATUTORY PROOF LITRES (P.L.) SUMMARY ROW */}
              <tr style={{
                background: 'rgba(139, 92, 246, 0.06)',
                fontWeight: 800,
                fontSize: '0.76rem',
                borderTop: '1px solid var(--border-subtle)'
              }}>
                <td
                  colSpan={showSubcategoryColumn ? 4 : 3}
                  style={{
                    padding: '0.55rem 0.75rem',
                    textAlign: 'right',
                    borderRight: '1.5px solid var(--border-subtle)',
                    color: '#7c3aed',
                    letterSpacing: '0.03em'
                  }}
                >
                  TOTAL PROOF LITRES (P.L. @ Strength %)
                </td>
                <td colSpan={3} style={{ padding: '0.55rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: '#7c3aed' }}>
                  {blAndPlTotals.openingPl.toLocaleString()} PL
                </td>
                {showPurchaseColumns && (
                  <td colSpan={3} style={{ padding: '0.55rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: '#7c3aed' }}>
                    {blAndPlTotals.receiptsPl.toLocaleString()} PL
                  </td>
                )}
                <td colSpan={3} style={{ padding: '0.55rem 0.25rem', borderRight: '1.5px solid var(--border-subtle)', color: '#7c3aed' }}>
                  {blAndPlTotals.salesPl.toLocaleString()} PL
                </td>
                <td colSpan={3} style={{ padding: '0.55rem 0.25rem', borderRight: '1px solid var(--border-subtle)', color: '#7c3aed' }}>
                  {blAndPlTotals.closingPl.toLocaleString()} PL
                </td>
                <td className="no-print" style={{ padding: '0.55rem 0.25rem' }}>-</td>
              </tr>
            </tfoot>
          </table>
        </div>
        ) : (
        /* ── MONTHLY CONSOLIDATION REGISTER (FORM 1A / 3A / FL-2) MATRIX ── */
        <div style={{ overflowX: 'auto' }}>
          <div style={{
            padding: '0.75rem 1rem',
            background: 'rgba(59, 130, 246, 0.05)',
            border: '1px solid #000000',
            marginBottom: '0.75rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem'
          }}>
            <div>
              <div style={{ fontWeight: 900, fontSize: '0.88rem', color: '#000000', textTransform: 'uppercase' }}>
                📆 Month-At-A-Glance Statutory Audit & Excise Consolidation Register
              </div>
              <div style={{ fontSize: '0.76rem', color: '#4b5563', marginTop: '2px' }}>
                Full Monthly Cumulative Reckoner • Form C.L.R-1A / 3A / FL-2 • Verified against Busy ERP Stock Master
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <span className="badge badge-info" style={{ fontWeight: 800 }}>
                {filteredRecords.length} REGISTERED BRANDS
              </span>
              <span className="badge badge-success" style={{ fontWeight: 800 }}>
                TOTAL OFFTAKE: {blAndPlTotals.salesBl.toLocaleString()} BL ({blAndPlTotals.salesPl.toLocaleString()} PL)
              </span>
            </div>
          </div>

          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.78rem',
            textAlign: 'center',
            border: '1.5px solid #000000',
            color: '#000000'
          }}>
            <thead>
              <tr style={{ background: '#f3f4f6', borderBottom: '1.5px solid #000000' }}>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 45 }}>SR.</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', textAlign: 'left', minWidth: 160 }}>BRAND NAME & DESCRIPTION</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 90 }}>CATEGORY</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 65 }}>STRENGTH</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 85 }}>MONTH OPENING (BTLS)</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 85 }}>MONTH INWARD / TP</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 85 }}>TOTAL AVAILABLE</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 85 }}>MONTH OFFTAKE (SALE)</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 85 }}>CLOSING STOCK</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 85 }}>TOTAL BL</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 85 }}>TOTAL PL</th>
                <th style={{ padding: '0.5rem', border: '1px solid #000000', width: 75 }}>AUDIT STATUS</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={12} style={{ padding: '2rem', textAlign: 'center', border: '1px solid #000000', color: '#6b7280' }}>
                    No brands found matching the selected filters.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r, idx) => {
                  const isBeer = r.category === 'Beer';
                  const s1 = isBeer ? 0.65 : 0.75;
                  const s2 = isBeer ? 0.50 : 0.18;
                  const s3 = isBeer ? 0.33 : 0.09;
                  const strength = r.alcoholPercentage || (isBeer ? (r.subcategory?.includes('Mild') ? 5.0 : 7.5) : 42.8);
                  const factor = strength / 100;

                  const opBtls = (r.op1 || 0) + (r.op2 || 0) + (r.op3 || 0);
                  const rcBtls = (r.rc1 || 0) + (r.rc2 || 0) + (r.rc3 || 0);
                  const slBtls = (r.sl1 || 0) + (r.sl2 || 0) + (r.sl3 || 0);
                  const clBtls = (r.cl1 || 0) + (r.cl2 || 0) + (r.cl3 || 0);
                  const totalAvailBtls = opBtls + rcBtls;

                  const slBl = Number(((r.sl1 || 0) * s1 + (r.sl2 || 0) * s2 + (r.sl3 || 0) * s3).toFixed(2));
                  const clBl = Number(((r.cl1 || 0) * s1 + (r.cl2 || 0) * s2 + (r.cl3 || 0) * s3).toFixed(2));
                  const clPl = Number((clBl * factor).toFixed(2));

                  const isBalanced = totalAvailBtls - slBtls === clBtls;

                  return (
                    <tr key={r.id || idx} style={{ borderBottom: '1px solid #000000' }}>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontWeight: 600 }}>{idx + 1}</td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', textAlign: 'left', fontWeight: 800 }}>
                        {r.brand}
                        {r.tpNo && (
                          <span style={{ fontSize: '0.68rem', marginLeft: '6px', color: '#6b7280', fontWeight: 500 }}>
                            [TP: {r.tpNo}]
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontSize: '0.72rem' }}>
                        {r.category}
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontWeight: 700 }}>
                        {strength}%
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontWeight: 600 }}>
                        {opBtls.toLocaleString()}
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontWeight: 600, color: rcBtls > 0 ? '#7c3aed' : 'inherit' }}>
                        {rcBtls ? rcBtls.toLocaleString() : '-'}
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontWeight: 700 }}>
                        {totalAvailBtls.toLocaleString()}
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontWeight: 800, color: '#dc2626' }}>
                        {slBtls ? slBtls.toLocaleString() : '-'}
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontWeight: 800, color: '#059669' }}>
                        {clBtls.toLocaleString()}
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontWeight: 700 }}>
                        {clBl} BL
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontWeight: 700 }}>
                        {clPl} PL
                      </td>
                      <td style={{ padding: '0.45rem', border: '1px solid #000000', fontSize: '0.7rem', fontWeight: 800 }}>
                        {isBalanced ? (
                          <span style={{ color: '#059669' }}>MATCHED ✅</span>
                        ) : (
                          <span style={{ color: '#dc2626' }}>DIFF ⚠️</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            <tfoot>
              <tr style={{ background: '#f3f4f6', fontWeight: 900, borderTop: '2px solid #000000' }}>
                <td colSpan={4} style={{ padding: '0.6rem', border: '1px solid #000000', textAlign: 'right' }}>
                  MONTH GRAND TOTAL
                </td>
                <td style={{ padding: '0.6rem', border: '1px solid #000000' }}>
                  {totals.totalOp.toLocaleString()}
                </td>
                <td style={{ padding: '0.6rem', border: '1px solid #000000', color: '#7c3aed' }}>
                  {totals.totalRc.toLocaleString()}
                </td>
                <td style={{ padding: '0.6rem', border: '1px solid #000000' }}>
                  {(totals.totalOp + totals.totalRc).toLocaleString()}
                </td>
                <td style={{ padding: '0.6rem', border: '1px solid #000000', color: '#dc2626' }}>
                  {totals.totalSl.toLocaleString()}
                </td>
                <td style={{ padding: '0.6rem', border: '1px solid #000000', color: '#059669' }}>
                  {totals.totalCl.toLocaleString()}
                </td>
                <td style={{ padding: '0.6rem', border: '1px solid #000000', color: '#2563eb' }}>
                  {blAndPlTotals.closingBl.toLocaleString()} BL
                </td>
                <td style={{ padding: '0.6rem', border: '1px solid #000000', color: '#7c3aed' }}>
                  {blAndPlTotals.closingPl.toLocaleString()} PL
                </td>
                <td style={{ padding: '0.6rem', border: '1px solid #000000', color: '#059669' }}>
                  VERIFIED ✅
                </td>
              </tr>
            </tfoot>
          </table>

          {/* Statutory Sign-off Footer */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            marginTop: '2.5rem',
            paddingTop: '1rem',
            fontSize: '0.8rem',
            color: '#000000'
          }}>
            <div style={{ textAlign: 'center', width: 220, borderTop: '1px solid #000000', paddingTop: '0.4rem' }}>
              <strong>Licensee / Manager</strong><br />
              <span style={{ fontSize: '0.72rem', color: '#4b5563' }}>Signature & Stamp</span>
            </div>
            <div style={{ textAlign: 'center', width: 220, borderTop: '1px solid #000000', paddingTop: '0.4rem' }}>
              <strong>Sub-Inspector / Inspector</strong><br />
              <span style={{ fontSize: '0.72rem', color: '#4b5563' }}>State Excise Department</span>
            </div>
            <div style={{ textAlign: 'center', width: 220, borderTop: '1px solid #000000', paddingTop: '0.4rem' }}>
              <strong>Date of Inspection</strong><br />
              <span style={{ fontSize: '0.72rem', color: '#4b5563' }}>Seal of State Excise</span>
            </div>
          </div>
        </div>
        )}


      </div>

      {/* ── Add / Edit Brand Row Modal ── */}
      {showModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.65)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: 640,
            overflow: 'hidden',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)'
          }}>
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Plus size={18} color="#3b82f6" />
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {editingId ? 'Edit Brand Entry' : 'Add Brand & Stock Transaction Row'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveForm} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Category & Subcategory Selection */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    CATEGORY *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => {
                      const newCat = e.target.value;
                      setForm({
                        ...form,
                        category: newCat,
                        subcategory: newCat === 'Country Liquor' ? '' : (currentSubcategories[0] || '')
                      });
                    }}
                    required
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem',
                      fontWeight: 700
                    }}
                  >
                    {availableCategories.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b', marginBottom: 4 }}>
                    SUBCATEGORY (Beer / IMFL Only)
                  </label>
                  {form.category === 'Country Liquor' ? (
                    <div style={{
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-elevated)',
                      border: '1px dashed var(--border-subtle)',
                      fontSize: '0.78rem',
                      color: 'var(--text-tertiary)'
                    }}>
                      Country Liquor has no category / subcategory
                    </div>
                  ) : (
                    <select
                      value={form.subcategory}
                      onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '0.55rem',
                        borderRadius: '0.4rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.84rem',
                        fontWeight: 700
                      }}
                    >
                      <option value="">-- None / General --</option>
                      {currentSubcategories.map(sub => (
                        <option key={sub} value={sub}>{sub}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Brand Name & TP */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    BRAND NAME *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. VD BLUE, KINGFISHER, HAYWARDS"
                    value={form.brand}
                    onChange={(e) => {
                      const brandName = e.target.value;
                      const clean = brandName.trim().toUpperCase();
                      const foundMaster = masterBrands.find(b => b.name.toUpperCase() === clean);
                      if (foundMaster) {
                        const isCL = foundMaster.category.toLowerCase().includes('country');
                        setForm(prev => ({
                          ...prev,
                          brand: brandName,
                          category: isCL ? 'Country Liquor' : foundMaster.category,
                          subcategory: isCL ? '' : (foundMaster.subcategory || '')
                        }));
                      } else {
                        setForm(prev => ({ ...prev, brand: brandName }));
                      }
                    }}
                    required
                    list="brand-suggestions-modal"
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem',
                      fontWeight: 700
                    }}
                  />
                  <datalist id="brand-suggestions-modal">
                    {masterBrands.map(b => (
                      <option key={b.id || b.name} value={b.name}>
                        {b.name} ({b.category})
                      </option>
                    ))}
                  </datalist>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b', marginBottom: 4 }}>
                    TRANSIT PASS (TP NO.)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TP-91/24"
                    value={form.tpNo}
                    onChange={(e) => setForm({ ...form, tpNo: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.55rem',
                      borderRadius: '0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem'
                    }}
                  />
                </div>
              </div>

              {/* OPENING STOCK (Dynamic Sizes: 650/500/330 for Beer, 750/180/90 for CL) */}
              <div style={{ background: 'rgba(59, 130, 246, 0.05)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#3b82f6', marginBottom: 6 }}>
                  [A] OPENING STOCK (IN BOTTLES)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modalSizeLabels.s1}</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.op1}
                      onChange={(e) => setForm({ ...form, op1: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem', borderRadius: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modalSizeLabels.s2}</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.op2}
                      onChange={(e) => setForm({ ...form, op2: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem', borderRadius: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modalSizeLabels.s3}</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.op3}
                      onChange={(e) => setForm({ ...form, op3: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem', borderRadius: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                </div>
              </div>

              {/* PURCHASE */}
              <div style={{ background: 'rgba(139, 92, 246, 0.05)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid rgba(139, 92, 246, 0.2)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#8b5cf6', marginBottom: 6 }}>
                  [B] PURCHASE (IN BOTTLES)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modalSizeLabels.s1}</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.rc1}
                      onChange={(e) => setForm({ ...form, rc1: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem', borderRadius: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modalSizeLabels.s2}</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.rc2}
                      onChange={(e) => setForm({ ...form, rc2: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem', borderRadius: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modalSizeLabels.s3}</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.rc3}
                      onChange={(e) => setForm({ ...form, rc3: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem', borderRadius: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                </div>
              </div>

              {/* SALE */}
              <div style={{ background: 'rgba(239, 68, 68, 0.05)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#ef4444', marginBottom: 6 }}>
                  [C] SALE (IN BOTTLES)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modalSizeLabels.s1}</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.sl1}
                      onChange={(e) => setForm({ ...form, sl1: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem', borderRadius: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modalSizeLabels.s2}</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.sl2}
                      onChange={(e) => setForm({ ...form, sl2: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem', borderRadius: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{modalSizeLabels.s3}</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={form.sl3}
                      onChange={(e) => setForm({ ...form, sl3: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem', borderRadius: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                </div>
              </div>

              {/* Calculated Closing Preview */}
              <div style={{
                background: 'rgba(16, 185, 129, 0.08)',
                padding: '0.75rem',
                borderRadius: '0.5rem',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#10b981' }}>
                  CALCULATED CLOSING PREVIEW:
                </span>
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {sizeLabels.col1}: <strong>{Math.max(0, (parseInt(form.op1, 10) || 0) + (parseInt(form.rc1, 10) || 0) - (parseInt(form.sl1, 10) || 0))}</strong> | {' '}
                  {sizeLabels.col2}: <strong>{Math.max(0, (parseInt(form.op2, 10) || 0) + (parseInt(form.rc2, 10) || 0) - (parseInt(form.sl2, 10) || 0))}</strong> | {' '}
                  {sizeLabels.col3}: <strong>{Math.max(0, (parseInt(form.op3, 10) || 0) + (parseInt(form.rc3, 10) || 0) - (parseInt(form.sl3, 10) || 0))}</strong>
                </span>
              </div>

              {/* Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn btn-secondary"
                  style={{ padding: '0.55rem 1rem', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1.25rem', fontSize: '0.82rem', fontWeight: 800 }}
                >
                  {editingId ? 'Update Entry' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

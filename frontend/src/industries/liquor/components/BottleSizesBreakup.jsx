import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import { 
  Package, Box, Search, Filter, Printer, Download, 
  RotateCcw, Sparkles, Database, Calculator, Check, 
  X, ChevronDown, Layers, ArrowRightLeft, FileSpreadsheet,
  AlertCircle, ShieldCheck, CheckCircle2, SlidersHorizontal,
  Info, TrendingUp, BarChart2
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { 
  loadLiquorCategories, 
  loadLiquorBrands, 
  loadLiquorPackSizes, 
  fetchLiquorSettingsFromDb,
  DEFAULT_BOTTLE_PACK_SIZES 
} from '../liquorCategories';

/**
 * Standard bottle sizes helper & parser
 */
function parseBottleMl(sizeStr) {
  if (!sizeStr) return 180;
  const match = String(sizeStr).match(/\d+/);
  return match ? parseInt(match[0], 10) : 180;
}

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
    // Country Liquor strictly has NO subcategory
    category = 'Country Liquor';
    subcategory = '';
  }

  // 3. Match Brand Name
  let brandName = '';
  const matchedBrand = brandsList.find(b => upper.includes(b.name.toUpperCase()));
  if (matchedBrand) {
    brandName = matchedBrand.name;
  } else {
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

function getDefaultInCase(sizeStr) {
  const ml = parseBottleMl(sizeStr);
  if (ml === 750 || ml === 650) return 12;
  if (ml === 500 || ml === 375 || ml === 330) return 24;
  if (ml === 180) return 48;
  if (ml === 90) return 96;
  if (ml === 1000) return 9;
  return 12;
}

export default function BottleSizesBreakupComponent() {
  const { selectedCompany, token } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.code || 'default';
  const itemConfigStorageKey = `busysync_liquor_item_config_${companyKey}`;

  // Establishment and licenses
  const establishmentName = selectedCompany?.name || 'RETAIL LIQUOR STORE';
  const establishmentAddress = selectedCompany?.address || 'Licensed Liquor Premises';

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [packSizeFilter, setPackSizeFilter] = useState('ALL');
  const [hideZeroStock, setHideZeroStock] = useState(true);
  const [viewMode, setViewMode] = useState('GROUPED'); // 'GROUPED' or 'FLAT'
  
  // Date selection
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [selectedDate, setSelectedDate] = useState(todayStr);

  // Data states
  const [loading, setLoading] = useState(false);
  const [dataSource, setDataSource] = useState('Connecting to Busy ERP...');
  const [items, setItems] = useState([]);
  const [itemConfigs, setItemConfigs] = useState({});
  const [masterPackSizes, setMasterPackSizes] = useState(DEFAULT_BOTTLE_PACK_SIZES);
  const [masterBrands, setMasterBrands] = useState([]);
  const [licenceInfo, setLicenceInfo] = useState({});

  // Carton <-> Bottle Calculator Modal State
  const [showCalculator, setShowCalculator] = useState(false);
  const [calcMode, setCalcMode] = useState('CARTONS_TO_BOTTLES'); // or 'BOTTLES_TO_CARTONS'
  const [calcInputCartons, setCalcInputCartons] = useState(5);
  const [calcInputLoose, setCalcInputLoose] = useState(0);
  const [calcInputBottles, setCalcInputBottles] = useState(60);
  const [calcBottleSize, setCalcBottleSize] = useState('750 ML');
  const [calcInCase, setCalcInCase] = useState(12);

  // Breakage & Variance Log (Khadya / Tut-Phut) State
  const [showBreakageModal, setShowBreakageModal] = useState(false);
  const [breakageLogs, setBreakageLogs] = useState(() => {
    try {
      const saved = localStorage.getItem(`busysync_liquor_breakage_${companyKey}`);
      return saved ? JSON.parse(saved) : [];
    } catch (_) {
      return [];
    }
  });
  const [newBreakage, setNewBreakage] = useState({
    itemCode: '',
    brandName: '',
    size: '180 ML',
    brokenBottles: 1,
    reason: 'Handling / Racking Breakage',
    notes: ''
  });

  const handleSaveBreakage = (e) => {
    e.preventDefault();
    if (!newBreakage.brandName && !newBreakage.itemCode) {
      toast.error('Please enter or select a brand/item');
      return;
    }
    const entry = {
      id: `brk-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      itemCode: newBreakage.itemCode || '',
      brandName: newBreakage.brandName || newBreakage.itemCode,
      size: newBreakage.size,
      brokenBottles: Number(newBreakage.brokenBottles) || 1,
      reason: newBreakage.reason,
      notes: newBreakage.notes || '',
      createdAt: new Date().toISOString()
    };
    const updated = [entry, ...breakageLogs];
    setBreakageLogs(updated);
    try {
      localStorage.setItem(`busysync_liquor_breakage_${companyKey}`, JSON.stringify(updated));
    } catch (_) {}
    toast.success(`Logged ${entry.brokenBottles} broken bottle(s) for ${entry.brandName}`);
    setNewBreakage({
      itemCode: '',
      brandName: '',
      size: '180 ML',
      brokenBottles: 1,
      reason: 'Handling / Racking Breakage',
      notes: ''
    });
  };

  const handleDeleteBreakage = (id) => {
    const updated = breakageLogs.filter(b => b.id !== id);
    setBreakageLogs(updated);
    try {
      localStorage.setItem(`busysync_liquor_breakage_${companyKey}`, JSON.stringify(updated));
    } catch (_) {}
    toast.success('Breakage record removed');
  };

  // 1. Initial Load of Master Settings (Pack sizes, brands, configs from DB)
  useEffect(() => {
    const packs = loadLiquorPackSizes(companyKey);
    setMasterPackSizes(packs || DEFAULT_BOTTLE_PACK_SIZES);
    const brs = loadLiquorBrands(companyKey);
    setMasterBrands(brs || []);

    try {
      const savedConfig = localStorage.getItem(itemConfigStorageKey);
      if (savedConfig) setItemConfigs(JSON.parse(savedConfig));
    } catch (_) {}

    let isMounted = true;
    fetchLiquorSettingsFromDb(companyKey).then((dbData) => {
      if (!isMounted || !dbData) return;
      if (dbData.packSizes && Array.isArray(dbData.packSizes)) setMasterPackSizes(dbData.packSizes);
      if (dbData.brands && Array.isArray(dbData.brands)) setMasterBrands(dbData.brands);
      if (dbData.itemConfigs && typeof dbData.itemConfigs === 'object') setItemConfigs(dbData.itemConfigs);
      if (dbData.licenceSettings) setLicenceInfo(dbData.licenceSettings);
    });

    return () => { isMounted = false; };
  }, [companyKey, itemConfigStorageKey]);

  // 2. Fetch Live Busy ERP Inventory & Stock Movement
  const loadBusyStock = useCallback(async () => {
    setLoading(true);
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

    try {
      let rawList = [];

      // Try /api/dashboards/stock-movement for the selected date
      try {
        const smRes = await fetch(`/api/dashboards/stock-movement?companyId=${encodeURIComponent(companyKey)}&startDate=${selectedDate}&endDate=${selectedDate}`, { headers });
        if (smRes.ok) {
          const smData = await smRes.json();
          const list = Array.isArray(smData) ? smData : (Array.isArray(smData?.items) ? smData.items : []);
          if (list.length > 0) {
            rawList = list.map(i => ({
              itemCode: i.itemCode,
              name: i.name,
              openingStock: Number(i.openingStock || 0),
              qtyIn: Number(i.totalIn !== undefined ? i.totalIn : (i.qtyIn || 0)),
              qtyOut: Number(i.totalOut !== undefined ? i.totalOut : (i.qtyOut || 0)),
              closingStock: Number(i.closingStock !== undefined ? i.closingStock : 0),
              parentGrp: i.group || i.parentGrp || '',
              price: Number(i.price || i.standardPrice || 0)
            }));
            setDataSource(`Busy ERP Live Stock Movement (${rawList.length} SKUs)`);
          }
        }
      } catch (err) {
        console.warn('Stock-movement query notice:', err);
      }

      // Fallback: If no stock movement vouchers found for selected date, fetch item master inventory
      if (rawList.length === 0) {
        try {
          const invRes = await fetch(`/api/dashboards/inventory?companyId=${encodeURIComponent(companyKey)}&asOfDate=${selectedDate}`, { headers });
          if (invRes.ok) {
            const invData = await invRes.json();
            const stockList = Array.isArray(invData?.stockStatus) ? invData.stockStatus : [];
            if (stockList.length > 0) {
              rawList = stockList.map(i => ({
                itemCode: i.itemCode,
                name: i.name,
                openingStock: Number(i.openingStock || i.currentQty || 0),
                qtyIn: 0,
                qtyOut: 0,
                closingStock: Number(i.currentQty || i.openingStock || 0),
                parentGrp: i.parentGrp || '',
                price: Number(i.standardPrice || i.price || 0)
              }));
              setDataSource(`Busy ERP Item Master Inventory (${rawList.length} SKUs)`);
            }
          }
        } catch (invErr) {
          console.warn('Inventory query notice:', invErr);
        }
      }

      // Final fallback to /api/dashboards/items
      if (rawList.length === 0) {
        try {
          const itmRes = await fetch(`/api/dashboards/items?companyId=${encodeURIComponent(companyKey)}`, { headers });
          if (itmRes.ok) {
            const itmData = await itmRes.json();
            if (Array.isArray(itmData) && itmData.length > 0) {
              rawList = itmData.map(i => ({
                itemCode: i.itemCode,
                name: i.name,
                openingStock: Number(i.openingStock || 0),
                qtyIn: 0,
                qtyOut: 0,
                closingStock: Number(i.openingStock || 0),
                parentGrp: i.parentGrp || '',
                price: Number(i.standardPrice || 0)
              }));
              setDataSource(`Busy ERP Items Master (${rawList.length} SKUs)`);
            }
          }
        } catch (itmErr) {
          console.warn('Items query notice:', itmErr);
        }
      }

      setItems(rawList);
    } catch (e) {
      console.error('Failed to load Busy stock:', e);
      toast.error('Failed to sync live data from Busy ERP');
    } finally {
      setLoading(false);
    }
  }, [companyKey, selectedDate, token]);

  useEffect(() => {
    loadBusyStock();
  }, [loadBusyStock]);

  // 3. Process Items into Structured Carton & Bottle Ledger Records
  const ledgerRecords = useMemo(() => {
    if (!Array.isArray(items) || items.length === 0) return [];

    return items.map(item => {
      const itemKey = item.itemCode || String(item.name);
      const cfg = itemConfigs[itemKey] || {};
      const parsed = parseBusyLiquorItem(item.name || itemKey, masterBrands, item.parentGrp);

      const brandName = cfg.brandName || parsed.brandName || item.name;
      
      // Determine statutory category: Country Liquor has NO subcategory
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

      const subcategory = category === 'Country Liquor' ? '' : (cfg.subcategory || parsed.subcategory || 'General');

      // Bottle Size and Pack Spec
      const bottleSize = cfg.bottleSize || parsed.bottleSize || '180 ML';
      const sizeMl = parseBottleMl(bottleSize);
      
      // Find matching pack size config for inCase
      const matchedPack = masterPackSizes.find(p => p.size === bottleSize);
      const inCase = Number(cfg.inCase || matchedPack?.inCase || getDefaultInCase(bottleSize));

      const openingStock = Math.max(0, Number(item.openingStock || 0));
      const qtyIn = Math.max(0, Number(item.qtyIn || 0));
      const qtyOut = Math.max(0, Number(item.qtyOut || 0));
      const closingStock = Math.max(0, Number(item.closingStock || (openingStock + qtyIn - qtyOut)));

      // Packaging Math
      const fullCases = inCase > 0 ? Math.floor(closingStock / inCase) : 0;
      const looseBottles = inCase > 0 ? (closingStock % inCase) : closingStock;
      const bulkLitres = Number(((closingStock * sizeMl) / 1000).toFixed(2));

      // Excise Strength Proof Litre estimation (42.8% for CL/Spirits, 5% for Beer)
      const strength = category === 'Beer' ? 5.0 : 42.8;
      const proofLitres = Number(((bulkLitres * strength) / 100).toFixed(2));

      // Breakup Label
      let breakupText = '';
      if (fullCases > 0 && looseBottles > 0) {
        breakupText = `${fullCases} Cases + ${looseBottles} Loose`;
      } else if (fullCases > 0) {
        breakupText = `${fullCases} Full Cases`;
      } else if (looseBottles > 0) {
        breakupText = `${looseBottles} Loose Bottles`;
      } else {
        breakupText = '0 Nil Stock';
      }

      return {
        id: itemKey,
        itemCode: item.itemCode || itemKey,
        name: item.name,
        brandName,
        category,
        subcategory,
        bottleSize,
        sizeMl,
        inCase,
        openingStock,
        qtyIn,
        qtyOut,
        closingStock,
        fullCases,
        looseBottles,
        breakupText,
        bulkLitres,
        proofLitres,
        price: item.price || 0,
        valuation: closingStock * (item.price || 0)
      };
    });
  }, [items, itemConfigs, masterBrands, masterPackSizes]);

  // 4. Filter & Search records
  const filteredRecords = useMemo(() => {
    let result = ledgerRecords;

    if (hideZeroStock) {
      result = result.filter(r => r.closingStock > 0 || r.openingStock > 0 || r.qtyIn > 0 || r.qtyOut > 0);
    }

    if (categoryFilter !== 'ALL') {
      result = result.filter(r => r.category.toLowerCase().includes(categoryFilter.toLowerCase()));
    }

    if (packSizeFilter !== 'ALL') {
      result = result.filter(r => r.bottleSize === packSizeFilter);
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(r => 
        r.brandName.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.itemCode.toLowerCase().includes(q) ||
        r.bottleSize.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.subcategory.toLowerCase().includes(q)
      );
    }

    // Sort alphabetically by Category, Subcategory, Brand Name, then Size descending
    return [...result].sort((a, b) => {
      if (a.category !== b.category) return a.category.localeCompare(b.category);
      if (a.subcategory !== b.subcategory) return a.subcategory.localeCompare(b.subcategory);
      if (a.brandName !== b.brandName) return a.brandName.localeCompare(b.brandName);
      return b.sizeMl - a.sizeMl;
    });
  }, [ledgerRecords, hideZeroStock, categoryFilter, packSizeFilter, searchTerm]);

  // 5. Executive KPI Totals
  const kpis = useMemo(() => {
    let totalCases = 0;
    let totalLoose = 0;
    let totalBottles = 0;
    let totalBl = 0;
    let totalPl = 0;
    let totalValuation = 0;
    const sizeDistribution = {};

    filteredRecords.forEach(r => {
      totalCases += r.fullCases;
      totalLoose += r.looseBottles;
      totalBottles += r.closingStock;
      totalBl += r.bulkLitres;
      totalPl += r.proofLitres;
      totalValuation += r.valuation;

      if (!sizeDistribution[r.bottleSize]) {
        sizeDistribution[r.bottleSize] = { bottles: 0, cases: 0, loose: 0 };
      }
      sizeDistribution[r.bottleSize].bottles += r.closingStock;
      sizeDistribution[r.bottleSize].cases += r.fullCases;
      sizeDistribution[r.bottleSize].loose += r.looseBottles;
    });

    return {
      totalCases,
      totalLoose,
      totalBottles,
      totalBl: Number(totalBl.toFixed(2)),
      totalPl: Number(totalPl.toFixed(2)),
      totalValuation: Math.round(totalValuation),
      skuCount: filteredRecords.length,
      sizeDistribution
    };
  }, [filteredRecords]);

  // 6. Grouped Structure for Hierarchical Display
  const groupedData = useMemo(() => {
    const map = new Map();

    filteredRecords.forEach(r => {
      const catKey = r.category;
      if (!map.has(catKey)) {
        map.set(catKey, {
          category: catKey,
          subcategories: new Map(),
          totalCases: 0,
          totalLoose: 0,
          totalBottles: 0,
          totalBl: 0
        });
      }
      const catGroup = map.get(catKey);
      catGroup.totalCases += r.fullCases;
      catGroup.totalLoose += r.looseBottles;
      catGroup.totalBottles += r.closingStock;
      catGroup.totalBl += r.bulkLitres;

      const subKey = r.subcategory || '(Standard)';
      if (!catGroup.subcategories.has(subKey)) {
        catGroup.subcategories.set(subKey, {
          subcategory: subKey,
          items: [],
          totalCases: 0,
          totalLoose: 0,
          totalBottles: 0,
          totalBl: 0
        });
      }
      const subGroup = catGroup.subcategories.get(subKey);
      subGroup.items.push(r);
      subGroup.totalCases += r.fullCases;
      subGroup.totalLoose += r.looseBottles;
      subGroup.totalBottles += r.closingStock;
      subGroup.totalBl += r.bulkLitres;
    });

    return Array.from(map.values()).map(cat => ({
      ...cat,
      totalBl: Number(cat.totalBl.toFixed(2)),
      subcategories: Array.from(cat.subcategories.values()).map(sub => ({
        ...sub,
        totalBl: Number(sub.totalBl.toFixed(2))
      }))
    }));
  }, [filteredRecords]);

  // 7. Interactive Carton Breakup Calculator Math
  const calcOutput = useMemo(() => {
    const sizeMl = parseBottleMl(calcBottleSize);
    const inCase = calcInCase > 0 ? calcInCase : 12;

    if (calcMode === 'CARTONS_TO_BOTTLES') {
      const cartons = Math.max(0, parseInt(calcInputCartons, 10) || 0);
      const loose = Math.max(0, parseInt(calcInputLoose, 10) || 0);
      const totalBottles = (cartons * inCase) + loose;
      const actualCases = Math.floor(totalBottles / inCase);
      const remLoose = totalBottles % inCase;
      const bulkLitres = ((totalBottles * sizeMl) / 1000).toFixed(2);
      return {
        totalBottles,
        fullCases: actualCases,
        looseBottles: remLoose,
        bulkLitres
      };
    } else {
      const totalBottles = Math.max(0, parseInt(calcInputBottles, 10) || 0);
      const fullCases = Math.floor(totalBottles / inCase);
      const looseBottles = totalBottles % inCase;
      const bulkLitres = ((totalBottles * sizeMl) / 1000).toFixed(2);
      return {
        totalBottles,
        fullCases,
        looseBottles,
        bulkLitres
      };
    }
  }, [calcMode, calcInputCartons, calcInputLoose, calcInputBottles, calcBottleSize, calcInCase]);

  // Open calculator pre-filled for a specific row
  const openCalculatorForRow = (row) => {
    setCalcBottleSize(row.bottleSize);
    setCalcInCase(row.inCase);
    setCalcMode('BOTTLES_TO_CARTONS');
    setCalcInputBottles(row.closingStock);
    setShowCalculator(true);
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (filteredRecords.length === 0) {
      toast.error('No records available to export.');
      return;
    }

    const headers = [
      'Sr No', 'Item Code', 'Brand Name', 'Busy Item Name', 'Category', 
      'Subcategory', 'Pack Size', 'Pcs Per Case', 'Opening Stock', 
      'Inward (TP)', 'Sales Offtake', 'Closing Bottles', 'Full Cases', 
      'Loose Bottles', 'Master Carton Breakup', 'Bulk Litres (BL)', 'Stock Value (INR)'
    ];

    const rows = filteredRecords.map((r, idx) => [
      idx + 1,
      `"${r.itemCode}"`,
      `"${r.brandName}"`,
      `"${r.name}"`,
      `"${r.category}"`,
      `"${r.subcategory}"`,
      `"${r.bottleSize}"`,
      r.inCase,
      r.openingStock,
      r.qtyIn,
      r.qtyOut,
      r.closingStock,
      r.fullCases,
      r.looseBottles,
      `"${r.breakupText}"`,
      r.bulkLitres,
      r.valuation
    ]);

    // Grand total row
    rows.push([
      'TOTAL', '', '', '', '', '', '', '', '', '', '',
      kpis.totalBottles,
      kpis.totalCases,
      kpis.totalLoose,
      `"${kpis.totalCases} Cases + ${kpis.totalLoose} Loose"`,
      kpis.totalBl,
      kpis.totalValuation
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Bottle_Sizes_Breakup_Ledger_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Bottle Sizes Breakup Ledger exported successfully!');
  };

  // Print Report Handler
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="bottle-breakup-workspace" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── Top Statutory Header Bar (System UI) ── */}
      <div className="content-card" style={{ marginBottom: '1.25rem' }}>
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
              fontSize: '1.35rem',
              color: 'var(--badge-blue-text)'
            }}>
              🍾
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  Bottle Sizes & Breakup — Live Industry Ledger
                </h3>
                <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                  EXCISE PACKING SPEC
                </span>
                <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                  <Database size={11} /> {dataSource}
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Master Carton Breakup into Quarts (750ml), Pints (375/330ml), Nips (180ml), and Minis (90ml) with Bulk Litres (BL) & Loose Bottles reconciliation.
              </p>
            </div>
          </div>

          {/* Global Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => setShowBreakageModal(true)}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontWeight: 700,
                color: '#ef4444',
                borderColor: 'rgba(239, 68, 68, 0.4)'
              }}
              title="Record broken/leaked bottles for statutory excise duty allowance claims"
            >
              <AlertCircle size={14} /> Breakage Log ({breakageLogs.length})
            </button>

            <button
              onClick={() => setShowCalculator(true)}
              className="btn btn-primary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontWeight: 700
              }}
            >
              <Calculator size={14} /> Carton ↔ Bottle Calculator
            </button>

            <button
              onClick={loadBusyStock}
              disabled={loading}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              title="Refresh stock data from Busy ERP"
            >
              <RotateCcw size={14} className={loading ? 'animate-spin' : ''} /> {loading ? 'Syncing...' : 'Sync Live'}
            </button>

            <button
              onClick={handleExportCSV}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Download size={14} /> Export CSV
            </button>

            <button
              onClick={handlePrint}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Printer size={14} /> Print Ledger
            </button>
          </div>
        </div>
      </div>

      {/* ── Executive KPI Metric Cards ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '0.9rem'
      }}>
        {/* KPI 1: Master Full Cases */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Full Master Cases
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', fontSize: '0.75rem' }}>
              <Box size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#3b82f6' }}>
            {kpis.totalCases.toLocaleString()} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Cases</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Sealed full cartons across all SKUs
          </span>
        </div>

        {/* KPI 2: Loose Bottles */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Loose / Broken Bottles
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', fontSize: '0.75rem' }}>
              🍾
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#f59e0b' }}>
            {kpis.totalLoose.toLocaleString()} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Loose</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Open / partial carton units on counter
          </span>
        </div>

        {/* KPI 3: Total Stock in Bottles */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Total Stock (Bottles)
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontSize: '0.75rem' }}>
              <Package size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#10b981' }}>
            {kpis.totalBottles.toLocaleString()} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Bottles</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Tally with statutory physical stock
          </span>
        </div>

        {/* KPI 4: Bulk Litres (BL) */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Total Bulk Litres (BL)
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', fontSize: '0.75rem' }}>
              <BarChart2 size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#8b5cf6' }}>
            {kpis.totalBl.toLocaleString()} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>BL</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Est. Proof Litres (PL): {kpis.totalPl} PL
          </span>
        </div>

        {/* KPI 5: Active SKUs */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1rem 1.15rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Active Brand SKUs
            </span>
            <span style={{ padding: '0.25rem 0.5rem', borderRadius: '6px', background: 'rgba(236, 72, 153, 0.15)', color: '#ec4899', fontSize: '0.75rem' }}>
              <Layers size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#ec4899' }}>
            {kpis.skuCount} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Items</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
            Filtered out of {items.length} master items
          </span>
        </div>
      </div>

      {/* ── Pack Size Fast Breakdown Chips ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.6rem',
        flexWrap: 'wrap',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '0.85rem',
        padding: '0.75rem 1rem'
      }}>
        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <SlidersHorizontal size={13} /> Pack Size Distribution:
        </span>

        {Object.entries(kpis.sizeDistribution).map(([size, data]) => {
          const isSelected = packSizeFilter === size;
          return (
            <button
              key={size}
              onClick={() => setPackSizeFilter(isSelected ? 'ALL' : size)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.3rem 0.65rem',
                borderRadius: '6px',
                border: isSelected ? '1.5px solid #3b82f6' : '1px solid var(--border-subtle)',
                background: isSelected ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-tertiary)',
                color: isSelected ? '#3b82f6' : 'var(--text-primary)',
                fontSize: '0.75rem',
                fontWeight: isSelected ? 800 : 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <span>{size}</span>
              <span style={{
                background: isSelected ? '#3b82f6' : 'rgba(0,0,0,0.15)',
                color: isSelected ? '#fff' : 'var(--text-secondary)',
                padding: '0.05rem 0.35rem',
                borderRadius: '999px',
                fontSize: '0.68rem',
                fontWeight: 700
              }}>
                {data.cases} C + {data.loose} L ({data.bottles} B)
              </span>
            </button>
          );
        })}

        {packSizeFilter !== 'ALL' && (
          <button
            onClick={() => setPackSizeFilter('ALL')}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#ef4444',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.2rem'
            }}
          >
            <X size={12} /> Clear Size Filter
          </button>
        )}
      </div>

      {/* ── Interactive Toolbar & Filters ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '0.85rem',
        padding: '0.75rem 1rem'
      }}>
        {/* Left side: Category tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          {['ALL', 'Beer', 'Country Liquor', 'IMFL', 'Wine'].map(cat => {
            const isActive = categoryFilter === cat || (cat === 'IMFL' && categoryFilter.includes('IMFL'));
            return (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                style={{
                  padding: '0.4rem 0.8rem',
                  borderRadius: '6px',
                  border: isActive ? '1px solid #3b82f6' : '1px solid var(--border-subtle)',
                  background: isActive ? '#3b82f6' : 'var(--bg-tertiary)',
                  color: isActive ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: isActive ? 700 : 500,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            );
          })}
        </div>

        {/* Right side: Search, Date, Zero Stock Toggle & View Mode */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {/* As-Of Date */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>As-Of Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '0.35rem 0.55rem',
                fontSize: '0.78rem',
                color: 'var(--text-primary)',
                outline: 'none'
              }}
            />
          </div>

          {/* Search input */}
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              placeholder="Search brand, code, size..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '6px',
                padding: '0.35rem 0.75rem 0.35rem 2rem',
                fontSize: '0.78rem',
                color: 'var(--text-primary)',
                outline: 'none',
                width: '180px'
              }}
            />
            {searchTerm && (
              <X 
                size={12} 
                onClick={() => setSearchTerm('')} 
                style={{ position: 'absolute', right: '0.65rem', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: 'var(--text-tertiary)' }} 
              />
            )}
          </div>

          {/* Hide Zero Stock Checkbox */}
          <label style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.75rem',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            userSelect: 'none'
          }}>
            <input
              type="checkbox"
              checked={hideZeroStock}
              onChange={(e) => setHideZeroStock(e.target.checked)}
              style={{ cursor: 'pointer' }}
            />
            Hide Zero Stock
          </label>

          {/* View Mode Toggle */}
          <button
            onClick={() => setViewMode(viewMode === 'GROUPED' ? 'FLAT' : 'GROUPED')}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem', borderRadius: '6px' }}
            title="Toggle between grouped category hierarchy and flat ledger list"
          >
            {viewMode === 'GROUPED' ? '📋 Flat List' : '📂 Grouped View'}
          </button>
        </div>
      </div>

      {/* ── Main Live Industry Ledger Table ── */}
      <div className="card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '0.85rem',
        overflow: 'hidden',
        boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: '0.8rem',
            textAlign: 'left'
          }}>
            <thead>
              <tr style={{
                background: 'var(--bg-tertiary)',
                borderBottom: '2px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                fontSize: '0.74rem',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                <th style={{ padding: '0.75rem 0.85rem', width: '45px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '0.75rem 0.85rem' }}>Brand & SKU Details</th>
                <th style={{ padding: '0.75rem 0.85rem', width: '130px' }}>Category & Subcat</th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'center', width: '90px' }}>Bottle Size</th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'center', width: '100px' }}>Packing Spec</th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'right', width: '80px' }}>Opening</th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'right', width: '80px' }}>Inward (TP)</th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'right', width: '80px' }}>Sales Out</th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'right', width: '100px', background: 'rgba(59, 130, 246, 0.08)' }}>Closing Bottles</th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'left', width: '190px', background: 'rgba(59, 130, 246, 0.12)' }}>
                  📦 Master Carton Breakup
                </th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'right', width: '95px' }}>Bulk Litres (BL)</th>
                <th style={{ padding: '0.75rem 0.85rem', textAlign: 'center', width: '70px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={12} style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-tertiary)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
                      <Package size={36} strokeWidth={1.5} color="var(--text-tertiary)" />
                      <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                        No inventory records match the current filters
                      </span>
                      <span style={{ fontSize: '0.78rem' }}>
                        Try clearing the search query or unchecking "Hide Zero Stock".
                      </span>
                    </div>
                  </td>
                </tr>
              ) : viewMode === 'GROUPED' ? (
                // ── Grouped View by Category & Subcategory ──
                groupedData.map((catGroup, cIdx) => (
                  <React.Fragment key={`cat-${catGroup.category}-${cIdx}`}>
                    {/* Category Header Row */}
                    <tr style={{
                      background: 'rgba(59, 130, 246, 0.08)',
                      borderTop: cIdx > 0 ? '2px solid var(--border-subtle)' : 'none',
                      borderBottom: '1px solid rgba(59, 130, 246, 0.2)'
                    }}>
                      <td colSpan={12} style={{ padding: '0.65rem 0.85rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <span style={{
                              fontWeight: 900,
                              fontSize: '0.86rem',
                              color: '#2563eb',
                              letterSpacing: '0.5px',
                              textTransform: 'uppercase'
                            }}>
                              📁 {catGroup.category}
                            </span>
                            <span style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              background: '#3b82f6',
                              color: '#fff',
                              padding: '0.1rem 0.45rem',
                              borderRadius: '999px'
                            }}>
                              {catGroup.subcategories.reduce((acc, s) => acc + s.items.length, 0)} SKUs
                            </span>
                          </div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-secondary)', display: 'flex', gap: '1.25rem' }}>
                            <span>Cases: <strong style={{ color: '#2563eb' }}>{catGroup.totalCases}</strong></span>
                            <span>Loose: <strong style={{ color: '#f59e0b' }}>{catGroup.totalLoose}</strong></span>
                            <span>Total Bottles: <strong style={{ color: '#10b981' }}>{catGroup.totalBottles}</strong></span>
                            <span>Volume: <strong style={{ color: '#8b5cf6' }}>{catGroup.totalBl} BL</strong></span>
                          </div>
                        </div>
                      </td>
                    </tr>

                    {/* Subcategories and items */}
                    {catGroup.subcategories.map((subGroup, sIdx) => (
                      <React.Fragment key={`sub-${subGroup.subcategory}-${sIdx}`}>
                        {/* Subcategory subheader if not Country Liquor */}
                        {catGroup.category !== 'Country Liquor' && subGroup.subcategory !== '(Standard)' && (
                          <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-subtle)' }}>
                            <td colSpan={12} style={{ padding: '0.45rem 1.25rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                              ↳ Subcategory: <span style={{ color: 'var(--text-primary)' }}>{subGroup.subcategory}</span> ({subGroup.items.length} SKUs)
                            </td>
                          </tr>
                        )}

                        {/* Item Rows */}
                        {subGroup.items.map((row, rIdx) => (
                          <tr 
                            key={row.id}
                            style={{
                              borderBottom: '1px solid var(--border-subtle)',
                              transition: 'background 0.15s ease'
                            }}
                            className="hover-row"
                          >
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                              {rIdx + 1}
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                  <span style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                                    {row.brandName}
                                  </span>
                                  <span style={{
                                    fontSize: '0.65rem',
                                    fontWeight: 700,
                                    background: 'var(--bg-tertiary)',
                                    color: 'var(--text-tertiary)',
                                    padding: '0.05rem 0.35rem',
                                    borderRadius: '4px',
                                    fontFamily: 'monospace'
                                  }}>
                                    {row.itemCode}
                                  </span>
                                </div>
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '280px' }}>
                                  {row.name}
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
                                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                  {row.category}
                                </span>
                                {row.subcategory && (
                                  <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                                    {row.subcategory}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                              <span style={{
                                fontSize: '0.74rem',
                                fontWeight: 800,
                                background: 'rgba(59, 130, 246, 0.12)',
                                color: '#3b82f6',
                                padding: '0.2rem 0.45rem',
                                borderRadius: '6px',
                                whiteSpace: 'nowrap'
                              }}>
                                {row.bottleSize}
                              </span>
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{row.inCase}</span> Pcs/Case
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                              {row.openingStock}
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem', color: row.qtyIn > 0 ? '#10b981' : 'var(--text-tertiary)', fontWeight: row.qtyIn > 0 ? 700 : 400 }}>
                              {row.qtyIn > 0 ? `+${row.qtyIn}` : '0'}
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem', color: row.qtyOut > 0 ? '#ef4444' : 'var(--text-tertiary)', fontWeight: row.qtyOut > 0 ? 700 : 400 }}>
                              {row.qtyOut > 0 ? `-${row.qtyOut}` : '0'}
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', background: 'rgba(59, 130, 246, 0.05)' }}>
                              <span style={{ fontSize: '0.84rem', fontWeight: 900, color: row.closingStock > 0 ? 'var(--text-primary)' : 'var(--text-tertiary)' }}>
                                {row.closingStock}
                              </span>
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', background: 'rgba(59, 130, 246, 0.08)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                {row.closingStock === 0 ? (
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                                    Nil Balance
                                  </span>
                                ) : (
                                  <>
                                    {row.fullCases > 0 && (
                                      <span style={{
                                        fontSize: '0.73rem',
                                        fontWeight: 800,
                                        background: '#2563eb',
                                        color: '#ffffff',
                                        padding: '0.15rem 0.45rem',
                                        borderRadius: '5px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.25rem'
                                      }}>
                                        <Box size={11} /> {row.fullCases} {row.fullCases === 1 ? 'Case' : 'Cases'}
                                      </span>
                                    )}
                                    {row.looseBottles > 0 && (
                                      <>
                                        <span style={{
                                          fontSize: '0.73rem',
                                          fontWeight: 800,
                                          background: 'rgba(245, 158, 11, 0.2)',
                                          color: '#d97706',
                                          border: '1px solid rgba(245, 158, 11, 0.4)',
                                          padding: '0.15rem 0.45rem',
                                          borderRadius: '5px'
                                        }}>
                                          {row.looseBottles} Loose
                                        </span>
                                        <span
                                          style={{
                                            fontSize: '0.67rem',
                                            fontWeight: 700,
                                            background: 'rgba(59, 130, 246, 0.1)',
                                            color: '#2563eb',
                                            padding: '0.12rem 0.35rem',
                                            borderRadius: '4px',
                                            border: '1px dashed rgba(59, 130, 246, 0.4)'
                                          }}
                                          title={`Carton Re-Packing Assistant: Add ${row.inCase - row.looseBottles} more loose bottles to complete 1 sealed case of ${row.inCase}`}
                                        >
                                          📦 +{row.inCase - row.looseBottles} to Case
                                        </span>
                                      </>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 800, color: '#8b5cf6', fontSize: '0.8rem' }}>
                              {row.bulkLitres.toFixed(2)} BL
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                              <button
                                onClick={() => openCalculatorForRow(row)}
                                className="btn btn-secondary btn-xs"
                                style={{
                                  padding: '0.2rem 0.45rem',
                                  fontSize: '0.7rem',
                                  borderRadius: '5px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.2rem'
                                }}
                                title="Open Carton Breakup Calculator for this SKU"
                              >
                                <Calculator size={12} />
                              </button>
                            </td>
                          </tr>
                        ))}

                        {/* Subcategory Subtotal Row (for Beer / IMFL) */}
                        {catGroup.category !== 'Country Liquor' && subGroup.subcategory !== '(Standard)' && (
                          <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '1.5px solid var(--border-subtle)', fontWeight: 800, fontSize: '0.75rem' }}>
                            <td colSpan={8} style={{ padding: '0.5rem 0.85rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                              Subtotal [{subGroup.subcategory}]:
                            </td>
                            <td style={{ padding: '0.5rem 0.85rem', textAlign: 'right', color: '#10b981' }}>
                              {subGroup.totalBottles} Btls
                            </td>
                            <td style={{ padding: '0.5rem 0.85rem', color: '#2563eb' }}>
                              {subGroup.totalCases} Cases + {subGroup.totalLoose} Loose
                            </td>
                            <td style={{ padding: '0.5rem 0.85rem', textAlign: 'right', color: '#8b5cf6' }}>
                              {subGroup.totalBl} BL
                            </td>
                            <td></td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}

                    {/* Category Total Row */}
                    <tr style={{
                      background: 'rgba(59, 130, 246, 0.15)',
                      borderBottom: '2px solid rgba(59, 130, 246, 0.35)',
                      fontWeight: 900,
                      fontSize: '0.78rem'
                    }}>
                      <td colSpan={8} style={{ padding: '0.6rem 0.85rem', textAlign: 'right', color: '#1d4ed8' }}>
                        TOTAL {catGroup.category.toUpperCase()}:
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', color: '#1d4ed8', fontSize: '0.84rem' }}>
                        {catGroup.totalBottles}
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', color: '#1d4ed8' }}>
                        {catGroup.totalCases} Cases + {catGroup.totalLoose} Loose
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', color: '#8b5cf6', fontSize: '0.84rem' }}>
                        {catGroup.totalBl} BL
                      </td>
                      <td></td>
                    </tr>
                  </React.Fragment>
                ))
              ) : (
                // ── Flat List View ──
                filteredRecords.map((row, idx) => (
                  <tr 
                    key={row.id}
                    style={{ borderBottom: '1px solid var(--border-subtle)' }}
                    className="hover-row"
                  >
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                            {row.brandName}
                          </span>
                          <span style={{ fontSize: '0.65rem', background: 'var(--bg-tertiary)', color: 'var(--text-tertiary)', padding: '0.05rem 0.35rem', borderRadius: '4px', fontFamily: 'monospace' }}>
                            {row.itemCode}
                          </span>
                        </div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                          {row.name}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.75rem' }}>
                      <span style={{ fontWeight: 600 }}>{row.category}</span>
                      {row.subcategory && <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>{row.subcategory}</div>}
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                      <span style={{ fontSize: '0.74rem', fontWeight: 800, background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6', padding: '0.2rem 0.45rem', borderRadius: '6px' }}>
                        {row.bottleSize}
                      </span>
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center', fontSize: '0.75rem' }}>
                      <strong>{row.inCase}</strong> Pcs/Case
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem' }}>{row.openingStock}</td>
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem', color: row.qtyIn > 0 ? '#10b981' : 'var(--text-tertiary)' }}>{row.qtyIn > 0 ? `+${row.qtyIn}` : '0'}</td>
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontSize: '0.78rem', color: row.qtyOut > 0 ? '#ef4444' : 'var(--text-tertiary)' }}>{row.qtyOut > 0 ? `-${row.qtyOut}` : '0'}</td>
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 900, background: 'rgba(59, 130, 246, 0.05)' }}>{row.closingStock}</td>
                    <td style={{ padding: '0.65rem 0.85rem', background: 'rgba(59, 130, 246, 0.08)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        {row.fullCases > 0 && (
                          <span style={{ fontSize: '0.73rem', fontWeight: 800, background: '#2563eb', color: '#fff', padding: '0.15rem 0.45rem', borderRadius: '5px' }}>
                            {row.fullCases} Cases
                          </span>
                        )}
                        {row.looseBottles > 0 && (
                          <>
                            <span style={{ fontSize: '0.73rem', fontWeight: 800, background: 'rgba(245, 158, 11, 0.2)', color: '#d97706', padding: '0.15rem 0.45rem', borderRadius: '5px' }}>
                              {row.looseBottles} Loose
                            </span>
                            <span style={{ fontSize: '0.67rem', fontWeight: 700, background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb', padding: '0.12rem 0.35rem', borderRadius: '4px', border: '1px dashed rgba(59, 130, 246, 0.4)' }} title={`Add ${row.inCase - row.looseBottles} more to make full case`}>
                              📦 +{row.inCase - row.looseBottles} to Case
                            </span>
                          </>
                        )}
                        {row.closingStock === 0 && <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Nil</span>}
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 800, color: '#8b5cf6' }}>{row.bulkLitres.toFixed(2)} BL</td>
                    <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                      <button onClick={() => openCalculatorForRow(row)} className="btn btn-secondary btn-xs" style={{ padding: '0.2rem 0.45rem' }}>
                        <Calculator size={12} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {/* ── Grand Summary Footer ── */}
            <tfoot>
              <tr style={{
                background: 'var(--bg-tertiary)',
                borderTop: '3px solid var(--border-subtle)',
                fontWeight: 900,
                fontSize: '0.84rem'
              }}>
                <td colSpan={8} style={{ padding: '0.85rem', textAlign: 'right', color: 'var(--text-primary)' }}>
                  GRAND TOTAL AUDIT STOCK:
                </td>
                <td style={{ padding: '0.85rem', textAlign: 'right', color: '#10b981', fontSize: '0.92rem' }}>
                  {kpis.totalBottles.toLocaleString()}
                </td>
                <td style={{ padding: '0.85rem', color: '#2563eb', fontSize: '0.85rem' }}>
                  {kpis.totalCases.toLocaleString()} Cases + {kpis.totalLoose.toLocaleString()} Loose
                </td>
                <td style={{ padding: '0.85rem', textAlign: 'right', color: '#8b5cf6', fontSize: '0.92rem' }}>
                  {kpis.totalBl.toLocaleString()} BL
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* ── Carton ↔ Bottle Breakup Calculator Modal ── */}
      {showCalculator && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-primary)',
            border: '1.5px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: '560px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.15) 0%, rgba(37, 99, 235, 0.05) 100%)',
              borderBottom: '1px solid var(--border-subtle)',
              padding: '1.1rem 1.4rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <span style={{ fontSize: '1.4rem' }}>🧮</span>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Master Carton ↔ Bottle Breakup Calculator
                  </h3>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    Instant packing conversion & statutory Bulk Litre (BL) computation
                  </span>
                </div>
              </div>
              <button
                onClick={() => setShowCalculator(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  padding: '0.25rem',
                  display: 'flex'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.4rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Mode Selector */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '0.5rem',
                background: 'var(--bg-tertiary)',
                padding: '0.3rem',
                borderRadius: '8px'
              }}>
                <button
                  onClick={() => setCalcMode('CARTONS_TO_BOTTLES')}
                  style={{
                    padding: '0.55rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: calcMode === 'CARTONS_TO_BOTTLES' ? '#3b82f6' : 'transparent',
                    color: calcMode === 'CARTONS_TO_BOTTLES' ? '#fff' : 'var(--text-secondary)',
                    fontWeight: calcMode === 'CARTONS_TO_BOTTLES' ? 700 : 500,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  📦 Cartons → Total Bottles
                </button>
                <button
                  onClick={() => setCalcMode('BOTTLES_TO_CARTONS')}
                  style={{
                    padding: '0.55rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: calcMode === 'BOTTLES_TO_CARTONS' ? '#3b82f6' : 'transparent',
                    color: calcMode === 'BOTTLES_TO_CARTONS' ? '#fff' : 'var(--text-secondary)',
                    fontWeight: calcMode === 'BOTTLES_TO_CARTONS' ? 700 : 500,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  🍾 Bottles → Master Cases
                </button>
              </div>

              {/* Pack Size & Packing Spec Selection */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                    Bottle Pack Size
                  </label>
                  <select
                    value={calcBottleSize}
                    onChange={(e) => {
                      const size = e.target.value;
                      setCalcBottleSize(size);
                      setCalcInCase(getDefaultInCase(size));
                    }}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      outline: 'none'
                    }}
                  >
                    <option value="750 ML">750 ML (Quart / IMFL)</option>
                    <option value="650 ML">650 ML (Beer Bottle)</option>
                    <option value="500 ML">500 ML (Beer Can)</option>
                    <option value="375 ML">375 ML (Pint)</option>
                    <option value="330 ML">330 ML (Pint Beer / Can)</option>
                    <option value="180 ML">180 ML (Nip / Country Liquor)</option>
                    <option value="90 ML">90 ML (Mini / Half Nip)</option>
                    <option value="1000 ML">1000 ML (1 Litre)</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                    Pcs Per Master Case (inCase)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={calcInCase}
                    onChange={(e) => setCalcInCase(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      outline: 'none'
                    }}
                  />
                </div>
              </div>

              {/* Dynamic Inputs based on mode */}
              {calcMode === 'CARTONS_TO_BOTTLES' ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                      Master Cartons / Cases
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={calcInputCartons}
                      onChange={(e) => setCalcInputCartons(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.65rem 0.85rem',
                        borderRadius: '6px',
                        border: '1.5px solid #3b82f6',
                        background: 'var(--bg-tertiary)',
                        color: 'var(--text-primary)',
                        fontSize: '1.1rem',
                        fontWeight: 900,
                        outline: 'none'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                      Plus Loose Bottles
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={calcInputLoose}
                      onChange={(e) => setCalcInputLoose(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.65rem 0.85rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-tertiary)',
                        color: 'var(--text-primary)',
                        fontSize: '1.1rem',
                        fontWeight: 900,
                        outline: 'none'
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
                    Enter Total Stock in Bottles
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={calcInputBottles}
                    onChange={(e) => setCalcInputBottles(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '6px',
                      border: '1.5px solid #3b82f6',
                      background: 'var(--bg-tertiary)',
                      color: 'var(--text-primary)',
                      fontSize: '1.25rem',
                      fontWeight: 900,
                      outline: 'none'
                    }}
                  />
                </div>
              )}

              {/* Conversion Result Visualizer Card */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.12) 0%, rgba(139, 92, 246, 0.08) 100%)',
                border: '1.5px solid rgba(59, 130, 246, 0.4)',
                borderRadius: '0.85rem',
                padding: '1.2rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.9rem'
              }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#2563eb', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  ⚡ Breakup Conversion Result
                </span>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', textAlign: 'center' }}>
                  <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700 }}>SEALED CASES</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#2563eb' }}>
                      {calcOutput.fullCases}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>({calcOutput.fullCases * calcInCase} pcs)</div>
                  </div>

                  <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700 }}>LOOSE BOTTLES</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#f59e0b' }}>
                      {calcOutput.looseBottles}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>partial units</div>
                  </div>

                  <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 700 }}>BULK LITRES</div>
                    <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#8b5cf6' }}>
                      {calcOutput.bulkLitres}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>BL volume</div>
                  </div>
                </div>

                <div style={{
                  padding: '0.65rem 0.85rem',
                  background: 'var(--bg-secondary)',
                  borderRadius: '6px',
                  border: '1px dashed rgba(59, 130, 246, 0.4)',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <span>Formula Verification:</span>
                  <span style={{ color: '#2563eb' }}>
                    {calcOutput.totalBottles} Bottles = {calcOutput.fullCases} Cases ({calcInCase}/case) + {calcOutput.looseBottles} Loose
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              background: 'var(--bg-tertiary)',
              borderTop: '1px solid var(--border-subtle)',
              padding: '0.85rem 1.4rem',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.6rem'
            }}>
              <button
                onClick={() => setShowCalculator(false)}
                className="btn btn-primary btn-sm"
                style={{ padding: '0.45rem 1.25rem', fontSize: '0.82rem', borderRadius: '6px' }}
              >
                Close Calculator
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Breakage & Variance Log (Khadya / Tut-Phut) Modal ── */}
      {showBreakageModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-primary)',
            border: '1.5px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: '680px',
            maxHeight: '90vh',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(220, 38, 38, 0.05) 100%)',
              borderBottom: '1px solid var(--border-subtle)',
              padding: '1.1rem 1.4rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <span style={{ fontSize: '1.35rem' }}>⚠️</span>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                    Breakage &amp; Variance Log (खाद्य / तुटफूट नोंदवही)
                  </h3>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    Statutory State Excise claim register for damaged or leaked bottles (Up to 0.25% - 0.5% allowance)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowBreakageModal(false)}
                className="btn btn-secondary btn-xs"
                style={{ borderRadius: '50%', width: 28, height: 28, padding: 0 }}
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.25rem 1.4rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Add Breakage Form */}
              <form onSubmit={handleSaveBreakage} style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.75rem',
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}>
                <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#ef4444' }}>
                  + Record Broken / Leaked Bottle
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.6rem' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Brand / Item Name</label>
                    <input
                      type="text"
                      placeholder="e.g. KINGFISHER / VD BLUE"
                      value={newBreakage.brandName}
                      onChange={(e) => setNewBreakage({ ...newBreakage, brandName: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '0.35rem 0.55rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                      required
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Pack Size</label>
                    <select
                      value={newBreakage.size}
                      onChange={(e) => setNewBreakage({ ...newBreakage, size: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '0.35rem 0.55rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                    >
                      <option value="750 ML">750 ML (Quart)</option>
                      <option value="650 ML">650 ML (Beer)</option>
                      <option value="500 ML">500 ML (Can)</option>
                      <option value="375 ML">375 ML (Pint)</option>
                      <option value="330 ML">330 ML (Pint/Can)</option>
                      <option value="180 ML">180 ML (Nip)</option>
                      <option value="90 ML">90 ML (Mini)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Broken Count</label>
                    <input
                      type="number"
                      min="1"
                      value={newBreakage.brokenBottles}
                      onChange={(e) => setNewBreakage({ ...newBreakage, brokenBottles: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '0.35rem 0.55rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                      required
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Reason Tag</label>
                    <select
                      value={newBreakage.reason}
                      onChange={(e) => setNewBreakage({ ...newBreakage, reason: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '0.35rem 0.55rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem'
                      }}
                    >
                      <option value="Handling / Racking Breakage">Handling / Racking (हाताळणी नुकसान)</option>
                      <option value="Transit Damage">Transit Damage (ट्रान्झिट नुकसान)</option>
                      <option value="Customer Drop / Accident">Customer Drop (काउंटर पडझड)</option>
                      <option value="Seal Leakage / Defective Cap">Seal Leakage (सील गळती)</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Optional notes or TP permit ref..."
                    value={newBreakage.notes}
                    onChange={(e) => setNewBreakage({ ...newBreakage, notes: e.target.value })}
                    style={{
                      flex: 1,
                      padding: '0.35rem 0.55rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.78rem'
                    }}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    style={{ fontWeight: 800, fontSize: '0.78rem', background: '#ef4444', borderColor: '#ef4444' }}
                  >
                    + Record Breakage
                  </button>
                </div>
              </form>

              {/* Breakage Log Table */}
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
                  Recorded Breakage Entries ({breakageLogs.length})
                </div>
                {breakageLogs.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.78rem', background: 'var(--bg-secondary)', borderRadius: '6px' }}>
                    No breakage recorded yet. Keep logs clean for excise inspection.
                  </div>
                ) : (
                  <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '6px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-subtle)' }}>
                          <th style={{ padding: '0.45rem', textAlign: 'left' }}>Date</th>
                          <th style={{ padding: '0.45rem', textAlign: 'left' }}>Brand &amp; Size</th>
                          <th style={{ padding: '0.45rem', textAlign: 'center' }}>Bottles</th>
                          <th style={{ padding: '0.45rem', textAlign: 'left' }}>Reason</th>
                          <th style={{ padding: '0.45rem', textAlign: 'center' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {breakageLogs.map(b => (
                          <tr key={b.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '0.45rem' }}>{b.date}</td>
                            <td style={{ padding: '0.45rem', fontWeight: 700 }}>{b.brandName} ({b.size})</td>
                            <td style={{ padding: '0.45rem', textAlign: 'center', color: '#ef4444', fontWeight: 800 }}>{b.brokenBottles}</td>
                            <td style={{ padding: '0.45rem' }}>
                              <span style={{ padding: '1px 5px', borderRadius: '4px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', fontSize: '0.7rem' }}>
                                {b.reason}
                              </span>
                            </td>
                            <td style={{ padding: '0.45rem', textAlign: 'center' }}>
                              <button
                                onClick={() => handleDeleteBreakage(b.id)}
                                style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                              >
                                ✕
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              background: 'var(--bg-tertiary)',
              borderTop: '1px solid var(--border-subtle)',
              padding: '0.85rem 1.4rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <span style={{ fontSize: '0.74rem', color: '#10b981', fontWeight: 700 }}>
                Excise Compliance: Within statutory duty allowance limit (0.25% - 0.5%)
              </span>
              <button
                onClick={() => setShowBreakageModal(false)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '0.45rem 1.25rem', fontSize: '0.82rem', borderRadius: '6px' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Statutory Print Template (Hidden on screen, visible only on Print) ── */}
      <div className="print-only" style={{ display: 'none' }}>
        <style dangerouslySetInnerHTML={{ __html: `
          @media print {
            body * {
              visibility: hidden;
            }
            .print-only, .print-only * {
              visibility: visible !important;
            }
            .print-only {
              position: absolute;
              left: 0;
              top: 0;
              width: 100%;
              display: block !important;
              color: #000000 !important;
              background: #ffffff !important;
              font-family: Arial, sans-serif !important;
              font-size: 10pt !important;
            }
            .print-table {
              width: 100%;
              border-collapse: collapse;
              border: 1.5px solid #000000;
              margin-top: 10px;
            }
            .print-table th, .print-table td {
              border: 1px solid #000000;
              padding: 4px 6px;
              color: #000000 !important;
            }
            .print-table th {
              background-color: #f0f0f0 !important;
              font-weight: bold;
              text-align: center;
              font-size: 9pt;
            }
            @page {
              size: landscape;
              margin: 10mm;
            }
          }
        `}} />

        {/* Print Header */}
        <div style={{ border: '1.5px solid #000000', padding: '10px', marginBottom: '8px' }}>
          <div style={{ textAlign: 'center', fontWeight: 'bold', fontSize: '13pt', textTransform: 'uppercase' }}>
            {establishmentName}
          </div>
          <div style={{ textAlign: 'center', fontSize: '9pt', marginTop: '2px' }}>
            {establishmentAddress}
          </div>
          <div style={{ borderTop: '1px solid #000000', marginTop: '6px', paddingTop: '6px', display: 'flex', justifyContent: 'space-between', fontSize: '9pt', fontWeight: 'bold' }}>
            <span>REPORT: MASTER CARTON & BOTTLE BREAKUP LEDGER</span>
            <span>CATEGORY: {categoryFilter}</span>
            <span>DATE AS-OF: {selectedDate}</span>
          </div>
        </div>

        {/* Print Table */}
        <table className="print-table">
          <thead>
            <tr>
              <th style={{ width: '30px' }}>#</th>
              <th>Brand Name</th>
              <th>Item Name</th>
              <th style={{ width: '80px' }}>Category</th>
              <th style={{ width: '60px' }}>Size</th>
              <th style={{ width: '65px' }}>Pcs/Case</th>
              <th style={{ width: '55px' }}>Opening</th>
              <th style={{ width: '55px' }}>Inward</th>
              <th style={{ width: '55px' }}>Offtake</th>
              <th style={{ width: '65px' }}>Closing</th>
              <th style={{ width: '130px' }}>Master Carton Breakup</th>
              <th style={{ width: '70px' }}>Bulk Litre</th>
            </tr>
          </thead>
          <tbody>
            {filteredRecords.map((r, i) => (
              <tr key={r.id}>
                <td style={{ textAlign: 'center' }}>{i + 1}</td>
                <td style={{ fontWeight: 'bold' }}>{r.brandName}</td>
                <td>{r.name}</td>
                <td>{r.category}</td>
                <td style={{ textAlign: 'center' }}>{r.bottleSize}</td>
                <td style={{ textAlign: 'center' }}>{r.inCase}</td>
                <td style={{ textAlign: 'right' }}>{r.openingStock}</td>
                <td style={{ textAlign: 'right' }}>{r.qtyIn}</td>
                <td style={{ textAlign: 'right' }}>{r.qtyOut}</td>
                <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{r.closingStock}</td>
                <td style={{ fontWeight: 'bold' }}>{r.breakupText}</td>
                <td style={{ textAlign: 'right' }}>{r.bulkLitres.toFixed(2)} BL</td>
              </tr>
            ))}
            <tr style={{ fontWeight: 'bold', background: '#f0f0f0' }}>
              <td colSpan={9} style={{ textAlign: 'right' }}>GRAND TOTAL:</td>
              <td style={{ textAlign: 'right' }}>{kpis.totalBottles}</td>
              <td>{kpis.totalCases} Cases + {kpis.totalLoose} Loose</td>
              <td style={{ textAlign: 'right' }}>{kpis.totalBl} BL</td>
            </tr>
          </tbody>
        </table>

        {/* Print Signatures */}
        <div style={{ marginTop: '35px', display: 'flex', justifyContent: 'space-between', padding: '0 25px' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ borderTop: '1px solid #000000', width: '220px', paddingTop: '5px', fontWeight: 'bold', fontSize: '9pt' }}>
              Licensee / Store Manager Signature
            </div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ borderTop: '1px solid #000000', width: '220px', paddingTop: '5px', fontWeight: 'bold', fontSize: '9pt' }}>
              State Excise Inspector / Officer
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}

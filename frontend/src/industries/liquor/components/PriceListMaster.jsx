import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { 
  Tag, Search, Save, RotateCcw, Download, Filter, Check, X, 
  Users, Edit3, ArrowRight, Sparkles, RefreshCw, Layers, ShieldCheck, 
  Database, CheckCircle2, ChevronDown, Percent, DollarSign, Printer, 
  ExternalLink, SlidersHorizontal, Package, AlertCircle, BookmarkCheck,
  TrendingDown, FileText, ArrowUpDown, ChevronRight, Zap
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { 
  loadLiquorCategories, 
  loadLiquorBrands, 
  loadLiquorItemConfigs, 
  loadLiquorPriceLists, 
  saveLiquorPriceLists, 
  loadLiquorAccountPriceLinks, 
  saveLiquorAccountPriceLinks,
  fetchLiquorSettingsFromDb,
  saveLiquorSettingsToDb,
  loadLiquorPackSizes,
  DEFAULT_BOTTLE_PACK_SIZES
} from '../liquorCategories';

export default function PriceListMasterComponent() {
  const { selectedCompany } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.code || 'default';
  const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

  // ── ACTIVE NAVIGATION TAB ──
  // 'PRICELIST' | 'LINK_ACCOUNTS' | 'FORMULA_RULES'
  const [activeTab, setActiveTab] = useState('PRICELIST');

  // ── DATA STATE ──
  const [items, setItems] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [accountGroups, setAccountGroups] = useState([]);
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [itemConfigs, setItemConfigs] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dbStatus, setDbStatus] = useState('Loaded from Database');
  const [lastSavedTime, setLastSavedTime] = useState(null);
  const [packSizes, setPackSizes] = useState(() => loadLiquorPackSizes(companyKey));

  // ── RATE DISPLAY & WHATSAPP RATE CARD ──
  // 'BOTTLE' | 'CASE' | 'BOTH'
  const [rateViewMode, setRateViewMode] = useState('BOTTLE');
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [whatsAppTier, setWhatsAppTier] = useState('PRICE_A'); // 'PRICE_A' | 'PRICE_B' | 'PRICE_C'
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);

  // ── PRICE LISTS STATE ──
  // Format: { [itemCode]: { priceA, priceB, priceC, isModified: boolean } }
  const [customItemPrices, setCustomItemPrices] = useState({});
  const [modifiedCodes, setModifiedCodes] = useState(new Set());

  // ── ACCOUNT LINKS STATE ──
  // Format: { [accountMasterCode]: 'PRICE_A' | 'PRICE_B' | 'PRICE_C' | 'STANDARD' | 'MRP' }
  const [accountLinks, setAccountLinks] = useState({});
  const [modifiedAccountCodes, setModifiedAccountCodes] = useState(new Set());

  // ── FILTER & SEARCH STATES (PRICE LIST TAB) ──
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedSize, setSelectedSize] = useState('ALL');
  const [priceStatusFilter, setPriceStatusFilter] = useState('ALL'); // 'ALL' | 'MODIFIED' | 'CUSTOM' | 'DEFAULT'

  // ── FILTER & SEARCH STATES (LINK ACCOUNTS TAB) ──
  const [accountSearch, setAccountSearch] = useState('');
  const [accountGroupFilter, setAccountGroupFilter] = useState('ALL');
  const [accountTierFilter, setAccountTierFilter] = useState('ALL'); // 'ALL' | 'PRICE_A' | 'PRICE_B' | 'PRICE_C' | 'UNLINKED'

  // Bulk account assign state
  const [bulkGroup, setBulkGroup] = useState('ALL');
  const [bulkTier, setBulkTier] = useState('PRICE_B');

  // ── FORMULA RULES STATE ──
  const [formulaTargetCat, setFormulaTargetCat] = useState('ALL');
  const [formulaTargetBrand, setFormulaTargetBrand] = useState('ALL');
  const [discountBPercent, setDiscountBPercent] = useState('8'); // Price B = Price A - 8%
  const [discountCPercent, setDiscountCPercent] = useState('12'); // Price C = Price A - 12%
  const [roundToNearest, setRoundToNearest] = useState('1'); // '1' | '5' | '10'

  // ─────────────────────────────────────────────────────────────
  // 1. DATA INITIALIZATION & HYDRATION
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    setBrands(loadLiquorBrands(companyKey));
    setCategories(loadLiquorCategories(companyKey));
    setItemConfigs(loadLiquorItemConfigs(companyKey));
    setCustomItemPrices(loadLiquorPriceLists(companyKey));
    setAccountLinks(loadLiquorAccountPriceLinks(companyKey));
    setPackSizes(loadLiquorPackSizes(companyKey));

    fetchMasterData();

    // Listen to custom updates
    const handlePriceListUpdate = (e) => {
      if (e.detail?.itemPriceLists) setCustomItemPrices(e.detail.itemPriceLists);
    };
    const handleAccountLinksUpdate = (e) => {
      if (e.detail?.accountPriceListLinks) setAccountLinks(e.detail.accountPriceListLinks);
    };
    const handlePackSizesUpdate = (e) => {
      if (e.detail?.packSizes) setPackSizes(e.detail.packSizes);
    };
    window.addEventListener('liquor_pricelists_updated', handlePriceListUpdate);
    window.addEventListener('liquor_account_pricelinks_updated', handleAccountLinksUpdate);
    window.addEventListener('liquor_pack_sizes_updated', handlePackSizesUpdate);

    return () => {
      window.removeEventListener('liquor_pricelists_updated', handlePriceListUpdate);
      window.removeEventListener('liquor_account_pricelinks_updated', handleAccountLinksUpdate);
      window.removeEventListener('liquor_pack_sizes_updated', handlePackSizesUpdate);
    };
  }, [companyKey]);

  const fetchMasterData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';

      // 1. Fetch Items
      const itemsRes = await fetch(`/api/busy-web/items?limit=1000&companyCode=${compCode}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'X-Company-Id': companyKey, 'X-Company-Code': compCode }
      });
      const itemsData = await itemsRes.json();
      if (itemsData && itemsData.success && Array.isArray(itemsData.items)) {
        setItems(itemsData.items);
      }

      // 2. Fetch Accounts
      const accRes = await fetch(`/api/busy-web/accounts?limit=1000&companyCode=${compCode}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'X-Company-Id': companyKey, 'X-Company-Code': compCode }
      });
      const accData = await accRes.json();
      if (accData && accData.success && Array.isArray(accData.accounts)) {
        setAccounts(accData.accounts);
        if (Array.isArray(accData.groups)) setAccountGroups(accData.groups);
      }

      // 3. Fetch Liquor Master Settings & Pricelists from DB
      const dbRes = await fetch(`/api/industries/liquor/pricelists?companyId=${encodeURIComponent(companyKey)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (dbRes.ok) {
        const dbData = await dbRes.json();
        if (dbData.itemPrices && typeof dbData.itemPrices === 'object') {
          setCustomItemPrices(prev => ({ ...prev, ...dbData.itemPrices }));
        }
        if (dbData.accountLinks && typeof dbData.accountLinks === 'object') {
          setAccountLinks(prev => ({ ...prev, ...dbData.accountLinks }));
        }
        setDbStatus('Synchronized with BDS Database');
      }
    } catch (err) {
      console.warn('Failed to load master data for Price List Master:', err);
    } finally {
      setLoading(false);
    }
  };

  // Helper to parse bottle size from item name
  const parseSize = (name) => {
    if (!name) return '750 ML';
    const upper = name.toUpperCase();
    if (upper.includes('750')) return '750 ML';
    if (upper.includes('375')) return '375 ML';
    if (upper.includes('180')) return '180 ML';
    if (upper.includes('90')) return '90 ML';
    if (upper.includes('650')) return '650 ML';
    if (upper.includes('500')) return '500 ML';
    if (upper.includes('330')) return '330 ML';
    if (upper.includes('1000') || upper.includes('1 LTR')) return '1000 ML';
    return '750 ML';
  };

  // Helper to parse brand name from item name
  const parseBrand = (name, itemConfigs = {}, brandsList = []) => {
    if (!name) return 'General';
    const upper = name.toUpperCase();
    const cfg = Object.values(itemConfigs).find(c => c.busyItemName && c.busyItemName.toUpperCase() === upper);
    if (cfg?.brandName) return cfg.brandName.toUpperCase();

    for (const b of brandsList) {
      if (b.name && upper.includes(b.name.toUpperCase())) {
        return b.name.toUpperCase();
      }
    }

    const cleaned = upper
      .replace(/\b(750|375|180|90|650|500|330|1000)\s*(ML|LTR|CAN)?\b/gi, '')
      .replace(/\b(QUART|PINT|NIP|BOTTLE|CASE|PETI)\b/gi, '')
      .replace(/\b(WHISKY|RUM|VODKA|BEER|BRANDY|GIN|SCOTCH)\b/gi, '')
      .trim();
    return cleaned || 'General';
  };

  // ─────────────────────────────────────────────────────────────
  // 2. ENRICHED ITEM ROWS WITH BRAND, SIZE, IN-CASE & PRICE A | B | C
  // ─────────────────────────────────────────────────────────────
  const enrichedItemRows = useMemo(() => {
    const getInCase = (sz) => {
      if (!sz) return 12;
      const upper = sz.toUpperCase();
      const found = packSizes.find(p => upper.includes(p.size.toUpperCase()) || p.size.toUpperCase().includes(upper));
      if (found?.inCase) return found.inCase;
      if (upper.includes('750')) return 12;
      if (upper.includes('375')) return 24;
      if (upper.includes('180')) return 48;
      if (upper.includes('90')) return 96;
      if (upper.includes('650')) return 12;
      if (upper.includes('500') || upper.includes('330')) return 24;
      if (upper.includes('1000')) return 9;
      return 12;
    };

    return items.map(it => {
      const code = String(it.itemCode);
      const size = parseSize(it.name);
      const brand = parseBrand(it.name, itemConfigs, brands);
      const category = it.parentGrp || 'Country Liquor (C.L.)';

      const mrp = parseFloat(it.mrp || it.salePrice) || 0;
      const baseSaleRate = parseFloat(it.salePrice || mrp) || 0;

      const custom = customItemPrices[code] || {};
      
      const priceA = custom.priceA !== undefined 
        ? parseFloat(custom.priceA) 
        : (parseFloat(it.priceA || it.priceLists?.PRICE_A || baseSaleRate) || baseSaleRate);

      const priceB = custom.priceB !== undefined 
        ? parseFloat(custom.priceB) 
        : (parseFloat(it.priceB || it.priceLists?.PRICE_B || it.wholesalePrice || Math.round(priceA * 0.92)) || Math.round(priceA * 0.92));

      const priceC = custom.priceC !== undefined 
        ? parseFloat(custom.priceC) 
        : (parseFloat(it.priceC || it.priceLists?.PRICE_C || Math.round(priceA * 0.88)) || Math.round(priceA * 0.88));

      const inCase = getInCase(size);
      const casePriceA = Math.round(priceA * inCase);
      const casePriceB = Math.round(priceB * inCase);
      const casePriceC = Math.round(priceC * inCase);
      const caseMrp = Math.round(mrp * inCase);
      const exceedsMrp = mrp > 0 && priceA > mrp;
      const mrpMarginPercent = mrp > 0 ? ((1 - priceA / mrp) * 100) : 0;

      const isModified = modifiedCodes.has(code);
      const hasCustomPrice = custom.priceA !== undefined || custom.priceB !== undefined || custom.priceC !== undefined;

      return {
        itemCode: code,
        fullName: it.name,
        brandName: brand,
        bottleSize: size,
        category,
        stock: parseFloat(it.closingStock || it.currentStock || it.openingStock) || 0,
        mrp,
        caseMrp,
        baseSaleRate,
        priceA,
        priceB,
        priceC,
        inCase,
        casePriceA,
        casePriceB,
        casePriceC,
        exceedsMrp,
        mrpMarginPercent,
        isModified,
        hasCustomPrice
      };
    });
  }, [items, itemConfigs, brands, packSizes, customItemPrices, modifiedCodes]);

  const availableBrands = useMemo(() => {
    const set = new Set();
    enrichedItemRows.forEach(r => { if (r.brandName) set.add(r.brandName); });
    return Array.from(set).sort();
  }, [enrichedItemRows]);

  const availableCategories = useMemo(() => {
    const set = new Set();
    enrichedItemRows.forEach(r => { if (r.category) set.add(r.category); });
    return Array.from(set).sort();
  }, [enrichedItemRows]);

  const filteredItemRows = useMemo(() => {
    return enrichedItemRows.filter(r => {
      if (searchTerm.trim()) {
        const s = searchTerm.toLowerCase().trim();
        const matchesName = r.fullName.toLowerCase().includes(s);
        const matchesBrand = r.brandName.toLowerCase().includes(s);
        const matchesCode = r.itemCode.includes(s);
        if (!matchesName && !matchesBrand && !matchesCode) return false;
      }

      if (selectedBrand !== 'ALL' && r.brandName !== selectedBrand) return false;
      if (selectedCategory !== 'ALL' && r.category !== selectedCategory) return false;
      if (selectedSize !== 'ALL' && !r.bottleSize.includes(selectedSize)) return false;

      if (priceStatusFilter === 'MODIFIED' && !r.isModified) return false;
      if (priceStatusFilter === 'CUSTOM' && !r.hasCustomPrice) return false;
      if (priceStatusFilter === 'DEFAULT' && r.hasCustomPrice) return false;

      return true;
    });
  }, [enrichedItemRows, searchTerm, selectedBrand, selectedCategory, selectedSize, priceStatusFilter]);

  // ─────────────────────────────────────────────────────────────
  // 3. ENRICHED ACCOUNTS WITH LINKED PRICE LIST
  // ─────────────────────────────────────────────────────────────
  const enrichedAccounts = useMemo(() => {
    return accounts.map(acc => {
      const codeKey = String(acc.masterCode || acc.id || '');
      const nameKey = (acc.name || '').toLowerCase();
      
      const assignedTier = accountLinks[codeKey] || accountLinks[nameKey] || acc.priceList || 'STANDARD';
      const isModified = modifiedAccountCodes.has(codeKey);
      const isCustomLinked = Boolean(accountLinks[codeKey] || accountLinks[nameKey]);

      return {
        ...acc,
        masterCode: codeKey,
        assignedTier: assignedTier.toUpperCase(),
        isModified,
        isCustomLinked
      };
    });
  }, [accounts, accountLinks, modifiedAccountCodes]);

  const filteredAccounts = useMemo(() => {
    return enrichedAccounts.filter(acc => {
      if (accountSearch.trim()) {
        const s = accountSearch.toLowerCase().trim();
        const matchName = (acc.name || '').toLowerCase().includes(s);
        const matchCode = String(acc.masterCode || '').includes(s);
        const matchMobile = (acc.mobileNo || '').includes(s);
        const matchAddress = (acc.address || '').toLowerCase().includes(s);
        if (!matchName && !matchCode && !matchMobile && !matchAddress) return false;
      }

      if (accountGroupFilter !== 'ALL' && acc.parentGrp !== accountGroupFilter) return false;

      if (accountTierFilter !== 'ALL') {
        if (accountTierFilter === 'UNLINKED' && acc.isCustomLinked) return false;
        if (accountTierFilter !== 'UNLINKED' && acc.assignedTier !== accountTierFilter) return false;
      }

      return true;
    });
  }, [enrichedAccounts, accountSearch, accountGroupFilter, accountTierFilter]);

  // ─────────────────────────────────────────────────────────────
  // 4. PRICE EDITING & AUTO-CALCULATION HANDLERS
  // ─────────────────────────────────────────────────────────────
  const handlePriceChange = (itemCode, tier, value) => {
    const num = parseFloat(value);
    setCustomItemPrices(prev => ({
      ...prev,
      [itemCode]: {
        ...(prev[itemCode] || {}),
        [tier]: isNaN(num) ? 0 : num
      }
    }));
    setModifiedCodes(prev => new Set(prev).add(itemCode));
  };

  const handleCasePriceChange = (itemCode, inCase, tier, caseValue) => {
    const num = parseFloat(caseValue);
    const bottleVal = !isNaN(num) && inCase > 0 ? Math.round((num / inCase) * 100) / 100 : 0;
    handlePriceChange(itemCode, tier, bottleVal);
  };

  const handleCopyMrpToPriceA = (item) => {
    const mrp = item.mrp || item.baseSaleRate;
    handlePriceChange(item.itemCode, 'priceA', mrp);
    toast.success(`Copied MRP (₹${mrp}) to Price A for ${item.brandName}`);
  };

  const handleDeriveBandC = (item) => {
    const a = customItemPrices[item.itemCode]?.priceA !== undefined 
      ? customItemPrices[item.itemCode].priceA 
      : item.priceA;
    
    const b = Math.round(a * 0.92);
    const c = Math.round(a * 0.88);

    setCustomItemPrices(prev => ({
      ...prev,
      [item.itemCode]: {
        ...(prev[item.itemCode] || {}),
        priceA: a,
        priceB: b,
        priceC: c
      }
    }));
    setModifiedCodes(prev => new Set(prev).add(item.itemCode));
    toast.success(`Derived Price B (₹${b}) & C (₹${c}) from Price A`);
  };

  const handleApplyBulkFormula = () => {
    const discB = parseFloat(discountBPercent) || 0;
    const discC = parseFloat(discountCPercent) || 0;
    const roundStep = parseInt(roundToNearest, 10) || 1;

    let affectedCount = 0;
    const nextPrices = { ...customItemPrices };
    const nextModified = new Set(modifiedCodes);

    enrichedItemRows.forEach(r => {
      if (formulaTargetCat !== 'ALL' && r.category !== formulaTargetCat) return;
      if (formulaTargetBrand !== 'ALL' && r.brandName !== formulaTargetBrand) return;

      const a = nextPrices[r.itemCode]?.priceA !== undefined ? nextPrices[r.itemCode].priceA : r.priceA;
      
      let b = a * (1 - discB / 100);
      let c = a * (1 - discC / 100);

      if (roundStep > 1) {
        b = Math.round(b / roundStep) * roundStep;
        c = Math.round(c / roundStep) * roundStep;
      } else {
        b = Math.round(b);
        c = Math.round(c);
      }

      nextPrices[r.itemCode] = {
        ...(nextPrices[r.itemCode] || {}),
        priceA: a,
        priceB: b,
        priceC: c
      };
      nextModified.add(r.itemCode);
      affectedCount++;
    });

    setCustomItemPrices(nextPrices);
    setModifiedCodes(nextModified);
    toast.success(`Bulk Rule applied to ${affectedCount} liquor SKUs! Review and click Save.`);
  };

  const handleSavePriceLists = async () => {
    setSaving(true);
    const toastId = toast.loading('Saving Liquor Price List Master to database...');
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      saveLiquorPriceLists(companyKey, customItemPrices);

      const res = await fetch('/api/industries/liquor/pricelists', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          companyId: companyKey,
          itemPrices: customItemPrices
        })
      });

      const data = await res.json();
      if (data && data.success) {
        setModifiedCodes(new Set());
        setLastSavedTime(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
        toast.success(`Price List Master saved successfully! (${Object.keys(customItemPrices).length} SKUs configured)`, { id: toastId });
      } else {
        toast.error(data?.error || 'Failed to save price lists', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error saving: ${err.message}`, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const handleAccountTierChange = (masterCode, tier) => {
    setAccountLinks(prev => ({
      ...prev,
      [masterCode]: tier
    }));
    setModifiedAccountCodes(prev => new Set(prev).add(masterCode));
  };

  const handleApplyBulkAccountAssign = () => {
    let count = 0;
    const nextLinks = { ...accountLinks };
    const nextModified = new Set(modifiedAccountCodes);

    enrichedAccounts.forEach(acc => {
      if (bulkGroup !== 'ALL' && acc.parentGrp !== bulkGroup) return;
      nextLinks[acc.masterCode] = bulkTier;
      nextModified.add(acc.masterCode);
      count++;
    });

    setAccountLinks(nextLinks);
    setModifiedAccountCodes(nextModified);
    toast.success(`Assigned ${count} accounts in "${bulkGroup}" to ${bulkTier}`);
  };

  const handleSaveAccountLinks = async () => {
    setSaving(true);
    const toastId = toast.loading('Saving Account Price List Links to BUSY database...');
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      saveLiquorAccountPriceLinks(companyKey, accountLinks);

      const linksArray = Object.keys(accountLinks).map(code => ({
        masterCode: code,
        priceList: accountLinks[code]
      }));

      const res = await fetch('/api/busy-web/accounts/link-pricelist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': companyKey,
          'X-Company-Code': compCode
        },
        body: JSON.stringify({
          links: linksArray,
          companyId: companyKey
        })
      });

      const data = await res.json();
      if (data && data.success) {
        setModifiedAccountCodes(new Set());
        setLastSavedTime(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
        toast.success(`Account Price List Links saved! (${linksArray.length} accounts bound to price lists)`, { id: toastId });
      } else {
        toast.error(data?.error || 'Failed to save account links', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error saving account links: ${err.message}`, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    try {
      const headers = [
        'Item Code', 'Brand Name', 'Item Full Name', 'Bottle Size', 'Pcs Per Case', 
        'Liquor Category', 'MRP (Bottle)', 'MRP (Case)', 
        'Price A Retail (Bottle)', 'Price A Retail (Case)', 
        'Price B Wholesale (Bottle)', 'Price B Wholesale (Case)', 
        'Price C Bar/Club (Bottle)', 'Price C Bar/Club (Case)', 
        'Stock (Pcs)'
      ];
      const rows = filteredItemRows.map(r => [
        `"${r.itemCode}"`,
        `"${r.brandName}"`,
        `"${r.fullName.replace(/"/g, '""')}"`,
        `"${r.bottleSize}"`,
        r.inCase,
        `"${r.category}"`,
        r.mrp,
        r.caseMrp,
        r.priceA,
        r.casePriceA,
        r.priceB,
        r.casePriceB,
        r.priceC,
        r.casePriceC,
        r.stock
      ]);

      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `Liquor_Price_List_Master_${compCode}_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Price List Master exported to CSV!');
    } catch (err) {
      toast.error('Failed to export CSV: ' + err.message);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // 5. 1-CLICK WHATSAPP RATE CARD GENERATOR
  // ─────────────────────────────────────────────────────────────
  const generateWhatsAppRateCard = useMemo(() => {
    const companyName = selectedCompany?.name || 'Liquor Store';
    const tierLabel = whatsAppTier === 'PRICE_A' ? 'Price A (Retail / Counter)' 
      : whatsAppTier === 'PRICE_B' ? 'Price B (Wholesale / Bulk)' 
      : 'Price C (Bar / Club / Permit Room)';

    const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    
    // Group filtered items by category
    const byCategory = {};
    filteredItemRows.forEach(item => {
      const cat = item.category || 'General';
      if (!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push(item);
    });

    const lines = [];
    lines.push(`📋 *${companyName.toUpperCase()}*`);
    lines.push(`🏷️ *LIQUOR RATE CARD* (${tierLabel})`);
    lines.push(`📅 Date: ${today}`);
    lines.push(`══════════════════════════`);

    Object.keys(byCategory).forEach(cat => {
      const icon = cat.toLowerCase().includes('beer') ? '🍺' 
        : cat.toLowerCase().includes('wine') ? '🍷' 
        : cat.toLowerCase().includes('country') ? '🍾' : '🥃';
      lines.push(``);
      lines.push(`${icon} *${cat.toUpperCase()}*`);

      byCategory[cat].forEach(it => {
        const rate = whatsAppTier === 'PRICE_A' ? it.priceA : whatsAppTier === 'PRICE_B' ? it.priceB : it.priceC;
        const caseRate = Math.round(rate * it.inCase);
        lines.push(`• ${it.fullName}: ₹${rate} (₹${caseRate.toLocaleString('en-IN')}/cs of ${it.inCase})`);
      });
    });

    lines.push(``);
    lines.push(`══════════════════════════`);
    lines.push(`📞 For orders & bookings, reply directly to this message.`);
    lines.push(`⚠️ Note: Statutory excise norms apply.`);

    return lines.join('\n');
  }, [filteredItemRows, whatsAppTier, selectedCompany]);

  const handleCopyWhatsAppText = () => {
    navigator.clipboard.writeText(generateWhatsAppRateCard);
    setCopiedWhatsApp(true);
    toast.success('Rate Card copied to clipboard! Ready to paste in WhatsApp.');
    setTimeout(() => setCopiedWhatsApp(false), 2500);
  };

  const handleOpenWhatsApp = () => {
    const encoded = encodeURIComponent(generateWhatsAppRateCard);
    window.open(`https://api.whatsapp.com/send?text=${encoded}`, '_blank');
  };

  const mrpViolationCount = useMemo(() => {
    return enrichedItemRows.filter(r => r.exceedsMrp).length;
  }, [enrichedItemRows]);

  // ─────────────────────────────────────────────────────────────
  // RENDER INTERFACE (100% UNIFIED SYSTEM UI)
  // ─────────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

      {/* ── 1. TOP STATUTORY SYSTEM HEADER BAR ── */}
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
              background: 'var(--badge-amber-bg)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.35rem',
              color: 'var(--badge-amber-text)'
            }}>
              🏷️
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                  Price List Master &amp; Debtor Account Binding
                </h3>
                <span className="badge badge-warning" style={{ fontSize: '0.7rem' }}>
                  PRICE A | B | C
                </span>
                <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                  <Database size={11} /> {dbStatus} {lastSavedTime ? `(${lastSavedTime})` : ''}
                </span>
                {mrpViolationCount > 0 && (
                  <span className="badge badge-danger" style={{ fontSize: '0.7rem', background: '#ef4444', color: '#fff' }}>
                    ⚠️ {mrpViolationCount} MRP Violations
                  </span>
                )}
              </div>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Brand-wise Multi-Tier Pricing Matrix (<strong>Brand Name • Item Name • Price A | B | C</strong>) by Bottle Size with automated margin calculation &amp; live customer account binding.
              </p>
            </div>
          </div>

          {/* Global Action Tools */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setShowWhatsAppModal(true)}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: '#10b981', borderColor: 'rgba(16,185,129,0.35)', fontWeight: 700 }}
              title="Generate formatted WhatsApp Rate Card to send to buyers/bars"
            >
              📱 WhatsApp Rate Card
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
              title="Download Price List Master as Excel CSV"
            >
              <Download size={14} /> Export CSV
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
              title="Print Physical Rate Card"
            >
              <Printer size={14} /> Print Rate Sheet
            </button>

            <button
              type="button"
              onClick={fetchMasterData}
              disabled={loading}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
              title="Reload from BDS Database"
            >
              <RefreshCw size={13} className={loading ? 'spin' : ''} /> Refresh
            </button>

            {(modifiedCodes.size > 0 || modifiedAccountCodes.size > 0) && (
              <button
                type="button"
                onClick={activeTab === 'LINK_ACCOUNTS' ? handleSaveAccountLinks : handleSavePriceLists}
                disabled={saving}
                className="btn btn-primary btn-sm"
                style={{
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem'
                }}
              >
                <Save size={14} />
                {saving ? 'Saving...' : `Save ${activeTab === 'LINK_ACCOUNTS' ? modifiedAccountCodes.size : modifiedCodes.size} Changes`}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── 2. SUB-NAVIGATION MODULE PILLS ── */}
      <div style={{
        display: 'flex',
        gap: '0.5rem',
        flexWrap: 'wrap',
        marginBottom: '0.5rem'
      }}>
        {[
          { id: 'PRICELIST', icon: '🏷️', label: 'Price List Master (Brand & SKU Rates)', badge: `${filteredItemRows.length} Items` },
          { id: 'LINK_ACCOUNTS', icon: '👥', label: 'Link Price List to Accounts', badge: `${accounts.length} Debtors` },
          { id: 'FORMULA_RULES', icon: '⚡', label: 'Bulk Rate Formula & Margin Rules', badge: 'Rule Engine' }
        ].map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.82rem'
              }}
            >
              <span style={{ fontSize: '0.95rem' }}>{tab.icon}</span>
              <span>{tab.label}</span>
              <span style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                padding: '0.05rem 0.45rem',
                borderRadius: '999px',
                background: isActive ? 'rgba(255,255,255,0.25)' : 'var(--bg-tertiary)'
              }}>
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* ─────────────────────────────────────────────────────────────
          TAB 1: PRICE LIST MASTER (BRAND NAME, ITEM NAME, PRICE A | B | C)
      ───────────────────────────────────────────────────────────── */}
      {activeTab === 'PRICELIST' && (
        <>
          {/* KPI Summary Cards (Unified BusySync stat-card structure) */}
          <div className="page-grid" style={{ marginBottom: '-0.25rem' }}>
            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon blue"><Package size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Total Liquor SKUs</span>
                  <span className="stat-value">{enrichedItemRows.length}</span>
                  <span className="stat-meta positive">
                    <CheckCircle2 size={12} /> Live In BUSY Master
                  </span>
                </div>
              </div>
            </div>
            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon green"><Tag size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Master Brands</span>
                  <span className="stat-value">{availableBrands.length}</span>
                  <span className="stat-meta">
                    {availableCategories.length} Categories mapped
                  </span>
                </div>
              </div>
            </div>
            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon amber"><Sparkles size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Configured with A|B|C</span>
                  <span className="stat-value">
                    {enrichedItemRows.filter(r => r.hasCustomPrice).length}
                  </span>
                  <span className="stat-meta warning">
                    {enrichedItemRows.filter(r => !r.hasCustomPrice).length} On Default Formula
                  </span>
                </div>
              </div>
            </div>
            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon purple"><Users size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Debtors Linked</span>
                  <span className="stat-value">{Object.keys(accountLinks).length}</span>
                  <span className="stat-meta positive">
                    Auto-Applied in POS
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Search, Filter Toolbar (Unified Content Card) */}
          <div className="content-card" style={{ padding: '0.85rem 1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
              
              {/* Search Box */}
              <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search Brand Name (e.g. ROYAL CHALLENGE) or SKU (e.g. 750 ML)..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  style={{ width: '100%', paddingLeft: '2.1rem', fontSize: '0.82rem' }}
                />
              </div>

              {/* Brand Filter */}
              <select
                value={selectedBrand}
                onChange={e => setSelectedBrand(e.target.value)}
                style={{ fontSize: '0.8rem', padding: '0.4rem 0.65rem', minWidth: 150 }}
              >
                <option value="ALL">All Brands ({availableBrands.length})</option>
                {availableBrands.map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>

              {/* Category Filter */}
              <select
                value={selectedCategory}
                onChange={e => setSelectedCategory(e.target.value)}
                style={{ fontSize: '0.8rem', padding: '0.4rem 0.65rem', minWidth: 140 }}
              >
                <option value="ALL">All Categories</option>
                {availableCategories.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              {/* Pack Size Filter */}
              <select
                value={selectedSize}
                onChange={e => setSelectedSize(e.target.value)}
                style={{ fontSize: '0.8rem', padding: '0.4rem 0.65rem', minWidth: 110 }}
              >
                <option value="ALL">All Sizes</option>
                <option value="750">750 ML (Quart)</option>
                <option value="375">375 ML (Pint)</option>
                <option value="180">180 ML (Nip)</option>
                <option value="90">90 ML (Mini)</option>
                <option value="650">650 ML (Beer)</option>
                <option value="500">500 ML (Can)</option>
                <option value="330">330 ML (Pint)</option>
              </select>

              {/* Status Filter */}
              <select
                value={priceStatusFilter}
                onChange={e => setPriceStatusFilter(e.target.value)}
                style={{ fontSize: '0.8rem', padding: '0.4rem 0.65rem' }}
              >
                <option value="ALL">All Price Status</option>
                <option value="MODIFIED">Modified Pending Save ({modifiedCodes.size})</option>
                <option value="CUSTOM">Custom Prices Configured</option>
                <option value="DEFAULT">Default / Unconfigured</option>
              </select>

              {modifiedCodes.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomItemPrices(loadLiquorPriceLists(companyKey));
                    setModifiedCodes(new Set());
                    toast('Reverted unsaved price modifications');
                  }}
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.76rem', color: 'var(--accent-danger)' }}
                >
                  <RotateCcw size={12} style={{ marginRight: 3 }} /> Revert
                </button>
              )}

            </div>
          </div>

          {/* ── THE PRICE LIST MASTER TABLE (BRAND NAME, ITEM NAME, PRICE A | B | C) ── */}
          <div className="content-card" style={{ padding: 0, overflow: 'hidden' }}>
            
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.85rem 1.25rem',
              borderBottom: 'var(--border-subtle)',
              background: 'var(--glass-bg-subtle)',
              flexWrap: 'wrap',
              gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <span style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                  Liquor SKU Price Tiers Matrix
                </span>
                <span className="badge badge-sky" style={{ fontSize: '0.7rem' }}>
                  Showing {filteredItemRows.length} of {enrichedItemRows.length} SKUs
                </span>
              </div>

              {/* Rate View Mode Pill Switcher */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-primary)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '0 0.4rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                  Rate Unit:
                </span>
                <button
                  type="button"
                  onClick={() => setRateViewMode('BOTTLE')}
                  style={{
                    padding: '0.25rem 0.6rem',
                    borderRadius: '5px',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    background: rateViewMode === 'BOTTLE' ? 'var(--bg-elevated)' : 'transparent',
                    border: rateViewMode === 'BOTTLE' ? '1px solid var(--border-subtle)' : 'none',
                    color: rateViewMode === 'BOTTLE' ? 'var(--text-primary)' : 'var(--text-tertiary)',
                    cursor: 'pointer'
                  }}
                >
                  🍾 Bottle Rates
                </button>
                <button
                  type="button"
                  onClick={() => setRateViewMode('CASE')}
                  style={{
                    padding: '0.25rem 0.6rem',
                    borderRadius: '5px',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    background: rateViewMode === 'CASE' ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                    border: rateViewMode === 'CASE' ? '1px solid #f59e0b' : 'none',
                    color: rateViewMode === 'CASE' ? '#f59e0b' : 'var(--text-tertiary)',
                    cursor: 'pointer'
                  }}
                >
                  📦 Case Rates (पेटी भाव)
                </button>
                <button
                  type="button"
                  onClick={() => setRateViewMode('BOTH')}
                  style={{
                    padding: '0.25rem 0.6rem',
                    borderRadius: '5px',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    background: rateViewMode === 'BOTH' ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                    border: rateViewMode === 'BOTH' ? '1px solid #3b82f6' : 'none',
                    color: rateViewMode === 'BOTH' ? '#3b82f6' : 'var(--text-tertiary)',
                    cursor: 'pointer'
                  }}
                >
                  ⇄ Dual View
                </button>
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#3b82f6' }} />
                  <strong>Price A:</strong> Retail / Counter
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} />
                  <strong>Price B:</strong> Wholesale / Bulk
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} />
                  <strong>Price C:</strong> Bar / Club / Permit Room
                </span>
              </div>
            </div>

            <div style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 360px)' }}>
              <table className="page-table" style={{ margin: 0, width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ width: 45, textAlign: 'center' }}>#</th>
                    <th style={{ minWidth: 160 }}>Brand Name</th>
                    <th style={{ minWidth: 240 }}>Item Name / SKU Description</th>
                    <th style={{ width: 100, textAlign: 'center' }}>Size &amp; Case</th>
                    <th style={{ width: 85, textAlign: 'right' }}>Stock</th>
                    <th style={{ width: 110, textAlign: 'right' }}>{rateViewMode === 'CASE' ? 'Case MRP (₹)' : 'MRP (₹)'}</th>
                    <th style={{ width: 135, background: 'rgba(59, 130, 246, 0.08)', color: '#60a5fa', textAlign: 'center' }}>
                      Price A {rateViewMode === 'CASE' ? '(Case)' : rateViewMode === 'BOTH' ? '(Btl / Case)' : '(Retail)'}
                    </th>
                    <th style={{ width: 135, background: 'rgba(16, 185, 129, 0.08)', color: '#34d399', textAlign: 'center' }}>
                      Price B {rateViewMode === 'CASE' ? '(Case)' : rateViewMode === 'BOTH' ? '(Btl / Case)' : '(Wholesale)'}
                    </th>
                    <th style={{ width: 135, background: 'rgba(245, 158, 11, 0.08)', color: '#fbbf24', textAlign: 'center' }}>
                      Price C {rateViewMode === 'CASE' ? '(Case)' : rateViewMode === 'BOTH' ? '(Btl / Case)' : '(Bar/Club)'}
                    </th>
                    <th style={{ width: 110, textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItemRows.length === 0 ? (
                    <tr>
                      <td colSpan="10" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
                        <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                          No Liquor SKUs found matching filters.
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', marginTop: 4 }}>
                          Try clearing the search box or selecting "All Brands".
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredItemRows.map((row, idx) => (
                      <tr 
                        key={row.itemCode}
                        style={{
                          background: row.isModified 
                            ? 'rgba(245, 158, 11, 0.08)' 
                            : 'transparent'
                        }}
                      >
                        {/* Index & Modified Indicator */}
                        <td style={{ textAlign: 'center', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                          {row.isModified ? (
                            <span title="Modified (Unsaved)" style={{ color: '#f59e0b', fontWeight: 900 }}>●</span>
                          ) : (
                            idx + 1
                          )}
                        </td>

                        {/* Brand Name */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                              {row.brandName}
                            </span>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                              {row.category}
                            </span>
                          </div>
                        </td>

                        {/* Item Name */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                            <span style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                              {row.fullName}
                            </span>
                            <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                              Code: <code>{row.itemCode}</code>
                            </span>
                          </div>
                        </td>

                        {/* Bottle Size & Case Pack */}
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                            <span className={`badge ${
                              row.bottleSize.includes('750') ? 'badge-purple' :
                              row.bottleSize.includes('375') ? 'badge-green' :
                              row.bottleSize.includes('180') ? 'badge-sky' :
                              row.bottleSize.includes('650') ? 'badge-blue' : 'badge-amber'
                            }`}>
                              {row.bottleSize}
                            </span>
                            <span style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)', fontWeight: 700 }}>
                              {row.inCase} Pcs/Case
                            </span>
                          </div>
                        </td>

                        {/* Stock */}
                        <td style={{ textAlign: 'right', fontWeight: 700, fontSize: '0.78rem', color: row.stock > 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                          <div>{row.stock} Pcs</div>
                          {row.inCase > 0 && (
                            <div style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)' }}>
                              ≈ {Math.floor(row.stock / row.inCase)} cs
                            </div>
                          )}
                        </td>

                        {/* MRP / Base with Compliance Alert */}
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                              ₹{rateViewMode === 'CASE' ? row.caseMrp.toLocaleString('en-IN') : row.mrp.toFixed(2)}
                            </span>
                            {row.exceedsMrp ? (
                              <span style={{ color: '#ef4444', fontSize: '0.66rem', fontWeight: 800, background: 'rgba(239,68,68,0.12)', padding: '0.1rem 0.35rem', borderRadius: 3 }}>
                                ⚠️ +₹{(row.priceA - row.mrp).toFixed(0)} Above MRP
                              </span>
                            ) : row.mrp > 0 && row.mrp > row.priceA ? (
                              <span style={{ color: '#10b981', fontSize: '0.66rem', fontWeight: 700 }}>
                                {row.mrpMarginPercent.toFixed(1)}% off MRP
                              </span>
                            ) : null}
                          </div>
                        </td>

                        {/* PRICE A INPUT (Retail / Counter) */}
                        <td style={{ background: 'rgba(59, 130, 246, 0.04)', padding: '0.4rem 0.5rem' }}>
                          <div style={{ position: 'relative' }}>
                            <span style={{ position: 'absolute', left: 7, top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', fontWeight: 700, color: '#60a5fa' }}>₹</span>
                            {rateViewMode === 'CASE' ? (
                              <input
                                type="number"
                                step="1"
                                min="0"
                                value={row.casePriceA || ''}
                                onChange={e => handleCasePriceChange(row.itemCode, row.inCase, 'priceA', e.target.value)}
                                style={{
                                  width: '100%',
                                  paddingLeft: '1.25rem',
                                  paddingRight: '0.4rem',
                                  fontSize: '0.86rem',
                                  fontWeight: 800,
                                  textAlign: 'right',
                                  borderColor: 'rgba(59, 130, 246, 0.4)',
                                  color: '#60a5fa',
                                  background: 'var(--bg-primary)'
                                }}
                              />
                            ) : (
                              <input
                                type="number"
                                step="1"
                                min="0"
                                value={row.priceA || ''}
                                onChange={e => handlePriceChange(row.itemCode, 'priceA', e.target.value)}
                                style={{
                                  width: '100%',
                                  paddingLeft: '1.25rem',
                                  paddingRight: '0.4rem',
                                  fontSize: '0.86rem',
                                  fontWeight: 800,
                                  textAlign: 'right',
                                  borderColor: 'rgba(59, 130, 246, 0.4)',
                                  color: '#60a5fa',
                                  background: 'var(--bg-primary)'
                                }}
                              />
                            )}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textAlign: 'right', marginTop: 2 }}>
                            {rateViewMode === 'CASE' ? `₹${row.priceA.toFixed(2)}/btl` : `₹${row.casePriceA.toLocaleString('en-IN')}/cs (${row.inCase}b)`}
                          </div>
                        </td>

                        {/* PRICE B INPUT (Wholesale / Bulk) */}
                        <td style={{ background: 'rgba(16, 185, 129, 0.04)', padding: '0.4rem 0.5rem' }}>
                          <div style={{ position: 'relative' }}>
                            <span style={{ position: 'absolute', left: 7, top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', fontWeight: 700, color: '#34d399' }}>₹</span>
                            {rateViewMode === 'CASE' ? (
                              <input
                                type="number"
                                step="1"
                                min="0"
                                value={row.casePriceB || ''}
                                onChange={e => handleCasePriceChange(row.itemCode, row.inCase, 'priceB', e.target.value)}
                                style={{
                                  width: '100%',
                                  paddingLeft: '1.25rem',
                                  paddingRight: '0.4rem',
                                  fontSize: '0.86rem',
                                  fontWeight: 800,
                                  textAlign: 'right',
                                  borderColor: 'rgba(16, 185, 129, 0.4)',
                                  color: '#34d399',
                                  background: 'var(--bg-primary)'
                                }}
                              />
                            ) : (
                              <input
                                type="number"
                                step="1"
                                min="0"
                                value={row.priceB || ''}
                                onChange={e => handlePriceChange(row.itemCode, 'priceB', e.target.value)}
                                style={{
                                  width: '100%',
                                  paddingLeft: '1.25rem',
                                  paddingRight: '0.4rem',
                                  fontSize: '0.86rem',
                                  fontWeight: 800,
                                  textAlign: 'right',
                                  borderColor: 'rgba(16, 185, 129, 0.4)',
                                  color: '#34d399',
                                  background: 'var(--bg-primary)'
                                }}
                              />
                            )}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textAlign: 'right', marginTop: 2 }}>
                            {rateViewMode === 'CASE' ? `₹${row.priceB.toFixed(2)}/btl` : `₹${row.casePriceB.toLocaleString('en-IN')}/cs (${row.inCase}b)`}
                          </div>
                        </td>

                        {/* PRICE C INPUT (Bar / Club / Special) */}
                        <td style={{ background: 'rgba(245, 158, 11, 0.04)', padding: '0.4rem 0.5rem' }}>
                          <div style={{ position: 'relative' }}>
                            <span style={{ position: 'absolute', left: 7, top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', fontWeight: 700, color: '#fbbf24' }}>₹</span>
                            {rateViewMode === 'CASE' ? (
                              <input
                                type="number"
                                step="1"
                                min="0"
                                value={row.casePriceC || ''}
                                onChange={e => handleCasePriceChange(row.itemCode, row.inCase, 'priceC', e.target.value)}
                                style={{
                                  width: '100%',
                                  paddingLeft: '1.25rem',
                                  paddingRight: '0.4rem',
                                  fontSize: '0.86rem',
                                  fontWeight: 800,
                                  textAlign: 'right',
                                  borderColor: 'rgba(245, 158, 11, 0.4)',
                                  color: '#fbbf24',
                                  background: 'var(--bg-primary)'
                                }}
                              />
                            ) : (
                              <input
                                type="number"
                                step="1"
                                min="0"
                                value={row.priceC || ''}
                                onChange={e => handlePriceChange(row.itemCode, 'priceC', e.target.value)}
                                style={{
                                  width: '100%',
                                  paddingLeft: '1.25rem',
                                  paddingRight: '0.4rem',
                                  fontSize: '0.86rem',
                                  fontWeight: 800,
                                  textAlign: 'right',
                                  borderColor: 'rgba(245, 158, 11, 0.4)',
                                  color: '#fbbf24',
                                  background: 'var(--bg-primary)'
                                }}
                              />
                            )}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textAlign: 'right', marginTop: 2 }}>
                            {rateViewMode === 'CASE' ? `₹${row.priceC.toFixed(2)}/btl` : `₹${row.casePriceC.toLocaleString('en-IN')}/cs (${row.inCase}b)`}
                          </div>
                        </td>

                        {/* Quick Actions */}
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                            <button
                              type="button"
                              onClick={() => handleDeriveBandC(row)}
                              title="Derive B (-8%) and C (-12%) from Price A"
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '0.2rem 0.35rem', fontSize: '0.68rem' }}
                            >
                              ⚡ Auto
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyMrpToPriceA(row)}
                              title="Copy MRP to Price A"
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '0.2rem 0.35rem', fontSize: '0.68rem' }}
                            >
                              MRP
                            </button>
                          </div>
                        </td>

                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Status & Docked Save Bar */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.75rem 1.25rem',
              borderTop: 'var(--border-subtle)',
              background: 'var(--bg-tertiary)',
              flexWrap: 'wrap',
              gap: '0.5rem'
            }}>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                {dbStatus} {lastSavedTime && `• Last saved at ${lastSavedTime}`}
              </div>

              {modifiedCodes.size > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--accent-warning)', fontWeight: 700 }}>
                    ⚠️ {modifiedCodes.size} item price(s) pending save
                  </span>
                  <button
                    type="button"
                    onClick={handleSavePriceLists}
                    disabled={saving}
                    className="btn btn-primary btn-sm"
                    style={{ fontWeight: 800, padding: '0.4rem 0.85rem' }}
                  >
                    <Save size={13} style={{ marginRight: 4 }} /> Save All Changes
                  </button>
                </div>
              )}
            </div>

          </div>
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 2: LINK PRICE LIST TO ACCOUNTS (DEBTOR CUSTOMERS)
      ───────────────────────────────────────────────────────────── */}
      {activeTab === 'LINK_ACCOUNTS' && (
        <>
          {/* Account KPIs */}
          <div className="page-grid" style={{ marginBottom: '-0.25rem' }}>
            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon purple"><Users size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Total Debtor Accounts</span>
                  <span className="stat-value">{enrichedAccounts.length}</span>
                  <span className="stat-meta">In BUSY Accounts Master</span>
                </div>
              </div>
            </div>
            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon blue"><Tag size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Price A (Retail Counter)</span>
                  <span className="stat-value">
                    {enrichedAccounts.filter(a => a.assignedTier === 'PRICE_A').length}
                  </span>
                  <span className="stat-meta positive">Walk-In &amp; Regular</span>
                </div>
              </div>
            </div>
            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon green"><DollarSign size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Price B (Wholesale / Bulk)</span>
                  <span className="stat-value">
                    {enrichedAccounts.filter(a => a.assignedTier === 'PRICE_B' || a.assignedTier === 'WHOLESALE').length}
                  </span>
                  <span className="stat-meta positive">Sub-Dealers &amp; Parties</span>
                </div>
              </div>
            </div>
            <div className="pg-3">
              <div className="stat-card">
                <div className="stat-icon amber"><Percent size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Price C (Bar / Permit Room)</span>
                  <span className="stat-value">
                    {enrichedAccounts.filter(a => a.assignedTier === 'PRICE_C').length}
                  </span>
                  <span className="stat-meta warning">Bars &amp; Restobars</span>
                </div>
              </div>
            </div>
          </div>

          {/* Bulk Assign Tool Card */}
          <div className="content-card" style={{ padding: '1rem 1.25rem', background: 'rgba(59, 130, 246, 0.05)', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem' }}>
              
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Sparkles size={18} style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Bulk Price Tier Assignment
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                    Assign an entire customer group (e.g., Sundry Debtors, Permit Rooms, Wholesalers) to Price A, B, or C in one click
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Assign Group:</span>
                <select
                  value={bulkGroup}
                  onChange={e => setBulkGroup(e.target.value)}
                  style={{ fontSize: '0.8rem', padding: '0.35rem 0.6rem', minWidth: 140 }}
                >
                  <option value="ALL">All Account Groups</option>
                  {accountGroups.map(g => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>

                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>To Price Tier:</span>
                <select
                  value={bulkTier}
                  onChange={e => setBulkTier(e.target.value)}
                  style={{ fontSize: '0.8rem', padding: '0.35rem 0.6rem', minWidth: 150 }}
                >
                  <option value="PRICE_A">Price A (Retail Counter)</option>
                  <option value="PRICE_B">Price B (Wholesale / Bulk)</option>
                  <option value="PRICE_C">Price C (Bar / Club / Permit Room)</option>
                  <option value="STANDARD">Standard Rate</option>
                  <option value="MRP">MRP Rate</option>
                </select>

                <button
                  type="button"
                  onClick={handleApplyBulkAccountAssign}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.78rem', fontWeight: 700 }}
                >
                  ⚡ Apply Bulk Link
                </button>
              </div>

            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="content-card" style={{ padding: '0.85rem 1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
              
              {/* Account Search */}
              <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search Customer Account Name, Mobile No, or City..."
                  value={accountSearch}
                  onChange={e => setAccountSearch(e.target.value)}
                  style={{ width: '100%', paddingLeft: '2.1rem', fontSize: '0.82rem' }}
                />
              </div>

              {/* Group Filter */}
              <select
                value={accountGroupFilter}
                onChange={e => setAccountGroupFilter(e.target.value)}
                style={{ fontSize: '0.8rem', padding: '0.4rem 0.65rem', minWidth: 140 }}
              >
                <option value="ALL">All Groups ({accountGroups.length})</option>
                {accountGroups.map(g => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>

              {/* Price Tier Filter */}
              <select
                value={accountTierFilter}
                onChange={e => setAccountTierFilter(e.target.value)}
                style={{ fontSize: '0.8rem', padding: '0.4rem 0.65rem', minWidth: 150 }}
              >
                <option value="ALL">All Price Tiers</option>
                <option value="PRICE_A">Price A (Retail Counter)</option>
                <option value="PRICE_B">Price B (Wholesale / Bulk)</option>
                <option value="PRICE_C">Price C (Bar / Permit Room)</option>
                <option value="STANDARD">Standard Rate</option>
                <option value="UNLINKED">Unlinked / Default</option>
              </select>

              {modifiedAccountCodes.size > 0 && (
                <button
                  type="button"
                  onClick={handleSaveAccountLinks}
                  disabled={saving}
                  className="btn btn-primary btn-sm"
                  style={{
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    background: 'var(--accent-success)',
                    borderColor: 'var(--accent-success)'
                  }}
                >
                  <Save size={13} style={{ marginRight: 4 }} /> Save {modifiedAccountCodes.size} Account Link(s)
                </button>
              )}

            </div>
          </div>

          {/* Accounts Table (Unified page-table) */}
          <div className="content-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 360px)' }}>
              <table className="page-table" style={{ margin: 0, width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ width: 45, textAlign: 'center' }}>#</th>
                    <th style={{ minWidth: 220 }}>Customer Account / Party Name</th>
                    <th style={{ width: 120 }}>Master Code</th>
                    <th style={{ minWidth: 150 }}>Account Group</th>
                    <th style={{ minWidth: 140 }}>Mobile &amp; Contact</th>
                    <th style={{ width: 120, textAlign: 'right' }}>Current Balance</th>
                    <th style={{ minWidth: 210 }}>Assigned Price List (Dropdown)</th>
                    <th style={{ width: 110, textAlign: 'center' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAccounts.length === 0 ? (
                    <tr>
                      <td colSpan="8" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
                        <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                          No Debtor Accounts found matching search criteria.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredAccounts.map((acc, idx) => (
                      <tr 
                        key={acc.masterCode || idx}
                        style={{
                          background: acc.isModified ? 'rgba(245, 158, 11, 0.08)' : 'transparent'
                        }}
                      >
                        <td style={{ textAlign: 'center', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                          {acc.isModified ? <span style={{ color: '#f59e0b', fontWeight: 900 }}>●</span> : (idx + 1)}
                        </td>

                        <td>
                          <div style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                            {acc.name}
                          </div>
                          {acc.address && (
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                              📍 {acc.address.slice(0, 38)}
                            </div>
                          )}
                        </td>

                        <td style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                          <code>{acc.masterCode || '—'}</code>
                        </td>

                        <td>
                          <span style={{ fontSize: '0.72rem', padding: '0.15rem 0.45rem', borderRadius: 4, background: 'var(--bg-tertiary)', color: 'var(--text-secondary)' }}>
                            {acc.parentGrp || 'Debtors'}
                          </span>
                        </td>

                        <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {acc.mobileNo ? `📞 ${acc.mobileNo}` : '—'}
                        </td>

                        <td style={{ textAlign: 'right', fontWeight: 700, fontSize: '0.82rem' }}>
                          ₹{(parseFloat(acc.openingBal || acc.closingBal) || 0).toLocaleString('en-IN')}
                        </td>

                        {/* ASSIGNED PRICE LIST SELECTOR */}
                        <td>
                          <select
                            value={acc.assignedTier}
                            onChange={e => handleAccountTierChange(acc.masterCode, e.target.value)}
                            style={{
                              width: '100%',
                              padding: '0.35rem 0.6rem',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              borderRadius: 'var(--radius-sm)',
                              background: acc.assignedTier === 'PRICE_A' ? 'rgba(59, 130, 246, 0.12)' :
                                          acc.assignedTier === 'PRICE_B' ? 'rgba(16, 185, 129, 0.12)' :
                                          acc.assignedTier === 'PRICE_C' ? 'rgba(245, 158, 11, 0.12)' : 'var(--bg-primary)',
                              color: acc.assignedTier === 'PRICE_A' ? '#60a5fa' :
                                     acc.assignedTier === 'PRICE_B' ? '#34d399' :
                                     acc.assignedTier === 'PRICE_C' ? '#fbbf24' : 'var(--text-primary)',
                              border: acc.isModified ? '1.5px solid #f59e0b' : 'var(--border-subtle)',
                              cursor: 'pointer'
                            }}
                          >
                            <option value="STANDARD">Standard Rate (Default)</option>
                            <option value="PRICE_A">Price A (Retail / Counter)</option>
                            <option value="PRICE_B">Price B (Wholesale / Bulk)</option>
                            <option value="PRICE_C">Price C (Bar / Club / Permit Room)</option>
                            <option value="WHOLESALE">Wholesale Rate</option>
                            <option value="RETAIL">Retail Rate</option>
                            <option value="MRP">MRP Rate</option>
                          </select>
                        </td>

                        {/* Status Tag */}
                        <td style={{ textAlign: 'center' }}>
                          {acc.isCustomLinked ? (
                            <span className="badge badge-green" style={{ fontSize: '0.66rem' }}>
                              ✓ Linked
                            </span>
                          ) : (
                            <span className="badge" style={{ fontSize: '0.66rem', background: 'var(--bg-tertiary)', color: 'var(--text-tertiary)' }}>
                              Default
                            </span>
                          )}
                        </td>

                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Save Bar for Accounts */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.75rem 1.25rem',
              borderTop: 'var(--border-subtle)',
              background: 'var(--bg-tertiary)',
              flexWrap: 'wrap',
              gap: '0.5rem'
            }}>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                💡 <strong>POS Integration:</strong> When any debtor account is selected in the POS Sale counter, the system automatically loads their assigned price list tier.
              </div>

              {modifiedAccountCodes.size > 0 && (
                <button
                  type="button"
                  onClick={handleSaveAccountLinks}
                  disabled={saving}
                  className="btn btn-primary btn-sm"
                  style={{ fontWeight: 800, padding: '0.4rem 0.95rem' }}
                >
                  <Save size={13} style={{ marginRight: 4 }} /> Save All {modifiedAccountCodes.size} Account Link(s)
                </button>
              )}
            </div>

          </div>
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────
          TAB 3: BULK RATE FORMULA & MARGIN RULES
      ───────────────────────────────────────────────────────────── */}
      {activeTab === 'FORMULA_RULES' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
          
          {/* Formula Config Card */}
          <div className="content-card" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1rem' }}>
              <div className="stat-icon blue">
                <Percent size={22} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                  Automated Margin &amp; Tier Formula
                </h3>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                  Calculate Price B and Price C based on percentage discount from Price A / MRP
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: 4 }}>
                  Target Category
                </label>
                <select
                  value={formulaTargetCat}
                  onChange={e => setFormulaTargetCat(e.target.value)}
                  style={{ width: '100%', fontSize: '0.82rem', padding: '0.4rem 0.6rem' }}
                >
                  <option value="ALL">All Liquor Categories</option>
                  {availableCategories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: 4 }}>
                  Target Brand (Optional)
                </label>
                <select
                  value={formulaTargetBrand}
                  onChange={e => setFormulaTargetBrand(e.target.value)}
                  style={{ width: '100%', fontSize: '0.82rem', padding: '0.4rem 0.6rem' }}
                >
                  <option value="ALL">All Brands</option>
                  {availableBrands.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: 4, color: '#34d399' }}>
                    Price B Discount (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="50"
                    value={discountBPercent}
                    onChange={e => setDiscountBPercent(e.target.value)}
                    style={{ width: '100%', fontSize: '0.86rem', fontWeight: 700, padding: '0.4rem 0.6rem' }}
                  />
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>e.g. 8% wholesale margin</span>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: 4, color: '#fbbf24' }}>
                    Price C Discount (%)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="50"
                    value={discountCPercent}
                    onChange={e => setDiscountCPercent(e.target.value)}
                    style={{ width: '100%', fontSize: '0.86rem', fontWeight: 700, padding: '0.4rem 0.6rem' }}
                  />
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>e.g. 12% bar/club margin</span>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: 4 }}>
                  Rounding Logic
                </label>
                <select
                  value={roundToNearest}
                  onChange={e => setRoundToNearest(e.target.value)}
                  style={{ width: '100%', fontSize: '0.82rem', padding: '0.4rem 0.6rem' }}
                >
                  <option value="1">Round to Nearest ₹1 (Exact Rupees)</option>
                  <option value="5">Round to Nearest ₹5 (Liquor Retail Standard)</option>
                  <option value="10">Round to Nearest ₹10 (Convenient Change)</option>
                </select>
              </div>

              <div style={{ marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleApplyBulkFormula}
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '0.65rem 1rem', fontSize: '0.86rem', fontWeight: 800 }}
                >
                  ⚡ Calculate &amp; Apply Rule to Matrix
                </button>
              </div>

            </div>
          </div>

          {/* Pricing Guidelines & Hierarchy Explanation */}
          <div className="content-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
              Liquor Multi-Tier Pricing Architecture
            </h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.78rem', lineHeight: 1.5 }}>
              <div style={{ padding: '0.65rem 0.85rem', background: 'rgba(59, 130, 246, 0.08)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
                <strong style={{ color: '#60a5fa' }}>Price A (Retail Counter Rate):</strong><br />
                Applicable for walk-in retail consumers. Matches MRP or licensed State Excise Maximum Retail Price. Loose bottle sales.
              </div>

              <div style={{ padding: '0.65rem 0.85rem', background: 'rgba(16, 185, 129, 0.08)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                <strong style={{ color: '#34d399' }}>Price B (Wholesale / Sub-Dealer Rate):</strong><br />
                Applicable for bulk parties, sub-dealers, and wholesale account purchases. Typically 6% - 10% lower than MRP.
              </div>

              <div style={{ padding: '0.65rem 0.85rem', background: 'rgba(245, 158, 11, 0.08)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(245, 158, 11, 0.2)' }}>
                <strong style={{ color: '#fbbf24' }}>Price C (Bar / Permit Room / Lounge Rate):</strong><br />
                Contracted price tier for licensed Permit Rooms, Star Hotels, and Restobars purchasing in carton lots. Typically 10% - 15% discount.
              </div>
            </div>

            <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: 'auto', paddingTop: '0.5rem', borderTop: 'var(--border-subtle)' }}>
              🔒 <strong>Compliance:</strong> In State Excise operations, wholesale and bar transfers require corresponding valid Transport Passes (TP). Rates entered here flow automatically to BUSY BDS Sales Vouchers and Excise registers.
            </div>
          </div>

        </div>
      )}

      {/* ── MODAL: 1-CLICK WHATSAPP RATE CARD ── */}
      {showWhatsAppModal && (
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
          zIndex: 10002,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: 620,
            overflow: 'hidden',
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: '90vh'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '1.2rem' }}>📱</span>
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Liquor Rate Card for WhatsApp Dispatch
                  </h4>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    Share daily prices directly with bulk buyers, permit rooms, bars &amp; retail patrons
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem', overflowY: 'auto' }}>
              
              {/* Tier Selection Chips */}
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  SELECT PRICE LIST TIER TO DISPATCH
                </label>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setWhatsAppTier('PRICE_A')}
                    style={{
                      padding: '0.4rem 0.8rem',
                      borderRadius: '6px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: whatsAppTier === 'PRICE_A' ? 'rgba(59, 130, 246, 0.18)' : 'var(--bg-primary)',
                      border: `1px solid ${whatsAppTier === 'PRICE_A' ? '#3b82f6' : 'var(--border-subtle)'}`,
                      color: whatsAppTier === 'PRICE_A' ? '#3b82f6' : 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    🔵 Price A (Retail Counter)
                  </button>
                  <button
                    type="button"
                    onClick={() => setWhatsAppTier('PRICE_B')}
                    style={{
                      padding: '0.4rem 0.8rem',
                      borderRadius: '6px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: whatsAppTier === 'PRICE_B' ? 'rgba(16, 185, 129, 0.18)' : 'var(--bg-primary)',
                      border: `1px solid ${whatsAppTier === 'PRICE_B' ? '#10b981' : 'var(--border-subtle)'}`,
                      color: whatsAppTier === 'PRICE_B' ? '#10b981' : 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    🟢 Price B (Wholesale / Bulk)
                  </button>
                  <button
                    type="button"
                    onClick={() => setWhatsAppTier('PRICE_C')}
                    style={{
                      padding: '0.4rem 0.8rem',
                      borderRadius: '6px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: whatsAppTier === 'PRICE_C' ? 'rgba(245, 158, 11, 0.18)' : 'var(--bg-primary)',
                      border: `1px solid ${whatsAppTier === 'PRICE_C' ? '#f59e0b' : 'var(--border-subtle)'}`,
                      color: whatsAppTier === 'PRICE_C' ? '#f59e0b' : 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    🟡 Price C (Bar / Club / Lounge)
                  </button>
                </div>
              </div>

              {/* Message Preview Box */}
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  MESSAGE PREVIEW ({filteredItemRows.length} Items included)
                </label>
                <textarea
                  readOnly
                  value={generateWhatsAppRateCard}
                  rows={14}
                  style={{
                    width: '100%',
                    padding: '0.75rem',
                    borderRadius: '0.5rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontFamily: 'monospace',
                    fontSize: '0.78rem',
                    lineHeight: 1.5,
                    resize: 'none'
                  }}
                />
              </div>

            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '0.85rem 1.25rem',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--bg-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem'
            }}>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                Tip: Works with both WhatsApp Web and Mobile app
              </span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleCopyWhatsAppText}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
                >
                  {copiedWhatsApp ? <Check size={14} color="#10b981" /> : <Tag size={14} />}
                  {copiedWhatsApp ? 'Copied!' : 'Copy Text'}
                </button>
                <button
                  type="button"
                  onClick={handleOpenWhatsApp}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 800, background: '#10b981', border: 'none', color: '#fff' }}
                >
                  🚀 Open WhatsApp
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

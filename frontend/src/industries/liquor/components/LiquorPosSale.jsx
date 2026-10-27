import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { 
  Zap, Search, RotateCcw, Printer, CheckCircle2, AlertCircle, 
  CreditCard, DollarSign, QrCode, ShoppingCart, User, Phone, 
  Calendar, Layers, Sparkles, Check, X, ArrowRight, ShieldCheck,
  FileText, SlidersHorizontal, Package, RefreshCw, ChevronDown,
  FileCode, Database, Tag, Edit2, Maximize2, Minimize2
} from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { 
  loadLiquorCategories, 
  loadLiquorBrands, 
  loadLiquorPackSizes, 
  fetchLiquorSettingsFromDb,
  DEFAULT_BOTTLE_PACK_SIZES 
} from '../liquorCategories';

// Quick synthesize audio feedback
function playPosAudio(type) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'add') {
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } else if (type === 'success') {
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    }
  } catch (_) {}
}

/**
 * Standard bottle sizes helper & parser (matches ItemConfigure & BottleSizesBreakup)
 */
function parseBusyLiquorItem(name, brandsList = [], parentGrp = '') {
  if (!name) return { brandName: '', category: 'Country Liquor', subcategory: '', bottleSize: '180 ML' };
  const upper = name.toUpperCase();
  const grpUpper = (parentGrp || '').toUpperCase();

  // 1. Detect Pack Size
  let bottleSize = '180 ML';
  if (upper.includes('1000') || upper.includes('1 LTR') || upper.includes('1LTR')) {
    bottleSize = '1000 ML';
  } else if (upper.includes('750') || upper.includes('QTS') || upper.includes('QUART')) {
    bottleSize = '750 ML';
  } else if (upper.includes('650')) {
    bottleSize = '650 ML';
  } else if (upper.includes('500')) {
    bottleSize = '500 ML';
  } else if (upper.includes('375') || upper.includes('PTS') || upper.includes('PINT')) {
    bottleSize = '375 ML';
  } else if (upper.includes('330')) {
    bottleSize = '330 ML';
  } else if (upper.includes('250')) {
    bottleSize = '250 ML';
  } else if (upper.includes('90') || upper.includes('HALF NIP') || upper.includes('MINI') || upper.includes('HALF')) {
    bottleSize = '90 ML';
  } else if (upper.includes('180') || upper.includes('NIP')) {
    bottleSize = '180 ML';
  }

  // 2. Detect Category
  let category = 'Country Liquor';
  if (grpUpper.includes('BEER') || upper.includes('BEER') || upper.includes('LAGER')) {
    category = 'Beer';
  } else if (grpUpper.includes('IMFL') || grpUpper.includes('FOREIGN') || upper.includes('WHISKY') || upper.includes('RUM') || upper.includes('VODKA') || upper.includes('GIN')) {
    category = 'IMFL (Foreign Liquor)';
  } else if (grpUpper.includes('WINE') || upper.includes('WINE')) {
    category = 'Wine';
  }

  // 3. Detect Packaging Material (PET vs GLASS vs CAN)
  let packaging = 'GLASS';
  if (upper.includes('PET') || upper.includes('PLASTIC') || upper.includes('(PET') || upper.includes('(PE') || upper.includes('POLY')) {
    packaging = 'PET';
  } else if (upper.includes('CAN') || upper.includes('TIN')) {
    packaging = 'CAN';
  } else if (upper.includes('GLASS') || upper.includes('GLS') || upper.includes('BTL') || upper.includes('BOTTLE')) {
    packaging = 'GLASS';
  }

  // 4. Match Brand Name
  let brandName = '';
  const matchedBrand = brandsList.find(b => upper.includes(b.name.toUpperCase()));
  if (matchedBrand) {
    brandName = matchedBrand.name;
  } else {
    // Strip common sizes & packaging keywords to derive clean brand name
    brandName = name
      .replace(/\b(1000|750|650|500|375|330|250|180|90)\s*(ML|M\.L\.|LTR)?\b/gi, '')
      .replace(/\b(QTS|QUART|PTS|PINT|NIP|CASE|BOTTLE|PET|GLASS|GLS|CAN|TIN)\b/gi, '')
      .replace(/[-_#()]/g, ' ')
      .trim();
    if (!brandName) brandName = name;
  }

  return { brandName: brandName.toUpperCase(), category, bottleSize, packaging };
}

export default function LiquorPosSaleComponent({ defaultFullScreen = false }) {
  const { selectedCompany, token } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.code || 'default';
  const itemConfigStorageKey = `busysync_liquor_item_config_${companyKey}`;

  // ─────────────────────────────────────────────────────────────
  // 1. STATE MANAGEMENT
  // ─────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [itemConfigs, setItemConfigs] = useState({});
  const [masterBrands, setMasterBrands] = useState([]);

  // Party / Customer State
  const [isWalkIn, setIsWalkIn] = useState(true);
  const [selectedParty, setSelectedParty] = useState(null);
  const [partySearch, setPartySearch] = useState('');
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const [customerMobile, setCustomerMobile] = useState('');
  const [paymentMode, setPaymentMode] = useState('CASH'); // CASH | UPI | CARD | BANK
  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Sale Type (BUSY MasterType = 13)
  const [saleTypes, setSaleTypes] = useState([
    { code: 1217, name: 'L/GST-TaxIncl.' },
    { code: 1216, name: 'L/GST-ItemWise' },
    { code: 1215, name: 'L/GST-MultiRate' },
    { code: 1207, name: 'L/GST-Exempt' },
    { code: 1213, name: 'L/GST-18%' },
    { code: 1229, name: 'I/GST-TaxIncl.' },
    { code: 1228, name: 'I/GST-ItemWise' }
  ]);
  const [selectedSaleType, setSelectedSaleType] = useState('L/GST-TaxIncl.');

  // Party Linked Price Tier & Custom Rate Overrides
  const [activePriceTier, setActivePriceTier] = useState('STANDARD'); // 'STANDARD' | 'WHOLESALE' | 'RETAIL' | 'MRP'
  const [customRates, setCustomRates] = useState({}); // { [itemCode]: customPrice }
  const [editingPriceItem, setEditingPriceItem] = useState(null); // { itemCode, fullName, bottleSize, rate, originalRate, mrp, wholesalePrice }
  const [newPriceInput, setNewPriceInput] = useState('');
  const [updatingPrice, setUpdatingPrice] = useState(false);

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [showAdditionalSizes, setShowAdditionalSizes] = useState(false); // Toggle to show 375 & 650 alongside 750, 180, 90
  const [hideZeroStock, setHideZeroStock] = useState(false);

  // MATRIX SALE QUANTITIES STATE
  // Format: { [itemCode]: pcsQuantity }
  const [saleQuantities, setSaleQuantities] = useState({});

  // BATCH ASSIGNMENT STATE (Auto-FIFO + Cashier override)
  // Format: { [itemCode]: { batchNo, mfgMonth, expiryDate, closingStock } }
  const [selectedBatches, setSelectedBatches] = useState({});
  const [editingBatchItem, setEditingBatchItem] = useState(null); // { itemCode, fullName, bottleSize, packaging, stock, rate, batches, currentBatch }
  const [customBatchNoInput, setCustomBatchNoInput] = useState('');
  const [customMfgMonthInput, setCustomMfgMonthInput] = useState('');

  // Checkout & Print States
  const [processing, setProcessing] = useState(false);
  const [tenderedCash, setTenderedCash] = useState('');
  const [lastVoucher, setLastVoucher] = useState(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showUpiModal, setShowUpiModal] = useState(false);
  const [recentSales, setRecentSales] = useState([]);

  // Full Screen / Kiosk Counter Mode State
  const [isFullscreen, setIsFullscreen] = useState(defaultFullScreen);
  const posContainerRef = useRef(null);

  const toggleFullScreen = useCallback(() => {
    if (!document.fullscreenElement) {
      if (posContainerRef.current?.requestFullscreen) {
        posContainerRef.current.requestFullscreen().catch(() => {});
      } else if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
      setIsFullscreen(true);
      toast.success('POS Full Screen Mode Active (Press Esc or F11 to Exit)');
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      setIsFullscreen(false);
      toast('Exited Full Screen Mode');
    }
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const isFull = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
      setIsFullscreen(isFull);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  // Server & Database Connectivity State
  const [serverStatus, setServerStatus] = useState({ online: false, reachable: false, port: 981, message: 'Checking Port 981...' });

  const checkServerStatus = useCallback(async (notify = false) => {
    try {
      const res = await fetch('/api/busy-web/status');
      const data = await res.json();
      if (data && data.success) {
        const isOnline = Boolean(
          data.online === true || 
          data.status === 'ONLINE' || 
          data.statusCode === 200 || 
          data.reachable === true
        );
        setServerStatus({
          online: isOnline,
          reachable: isOnline,
          port: data.port || 981,
          latencyMs: data.latencyMs,
          process: data.process?.processName || 'Busy21'
        });
        if (notify) {
          if (isOnline) toast.success(`Port 981 Server is LIVE (${data.latencyMs || 5}ms)`);
          else toast.error('Port 981 Server is OFFLINE');
        }
      } else {
        setServerStatus({ online: false, reachable: false, port: 981, message: 'Offline' });
        if (notify) toast.error('Port 981 Server is OFFLINE');
      }
    } catch (_) {
      setServerStatus({ online: false, reachable: false, port: 981, message: 'Offline' });
      if (notify) toast.error('Cannot connect to Port 981 Server');
    }
  }, []);

  // Periodic heartbeat every 15s to auto-detect Port 981 live state
  useEffect(() => {
    checkServerStatus(false);
    const interval = setInterval(() => {
      checkServerStatus(false);
    }, 15000);
    return () => clearInterval(interval);
  }, [checkServerStatus]);

  // Search input ref for autofocus & party dropdown ref
  const searchInputRef = useRef(null);
  const partyDropdownRef = useRef(null);

  // Close party dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (partyDropdownRef.current && !partyDropdownRef.current.contains(e.target)) {
        setShowPartyDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ─────────────────────────────────────────────────────────────
  // 2. DATA HYDRATION (ITEMS, CONFIGS, ACCOUNTS, SALE TYPES)
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    // 1. Load Brands & Configs
    const brs = loadLiquorBrands(companyKey);
    setMasterBrands(brs || []);

    try {
      const savedConfig = localStorage.getItem(itemConfigStorageKey);
      if (savedConfig) setItemConfigs(JSON.parse(savedConfig));
    } catch (_) {}

    fetchLiquorSettingsFromDb(companyKey).then((dbData) => {
      if (dbData?.brands) setMasterBrands(dbData.brands);
      if (dbData?.itemConfigs) setItemConfigs(dbData.itemConfigs);
    });

    // 2. Load Items, Accounts, Sale Types from Busy ERP & Check Server Connectivity
    fetchItems();
    fetchAccounts();
    fetchSaleTypes();
    checkServerStatus();
  }, [companyKey, selectedCompany?.id, selectedCompany?.companyCode]);

  const fetchSaleTypes = async () => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const res = await fetch(`/api/busy-web/sale-types?companyCode=${compCode || ''}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        }
      });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.saleTypes) && data.saleTypes.length > 0) {
        setSaleTypes(data.saleTypes);
        const taxIncl = data.saleTypes.find(st => st.name.includes('TaxIncl') || st.name.includes('Tax Inclusive'));
        if (taxIncl) setSelectedSaleType(taxIncl.name);
      }
    } catch (_) {}
  };

  const fetchItems = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const compId = selectedCompany?.id || '';
      const res = await fetch(`/api/busy-web/items?limit=1000&companyCode=${encodeURIComponent(compCode || '')}&companyId=${encodeURIComponent(compId)}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': compId,
          'X-Company-Code': compCode || ''
        }
      });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.items)) {
        setItems(data.items);
      } else {
        // Fallback to dashboards/items
        const fbRes = await fetch(`/api/dashboards/items?companyId=${encodeURIComponent(companyKey)}`);
        const fbData = await fbRes.json();
        if (Array.isArray(fbData)) setItems(fbData);
      }
    } catch (err) {
      console.warn('Failed to load items for Liquor POS:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAccounts = async () => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const res = await fetch(`/api/busy-web/accounts?limit=500&companyCode=${compCode || ''}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        }
      });
      const data = await res.json();
      if (data && data.success && Array.isArray(data.accounts) && data.accounts.length > 0) {
        setAccounts(data.accounts);
      } else {
        const fbRes = await fetch(`/api/dashboards/parties?companyId=${encodeURIComponent(companyKey)}`);
        const fbData = await fbRes.json();
        if (Array.isArray(fbData) && fbData.length > 0) {
          setAccounts(fbData.map(p => ({
            id: p.id,
            masterCode: p.masterCode || String(p.id),
            name: p.name,
            parentGrp: p.parentGrp || 'Debtors',
            address: p.address,
            mobileNo: p.mobileNo,
            openingBal: p.closingBal || p.openingBal
          })));
        }
      }
    } catch (_) {}
  };

  // ─────────────────────────────────────────────────────────────
  // 2.5 BATCH & MFG DATE HELPERS (Format: MMM-YYYY e.g. SEP-2026)
  // ─────────────────────────────────────────────────────────────
  const formatMfgMonth = (dateVal) => {
    if (!dateVal) {
      const now = new Date();
      const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
      return `${months[now.getMonth()]}-${now.getFullYear()}`;
    }
    const str = String(dateVal).trim();
    if (/^[A-Za-z]{3}-\d{4}$/.test(str)) {
      return str.toUpperCase();
    }
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return str;
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    return `${months[d.getMonth()]}-${d.getFullYear()}`;
  };

  const resolveItemBatch = useCallback((variant, userSelectedMap = {}) => {
    const code = String(variant.itemCode);
    if (userSelectedMap[code]) {
      return userSelectedMap[code];
    }
    const batches = variant.batches || [];
    const positive = batches.filter(b => (parseFloat(b.closingStock) || 0) > 0);

    if (positive.length > 0) {
      // FIFO sort: earliest mfgDate or expiryDate first
      const sorted = [...positive].sort((a, b) => {
        const timeA = a.mfgDate ? new Date(a.mfgDate).getTime() : (a.expiryDate ? new Date(a.expiryDate).getTime() : 0);
        const timeB = b.mfgDate ? new Date(b.mfgDate).getTime() : (b.expiryDate ? new Date(b.expiryDate).getTime() : 0);
        return timeA - timeB;
      });
      const chosen = sorted[0];
      return {
        batchNo: chosen.batchNumber || chosen.batchNo || '1',
        mfgMonth: chosen.mfgDate ? formatMfgMonth(chosen.mfgDate) : (chosen.expiryDate ? formatMfgMonth(chosen.expiryDate) : formatMfgMonth(new Date())),
        expiryDate: chosen.expiryDate || null,
        closingStock: parseFloat(chosen.closingStock) || 0
      };
    }

    if (batches.length > 0) {
      const chosen = batches[0];
      return {
        batchNo: chosen.batchNumber || chosen.batchNo || '1',
        mfgMonth: chosen.mfgDate ? formatMfgMonth(chosen.mfgDate) : (chosen.expiryDate ? formatMfgMonth(chosen.expiryDate) : formatMfgMonth(new Date())),
        expiryDate: chosen.expiryDate || null,
        closingStock: parseFloat(chosen.closingStock) || 0
      };
    }

    return {
      batchNo: '1',
      mfgMonth: formatMfgMonth(new Date()),
      expiryDate: null,
      closingStock: variant.stock || 0
    };
  }, []);

  // ─────────────────────────────────────────────────────────────
  // 3. MATRIX DATA GROUPING (BY BRAND & SIZES: 750, 180, 90)
  // ─────────────────────────────────────────────────────────────
  const brandMatrix = useMemo(() => {
    const brandMap = {};

    items.forEach(it => {
      const code = String(it.itemCode);
      const conf = itemConfigs[code] || itemConfigs[it.name] || {};

      let brandName = conf.brandName;
      let bottleSize = conf.bottleSize;
      let category = conf.category;
      let packaging = conf.packaging;

      // Auto-parse if not explicitly configured in ItemConfigure
      const parsed = parseBusyLiquorItem(it.name, masterBrands, it.parentGrp);
      if (!brandName) brandName = parsed.brandName;
      if (!bottleSize) bottleSize = parsed.bottleSize;
      if (!category) category = parsed.category;
      if (!packaging) packaging = parsed.packaging || 'GLASS';

      // Standardize size key: '750', '375', '180', '90', '650', '500', '330', '1000', '250'
      const sizeDigits = String(bottleSize).replace(/\D/g, '');
      const stdSizeKey = sizeDigits === '750' ? '750' : 
                         sizeDigits === '375' ? '375' : 
                         sizeDigits === '180' ? '180' : 
                         sizeDigits === '90' ? '90' : 
                         sizeDigits === '650' ? '650' :
                         sizeDigits === '500' ? '500' :
                         sizeDigits === '330' ? '330' :
                         sizeDigits === '1000' ? '1000' :
                         sizeDigits === '250' ? '250' : sizeDigits;

      const currentStock = parseFloat(
        it.closingStock !== undefined ? it.closingStock : 
        (it.currentStock !== undefined ? it.currentStock : 
        (it.stock !== undefined ? it.stock : (it.openingStock || 0)))
      );
      const saleRate = parseFloat(it.salePrice || it.mrp || (it.priceLists && it.priceLists.STANDARD) || 0);

      const brandKey = (brandName || it.name).toUpperCase().trim();

      if (!brandMap[brandKey]) {
        brandMap[brandKey] = {
          brandName: brandKey,
          category: category || 'Country Liquor',
          sizes: {}
        };
      }

      const inCasePcs = stdSizeKey === '750' ? 12 :
                        stdSizeKey === '375' ? 24 :
                        stdSizeKey === '180' ? 48 :
                        stdSizeKey === '90' ? 96 :
                        stdSizeKey === '650' ? 12 :
                        stdSizeKey === '500' ? 24 :
                        stdSizeKey === '330' ? 24 :
                        stdSizeKey === '1000' ? 9 :
                        stdSizeKey === '250' ? 24 : 12;

      // Resolve tier price
      let effectiveRate = saleRate;
      const priceA = parseFloat(it.priceA || it.priceLists?.PRICE_A || saleRate) || saleRate;
      const priceB = parseFloat(it.priceB || it.priceLists?.PRICE_B || it.wholesalePrice || it.priceLists?.WHOLESALE || (saleRate * 0.92)) || saleRate;
      const priceC = parseFloat(it.priceC || it.priceLists?.PRICE_C || (saleRate * 0.88)) || saleRate;

      if (activePriceTier === 'PRICE_A') {
        effectiveRate = priceA;
      } else if (activePriceTier === 'PRICE_B') {
        effectiveRate = priceB;
      } else if (activePriceTier === 'PRICE_C') {
        effectiveRate = priceC;
      } else if (activePriceTier === 'WHOLESALE') {
        effectiveRate = priceB;
      } else if (activePriceTier === 'MRP') {
        effectiveRate = parseFloat(it.mrp || saleRate);
      } else if (activePriceTier === 'RETAIL') {
        effectiveRate = priceA;
      } else if (it.priceLists && it.priceLists[activePriceTier]) {
        effectiveRate = parseFloat(it.priceLists[activePriceTier]) || saleRate;
      }

      // Check if user manually edited rate for this bill
      if (customRates[it.itemCode] !== undefined) {
        effectiveRate = parseFloat(customRates[it.itemCode]);
      }

      const variantObj = {
        itemCode: it.itemCode,
        fullName: it.name,
        bottleSize: `${stdSizeKey} ML`,
        packaging, // 'PET' | 'GLASS' | 'CAN'
        inCase: inCasePcs,
        stock: currentStock,
        rate: effectiveRate,
        originalRate: saleRate,
        mrp: parseFloat(it.mrp || saleRate),
        wholesalePrice: priceB,
        priceA,
        priceB,
        priceC,
        isCustomRate: customRates[it.itemCode] !== undefined,
        hsnCode: it.hsnCode || '',
        batches: it.batches || []
      };

      if (!brandMap[brandKey].sizes[stdSizeKey]) {
        brandMap[brandKey].sizes[stdSizeKey] = {
          ...variantObj,
          variants: [variantObj]
        };
      } else {
        const existing = brandMap[brandKey].sizes[stdSizeKey];
        if (!existing.variants) {
          existing.variants = [{ ...existing }];
        }
        if (!existing.variants.some(v => String(v.itemCode) === String(it.itemCode))) {
          existing.variants.push(variantObj);
          // Sort variants so PET comes first, then GLASS, then CAN
          existing.variants.sort((a, b) => {
            if (a.packaging === 'PET' && b.packaging !== 'PET') return -1;
            if (b.packaging === 'PET' && a.packaging !== 'PET') return 1;
            return a.fullName.localeCompare(b.fullName);
          });
        }
        existing.stock = existing.variants.reduce((sum, v) => sum + (v.stock || 0), 0);
      }
    });

    return Object.values(brandMap);
  }, [items, itemConfigs, masterBrands, activePriceTier, customRates]);

  // Filter matrix items
  const filteredMatrix = useMemo(() => {
    return brandMatrix.filter(b => {
      const matchSearch = !searchTerm.trim() || 
        b.brandName.toLowerCase().includes(searchTerm.toLowerCase());
      
      const bCat = (b.category || '').toLowerCase();
      const fCat = (categoryFilter || '').toLowerCase();

      const matchCat = categoryFilter === 'ALL' || 
        b.category === categoryFilter ||
        (fCat.includes('country') && bCat.includes('country')) ||
        (fCat.includes('beer') && bCat.includes('beer')) ||
        (fCat.includes('imfl') && (bCat.includes('imfl') || bCat.includes('foreign'))) ||
        (fCat.includes('wine') && bCat.includes('wine'));

      if (!matchSearch || !matchCat) return false;

      if (hideZeroStock) {
        const hasStock = Object.values(b.sizes).some(s => s.stock > 0 || (s.variants && s.variants.some(v => v.stock > 0)));
        if (!hasStock) return false;
      }

      return true;
    });
  }, [brandMatrix, searchTerm, categoryFilter, hideZeroStock]);

  // ─────────────────────────────────────────────────────────────
  // 3.5 DYNAMIC BOTTLE HEADERS ACCORDING TO CATEGORY
  // ─────────────────────────────────────────────────────────────
  const activeBottleColumns = useMemo(() => {
    if (categoryFilter === 'Beer') {
      const cols = [
        { key: '650', label: '650 ML (Bottle)', sub: 'Beer Bottle', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.08)' },
        { key: '500', label: '500 ML (Can)', sub: 'Beer Can', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.08)' },
        { key: '330', label: '330 ML (Pint / Can)', sub: 'Beer Pint', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.08)' }
      ];
      if (showAdditionalSizes) {
        cols.push({ key: '1000', label: '1000 ML (Litre)', sub: 'Litre Bottle', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.08)' });
        cols.push({ key: '250', label: '250 ML (Can)', sub: 'Beer Can (Mini)', color: '#10b981', bg: 'rgba(16, 185, 129, 0.08)' });
      }
      return cols;
    }

    if (categoryFilter === 'Country Liquor' || categoryFilter === 'Country Liquor (C.L.)') {
      return [
        { key: '750', label: '750 ML (Quart)', sub: 'Quart (Khamba)', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.08)' },
        { key: '180', label: '180 ML (Nip)', sub: 'Nip (Pawwa)', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.08)' },
        { key: '90', label: '90 ML (Half Nip)', sub: 'Half Nip (Adha)', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.08)' }
      ];
    }

    if (categoryFilter === 'IMFL (Foreign Liquor)' || categoryFilter === 'IMFL') {
      return [
        { key: '750', label: '750 ML (Quart)', sub: 'Quart (Full)', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.08)' },
        { key: '375', label: '375 ML (Pint)', sub: 'Pint (Half)', color: '#10b981', bg: 'rgba(16, 185, 129, 0.08)' },
        { key: '180', label: '180 ML (Nip)', sub: 'Nip (Quarter)', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.08)' },
        { key: '90', label: '90 ML (Half Nip)', sub: 'Half Nip', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.08)' }
      ];
    }

    if (categoryFilter === 'Wine') {
      return [
        { key: '750', label: '750 ML (Bottle)', sub: 'Wine Bottle', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.08)' },
        { key: '375', label: '375 ML (Half Btl)', sub: 'Wine Half', color: '#10b981', bg: 'rgba(16, 185, 129, 0.08)' }
      ];
    }

    // Default ALL (Cross-category Matrix: Spirits & Beer)
    if (showAdditionalSizes) {
      return [
        { key: '750', label: '750 ML (Quart)', sub: 'Spirits / C.L.', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.08)' },
        { key: '375', label: '375 ML (Pint)', sub: 'IMFL / Wine', color: '#10b981', bg: 'rgba(16, 185, 129, 0.08)' },
        { key: '180', label: '180 ML (Nip)', sub: 'Spirits / C.L.', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.08)' },
        { key: '90', label: '90 ML (Half Nip)', sub: 'Spirits / C.L.', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.08)' },
        { key: '650', label: '650 ML (Beer)', sub: 'Beer Bottle', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.08)' },
        { key: '500', label: '500 ML (Beer Can)', sub: 'Beer Can', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.08)' },
        { key: '330', label: '330 ML (Beer Pint)', sub: 'Beer Pint', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.08)' }
      ];
    }

    return [
      { key: '750', label: '750 ML (Quart)', sub: 'Spirits / C.L.', color: '#6366f1', bg: 'rgba(99, 102, 241, 0.08)' },
      { key: '180', label: '180 ML (Nip)', sub: 'Spirits / C.L.', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.08)' },
      { key: '90', label: '90 ML (Half Nip)', sub: 'Spirits / C.L.', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.08)' },
      { key: '650', label: '650 ML (Beer)', sub: 'Beer Bottle', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.08)' },
      { key: '500', label: '500 ML (Can)', sub: 'Beer Can', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.08)' }
    ];
  }, [categoryFilter, showAdditionalSizes]);

  const activeMatrixBadge = useMemo(() => {
    if (categoryFilter === 'Beer') return '650 / 500 / 330 ML Beer Matrix';
    if (categoryFilter === 'Country Liquor' || categoryFilter === 'Country Liquor (C.L.)') return '750 / 180 / 90 ML Country Liquor Matrix';
    if (categoryFilter === 'IMFL (Foreign Liquor)' || categoryFilter === 'IMFL') return '750 / 375 / 180 / 90 ML IMFL Matrix';
    if (categoryFilter === 'Wine') return '750 / 375 ML Wine Matrix';
    return 'Multi-Category Bottle Matrix';
  }, [categoryFilter]);

  const toggleButtonText = useMemo(() => {
    if (categoryFilter === 'Beer') {
      return showAdditionalSizes ? 'Beer Sizes: 650 | 500 | 330 | 1000' : 'Beer Sizes: 650 | 500 | 330 (Standard)';
    }
    if (categoryFilter === 'Country Liquor' || categoryFilter === 'Country Liquor (C.L.)') {
      return 'Sizes: 750 | 180 | 90 (State Excise)';
    }
    if (categoryFilter === 'IMFL (Foreign Liquor)' || categoryFilter === 'IMFL') {
      return 'Sizes: 750 | 375 | 180 | 90 (IMFL All)';
    }
    if (categoryFilter === 'Wine') {
      return 'Sizes: 750 | 375 (Wine)';
    }
    return showAdditionalSizes ? 'All Sizes: 750 | 375 | 180 | 90 | 650 | 500 | 330' : 'Primary Sizes: 750 | 180 | 90 | 650 | 500';
  }, [categoryFilter, showAdditionalSizes]);

  // ─────────────────────────────────────────────────────────────
  // 4. SALE QUANTITIES & LIVE BILL CALCULATION (ALWAYS IN PCS)
  // ─────────────────────────────────────────────────────────────
  const handleQtyChange = (itemCode, qtyVal) => {
    const val = parseInt(qtyVal, 10);
    setSaleQuantities(prev => {
      const next = { ...prev };
      if (!isNaN(val) && val > 0) {
        next[itemCode] = val;
        playPosAudio('add');
      } else {
        delete next[itemCode];
      }
      return next;
    });
  };

  const handleClearAllQuantities = () => {
    setSaleQuantities({});
    setSelectedBatches({});
    setTenderedCash('');
    toast('All quantities cleared');
  };

  // Compile active cart from saleQuantities
  const cartLines = useMemo(() => {
    const lines = [];
    Object.keys(saleQuantities).forEach(code => {
      const qty = saleQuantities[code];
      if (qty <= 0) return;

      // Find item details in brandMatrix (searching across all variants)
      for (const b of brandMatrix) {
        for (const sizeKey of Object.keys(b.sizes)) {
          const sObj = b.sizes[sizeKey];
          const allV = sObj.variants || [sObj];
          const matchedVariant = allV.find(v => String(v.itemCode) === String(code));
          if (matchedVariant) {
            const activeBatch = resolveItemBatch(matchedVariant, selectedBatches);
            lines.push({
              itemCode: matchedVariant.itemCode,
              brandName: b.brandName,
              fullName: matchedVariant.fullName,
              size: matchedVariant.bottleSize,
              packaging: matchedVariant.packaging,
              inCase: matchedVariant.inCase || 12,
              qty,
              rate: matchedVariant.rate,
              amount: qty * matchedVariant.rate,
              hsnCode: matchedVariant.hsnCode,
              stock: matchedVariant.stock,
              batchNo: activeBatch.batchNo,
              batchNumber: activeBatch.batchNo,
              mfgMonth: activeBatch.mfgMonth,
              expiryDate: activeBatch.expiryDate,
              availableBatches: matchedVariant.batches || []
            });
            break;
          }
        }
      }
    });
    return lines;
  }, [saleQuantities, brandMatrix, selectedBatches, resolveItemBatch]);

  const totalBottles = useMemo(() => cartLines.reduce((acc, l) => acc + l.qty, 0), [cartLines]);
  const totalBillAmount = useMemo(() => cartLines.reduce((acc, l) => acc + l.amount, 0), [cartLines]);

  // Breakdown of bottles sold grouped by ML size (e.g. [['750 ML', 2], ['180 ML', 6], ...])
  const bottlesByMl = useMemo(() => {
    const map = {};
    cartLines.forEach(l => {
      const mlKey = l.size || 'Other';
      map[mlKey] = (map[mlKey] || 0) + l.qty;
    });

    const priority = ['750 ML', '375 ML', '180 ML', '90 ML', '650 ML', '500 ML', '330 ML', '1000 ML', '250 ML'];
    return Object.entries(map).sort((a, b) => {
      const idxA = priority.indexOf(a[0]);
      const idxB = priority.indexOf(b[0]);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a[0].localeCompare(b[0]);
    });
  }, [cartLines]);

  const totalBottlesInStock = useMemo(() => {
    return items.reduce((acc, it) => {
      const s = parseFloat(
        it.closingStock !== undefined ? it.closingStock : 
        (it.currentStock !== undefined ? it.currentStock : 
        (it.stock !== undefined ? it.stock : (it.openingStock || 0)))
      );
      return acc + (isNaN(s) ? 0 : s);
    }, 0);
  }, [items]);

  const totalMatrixSkus = useMemo(() => {
    let count = 0;
    brandMatrix.forEach(b => {
      count += Object.keys(b.sizes).length;
    });
    return count;
  }, [brandMatrix]);

  const changeDue = useMemo(() => {
    const tend = parseFloat(tenderedCash);
    if (isNaN(tend) || tend < totalBillAmount) return 0;
    return tend - totalBillAmount;
  }, [tenderedCash, totalBillAmount]);



  // ─────────────────────────────────────────────────────────────
  // 5. SUBMIT / SAVE TO BUSY ERP (DONE)
  // ─────────────────────────────────────────────────────────────
  const handleSaveDone = async () => {
    if (cartLines.length === 0) {
      toast.error('No bottles entered! Enter sale pcs to record bill.');
      return;
    }

    const partyName = isWalkIn ? 'CASH' : (selectedParty?.name || partySearch.trim() || 'CASH');
    const mobile = isWalkIn ? customerMobile.trim() : (customerMobile.trim() || selectedParty?.mobileNo || '');

    setProcessing(true);
    const toastId = toast.loading(`Posting Liquor POS Sale [${selectedSaleType}] to BUSY ERP...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const matchedSt = saleTypes.find(st => st.name === selectedSaleType);

      const payload = {
        partyCode: (!isWalkIn && selectedParty?.masterCode) ? selectedParty.masterCode : '',
        partyName: partyName.toUpperCase(),
        mobileNo: mobile,
        address: (!isWalkIn && selectedParty?.address) ? selectedParty.address : 'Retail Counter',
        date: billDate,
        saleTypeCode: matchedSt?.code || 1217,
        saleTypeName: selectedSaleType || 'L/GST-TaxIncl.',
        items: cartLines.map(l => ({
          itemCode: l.itemCode,
          name: l.fullName,
          qty: parseFloat(l.qty) || 1,
          price: parseFloat(l.rate) || 0,
          amount: parseFloat(l.amount) || 0,
          unit: 'PCS', // ALWAYS IN PCS
          hsnCode: l.hsnCode || '2208',
          batchNo: l.batchNo || '',
          batchNumber: l.batchNumber || l.batchNo || '',
          mfgMonth: l.mfgMonth || '',
          expiryDate: l.expiryDate || null
        })),
        totalAmt: totalBillAmount,
        discountAmt: 0,
        narration: `Liquor POS [${totalBottles} PCS] [${paymentMode}] [${selectedSaleType}]`,
        sendWhatsApp: Boolean(mobile),
        companyId: selectedCompany?.id,
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/sales-bill', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data && data.success) {
        playPosAudio('success');
        toast.success(`POS Sale #${data.vchNo} permanently saved in BUSY BDS Database!`, { id: toastId });

        const receiptInfo = {
          vchNo: data.vchNo,
          date: billDate,
          partyName,
          totalBottles,
          totalAmt: totalBillAmount,
          paymentMode,
          items: cartLines,
          busyServerStatus: data.bdsWritten ? 'BUSY_BDS_WRITTEN' : (data.busyServerStatus || 'XML_QUEUED'),
          xmlExported: data.xmlExported
        };

        setLastVoucher(receiptInfo);
        setShowReceiptModal(true);

        // Add to recent sales history
        setRecentSales(prev => [{
          vchNo: data.vchNo,
          time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          partyName,
          totalBottles,
          amount: totalBillAmount,
          paymentMode,
          status: data.bdsWritten ? 'BUSY BDS SAVED' : 'BUSY DB QUEUED'
        }, ...prev.slice(0, 4)]);

        // Reset Sale Matrix
        setSaleQuantities({});
        setSelectedBatches({});
        setTenderedCash('');
        if (searchInputRef.current) searchInputRef.current.focus();

        // Refresh stock from BUSY
        fetchItems();
      } else {
        toast.error(data?.error || 'Failed to post sale to BUSY', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setProcessing(false);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // 5.5 PRICE OVERRIDE & BDS MASTER UPDATE HANDLERS
  // ─────────────────────────────────────────────────────────────
  const handleApplyCustomRate = () => {
    if (!editingPriceItem) return;
    const val = parseFloat(newPriceInput);
    if (isNaN(val) || val < 0) {
      toast.error('Please enter a valid price');
      return;
    }
    setCustomRates(prev => ({
      ...prev,
      [editingPriceItem.itemCode]: val
    }));
    toast.success(`Price set to ₹${val} for current bill`);
    setEditingPriceItem(null);
  };

  const handleResetCustomRate = (itemCode) => {
    setCustomRates(prev => {
      const next = { ...prev };
      delete next[itemCode];
      return next;
    });
    toast.success('Restored default master rate');
    setEditingPriceItem(null);
  };

  const handleSavePriceToBusy = async () => {
    if (!editingPriceItem) return;
    const val = parseFloat(newPriceInput);
    if (isNaN(val) || val <= 0) {
      toast.error('Please enter a valid price');
      return;
    }

    setUpdatingPrice(true);
    const toastId = toast.loading(`Updating rate for ${editingPriceItem.fullName} in BUSY database...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const res = await fetch('/api/busy-web/item/update-price', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode
        },
        body: JSON.stringify({
          itemCode: editingPriceItem.itemCode,
          salePrice: val,
          companyId: selectedCompany?.id,
          companyCode: compCode
        })
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(`BUSY Master updated! New rate: ₹${val}`, { id: toastId });

        // Update local items state so other lookups reflect it
        setItems(prev => prev.map(it => {
          if (String(it.itemCode) === String(editingPriceItem.itemCode)) {
            return { ...it, salePrice: val };
          }
          return it;
        }));

        // Also apply to current bill override
        setCustomRates(prev => ({
          ...prev,
          [editingPriceItem.itemCode]: val
        }));

        setEditingPriceItem(null);
      } else {
        toast.error(data?.error || 'Failed to update price in BUSY', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setUpdatingPrice(false);
    }
  };

  // Keyboard shortcut listener (F10 = Save, F11 = Full Screen, Esc = Clear/Exit)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'F10' || (e.ctrlKey && e.key === 'Enter')) {
        e.preventDefault();
        handleSaveDone();
      } else if (e.key === 'F11') {
        e.preventDefault();
        toggleFullScreen();
      } else if (e.key === 'Escape') {
        if (editingPriceItem) setEditingPriceItem(null);
        else if (showReceiptModal) setShowReceiptModal(false);
        else if (showUpiModal) setShowUpiModal(false);
        else if (isFullscreen) toggleFullScreen();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cartLines, totalBillAmount, isWalkIn, selectedParty, paymentMode, editingPriceItem, showReceiptModal, showUpiModal, isFullscreen, toggleFullScreen]);

  return (
    <div
      ref={posContainerRef}
      style={isFullscreen ? {
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'var(--bg-primary, #0f172a)',
        padding: '0.6rem 0.85rem',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.45rem',
        minHeight: '100vh',
        width: '100vw',
        boxSizing: 'border-box'
      } : {
        display: 'flex',
        flexDirection: 'column',
        gap: '0.45rem'
      }}
    >
      
      {/* ── 1. ULTRA-COMPACT COMMAND HEADER (STATUS + LIVE KPIS + ACTIONS) ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.5rem',
        padding: '0.45rem 0.85rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-md)'
      }}>
        {/* Left: Brand Identity & Database Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <div style={{
            width: 28,
            height: 28,
            borderRadius: 'var(--radius-sm)',
            background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 2px 8px rgba(59, 130, 246, 0.35)',
            flexShrink: 0
          }}>
            <Zap size={15} />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.01em' }}>
              Liquor POS Counter
            </span>
            <span className="badge badge-primary" style={{ fontSize: '0.65rem', padding: '0.12rem 0.42rem', fontWeight: 700 }}>
              {activeMatrixBadge}
            </span>
          </div>

          {/* 1. Live Port 981 Server Status Badge (BEFORE Company Name - Turns Green when Live) */}
          <div
            onClick={() => checkServerStatus(true)}
            title={`BUSY Server on Port 981: ${serverStatus.online ? 'LIVE (HTTP 200)' : 'OFFLINE'} — Click to re-check`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.22rem 0.65rem',
              borderRadius: 'var(--radius-sm)',
              background: serverStatus.online ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
              border: `1.5px solid ${serverStatus.online ? '#10b981' : '#ef4444'}`,
              fontSize: '0.74rem',
              fontWeight: 800,
              cursor: 'pointer',
              color: serverStatus.online ? '#10b981' : '#ef4444',
              boxShadow: serverStatus.online ? '0 0 10px rgba(16, 185, 129, 0.35)' : 'none',
              transition: 'all 0.2s ease',
              userSelect: 'none'
            }}
          >
            <span style={{
              display: 'inline-block',
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: serverStatus.online ? '#10b981' : '#ef4444',
              boxShadow: serverStatus.online ? '0 0 6px #10b981, 0 0 12px #10b981' : '0 0 6px #ef4444'
            }} />
            <span style={{ letterSpacing: '0.02em' }}>
              {serverStatus.online ? 'PORT 981 LIVE' : 'PORT 981 OFFLINE'}
            </span>
            <RefreshCw size={10} style={{ opacity: 0.75 }} />
          </div>

          {/* 2. Target Company & Database Pill (AFTER Live 981 Status) */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            background: 'var(--bg-primary)',
            padding: '0.22rem 0.55rem',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-subtle)',
            fontSize: '0.74rem'
          }}>
            <Database size={11} style={{ color: 'var(--accent-primary)' }} />
            <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
              {selectedCompany?.name || 'Liquor Store'}
            </span>
            <span style={{ color: 'var(--text-tertiary)', fontSize: '0.7rem', fontWeight: 600 }}>
              ({selectedCompany?.code || selectedCompany?.companyCode || 'COMP0002'})
            </span>
          </div>
        </div>

        {/* Center: Inline High-Visibility Live Stats (Replaces 4 Bulky Cards) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          {/* Total Counter Stock */}
          <div 
            onClick={() => {
              fetchItems();
              toast.success('Refreshing live stock from BUSY ERP...');
            }}
            title="Click to refresh live stock balance from BUSY ERP"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.2rem 0.55rem',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.74rem',
              cursor: 'pointer'
            }}
          >
            <Package size={12} style={{ color: 'var(--accent-primary)' }} />
            <span style={{ color: 'var(--text-secondary)' }}>Live Stock:</span>
            <span style={{ fontWeight: 800, color: totalBottlesInStock < 0 ? 'var(--accent-danger)' : '#10b981' }}>
              {totalBottlesInStock.toLocaleString('en-IN')}
            </span>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>Btls ({filteredMatrix.length} Brands)</span>
            <RefreshCw size={10} style={{ opacity: 0.6, marginLeft: 2 }} />
          </div>

          {/* Cart Quantity PCS */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.2rem 0.55rem',
            borderRadius: 'var(--radius-sm)',
            background: totalBottles > 0 ? 'rgba(245, 158, 11, 0.12)' : 'var(--bg-primary)',
            border: totalBottles > 0 ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid var(--border-subtle)',
            fontSize: '0.74rem'
          }}>
            <ShoppingCart size={12} style={{ color: totalBottles > 0 ? '#f59e0b' : 'var(--text-tertiary)' }} />
            <span style={{ color: 'var(--text-secondary)' }}>Cart:</span>
            <span style={{ fontWeight: 800, color: totalBottles > 0 ? '#f59e0b' : 'var(--text-primary)' }}>
              {totalBottles} PCS
            </span>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>({cartLines.length} SKUs)</span>
          </div>

          {/* Live Bill Total */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.2rem 0.75rem',
            borderRadius: 'var(--radius-sm)',
            background: totalBillAmount > 0 ? 'rgba(16, 185, 129, 0.16)' : 'var(--bg-primary)',
            border: totalBillAmount > 0 ? '1.5px solid rgba(16, 185, 129, 0.45)' : '1px solid var(--border-subtle)',
            fontSize: '0.86rem'
          }}>
            <CreditCard size={13} style={{ color: totalBillAmount > 0 ? '#10b981' : 'var(--text-tertiary)' }} />
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Total:</span>
            <span style={{ fontWeight: 900, color: totalBillAmount > 0 ? '#10b981' : 'var(--text-primary)', letterSpacing: '0.01em' }}>
              ₹{totalBillAmount.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        {/* Right: Quick Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <button
            type="button"
            onClick={toggleFullScreen}
            className={`btn btn-sm ${isFullscreen ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
            title={isFullscreen ? 'Exit Full Screen Mode (Esc / F11)' : 'Enter Full Screen Counter Mode (F11)'}
          >
            {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
            <kbd style={{ fontSize: '0.6rem', padding: '0.05rem 0.25rem', background: 'rgba(0,0,0,0.2)', borderRadius: 3, marginLeft: 2 }}>F11</kbd>
          </button>



          <button
            type="button"
            onClick={() => checkServerStatus(true)}
            title="Check Port 981 Connection"
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.72rem', padding: '0.25rem 0.45rem' }}
          >
            <RefreshCw size={11} />
          </button>
        </div>
      </div>

      {/* ── 2. STREAMLINED FAST-CASHIER RIBBON ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.45rem',
        padding: '0.4rem 0.75rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-md)',
        position: 'relative',
        zIndex: 50
      }}>
        {/* Left: Customer & Payment Mode */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            
            {/* Walk-in vs Account Toggle */}
            <div style={{
              display: 'inline-flex',
              background: 'var(--bg-secondary)',
              padding: '0.2rem',
              borderRadius: 'var(--radius-md)',
              border: 'var(--border-subtle)'
            }}>
              <button
                type="button"
                onClick={() => { setIsWalkIn(true); setSelectedParty(null); setShowPartyDropdown(false); }}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.78rem',
                  fontWeight: isWalkIn ? 700 : 500,
                  background: isWalkIn ? 'var(--accent-primary)' : 'transparent',
                  color: isWalkIn ? '#ffffff' : 'var(--text-secondary)',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                💵 Walk-in Cash
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsWalkIn(false);
                  setShowPartyDropdown(true);
                }}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.78rem',
                  fontWeight: !isWalkIn ? 700 : 500,
                  background: !isWalkIn ? 'var(--accent-primary)' : 'transparent',
                  color: !isWalkIn ? '#ffffff' : 'var(--text-secondary)',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                <User size={12} style={{ display: 'inline', marginRight: 3 }} /> Party Account
              </button>
            </div>

            {/* If Party Account, show party selector with unclipped floating dropdown */}
            {!isWalkIn && (
              <div ref={partyDropdownRef} style={{ position: 'relative', width: 280 }}>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <User size={13} style={{ position: 'absolute', left: 9, color: selectedParty ? 'var(--accent-primary)' : 'var(--text-tertiary)', pointerEvents: 'none' }} />
                  <input
                    type="text"
                    placeholder="Search Party Master..."
                    value={partySearch}
                    onChange={e => {
                      setPartySearch(e.target.value);
                      setShowPartyDropdown(true);
                      if (selectedParty && e.target.value !== selectedParty.name) {
                        setSelectedParty(null);
                      }
                    }}
                    onFocus={() => setShowPartyDropdown(true)}
                    onClick={() => setShowPartyDropdown(true)}
                    style={{
                      width: '100%',
                      fontSize: '0.82rem',
                      fontWeight: selectedParty ? 700 : 500,
                      padding: '0.45rem 1.8rem 0.45rem 1.85rem',
                      borderColor: selectedParty ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      background: selectedParty ? 'rgba(59, 130, 246, 0.08)' : 'var(--bg-primary)',
                      color: selectedParty ? 'var(--accent-primary)' : 'var(--text-primary)',
                      borderRadius: 'var(--radius-md)'
                    }}
                  />
                  {(partySearch || selectedParty) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedParty(null);
                        setPartySearch('');
                        setCustomerMobile('');
                        setShowPartyDropdown(false);
                      }}
                      style={{
                        position: 'absolute',
                        right: 8,
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        padding: 2,
                        display: 'flex',
                        alignItems: 'center'
                      }}
                      title="Clear Selected Party"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Floating Party Dropdown List */}
                {showPartyDropdown && (
                  <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 5px)',
                    left: 0,
                    width: '350px',
                    maxHeight: '280px',
                    overflowY: 'auto',
                    background: 'var(--bg-secondary)',
                    border: '1.5px solid var(--accent-primary)',
                    borderRadius: 'var(--radius-lg)',
                    boxShadow: '0 16px 48px rgba(0, 0, 0, 0.65)',
                    zIndex: 9999,
                    backdropFilter: 'blur(16px)'
                  }}>
                    {/* Header */}
                    <div style={{
                      padding: '0.45rem 0.75rem',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      color: 'var(--text-tertiary)',
                      borderBottom: '1px solid var(--border-subtle)',
                      background: 'rgba(255, 255, 255, 0.02)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}>
                      <span>BUSY Party Masters</span>
                      <span className="badge badge-primary" style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem' }}>
                        {accounts.length} Available
                      </span>
                    </div>

                    {/* Party Items */}
                    {accounts.length === 0 ? (
                      <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                        <RefreshCw size={14} className="spin" style={{ marginBottom: 4 }} />
                        <div>Loading Party Masters from BUSY...</div>
                      </div>
                    ) : (
                      (() => {
                        const filtered = accounts.filter(a => {
                          const s = (partySearch || '').toLowerCase().trim();
                          if (!s) return true;
                          return (a.name || '').toLowerCase().includes(s) || 
                                 (a.mobileNo || '').includes(s) ||
                                 (a.address || '').toLowerCase().includes(s);
                        });

                        if (filtered.length === 0) {
                          return (
                            <div style={{ padding: '0.85rem', textAlign: 'center' }}>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: '0.5rem' }}>
                                No Party Master found matching "{partySearch}"
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedParty({ name: partySearch.trim().toUpperCase(), masterCode: '' });
                                  setShowPartyDropdown(false);
                                }}
                                className="btn btn-secondary btn-sm"
                                style={{ fontSize: '0.74rem', width: '100%' }}
                              >
                                Use "{partySearch}" as Custom Customer
                              </button>
                            </div>
                          );
                        }

                        return filtered.slice(0, 30).map(acc => {
                          const isCurrent = selectedParty?.masterCode && selectedParty.masterCode === acc.masterCode;
                          return (
                            <div
                              key={acc.masterCode || acc.id}
                              onClick={() => {
                                setSelectedParty(acc);
                                setPartySearch(acc.name);
                                setCustomerMobile(acc.mobileNo || '');
                                if (acc.priceList) {
                                  setActivePriceTier(acc.priceList.toUpperCase());
                                  toast.success(`Price tier switched to ${acc.priceList} for ${acc.name}`);
                                }
                                setShowPartyDropdown(false);
                              }}
                              style={{
                                padding: '0.5rem 0.75rem',
                                fontSize: '0.8rem',
                                cursor: 'pointer',
                                borderBottom: '1px solid var(--border-subtle)',
                                background: isCurrent ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                                transition: 'background 0.12s ease'
                              }}
                              onMouseEnter={e => e.currentTarget.style.background = 'var(--glass-bg-hover)'}
                              onMouseLeave={e => e.currentTarget.style.background = isCurrent ? 'rgba(59, 130, 246, 0.15)' : 'transparent'}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                                <span style={{ fontWeight: 700, color: isCurrent ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                                  {acc.name}
                                </span>
                                {acc.parentGrp && (
                                  <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem', borderRadius: 4, background: 'var(--bg-tertiary)', color: 'var(--text-tertiary)' }}>
                                    {acc.parentGrp}
                                  </span>
                                )}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 3, fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                                <span>{acc.mobileNo ? `📞 ${acc.mobileNo}` : (acc.address ? `📍 ${acc.address.slice(0, 28)}` : 'Code: ' + (acc.masterCode || acc.id))}</span>
                                {acc.priceList && (
                                  <span style={{ color: 'var(--accent-success)', fontWeight: 600 }}>
                                    {acc.priceList} Rate
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Mobile No */}
            <div style={{ position: 'relative', width: 140 }}>
              <input
                type="tel"
                placeholder="Mobile (Optional)..."
                value={customerMobile}
                onChange={e => setCustomerMobile(e.target.value)}
                style={{ width: '100%', fontSize: '0.8rem', padding: '0.38rem 0.65rem' }}
              />
            </div>

            {/* Payment Mode Buttons */}
            <div style={{ display: 'flex', gap: '0.3rem' }}>
              {[
                { id: 'CASH', label: '💵 Cash' },
                { id: 'UPI', label: '📱 UPI' },
                { id: 'CARD', label: '💳 Card' }
              ].map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMode(m.id)}
                  className={`btn btn-sm ${paymentMode === m.id ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: '0.76rem', padding: '0.35rem 0.6rem', fontWeight: 600 }}
                >
                  {m.label}
                </button>
              ))}
            </div>
        </div>

        {/* Right: Sale Type + Unit Mode + Price Tier + Date */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          
          {/* ── SALE TYPE SELECTOR (BUSY MasterType = 13) ── */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.3rem',
            background: 'rgba(245, 158, 11, 0.08)',
            padding: '0.15rem 0.45rem',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid rgba(245, 158, 11, 0.4)'
          }}>
            <Tag size={11} style={{ color: '#f59e0b' }} />
            <select
              value={selectedSaleType}
              onChange={e => setSelectedSaleType(e.target.value)}
              style={{
                fontSize: '0.74rem',
                fontWeight: 700,
                padding: '0.18rem 0.35rem',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-secondary)',
                color: '#f59e0b',
                border: '1px solid #f59e0b',
                cursor: 'pointer'
              }}
              title="Select BUSY Sales Type"
            >
              {saleTypes.map(st => (
                <option key={st.code || st.name} value={st.name} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>


          {/* Price Tier Selector */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg-primary)',
            padding: '0.15rem 0.4rem',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-subtle)',
            gap: '0.25rem'
          }}>
            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#ec4899' }}>
              Tier:
            </span>
            <select
              value={activePriceTier}
              onChange={e => setActivePriceTier(e.target.value)}
              style={{
                padding: '0.18rem 0.35rem',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.72rem',
                fontWeight: 700,
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="STANDARD">Standard Rate</option>
              <option value="PRICE_A">Price A (Retail Counter)</option>
              <option value="PRICE_B">Price B (Wholesale / Bulk)</option>
              <option value="PRICE_C">Price C (Bar / Permit Room)</option>
              <option value="WHOLESALE">Wholesale Rate</option>
              <option value="RETAIL">Retail Rate</option>
              <option value="MRP">MRP Rate</option>
            </select>
            {Object.keys(customRates).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCustomRates({});
                  toast.success('Custom bill price overrides reset');
                }}
                title="Reset all custom price overrides"
                className="badge badge-warning"
                style={{ cursor: 'pointer', border: 'none', fontSize: '0.62rem', padding: '0.15rem 0.35rem' }}
              >
                {Object.keys(customRates).length} Custom ✕
              </button>
            )}
          </div>

          {/* Date */}
          <input
            type="date"
            value={billDate}
            onChange={e => setBillDate(e.target.value)}
            style={{ fontSize: '0.75rem', padding: '0.26rem 0.45rem', width: 115, borderRadius: 'var(--radius-sm)' }}
          />

        </div>
      </div>

      {/* ── 3. COMPACT SEARCH & CATEGORY FILTER STRIP ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.45rem',
        padding: '0.35rem 0.75rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-md)'
      }}>
        {/* Search Input */}
        <div style={{ position: 'relative', flex: 1, minWidth: 200, maxWidth: 360 }}>
          <Search size={13} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search Brand Name (VD BLUE, RC, KF)..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            style={{ width: '100%', paddingLeft: '1.75rem', fontSize: '0.78rem', paddingBlock: '0.28rem', borderRadius: 'var(--radius-sm)' }}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              style={{
                position: 'absolute',
                right: 6,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                color: 'var(--text-tertiary)',
                cursor: 'pointer',
                padding: 1
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
          {[
            { id: 'ALL', label: 'All' },
            { id: 'Country Liquor', label: 'Country Liquor (C.L.)' },
            { id: 'IMFL (Foreign Liquor)', label: 'IMFL' },
            { id: 'Beer', label: 'Beer' },
            { id: 'Wine', label: 'Wine' }
          ].map(cat => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`btn btn-sm ${categoryFilter === cat.id ? 'btn-primary' : 'btn-ghost'}`}
              style={{ fontSize: '0.72rem', padding: '0.22rem 0.55rem' }}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Column Display & In-Stock Toggles */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <button
            type="button"
            onClick={() => setShowAdditionalSizes(s => !s)}
            className="btn btn-secondary btn-sm"
            style={{
              fontSize: '0.72rem',
              padding: '0.25rem 0.55rem',
              background: showAdditionalSizes ? 'rgba(59, 130, 246, 0.15)' : undefined,
              borderColor: showAdditionalSizes ? 'var(--accent-primary)' : undefined,
              color: showAdditionalSizes ? 'var(--accent-primary)' : undefined
            }}
            title="Toggle additional packaging columns"
          >
            <SlidersHorizontal size={11} style={{ marginRight: 3 }} />
            {toggleButtonText}
          </button>

          <button
            type="button"
            onClick={() => setHideZeroStock(h => !h)}
            className={`btn btn-sm ${hideZeroStock ? 'btn-warning' : 'btn-ghost'}`}
            style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }}
          >
            {hideZeroStock ? 'In-Stock Only' : 'All SKUs'}
          </button>
        </div>
      </div>

      {/* ── 4. MAIN LIQUOR BOTTLE MATRIX (DYNAMIC HEADERS BY CATEGORY) ── */}
      <div className="content-card">
        <div className="content-card-body no-pad" style={{
          overflowX: 'auto',
          maxHeight: isFullscreen ? 'calc(100vh - 210px)' : 'calc(100vh - 265px)',
          minHeight: '420px'
        }}>
          <table className="page-table">
            <thead>
              <tr style={{ background: 'var(--bg-secondary)', borderBottom: '2px solid var(--border-subtle)' }}>
                <th style={{ minWidth: 240 }}>Item / Brand Master Name</th>
                <th style={{ width: 130 }}>Category</th>
                
                {/* ── Dynamic Bottle Headers According to Category ── */}
                {activeBottleColumns.map(col => (
                  <th key={col.key} style={{ width: 175, textAlign: 'center', background: col.bg, color: col.color }}>
                    <div style={{ fontWeight: 800 }}>{col.label}</div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 500, color: 'var(--text-tertiary)' }}>
                      {col.sub} • Stock • Rate • Sale Pcs
                    </div>
                  </th>
                ))}

                <th className="text-right" style={{ width: 100 }}>Total Pcs</th>
                <th className="text-right" style={{ width: 120 }}>Amount (₹)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={activeBottleColumns.length + 4} style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    <RefreshCw size={24} className="spin" style={{ marginBottom: '0.5rem' }} />
                    <div>Loading Liquor Item Masters from BUSY ERP...</div>
                  </td>
                </tr>
              ) : filteredMatrix.length === 0 ? (
                <tr>
                  <td colSpan={activeBottleColumns.length + 4} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    No brands found matching "{searchTerm}".
                  </td>
                </tr>
              ) : (
                filteredMatrix.map(brand => {
                  // Calculate row total across all sizes & variants entered for this brand
                  let rowPcs = 0;
                  let rowAmt = 0;

                  Object.values(brand.sizes).forEach(sObj => {
                    if (sObj) {
                      const allV = sObj.variants || [sObj];
                      allV.forEach(v => {
                        if (v && saleQuantities[v.itemCode]) {
                          const qty = saleQuantities[v.itemCode];
                          rowPcs += qty;
                          rowAmt += qty * v.rate;
                        }
                      });
                    }
                  });

                  const hasRowEntry = rowPcs > 0;

                  return (
                    <tr
                      key={brand.brandName}
                      style={{
                        background: hasRowEntry ? 'rgba(59, 130, 246, 0.08)' : 'transparent',
                        transition: 'background 0.12s ease'
                      }}
                    >
                      {/* Brand Name */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <span style={{ fontWeight: 700, color: hasRowEntry ? 'var(--accent-primary)' : 'var(--text-primary)', fontSize: '0.9rem' }}>
                            {brand.brandName}
                          </span>
                          {hasRowEntry && (
                            <span className="badge badge-success" style={{ padding: '0.1rem 0.35rem', fontSize: '0.65rem' }}>
                              {rowPcs} PCS
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Category */}
                      <td>
                        <span className="account-group-tag" style={{ fontSize: '0.7rem' }}>
                          {brand.category}
                        </span>
                      </td>

                      {/* ── Dynamic Category Bottle Size Cells ── */}
                      {activeBottleColumns.map(col => renderSizeCell(brand.sizes[col.key], col.key, col.color))}

                      {/* Row Total Pcs */}
                      <td className="text-right" style={{ fontWeight: 800, fontSize: '0.88rem', color: hasRowEntry ? 'var(--accent-primary)' : 'var(--text-tertiary)' }}>
                        {rowPcs > 0 ? `${rowPcs} Pcs` : '—'}
                      </td>

                      {/* Row Amount */}
                      <td className="text-right" style={{ fontWeight: 800, fontSize: '0.92rem', color: hasRowEntry ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                        {rowAmt > 0 ? `₹${rowAmt.toLocaleString('en-IN')}` : '—'}
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── 5. LIVE DOCKED BILL SUMMARY & CHECKOUT ACTIONS BAR ── */}
      <div className="content-card" style={{
        position: 'sticky',
        bottom: isFullscreen ? 6 : 10,
        zIndex: 25,
        boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.35)',
        border: '1.5px solid var(--accent-primary)',
        background: 'var(--bg-elevated)',
        padding: '0.55rem 1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem' }}>
          
          {/* Summary KPIs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
            <div>
              <span className="muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>
                Sale Type
              </span>
              <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Tag size={13} /> {selectedSaleType}
              </div>
            </div>

            <div style={{ height: 35, width: 1, background: 'var(--border-subtle)' }} />

            <div>
              <span className="muted" style={{ fontSize: '0.74rem', textTransform: 'uppercase', fontWeight: 700 }}>
                Total Bottles
              </span>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: totalBottles > 0 ? 'var(--accent-primary)' : 'var(--text-tertiary)' }}>
                {totalBottles} <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>PCS</span>
              </div>
            </div>

            <div style={{ height: 35, width: 1, background: 'var(--border-subtle)' }} />

            {/* Bottle Total as per ML Size */}
            <div>
              <span className="muted" style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>
                Bottles by Size (ML)
              </span>
              {bottlesByMl.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginTop: 2 }}>
                  — 0 selected —
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', marginTop: 2 }}>
                  {bottlesByMl.map(([mlSize, qty]) => {
                    const badgeColor = mlSize.includes('750') ? '#6366f1' :
                                       mlSize.includes('375') ? '#10b981' :
                                       mlSize.includes('180') ? '#06b6d4' :
                                       mlSize.includes('90')  ? '#f59e0b' :
                                       mlSize.includes('650') ? '#ec4899' :
                                       mlSize.includes('500') ? '#06b6d4' : '#8b5cf6';
                    return (
                      <span
                        key={mlSize}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          background: `${badgeColor}18`,
                          border: `1px solid ${badgeColor}55`,
                          color: badgeColor,
                          borderRadius: 4,
                          padding: '0.15rem 0.45rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          lineHeight: 1.2
                        }}
                      >
                        <span style={{ opacity: 0.9 }}>{mlSize.replace(' ML', 'ml')}:</span>
                        <strong style={{ fontSize: '0.86rem', color: badgeColor }}>{qty}</strong>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ height: 35, width: 1, background: 'var(--border-subtle)' }} />

            <div>
              <span className="muted" style={{ fontSize: '0.74rem', textTransform: 'uppercase', fontWeight: 700 }}>
                Grand Bill Total
              </span>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: totalBillAmount > 0 ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                ₹{totalBillAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
            </div>

            <div style={{ height: 35, width: 1, background: 'var(--border-subtle)' }} />

            {/* Quick Cash Tendered & Change Due */}
            {paymentMode === 'CASH' && totalBillAmount > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>
                    Cash Received (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="Tendered..."
                    value={tenderedCash}
                    onChange={e => setTenderedCash(e.target.value)}
                    style={{ width: 110, padding: '0.3rem 0.5rem', fontSize: '0.88rem', fontWeight: 700 }}
                  />
                </div>
                {changeDue > 0 && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, color: 'var(--accent-warning)' }}>
                      Change Return
                    </label>
                    <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--accent-warning)' }}>
                      ₹{changeDue.toLocaleString('en-IN')}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Dynamic UPI Trigger Button */}
            {paymentMode === 'UPI' && totalBillAmount > 0 && (
              <button
                type="button"
                onClick={() => setShowUpiModal(true)}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.8rem', padding: '0.45rem 0.75rem', color: 'var(--accent-info)', borderColor: 'var(--accent-info)' }}
              >
                <QrCode size={14} style={{ marginRight: 4 }} /> Show Dynamic UPI QR
              </button>
            )}
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>



            {totalBottles > 0 && (
              <button
                type="button"
                onClick={handleClearAllQuantities}
                disabled={processing}
                className="btn btn-secondary"
                style={{ fontSize: '0.82rem', padding: '0.65rem 1rem' }}
              >
                <RotateCcw size={13} style={{ marginRight: 4 }} /> Clear (Esc)
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveDone}
              disabled={processing || totalBottles === 0}
              className="btn btn-primary"
              style={{
                fontSize: '0.98rem',
                fontWeight: 800,
                padding: '0.75rem 1.75rem',
                background: totalBottles > 0 ? 'var(--accent-success)' : 'var(--bg-tertiary)',
                borderColor: totalBottles > 0 ? 'var(--accent-success)' : 'var(--border-subtle)',
                boxShadow: totalBottles > 0 ? '0 4px 14px rgba(16, 185, 129, 0.4)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '0.55rem'
              }}
            >
              <Check size={18} />
              {processing ? 'Posting to BUSY...' : `Save & Sync to BUSY (Done)`}
              <kbd style={{ fontSize: '0.7rem', padding: '0.1rem 0.35rem', background: 'rgba(0,0,0,0.2)', borderRadius: 4, marginLeft: 4 }}>
                F10
              </kbd>
            </button>

          </div>

        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          5. THERMAL 80MM RECEIPT MODAL
      ───────────────────────────────────────────────────────────── */}
      {showReceiptModal && lastVoucher && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.7)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
          padding: '1rem'
        }}>
          <div className="content-card" style={{ maxWidth: 420, width: '100%', padding: '1.5rem', background: '#ffffff', color: '#111827' }}>
            
            {/* Printable Receipt Area */}
            <div id="liquor-pos-slip" style={{ fontFamily: 'monospace', fontSize: '0.82rem', lineHeight: 1.4 }}>
              <div style={{ textAlign: 'center', borderBottom: '1px dashed #9ca3af', paddingBottom: '0.65rem', marginBottom: '0.65rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900 }}>
                  {selectedCompany?.name || 'LIQUOR STORE'}
                </h3>
                <div style={{ fontSize: '0.75rem', color: '#4b5563' }}>
                  {selectedCompany?.address || 'Licensed Liquor Premises'}
                </div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, marginTop: 2 }}>
                  STATE EXCISE LIC: FL-2/MH/0981
                </div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, marginTop: 4, color: '#15803d' }}>
                  ★ LIQUOR CASH MEMO ★
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '0.5rem' }}>
                <span>Bill: <strong>#{lastVoucher.vchNo}</strong></span>
                <span>Date: {lastVoucher.date}</span>
              </div>
              <div style={{ fontSize: '0.75rem', marginBottom: '0.65rem', borderBottom: '1px solid #e5e7eb', paddingBottom: '0.4rem' }}>
                Customer: <strong>{lastVoucher.partyName}</strong> • Mode: <strong>{lastVoucher.paymentMode}</strong>
              </div>

              {/* Items Table */}
              <table style={{ width: '100%', fontSize: '0.78rem', borderCollapse: 'collapse', marginBottom: '0.75rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px dashed #9ca3af', textAlign: 'left' }}>
                    <th style={{ padding: '0.2rem 0' }}>Item SKU</th>
                    <th style={{ textAlign: 'center', padding: '0.2rem 0' }}>Size</th>
                    <th style={{ textAlign: 'center', padding: '0.2rem 0' }}>Qty</th>
                    <th style={{ textAlign: 'right', padding: '0.2rem 0' }}>Rate</th>
                    <th style={{ textAlign: 'right', padding: '0.2rem 0' }}>Amt</th>
                  </tr>
                </thead>
                <tbody>
                  {lastVoucher.items.map((it, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px dotted #e5e7eb' }}>
                      <td style={{ padding: '0.25rem 0', fontWeight: 600 }}>
                        <div>{it.brandName}</div>
                        {(it.batchNo || it.mfgMonth) && (
                          <div style={{ fontSize: '0.66rem', color: '#6b7280', fontWeight: 500 }}>
                            Batch: {it.batchNo || '1'} | Mfg: {it.mfgMonth || 'SEP-2026'}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>{it.size}</td>
                      <td style={{ textAlign: 'center', fontWeight: 700 }}>{it.qty}</td>
                      <td style={{ textAlign: 'right' }}>₹{it.rate}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>₹{it.amount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ borderTop: '1px dashed #9ca3af', paddingTop: '0.5rem', display: 'flex', justifyContent: 'space-between', fontSize: '0.92rem', fontWeight: 900 }}>
                <span>TOTAL BOTTLES: {lastVoucher.totalBottles} PCS</span>
                <span>₹{lastVoucher.totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>

              {/* BUSY ERP Database Push Verification Banner */}
              <div style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: 4,
                padding: '0.45rem 0.6rem',
                margin: '0.65rem 0',
                fontSize: '0.73rem',
                color: '#15803d'
              }}>
                <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>✔ PUSHED TO BUSY DATABASE</span>
                </div>
                <div style={{ fontSize: '0.68rem', marginTop: 2, color: '#166534' }}>
                  • BUSY Port 981: <strong>{lastVoucher.busyServerStatus === 200 ? 'HTTP 200 SYNCED' : 'XML QUEUED'}</strong><br/>
                  • Database Target: <strong>{selectedCompany?.code || selectedCompany?.companyCode || 'COMP0001'} (db12026.bds)</strong><br/>
                  • XML Auto-Import: <strong>C:\Busy Data\WebImport</strong>
                </div>
              </div>

              <div style={{ textAlign: 'center', marginTop: '0.5rem', borderTop: '1px dashed #9ca3af', paddingTop: '0.5rem', fontSize: '0.7rem', color: '#6b7280' }}>
                <div>Drinking liquor is injurious to health.</div>
                <div>Please preserve this receipt for Excise Transit Check.</div>
                <div style={{ marginTop: 4, fontWeight: 700 }}>Synced to BUSY ERP (Port 981)</div>
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', gap: '0.65rem', marginTop: '1.25rem' }}>
              <button
                type="button"
                onClick={() => window.print()}
                className="btn btn-primary"
                style={{ flex: 1, padding: '0.65rem' }}
              >
                <Printer size={15} style={{ marginRight: 5 }} /> Print Slip (80mm)
              </button>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="btn btn-secondary"
                style={{ padding: '0.65rem 1rem' }}
              >
                Next Customer (Esc)
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          6. DYNAMIC UPI QR MODAL
      ───────────────────────────────────────────────────────────── */}
      {showUpiModal && totalBillAmount > 0 && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
          padding: '1rem'
        }}>
          <div className="content-card" style={{ maxWidth: 360, width: '100%', textAlign: 'center', padding: '1.5rem' }}>
            <h4 style={{ margin: '0 0 0.35rem', fontSize: '1.1rem', fontWeight: 800 }}>
              Scan &amp; Pay via UPI
            </h4>
            <div style={{ fontSize: '1.45rem', fontWeight: 900, color: 'var(--accent-success)', marginBottom: '1rem' }}>
              ₹{totalBillAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>

            {/* Dynamic QR SVG */}
            <div style={{
              background: '#fff',
              padding: '1rem',
              borderRadius: 'var(--radius-lg)',
              display: 'inline-block',
              margin: '0 auto 1rem',
              boxShadow: '0 4px 16px rgba(0,0,0,0.2)'
            }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(`upi://pay?pa=liquorstore@upi&pn=${encodeURIComponent(selectedCompany?.name || 'Liquor Store')}&am=${totalBillAmount}&cu=INR`)}`}
                alt="UPI QR Code"
                style={{ width: 180, height: 180, display: 'block' }}
              />
            </div>

            <p className="page-subtitle" style={{ fontSize: '0.78rem', margin: '0 0 1rem' }}>
              Accepts Google Pay, PhonePe, Paytm, and all UPI apps.
            </p>

            <button
              type="button"
              onClick={() => setShowUpiModal(false)}
              className="btn btn-secondary btn-block"
            >
              Done / Close
            </button>
          </div>
        </div>
      )}



      {/* ─────────────────────────────────────────────────────────────
          6. QUICK PRICE EDIT & UPDATE MODAL (BUSYSYNC 2.0)
      ───────────────────────────────────────────────────────────── */}
      {editingPriceItem && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 99999,
          padding: '1rem'
        }}>
          <div className="content-card" style={{
            maxWidth: 480,
            width: '100%',
            background: 'var(--bg-elevated)',
            border: '1.5px solid var(--accent-primary)',
            boxShadow: '0 20px 45px rgba(0,0,0,0.6)',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            animation: 'fadeIn 0.15s ease'
          }}>
            {/* Modal Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              background: 'rgba(59, 130, 246, 0.08)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <div style={{
                  width: 34,
                  height: 34,
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(59, 130, 246, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-primary)'
                }}>
                  <Edit2 size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                    Edit Bottle Price
                  </h3>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                    Item #{editingPriceItem.itemCode} • {editingPriceItem.bottleSize} {editingPriceItem.packaging ? `(${editingPriceItem.packaging})` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPriceItem(null)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '0.3rem 0.5rem' }}
              >
                <X size={15} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {editingPriceItem.fullName}
                </div>
              </div>

              {/* Price Tier Reference Cards (Price A | B | C | MRP) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem' }}>
                <div 
                  onClick={() => setNewPriceInput(String(editingPriceItem.priceA || editingPriceItem.originalRate || editingPriceItem.rate))}
                  style={{
                    padding: '0.5rem 0.35rem',
                    background: 'var(--bg-tertiary)',
                    borderRadius: 'var(--radius-md)',
                    border: 'var(--border-subtle)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'border-color 0.15s ease'
                  }}
                  title="Click to copy Price A (Retail)"
                >
                  <div style={{ fontSize: '0.64rem', color: 'var(--text-tertiary)', fontWeight: 700 }}>PRICE A</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#3b82f6', marginTop: 2 }}>
                    ₹{editingPriceItem.priceA || editingPriceItem.originalRate || editingPriceItem.rate}
                  </div>
                </div>

                <div 
                  onClick={() => setNewPriceInput(String(editingPriceItem.priceB || editingPriceItem.wholesalePrice || Math.round(editingPriceItem.rate * 0.92)))}
                  style={{
                    padding: '0.5rem 0.35rem',
                    background: 'var(--bg-tertiary)',
                    borderRadius: 'var(--radius-md)',
                    border: 'var(--border-subtle)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'border-color 0.15s ease'
                  }}
                  title="Click to copy Price B (Wholesale)"
                >
                  <div style={{ fontSize: '0.64rem', color: 'var(--text-tertiary)', fontWeight: 700 }}>PRICE B</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#10b981', marginTop: 2 }}>
                    ₹{editingPriceItem.priceB || editingPriceItem.wholesalePrice || Math.round(editingPriceItem.rate * 0.92)}
                  </div>
                </div>

                <div 
                  onClick={() => setNewPriceInput(String(editingPriceItem.priceC || Math.round(editingPriceItem.rate * 0.88)))}
                  style={{
                    padding: '0.5rem 0.35rem',
                    background: 'var(--bg-tertiary)',
                    borderRadius: 'var(--radius-md)',
                    border: 'var(--border-subtle)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'border-color 0.15s ease'
                  }}
                  title="Click to copy Price C (Bar/Club)"
                >
                  <div style={{ fontSize: '0.64rem', color: 'var(--text-tertiary)', fontWeight: 700 }}>PRICE C</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#f59e0b', marginTop: 2 }}>
                    ₹{editingPriceItem.priceC || Math.round(editingPriceItem.rate * 0.88)}
                  </div>
                </div>

                <div 
                  onClick={() => editingPriceItem.mrp && setNewPriceInput(String(editingPriceItem.mrp))}
                  style={{
                    padding: '0.5rem 0.35rem',
                    background: 'var(--bg-tertiary)',
                    borderRadius: 'var(--radius-md)',
                    border: 'var(--border-subtle)',
                    cursor: 'pointer',
                    textAlign: 'center',
                    transition: 'border-color 0.15s ease'
                  }}
                  title="Click to copy MRP"
                >
                  <div style={{ fontSize: '0.64rem', color: 'var(--text-tertiary)', fontWeight: 700 }}>MRP</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#ec4899', marginTop: 2 }}>
                    ₹{editingPriceItem.mrp || '—'}
                  </div>
                </div>
              </div>

              {/* Price Input & Quick Adjusters */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  New Price (₹ per bottle)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <span style={{
                      position: 'absolute',
                      left: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontWeight: 800,
                      color: 'var(--accent-primary)',
                      fontSize: '1rem'
                    }}>
                      ₹
                    </span>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      autoFocus
                      value={newPriceInput}
                      onChange={e => setNewPriceInput(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleApplyCustomRate();
                      }}
                      style={{
                        width: '100%',
                        paddingLeft: '2rem',
                        fontSize: '1.25rem',
                        fontWeight: 800,
                        height: 44,
                        borderRadius: 'var(--radius-md)',
                        borderColor: 'var(--accent-primary)'
                      }}
                    />
                  </div>
                  
                  {/* Quick Delta Buttons */}
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    {[-10, -5, +5, +10].map(delta => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => {
                          const curr = parseFloat(newPriceInput) || editingPriceItem.rate || 0;
                          setNewPriceInput(String(Math.max(0, curr + delta)));
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: '0.72rem', padding: '0.35rem 0.5rem', fontWeight: 700 }}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Information Hint */}
              <div style={{
                background: 'rgba(59, 130, 246, 0.08)',
                border: '1px solid rgba(59, 130, 246, 0.2)',
                borderRadius: 'var(--radius-md)',
                padding: '0.65rem 0.85rem',
                fontSize: '0.76rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.4
              }}>
                💡 <strong>Tip:</strong> Apply to <em>this bill only</em> (temporary), or <em>update permanently</em> in the BUSY BDS Database (`Master1.D2`) so all future sales use this rate.
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.85rem 1.25rem',
              background: 'var(--bg-tertiary)',
              borderTop: '1px solid var(--border-subtle)',
              gap: '0.65rem',
              flexWrap: 'wrap'
            }}>
              <div>
                {customRates[editingPriceItem.itemCode] !== undefined && (
                  <button
                    type="button"
                    onClick={() => handleResetCustomRate(editingPriceItem.itemCode)}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.76rem', color: 'var(--accent-danger)' }}
                  >
                    Reset to Master
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleApplyCustomRate}
                  className="btn btn-secondary btn-sm"
                  style={{ fontWeight: 700, fontSize: '0.78rem', padding: '0.5rem 0.85rem' }}
                >
                  This Bill Only
                </button>

                <button
                  type="button"
                  onClick={handleSavePriceToBusy}
                  disabled={updatingPrice}
                  className="btn btn-primary btn-sm"
                  style={{
                    fontWeight: 800,
                    fontSize: '0.78rem',
                    padding: '0.5rem 1rem',
                    background: 'var(--accent-success)',
                    borderColor: 'var(--accent-success)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4
                  }}
                >
                  <Database size={13} />
                  {updatingPrice ? 'Saving to BDS...' : 'Update in BUSY Master'}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ── BATCH SELECTOR MODAL (Auto-FIFO or Manual Pick) ── */}
      {editingBatchItem && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10000,
          padding: '1rem'
        }}>
          <div className="content-card" style={{ maxWidth: 540, width: '100%', padding: '1.25rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
            
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem', marginBottom: '0.85rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Tag size={18} style={{ color: 'var(--accent-primary)' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Select Batch</h3>
                  {editingBatchItem.packaging && (
                    <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '1px 6px', borderRadius: 3, background: 'rgba(6, 182, 212, 0.15)', color: '#06b6d4', border: '1px solid #06b6d455' }}>
                      {editingBatchItem.packaging}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                  {editingBatchItem.fullName} ({editingBatchItem.bottleSize})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingBatchItem(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 4, fontSize: '1.1rem' }}
              >
                ✕
              </button>
            </div>

            {/* List of Available Batches */}
            <div style={{ marginBottom: '1rem' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                Stock Batches in BUSY ERP
              </div>

              {(!editingBatchItem.batches || editingBatchItem.batches.length === 0) ? (
                <div style={{ padding: '0.75rem', background: 'var(--bg-secondary)', borderRadius: 6, fontSize: '0.82rem', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                  No batch master found for this item in BUSY. System will push with default batch and current Mfg date.
                </div>
              ) : (
                <div style={{ maxHeight: 220, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {editingBatchItem.batches.map((b, bIdx) => {
                    const bNum = b.batchNumber || b.batchNo || '1';
                    const mfgStr = b.mfgDate ? formatMfgMonth(b.mfgDate) : (b.expiryDate ? formatMfgMonth(b.expiryDate) : formatMfgMonth(new Date()));
                    const isSelected = editingBatchItem.currentBatch?.batchNo === bNum;
                    const stockVal = parseFloat(b.closingStock) || 0;
                    return (
                      <div
                        key={bIdx}
                        onClick={() => {
                          setSelectedBatches(prev => ({
                            ...prev,
                            [editingBatchItem.itemCode]: {
                              batchNo: bNum,
                              mfgMonth: mfgStr,
                              expiryDate: b.expiryDate || null,
                              closingStock: stockVal
                            }
                          }));
                          toast.success(`Batch ${bNum} (${mfgStr}) selected!`);
                          setEditingBatchItem(null);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.45rem 0.65rem',
                          borderRadius: 6,
                          background: isSelected ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-secondary)',
                          border: isSelected ? '1.5px solid var(--accent-success)' : '1px solid var(--border-subtle)',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.88rem', color: isSelected ? 'var(--accent-success)' : 'var(--text-primary)' }}>
                            {bNum}
                          </span>
                          <span style={{ fontSize: '0.74rem', background: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa', padding: '1px 5px', borderRadius: 3, fontWeight: 700 }}>
                            MFG: {mfgStr}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: stockVal > 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                            Stock: {stockVal} P
                          </span>
                          <button
                            type="button"
                            className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                            style={{ fontSize: '0.7rem', padding: '0.2rem 0.55rem' }}
                          >
                            {isSelected ? '✓ Selected' : 'Select'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Custom Batch / Manual Override Section */}
            <div style={{ padding: '0.75rem', background: 'var(--bg-secondary)', borderRadius: 6, border: '1px solid var(--border-subtle)', marginBottom: '1rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, marginBottom: '0.45rem', display: 'flex', alignItems: 'center', gap: 4 }}>
                <span>Or Enter Custom Batch from Bottle / Box:</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '0.45rem', alignItems: 'flex-end' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-tertiary)', marginBottom: 2 }}>
                    Batch No
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 277"
                    value={customBatchNoInput}
                    onChange={e => setCustomBatchNoInput(e.target.value)}
                    style={{ width: '100%', padding: '0.35rem 0.5rem', fontSize: '0.84rem', fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-tertiary)', marginBottom: 2 }}>
                    Mfg Date (MMM-YYYY)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. SEP-2026"
                    value={customMfgMonthInput}
                    onChange={e => setCustomMfgMonthInput(e.target.value.toUpperCase())}
                    style={{ width: '100%', padding: '0.35rem 0.5rem', fontSize: '0.84rem', fontWeight: 700 }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const bNum = customBatchNoInput.trim() || '1';
                    const mStr = formatMfgMonth(customMfgMonthInput.trim() || new Date());
                    setSelectedBatches(prev => ({
                      ...prev,
                      [editingBatchItem.itemCode]: {
                        batchNo: bNum,
                        mfgMonth: mStr,
                        expiryDate: null,
                        closingStock: editingBatchItem.stock || 0
                      }
                    }));
                    toast.success(`Custom Batch ${bNum} (${mStr}) applied!`);
                    setEditingBatchItem(null);
                  }}
                  className="btn btn-primary btn-sm"
                  style={{ height: 34, fontSize: '0.78rem', fontWeight: 800, padding: '0 0.75rem' }}
                >
                  Apply
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setEditingBatchItem(null)}
                className="btn btn-secondary btn-sm"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );

  /**
   * Helper to render bottle size column cells (Fast Retail Counter in PCS)
   */
  /**
   * Helper to render bottle size column cells (Fast Retail Counter in PCS)
   * Supports multiple packaging variants (e.g. 90 ML PET & 90 ML GLASS) stacked in the same column
   */
  function renderSizeCell(sObj, sizeLabel, themeColor) {
    if (!sObj) {
      return (
        <td key={sizeLabel} style={{ textAlign: 'center', color: 'var(--text-tertiary)', background: 'rgba(255,255,255,0.01)', padding: '0.4rem' }}>
          <span className="muted" style={{ fontSize: '0.76rem' }}>—</span>
        </td>
      );
    }

    const variants = (sObj.variants && sObj.variants.length > 0) ? sObj.variants : [sObj];
    const isMulti = variants.length > 1;
    const anyEntered = variants.some(v => (saleQuantities[v.itemCode] || 0) > 0);

    return (
      <td key={sizeLabel} style={{
        padding: isMulti ? '0.35rem 0.45rem' : '0.4rem 0.5rem',
        background: anyEntered ? `${themeColor}15` : 'transparent',
        borderLeft: '1px solid var(--border-subtle)',
        borderRight: '1px solid var(--border-subtle)',
        verticalAlign: 'top'
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: isMulti ? '0.45rem' : '0.28rem' }}>
          {variants.map((vObj, vIdx) => {
            const itemCode = vObj.itemCode;
            const currentPcs = saleQuantities[itemCode] || 0;
            const isEntered = currentPcs > 0;
            const inStock = vObj.stock > 0;
            const isPet = vObj.packaging === 'PET';
            const isCan = vObj.packaging === 'CAN';

            const pkgColor = isPet ? '#06b6d4' : (isCan ? '#ec4899' : (isMulti ? '#a855f7' : themeColor));
            const pkgBadgeBg = isPet ? 'rgba(6, 182, 212, 0.15)' : (isCan ? 'rgba(236, 72, 153, 0.15)' : 'rgba(168, 85, 247, 0.15)');
            const pkgLabel = isPet ? 'PET' : (isCan ? 'CAN' : 'GLASS');

            return (
              <div
                key={itemCode}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.24rem',
                  paddingTop: (vIdx > 0 && isMulti) ? '0.4rem' : 0,
                  borderTop: (vIdx > 0 && isMulti) ? '1px dashed var(--border-subtle)' : 'none'
                }}
              >
                {/* Stock & Rate Info Row */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', gap: '0.2rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    {/* Packaging Badge (Always shown in multi-variant, or if PET/CAN in single variant) */}
                    {(isMulti || isPet || isCan) && (
                      <span style={{
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        padding: '0.05rem 0.32rem',
                        borderRadius: 3,
                        background: pkgBadgeBg,
                        color: pkgColor,
                        border: `1px solid ${pkgColor}55`,
                        letterSpacing: '0.02em',
                        lineHeight: 1.2
                      }}>
                        {pkgLabel}
                      </span>
                    )}

                    {/* Stock Counter */}
                    <span style={{
                      fontWeight: 700,
                      fontSize: '0.7rem',
                      color: inStock ? 'var(--accent-success)' : 'var(--accent-danger)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 2
                    }}>
                      Stk: {vObj.stock}P
                    </span>
                  </div>

                  {/* Rate / Edit Price Button */}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPriceItem(vObj);
                      setNewPriceInput(String(vObj.rate));
                    }}
                    title={`Click to edit price (Current: ₹${vObj.rate}, Original: ₹${vObj.originalRate}, MRP: ₹${vObj.mrp})`}
                    style={{
                      background: vObj.isCustomRate ? 'rgba(245, 158, 11, 0.25)' : 'rgba(255, 255, 255, 0.08)',
                      border: vObj.isCustomRate ? '1px dashed #f59e0b' : '1px solid var(--border-subtle)',
                      borderRadius: 4,
                      padding: '0.08rem 0.32rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 2,
                      fontWeight: 800,
                      fontSize: '0.7rem',
                      color: vObj.isCustomRate ? '#f59e0b' : (isMulti ? pkgColor : themeColor),
                      transition: 'all 0.15s ease'
                    }}
                  >
                    ₹{vObj.rate}
                    <Edit2 size={9} style={{ opacity: 0.8 }} />
                  </button>
                </div>

                {/* Quantity Input Box */}
                <div style={{ position: 'relative' }}>
                  <input
                    type="number"
                    min="0"
                    max={vObj.stock > 0 ? vObj.stock + 50 : 999}
                    placeholder={isMulti ? `0 ${pkgLabel}` : "0 PCS"}
                    value={currentPcs || ''}
                    onChange={e => handleQtyChange(itemCode, e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.26rem 1.6rem 0.26rem 0.35rem',
                      fontSize: '0.84rem',
                      fontWeight: 800,
                      textAlign: 'center',
                      borderColor: isEntered ? (isMulti ? pkgColor : themeColor) : (inStock ? 'var(--glass-border)' : 'var(--border-subtle)'),
                      color: isEntered ? (isMulti ? pkgColor : themeColor) : 'var(--text-primary)',
                      background: isEntered ? '#ffffff' : (inStock ? 'var(--bg-primary)' : 'rgba(239, 68, 68, 0.05)')
                    }}
                  />
                  <span style={{
                    position: 'absolute',
                    right: 4,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    fontSize: '0.58rem',
                    fontWeight: 800,
                    color: isEntered ? (isMulti ? pkgColor : themeColor) : 'var(--text-tertiary)',
                    pointerEvents: 'none'
                  }}>
                    {isMulti ? pkgLabel : 'PCS'}
                  </span>
                </div>

                {/* Quick Increment Shortcut Pills */}
                <div style={{ display: 'flex', gap: '0.15rem', justifyContent: 'center' }}>
                  <button
                    type="button"
                    onClick={() => handleQtyChange(itemCode, currentPcs + 1)}
                    style={{
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      padding: '0.08rem 0.3rem',
                      borderRadius: 3,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                    title="Add 1 Piece"
                  >
                    +1
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQtyChange(itemCode, currentPcs + 2)}
                    style={{
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      padding: '0.08rem 0.3rem',
                      borderRadius: 3,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                    title="Add 2 Pieces"
                  >
                    +2
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQtyChange(itemCode, currentPcs + 6)}
                    style={{
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      padding: '0.08rem 0.3rem',
                      borderRadius: 3,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                    title="Add 6 Pieces (Half Dozen)"
                  >
                    +6
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQtyChange(itemCode, currentPcs + 12)}
                    style={{
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      padding: '0.08rem 0.3rem',
                      borderRadius: 3,
                      border: `1px solid ${isMulti ? pkgColor : 'var(--accent-primary)'}`,
                      background: isMulti ? `${pkgColor}18` : 'rgba(59, 130, 246, 0.12)',
                      color: isMulti ? pkgColor : 'var(--accent-primary)',
                      cursor: 'pointer'
                    }}
                    title="Add 12 Pieces (Dozen)"
                  >
                    +12
                  </button>

                  {isEntered && (
                    <button
                      type="button"
                      onClick={() => handleQtyChange(itemCode, currentPcs > 1 ? currentPcs - 1 : '')}
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        padding: '0.08rem 0.28rem',
                        borderRadius: 3,
                        border: '1px solid var(--accent-danger)',
                        background: 'rgba(239, 68, 68, 0.1)',
                        color: 'var(--accent-danger)',
                        cursor: 'pointer'
                      }}
                      title="Minus 1 Piece"
                    >
                      -1
                    </button>
                  )}
                </div>

                {/* Active Line Total Pill */}
                {isEntered && (
                  <div style={{
                    textAlign: 'center',
                    fontSize: '0.64rem',
                    fontWeight: 700,
                    color: isMulti ? pkgColor : themeColor,
                    background: `${isMulti ? pkgColor : themeColor}18`,
                    borderRadius: 3,
                    padding: '0.12rem 0.2rem',
                    lineHeight: 1.2
                  }}>
                    <div>
                      <strong>{currentPcs} {isMulti ? pkgLabel : 'PCS'}</strong> = ₹{(currentPcs * vObj.rate).toLocaleString('en-IN')}
                    </div>
                  </div>
                )}

                {/* Active Batch Tag when quantity is entered */}
                {isEntered && (
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.12rem' }}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingBatchItem({
                          ...vObj,
                          currentBatch: resolveItemBatch(vObj, selectedBatches)
                        });
                        setCustomBatchNoInput('');
                        setCustomMfgMonthInput(resolveItemBatch(vObj, selectedBatches).mfgMonth || formatMfgMonth(new Date()));
                      }}
                      style={{
                        fontSize: '0.58rem',
                        fontWeight: 800,
                        padding: '0.08rem 0.35rem',
                        borderRadius: 3,
                        background: 'rgba(59, 130, 246, 0.15)',
                        border: '1px solid rgba(59, 130, 246, 0.4)',
                        color: '#60a5fa',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2
                      }}
                      title="Click to view/change Batch No & Mfg Date"
                    >
                      <span>🏷️ {resolveItemBatch(vObj, selectedBatches).batchNo}</span>
                      <span style={{ opacity: 0.85 }}>({resolveItemBatch(vObj, selectedBatches).mfgMonth})</span>
                      <span style={{ fontSize: '0.5rem' }}>▾</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </td>
    );
  }
}

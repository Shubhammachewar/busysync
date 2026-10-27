import React, { useState, useMemo, useRef, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  Zap, Search, ShoppingCart, Plus, Minus, Trash2, Printer, 
  CheckCircle2, User, Phone, DollarSign, QrCode, CreditCard, 
  RotateCcw, Sparkles, Package, AlertCircle, FileText, ArrowRight,
  Maximize2, Minimize2, X, Check, Tag, Pause, Play, Volume2, VolumeX, 
  Keyboard, Clock, BarChart3, HelpCircle, Layers, CheckSquare,
  Edit2, Eye, ShieldCheck, Percent, Receipt, Scale, Monitor,
  Repeat, ArrowDownLeft, Wallet, Building2, IndianRupee, UserPlus
} from 'lucide-react';
import PartyLedgerPeekModal from './PartyLedgerPeekModal';

export default function PosTerminal({ 
  accounts = [], 
  items = [], 
  selectedCompany, 
  onSaleComplete,
  onPreviewXml 
}) {
  // ── 1. CART & DISCOUNT STATE ──
  const [cart, setCart] = useState([]);
  const [discountType, setDiscountType] = useState('FLAT'); // 'FLAT' | 'PERCENT'
  const [discountValue, setDiscountValue] = useState(0);

  // ── 2. CUSTOMER & TENDER STATE (Saved BUSY Accounts + Walk-in POS Customers) ──
  const [isWalkIn, setIsWalkIn] = useState(true);
  const [selectedParty, setSelectedParty] = useState(null);
  const [partySearch, setPartySearch] = useState('');
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const [customerMobile, setCustomerMobile] = useState('');
  const [paymentMode, setPaymentMode] = useState('CASH'); // CASH | UPI | CARD | CREDIT
  const [cashTendered, setCashTendered] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  const [customerFilterTab, setCustomerFilterTab] = useState('ALL'); // 'ALL' | 'SAVED' | 'WALKIN'
  const [posWalkinCustomers, setPosWalkinCustomers] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('pos_walkin_customers') || '[]');
      if (Array.isArray(saved) && saved.length > 0) return saved;
    } catch (_) {}
    // Seed from existing session sales if available
    try {
      const sessionData = JSON.parse(localStorage.getItem('pos_session_sales') || '{}');
      const pastSales = sessionData.sales || [];
      const extracted = [];
      pastSales.forEach(s => {
        const pName = (s.partyName || '').trim();
        const pMob = (s.mobile || '').trim();
        if ((pName && pName.toUpperCase() !== 'CASH') || pMob) {
          if (!extracted.some(x => (pMob && x.mobileNo === pMob) || (pName && x.name.toLowerCase() === pName.toLowerCase()))) {
            extracted.push({
              id: `walkin_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
              name: pName && pName.toUpperCase() !== 'CASH' ? pName : (pMob ? `Walk-in (${pMob})` : 'Walk-in Customer'),
              mobileNo: pMob,
              address: 'POS Counter',
              parentGrp: 'Walk-in POS',
              isWalkInCustomer: true,
              defaultPriceList: 'RETAIL',
              lastVisit: s.date || 'Recent',
              totalBills: 1
            });
          }
        }
      });
      return extracted;
    } catch (_) {
      return [];
    }
  });

  // ── 3. PRICE LIST STATE (STANDARD | WHOLESALE | RETAIL | MRP) ──
  const [activePriceList, setActivePriceList] = useState('STANDARD');

  // ── 4. CATALOG SEARCH & FILTERS ──
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [inStockOnly, setInStockOnly] = useState(false);
  const searchInputRef = useRef(null);
  const discountInputRef = useRef(null);

  // ── 5. MULTI-CART HOLD / SUSPEND STATE ──
  const [heldCarts, setHeldCarts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('pos_held_carts') || '[]');
    } catch (_) { return []; }
  });
  const [showHeldCartsModal, setShowHeldCartsModal] = useState(false);

  // ── 6. DYNAMIC UPI QR STATE ──
  const [merchantUpiVpa, setMerchantUpiVpa] = useState(() => {
    return localStorage.getItem('pos_upi_vpa') || 'shubhamagro@upi';
  });
  const [editingUpiVpa, setEditingUpiVpa] = useState(false);
  const [tempUpiVpa, setTempUpiVpa] = useState(merchantUpiVpa);

  // ── 7. BATCH & EXPIRY PICKER STATE ──
  const [batchModalItem, setBatchModalItem] = useState(null);
  const [showBatchModal, setShowBatchModal] = useState(false);

  // ── 8. SHIFT CLOSING / DAILY Z-REPORT STATE ──
  const [showZReportModal, setShowZReportModal] = useState(false);
  const [sessionSales, setSessionSales] = useState(() => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const saved = JSON.parse(localStorage.getItem('pos_session_sales') || '{}');
      return saved.date === today ? (saved.sales || []) : [];
    } catch (_) { return []; }
  });

  // ── 9. SOUND FEEDBACK & KEYBOARD MODAL ──
  const [soundEnabled, setSoundEnabled] = useState(() => {
    return localStorage.getItem('pos_sound_enabled') !== 'false';
  });
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  // ── 10. POSTING & THERMAL RECEIPT MODAL ──
  const [processing, setProcessing] = useState(false);
  const [receiptData, setReceiptData] = useState(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showPartyLedgerModal, setShowPartyLedgerModal] = useState(false);

  // ── 11. CONTINUOUS BARCODE SCANNING & DIGITAL WEIGHING SCALE ──
  const [continuousScanMode, setContinuousScanMode] = useState(true);
  const [scaleConnected, setScaleConnected] = useState(false);
  const [scalePort, setScalePort] = useState(null);
  const [liveWeight, setLiveWeight] = useState(0);
  const [scaleStatus, setScaleStatus] = useState('DISCONNECTED'); // DISCONNECTED | CONNECTING | STABLE | UNSTABLE
  const [tareWeight, setTareWeight] = useState(0);
  const [showScaleModal, setShowScaleModal] = useState(false);
  const [manualWeightInput, setManualWeightInput] = useState('1.000');
  const scaleReaderRef = useRef(null);

  // ── 12. EXCHANGE / ITEM RETURN ON SAME BILL ──
  const [isReturnMode, setIsReturnMode] = useState(false);

  // ── 13. MULTI-TENDER SPLIT PAYMENT STATE ──
  const [isSplitPayment, setIsSplitPayment] = useState(false);

  // ── 15. FULL-SCREEN POS MODE ──
  const [isFullScreen, setIsFullScreen] = useState(false);
  const posContainerRef = useRef(null);
  const partyInputRef = useRef(null);
  const [partyDropdownHighlight, setPartyDropdownHighlight] = useState(-1);
  const [splitAmounts, setSplitAmounts] = useState({
    cash: '',
    upi: '',
    card: '',
    credit: ''
  });

  // ── 14. DUAL-SCREEN CUSTOMER DISPLAY BROADCAST ──
  const displayChannelRef = useRef(null);
  useEffect(() => {
    try {
      displayChannelRef.current = new BroadcastChannel('busysync_pos_display');
    } catch (_) {}
    return () => {
      try {
        if (displayChannelRef.current) displayChannelRef.current.close();
      } catch (_) {}
    };
  }, []);

  // Sync held carts to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('pos_held_carts', JSON.stringify(heldCarts));
    } catch (_) {}
  }, [heldCarts]);

  // Sync session sales to localStorage
  useEffect(() => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      localStorage.setItem('pos_session_sales', JSON.stringify({ date: today, sales: sessionSales }));
    } catch (_) {}
  }, [sessionSales]);

  // Sync walk-in customers to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('pos_walkin_customers', JSON.stringify(posWalkinCustomers));
    } catch (_) {}
  }, [posWalkinCustomers]);

  // Focus search input on mount
  useEffect(() => {
    if (searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, []);

  // Audio synthesizer via Web Audio API
  const playSound = (type = 'beep') => {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (type === 'beep') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.09);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.09);
      } else if (type === 'success') {
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.08);
          gain.gain.setValueAtTime(0.12, ctx.currentTime + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + idx * 0.08 + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + idx * 0.08);
          osc.stop(ctx.currentTime + idx * 0.08 + 0.22);
        });
      }
    } catch (_) {}
  };

  // ── STOCK RESOLUTION HELPER ──
  const getItemStock = (item) => {
    if (!item) return 0;
    if (item.closingStock !== undefined && item.closingStock !== null) return Number(item.closingStock);
    if (item.currentStock !== undefined && item.currentStock !== null) return Number(item.currentStock);
    if (Array.isArray(item.batches) && item.batches.length > 0) {
      return item.batches.reduce((acc, b) => acc + (parseFloat(b.closingStock) || 0), 0);
    }
    return parseFloat(item.openingStock) || 0;
  };

  // Distinct item categories
  const categories = useMemo(() => {
    const set = new Set();
    items.forEach(it => {
      if (it.parentGrp && it.parentGrp.trim()) set.add(it.parentGrp.trim());
    });
    return Array.from(set).sort();
  }, [items]);

  // Fast-Keys: Top 8 In-Stock items
  const fastKeysItems = useMemo(() => {
    return items
      .filter(it => getItemStock(it) > 0)
      .slice(0, 8);
  }, [items]);

  // Filtered catalog items
  const filteredCatalog = useMemo(() => {
    let list = items;
    if (selectedCategory !== 'ALL') {
      list = list.filter(i => (i.parentGrp || '').toLowerCase() === selectedCategory.toLowerCase());
    }
    if (inStockOnly) {
      list = list.filter(i => getItemStock(i) > 0);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(i => 
        (i.name || '').toLowerCase().includes(q) ||
        (i.itemCode || '').toLowerCase().includes(q) ||
        (i.hsnCode || '').toLowerCase().includes(q) ||
        (i.mfgData || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [items, selectedCategory, inStockOnly, searchQuery]);

  // Full combined customer base: All Saved BUSY Accounts + All Walk-in POS Customers
  const fullCustomerBase = useMemo(() => {
    const saved = (accounts || []).map(a => ({
      ...a,
      isWalkInCustomer: false,
      source: 'BUSY_SAVED'
    }));
    const walkins = (posWalkinCustomers || []).map(w => ({
      ...w,
      isWalkInCustomer: true,
      source: 'POS_WALKIN',
      parentGrp: w.parentGrp || 'Walk-in POS'
    }));
    return [...walkins, ...saved];
  }, [accounts, posWalkinCustomers]);

  // Filtered customers for search with tab filtering (All / Saved BUSY / Walk-in POS)
  const filteredAccounts = useMemo(() => {
    let list = fullCustomerBase;
    if (customerFilterTab === 'SAVED') {
      list = list.filter(c => !c.isWalkInCustomer);
    } else if (customerFilterTab === 'WALKIN') {
      list = list.filter(c => c.isWalkInCustomer);
    }

    const q = partySearch.toLowerCase().trim();
    if (!q) {
      if (customerFilterTab === 'WALKIN') {
        return list.slice(0, 25);
      }
      if (customerFilterTab === 'SAVED') {
        return list.slice(0, 25);
      }
      // Default view: show recent walk-in counter customers first, then saved accounts
      const walkins = list.filter(c => c.isWalkInCustomer).slice(0, 8);
      const saved = list.filter(c => !c.isWalkInCustomer).slice(0, 16);
      return [...walkins, ...saved];
    }

    return list.filter(a => 
      (a.name || '').toLowerCase().includes(q) ||
      (a.mobileNo || '').includes(q) ||
      (a.gstNo || '').toLowerCase().includes(q) ||
      (a.parentGrp || '').toLowerCase().includes(q)
    ).slice(0, 30);
  }, [fullCustomerBase, partySearch, customerFilterTab]);

  // Quick customer selection handler (works seamlessly for both Saved BUSY accounts & Walk-in POS customers)
  const handleSelectCustomer = (p) => {
    setSelectedParty(p);
    setPartySearch(p.name);
    const mob = p.mobileNo || p.mobile || p.phone || '';
    if (mob) setCustomerMobile(mob);
    setShowPartyDropdown(false);
    setPartyDropdownHighlight(-1);
    const associatedList = p.defaultPriceList || p.priceList || (p.parentGrp?.toLowerCase().includes('company') ? 'WHOLESALE' : p.parentGrp?.toLowerCase().includes('retail') ? 'RETAIL' : (p.isWalkInCustomer ? 'RETAIL' : 'STANDARD'));
    applyPriceList(associatedList, `✓ ${p.name} selected — ${associatedList} price list applied`);
    toast.success(`${p.isWalkInCustomer ? '🚶 Walk-in POS' : '🏢 Saved Customer'}: ${p.name}${mob ? ` · 📞 ${mob}` : ''}`, { duration: 2500 });
  };

  // Quick add / select ad-hoc walk-in customer from typed search query
  const handleSelectCustomWalkin = (nameOrMobile) => {
    const isDigits = /^\d{10}$/.test(nameOrMobile);
    const newWalkin = {
      id: `walkin_${Date.now()}`,
      name: isDigits ? `Walk-in (${nameOrMobile})` : nameOrMobile,
      mobileNo: isDigits ? nameOrMobile : (customerMobile || ''),
      address: 'POS Counter',
      parentGrp: 'Walk-in POS',
      isWalkInCustomer: true,
      defaultPriceList: 'RETAIL',
      totalBills: 0,
      lastVisit: 'New'
    };
    setSelectedParty(newWalkin);
    setPartySearch(newWalkin.name);
    if (isDigits) setCustomerMobile(nameOrMobile);
    setShowPartyDropdown(false);
    setPartyDropdownHighlight(-1);
    applyPriceList('RETAIL', `✓ ${newWalkin.name} selected as Walk-in Customer`);
    toast.success(`Walk-in Customer: ${newWalkin.name}`, { icon: '🚶' });
  };

  // Price List resolver helper
  const getItemPrice = (item, pList = activePriceList) => {
    if (!item) return 0;
    if (item.priceLists && item.priceLists[pList] !== undefined && item.priceLists[pList] > 0) {
      return Number(item.priceLists[pList]);
    }
    if (pList === 'WHOLESALE') {
      return Number(item.wholesalePrice || (item.salePrice ? Math.round(item.salePrice * 0.92 * 100) / 100 : 0) || item.mrp || 0);
    }
    if (pList === 'MRP' || pList === 'RETAIL') {
      return Number(item.mrp || item.salePrice || 0);
    }
    return Number(item.salePrice || item.mrp || 0);
  };

  // Switch Price List and recalculate cart items
  const applyPriceList = (newPList, customMsg) => {
    setActivePriceList(newPList);
    setCart(prev => {
      if (prev.length === 0) return prev;
      return prev.map(line => {
        const it = items.find(i => String(i.itemCode) === String(line.itemCode));
        const newRate = getItemPrice(it, newPList);
        const effectiveRate = newRate > 0 ? newRate : line.price;
        return {
          ...line,
          price: effectiveRate,
          amount: effectiveRate * line.qty
        };
      });
    });
    if (customMsg) {
      toast.success(customMsg);
    } else {
      const labels = {
        'STANDARD': 'Standard Sale Price',
        'WHOLESALE': 'Wholesale Trade Price',
        'RETAIL': 'Retail Counter Price',
        'MRP': 'Maximum Retail Price (MRP)'
      };
      toast.success(`Price List switched to: ${labels[newPList] || newPList}`);
    }
  };

  // ── CART OPERATIONS & BATCH PICKER ──
  const handleItemClick = (item) => {
    // If item has multiple batches, open batch picker
    if (Array.isArray(item.batches) && item.batches.length > 1) {
      setBatchModalItem(item);
      setShowBatchModal(true);
      return;
    }
    // Else add directly with single batch (if any)
    const singleBatch = Array.isArray(item.batches) && item.batches.length === 1 ? item.batches[0] : null;
    addToCart(item, singleBatch);
  };

  const addToCart = (item, batchInfo = null, forceReturn = null, customQty = null) => {
    const isReturn = forceReturn !== null ? forceReturn : isReturnMode;
    const price = getItemPrice(item, activePriceList);
    const stock = batchInfo ? (parseFloat(batchInfo.closingStock) || 0) : getItemStock(item);

    // Resolve weight if digital scale is active and item unit is weight-based
    let addQty = customQty !== null ? customQty : 1;
    if (customQty === null && scaleConnected && liveWeight > 0) {
      const u = (item.unit || '').toUpperCase();
      if (['KG', 'KGS', 'KILO', 'LTR', 'LITER', 'GM', 'GRAM', 'BAG'].includes(u)) {
        addQty = liveWeight;
      }
    }

    setCart(prev => {
      const existing = prev.find(line => 
        String(line.itemCode) === String(item.itemCode) &&
        Boolean(line.isReturn) === Boolean(isReturn) &&
        (batchInfo ? line.batchNumber === batchInfo.batchNumber : true)
      );

      if (existing) {
        return prev.map(line => {
          if (line.id === existing.id) {
            const newQty = Math.round((line.qty + addQty) * 1000) / 1000;
            return {
              ...line,
              qty: newQty,
              amount: (isReturn ? -1 : 1) * Math.round(newQty * line.price * 100) / 100
            };
          }
          return line;
        });
      }

      return [
        ...prev,
        {
          id: Date.now() + Math.random(),
          itemCode: item.itemCode,
          name: item.name,
          price,
          mrp: parseFloat(item.mrp) || price,
          qty: addQty,
          amount: (isReturn ? -1 : 1) * Math.round(addQty * price * 100) / 100,
          unit: item.unit || 'PCS',
          hsnCode: item.hsnCode || '',
          stock,
          batchNumber: batchInfo?.batchNumber || '',
          expiryDate: batchInfo?.expiryDate || '',
          isReturn: Boolean(isReturn)
        }
      ];
    });

    playSound(isReturn ? 'success' : 'beep');
  };

  const toggleLineReturn = (lineId) => {
    setCart(prev => prev.map(line => {
      if (line.id !== lineId) return line;
      const nextReturn = !line.isReturn;
      return {
        ...line,
        isReturn: nextReturn,
        amount: (nextReturn ? -1 : 1) * Math.round(line.qty * line.price * 100) / 100
      };
    }));
  };

  const updateQuantity = (lineId, delta) => {
    setCart(prev => prev.map(line => {
      if (line.id !== lineId) return line;
      const newQty = Math.max(0.001, Math.round((line.qty + delta) * 1000) / 1000);
      return {
        ...line,
        qty: newQty,
        amount: (line.isReturn ? -1 : 1) * Math.round(newQty * line.price * 100) / 100
      };
    }));
  };

  const setLineQuantity = (lineId, qtyVal) => {
    const val = parseFloat(qtyVal) || 1;
    setCart(prev => prev.map(line => {
      if (line.id !== lineId) return line;
      return {
        ...line,
        qty: val,
        amount: (line.isReturn ? -1 : 1) * Math.round(val * line.price * 100) / 100
      };
    }));
  };

  const setLinePrice = (lineId, priceVal) => {
    const val = parseFloat(priceVal) || 0;
    setCart(prev => prev.map(line => {
      if (line.id !== lineId) return line;
      return {
        ...line,
        price: val,
        amount: (line.isReturn ? -1 : 1) * Math.round(line.qty * val * 100) / 100
      };
    }));
  };

  const removeFromCart = (lineId) => {
    setCart(prev => prev.filter(line => line.id !== lineId));
  };

  const clearCart = () => {
    setCart([]);
    setDiscountValue(0);
    setCashTendered('');
    setSelectedParty(null);
    setPartySearch('');
    setCustomerMobile('');
    setIsWalkIn(true);
    setIsSplitPayment(false);
    setSplitAmounts({ cash: '', upi: '', card: '', credit: '' });
  };

  // ── TOTAL CALCULATIONS (WITH EXCHANGE & RETURN SUPPORT) ──
  const subtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const lineAmt = item.isReturn ? -Math.abs(item.qty * item.price) : Math.abs(item.qty * item.price);
      return sum + lineAmt;
    }, 0);
  }, [cart]);

  const totalItemsCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + (item.isReturn ? 0 : item.qty), 0);
  }, [cart]);

  const returnItemsCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + (item.isReturn ? item.qty : 0), 0);
  }, [cart]);

  const calculatedDiscountAmt = useMemo(() => {
    const val = parseFloat(discountValue) || 0;
    if (val <= 0 || subtotal <= 0) return 0;
    if (discountType === 'PERCENT') {
      return Math.round((subtotal * (val / 100)) * 100) / 100;
    }
    return Math.min(subtotal, val);
  }, [subtotal, discountType, discountValue]);

  const payableAmount = useMemo(() => {
    return Math.round((subtotal - calculatedDiscountAmt) * 100) / 100;
  }, [subtotal, calculatedDiscountAmt]);

  const isRefundDue = payableAmount < 0;

  const changeDue = useMemo(() => {
    const tendered = parseFloat(cashTendered) || 0;
    if (tendered <= 0 || paymentMode !== 'CASH' || isSplitPayment) return 0;
    return Math.max(0, tendered - payableAmount);
  }, [cashTendered, payableAmount, paymentMode, isSplitPayment]);

  // ── MULTI-TENDER SPLIT CALCULATIONS ──
  const splitTotal = useMemo(() => {
    return Math.round((
      (parseFloat(splitAmounts.cash) || 0) +
      (parseFloat(splitAmounts.upi) || 0) +
      (parseFloat(splitAmounts.card) || 0) +
      (parseFloat(splitAmounts.credit) || 0)
    ) * 100) / 100;
  }, [splitAmounts]);

  const splitRemaining = useMemo(() => {
    return Math.round((payableAmount - splitTotal) * 100) / 100;
  }, [payableAmount, splitTotal]);

  const autoFillSplit = (mode) => {
    const currentWithoutMode = splitTotal - (parseFloat(splitAmounts[mode]) || 0);
    const needed = Math.max(0, Math.round((payableAmount - currentWithoutMode) * 100) / 100);
    setSplitAmounts(prev => ({
      ...prev,
      [mode]: needed > 0 ? needed.toString() : '0'
    }));
  };

  // ── DIGITAL WEIGHING SCALE (WEB SERIAL API & SIMULATOR) ──
  const connectWeighingScale = async () => {
    if (!('serial' in navigator)) {
      toast('Web Serial API not available in this browser. Opening Scale Simulator.', { icon: '⚖️' });
      setShowScaleModal(true);
      return;
    }

    try {
      setScaleStatus('CONNECTING');
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 9600, dataBits: 8, stopBits: 1, parity: 'none' });
      setScalePort(port);
      setScaleConnected(true);
      setScaleStatus('STABLE');
      toast.success('Digital Weighing Scale Connected via Serial COM Port!');

      const textDecoder = new TextDecoderStream();
      port.readable.pipeTo(textDecoder.writable);
      const reader = textDecoder.readable.getReader();
      scaleReaderRef.current = reader;

      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const lines = buffer.split(/[\r\n]+/);
          if (lines.length > 1) {
            for (let i = 0; i < lines.length - 1; i++) {
              const raw = lines[i].trim();
              const match = raw.match(/(?:ST|US|GS|WN|\+|-)?\s*([0-9]+\.[0-9]+|[0-9]+)\s*(?:kg|g|lb)?/i);
              if (match && match[1]) {
                const parsed = parseFloat(match[1]);
                if (!isNaN(parsed)) {
                  setLiveWeight(Math.max(0, Math.round((parsed - tareWeight) * 1000) / 1000));
                  setScaleStatus(raw.includes('US') ? 'UNSTABLE' : 'STABLE');
                }
              }
            }
            buffer = lines[lines.length - 1];
          }
        }
      }
    } catch (err) {
      if (err.name !== 'NotFoundError') {
        toast.error(`Weighing scale connection: ${err.message}`);
      }
      setScaleConnected(false);
      setScaleStatus('DISCONNECTED');
    }
  };

  const disconnectWeighingScale = async () => {
    try {
      if (scaleReaderRef.current) {
        await scaleReaderRef.current.cancel();
      }
      if (scalePort) {
        await scalePort.close();
      }
    } catch (_) {}
    setScalePort(null);
    setScaleConnected(false);
    setScaleStatus('DISCONNECTED');
    setLiveWeight(0);
    toast('Weighing Scale Disconnected');
  };

  const setManualScaleWeight = (val) => {
    const num = Math.max(0, parseFloat(val) || 0);
    setLiveWeight(num);
    setScaleConnected(true);
    setScaleStatus('STABLE');
    setShowScaleModal(false);
    toast.success(`Scale Weight set to ${num.toFixed(3)} KG`);
  };

  // ── DUAL-SCREEN CUSTOMER DISPLAY ──
  const openCustomerDisplay = () => {
    const w = 1024;
    const h = 768;
    const left = (window.screen.width - w) / 2;
    const top = (window.screen.height - h) / 2;
    window.open(
      '/#/pos-customer-display',
      'BusySyncCustomerDisplay',
      `width=${w},height=${h},top=${top},left=${left},menubar=no,toolbar=no,location=no,status=no`
    );
    toast.success('Customer Display Opened on Screen 2!');
  };

  // Broadcast live cart, totals, and UPI QR data to Customer-Facing Display
  useEffect(() => {
    const effectiveUpi = isSplitPayment 
      ? (parseFloat(splitAmounts.upi) || 0)
      : (paymentMode === 'UPI' ? payableAmount : payableAmount);

    const payload = {
      storeName: selectedCompany?.name || 'BusySync POS Speed Counter',
      cart: cart.map(l => ({
        id: l.id,
        name: l.name,
        price: l.price,
        qty: l.qty,
        amount: l.amount,
        unit: l.unit,
        isReturn: Boolean(l.isReturn)
      })),
      subtotal,
      discount: calculatedDiscountAmt,
      total: payableAmount,
      upiAmount: effectiveUpi,
      upiVpa: merchantUpiVpa,
      isCompleted: false,
      timestamp: Date.now()
    };

    try {
      if (displayChannelRef.current) displayChannelRef.current.postMessage(payload);
      localStorage.setItem('pos_customer_display_data', JSON.stringify(payload));
    } catch (_) {}
  }, [cart, subtotal, calculatedDiscountAmt, payableAmount, isSplitPayment, splitAmounts, paymentMode, merchantUpiVpa, selectedCompany]);

  // ── HOLD & RESUME MULTI-CART ──
  const handleHoldCart = () => {
    if (cart.length === 0) {
      toast.error('Cart is empty. Nothing to put on hold.');
      return;
    }

    const heldItem = {
      id: Date.now(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      cart: [...cart],
      isWalkIn,
      selectedParty,
      partySearch,
      customerMobile,
      discountType,
      discountValue,
      paymentMode,
      isSplitPayment,
      splitAmounts: { ...splitAmounts },
      activePriceList,
      totalAmt: payableAmount,
      itemsCount: totalItemsCount,
      returnCount: returnItemsCount
    };

    setHeldCarts(prev => [heldItem, ...prev]);
    clearCart();
    toast.success(`Cart parked on hold (${heldItem.itemsCount} items)`);
  };

  const handleResumeCart = (heldItem) => {
    if (cart.length > 0) {
      if (!window.confirm('Current cart has items. Replace with the resumed cart?')) return;
    }
    setCart(heldItem.cart || []);
    setIsWalkIn(heldItem.isWalkIn ?? true);
    setSelectedParty(heldItem.selectedParty || null);
    setPartySearch(heldItem.partySearch || '');
    setCustomerMobile(heldItem.customerMobile || '');
    setDiscountType(heldItem.discountType || 'FLAT');
    setDiscountValue(heldItem.discountValue || 0);
    setPaymentMode(heldItem.paymentMode || 'CASH');
    setIsSplitPayment(heldItem.isSplitPayment || false);
    if (heldItem.splitAmounts) setSplitAmounts(heldItem.splitAmounts);
    setActivePriceList(heldItem.activePriceList || 'STANDARD');
    
    // Remove from held
    setHeldCarts(prev => prev.filter(c => c.id !== heldItem.id));
    setShowHeldCartsModal(false);
    toast.success('Resumed held cart successfully!');
  };

  const handleDiscardHeldCart = (heldId) => {
    setHeldCarts(prev => prev.filter(c => c.id !== heldId));
    toast('Held cart discarded.');
  };

  // ── KEYBOARD SHORTCUTS (<kbd>F1</kbd>-<kbd>F10</kbd>, <kbd>Esc</kbd>) ──
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Esc closes open modals
      if (e.key === 'Escape') {
        if (isFullScreen) { setIsFullScreen(false); return; }
        if (showBatchModal) { setShowBatchModal(false); return; }
        if (showHeldCartsModal) { setShowHeldCartsModal(false); return; }
        if (showScaleModal) { setShowScaleModal(false); return; }
        if (showZReportModal) { setShowZReportModal(false); return; }
        if (showShortcutsModal) { setShowShortcutsModal(false); return; }
        if (showReceiptModal) { setShowReceiptModal(false); return; }
        if (showPartyDropdown) { setShowPartyDropdown(false); setPartyDropdownHighlight(-1); return; }
        if (searchQuery) { setSearchQuery(''); return; }
      }

      // F11: Toggle Full-Screen POS Mode
      if (e.key === 'F11') {
        e.preventDefault();
        setIsFullScreen(prev => {
          const next = !prev;
          toast(next ? '⛶ Full-Screen POS Mode: ON (Esc to exit)' : 'Exited Full-Screen Mode');
          return next;
        });
        return;
      }

      // F1: Focus Barcode / Search
      if (e.key === 'F1') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      // F2: Customer Search / Select (All Saved BUSY + Walk-in POS)
      if (e.key === 'F2') {
        e.preventDefault();
        partyInputRef.current?.focus();
        setShowPartyDropdown(true);
        setPartyDropdownHighlight(-1);
        toast('Customer Search (F2) — All Saved & Walk-in Customers', { icon: '🔍', duration: 1500 });
        return;
      }

      // F3: Toggle Continuous Scan Mode
      if (e.key === 'F3') {
        e.preventDefault();
        setContinuousScanMode(prev => {
          const next = !prev;
          toast(next ? '⚡ Continuous Scan Mode: ON (Hands-free barcode billing)' : 'Continuous Scan Mode: OFF');
          return next;
        });
        return;
      }

      // F4: Park / Hold Current Bill
      if (e.key === 'F4') {
        e.preventDefault();
        handleHoldCart();
        return;
      }

      // F5: Cycle Price Lists
      if (e.key === 'F5') {
        e.preventDefault();
        const listKeys = ['STANDARD', 'WHOLESALE', 'RETAIL', 'MRP'];
        const nextIdx = (listKeys.indexOf(activePriceList) + 1) % listKeys.length;
        applyPriceList(listKeys[nextIdx]);
        return;
      }

      // F6: Recall Suspended / Parked Bills
      if (e.key === 'F6') {
        e.preventDefault();
        setShowHeldCartsModal(prev => !prev);
        return;
      }

      // F7: Toggle Return / Exchange Mode
      if (e.key === 'F7') {
        e.preventDefault();
        setIsReturnMode(prev => {
          const next = !prev;
          toast(next ? '🔄 Return / Exchange Mode Active (Scanned lines will be returns)' : '✅ Normal Sale Mode Active');
          return next;
        });
        return;
      }

      // F8: Focus Discount
      if (e.key === 'F8') {
        e.preventDefault();
        discountInputRef.current?.focus();
        return;
      }

      // F9: Open Z-Report
      if (e.key === 'F9') {
        e.preventDefault();
        setShowZReportModal(prev => !prev);
        return;
      }

      // F10 or Ctrl+Enter: Complete Sale
      if (e.key === 'F10' || (e.ctrlKey && e.key === 'Enter')) {
        e.preventDefault();
        if (!processing && cart.length > 0) {
          handleCheckout();
        }
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePriceList, cart, processing, showBatchModal, showHeldCartsModal, showScaleModal, showZReportModal, showShortcutsModal, showReceiptModal, showPartyDropdown, searchQuery, isReturnMode, continuousScanMode, isFullScreen]);

  // Handle continuous barcode scanning / exact match Enter
  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return;

      // 1. Exact match by itemCode, alias, barcode, or name
      let match = items.find(i => 
        String(i.itemCode).toLowerCase() === q ||
        (i.alias && String(i.alias).toLowerCase() === q) ||
        (i.barcode && String(i.barcode).toLowerCase() === q) ||
        String(i.name).toLowerCase() === q
      );

      // 2. If no exact match and filteredCatalog has exactly 1 item
      if (!match && filteredCatalog.length === 1) {
        match = filteredCatalog[0];
      }

      // 3. In continuous mode, if search matches items in catalog, take top result
      if (!match && continuousScanMode && filteredCatalog.length > 0) {
        match = filteredCatalog[0];
      }

      if (match) {
        handleItemClick(match);
        setSearchQuery('');
        toast.success(`Scanned: ${match.name}`);
        if (continuousScanMode) {
          setTimeout(() => searchInputRef.current?.focus(), 40);
        }
      } else {
        playSound('beep');
        toast.error(`No item found for barcode: "${searchQuery}"`);
      }
    }
  };

  // ── SUBMIT / CHECKOUT TO BUSY ERP ──
  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error('POS Cart is empty! Add products to proceed.');
      return;
    }

    if (isSplitPayment && Math.abs(splitRemaining) > 0.05) {
      toast.error(`Please allocate the full amount across payment modes! (Remaining: ₹${splitRemaining.toFixed(2)})`);
      return;
    }

    // Walk-in with optional customer lookup: use selected party if found, else CASH
    const partyName = selectedParty?.name || partySearch.trim() || 'CASH';
    const mobile = customerMobile.trim() || selectedParty?.mobileNo || selectedParty?.mobile || '';

    setProcessing(true);
    const toastId = toast.loading('Writing POS sale to BUSY Database...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;

      const splitNarration = isSplitPayment 
        ? `[Split Tender: Cash ₹${splitAmounts.cash || 0}, UPI ₹${splitAmounts.upi || 0}, Card ₹${splitAmounts.card || 0}, Credit ₹${splitAmounts.credit || 0}]`
        : `[Mode: ${paymentMode}]`;

      const payload = {
        partyCode: selectedParty?.masterCode || '',
        partyName: partyName.toUpperCase(),
        mobileNo: mobile,
        address: selectedParty?.address || 'POS Counter',
        date: new Date().toISOString().slice(0, 10),
        items: cart.map(l => ({
          itemCode: l.itemCode,
          name: l.name,
          qty: parseFloat(l.qty) || 1,
          price: parseFloat(l.price) || 0,
          amount: parseFloat(l.amount) || 0,
          unit: l.unit || 'PCS',
          hsnCode: l.hsnCode || '',
          batchNumber: l.batchNumber || '',
          expiryDate: l.expiryDate || '',
          isReturn: Boolean(l.isReturn)
        })),
        totalAmt: payableAmount,
        discountAmt: calculatedDiscountAmt,
        narration: `POS Quick Counter Sale ${splitNarration} [PL: ${activePriceList}]`,
        sendWhatsApp: Boolean(sendWhatsApp && mobile),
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
        playSound('success');
        toast.success(`POS Sale #${data.vchNo} Charged & Posted to BUSY!`, { id: toastId });

        const receiptInfo = {
          vchNo: data.vchNo,
          date: new Date().toLocaleDateString('en-IN'),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          partyName,
          mobile,
          items: [...cart],
          subtotal,
          discount: calculatedDiscountAmt,
          total: payableAmount,
          paymentMode,
          cashTendered: parseFloat(cashTendered) || payableAmount,
          changeDue,
          companyName: selectedCompany?.name || 'BusySync POS Retailer',
          companyGstin: selectedCompany?.gstin || ''
        };

        // Record in Daily Z-Report session sales
        setSessionSales(prev => [receiptInfo, ...prev]);

        // Auto-save/update customer in POS Walk-in database so they are instantly searchable
        if ((partyName && partyName.toUpperCase() !== 'CASH') || mobile) {
          const normMob = mobile.trim();
          const normName = partyName.trim();
          const todayStr = new Date().toISOString().slice(0, 10);
          setPosWalkinCustomers(prev => {
            const idx = prev.findIndex(c => (normMob && c.mobileNo === normMob) || (normName && c.name?.toLowerCase() === normName.toLowerCase()));
            if (idx >= 0) {
              const updated = [...prev];
              updated[idx] = {
                ...updated[idx],
                name: normName.toUpperCase() !== 'CASH' ? normName : updated[idx].name,
                mobileNo: normMob || updated[idx].mobileNo,
                totalBills: (updated[idx].totalBills || 1) + 1,
                lastVisit: todayStr,
                lastBillNo: data.vchNo
              };
              return updated;
            } else {
              const newCustomer = {
                id: `walkin_${Date.now()}`,
                name: normName.toUpperCase() !== 'CASH' ? normName : (normMob ? `Walk-in (${normMob})` : 'Walk-in Customer'),
                mobileNo: normMob,
                address: selectedParty?.address || 'POS Counter',
                parentGrp: 'Walk-in POS',
                isWalkInCustomer: true,
                defaultPriceList: activePriceList || 'RETAIL',
                lastVisit: todayStr,
                totalBills: 1,
                lastBillNo: data.vchNo
              };
              return [newCustomer, ...prev];
            }
          });
        }

        setReceiptData(receiptInfo);
        setShowReceiptModal(true);
        clearCart();

        if (onSaleComplete) onSaleComplete();
      } else {
        toast.error(`Sale Failed: ${data.error || 'Server error'}`, { id: toastId });
      }
    } catch (err) {
      toast.error(`Checkout error: ${err.message}`, { id: toastId });
    } finally {
      setProcessing(false);
    }
  };

  const handlePrintSlip = () => {
    window.print();
  };

  return (
    <div
      ref={posContainerRef}
      style={isFullScreen ? {
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'var(--bg-primary)',
        padding: '0.65rem',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      } : {}}
    >
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'minmax(450px, 1fr) 440px',
      gap: '1rem',
      minHeight: isFullScreen ? 'calc(100vh - 1.3rem)' : 'calc(100vh - 210px)',
      flex: isFullScreen ? 1 : undefined
    }}>
      
      {/* ── LEFT PANEL: CATALOG, BARCODE, QUICK-KEYS & SHORTCUTS ── */}
      <div className="content-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '1rem' }}>
        
        {/* Top POS Action Toolbar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.75rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.6rem' }}>
          
          {/* Row 1: Brand, Port Status, Parked, Z-Report, Sound & Shortcuts */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Zap size={16} color="#10b981" /> POS SPEED COUNTER
              </span>
              <span className="badge badge-success" style={{ fontSize: '0.65rem' }}>
                Direct BDS Engine
              </span>
            </div>

            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
              {/* Held Carts Badge Button */}
              <button
                type="button"
                onClick={() => setShowHeldCartsModal(true)}
                className={`btn btn-sm ${heldCarts.length > 0 ? 'btn-warning' : 'btn-ghost'}`}
                style={{ padding: '0.22rem 0.55rem', fontSize: '0.72rem', fontWeight: 700 }}
                title="Recall Suspended / Parked Bills (F6)"
              >
                <Pause size={12} style={{ marginRight: 3 }} />
                Parked ({heldCarts.length}) <kbd style={{ marginLeft: 3, opacity: 0.8, fontSize: '0.65rem' }}>F6</kbd>
              </button>

              {/* Daily Z-Report Button */}
              <button
                type="button"
                onClick={() => setShowZReportModal(true)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '0.22rem 0.55rem', fontSize: '0.72rem', fontWeight: 700 }}
                title="Shift Closing & Daily POS Cash Register (F9)"
              >
                <BarChart3 size={12} style={{ marginRight: 3 }} />
                Z-Report <kbd style={{ marginLeft: 3, opacity: 0.8, fontSize: '0.65rem' }}>F9</kbd>
              </button>

              {/* Sound Toggle */}
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  localStorage.setItem('pos_sound_enabled', String(next));
                  toast(next ? '🔊 POS Audio Feedback ON' : '🔇 Audio Feedback Muted');
                }}
                className="btn btn-ghost btn-sm"
                style={{ padding: '0.22rem 0.45rem', fontSize: '0.75rem' }}
                title={soundEnabled ? 'Mute Audio Beeps' : 'Enable Audio Beeps'}
              >
                {soundEnabled ? <Volume2 size={14} color="#10b981" /> : <VolumeX size={14} color="var(--text-tertiary)" />}
              </button>

              {/* Keyboard Shortcuts Cheat-Sheet */}
              <button
                type="button"
                onClick={() => setShowShortcutsModal(true)}
                className="btn btn-ghost btn-sm"
                style={{ padding: '0.22rem 0.45rem', fontSize: '0.75rem' }}
                title="Keyboard Shortcuts Guide"
              >
                <Keyboard size={14} color="var(--accent-primary)" />
              </button>

              {/* Full-Screen Toggle */}
              <button
                type="button"
                onClick={() => {
                  setIsFullScreen(prev => {
                    const next = !prev;
                    toast(next ? '⛶ Full-Screen POS Mode: ON (Esc or F11 to exit)' : 'Exited Full-Screen Mode');
                    return next;
                  });
                }}
                className="btn btn-ghost btn-sm"
                style={{
                  padding: '0.22rem 0.45rem',
                  fontSize: '0.75rem',
                  background: isFullScreen ? 'rgba(139,92,246,0.18)' : 'transparent',
                  border: isFullScreen ? '1px solid rgba(139,92,246,0.4)' : '1px solid transparent'
                }}
                title={isFullScreen ? 'Exit Full-Screen (F11 / Esc)' : 'Enter Full-Screen POS Mode (F11)'}
              >
                {isFullScreen
                  ? <Minimize2 size={14} color="#a78bfa" />
                  : <Maximize2 size={14} color="var(--text-tertiary)" />}
              </button>
            </div>
          </div>

          {/* Row 2: High-Speed Counter Operations Toolbar */}
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
            
            {/* 1. Continuous Scan Mode Toggle */}
            <button
              type="button"
              onClick={() => {
                const next = !continuousScanMode;
                setContinuousScanMode(next);
                toast(next ? '⚡ Continuous Scan Mode: ON (Hands-free barcode billing)' : 'Continuous Scan Mode: OFF');
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.25rem 0.55rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                borderRadius: 'var(--radius-sm)',
                border: continuousScanMode ? '1px solid #10b981' : '1px solid var(--border-subtle)',
                background: continuousScanMode ? 'rgba(16, 185, 129, 0.18)' : 'var(--bg-secondary)',
                color: continuousScanMode ? '#10b981' : 'var(--text-secondary)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Continuous Barcode / Weighing Scale Scan Mode without touching mouse (F3)"
            >
              <Zap size={12} color={continuousScanMode ? '#10b981' : 'var(--text-tertiary)'} />
              Auto-Scan: {continuousScanMode ? 'ON' : 'OFF'}
              <kbd style={{ fontSize: '0.62rem', background: 'rgba(0,0,0,0.2)', padding: '0.05rem 0.25rem', borderRadius: 3 }}>F3</kbd>
            </button>

            {/* 2. Direct RS-232 / USB Digital Weighing Scale */}
            <button
              type="button"
              onClick={() => setShowScaleModal(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.25rem 0.55rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                borderRadius: 'var(--radius-sm)',
                border: scaleConnected ? '1px solid #38bdf8' : '1px solid var(--border-subtle)',
                background: scaleConnected ? 'rgba(56, 189, 248, 0.15)' : 'var(--bg-secondary)',
                color: scaleConnected ? '#38bdf8' : 'var(--text-secondary)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Connect Digital Scale (RS-232 / USB Serial COM port or Simulator)"
            >
              <Scale size={12} color={scaleConnected ? '#38bdf8' : 'var(--text-tertiary)'} />
              {scaleConnected ? `Scale: ${liveWeight.toFixed(3)} KG` : 'Connect Scale'}
              {scaleConnected && (
                <span style={{ fontSize: '0.6rem', background: '#38bdf8', color: '#000', padding: '0 3px', borderRadius: 2, fontWeight: 900 }}>
                  {scaleStatus}
                </span>
              )}
            </button>

            {/* 3. Dual-Screen Customer Display with Dynamic UPI QR */}
            <button
              type="button"
              onClick={openCustomerDisplay}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.25rem 0.55rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                borderRadius: 'var(--radius-sm)',
                border: '1px solid rgba(168, 85, 247, 0.4)',
                background: 'rgba(168, 85, 247, 0.1)',
                color: '#c084fc',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Open Live Customer-Facing Display on Screen 2 with Real-Time Items and Dynamic UPI QR"
            >
              <Monitor size={12} color="#c084fc" />
              Customer Screen 2 ↗
            </button>

            {/* 4. Exchange / Return on Same Bill Toggle */}
            <button
              type="button"
              onClick={() => {
                const next = !isReturnMode;
                setIsReturnMode(next);
                toast(next ? '🔄 Return / Exchange Mode: ON (Items added will be negative returns)' : '✅ Normal Sale Mode: ON');
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.25rem 0.55rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                borderRadius: 'var(--radius-sm)',
                border: isReturnMode ? '1px solid #f59e0b' : '1px solid var(--border-subtle)',
                background: isReturnMode ? 'rgba(245, 158, 11, 0.2)' : 'var(--bg-secondary)',
                color: isReturnMode ? '#f59e0b' : 'var(--text-secondary)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Toggle Exchange / Return Mode (F7) - Adds negative lines on same invoice"
            >
              <Repeat size={12} color={isReturnMode ? '#f59e0b' : 'var(--text-tertiary)'} />
              {isReturnMode ? 'Mode: Return (-)' : 'Mode: Sale (+)'}
              <kbd style={{ fontSize: '0.62rem', background: 'rgba(0,0,0,0.2)', padding: '0.05rem 0.25rem', borderRadius: 3 }}>F7</kbd>
            </button>

          </div>

        </div>

        {/* Search Bar & Stock Filter */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Scan barcode or type name / code / HSN (F1)..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                className="input"
                style={{ width: '100%', paddingLeft: '2.25rem', fontSize: '0.88rem', fontWeight: 600 }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setInStockOnly(!inStockOnly)}
              className={`btn btn-sm ${inStockOnly ? 'btn-primary' : 'btn-secondary'}`}
              style={{ whiteSpace: 'nowrap', fontSize: '0.78rem' }}
            >
              <Package size={14} style={{ marginRight: 4 }} />
              {inStockOnly ? 'In-Stock' : 'All Items'}
            </button>
          </div>

          {/* Return Mode Banner Notification */}
          {isReturnMode && (
            <div style={{
              background: 'rgba(245, 158, 11, 0.15)',
              border: '1px dashed #f59e0b',
              borderRadius: 'var(--radius-sm)',
              padding: '0.4rem 0.65rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.74rem',
              color: '#f59e0b',
              fontWeight: 700
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Repeat size={13} />
                EXCHANGE / RETURN MODE ACTIVE: Items scanned or tapped will be added as negative return lines (-₹)
              </span>
              <button
                type="button"
                onClick={() => setIsReturnMode(false)}
                className="btn btn-ghost btn-sm"
                style={{ padding: '0.1rem 0.4rem', fontSize: '0.68rem', color: '#f59e0b', textDecoration: 'underline' }}
              >
                Switch to Normal Sale (F7)
              </button>
            </div>
          )}

          {/* Weighing Scale Live Indicator */}
          {scaleConnected && (
            <div style={{
              background: 'rgba(56, 189, 248, 0.12)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              borderRadius: 'var(--radius-sm)',
              padding: '0.35rem 0.65rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.74rem',
              color: '#38bdf8',
              fontWeight: 700
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Scale size={13} />
                Live Scale Reading: <strong style={{ fontSize: '0.85rem', color: '#fff' }}>{liveWeight.toFixed(3)} KG</strong> ({scaleStatus})
                <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', fontWeight: 500 }}>Auto-fills qty for KG, LTR, GM, BAG</span>
              </span>
              <div style={{ display: 'flex', gap: '0.3rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    setTareWeight(prev => prev + liveWeight);
                    setLiveWeight(0);
                    toast.success('Scale Zeroed / Tared!');
                  }}
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '0.1rem 0.35rem', fontSize: '0.65rem', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.4)' }}
                >
                  Tare
                </button>
                <button
                  type="button"
                  onClick={() => setShowScaleModal(true)}
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '0.1rem 0.35rem', fontSize: '0.65rem', color: 'var(--text-secondary)' }}
                >
                  Adjust
                </button>
              </div>
            </div>
          )}

          {/* Fast-Keys Bar (Top 8 In-Stock Staple Items) */}
          {fastKeysItems.length > 0 && !searchQuery && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', overflowX: 'auto', paddingBottom: '0.15rem' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--accent-warning)', whiteSpace: 'nowrap' }}>
                ⭐ FAST-KEYS:
              </span>
              {fastKeysItems.map(fItem => (
                <button
                  key={fItem.itemCode}
                  type="button"
                  onClick={() => handleItemClick(fItem)}
                  style={{
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '0.2rem 0.5rem',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    color: 'var(--text-secondary)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent-primary)'; e.currentTarget.style.color = '#fff'; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
                >
                  {fItem.name.slice(0, 14)} • ₹{getItemPrice(fItem, activePriceList)}
                </button>
              ))}
            </div>
          )}

          {/* Category Filter Pills */}
          <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', paddingBottom: '0.2rem' }}>
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className={`btn btn-sm ${selectedCategory === 'ALL' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ fontSize: '0.74rem', borderRadius: '999px', padding: '0.2rem 0.65rem', whiteSpace: 'nowrap' }}
            >
              All ({items.length})
            </button>
            {categories.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`btn btn-sm ${selectedCategory === cat ? 'btn-primary' : 'btn-ghost'}`}
                style={{ fontSize: '0.74rem', borderRadius: '999px', padding: '0.2rem 0.65rem', whiteSpace: 'nowrap' }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: '0.75rem',
          alignContent: 'start',
          paddingRight: '0.25rem'
        }}>
          {filteredCatalog.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', padding: '4rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
              <Package size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
              <p style={{ margin: 0, fontWeight: 600 }}>No matching items found</p>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem' }}>Try clearing the search or category filter</p>
            </div>
          ) : (
            filteredCatalog.map(it => {
              const stock = getItemStock(it);
              const price = getItemPrice(it, activePriceList);
              const isOut = stock <= 0;
              const hasMultipleBatches = Array.isArray(it.batches) && it.batches.length > 1;

              return (
                <div
                  key={it.itemCode}
                  onClick={() => handleItemClick(it)}
                  style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.75rem',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    transition: 'all 0.15s ease',
                    position: 'relative',
                    userSelect: 'none'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--accent-primary)';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-subtle)';
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.25rem', marginBottom: '0.25rem' }}>
                      <span className={`badge ${isOut ? 'badge-danger' : stock < 10 ? 'badge-warning' : 'badge-success'}`} style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem', fontWeight: 700 }}>
                        {isOut ? 'Out of stock' : `${stock} ${it.unit || 'PCS'}`}
                      </span>
                      {hasMultipleBatches && (
                        <span style={{ fontSize: '0.62rem', background: 'rgba(99, 102, 241, 0.15)', color: 'var(--accent-primary)', padding: '0.1rem 0.35rem', borderRadius: 4, fontWeight: 700 }}>
                          {it.batches.length} Batches
                        </span>
                      )}
                    </div>

                    <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                      {it.name}
                    </h4>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '0.4rem' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem' }}>
                      <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--accent-success)' }}>
                        ₹{price.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
                      </span>
                      <span style={{ fontSize: '0.65rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                        {activePriceList === 'WHOLESALE' ? 'W/S' : activePriceList === 'RETAIL' ? 'RET' : activePriceList === 'MRP' ? 'MRP' : 'STD'}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                      /{it.unit || 'PCS'}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

      </div>

      {/* ── RIGHT PANEL: SPEED CART, CUSTOMER, DYNAMIC UPI & CHECKOUT ── */}
      <div className="content-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
        
        {/* Customer Header Bar */}
        <div style={{ padding: '0.75rem 1rem', borderBottom: 'var(--border-subtle)', background: 'var(--bg-secondary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Customer (F2)
            </span>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              {/* Selected customer chip */}
              {selectedParty ? (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                  fontSize: '0.72rem', fontWeight: 700,
                  background: 'rgba(16,185,129,0.15)', color: '#10b981',
                  border: '1px solid rgba(16,185,129,0.4)',
                  padding: '0.15rem 0.5rem', borderRadius: '999px'
                }}>
                  <CheckCircle2 size={11} />
                  {selectedParty.name}
                </span>
              ) : (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                  fontSize: '0.72rem', fontWeight: 700,
                  background: 'rgba(99,102,241,0.12)', color: '#818cf8',
                  border: '1px solid rgba(99,102,241,0.3)',
                  padding: '0.15rem 0.5rem', borderRadius: '999px'
                }}>
                  <User size={11} />
                  Walk-in CASH
                </span>
              )}
              {/* Clear customer button */}
              {(selectedParty || partySearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedParty(null);
                    setPartySearch('');
                    setCustomerMobile('');
                    applyPriceList('RETAIL', 'Cleared — Walk-in CASH mode');
                  }}
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '0.15rem 0.4rem', fontSize: '0.68rem', color: 'var(--text-tertiary)' }}
                  title="Clear customer selection"
                >
                  <X size={11} /> Clear
                </button>
              )}
            </div>
          </div>

          {/* Price List Option Selector */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.4rem',
            padding: '0.35rem 0.6rem',
            background: 'var(--bg-tertiary)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-subtle)',
            marginBottom: '0.5rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <Tag size={12} style={{ color: 'var(--accent-primary)' }} />
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Price List (F5):
              </span>
              {selectedParty && (
                <span style={{ fontSize: '0.66rem', color: 'var(--accent-info)', fontWeight: 600 }}>
                  ({selectedParty.parentGrp || 'Debtor'})
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.2rem' }}>
              {[
                { id: 'STANDARD', label: 'Standard', desc: 'Sale Price' },
                { id: 'WHOLESALE', label: 'Wholesale', desc: 'Trade Rate' },
                { id: 'RETAIL', label: 'Retail', desc: 'Counter MRP' },
                { id: 'MRP', label: 'MRP', desc: 'Max Retail' }
              ].map(pl => {
                const isSelected = activePriceList === pl.id;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => applyPriceList(pl.id)}
                    style={{
                      padding: '0.2rem 0.45rem',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      background: isSelected ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                      color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                      transition: 'all 0.15s ease'
                    }}
                    title={`${pl.label} - ${pl.desc} (F4 to cycle)`}
                  >
                    {pl.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Always show the full customer search — works for both walk-in and saved party */}
          <div style={{ position: 'relative' }}>
              {/* Search input with icon */}
              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: selectedParty ? '#10b981' : 'var(--text-tertiary)', zIndex: 1 }} />
                {selectedParty && (
                  <CheckCircle2 size={13} style={{ position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)', color: '#10b981', zIndex: 1 }} />
                )}
                <input
                  ref={partyInputRef}
                  type="text"
                  id="pos-customer-search"
                  placeholder={selectedParty ? `${selectedParty.isWalkInCustomer ? '🚶' : '🏢'} ${selectedParty.name}` : 'Search any customer by name, mobile, or GST (F2)...'}
                  value={partySearch}
                  autoComplete="off"
                  onFocus={() => { setShowPartyDropdown(true); setPartyDropdownHighlight(-1); }}
                  onChange={e => {
                    setPartySearch(e.target.value);
                    setSelectedParty(null);
                    setShowPartyDropdown(true);
                    setPartyDropdownHighlight(-1);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setShowPartyDropdown(true);
                      setPartyDropdownHighlight(h => Math.min(h + 1, filteredAccounts.length - 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setPartyDropdownHighlight(h => Math.max(h - 1, 0));
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      const target = partyDropdownHighlight >= 0 ? filteredAccounts[partyDropdownHighlight] : (filteredAccounts.length === 1 ? filteredAccounts[0] : null);
                      if (target) {
                        handleSelectCustomer(target);
                      } else if (partySearch.trim()) {
                        handleSelectCustomWalkin(partySearch.trim());
                      }
                    } else if (e.key === 'Escape') {
                      setShowPartyDropdown(false);
                      setPartyDropdownHighlight(-1);
                    }
                  }}
                  onBlur={() => setTimeout(() => { setShowPartyDropdown(false); setPartyDropdownHighlight(-1); }, 200)}
                  className="input"
                  style={{
                    width: '100%',
                    paddingLeft: '2rem',
                    paddingRight: selectedParty ? '2rem' : '0.75rem',
                    fontSize: '0.84rem',
                    fontWeight: selectedParty ? 700 : 400,
                    border: selectedParty ? '1px solid rgba(16,185,129,0.5)' : undefined,
                    background: selectedParty ? 'rgba(16,185,129,0.06)' : undefined,
                    transition: 'all 0.15s ease'
                  }}
                />
              </div>

              {/* Rich Suggestion Dropdown with Full Customer Base (Saved + Walk-in POS) */}
              {showPartyDropdown && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  zIndex: 500,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  maxHeight: isFullScreen ? '360px' : '280px',
                  overflowY: 'auto',
                  marginTop: '0.3rem',
                  boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
                  backdropFilter: 'blur(12px)'
                }}>
                  {/* Category Filter Tabs Header */}
                  <div style={{
                    padding: '0.4rem 0.6rem',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: 'var(--text-tertiary)',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    background: 'rgba(0,0,0,0.2)',
                    flexWrap: 'wrap',
                    gap: '0.3rem'
                  }}>
                    <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                      {[
                        { id: 'ALL', label: `All (${fullCustomerBase.length})` },
                        { id: 'SAVED', label: `🏢 Saved (${(accounts || []).length})` },
                        { id: 'WALKIN', label: `🚶 Walk-in POS (${(posWalkinCustomers || []).length})` }
                      ].map(tab => {
                        const isTabActive = customerFilterTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setCustomerFilterTab(tab.id);
                              setPartyDropdownHighlight(-1);
                            }}
                            style={{
                              padding: '0.15rem 0.45rem',
                              borderRadius: '999px',
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              border: isTabActive ? '1px solid var(--accent-primary)' : '1px solid transparent',
                              background: isTabActive ? 'rgba(99,102,241,0.2)' : 'rgba(255,255,255,0.04)',
                              color: isTabActive ? '#818cf8' : 'var(--text-secondary)'
                            }}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                    <span style={{ color: 'rgba(99,102,241,0.8)', fontSize: '0.63rem' }}>↑↓ Navigate · Enter Select</span>
                  </div>

                  {/* Quick-add typed customer if not exact match */}
                  {partySearch.trim() && !filteredAccounts.some(c => (c.name || '').toLowerCase() === partySearch.trim().toLowerCase()) && (
                    <div
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectCustomWalkin(partySearch.trim());
                      }}
                      style={{
                        padding: '0.45rem 0.75rem',
                        background: 'rgba(99,102,241,0.08)',
                        borderBottom: '1px solid rgba(99,102,241,0.2)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.76rem',
                        color: '#818cf8',
                        fontWeight: 700
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <UserPlus size={12} color="#818cf8" />
                        Use "{partySearch.trim()}" as Walk-in Customer
                      </span>
                      <span style={{ fontSize: '0.63rem', color: 'var(--text-tertiary)', background: 'rgba(255,255,255,0.06)', padding: '0.1rem 0.35rem', borderRadius: 4 }}>
                        Enter ↵
                      </span>
                    </div>
                  )}

                  {filteredAccounts.length === 0 ? (
                    <div style={{ padding: '1rem', textAlign: 'center' }}>
                      <div style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', marginBottom: '0.5rem' }}>
                        No customer found for "{partySearch}"
                      </div>
                      {partySearch.trim() && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectCustomWalkin(partySearch.trim());
                          }}
                          className="btn btn-sm"
                          style={{
                            background: 'rgba(99,102,241,0.18)',
                            border: '1px solid rgba(99,102,241,0.35)',
                            color: '#818cf8',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            padding: '0.25rem 0.6rem'
                          }}
                        >
                          <UserPlus size={12} /> Use as Walk-in Customer
                        </button>
                      )}
                    </div>
                  ) : filteredAccounts.map((p, idx) => {
                    const isHighlighted = idx === partyDropdownHighlight;
                    const isWalkin = Boolean(p.isWalkInCustomer);
                    const balance = parseFloat(p.closingBalance || p.outstandingAmt || p.balance || 0);
                    const hasBalance = !isWalkin && Math.abs(balance) > 0.5;
                    const plLabel = p.defaultPriceList || p.priceList || (isWalkin ? 'RETAIL' : 'STANDARD');
                    const plColor = plLabel === 'WHOLESALE' ? '#f59e0b' : plLabel === 'MRP' ? '#ef4444' : plLabel === 'RETAIL' ? '#8b5cf6' : '#10b981';
                    const nameStr = p.name || '';
                    const mobStr = p.mobileNo || p.mobile || p.phone || '';
                    const q = partySearch.trim().toLowerCase();
                    const nameMatchIdx = q ? nameStr.toLowerCase().indexOf(q) : -1;
                    const mobMatchIdx = q && mobStr ? mobStr.indexOf(q) : -1;

                    return (
                      <div
                        key={p.masterCode || p.id || `cust_${idx}`}
                        onMouseDown={() => handleSelectCustomer(p)}
                        onMouseEnter={() => setPartyDropdownHighlight(idx)}
                        style={{
                          padding: '0.5rem 0.75rem',
                          cursor: 'pointer',
                          borderBottom: '1px solid rgba(255,255,255,0.04)',
                          background: isHighlighted ? 'rgba(99,102,241,0.14)' : 'transparent',
                          borderLeft: isHighlighted ? '2px solid #6366f1' : '2px solid transparent',
                          transition: 'all 0.07s ease'
                        }}
                      >
                        {/* Row 1: Name + Badges */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.22rem' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.86rem', color: isHighlighted ? '#818cf8' : 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            {isWalkin ? (
                              <span style={{
                                fontSize: '0.6rem',
                                fontWeight: 800,
                                padding: '0.05rem 0.35rem',
                                borderRadius: '999px',
                                background: 'rgba(6,182,212,0.15)',
                                color: '#22d3ee',
                                border: '1px solid rgba(6,182,212,0.35)'
                              }}>
                                🚶 WALK-IN
                              </span>
                            ) : (
                              <span style={{
                                fontSize: '0.6rem',
                                fontWeight: 800,
                                padding: '0.05rem 0.35rem',
                                borderRadius: '999px',
                                background: 'rgba(99,102,241,0.12)',
                                color: '#818cf8',
                                border: '1px solid rgba(99,102,241,0.3)'
                              }}>
                                🏢 SAVED
                              </span>
                            )}
                            {nameMatchIdx >= 0 ? (
                              <span>
                                {nameStr.slice(0, nameMatchIdx)}
                                <mark style={{ background: 'rgba(99,102,241,0.32)', color: 'inherit', borderRadius: 2, padding: '0 2px' }}>
                                  {nameStr.slice(nameMatchIdx, nameMatchIdx + q.length)}
                                </mark>
                                {nameStr.slice(nameMatchIdx + q.length)}
                              </span>
                            ) : nameStr}
                          </span>
                          <span style={{
                            fontSize: '0.63rem',
                            fontWeight: 800,
                            padding: '0.07rem 0.38rem',
                            borderRadius: '999px',
                            background: `${plColor}22`,
                            color: plColor,
                            border: `1px solid ${plColor}55`,
                            letterSpacing: '0.04em',
                            flexShrink: 0,
                            marginLeft: '0.5rem'
                          }}>{plLabel}</span>
                        </div>

                        {/* Row 2: Mobile + Details */}
                        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', fontSize: '0.71rem', color: 'var(--text-tertiary)', flexWrap: 'wrap' }}>
                          {mobStr && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                              <Phone size={10} color="#10b981" />
                              <span style={{ fontWeight: 700, color: mobMatchIdx >= 0 ? '#10b981' : 'var(--text-secondary)' }}>
                                {mobMatchIdx >= 0 ? (
                                  <>
                                    {mobStr.slice(0, mobMatchIdx)}
                                    <mark style={{ background: 'rgba(16,185,129,0.3)', color: 'inherit', borderRadius: 2, padding: '0 1px' }}>
                                      {mobStr.slice(mobMatchIdx, mobMatchIdx + q.length)}
                                    </mark>
                                    {mobStr.slice(mobMatchIdx + q.length)}
                                  </>
                                ) : mobStr}
                              </span>
                            </span>
                          )}

                          {isWalkin && p.totalBills > 0 && (
                            <span style={{ color: 'var(--text-tertiary)' }}>
                              Bills: {p.totalBills}
                            </span>
                          )}

                          {!isWalkin && p.parentGrp && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.18rem' }}>
                              <Building2 size={9} />
                              {p.parentGrp}
                            </span>
                          )}

                          {!isWalkin && p.gstNo && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.18rem', color: '#6366f1', fontWeight: 600 }}>
                              <ShieldCheck size={9} color="#6366f1" />
                              {p.gstNo}
                            </span>
                          )}

                          {hasBalance && (
                            <span style={{
                              marginLeft: 'auto',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.18rem',
                              fontWeight: 700,
                              color: balance > 0 ? '#f87171' : '#34d399',
                              background: balance > 0 ? 'rgba(239,68,68,0.1)' : 'rgba(52,211,153,0.1)',
                              padding: '0.05rem 0.3rem',
                              borderRadius: '999px'
                            }}>
                              <IndianRupee size={9} />
                              {balance > 0 ? `Dr ${Math.abs(balance).toLocaleString('en-IN')}` : `Cr ${Math.abs(balance).toLocaleString('en-IN')}`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          {/* Phone field always visible below */}
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.4rem' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Phone size={13} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: selectedParty?.mobileNo ? '#10b981' : 'var(--text-tertiary)' }} />
              <input
                type="tel"
                placeholder={selectedParty ? `📞 ${selectedParty.mobileNo || 'No phone on record'}` : 'Customer phone (optional — for WhatsApp receipt)...'}
                value={customerMobile}
                onChange={e => setCustomerMobile(e.target.value)}
                className="input"
                style={{
                  width: '100%',
                  paddingLeft: '1.75rem',
                  fontSize: '0.8rem',
                  background: selectedParty?.mobileNo && !customerMobile ? 'rgba(16,185,129,0.04)' : undefined
                }}
              />
            </div>
            {selectedParty?.masterCode && (
              <button
                type="button"
                onClick={() => setShowPartyLedgerModal(true)}
                className="btn btn-secondary btn-sm"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: '0.74rem',
                  padding: '0.4rem 0.65rem',
                  color: '#818cf8',
                  borderColor: 'rgba(99, 102, 241, 0.4)',
                  whiteSpace: 'nowrap'
                }}
                title="View customer ledger balance & recent transactions"
              >
                <Eye size={12} />
                <span>Ledger</span>
              </button>
            )}
          </div>

        </div>

        {/* Cart Line Items (Scrollable) */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '0.65rem 0.85rem' }}>
          {cart.length === 0 ? (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
              <ShoppingCart size={38} style={{ margin: '0 auto 0.75rem', opacity: 0.3 }} />
              <p style={{ margin: 0, fontWeight: 600, fontSize: '0.88rem' }}>Cart is currently empty</p>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.76rem' }}>Tap products or scan barcode (F1) to add</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {cart.map(line => (
                <div
                  key={line.id}
                  style={{
                    background: line.isReturn ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-secondary)',
                    border: line.isReturn ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.55rem 0.7rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <button
                        type="button"
                        onClick={() => toggleLineReturn(line.id)}
                        style={{
                          fontSize: '0.62rem',
                          fontWeight: 800,
                          padding: '0.1rem 0.35rem',
                          borderRadius: 3,
                          cursor: 'pointer',
                          border: line.isReturn ? '1px solid #ef4444' : '1px solid var(--border-subtle)',
                          background: line.isReturn ? '#ef4444' : 'var(--bg-tertiary)',
                          color: line.isReturn ? '#fff' : 'var(--text-tertiary)'
                        }}
                        title="Click to toggle between Regular Sale (+) and Return Line (-)"
                      >
                        {line.isReturn ? '🔄 RETURN' : '+ SALE'}
                      </button>
                      <span style={{
                        fontWeight: 600,
                        fontSize: '0.82rem',
                        color: line.isReturn ? '#f87171' : 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {line.name}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: 3, fontSize: '0.7rem', color: 'var(--text-tertiary)', flexWrap: 'wrap' }}>
                      <span>₹{line.price} /{line.unit}</span>
                      {line.batchNumber && (
                        <span style={{ color: 'var(--accent-primary)', fontWeight: 700 }}>
                          📦 B: {line.batchNumber}
                        </span>
                      )}
                      {line.expiryDate && (
                        <span style={{ 
                          fontSize: '0.68rem', 
                          fontWeight: 600,
                          padding: '0.1rem 0.35rem',
                          borderRadius: 3,
                          background: new Date(line.expiryDate) < new Date() ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                          color: new Date(line.expiryDate) < new Date() ? '#ef4444' : '#10b981'
                        }}>
                          Exp: {new Date(line.expiryDate).toLocaleDateString('en-IN')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quantity Steppers */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <button
                      type="button"
                      onClick={() => updateQuantity(line.id, -1)}
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 4,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-tertiary)',
                        color: 'var(--text-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <Minus size={11} />
                    </button>
                    <input
                      type="number"
                      step="any"
                      min="0.001"
                      value={line.qty}
                      onChange={e => setLineQuantity(line.id, e.target.value)}
                      style={{
                        width: 44,
                        textAlign: 'center',
                        background: 'transparent',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 4,
                        color: 'var(--text-primary)',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        padding: '0.15rem'
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => updateQuantity(line.id, 1)}
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 4,
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-tertiary)',
                        color: 'var(--text-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <Plus size={11} />
                    </button>
                  </div>

                  {/* Line Total */}
                  <div style={{
                    width: 76,
                    textAlign: 'right',
                    fontWeight: 800,
                    fontSize: '0.85rem',
                    color: line.isReturn ? '#ef4444' : 'var(--text-primary)'
                  }}>
                    {line.isReturn ? `-₹${Math.abs(line.amount).toFixed(2)}` : `₹${line.amount.toFixed(2)}`}
                  </div>

                  {/* Delete Button */}
                  <button
                    type="button"
                    onClick={() => removeFromCart(line.id)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: 2 }}
                    title="Remove item"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Cart Summary, Discounts, Tender & Checkout */}
        <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderTop: 'var(--border-subtle)' }}>
          
          {/* Subtotal & Cart Park / Hold Action */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem', fontSize: '0.8rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>
              Subtotal ({totalItemsCount} items{returnItemsCount > 0 ? `, ${returnItemsCount} returned` : ''}):
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontWeight: 700, color: subtotal < 0 ? '#ef4444' : 'var(--text-primary)' }}>
                ₹{subtotal.toFixed(2)}
              </span>
              <button
                type="button"
                onClick={handleHoldCart}
                disabled={cart.length === 0}
                className="btn btn-ghost btn-sm"
                style={{ fontSize: '0.68rem', padding: '0.15rem 0.45rem', color: 'var(--accent-warning)', border: '1px dashed var(--accent-warning)' }}
                title="Park / Suspend current bill on hold (F4)"
              >
                <Pause size={10} style={{ marginRight: 2 }} /> Park (F4)
              </button>
            </div>
          </div>

          {/* Discount Section with % / ₹ Toggle & Quick Presets */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginBottom: '0.6rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Discount (F8):</span>
                <div style={{ display: 'inline-flex', borderRadius: 4, overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => setDiscountType('FLAT')}
                    style={{
                      background: discountType === 'FLAT' ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                      color: discountType === 'FLAT' ? '#fff' : 'var(--text-tertiary)',
                      border: 'none',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      padding: '0.15rem 0.35rem',
                      cursor: 'pointer'
                    }}
                  >
                    ₹
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiscountType('PERCENT')}
                    style={{
                      background: discountType === 'PERCENT' ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                      color: discountType === 'PERCENT' ? '#fff' : 'var(--text-tertiary)',
                      border: 'none',
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      padding: '0.15rem 0.35rem',
                      cursor: 'pointer'
                    }}
                  >
                    %
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <input
                  ref={discountInputRef}
                  type="number"
                  min="0"
                  placeholder="0"
                  value={discountValue || ''}
                  onChange={e => setDiscountValue(parseFloat(e.target.value) || 0)}
                  style={{
                    width: 75,
                    textAlign: 'right',
                    padding: '0.2rem 0.4rem',
                    fontSize: '0.8rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    fontWeight: 700
                  }}
                />
                {calculatedDiscountAmt > 0 && (
                  <span style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 700 }}>
                    (-₹{calculatedDiscountAmt.toFixed(0)})
                  </span>
                )}
              </div>
            </div>

            {/* Quick Discount Presets */}
            <div style={{ display: 'flex', gap: '0.25rem', justifyContent: 'flex-end' }}>
              {[
                { label: '2%', type: 'PERCENT', val: 2 },
                { label: '5%', type: 'PERCENT', val: 5 },
                { label: '10%', type: 'PERCENT', val: 10 },
                { label: '₹50', type: 'FLAT', val: 50 },
                { label: 'Clear', type: 'FLAT', val: 0 }
              ].map(p => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setDiscountType(p.type);
                    setDiscountValue(p.val);
                  }}
                  style={{
                    fontSize: '0.65rem',
                    padding: '0.1rem 0.35rem',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 3,
                    color: p.val === 0 ? 'var(--text-tertiary)' : 'var(--accent-primary)',
                    cursor: 'pointer'
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grand Total Banner (With Net Refund Support) */}
          <div style={{
            background: isRefundDue
              ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.15) 0%, rgba(185, 28, 28, 0.05) 100%)'
              : 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.05) 100%)',
            border: isRefundDue ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '0.65rem 0.85rem',
            marginBottom: '0.65rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div>
              <span style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: isRefundDue ? '#ef4444' : '#10b981', fontWeight: 700, display: 'block' }}>
                {isRefundDue ? '⚠️ Refund Due to Customer' : 'Total Payable'}
              </span>
              <span style={{ fontSize: '1.45rem', fontWeight: 900, color: isRefundDue ? '#ef4444' : '#10b981', lineHeight: 1 }}>
                {isRefundDue ? `-₹${Math.abs(payableAmount).toFixed(2)}` : `₹${payableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              </span>
            </div>

            {cart.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="btn btn-ghost btn-sm"
                style={{ fontSize: '0.68rem', color: 'var(--accent-danger)' }}
              >
                Clear Cart
              </button>
            )}
          </div>

          {/* Payment Tender Modes Header & Single vs Multi-Tender Split Toggle */}
          <div style={{ marginBottom: '0.65rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Payment Tender:
              </span>
              <div style={{ display: 'flex', gap: '0.2rem' }}>
                <button
                  type="button"
                  onClick={() => setIsSplitPayment(false)}
                  style={{
                    padding: '0.15rem 0.45rem',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: !isSplitPayment ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    background: !isSplitPayment ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                    color: !isSplitPayment ? '#ffffff' : 'var(--text-secondary)'
                  }}
                >
                  Single Mode
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsSplitPayment(true);
                    if (splitTotal === 0 && payableAmount > 0) {
                      setSplitAmounts(prev => ({ ...prev, cash: payableAmount.toString() }));
                    }
                  }}
                  style={{
                    padding: '0.15rem 0.45rem',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: isSplitPayment ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    background: isSplitPayment ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                    color: isSplitPayment ? '#ffffff' : 'var(--text-secondary)'
                  }}
                >
                  💳 Split Tender
                </button>
              </div>
            </div>

            {/* A: SINGLE MODE PAYMENT TENDER GRID */}
            {!isSplitPayment ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.35rem' }}>
                {[
                  { id: 'CASH', label: 'Cash', icon: <DollarSign size={13} /> },
                  { id: 'UPI', label: 'UPI / QR', icon: <QrCode size={13} /> },
                  { id: 'CARD', label: 'Card', icon: <CreditCard size={13} /> },
                  { id: 'CREDIT', label: 'Credit', icon: <Wallet size={13} /> }
                ].map(mode => {
                  const isSelected = paymentMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setPaymentMode(mode.id);
                        if (mode.id === 'CASH') setCashTendered(payableAmount.toString());
                      }}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '0.2rem',
                        padding: '0.4rem 0.2rem',
                        borderRadius: 'var(--radius-sm)',
                        border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        background: isSelected ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-tertiary)',
                        color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {mode.icon}
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              /* B: MULTI-TENDER PAYMENT SPLIT (SINGLE INVOICE) */
              <div style={{
                background: 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                padding: '0.55rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', fontWeight: 700 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>MULTI-TENDER SPLIT ALLOCATION:</span>
                  <span style={{ color: Math.abs(splitRemaining) <= 0.05 ? '#10b981' : '#f59e0b', fontWeight: 800 }}>
                    {Math.abs(splitRemaining) <= 0.05 ? '✓ 100% Settled' : `₹${Math.abs(splitRemaining).toFixed(2)} ${splitRemaining > 0 ? 'Remaining' : 'Over'}`}
                  </span>
                </div>

                {/* Cash Row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span style={{ width: 62, fontSize: '0.72rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 3, color: '#10b981' }}>
                    <DollarSign size={12} /> Cash
                  </span>
                  <input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={splitAmounts.cash}
                    onChange={e => setSplitAmounts(prev => ({ ...prev, cash: e.target.value }))}
                    className="input"
                    style={{ flex: 1, padding: '0.2rem 0.4rem', fontSize: '0.78rem', textAlign: 'right', fontWeight: 700 }}
                  />
                  <button
                    type="button"
                    onClick={() => autoFillSplit('cash')}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.65rem', padding: '0.15rem 0.35rem', color: '#10b981' }}
                    title="Fill remaining balance into Cash"
                  >
                    Auto
                  </button>
                </div>

                {/* UPI Row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span style={{ width: 62, fontSize: '0.72rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 3, color: '#38bdf8' }}>
                    <QrCode size={12} /> UPI
                  </span>
                  <input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={splitAmounts.upi}
                    onChange={e => setSplitAmounts(prev => ({ ...prev, upi: e.target.value }))}
                    className="input"
                    style={{ flex: 1, padding: '0.2rem 0.4rem', fontSize: '0.78rem', textAlign: 'right', fontWeight: 700 }}
                  />
                  <button
                    type="button"
                    onClick={() => autoFillSplit('upi')}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.65rem', padding: '0.15rem 0.35rem', color: '#38bdf8' }}
                    title="Fill remaining balance into UPI"
                  >
                    Auto
                  </button>
                </div>

                {/* Card Row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span style={{ width: 62, fontSize: '0.72rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 3, color: '#a855f7' }}>
                    <CreditCard size={12} /> Card
                  </span>
                  <input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={splitAmounts.card}
                    onChange={e => setSplitAmounts(prev => ({ ...prev, card: e.target.value }))}
                    className="input"
                    style={{ flex: 1, padding: '0.2rem 0.4rem', fontSize: '0.78rem', textAlign: 'right', fontWeight: 700 }}
                  />
                  <button
                    type="button"
                    onClick={() => autoFillSplit('card')}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.65rem', padding: '0.15rem 0.35rem', color: '#a855f7' }}
                    title="Fill remaining balance into Card"
                  >
                    Auto
                  </button>
                </div>

                {/* Credit (Khata) Row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span style={{ width: 62, fontSize: '0.72rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 3, color: '#f59e0b' }}>
                    <Wallet size={12} /> Khata
                  </span>
                  <input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={splitAmounts.credit}
                    onChange={e => setSplitAmounts(prev => ({ ...prev, credit: e.target.value }))}
                    className="input"
                    style={{ flex: 1, padding: '0.2rem 0.4rem', fontSize: '0.78rem', textAlign: 'right', fontWeight: 700 }}
                  />
                  <button
                    type="button"
                    onClick={() => autoFillSplit('credit')}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: '0.65rem', padding: '0.15rem 0.35rem', color: '#f59e0b' }}
                    title="Fill remaining balance into Customer Khata / Credit"
                  >
                    Auto
                  </button>
                </div>

                {/* Dynamic QR snippet if UPI split portion is active */}
                {parseFloat(splitAmounts.upi) > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', background: '#090d16', padding: '0.45rem', borderRadius: 6, border: '1px solid rgba(56, 189, 248, 0.3)', marginTop: 2 }}>
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=70x70&data=${encodeURIComponent(
                        `upi://pay?pa=${merchantUpiVpa}&pn=${encodeURIComponent(selectedCompany?.name || 'BusySync POS')}&am=${(parseFloat(splitAmounts.upi) || 0).toFixed(2)}&cu=INR&tn=POS-Split`
                      )}`}
                      alt="Split UPI QR"
                      style={{ width: 48, height: 48, background: '#fff', padding: 2, borderRadius: 4 }}
                    />
                    <div style={{ fontSize: '0.72rem', color: '#38bdf8' }}>
                      <strong>UPI Portion: ₹{(parseFloat(splitAmounts.upi) || 0).toFixed(2)}</strong>
                      <div style={{ fontSize: '0.64rem', color: 'var(--text-tertiary)' }}>Live QR auto-synced to Screen 2</div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Dynamic UPI QR Code View when UPI is selected in Single Mode */}
          {!isSplitPayment && paymentMode === 'UPI' && (
            <div style={{
              background: '#090d16',
              border: '1px solid rgba(99, 102, 241, 0.35)',
              borderRadius: 'var(--radius-md)',
              padding: '0.75rem',
              marginBottom: '0.65rem',
              display: 'flex',
              gap: '0.85rem',
              alignItems: 'center'
            }}>
              <div style={{ background: '#fff', padding: 4, borderRadius: 6, display: 'flex' }}>
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${encodeURIComponent(
                    `upi://pay?pa=${merchantUpiVpa}&pn=${encodeURIComponent(selectedCompany?.name || 'BusySync POS')}&am=${payableAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent('POS' + (selectedParty?.name ? '-' + selectedParty.name.slice(0, 10) : ''))}`
                  )}`}
                  alt="Dynamic UPI QR"
                  style={{ width: 95, height: 95, display: 'block' }}
                />
              </div>

              <div style={{ flex: 1, minWidth: 0, fontSize: '0.75rem' }}>
                <div style={{ color: '#38bdf8', fontWeight: 800, fontSize: '0.82rem', marginBottom: 2 }}>
                  ⚡ Scan to Pay ₹{payableAmount.toFixed(2)}
                </div>
                <div style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem', marginBottom: 4 }}>
                  PhonePe, GPay, Paytm, BHIM (Live on Screen 2)
                </div>

                {!editingUpiVpa ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span style={{ color: '#fff', fontWeight: 600, fontSize: '0.7rem' }}>VPA: {merchantUpiVpa}</span>
                    <button
                      type="button"
                      onClick={() => { setTempUpiVpa(merchantUpiVpa); setEditingUpiVpa(true); }}
                      style={{ background: 'transparent', border: 'none', color: '#818cf8', cursor: 'pointer', padding: 0 }}
                      title="Edit UPI VPA"
                    >
                      <Edit2 size={11} />
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: '0.2rem', marginTop: 2 }}>
                    <input
                      type="text"
                      value={tempUpiVpa}
                      onChange={e => setTempUpiVpa(e.target.value)}
                      style={{ width: '100%', fontSize: '0.7rem', padding: '0.15rem 0.35rem', borderRadius: 4, border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', color: '#fff' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMerchantUpiVpa(tempUpiVpa);
                        localStorage.setItem('pos_upi_vpa', tempUpiVpa);
                        setEditingUpiVpa(false);
                        toast.success('UPI ID updated');
                      }}
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: '0.65rem', padding: '0.15rem 0.4rem' }}
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Cash Tender & Change Returned Calculator in Single Mode */}
          {!isSplitPayment && paymentMode === 'CASH' && (
            <div style={{ marginBottom: '0.65rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.35rem' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Cash Received:</span>
                <input
                  type="number"
                  placeholder="0.00"
                  value={cashTendered}
                  onChange={e => setCashTendered(e.target.value)}
                  style={{
                    flex: 1,
                    textAlign: 'right',
                    padding: '0.25rem 0.5rem',
                    fontSize: '0.85rem',
                    fontWeight: 800,
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)'
                  }}
                />
              </div>

              {/* Quick Cash Increment Buttons */}
              <div style={{ display: 'flex', gap: '0.3rem', overflowX: 'auto', marginBottom: '0.35rem' }}>
                {[
                  { label: 'Exact', val: payableAmount },
                  { label: '+₹100', val: Math.ceil(payableAmount / 100) * 100 },
                  { label: '+₹200', val: Math.ceil(payableAmount / 200) * 200 },
                  { label: '+₹500', val: Math.ceil(payableAmount / 500) * 500 },
                  { label: '₹2,000', val: 2000 }
                ].map(b => (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => setCashTendered(b.val.toString())}
                    style={{
                      flex: 1,
                      padding: '0.25rem 0.2rem',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              {/* Change Return Due Banner */}
              {changeDue > 0 && (
                <div style={{
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px dashed #10b981',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.35rem 0.6rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.78rem'
                }}>
                  <span style={{ color: '#10b981', fontWeight: 600 }}>Change to Return:</span>
                  <span style={{ color: '#10b981', fontWeight: 800, fontSize: '0.92rem' }}>
                    ₹{changeDue.toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Action Checkbox & Submit Button */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.75rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={sendWhatsApp}
                onChange={e => setSendWhatsApp(e.target.checked)}
              />
              Auto WhatsApp Slip
            </label>


          </div>

          {/* Big Checkout Button */}
          <button
            type="button"
            disabled={cart.length === 0 || processing || (isSplitPayment && Math.abs(splitRemaining) > 0.05)}
            onClick={handleCheckout}
            className={`btn ${isRefundDue ? 'btn-danger' : 'btn-primary'}`}
            style={{
              width: '100%',
              padding: '0.75rem',
              fontSize: '0.95rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              boxShadow: isRefundDue ? '0 4px 14px rgba(239, 68, 68, 0.4)' : '0 4px 14px rgba(99, 102, 241, 0.4)',
              background: isRefundDue ? '#ef4444' : undefined,
              borderColor: isRefundDue ? '#dc2626' : undefined
            }}
          >
            {processing ? (
              <>Writing to Busy Database...</>
            ) : isSplitPayment && Math.abs(splitRemaining) > 0.05 ? (
              <>
                Allocate Full Amount ({splitRemaining > 0 ? `₹${splitRemaining.toFixed(2)} Remaining` : 'Overallocated'})
              </>
            ) : isRefundDue ? (
              <>
                <Printer size={16} />
                Issue Refund ₹{Math.abs(payableAmount).toFixed(0)} &amp; Print Slip (F10)
              </>
            ) : (
              <>
                <Printer size={16} />
                Charge ₹{payableAmount.toFixed(0)} &amp; Print Slip (F10)
              </>
            )}
          </button>

        </div>

      </div>

      {/* ── 1. MODAL: BATCH & EXPIRY PICKER ── */}
      {showBatchModal && batchModalItem && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10005,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '100%',
            maxWidth: 480,
            overflow: 'hidden',
            boxShadow: 'var(--shadow-xl)'
          }}>
            <div style={{
              padding: '0.85rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Select Batch &amp; Expiry
                </h4>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                  {batchModalItem.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.2rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1rem', maxHeight: 320, overflowY: 'auto' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {batchModalItem.batches.map(b => {
                  const stockNum = parseFloat(b.closingStock) || 0;
                  const expDate = b.expiryDate ? new Date(b.expiryDate).toLocaleDateString('en-IN') : 'No Expiry';
                  const isExp = b.expiryDate && new Date(b.expiryDate) < new Date();
                  const isNearExp = b.expiryDate && !isExp && (new Date(b.expiryDate) - new Date()) / (1000 * 60 * 60 * 24) < 60;

                  return (
                    <div
                      key={b.id || b.batchNumber}
                      onClick={() => {
                        addToCart(batchModalItem, b);
                        setShowBatchModal(false);
                      }}
                      style={{
                        padding: '0.75rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent-primary)'; e.currentTarget.style.background = 'var(--bg-hover)'; }}
                      onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.background = 'var(--bg-secondary)'; }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span>Batch: {b.batchNumber}</span>
                          {isExp && (
                            <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.4rem', borderRadius: 3, background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', fontWeight: 800 }}>
                              ⚠️ EXPIRED
                            </span>
                          )}
                          {isNearExp && (
                            <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.4rem', borderRadius: 3, background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', fontWeight: 800 }}>
                              ⏰ EXPIRING SOON
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: 2 }}>
                          Expiry: <strong style={{ color: isExp ? '#ef4444' : isNearExp ? '#f59e0b' : '#10b981' }}>{expDate}</strong>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <span className={`badge ${stockNum > 0 ? 'badge-success' : 'badge-danger'}`} style={{ fontSize: '0.72rem' }}>
                          Stock: {stockNum} {batchModalItem.unit || 'PCS'}
                        </span>
                        <div style={{ fontSize: '0.7rem', color: 'var(--accent-primary)', fontWeight: 700, marginTop: 4 }}>
                          Tap to Select →
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 2. MODAL: SUSPENDED / PARKED CARDS (HOLD BILLS) ── */}
      {showHeldCartsModal && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10005,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '100%',
            maxWidth: 520,
            overflow: 'hidden',
            boxShadow: 'var(--shadow-xl)'
          }}>
            <div style={{
              padding: '0.85rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Pause size={16} color="#f59e0b" />
                <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Suspended / Parked Bills ({heldCarts.length})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowHeldCartsModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.2rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1rem', maxHeight: 360, overflowY: 'auto' }}>
              {heldCarts.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-tertiary)' }}>
                  <Pause size={32} style={{ opacity: 0.3, margin: '0 auto 0.5rem' }} />
                  <p style={{ margin: 0, fontWeight: 600 }}>No suspended carts on hold.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {heldCarts.map(hc => (
                    <div
                      key={hc.id}
                      style={{
                        padding: '0.75rem 1rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                          {hc.selectedParty?.name || (hc.customerMobile ? `Walk-in (${hc.customerMobile})` : 'Walk-in Cash')}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: 2 }}>
                          {hc.itemsCount} Items • Parked at {hc.timestamp} • Mode: {hc.paymentMode}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#10b981' }}>
                          ₹{hc.totalAmt.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleResumeCart(hc)}
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: '0.72rem', padding: '0.25rem 0.6rem' }}
                        >
                          <Play size={11} style={{ marginRight: 3 }} /> Resume
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDiscardHeldCart(hc.id)}
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '0.25rem 0.4rem', color: 'var(--accent-danger)' }}
                          title="Discard"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 2B. MODAL: DIGITAL WEIGHING SCALE (RS-232 / USB COM & SIMULATOR) ── */}
      {showScaleModal && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10005,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '100%',
            maxWidth: 480,
            overflow: 'hidden',
            boxShadow: 'var(--shadow-xl)'
          }}>
            <div style={{
              padding: '0.85rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Scale size={18} color="#38bdf8" />
                <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Digital Weighing Scale Integration
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowScaleModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.2rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              
              {/* Scale LCD Digital Readout Box */}
              <div style={{
                background: '#090d16',
                border: '2px solid rgba(56, 189, 248, 0.4)',
                borderRadius: 'var(--radius-md)',
                padding: '1.25rem',
                textAlign: 'center',
                boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.8)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <span style={{ fontSize: '0.7rem', color: '#38bdf8', fontWeight: 800, letterSpacing: '1px' }}>
                    LIVE WEIGHING SCALE
                  </span>
                  <span style={{
                    fontSize: '0.65rem',
                    padding: '0.1rem 0.4rem',
                    borderRadius: 3,
                    background: scaleConnected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                    color: scaleConnected ? '#10b981' : '#ef4444',
                    fontWeight: 800
                  }}>
                    {scaleConnected ? `● ${scaleStatus}` : '○ DISCONNECTED'}
                  </span>
                </div>

                <div style={{
                  fontFamily: 'monospace',
                  fontSize: '2.8rem',
                  fontWeight: 900,
                  color: '#38bdf8',
                  letterSpacing: '2px',
                  textShadow: '0 0 15px rgba(56, 189, 248, 0.4)'
                }}>
                  {liveWeight.toFixed(3)} <span style={{ fontSize: '1.2rem', color: 'var(--text-tertiary)' }}>KG</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginTop: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setTareWeight(prev => prev + liveWeight);
                      setLiveWeight(0);
                      toast.success('Scale Tared / Zeroed');
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.75rem' }}
                  >
                    Tare / Zero Scale
                  </button>
                  {scaleConnected && (
                    <button
                      type="button"
                      onClick={disconnectWeighingScale}
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: '0.75rem', padding: '0.25rem 0.75rem', color: '#ef4444' }}
                    >
                      Disconnect Port
                    </button>
                  )}
                </div>
              </div>

              {/* Hardware Serial Port Connector */}
              <div style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '0.75rem 1rem'
              }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                  Hardware RS-232 / USB Serial COM Port
                </div>
                <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  Connects to physical bench scales (Avery, Essae, Eagle, Citizen, Phoenix) via USB-to-RS232 adapter. Reads live weights directly into the billing line.
                </p>
                <div style={{ marginTop: '0.65rem' }}>
                  <button
                    type="button"
                    onClick={connectWeighingScale}
                    className="btn btn-primary btn-sm"
                    style={{ width: '100%', padding: '0.45rem', fontSize: '0.8rem' }}
                  >
                    🔌 Select COM Port &amp; Connect (9600 Baud)
                  </button>
                </div>
              </div>

              {/* Manual Simulator & Quick Presets */}
              <div style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '0.75rem 1rem'
              }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                  Manual Weight &amp; Testing Presets
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.35rem', marginBottom: '0.65rem' }}>
                  {[0.25, 0.5, 1.0, 2.0, 2.5, 5.0, 10.0, 0].map(w => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setManualScaleWeight(w)}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.72rem', padding: '0.3rem 0.2rem', fontWeight: 700 }}
                    >
                      {w === 0 ? 'Clear (0 KG)' : `${w} KG`}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <input
                    type="number"
                    step="0.005"
                    min="0"
                    placeholder="Enter custom KG (e.g. 1.350)..."
                    value={manualWeightInput}
                    onChange={e => setManualWeightInput(e.target.value)}
                    className="input"
                    style={{ flex: 1, fontSize: '0.8rem', padding: '0.3rem 0.5rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (manualWeightInput) {
                        setManualScaleWeight(manualWeightInput);
                        setManualWeightInput('');
                      }
                    }}
                    className="btn btn-primary btn-sm"
                    style={{ fontSize: '0.78rem', padding: '0.3rem 0.75rem' }}
                  >
                    Set Weight
                  </button>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ── 3. MODAL: SHIFT CLOSING / DAILY Z-REPORT ── */}
      {showZReportModal && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10005,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '100%',
            maxWidth: 580,
            overflow: 'hidden',
            boxShadow: 'var(--shadow-xl)'
          }}>
            <div style={{
              padding: '0.85rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <BarChart3 size={16} color="var(--accent-primary)" />
                <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Daily POS Cash Register / Shift Z-Report
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowZReportModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.2rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1rem', maxHeight: 420, overflowY: 'auto' }}>
              {/* Stat Cards Row */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem', marginBottom: '1rem' }}>
                <div style={{ background: 'var(--bg-secondary)', padding: '0.6rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', display: 'block' }}>TOTAL BILLS</span>
                  <span style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>{sessionSales.length}</span>
                </div>
                <div style={{ background: 'var(--bg-secondary)', padding: '0.6rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.65rem', color: '#10b981', display: 'block' }}>CASH TENDER</span>
                  <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#10b981' }}>
                    ₹{sessionSales.filter(s => s.paymentMode === 'CASH').reduce((sum, s) => sum + s.total, 0).toFixed(0)}
                  </span>
                </div>
                <div style={{ background: 'var(--bg-secondary)', padding: '0.6rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.65rem', color: '#38bdf8', display: 'block' }}>UPI SCANS</span>
                  <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#38bdf8' }}>
                    ₹{sessionSales.filter(s => s.paymentMode === 'UPI').reduce((sum, s) => sum + s.total, 0).toFixed(0)}
                  </span>
                </div>
                <div style={{ background: 'var(--bg-secondary)', padding: '0.6rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.65rem', color: '#a855f7', display: 'block' }}>CARD &amp; CR</span>
                  <span style={{ fontSize: '0.95rem', fontWeight: 800, color: '#a855f7' }}>
                    ₹{sessionSales.filter(s => s.paymentMode !== 'CASH' && s.paymentMode !== 'UPI').reduce((sum, s) => sum + s.total, 0).toFixed(0)}
                  </span>
                </div>
              </div>

              {/* Today's Transactions Log */}
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.4rem' }}>
                Counter Receipts Today:
              </span>

              {sessionSales.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                  No sales recorded in this session yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {sessionSales.map((s, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '0.45rem 0.75rem',
                        borderRadius: 4,
                        background: 'var(--bg-secondary)',
                        fontSize: '0.75rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <div>
                        <strong>#{s.vchNo}</strong> • {s.partyName.slice(0, 20)} • {s.time}
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <span className="badge badge-info" style={{ fontSize: '0.65rem' }}>{s.paymentMode}</span>
                        <span style={{ fontWeight: 800, color: '#10b981' }}>₹{s.total.toFixed(2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-primary)', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => { window.print(); }}
                className="btn btn-primary btn-sm"
              >
                <Printer size={13} style={{ marginRight: 4 }} /> Print Z-Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 4. MODAL: KEYBOARD SHORTCUTS GUIDE ── */}
      {showShortcutsModal && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10005,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            width: '100%',
            maxWidth: 420,
            overflow: 'hidden',
            boxShadow: 'var(--shadow-xl)'
          }}>
            <div style={{
              padding: '0.85rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Keyboard size={16} color="var(--accent-primary)" />
                <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Zero-Mouse Hotkeys (POS Speed)
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.2rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.78rem' }}>
              {[
                { key: 'F1', desc: 'Focus Barcode Scanner / Search Box' },
                { key: 'F2', desc: 'Customer Search (All Saved BUSY + Walk-in POS)' },
                { key: 'F3', desc: 'Toggle Continuous Barcode Scan Mode (Hands-free)' },
                { key: 'F4', desc: 'Park / Suspend Current Bill on Hold' },
                { key: 'F5', desc: 'Cycle Price List (Standard, Wholesale, Retail, MRP)' },
                { key: 'F6', desc: 'Recall Suspended / Parked Bills' },
                { key: 'F7', desc: 'Toggle Exchange / Return Mode (+ Sale / - Return)' },
                { key: 'F8', desc: 'Focus Discount Field (% or ₹)' },
                { key: 'F9', desc: 'Open Daily Shift Summary / Z-Report' },
                { key: 'F10', desc: 'Charge & Complete Sale (also Ctrl + Enter)' },
                { key: 'F11', desc: 'Toggle Full-Screen POS Cashier Mode' },
                { key: 'Esc', desc: 'Close Modals / Clear Search query' }
              ].map(s => (
                <div key={s.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.35rem 0.5rem', background: 'var(--bg-secondary)', borderRadius: 4 }}>
                  <kbd style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', borderRadius: 4, padding: '0.1rem 0.4rem', fontWeight: 800, color: 'var(--accent-primary)' }}>
                    {s.key}
                  </kbd>
                  <span style={{ color: 'var(--text-secondary)' }}>{s.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── 5. MODAL: 80MM THERMAL SLIP RECEIPT (PRINTABLE) ── */}
      {showReceiptModal && receiptData && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10002,
          padding: '1rem'
        }}>
          <div style={{
            background: '#ffffff',
            color: '#111827',
            borderRadius: '0.75rem',
            width: '100%',
            maxWidth: 360,
            overflow: 'hidden',
            boxShadow: '0 25px 50px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column'
          }}>
            {/* Modal Controls */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '0.75rem 1rem',
              background: '#f3f4f6',
              borderBottom: '1px solid #e5e7eb'
            }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#374151' }}>
                Thermal Receipt Slip (80mm)
              </span>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '1.2rem', color: '#6b7280' }}
              >
                ✕
              </button>
            </div>

            {/* Printable Receipt Body */}
            <div id="printable-pos-receipt" style={{ padding: '1.25rem 1rem', fontFamily: 'monospace', fontSize: '0.8rem', lineHeight: 1.3 }}>
              {/* Header */}
              <div style={{ textAlign: 'center', marginBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, textTransform: 'uppercase' }}>
                  {receiptData.companyName}
                </h3>
                {receiptData.companyGstin && (
                  <div style={{ fontSize: '0.72rem', marginTop: 2 }}>GSTIN: {receiptData.companyGstin}</div>
                )}
                <div style={{ fontSize: '0.7rem', color: '#4b5563', marginTop: 2 }}>Point of Sale Counter #1</div>
                <div style={{ borderBottom: '1px dashed #9ca3af', margin: '0.5rem 0' }} />
              </div>

              {/* Meta */}
              <div style={{ fontSize: '0.75rem', marginBottom: '0.5rem' }}>
                <div><strong>Invoice #:</strong> {receiptData.vchNo}</div>
                <div><strong>Date:</strong> {receiptData.date} {receiptData.time}</div>
                <div><strong>Customer:</strong> {receiptData.partyName}</div>
                {receiptData.mobile && <div><strong>Phone:</strong> {receiptData.mobile}</div>}
                <div><strong>Mode:</strong> {receiptData.isSplitPayment ? 'Multi-Tender Split' : receiptData.paymentMode}</div>
              </div>

              <div style={{ borderBottom: '1px dashed #9ca3af', margin: '0.5rem 0' }} />

              {/* Items Table */}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', marginBottom: '0.5rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #9ca3af' }}>
                    <th style={{ textAlign: 'left', padding: '0.2rem 0' }}>Item</th>
                    <th style={{ textAlign: 'center', padding: '0.2rem 0' }}>Qty</th>
                    <th style={{ textAlign: 'right', padding: '0.2rem 0' }}>Amt</th>
                  </tr>
                </thead>
                <tbody>
                  {receiptData.items.map((it, idx) => (
                    <tr key={idx}>
                      <td style={{ padding: '0.2rem 0' }}>
                        {it.isReturn && <span style={{ color: '#dc2626', fontWeight: 800, marginRight: 3 }}>[RET]</span>}
                        {it.name}
                        {it.batchNumber && (
                          <div style={{ fontSize: '0.65rem', color: '#6b7280' }}>
                            B: {it.batchNumber}{it.expiryDate ? ` | Exp: ${new Date(it.expiryDate).toLocaleDateString('en-IN')}` : ''}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.2rem 0' }}>{it.qty}</td>
                      <td style={{ textAlign: 'right', padding: '0.2rem 0', color: it.isReturn ? '#dc2626' : undefined }}>
                        {it.isReturn ? `-₹${Math.abs(it.amount).toFixed(2)}` : `₹${it.amount.toFixed(2)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ borderBottom: '1px dashed #9ca3af', margin: '0.5rem 0' }} />

              {/* Totals */}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                <span>Subtotal:</span>
                <span>₹{receiptData.subtotal.toFixed(2)}</span>
              </div>
              {receiptData.discount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#dc2626' }}>
                  <span>Discount:</span>
                  <span>-₹{receiptData.discount.toFixed(2)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem', fontWeight: 800, marginTop: '0.25rem' }}>
                <span>{receiptData.total < 0 ? 'NET REFUND ISSUED:' : 'TOTAL PAID:'}</span>
                <span style={{ color: receiptData.total < 0 ? '#dc2626' : undefined }}>
                  {receiptData.total < 0 ? `-₹${Math.abs(receiptData.total).toFixed(2)}` : `₹${receiptData.total.toFixed(2)}`}
                </span>
              </div>

              {/* Split Tender Breakdown */}
              {receiptData.isSplitPayment && receiptData.splitAmounts && (
                <div style={{ marginTop: '0.4rem', borderTop: '1px dotted #9ca3af', paddingTop: '0.35rem', fontSize: '0.72rem' }}>
                  <div style={{ fontWeight: 700, marginBottom: 2 }}>Payment Split Breakdown:</div>
                  {parseFloat(receiptData.splitAmounts.cash) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Cash:</span><span>₹{parseFloat(receiptData.splitAmounts.cash).toFixed(2)}</span></div>}
                  {parseFloat(receiptData.splitAmounts.upi) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>UPI / QR:</span><span>₹{parseFloat(receiptData.splitAmounts.upi).toFixed(2)}</span></div>}
                  {parseFloat(receiptData.splitAmounts.card) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Card:</span><span>₹{parseFloat(receiptData.splitAmounts.card).toFixed(2)}</span></div>}
                  {parseFloat(receiptData.splitAmounts.credit) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Credit / Khata:</span><span>₹{parseFloat(receiptData.splitAmounts.credit).toFixed(2)}</span></div>}
                </div>
              )}

              {!receiptData.isSplitPayment && receiptData.paymentMode === 'CASH' && receiptData.changeDue > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginTop: '0.25rem', color: '#059669', fontWeight: 600 }}>
                  <span>Change Returned:</span>
                  <span>₹{receiptData.changeDue.toFixed(2)}</span>
                </div>
              )}

              {/* Footer */}
              <div style={{ textAlign: 'center', marginTop: '1rem', borderTop: '1px dashed #9ca3af', paddingTop: '0.5rem', fontSize: '0.72rem', color: '#4b5563' }}>
                Thank you for your business!<br />
                Voucher Synchronized to BUSY 21 ERP
              </div>
            </div>

            {/* Print & Action Footer */}
            <div style={{ padding: '0.75rem 1rem', background: '#f3f4f6', borderTop: '1px solid #e5e7eb', display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={handlePrintSlip}
                className="btn btn-primary"
                style={{ flex: 1, padding: '0.5rem', fontSize: '0.85rem' }}
              >
                <Printer size={15} style={{ marginRight: 6 }} />
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="btn btn-secondary"
                style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── LIVE CUSTOMER LEDGER PEEK MODAL ── */}
      {selectedParty && (
        <PartyLedgerPeekModal
          isOpen={showPartyLedgerModal}
          partyCode={selectedParty.masterCode}
          partyName={selectedParty.name}
          onClose={() => setShowPartyLedgerModal(false)}
        />
      )}

    </div>
    </div>
  );
}

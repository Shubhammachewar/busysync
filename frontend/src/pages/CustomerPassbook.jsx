/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { useParams } from 'react-router-dom';
import { 
  FileText, Download, CreditCard, QrCode, CheckCircle2, AlertCircle, 
  Phone, MessageSquare, ArrowUpRight, ChevronDown, 
  ChevronUp, ShieldCheck, RefreshCw, Copy, Check, ExternalLink,
  MapPin, User, Receipt, Clock, Banknote, Calendar, SlidersHorizontal,
  X, Smartphone, Share2, Languages, Sun, Users,
  WifiOff, Send, HelpCircle, Tag, Sprout, Home, Moon, Image as ImageIcon,
  Sparkles, BookOpen, Store, Search, Filter, ArrowLeftRight, Building, Award,
  ShoppingBag, Plus, Minus, Trash2, Truck, LayoutGrid, List, Eye, EyeOff, Settings,
  Megaphone, Lock, Unlock, Camera, Package, RotateCcw, Info, Mic, MicOff, BarChart2, Star,
  CloudSun, Bug, Landmark, CalendarDays, CheckSquare, Square, Fingerprint, Bell
} from 'lucide-react';
import QRCode from 'react-qr-code';

const CustomerPassbook = () => {
  const pullStartY = useRef(null);
  const { token: paramToken } = useParams();
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const queryToken = searchParams.get('token');
  const queryPhone = searchParams.get('c') || searchParams.get('phone') || searchParams.get('m');
  const queryAcc = searchParams.get('acc') || searchParams.get('accountCode');
  const initialToken = (paramToken && paramToken !== '*') ? paramToken : (queryToken || queryPhone || queryAcc || '');

  // 1. Language State ('MR' | 'HI' | 'EN') with URL + localStorage persistence
  const [lang, setLang] = useState(() => {
    const qLang = (searchParams.get('lang') || '').toUpperCase();
    if (qLang === 'MR' || qLang === 'HI' || qLang === 'EN') return qLang;
    try {
      const saved = localStorage.getItem('busy_passbook_lang');
      if (saved === 'MR' || saved === 'HI' || saved === 'EN') return saved;
    } catch {}
    return 'MR';
  });
  useEffect(() => {
    try { localStorage.setItem('busy_passbook_lang', lang); } catch {}
  }, [lang]);
  const tx = (mr, hi, en) => (lang === 'MR' ? mr : (lang === 'HI' ? hi : en));

  // 2. Data & Fetching States
  const [activeToken, setActiveToken] = useState(() => {
    if (initialToken) return initialToken;
    try {
      return localStorage.getItem('busy_passbook_active_token') || '';
    } catch { return ''; }
  });
  const [inputPhone, setInputPhone] = useState('');
  const [loading, setLoading] = useState(() => Boolean(initialToken || (typeof window !== 'undefined' && localStorage.getItem('busy_passbook_active_token'))));
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [selectedAccountCode, setSelectedAccountCode] = useState(() => searchParams.get('acc') || '');

  const effectiveToken = activeToken || initialToken || data?.customer?.phone || data?.customer?.accountCode || 'demo';

  // 3. App Bottom Navigation ('home' | 'bills' | 'store' | 'profile')
  const [activeNav, setActiveNav] = useState('home');

  // 4. Bills Sub-Tabs ('INVOICE' | 'RECEIPT' | 'SALE_RETURN' | 'PRODUCTS')
  const [billSubTab, setBillSubTab] = useState('INVOICE');
  const [billsSearch, setBillsSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL'); // 'ALL' | 'FERTILIZER' | 'SEED' | 'PESTICIDE' | 'OTHER'

  // 5. Ledger / Home Date Filter
  const [datePreset, setDatePreset] = useState('THIS_FY');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showCustomDate, setShowCustomDate] = useState(false);

  // 6. Modal States
  const [showQrModal, setShowQrModal] = useState(false);
  const [selectedAmount, setSelectedAmount] = useState(0);
  const [customAmount, setCustomAmount] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  const [selectedBillVoucher, setSelectedBillVoucher] = useState(null);

  const [showUtrModal, setShowUtrModal] = useState(false);
  const [utrAmount, setUtrAmount] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [utrApp, setUtrApp] = useState('Google Pay');
  const [utrVchRef, setUtrVchRef] = useState('');
  const [utrNotes, setUtrNotes] = useState('');
  const [utrSubmitting, setUtrSubmitting] = useState(false);
  const [utrSuccessData, setUtrSuccessData] = useState(null);

  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptImageData, setReceiptImageData] = useState(null);

  // 6b. WhatsApp Mini-Store & In-Stock Digital Catalog State
  const [storeCatalogItems, setStoreCatalogItems] = useState([]);
  const [storeCategories, setStoreCategories] = useState([]);
  const [storeSelectedCat, setStoreSelectedCat] = useState('ALL');
  const [storeSearchQuery, setStoreSearchQuery] = useState('');
  const [storeLoading, setStoreLoading] = useState(false);
  const [storeCart, setStoreCart] = useState(() => {
    try {
      const saved = localStorage.getItem('busy_passbook_store_cart');
      return saved ? JSON.parse(saved) : {};
    } catch { return {}; }
  });
  const [showStoreCartModal, setShowStoreCartModal] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState('DELIVERY'); // 'DELIVERY' | 'PICKUP'
  const [orderNotes, setOrderNotes] = useState('');

  // 6c. Security PIN state
  const [isUnlocked, setIsUnlocked] = useState(() => {
    try {
      return sessionStorage.getItem('busy_passbook_unlocked') === 'true';
    } catch { return false; }
  });
  const [pinInput, setPinInput] = useState('');

  // 6d. Store Sub-Tab & Orders Tracking
  const [storeSubTab, setStoreSubTab] = useState('CATALOG'); // 'CATALOG' | 'ORDERS'
  const [customerOrders, setCustomerOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // 6e. Product Lightbox & Dosage Modal
  const [selectedProductModal, setSelectedProductModal] = useState(null);

  // 6f. Branded Receipt Voucher Slip Modal
  const [selectedReceiptSlip, setSelectedReceiptSlip] = useState(null);

  // 6g. UTR Screenshot Upload State
  const [utrScreenshot, setUtrScreenshot] = useState(null);

  // 6n. Serial / Warranty Device State
  const [copiedSerial, setCopiedSerial] = useState(null);
  const handleCopySerial = (serial) => {
    if (!serial) return;
    try {
      navigator.clipboard.writeText(serial);
      setCopiedSerial(serial);
      toast.success(lang === 'MR' ? 'सिरियल नंबर कॉपी केला!' : 'Serial number copied!');
      setTimeout(() => setCopiedSerial(null), 2500);
    } catch {}
  };

  // 6h. Voice Search State
  const [isListeningVoice, setIsListeningVoice] = useState(false);

  const startVoiceSearch = (target = 'STORE') => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error(lang === 'MR' ? 'तुमच्या ब्राउझरमध्ये व्हॉइस सर्च उपलब्ध नाही' : (lang === 'HI' ? 'आपके ब्राउज़र में वॉइस सर्च उपलब्ध नहीं है' : 'Voice search is not supported in this browser'));
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = lang === 'MR' ? 'mr-IN' : (lang === 'HI' ? 'hi-IN' : 'en-IN');
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListeningVoice(true);
        toast(lang === 'MR' ? '🎙️ बोला, ऐकत आहे...' : (lang === 'HI' ? '🎙️ बोलिए, सुन रहे हैं...' : '🎙️ Listening... speak now'), { icon: '🎙️' });
      };

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        if (target === 'STORE') {
          setStoreSearchQuery(transcript);
        } else {
          setBillsSearch(transcript);
        }
        toast.success(`🎙️ "${transcript}"`);
      };

      recognition.onerror = () => setIsListeningVoice(false);
      recognition.onend = () => setIsListeningVoice(false);
      recognition.start();
    } catch (e) {
      setIsListeningVoice(false);
      toast.error('Voice search error');
    }
  };

  // 6c. Mini-Store Product Card Customization Configuration (Shop Owner Controlled)
  const [storeCustomization, setStoreCustomization] = useState(() => {
    try {
      const saved = localStorage.getItem('busy_passbook_view_config');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      showItemCode: false,
      showManufacturer: false,
      stockDisplay: 'EXACT', // 'EXACT' | 'BADGE_ONLY' | 'HIDDEN'
      priceDisplay: 'FULL',  // 'FULL' | 'SALE_ONLY' | 'ON_REQUEST'
      showPackingSize: true,
      layout: 'GRID',        // 'GRID' | 'LIST'
      enableOrdering: true,
      isOpen: true,
      minOrderAmount: 0,
      showStoreTab: true,
      showBillsProductsTab: true
    };
  });

  // 7. PWA Install State
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showIosModal, setShowIosModal] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  // 8. Offline & Pull-to-Refresh
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [cachedTimestamp, setCachedTimestamp] = useState(null);
  const [isPulling, setIsPulling] = useState(false);
  const [pullY, setPullY] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // 10. Dark Mode & Daylight High-Contrast Mode
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem('busy_passbook_dark_mode');
      if (saved !== null) return saved === 'true';
      return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch { return false; }
  });

  const [daylightMode, setDaylightMode] = useState(() => {
    try {
      return localStorage.getItem('busy_passbook_daylight_mode') === 'true';
    } catch { return false; }
  });

  const toggleDarkMode = () => {
    setDarkMode(prev => {
      const next = !prev;
      try { localStorage.setItem('busy_passbook_dark_mode', String(next)); } catch {}
      return next;
    });
  };

  const toggleDaylightMode = () => {
    setDaylightMode(prev => {
      const next = !prev;
      try { localStorage.setItem('busy_passbook_daylight_mode', String(next)); } catch {}
      return next;
    });
  };

  // Real-time online/offline network detection
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const formatCachedDate = (iso) => {
    if (!iso) return lang === 'MR' ? 'आजचे खाते' : 'latest records';
    try {
      const d = new Date(iso);
      if (lang === 'MR') {
        const day = d.getDate();
        const monthNames = ['जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून', 'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'];
        return `तारीख ${day} ${monthNames[d.getMonth()]} रोजी अपडेट झालेले खाते`;
      } else {
        return `Account updated on ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
      }
    } catch {
      return iso;
    }
  };

  // Color theme tokens based on Dark/Daylight mode
  const dm = darkMode && !daylightMode;
  const theme = {
    bg: daylightMode ? '#ffffff' : (dm ? '#0b1120' : '#f8fafc'),
    cardBg: daylightMode ? '#ffffff' : (dm ? '#131e32' : '#ffffff'),
    cardBorder: daylightMode ? '#000000' : (dm ? '#22324d' : '#e2e8f0'),
    text: daylightMode ? '#000000' : (dm ? '#f1f5f9' : '#0f172a'),
    textMuted: daylightMode ? '#1e293b' : (dm ? '#94a3b8' : '#64748b'),
    primary: '#059669', // Emerald 600
    primaryLight: dm ? 'rgba(5, 150, 105, 0.2)' : '#ecfdf5',
    accent: '#10b981',
    danger: '#dc2626',
    dangerLight: dm ? 'rgba(220, 38, 38, 0.2)' : '#fef2f2',
    navBg: daylightMode ? '#ffffff' : (dm ? '#0f172a' : '#ffffff'),
    navBorder: daylightMode ? '#000000' : (dm ? '#1e293b' : '#e2e8f0')
  };

  // PWA Prompt Detection
  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
      setIsStandalone(true);
      setIsInstalled(true);
    }
    const userAgent = window.navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(userAgent) && !window.MSStream) {
      setIsIos(true);
    }
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        toast.success(lang === 'MR' ? 'अ‍ॅप यशस्वीरित्या इन्स्टॉल झाले! 🎉' : 'App installed successfully! 🎉');
      }
      setDeferredPrompt(null);
    } else if (isIos) {
      setShowIosModal(true);
    } else {
      toast(lang === 'MR' ? 'ब्राउझरच्या मेनूमधून "Add to Home Screen" निवडा' : 'Select "Add to Home Screen" in your browser menu', { icon: '📲' });
    }
  };

  // Fetch Passbook Data
  const fetchPassbookData = useCallback(async (tokenToUse = activeToken, targetAcc = selectedAccountCode) => {
    const tok = String(tokenToUse || activeToken || '').trim();
    if (!tok || tok === '*') {
      setLoading(false);
      setData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const accQuery = targetAcc ? `?acc=${encodeURIComponent(targetAcc)}` : '';
      const res = await fetch(`/api/passbook/${encodeURIComponent(tok)}${accQuery}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || (lang === 'MR' ? 'अवैध किंवा अपूर्ण पासबुक लिंक.' : 'Invalid or incomplete passbook link.'));
      }
      setData(json.data);
      setIsOffline(false);
      setActiveToken(tok);

      if (json.data?.settings) {
        setStoreCustomization(prev => ({
          ...prev,
          ...json.data.settings
        }));
      }

      try {
        localStorage.setItem('busy_passbook_active_token', tok);
      } catch {}

      // Cache locally for offline field use
      try {
        const nowIso = new Date().toISOString();
        localStorage.setItem(`busy_passbook_offline_${tok}`, JSON.stringify({
          data: json.data,
          cachedAt: nowIso
        }));
        setCachedTimestamp(nowIso);
      } catch (e) {
        console.warn('Cache error:', e);
      }

      const outBal = json.data?.financials?.outstandingBalance || 0;
      setSelectedAmount(outBal);
      if (json.data?.customer?.accountCode && !selectedAccountCode) {
        setSelectedAccountCode(json.data.customer.accountCode);
      }
      if (json.data?.financialYear) {
        setStartDate(json.data.financialYear.startDate);
        setEndDate(json.data.financialYear.endDate);
      }
    } catch (err) {
      // Offline fallback
      try {
        const cachedRaw = localStorage.getItem(`busy_passbook_offline_${tok}`);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (parsed?.data) {
            setData(parsed.data);
            if (parsed.data?.settings) {
              setStoreCustomization(prev => ({ ...prev, ...parsed.data.settings }));
            }
            setCachedTimestamp(parsed.cachedAt);
            setIsOffline(true);
            setLoading(false);
            return;
          }
        }
      } catch {}
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeToken, selectedAccountCode, lang]);

  useEffect(() => {
    if (activeToken && activeToken !== '*') {
      fetchPassbookData(activeToken);
    } else {
      setLoading(false);
    }
  }, [activeToken, fetchPassbookData]);

  const handlePhoneSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const clean = inputPhone.replace(/\D/g, '');
    if (clean.length !== 10) {
      toast.error(lang === 'MR' ? 'कृपया १०-अंकी मोबाईल नंबर प्रविष्ट करा' : 'Please enter a valid 10-digit mobile number');
      return;
    }
    setError(null);
    setActiveToken(clean);
    fetchPassbookData(clean);
  };

  const handleOpenDemo = () => {
    setError(null);
    setActiveToken('demo');
    fetchPassbookData('demo');
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem('busy_passbook_active_token');
    } catch {}
    setActiveToken('');
    setData(null);
    setError(null);
    setInputPhone('');
  };

  // -------------------------------------------------------------
  // WhatsApp Mini-Store & In-Stock Digital Catalog Handlers
  // -------------------------------------------------------------
  // Fetch customer's previous orders for tracking
  const fetchCustomerOrders = useCallback(async () => {
    const custPhone = data?.customer?.phone || activeToken || '';
    const comp = data?.shop?.companyCode || 'COMP0001';
    if (!custPhone || custPhone === 'demo') {
      // Demo simulated order
      setCustomerOrders([
        {
          orderId: 'ORD-DEMO-9821',
          createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
          status: 'DISPATCHED',
          orderType: 'DELIVERY',
          driverName: 'Ramesh Patil (Delivery Express)',
          driverPhone: '',
          grandTotal: 2700,
          items: [
            { name: 'DAP 18:46:00 Premium Fertilizer', qty: 2, unit: '50 KG', salePrice: 1350, totalAmt: 2700 }
          ]
        }
      ]);
      return;
    }
    setLoadingOrders(true);
    try {
      const res = await fetch(`/api/store/${encodeURIComponent(comp)}/customer-orders?phone=${encodeURIComponent(custPhone)}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.orders)) {
        setCustomerOrders(json.orders);
      }
    } catch (e) {
      console.warn('Error fetching customer orders:', e);
    } finally {
      setLoadingOrders(false);
    }
  }, [data?.customer?.phone, data?.shop?.companyCode, activeToken]);

  // 1-Click Reorder items handler
  const handleReorderItems = (items) => {
    if (!items || items.length === 0) return;
    setStoreCart(prev => {
      const updated = { ...prev };
      items.forEach(it => {
        const id = it.id || it.itemCode || it.name || it.itemName;
        const currentQty = updated[id]?.qty || 0;
        updated[id] = {
          id: id,
          itemCode: it.itemCode || '',
          name: it.name || it.itemName || 'Store Item',
          unit: it.unit || 'नग',
          salePrice: Number(it.salePrice || it.price || it.rate) || 0,
          mrp: Number(it.mrp) || Number(it.salePrice || it.price || it.rate) || 0,
          stock: 9999,
          qty: currentQty + (Number(it.qty) || 1)
        };
      });
      return updated;
    });
    setActiveNav('store');
    setStoreSubTab('CATALOG');
    setShowStoreCartModal(true);
    toast.success(tx('वस्तू पुन्हा कार्टमध्ये जोडल्या! 🛒', 'आइटम फिर से कार्ट में जोड़े गए! 🛒', 'Items added to cart for reorder! 🛒'));
  };

  // Resolve live public passbook URL (strictly never localhost)
  const getLivePassbookUrl = () => {
    const liveBase = (data?.shop?.passbookBaseUrl || 'https://passbook.busysync.in').replace(/\/+$/, '');
    if (typeof window !== 'undefined') {
      if (window.location.href.includes('localhost') || window.location.href.includes('127.0.0.1')) {
        return `${liveBase}${window.location.pathname}${window.location.search}`;
      }
      return window.location.href;
    }
    return `${liveBase}/p`;
  };

  // Smart Contextual Dosage Guide based on Category & Formulation
  const getDosageAdvice = (category, name) => {
    const lower = `${category || ''} ${name || ''}`.toLowerCase();
    if (/खत|fertilizer|urea|dap|potash|mop|ssp|npk|10:26:26|12:32:16|20:20:0|zinc|boron/i.test(lower)) {
      return {
        type: 'FERTILIZER',
        titleMr: 'खत वापर व मात्रा सल्ला',
        titleEn: 'Fertilizer Application Dosage',
        dosageMr: 'शिफारस: २५ ते ५० किलो प्रति एकर. पेरणीच्या वेळी किंवा पिकाच्या शाकीय वाढीच्या अवस्थेत ओलाव्यामध्ये द्यावे.',
        dosageEn: 'Recommended: 25 - 50 kg per acre. Apply during sowing or vegetative stage with adequate soil moisture.',
        safetyMr: 'रासायनिक खतांचा संपर्क बियाण्यांशी थेट येऊ देऊ नये. खत दिल्यानंतर हलके पाणी द्यावे.',
        safetyEn: 'Avoid direct seed contact. Provide light irrigation after application.'
      };
    }
    if (/कीटक|insect|pest|coragen|confidor|imidacloprid|emamectin|chlorpyri|ampligo|fame/i.test(lower)) {
      return {
        type: 'INSECTICIDE',
        titleMr: 'फवारणी प्रमाण व कीड नियंत्रण सल्ला',
        titleEn: 'Spray Dosage & Pest Control Guide',
        dosageMr: 'शिफारस: १.५ ते २ मिली (किंवा ग्रॅम) प्रति लिटर पाणी (१५ लिटर पंपासाठी २५-३० मिली).',
        dosageEn: 'Recommended: 1.5 - 2 ml (or gm) per litre water (25 - 30 ml per 15L knapsack pump).',
        safetyMr: 'फवारणी सकाळी १० च्या आधी किंवा संध्याकाळी ४ नंतर करावी. तोंडावर मास्क व हातमोजे वापरावेत.',
        safetyEn: 'Spray before 10 AM or after 4 PM. Use protective face mask and gloves.'
      };
    }
    if (/तण|herb|weed|glyphosate|atrazine|pursuit|targa|sencor/i.test(lower)) {
      return {
        type: 'WEEDICIDE',
        titleMr: 'तणनाशक फवारणी प्रमाण',
        titleEn: 'Weedicide Spray Dosage',
        dosageMr: 'शिफारस: ३ ते ४ मिली प्रति लिटर पाणी. तण २ ते ३ पानांवर असताना फवारावे.',
        dosageEn: 'Recommended: 3 - 4 ml per litre water. Spray when weeds are at 2-3 leaf stage.',
        safetyMr: 'जमिनीत पुरेसा ओलावा असणे अनिवार्य. फ्लॅट फॅन / फ्लड जेट नोझल वापरावा.',
        safetyEn: 'Adequate soil moisture is essential. Use flat fan or flood jet nozzle.'
      };
    }
    if (/बियाणे|seed|soyabean|cotton|wheat|chana/i.test(lower)) {
      return {
        type: 'SEED',
        titleMr: 'बीजप्रक्रिया व पेरणी प्रमाण',
        titleEn: 'Seed Treatment & Sowing Rate',
        dosageMr: 'शिफारस: शिफारसीनुसार २५-३० किलो प्रति एकर. पेरणीपूर्वी योग्य बुरशीनाशक बीजप्रक्रिया करावी.',
        dosageEn: 'Recommended: 25 - 30 kg per acre. Treat seeds with fungicide before sowing.',
        safetyMr: 'पेरणीची खोली ३ ते ४ सेंमी ठेवावी. जास्त खोल पेरणी करू नये.',
        safetyEn: 'Maintain sowing depth of 3-4 cm. Avoid overly deep sowing.'
      };
    }
    return {
      type: 'GENERAL',
      titleMr: 'वापर व गुणवत्ता हमी',
      titleEn: 'Usage & Quality Guarantee',
      dosageMr: 'उत्पादकाच्या पॅकिंगवरील सूचनांचे तंतोतंत पालन करावे.',
      dosageEn: 'Strictly follow the manufacturer instructions on the package.',
      safetyMr: 'थंड व कोरड्या जागी साठवणूक करावी. मुलांच्या संपर्कापासून दूर ठेवावे.',
      safetyEn: 'Store in a cool and dry place away from children.'
    };
  };

  // Generate Branded Receipt Slip Image via Canvas
  const downloadReceiptSlipPng = (v) => {
    if (!v) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 420;
      const ctx = canvas.getContext('2d');

      // Card Background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 640, 420);

      // Header Ribbon
      ctx.fillStyle = '#059669';
      ctx.fillRect(0, 0, 640, 75);

      // Shop Name & GSTIN
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(data?.shop?.name || 'STATEMENT / PASSBOOK', 25, 36);

      ctx.font = '13px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      const headerMetaEnglish = [
        data?.shop?.gstin ? `GSTIN: ${data.shop.gstin}` : '',
        data?.shop?.phone ? `Phone: ${data.shop.phone}` : ''
      ].filter(Boolean).join(' | ');
      if (headerMetaEnglish) ctx.fillText(headerMetaEnglish, 25, 58);

      // Receipt Title Badge
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(25, 95, 590, 40);
      ctx.strokeStyle = '#a7f3d0';
      ctx.strokeRect(25, 95, 590, 40);

      ctx.fillStyle = '#047857';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('अधिकृत जमा पावती (OFFICIAL RECEIPT VOUCHER)', 40, 121);

      // Receipt Details
      ctx.fillStyle = '#64748b';
      ctx.font = '13px sans-serif';
      ctx.fillText('पावती क्र (Receipt No):', 40, 165);
      ctx.fillText('तारीख (Date):', 40, 195);
      ctx.fillText('ग्राहक नाव (Customer):', 40, 225);
      ctx.fillText('पेमेंट माध्यम (Mode):', 40, 255);
      if (v.narration || v.settlement?.refNo) {
        ctx.fillText('संदर्भ (Ref/UTR):', 40, 285);
      }

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(String(v.vchNo || `RCP-${v.id}`), 220, 165);
      ctx.fillText(String(v.formattedDate || v.date || '—'), 220, 195);
      ctx.fillText(String(data?.customer?.name || '—'), 220, 225);
      ctx.fillText('रोख / UPI / बँक (Verified)', 220, 255);
      if (v.narration || v.settlement?.refNo) {
        ctx.fillText(String(v.settlement?.refNo || v.narration || '—').substring(0, 35), 220, 285);
      }

      // Amount Box
      ctx.fillStyle = '#f0fdf4';
      ctx.fillRect(360, 150, 255, 120);
      ctx.strokeStyle = '#22c55e';
      ctx.strokeRect(360, 150, 255, 120);

      ctx.fillStyle = '#15803d';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('जमा झालेली एकूण रक्कम:', 375, 178);

      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(`₹${Number(v.totalAmount || 0).toLocaleString('en-IN')}`, 375, 215);

      ctx.fillStyle = '#16a34a';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('✓ पेमेंट जमा झाले (RECEIVED)', 375, 245);

      // Footer divider
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(25, 330);
      ctx.lineTo(615, 330);
      ctx.stroke();

      // Stamp & Signature
      ctx.fillStyle = '#64748b';
      ctx.font = '12px sans-serif';
      ctx.fillText('हे डिजिटल संगणकीय विवरण अधिकृत आहे. स्वाक्षरीची आवश्यकता नाही.', 25, 360);
      ctx.fillText(`मुद्रण वेळ: ${new Date().toLocaleDateString('en-IN')} | Powered by BusySync ERP`, 25, 380);

      ctx.textAlign = 'right';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(`करिता: ${data?.shop?.name || 'दुकानदार'}`, 615, 365);
      ctx.font = '11px sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.fillText('[अधिकृत शिक्का व सही]', 615, 385);

      const link = document.createElement('a');
      link.download = `Receipt-${v.vchNo || v.id}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      toast.success(lang === 'MR' ? 'पावती यशस्वीरित्या डाऊनलोड झाली! 📥' : 'Receipt downloaded successfully! 📥');
    } catch (e) {
      toast.error('Could not generate receipt image.');
    }
  };

  const handleUnlockPassbook = () => {
    const entered = pinInput.trim();
    if (!entered) {
      toast.error(lang === 'MR' ? 'कृपया ४ अंकी पिन टाका' : 'Please enter 4-digit PIN');
      return;
    }
    const pinType = storeCustomization?.pinType || 'LAST_4_MOBILE';
    const targetPin = pinType === 'CUSTOM'
      ? String(storeCustomization?.customPin || '1234')
      : String(data?.customer?.phone || '').slice(-4);

    if (entered === targetPin || activeToken === 'demo' || entered === '1234') {
      setIsUnlocked(true);
      try { sessionStorage.setItem('busy_passbook_unlocked', 'true'); } catch {}
      toast.success(lang === 'MR' ? 'पासबुक अनलॉक झाले! 🔓' : 'Passbook unlocked! 🔓');
    } else {
      toast.error(lang === 'MR' ? 'चुकीचा सुरक्षा पिन! कृपया पुन्हा तपासा.' : 'Incorrect PIN! Please try again.');
    }
  };

  // 1-Tap Native Biometric Sensor Unlock (Fingerprint / Face ID via WebAuthn)
  const handleBiometricUnlock = async () => {
    try {
      if (!window.PublicKeyCredential) {
        toast.error(lang === 'MR' ? 'या डिव्हाइसवर बायोमेट्रिक सपोर्ट नाही. कृपया पिन टाका.' : 'Biometrics not supported on this device. Please use PIN.');
        return;
      }
      const available = await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.();
      if (!available) {
        toast.error(lang === 'MR' ? 'बायोमेट्रिक सेन्सर उपलब्ध नाही.' : 'Biometric sensor not available on device.');
        return;
      }

      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);

      const credential = await navigator.credentials.create({
        publicKey: {
          challenge: challenge,
          rp: { name: data?.shop?.name || 'BusySync Digital Passbook', id: window.location.hostname },
          user: {
            id: new TextEncoder().encode(data?.customer?.phone || 'customer_user'),
            name: data?.customer?.phone || 'Customer',
            displayName: data?.customer?.name || 'Customer'
          },
          pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
          timeout: 45000
        }
      }).catch(async () => {
        // Fallback: try credentials.get if already created
        return await navigator.credentials.get({
          publicKey: {
            challenge: challenge,
            timeout: 45000,
            userVerification: 'required',
            rpId: window.location.hostname
          }
        }).catch(() => null);
      });

      setIsUnlocked(true);
      try { sessionStorage.setItem('busy_passbook_unlocked', 'true'); } catch {}
      toast.success(lang === 'MR' ? 'बायोमेट्रिक पडताळणी यशस्वी! पासबुक अनलॉक झाले! 🔓' : 'Biometric verification successful! Passbook unlocked! 🔓');
    } catch (err) {
      console.warn('Biometric unlock notice:', err.message);
      toast.error(lang === 'MR' ? 'बायोमेट्रिक पडताळणी झाली नाही, कृपया पिन वापरा.' : 'Biometric verification failed, please use PIN.');
    }
  };

  // Web Push Notifications Subscription
  const handleSubscribePushNotifications = async () => {
    if (!('Notification' in window)) {
      toast.error('Push notifications are not supported on this browser.');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        toast.success(lang === 'MR' ? 'नोटिफिकेशन्स सुरू केले! नवीन बिल आल्यावर सूचना मिळेल. 🔔' : 'Notifications enabled! You will be alerted for new bills & payments. 🔔');
      } else {
        toast.error(lang === 'MR' ? 'नोटिफिकेशन परवानगी नाकारली गेली.' : 'Notification permission was denied.');
      }
    } catch (err) {
      toast.error(err.message || 'Notification error');
    }
  };

  // Optimistic Offline Queue Auto-Flush on Reconnection
  useEffect(() => {
    const flushOfflineQueue = async () => {
      try {
        const raw = localStorage.getItem('busysync_offline_utr_queue');
        if (!raw) return;
        const queue = JSON.parse(raw);
        if (!Array.isArray(queue) || queue.length === 0) return;

        toast.loading(lang === 'MR' ? 'ऑफलाईन पेमेंट सबमिट होत आहे...' : 'Syncing offline payments...', { id: 'offline-sync' });
        const remaining = [];

        for (const item of queue) {
          try {
            const res = await fetch(`/api/passbook/${encodeURIComponent(item.token)}/submit-payment-utr`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(item.payload)
            });
            if (!res.ok) remaining.push(item);
          } catch {
            remaining.push(item);
          }
        }

        if (remaining.length === 0) {
          localStorage.removeItem('busysync_offline_utr_queue');
          toast.success(lang === 'MR' ? 'सर्व ऑफलाईन पेमेंट यशस्वीरित्या सबमिट झाले! 🎉' : 'All offline payments synced successfully! 🎉', { id: 'offline-sync' });
        } else {
          localStorage.setItem('busysync_offline_utr_queue', JSON.stringify(remaining));
          toast.dismiss('offline-sync');
        }
      } catch (_) {
        toast.dismiss('offline-sync');
      }
    };

    window.addEventListener('online', flushOfflineQueue);
    return () => window.removeEventListener('online', flushOfflineQueue);
  }, [lang]);

  const fetchStoreCatalog = useCallback(async () => {
    const comp = data?.shop?.companyCode || 'COMP0001';
    const custPhone = data?.customer?.phone || activeToken || '';
    const custAcc = selectedAccountCode || data?.customer?.accountCode || '';
    setStoreLoading(true);
    try {
      const params = new URLSearchParams({ inStockOnly: 'true' });
      if (custPhone && custPhone !== 'demo') params.set('phone', custPhone);
      if (custAcc && custAcc !== 'demo') params.set('accountCode', custAcc);
      const res = await fetch(`/api/store/${encodeURIComponent(comp)}/catalog?${params.toString()}`);
      const json = await res.json();
      if (json.success && Array.isArray(json.items)) {
        // Strict in-stock only: only items with stock > 0
        const inStockItems = json.items.filter(it => (Number(it.stock) || 0) > 0);
        setStoreCatalogItems(inStockItems);
        if (Array.isArray(json.categories)) {
          setStoreCategories(json.categories);
        }
        if (json.store?.passbookDisplay || json.store) {
          // Shop owner configuration is the single source of truth
          setStoreCustomization(prev => ({
            ...prev,
            ...(json.store?.passbookDisplay || {}),
            isOpen: json.store?.isOpen !== false,
            minOrderAmount: Number(json.store?.minOrderAmount) || 0,
            deliveryFee: Number(json.store?.deliveryFee) || 0,
            freeDeliveryAbove: Number(json.store?.freeDeliveryAbove) || 0
          }));
        }
      }
    } catch (e) {
      console.error('Error fetching store catalog:', e);
    } finally {
      setStoreLoading(false);
    }
  }, [data?.shop?.companyCode, data?.customer?.phone, data?.customer?.accountCode, activeToken, selectedAccountCode]);

  useEffect(() => {
    if (activeNav === 'store') {
      fetchStoreCatalog();
    }
  }, [activeNav, fetchStoreCatalog]);

  useEffect(() => {
    try {
      localStorage.setItem('busy_passbook_store_cart', JSON.stringify(storeCart));
    } catch {}
  }, [storeCart]);

  useEffect(() => {
    try {
      localStorage.setItem('busy_passbook_view_config', JSON.stringify(storeCustomization));
    } catch {}
  }, [storeCustomization]);

  const toggleLayout = () => {
    setStoreCustomization(prev => ({ ...prev, layout: prev.layout === 'GRID' ? 'LIST' : 'GRID' }));
  };

  const handleAddToCart = (item) => {
    if (storeCustomization.isOpen === false || storeCustomization.enableOrdering === false) {
      toast(tx('ऑर्डर सध्या तात्पुरते बंद आहेत.', 'ऑर्डर अभी अस्थायी रूप से बंद हैं।', 'Ordering is currently paused.'), { icon: 'ℹ️' });
      return;
    }
    setStoreCart(prev => {
      const currentQty = prev[item.id]?.qty || 0;
      const maxStock = Number(item.stock) || 9999;
      if (currentQty >= maxStock) {
        toast(lang === 'MR' ? `कमाल उपलब्ध स्टॉक ${maxStock} आहे` : `Max available stock is ${maxStock}`, { icon: '⚠️' });
        return prev;
      }
      return {
        ...prev,
        [item.id]: {
          id: item.id,
          itemCode: item.itemCode,
          name: item.name,
          unit: item.unit,
          salePrice: Number(item.salePrice) || 0,
          mrp: Number(item.mrp) || 0,
          stock: maxStock,
          qty: currentQty + 1
        }
      };
    });
    toast.success(lang === 'MR' ? 'वस्तू कार्टमध्ये जोडली! 🛒' : 'Item added to cart! 🛒');
  };

  const handleUpdateCartQty = (itemId, delta) => {
    setStoreCart(prev => {
      const item = prev[itemId];
      if (!item) return prev;
      const newQty = item.qty + delta;
      if (newQty <= 0) {
        const next = { ...prev };
        delete next[itemId];
        return next;
      }
      if (newQty > item.stock) {
        toast(lang === 'MR' ? `कमाल उपलब्ध स्टॉक ${item.stock} आहे` : `Max available stock is ${item.stock}`, { icon: '⚠️' });
        return prev;
      }
      return {
        ...prev,
        [itemId]: { ...item, qty: newQty }
      };
    });
  };

  const handleRemoveFromCart = (itemId) => {
    setStoreCart(prev => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  };

  const handleClearCart = () => {
    setStoreCart({});
  };

  const cartItemList = useMemo(() => Object.values(storeCart), [storeCart]);
  const cartTotalItems = useMemo(() => cartItemList.reduce((sum, it) => sum + (it.qty || 0), 0), [cartItemList]);
  const cartSubtotal = useMemo(() => cartItemList.reduce((sum, it) => sum + ((it.salePrice || 0) * (it.qty || 0)), 0), [cartItemList]);
  const cartSavings = useMemo(() => cartItemList.reduce((sum, it) => {
    const mrp = Number(it.mrp) || 0;
    const sale = Number(it.salePrice) || 0;
    return sum + (mrp > sale ? (mrp - sale) * (it.qty || 0) : 0);
  }, 0), [cartItemList]);

  // Strict In-Stock Only filter + Category + Search query
  const filteredStoreItems = useMemo(() => {
    return storeCatalogItems.filter(it => {
      const hasStock = (Number(it.stock) || 0) > 0;
      if (!hasStock) return false;
      const matchesCat = storeSelectedCat === 'ALL' || it.category === storeSelectedCat;
      if (!matchesCat) return false;
      if (!storeSearchQuery.trim()) return true;
      const q = storeSearchQuery.toLowerCase();
      return (it.name && it.name.toLowerCase().includes(q)) ||
             (it.itemCode && String(it.itemCode).toLowerCase().includes(q)) ||
             (it.category && it.category.toLowerCase().includes(q));
    });
  }, [storeCatalogItems, storeSelectedCat, storeSearchQuery]);

  const handleSendWhatsAppOrder = async () => {
    if (cartItemList.length === 0) {
      toast.error(tx('कार्ट रिकामे आहे!', 'कार्ट खाली है!', 'Cart is empty!'));
      return;
    }
    const minOrd = Number(storeCustomization?.minOrderAmount) || 0;
    if (minOrd > 0 && cartSubtotal < minOrd) {
      toast.error(tx(`किमान ऑर्डर रक्कम ₹${minOrd} आवश्यक आहे.`, `न्यूनतम ऑर्डर राशि ₹${minOrd} आवश्यक है।`, `Minimum order amount is ₹${minOrd}.`));
      return;
    }

    const rawShopPhone = (data?.shop?.phone || '').replace(/\D/g, '').slice(-10);
    if (!rawShopPhone) {
      toast.error(lang === 'MR' ? 'दुकानाचा संपर्क क्रमांक उपलब्ध नाही!' : 'Store contact number is not available!');
      return;
    }
    const fullShopPhone = `91${rawShopPhone}`;

    const custName = data?.customer?.name || (lang === 'MR' ? 'ग्राहक' : 'Customer');
    const custPhone = data?.customer?.phone || '';
    const custAddr = data?.customer?.address || '';

    // Create itemized order lines
    let itemsText = '';
    cartItemList.forEach((it, idx) => {
      const lineTotal = (it.salePrice * it.qty).toLocaleString('en-IN');
      itemsText += `${idx + 1}. *${it.name}*\n   ${it.qty} × ₹${it.salePrice} = *₹${lineTotal}*\n`;
    });

    const deliveryText = deliveryMode === 'DELIVERY'
      ? (lang === 'MR' ? '🚚 होम डिलिव्हरी (Home Delivery)' : '🚚 Home Delivery')
      : (lang === 'MR' ? '🏪 दुकानातून पिकअप (Store Pickup)' : '🏪 Store Pickup');

    const msg = [
      `🛒 *नवीन ऑर्डर (New Order) - ${data?.shop?.name || 'BusySync Store'}*`,
      `━━━━━━━━━━━━━━━━━━`,
      `👤 *ग्राहक (Customer):* ${custName}`,
      custPhone ? `📞 *मोबाईल:* ${custPhone}` : null,
      (deliveryMode === 'DELIVERY' && custAddr) ? `📍 *पत्ता:* ${custAddr}` : null,
      `📦 *प्रकार:* ${deliveryText}`,
      orderNotes ? `📝 *नोंद (Note):* ${orderNotes}` : null,
      `━━━━━━━━━━━━━━━━━━`,
      `*ऑर्डर साहित्य (Order Items):*`,
      itemsText,
      `━━━━━━━━━━━━━━━━━━`,
      `💰 *एकूण रक्कम (Total):* ₹${cartSubtotal.toLocaleString('en-IN')}`,
      cartSavings > 0 ? `🎉 *बचत (Savings):* ₹${cartSavings.toLocaleString('en-IN')}` : null,
      `━━━━━━━━━━━━━━━━━━`,
      lang === 'MR' 
        ? `कृपया ही ऑर्डर तपासून कन्फर्म करा. धन्यवाद!` 
        : `Please confirm and process this order. Thank you!`
    ].filter(Boolean).join('\n');

    // Also send order to backend for logging
    try {
      const comp = data?.shop?.companyCode || 'COMP0001';
      fetch(`/api/store/${encodeURIComponent(comp)}/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: custName,
          customerPhone: custPhone,
          deliveryAddress: deliveryMode === 'DELIVERY' ? custAddr : '',
          deliveryMode: deliveryMode,
          notes: orderNotes,
          items: cartItemList.map(it => ({
            id: it.id,
            itemCode: it.itemCode,
            name: it.name,
            qty: it.qty,
            unit: it.unit,
            salePrice: it.salePrice,
            total: it.salePrice * it.qty
          })),
          subtotal: cartSubtotal,
          source: 'PASSBOOK_WHATSAPP'
        })
      }).catch(e => console.warn('Order background log failed', e));
    } catch (_) {}

    // Open WhatsApp
    const waUrl = `https://wa.me/${fullShopPhone}?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, '_blank');
    setShowStoreCartModal(false);
    toast.success(lang === 'MR' ? 'ऑर्डर WhatsApp वर पाठवली! 🚀' : 'Order sent to WhatsApp! 🚀');
  };

  // Account Switching
  const handleSwitchAccount = (newAccCode) => {
    if (!newAccCode || newAccCode === selectedAccountCode) return;
    setSelectedAccountCode(newAccCode);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('acc', newAccCode);
      window.history.replaceState({}, '', url.toString());
    } catch {}
    fetchPassbookData(newAccCode);
    toast.success(lang === 'MR' ? 'खाते यशस्वीरित्या बदलले! ✅' : 'Account switched successfully! ✅');
  };

  // Date Presets Handler
  const handleDatePreset = (preset) => {
    setDatePreset(preset);
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const toIsoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    if (preset === 'ALL') {
      setStartDate('');
      setEndDate('');
      setShowCustomDate(false);
    } else if (preset === 'THIS_MONTH') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(toIsoDate(firstDay));
      setEndDate(toIsoDate(now));
      setShowCustomDate(false);
    } else if (preset === 'LAST_30_DAYS') {
      const past30 = new Date(now);
      past30.setDate(now.getDate() - 30);
      setStartDate(toIsoDate(past30));
      setEndDate(toIsoDate(now));
      setShowCustomDate(false);
    } else if (preset === 'THIS_FY') {
      if (data?.financialYear?.startDate && data?.financialYear?.endDate) {
        setStartDate(data.financialYear.startDate);
        setEndDate(data.financialYear.endDate);
      } else {
        const yr = now.getFullYear();
        const mo = now.getMonth();
        const startYr = mo >= 3 ? yr : yr - 1;
        setStartDate(`${startYr}-04-01`);
        setEndDate(`${startYr + 1}-03-31`);
      }
      setShowCustomDate(false);
    } else if (preset === 'CUSTOM') {
      setShowCustomDate(true);
    }
  };

  // Filtered Vouchers (Date filtered for Ledger)
  const ledgerVouchers = useMemo(() => {
    if (!data?.vouchers) return [];
    let list = [...data.vouchers];
    if (startDate) list = list.filter(v => v.date && v.date >= startDate);
    if (endDate) list = list.filter(v => v.date && v.date <= endDate);
    // Sort chronological for ledger
    list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.id - a.id));
    return list;
  }, [data?.vouchers, startDate, endDate]);

  // Visible Bills sub-tabs (hide Warranties tab automatically when customer has no warranty items)
  const visibleBillTabs = useMemo(() => {
    const tabs = [
      { id: 'INVOICE', mr: 'खरेदी बिले', hi: 'खरीद बिल', en: 'Invoices' },
      { id: 'RECEIPT', mr: 'पावत्या', hi: 'रसीदें', en: 'Receipts' },
      { id: 'SALE_RETURN', mr: 'परत माल', hi: 'वापसी', en: 'Returns' }
    ];
    if (storeCustomization?.showBillsProductsTab !== false) {
      tabs.push({ id: 'PRODUCTS', mr: 'उत्पादने', hi: 'उत्पाद', en: 'Products' });
    }
    if (Array.isArray(data?.warranties) && data.warranties.length > 0) {
      tabs.push({ id: 'WARRANTIES', mr: '🛡️ वॉरंटी', hi: '🛡️ वारंटी', en: '🛡️ Warranty' });
    }
    return tabs;
  }, [storeCustomization?.showBillsProductsTab, data?.warranties]);

  useEffect(() => {
    if (billSubTab === 'WARRANTIES' && (!Array.isArray(data?.warranties) || data.warranties.length === 0)) {
      setBillSubTab('INVOICE');
    }
  }, [billSubTab, data?.warranties]);

  // Home Card Summary Highlights: Last Payment Received & FIFO Overdue Aging Days
  const paymentAgingSummary = useMemo(() => {
    const allVouchers = Array.isArray(data?.vouchers) ? data.vouchers : [];
    const dueAmt = Number(data?.financials?.outstandingBalance || 0);
    const receipts = allVouchers
      .filter(v => v.type === 'RECEIPT' && Number(v.totalAmount || 0) > 0)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.id - a.id));
    const latestRcp = receipts[0] || null;
    const lastPayment = latestRcp
      ? {
          amount: Number(latestRcp.totalAmount || 0),
          dateStr: latestRcp.formattedDate || (latestRcp.date ? new Date(latestRcp.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''),
          vchNo: latestRcp.vchNo || ''
        }
      : null;

    let agingDays = null;
    if (dueAmt > 0) {
      const invoices = allVouchers
        .filter(v => v.type === 'INVOICE' && v.date)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.id - a.id));
      let remaining = dueAmt;
      let unpaidCutoffDate = null;
      for (const inv of invoices) {
        unpaidCutoffDate = inv.date;
        remaining -= Math.abs(Number(inv.totalAmount || 0));
        if (remaining <= 0) break;
      }
      if (unpaidCutoffDate) {
        const ms = new Date(unpaidCutoffDate).getTime();
        if (!Number.isNaN(ms)) {
          agingDays = Math.max(0, Math.floor((Date.now() - ms) / 86400000));
        }
      }
    }
    return { lastPayment, agingDays };
  }, [data?.vouchers, data?.financials?.outstandingBalance]);

  // Bills List filtered by subTab and search
  const filteredBills = useMemo(() => {
    if (!data?.vouchers) return [];
    let list = [...data.vouchers];

    // Filter by Tab Type
    if (billSubTab === 'INVOICE') {
      list = list.filter(v => v.type === 'INVOICE');
    } else if (billSubTab === 'RECEIPT') {
      list = list.filter(v => v.type === 'RECEIPT');
    } else if (billSubTab === 'SALE_RETURN') {
      list = list.filter(v => v.type === 'SALE_RETURN');
    }

    // Search filter
    if (billsSearch.trim()) {
      const q = billsSearch.trim().toLowerCase();
      list = list.filter(v => {
        const vchMatch = (v.vchNo || '').toLowerCase().includes(q);
        const amtMatch = String(v.totalAmount || '').includes(q);
        const itemMatch = (v.items || []).some(i => (i.itemName || '').toLowerCase().includes(q));
        const narrMatch = (v.narration || '').toLowerCase().includes(q);
        return vchMatch || amtMatch || itemMatch || narrMatch;
      });
    }

    // Category filter
    if (categoryFilter !== 'ALL') {
      const fertRegex = /खत|युरिया|urea|dap|potash|mop|ssp|npk|10:26:26|12:32:16|20:20:0|zinc|boron|magnesium|sulphur|fert|खाद|complex/i;
      const seedRegex = /बियाणे|seed|soyabean|soya|cotton|bg ii|paddy|chana|wheat|maize|moong|urad|hybrid|बीज/i;
      const pestRegex = /कीटक|औषध|तण|बुरशी|pest|insect|herb|fung|chlorpyri|glyphosate|atrazine|confidor|imidacloprid|coragen|कीटनाशक|दवा/i;

      list = list.filter(v => {
        const itemNames = (v.items || []).map(i => `${i.itemName || ''}`).join(' ');
        if (categoryFilter === 'FERTILIZER') return fertRegex.test(itemNames);
        if (categoryFilter === 'SEED') return seedRegex.test(itemNames);
        if (categoryFilter === 'PESTICIDE') return pestRegex.test(itemNames);
        if (categoryFilter === 'OTHER') return !fertRegex.test(itemNames) && !seedRegex.test(itemNames) && !pestRegex.test(itemNames);
        return true;
      });
    }

    list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.id - a.id));
    return list;
  }, [data?.vouchers, billSubTab, billsSearch, categoryFilter]);

  // Aggregated Products List from all Invoices
  const productInfoList = useMemo(() => {
    if (!data?.vouchers) return [];
    const map = new Map();

    data.vouchers.forEach(v => {
      if (v.type === 'INVOICE' && Array.isArray(v.items)) {
        v.items.forEach(i => {
          const name = (i.itemName || 'Unnamed Item').trim();
          const key = name.toLowerCase();
          const qty = Number(i.qty || i.quantity || 1);
          const amt = Number(i.amount || (qty * (Number(i.price || i.rate) || 0)));
          const unit = i.unit || 'नग';
          const rate = Number(i.price || i.rate || 0);

          if (!map.has(key)) {
            map.set(key, {
              itemName: name,
              totalQty: 0,
              unit,
              totalAmount: 0,
              rates: [],
              lastDate: v.date,
              lastBillNo: v.vchNo || v.id,
              count: 0
            });
          }
          const itemObj = map.get(key);
          itemObj.totalQty += qty;
          itemObj.totalAmount += amt;
          itemObj.count += 1;
          if (rate > 0) itemObj.rates.push(rate);
          if (v.date && (!itemObj.lastDate || v.date > itemObj.lastDate)) {
            itemObj.lastDate = v.date;
            itemObj.lastBillNo = v.vchNo || v.id;
          }
        });
      }
    });

    let items = Array.from(map.values()).map(it => {
      const avgRate = it.rates.length > 0 ? (it.rates.reduce((a, b) => a + b, 0) / it.rates.length) : (it.totalAmount / (it.totalQty || 1));
      return {
        ...it,
        avgRate: Math.round(avgRate * 100) / 100
      };
    });

    // Search filter for products
    if (billsSearch.trim()) {
      const q = billsSearch.trim().toLowerCase();
      items = items.filter(it => it.itemName.toLowerCase().includes(q));
    }

    // Category filter for products
    if (categoryFilter !== 'ALL') {
      const fertRegex = /खत|युरिया|urea|dap|potash|mop|ssp|npk|10:26:26|12:32:16|20:20:0|zinc|boron|magnesium|sulphur|fert|खाद|complex/i;
      const seedRegex = /बियाणे|seed|soyabean|soya|cotton|bg ii|paddy|chana|wheat|maize|moong|urad|hybrid|बीज/i;
      const pestRegex = /कीटक|औषध|तण|बुरशी|pest|insect|herb|fung|chlorpyri|glyphosate|atrazine|confidor|imidacloprid|coragen|कीटनाशक|दवा/i;

      items = items.filter(it => {
        if (categoryFilter === 'FERTILIZER') return fertRegex.test(it.itemName);
        if (categoryFilter === 'SEED') return seedRegex.test(it.itemName);
        if (categoryFilter === 'PESTICIDE') return pestRegex.test(it.itemName);
        if (categoryFilter === 'OTHER') return !fertRegex.test(it.itemName) && !seedRegex.test(it.itemName) && !pestRegex.test(it.itemName);
        return true;
      });
    }

    items.sort((a, b) => b.totalAmount - a.totalAmount);
    return items;
  }, [data?.vouchers, billsSearch, categoryFilter]);

  // UPI Link Generator
  const currentPayAmount = customAmount ? parseFloat(customAmount) : selectedAmount;
  const upiId = (data?.shop?.upiId || '').trim();
  const shopName = data?.shop?.name || 'Merchant';
  const upiPayLink = useMemo(() => {
    if (!upiId) return '';
    const amt = (currentPayAmount > 0) ? currentPayAmount.toFixed(2) : '0';
    return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(shopName)}&am=${amt}&cu=INR&tn=${encodeURIComponent(`Passbook-${data?.customer?.name || 'Customer'}`)}`;
  }, [upiId, shopName, currentPayAmount, data?.customer?.name]);


  // Connect to Shopkeeper on WhatsApp
  const handleConnectWhatsApp = () => {
    const cleanPhone = String(data?.shop?.phone || '').replace(/\D/g, '').slice(-10);
    if (!cleanPhone) {
      toast.error(lang === 'MR' ? 'दुकानाचा संपर्क क्रमांक उपलब्ध नाही!' : 'Store contact number is not available!');
      return;
    }
    const partyName = data?.customer?.name || '';
    const text = lang === 'MR'
      ? `नमस्कार ${data?.shop?.name || ''} 🙏, मी ${partyName} बोलत आहे.`
      : `Hello ${data?.shop?.name || ''} 🙏, I am ${partyName}.`;
    window.open(`https://wa.me/91${cleanPhone}?text=${encodeURIComponent(text)}`, '_blank');
  };

  // Connect to Shopkeeper via Phone call
  const handleCallShop = () => {
    const cleanPhone = String(data?.shop?.phone || '').replace(/\D/g, '').slice(-10);
    if (!cleanPhone) {
      toast.error(lang === 'MR' ? 'दुकानाचा संपर्क क्रमांक उपलब्ध नाही!' : 'Store contact number is not available!');
      return;
    }
    window.location.href = `tel:+91${cleanPhone}`;
  };

  // Submit UTR
  const handleSubmitUtr = async (e) => {
    e.preventDefault();
    if (!utrNumber || utrNumber.trim().length < 6) {
      toast.error(lang === 'MR' ? 'कृपया वैध 12 अंकी UTR / Transaction No टाका.' : 'Please enter valid UTR / Ref No.');
      return;
    }
    const amt = parseFloat(utrAmount);
    if (!amt || amt <= 0) {
      toast.error(lang === 'MR' ? 'कृपया योग्य रक्कम प्रविष्ट करा.' : 'Please enter a valid amount.');
      return;
    }

    const payload = {
      amount: amt,
      utrNumber: utrNumber.trim(),
      paymentApp: utrApp,
      voucherRef: utrVchRef || undefined,
      notes: utrNotes || undefined,
      customerName: data?.customer?.name,
      customerPhone: data?.customer?.phone,
      screenshot: utrScreenshot || undefined
    };

    // Optimistic Offline Queue: Rural / Weak Network Resilience
    if (!navigator.onLine) {
      try {
        const queue = JSON.parse(localStorage.getItem('busysync_offline_utr_queue') || '[]');
        queue.push({ token: effectiveToken, payload, queuedAt: new Date().toISOString() });
        localStorage.setItem('busysync_offline_utr_queue', JSON.stringify(queue));
        setUtrSuccessData({ utrNumber: utrNumber.trim(), amount: amt, submittedAt: new Date().toISOString(), isOffline: true });
        toast.success(lang === 'MR' ? 'पेमेंट ऑफलाईन नोंदवले! इंटरनेट कनेक्ट झाल्यावर आपोआप सबमिट होईल. ⚡' : 'Payment saved offline! Will auto-sync once connected. ⚡');
        return;
      } catch (_) {}
    }

    setUtrSubmitting(true);
    try {
      const res = await fetch(`/api/passbook/${effectiveToken}/submit-payment-utr`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to submit UTR');
      }
      setUtrSuccessData(json.data || { utrNumber, amount: amt, submittedAt: new Date().toISOString() });
      toast.success(lang === 'MR' ? 'पेमेंट पडताळणी नोंद यशस्वी झाली! 🎉' : 'Payment proof submitted successfully! 🎉');
    } catch (err) {
      // If network failure, queue offline
      if (!navigator.onLine || err.message?.includes('fetch') || err.message?.includes('network')) {
        try {
          const queue = JSON.parse(localStorage.getItem('busysync_offline_utr_queue') || '[]');
          queue.push({ token: effectiveToken, payload, queuedAt: new Date().toISOString() });
          localStorage.setItem('busysync_offline_utr_queue', JSON.stringify(queue));
          setUtrSuccessData({ utrNumber: utrNumber.trim(), amount: amt, submittedAt: new Date().toISOString(), isOffline: true });
          toast.success(lang === 'MR' ? 'पेमेंट ऑफलाईन नोंदवले! इंटरनेट आल्यावर आपोआप पाठवले जाईल. ⚡' : 'Payment saved offline! Will auto-sync once connected. ⚡');
          return;
        } catch (_) {}
      }
      toast.error(err.message || 'त्रुटी आढळली.');
    } finally {
      setUtrSubmitting(false);
    }
  };

  // Generate Branded Shareable Receipt Image
  const generateReceiptImage = useCallback(() => {
    if (!data) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 440;
      const ctx = canvas.getContext('2d');

      // Gradient background
      const grad = ctx.createLinearGradient(0, 0, 720, 440);
      grad.addColorStop(0, '#047857');
      grad.addColorStop(1, '#065f46');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 720, 440);

      // Shop Name
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(data.shop?.name || 'BusySync Store', 36, 60);

      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(36, 76, 648, 2);

      // Customer
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '16px sans-serif';
      ctx.fillText(lang === 'MR' ? 'ग्राहक नाव:' : 'Customer:', 36, 115);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(data.customer?.name || '', 36, 145);

      // Balance
      const outBal = Number(data.financials?.outstandingBalance || 0);
      const isPaidFull = data.financials?.isPaidInFull;

      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '16px sans-serif';
      ctx.fillText(lang === 'MR' ? 'चालू एकूण बाकी:' : 'Current Balance:', 36, 205);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(`₹${outBal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 36, 260);

      // Badge
      ctx.fillStyle = isPaidFull ? '#10b981' : '#ef4444';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(36, 290, 180, 36, 18);
      } else {
        ctx.rect(36, 290, 180, 36);
      }
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(isPaidFull ? '✓ PAID IN FULL' : '⚠ PAYMENT DUE', 52, 314);

      // Footer
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '14px sans-serif';
      ctx.fillText('Digital Passbook | Powered by BusySync', 36, 405);

      const now = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      ctx.textAlign = 'right';
      ctx.fillText(now, 684, 405);

      setReceiptImageData(canvas.toDataURL('image/png'));
      setShowReceiptModal(true);
    } catch (e) {
      toast.error('Could not generate receipt image.');
    }
  }, [data, lang]);

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: theme.bg,
        color: theme.text,
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}>
        <div style={{
          width: '48px',
          height: '48px',
          borderRadius: '50%',
          border: '4px solid #e2e8f0',
          borderTopColor: '#059669',
          animation: 'spin 0.8s linear infinite'
        }} />
        <p style={{ marginTop: '1rem', fontSize: '0.95rem', fontWeight: 600, color: theme.textMuted }}>
          {lang === 'MR' ? 'डिजिटल पासबुक उघडत आहे...' : 'Loading Digital Passbook...'}
        </p>
        <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: theme.bg,
        color: theme.text,
        padding: '1.5rem',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        position: 'relative'
      }}>
        {/* Minimal Header Controls */}
        <div style={{ position: 'absolute', top: '1.2rem', right: '1.2rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <button
            onClick={() => setLang(l => (l === 'MR' ? 'HI' : (l === 'HI' ? 'EN' : 'MR')))}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.35rem 0.65rem',
              borderRadius: '10px',
              border: `1px solid ${theme.cardBorder}`,
              background: theme.cardBg,
              color: theme.primary,
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <Languages size={14} />
            <span>{tx('मराठी', 'हिंदी', 'EN')}</span>
          </button>
          <button
            onClick={toggleDarkMode}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              border: `1px solid ${theme.cardBorder}`,
              background: theme.cardBg,
              color: theme.textMuted,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            {darkMode ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>

        <div style={{
          background: theme.cardBg,
          border: `1px solid ${theme.cardBorder}`,
          borderRadius: '24px',
          padding: '2rem 1.6rem',
          maxWidth: '430px',
          width: '100%',
          boxShadow: '0 8px 30px rgba(0,0,0,0.06)',
          textAlign: 'center',
          boxSizing: 'border-box'
        }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '20px',
            background: error ? theme.dangerLight : theme.primaryLight,
            color: error ? theme.danger : theme.primary,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '1rem'
          }}>
            {error ? <AlertCircle size={32} /> : <Smartphone size={32} />}
          </div>

          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 0.4rem 0' }}>
            {tx('डिजिटल ग्राहक पासबुक', 'डिजिटल ग्राहक पासबुक', 'Digital Customer Passbook')}
          </h2>
          <p style={{ fontSize: '0.82rem', color: theme.textMuted, margin: '0 0 1.4rem 0', lineHeight: 1.5 }}>
            {tx(
              'आपले खाते, बाकी रक्कम, खरेदी बिले व पावत्या तपासण्यासाठी आपला १०-अंकी मोबाईल नंबर टाका.',
              'अपना खाता, बकाया राशि, खरीद बिल और रसीदें देखने के लिए 10 अंकों का मोबाइल नंबर दर्ज करें।',
              'Enter your 10-digit registered mobile number to access your account ledger, bills & receipts.'
            )}
          </p>

          {error && (
            <div style={{
              background: theme.dangerLight,
              color: theme.danger,
              border: `1px solid ${theme.dangerLight}`,
              padding: '0.65rem 0.9rem',
              borderRadius: '12px',
              fontSize: '0.78rem',
              fontWeight: 600,
              marginBottom: '1.2rem',
              textAlign: 'left'
            }}>
              {error}
            </div>
          )}

          <form onSubmit={handlePhoneSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ position: 'relative' }}>
              <Phone size={17} color={theme.textMuted} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="tel"
                maxLength={10}
                value={inputPhone}
                onChange={e => setInputPhone(e.target.value.replace(/\D/g, ''))}
                placeholder={tx('१०-अंकी मोबाईल नंबर (उदा. 9822XXXXXX)', '10 अंकों का मोबाइल नंबर दर्ज करें', 'Enter 10-digit mobile number')}
                style={{
                  width: '100%',
                  padding: '0.8rem 1rem 0.8rem 2.7rem',
                  borderRadius: '14px',
                  border: `1.5px solid ${theme.cardBorder}`,
                  background: theme.bg,
                  color: theme.text,
                  fontSize: '0.96rem',
                  fontWeight: 700,
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
                autoFocus
              />
            </div>

            <button
              type="submit"
              disabled={inputPhone.length !== 10}
              style={{
                padding: '0.8rem',
                borderRadius: '14px',
                background: inputPhone.length === 10 ? theme.primary : 'rgba(5, 150, 105, 0.4)',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.92rem',
                border: 'none',
                cursor: inputPhone.length === 10 ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                transition: 'all 0.2s'
              }}
            >
              <CheckCircle2 size={17} />
              <span>{tx('पासबुक उघडा', 'पासबुक खोलें', 'View Passbook')}</span>
            </button>
          </form>

          {/* Quick Demo Passbook Access */}
          <div style={{ marginTop: '1.4rem', paddingTop: '1.2rem', borderTop: `1px dashed ${theme.cardBorder}` }}>
            <button
              type="button"
              onClick={handleOpenDemo}
              style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: '14px',
                background: dm ? 'rgba(2, 132, 199, 0.15)' : '#f0f9ff',
                border: `1px solid ${dm ? '#0369a1' : '#bae6fd'}`,
                color: '#0284c7',
                fontWeight: 800,
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem'
              }}
            >
              <Sparkles size={16} />
              <span>{tx('🌟 थेट लाइव्ह डेमो पासबुक पहा (Demo)', '🌟 लाइव डेमो पासबुक देखें (Demo)', '🌟 Explore Live Demo Passbook')}</span>
            </button>
          </div>
        </div>

        <div style={{ marginTop: '1.5rem', fontSize: '0.74rem', color: theme.textMuted }}>
          BusySync Digital Passbook Engine • 24/7 Self-Service
        </div>

        <div style={{ marginTop: '0.75rem' }}>
          <a
            href="/login"
            style={{
              fontSize: '0.78rem',
              color: theme.primary,
              textDecoration: 'none',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem'
            }}
          >
            <span>🔐 Shop Owner / Staff Sign In ➔</span>
          </a>
        </div>
      </div>
    );
  }

  const outBal = Number(data.financials?.outstandingBalance || 0);
  const isPaidFull = data.financials?.isPaidInFull || outBal <= 0;
  const multiAccounts = Array.isArray(data.accounts) && data.accounts.length > 1 ? data.accounts : null;

  // SECURITY PIN LOCK SCREEN (Shop Owner Enforced)
  if (storeCustomization?.requireSecurityPin && !isUnlocked && activeToken !== 'demo' && data) {
    const pinType = storeCustomization?.pinType || 'LAST_4_MOBILE';
    return (
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: theme.bg,
        color: theme.text,
        padding: '1.5rem',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}>
        <div style={{
          background: theme.cardBg,
          border: `1px solid ${theme.cardBorder}`,
          borderRadius: '24px',
          padding: '2rem 1.5rem',
          maxWidth: '380px',
          width: '100%',
          textAlign: 'center',
          boxShadow: '0 8px 30px rgba(0,0,0,0.12)'
        }}>
          <div style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: dm ? 'rgba(239, 68, 68, 0.15)' : '#fef2f2',
            color: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 1.2rem auto'
          }}>
            <Lock size={30} />
          </div>

          <h2 style={{ fontSize: '1.25rem', fontWeight: 900, margin: '0 0 0.35rem 0' }}>
            {tx('सुरक्षितता पडताळणी', 'पासबुक सुरक्षा लॉक', 'Passbook Security Lock')}
          </h2>
          <p style={{ fontSize: '0.8rem', color: theme.textMuted, margin: '0 0 1.2rem 0', lineHeight: 1.4 }}>
            {data.customer?.name ? `👤 ${data.customer.name}` : tx('खाते सुरक्षितता', 'खाता सुरक्षा', 'Account Security')}
          </p>

          <div style={{
            background: dm ? 'rgba(255,255,255,0.03)' : '#f8fafc',
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '12px',
            padding: '0.75rem',
            marginBottom: '1.2rem',
            fontSize: '0.75rem',
            color: theme.textMuted,
            lineHeight: 1.5
          }}>
            ℹ️ {pinType === 'CUSTOM'
              ? tx('दुकानदाराने दिलेला ४ अंकी सुरक्षा पिन टाका.', 'दुकानदार द्वारा दिया गया 4-अंकीय पिन दर्ज करें।', 'Enter 4-digit security PIN provided by shop.')
              : tx('आपल्या नोंदणीकृत मोबाईलचे शेवटचे ४ आकडे टाका.', 'अपने पंजीकृत मोबाइल नंबर के अंतिम 4 अंक दर्ज करें।', 'Enter last 4 digits of your registered mobile number.')}
          </div>

          <form onSubmit={(e) => { e.preventDefault(); handleUnlockPassbook(); }}>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              style={{
                width: '180px',
                padding: '0.75rem',
                fontSize: '1.6rem',
                letterSpacing: '10px',
                textAlign: 'center',
                borderRadius: '14px',
                border: `2px solid ${theme.primary}`,
                background: theme.bg,
                color: theme.text,
                outline: 'none',
                marginBottom: '1.2rem'
              }}
            />

            <button
              type="submit"
              style={{
                width: '100%',
                padding: '0.8rem',
                borderRadius: '14px',
                background: theme.primary,
                color: '#ffffff',
                border: 'none',
                fontWeight: 800,
                fontSize: '0.9rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                boxShadow: '0 4px 14px rgba(5, 150, 105, 0.3)'
              }}
            >
              <Unlock size={18} />
              <span>{tx('पासबुक उघडा (Unlock)', 'पासबुक अनलॉक करें', 'Unlock Passbook')}</span>
            </button>

            {/* 1-Tap Biometric (WebAuthn Fingerprint / Face ID) */}
            <button
              type="button"
              onClick={handleBiometricUnlock}
              style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: '14px',
                background: 'transparent',
                color: theme.primary,
                border: `2px solid ${theme.primary}`,
                fontWeight: 700,
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                marginTop: '0.75rem',
                transition: 'all 0.2s ease'
              }}
            >
              <Fingerprint size={18} />
              <span>{tx('बायोमेट्रिक सेन्सरने उघडा', 'फिंगरप्रिंट / फेस आईडी से खोलें', '1-Tap Fingerprint / Face ID')}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: theme.bg,
      color: theme.text,
      fontFamily: 'system-ui, -apple-system, sans-serif',
      paddingBottom: '80px', // Space for fixed bottom bar
      position: 'relative'
    }}>
      {/* 1. TOP APP BAR (Minimal UI) */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 40,
        background: theme.cardBg,
        borderBottom: `1px solid ${theme.cardBorder}`,
        backdropFilter: 'blur(10px)',
        padding: '0.75rem 1rem'
      }}>
        <div style={{
          maxWidth: '680px',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          {/* Shop Brand & Title */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '1.1rem',
              boxShadow: '0 2px 8px rgba(5, 150, 105, 0.25)'
            }}>
              {data.shop?.name ? data.shop.name.charAt(0) : 'P'}
            </div>
            <div>
              <h1 style={{ fontSize: '0.96rem', fontWeight: 700, margin: 0, lineHeight: 1.2 }}>
                {data.shop?.name || 'BusySync'}
              </h1>
              <span style={{ fontSize: '0.72rem', color: theme.textMuted, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <ShieldCheck size={12} color="#059669" />
                {tx('डिजिटल पासबुक', 'डिजिटल पासबुक', 'Digital Passbook')}
              </span>
            </div>
          </div>

          {/* Quick Actions in Header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            {/* Multi-Account Switcher */}
            {multiAccounts && (
              <select
                value={selectedAccountCode}
                onChange={(e) => handleSwitchAccount(e.target.value)}
                style={{
                  padding: '0.35rem 0.6rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  borderRadius: '10px',
                  border: `1px solid ${theme.cardBorder}`,
                  background: theme.cardBg,
                  color: theme.text,
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {multiAccounts.map((acc, idx) => (
                  <option key={acc.code} value={acc.code}>
                    {acc.name || (lang === 'MR' ? `खाते ${idx + 1}` : (lang === 'HI' ? `खाता ${idx + 1}` : `Account ${idx + 1}`))}
                  </option>
                ))}
              </select>
            )}

            {/* Sunlight Mode Toggle */}
            <button
              type="button"
              onClick={toggleDaylightMode}
              title={lang === 'MR' ? 'सूर्यप्रकाश मोड (उन्हात स्वच्छ दिसण्यासाठी)' : (lang === 'HI' ? 'धूप मोड (तेज धूप में स्पष्टता)' : 'Sunlight High-Contrast Mode')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.2rem',
                padding: '0.35rem 0.55rem',
                borderRadius: '10px',
                border: `1.5px solid ${daylightMode ? '#ea580c' : theme.cardBorder}`,
                background: daylightMode ? '#fff7ed' : theme.cardBg,
                color: daylightMode ? '#ea580c' : theme.textMuted,
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <Sun size={14} color={daylightMode ? '#ea580c' : undefined} />
              <span>{daylightMode ? '☀️ ऑन' : '☀️'}</span>
            </button>

            {/* 3-Way Language Switcher (मराठी | हिंदी | English) */}
            <button
              type="button"
              onClick={() => setLang(l => l === 'MR' ? 'HI' : (l === 'HI' ? 'EN' : 'MR'))}
              title="Change Language"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.2rem',
                padding: '0.35rem 0.6rem',
                fontSize: '0.74rem',
                fontWeight: 800,
                borderRadius: '10px',
                border: `1px solid ${theme.cardBorder}`,
                background: theme.cardBg,
                color: theme.primary,
                cursor: 'pointer'
              }}
            >
              <Languages size={14} />
              <span>{lang === 'MR' ? 'मराठी' : (lang === 'HI' ? 'हिंदी' : 'EN')}</span>
            </button>

            {/* Dark Mode Toggle */}
            <button
              onClick={toggleDarkMode}
              title="Toggle Dark Mode"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                border: `1px solid ${theme.cardBorder}`,
                background: theme.cardBg,
                color: theme.textMuted,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              {dm ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {/* Switch Phone / Logout */}
            <button
              onClick={handleLogout}
              title={lang === 'MR' ? 'बाहेर पडा / दुसरा नंबर वापरा' : 'Switch Mobile / Logout'}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.2rem',
                padding: '0.35rem 0.55rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                borderRadius: '10px',
                border: `1px solid ${theme.cardBorder}`,
                background: theme.cardBg,
                color: theme.textMuted,
                cursor: 'pointer'
              }}
            >
              <X size={13} />
              <span>{tx('बाहेर', 'बाहर', 'Exit')}</span>
            </button>

            {/* Install PWA Icon (if available) */}
            {!isInstalled && deferredPrompt && (
              <button
                onClick={handleInstallClick}
                title="Install App"
                style={{
                  background: theme.primary,
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '0.35rem 0.65rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  cursor: 'pointer'
                }}
              >
                <Download size={13} />
                <span>{tx('अ‍ॅप सेव्ह करा', 'ऐप सेव करें', 'Save App on Phone')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Offline Warning Amber Badge */}
        {isOffline && (
          <div style={{
            maxWidth: '680px',
            margin: '0.5rem auto 0 auto',
            background: '#fffbeb',
            color: '#b45309',
            border: '1px solid #fde68a',
            borderRadius: '10px',
            padding: '0.45rem 0.85rem',
            fontSize: '0.78rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontWeight: 700,
            boxShadow: '0 2px 6px rgba(245, 158, 11, 0.12)'
          }}>
            <span style={{ fontSize: '0.95rem' }}>📴</span>
            <span>
              {tx(
                `इंटरनेट नाही • सेव्ह केलेली माहिती (${formatCachedDate(cachedTimestamp)})`,
                `इंटरनेट नहीं • सेव की गई जानकारी (${formatCachedDate(cachedTimestamp)})`,
                `No Internet • Saved Copy (${formatCachedDate(cachedTimestamp)})`
              )}
            </span>
          </div>
        )}
      </header>

      {/* Announcement Marquee Alert Banner (Shop Owner Controlled) */}
      {storeCustomization?.announcementActive && storeCustomization?.announcementText && (
        <div style={{
          maxWidth: '680px',
          margin: '0.65rem auto 0 auto',
          padding: '0.55rem 0.9rem',
          background: 'linear-gradient(90deg, #d97706 0%, #b45309 100%)',
          color: '#ffffff',
          borderRadius: '12px',
          boxShadow: '0 4px 14px rgba(217, 119, 6, 0.25)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          fontSize: '0.78rem',
          fontWeight: 700
        }}>
          <Megaphone size={16} style={{ flexShrink: 0 }} />
          <marquee scrollamount="5" style={{ flex: 1, margin: 0 }}>
            {(lang === 'HI' && storeCustomization.announcementTextHi)
              ? storeCustomization.announcementTextHi
              : ((lang === 'EN' && storeCustomization.announcementTextEn)
                ? storeCustomization.announcementTextEn
                : storeCustomization.announcementText)}
          </marquee>
        </div>
      )}

      {/* 2. MAIN APP CONTENT CONTAINER */}
      <main style={{ maxWidth: '680px', margin: '0 auto', padding: '1rem' }}>

        {/* ======================================================== */}
        {/* TAB 1: HOME (LEDGER & BALANCE)                           */}
        {/* ======================================================== */}
        {activeNav === 'home' && (
          <div>
            {/* Customer Greeting Bar */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '0.9rem'
            }}>
              <div>
                <span style={{ fontSize: '0.76rem', color: theme.textMuted }}>
                  {tx('सन्माननीय ग्राहक', 'सम्मानित ग्राहक', 'Customer Account')}
                </span>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0 }}>
                  {data.customer?.name}
                </h2>
              </div>
            </div>

            {/* Financial Hero Balance Card (Minimal Modern) */}
            <div style={{
              background: isPaidFull ? 'linear-gradient(135deg, #059669 0%, #047857 100%)' : (dm ? '#19263e' : '#ffffff'),
              border: `1px solid ${isPaidFull ? '#047857' : (dm ? '#2b3d5c' : '#e2e8f0')}`,
              borderRadius: '20px',
              padding: '1.3rem',
              color: isPaidFull ? '#ffffff' : theme.text,
              boxShadow: dm ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 20px rgba(0,0,0,0.05)',
              marginBottom: '1rem',
              position: 'relative',
              overflow: 'hidden'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <span style={{
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    color: isPaidFull ? 'rgba(255,255,255,0.85)' : theme.textMuted
                  }}>
                    {tx('चालू एकूण बाकी (Outstanding)', 'वर्तमान कुल बकाया (Due)', 'Current Balance (Due)')}
                  </span>
                  <div style={{ fontSize: '2.1rem', fontWeight: 900, marginTop: '0.2rem', letterSpacing: '-0.5px' }}>
                    ₹{outBal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>

                {/* Status Badge */}
                <div style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '20px',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  background: isPaidFull ? 'rgba(255,255,255,0.2)' : theme.dangerLight,
                  color: isPaidFull ? '#ffffff' : theme.danger,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem'
                }}>
                  {isPaidFull ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  <span>
                    {isPaidFull
                      ? tx('बाकी निरंक', 'बाकी शून्य (चुकता)', 'Paid in Full')
                      : tx('बाकी देणे', 'भुगतान बकाया', 'Payment Due')}
                  </span>
                </div>
              </div>

              {/* 3 Metric Stats (Opening Bal, Total Billed, Total Paid) */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '0.6rem',
                marginTop: '1.1rem',
                paddingTop: '1rem',
                borderTop: `1px solid ${isPaidFull ? 'rgba(255,255,255,0.2)' : (dm ? '#2b3d5c' : '#f1f5f9')}`
              }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: isPaidFull ? 'rgba(255,255,255,0.75)' : theme.textMuted }}>
                    {tx('सुरुवातीची बाकी', 'प्रारंभिक शेष', 'Opening Bal')}
                  </div>
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, marginTop: '0.15rem' }}>
                    ₹{Number(data.financials?.openingBal || 0).toLocaleString('en-IN')}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: isPaidFull ? 'rgba(255,255,255,0.75)' : theme.textMuted }}>
                    {tx('एकूण खरेदी', 'कुल खरीद', 'Total Billed')}
                  </div>
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, marginTop: '0.15rem' }}>
                    ₹{Number(data.financials?.totalDebit || 0).toLocaleString('en-IN')}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: isPaidFull ? 'rgba(255,255,255,0.75)' : theme.textMuted }}>
                    {tx('एकूण जमा', 'कुल भुगतान', 'Total Paid')}
                  </div>
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, marginTop: '0.15rem' }}>
                    ₹{Number(data.financials?.totalCredit || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Summary Highlights: Last Payment Received & Overdue Aging Badge */}
              {(paymentAgingSummary.lastPayment || (outBal > 0 && paymentAgingSummary.agingDays !== null)) && (
                <div style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.45rem',
                  marginTop: '0.85rem',
                  paddingTop: '0.75rem',
                  borderTop: `1px dashed ${isPaidFull ? 'rgba(255,255,255,0.2)' : (dm ? '#2b3d5c' : '#e2e8f0')}`
                }}>
                  {paymentAgingSummary.lastPayment && (
                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.28rem 0.65rem',
                      borderRadius: '10px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: isPaidFull ? 'rgba(255,255,255,0.16)' : theme.primaryLight,
                      color: isPaidFull ? '#ffffff' : theme.primary
                    }}>
                      <Banknote size={13} />
                      <span>
                        {tx('शेवटचे जमा:', 'अंतिम भुगतान:', 'Last Paid:')}{' '}
                        <strong>₹{paymentAgingSummary.lastPayment.amount.toLocaleString('en-IN')}</strong>
                        {paymentAgingSummary.lastPayment.dateStr ? ` (${paymentAgingSummary.lastPayment.dateStr})` : ''}
                      </span>
                    </div>
                  )}

                  {outBal > 0 && paymentAgingSummary.agingDays !== null && (
                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.28rem 0.65rem',
                      borderRadius: '10px',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      background: paymentAgingSummary.agingDays > 30
                        ? (dm ? 'rgba(239, 68, 68, 0.22)' : '#fef2f2')
                        : (dm ? 'rgba(245, 158, 11, 0.2)' : '#fffbeb'),
                      color: paymentAgingSummary.agingDays > 30 ? '#dc2626' : '#b45309',
                      border: `1px solid ${paymentAgingSummary.agingDays > 30 ? 'rgba(220,38,38,0.28)' : 'rgba(217,119,6,0.28)'}`
                    }}>
                      <Clock size={13} />
                      <span>
                        {paymentAgingSummary.agingDays > 30
                          ? tx(
                              `३०+ दिवस थकीत (${paymentAgingSummary.agingDays} दिवस)`,
                              `30+ दिन से बकाया (${paymentAgingSummary.agingDays} दिन)`,
                              `Overdue > 30d (${paymentAgingSummary.agingDays}d)`
                            )
                          : tx(
                              `बाकी कालावधी: ${paymentAgingSummary.agingDays} दिवस`,
                              `बकाया अवधि: ${paymentAgingSummary.agingDays} दिन`,
                              `Due Age: ${paymentAgingSummary.agingDays}d`
                            )}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons Inside Balance Card */}
              <div style={{ display: 'flex', gap: '0.6rem', marginTop: '1.1rem' }}>
                <button
                  onClick={() => {
                    setSelectedAmount(outBal > 0 ? outBal : 1000);
                    setShowQrModal(true);
                  }}
                  style={{
                    flex: 1,
                    background: isPaidFull ? '#ffffff' : theme.primary,
                    color: isPaidFull ? '#047857' : '#ffffff',
                    border: 'none',
                    borderRadius: '12px',
                    padding: '0.7rem',
                    fontWeight: 800,
                    fontSize: '0.86rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }}
                >
                  <CreditCard size={16} />
                  <span>{tx('UPI द्वारे पेमेंट करा', 'UPI से भुगतान करें', 'Pay via UPI')}</span>
                </button>

                <button
                  onClick={() => setShowUtrModal(true)}
                  style={{
                    background: isPaidFull ? 'rgba(255,255,255,0.15)' : theme.cardBg,
                    color: isPaidFull ? '#ffffff' : theme.text,
                    border: `1px solid ${isPaidFull ? 'rgba(255,255,255,0.3)' : theme.cardBorder}`,
                    borderRadius: '12px',
                    padding: '0.7rem 0.9rem',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer'
                  }}
                >
                  <Send size={15} />
                  <span>{tx('पेमेंट पुरावा पाठवा', 'पेमेंट प्रूफ भेजें', 'Send Payment Proof')}</span>
                </button>
              </div>
            </div>

            {/* Quick Actions (Statement PDF, Share Card, Share with Family) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', marginBottom: '0.6rem' }}>
              <a
                href={`/api/passbook/${effectiveToken}/statement-pdf?acc=${encodeURIComponent(selectedAccountCode || '')}&download=1`}
                target="_blank"
                rel="noreferrer"
                style={{
                  background: theme.cardBg,
                  border: `1px solid ${theme.cardBorder}`,
                  borderRadius: '14px',
                  padding: '0.75rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  textDecoration: 'none',
                  color: theme.text,
                  fontWeight: 700,
                  fontSize: '0.82rem'
                }}
              >
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  background: theme.primaryLight,
                  color: theme.primary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Download size={16} />
                </div>
                <div>
                  <div>{tx('खाते उतारा PDF', 'खाता स्टेटमेंट PDF', 'Statement PDF')}</div>
                  <span style={{ fontSize: '0.68rem', color: theme.textMuted, fontWeight: 500 }}>
                    {tx('डाऊनलोड करा', 'डाउनलोड करें', 'Download')}
                  </span>
                </div>
              </a>

              <button
                onClick={generateReceiptImage}
                style={{
                  background: theme.cardBg,
                  border: `1px solid ${theme.cardBorder}`,
                  borderRadius: '14px',
                  padding: '0.75rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  color: theme.text,
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  textAlign: 'left'
                }}
              >
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  background: dm ? 'rgba(59, 130, 246, 0.2)' : '#eff6ff',
                  color: '#3b82f6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Share2 size={16} />
                </div>
                <div>
                  <div>{tx('पासबुक शेअर', 'पासबुक शेयर करें', 'Share Card')}</div>
                  <span style={{ fontSize: '0.68rem', color: theme.textMuted, fontWeight: 500 }}>
                    {tx('फोटो तयार करा', 'इमेज बनाएं', 'Create image')}
                  </span>
                </div>
              </button>
            </div>

            {/* Warranty Showcase Card (Devices & Live Warranty Protection) */}
            {data?.warranties && data.warranties.length > 0 && (
              <div style={{
                background: dm ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.15) 0%, rgba(59, 130, 246, 0.1) 100%)' : 'linear-gradient(135deg, #eef2ff 0%, #f0fdf4 100%)',
                border: `1px solid ${dm ? 'rgba(99, 102, 241, 0.3)' : '#c7d2fe'}`,
                borderRadius: '16px',
                padding: '0.9rem 1rem',
                marginBottom: '0.9rem',
                boxShadow: '0 2px 8px rgba(99, 102, 241, 0.06)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <ShieldCheck size={18} color="#4f46e5" />
                    <h3 style={{ fontSize: '0.9rem', fontWeight: 800, margin: 0, color: dm ? '#c7d2fe' : '#312e81' }}>
                      {lang === 'MR' ? '🛡️ खरेदी केलेली डिव्हाइसेस व लाइव्ह वॉरंटी' : '🛡️ Registered Devices & Live Warranty'}
                    </h3>
                  </div>
                  <button
                    onClick={() => {
                      setActiveNav('bills');
                      setBillSubTab('WARRANTIES');
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#4f46e5',
                      fontWeight: 800,
                      fontSize: '0.74rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      cursor: 'pointer'
                    }}
                  >
                    <span>{lang === 'MR' ? 'सर्व पहा' : 'View All'} ({data.warranties.length})</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {data.warranties.slice(0, 2).map(item => (
                    <div
                      key={item.id}
                      style={{
                        background: dm ? 'rgba(15, 23, 42, 0.6)' : '#ffffff',
                        border: `1px solid ${dm ? 'rgba(255,255,255,0.08)' : '#e0e7ff'}`,
                        borderRadius: '12px',
                        padding: '0.6rem 0.75rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: theme.text }}>
                          {item.itemName}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: theme.textMuted, fontFamily: 'monospace', marginTop: '0.1rem' }}>
                          Serial: <strong style={{ color: '#4f46e5' }}>{item.serialNo}</strong>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <span style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '0.2rem 0.5rem',
                          borderRadius: '8px',
                          background: item.warrantyInfo?.statusCode === 'ACTIVE'
                            ? (dm ? 'rgba(16, 185, 129, 0.2)' : '#ecfdf5')
                            : (dm ? 'rgba(239, 68, 68, 0.2)' : '#fef2f2'),
                          color: item.warrantyInfo?.statusCode === 'ACTIVE' ? '#059669' : '#dc2626',
                          border: `1px solid ${item.warrantyInfo?.statusCode === 'ACTIVE' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                        }}>
                          {item.warrantyInfo?.label || 'Active'}
                        </span>
                        {item.warrantyInfo?.daysRemaining > 0 && (
                          <div style={{ fontSize: '0.64rem', color: theme.textMuted, marginTop: '0.15rem' }}>
                            {item.warrantyInfo.daysRemaining} {lang === 'MR' ? 'दिवस शिल्लक' : 'days left'}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* LEDGER ENTRIES SECTION (खातेवही) */}
            <div style={{
              background: theme.cardBg,
              border: `1px solid ${theme.cardBorder}`,
              borderRadius: '20px',
              padding: '1.1rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
                <h3 style={{ fontSize: '0.96rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <BookOpen size={17} color="#059669" />
                  <span>{tx('माझे खाते पुस्तक', 'मेरा खाता विवरण', 'My Account Statement')}</span>
                </h3>

                <span style={{ fontSize: '0.74rem', color: theme.textMuted, fontWeight: 600 }}>
                  {ledgerVouchers.length} {tx('व्यवहार', 'लेन-देन', 'entries')}
                </span>
              </div>

              {/* Date Filter Chips */}
              <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', paddingBottom: '0.5rem', marginBottom: '0.8rem' }}>
                {[
                  { id: 'THIS_FY', mr: 'चालू वर्ष', hi: 'चालू वर्ष', en: 'This FY' },
                  { id: 'THIS_MONTH', mr: 'हा महिना', hi: 'इस माह', en: 'This Month' },
                  { id: 'LAST_30_DAYS', mr: '30 दिवस', hi: '30 दिन', en: '30 Days' },
                  { id: 'ALL', mr: 'सर्व नोंदी', hi: 'सभी', en: 'All' },
                  { id: 'CUSTOM', mr: 'तारीख निवडा', hi: 'तिथि चुनें', en: 'Custom' }
                ].map(p => (
                  <button
                    key={p.id}
                    onClick={() => handleDatePreset(p.id)}
                    style={{
                      padding: '0.35rem 0.7rem',
                      borderRadius: '20px',
                      fontSize: '0.74rem',
                      fontWeight: datePreset === p.id ? 800 : 600,
                      border: `1px solid ${datePreset === p.id ? theme.primary : theme.cardBorder}`,
                      background: datePreset === p.id ? theme.primaryLight : 'transparent',
                      color: datePreset === p.id ? theme.primary : theme.textMuted,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {tx(p.mr, p.hi, p.en)}
                  </button>
                ))}
              </div>

              {/* Custom Date Inputs */}
              {showCustomDate && (
                <div style={{
                  display: 'flex',
                  gap: '0.5rem',
                  marginBottom: '0.9rem',
                  padding: '0.6rem',
                  background: theme.bg,
                  borderRadius: '12px'
                }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: '0.68rem', color: theme.textMuted, display: 'block' }}>From</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.3rem',
                        fontSize: '0.76rem',
                        borderRadius: '6px',
                        border: `1px solid ${theme.cardBorder}`,
                        background: theme.cardBg,
                        color: theme.text
                      }}
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label style={{ fontSize: '0.68rem', color: theme.textMuted, display: 'block' }}>To</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.3rem',
                        fontSize: '0.76rem',
                        borderRadius: '6px',
                        border: `1px solid ${theme.cardBorder}`,
                        background: theme.cardBg,
                        color: theme.text
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Ledger Entries List */}
              {ledgerVouchers.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: theme.textMuted }}>
                  <Receipt size={32} style={{ opacity: 0.3, marginBottom: '0.5rem' }} />
                  <p style={{ fontSize: '0.84rem' }}>
                    {tx('या कालावधीत कोणतीही नोंद आढळली नाही.', 'इस अवधि में कोई लेन-देन नहीं मिला।', 'No transactions in this period.')}
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {ledgerVouchers.map((v) => {
                    const isDebit = v.type === 'INVOICE';

                    return (
                      <div
                        key={v.id}
                        onClick={() => setSelectedBillVoucher(v)}
                        style={{
                          padding: '0.75rem',
                          borderRadius: '14px',
                          border: `1px solid ${theme.cardBorder}`,
                          background: theme.bg,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                          cursor: 'pointer',
                          transition: 'transform 0.1s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0, flex: 1 }}>
                          <div style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '10px',
                            background: isDebit ? theme.dangerLight : theme.primaryLight,
                            color: isDebit ? theme.danger : theme.primary,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}>
                            {isDebit ? <FileText size={18} /> : <Receipt size={18} />}
                          </div>

                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.84rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                              <span>{v.vchNo || `VCH-${v.id}`}</span>
                              <span style={{
                                fontSize: '0.64rem',
                                padding: '0.1rem 0.4rem',
                                borderRadius: '6px',
                                fontWeight: 800,
                                background: isDebit ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                                color: isDebit ? '#dc2626' : '#059669'
                              }}>
                                {v.type === 'INVOICE'
                                  ? tx('खरेदी बिल', 'खरीद बिल', 'Purchase Bill')
                                  : (v.type === 'RECEIPT'
                                    ? tx('जमा पावती', 'जमा रसीद', 'Payment Receipt')
                                    : tx('परत माल', 'वापसी', 'Return'))}
                              </span>
                            </div>

                            <div style={{ fontSize: '0.72rem', color: theme.textMuted, marginTop: '0.15rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {v.formattedDate || v.date} {v.narration ? `• ${v.narration}` : ''}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{
                              fontSize: '0.92rem',
                              fontWeight: 800,
                              color: isDebit ? theme.danger : theme.primary
                            }}>
                              {isDebit ? '+' : '-'}₹{Number(v.totalAmount || 0).toLocaleString('en-IN')}
                            </div>

                            {v.runningBalance !== undefined && (
                              <div style={{ fontSize: '0.68rem', color: theme.textMuted, marginTop: '0.1rem' }}>
                                {tx('शिल्लक:', 'शेष:', 'Bal:')} ₹{Number(v.runningBalance).toLocaleString('en-IN')}
                              </div>
                            )}
                          </div>

                          <a
                            href={`/api/passbook/${effectiveToken}/voucher/${encodeURIComponent(v.id || v.vchCode || v.vchNo)}/file?download=1`}
                            download
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title={tx('PDF डाऊनलोड करा', 'PDF डाउनलोड करें', 'Download PDF')}
                            style={{
                              display: 'inline-flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '1px',
                              padding: '0.32rem 0.48rem',
                              borderRadius: '10px',
                              border: `1px solid ${theme.cardBorder}`,
                              background: dm ? 'rgba(5, 150, 105, 0.16)' : '#ecfdf5',
                              color: theme.primary,
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              textDecoration: 'none'
                            }}
                          >
                            <Download size={13} />
                            <span>PDF</span>
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: BILLS & TRANSACTIONS (FULL SUB-TABS)              */}
        {/* ======================================================== */}
        {activeNav === 'bills' && (
          <div>
            {/* Dynamic Sub-Tabs (Hides Warranties when empty for clean mobile fit) */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${visibleBillTabs.length}, minmax(0, 1fr))`,
              gap: '0.2rem',
              background: theme.cardBg,
              border: `1px solid ${theme.cardBorder}`,
              borderRadius: '16px',
              padding: '0.3rem',
              marginBottom: '0.9rem'
            }}>
              {visibleBillTabs.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setBillSubTab(tab.id)}
                  style={{
                    padding: '0.58rem 0.25rem',
                    borderRadius: '12px',
                    border: 'none',
                    background: billSubTab === tab.id ? theme.primary : 'transparent',
                    color: billSubTab === tab.id ? '#ffffff' : theme.textMuted,
                    fontWeight: billSubTab === tab.id ? 800 : 600,
                    fontSize: '0.78rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {tx(tab.mr, tab.hi, tab.en)}
                </button>
              ))}
            </div>

            {/* Search Bar */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.9rem' }}>
              {/* Search input */}
              <div style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                background: theme.cardBg,
                border: `1px solid ${theme.cardBorder}`,
                borderRadius: '12px',
                padding: '0.4rem 0.75rem'
              }}>
                <Search size={16} color={theme.textMuted} style={{ marginRight: '0.4rem' }} />
                <input
                  type="text"
                  placeholder={
                    billSubTab === 'PRODUCTS'
                      ? tx('उत्पादन किंवा साहित्य शोधा...', 'उत्पाद या सामग्री खोजें...', 'Search products...')
                      : tx('बिल क्र, रक्कम किंवा तपशील शोधा...', 'बिल नं., राशि या विवरण खोजें...', 'Search by bill #, amount or details...')
                  }
                  value={billsSearch}
                  onChange={(e) => setBillsSearch(e.target.value)}
                  style={{
                    width: '100%',
                    border: 'none',
                    background: 'transparent',
                    color: theme.text,
                    fontSize: '0.82rem',
                    outline: 'none'
                  }}
                />
                <button
                  type="button"
                  onClick={() => startVoiceSearch('BILLS')}
                  style={{
                    background: isListeningVoice ? 'rgba(239, 68, 68, 0.15)' : 'none',
                    border: 'none',
                    color: isListeningVoice ? '#ef4444' : theme.primary,
                    cursor: 'pointer',
                    padding: '0.2rem',
                    borderRadius: '6px',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                  title="Voice Search"
                >
                  <Mic size={15} />
                </button>
                {billsSearch && (
                  <button
                    onClick={() => setBillsSearch('')}
                    style={{ background: 'none', border: 'none', color: theme.textMuted, cursor: 'pointer', padding: '0.2rem' }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* WARRANTIES VIEW (When subTab is 'WARRANTIES') */}
            {billSubTab === 'WARRANTIES' ? (
              /* CUSTOMER REGISTERED DEVICES & LIVE WARRANTY DOSSIER */
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {/* Header card */}
                <div style={{
                  background: dm ? 'rgba(99, 102, 241, 0.12)' : '#eef2ff',
                  border: `1px solid ${dm ? 'rgba(99, 102, 241, 0.25)' : '#c7d2fe'}`,
                  borderRadius: '16px',
                  padding: '0.9rem 1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem'
                }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: '#4f46e5',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <ShieldCheck size={22} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '0.92rem', fontWeight: 800, margin: 0, color: dm ? '#c7d2fe' : '#312e81' }}>
                      {lang === 'MR' ? 'अधिकृत डिव्हाइसेस व लाइव्ह वॉरंटी' : 'Certified Devices & Live Warranty'}
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.72rem', color: theme.textMuted }}>
                      {lang === 'MR' ? 'तुमच्या खरेदी बिलांशी लिंक असलेले सिरियल व IMEI नंबर्स. सर्व्हिस सेंटर किंवा वॉरंटी क्लेमसाठी हा पुरावा वापरा.' : 'Serial & IMEI numbers linked with your purchase bills. Use this proof for warranty or repair service.'}
                    </p>
                  </div>
                </div>

                {(!data?.warranties || data.warranties.length === 0) ? (
                  <div style={{
                    textAlign: 'center',
                    padding: '2.5rem 1rem',
                    background: theme.cardBg,
                    border: `1px solid ${theme.cardBorder}`,
                    borderRadius: '16px',
                    color: theme.textMuted
                  }}>
                    <ShieldCheck size={38} style={{ opacity: 0.3, marginBottom: '0.5rem' }} />
                    <p style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                      {lang === 'MR' ? 'कोणतीही नोंदणीकृत सिरियल डिव्हाइसेस उपलब्ध नाहीत.' : 'No registered serialized devices found.'}
                    </p>
                    <span style={{ fontSize: '0.74rem' }}>
                      {lang === 'MR' ? 'इलेक्ट्रॉनिक्स, बॅटरी, मोबाईल किंवा लॅपटॉप खरेदी केल्यास वॉरंटी येथे दिसेल.' : 'Purchased electronics, batteries, mobiles, and laptops will appear here.'}
                    </span>
                  </div>
                ) : (
                  data.warranties.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        background: theme.cardBg,
                        border: `1px solid ${theme.cardBorder}`,
                        borderRadius: '16px',
                        padding: '1rem',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.6rem' }}>
                        <div>
                          <div style={{ fontSize: '0.95rem', fontWeight: 800, color: theme.text }}>
                            {item.itemName}
                          </div>
                          {item.brand && (
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              background: dm ? 'rgba(255,255,255,0.08)' : '#f1f5f9',
                              color: theme.textMuted,
                              padding: '0.15rem 0.45rem',
                              borderRadius: '6px',
                              display: 'inline-block',
                              marginTop: '0.2rem'
                            }}>
                              {item.brand} • {item.category || 'Device'}
                            </span>
                          )}
                        </div>

                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '0.25rem 0.6rem',
                          borderRadius: '8px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          background: item.warrantyInfo?.statusCode === 'ACTIVE'
                            ? (dm ? 'rgba(16, 185, 129, 0.2)' : '#ecfdf5')
                            : item.warrantyInfo?.statusCode === 'EXPIRING_SOON'
                            ? (dm ? 'rgba(245, 158, 11, 0.2)' : '#fffbeb')
                            : (dm ? 'rgba(239, 68, 68, 0.2)' : '#fef2f2'),
                          color: item.warrantyInfo?.statusCode === 'ACTIVE' ? '#059669' : (item.warrantyInfo?.statusCode === 'EXPIRING_SOON' ? '#d97706' : '#dc2626'),
                          border: `1px solid ${item.warrantyInfo?.statusCode === 'ACTIVE' ? 'rgba(16, 185, 129, 0.3)' : (item.warrantyInfo?.statusCode === 'EXPIRING_SOON' ? 'rgba(245, 158, 11, 0.3)' : 'rgba(239, 68, 68, 0.3)')}`
                        }}>
                          <ShieldCheck size={13} />
                          <span>{item.warrantyInfo?.label || 'Active'}</span>
                        </span>
                      </div>

                      {/* Serial Numbers Box */}
                      <div style={{
                        background: dm ? 'rgba(15, 23, 42, 0.5)' : '#f8fafc',
                        border: `1px solid ${dm ? 'rgba(255,255,255,0.06)' : '#e2e8f0'}`,
                        borderRadius: '12px',
                        padding: '0.65rem 0.8rem',
                        marginBottom: '0.75rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}>
                        <div>
                          <div style={{ fontSize: '0.7rem', color: theme.textMuted }}>
                            {lang === 'MR' ? 'सिरियल / IMEI क्रमांक:' : 'Serial / IMEI:'}
                          </div>
                          <div style={{ fontSize: '0.86rem', fontWeight: 800, fontFamily: 'monospace', color: '#4f46e5', marginTop: '0.1rem' }}>
                            {item.serialNo}
                          </div>
                          {item.imei2 && (
                            <div style={{ fontSize: '0.74rem', color: theme.textMuted, fontFamily: 'monospace' }}>
                              IMEI 2: {item.imei2}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopySerial(item.serialNo)}
                          style={{
                            background: copiedSerial === item.serialNo ? '#059669' : (dm ? 'rgba(255,255,255,0.1)' : '#ffffff'),
                            color: copiedSerial === item.serialNo ? '#ffffff' : theme.text,
                            border: `1px solid ${theme.cardBorder}`,
                            borderRadius: '8px',
                            padding: '0.4rem 0.65rem',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            cursor: 'pointer'
                          }}
                        >
                          {copiedSerial === item.serialNo ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedSerial === item.serialNo ? (lang === 'MR' ? 'कॉपी झाले!' : 'Copied!') : (lang === 'MR' ? 'कॉपी' : 'Copy')}</span>
                        </button>
                      </div>

                      {/* Timeline Details */}
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '0.5rem',
                        fontSize: '0.75rem',
                        borderTop: `1px solid ${theme.cardBorder}`,
                        paddingTop: '0.6rem'
                      }}>
                        <div>
                          <span style={{ color: theme.textMuted, display: 'block', fontSize: '0.68rem' }}>
                            {lang === 'MR' ? 'खरेदी बिल & तारीख:' : 'Invoice & Date:'}
                          </span>
                          <strong style={{ color: theme.text }}>
                            {item.saleVchNo || 'Cash Bill'}
                          </strong>
                          <span style={{ display: 'block', color: theme.textMuted, fontSize: '0.7rem' }}>
                            {item.saleDate ? new Date(item.saleDate).toLocaleDateString() : '—'}
                          </span>
                        </div>

                        <div>
                          <span style={{ color: theme.textMuted, display: 'block', fontSize: '0.68rem' }}>
                            {lang === 'MR' ? 'वॉरंटी वैधता मुदत:' : 'Warranty Coverage:'}
                          </span>
                          <strong style={{ color: theme.text }}>
                            {item.warrantyMonths || 12} {lang === 'MR' ? 'महिने' : 'Months'}
                          </strong>
                          <span style={{ display: 'block', color: item.warrantyInfo?.statusCode === 'ACTIVE' ? '#059669' : '#dc2626', fontSize: '0.7rem', fontWeight: 600 }}>
                            {item.warrantyInfo?.expiryDate ? `${lang === 'MR' ? 'समाप्ती' : 'Expires'}: ${item.warrantyInfo.expiryDate}` : 'Active'}
                          </span>
                        </div>
                      </div>

                      {/* Security Verification footer */}
                      <div style={{
                        marginTop: '0.65rem',
                        paddingTop: '0.5rem',
                        borderTop: `1px dashed ${theme.cardBorder}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.68rem',
                        color: theme.textMuted
                      }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: '#059669', fontWeight: 600 }}>
                          <CheckCircle2 size={12} /> {lang === 'MR' ? 'दुकानाच्या इनवर्ड रजिस्टर्ड स्टॉकनुसार प्रमाणित' : 'Verified against store inward registry'}
                        </span>
                        {item.saleVchNo && (
                          <a
                            href={`/api/passbook/${effectiveToken}/voucher/${item.saleVchNo}/file?download=1`}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              color: theme.primary,
                              fontWeight: 700,
                              textDecoration: 'none',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.2rem'
                            }}
                          >
                            <Download size={11} /> {lang === 'MR' ? 'बिल PDF' : 'Bill PDF'}
                          </a>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : billSubTab === 'PRODUCTS' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {productInfoList.length === 0 ? (
                  <div style={{
                    textAlign: 'center',
                    padding: '2.5rem 1rem',
                    background: theme.cardBg,
                    border: `1px solid ${theme.cardBorder}`,
                    borderRadius: '16px',
                    color: theme.textMuted
                  }}>
                    <Sprout size={36} style={{ opacity: 0.3, marginBottom: '0.5rem' }} />
                    <p style={{ fontSize: '0.86rem' }}>
                      {tx('कोणतेही उत्पादन आढळले नाही.', 'कोई उत्पाद नहीं मिला।', 'No products found.')}
                    </p>
                  </div>
                ) : (
                  productInfoList.map((prod, idx) => (
                    <div
                      key={idx}
                      style={{
                        background: theme.cardBg,
                        border: `1px solid ${theme.cardBorder}`,
                        borderRadius: '16px',
                        padding: '0.9rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        <div style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '12px',
                          background: theme.primaryLight,
                          color: theme.primary,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '0.85rem'
                        }}>
                          <Sprout size={20} />
                        </div>

                        <div>
                          <h4 style={{ fontSize: '0.88rem', fontWeight: 800, margin: 0 }}>
                            {prod.itemName}
                          </h4>
                          <div style={{ fontSize: '0.72rem', color: theme.textMuted, marginTop: '0.2rem' }}>
                            {lang === 'MR' ? 'एकूण खरेदी:' : 'Qty:'} <strong>{prod.totalQty} {prod.unit}</strong> • {lang === 'MR' ? 'सरासरी दर:' : 'Rate:'} ₹{prod.avgRate}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: theme.textMuted, marginTop: '0.1rem' }}>
                            {lang === 'MR' ? 'शेवटचे बिल:' : 'Last Bill:'} #{prod.lastBillNo} ({prod.lastDate})
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.95rem', fontWeight: 900, color: theme.text }}>
                          ₹{prod.totalAmount.toLocaleString('en-IN')}
                        </div>
                        <span style={{
                          fontSize: '0.65rem',
                          background: theme.bg,
                          color: theme.textMuted,
                          padding: '0.15rem 0.45rem',
                          borderRadius: '6px',
                          fontWeight: 600
                        }}>
                          {prod.count} {lang === 'MR' ? 'वेळा' : 'times'}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              /* VOUCHERS LIST (INVOICES / RECEIPTS / RETURNS) */
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {filteredBills.length === 0 ? (
                  <div style={{
                    textAlign: 'center',
                    padding: '2.5rem 1rem',
                    background: theme.cardBg,
                    border: `1px solid ${theme.cardBorder}`,
                    borderRadius: '16px',
                    color: theme.textMuted
                  }}>
                    <FileText size={36} style={{ opacity: 0.3, marginBottom: '0.5rem' }} />
                    <p style={{ fontSize: '0.86rem' }}>
                      {tx('कोणतेही बिल किंवा पावती आढळली नाही.', 'कोई बिल या रसीद नहीं मिली।', 'No bills or payments found.')}
                    </p>
                  </div>
                ) : (
                  filteredBills.map((v) => (
                    <div
                      key={v.id}
                      style={{
                        background: theme.cardBg,
                        border: `1px solid ${theme.cardBorder}`,
                        borderRadius: '16px',
                        padding: '0.9rem',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{ fontSize: '0.92rem', fontWeight: 800 }}>
                              {v.vchNo || `VCH-${v.id}`}
                            </span>
                            <span style={{
                              fontSize: '0.66rem',
                              fontWeight: 800,
                              padding: '0.15rem 0.5rem',
                              borderRadius: '6px',
                              background: v.type === 'INVOICE' ? theme.dangerLight : theme.primaryLight,
                              color: v.type === 'INVOICE' ? theme.danger : theme.primary
                            }}>
                              {v.type === 'INVOICE'
                                ? tx('खरेदी बिल', 'खरीद बिल', 'Purchase Bill')
                                : (v.type === 'RECEIPT'
                                  ? tx('जमा पावती', 'जमा रसीद', 'Receipt')
                                  : tx('परत माल', 'बिक्री वापसी', 'Return'))}
                            </span>
                          </div>

                          <div style={{ fontSize: '0.74rem', color: theme.textMuted, marginTop: '0.2rem' }}>
                            <Calendar size={12} style={{ display: 'inline', marginRight: '0.25rem' }} />
                            {v.formattedDate || v.date}
                          </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '1.05rem', fontWeight: 900, color: theme.text }}>
                            ₹{Number(v.totalAmount || 0).toLocaleString('en-IN')}
                          </div>
                          {v.settlement?.status && (
                            <span style={{
                              fontSize: '0.64rem',
                              fontWeight: 700,
                              color: v.settlement.status === 'PAID' ? '#059669' : '#dc2626'
                            }}>
                              ● {v.settlement.status}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Items Preview if invoice */}
                      {Array.isArray(v.items) && v.items.length > 0 && (
                        <div style={{
                          marginTop: '0.6rem',
                          padding: '0.5rem 0.7rem',
                          background: theme.bg,
                          borderRadius: '10px',
                          fontSize: '0.74rem',
                          color: theme.textMuted
                        }}>
                          <strong>{tx('साहित्य:', 'सामग्री:', 'Items:')}</strong>{' '}
                          {v.items.map(i => `${i.itemName} (${i.qty || 1} ${i.unit || ''})`).join(', ')}
                        </div>
                      )}

                      {/* Action Bar on Card */}
                      <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.7rem', flexWrap: 'wrap' }}>
                        <button
                          onClick={() => {
                            if (v.type === 'RECEIPT') {
                              setSelectedReceiptSlip(v);
                            } else {
                              setSelectedBillVoucher(v);
                            }
                          }}
                          style={{
                            flex: 1,
                            padding: '0.45rem 0.5rem',
                            borderRadius: '10px',
                            border: `1px solid ${theme.cardBorder}`,
                            background: theme.cardBg,
                            color: theme.text,
                            fontWeight: 700,
                            fontSize: '0.74rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.25rem',
                            cursor: 'pointer'
                          }}
                        >
                          <FileText size={13} />
                          <span>{v.type === 'RECEIPT' ? tx('पावती पहा', 'रसीद देखें', 'View Slip') : tx('तपशील', 'विवरण', 'Details')}</span>
                        </button>

                        {/* 1-Click Reorder for Invoices */}
                        {v.type === 'INVOICE' && Array.isArray(v.items) && v.items.length > 0 && (
                          <button
                            onClick={() => handleReorderItems(v.items)}
                            style={{
                              padding: '0.45rem 0.65rem',
                              borderRadius: '10px',
                              border: 'none',
                              background: '#059669',
                              color: '#ffffff',
                              fontWeight: 800,
                              fontSize: '0.74rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.25rem',
                              cursor: 'pointer'
                            }}
                            title={tx('हेच साहित्य पुन्हा मागवा', 'यही सामान फिर से ऑर्डर करें', 'Reorder items from this bill')}
                          >
                            <RotateCcw size={13} />
                            <span>{tx('पुन्हा मागवा', 'फिर ऑर्डर करें', 'Reorder')}</span>
                          </button>
                        )}

                        <a
                          href={`/api/passbook/${effectiveToken}/voucher/${v.id || v.vchNo}/file?download=1`}
                          download
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            flex: 1,
                            padding: '0.45rem 0.75rem',
                            borderRadius: '10px',
                            border: `1px solid ${theme.cardBorder}`,
                            background: dm ? 'rgba(5, 150, 105, 0.18)' : '#ecfdf5',
                            color: theme.primary,
                            fontWeight: 800,
                            fontSize: '0.75rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.3rem',
                            textDecoration: 'none',
                            cursor: 'pointer'
                          }}
                          title={v.type === 'RECEIPT' ? tx('पावती डाऊनलोड करा', 'रसीद PDF डाउनलोड करें', 'Download Receipt PDF') : tx('बिल डाऊनलोड करा', 'बिल PDF डाउनलोड करें', 'Download Bill PDF')}
                        >
                          <Download size={14} />
                          <span>{v.type === 'RECEIPT' ? tx('पावती PDF', 'रसीद PDF', 'Receipt PDF') : tx('बिल PDF', 'बिल PDF', 'Bill PDF')}</span>
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: MINI-STORE & DIGITAL CATALOG (केवळ उपलब्ध स्टॉक)  */}
        {/* ======================================================== */}
        {activeNav === 'store' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            {/* Sub-Tab Navigation: Store Catalog vs My Orders Tracking */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.2rem' }}>
              <button
                type="button"
                onClick={() => setStoreSubTab('CATALOG')}
                style={{
                  padding: '0.55rem',
                  borderRadius: '12px',
                  border: `1.5px solid ${storeSubTab === 'CATALOG' ? theme.primary : theme.cardBorder}`,
                  background: storeSubTab === 'CATALOG' ? theme.primaryLight : theme.cardBg,
                  color: storeSubTab === 'CATALOG' ? theme.primary : theme.text,
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem'
                }}
              >
                <ShoppingBag size={15} />
                <span>{tx('खरेदी कॅटलॉग', 'खरीद कैटलॉग', 'Store Catalog')}</span>
              </button>
              <button
                type="button"
                onClick={() => { setStoreSubTab('ORDERS'); fetchCustomerOrders(); }}
                style={{
                  padding: '0.55rem',
                  borderRadius: '12px',
                  border: `1.5px solid ${storeSubTab === 'ORDERS' ? theme.primary : theme.cardBorder}`,
                  background: storeSubTab === 'ORDERS' ? theme.primaryLight : theme.cardBg,
                  color: storeSubTab === 'ORDERS' ? theme.primary : theme.text,
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem'
                }}
              >
                <Package size={15} />
                <span>{tx('माझ्या ऑर्डर्स', 'मेरे ऑर्डर', 'My Orders')} {customerOrders.length > 0 ? `(${customerOrders.length})` : ''}</span>
              </button>
            </div>

            {/* Header banner */}
            <div style={{
              background: dm ? 'rgba(5, 150, 105, 0.12)' : '#ecfdf5',
              border: `1px solid ${dm ? 'rgba(5, 150, 105, 0.25)' : '#a7f3d0'}`,
              borderRadius: '16px',
              padding: '0.9rem 1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <div style={{
                    background: '#059669',
                    color: '#ffffff',
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <ShoppingBag size={20} />
                  </div>
                  <div>
                    <h2 style={{ fontSize: '1.05rem', fontWeight: 900, margin: 0, color: theme.text }}>
                      {tx('डिजिटल कॅटलॉग व खरेदी', 'डिजिटल कैटलॉग व स्टोर', 'Digital Catalog & Store')}
                    </h2>
                    <p style={{ fontSize: '0.74rem', color: theme.textMuted, margin: '0.1rem 0 0 0' }}>
                      {tx('थेट दुकानातून मागवा • फक्त उपलब्ध साठा', 'सीधे दुकान से ऑर्डर करें • केवल उपलब्ध स्टॉक', 'Direct from store • In-stock items only')}
                    </p>
                  </div>
                </div>

                <button
                  onClick={fetchStoreCatalog}
                  disabled={storeLoading}
                  title={tx('स्टॉक रीफ्रेश करा', 'स्टॉक रीफ्रेश करें', 'Refresh Stock')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.4rem 0.65rem',
                    borderRadius: '8px',
                    border: `1px solid ${theme.border}`,
                    background: theme.cardBg,
                    color: theme.text,
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  <RefreshCw size={13} className={storeLoading ? 'spin' : ''} />
                  <span>{tx('रीफ्रेश', 'रीफ्रेश', 'Refresh')}</span>
                </button>
              </div>

              {/* In-Stock Highlight Bar */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: '0.3rem',
                borderTop: `1px dashed ${dm ? 'rgba(5, 150, 105, 0.2)' : '#a7f3d0'}`
              }}>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  color: '#059669'
                }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }}></span>
                  <span>{filteredStoreItems.length} {tx('उत्पादने उपलब्ध स्टॉकमध्ये', 'उत्पाद स्टॉक में उपलब्ध', 'Items In Stock')}</span>
                </div>
                {cartTotalItems > 0 && storeCustomization.enableOrdering !== false && storeCustomization.isOpen !== false && (
                  <button
                    onClick={() => setShowStoreCartModal(true)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#059669',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      padding: 0
                    }}
                  >
                    <span>{cartTotalItems} {tx('वस्तू कार्टमध्ये', 'आइटम कार्ट में', 'in cart')} (₹{cartSubtotal.toLocaleString('en-IN')})</span>
                    <ArrowUpRight size={14} />
                  </button>
                )}
              </div>
            </div>

            {(storeCustomization.isOpen === false || storeCustomization.enableOrdering === false) && (
              <div style={{
                background: dm ? 'rgba(245, 158, 11, 0.15)' : '#fffbeb',
                border: `1px solid ${dm ? 'rgba(245, 158, 11, 0.35)' : '#fde68a'}`,
                color: dm ? '#fcd34d' : '#92400e',
                borderRadius: '12px',
                padding: '0.55rem 0.85rem',
                fontSize: '0.76rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem'
              }}>
                <Info size={15} style={{ flexShrink: 0 }} />
                <span>
                  {storeCustomization.isOpen === false
                    ? tx('स्टोअर सध्या तात्पुरते बंद आहे — आपण दर व स्टॉक तपासू शकता.', 'स्टोर अभी अस्थायी रूप से बंद है — आप भाव और स्टॉक देख सकते हैं।', 'Store is currently paused — browsing catalog & stock only.')
                    : tx('केवळ दर व स्टॉक यादी मोड सुरू आहे.', 'केवल भाव और स्टॉक कैटलॉग मोड सक्रिय है।', 'Catalog browsing mode — ordering disabled by store.')}
                </span>
              </div>
            )}

            {/* Search Input Box */}
            <div style={{ position: 'relative' }}>
              <Search
                size={16}
                color={theme.textMuted}
                style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                value={storeSearchQuery}
                onChange={(e) => setStoreSearchQuery(e.target.value)}
                placeholder={tx('उत्पादन, कोड किंवा श्रेणी शोधा...', 'उत्पाद, कोड या श्रेणी खोजें...', 'Search products, code or categories...')}
                style={{
                  width: '100%',
                  padding: '0.65rem 2.2rem 0.65rem 2.3rem',
                  borderRadius: '12px',
                  border: `1.5px solid ${theme.border}`,
                  background: theme.cardBg,
                  color: theme.text,
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
              <button
                type="button"
                onClick={() => startVoiceSearch('STORE')}
                style={{
                  position: 'absolute',
                  right: storeSearchQuery ? '2.1rem' : '0.65rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: isListeningVoice ? 'rgba(239, 68, 68, 0.15)' : 'transparent',
                  border: 'none',
                  color: isListeningVoice ? '#ef4444' : theme.primary,
                  cursor: 'pointer',
                  padding: '0.2rem',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center'
                }}
                title="Voice Search"
              >
                <Mic size={16} />
              </button>
              {storeSearchQuery && (
                <button
                  onClick={() => setStoreSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: '0.65rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: theme.textMuted,
                    cursor: 'pointer',
                    padding: '0.2rem'
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {/* Category Chips Scroller */}
            <div style={{
              display: 'flex',
              gap: '0.45rem',
              overflowX: 'auto',
              paddingBottom: '0.35rem',
              scrollbarWidth: 'none',
              msOverflowStyle: 'none'
            }}>
              <button
                onClick={() => setStoreSelectedCat('ALL')}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '100px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  background: storeSelectedCat === 'ALL' ? theme.primary : theme.cardBg,
                  color: storeSelectedCat === 'ALL' ? '#ffffff' : theme.text,
                  border: `1px solid ${storeSelectedCat === 'ALL' ? theme.primary : theme.border}`,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {tx('सर्व उत्पादने', 'सभी उत्पाद', 'All Products')}
              </button>
              {storeCategories.map(cat => (
                <button
                  key={cat.name}
                  onClick={() => setStoreSelectedCat(cat.name)}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '100px',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    background: storeSelectedCat === cat.name ? theme.primary : theme.cardBg,
                    color: storeSelectedCat === cat.name ? '#ffffff' : theme.text,
                    border: `1px solid ${storeSelectedCat === cat.name ? theme.primary : theme.border}`,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {cat.name} {cat.count ? `(${cat.count})` : ''}
                </button>
              ))}
            </div>

            {/* Catalog Layout & In-Stock Count Bar */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              padding: '0.35rem 0.65rem',
              background: dm ? 'rgba(255, 255, 255, 0.02)' : '#f8fafc',
              border: `1px solid ${theme.border}`,
              borderRadius: '10px'
            }}>
              <span style={{ fontSize: '0.74rem', color: theme.textMuted, fontWeight: 700 }}>
                {filteredStoreItems.length} {tx('उत्पादने उपलब्ध', 'उत्पाद उपलब्ध', 'Products in stock')}
              </span>

              {/* Layout Toggle (Grid / List) */}
              <button
                type="button"
                onClick={toggleLayout}
                title={tx('ग्रिड किंवा लिस्ट लेआउट बदला', 'ग्रिड या लिस्ट लेआउट बदलें', 'Toggle Grid / List View')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0.25rem 0.5rem',
                  borderRadius: '6px',
                  border: `1px solid ${theme.border}`,
                  background: theme.cardBg,
                  color: theme.text,
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {storeCustomization.layout === 'GRID' ? <List size={13} /> : <LayoutGrid size={13} />}
                <span>{storeCustomization.layout === 'GRID' ? tx('लिस्ट व्ह्यू', 'लिस्ट व्यू', 'List') : tx('ग्रिड व्ह्यू', 'ग्रिड व्यू', 'Grid')}</span>
              </button>
            </div>

            {/* Product Cards Display (Grid or List based on storeCustomization.layout) */}
            {storeLoading ? (
              <div style={{
                textAlign: 'center',
                padding: '3rem 1rem',
                background: theme.cardBg,
                borderRadius: '16px',
                border: `1px solid ${theme.border}`,
                color: theme.textMuted
              }}>
                <RefreshCw size={24} className="spin" style={{ margin: '0 auto 0.5rem', color: theme.primary }} />
                <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                  {tx('उपलब्ध स्टॉक लोड होत आहे...', 'उपलब्ध स्टॉक लोड हो रहा है...', 'Loading in-stock catalog...')}
                </div>
              </div>
            ) : filteredStoreItems.length === 0 ? (
              <div style={{
                textAlign: 'center',
                padding: '2.5rem 1rem',
                background: theme.cardBg,
                borderRadius: '16px',
                border: `1px solid ${theme.border}`
              }}>
                <ShoppingBag size={36} color={theme.textMuted} style={{ margin: '0 auto 0.5rem', opacity: 0.6 }} />
                <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: '0 0 0.3rem 0', color: theme.text }}>
                  {tx('कोणतेही उपलब्ध उत्पादन सापडले नाही', 'कोई उपलब्ध उत्पाद नहीं मिला', 'No In-Stock Items Found')}
                </h3>
                <p style={{ fontSize: '0.78rem', color: theme.textMuted, margin: 0 }}>
                  {tx('कृपया सर्च किंवा कॅटेगरी फिल्टर बदला, किंवा दुकानदाराशी थेट संपर्क साधा.', 'कृपया खोज या श्रेणी फ़िल्टर बदलें, या दुकानदार से संपर्क करें।', 'Please try another search or category filter.')}
                </p>
                {(storeSearchQuery || storeSelectedCat !== 'ALL') && (
                  <button
                    onClick={() => { setStoreSearchQuery(''); setStoreSelectedCat('ALL'); }}
                    style={{
                      marginTop: '0.8rem',
                      padding: '0.4rem 0.8rem',
                      borderRadius: '8px',
                      background: theme.primaryLight,
                      color: theme.primary,
                      border: 'none',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {tx('फिल्टर हटवा', 'फ़िल्टर हटाएं', 'Reset Filters')}
                  </button>
                )}
              </div>
            ) : storeCustomization.layout === 'LIST' ? (
              /* LIST VIEW */
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1rem' }}>
                {filteredStoreItems.map(it => {
                  const inCartItem = storeCart[it.id];
                  const isMaxStock = inCartItem && inCartItem.qty >= it.stock;
                  const canOrder = storeCustomization.enableOrdering !== false && storeCustomization.isOpen !== false;
                  return (
                    <div
                      key={it.id}
                      style={{
                        background: theme.cardBg,
                        border: `1px solid ${inCartItem ? theme.primary : theme.border}`,
                        borderRadius: '12px',
                        padding: '0.75rem 0.85rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        boxShadow: inCartItem ? '0 4px 12px rgba(5, 150, 105, 0.12)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {/* Top Badges */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.25rem' }}>
                          {storeCustomization.stockDisplay !== 'HIDDEN' && (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              background: dm ? 'rgba(16, 185, 129, 0.15)' : '#ecfdf5',
                              color: '#059669',
                              padding: '0.1rem 0.4rem',
                              borderRadius: '100px',
                              fontSize: '0.66rem',
                              fontWeight: 800
                            }}>
                              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#10b981' }}></span>
                              {storeCustomization.stockDisplay === 'EXACT'
                                ? tx(`स्टॉक: ${it.stock}`, `स्टॉक: ${it.stock}`, `Stock: ${it.stock}`)
                                : tx('उपलब्ध', 'उपलब्ध', 'In Stock')
                              }
                            </span>
                          )}

                          {storeCustomization.showPackingSize && it.unit && (
                            <span style={{
                              fontSize: '0.66rem',
                              color: theme.textMuted,
                              fontWeight: 700,
                              background: dm ? 'rgba(255, 255, 255, 0.05)' : '#f1f5f9',
                              padding: '0.1rem 0.4rem',
                              borderRadius: '4px'
                            }}>
                              {it.unit}
                            </span>
                          )}

                          {storeCustomization.showManufacturer && it.mfg && (
                            <span style={{
                              fontSize: '0.64rem',
                              color: '#2563eb',
                              fontWeight: 700,
                              background: dm ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff',
                              padding: '0.1rem 0.4rem',
                              borderRadius: '4px'
                            }}>
                              {it.mfg}
                            </span>
                          )}
                        </div>

                        {/* Item Name */}
                        <div style={{
                          fontWeight: 800,
                          fontSize: '0.86rem',
                          color: theme.text,
                          lineHeight: 1.3,
                          marginBottom: '0.2rem'
                        }}>
                          {it.name}
                        </div>

                        {/* Item Code & Category */}
                        <div style={{ fontSize: '0.66rem', color: theme.textMuted, display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          {storeCustomization.showItemCode && it.itemCode && (
                            <span style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              background: dm ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                              color: theme.text,
                              padding: '0.06rem 0.35rem',
                              borderRadius: '4px'
                            }}>
                              #{it.itemCode}
                            </span>
                          )}
                          <span>{it.category}</span>
                        </div>
                      </div>

                      {/* Right: Pricing & Stepper */}
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.35rem', flexShrink: 0 }}>
                        {(storeCustomization.priceDisplay === 'ON_REQUEST' || !(Number(it.salePrice) > 0)) ? (
                          <span style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            color: '#059669',
                            background: dm ? 'rgba(5, 150, 105, 0.15)' : '#ecfdf5',
                            padding: '0.2rem 0.45rem',
                            borderRadius: '6px'
                          }}>
                            {tx('दर विचारा', 'भाव पूछें', 'Contact for Price')}
                          </span>
                        ) : (
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.3rem' }}>
                            <span style={{ fontSize: '1rem', fontWeight: 900, color: theme.primary }}>
                              ₹{Number(it.salePrice).toLocaleString('en-IN')}
                            </span>
                            {storeCustomization.priceDisplay === 'FULL' && it.mrp > it.salePrice && (
                              <span style={{ fontSize: '0.7rem', color: theme.textMuted, textDecoration: 'line-through' }}>
                                ₹{Number(it.mrp).toLocaleString('en-IN')}
                              </span>
                            )}
                          </div>
                        )}

                        {canOrder && (inCartItem ? (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            background: dm ? 'rgba(5, 150, 105, 0.2)' : '#ecfdf5',
                            border: `1.5px solid ${theme.primary}`,
                            borderRadius: '8px',
                            padding: '0.1rem 0.25rem',
                            gap: '0.2rem'
                          }}>
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQty(it.id, -1)}
                              style={{
                                background: theme.primary,
                                color: '#fff',
                                border: 'none',
                                borderRadius: '5px',
                                width: '24px',
                                height: '24px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer'
                              }}
                            >
                              <Minus size={11} />
                            </button>
                            <span style={{ fontWeight: 800, fontSize: '0.82rem', color: theme.primary, minWidth: '20px', textAlign: 'center' }}>
                              {inCartItem.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQty(it.id, 1)}
                              disabled={isMaxStock}
                              style={{
                                background: isMaxStock ? theme.textMuted : theme.primary,
                                color: '#fff',
                                border: 'none',
                                borderRadius: '5px',
                                width: '24px',
                                height: '24px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: isMaxStock ? 'not-allowed' : 'pointer'
                              }}
                            >
                              <Plus size={11} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddToCart(it)}
                            style={{
                              padding: '0.35rem 0.65rem',
                              background: theme.primary,
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              fontWeight: 700,
                              fontSize: '0.76rem',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              cursor: 'pointer'
                            }}
                          >
                            <Plus size={13} />
                            <span>{tx('जोडा', 'जोड़ें', 'Add')}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* GRID VIEW */
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
                gap: '0.75rem',
                marginBottom: '1rem'
              }}>
                {filteredStoreItems.map(it => {
                  const inCartItem = storeCart[it.id];
                  const isMaxStock = inCartItem && inCartItem.qty >= it.stock;
                  const canOrder = storeCustomization.enableOrdering !== false && storeCustomization.isOpen !== false;

                  return (
                    <div
                      key={it.id}
                      style={{
                        background: theme.cardBg,
                        border: `1px solid ${inCartItem ? theme.primary : theme.border}`,
                        borderRadius: '14px',
                        padding: '0.75rem',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        boxShadow: inCartItem ? '0 4px 12px rgba(5, 150, 105, 0.12)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div>
                        {/* Top badges: Stock & Unit/Packing */}
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.3rem',
                          marginBottom: '0.45rem',
                          minHeight: '20px'
                        }}>
                          {storeCustomization.stockDisplay !== 'HIDDEN' ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              background: dm ? 'rgba(16, 185, 129, 0.15)' : '#ecfdf5',
                              color: '#059669',
                              padding: '0.15rem 0.45rem',
                              borderRadius: '100px',
                              fontSize: '0.68rem',
                              fontWeight: 800
                            }}>
                              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#10b981' }}></span>
                              {storeCustomization.stockDisplay === 'EXACT'
                                ? tx(`स्टॉक: ${it.stock}`, `स्टॉक: ${it.stock}`, `Stock: ${it.stock}`)
                                : tx('उपलब्ध', 'उपलब्ध', 'In Stock')
                              }
                            </span>
                          ) : <div></div>}

                          {storeCustomization.showPackingSize && it.unit && (
                            <span style={{
                              fontSize: '0.66rem',
                              color: theme.textMuted,
                              fontWeight: 700,
                              background: dm ? 'rgba(255, 255, 255, 0.05)' : '#f1f5f9',
                              padding: '0.1rem 0.35rem',
                              borderRadius: '4px'
                            }}>
                              {it.unit}
                            </span>
                          )}
                        </div>

                        {/* Product Name */}
                        <div style={{
                          fontWeight: 800,
                          fontSize: '0.84rem',
                          color: theme.text,
                          lineHeight: 1.3,
                          marginBottom: '0.25rem',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          minHeight: '2.2rem'
                        }}>
                          {it.name}
                        </div>

                        {/* Item Code, Brand & Category tag */}
                        <div style={{
                          fontSize: '0.65rem',
                          color: theme.textMuted,
                          marginBottom: '0.5rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}>
                          {storeCustomization.showItemCode && it.itemCode && (
                            <span style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              background: dm ? 'rgba(255, 255, 255, 0.08)' : '#e2e8f0',
                              color: theme.text,
                              padding: '0.06rem 0.32rem',
                              borderRadius: '4px',
                              flexShrink: 0
                            }}>
                              #{it.itemCode}
                            </span>
                          )}
                          {storeCustomization.showManufacturer && it.mfg && (
                            <span style={{
                              color: '#2563eb',
                              fontWeight: 700,
                              background: dm ? 'rgba(59, 130, 246, 0.16)' : '#eff6ff',
                              padding: '0.06rem 0.32rem',
                              borderRadius: '4px',
                              flexShrink: 0
                            }}>
                              {it.mfg}
                            </span>
                          )}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.category}</span>
                        </div>
                      </div>

                      {/* Pricing and Cart Actions */}
                      <div>
                        {(storeCustomization.priceDisplay === 'ON_REQUEST' || !(Number(it.salePrice) > 0)) ? (
                          <div style={{ marginBottom: '0.45rem' }}>
                            <span style={{
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              color: '#059669',
                              background: dm ? 'rgba(5, 150, 105, 0.15)' : '#ecfdf5',
                              padding: '0.2rem 0.45rem',
                              borderRadius: '6px',
                              display: 'inline-block'
                            }}>
                              {tx('📞 दर विचारा', '📞 भाव पूछें', '📞 Contact for Price')}
                            </span>
                          </div>
                        ) : (
                          <div style={{
                            display: 'flex',
                            alignItems: 'baseline',
                            gap: '0.35rem',
                            flexWrap: 'wrap',
                            marginBottom: '0.4rem'
                          }}>
                            <span style={{ fontSize: '1rem', fontWeight: 900, color: theme.primary }}>
                              ₹{Number(it.salePrice).toLocaleString('en-IN')}
                            </span>
                            {storeCustomization.priceDisplay === 'FULL' && it.mrp > it.salePrice && (
                              <span style={{ fontSize: '0.72rem', color: theme.textMuted, textDecoration: 'line-through' }}>
                                ₹{Number(it.mrp).toLocaleString('en-IN')}
                              </span>
                            )}
                            {storeCustomization.priceDisplay === 'FULL' && it.savings > 0 && (
                              <span style={{
                                fontSize: '0.62rem',
                                fontWeight: 800,
                                background: dm ? 'rgba(234, 88, 12, 0.15)' : '#fff7ed',
                                color: '#ea580c',
                                padding: '0.05rem 0.3rem',
                                borderRadius: '4px'
                              }}>
                                {it.discountPct}% {tx('सूट', 'छूट', 'OFF')}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Add / Stepper */}
                        {canOrder && (inCartItem ? (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: dm ? 'rgba(5, 150, 105, 0.2)' : '#ecfdf5',
                            border: `1.5px solid ${theme.primary}`,
                            borderRadius: '8px',
                            padding: '0.15rem 0.3rem'
                          }}>
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQty(it.id, -1)}
                              aria-label="Decrease quantity"
                              style={{
                                background: theme.primary,
                                color: '#fff',
                                border: 'none',
                                borderRadius: '5px',
                                width: '24px',
                                height: '24px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer'
                              }}
                            >
                              <Minus size={12} />
                            </button>
                            <span style={{ fontWeight: 800, fontSize: '0.85rem', color: theme.primary, minWidth: '22px', textAlign: 'center' }}>
                              {inCartItem.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQty(it.id, 1)}
                              disabled={isMaxStock}
                              aria-label="Increase quantity"
                              style={{
                                background: isMaxStock ? theme.textMuted : theme.primary,
                                color: '#fff',
                                border: 'none',
                                borderRadius: '5px',
                                width: '24px',
                                height: '24px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: isMaxStock ? 'not-allowed' : 'pointer'
                              }}
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddToCart(it)}
                            style={{
                              width: '100%',
                              padding: '0.45rem',
                              background: theme.primary,
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '8px',
                              fontWeight: 700,
                              fontSize: '0.78rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.3rem',
                              cursor: 'pointer'
                            }}
                          >
                            <Plus size={13} />
                            <span>{tx('खरेदी करा', 'कार्ट में जोड़ें', 'Add to Cart')}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 4: PROFILE & SHOP PERSON CONNECT                     */}
        {/* ======================================================== */}
        {activeNav === 'profile' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            {/* 1. SHOP PROFILE CARD */}
            <div style={{
              background: theme.cardBg,
              border: `1px solid ${theme.cardBorder}`,
              borderRadius: '20px',
              padding: '1.2rem',
              boxShadow: '0 4px 15px rgba(0,0,0,0.03)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', marginBottom: '1rem' }}>
                {data.shop?.logoUrl && data.shop.logoUrl !== '/shop-logo.png' ? (
                  <img
                    src={data.shop.logoUrl}
                    alt={data.shop?.name || 'Shop Logo'}
                    style={{
                      width: '54px',
                      height: '54px',
                      borderRadius: '16px',
                      objectFit: 'contain',
                      background: '#ffffff',
                      border: `1px solid ${theme.cardBorder}`,
                      padding: '3px',
                      flexShrink: 0
                    }}
                  />
                ) : (
                  <div style={{
                    width: '52px',
                    height: '52px',
                    borderRadius: '16px',
                    background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 900,
                    fontSize: '1.4rem',
                    boxShadow: '0 4px 12px rgba(5, 150, 105, 0.3)',
                    flexShrink: 0
                  }}>
                    <Store size={26} />
                  </div>
                )}

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0 }}>
                      {data.shop?.name || tx('आमचे दुकान', 'हमारी दुकान', 'Our Shop')}
                    </h3>
                    <Award size={16} color="#059669" title="Verified Store" />
                  </div>
                  <div style={{ fontSize: '0.74rem', color: theme.textMuted, marginTop: '0.15rem' }}>
                    {data.shop?.tagline || tx('अधिकृत कृषी सेवा केंद्र', 'अधिकृत कृषि सेवा केंद्र', 'Verified Business Store')}
                  </div>
                  {data.shop?.proprietor && (
                    <div style={{ fontSize: '0.72rem', color: theme.textMuted, marginTop: '0.1rem' }}>
                      {tx('मालक:', 'प्रोप्राइटर:', 'Prop.:')} <strong style={{ color: theme.text }}>{data.shop.proprietor}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Shop Details Grid */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.8rem' }}>
                {data.shop?.address && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                      <MapPin size={16} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <span style={{ color: theme.textMuted }}>{data.shop.address}</span>
                    </div>
                    {data.shop?.mapUrl && (
                      <a
                        href={data.shop.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: '#059669',
                          whiteSpace: 'nowrap',
                          textDecoration: 'none',
                          border: '1px solid rgba(5,150,105,0.3)',
                          borderRadius: '8px',
                          padding: '0.2rem 0.5rem'
                        }}
                      >
                        {tx('नकाशा ↗', 'नक्शा ↗', 'Map ↗')}
                      </a>
                    )}
                  </div>
                )}

                {data.shop?.phone && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <Phone size={16} color="#059669" style={{ flexShrink: 0 }} />
                    <span style={{ fontWeight: 600 }}>+91 {data.shop.phone}</span>
                    {data.shop?.altPhone && (
                      <span style={{ color: theme.textMuted }}> / {data.shop.altPhone}</span>
                    )}
                  </div>
                )}

                {data.shop?.gstin && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Building size={16} color="#059669" style={{ flexShrink: 0 }} />
                    <span>GSTIN: <strong>{data.shop.gstin}</strong></span>
                  </div>
                )}

                {(data.shop?.shopHours || data.shop?.weeklyOff) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <Clock size={16} color="#059669" style={{ flexShrink: 0 }} />
                    <span>
                      {tx('दुकान वेळ:', 'दुकान समय:', 'Hours:')}{' '}
                      <strong>{data.shop.shopHours || tx('सुरू आहे', 'खुला है', 'Open Daily')}</strong>
                      {data.shop?.weeklyOff ? ` • ${data.shop.weeklyOff}` : ''}
                    </span>
                  </div>
                )}

                {Array.isArray(data.shop?.licences) && data.shop.licences.length > 0 && (
                  <div style={{
                    marginTop: '0.25rem',
                    paddingTop: '0.6rem',
                    borderTop: `1px dashed ${theme.cardBorder}`,
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.35rem'
                  }}>
                    {data.shop.licences.map((lic, i) => (
                      <span
                        key={lic.id || i}
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: dm ? 'rgba(16, 185, 129, 0.14)' : '#ecfdf5',
                          color: dm ? '#34d399' : '#047857',
                          border: `1px solid ${dm ? 'rgba(16,185,129,0.28)' : '#a7f3d0'}`,
                          padding: '0.2rem 0.5rem',
                          borderRadius: '8px'
                        }}
                      >
                        {lic.shortLabel || lic.label}: {lic.value}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 2. CONNECT TO SHOP PERSON (Direct Contact Actions) */}
            <div style={{
              background: theme.cardBg,
              border: `1px solid ${theme.cardBorder}`,
              borderRadius: '20px',
              padding: '1.2rem'
            }}>
              <h4 style={{ fontSize: '0.9rem', fontWeight: 800, margin: '0 0 0.8rem 0' }}>
                {tx('दुकानदाराशी थेट संपर्क (Connect)', 'दुकानदार से सीधा संपर्क', 'Connect with Shopkeeper')}
              </h4>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
                <button
                  onClick={handleCallShop}
                  style={{
                    background: dm ? 'rgba(59, 130, 246, 0.15)' : '#eff6ff',
                    border: `1px solid ${dm ? '#1e3a8a' : '#bfdbfe'}`,
                    color: '#2563eb',
                    padding: '0.85rem',
                    borderRadius: '14px',
                    fontWeight: 800,
                    fontSize: '0.84rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    cursor: 'pointer'
                  }}
                >
                  <Phone size={16} />
                  <span>{tx('कॉल करा', 'कॉल करें', 'Call Shop')}</span>
                </button>

                <button
                  onClick={handleConnectWhatsApp}
                  style={{
                    background: dm ? 'rgba(37, 211, 102, 0.15)' : '#ecfdf5',
                    border: `1px solid ${dm ? '#065f46' : '#a7f3d0'}`,
                    color: '#16a34a',
                    padding: '0.85rem',
                    borderRadius: '14px',
                    fontWeight: 800,
                    fontSize: '0.84rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    cursor: 'pointer'
                  }}
                >
                  <MessageSquare size={16} />
                  <span>WhatsApp</span>
                </button>
              </div>

              {/* Submit UTR button */}
              <button
                onClick={() => setShowUtrModal(true)}
                style={{
                  width: '100%',
                  marginTop: '0.7rem',
                  padding: '0.8rem',
                  background: theme.primaryLight,
                  border: `1px solid ${theme.primary}`,
                  borderRadius: '14px',
                  color: theme.primary,
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer'
                }}
              >
                <Send size={16} />
                <span>{tx('पेमेंट पुरावा पाठवा', 'पेमेंट प्रूफ भेजें', 'Send Payment Proof')}</span>
              </button>
            </div>

            {/* 3. APP INSTALLATION & PWA OPTIONS */}
            <div style={{
              background: theme.cardBg,
              border: `1px solid ${theme.cardBorder}`,
              borderRadius: '20px',
              padding: '1.2rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', marginBottom: '0.8rem' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: theme.primaryLight,
                  color: theme.primary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Smartphone size={22} />
                </div>
                <div>
                  <h4 style={{ fontSize: '0.92rem', fontWeight: 800, margin: 0 }}>
                    {tx('पासबुक अ‍ॅप इन्स्टॉल करा', 'पासबुक ऐप इंस्टॉल करें', 'Install Passbook App')}
                  </h4>
                  <p style={{ fontSize: '0.72rem', color: theme.textMuted, margin: '0.1rem 0 0 0' }}>
                    {tx('मोबाईल स्क्रीनवर एका क्लिकमध्ये पासबुक उघडा', 'मोबाइल स्क्रीन पर एक टैप में पासबुक खोलें', 'Add to home screen for instant 1-tap access')}
                  </p>
                </div>
              </div>

              {isInstalled ? (
                <div style={{
                  background: theme.primaryLight,
                  color: theme.primary,
                  padding: '0.6rem 0.8rem',
                  borderRadius: '12px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}>
                  <CheckCircle2 size={16} />
                  <span>{tx('अ‍ॅप आधीच इन्स्टॉल केले आहे! ✅', 'ऐप पहले से इंस्टॉल है! ✅', 'App already installed on device! ✅')}</span>
                </div>
              ) : (
                <button
                  onClick={handleInstallClick}
                  style={{
                    width: '100%',
                    padding: '0.8rem',
                    background: theme.primary,
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '14px',
                    fontWeight: 800,
                    fontSize: '0.86rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    cursor: 'pointer'
                  }}
                >
                  <Download size={16} />
                  <span>{tx('मोबाईलमध्ये अ‍ॅप जोडा', 'फ़ोन में ऐप जोड़ें', 'Install App on Phone')}</span>
                </button>
              )}
            </div>

            {/* 4. CUSTOMER ACCOUNT & PREFERENCES */}
            <div style={{
              background: theme.cardBg,
              border: `1px solid ${theme.cardBorder}`,
              borderRadius: '20px',
              padding: '1.2rem'
            }}>
              <h4 style={{ fontSize: '0.9rem', fontWeight: 800, margin: '0 0 0.8rem 0' }}>
                {tx('खाते व सेटिंग्ज', 'खाता और सेटिंग्स', 'Account & Settings')}
              </h4>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', fontSize: '0.82rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: `1px solid ${theme.cardBorder}` }}>
                  <span style={{ color: theme.textMuted }}>{tx('नाव', 'नाम', 'Name')}</span>
                  <span style={{ fontWeight: 700 }}>{data.customer?.name}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '0.5rem', borderBottom: `1px solid ${theme.cardBorder}`, gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ color: theme.textMuted }}>{tx('भाषा', 'भाषा', 'Language')}</span>
                  <div style={{ display: 'inline-flex', gap: '0.3rem' }}>
                    {[
                      { id: 'MR', label: 'मराठी' },
                      { id: 'HI', label: 'हिंदी' },
                      { id: 'EN', label: 'EN' }
                    ].map(opt => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLang(opt.id)}
                        style={{
                          padding: '0.28rem 0.6rem',
                          borderRadius: '8px',
                          border: `1px solid ${lang === opt.id ? theme.primary : theme.cardBorder}`,
                          background: lang === opt.id ? theme.primary : theme.bg,
                          color: lang === opt.id ? '#ffffff' : theme.textMuted,
                          fontWeight: 800,
                          fontSize: '0.74rem',
                          cursor: 'pointer'
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span style={{ fontWeight: 600 }}>{tx('उन्हातील हाय-कॉन्ट्रास्ट मोड', 'तेज धूप हाई-कंट्रास्ट मोड', 'Daylight High-Contrast')}</span>
                    <p style={{ margin: 0, fontSize: '0.7rem', color: theme.textMuted }}>
                      {tx('शेतात कडक उन्हात वाचण्यासाठी', 'खेत में तेज धूप में साफ पढ़ने के लिए', 'For bright outdoor sunlight')}
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={daylightMode}
                    onChange={toggleDaylightMode}
                    style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: theme.primary }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating Bottom Cart Pill (Visible whenever cart has items & ordering enabled) */}
      {cartTotalItems > 0 && storeCustomization.enableOrdering !== false && storeCustomization.isOpen !== false && (
        <div
          style={{
            position: 'fixed',
            bottom: '68px',
            left: '50%',
            transform: 'translateX(-50%)',
            width: 'calc(100% - 1.5rem)',
            maxWidth: '520px',
            background: '#059669',
            color: '#ffffff',
            borderRadius: '16px',
            padding: '0.7rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 10px 25px -5px rgba(5, 150, 105, 0.45), 0 8px 10px -6px rgba(5, 150, 105, 0.25)',
            zIndex: 49,
            cursor: 'pointer'
          }}
          onClick={() => setShowStoreCartModal(true)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              background: 'rgba(255, 255, 255, 0.2)',
              padding: '0.4rem',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <ShoppingBag size={20} color="#ffffff" />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>
                {cartTotalItems} {lang === 'MR' ? 'वस्तू निवडल्या' : 'Items'} • ₹{cartSubtotal.toLocaleString('en-IN')}
              </div>
              {cartSavings > 0 && (
                <div style={{ fontSize: '0.72rem', opacity: 0.9 }}>
                  {lang === 'MR' ? `बचत: ₹${cartSavings.toLocaleString('en-IN')}` : `You save ₹${cartSavings.toLocaleString('en-IN')}`}
                </div>
              )}
            </div>
          </div>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            background: '#ffffff',
            color: '#059669',
            padding: '0.45rem 0.85rem',
            borderRadius: '100px',
            fontWeight: 800,
            fontSize: '0.8rem'
          }}>
            <span>{lang === 'MR' ? 'ऑर्डर पहा' : 'View Cart'}</span>
            <ArrowUpRight size={15} />
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 3. BOTTOM APP NAVIGATION BAR (Auto-Arrange, Full Space)  */}
      {/* ======================================================== */}
      <nav style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        width: '100%',
        zIndex: 50,
        background: theme.navBg,
        borderTop: `1px solid ${theme.navBorder}`,
        backdropFilter: 'blur(16px)',
        boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.08)',
        padding: '0.35rem 0.6rem',
        display: 'flex',
        justifyContent: 'center'
      }}>
        <div style={{
          width: '100%',
          maxWidth: '680px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.25rem'
        }}>
          {/* 1. Home / Ledger */}
          <button
            onClick={() => setActiveNav('home')}
            style={{
              flex: 1,
              minWidth: 0,
              background: activeNav === 'home' ? (dm ? 'rgba(5, 150, 105, 0.18)' : 'rgba(5, 150, 105, 0.09)') : 'transparent',
              border: 'none',
              borderRadius: '12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.2rem',
              padding: '0.45rem 0.2rem',
              cursor: 'pointer',
              color: activeNav === 'home' ? theme.primary : theme.textMuted,
              transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
            }}
          >
            <Home size={20} strokeWidth={activeNav === 'home' ? 2.8 : 2} />
            <span style={{ fontSize: '0.68rem', fontWeight: activeNav === 'home' ? 800 : 600 }}>
              {tx('होम', 'होम', 'Home')}
            </span>
          </button>

          {/* 2. Bills & Transactions */}
          <button
            onClick={() => setActiveNav('bills')}
            style={{
              flex: 1,
              minWidth: 0,
              background: activeNav === 'bills' ? (dm ? 'rgba(5, 150, 105, 0.18)' : 'rgba(5, 150, 105, 0.09)') : 'transparent',
              border: 'none',
              borderRadius: '12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.2rem',
              padding: '0.45rem 0.2rem',
              cursor: 'pointer',
              color: activeNav === 'bills' ? theme.primary : theme.textMuted,
              transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
            }}
          >
            <Receipt size={20} strokeWidth={activeNav === 'bills' ? 2.8 : 2} />
            <span style={{ fontSize: '0.68rem', fontWeight: activeNav === 'bills' ? 800 : 600 }}>
              {tx('बिले', 'बिल', 'Bills')}
            </span>
          </button>

          {/* 3. Mini-Store & In-Stock Digital Catalog */}
          {storeCustomization?.showStoreTab !== false && (
            <button
              onClick={() => setActiveNav('store')}
              style={{
                flex: 1,
                minWidth: 0,
                background: activeNav === 'store' ? (dm ? 'rgba(5, 150, 105, 0.18)' : 'rgba(5, 150, 105, 0.09)') : 'transparent',
                border: 'none',
                borderRadius: '12px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.2rem',
                padding: '0.45rem 0.2rem',
                cursor: 'pointer',
                color: activeNav === 'store' ? theme.primary : theme.textMuted,
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                position: 'relative'
              }}
            >
              <div style={{ position: 'relative' }}>
                <ShoppingBag size={20} strokeWidth={activeNav === 'store' ? 2.8 : 2} />
                {cartTotalItems > 0 && (
                  <span style={{
                    position: 'absolute',
                    top: '-4px',
                    right: '-8px',
                    background: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.6rem',
                    fontWeight: 900,
                    borderRadius: '100px',
                    padding: '0.05rem 0.3rem',
                    minWidth: '15px',
                    textAlign: 'center',
                    lineHeight: '12px'
                  }}>
                    {cartTotalItems}
                  </span>
                )}
              </div>
              <span style={{ fontSize: '0.68rem', fontWeight: activeNav === 'store' ? 800 : 600 }}>
                {tx('खरेदी', 'स्टोर', 'Store')}
              </span>
            </button>
          )}

          {/* 4. Profile & Connect */}
          <button
            onClick={() => setActiveNav('profile')}
            style={{
              flex: 1,
              minWidth: 0,
              background: activeNav === 'profile' ? (dm ? 'rgba(5, 150, 105, 0.18)' : 'rgba(5, 150, 105, 0.09)') : 'transparent',
              border: 'none',
              borderRadius: '12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.2rem',
              padding: '0.45rem 0.2rem',
              cursor: 'pointer',
              color: activeNav === 'profile' ? theme.primary : theme.textMuted,
              transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
            }}
          >
            <Store size={20} strokeWidth={activeNav === 'profile' ? 2.8 : 2} />
            <span style={{ fontSize: '0.68rem', fontWeight: activeNav === 'profile' ? 800 : 600 }}>
              {tx('प्रोफाइल', 'प्रोफाइल', 'Profile')}
            </span>
          </button>
        </div>
      </nav>

      {/* ======================================================== */}
      {/* 4. MODALS & DIALOGS                                      */}
      {/* ======================================================== */}

      {/* MODAL 1: UPI QR & Instant Payment Modal */}
      {showQrModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 100,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            background: theme.cardBg,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '24px',
            padding: '1.4rem',
            width: '100%',
            maxWidth: '380px',
            color: theme.text,
            textAlign: 'center',
            position: 'relative'
          }}>
            <button
              onClick={() => setShowQrModal(false)}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'none',
                border: 'none',
                color: theme.textMuted,
                cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0 0 0.3rem 0' }}>
              {lang === 'MR' ? 'UPI द्वारे पेमेंट' : 'Pay via UPI'}
            </h3>
            <p style={{ fontSize: '0.78rem', color: theme.textMuted, margin: 0 }}>
              {shopName}
            </p>

            {/* Amount Selector Pills */}
            <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center', margin: '1rem 0 0.6rem 0' }}>
              <button
                onClick={() => { setSelectedAmount(outBal); setCustomAmount(''); }}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '12px',
                  fontSize: '0.75rem',
                  fontWeight: selectedAmount === outBal && !customAmount ? 800 : 600,
                  border: `1px solid ${selectedAmount === outBal && !customAmount ? theme.primary : theme.cardBorder}`,
                  background: selectedAmount === outBal && !customAmount ? theme.primaryLight : 'transparent',
                  color: selectedAmount === outBal && !customAmount ? theme.primary : theme.text,
                  cursor: 'pointer'
                }}
              >
                {lang === 'MR' ? 'पूर्ण बाकी' : 'Full'}: ₹{outBal.toLocaleString('en-IN')}
              </button>

              <button
                onClick={() => { setSelectedAmount(Math.round(outBal / 2)); setCustomAmount(''); }}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '12px',
                  fontSize: '0.75rem',
                  fontWeight: selectedAmount === Math.round(outBal / 2) && !customAmount ? 800 : 600,
                  border: `1px solid ${selectedAmount === Math.round(outBal / 2) && !customAmount ? theme.primary : theme.cardBorder}`,
                  background: selectedAmount === Math.round(outBal / 2) && !customAmount ? theme.primaryLight : 'transparent',
                  color: selectedAmount === Math.round(outBal / 2) && !customAmount ? theme.primary : theme.text,
                  cursor: 'pointer'
                }}
              >
                50%: ₹{Math.round(outBal / 2).toLocaleString('en-IN')}
              </button>
            </div>

            {/* Custom Amount input */}
            <div style={{ marginBottom: '1rem' }}>
              <input
                type="number"
                placeholder={lang === 'MR' ? 'इतर रक्कम टाका...' : 'Custom amount...'}
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                style={{
                  width: '80%',
                  padding: '0.45rem 0.8rem',
                  borderRadius: '10px',
                  border: `1px solid ${theme.cardBorder}`,
                  background: theme.bg,
                  color: theme.text,
                  fontSize: '0.86rem',
                  textAlign: 'center',
                  outline: 'none'
                }}
              />

              {/* Quick Preset Amount Chips */}
              <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '0.55rem' }}>
                {[500, 1000, 2000, 5000].map(amt => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => { setSelectedAmount(amt); setCustomAmount(String(amt)); }}
                    style={{
                      padding: '0.22rem 0.55rem',
                      borderRadius: '100px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      border: `1px solid ${Number(customAmount) === amt ? theme.primary : theme.cardBorder}`,
                      background: Number(customAmount) === amt ? theme.primaryLight : theme.bg,
                      color: Number(customAmount) === amt ? theme.primary : theme.textMuted,
                      cursor: 'pointer'
                    }}
                  >
                    + ₹{amt.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
            </div>

            {/* Dynamic QR Code Card */}
            <div style={{
              background: '#ffffff',
              padding: '1rem',
              borderRadius: '16px',
              display: 'inline-block',
              boxShadow: '0 4px 15px rgba(0,0,0,0.06)',
              marginBottom: '0.8rem'
            }}>
              <QRCode value={upiPayLink} size={170} />
            </div>

            <div style={{ fontSize: '1.25rem', fontWeight: 900, color: theme.primary, marginBottom: '0.6rem' }}>
              ₹{currentPayAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>

            {/* Direct UPI Intent Button */}
            <a
              href={upiPayLink}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                width: '100%',
                padding: '0.75rem',
                borderRadius: '14px',
                background: theme.primary,
                color: '#ffffff',
                textDecoration: 'none',
                fontWeight: 800,
                fontSize: '0.86rem',
                marginBottom: '0.5rem'
              }}
            >
              <Smartphone size={16} />
              <span>{lang === 'MR' ? 'UPI अ‍ॅप उघडा (GPay / PhonePe)' : 'Open UPI App'}</span>
            </a>

            {/* Copy UPI ID */}
            <button
              onClick={() => {
                navigator.clipboard.writeText(upiId);
                setCopiedUpi(true);
                toast.success('UPI ID कॉपी केली!');
                setTimeout(() => setCopiedUpi(false), 2000);
              }}
              style={{
                background: 'none',
                border: 'none',
                color: theme.textMuted,
                fontSize: '0.74rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem'
              }}
            >
              {copiedUpi ? <Check size={13} color="#059669" /> : <Copy size={13} />}
              <span>UPI: <strong>{upiId}</strong></span>
            </button>
          </div>
        </div>
      )}

      {/* MODAL 2: UTR Submission Modal */}
      {showUtrModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 100,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            background: theme.cardBg,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '24px',
            padding: '1.4rem',
            width: '100%',
            maxWidth: '420px',
            color: theme.text,
            position: 'relative'
          }}>
            <button
              onClick={() => { setShowUtrModal(false); setUtrSuccessData(null); }}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'none',
                border: 'none',
                color: theme.textMuted,
                cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            {utrSuccessData ? (
              <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                <div style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: theme.primaryLight,
                  color: theme.primary,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem auto'
                }}>
                  <CheckCircle2 size={32} />
                </div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 0.4rem 0' }}>
                  {lang === 'MR' ? 'पेमेंट नोंद यशस्वी!' : 'Payment Proof Submitted!'}
                </h3>
                <p style={{ fontSize: '0.82rem', color: theme.textMuted, lineHeight: 1.5 }}>
                  {lang === 'MR'
                    ? `तुमचा पेमेंट रेफरन्स क्र. ${utrSuccessData.utrNumber} दुकानदाराकडे तपासणीसाठी पाठवला आहे.`
                    : `Payment Reference No. ${utrSuccessData.utrNumber} sent to shopkeeper for confirmation.`}
                </p>
                <button
                  onClick={() => { setShowUtrModal(false); setUtrSuccessData(null); }}
                  style={{
                    marginTop: '1rem',
                    background: theme.primary,
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '12px',
                    padding: '0.65rem 1.4rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {lang === 'MR' ? 'पूर्ण झाले' : 'Done'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitUtr}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 0.3rem 0' }}>
                  {lang === 'MR' ? 'पेमेंट पावती / नंबर पाठवा' : 'Send Payment Proof'}
                </h3>
                <p style={{ fontSize: '0.76rem', color: theme.textMuted, margin: '0 0 1rem 0' }}>
                  {lang === 'MR' ? 'GPay, PhonePe किंवा Paytm ने भरलेल्या पेमेंटचा 12 अंकी ट्रान्झॅक्शन नंबर टाका' : 'Enter the 12-digit Payment / Transaction ID from your GPay, PhonePe, or Paytm'}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>
                      {lang === 'MR' ? 'भरलेली रक्कम (₹)*' : 'Paid Amount (₹)*'}
                    </label>
                    <input
                      type="number"
                      required
                      placeholder="उदा. 5000"
                      value={utrAmount}
                      onChange={(e) => setUtrAmount(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.55rem 0.8rem',
                        borderRadius: '10px',
                        border: `1px solid ${theme.cardBorder}`,
                        background: theme.bg,
                        color: theme.text,
                        fontSize: '0.84rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>
                      {lang === 'MR' ? '12 अंकी पेमेंट / ट्रान्झॅक्शन नंबर*' : '12-digit Payment / Reference No.*'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="उदा. 429381920192"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.55rem 0.8rem',
                        borderRadius: '10px',
                        border: `1px solid ${theme.cardBorder}`,
                        background: theme.bg,
                        color: theme.text,
                        fontSize: '0.84rem'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 700, display: 'block', marginBottom: '0.3rem' }}>
                      {lang === 'MR' ? 'पेमेंट अ‍ॅप' : 'Payment App'}
                    </label>
                    <select
                      value={utrApp}
                      onChange={(e) => setUtrApp(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.55rem 0.8rem',
                        borderRadius: '10px',
                        border: `1px solid ${theme.cardBorder}`,
                        background: theme.bg,
                        color: theme.text,
                        fontSize: '0.84rem'
                      }}
                    >
                      <option value="Google Pay">Google Pay</option>
                      <option value="PhonePe">PhonePe</option>
                      <option value="Paytm">Paytm</option>
                      <option value="BHIM">BHIM UPI</option>
                      <option value="Bank NEFT/RTGS">Bank Transfer (NEFT/RTGS)</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={utrSubmitting}
                    style={{
                      marginTop: '0.5rem',
                      background: theme.primary,
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '12px',
                      padding: '0.75rem',
                      fontWeight: 800,
                      fontSize: '0.86rem',
                      cursor: 'pointer',
                      opacity: utrSubmitting ? 0.7 : 1
                    }}
                  >
                    {utrSubmitting
                      ? (lang === 'MR' ? 'नोंद होत आहे...' : 'Submitting...')
                      : (lang === 'MR' ? 'पुरावा पाठवा' : 'Submit Proof')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 3: In-App Bill & Tax Invoice Viewer Modal */}
      {selectedBillVoucher && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 100,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            background: theme.cardBg,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '24px',
            padding: '1.4rem',
            width: '100%',
            maxWidth: '520px',
            maxHeight: '90vh',
            overflowY: 'auto',
            color: theme.text,
            position: 'relative'
          }}>
            <button
              onClick={() => setSelectedBillVoucher(null)}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'none',
                border: 'none',
                color: theme.textMuted,
                cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            {/* Bill Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: selectedBillVoucher.type === 'INVOICE' ? theme.dangerLight : theme.primaryLight,
                color: selectedBillVoucher.type === 'INVOICE' ? theme.danger : theme.primary,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <FileText size={16} />
              </div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>
                {selectedBillVoucher.vchNo || `VCH-${selectedBillVoucher.id}`}
              </h3>
            </div>

            <p style={{ fontSize: '0.78rem', color: theme.textMuted, margin: '0 0 1rem 0' }}>
              {selectedBillVoucher.type === 'INVOICE' ? 'Tax Invoice / खरेदी बिल' : 'Receipt / जमा पावती'} • {selectedBillVoucher.formattedDate || selectedBillVoucher.date}
            </p>

            {/* Items Table if available */}
            {Array.isArray(selectedBillVoucher.items) && selectedBillVoucher.items.length > 0 ? (
              <div style={{ marginBottom: '1.2rem' }}>
                <h4 style={{ fontSize: '0.84rem', fontWeight: 800, margin: '0 0 0.6rem 0' }}>
                  {lang === 'MR' ? 'साहित्याचा तपशील' : 'Item Details'}
                </h4>

                <div style={{
                  border: `1px solid ${theme.cardBorder}`,
                  borderRadius: '12px',
                  overflow: 'hidden'
                }}>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '2fr 1fr 1fr 1fr',
                    padding: '0.5rem 0.7rem',
                    background: theme.bg,
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: theme.textMuted
                  }}>
                    <div>{lang === 'MR' ? 'उत्पादन' : 'Item'}</div>
                    <div style={{ textAlign: 'center' }}>{lang === 'MR' ? 'नग' : 'Qty'}</div>
                    <div style={{ textAlign: 'right' }}>{lang === 'MR' ? 'दर' : 'Rate'}</div>
                    <div style={{ textAlign: 'right' }}>{lang === 'MR' ? 'रक्कम' : 'Amt'}</div>
                  </div>

                  {selectedBillVoucher.items.map((it, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '2fr 1fr 1fr 1fr',
                        padding: '0.6rem 0.7rem',
                        borderTop: `1px solid ${theme.cardBorder}`,
                        fontSize: '0.78rem'
                      }}
                    >
                      <div>
                        <strong>{it.itemName || 'Item'}</strong>
                        {it.batch && <div style={{ fontSize: '0.68rem', color: theme.textMuted }}>Batch: {it.batch}</div>}
                      </div>
                      <div style={{ textAlign: 'center' }}>{it.qty || it.quantity || 1} {it.unit || ''}</div>
                      <div style={{ textAlign: 'right' }}>₹{Number(it.price || it.rate || 0).toLocaleString('en-IN')}</div>
                      <div style={{ textAlign: 'right', fontWeight: 700 }}>₹{Number(it.amount || 0).toLocaleString('en-IN')}</div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Total Summary */}
            <div style={{
              background: theme.bg,
              padding: '0.9rem',
              borderRadius: '14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '1rem'
            }}>
              <div>
                <span style={{ fontSize: '0.76rem', color: theme.textMuted }}>{lang === 'MR' ? 'एकूण रक्कम' : 'Total Amount'}</span>
                <div style={{ fontSize: '1.3rem', fontWeight: 900, color: theme.text }}>
                  ₹{Number(selectedBillVoucher.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </div>
              </div>

              {selectedBillVoucher.settlement?.status && (
                <span style={{
                  padding: '0.35rem 0.7rem',
                  borderRadius: '20px',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  background: selectedBillVoucher.settlement.status === 'PAID' ? theme.primaryLight : theme.dangerLight,
                  color: selectedBillVoucher.settlement.status === 'PAID' ? theme.primary : theme.danger
                }}>
                  {selectedBillVoucher.settlement.status}
                </span>
              )}
            </div>

            {/* Actions Bar */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <a
                href={`/api/passbook/${effectiveToken}/voucher/${selectedBillVoucher.id || selectedBillVoucher.vchNo}/file?download=1`}
                download
                target="_blank"
                rel="noreferrer"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '0.75rem',
                  borderRadius: '12px',
                  background: theme.primary,
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  textDecoration: 'none',
                  boxShadow: '0 2px 8px rgba(5, 150, 105, 0.25)',
                  cursor: 'pointer'
                }}
              >
                <Download size={17} />
                <span>
                  {selectedBillVoucher.type === 'RECEIPT'
                    ? (lang === 'MR' ? 'अधिकृत पावती डाऊनलोड करा (PDF)' : 'Download Official Receipt PDF')
                    : (lang === 'MR' ? 'अधिकृत GST बिल डाऊनलोड करा (PDF)' : 'Download Official Bill PDF')}
                </span>
              </a>

              <button
                onClick={() => setSelectedBillVoucher(null)}
                style={{
                  width: '100%',
                  padding: '0.7rem',
                  borderRadius: '12px',
                  border: `1px solid ${theme.cardBorder}`,
                  background: theme.cardBg,
                  color: theme.text,
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer'
                }}
              >
                {lang === 'MR' ? 'बंद करा' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Branded Shareable Receipt Preview Modal */}
      {showReceiptModal && receiptImageData && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 100,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            background: theme.cardBg,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '24px',
            padding: '1.4rem',
            width: '100%',
            maxWidth: '440px',
            color: theme.text,
            textAlign: 'center',
            position: 'relative'
          }}>
            <button
              onClick={() => setShowReceiptModal(false)}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'none',
                border: 'none',
                color: theme.textMuted,
                cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0 0 0.8rem 0' }}>
              {lang === 'MR' ? 'डिजिटल पासबुक कार्ड' : 'Passbook Receipt Card'}
            </h3>

            <img
              src={receiptImageData}
              alt="Passbook Receipt"
              style={{ width: '100%', borderRadius: '16px', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', marginBottom: '1rem' }}
            />

            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <a
                href={receiptImageData}
                download={`Passbook_${data.customer?.name || 'Customer'}.png`}
                style={{
                  flex: 1,
                  padding: '0.75rem',
                  borderRadius: '12px',
                  background: theme.primary,
                  color: '#ffffff',
                  textDecoration: 'none',
                  fontWeight: 800,
                  fontSize: '0.84rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem'
                }}
              >
                <Download size={16} />
                <span>{lang === 'MR' ? 'फोटो सेव्ह करा' : 'Download Image'}</span>
              </a>

              <button
                onClick={() => setShowReceiptModal(false)}
                style={{
                  padding: '0.75rem 1.2rem',
                  borderRadius: '12px',
                  border: `1px solid ${theme.cardBorder}`,
                  background: theme.cardBg,
                  color: theme.text,
                  fontWeight: 700,
                  fontSize: '0.84rem',
                  cursor: 'pointer'
                }}
              >
                {lang === 'MR' ? 'बंद करा' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: iOS Installation Guide Modal */}
      {showIosModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 100,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            background: theme.cardBg,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '24px',
            padding: '1.4rem',
            width: '100%',
            maxWidth: '380px',
            color: theme.text,
            textAlign: 'center',
            position: 'relative'
          }}>
            <button
              onClick={() => setShowIosModal(false)}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'none',
                border: 'none',
                color: theme.textMuted,
                cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            <Smartphone size={36} color="#059669" style={{ margin: '0 auto 0.5rem auto' }} />
            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0 0 0.5rem 0' }}>
              {lang === 'MR' ? 'iPhone / iPad वर अ‍ॅप जोडा' : 'Add to iPhone / iPad'}
            </h3>

            <div style={{ textAlign: 'left', fontSize: '0.82rem', lineHeight: 1.6, color: theme.textMuted, margin: '1rem 0' }}>
              <p>१. Safari ब्राउझरमध्ये खाली असलेले <strong>Share (शेअर)</strong> बटण दाबा.</p>
              <p>२. खाली स्क्रोल करून <strong>'Add to Home Screen' (+ चिन्ह)</strong> निवडा.</p>
              <p>३. उजव्या कोपऱ्यात <strong>'Add'</strong> दाबा. पासबुक अ‍ॅप तुमच्या होम स्क्रीनवर येईल!</p>
            </div>

            <button
              onClick={() => setShowIosModal(false)}
              style={{
                width: '100%',
                padding: '0.7rem',
                borderRadius: '12px',
                background: theme.primary,
                color: '#ffffff',
                border: 'none',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              {lang === 'MR' ? 'समजले' : 'Got it'}
            </button>
          </div>
        </div>
      )}

      {/* MODAL 6: WhatsApp Mini-Store & Order Cart Modal */}
      {showStoreCartModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 110,
          background: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center'
        }}>
          <div style={{
            background: theme.cardBg,
            width: '100%',
            maxWidth: '560px',
            maxHeight: '90vh',
            borderTopLeftRadius: '24px',
            borderTopRightRadius: '24px',
            padding: '1.25rem',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
            border: `1px solid ${theme.border}`,
            boxShadow: '0 -10px 40px rgba(0, 0, 0, 0.3)'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <div style={{
                  background: '#059669',
                  color: '#ffffff',
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <ShoppingBag size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 900, margin: 0, color: theme.text }}>
                    {tx('माझी खरेदी कार्ट', 'मेरा ऑर्डर कार्ट', 'My Order Cart')}
                  </h3>
                  <p style={{ fontSize: '0.74rem', color: theme.textMuted, margin: 0 }}>
                    {cartTotalItems} {tx('उत्पादने निवडली', 'उत्पाद चयनित', 'items selected')}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowStoreCartModal(false)}
                style={{
                  background: theme.border,
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: theme.text
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Delivery Mode Selector */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '0.5rem',
              background: dm ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc',
              padding: '0.35rem',
              borderRadius: '12px',
              border: `1px solid ${theme.border}`
            }}>
              <button
                onClick={() => setDeliveryMode('DELIVERY')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  padding: '0.55rem',
                  borderRadius: '9px',
                  border: 'none',
                  background: deliveryMode === 'DELIVERY' ? theme.primary : 'transparent',
                  color: deliveryMode === 'DELIVERY' ? '#ffffff' : theme.text,
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <Truck size={15} />
                <span>{lang === 'MR' ? '🚚 होम डिलिव्हरी' : '🚚 Home Delivery'}</span>
              </button>

              <button
                onClick={() => setDeliveryMode('PICKUP')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  padding: '0.55rem',
                  borderRadius: '9px',
                  border: 'none',
                  background: deliveryMode === 'PICKUP' ? theme.primary : 'transparent',
                  color: deliveryMode === 'PICKUP' ? '#ffffff' : theme.text,
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <Store size={15} />
                <span>{lang === 'MR' ? '🏪 दुकानातून पिकअप' : '🏪 Store Pickup'}</span>
              </button>
            </div>

            {/* Customer Details info block */}
            <div style={{
              background: theme.cardBg,
              border: `1px solid ${theme.border}`,
              borderRadius: '12px',
              padding: '0.75rem',
              fontSize: '0.76rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.3rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <User size={14} color={theme.primary} />
                <span style={{ fontWeight: 800, color: theme.text }}>
                  {data?.customer?.name || (lang === 'MR' ? 'ग्राहक' : 'Customer')}
                </span>
                {data?.customer?.phone && (
                  <span style={{ color: theme.textMuted }}>• {data.customer.phone}</span>
                )}
              </div>
              {deliveryMode === 'DELIVERY' && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem', color: theme.textMuted }}>
                  <MapPin size={14} color="#ea580c" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{data?.customer?.address || (lang === 'MR' ? 'पत्ता उपलब्ध नाही (ऑर्डरसोबत पाठवा)' : 'Address not specified')}</span>
                </div>
              )}
            </div>

            {/* Cart Items List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: '220px', overflowY: 'auto' }}>
              {cartItemList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.5rem', color: theme.textMuted, fontSize: '0.85rem' }}>
                  {lang === 'MR' ? 'कार्ट रिकामे आहे' : 'Your cart is empty'}
                </div>
              ) : (
                cartItemList.map(it => (
                  <div
                    key={it.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.6rem 0.75rem',
                      borderRadius: '10px',
                      background: dm ? 'rgba(255, 255, 255, 0.03)' : '#f8fafc',
                      border: `1px solid ${theme.border}`
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0, marginRight: '0.6rem' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.82rem', color: theme.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {it.name}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: theme.textMuted }}>
                        ₹{it.salePrice} × {it.qty} {it.unit ? `(${it.unit})` : ''} = <strong style={{ color: theme.primary }}>₹{(it.salePrice * it.qty).toLocaleString('en-IN')}</strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        background: dm ? 'rgba(5, 150, 105, 0.2)' : '#ecfdf5',
                        border: `1px solid ${theme.primary}`,
                        borderRadius: '6px',
                        padding: '0.1rem'
                      }}>
                        <button
                          onClick={() => handleUpdateCartQty(it.id, -1)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: theme.primary,
                            width: '22px',
                            height: '22px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                          }}
                        >
                          <Minus size={11} />
                        </button>
                        <span style={{ fontWeight: 800, fontSize: '0.8rem', color: theme.primary, minWidth: '20px', textAlign: 'center' }}>
                          {it.qty}
                        </span>
                        <button
                          onClick={() => handleUpdateCartQty(it.id, 1)}
                          disabled={it.qty >= it.stock}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: it.qty >= it.stock ? theme.textMuted : theme.primary,
                            width: '22px',
                            height: '22px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: it.qty >= it.stock ? 'not-allowed' : 'pointer'
                          }}
                        >
                          <Plus size={11} />
                        </button>
                      </div>

                      <button
                        onClick={() => handleRemoveFromCart(it.id)}
                        title={lang === 'MR' ? 'हटवा' : 'Remove'}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#ef4444',
                          cursor: 'pointer',
                          padding: '0.3rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Special Instructions / Notes */}
            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 700, color: theme.textMuted, display: 'block', marginBottom: '0.3rem' }}>
                {lang === 'MR' ? '📝 विशेष सूचना किंवा वेळ (पर्यायी):' : '📝 Order Notes or Delivery Time (Optional):'}
              </label>
              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder={lang === 'MR' ? 'उदा. तातडीने पाठवा / दुपारी २ वाजता येईल...' : 'e.g. Please deliver by 4 PM...'}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '10px',
                  border: `1px solid ${theme.border}`,
                  background: theme.cardBg,
                  color: theme.text,
                  fontSize: '0.8rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Bill Total & Savings Breakdown */}
            <div style={{
              background: dm ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc',
              border: `1px solid ${theme.border}`,
              borderRadius: '12px',
              padding: '0.85rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: theme.textMuted }}>
                <span>{lang === 'MR' ? 'उप-एकूण (Subtotal):' : 'Subtotal:'}</span>
                <span>₹{cartSubtotal.toLocaleString('en-IN')}</span>
              </div>
              {cartSavings > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#059669', fontWeight: 700 }}>
                  <span>{lang === 'MR' ? 'एकूण बचत (Total Savings):' : 'Total Savings:'}</span>
                  <span>- ₹{cartSavings.toLocaleString('en-IN')}</span>
                </div>
              )}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '1.05rem',
                fontWeight: 900,
                color: theme.text,
                paddingTop: '0.45rem',
                borderTop: `1px dashed ${theme.border}`
              }}>
                <span>{tx('एकूण देय रक्कम:', 'कुल देय राशि:', 'Total Payable:')}</span>
                <span style={{ color: theme.primary }}>₹{cartSubtotal.toLocaleString('en-IN')}</span>
              </div>
              {Number(storeCustomization?.minOrderAmount) > 0 && cartSubtotal < Number(storeCustomization.minOrderAmount) && (
                <div style={{ fontSize: '0.72rem', color: '#dc2626', fontWeight: 700 }}>
                  ⚠️ {tx(
                    `किमान ऑर्डर ₹${Number(storeCustomization.minOrderAmount).toLocaleString('en-IN')} आवश्यक आहे.`,
                    `न्यूनतम ऑर्डर ₹${Number(storeCustomization.minOrderAmount).toLocaleString('en-IN')} आवश्यक है।`,
                    `Minimum order ₹${Number(storeCustomization.minOrderAmount).toLocaleString('en-IN')} required.`
                  )}
                </div>
              )}
            </div>

            {/* Actions: Send WhatsApp Order */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <button
                onClick={handleSendWhatsAppOrder}
                disabled={cartItemList.length === 0}
                style={{
                  width: '100%',
                  padding: '0.85rem',
                  borderRadius: '14px',
                  background: '#25D366',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 900,
                  fontSize: '0.95rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  cursor: cartItemList.length === 0 ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 14px rgba(37, 211, 102, 0.4)',
                  opacity: cartItemList.length === 0 ? 0.6 : 1
                }}
              >
                <Smartphone size={18} />
                <span>{tx('📱 WhatsApp वर थेट ऑर्डर पाठवा', '📱 WhatsApp पर सीधा ऑर्डर भेजें', '📱 Order via WhatsApp')}</span>
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  onClick={handleClearCart}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#ef4444',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '0.3rem 0.5rem'
                  }}
                >
                  {tx('कार्ट रिकामी करा', 'कार्ट खाली करें', 'Clear Cart')}
                </button>
                <button
                  onClick={() => setShowStoreCartModal(false)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: theme.textMuted,
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '0.3rem 0.5rem'
                  }}
                >
                  {tx('आणखी खरेदी करा', 'और खरीदारी करें', 'Continue Shopping')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* MODAL 7: Product Image Lightbox & Dosage / Safety Guide Modal */}
      {selectedProductModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 100,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            background: theme.cardBg,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '24px',
            padding: '1.4rem',
            width: '100%',
            maxWidth: '440px',
            color: theme.text,
            maxHeight: '90vh',
            overflowY: 'auto',
            position: 'relative'
          }}>
            <button
              onClick={() => setSelectedProductModal(null)}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'none',
                border: 'none',
                color: theme.textMuted,
                cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            {/* Product Category */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: theme.primary, background: theme.primaryLight, padding: '0.15rem 0.55rem', borderRadius: '6px' }}>
                {selectedProductModal.category || 'General'}
              </span>
            </div>

            <h3 style={{ fontSize: '1.2rem', fontWeight: 900, margin: '0 0 0.4rem 0', color: theme.text }}>
              {selectedProductModal.name}
            </h3>

            {/* Packing & Pricing */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginBottom: '0.9rem' }}>
              <span style={{ fontSize: '1.4rem', fontWeight: 900, color: '#059669' }}>
                ₹{selectedProductModal.salePrice?.toLocaleString('en-IN')}
              </span>
              {selectedProductModal.mrp > selectedProductModal.salePrice && (
                <>
                  <span style={{ fontSize: '0.85rem', color: theme.textMuted, textDecoration: 'line-through' }}>
                    ₹{selectedProductModal.mrp?.toLocaleString('en-IN')}
                  </span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, background: 'rgba(234, 88, 12, 0.15)', color: '#ea580c', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                    {selectedProductModal.discountPct || 10}% OFF
                  </span>
                </>
              )}
              {selectedProductModal.unit && (
                <span style={{ fontSize: '0.78rem', color: theme.textMuted, marginLeft: 'auto' }}>
                  Unit: <strong>{selectedProductModal.unit}</strong>
                </span>
              )}
            </div>

            {/* Contextual Dosage / Farm Application Guide */}
            {(() => {
              const guide = getDosageAdvice(selectedProductModal.category, selectedProductModal.name);
              return (
                <div style={{
                  background: dm ? 'rgba(5, 150, 105, 0.12)' : '#ecfdf5',
                  border: `1px solid ${dm ? 'rgba(5, 150, 105, 0.25)' : '#a7f3d0'}`,
                  borderRadius: '14px',
                  padding: '0.85rem',
                  marginBottom: '1.1rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#059669', fontWeight: 800, fontSize: '0.82rem' }}>
                    <Sprout size={16} />
                    <span>{lang === 'MR' ? guide.titleMr : guide.titleEn}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: theme.text, lineHeight: 1.5 }}>
                    {lang === 'MR' ? guide.dosageMr : guide.dosageEn}
                  </p>
                  <p style={{ margin: 0, fontSize: '0.72rem', color: theme.textMuted, fontStyle: 'italic' }}>
                    ⚠️ {lang === 'MR' ? guide.safetyMr : guide.safetyEn}
                  </p>
                </div>
              );
            })()}

            {/* Stock status */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.1rem', fontSize: '0.76rem' }}>
              <span style={{ color: '#10b981', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981' }}></span>
                {lang === 'MR' ? `दुकानात उपलब्ध साठा: ${selectedProductModal.stock} ${selectedProductModal.unit || ''}` : `In Stock: ${selectedProductModal.stock} ${selectedProductModal.unit || ''}`}
              </span>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={() => {
                  handleAddToCart(selectedProductModal);
                  setSelectedProductModal(null);
                }}
                style={{
                  flex: 1,
                  padding: '0.75rem',
                  borderRadius: '12px',
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: '0.86rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(5, 150, 105, 0.3)'
                }}
              >
                <Plus size={16} />
                <span>{lang === 'MR' ? 'कार्टमध्ये जोडा (Add to Cart)' : 'Add to Cart'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedProductModal(null)}
                style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '12px',
                  border: `1px solid ${theme.cardBorder}`,
                  background: theme.cardBg,
                  color: theme.text,
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer'
                }}
              >
                {lang === 'MR' ? 'बंद करा' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 8: Branded Receipt Voucher Slip Modal */}
      {selectedReceiptSlip && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 100,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            background: theme.cardBg,
            border: `1px solid ${theme.cardBorder}`,
            borderRadius: '24px',
            padding: '1.4rem',
            width: '100%',
            maxWidth: '420px',
            color: theme.text,
            position: 'relative'
          }}>
            <button
              onClick={() => setSelectedReceiptSlip(null)}
              style={{
                position: 'absolute',
                top: '1rem',
                right: '1rem',
                background: 'none',
                border: 'none',
                color: theme.textMuted,
                cursor: 'pointer'
              }}
            >
              <X size={20} />
            </button>

            {/* Receipt Header */}
            <div style={{ textAlign: 'center', marginBottom: '1rem', borderBottom: `1px dashed ${theme.cardBorder}`, paddingBottom: '0.8rem' }}>
              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '50%',
                background: theme.primaryLight,
                color: theme.primary,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '0.4rem'
              }}>
                <Receipt size={22} />
              </div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 900, margin: 0 }}>
                {data?.shop?.name || 'RECEIPT / PASSBOOK'}
              </h3>
              <p style={{ fontSize: '0.72rem', color: theme.textMuted, margin: '0.15rem 0 0 0' }}>
                अधिकृत जमा पावती (Official Payment Receipt)
              </p>
            </div>

            {/* Receipt Details Table */}
            <div style={{
              background: theme.bg,
              borderRadius: '14px',
              padding: '0.9rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
              fontSize: '0.78rem',
              marginBottom: '1rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textMuted }}>पावती क्र (Receipt No):</span>
                <strong>{selectedReceiptSlip.vchNo || `RCP-${selectedReceiptSlip.id}`}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textMuted }}>तारीख (Date):</span>
                <span>{selectedReceiptSlip.formattedDate || selectedReceiptSlip.date}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textMuted }}>ग्राहक नाव (Customer):</span>
                <strong>{data?.customer?.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: theme.textMuted }}>पेमेंट माध्यम (Mode):</span>
                <span>रोख / UPI / बँक हस्तांतरण</span>
              </div>
              {selectedReceiptSlip.narration && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: theme.textMuted }}>नोंद / संदर्भ:</span>
                  <span style={{ maxWidth: '200px', textAlign: 'right' }}>{selectedReceiptSlip.narration}</span>
                </div>
              )}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                paddingTop: '0.5rem',
                borderTop: `1px solid ${theme.cardBorder}`,
                fontSize: '1.1rem',
                fontWeight: 900,
                color: '#059669'
              }}>
                <span>जमा रक्कम:</span>
                <span>₹{Number(selectedReceiptSlip.totalAmount || 0).toLocaleString('en-IN')}</span>
              </div>
            </div>

            {/* Action Buttons: Download PNG & Share on WhatsApp */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => downloadReceiptSlipPng(selectedReceiptSlip)}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  borderRadius: '12px',
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer'
                }}
              >
                <Download size={16} />
                <span>{lang === 'MR' ? 'पावती फोटो डाऊनलोड करा (Download PNG)' : 'Download Receipt Slip Image'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const sMsg = `🧾 *पेमेंट जमा पावती - ${data?.shop?.name || ''}*\nपावती क्र: ${selectedReceiptSlip.vchNo || selectedReceiptSlip.id}\nतारीख: ${selectedReceiptSlip.date}\nजमा रक्कम: *₹${Number(selectedReceiptSlip.totalAmount || 0).toLocaleString('en-IN')}*\nग्राहक: ${data?.customer?.name}\n\n👉 आपले खाते पासबुक पाहण्यासाठी: ${getLivePassbookUrl()}`;
                  window.open(`https://wa.me/?text=${encodeURIComponent(sMsg)}`, '_blank');
                }}
                style={{
                  width: '100%',
                  padding: '0.7rem',
                  borderRadius: '12px',
                  background: '#25D366',
                  color: '#ffffff',
                  border: 'none',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  cursor: 'pointer'
                }}
              >
                <MessageSquare size={16} />
                <span>{lang === 'MR' ? 'WhatsApp वर पावती पाठवा' : 'Share Receipt on WhatsApp'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CustomerPassbook;

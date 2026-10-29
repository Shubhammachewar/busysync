/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import toast from 'react-hot-toast';
import { NavLink, useLocation, Outlet, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, TrendingUp, ShoppingCart, Package, Users, Briefcase, FileText, BarChart2, CreditCard,
  Layers, Activity, History, Settings, AlertTriangle, MessageSquare, ChevronDown, ChevronRight, PieChart,
  Award, RefreshCw, Calendar, Landmark, Menu, X, LogOut, Factory, Clock, Star, Gift, Send, Smartphone,
  Megaphone, Percent, Moon, Sun, Target, Leaf, BookOpen, Bot, User, Lock, ShieldCheck, Building2, Sparkles,
  Keyboard, Zap, Volume2, VolumeX, Banknote, Globe, FolderOpen, Scale, Receipt as ReceiptIcon, Truck,
  Eye, EyeOff, Shield, Tag, ArrowLeftRight, Check, Store
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import GlobalSearch from './GlobalSearch';
import DataPathModal from './DataPathModal';
import UserProfileModal from './UserProfileModal';
import FirstTimeSetupWizard from './FirstTimeSetupWizard';
import KeyboardShortcutsModal from './KeyboardShortcutsModal';
import LiveSyncDrawer from './LiveSyncDrawer';
import MobileLanAccessModal from './MobileLanAccessModal';
import CashierRegisterModal from './CashierRegisterModal';
import AutoBackupModal from './AutoBackupModal';
import RemoteDiagnosticsModal from './RemoteDiagnosticsModal';
import { playPosChime, isAudioEnabled, setAudioEnabled } from '../utils/audioChime';
import StatusIndicators from './StatusIndicators';
import ErrorBoundary from './ErrorBoundary';
import PageLoader from './PageLoader';
import WhatsAppSimulatorModal from './demo/WhatsAppSimulatorModal';
import DemoTourModal from './demo/DemoTourModal';
import MobilePassbookDemoModal from './demo/MobilePassbookDemoModal';
import DemoRoiCalculatorModal from './demo/DemoRoiCalculatorModal';
import DemoExitModal from './demo/DemoExitModal';
import DemoChecklistWidget from './demo/DemoChecklistWidget';
import { useLicense } from '../contexts/LicenseContext';
import { useIndustry } from '../contexts/IndustryContext';
import { logDemoActivity } from '../utils/demoLogger';
import { SoftwareBadge, SoftwareAvatar, getSoftwareMeta } from '../utils/softwareBadge';

const NAV_GROUPS = [
  // 1. Overview
  {
    label: 'Overview',
    items: [
      { path: '/', label: 'Executive Dashboard', icon: <LayoutDashboard size={16} /> },
    ]
  },
  // 2. Analytics
  {
    label: 'Analytics',
    items: [
      { path: '/sales',           label: 'Sales Analytics',    icon: <TrendingUp size={16} /> },
      { path: '/purchase',        label: 'Purchase Analytics', icon: <ShoppingCart size={16} /> },
      { path: '/inventory',       label: 'Inventory',          icon: <Package size={16} /> },
      { path: '/customer',        label: 'Customers',          icon: <Users size={16} /> },
      { path: '/supplier',        label: 'Suppliers',          icon: <Briefcase size={16} /> },
      { path: '/party-analytics', label: 'Party Analytics',    icon: <Activity size={16} /> },
      { path: '/item-analytics',  label: 'Item Analytics',     icon: <Package size={16} /> },
    ]
  },
  // 3. Operations
  {
    label: 'Operations',
    collapsible: true,
    groupId: 'operations',
    icon: <BookOpen size={16} />,
    items: [
      { path: '/pricelist-maker', label: 'Pricelist & Discount Maker', icon: <Tag size={15} color="#10b981" />, badge: 'NEW' },
      { path: '/busy-on-web?tab=STOCK_TRANSFER', label: 'Stock Transfer (MC-to-MC)', icon: <ArrowLeftRight size={15} color="#3b82f6" /> },
      { path: '/transit-slip',   label: 'Transit Slip Generator', icon: <Truck size={15} /> },
      { path: '/day-book',       label: 'Day Book',               icon: <BookOpen size={15} /> },
      { path: '/stock-movement', label: 'Stock Movement',         icon: <History size={15} /> },
      { path: '/stock-aging',    label: 'Stock Aging',            icon: <Clock size={15} /> },
      { path: '/expiry',         label: 'Expiry Management',      icon: <AlertTriangle size={15} /> },
      { path: '/outstanding',    label: 'Outstanding Analytics',  icon: <Briefcase size={15} /> },
      { path: '/overdue-interest', label: 'Overdue Interest (Vyaaj)', icon: <Percent size={15} color="#f59e0b" />, badge: 'VYAAJ' },
    ]
  },
  // 4. Online
  {
    label: 'Online',
    collapsible: true,
    groupId: 'online',
    badge: 'LIVE',
    icon: <Globe size={16} color="#10b981" />,
    items: [
      { path: '/online/passbook',   label: 'Customer Passbook Portal', icon: <Smartphone size={15} color="#0284c7" />, badge: 'PORTAL' },
      { path: '/online/mini-store', label: 'WhatsApp Mini-Store',     icon: <Store size={15} color="#10b981" />, badge: 'STORE' },
      { path: '/online/delivery',   label: 'Online Delivery & Orders', icon: <Package size={15} color="#ef4444" /> },
    ]
  },
  // 5. Finance & Accounts
  {
    label: 'Finance & Accounts',
    collapsible: true,
    groupId: 'finance',
    icon: <PieChart size={16} />,
    items: [
      { path: '/ai-cfo',            label: 'AI CFO',         icon: <Landmark size={15} /> },
      { path: '/bill-management',   label: 'Bills',          icon: <FileText size={15} /> },
      { path: '/payment-analytics', label: 'Payments',       icon: <CreditCard size={15} /> },
      { path: '/report-builder',    label: 'Reports',        icon: <FileText size={15} /> },
      { path: '/gst',               label: 'GST',            icon: <FileText size={15} /> },
      { path: '/pnl',               label: 'P&L',            icon: <BarChart2 size={15} /> },
      { path: '/balance-sheet',     label: 'Balance Sheet',  icon: <Layers size={15} /> },
      { path: '/cash-flow',         label: 'Cash Flow',      icon: <Activity size={15} /> },
    ]
  },
  // 6. CRM
  {
    label: 'CRM',
    collapsible: true,
    groupId: 'customer',
    icon: <Users size={16} />,
    items: [
      { path: '/contact-manager',           label: 'Contact Directory & Sync',  icon: <Briefcase size={15} /> },
      { path: '/loyalty',                   label: 'Loyalty & Rewards',         icon: <Award size={15} /> },
      { path: '/retention',                 label: 'Retention & Churn AI',      icon: <Target size={15} /> },
      { path: '/occasions',                 label: 'Birthday & Anniversary',    icon: <Gift size={15} /> },
      { path: '/feedback',                  label: 'Google Review Requests',    icon: <Star size={15} /> },
      { path: '/review-system',             label: 'Customer Review System',     icon: <Star size={15} color="#eab308" /> },
    ]
  },
  // 6. WhatsApp
  {
    label: 'WhatsApp',
    collapsible: true,
    groupId: 'whatsapp',
    badge: 'LIVE',
    icon: <MessageSquare size={16} />,
    items: [
      { path: '/whatsapp-suite',            label: 'WhatsApp Gateway',         icon: <Smartphone size={15} /> },
      { path: '/whatsapp-manager',          label: 'Contact Studio',           icon: <Users size={15} /> },
      { path: '/whatsapp-suite/automation', label: 'AI Automations',           icon: <Bot size={15} color="#8b5cf6" /> },
      { path: '/smart-messaging',           label: 'Smart Broadcast',          icon: <Send size={15} /> },
      { path: '/smart-reminders',           label: 'Payment Reminders',        icon: <Clock size={15} /> },
      { path: '/sent-history',              label: 'Delivery Logs',            icon: <History size={15} /> },
      { path: '/whatsapp-suite/daily-closing', label: 'Daily Closing',         icon: <Moon size={15} color="#8b5cf6" /> },
      { path: '/whatsapp-suite/credit-breach', label: 'Credit Alerts',          icon: <AlertTriangle size={15} color="#ef4444" /> },
      { path: '/whatsapp-suite/adsense',    label: 'AdSense Ads',              icon: <Megaphone size={15} /> },
      { path: '/whatsapp-suite/settings',   label: 'WhatsApp Settings',        icon: <Settings size={15} /> },
    ]
  },
  // 7. Busy On Web
  {
    label: 'Busy On Web',
    collapsible: true,
    groupId: 'busyonweb',
    icon: <Globe size={16} />,
    items: [
      { path: '/busy-on-web?tab=POS',           label: '⚡ Web POS Terminal',          icon: <Zap size={15} /> },
      { path: '/busy-on-web?tab=SALES_BILL',    label: '🧾 Sales Invoice Entry',       icon: <FileText size={15} /> },
      { path: '/busy-on-web?tab=PURCHASE_BILL', label: '📥 Purchase Bill Inward',      icon: <Truck size={15} /> },
      { path: '/busy-on-web?tab=STOCK_TRANSFER', label: '🔄 Stock Transfer (MC-to-MC)', icon: <ArrowLeftRight size={15} /> },
      { path: '/busy-on-web?tab=RECEIPT',       label: '💳 Payment & Receipt',         icon: <ReceiptIcon size={15} /> },
      { path: '/busy-on-web?tab=PARTY_MODIFY',  label: '👥 Party Master & GST Check',  icon: <Users size={15} /> },
      { path: '/busy-on-web?tab=MODIFY',        label: '📦 Item Master & Rates',       icon: <Package size={15} /> },
      { path: '/busy-on-web?tab=BULK_PRICE',    label: '📈 Bulk Price Matrix',         icon: <TrendingUp size={15} /> },
      { path: '/busy-on-web?tab=REGISTER',      label: '📋 Web Voucher Audit Log',     icon: <History size={15} /> },
    ]
  },
  // 7. System & Settings
  {
    label: 'System',
    items: [
      { path: '/settings', label: 'Settings', icon: <Settings size={16} /> },
    ]
  },
];

// Specialized Industry Module Suites (Only the active industry's modules are shown)
const INDUSTRY_NAV_CONFIG = {
  AGRI: {
    label: 'AgriHub',
    collapsible: true,
    groupId: 'industry_suite',
    badge: 'AGRI',
    icon: <Leaf size={16} />,
    items: [
      { path: '/government-report', label: 'Government Report', icon: <Landmark size={15} /> },
      { path: '/discount-planner',  label: 'Discount Planner & Settlement Optimizer', icon: <Percent size={15} /> },
      { path: '/pricelist-maker',   label: 'Pricelist & Poster Maker', icon: <Tag size={15} color="#10b981" /> },
      { path: '/manufactured-sales', label: 'Manufacturedwise Sale Data', icon: <Factory size={15} /> },
      { path: '/crop-scheduler', label: 'Crop Advisory Alerts', icon: <Calendar size={15} /> },
      { path: '/sathi-integration', label: 'Sathi Seed Integration', icon: <Leaf size={15} /> },
    ]
  },
  LIQUOR: {
    label: 'Liquor Suite',
    collapsible: true,
    groupId: 'industry_suite',
    icon: <Building2 size={16} color="#3b82f6" />,
    items: [
      { path: '/industry-suite/pricelist-master', label: 'Price List Master', icon: <Tag size={15} /> },
      { path: '/industry-suite/report-generator', label: 'Excise & Stock Reports', icon: <BarChart2 size={15} /> },
      { path: '/industry-suite/scm-sale', label: 'SCM Daily Sale Excel', icon: <TrendingUp size={15} /> },
      { path: '/industry-suite/scm-mapping', label: 'SCM Code Mapping', icon: <ShieldCheck size={15} /> },
      { path: '/industry-suite/itemconfigure', label: 'Item Configuration', icon: <Package size={15} /> },
      { path: '/industry-suite/bottle-sizes', label: 'Bottle Sizes & Breakup', icon: <Layers size={15} /> },
      { path: '/industry-suite/liquor-master', label: 'Liquor Master Configuration', icon: <Settings size={15} /> },
    ]
  },
  JEWELLERY: {
    label: '✨ Jewellery & Bullion Suite',
    collapsible: true,
    groupId: 'industry_suite',
    badge: 'GOLD',
    icon: <Award size={16} color="#f59e0b" />,
    items: [
      { path: '/industry-suite/gold-rate', label: 'Daily Gold & Silver Bhav', icon: <Award size={15} /> },
      { path: '/industry-suite/gross-net-weight', label: 'Dual Weight (Gross/Net Wt)', icon: <Scale size={15} /> },
      { path: '/industry-suite/huid-hallmark', label: 'BIS 6-Digit HUID Register', icon: <ShieldCheck size={15} /> },
      { path: '/industry-suite/old-gold-exchange', label: 'Old Gold Scrap Exchange', icon: <RefreshCw size={15} /> },
      { path: '/industry-suite/girvi-loan', label: 'Girvi / Gold Mortgage Loan', icon: <Landmark size={15} /> },
    ]
  },
  HARDWARE: {
    label: '🔩 Hardware & Sanitary Suite',
    collapsible: true,
    groupId: 'industry_suite',
    badge: 'HARDWARE',
    icon: <Layers size={16} color="#ec4899" />,
    items: [
      { path: '/industry-suite/multi-unit', label: 'Multi-Unit (MT/Kg/SqFt)', icon: <Layers size={15} /> },
      { path: '/industry-suite/contractor-cut', label: 'Contractor Commission Cut', icon: <Users size={15} /> },
      { path: '/industry-suite/site-ledger', label: 'Site / Project Consumption', icon: <Briefcase size={15} /> },
      { path: '/industry-suite/challan-to-bill', label: 'Challan to Monthly Bill', icon: <FileText size={15} /> },
    ]
  },
  PHARMA: {
    label: '💊 Pharma & Healthcare Suite',
    collapsible: true,
    groupId: 'industry_suite',
    badge: 'PHARMA',
    icon: <ShieldCheck size={16} color="#06b6d4" />,
    items: [
      { path: '/industry-suite/batch-expiry-tracker', label: 'Batch Expiry Tracker', icon: <Package size={15} /> },
      { path: '/industry-suite/schedule-h1', label: 'Schedule H1 Register', icon: <FileText size={15} /> },
      { path: '/industry-suite/drug-licence-form', label: 'Form 20/21 Compliance', icon: <ShieldCheck size={15} /> },
    ]
  },
  GENERAL: {
    label: '🏪 Retail & Supermarket Suite',
    collapsible: true,
    groupId: 'industry_suite',
    badge: 'RETAIL',
    icon: <Building2 size={16} color="#6366f1" />,
    items: [
      { path: '/industry-suite/barcode-pos', label: 'Barcode Fast Checkout', icon: <Tag size={15} /> },
      { path: '/industry-suite/loyalty-points', label: 'Loyalty & Reward Points', icon: <Award size={15} /> },
      { path: '/industry-suite/scheme-promotions', label: 'Promotional Schemes', icon: <Percent size={15} /> },
    ]
  }
};

const DashboardLayout = () => {
  const { user, companies, selectedCompany, changeCompany, logout } = useAuth();
  const softwareMeta = getSoftwareMeta(selectedCompany);
  const lastSyncTriggerRef = useRef({ id: null, time: 0 });
  const {
    industryCode,
    profile: currentIndustryProfile,
    allProfiles,
    setCompanyIndustry,
    changeActiveIndustry,
    isAgri,
    isLiquor,
    isJewellery,
    isHardware
  } = useIndustry();
  const [syncState, setSyncState] = useState({ progress: null, message: '' });
  const [financialYears, setFinancialYears] = useState([]);
  const [selectedFyId, setSelectedFyId] = useState(() => {
    return (typeof window !== 'undefined' ? (sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId')) : null) || 'all';
  });
  const [openGroups, setOpenGroups] = useState({ 
    busyonweb: false, 
    customer: false,
    whatsapp: false, 
    finance: false, 
    operations: false, 
    industry_suite: false 
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showDataPathModal, setShowDataPathModal] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [companyMenuOpen, setCompanyMenuOpen] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showSyncDrawer, setShowSyncDrawer] = useState(false);
  const [showLanModal, setShowLanModal] = useState(false);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [showDiagModal, setShowDiagModal] = useState(false);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [diagInitialTab, setDiagInitialTab] = useState('overview');
  const [soundEnabled, setSoundEnabled] = useState(isAudioEnabled());
  const [syncHistory, setSyncHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('busysync_live_sync_history') || '[]');
    } catch (_) {
      return [];
    }
  });
  const [liveSyncToast, setLiveSyncToast] = useState(null);
  const [liveToastTimeAgo, setLiveToastTimeAgo] = useState('0.4s ago');
  const fySelectRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { 
    hideSaleNumbers, toggleHideSaleNumbers, 
    hideAllNumbers, toggleHideAllNumbers,
    isSaleHidden, isAllHidden,
    isDemoMode, setDemoMode
  } = usePrivacy();
  const isDemoSession = Boolean(
    isDemoMode ||
    user?.role === 'DEMO' ||
    user?.isDemo ||
    user?.username === 'demo' ||
    (typeof window !== 'undefined' && localStorage.getItem('busysync_demo_mode') === 'true')
  );
  const { isFeatureDisabled, license } = useLicense();
  const [showWaSimulator, setShowWaSimulator] = useState(false);
  const [showDemoTour, setShowDemoTour] = useState(false);
  const [waSimulatorData, setWaSimulatorData] = useState(null);
  const [showPassbookModal, setShowPassbookModal] = useState(false);
  const [showRoiModal, setShowRoiModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);

  // Global event listener for dynamic voucher WhatsApp simulation
  useEffect(() => {
    const handleSimOpen = (e) => {
      if (e && e.detail) {
        setWaSimulatorData(e.detail);
      }
      setShowWaSimulator(true);
    };
    window.addEventListener('busysync_demo_open_wa_simulator', handleSimOpen);
    return () => window.removeEventListener('busysync_demo_open_wa_simulator', handleSimOpen);
  }, []);

  const handleSimulateBdsSync = () => {
    setLiveSyncToast({
      voucherNo: '25-26/D-POS015',
      partyName: 'Arvind Verma Enterprises',
      amount: '₹34,200',
      type: 'SALES',
      time: 'Just now',
      latencyMs: '6.4ms'
    });
    playPosChime();
    toast.success('⚡ Live BDS Engine extracted 5 new vouchers from Busy (MDB) in 6.4ms', {
      icon: '⚡',
      duration: 4000
    });
    setTimeout(() => setLiveSyncToast(null), 4000);
  };

  const handleSwitchDemoIndustry = async (newInd) => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const host = window.location.hostname || 'localhost';
      const port = window.location.port === '5173' ? '3001' : (window.location.port || '3001');
      const baseUrl = `${window.location.protocol}//${host}:${port}`;
      const res = await fetch(`${baseUrl}/api/auth/demo/switch-industry`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : ''
        },
        body: JSON.stringify({ industryType: newInd })
      });
      const data = await res.json();
      if (data && data.success) {
        if (changeActiveIndustry) {
          await changeActiveIndustry(newInd);
        }
        toast.success(`Demo switched to ${newInd === 'AGRI' ? '🌾 Agri & Seeds' : newInd === 'LIQUOR' ? '🍷 Wine & Liquor' : '🛒 FMCG & Retail'} profile`);
        setTimeout(() => {
          window.location.reload();
        }, 400);
      }
    } catch (e) {
      if (changeActiveIndustry) {
        changeActiveIndustry(newInd);
      }
    }
  };

  // Automatic System Activity Logging for Demo Product Tour
  const prevDemoPathRef = useRef(location.pathname);
  useEffect(() => {
    if (isDemoMode && prevDemoPathRef.current !== location.pathname) {
      logDemoActivity('PAGE_VIEW', location.pathname, `Visited screen: ${location.pathname}`);
      prevDemoPathRef.current = location.pathname;
    }
  }, [location.pathname, isDemoMode]);

  useEffect(() => {
    if (!isDemoMode) return;
    const handleGlobalInteraction = (e) => {
      const el = e.target.closest('button, a.nav-link, select, input[type="search"]');
      if (!el) return;
      if (el.closest('.demo-top-banner') || el.closest('.system-log-table')) return;
      const text = el.innerText?.trim() || el.getAttribute('title') || el.getAttribute('placeholder') || el.tagName;
      if (text && text.length > 1 && text.length < 50) {
        logDemoActivity('CLICK', location.pathname, `Interacted: "${text.replace(/\s+/g, ' ')}"`);
      }
    };
    window.addEventListener('click', handleGlobalInteraction, { capture: true });
    return () => window.removeEventListener('click', handleGlobalInteraction, { capture: true });
  }, [isDemoMode, location.pathname]);

  useEffect(() => {
    const isDone = localStorage.getItem('busysync_onboarding_completed');
    if (!isDone) {
      setShowSetupWizard(true);
    }
  }, []);

  // Listen for open data directory modal events and Alt+D shortcut
  useEffect(() => {
    const handleOpenDataPath = () => {
      if (isDemoSession) return;
      setShowDataPathModal(true);
    };
    const handleKeyDown = (e) => {
      if (e.altKey && (e.key === 'd' || e.key === 'D')) {
        if (isDemoSession) return;
        e.preventDefault();
        setShowDataPathModal(prev => !prev);
      }
    };
    window.addEventListener('busysync:open-datapath', handleOpenDataPath);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('busysync:open-datapath', handleOpenDataPath);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDemoSession]);

  // BDS Live Sync Toast age ticker & auto-hide
  useEffect(() => {
    if (!liveSyncToast) return;
    const interval = setInterval(() => {
      const elapsedSec = Math.floor((Date.now() - liveSyncToast.timestamp) / 1000);
      if (elapsedSec <= 1) {
        setLiveToastTimeAgo(liveSyncToast.initialAgeStr || '0.4s ago');
      } else {
        setLiveToastTimeAgo(`${elapsedSec}s ago`);
      }
    }, 1000);

    const dismissTimer = setTimeout(() => {
      setLiveSyncToast(null);
    }, 9000);

    return () => {
      clearInterval(interval);
      clearTimeout(dismissTimer);
    };
  }, [liveSyncToast]);

  // Company Auto-hide references & timers
  const companyMenuRef = useRef(null);
  const companyMenuHideTimerRef = useRef(null);
  const companyMenuInactivityTimerRef = useRef(null);

  const resetCompanyMenuInactivity = useCallback(() => {
    if (companyMenuInactivityTimerRef.current) clearTimeout(companyMenuInactivityTimerRef.current);
    companyMenuInactivityTimerRef.current = setTimeout(() => {
      setCompanyMenuOpen(false);
    }, 8000);
  }, []);

  const handleCompanyMenuEnter = () => {
    if (companyMenuHideTimerRef.current) {
      clearTimeout(companyMenuHideTimerRef.current);
      companyMenuHideTimerRef.current = null;
    }
    if (companyMenuOpen) {
      resetCompanyMenuInactivity();
    }
  };

  const handleCompanyMenuLeave = () => {
    if (companyMenuOpen) {
      companyMenuHideTimerRef.current = setTimeout(() => {
        setCompanyMenuOpen(false);
      }, 1200);
    }
  };

  useEffect(() => {
    if (!companyMenuOpen) return;

    resetCompanyMenuInactivity();

    const handleClickOutside = (e) => {
      if (companyMenuRef.current && !companyMenuRef.current.contains(e.target)) {
        setCompanyMenuOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setCompanyMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      if (companyMenuHideTimerRef.current) clearTimeout(companyMenuHideTimerRef.current);
      if (companyMenuInactivityTimerRef.current) clearTimeout(companyMenuInactivityTimerRef.current);
    };
  }, [companyMenuOpen, resetCompanyMenuInactivity]);

  // Profile Auto-hide references & timers
  const userMenuRef = useRef(null);
  const userMenuHideTimerRef = useRef(null);
  const userMenuInactivityTimerRef = useRef(null);

  const resetUserMenuInactivity = useCallback(() => {
    if (userMenuInactivityTimerRef.current) clearTimeout(userMenuInactivityTimerRef.current);
    userMenuInactivityTimerRef.current = setTimeout(() => {
      setUserMenuOpen(false);
    }, 8000); // Auto-hide after 8s of no use
  }, []);

  const handleUserMenuEnter = () => {
    if (userMenuHideTimerRef.current) {
      clearTimeout(userMenuHideTimerRef.current);
      userMenuHideTimerRef.current = null;
    }
    if (userMenuOpen) {
      resetUserMenuInactivity();
    }
  };

  const handleUserMenuLeave = () => {
    if (userMenuOpen) {
      userMenuHideTimerRef.current = setTimeout(() => {
        setUserMenuOpen(false);
      }, 1200); // Graceful 1.2s auto-hide after mouse leaves
    }
  };

  useEffect(() => {
    if (!userMenuOpen) return;

    resetUserMenuInactivity();

    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      if (userMenuHideTimerRef.current) clearTimeout(userMenuHideTimerRef.current);
      if (userMenuInactivityTimerRef.current) clearTimeout(userMenuInactivityTimerRef.current);
    };
  }, [userMenuOpen, resetUserMenuInactivity]);

  const filteredNavGroups = React.useMemo(() => {
    const itemFeatureMap = {
      '/whatsapp-suite': 'whatsapp_crm',
      '/whatsapp-suite/automation': 'whatsapp_automation',
      '/whatsapp-suite/settings': 'whatsapp_crm',
      '/whatsapp-suite/credit-breach': 'credit_breach',
      '/whatsapp-suite/daily-closing': 'daily_closing',
      '/whatsapp-suite/adsense': 'adsense_sponsor',
      '/smart-messaging': 'whatsapp_crm',
      '/sent-history': 'whatsapp_crm',
      '/smart-reminders': 'smart_reminders',
      '/crop-scheduler': 'crop_scheduler',
      '/whatsapp-manager': 'whatsapp_manager',
      '/contact-manager': 'contact_manager',
      '/retention': 'customer_retention',
      '/loyalty': 'loyalty',
      '/occasions': 'occasions_feedback',
      '/feedback': 'occasions_feedback',
      '/review-system': 'occasions_feedback',
      '/ai-cfo': 'ai_cfo',
      '/outstanding': 'outstanding_analytics',
      '/bill-management': 'outstanding_analytics',
      '/bill-payables': 'outstanding_analytics',
      '/bill-receivables': 'outstanding_analytics',
      '/day-book': 'day_book',
      '/payment-analytics': 'payment_analytics',
      '/discount-planner': 'discount_planner',
      '/report-builder': 'report_builder',
      '/gst': 'gst_reports',
      '/government-report': 'gst_reports',
      '/pnl': 'financial_statements',
      '/balance-sheet': 'financial_statements',
      '/cash-flow': 'financial_statements',
      '/supplier': 'supplier_portal',
      '/stock-aging': 'stock_aging',
      '/stock-movement': 'stock_velocity',
      '/manufactured-sales': 'brand_analytics',
      '/party-analytics': 'party_analytics',
      '/party-ledger': 'party_analytics',
      '/ledger': 'party_analytics',
      '/expiry': 'expiry_manager',
      '/passbook': 'customer_passbook',
      '/p': 'customer_passbook',
      '/sathi-integration': 'sathi_integration'
    };

    const featureLockMode = license?.featureLockMode || localStorage.getItem('busysync_feature_lock_mode') || 'stealth';
    const isTeaserMode = featureLockMode === 'teaser';

    const processNavItems = (items) => {
      return (items || []).map(item => {
        const [basePath] = item.path.split('?');
        const feat = itemFeatureMap[item.path] || itemFeatureMap[basePath];
        const isLocked = Boolean(feat && isFeatureDisabled(feat));
        if (isLocked && !isTeaserMode) return null; // In stealth mode: completely hidden

        let label = item.label;
        if (item.path === '/customer' && currentIndustryProfile?.terminology?.customerPlural) {
          label = currentIndustryProfile.terminology.customerPlural;
        }

        return {
          ...item,
          label,
          isLocked
        };
      }).filter(Boolean);
    };

    const targetIndustryCode = (
      // 1. Explicit registered company industry
      (selectedCompany?.industryType && INDUSTRY_NAV_CONFIG[selectedCompany.industryType])
        ? selectedCompany.industryType
        // 2. Liquor detection on name & code
        : (/LIQUOR|LIQUAR|WINE|BEER|BAR|SPIRITS/i.test(`${selectedCompany?.name || ''} ${selectedCompany?.companyCode || ''}`) ||
           selectedCompany?.companyCode === 'COMP0002' || selectedCompany?.companyCode === 'COMP0003')
          ? 'LIQUOR'
          // 3. Jewellery detection
          : (/JEWEL|GOLD|SILVER|ORNAMENT|BULLION/i.test(`${selectedCompany?.name || ''} ${selectedCompany?.companyCode || ''}`))
            ? 'JEWELLERY'
            // 4. Hardware detection
            : (/HARDW|STEEL|PAINT|PLYWOOD|CEMENT/i.test(`${selectedCompany?.name || ''} ${selectedCompany?.companyCode || ''}`))
              ? 'HARDWARE'
              // 5. Context industryCode if valid
              : (industryCode && INDUSTRY_NAV_CONFIG[industryCode])
                ? industryCode
                // 6. Agri ONLY if explicitly named Krushi/Agri/Kendra/Seed
                : (/KRUSHI|AGRI|KENDRA|SEED/i.test(`${selectedCompany?.name || ''} ${selectedCompany?.companyCode || ''}`))
                  ? 'AGRI'
                  : 'GENERAL'
    );
    const rawActiveIndustryGroup = INDUSTRY_NAV_CONFIG[targetIndustryCode] || INDUSTRY_NAV_CONFIG.GENERAL || INDUSTRY_NAV_CONFIG.AGRI;
    const activeIndustryGroup = rawActiveIndustryGroup ? {
      ...rawActiveIndustryGroup,
      items: processNavItems(rawActiveIndustryGroup?.items || [])
    } : null;

    const baseGroups = NAV_GROUPS.map(group => {
      const items = processNavItems(group.items);
      return { ...group, items };
    }).filter(group => group.items.length > 0);

    const overviewGroup = baseGroups.find(g => g.label === 'Overview');
    const analyticsGroup = baseGroups.find(g => g.label === 'Analytics');
    const operationsGroup = baseGroups.find(g => g.groupId === 'operations');
    const onlineGroup = baseGroups.find(g => g.groupId === 'online');
    const financeGroup = baseGroups.find(g => g.groupId === 'finance');
    const customerGroup = baseGroups.find(g => g.groupId === 'customer');
    const whatsappGroup = baseGroups.find(g => g.groupId === 'whatsapp');
    const busyOnWebGroup = baseGroups.find(g => g.groupId === 'busyonweb');
    const systemGroup = baseGroups.find(g => g.label === 'System');

    const isLiquorActive = targetIndustryCode === 'LIQUOR' || industryCode === 'LIQUOR' || isLiquor || selectedCompany?.industry === 'LIQUOR' || selectedCompany?.industryType === 'LIQUOR';
    const liquorPosGroup = isLiquorActive ? {
      label: 'Liquor Counter & Inward',
      collapsible: false,
      groupId: 'liquor_pos_counter',
      items: processNavItems([
        { path: '/liquor-pos', label: 'POS Sale Counter', icon: <Zap size={15} color="#f59e0b" />, badge: 'SALE' },
        { path: '/excise-purchase', label: 'Excise Purchase Inward', icon: <Truck size={15} color="#10b981" />, badge: 'INWARD' }
      ])
    } : null;

    // 🌟 Order of Navigation Groups:
    // 1. Overview
    // 2. Analytics
    // 3. Operations
    // 4. Online (Passbook Portal, Mini-Store, Orders)
    // 5. Finance & Accounts
    // 6. CRM
    // 7. WhatsApp
    // 8. Busy On Web
    // 9. Liquor POS Counter (⚡ Dedicated Full Screen Submenu)
    // 10. Industry Suite (LIQUOR / AGRI / JEWELLERY / HARDWARE)
    // 11. Settings & System
    return [
      overviewGroup,
      analyticsGroup,
      operationsGroup,
      onlineGroup,
      financeGroup,
      customerGroup,
      whatsappGroup,
      busyOnWebGroup,       // 🌐 Busy On Web
      liquorPosGroup,       // ⚡ Dedicated Liquor POS Submenu (Full Screen)
      activeIndustryGroup,  // 🌟 Industry Suite (Liquor Suite for Liquor Companies)
      systemGroup           // ⚙️ System & Settings
    ].filter(Boolean);
  }, [isFeatureDisabled, industryCode, selectedCompany, currentIndustryProfile, license?.featureLockMode]);

  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [showInstallBtn, setShowInstallBtn] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
      setShowInstallBtn(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  useEffect(() => {
    const handleOpenDiagEvent = (e) => {
      if (isDemoSession) return;
      if (e.detail?.tab) {
        setDiagInitialTab(e.detail.tab);
      }
      setShowDiagModal(true);
    };
    const handleOpenBackupEvent = () => {
      if (isDemoSession) return;
      setShowBackupModal(true);
    };
    const handleOpenPackages = () => setShowExitModal(true);
    window.addEventListener('busysync:open-diagnostics', handleOpenDiagEvent);
    window.addEventListener('busysync:open-backup', handleOpenBackupEvent);
    window.addEventListener('busysync:open-packages', handleOpenPackages);
    return () => {
      window.removeEventListener('busysync:open-diagnostics', handleOpenDiagEvent);
      window.removeEventListener('busysync:open-backup', handleOpenBackupEvent);
      window.removeEventListener('busysync:open-packages', handleOpenPackages);
    };
  }, [isDemoSession]);

  async function handleInstallPwa() {
    if (!deferredInstallPrompt) {
      toast.error("BusySync PWA is ready! To install on mobile, tap 'Add to Home Screen' or 'Install App' from your browser menu.");
      return;
    }
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowInstallBtn(false);
      setDeferredInstallPrompt(null);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    window.handleInstallPwaGlobal = handleInstallPwa;
  }, [deferredInstallPrompt, handleInstallPwa]);

  // Auto-expand group when a sub-route is active
  useEffect(() => {
    const customerPaths = [
      '/contact-manager',
      '/loyalty',
      '/retention',
      '/occasions',
      '/birthday-anniversary',
      '/feedback',
      '/review-system',
      '/whatsapp-suite/passbook',
      '/crm/passbook',
      '/passbook-settings'
    ];
    const whatsappPaths = [
      '/whatsapp-suite',
      '/whatsapp-suite/automation',
      '/whatsapp-suite/ai-automation',
      '/whatsapp-suite/settings',
      '/whatsapp-suite/credit-breach',
      '/whatsapp-suite/daily-closing',
      '/whatsapp-suite/adsense',
      '/whatsapp-manager',
      '/crm',
      '/crm/whatsapp-manager',
      '/smart-messaging',
      '/sent-history',
      '/smart-reminders'
    ];
    const financePaths = [
      '/ai-cfo',
      '/bill-management',
      '/bill-payables',
      '/bill-receivables',
      '/payment-analytics',
      '/discount-planner',
      '/report-builder',
      '/gst',
      '/government-report',
      '/manufactured-sales',
      '/pnl',
      '/balance-sheet',
      '/cash-flow'
    ];
    const operationsPaths = [
      '/day-book',
      '/stock-movement',
      '/stock-aging',
      '/expiry',
      '/outstanding',
      '/overdue-interest'
    ];
    
    if (location.pathname.startsWith('/busy-on-web')) {
      setOpenGroups(p => ({ ...p, busyonweb: true }));
    }
    const isPassbook = location.pathname.startsWith('/whatsapp-suite/passbook') || 
                       location.pathname.startsWith('/crm/passbook') || 
                       location.pathname.startsWith('/passbook-settings');

    if (isPassbook || customerPaths.some(p => location.pathname === p || (p !== '/customer' && location.pathname.startsWith(p)))) {
      setOpenGroups(p => ({ ...p, customer: true }));
    }
    if (!isPassbook && whatsappPaths.some(p => location.pathname.startsWith(p))) {
      setOpenGroups(p => ({ ...p, whatsapp: true }));
    }
    if (financePaths.some(p => location.pathname.startsWith(p))) {
      setOpenGroups(p => ({ ...p, finance: true }));
    }
    if (operationsPaths.some(p => location.pathname.startsWith(p))) {
      setOpenGroups(p => ({ ...p, operations: true }));
    }
    if (location.pathname.startsWith('/industry-suite') || ['/government-report', '/discount-planner', '/manufactured-sales', '/crop-scheduler', '/sathi-integration'].includes(location.pathname)) {
      setOpenGroups(p => ({ ...p, industry_suite: true }));
    }
    
    // Close mobile menu on navigation
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Helper to determine the System Current Financial Year based on today's date
  const getSystemCurrentFy = (fyList) => {
    if (!Array.isArray(fyList) || fyList.length === 0) return 'all';
    const now = new Date();
    const currentMonth = now.getMonth(); // 0 = Jan, 3 = April
    const currentYr = now.getFullYear();
    const systemFyStartYr = currentMonth >= 3 ? currentYr : currentYr - 1;

    const matchByFolder = fyList.find(fy => {
      if (!fy.folderName) return false;
      const digits = fy.folderName.replace(/[^0-9]/g, '');
      const sYr = parseInt(digits.slice(-4), 10);
      return sYr === systemFyStartYr;
    });
    if (matchByFolder) return matchByFolder.id;

    const matchByDate = fyList.find(fy => {
      if (!fy.startDate) return false;
      const sYr = new Date(fy.startDate).getFullYear();
      return sYr === systemFyStartYr;
    });
    if (matchByDate) return matchByDate.id;

    const fyWithData = fyList.find(fy => (fy.voucherCount || 0) > 0);
    return fyWithData ? fyWithData.id : 'all';
  };

  // Re-fetch financial years whenever active company changes
  useEffect(() => {
    const url = selectedCompany?.id 
      ? `/api/dashboards/financial-years?companyId=${selectedCompany.id}`
      : `/api/dashboards/financial-years`;

    fetch(url)
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setFinancialYears(data);
          const savedId = sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId');
          const validIds = new Set(data.map(fy => fy.id));

          if (!savedId || (savedId !== 'all' && !validIds.has(savedId))) {
            const defaultFy = getSystemCurrentFy(data);
            setSelectedFyId(defaultFy);
            sessionStorage.setItem('selectedFyId', defaultFy);
            localStorage.setItem('selectedFyId', defaultFy);
          }
        } else {
          setFinancialYears([]);
        }
      })
      .catch(console.error);
  }, [selectedCompany?.id]);

  const handleFyChange = e => {
    const v = e.target.value;
    setSelectedFyId(v);
    sessionStorage.setItem('selectedFyId', v);
    localStorage.setItem('selectedFyId', v);
  };

  const [syncKey, setSyncKey] = useState(0);
  const lastInteractionTimeRef = React.useRef(Date.now());

  useEffect(() => {
    const handleInteract = () => { lastInteractionTimeRef.current = Date.now(); };
    window.addEventListener('mousemove', handleInteract);
    window.addEventListener('keydown', handleInteract);
    window.addEventListener('scroll', handleInteract, true);
    window.addEventListener('click', handleInteract);
    return () => {
      window.removeEventListener('mousemove', handleInteract);
      window.removeEventListener('keydown', handleInteract);
      window.removeEventListener('scroll', handleInteract, true);
      window.removeEventListener('click', handleInteract);
    };
  }, []);

  useEffect(() => {
    let es;
    try {
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      const sseUrl = token 
        ? `/api/dashboards/settings/sync-progress?token=${encodeURIComponent(token)}`
        : `/api/dashboards/settings/sync-progress`;
      es = new EventSource(sseUrl);
      es.onmessage = event => {
        try {
          const data = JSON.parse(event.data);
          if (data && data.status === 'CONNECTED' && data.isSyncing) {
            setSyncState(prev => (prev.progress !== null && prev.progress >= 1) ? prev : { progress: 45, message: data.message || 'Sync active in background…' });
          }
          if (data && typeof data.progress === 'number') {
            if (data.progress >= 1 && data.progress < 100) {
              setSyncState({ progress: data.progress, message: data.message || 'Syncing…' });
            } else if (data.progress === 100) {
              setSyncState({ progress: 100, message: data.message || 'Sync Complete!' });

              // 🔔 Cashier POS Audio Chime on real-time sync
              playPosChime();

              // Trigger Live BDS Sync Instant Toast in Top Bar
              const vch = data.latestVoucher;
              const durationSec = data.durationMs ? (data.durationMs / 1000).toFixed(1) : '0.4';
              const initialAgo = `${durationSec}s ago`;

              setLiveSyncToast({
                voucherNo: vch?.voucherNo || null,
                partyName: vch?.partyName || null,
                amount: vch?.amount !== undefined ? vch.amount : null,
                type: vch?.type || 'Sales',
                durationMs: data.durationMs || 400,
                timestamp: Date.now(),
                initialAgeStr: initialAgo
              });
              setLiveToastTimeAgo(initialAgo);

              // Add to live sync stream history
              if (vch) {
                const newEntry = {
                  voucherNo: vch.voucherNo,
                  partyName: vch.partyName,
                  amount: vch.amount,
                  type: vch.type || 'Invoice',
                  durationMs: data.durationMs || 400,
                  timestamp: Date.now(),
                  timeStr: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                };
                setSyncHistory(prev => {
                  const next = [newEntry, ...prev.slice(0, 24)];
                  try { localStorage.setItem('busysync_live_sync_history', JSON.stringify(next)); } catch(_) {}
                  return next;
                });
              }

              const url = selectedCompany?.id 
                ? `/api/dashboards/financial-years?companyId=${selectedCompany.id}`
                : `/api/dashboards/financial-years`;

              fetch(url)
                .then(r => r.json())
                .then(fyData => {
                  if (Array.isArray(fyData) && fyData.length > 0) {
                    setFinancialYears(fyData);
                    const savedId = localStorage.getItem('selectedFyId');
                    const validIds = new Set(fyData.map(fy => fy.id));
                    if (!savedId || (savedId !== 'all' && !validIds.has(savedId))) {
                      const latest = fyData[0].id;
                      setSelectedFyId(latest);
                      localStorage.setItem('selectedFyId', latest);
                    }
                  }
                })
                .catch(console.error)
                .finally(() => {
                  const idleTime = Date.now() - lastInteractionTimeRef.current;
                  if (idleTime > 15000) {
                    setSyncKey(k => k + 1);
                  }
                  setTimeout(() => setSyncState({ progress: null, message: '' }), 2500);
                });
            } else if (data.progress === -1) {
              setSyncState({ progress: -1, message: data.message || 'Sync Failed' });
              setTimeout(() => setSyncState({ progress: null, message: '' }), 5000);
            }
          }
        } catch  {}
      };
    } catch  {}
    return () => {
      if (es) es.close();
    };
  }, [selectedCompany?.id]);

  const isSyncing = syncState.progress !== null && syncState.progress >= 1 && syncState.progress <= 100;

  const handleForceResetSync = useCallback(async () => {
    try {
      setSyncState({ progress: 10, message: 'Unlocking sync lock…' });
      const host = window.location.hostname;
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      const headers = { 
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };
      let res;
      try {
        res = await fetch(`/api/dashboards/settings/sync-reset`, { method: 'POST', headers });
      } catch (err) {
        res = await fetch(`http://${host}:3001/api/dashboards/settings/sync-reset`, { method: 'POST', headers });
      }
      if (res && res.ok) {
        toast.success('Sync lock cleared! Restarting sync…');
        setSyncState({ progress: null, message: '' });
        setTimeout(() => {
          handleTriggerHeaderSync(true);
        }, 400);
      } else {
        toast.error('Failed to clear sync lock.');
        setSyncState({ progress: null, message: '' });
      }
    } catch (err) {
      toast.error('Error clearing sync lock: ' + err.message);
      setSyncState({ progress: null, message: '' });
    }
  }, [selectedCompany?.companyCode, selectedCompany?.id]);

  const handleTriggerHeaderSync = useCallback(async (force = false, targetComp = null) => {
    const comp = targetComp || selectedCompany;
    if (!comp) return;
    if (isSyncing && !force) return;

    const now = Date.now();
    if (!force && lastSyncTriggerRef.current.id === (comp.id || comp.companyCode) && (now - lastSyncTriggerRef.current.time) < 2500) {
      return;
    }
    lastSyncTriggerRef.current = { id: comp.id || comp.companyCode, time: now };

    const meta = getSoftwareMeta(comp);
    const host = window.location.hostname;
    const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
    const headers = { 
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };

    // ── CASE 1: TALLY PRIME COMPANY DATA ──
    if (meta.key === 'TALLY') {
      try {
        setSyncState({ progress: 15, message: `Connecting to TallyPrime gateway for "${comp.name || comp.companyCode}"…` });
        const body = JSON.stringify({
          companyName: comp.name || comp.companyCode,
          companyCode: comp.companyCode,
          host: '127.0.0.1',
          port: 9000
        });
        let res;
        try {
          res = await fetch('/api/tally/sync', { method: 'POST', headers, body });
        } catch (_) {
          res = await fetch(`http://${host}:3001/api/tally/sync`, { method: 'POST', headers, body });
        }
        const data = await res.json().catch(() => null);
        if (res && res.ok && data?.success) {
          toast.success(data.message || `Started TallyPrime synchronization for ${comp.name}!`);
          setSyncState({ progress: 55, message: `Fetching Ledgers & Vouchers from TallyPrime…` });
          setTimeout(() => {
            setSyncState({ progress: 100, message: 'TallyPrime Sync Complete!' });
            setSyncKey(k => k + 1);
            setTimeout(() => setSyncState({ progress: null, message: '' }), 2500);
          }, 2500);
        } else {
          const errMsg = data?.error || 'TallyPrime port 9000 offline or company not open in Tally';
          setSyncState({ progress: -1, message: errMsg });
          toast.error(`Tally Sync Notice: ${errMsg}`);
        }
      } catch (err) {
        setSyncState({ progress: -1, message: err.message });
        toast.error(`Tally Sync Error: ${err.message}`);
      }
      return;
    }

    // ── CASE 2: ADV / PFA 9.1 COMPANY DATA ──
    if (meta.key === 'ADV') {
      try {
        setSyncState({ progress: 15, message: `Starting AdvPACK / PFA 9.1 sync for "${comp.name || comp.companyCode}"…` });
        const body = JSON.stringify({
          companyCode: comp.companyCode,
          folderPath: 'C:\\pfa91',
          isAsync: true
        });
        let res;
        try {
          res = await fetch('/api/adv/sync', { method: 'POST', headers, body });
        } catch (_) {
          res = await fetch(`http://${host}:3001/api/adv/sync`, { method: 'POST', headers, body });
        }
        const data = await res.json().catch(() => null);
        if (res && res.ok && data?.success) {
          toast.success(data.message || `Started AdvPACK synchronization for ${comp.name}!`);
          setSyncState({ progress: 55, message: `Parsing PFA 9.1 FoxPro database tables…` });
          setTimeout(() => {
            setSyncState({ progress: 100, message: 'AdvPACK Sync Complete!' });
            setSyncKey(k => k + 1);
            setTimeout(() => setSyncState({ progress: null, message: '' }), 2500);
          }, 2500);
        } else {
          const errMsg = data?.error || 'Failed to start Adv sync';
          setSyncState({ progress: -1, message: errMsg });
          toast.error(`Adv Sync Notice: ${errMsg}`);
        }
      } catch (err) {
        setSyncState({ progress: -1, message: err.message });
        toast.error(`Adv Sync Error: ${err.message}`);
      }
      return;
    }

    // ── CASE 3: BUSY ERP COMPANY DATA ──
    try {
      setSyncState({ progress: 2, message: force ? 'Force starting Busy ERP sync…' : 'Initiating fast Busy ERP sync…' });

      const payload = {
        companyCode: comp.companyCode || comp.id,
        mode: 'incremental',
        ...(force ? { force: true } : {})
      };

      let res;
      try {
        res = await fetch(`/api/dashboards/settings/sync`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        });
      } catch (err) {
        // Fallback to direct host:3001 if relative fetch fails
        res = await fetch(`http://${host}:3001/api/dashboards/settings/sync`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        });
      }

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 409) {
          setSyncState({ progress: 45, message: 'Busy ERP sync in progress in background…' });
          toast(
            (t) => (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>Busy Sync Already Running</span>
                <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  A sync task is currently active. If it appears stuck, unlock it below:
                </span>
                <button
                  onClick={() => {
                    toast.dismiss(t.id);
                    handleForceResetSync();
                  }}
                  style={{
                    alignSelf: 'flex-start',
                    marginTop: '4px',
                    padding: '5px 12px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    borderRadius: '5px',
                    background: '#ef4444',
                    color: '#ffffff',
                    border: 'none',
                    cursor: 'pointer'
                  }}
                >
                  ⚡ Force Unlock & Restart
                </button>
              </div>
            ),
            { duration: 8000, icon: '⚠️' }
          );
          return;
        }
        const errMsg = data?.error || 'Failed to start Busy sync';
        setSyncState({ progress: -1, message: errMsg });
        toast.error(`Busy Sync Notice: ${errMsg}`);
      }
    } catch (err) {
      setSyncState({ progress: -1, message: err.message });
      toast.error(`Busy Sync Error: ${err.message}`);
    }
  }, [isSyncing, selectedCompany, handleForceResetSync]);

  // Auto-fetch company platform data whenever active company changes
  const prevCompanyIdRef = useRef(selectedCompany?.id);
  useEffect(() => {
    if (prevCompanyIdRef.current && selectedCompany?.id && prevCompanyIdRef.current !== selectedCompany.id) {
      handleTriggerHeaderSync(false, selectedCompany);
    }
    prevCompanyIdRef.current = selectedCompany?.id;
  }, [selectedCompany?.id, handleTriggerHeaderSync, selectedCompany]);

  // Power-User ERP Keyboard Shortcuts (Hotkeys)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const activeTag = (document.activeElement?.tagName || '').toUpperCase();
      const isInput = activeTag === 'INPUT' || 
                      activeTag === 'TEXTAREA' || 
                      activeTag === 'SELECT' || 
                      document.activeElement?.isContentEditable;

      // 1. Ctrl + K -> Focus Universal Global Search
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        const searchInput = document.querySelector('.global-search-container input');
        if (searchInput) {
          searchInput.focus();
          searchInput.select?.();
        }
        return;
      }

      // 2. Alt + S -> Jump to Sales Analytics
      if (e.altKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        navigate('/sales');
        toast.success('Navigated: Sales Analytics [Alt+S]', { id: 'hotkey-nav', duration: 1500 });
        return;
      }

      // 3. Alt + D -> Open Day Book
      if (e.altKey && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        navigate('/day-book');
        toast.success('Navigated: Day Book [Alt+D]', { id: 'hotkey-nav', duration: 1500 });
        return;
      }

      // 4. Alt + P -> Jump to Purchase Analytics
      if (e.altKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        navigate('/purchase');
        toast.success('Navigated: Purchase Analytics [Alt+P]', { id: 'hotkey-nav', duration: 1500 });
        return;
      }

      // 5. Alt + I -> Jump to Inventory
      if (e.altKey && (e.key === 'i' || e.key === 'I')) {
        e.preventDefault();
        navigate('/inventory');
        toast.success('Navigated: Inventory [Alt+I]', { id: 'hotkey-nav', duration: 1500 });
        return;
      }

      // 6. Alt + W -> Jump to WhatsApp Suite
      if (e.altKey && (e.key === 'w' || e.key === 'W')) {
        e.preventDefault();
        navigate('/whatsapp-suite');
        toast.success('Navigated: WhatsApp [Alt+W]', { id: 'hotkey-nav', duration: 1500 });
        return;
      }

      // 7. Alt + R -> Instant Sync Now
      if (e.altKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        handleTriggerHeaderSync();
        toast.success('Triggered Instant Busy Sync [Alt+R]', { id: 'hotkey-sync', duration: 1500 });
        return;
      }

      // 8. Alt + L -> Toggle Live BDS Sync Stream Drawer
      if (e.altKey && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        setShowSyncDrawer(prev => !prev);
        return;
      }

      // 9. Alt + M -> Open Mobile & Tablet Wi-Fi Access (QR)
      if (e.altKey && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        setShowLanModal(prev => !prev);
        return;
      }

      // 10. Alt + C -> Daily Counter Register & Day-End Closing
      if (e.altKey && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        setShowRegisterModal(prev => !prev);
        return;
      }

      // 11. Alt + B -> Auto-Backup & Disaster Recovery Center
      if (e.altKey && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        if (isDemoSession) return;
        setShowBackupModal(prev => !prev);
        return;
      }

      // 12. Alt + O -> Remote Online Diagnostics & Error Sentinel
      if (e.altKey && (e.key === 'o' || e.key === 'O')) {
        e.preventDefault();
        if (isDemoSession) return;
        setShowDiagModal(prev => !prev);
        return;
      }

      // 12b. Alt + H or Alt + Shift + P -> Toggle Privacy Mode (Hide All Numbers / Sale Numbers)
      if ((e.altKey && (e.key === 'h' || e.key === 'H')) || (e.altKey && e.shiftKey && (e.key === 'p' || e.key === 'P'))) {
        e.preventDefault();
        if (isAllHidden || isSaleHidden) {
          toggleHideAllNumbers(false);
          toggleHideSaleNumbers(false);
          toast('Privacy Mode OFF (All numbers visible)', { icon: '👁️', duration: 2000 });
        } else {
          toggleHideAllNumbers(true);
          toggleHideSaleNumbers(true);
          toast('Total Privacy Mode ON (All numbers masked across system)', { icon: '🔒', duration: 2000 });
        }
        return;
      }

      // 13. F3 or Alt + Shift + C -> Switch Company Workspace
      if (e.key === 'F3' || (e.altKey && e.shiftKey && (e.key === 'c' || e.key === 'C'))) {
        e.preventDefault();
        if (isDemoSession) return;
        const activeComps = (companies || []).filter(c => (c.totalVouchers || 0) > 0 || (c.financialYears && c.financialYears.some(fy => (fy.voucherCount || 0) > 0)) || c.companyCode?.startsWith('PFA_') || (c.financialYears && c.financialYears.length > 0));
        if (activeComps.length > 1) {
          const currentIndex = activeComps.findIndex(c => c.id === selectedCompany?.id);
          const nextIndex = (currentIndex + 1) % activeComps.length;
          const nextComp = activeComps[nextIndex];
          changeCompany(nextComp);
          toast.success(`Switched to "${nextComp.name || nextComp.companyCode}" [F3]`, {
            icon: '🏢',
            duration: 2500
          });
          handleTriggerHeaderSync(false, nextComp);
        }
        return;
      }

      // 14. Alt + G -> Consolidated Group Workspaces Overview
      if (e.altKey && (e.key === 'g' || e.key === 'G')) {
        e.preventDefault();
        setShowGroupModal(prev => !prev);
        return;
      }

      // 15. F2 -> Change Financial Year
      if (e.key === 'F2') {
        e.preventDefault();
        if (fySelectRef.current) {
          fySelectRef.current.focus();
          try {
            if (typeof fySelectRef.current.showPicker === 'function') {
              fySelectRef.current.showPicker();
            }
          } catch (_) {}
          toast('Financial Year Focused [F2]', { icon: '📅', id: 'hotkey-fy', duration: 1500 });
        }
        return;
      }

      // 15b. Alt + Y -> Cycle Financial Year (All -> FY 25-26 -> FY 24-25 -> ...)
      if (e.altKey && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        const fyList = Array.isArray(financialYears) ? financialYears : [];
        const allFyOptions = ['all', ...fyList.map(fy => String(fy.id))];
        if (allFyOptions.length > 1) {
          const currentIdx = allFyOptions.indexOf(String(selectedFyId));
          const nextIdx = (currentIdx + 1) % allFyOptions.length;
          const nextFyId = allFyOptions[nextIdx];
          handleFyChange({ target: { value: nextFyId } });

          let label = 'All Financial Years';
          if (nextFyId !== 'all') {
            const found = fyList.find(f => String(f.id) === nextFyId);
            if (found?.folderName) {
              const digits = found.folderName.replace(/[^0-9]/g, '');
              const parsed = parseInt(digits.slice(-4), 10);
              if (!isNaN(parsed) && parsed > 2000) {
                label = `FY ${parsed}-${(parsed + 1) % 100}`;
              } else {
                label = found.folderName;
              }
            } else {
              label = `FY ${nextFyId}`;
            }
          }

          toast.success(`Active Year: ${label} [Alt+Y]`, { icon: '📅', id: 'hotkey-fy-cycle', duration: 1800 });
        }
        return;
      }

      // 16. '?' -> Open Hotkeys Cheat-Sheet Modal (when not typing in an input field)
      if (!isInput && e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal(prev => !prev);
        return;
      }

      // 17. Escape -> Close shortcuts modal, drawer, LAN modal, register modal, backup modal, diagnostics modal, or group modal
      if (e.key === 'Escape') {
        if (showGroupModal) setShowGroupModal(false);
        if (showShortcutsModal) setShowShortcutsModal(false);
        if (showSyncDrawer) setShowSyncDrawer(false);
        if (showLanModal) setShowLanModal(false);
        if (showRegisterModal) setShowRegisterModal(false);
        if (showBackupModal) setShowBackupModal(false);
        if (showDiagModal) setShowDiagModal(false);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [navigate, handleTriggerHeaderSync, showShortcutsModal, showSyncDrawer, showLanModal, showRegisterModal, showBackupModal, showDiagModal, showGroupModal, companies, selectedCompany, changeCompany, hideSaleNumbers, toggleHideSaleNumbers, hideAllNumbers, toggleHideAllNumbers, isSaleHidden, isAllHidden, isDemoSession]);

  const _currentCompanyName = selectedCompany?.name || 'BusySync';

  return (
    <div className={`app-container ${mobileMenuOpen ? 'mobile-menu-open' : ''}`}>
      {/* Mobile Overlay */}
      {mobileMenuOpen && (
        <div className="mobile-overlay" onClick={() => setMobileMenuOpen(false)} />
      )}

      {/* 💼 Sidebar 💼 */}
      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="logo-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: '1.15rem', fontWeight: 700, lineHeight: 1.2, color: 'var(--text-primary)' }}>BusySync</h1>
            <span className="logo-subtitle">AI Business Intelligence</span>
          </div>
          <button className="mobile-close-btn" onClick={() => setMobileMenuOpen(false)}>
            <X size={20} />
          </button>
        </div>

        <nav className="nav-menu">
          {filteredNavGroups.map(group => (
            <div key={group.label}>
              {group.collapsible ? (
                <>
                  <button
                    className={`nav-link ${group.items.some(s => {
                      const [basePath] = s.path.split('?');
                      return basePath === location.pathname;
                    }) ? 'active' : ''}`}
                    onClick={() => setOpenGroups(p => ({ ...p, [group.groupId]: !p[group.groupId] }))}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1 }}>
                      {group.icon}
                      <span>{group.label}</span>
                      {group.badge && (
                        <span style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '0.05rem 0.45rem',
                          borderRadius: '999px',
                          background: 'var(--bg-tertiary)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                          marginLeft: 'auto',
                          marginRight: '0.35rem'
                        }}>
                          {group.badge}
                        </span>
                      )}
                    </span>
                    {openGroups[group.groupId] ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                  {openGroups[group.groupId] && (
                    <div className="nav-sub-group">
                      {group.items.map(item => {
                        const [itemBasePath, itemQuery] = item.path.split('?');
                        const isCurrent = itemQuery
                          ? (location.pathname === itemBasePath && (location.search === `?${itemQuery}` || (!location.search && itemQuery === 'tab=POS')))
                          : (location.pathname === item.path);

                        return (
                          <NavLink
                            key={item.path}
                            to={item.path}
                            className={() => `nav-link nav-sub-link ${isCurrent ? 'active' : ''} ${item.isLocked ? 'nav-link-locked' : ''}`}
                          >
                            {item.icon}
                            <span>{item.label}</span>
                            {item.badge && !item.isLocked && (
                              <span style={{
                                marginLeft: 'auto',
                                fontSize: '0.62rem',
                                fontWeight: 800,
                                padding: '0.08rem 0.38rem',
                                borderRadius: '4px',
                                background: 'rgba(16, 185, 129, 0.15)',
                                color: '#10b981',
                                border: '1px solid rgba(16, 185, 129, 0.3)'
                              }}>
                                {item.badge}
                              </span>
                            )}
                            {item.isLocked && (
                              <span style={{
                                marginLeft: 'auto',
                                fontSize: '0.62rem',
                                fontWeight: 700,
                                padding: '0.1rem 0.35rem',
                                borderRadius: '4px',
                                background: 'rgba(245, 158, 11, 0.15)',
                                color: '#fbbf24',
                                border: '1px solid rgba(245, 158, 11, 0.3)'
                              }} title="Locked in your current license tier">
                                🔒 UPGRADE
                              </span>
                            )}
                          </NavLink>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="nav-section-label">{group.label}</div>
                  {group.items.map(item => (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      end={item.path === '/'}
                      className={({ isActive }) => `nav-link ${isActive ? 'active' : ''} ${item.isLocked ? 'nav-link-locked' : ''}`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                      {item.badge && !item.isLocked && (
                        <span style={{
                          marginLeft: 'auto',
                          fontSize: '0.62rem',
                          fontWeight: 800,
                          padding: '0.08rem 0.38rem',
                          borderRadius: '4px',
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: '#10b981',
                          border: '1px solid rgba(16, 185, 129, 0.3)'
                        }}>
                          {item.badge}
                        </span>
                      )}
                      {item.isLocked && (
                        <span style={{
                          marginLeft: 'auto',
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.35rem',
                          borderRadius: '4px',
                          background: 'rgba(245, 158, 11, 0.15)',
                          color: '#fbbf24',
                          border: '1px solid rgba(245, 158, 11, 0.3)'
                        }} title="Locked in your current license tier">
                          🔒 UPGRADE
                        </span>
                      )}
                    </NavLink>
                  ))}
                </>
              )}
            </div>
          ))}
        </nav>

        {/* Sync progress at bottom of sidebar */}
        {syncState.progress !== null && (
          <div className="sync-progress">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '140px' }}>
                {syncState.message || 'Syncing…'}
              </span>
              <span>{syncState.progress > 0 ? `${syncState.progress}%` : ''}</span>
            </div>
            <div className="sync-progress-bar-track">
              <div
                className="sync-progress-bar-fill"
                style={{
                  width: `${Math.max(0, syncState.progress)}%`,
                  background: syncState.progress === -1 ? 'var(--accent-danger)' : 'var(--accent-primary)'
                }}
              />
            </div>
          </div>
        )}

      </aside>

      {/* 📱 Main Content 📱 */}
      <main className="main-content">
        {/* 🔒 Live Demo Presentation Mode Persistent Banner 🔒 */}
        {(isDemoMode || user?.role === 'DEMO' || user?.isDemo) && (
          <div className="demo-top-banner" style={{
            background: 'linear-gradient(90deg, #0c1222 0%, #0f172a 40%, #1e1b4b 100%)',
            borderBottom: '1px solid rgba(99, 102, 241, 0.35)',
            padding: '0.45rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            color: '#f8fafc',
            fontSize: '0.8rem',
            zIndex: 40,
            boxShadow: '0 4px 15px rgba(0,0,0,0.4)',
            flexShrink: 0,
            flexWrap: 'wrap'
          }}>
            {/* Left: Live Demo Badge & User Info */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.2rem 0.65rem',
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(59, 130, 246, 0.25) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.6)',
                borderRadius: '999px',
                color: '#34d399',
                fontSize: '0.68rem',
                fontWeight: 800,
                letterSpacing: '0.04em',
                boxShadow: '0 0 10px rgba(16, 185, 129, 0.25)'
              }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', animation: 'pulseGlow 2s infinite' }} />
                ✨ LIVE DEMO SANDBOX
              </span>
              <span style={{ color: '#cbd5e1', fontSize: '0.78rem' }}>
                Logged in as <strong style={{ color: '#f8fafc' }}>{user?.name || user?.username || 'Guest Lead'}</strong> &bull; <span style={{ color: '#94a3b8' }}>Zero production data exposed &bull; Isolated SQLite sandbox &bull; Full Numbers Visible</span>
              </span>
            </div>

            {/* Middle: Industry Switcher Chips (Hidden when in Liquor Suite or Liquor Company) */}
            {selectedCompany?.industryType !== 'LIQUOR' && industryCode !== 'LIQUOR' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'rgba(0,0,0,0.3)', padding: '0.15rem 0.3rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}>
                <span style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 600, padding: '0 0.25rem' }}>Industry:</span>
                <button
                  type="button"
                  onClick={() => handleSwitchDemoIndustry('AGRI')}
                  style={{
                    background: (industryCode === 'AGRI') ? 'rgba(16, 185, 129, 0.3)' : 'transparent',
                    border: (industryCode === 'AGRI') ? '1px solid #10b981' : '1px solid transparent',
                    color: (industryCode === 'AGRI') ? '#6ee7b7' : '#94a3b8',
                    padding: '0.18rem 0.5rem',
                    borderRadius: '5px',
                    cursor: 'pointer',
                    fontSize: '0.72rem',
                    fontWeight: (industryCode === 'AGRI') ? 700 : 500,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.2rem'
                  }}
                  title="Switch to Agriculture, Seeds & Fertilizers template"
                >
                  🌾 Agri
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchDemoIndustry('LIQUOR')}
                  style={{
                    background: (industryCode === 'LIQUOR') ? 'rgba(236, 72, 153, 0.3)' : 'transparent',
                    border: (industryCode === 'LIQUOR') ? '1px solid #ec4899' : '1px solid transparent',
                    color: (industryCode === 'LIQUOR') ? '#f472b6' : '#94a3b8',
                    padding: '0.18rem 0.5rem',
                    borderRadius: '5px',
                    cursor: 'pointer',
                    fontSize: '0.72rem',
                    fontWeight: (industryCode === 'LIQUOR') ? 700 : 500,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.2rem'
                  }}
                  title="Switch to Wine, Spirits & Liquor Shop template"
                >
                  🍷 Liquor
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchDemoIndustry('GENERAL')}
                  style={{
                    background: (industryCode === 'GENERAL') ? 'rgba(59, 130, 246, 0.3)' : 'transparent',
                    border: (industryCode === 'GENERAL') ? '1px solid #3b82f6' : '1px solid transparent',
                    color: (industryCode === 'GENERAL') ? '#93c5fd' : '#94a3b8',
                    padding: '0.18rem 0.5rem',
                    borderRadius: '5px',
                    cursor: 'pointer',
                    fontSize: '0.72rem',
                    fontWeight: (industryCode === 'GENERAL') ? 700 : 500,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.2rem'
                  }}
                  title="Switch to FMCG, Supermarket & General Retail template"
                >
                  🛒 FMCG / Retail
                </button>
              </div>
            )}

            {/* Right: Actions (Numbers Toggle, Simulate BDS, Passbook, ROI, Simulator, Tour, License, Exit) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  const next = !(hideAllNumbers || hideSaleNumbers);
                  toggleHideAllNumbers();
                  toast.success(next ? 'Privacy Mode: Numbers Masked' : 'Numbers Revealed: Full figures visible', { icon: next ? '🔒' : '👁️' });
                }}
                style={{
                  background: (hideAllNumbers || hideSaleNumbers) ? 'rgba(239, 68, 68, 0.2)' : 'rgba(16, 185, 129, 0.2)',
                  border: (hideAllNumbers || hideSaleNumbers) ? '1px solid rgba(239, 68, 68, 0.5)' : '1px solid rgba(16, 185, 129, 0.5)',
                  color: (hideAllNumbers || hideSaleNumbers) ? '#fca5a5' : '#6ee7b7',
                  padding: '0.22rem 0.55rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem'
                }}
                title="Toggle visible / masked numbers in demo mode"
              >
                {(hideAllNumbers || hideSaleNumbers) ? <EyeOff size={12} /> : <Eye size={12} />}
                {(hideAllNumbers || hideSaleNumbers) ? 'Masked' : 'Numbers Visible'}
              </button>

              <button
                type="button"
                onClick={handleSimulateBdsSync}
                style={{
                  background: 'rgba(16, 185, 129, 0.2)',
                  border: '1px solid rgba(16, 185, 129, 0.5)',
                  color: '#6ee7b7',
                  padding: '0.22rem 0.55rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem'
                }}
                title="Simulate <10ms Live BDS extraction from Busy database"
              >
                <Zap size={12} /> Simulate BDS Sync
              </button>

              <button
                type="button"
                onClick={() => setShowPassbookModal(true)}
                style={{
                  background: 'rgba(2, 132, 199, 0.2)',
                  border: '1px solid rgba(2, 132, 199, 0.5)',
                  color: '#7dd3fc',
                  padding: '0.22rem 0.55rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem'
                }}
                title="Scan QR to open 24/7 Mobile Passbook outside Wi-Fi (passbook.busysync.in)"
              >
                <Smartphone size={12} /> Passbook QR
              </button>

              <button
                type="button"
                onClick={() => setShowRoiModal(true)}
                style={{
                  background: 'rgba(245, 158, 11, 0.2)',
                  border: '1px solid rgba(245, 158, 11, 0.5)',
                  color: '#fde68a',
                  padding: '0.22rem 0.55rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem'
                }}
                title="Calculate Time & Outstanding Recovery Savings"
              >
                <TrendingUp size={12} /> ROI Calc
              </button>
              <button
                type="button"
                onClick={() => setShowDemoTour(true)}
                style={{
                  background: 'rgba(99, 102, 241, 0.25)',
                  border: '1px solid rgba(99, 102, 241, 0.5)',
                  color: '#c7d2fe',
                  padding: '0.25rem 0.65rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem'
                }}
                title="Take 4-Step Interactive Tour"
              >
                <Sparkles size={12} /> Product Tour
              </button>

              <button
                type="button"
                onClick={() => setShowWaSimulator(true)}
                style={{
                  background: 'rgba(37, 211, 102, 0.2)',
                  border: '1px solid rgba(37, 211, 102, 0.5)',
                  color: '#86efac',
                  padding: '0.25rem 0.65rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem'
                }}
                title="Open WhatsApp Communication Simulator"
              >
                <Smartphone size={12} /> WhatsApp Simulator
              </button>

              <button
                type="button"
                onClick={() => setShowExitModal(true)}
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  border: 'none',
                  color: '#ffffff',
                  padding: '0.25rem 0.75rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  boxShadow: '0 2px 8px rgba(16, 185, 129, 0.35)'
                }}
                title="View All Packages & Claim 3 Months Free Trial"
              >
                <Gift size={12} /> 3-Mo Free Trial Packages ➔
              </button>

              <button
                type="button"
                onClick={() => setShowExitModal(true)}
                style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: '#fca5a5',
                  padding: '0.22rem 0.55rem',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  fontWeight: 600
                }}
                title="Log out and return to sign in"
              >
                Exit
              </button>
            </div>
          </div>
        )}

        <header className="top-header">
          {/* Mobile Menu Button */}
          <button 
            className="mobile-menu-btn" 
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu size={20} />
          </button>

          {/* ⚡ Live BDS Sync Instant Toast in Top Bar ⚡ */}
          {liveSyncToast && (
            <div
              className="bds-sync-toast-pill"
              onClick={() => setShowSyncDrawer(true)}
              title="Click to view Live BDS Sync Stream (Alt+L)"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.16) 0%, rgba(59, 130, 246, 0.12) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                borderRadius: '9999px',
                padding: '0.22rem 0.65rem 0.22rem 0.5rem',
                boxShadow: '0 0 14px rgba(16, 185, 129, 0.35)',
                fontSize: '0.74rem',
                color: 'var(--text-primary)',
                fontWeight: 500,
                cursor: 'pointer',
                flexShrink: 0,
                animation: 'pulseGlow 2.5s infinite',
                maxWidth: '380px',
                transition: 'all 0.2s ease'
              }}
            >
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#ffffff',
                fontSize: '0.7rem',
                flexShrink: 0,
                boxShadow: '0 0 6px rgba(16, 185, 129, 0.6)'
              }}>
                ⚡
              </span>
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {liveSyncToast.voucherNo ? (
                  <>
                    <strong style={{ color: 'var(--accent-success, #10b981)' }}>
                      Invoice #{liveSyncToast.voucherNo}
                    </strong>
                    {' '}synced from Busy <span style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem' }}>({liveToastTimeAgo})</span>
                    {liveSyncToast.amount !== null && (
                      <strong style={{ marginLeft: '0.25rem' }}>
                        — ₹{Number(liveSyncToast.amount).toLocaleString('en-IN')}
                      </strong>
                    )}
                  </>
                ) : (
                  <>
                    <strong style={{ color: 'var(--accent-success, #10b981)' }}>
                      Busy ERP synced
                    </strong>
                    {' '}<span style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem' }}>({liveToastTimeAgo})</span>
                  </>
                )}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setLiveSyncToast(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  padding: '0.1rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  marginLeft: '0.2rem',
                  borderRadius: '50%'
                }}
                title="Dismiss"
              >
                <X size={11} />
              </button>
            </div>
          )}

          {/* Global search in centre */}
          <div className="global-search-container" style={{ flex: 1, display: 'flex', justifyContent: 'center', maxWidth: '780px', margin: '0 1rem', minWidth: '240px' }}>
            <GlobalSearch companyId={selectedCompany?.id} financialYearId={selectedFyId} />
          </div>

          {/* Right actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
            {/* Internet & WhatsApp Status Indicators */}
            <StatusIndicators />

            {/* System Matching Compact FY Selector Toggle */}
            <div 
              title="Financial Year Selector (F2 • Alt+Y to fast cycle)"
              style={{
              display: 'inline-flex',
              alignItems: 'center',
              position: 'relative',
              background: 'var(--glass-bg-subtle)',
              border: 'var(--border-subtle)',
              borderRadius: '9999px',
              padding: '0 0.6rem',
              boxShadow: 'var(--shadow-sm)',
              transition: 'all var(--transition-fast)',
              cursor: 'pointer',
              height: '34px'
            }}>
              <Calendar size={13} style={{ color: 'var(--accent-primary)', marginLeft: '0.1rem', flexShrink: 0 }} />
              <select
                ref={fySelectRef}
                value={selectedFyId}
                onChange={handleFyChange}
                style={{
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  MozAppearance: 'none',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-primary)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  outline: 'none',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  paddingRight: '1.4rem',
                  paddingLeft: '0.35rem',
                  height: '100%',
                  margin: 0,
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                <option value="all" style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                  All Financial Years
                </option>
                {Array.isArray(financialYears) && financialYears.map(fy => {
                  let sYr = null;
                  if (fy.folderName) {
                    const digits = fy.folderName.replace(/[^0-9]/g, '');
                    const parsed = parseInt(digits.slice(-4), 10);
                    if (!isNaN(parsed) && parsed > 2000) sYr = parsed;
                  }
                  if (!sYr && fy.startDate) {
                    const dYr = new Date(fy.startDate).getFullYear();
                    if (dYr > 2000) sYr = dYr;
                  }
                  if (!sYr) sYr = 2025;
                  const eYr = (sYr + 1) % 100;
                  const fyName = `FY ${sYr}-${eYr}`;
                  return (
                    <option key={fy.id} value={fy.id} style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
                      {fyName}
                    </option>
                  );
                })}
              </select>
              <ChevronDown size={12} style={{ color: 'var(--text-secondary)', position: 'absolute', right: '0.6rem', pointerEvents: 'none' }} />
            </div>

            {/* Sync button - Icon Only (No Text) */}
            <button
              className="btn btn-primary btn-sm"
              onClick={() => handleTriggerHeaderSync(false)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (window.confirm('Force unlock and restart synchronization?')) {
                  handleForceResetSync();
                }
              }}
              disabled={isSyncing}
              title={isSyncing ? `Syncing ${softwareMeta.syncTitle} Data…` : `Sync ${softwareMeta.syncTitle} Data Now (Alt+R) • Right-click to Force Unlock`}
              style={{
                width: '34px',
                height: '34px',
                padding: 0,
                borderRadius: '50%',
                background: softwareMeta.syncGradient,
                boxShadow: isSyncing ? softwareMeta.syncHoverShadow : softwareMeta.syncShadow,
                border: `1.5px solid ${softwareMeta.border}`,
                cursor: isSyncing ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                color: '#ffffff'
              }}
            >
              <RefreshCw size={14} className={isSyncing ? 'spinning' : ''} />
            </button>

            {/* Company Selector - Icon Only (Moved to left side before profile) */}
            {(() => {
              const rawInd = selectedCompany?.industryType || (
                /LIQUOR|LIQUAR|WINE|BEER|BAR|SPIRITS/i.test(`${selectedCompany?.name || ''} ${selectedCompany?.companyCode || ''}`) ||
                selectedCompany?.companyCode === 'COMP0002' || selectedCompany?.companyCode === 'COMP0003'
                  ? 'LIQUOR'
                  : (/KRUSHI|AGRI|KENDRA|SEED/i.test(`${selectedCompany?.name || ''} ${selectedCompany?.companyCode || ''}`) ? 'AGRI' : (industryCode || 'GENERAL'))
              );
              const indProf = allProfiles[rawInd] || currentIndustryProfile || allProfiles.GENERAL || allProfiles.AGRI;
              const themeDotColor = indProf.themeColor;
              const themeBorderColor = indProf.borderColor;
              const themeBg = indProf.bgTint;
              const activeCompanies = (companies || []).filter(c => (c.totalVouchers || 0) > 0 || (c.financialYears && c.financialYears.some(fy => (fy.voucherCount || 0) > 0)) || c.companyCode?.startsWith('PFA_') || (c.financialYears && c.financialYears.length > 0));

              const getDisplayName = (comp) => {
                if (!comp) return 'Shubham Krushi Kendra';
                if (comp.companyCode === 'COMP0001' && (comp.name === 'Company COMP0001' || !comp.name)) return 'Shubham Krushi Kendra';
                if (comp.companyCode === 'COMP0002' && (comp.name === 'Company COMP0002' || !comp.name)) return 'G AND COUNTRY LIQUAR';
                return comp.name || 'Company';
              };

              const currentDisplayName = getDisplayName(selectedCompany);

              return (
                <div 
                  ref={companyMenuRef}
                  onMouseEnter={handleCompanyMenuEnter}
                  onMouseLeave={handleCompanyMenuLeave}
                  style={{ position: 'relative' }}
                >
                  <button
                    type="button"
                    onClick={() => setCompanyMenuOpen(prev => !prev)}
                    title={`Active Company: ${currentDisplayName} [${softwareMeta.shortLabel}] • Click to switch (F3) • Right-click to manage (Alt+D)`}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      if (!isDemoSession) setShowDataPathModal(true);
                    }}
                    style={{
                      width: '34px',
                      height: '34px',
                      padding: 0,
                      borderRadius: '50%',
                      background: themeBg,
                      border: `1.5px solid ${themeBorderColor}`,
                      boxShadow: `0 0 10px ${themeDotColor}22`,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      transition: 'all 0.2s ease',
                      position: 'relative'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-1px)';
                      e.currentTarget.style.boxShadow = `0 0 14px ${themeDotColor}44`;
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'none';
                      e.currentTarget.style.boxShadow = `0 0 10px ${themeDotColor}22`;
                    }}
                  >
                    <Building2 size={15} style={{ color: themeDotColor, flexShrink: 0 }} />
                    <span style={{
                      position: 'absolute',
                      top: '2px',
                      right: '2px',
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: themeDotColor,
                      boxShadow: `0 0 6px ${themeDotColor}`,
                      border: '1.5px solid var(--bg-secondary)'
                    }} />
                  </button>

                  {/* Company Dropdown Menu */}
                  {companyMenuOpen && (
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 0.5rem)',
                      right: 0,
                      width: '280px',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-lg, 12px)',
                      padding: '0.75rem',
                      boxShadow: 'var(--shadow-lg, 0 10px 25px -5px rgba(0,0,0,0.18))',
                      zIndex: 999
                    }}>
                      {/* Header */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-subtle)', marginBottom: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Building2 size={14} style={{ color: themeDotColor }} />
                          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Company Workspace
                          </span>
                        </div>
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, background: 'var(--glass-bg-hover)', color: 'var(--text-tertiary)', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>
                          {activeCompanies.length} Active
                        </span>
                      </div>

                      {/* Companies List */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '220px', overflowY: 'auto' }}>
                        {activeCompanies.map((comp) => {
                          const isSelected = comp.id === selectedCompany?.id;
                          const compMeta = getSoftwareMeta(comp);
                          const compDisplayName = getDisplayName(comp);

                          return (
                            <div
                              key={comp.id}
                              onClick={() => {
                                if (!isSelected) {
                                  changeCompany(comp);
                                  toast.success(`Switched to "${compDisplayName}" [${compMeta.shortLabel}]`);
                                  handleTriggerHeaderSync(false, comp);
                                }
                                setCompanyMenuOpen(false);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '0.45rem 0.55rem',
                                borderRadius: '8px',
                                background: isSelected ? 'var(--glass-bg-hover)' : 'transparent',
                                border: isSelected ? `1px solid ${themeBorderColor}` : '1px solid transparent',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={(e) => {
                                if (!isSelected) {
                                  e.currentTarget.style.background = 'var(--glass-bg-hover)';
                                }
                              }}
                              onMouseLeave={(e) => {
                                if (!isSelected) {
                                  e.currentTarget.style.background = 'transparent';
                                }
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', overflow: 'hidden' }}>
                                <SoftwareBadge company={comp} compact />
                                <div style={{ overflow: 'hidden' }}>
                                  <div style={{
                                    fontSize: '0.78rem',
                                    fontWeight: isSelected ? 700 : 500,
                                    color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis'
                                  }}>
                                    {compDisplayName}
                                  </div>
                                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                                    {comp.companyCode} {comp.totalVouchers ? `• ${comp.totalVouchers.toLocaleString()} vouchers` : ''}
                                  </div>
                                </div>
                              </div>
                              {isSelected && (
                                <Check size={14} color="#10b981" style={{ flexShrink: 0, marginLeft: '0.4rem' }} />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Footer Actions */}
                      {!isDemoSession && (
                      <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: '0.5rem', paddingTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        <button
                          type="button"
                          onClick={() => {
                            setCompanyMenuOpen(false);
                            setShowDataPathModal(true);
                          }}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            padding: '0.4rem 0.55rem',
                            borderRadius: '6px',
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-secondary)',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.15s ease'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'var(--glass-bg-hover)';
                            e.currentTarget.style.color = '#10b981';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'transparent';
                            e.currentTarget.style.color = 'var(--text-secondary)';
                          }}
                        >
                          <FolderOpen size={13} style={{ color: '#10b981' }} />
                          <span>Manage &amp; Auto-Detect Companies (Alt+D)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setCompanyMenuOpen(false);
                            setShowGroupModal(true);
                          }}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            padding: '0.4rem 0.55rem',
                            borderRadius: '6px',
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-secondary)',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all 0.15s ease'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'var(--glass-bg-hover)';
                            e.currentTarget.style.color = themeDotColor;
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'transparent';
                            e.currentTarget.style.color = 'var(--text-secondary)';
                          }}
                        >
                          <Layers size={13} style={{ color: themeDotColor }} />
                          <span>Consolidated Group Overview (Alt+G)</span>
                        </button>
                      </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Profile Avatar Only Button & Dropdown (Auto-hide on idle / mouse leave) */}
            <div 
              ref={userMenuRef}
              onMouseEnter={handleUserMenuEnter}
              onMouseLeave={handleUserMenuLeave}
              style={{ position: 'relative' }}
            >
              <button
                onClick={() => setUserMenuOpen(prev => !prev)}
                title={user?.name || 'System Admin'}
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  background: 'transparent', 
                  padding: 0, 
                  border: 'none',
                  cursor: 'pointer',
                  borderRadius: '50%',
                  transition: 'all var(--transition-fast)'
                }}
              >
                <div style={{ 
                  width: '34px', 
                  height: '34px', 
                  borderRadius: '50%', 
                  background: 'linear-gradient(135deg, var(--accent-primary) 0%, #1d4ed8 100%)', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  fontSize: '0.85rem', 
                  fontWeight: 'bold', 
                  color: '#ffffff',
                  boxShadow: '0 2px 8px rgba(59, 130, 246, 0.4)',
                  border: '1.5px solid var(--glass-border-strong)'
                }}>
                  {(user?.name || 'A')[0].toUpperCase()}
                </div>
              </button>

              {/* User Dropdown Menu */}
              {userMenuOpen && (
                <>
                  <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 0.5rem)',
                    right: 0,
                    width: '260px',
                    background: 'var(--bg-secondary)',
                    border: 'var(--border-strong)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '0.85rem',
                    boxShadow: 'var(--shadow-lg)',
                    zIndex: 999
                  }}>
                    {/* User Profile Info Header */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', paddingBottom: '0.75rem', borderBottom: 'var(--border-subtle)', marginBottom: '0.65rem' }}>
                      <div style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, var(--accent-primary) 0%, #1d4ed8 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.95rem',
                        fontWeight: 'bold',
                        color: '#ffffff',
                        boxShadow: '0 2px 8px rgba(59, 130, 246, 0.4)',
                        flexShrink: 0
                      }}>
                        {(user?.name || 'A')[0].toUpperCase()}
                      </div>
                      <div style={{ overflow: 'hidden', flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                            {user?.name || 'Administrator'}
                          </span>
                          <span style={{ fontSize: '0.6rem', fontWeight: 700, padding: '0.1rem 0.35rem', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent-primary)' }}>
                            {user?.role || 'ADMIN'}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                          @{user?.username || 'admin'} • {selectedCompany?.name || 'Busy ERP'}
                        </div>
                      </div>
                    </div>

                    {/* License Tier Badge */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.35rem 0.6rem',
                      background: 'rgba(16, 185, 129, 0.08)',
                      border: '1px solid rgba(16, 185, 129, 0.2)',
                      borderRadius: 'var(--radius-md)',
                      marginBottom: '0.65rem',
                      fontSize: '0.72rem'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#10b981', fontWeight: 600 }}>
                        <ShieldCheck size={13} />
                        <span>{license?.licenseType || 'ENTERPRISE'} EDITION</span>
                      </div>
                      <span style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem' }}>
                        {license?.daysRemaining ?? '800+'}d left
                      </span>
                    </div>

                    {/* Menu Actions List */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginBottom: '0.65rem' }}>
                      {/* My Profile & Security (Opens Modal) */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowProfileModal(true);
                        }}
                        style={{
                          width: '100%',
                          background: 'var(--glass-bg-subtle)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <User size={14} style={{ color: 'var(--accent-primary)' }} />
                        <span>My Profile &amp; Security</span>
                      </button>

                      {/* Shop Profile & Licences (Navigates to /settings) */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          navigate('/settings');
                        }}
                        style={{
                          width: '100%',
                          background: 'var(--glass-bg-subtle)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <Building2 size={14} style={{ color: '#8b5cf6' }} />
                        <span>Shop Profile &amp; Licences</span>
                      </button>

                      {/* Quick Setup Wizard */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowSetupWizard(true);
                        }}
                        style={{
                          width: '100%',
                          background: 'var(--glass-bg-subtle)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <Sparkles size={14} style={{ color: '#10b981' }} />
                        <span>Quick Setup Wizard</span>
                      </button>

                      {/* Keyboard Shortcuts */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowShortcutsModal(true);
                        }}
                        style={{
                          width: '100%',
                          background: 'var(--glass-bg-subtle)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <Keyboard size={14} style={{ color: '#06b6d4' }} />
                          <span>Keyboard Shortcuts</span>
                        </div>
                        <kbd style={{
                          fontSize: '0.68rem',
                          padding: '0.1rem 0.35rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-strong)',
                          borderRadius: '3px',
                          fontFamily: 'monospace'
                        }}>?</kbd>
                      </button>

                      {/* POS Cashier Sound Chime Toggle */}
                      <button
                        onClick={() => {
                          const next = !soundEnabled;
                          setSoundEnabled(next);
                          setAudioEnabled(next);
                          toast(next ? 'POS Chime Enabled' : 'POS Chime Muted', { icon: next ? '🔔' : '🔕', duration: 1500 });
                        }}
                        style={{
                          width: '100%',
                          background: soundEnabled ? 'rgba(16, 185, 129, 0.08)' : 'var(--glass-bg-subtle)',
                          border: soundEnabled ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          {soundEnabled ? <Volume2 size={14} style={{ color: '#10b981' }} /> : <VolumeX size={14} style={{ color: 'var(--text-tertiary)' }} />}
                          <span>POS Cashier Chime</span>
                        </div>
                        <span style={{
                          fontSize: '0.65rem',
                          padding: '0.1rem 0.45rem',
                          borderRadius: '999px',
                          background: soundEnabled ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-secondary)',
                          color: soundEnabled ? '#10b981' : 'var(--text-tertiary)',
                          border: soundEnabled ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--border-subtle)',
                          fontWeight: 700
                        }}>
                          {soundEnabled ? 'ON' : 'MUTED'}
                        </span>
                      </button>

                      {/* Live Sync Stream Log */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowSyncDrawer(true);
                        }}
                        style={{
                          width: '100%',
                          background: 'var(--glass-bg-subtle)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <Zap size={14} style={{ color: '#10b981' }} />
                          <span>Live Sync Stream Log</span>
                        </div>
                        <kbd style={{
                          fontSize: '0.68rem',
                          padding: '0.1rem 0.35rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-strong)',
                          borderRadius: '3px',
                          fontFamily: 'monospace'
                        }}>Alt+L</kbd>
                      </button>

                      {/* Connect Phone / Tablet (Shop Wi-Fi QR) */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowLanModal(true);
                        }}
                        style={{
                          width: '100%',
                          background: 'var(--glass-bg-subtle)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <Smartphone size={14} style={{ color: '#3b82f6' }} />
                          <span>Mobile / Tablet Access</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span style={{
                            fontSize: '0.62rem',
                            fontWeight: 700,
                            padding: '0.1rem 0.35rem',
                            borderRadius: '4px',
                            background: 'rgba(59, 130, 246, 0.15)',
                            color: '#3b82f6',
                            border: '1px solid rgba(59, 130, 246, 0.3)'
                          }}>
                            WI-FI
                          </span>
                          <kbd style={{
                            fontSize: '0.68rem',
                            padding: '0.1rem 0.35rem',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-strong)',
                            borderRadius: '3px',
                            fontFamily: 'monospace'
                          }}>Alt+M</kbd>
                        </div>
                      </button>

                      {/* Daily Counter Register & Closing */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowRegisterModal(true);
                        }}
                        style={{
                          width: '100%',
                          background: 'var(--glass-bg-subtle)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <Banknote size={14} style={{ color: '#10b981' }} />
                          <span>Daily Counter Register</span>
                        </div>
                        <kbd style={{
                          fontSize: '0.68rem',
                          padding: '0.1rem 0.35rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-strong)',
                          borderRadius: '3px',
                          fontFamily: 'monospace'
                        }}>Alt+C</kbd>
                      </button>

                      {!isDemoSession && (
                        <>
                      {/* Auto-Backup & Disaster Recovery Center */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowBackupModal(true);
                        }}
                        style={{
                          width: '100%',
                          background: 'rgba(16, 185, 129, 0.08)',
                          border: '1px solid rgba(16, 185, 129, 0.25)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <ShieldCheck size={14} style={{ color: '#10b981' }} />
                          <span>Auto-Backup &amp; Vault</span>
                        </div>
                        <kbd style={{
                          fontSize: '0.68rem',
                          padding: '0.1rem 0.35rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-strong)',
                          borderRadius: '3px',
                          fontFamily: 'monospace'
                        }}>Alt+B</kbd>
                      </button>

                      {/* Remote Online Diagnostics & Sentinel */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowDiagModal(true);
                        }}
                        style={{
                          width: '100%',
                          background: 'rgba(59, 130, 246, 0.08)',
                          border: '1px solid rgba(59, 130, 246, 0.25)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <Activity size={14} style={{ color: '#3b82f6' }} />
                          <span>Remote Online Diagnostics</span>
                        </div>
                        <kbd style={{
                          fontSize: '0.68rem',
                          padding: '0.1rem 0.35rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-strong)',
                          borderRadius: '3px',
                          fontFamily: 'monospace'
                        }}>Alt+O</kbd>
                      </button>

                      {/* Software Data Directory & Company Manager */}
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setShowDataPathModal(true);
                        }}
                        style={{
                          width: '100%',
                          background: 'rgba(245, 158, 11, 0.08)',
                          border: '1px solid rgba(245, 158, 11, 0.25)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                        title="Configure ERP Software Data Path & Multi-Company Folders (Alt+D)"
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <FolderOpen size={14} style={{ color: '#f59e0b' }} />
                          <span>Data Directory &amp; Companies</span>
                        </div>
                        <kbd style={{
                          fontSize: '0.68rem',
                          padding: '0.1rem 0.35rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-strong)',
                          borderRadius: '3px',
                          fontFamily: 'monospace'
                        }}>Alt+D</kbd>
                      </button>

                        </>
                      )}

                      {/* Theme Toggle Button */}
                      <button
                        onClick={toggleTheme}
                        style={{
                          width: '100%',
                          background: 'var(--glass-bg-subtle)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          {theme === 'dark' ? <Moon size={14} color="#8b5cf6" /> : <Sun size={14} color="#f59e0b" />}
                          <span>Appearance</span>
                        </div>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'capitalize' }}>
                          {theme} Mode
                        </span>
                      </button>

                      {/* Unified Privacy Mode: Hide All Numbers (Total Privacy) */}
                      <button
                        onClick={() => {
                          const next = !(hideAllNumbers || hideSaleNumbers);
                          toggleHideAllNumbers();
                          toast(
                            next ? 'Total Privacy ON (All numbers masked)' : 'Total Privacy OFF (All numbers visible)',
                            { icon: next ? '🔒' : '👁️', duration: 1800 }
                          );
                        }}
                        style={{
                          width: '100%',
                          background: (hideAllNumbers || hideSaleNumbers) ? 'rgba(16, 185, 129, 0.1)' : 'var(--glass-bg-subtle)',
                          border: (hideAllNumbers || hideSaleNumbers) ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.5rem 0.65rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <EyeOff size={15} color={(hideAllNumbers || hideSaleNumbers) ? '#10b981' : 'var(--text-secondary)'} />
                          <div style={{ textAlign: 'left' }}>
                            <div style={{ lineHeight: 1.2, fontWeight: 700 }}>Hide Sale &amp; All Numbers</div>
                            <div style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>Sales, purchases, balances &amp; all figures</div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span style={{
                            fontSize: '0.62rem',
                            padding: '0.1rem 0.4rem',
                            borderRadius: '999px',
                            background: (hideAllNumbers || hideSaleNumbers) ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-secondary)',
                            color: (hideAllNumbers || hideSaleNumbers) ? '#10b981' : 'var(--text-tertiary)',
                            border: (hideAllNumbers || hideSaleNumbers) ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--border-subtle)',
                            fontWeight: 700
                          }}>
                            {(hideAllNumbers || hideSaleNumbers) ? 'HIDDEN' : 'VISIBLE'}
                          </span>
                          <kbd style={{
                            fontSize: '0.68rem',
                            padding: '0.1rem 0.35rem',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-strong)',
                            borderRadius: '3px',
                            fontFamily: 'monospace'
                          }}>Alt+H</kbd>
                        </div>
                      </button>
                    </div>

                    {/* PWA Install Button */}
                    {showInstallBtn && (
                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          handleInstallPwa();
                        }}
                        style={{
                          width: '100%',
                          background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                          border: 'none',
                          color: '#ffffff',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.5rem 0.75rem',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.45rem',
                          transition: 'var(--transition-fast)',
                          marginBottom: '0.5rem'
                        }}
                      >
                        <Smartphone size={14} />
                        <span>Install Desktop App</span>
                      </button>
                    )}

                    {/* Logout Button */}
                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        logout();
                      }}
                      style={{
                        width: '100%',
                        background: 'rgba(239, 68, 68, 0.1)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        color: '#f87171',
                        borderRadius: 'var(--radius-md)',
                        padding: '0.5rem 0.75rem',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.45rem',
                        transition: 'var(--transition-fast)'
                      }}
                    >
                      <LogOut size={14} />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Outlet key={`${location.pathname}_${selectedCompany?.id}_${selectedFyId}_${syncKey}`} />
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {!isDemoSession && <DataPathModal isOpen={showDataPathModal} onClose={() => setShowDataPathModal(false)} />}
      <UserProfileModal isOpen={showProfileModal} onClose={() => setShowProfileModal(false)} />
      <FirstTimeSetupWizard isOpen={showSetupWizard} onClose={() => setShowSetupWizard(false)} />
      <KeyboardShortcutsModal isOpen={showShortcutsModal} onClose={() => setShowShortcutsModal(false)} />
      <LiveSyncDrawer
        isOpen={showSyncDrawer}
        onClose={() => setShowSyncDrawer(false)}
        syncHistory={syncHistory}
        onTriggerSync={handleTriggerHeaderSync}
        isSyncing={isSyncing}
        soundEnabled={soundEnabled}
        setSoundEnabled={setSoundEnabled}
        selectedCompany={selectedCompany}
      />
      <MobileLanAccessModal isOpen={showLanModal} onClose={() => setShowLanModal(false)} />
      <CashierRegisterModal isOpen={showRegisterModal} onClose={() => setShowRegisterModal(false)} selectedCompany={selectedCompany} />
      {!isDemoSession && <AutoBackupModal isOpen={showBackupModal} onClose={() => setShowBackupModal(false)} />}
      {!isDemoSession && <RemoteDiagnosticsModal isOpen={showDiagModal} onClose={() => setShowDiagModal(false)} initialTab={diagInitialTab} />}

      {/* ─── CONSOLIDATED ENTERPRISE GROUP WORKSPACES OVERVIEW MODAL ─── */}
      {showGroupModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10000,
          padding: '1rem',
          animation: 'fadeIn 0.15s ease-out'
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-medium)',
            borderRadius: 'var(--radius-xl)',
            width: '100%',
            maxWidth: '680px',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: 'var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--glass-bg-subtle)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #10b981 0%, #3b82f6 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)'
                }}>
                  <Layers size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Enterprise Group Workspaces
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Multi-Company Data Hub & Consolidated Vouchers Overview
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGroupModal(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  padding: '0.25rem',
                  borderRadius: 'var(--radius-sm)'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.2rem', maxHeight: '70vh', overflowY: 'auto' }}>
              {/* Group Combined Metric Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                <div style={{ background: 'var(--glass-bg-hover)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '0.85rem 1rem' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Active Companies</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--accent-primary)', marginTop: '0.2rem' }}>
                    {companies.filter(c => (c.totalVouchers || 0) > 0 || (c.financialYears && c.financialYears.length > 0)).length}
                  </div>
                </div>
                <div style={{ background: 'var(--glass-bg-hover)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '0.85rem 1rem' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Combined Vouchers</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--accent-success, #10b981)', marginTop: '0.2rem' }}>
                    {companies.reduce((sum, c) => sum + (c.totalVouchers || 0), 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div style={{ background: 'var(--glass-bg-hover)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '0.85rem 1rem' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Active FY Databases</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#3b82f6', marginTop: '0.2rem' }}>
                    {companies.reduce((sum, c) => sum + (c.financialYears?.length || 0), 0)}
                  </div>
                </div>
              </div>

              {/* Company List Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {companies.map((comp) => {
                  const isCurrent = selectedCompany?.id === comp.id || selectedCompany?.companyCode === comp.companyCode;
                  const compIndCode = comp.industryType || (
                    /LIQUOR|LIQUAR|WINE|BEER|BAR|SPIRITS/i.test(`${comp?.name || ''} ${comp?.companyCode || ''}`) ||
                    comp?.companyCode === 'COMP0002' || comp?.companyCode === 'COMP0003'
                      ? 'LIQUOR'
                      : (/KRUSHI|AGRI|KENDRA|SEED/i.test(`${comp?.name || ''} ${comp?.companyCode || ''}`) ? 'AGRI' : 'GENERAL')
                  );
                  const compInd = allProfiles[compIndCode] || allProfiles.GENERAL || allProfiles.AGRI;
                  const themeColor = compInd.themeColor;

                  return (
                    <div
                      key={comp.id}
                      style={{
                        padding: '1rem',
                        borderRadius: 'var(--radius-lg)',
                        background: isCurrent ? 'var(--glass-bg-active)' : 'var(--glass-bg-subtle)',
                        border: isCurrent ? `1.5px solid ${themeColor}` : 'var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.75rem',
                        transition: 'var(--transition-fast)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                          <div style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: '10px',
                            background: `linear-gradient(135deg, ${themeColor}22 0%, ${themeColor}44 100%)`,
                            border: `1px solid ${themeColor}55`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: themeColor,
                            fontWeight: 800,
                            fontSize: '1.1rem',
                            flexShrink: 0
                          }}>
                            {compInd.icon}
                          </div>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                                {comp.name || comp.companyCode}
                              </span>
                              <span style={{
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                background: 'var(--glass-bg-active)',
                                color: themeColor,
                                padding: '0.1rem 0.4rem',
                                borderRadius: '4px',
                                border: `1px solid ${themeColor}44`
                              }}>
                                {comp.companyCode}
                              </span>
                              <SoftwareBadge company={comp} compact />
                              <span style={{
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                background: `${themeColor}22`,
                                color: themeColor,
                                padding: '0.1rem 0.45rem',
                                borderRadius: '9999px',
                                border: `1px solid ${themeColor}44`,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.2rem'
                              }}>
                                {compInd.icon} {compInd.shortLabel}
                              </span>
                              {isCurrent && (
                                <span style={{
                                  fontSize: '0.65rem',
                                  fontWeight: 700,
                                  background: '#10b98122',
                                  color: '#10b981',
                                  padding: '0.1rem 0.45rem',
                                  borderRadius: '9999px',
                                  border: '1px solid #10b98144'
                                }}>
                                  Active Now
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                              {comp.address || 'Local BDS Database'} • {(comp.totalVouchers || 0).toLocaleString('en-IN')} Vouchers
                              {comp.financialYears && comp.financialYears.length > 0 && ` • (${comp.financialYears.map(fy => fy.folderName).join(', ')})`}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          {!isCurrent ? (
                            <button
                              type="button"
                              onClick={() => {
                                changeCompany(comp);
                                setShowGroupModal(false);
                                toast.success(`Switched to "${comp.name || comp.companyCode}"`);
                                handleTriggerHeaderSync(false, comp);
                              }}
                              className="btn btn-primary"
                              style={{
                                fontSize: '0.75rem',
                                padding: '0.45rem 0.9rem',
                                borderRadius: 'var(--radius-md)',
                                background: themeColor,
                                border: 'none',
                                color: '#fff',
                                cursor: 'pointer',
                                fontWeight: 600
                              }}
                            >
                              Switch Here
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                              Current Workspace
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Industry Switcher Dropdown for this company */}
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.5rem 0.75rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--glass-bg-hover)',
                        border: 'var(--border-subtle)',
                        fontSize: '0.75rem',
                        gap: '0.75rem',
                        flexWrap: 'wrap'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-secondary)' }}>
                          <span style={{ fontWeight: 700 }}>Industry Profile:</span>
                          <span style={{ color: 'var(--text-tertiary)' }}>{compInd.tagline}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <select
                            value={compIndCode}
                            onChange={async (e) => {
                              const newCode = e.target.value;
                              if (changeActiveIndustry) {
                                await changeActiveIndustry(newCode, comp.id);
                              } else {
                                await setCompanyIndustry(comp.id, newCode);
                              }
                            }}
                            style={{
                              background: 'var(--bg-secondary)',
                              color: themeColor,
                              border: `1px solid ${themeColor}66`,
                              borderRadius: '6px',
                              padding: '0.25rem 0.6rem',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              outline: 'none'
                            }}
                            title="Reassign Industry Profile for this Company"
                          >
                            <option value="AGRI">🌾 AGRI (Crop Scheduler, Sathi Seed Integration)</option>
                            <option value="LIQUOR">LIQUOR (State Excise FL-2/CL-3, Bottle Sizes)</option>
                            <option value="JEWELLERY">✨ JEWELLERY (Gross/Net Wt, HUID, Bhav, Girvi)</option>
                            <option value="HARDWARE">🔩 HARDWARE (Multi-Unit, Contractor Cut, Site Ledger)</option>
                            <option value="PHARMA">💊 PHARMA (Form 20/21, Batch Expiry, Schedule H1)</option>
                            <option value="GENERAL">🏢 GENERAL (Universal Standard Retail & Wholesale)</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Multi-Industry Operational Blueprint & Signature Capabilities Showcase */}
              <div style={{
                marginTop: '0.5rem',
                borderTop: 'var(--border-subtle)',
                paddingTop: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                      🏭 Multi-Industry Operational Blueprints & Capabilities
                    </h4>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                      Each profile provides deeply specialized compliance schemas, units, and automation.
                    </span>
                  </div>
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: '0.75rem'
                }}>
                  {Object.values(allProfiles).map((prof) => {
                    const isCompActiveProfile = currentIndustryProfile.code === prof.code;
                    return (
                      <div
                        key={prof.code}
                        style={{
                          borderRadius: 'var(--radius-lg)',
                          padding: '0.85rem',
                          background: prof.bgTint,
                          border: isCompActiveProfile ? `2px solid ${prof.themeColor}` : `1px solid ${prof.borderColor}`,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.5rem',
                          position: 'relative'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{ fontSize: '1.2rem' }}>{prof.icon}</span>
                            <div>
                              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: prof.themeColor }}>
                                {prof.label}
                              </div>
                              <span style={{ fontSize: '0.62rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                                CODE: {prof.code}
                              </span>
                            </div>
                          </div>
                          {isCompActiveProfile && (
                            <span style={{
                              fontSize: '0.6rem',
                              fontWeight: 800,
                              background: prof.themeColor,
                              color: '#fff',
                              padding: '0.1rem 0.4rem',
                              borderRadius: '999px'
                            }}>
                              ACTIVE
                            </span>
                          )}
                        </div>

                        <div style={{
                          fontSize: '0.7rem',
                          color: 'var(--text-secondary)',
                          lineHeight: 1.3,
                          fontStyle: 'italic',
                          borderLeft: `2px solid ${prof.themeColor}`,
                          paddingLeft: '0.45rem'
                        }}>
                          {prof.tagline}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.2rem' }}>
                          {prof.signatureFeatures.map((feat, fIdx) => (
                            <div
                              key={fIdx}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '0.35rem',
                                fontSize: '0.68rem',
                                color: 'var(--text-primary)'
                              }}
                            >
                              <span>{feat.icon}</span>
                              <div>
                                <span style={{ fontWeight: 700, color: prof.themeColor }}>{feat.name}: </span>
                                <span style={{ color: 'var(--text-secondary)' }}>{feat.desc}</span>
                              </div>
                            </div>
                          ))}
                        </div>

                        {selectedCompany && !isCompActiveProfile && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (changeActiveIndustry) {
                                await changeActiveIndustry(prof.code, selectedCompany.id);
                              } else {
                                await setCompanyIndustry(selectedCompany.id, prof.code);
                              }
                            }}
                            style={{
                              marginTop: 'auto',
                              padding: '0.35rem 0.6rem',
                              borderRadius: '6px',
                              background: 'var(--glass-bg-active)',
                              border: `1px solid ${prof.themeColor}66`,
                              color: prof.themeColor,
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.3rem',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <span>Set Active Company to {prof.shortLabel}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '0.9rem 1.5rem',
              borderTop: 'var(--border-subtle)',
              background: 'var(--glass-bg-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.75rem',
              color: 'var(--text-tertiary)'
            }}>
              <span>💡 Press <kbd style={{ padding: '0.1rem 0.35rem', background: 'var(--glass-bg-active)', borderRadius: '4px', border: 'var(--border-subtle)' }}>F3</kbd> anytime to cycle between companies instantly.</span>
              <button
                type="button"
                onClick={() => setShowGroupModal(false)}
                style={{
                  background: 'var(--glass-bg-hover)',
                  border: 'var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.35rem 0.85rem',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 📱 WhatsApp Communication Simulator Modal 📱 */}
      <WhatsAppSimulatorModal
        isOpen={showWaSimulator}
        onClose={() => setShowWaSimulator(false)}
        initialMessage={waSimulatorData || {
          recipient: 'Arvind Verma Enterprises',
          phone: '+91 98200 11111',
          amount: '14,850',
          billNo: '25-26/D-POS010'
        }}
      />

      {/* 📍 4-Step Interactive Guided Tour Modal 📍 */}
      <DemoTourModal
        isOpen={showDemoTour}
        onClose={() => setShowDemoTour(false)}
        userName={user?.name || 'Partner'}
      />

      {/* 📲 Scan-to-Phone Mobile Passbook Modal 📲 */}
      <MobilePassbookDemoModal
        isOpen={showPassbookModal}
        onClose={() => setShowPassbookModal(false)}
      />

      {/* 💰 Enterprise ROI Calculator Modal 💰 */}
      <DemoRoiCalculatorModal
        isOpen={showRoiModal}
        onClose={() => setShowRoiModal(false)}
      />

      {/* 🚪 Demo Exit-Intent Conversion Modal 🚪 */}
      <DemoExitModal
        isOpen={showExitModal}
        onClose={() => setShowExitModal(false)}
        onConfirmExit={() => {
          setShowExitModal(false);
          setDemoMode(false);
          localStorage.removeItem('busysync_demo_mode');
          toast.success('Exited Demo Mode');
          logout();
        }}
      />

      {/* 🎯 Floating Interactive Demo Quest Checklist 🎯 */}
      {(isDemoMode || user?.role === 'DEMO' || user?.isDemo) && (
        <DemoChecklistWidget
          onOpenWaSimulator={() => setShowWaSimulator(true)}
          onOpenPassbookModal={() => setShowPassbookModal(true)}
          onOpenPackagesModal={() => setShowExitModal(true)}
        />
      )}

      <style dangerouslySetInnerHTML={{__html: `
        .spinning { animation: spin 1s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulseGlow {
          0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.45); }
          70% { box-shadow: 0 0 0 8px rgba(16, 185, 129, 0); }
          100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
        }
      `}} />
    </div>
  );
};

export default DashboardLayout;

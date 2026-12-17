/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useLocation, useNavigate } from 'react-router-dom';
import ErpAutoSharePanel from '../components/ErpAutoSharePanel';
import { useAuth } from '../contexts/AuthContext';
import { getSoftwareMeta } from '../utils/softwareBadge';
const PfaAutoSharePanel = React.lazy(() => import('../components/whatsapp/PfaAutoSharePanel'));
const PfaMessageCustomizer = React.lazy(() => import('../components/whatsapp/PfaMessageCustomizer'));
import { 
  RefreshCw, QrCode, CheckCircle, Clock, MessageSquare, Trash2, Power, X, 
  Smartphone, Star, BellRing, Bot, ScrollText, Send,
  Copy, ShieldCheck, Layers, Plus, Edit2, Play, CornerDownRight,
  Gift, Sliders, Check, Activity, UploadCloud, Megaphone, Eye,
  ChevronDown, ChevronUp, LogOut, CheckCircle2, Zap,
  Receipt, ExternalLink, Sparkles, User, Globe,
  Grid, List, SlidersHorizontal, Search, Phone, AlertTriangle, Moon,
  History, AlertCircle, Filter, FileText, CheckCheck, Settings,
  Lock, Unlock, CreditCard, Tag, Store, Banknote, Package, LayoutGrid
} from 'lucide-react';
import WhatsAppLogoutLoggerCard from '../components/WhatsAppLogoutLoggerCard';
import AdSenseStudio from './AdSenseStudio';
import CreditBreachSettingsPanel from '../components/CreditBreachSettingsPanel';
import DailyClosingSettingsPanel from '../components/DailyClosingSettingsPanel';
import CrmCloudflareGuideSection from '../components/crm/CrmCloudflareGuideSection';
import CrmGatewayTab from '../components/crm/CrmGatewayTab';
import { useLicense } from '../contexts/LicenseContext';
import { getCurrentIndianFy } from '../utils/fyHelper';

// QR Code canvas renderer — used when backend qrDataUrl generation fails
// Renders the raw QR string directly in-browser using qrcode library
const QrCanvas = ({ value, size = 230 }) => {
  const canvasRef = React.useRef(null);
  React.useEffect(() => {
    if (!value || !canvasRef.current) return;
    import('qrcode').then(QRCode => {
      QRCode.toCanvas(canvasRef.current, value, {
        width: size,
        margin: 2,
        color: { dark: '#000000', light: '#ffffff' }
      }).catch(e => console.error('[QrCanvas] Render error:', e));
    }).catch(e => console.error('[QrCanvas] Import error:', e));
  }, [value, size]);
  return <canvas ref={canvasRef} width={size} height={size} style={{ display: 'block' }} />;
};

const CrmDashboard = ({ initialTab }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { selectedCompany } = useAuth();
  const isPfaCompany = getSoftwareMeta(selectedCompany)?.key === 'ADV';

  const getStartingTab = () => {
    if (initialTab) {
      if (initialTab === 'automation' || initialTab === 'ai-automation') return 'chatbot';
      return initialTab;
    }
    if (typeof window !== 'undefined') {
      if (window.location.search.includes('tab=erp-autoshare')) return 'erp-autoshare';
      if (window.location.pathname.includes('/credit-breach') || window.location.search.includes('tab=credit-breach')) return 'credit-breach';
      if (window.location.pathname.includes('/daily-closing') || window.location.search.includes('tab=daily-closing')) return 'daily-closing';
      if (window.location.pathname.includes('/passbook') || window.location.search.includes('tab=passbook')) return 'passbook';
      if (window.location.pathname.includes('/adsense') || window.location.search.includes('tab=adsense')) return 'adsense';
      if (window.location.pathname.includes('/settings') || window.location.search.includes('tab=settings')) return 'settings';
      if (window.location.search.includes('tab=customizer')) return 'customizer';
      if (window.location.pathname.includes('/billing') || window.location.search.includes('tab=busy-integration')) return 'busy-integration';
      if (window.location.pathname.includes('/automation') || window.location.pathname.includes('/ai-automation') || window.location.search.includes('tab=automation') || window.location.search.includes('tab=stock-alerts')) return 'stock-alerts';
      if (window.location.search.includes('tab=chatbot')) return 'chatbot';
    }
    return 'whatsapp';
  };

  const [activeTab, setActiveTab] = useState(getStartingTab);

  useEffect(() => {
    if (location.search.includes('tab=erp-autoshare')) {
      setActiveTab('erp-autoshare');
    } else if (location.pathname.includes('/credit-breach') || location.search.includes('tab=credit-breach')) {
      setActiveTab('credit-breach');
    } else if (location.pathname.includes('/daily-closing') || location.search.includes('tab=daily-closing')) {
      setActiveTab('daily-closing');
    } else if (location.pathname.includes('/passbook') || location.search.includes('tab=passbook')) {
      setActiveTab('passbook');
    } else if (location.search.includes('tab=customizer')) {
      setActiveTab('customizer');
    } else if (location.pathname.includes('/adsense') || location.search.includes('tab=adsense')) {
      setActiveTab('adsense');
    } else if (location.pathname.includes('/settings') || location.search.includes('tab=settings')) {
      setActiveTab('settings');
    } else if (location.search.includes('tab=busy-integration')) {
      setActiveTab('busy-integration');
    } else if (location.pathname.includes('/automation') || location.pathname.includes('/ai-automation') || location.search.includes('tab=automation') || location.search.includes('tab=stock-alerts')) {
      setActiveTab('stock-alerts');
    } else if (location.search.includes('tab=chatbot')) {
      setActiveTab('chatbot');
    }
  }, [location.pathname, location.search]);

  // Decluttered Navigation: Map granular activeTab to 5 core high-level modules
  const primaryTab = useMemo(() => {
    if (activeTab === 'whatsapp') return 'gateway';
    if (activeTab === 'customizer' || activeTab === 'busy-integration') return 'customizer';
    if (activeTab === 'passbook' || activeTab === 'adsense') return 'passbook';
    if (activeTab === 'automation' || activeTab === 'ai-automation' || activeTab === 'chatbot' || activeTab === 'stock-alerts' || activeTab === 'reviews' || activeTab === 'credit-breach' || activeTab === 'daily-closing') return 'automation';
    if (activeTab === 'settings') return 'settings';
    return 'gateway';
  }, [activeTab]);

  const handleSelectPrimaryTab = (pTab) => {
    if (pTab === 'gateway') setActiveTab('whatsapp');
    else if (pTab === 'customizer') setActiveTab('customizer');
    else if (pTab === 'passbook') setActiveTab('passbook');
    else if (pTab === 'automation') setActiveTab('stock-alerts');
    else if (pTab === 'settings') setActiveTab('settings');
  };
  const [status, setStatus] = useState({ status: 'LOADING' });
  const [reviews, setReviews] = useState([]);
  const [template, setTemplate] = useState({ content: '', delayDays: 3 });
  const [feedbackItems, setFeedbackItems] = useState([]);
  const [chatbotSettings, setChatbotSettings] = useState({ isActive: true, triggerWords: '', messageTemplate: '' });
  const [busyIntegration, setBusyIntegration] = useState({ apiKey: '', connectedNumber: '' });
  const [_showApiKey, setShowApiKey] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [_loading, setLoading] = useState(true);

  // Chatbot Nodes & Automations Builder State
  const [chatbotNodes, setChatbotNodes] = useState([]);
  const [chatbotLogs, setChatbotLogs] = useState([]);
  const [showNodeModal, setShowNodeModal] = useState(false);
  const [editingNode, setEditingNode] = useState(null);
  const [nodeForm, setNodeForm] = useState({
    title: '',
    triggerKey: '',
    parentKey: '',
    actionType: 'TEXT_REPLY',
    replyText: '',
    categoryTerms: '',
    sortOrder: 0,
    isActive: true
  });
  const [simInput, setSimInput] = useState('');
  const [simHistory, setSimHistory] = useState([
    { sender: 'bot', text: '*Welcome to our store!* 🏪\nType *hi* or *0* to start interactive multi-level bot.' }
  ]);
  const [simLoading, setSimLoading] = useState(false);

  // Test WhatsApp Dispatch Modal State
  const [_showTestModal, setShowTestModal] = useState(false);
  const [testPhone, _setTestPhone] = useState('');
  const [testInputMsg, setTestInputMsg] = useState('hi');
  const [_testSending, setTestSending] = useState(false);
  const [_testResult, setTestResult] = useState(null);


  // Stock Alerts State
  const [stockRules, setStockRules] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [itemGroups, setItemGroups] = useState([]);
  const [stockPresets, setStockPresets] = useState([]);
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [editRuleId, setEditRuleId] = useState(null);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [logsRule, setLogsRule] = useState(null);
  const [ruleLogs, setRuleLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [newRule, setNewRule] = useState({ 
    name: 'Daily Evening Stock Report', 
    whatsappNumber: '', 
    interval: 'DAILY', 
    scheduleTime: '20:30',
    triggerCondition: 'ALL',
    stockThreshold: 10,
    dispatchMode: 'CONSOLIDATED',
    selectedGroup: 'ALL_GROUPS',
    language: 'MARATHI',
    recipientRole: 'OWNER',
    messageTemplate: '', 
    attachPdf: true, 
    dataDuration: 'ALL', 
    dateFrom: '', 
    dateTo: '', 
    itemCodes: [] 
  });

  // PDF Preview Viewer State
  const [pdfViewerUrl, setPdfViewerUrl] = useState(null);
  const [pdfViewerTitle, setPdfViewerTitle] = useState('');

  // Global Templates State
  const { license } = useLicense();
  const [backendConsumerLocked, setBackendConsumerLocked] = useState(null);
  const isConsumerLocked = (typeof window !== 'undefined' && localStorage.getItem('busysync_force_consumer_mode') === 'true')
    ? true
    : (backendConsumerLocked !== null
        ? backendConsumerLocked
        : (license ? license.isMaster === false : false));

  const [globalFooter, setGlobalFooter] = useState('🚀 *Powered by BusySync*');
  const [partyLedgerTemplate, setPartyLedgerTemplate] = useState('');
  const [itemLedgerTemplate, setItemLedgerTemplate] = useState('');
  const [paymentReminderTemplate, setPaymentReminderTemplate] = useState('');
  const [universalPdfFooterText, setUniversalPdfFooterText] = useState('Generated by BusySync | Enterprise Accounting & WhatsApp Automation');

  // WhatsApp Anti-Ban & Dispatch Controls State
  const [antiBanConfig, setAntiBanConfig] = useState({
    antiBanEnabled: true,
    minDelaySeconds: 4,
    maxDelaySeconds: 14,
    workingHoursStart: '09:00',
    workingHoursEnd: '19:00',
    dailyCeilingLimit: 200,
    warmupEnabled: true,
    warmupStartDate: '',
    warmupCurrentDay: 1,
    warmupCustomCeiling: 1000,
    humanSimulationEnabled: true,
    typingDelayPerCharMs: 30,
    spintaxEnabled: true,
    spintaxAiEnabled: true,
    burstProtectionLimit: 8,
    burstCoolOffSeconds: 45,
    unsavedNumberDelayExtra: 4,
    autoCircuitBreaker: true
  });
  const [warmupStatus, setWarmupStatus] = useState(null);
  const [spintaxTestInput, setSpintaxTestInput] = useState('{नमस्कार|सस्नेह नमस्कार|Hello} *{{customerName}} जी*! {खरेदीसाठी धन्यवाद|आपला दिवस शुभ जावो!}');
  const [spintaxTestSamples, setSpintaxTestSamples] = useState([]);
  const [spintaxTesting, setSpintaxTesting] = useState(false);
  const [savingWaSettings, setSavingWaSettings] = useState(false);

  // Busy Integration Test & Logs State
  const [_localIp, setLocalIp] = useState('');
  const [busyLogs, setBusyLogs] = useState([]);
  const [testReceiver, setTestReceiver] = useState('');
  const [testMsgText, setTestMsgText] = useState('Hello! This is a test message from Busy integration.');
  const [testMethod, _setTestMethod] = useState('POST');
  const [testDocType, setTestDocType] = useState('SALES');
  const [testBusyLoading, setTestBusyLoading] = useState(false);
  const [_testBusyResult, setTestBusyResult] = useState(null);
  const [busyReformatConfig, setBusyReformatConfig] = useState({
    busySendNewFormatOnly: true,
    busyReformatEnabled: true,
    busyMessageFormat: 'MARATHI',
    autoPaymentReceiptsEnabled: true,
    busyReceiptSendPdf: true,
    autoSupplierPaymentAdviceEnabled: true,
    busyPaymentSendPdf: true,
    busyCustomTemplate: '',
    busyReceiptTemplate: '',
    busyPaymentTemplate: '',
    busyReminderTemplate: '',
    busyPurchaseTemplate: '',
    busySaleReturnTemplate: '',
    busyTagline: '#Quality Products & Trusted Service',
    busyCustomNote: '',
    busyShowCashCredit: true,
    busyShowOutstanding: true,
    busyHideOutstandingIfPaidFull: true,
    busyShopName: '',
    busyShopPhone: '',
    busyUpiId: '',
    busyIncludeUpi: true,
    busyInvoiceUpiMode: 'BILL_AMOUNT',
    busyOutstandingTemplate: '',
    busyUpiTemplate: '',
    // Busy PDF to Image Conversion & Custom Overlay Settings
    busySendAsImage: true,
    busySendImageMode: 'IMAGE_ONLY',
    busyImageHeaderEnabled: true,
    busyImageHeaderTitle: 'BusySync Store',
    busyImageHeaderSubtitle: '',
    busyImageLogoUrl: '',
    busyImageFooterEnabled: true,
    busyImageFooterText: 'Thank you for your business! Please visit again.',
    busyImageFooterNote: 'Note: Goods once sold can be exchanged within 7 days in good condition.',
    busyImageShowUpiQr: true,
    busyImageShowStamp: true,
    busyImageBannerUrl: '',
    // Digital Customer Passbook Settings
    busyIncludePassbook: true,
    busyPassbookBaseUrl: '',
    busyAutoAppendPassbook: true,
    busyPassbookDefaultLang: 'MARATHI',
    // WhatsApp Sharing Format Controls
    enableLedgerPdfSharing: true,
    enableDigitalPassbook: true
  });
  const [savingBusyReformat, setSavingBusyReformat] = useState(false);
  const [showCustomUpiEditor, setShowCustomUpiEditor] = useState(false);
  const [showCustomOutstandingEditor, setShowCustomOutstandingEditor] = useState(false);

  // Passbook Customization & Testing State
  const [passbookTestPhone, setPassbookTestPhone] = useState('');
  const [passbookTestResult, setPassbookTestResult] = useState(null);
  const [passbookTesting, setPassbookTesting] = useState(false);
  const [passbookSendingWa, setPassbookSendingWa] = useState(false);
  const [passbookSendResult, setPassbookSendResult] = useState(null);
  const [passbookSamples, setPassbookSamples] = useState([]);
  const [passbookLoadingSamples, setPassbookLoadingSamples] = useState(false);
  const [passbookCopiedUrl, setPassbookCopiedUrl] = useState(false);
  const [passbookAccountSearch, setPassbookAccountSearch] = useState('');
  const [previewReloadKey, setPreviewReloadKey] = useState(0);
  const [showPassbookSettingsCard, setShowPassbookSettingsCard] = useState(false);
  const [paymentSubmissions, setPaymentSubmissions] = useState([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [revokedList, setRevokedList] = useState([]);
  const [revokingTarget, setRevokingTarget] = useState(false);
  const [passbookViewPrefs, setPassbookViewPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem('busy_passbook_view_prefs');
      if (saved) return JSON.parse(saved);
    } catch  {}
    return {
      mode: 'detailed',
      sortBy: 'date_desc',
      autoExpandItems: false,
      showSettlement: true,
      showGstTag: true,
      groupByMonth: false,
      showLoyalty: true,
      showUpi: true
    };
  });
  const [_passbookSavedNotice, setPassbookSavedNotice] = useState(false);

  const handleUpdatePassbookViewPrefs = (partial) => {
    setPassbookViewPrefs(prev => {
      const updated = { ...prev, ...partial };
      try {
        localStorage.setItem('busy_passbook_view_prefs', JSON.stringify(updated));
        setPassbookSavedNotice(true);
        setTimeout(() => setPassbookSavedNotice(false), 2000);
      } catch  {}
      return updated;
    });
    setPreviewReloadKey(k => k + 1);
  };
  const [tunnelStatus, setTunnelStatus] = useState({ available: true, running: false, publicUrl: null, starting: false, isPermanent: false });
  const [tunnelOperating, setTunnelOperating] = useState(false);
  const [tunnelCopied, setTunnelCopied] = useState(false);
  const [permanentModeTab, setPermanentModeTab] = useState('BUSYSYNC_SUBDOMAIN'); // 'BUSYSYNC_SUBDOMAIN' | 'LOCALTUNNEL' | 'CLOUDFLARE_NAMED' | 'CUSTOM'
  const [clientSubdomain, setClientSubdomain] = useState('passbook');
  const [permSubdomain, setPermSubdomain] = useState('');
  const [permCfToken, setPermCfToken] = useState('');
  const [permCustomUrl, setPermCustomUrl] = useState('');
  const [showPassbookSettingsModal, setShowPassbookSettingsModal] = useState(false);

  // Shop Owner Passbook Store Display Customization State (Exclusive Authority)
  const DEFAULT_PASSBOOK_STORE_CONFIG = {
    showItemCode: false,
    showManufacturer: false,
    stockDisplay: 'EXACT', // 'EXACT' | 'BADGE_ONLY' | 'HIDDEN'
    priceDisplay: 'FULL',  // 'FULL' | 'SALE_ONLY' | 'ON_REQUEST'
    showPackingSize: true,
    layout: 'GRID',        // 'GRID' | 'LIST'
    sortBy: 'POPULAR',     // 'POPULAR' | 'NAME_ASC' | 'PRICE_ASC' | 'PRICE_DESC'
    hideZeroPrice: false,
    enableOrdering: true,
    hiddenGroups: [],
    announcementActive: false,
    announcementText: '📢 खरीप हंगामासाठी खतांचे व औषधांचे बुकिंग सुरू आहे! आजच ऑर्डर करा.',
    announcementTextHi: '',
    announcementTextEn: '',
    showStoreTab: true,
    showBillsProductsTab: true,
    requireSecurityPin: false,
    pinType: 'LAST_4_MOBILE',
    customPin: '1234',
    isOpen: true,
    minOrderAmount: 0
  };
  const [passbookStoreConfig, setPassbookStoreConfig] = useState(DEFAULT_PASSBOOK_STORE_CONFIG);
  const [passbookStoreGroups, setPassbookStoreGroups] = useState([]);
  const [passbookStoreDirty, setPassbookStoreDirty] = useState(false);
  const [savingPassbookStoreConfig, setSavingPassbookStoreConfig] = useState(false);

  const updatePassbookConfig = (updater) => {
    setPassbookStoreConfig(prev => (typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }));
    setPassbookStoreDirty(true);
  };

  const resolveActiveCompCode = () =>
    selectedCompany?.companyCode ||
    (typeof window !== 'undefined' && (sessionStorage.getItem('selectedCompanyCode') || localStorage.getItem('selectedCompanyCode'))) ||
    '';

  const fetchPassbookStoreSettings = async () => {
    try {
      const compCode = resolveActiveCompCode();
      const q = compCode ? `?companyCode=${encodeURIComponent(compCode)}` : '';
      const [settingsRes, groupsRes] = await Promise.all([
        fetch(`/api/store/settings${q}`),
        fetch(`/api/store/groups${q}`).catch(() => null)
      ]);
      if (settingsRes.ok) {
        const json = await settingsRes.json();
        if (json.settings) {
          const { showGuidesTab: _dropGuides, enableSa505Audit: _dropSa505, ...cleanDisplay } = json.settings.passbookDisplay || {};
          setPassbookStoreConfig({
            ...DEFAULT_PASSBOOK_STORE_CONFIG,
            ...cleanDisplay,
            isOpen: json.settings.isOpen !== false,
            minOrderAmount: Number(json.settings.minOrderAmount) || 0
          });
          setPassbookStoreDirty(false);
        }
      }
      if (groupsRes && groupsRes.ok) {
        const gJson = await groupsRes.json();
        if (Array.isArray(gJson.groups)) {
          setPassbookStoreGroups(gJson.groups);
        }
      }
    } catch (_) {}
  };

  const handleSavePassbookStoreConfig = async (newConfig) => {
    const rawConfig = newConfig || passbookStoreConfig;
    const { showGuidesTab: _dropGuides, enableSa505Audit: _dropSa505, isOpen, minOrderAmount, ...restConfig } = rawConfig;
    const configToSave = { ...restConfig, showGuidesTab: false, enableSa505Audit: false };
    setSavingPassbookStoreConfig(true);
    try {
      const compCode = resolveActiveCompCode();
      const res = await fetch('/api/store/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(compCode ? { companyCode: compCode } : {}),
          isOpen: isOpen !== false,
          minOrderAmount: Number(minOrderAmount) || 0,
          passbookDisplay: configToSave
        })
      });
      const data = await res.json();
      if (data.success) {
        setPassbookStoreConfig({
          ...DEFAULT_PASSBOOK_STORE_CONFIG,
          ...configToSave,
          isOpen: isOpen !== false,
          minOrderAmount: Number(minOrderAmount) || 0
        });
        setPassbookStoreDirty(false);
        toast.success('Passbook display preferences saved! Reflecting immediately in customer portal.');
        setPreviewReloadKey(k => k + 1);
      } else {
        toast.error(data.error || 'Failed to save store settings');
      }
    } catch (e) {
      toast.error('Network error saving store settings');
    } finally {
      setSavingPassbookStoreConfig(false);
    }
  };
  const [modalActiveTab, setModalActiveTab] = useState('DOMAIN'); // 'DOMAIN' | 'STORE' | 'GUIDE'
  const [showPermSetup, setShowPermSetup] = useState(false);
  const [showEnglishGuide, setShowEnglishGuide] = useState(false);
  const [guideSection, setGuideSection] = useState('OPTION_1'); // 'OPTION_1' | 'MULTI_CLIENT' | 'CLOUDFLARE_ROUTES' | 'TROUBLESHOOTING'

  const [crmInvoiceImagePreviewUrl, setCrmInvoiceImagePreviewUrl] = useState('');
  const [crmInvoiceImageLoading, setCrmInvoiceImageLoading] = useState(false);
  const [crmShowImageInWaPreview, setCrmShowImageInWaPreview] = useState(true);
  const [crmUploadingLogo, setCrmUploadingLogo] = useState(false);
  const [crmUploadingBanner, setCrmUploadingBanner] = useState(false);
  const [crmDocType, setCrmDocType] = useState('INVOICE');
  const [crmSampleType, setCrmSampleType] = useState('FULL_CASH');
  const [crmWaPreview, setCrmWaPreview] = useState('');
  const [crmWaLoading, setCrmWaLoading] = useState(false);
  const [crmPresets, setCrmPresets] = useState(null);

  const [reconnecting, setReconnecting] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [quickTestPhone, setQuickTestPhone] = useState('');
  const [quickTestStatus, setQuickTestStatus] = useState(null);

  const handleQuickTestMessage = async (e) => {
    e?.preventDefault();
    if (!quickTestPhone.trim()) {
      toast.error('Please enter a WhatsApp mobile number.');
      return;
    }
    setQuickTestStatus({ loading: true });
    try {
      const res = await fetch(`/api/crm/busy-send`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          authToken: busyIntegration.apiKey || 'test',
          receiverId: quickTestPhone.trim(),
          messageText: `✅ *BusySync Gateway Live Test*\n\nHello! Your WhatsApp Gateway is active and operational.\n• Dispatch Time: ${new Date().toLocaleTimeString('en-IN')}\n• Shop: ${busyReformatConfig.busyShopName || 'BusySync'}\n🌱 Auto-billing & reminders are running cleanly!`
        })
      });
      let d = {};
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        d = await res.json();
      } else {
        const textResp = await res.text();
        d = { success: res.ok, message: textResp };
      }
      if (d.success || res.ok) {
        setQuickTestStatus({ success: true, text: '✓ Test message dispatched successfully! Check recipient WhatsApp.' });
      } else {
        setQuickTestStatus({ error: true, text: d.error || d.message || 'Failed to dispatch test message' });
      }
    } catch (err) {
      setQuickTestStatus({ error: true, text: err.message });
    }
  };

  // Poll WhatsApp Status & Busy Logs
  useEffect(() => {
    fetchStatus();
    fetchLocalIp();
    fetchStockRules();
    fetchItemGroups();
    fetchStockPresets();
    fetch(`/api/crm/items`)
      .then(res => res.json())
      .then(data => setAllItems(data || []))
      .catch(err => console.error(err));
  }, []);

  // Dynamic fast status polling (1.5s when Initializing/QR_READY vs 6s when Connected)
  useEffect(() => {
    const pollRate = (status.status === 'INITIALIZING' || status.status === 'QR_READY' || status.status === 'DISCONNECTED' || !status.qr) ? 1500 : 6000;
    const interval = setInterval(fetchStatus, pollRate);
    return () => clearInterval(interval);
  }, [status.status, status.qr]);

  const handleReconnect = async (forceClean = false) => {
    setReconnecting(true);
    try {
      setStatus({ status: 'INITIALIZING', qr: null });
      await fetch(`/api/crm/whatsapp/reconnect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceClean })
      });
      fetchStatus();
    } catch (err) {
      console.error('Reconnect error:', err);
    } finally {
      setTimeout(() => setReconnecting(false), 2000);
    }
  };

  const handleLogout = async () => {
    if (!confirm('Disconnect WhatsApp session? You will need to scan the QR code again.')) return;
    await fetch(`/api/crm/whatsapp/logout`, { method: 'POST' });
    fetchStatus();
  };

  const isConnected = status.status === 'CONNECTED';
  const isQrReady = status.status === 'QR_READY' || Boolean(status.qr);

  // Poll Busy Integration logs and load format settings when busy-integration or customizer tab is active (Busy/Tally only)
  useEffect(() => {
    if (!isPfaCompany && (activeTab === 'busy-integration' || activeTab === 'customizer')) {
      fetchBusyLogs();
      fetchBusyReformatSettings();
      const logsInterval = setInterval(fetchBusyLogs, 3000);
      return () => clearInterval(logsInterval);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isPfaCompany]);

  async function fetchBusyReformatSettings() {
    try {
      const host = window.location.hostname;
      const [settingsRes, presetsRes] = await Promise.all([
        fetch(`/api/crm/whatsapp-settings`),
        fetch(`/api/crm/busy-presets`).catch(() => null)
      ]);
      if (presetsRes && presetsRes.ok) {
        const pData = await presetsRes.json();
        if (pData.presets) setCrmPresets(pData.presets);
      }
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        const loaded = {
          busySendNewFormatOnly: data.busySendNewFormatOnly ?? true,
          busyReformatEnabled: data.busyReformatEnabled ?? true,
          busyMessageFormat: data.busyMessageFormat || 'MARATHI',
          autoPaymentReceiptsEnabled: data.autoPaymentReceiptsEnabled ?? true,
          busyReceiptSendPdf: data.busyReceiptSendPdf ?? true,
          autoSupplierPaymentAdviceEnabled: data.autoSupplierPaymentAdviceEnabled ?? true,
          busyPaymentSendPdf: data.busyPaymentSendPdf ?? true,
          busyCustomTemplate: data.busyCustomTemplate || '',
          busyReceiptTemplate: data.busyReceiptTemplate || '',
          busyPaymentTemplate: data.busyPaymentTemplate || '',
          busyReminderTemplate: data.busyReminderTemplate || '',
          busyPurchaseTemplate: data.busyPurchaseTemplate || '',
          busySaleReturnTemplate: data.busySaleReturnTemplate || '',
          busyTagline: data.busyTagline || '#Quality Products & Trusted Service',
          busyCustomNote: data.busyCustomNote || '',
          busyShowCashCredit: data.busyShowCashCredit ?? true,
          busyShowOutstanding: data.busyShowOutstanding ?? true,
          busyHideOutstandingIfPaidFull: data.busyHideOutstandingIfPaidFull ?? true,
          busyShopName: data.busyShopName || '',
          busyShopPhone: data.busyShopPhone || '',
          busyUpiId: data.busyUpiId || '',
          busyIncludeUpi: data.busyIncludeUpi ?? true,
          busyInvoiceUpiMode: data.busyInvoiceUpiMode || 'BILL_AMOUNT',
          busyOutstandingTemplate: data.busyOutstandingTemplate || '',
          busyUpiTemplate: data.busyUpiTemplate || '',
          // Busy PDF to Image Conversion & Custom Overlay Settings
          busySendAsImage: data.busySendAsImage ?? true,
          busySendImageMode: data.busySendImageMode || 'IMAGE_ONLY',
          busyImageHeaderEnabled: data.busyImageHeaderEnabled ?? true,
          busyImageHeaderTitle: data.busyImageHeaderTitle || 'BusySync Store',
          busyImageHeaderSubtitle: data.busyImageHeaderSubtitle || '',
          busyImageLogoUrl: data.busyImageLogoUrl || '',
          busyImageFooterEnabled: data.busyImageFooterEnabled ?? true,
          busyImageFooterText: data.busyImageFooterText || 'Thank you for your business! Please visit again.',
          busyImageFooterNote: data.busyImageFooterNote || 'Note: Goods once sold can be exchanged within 7 days in good condition.',
          busyImageShowUpiQr: data.busyImageShowUpiQr ?? true,
          busyImageShowStamp: data.busyImageShowStamp ?? true,
          busyImageBannerUrl: data.busyImageBannerUrl || '',
          busyIncludePassbook: data.busyIncludePassbook ?? true,
          busyPassbookBaseUrl: data.busyPassbookBaseUrl || '',
          busyAutoAppendPassbook: data.busyAutoAppendPassbook ?? true,
          busyPassbookDefaultLang: data.busyPassbookDefaultLang || 'MARATHI',
          // WhatsApp Sharing Format Controls
          enableLedgerPdfSharing: data.enableLedgerPdfSharing ?? true,
          enableDigitalPassbook: data.enableDigitalPassbook ?? true
        };
        if (data.busyPassbookBaseUrl) {
          const match = data.busyPassbookBaseUrl.match(/https?:\/\/([a-zA-Z0-9-]+)\.busysync\.in/i);
          if (match && match[1]) {
            setClientSubdomain(match[1]);
          }
        }
        setBusyReformatConfig(loaded);
        fetchCrmWaPreview(loaded, crmDocType, crmSampleType);
      }
    } catch (e) {
      console.warn('Failed to load busy reformat settings:', e);
    }
  };

  const fetchCrmWaPreview = async (overrideCfg, overrideDoc, overrideSample) => {
    try {
      setCrmWaLoading(true);
      const cfg = overrideCfg || busyReformatConfig;
      const targetDoc = overrideDoc || crmDocType;
      const targetSample = overrideSample || crmSampleType;
      const activeShop = cfg.busyShopName || 'Our Store';
      const activePhone = cfg.busyShopPhone || '';
      const activeUpi = cfg.busyUpiId || '';
      let sample = null;

      if (targetSample === 'FULL_CASH') {
        sample = `Hello *Madhukar Kapgate*,
Main Market
9834890967
Thanks for your visit to ${activeShop}
*Your Sales Invoice is generated:*
Vch No.: *26-27/POS03141*
Date: *05-09-2026*
Amount: *1,400.00*
*Settlement Details :*
Cash : *1,400.00*
Credit : *0.00*
Outstanding : **

${activePhone ? `For any query please call: ${activePhone}` : ''}
Save our number for future updates.
#Quality Products & Prompt Service`;
      } else if (targetSample === 'CREDIT_DUE') {
        sample = `Hello *Ramesh Patil*,
Main Market
9834890968
Thanks for your visit to ${activeShop}
*Your Sales Invoice is generated:*
Vch No.: *26-27/POS03142*
Date: *05-09-2026*
Amount: *5,000.00*
*Settlement Details :*
Cash : *2,000.00*
Credit : *3,000.00*
Outstanding : *12,500.00*

${activePhone ? `For any query please call: ${activePhone}` : ''}
Save our number for future updates.
#Quality Products & Prompt Service`;
      } else if (targetSample === 'RECEIPT_SAMPLE' || targetDoc === 'RECEIPT') {
        sample = `Payment Received from *Madhukar Kapgate*,
Chargaun
Date: *05-09-2026*
Receipt No: *REC-0012*
Amount Received: *2,500.00*
Payment Mode: *Cash*
Current Balance Due: *0.00*
Thank you for your prompt payment!`;
      } else if (targetSample === 'PAYMENT_SAMPLE' || targetDoc === 'PAYMENT') {
        sample = `Payment Made to *Shree Ganesh Fertilisers*,
Chargaun
Date: *05-09-2026*
Payment No: *PMT-2627/0012*
Amount Paid: *15,000.00*
Payment Mode: *Bank Transfer / RTGS*
Current Balance: *50,000.00*
Thank you for your business!`;
      } else if (targetSample === 'REMINDER_SAMPLE' || targetDoc === 'REMINDER') {
        sample = `Dear *Ramesh Patil*,
Main Market
This is a gentle reminder from ${activeShop}.
Outstanding Dues: *12,500.00*
Pending Since: *15 Days*
${activeUpi ? `Please clear at earliest via UPI: ${activeUpi}` : 'Please arrange payment at your earliest convenience.'}`;
      } else if (targetSample === 'PURCHASE_SAMPLE' || targetDoc === 'PURCHASE') {
        sample = `Purchase Invoice received from *Mahalaxmi Agencies*,
Main Market
9822123456
Bill No: *PUR-2627/0089*
Date: *05-09-2026*
Amount: *45,000.00*
Cash: *10,000.00*
Credit: *35,000.00*
Outstanding: *35,000.00*
Payment Mode: *Credit*
Goods received in good condition.
${activeShop}`;
      } else if (targetDoc === 'SALE_RETURN') {
        sample = `Sale Return recorded for *Madhukar Kapgate*,
Main Market
9834890967
Credit Note No: *SR-2627/0015*
Date: *07-09-2026*
Amount: *1,200.00*
Payment Mode: *Credit Adjustment*
Current Balance: *500.00*
${activeShop}
SALE RETURN`;
      }

      const res = await fetch(`/api/crm/busy-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawMessage: sample,
          docType: targetDoc,
          busySendNewFormatOnly: cfg.busySendNewFormatOnly !== false,
          format: cfg.busyMessageFormat || 'MARATHI',
          customTemplate: cfg.busyCustomTemplate || '',
          receiptTemplate: cfg.busyReceiptTemplate || '',
          paymentTemplate: cfg.busyPaymentTemplate || '',
          reminderTemplate: cfg.busyReminderTemplate || '',
          purchaseTemplate: cfg.busyPurchaseTemplate || '',
          saleReturnTemplate: cfg.busySaleReturnTemplate || '',
          outstandingTemplate: cfg.busyOutstandingTemplate || '',
          upiTemplate: cfg.busyUpiTemplate || '',
          tagline: cfg.busyTagline || '',
          customNote: cfg.busyCustomNote || '',
          showCashCredit: cfg.busyShowCashCredit !== false,
          showOutstanding: cfg.busyShowOutstanding !== false,
          hideOutstandingIfPaidFull: cfg.busyHideOutstandingIfPaidFull !== false,
          upiId: cfg.busyUpiId || '',
          includeUpi: cfg.busyIncludeUpi !== false,
          invoiceUpiMode: cfg.busyInvoiceUpiMode || 'BILL_AMOUNT',
          shopName: cfg.busyShopName || 'BusySync Store',
          shopPhone: cfg.busyShopPhone || '',
          busyIncludePassbook: cfg.busyIncludePassbook !== false,
          enableDigitalPassbook: cfg.enableDigitalPassbook !== false,
          enableLedgerPdfSharing: cfg.enableLedgerPdfSharing !== false,
          busyPassbookBaseUrl: cfg.busyPassbookBaseUrl || ''
        })
      });
      if (res.ok) {
        const d = await res.json();
        setCrmWaPreview(d.formatted || '');
      }
    } catch (e) {
      console.warn('CRM preview error:', e);
    } finally {
      setCrmWaLoading(false);
    }
  };

  const getCrmPresetBaseline = (docType, presetKey) => {
    if (crmPresets?.[docType]?.[presetKey]) {
      return crmPresets[docType][presetKey];
    }
    if (presetKey === 'BUSY_EXACT') {
      if (docType === 'INVOICE') {
        return `Dear *{{customerName}}*,

*Thank you for choosing us !*


*We are pleased to inform you that your sales invoice has been delivered.*

Invoice Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
Payment Promise Date :*{{dueDate}}*
{{creditSection}}{{outstandingSection}}
{{upiSection}}*We appreciate your business and look forward to serving you again.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
SALE`;
      }
      if (docType === 'RECEIPT') {
        return `Dear *{{customerName}}*,

*Thank you for choosing us !*


*We are pleased to inform you that your payment receipt has been generated.*

Receipt Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
Payment Mode: *{{paymentMode}}*
{{refBillSection}}{{outstandingSection}}
{{passbookSection}}*We appreciate your prompt payment and valuable association.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
RECEIPT`;
      }
      if (docType === 'PAYMENT') {
        return `Dear *{{supplierName}}*,

*Thank you for your valuable partnership !*


*We are pleased to inform you that your payment voucher has been processed.*

Payment Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
Payment Mode: *{{paymentMode}}*
{{refBillSection}}{{bankDetailsSection}}{{narrationSection}}*Thank you for your continued cooperation.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
PAYMENT`;
      }
      if (docType === 'REMINDER') {
        return `Dear *{{customerName}}*,

*Gentle payment reminder from {{shopName}}.*


*We request you to kindly check your outstanding balance details below.*

Due Details:
Total Balance: *{{outstanding}}*
Date: *{{date}}*
Payment Promise Date :*{{dueDate}}*
{{upiSection}}*We appreciate your cooperation in clearing the pending amount.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_`;
      }
      if (docType === 'PURCHASE') {
        return `Dear *{{supplierName}}*,

*Thank you for your valuable partnership !*


*We are pleased to inform you that your purchase bill has been recorded.*

Purchase Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
Payment Promise Date :*{{dueDate}}*
{{creditSection}}{{outstandingSection}}
*We value our association and look forward to continued cooperation.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
PURCHASE`;
      }
      if (docType === 'SALE_RETURN') {
        return `Dear *{{customerName}}*,

*Thank you for choosing us !*


*We are pleased to inform you that your sale return has been recorded.*

Return Details:
Vch No.: *{{voucherNo}}*
Date: *{{date}}*
Amount: *{{amount}}*
{{outstandingSection}}
*We appreciate your business and look forward to serving you again.*

Warm regards,
_*{{shopName}}*_
_*{{tagline}}*_
SALE RETURN`;
      }
    }
    if (docType === 'RECEIPT') {
      if (presetKey === 'ENGLISH') {
        return `Dear *{{customerName}}*{{villageWithParen}},\nPayment received with thanks by *{{shopName}}*:\n\n💵 *Receipt Details:*\n━━━━━━━━━━━━━━━━━━\n• Receipt No: {{voucherNo}}\n• Date: {{date}}\n• Received Amount: ₹{{amount}}\n• Payment Mode: {{paymentMode}}\n{{refBillSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━\n{{reconciliationSection}}━━━━━━━━━━━━━━━━━━\n{{passbookSection}}Thank you for your prompt payment!\n*{{shopName}}*\n📞 {{phone}}`;
      }
      if (presetKey === 'BILINGUAL') {
        return `नमस्कार / Dear *{{customerName}}*{{villageWithParen}} 🙏\n*{{shopName}}* Payment Receipt / जमा पावती:\n\n💵 *Receipt Summary / पावती तपशील:*\n━━━━━━━━━━━━━━━━━━\n🔹 Receipt No / पावती क्र.: {{voucherNo}}\n🔹 Date / तारीख: {{date}}\n🔹 Received / जमा रक्कम: ₹{{amount}}\n🔹 Mode / प्रकार: {{paymentMode}}\n{{refBillSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━\n{{reconciliationSection}}━━━━━━━━━━━━━━━━━━\n{{passbookSection}}Thank you! धन्यवाद! 🙏\n🌱 *{{shopName}}*\n📞 {{phone}}`;
      }
      return `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏\n*{{shopName}}* कडून जमा पावती (Payment Receipt):\n\n💵 *पावती तपशील:*\n━━━━━━━━━━━━━━━━━━\n🔹 *पावती क्र.* : {{voucherNo}}\n🔹 *तारीख*     : {{date}}\n🔹 *जमा रक्कम* : ₹{{amount}}\n🔹 *पेमेंट प्रकार*: {{paymentMode}}\n{{refBillSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━\n{{reconciliationSection}}━━━━━━━━━━━━━━━━━━\n{{passbookSection}}आपल्या वेळेवर सहकार्याबद्दल धन्यवाद! 🙏\n🌱 *{{shopName}}*\n📞 मो. {{phone}}\n_*{{tagline}}*_`;
    }
    if (docType === 'PAYMENT') {
      if (presetKey === 'ENGLISH') {
        return `Dear *{{supplierName}}*{{villageWithParen}},\nPayment has been processed by *{{shopName}}*:\n\n💸 *Payment Advice Details:*\n━━━━━━━━━━━━━━━━━━\n• Voucher No: {{voucherNo}}\n• Date: {{date}}\n• Paid Amount: ₹{{amount}}\n• Payment Mode: {{paymentMode}}\n{{refBillSection}}{{bankDetailsSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━\nThank you for your valuable partnership & cooperation!\n*{{shopName}}*\n📞 {{phone}}`;
      }
      if (presetKey === 'BILINGUAL') {
        return `Dear *{{supplierName}}*{{villageWithParen}} 🙏\n*{{shopName}}* Supplier Payment Advice / पेमेंट पावती:\n\n💸 *Payment Summary / पेमेंट तपशील:*\n━━━━━━━━━━━━━━━━━━\n🔹 Voucher No / पावती क्र.: {{voucherNo}}\n🔹 Date / तारीख: {{date}}\n🔹 Paid / दिलेली रक्कम: ₹{{amount}}\n🔹 Mode / प्रकार: {{paymentMode}}\n{{refBillSection}}{{bankDetailsSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━\nThank you! धन्यवाद! 🙏\n🌱 *{{shopName}}*\n📞 {{phone}}`;
      }
      return `नमस्कार *{{supplierName}} जी*{{villageWithParen}} 🙏\n*{{shopName}}* कडून पुरवठादार पेमेंट पावती (Supplier Payment Advice):\n\n💸 *पेमेंट तपशील (Payment Particulars):*\n━━━━━━━━━━━━━━━━━━\n🔹 *पावती क्र.* : {{voucherNo}}\n🔹 *तारीख*     : {{date}}\n🔹 *दिलेली रक्कम*: ₹{{amount}}\n🔹 *पेमेंट प्रकार*: {{paymentMode}}\n{{refBillSection}}{{bankDetailsSection}}{{narrationSection}}━━━━━━━━━━━━━━━━━━\nआपल्या विश्वासू सहकार्याबद्दल मनःपूर्वक धन्यवाद! 🙏\n🌱 *{{shopName}}*\n📞 मो. {{phone}}`;
    }
    if (docType === 'REMINDER') {
      if (presetKey === 'ENGLISH') {
        return `Dear *{{customerName}}*{{villageWithParen}},\nThis is a gentle payment reminder from *{{shopName}}*.\n\n⏰ *Outstanding Dues Details:*\n━━━━━━━━━━━━━━━━━━\n• Total Balance Due: ₹{{amount}}\n• Date: {{date}}\n━━━━━━━━━━━━━━━━━━\n{{upiSection}}Please clear the pending balance at your earliest convenience.\n*{{shopName}}*\n📞 {{phone}}`;
      }
      if (presetKey === 'BILINGUAL') {
        return `नमस्कार / Dear *{{customerName}}*{{villageWithParen}} 🙏\nPayment Reminder / उधारी बाकी आठवण - *{{shopName}}*:\n\n⏰ *Balance Summary / बाकी तपशील:*\n━━━━━━━━━━━━━━━━━━\n🔹 Outstanding / थकीत रक्कम: ₹{{amount}}\n🔹 Date / तारीख: {{date}}\n━━━━━━━━━━━━━━━━━━\n{{upiSection}}Kindly clear the dues at the earliest. विनंती.\n🌱 *{{shopName}}*\n📞 {{phone}}`;
      }
      return `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏\n*{{shopName}}* कडून नम्र आठवण (Payment Reminder):\n\n⏰ *उधारी बाकी तपशील:*\n━━━━━━━━━━━━━━━━━━\n🔹 *थकीत बाकी रक्कम*: ₹{{amount}}\n🔹 *तारीख*         : {{date}}\n━━━━━━━━━━━━━━━━━━\n{{upiSection}}कृपया वरील बाकी रक्कम लवकरात लवकर जमा करावी ही नम्र विनंती.\n🌱 *{{shopName}}*\n📞 मो. {{phone}}\n_*{{tagline}}*_`;
    }
    if (docType === 'PURCHASE') {
      if (presetKey === 'ENGLISH') {
        return `Dear *{{customerName}}*{{villageWithParen}},\n\nPurchase bill has been successfully recorded at *{{shopName}}*.\n\n📦 *Purchase Bill Details:*\n━━━━━━━━━━━━━━━━━━\n• *Bill / Vch No*: {{voucherNo}}\n• *Date*         : {{date}}\n• *Total Amount* : ₹{{amount}}\n• *Paid Amount*  : ₹{{cash}}\n{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━\nThank you for supplying quality products to us.\n*{{shopName}}* | 📞 {{phone}}\n_*{{tagline}}*_`;
      }
      if (presetKey === 'BILINGUAL') {
        return `Dear *{{customerName}}*{{villageWithParen}} 🙏\nPurchase Bill recorded at *{{shopName}}*.\n\n📦 *Purchase Bill / खरेदी बिल तपशील:*\n━━━━━━━━━━━━━━━━━━\n🔹 *Bill No / बिल क्र.* : {{voucherNo}}\n🔹 *Date / तारीख*       : {{date}}\n🔹 *Total / एकूण रक्कम* : ₹{{amount}}\n🔹 *Paid / दिलेली रक्कम*: ₹{{cash}}\n{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━\nThank you for your valuable supply & partnership!\n🌱 *{{shopName}}* | 📞 {{phone}}\n_*{{tagline}}*_`;
      }
      return `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏\n*{{shopName}}* कडून खरेदी बिल (Purchase Bill) नोंदणी तपशील:\n\n📦 *खरेदी बिल तपशील (Purchase Inward):*\n━━━━━━━━━━━━━━━━━━\n🔹 *बिल क्र.*   : {{voucherNo}}\n🔹 *तारीख*     : {{date}}\n🔹 *एकूण रक्कम* : ₹{{amount}}\n🔹 *दिलेली रक्कम*: ₹{{cash}}\n{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━\nआमच्या दुकानाला दर्जेदार माल पुरवठा केल्याबद्दल मनःपूर्वक धन्यवाद! 🙏\n🌱 *{{shopName}}*\n📞 मो. {{phone}}\n_*{{tagline}}*_`;
    }
    if (docType === 'SALE_RETURN') {
      if (presetKey === 'ENGLISH') {
        return `Dear *{{customerName}}*{{villageWithParen}},\n\nYour Sale Return / Credit Note has been recorded at *{{shopName}}*.\n\n🔄 *Sale Return Details:*\n━━━━━━━━━━━━━━━━━━\n• *Return / Bill No*: {{voucherNo}}\n• *Date*            : {{date}}\n• *Return Amount*   : ₹{{amount}}\n{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━\nThank you for your cooperation.\n*{{shopName}}* | 📞 {{phone}}\n_*{{tagline}}*_`;
      }
      if (presetKey === 'BILINGUAL') {
        return `Dear *{{customerName}}*{{villageWithParen}} 🙏\nSale Return / Credit Note recorded at *{{shopName}}*.\n\n🔄 *Sale Return / विक्री परत तपशील:*\n━━━━━━━━━━━━━━━━━━\n🔹 *Return No / बिल क्र.*: {{voucherNo}}\n🔹 *Date / तारीख*        : {{date}}\n🔹 *Amount / परत रक्कम*  : ₹{{amount}}\n{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━\nThank you for your business & cooperation!\n🌱 *{{shopName}}* | 📞 {{phone}}\n_*{{tagline}}*_`;
      }
      return `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏\n*{{shopName}}* कडून माल विक्री परत (Sale Return / Credit Note) नोंद तपशील:\n\n🔄 *विक्री परत तपशील (Sale Return):*\n━━━━━━━━━━━━━━━━━━\n🔹 *बिल क्र.*    : {{voucherNo}}\n🔹 *तारीख*      : {{date}}\n🔹 *परत रक्कम*  : ₹{{amount}}\n{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━\nआमच्या सेवेबद्दल काही सूचना असल्यास नक्की कळवा. 🙏\n🌱 *{{shopName}}*\n📞 मो. {{phone}}\n_*{{tagline}}*_`;
    }
    if (presetKey === 'ENGLISH') {
      return `Dear *{{customerName}}*{{villageWithParen}},\n\nThank you very much for your purchase at *{{shopName}}*!\n\n🧾 *Sales Invoice Details:*\n━━━━━━━━━━━━━━━━━━\n• *Invoice No* : {{voucherNo}}\n• *Date*       : {{date}}\n• *Bill Amount*: ₹{{amount}}\n• *Cash Paid*  : ₹{{cash}}\n{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━\n{{upiSection}}Best Regards,\n*{{shopName}}*\n📞 {{phone}}\n_*{{tagline}}*_`;
    }
    if (presetKey === 'BILINGUAL') {
      return `नमस्कार / Dear *{{customerName}}*{{villageWithParen}} 🙏\nThank you for shopping at *{{shopName}}*!\n\n🧾 *Invoice Summary / बिल तपशील:*\n━━━━━━━━━━━━━━━━━━\n🔹 *Bill No / बिल क्र.* : {{voucherNo}}\n🔹 *Date / तारीख*       : {{date}}\n🔹 *Total / एकूण रक्कम* : ₹{{amount}}\n🔹 *Paid / जमा*        : ₹{{cash}}\n{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━\n{{upiSection}}🌱 *{{shopName}}*\n📞 {{phone}}\n_*{{tagline}}*_`;
    }
    return `नमस्कार *{{customerName}} जी*{{villageWithParen}} 🙏\n*{{shopName}}* मध्ये खरेदी केल्याबद्दल मनःपूर्वक धन्यवाद!\n\n🧾 *आपले खरेदी बिल तपशील:*\n━━━━━━━━━━━━━━━━━━\n🔹 *बिल क्र.*   : {{voucherNo}}\n🔹 *तारीख*     : {{date}}\n🔹 *एकूण रक्कम* : ₹{{amount}}\n🔹 *जमा (Cash)*: ₹{{cash}}\n{{creditSection}}{{outstandingSection}}━━━━━━━━━━━━━━━━━━\n{{upiSection}}🌱 *{{shopName}}*\n📞 मो. {{phone}}\n_*{{tagline}}*_`;
  };

  const handleCrmSelectPreset = (presetKey) => {
    const text = getCrmPresetBaseline(crmDocType, presetKey);
    const f = crmDocType === 'INVOICE' ? 'busyCustomTemplate' : crmDocType === 'RECEIPT' ? 'busyReceiptTemplate' : crmDocType === 'PAYMENT' ? 'busyPaymentTemplate' : crmDocType === 'PURCHASE' ? 'busyPurchaseTemplate' : crmDocType === 'SALE_RETURN' ? 'busySaleReturnTemplate' : 'busyReminderTemplate';
    handleToggleBusyReformat({ busyMessageFormat: presetKey, [f]: text });
  };

  const handleToggleBusyReformat = async (newConfigPartial) => {
    try {
      setSavingBusyReformat(true);
      const updated = {
        ...busyReformatConfig,
        ...newConfigPartial
      };
      setBusyReformatConfig(updated);
      fetchCrmWaPreview(updated, crmDocType, crmSampleType);
      const res = await fetch(`/api/crm/whatsapp-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });
      if (res.ok) {
        const saved = await res.json();
        if (saved && saved.enableLedgerPdfSharing !== undefined) {
          setBusyReformatConfig(prev => ({
            ...prev,
            ...saved,
            enableLedgerPdfSharing: saved.enableLedgerPdfSharing,
            enableDigitalPassbook: saved.enableDigitalPassbook ?? prev.enableDigitalPassbook
          }));
        }
      }
    } catch (e) {
      toast.error('Error updating setting: ' + e.message);
    } finally {
      setSavingBusyReformat(false);
    }
  };

  const handleUploadCrmLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setCrmUploadingLogo(true);
      const fd = new FormData();
      fd.append('logo', file);
      const res = await fetch(`/api/crm/upload-invoice-logo`, {
        method: 'POST',
        body: fd
      });
      if (res.ok) {
        const data = await res.json();
        setBusyReformatConfig(prev => ({ ...prev, busyImageLogoUrl: data.logoUrl }));
        toast.success('Shop Logo uploaded successfully for invoice image overlay!');
      } else {
        toast.error('Failed to upload logo');
      }
    } catch (err) {
      toast.error('Upload error: ' + err.message);
    } finally {
      setCrmUploadingLogo(false);
    }
  };

  const handleUploadCrmBanner = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setCrmUploadingBanner(true);
      const fd = new FormData();
      fd.append('banner', file);
      const res = await fetch(`/api/crm/upload-invoice-banner`, {
        method: 'POST',
        body: fd
      });
      if (res.ok) {
        const data = await res.json();
        setBusyReformatConfig(prev => ({ ...prev, busyImageBannerUrl: data.bannerUrl }));
        toast.success('Promotional banner uploaded successfully!');
      } else {
        toast.error('Failed to upload banner');
      }
    } catch (err) {
      toast.error('Upload error: ' + err.message);
    } finally {
      setCrmUploadingBanner(false);
    }
  };

  async function handleFetchCrmImagePreview(overrideSampleType, overrideDocType, silent = false) {
    try {
      setCrmInvoiceImageLoading(true);
      const host = window.location.hostname;
      const sample = (typeof overrideSampleType === 'string') ? overrideSampleType : crmSampleType;
      const doc = (typeof overrideDocType === 'string') ? overrideDocType : crmDocType;

      if (doc === 'REMINDER' || sample === 'REMINDER_SAMPLE') {
        setCrmInvoiceImagePreviewUrl('');
        setCrmInvoiceImageLoading(false);
        return;
      }

      const q = new URLSearchParams({
        docType: doc,
        sampleType: sample,
        busyImageHeaderTitle: busyReformatConfig.busyImageHeaderTitle || '',
        busyImageHeaderSubtitle: busyReformatConfig.busyImageHeaderSubtitle || '',
        busyImageFooterText: busyReformatConfig.busyImageFooterText || '',
        busyImageFooterNote: busyReformatConfig.busyImageFooterNote || '',
        busyImageShowUpiQr: String(busyReformatConfig.busyImageShowUpiQr ?? true),
        busyImageShowStamp: String(busyReformatConfig.busyImageShowStamp ?? true),
        busyImageLogoUrl: busyReformatConfig.busyImageLogoUrl || '',
        busyImageBannerUrl: busyReformatConfig.busyImageBannerUrl || '',
        isPaidFull: sample === 'FULL_CASH' ? 'true' : 'false'
      });
      const res = await fetch(`/api/crm/preview-invoice-image?${q.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setCrmInvoiceImagePreviewUrl(`http://${host}:3001${data.imageUrl}?t=${Date.now()}`);
      } else {
        const err = await res.json();
        if (!silent) toast.error(err.error || 'Failed to generate preview image');
      }
    } catch (err) {
      if (!silent) toast.error('Preview generation error: ' + err.message);
    } finally {
      setCrmInvoiceImageLoading(false);
    }
  };

  // Auto-generate invoice preview image when simulation preview has image view enabled (Busy/Tally only)
  useEffect(() => {
    if (!isPfaCompany && crmShowImageInWaPreview && !crmInvoiceImagePreviewUrl && !crmInvoiceImageLoading && (activeTab === 'busy-integration' || activeTab === 'customizer')) {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      handleFetchCrmImagePreview(crmSampleType, crmDocType, true);
    }
  }, [crmShowImageInWaPreview, activeTab]);

  const fetchLocalIp = async () => {
    try {
      const res = await fetch(`/api/dashboards/settings/local-ip`);
      if (res.ok) {
        const data = await res.json();
        setLocalIp(data.ip || '');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchBusyLogs = async () => {
    try {
      const res = await fetch(`/api/crm/busy-logs`);
      if (res.ok) {
        const data = await res.json();
        setBusyLogs(data || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  async function fetchPassbookSamples() {
    setPassbookLoadingSamples(true);
    try {
      const res = await fetch(`/api/crm/passbook/sample-customers`);
      const d = await res.json();
      if (d.success && Array.isArray(d.samples)) {
        setPassbookSamples(d.samples);
        if (d.samples.length > 0 && !passbookTestPhone) {
          setPassbookTestPhone(d.samples[0].phone);
          handleGeneratePassbookTestLink(d.samples[0].phone);
        }
      }
    } catch  {} finally {
      setPassbookLoadingSamples(false);
    }
  };

  const handleGeneratePassbookTestLink = async (targetPhone, targetAccountCode) => {
    const phoneToUse = targetPhone || passbookTestPhone;
    if (!phoneToUse || !phoneToUse.trim()) {
      toast.error('Please enter a 10-digit mobile number');
      return;
    }
    const matchedSample = passbookSamples.find(s => s.phone === phoneToUse.trim());
    const accountCodeToUse = targetAccountCode || matchedSample?.accountCode;

    setPassbookTesting(true);
    setPassbookTestResult(null);
    setPassbookSendResult(null);
    try {
      const res = await fetch(`/api/crm/passbook/generate-test-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phoneToUse.trim(), accountCode: accountCodeToUse })
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        throw new Error(d.error || 'Failed to generate passbook link');
      }
      setPassbookTestResult(d);
    } catch (e) {
      toast.error('Error: ' + e.message);
    } finally {
      setPassbookTesting(false);
    }
  };

  const handleSendPassbookTestWa = async () => {
    if (!passbookTestPhone || !passbookTestPhone.trim()) {
      toast.error('Please enter a 10-digit mobile number');
      return;
    }
    setPassbookSendingWa(true);
    setPassbookSendResult(null);
    try {
      const res = await fetch(`/api/crm/passbook/send-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: passbookTestPhone.trim() })
      });
      const d = await res.json();
      if (!res.ok || !d.success) {
        throw new Error(d.error || 'Failed to send WhatsApp message');
      }
      setPassbookSendResult(d);
      if (d.dispatched) {
        toast.success('🎉 Passbook invitation message sent successfully via WhatsApp!');
      } else if (d.waWebUrl) {
        window.open(d.waWebUrl, '_blank');
      }
    } catch (e) {
      toast.error('Dispatch Error: ' + e.message);
    } finally {
      setPassbookSendingWa(false);
    }
  };

  const fetchPaymentSubmissions = async () => {
    try {
      setLoadingSubmissions(true);
      const res = await fetch('/api/crm/passbook/payment-submissions');
      const d = await res.json();
      if (d.success && Array.isArray(d.submissions)) {
        setPaymentSubmissions(d.submissions);
      }
    } catch (e) {
      console.warn('Failed to load payment submissions:', e);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const handleVerifySubmission = async (id) => {
    try {
      const res = await fetch(`/api/crm/passbook/payment-submissions/${id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'VERIFIED' })
      });
      const d = await res.json();
      if (d.success) {
        toast.success('UTR marked as verified in Busy ERP! पावती नोंदवली.');
        fetchPaymentSubmissions();
      } else {
        toast.error(d.error || 'Failed to verify');
      }
    } catch (e) {
      toast.error('Verification error: ' + e.message);
    }
  };

  const fetchRevocations = async () => {
    try {
      const res = await fetch('/api/crm/passbook/revocations');
      const d = await res.json();
      if (d.success && Array.isArray(d.revocations)) {
        setRevokedList(d.revocations);
      }
    } catch (e) {
      console.warn('Failed to load revocations:', e);
    }
  };

  const handleToggleRevokeCustomer = async (phoneOrToken, isCurrentlyRevoked) => {
    if (!phoneOrToken) return;
    setRevokingTarget(true);
    try {
      if (isCurrentlyRevoked) {
        const res = await fetch('/api/crm/passbook/unrevoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: phoneOrToken })
        });
        const d = await res.json();
        if (d.success) {
          toast.success('✅ Customer passbook link re-activated!');
          fetchRevocations();
        } else {
          toast.error(d.error || 'Failed to re-activate');
        }
      } else {
        const res = await fetch('/api/crm/passbook/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: phoneOrToken,
            reason: 'Merchant revoked access in CRM'
          })
        });
        const d = await res.json();
        if (d.success) {
          toast.success('🔒 Customer passbook link revoked / expired immediately!');
          fetchRevocations();
        } else {
          toast.error(d.error || 'Failed to revoke');
        }
      }
    } catch (e) {
      toast.error('Revocation error: ' + e.message);
    } finally {
      setRevokingTarget(false);
    }
  };

  async function fetchTunnelStatus() {
    try {
      const res = await fetch(`/api/crm/tunnel/status`);
      const d = await res.json();
      if (d.success) {
        setTunnelStatus(d);
        if (d.localtunnelSubdomain) setPermSubdomain(d.localtunnelSubdomain);
        if (d.cloudflareToken) setPermCfToken(d.cloudflareToken);
        if (d.configuredBaseUrl) {
          setPermCustomUrl(d.configuredBaseUrl);
          const match = d.configuredBaseUrl.match(/https?:\/\/([a-zA-Z0-9-]+)\.busysync\.in/i);
          if (match && match[1]) {
            setClientSubdomain(match[1]);
          }
        }

        // If not locked and not permanent, keep local preview synchronized
        if (d.publicUrl && !d.isLocked && !d.isPermanent) {
          if (!busyReformatConfig.busyPassbookBaseUrl || busyReformatConfig.busyPassbookBaseUrl.includes('localhost') || busyReformatConfig.busyPassbookBaseUrl.includes('trycloudflare')) {
            setBusyReformatConfig(prev => ({ ...prev, busyPassbookBaseUrl: d.publicUrl }));
          }
        } else if (d.configuredBaseUrl && d.isPermanent) {
          if (busyReformatConfig.busyPassbookBaseUrl !== d.configuredBaseUrl) {
            setBusyReformatConfig(prev => ({ ...prev, busyPassbookBaseUrl: d.configuredBaseUrl }));
          }
        }
      }
    } catch  {}
  };

  const handleTunnelAction = async (action, payload = {}) => {
    setTunnelOperating(true);
    try {
      const res = await fetch(`/api/crm/tunnel/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const d = await res.json();
      if (d.publicUrl) {
        setBusyReformatConfig(prev => ({ ...prev, busyPassbookBaseUrl: d.publicUrl }));
      }
      await fetchTunnelStatus();
    } catch (e) {
      toast.error('Tunnel Error: ' + e.message);
    } finally {
      setTunnelOperating(false);
    }
  };

  const handleSavePermanentTunnel = async (payload) => {
    setTunnelOperating(true);
    try {
      const res = await fetch(`/api/crm/tunnel/save-permanent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const d = await res.json();
      if (d.success) {
        if (d.setting?.busyPassbookBaseUrl) {
          setBusyReformatConfig(prev => ({
            ...prev,
            busyPassbookBaseUrl: d.setting.busyPassbookBaseUrl,
            busyPassbookTunnelType: d.setting.busyPassbookTunnelType,
            busyPassbookLockPermanent: d.setting.busyPassbookLockPermanent,
            busyCloudflareTunnelToken: d.setting.busyCloudflareTunnelToken,
            busyLocaltunnelSubdomain: d.setting.busyLocaltunnelSubdomain
          }));
        }
        await fetchTunnelStatus();
        toast.success('✅ Permanent Link active & saved!');
      } else {
        toast.error('Error: ' + (d.error || 'Failed to save permanent link'));
      }
    } catch (e) {
      toast.error('Error: ' + e.message);
    } finally {
      setTunnelOperating(false);
    }
  };

  // Fetch data based on tab
  useEffect(() => {
    if (activeTab === 'passbook') {
      fetchBusyReformatSettings();
      fetchPassbookStoreSettings();
      // eslint-disable-next-line react-hooks/exhaustive-deps
      fetchPassbookSamples();
      fetchTunnelStatus();
      fetchPaymentSubmissions();
      fetchRevocations();
      const interval = setInterval(fetchTunnelStatus, 4000);
      return () => clearInterval(interval);
    }
    else if (activeTab === 'reviews') fetchReviews();
    else if (activeTab === 'settings') {
      fetchTemplate();
      fetchBusyReformatSettings();
    }
    else if (activeTab === 'stock-alerts') fetchStockRules();
    else if (activeTab === 'chatbot') {
      fetchChatbotSettings();
      fetchChatbotNodes();
      fetchChatbotLogs();
    }
    else if (activeTab === 'busy-integration' || activeTab === 'customizer') fetchBusyIntegration();
  }, [activeTab, selectedCompany?.companyCode]);


  async function fetchStatus() {
    try {
      const res = await fetch(`/api/crm/whatsapp/status`);
      const data = await res.json();
      setStatus(data);
    } catch  {
      setStatus({ status: 'ERROR' });
    }
  };

  const fetchReviews = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/queue/sent`);
      setReviews(await res.json());
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const fetchBusyIntegration = async () => {
    try {
      const res = await fetch(`/api/crm/busy-integration`);
      const data = await res.json();
      setBusyIntegration(data);
    } catch (err) {
      console.error(err);
    }
  };

  const _handleGenerateApiKey = async () => {
    if (!window.confirm('Generating a new API key will invalidate the old one. Proceed?')) return;
    try {
      const res = await fetch(`/api/crm/busy-integration/generate`, { method: 'POST' });
      const data = await res.json();
      setBusyIntegration(prev => ({ ...prev, apiKey: data.apiKey }));
      setShowApiKey(true);
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate API Key.');
    }
  };

  const handleTestBusyIntegration = async () => {
    if (!testReceiver) {
      toast.error('Please enter a test mobile number.');
      return;
    }
    setTestBusyLoading(true);
    setTestBusyResult(null);
    try {
      let res;
      if (testMethod === 'GET') {
        const url = `/api/crm/busy-send?authToken=${encodeURIComponent(busyIntegration.apiKey)}&receiverId=${encodeURIComponent(testReceiver)}&messageText=${encodeURIComponent(testMsgText)}&docType=${encodeURIComponent(testDocType)}`;
        res = await fetch(url, {
          headers: { 'Accept': 'application/json' }
        });
      } else {
        res = await fetch(`/api/crm/busy-send`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({
            authToken: busyIntegration.apiKey,
            receiverId: testReceiver,
            messageText: testMsgText,
            docType: testDocType
          })
        });
      }
      let data = {};
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await res.json();
      } else {
        const textResp = await res.text();
        data = { success: res.ok, message: textResp };
      }
      setTestBusyResult({
        ok: res.ok && (data.success !== false),
        status: res.status,
        text: data.message || data.error || (res.ok ? 'Message dispatched to WhatsApp service successfully.' : 'Failed')
      });
      fetchBusyLogs();
    } catch (err) {
      setTestBusyResult({ ok: false, status: 'ERROR', text: err.message });
    } finally {
      setTestBusyLoading(false);
    }
  };

  const fetchTemplate = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/template`);
      setTemplate(await res.json());

      const fiRes = await fetch(`/api/crm/feedback-items`);
      if (fiRes.ok) {
        const fiData = await fiRes.json();
        setFeedbackItems(Array.isArray(fiData) ? fiData.map(f => f.itemCode) : []);
      }
      
      const gfRes = await fetch(`/api/crm/whatsapp-settings`);
      if (gfRes.ok) {
        const gfData = await gfRes.json();
        setGlobalFooter(gfData.messageFooter || '🚀 *Powered by BusySync*');
        if (gfData.isConsumerLocked !== undefined) {
          setBackendConsumerLocked(Boolean(gfData.isConsumerLocked));
        }
        setPartyLedgerTemplate(gfData.partyLedgerTemplate || '');
        setItemLedgerTemplate(gfData.itemLedgerTemplate || '');
        setPaymentReminderTemplate(gfData.paymentReminderTemplate || '');
        setUniversalPdfFooterText(gfData.universalPdfFooterText || 'Generated by BusySync | Enterprise Accounting & WhatsApp Automation');
        setAntiBanConfig(prev => ({
          ...prev,
          antiBanEnabled: gfData.antiBanEnabled ?? prev.antiBanEnabled,
          minDelaySeconds: gfData.minDelaySeconds !== undefined ? gfData.minDelaySeconds : 4,
          maxDelaySeconds: gfData.maxDelaySeconds !== undefined ? gfData.maxDelaySeconds : 14,
          workingHoursStart: gfData.workingHoursStart || prev.workingHoursStart,
          workingHoursEnd: gfData.workingHoursEnd || prev.workingHoursEnd,
          dailyCeilingLimit: gfData.dailyCeilingLimit || prev.dailyCeilingLimit,
          warmupEnabled: gfData.warmupEnabled ?? prev.warmupEnabled,
          warmupStartDate: gfData.warmupStartDate || prev.warmupStartDate,
          warmupCurrentDay: gfData.warmupCurrentDay || prev.warmupCurrentDay,
          warmupCustomCeiling: gfData.warmupCustomCeiling || prev.warmupCustomCeiling,
          humanSimulationEnabled: gfData.humanSimulationEnabled ?? prev.humanSimulationEnabled,
          typingDelayPerCharMs: gfData.typingDelayPerCharMs || prev.typingDelayPerCharMs,
          spintaxEnabled: gfData.spintaxEnabled ?? prev.spintaxEnabled,
          spintaxAiEnabled: gfData.spintaxAiEnabled ?? prev.spintaxAiEnabled,
          burstProtectionLimit: gfData.burstProtectionLimit || prev.burstProtectionLimit,
          burstCoolOffSeconds: gfData.burstCoolOffSeconds || prev.burstCoolOffSeconds,
          unsavedNumberDelayExtra: gfData.unsavedNumberDelayExtra !== undefined ? gfData.unsavedNumberDelayExtra : 4,
          autoCircuitBreaker: gfData.autoCircuitBreaker ?? prev.autoCircuitBreaker,
        }));
        await fetchWarmupStatus();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchWarmupStatus = async () => {
    try {
      const res = await fetch('/api/crm/anti-ban/warmup-status');
      if (res.ok) {
        const d = await res.json();
        if (d.success && d.warmup) {
          setWarmupStatus(d.warmup);
        }
      }
    } catch {}
  };

  const handleResetWarmup = async () => {
    if (!window.confirm('Reset warm-up to Day 1 (50 messages/day ceiling)? Do this only when you link a new WhatsApp number or new SIM.')) return;
    try {
      const res = await fetch('/api/crm/anti-ban/warmup-reset', { method: 'POST' });
      if (res.ok) {
        await fetchWarmupStatus();
        toast.success('Warm-up successfully reset to Day 1 (50 msgs limit).');
      }
    } catch (e) {
      toast.error('Failed to reset warmup: ' + e.message);
    }
  };

  const handleTestSpintax = async () => {
    try {
      setSpintaxTesting(true);
      const res = await fetch('/api/crm/anti-ban/spintax-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ template: spintaxTestInput, spintaxAiEnabled: antiBanConfig.spintaxAiEnabled !== false })
      });
      if (res.ok) {
        const d = await res.json();
        setSpintaxTestSamples(d.samples || []);
      }
    } catch (e) {
      toast.error('Spintax test error: ' + e.message);
    } finally {
      setSpintaxTesting(false);
    }
  };

  const saveTemplate = async () => {
    setSavingWaSettings(true);
    try {
      await Promise.all([
        fetch(`/api/crm/template`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: template.content, delayDays: template.delayDays })
        }),
        fetch(`/api/crm/feedback-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemCodes: feedbackItems })
        }),
        fetch(`/api/crm/whatsapp-settings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messageFooter: globalFooter,
            universalPdfFooterText,
            partyLedgerTemplate,
            itemLedgerTemplate,
            paymentReminderTemplate,
            ...antiBanConfig
          })
        })
      ]);
      toast.success('WhatsApp Suite Settings saved successfully!');
    } catch (e) {
      toast.error('Failed to save settings: ' + e.message);
    } finally {
      setSavingWaSettings(false);
    }
  };

  const fetchChatbotSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/chatbot-settings`);
      setChatbotSettings(await res.json());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchChatbotNodes = async () => {
    try {
      const res = await fetch(`/api/crm/chatbot-nodes`);
      if (res.ok) setChatbotNodes(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  const fetchChatbotLogs = async () => {
    try {
      const res = await fetch(`/api/crm/chatbot-logs`);
      if (res.ok) setChatbotLogs(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  const saveChatbotSettings = async () => {
    setLoading(true);
    try {
      await fetch(`/api/crm/chatbot-settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(chatbotSettings)
      });
      toast.success('Chatbot master settings saved successfully!');
    } catch  {
      toast.error('Failed to save chatbot settings.');
    }
    setLoading(false);
  };

  const handleOpenAddNode = (parentKey = '') => {
    setEditingNode(null);
    const siblings = chatbotNodes.filter(n => (n.parentKey || '') === (parentKey || ''));
    setNodeForm({
      title: '',
      triggerKey: '',
      parentKey: parentKey || '',
      actionType: parentKey ? 'CATALOGUE_ITEMS' : 'TEXT_REPLY',
      replyText: '',
      categoryTerms: '',
      sortOrder: siblings.length + 1,
      isActive: true
    });
    setShowNodeModal(true);
  };

  const handleOpenEditNode = (node) => {
    setEditingNode(node);
    setNodeForm({
      title: node.title || '',
      triggerKey: node.triggerKey || '',
      parentKey: node.parentKey || '',
      actionType: node.actionType || 'TEXT_REPLY',
      replyText: node.replyText || '',
      categoryTerms: node.categoryTerms || '',
      sortOrder: node.sortOrder || 0,
      isActive: node.isActive !== false
    });
    setShowNodeModal(true);
  };

  const handleSaveNode = async () => {
    if (!nodeForm.title || !nodeForm.triggerKey) {
      toast.error('Please fill in Node Title and Trigger Key');
      return;
    }
    try {
      if (editingNode) {
        await fetch(`/api/crm/chatbot-nodes/${editingNode.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(nodeForm)
        });
      } else {
        await fetch(`/api/crm/chatbot-nodes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(nodeForm)
        });
      }
      setShowNodeModal(false);
      fetchChatbotNodes();
    } catch (err) {
      toast.error('Failed to save chatbot node: ' + err.message);
    }
  };

  const handleDeleteNode = async (id) => {
    if (!confirm('Delete this chatbot node? Any nested sub-options will also be unlinked.')) return;
    try {
      await fetch(`/api/crm/chatbot-nodes/${id}`, { method: 'DELETE' });
      fetchChatbotNodes();
    } catch  {
      toast.error('Failed to delete node');
    }
  };

  const handleToggleNodeActive = async (node) => {
    try {
      await fetch(`/api/crm/chatbot-nodes/${node.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !node.isActive })
      });
      fetchChatbotNodes();
    } catch (err) {
      console.error(err);
    }
  };

  const handleResetDefaultNodes = async () => {
    if (!confirm('Reset all chatbot nodes back to default multi-level options? Any custom nodes will be removed.')) return;
    try {
      await fetch(`/api/crm/chatbot-nodes/reset`, { method: 'POST' });
      fetchChatbotNodes();
    } catch  {
      toast.error('Failed to reset chatbot nodes');
    }
  };

  const handleSimulateChat = async (inputMsgOverride = null) => {
    const textToSend = inputMsgOverride !== null ? inputMsgOverride : simInput;
    if (!textToSend.trim()) return;

    const newHistory = [...simHistory, { sender: 'user', text: textToSend }];
    setSimHistory(newHistory);
    if (inputMsgOverride === null) setSimInput('');
    setSimLoading(true);

    try {
      const res = await fetch(`/api/crm/chatbot-nodes/test-simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inputMsg: textToSend })
      });
      const data = await res.json();
      setSimHistory([...newHistory, { sender: 'bot', text: data.replyText || 'No reply generated' }]);
    } catch (err) {
      setSimHistory([...newHistory, { sender: 'bot', text: 'Error simulating bot reply: ' + err.message }]);
    } finally {
      setSimLoading(false);
    }
  };

  const handleOpenTestModal = (defaultKey = 'hi') => {
    setTestInputMsg(defaultKey);
    setTestResult(null);
    setShowTestModal(true);
  };

  const _handleSendTestWhatsAppBot = async () => {
    if (!testPhone.trim()) {
      toast.error('Please enter a target WhatsApp mobile number.');
      return;
    }
    setTestSending(true);
    setTestResult(null);
    try {
      const res = await fetch(`/api/crm/chatbot-nodes/test-send-whatsapp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: testPhone, inputMsg: testInputMsg })
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setTestResult({ success: false, message: data.error || 'Failed to dispatch test WhatsApp message.' });
      } else {
        setTestResult({ success: true, message: data.message, replyText: data.replyText });
      }
    } catch (err) {
      setTestResult({ success: false, message: 'Error: ' + err.message });
    } finally {
      setTestSending(false);
    }
  };



  const fetchStockRules = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/stock-alerts`);
      if (res.ok) setStockRules(await res.json());
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  const fetchItemGroups = async () => {
    try {
      const res = await fetch(`/api/crm/item-groups`);
      if (res.ok) setItemGroups(await res.json());
    } catch (err) {
      console.error(err);
    }
  };

  const fetchStockPresets = async () => {
    try {
      const res = await fetch(`/api/crm/stock-alerts/presets`);
      if (res.ok) {
        const presets = await res.json();
        setStockPresets(presets);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const openRuleLogs = async (rule) => {
    setLogsRule(rule);
    setShowLogsModal(true);
    setLoadingLogs(true);
    try {
      const res = await fetch(`/api/crm/stock-alerts/${rule.id}/logs`);
      if (res.ok) setRuleLogs(await res.json());
      else setRuleLogs([]);
    } catch (err) {
      console.error(err);
      setRuleLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleOpenNewRule = () => {
    setEditRuleId(null);
    const defaultTemplate = (stockPresets && stockPresets[0]?.template) || `📢 *Daily Stock Report: {{ruleName}}*
📅 Date: {{date}}

📊 *Stock Health Summary:*
• Total Products: {{totalItems}}
• Safe Stock: {{healthyCount}}
• Low Stock (Warning): {{lowStockCount}}
• Out of Stock (Zero): {{outOfStockCount}}

⚠️ *Low Stock Items (≤ {{stockThreshold}}):*
{{itemsSummaryTable}}

📎 Detailed stock ledger report is attached.
_Sent automatically via BusySync._`;

    setNewRule({
      name: 'Daily Evening Stock Report',
      whatsappNumber: '',
      interval: 'DAILY',
      scheduleTime: '20:30',
      triggerCondition: 'ALL',
      stockThreshold: 10,
      dispatchMode: 'CONSOLIDATED',
      selectedGroup: 'ALL_GROUPS',
      language: 'MARATHI',
      recipientRole: 'OWNER',
      includeHealthSummary: true,
      messageTemplate: defaultTemplate,
      attachPdf: true,
      dataDuration: 'ALL',
      dateFrom: '',
      dateTo: '',
      itemCodes: []
    });
    setShowRuleModal(true);
  };

  const handleEditRule = (rule) => {
    setEditRuleId(rule.id);
    setNewRule({
      name: rule.name || '',
      whatsappNumber: rule.whatsappNumber || '',
      interval: rule.interval || 'DAILY',
      scheduleTime: rule.scheduleTime || '20:30',
      triggerCondition: rule.triggerCondition || 'ALL',
      stockThreshold: rule.stockThreshold !== undefined ? rule.stockThreshold : 10,
      dispatchMode: rule.dispatchMode || 'CONSOLIDATED',
      selectedGroup: rule.selectedGroup || 'ALL_GROUPS',
      language: rule.language || 'MARATHI',
      recipientRole: rule.recipientRole || 'OWNER',
      includeHealthSummary: rule.includeHealthSummary !== false,
      messageTemplate: rule.messageTemplate || '',
      attachPdf: rule.attachPdf !== false,
      dataDuration: rule.dataDuration || 'ALL',
      dateFrom: rule.dateFrom ? new Date(rule.dateFrom).toISOString().split('T')[0] : '',
      dateTo: rule.dateTo ? new Date(rule.dateTo).toISOString().split('T')[0] : '',
      itemCodes: rule.items ? rule.items.map(i => i.itemCode) : []
    });
    setShowRuleModal(true);
  };

  const createStockRule = async () => {
    if (!newRule.name || !newRule.whatsappNumber) {
      toast.error('Please fill in Rule Name and WhatsApp Mobile Number');
      return;
    }
    try {
      if (editRuleId) {
        const res = await fetch(`/api/crm/stock-alerts/${editRuleId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newRule)
        });
        if (res.ok) toast.success('Stock Alert Rule updated successfully!');
      } else {
        const res = await fetch(`/api/crm/stock-alerts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newRule)
        });
        if (res.ok) toast.success('Stock Alert Rule created successfully!');
      }
      setShowRuleModal(false);
      fetchStockRules();
    } catch (err) {
      toast.error(`Error saving rule: ${err.message}`);
    }
  };

  const deleteStockRule = async (id) => {
    if (!confirm('Delete this stock alert rule?')) return;
    try {
      await fetch(`/api/crm/stock-alerts/${id}`, { method: 'DELETE' });
      toast.success('Stock Alert Rule deleted');
      fetchStockRules();
    } catch (err) {
      toast.error(`Error deleting rule: ${err.message}`);
    }
  };

  const toggleStockRule = async (id, isActive) => {
    try {
      await fetch(`/api/crm/stock-alerts/${id}/toggle`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !isActive })
      });
      fetchStockRules();
    } catch (err) {
      console.error(err);
    }
  };

  const sendNowStockRule = async (id) => {
    if (!confirm('Trigger this alert right now? WhatsApp notification and PDF digest will be dispatched.')) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/stock-alerts/${id}/send-now`, { method: 'POST' });
      const data = await res.json();
      if (data.error) toast.error(`Error: ${data.error}`);
      else toast.success(data.message || 'Stock Alert dispatched successfully!');
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    }
    setLoading(false);
    fetchStockRules();
  };

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* Modern Page Header */}
      <div className="page-header" style={{ 
        display: 'flex',
        flexWrap: 'wrap', 
        gap: '1rem', 
        alignItems: 'center', 
        justifyContent: 'space-between', 
        marginBottom: '1.5rem',
        padding: '1.25rem 1.5rem',
        background: 'var(--bg-secondary)',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-subtle)',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <h1 className="page-title" style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
              WhatsApp Suite
            </h1>
              <span style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                padding: '0.15rem 0.55rem',
                borderRadius: '99px',
                background: isConnected ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                color: isConnected ? '#10b981' : '#f59e0b',
                border: `1px solid ${isConnected ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`
              }}>
                {isConnected ? 'Live Hub' : 'Standby'}
              </span>
            </div>
            <p className="page-subtitle" style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Central WhatsApp Gateway • Busy ERP Billing Engine • Customizer Studio • AI Automations • Anti-Ban Shield
            </p>
          </div>

        {/* Action Header Status Badge & Quick Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.55rem',
            padding: '0.45rem 0.95rem',
            borderRadius: '99px',
            fontSize: '0.82rem',
            fontWeight: 600,
            background: isConnected ? 'rgba(16, 185, 129, 0.12)' : isQrReady ? 'rgba(245, 158, 11, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            color: isConnected ? 'var(--accent-success)' : isQrReady ? 'var(--accent-warning)' : 'var(--accent-danger)',
            border: `1px solid ${isConnected ? 'rgba(16, 185, 129, 0.3)' : isQrReady ? 'rgba(245, 158, 11, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
            boxShadow: isConnected ? '0 0 12px rgba(16, 185, 129, 0.15)' : 'none'
          }}>
            <span style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: 'currentColor',
              boxShadow: isConnected ? '0 0 8px #10b981' : 'none'
            }} />
            <span>
              {isConnected 
                ? (status.user ? `Connected (${status.user.replace('@s.whatsapp.net', '')})` : 'Connected')
                : isQrReady ? 'Scan QR Code' : 'Gateway Offline'}
            </span>
          </div>

          <button
            onClick={fetchStatus}
            title="Refresh WhatsApp Status"
            style={{
              background: 'var(--bg-tertiary)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--glass-border)',
              padding: '0.45rem 0.75rem',
              fontSize: '0.8rem',
              borderRadius: '0.55rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              transition: 'all 0.15s ease'
            }}
          >
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>

          {isConnected && (
            <button 
              onClick={handleLogout}
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                color: 'var(--accent-danger)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                padding: '0.45rem 0.95rem',
                fontSize: '0.8rem',
                borderRadius: '0.55rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                transition: 'all 0.15s ease'
              }}
            >
              <Power size={13} /> Disconnect
            </button>
          )}
        </div>

      </div>

      {/* 4-Card Executive Overview KPI Grid */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(255px, 1fr))', 
        gap: '1rem', 
        marginBottom: '1.5rem' 
      }}>
        
        {/* Card 1: Connection & Gateway */}
        <div 
          onClick={() => {
            handleSelectPrimaryTab('gateway');
            const el = document.getElementById('main-suite-tabs');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="stat-card" 
          style={{
            background: 'var(--bg-secondary)',
            border: primaryTab === 'gateway' ? '1px solid #10b981' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.15rem 1.25rem',
            borderLeft: `4px solid ${isConnected ? '#10b981' : isQrReady ? '#f59e0b' : '#ef4444'}`,
            cursor: 'pointer',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            boxShadow: primaryTab === 'gateway' ? '0 0 16px rgba(16, 185, 129, 0.18)' : 'var(--shadow-sm)'
          }}
          title="Click to view WhatsApp Gateway & QR Code"
        >
          <div className={`stat-icon ${isConnected ? 'green' : isQrReady ? 'amber' : 'red'}`}>
            <Smartphone size={22} />
          </div>
          <div className="stat-body">
            <span className="stat-label">WhatsApp Gateway</span>
            <span className="stat-value" style={{ 
              color: isConnected ? '#10b981' : isQrReady ? '#f59e0b' : '#ef4444',
              fontSize: '1.08rem',
              fontWeight: 700,
              lineHeight: 1.25
            }}>
              {isConnected ? 'Connected & Live' : (isQrReady ? 'Scan QR Code' : 'WhatsApp Disconnected')}
            </span>
            <span className="stat-meta">
              {isConnected 
                ? (status.user ? `+${status.user.replace('@s.whatsapp.net', '')}` : 'WhatsApp Connected')
                : 'WhatsApp Waiting to Connect'}
            </span>
          </div>
        </div>

        {/* Card 2: Customizer & Send Mode */}
        <div 
          onClick={() => {
            handleSelectPrimaryTab('customizer');
            const el = document.getElementById('main-suite-tabs');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="stat-card" 
          style={{
            background: 'var(--bg-secondary)',
            border: primaryTab === 'customizer' ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.15rem 1.25rem',
            borderLeft: '4px solid var(--accent-primary)',
            cursor: 'pointer',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            boxShadow: primaryTab === 'customizer' ? '0 0 16px rgba(59, 130, 246, 0.18)' : 'var(--shadow-sm)'
          }}
          title="Click to open Invoice & Message Customizer Studio"
        >
          <div className="stat-icon blue">
            <SlidersHorizontal size={22} />
          </div>
          <div className="stat-body">
            <span className="stat-label">{isPfaCompany ? 'AdvPACK Message & Bill Studio' : 'Invoice & Bill Studio'}</span>
            <span className="stat-value" style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.25 }}>
              {isPfaCompany
                ? '📸 HD Photo & PDF Studio'
                : (busyReformatConfig.busyReformatEnabled 
                    ? (busyReformatConfig.busySendDirectImage ? '📸 HD Photo Slip' : '📄 PDF Document')
                    : 'Raw Standard')}
            </span>
            <span className="stat-meta" style={{ lineHeight: 1.35 }}>
              {isPfaCompany
                ? 'PFA Series Templates • Photo Overlays • UPI'
                : `${busyReformatConfig.busyLanguage === 'mr' ? 'Marathi Format' : 'English Format'} • ${busyReformatConfig.busyIncludeQr ? 'UPI QR Active' : 'No UPI'}`}
            </span>
          </div>
        </div>

        {/* Card 3: Message Template & Anti-Ban */}
        <div 
          onClick={() => {
            handleSelectPrimaryTab('settings');
            const el = document.getElementById('main-suite-tabs');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="stat-card" 
          style={{
            background: 'var(--bg-secondary)',
            border: primaryTab === 'settings' ? '1px solid #8b5cf6' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.15rem 1.25rem',
            borderLeft: '4px solid #8b5cf6',
            cursor: 'pointer',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            boxShadow: primaryTab === 'settings' ? '0 0 16px rgba(139, 92, 246, 0.18)' : 'var(--shadow-sm)'
          }}
          title="Click to open Message Templates & Safe Speed Settings"
        >
          <div className="stat-icon purple">
            <ShieldCheck size={22} />
          </div>
          <div className="stat-body">
            <span className="stat-label">WhatsApp Safety Mode</span>
            <span className="stat-value" style={{ fontSize: '1.08rem', fontWeight: 700, color: '#a78bfa', lineHeight: 1.25 }}>
              Safe Sending Active
            </span>
            <span className="stat-meta" style={{ lineHeight: 1.35 }}>
              15s–45s Natural Delay • Safe Speed
            </span>
          </div>
        </div>

        {/* Card 4: AI Automations & Alerts */}
        <div 
          onClick={() => {
            handleSelectPrimaryTab('automation');
            const el = document.getElementById('main-suite-tabs');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="stat-card" 
          style={{
            background: 'var(--bg-secondary)',
            border: primaryTab === 'automation' ? '1px solid #0ea5e9' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.15rem 1.25rem',
            borderLeft: '4px solid #0ea5e9',
            cursor: 'pointer',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
            boxShadow: primaryTab === 'automation' ? '0 0 16px rgba(14, 165, 233, 0.18)' : 'var(--shadow-sm)'
          }}
          title="Click to open AI Automations, Bots & Alerts"
        >
          <div className="stat-icon sky">
            <Bot size={22} />
          </div>
          <div className="stat-body">
            <span className="stat-label">AI Automations</span>
            <span className="stat-value" style={{ fontSize: '1.08rem', fontWeight: 700, color: '#38bdf8', lineHeight: 1.25 }}>
              {stockRules.filter(r => r.isActive).length + (chatbotSettings.isActive ? 1 : 0)} Active
            </span>
            <span className="stat-meta" style={{ lineHeight: 1.35 }}>
              {stockRules.length} Stock Rules • Credit & Closing Alarms
            </span>
          </div>
        </div>

      </div>

      {/* Main Content Card with Segmented Navigation Bar */}
      <div id="main-suite-tabs" className="content-card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        overflow: 'hidden',
        boxShadow: 'var(--shadow-sm)'
      }}>
        
        {/* Card Header Toolbar: Decluttered 5 Core Modules */}
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.75rem',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.9rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-tertiary)'
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
            {[
              { 
                id: 'gateway', 
                label: 'Connection & QR', 
                icon: <Smartphone size={16} />,
                badge: isConnected ? 'Live' : 'Scan QR',
                badgeColor: isConnected ? '#10b981' : '#f59e0b'
              },
              { 
                id: 'customizer', 
                label: 'Customizer Studio', 
                icon: <SlidersHorizontal size={16} />,
                badge: busyReformatConfig.busyReformatEnabled ? 'Active' : null,
                badgeColor: '#10b981'
              },
              { 
                id: 'passbook', 
                label: 'Passbook & Ads', 
                icon: <Receipt size={16} />,
                badge: busyReformatConfig.busyIncludePassbook !== false ? 'Live' : null,
                badgeColor: '#0ea5e9'
              },
              { 
                id: 'automation', 
                label: 'AI Automations', 
                icon: <Bot size={16} />,
                badge: `${stockRules.length + (chatbotSettings.isActive ? 1 : 0)} Rules`,
                badgeColor: '#8b5cf6'
              },
              { 
                id: 'settings', 
                label: 'Message Template', 
                icon: <FileText size={16} />,
                badge: 'Templates',
                badgeColor: '#10b981'
              },
            ].map(tab => {
              const isSelected = primaryTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleSelectPrimaryTab(tab.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.55rem 1.1rem',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.84rem',
                    fontWeight: isSelected ? 700 : 500,
                    color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                    background: isSelected 
                      ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' 
                      : 'var(--bg-secondary)',
                    border: isSelected ? '1px solid #10b981' : '1px solid var(--border-subtle)',
                    cursor: 'pointer',
                    boxShadow: isSelected ? '0 4px 14px rgba(16, 185, 129, 0.3)' : 'none',
                    transition: 'all 0.18s cubic-bezier(0.4, 0, 0.2, 1)'
                  }}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span style={{
                      fontSize: '0.64rem',
                      padding: '0.12rem 0.5rem',
                      borderRadius: '99px',
                      background: isSelected ? 'rgba(255,255,255,0.22)' : `${tab.badgeColor}22`,
                      color: isSelected ? '#ffffff' : tab.badgeColor,
                      fontWeight: 700,
                      border: isSelected ? 'none' : `1px solid ${tab.badgeColor}40`
                    }}>
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* 🌿 Secondary Contextual Sub-Tab Strip 🌿 */}
        {primaryTab === 'passbook' && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.75rem 1.5rem',
            background: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--border-subtle)',
            flexWrap: 'wrap'
          }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginRight: '0.35rem' }}>
              Passbook Suite:
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('passbook')}
              className={`btn btn-sm ${activeTab === 'passbook' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: '99px' }}
            >
              <Receipt size={14} />
              <span>Digital Customer Passbook</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('adsense')}
              className={`btn btn-sm ${activeTab === 'adsense' ? 'btn-primary' : 'btn-ghost'}`}
              style={{ borderRadius: '99px' }}
            >
              <Megaphone size={14} />
              <span>AdSense Sponsor Ads</span>
            </button>
          </div>
        )}

        {primaryTab === 'automation' && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.75rem 1.5rem',
            background: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--border-subtle)',
            flexWrap: 'wrap'
          }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginRight: '0.35rem' }}>
              AI Automations:
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('stock-alerts')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.38rem 0.9rem',
                borderRadius: '99px',
                fontSize: '0.79rem',
                fontWeight: 700,
                background: activeTab === 'stock-alerts' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'stock-alerts' ? '#fff' : 'var(--text-secondary)',
                border: activeTab === 'stock-alerts' ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <BellRing size={14} />
              <span>🔔 Auto Stock Alerts ({stockRules.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('credit-breach')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.38rem 0.9rem',
                borderRadius: '99px',
                fontSize: '0.79rem',
                fontWeight: 700,
                background: activeTab === 'credit-breach' ? '#ef4444' : 'transparent',
                color: activeTab === 'credit-breach' ? '#fff' : 'var(--text-secondary)',
                border: activeTab === 'credit-breach' ? '1px solid #ef4444' : '1px solid var(--border-subtle)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <AlertTriangle size={14} />
              <span>🚨 Credit Alerts</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('daily-closing')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.38rem 0.9rem',
                borderRadius: '99px',
                fontSize: '0.79rem',
                fontWeight: 700,
                background: activeTab === 'daily-closing' ? '#8b5cf6' : 'transparent',
                color: activeTab === 'daily-closing' ? '#fff' : 'var(--text-secondary)',
                border: activeTab === 'daily-closing' ? '1px solid #8b5cf6' : '1px solid var(--border-subtle)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <Moon size={14} />
              <span>🌙 Daily Closing</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chatbot')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.38rem 0.9rem',
                borderRadius: '99px',
                fontSize: '0.79rem',
                fontWeight: 700,
                background: activeTab === 'chatbot' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'chatbot' ? '#fff' : 'var(--text-secondary)',
                border: activeTab === 'chatbot' ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <Bot size={14} />
              <span>💬 WA Bot</span>
            </button>
            <a
              href="/feedback"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.38rem 0.9rem',
                borderRadius: '99px',
                fontSize: '0.79rem',
                fontWeight: 600,
                background: 'rgba(245, 158, 11, 0.08)',
                color: '#f59e0b',
                border: '1px solid rgba(245, 158, 11, 0.25)',
                textDecoration: 'none',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                marginLeft: 'auto'
              }}
              title="Open full dedicated Customer Review & Feedback System"
            >
              <Star size={13} fill="#f59e0b" color="#f59e0b" />
              <span>Customer Reviews ↗</span>
            </a>
          </div>
        )}

        {primaryTab === 'customizer' && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            padding: '0.75rem 1.5rem',
            background: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--glass-border)',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginRight: '0.35rem' }}>
                {isPfaCompany ? 'AdvPACK Studio:' : 'Studio Sections:'}
              </span>
              {(isPfaCompany ? [
                { id: 'pfa-section-rules', label: '📡 Series & Format Rules', color: '#10b981' },
                { id: 'pfa-section-templates', label: '✍️ Templates & UPI', color: '#8b5cf6' },
                { id: 'pfa-section-overlays', label: '🖼️ HD Photo & Ad Banner', color: '#3b82f6' },
                { id: 'pfa-section-simulator', label: '📱 Live PFA Simulator', color: '#0ea5e9' }
              ] : [
                { id: 'section-templates', label: '✍️ Message Templates (6)', color: '#10b981' },
                { id: 'section-overlays', label: '🖼️ Image & Logo Overlays', color: '#3b82f6' },
                { id: 'section-test-logs', label: '🧪 Test & Audit Logs', color: '#0ea5e9' }
              ]).map(sec => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    const el = document.getElementById(sec.id);
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.32rem 0.8rem',
                    borderRadius: '99px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    background: `${sec.color}1e`,
                    color: sec.color,
                    border: `1px solid ${sec.color}4d`,
                    cursor: 'pointer'
                  }}
                >
                  <span>{sec.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}



        {/* Tab 1: WhatsApp Gateway & QR Connection */}
        {activeTab === 'whatsapp' && (
          <CrmGatewayTab
            status={status}
            isConnected={isConnected}
            isQrReady={isQrReady}
            reconnecting={reconnecting}
            handleReconnect={handleReconnect}
            handleLogout={handleLogout}
            fetchStatus={fetchStatus}
            busyReformatConfig={busyReformatConfig}
            quickTestPhone={quickTestPhone}
            setQuickTestPhone={setQuickTestPhone}
            handleQuickTestMessage={handleQuickTestMessage}
            quickTestStatus={quickTestStatus}
            showDiagnostics={showDiagnostics}
            setShowDiagnostics={setShowDiagnostics}
          />
        )}

        {/* Tab: Digital Customer Passbook Customization & Live Testing */}
        {activeTab === 'passbook' && (
          <div style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* ── 1. System UI 4-Card Overview KPI Grid ── */}
            <div style={{ 
              display: 'grid', 
              gridTemplateColumns: 'repeat(auto-fit, minmax(255px, 1fr))', 
              gap: '1rem' 
            }}>
              
              {/* Card 1: Portal Connectivity & Live URL */}
              <div className="stat-card" style={{ cursor: 'default' }}>
                <div className={`stat-icon ${tunnelStatus.isPermanent ? 'green' : tunnelStatus.running ? 'amber' : 'sky'}`}>
                  <Globe size={22} />
                </div>
                <div className="stat-body">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                    <span className="stat-label">Online Link Status</span>
                    {tunnelStatus.isPermanent ? (
                      <span className="badge badge-green" style={{ fontSize: '0.62rem' }}>Permanent</span>
                    ) : tunnelStatus.running ? (
                      <span className="badge badge-amber" style={{ fontSize: '0.62rem' }}>Quick (24h)</span>
                    ) : tunnelStatus.starting ? (
                      <span className="badge badge-sky" style={{ fontSize: '0.62rem' }}>Connecting</span>
                    ) : (
                      <span className="badge badge-red" style={{ fontSize: '0.62rem' }}>Offline</span>
                    )}
                  </div>
                  <span className="stat-value" style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {tunnelStatus.publicUrl ? (
                      <span style={{ fontSize: '0.86rem', color: 'var(--accent-primary)', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                        {tunnelStatus.publicUrl.replace('https://', '')}
                      </span>
                    ) : (
                      'Shop Wi-Fi Only'
                    )}
                  </span>
                  <div className="stat-meta" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>{tunnelStatus.publicUrl ? 'Public Web Link Active' : 'Set up *.busysync.in'}</span>
                    {tunnelStatus.publicUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(tunnelStatus.publicUrl);
                          setTunnelCopied(true);
                          setTimeout(() => setTunnelCopied(false), 2000);
                        }}
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '0.1rem 0.35rem', fontSize: '0.68rem', height: 'auto' }}
                      >
                        {tunnelCopied ? <Check size={11} color="var(--accent-success)" /> : <Copy size={11} />}
                        <span>{tunnelCopied ? 'Copied' : 'Copy'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Card 2: Passbook Link in Bills */}
              <div className="stat-card" style={{ cursor: 'default' }}>
                <div className="stat-icon green">
                  <Smartphone size={22} />
                </div>
                <div className="stat-body">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="stat-label">Passbook Link in Bills</span>
                    <input
                      type="checkbox"
                      checked={busyReformatConfig.enableDigitalPassbook !== false}
                      onChange={(e) => handleToggleBusyReformat({ enableDigitalPassbook: e.target.checked })}
                      style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                      title="Toggle passbook link inclusion in WhatsApp bills"
                    />
                  </div>
                  <span className="stat-value" style={{ 
                    fontSize: '1.15rem', 
                    fontWeight: 700, 
                    color: busyReformatConfig.enableDigitalPassbook !== false ? 'var(--accent-success)' : 'var(--text-tertiary)' 
                  }}>
                    {busyReformatConfig.enableDigitalPassbook !== false ? 'Enabled in Bills' : 'Disabled'}
                  </span>
                  <span className="stat-meta">
                    Auto-sends magic link in customer WhatsApp messages
                  </span>
                </div>
              </div>

              {/* Card 3: Account Ledger PDF */}
              <div className="stat-card" style={{ cursor: 'default' }}>
                <div className="stat-icon blue">
                  <FileText size={22} />
                </div>
                <div className="stat-body">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="stat-label">Detailed Ledger PDF</span>
                    <input
                      type="checkbox"
                      checked={busyReformatConfig.enableLedgerPdfSharing !== false}
                      onChange={(e) => {
                        const val = e.target.checked;
                        handleToggleBusyReformat({ enableLedgerPdfSharing: val });
                        fetchCrmWaPreview({ ...busyReformatConfig, enableLedgerPdfSharing: val }, crmDocType);
                      }}
                      style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                      title="Enable or disable Detailed Account Ledger PDF link & attachment in WhatsApp messages"
                    />
                  </div>
                  <span className="stat-value" style={{ 
                    fontSize: '1.15rem', 
                    fontWeight: 700, 
                    color: busyReformatConfig.enableLedgerPdfSharing !== false ? 'var(--accent-primary)' : 'var(--text-tertiary)' 
                  }}>
                    {busyReformatConfig.enableLedgerPdfSharing !== false ? 'Enabled' : 'Disabled'}
                  </span>
                  <span className="stat-meta">
                    {busyReformatConfig.enableLedgerPdfSharing !== false 
                      ? '📄 Detailed Account Ledger PDF active in messages' 
                      : '🚫 PDF link excluded (Passbook link only)'}
                  </span>
                </div>
              </div>

              {/* Card 4: Portal & Tunnel Settings Button */}
              <div className="stat-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '0.6rem', padding: '1rem 1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div className="stat-icon purple" style={{ width: '38px', height: '38px', minWidth: '38px' }}>
                    <Settings size={18} />
                  </div>
                  <div>
                    <span className="stat-label" style={{ display: 'block', fontSize: '0.78rem' }}>Online Link Settings</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Website Link, UPI &amp; Setup Guide</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPassbookSettingsModal(true)}
                  className="btn btn-secondary btn-sm"
                  style={{ width: '100%', fontWeight: 700, gap: '0.45rem' }}
                >
                  <Settings size={14} color="var(--accent-primary)" />
                  <span>Passbook &amp; Online Link Settings</span>
                </button>
              </div>

            </div>

            {/* ── 2. Passbook Store Display Customization (Shop Owner Sole Control) ── */}
            <div className="content-card" style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)' }}>
              <div className="content-card-header" style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.8rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <div className="stat-icon green" style={{ width: '36px', height: '36px', minWidth: '36px' }}>
                    <SlidersHorizontal size={18} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        Shop Storefront &amp; Product List Settings
                      </h3>
                      <span className="badge badge-green" style={{ fontSize: '0.62rem', fontWeight: 800, textTransform: 'uppercase' }}>
                        Shop Owner Control Only
                      </span>
                    </div>
                    <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                      Control what your customers can see in their mobile passbook (passbook.busysync.in). Hidden fields cannot be toggled by customers.
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {passbookStoreDirty && (
                    <span className="badge badge-amber" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                      Unsaved Changes
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => updatePassbookConfig({ ...DEFAULT_PASSBOOK_STORE_CONFIG })}
                    className="btn btn-ghost btn-sm"
                    style={{ fontWeight: 700, gap: '0.35rem', padding: '0.45rem 0.75rem' }}
                    title="Restore default Mini-Store & Passbook display settings"
                  >
                    <RefreshCw size={13} />
                    <span>Reset Defaults</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSavePassbookStoreConfig()}
                    disabled={savingPassbookStoreConfig}
                    className="btn btn-primary btn-sm"
                    style={{ fontWeight: 800, gap: '0.4rem', padding: '0.45rem 1rem' }}
                  >
                    {savingPassbookStoreConfig ? <RefreshCw size={13} className="spinning" /> : <CheckCircle2 size={14} />}
                    <span>{savingPassbookStoreConfig ? 'Saving...' : 'Save & Update Customer App'}</span>
                  </button>
                </div>
              </div>

              <div className="content-card-body" style={{ padding: '1.25rem 1.5rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
                  {/* Left Controls */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    
                    {/* Control 1: Item Code & Brand/Mfg Visibility */}
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Tag size={15} style={{ color: 'var(--accent-primary)' }} />
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Product Code &amp; Brand Tag
                          </span>
                        </div>
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: passbookStoreConfig.showItemCode ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                          {passbookStoreConfig.showItemCode ? 'CODE VISIBLE' : 'CODE HIDDEN'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', margin: '0 0 0.55rem 0' }}>
                        Show or hide product code number and company brand badge on customer product cards.
                      </p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.55rem' }}>
                        <button
                          type="button"
                          onClick={() => updatePassbookConfig({ showItemCode: true })}
                          style={{
                            padding: '0.45rem',
                            borderRadius: 'var(--radius-sm)',
                            border: `1.5px solid ${passbookStoreConfig.showItemCode ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                            background: passbookStoreConfig.showItemCode ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
                            color: passbookStoreConfig.showItemCode ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            cursor: 'pointer'
                          }}
                        >
                          {passbookStoreConfig.showItemCode ? '✓ ' : ''}Show Item Code
                        </button>
                        <button
                          type="button"
                          onClick={() => updatePassbookConfig({ showItemCode: false })}
                          style={{
                            padding: '0.45rem',
                            borderRadius: 'var(--radius-sm)',
                            border: `1.5px solid ${!passbookStoreConfig.showItemCode ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                            background: !passbookStoreConfig.showItemCode ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
                            color: !passbookStoreConfig.showItemCode ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            cursor: 'pointer'
                          }}
                        >
                          {!passbookStoreConfig.showItemCode ? '✓ ' : ''}Hide Item Code
                        </button>
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.75rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={!!passbookStoreConfig.showManufacturer}
                          onChange={(e) => updatePassbookConfig({ showManufacturer: e.target.checked })}
                          style={{ cursor: 'pointer' }}
                        />
                        <span>Show Brand / Manufacturer Badge (e.g. Bayer, Syngenta, IFFCO)</span>
                      </label>
                    </div>

                    {/* Control 2: Stock Quantity Display */}
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Store size={15} style={{ color: 'var(--accent-success)' }} />
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Stock Quantity Display
                          </span>
                        </div>
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--accent-success)' }}>
                          {passbookStoreConfig.stockDisplay === 'EXACT' ? 'EXACT QUANTITY' : passbookStoreConfig.stockDisplay === 'BADGE_ONLY' ? 'BADGE ONLY' : 'HIDDEN'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', margin: '0 0 0.55rem 0' }}>
                        Choose whether customers see exact numerical balance, a simple &quot;In Stock&quot; badge, or no stock indicator.
                      </p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem' }}>
                        {[
                          { key: 'EXACT', label: 'Exact Quantity' },
                          { key: 'BADGE_ONLY', label: 'Badge Only' },
                          { key: 'HIDDEN', label: 'Hide Stock' }
                        ].map(opt => {
                          const active = passbookStoreConfig.stockDisplay === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => updatePassbookConfig({ stockDisplay: opt.key })}
                              style={{
                                padding: '0.45rem 0.2rem',
                                borderRadius: 'var(--radius-sm)',
                                border: `1.5px solid ${active ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                                background: active ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
                                color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                fontWeight: 700,
                                fontSize: '0.72rem',
                                cursor: 'pointer',
                                textAlign: 'center'
                              }}
                            >
                              {active ? '✓ ' : ''}{opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Control 3: Price Display */}
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Banknote size={15} style={{ color: 'var(--accent-warning)' }} />
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Price &amp; Discounts Display
                          </span>
                        </div>
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--accent-warning)' }}>
                          {passbookStoreConfig.priceDisplay === 'FULL' ? 'FULL (MRP + SALE + OFF)' : passbookStoreConfig.priceDisplay === 'SALE_ONLY' ? 'SALE PRICE ONLY' : 'CONTACT FOR PRICE'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', margin: '0 0 0.55rem 0' }}>
                        Show standard MRP strikethrough &amp; discount %, only final sale price, or hide prices for wholesale enquiry.
                      </p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem', marginBottom: '0.55rem' }}>
                        {[
                          { key: 'FULL', label: 'Full Price' },
                          { key: 'SALE_ONLY', label: 'Sale Only' },
                          { key: 'ON_REQUEST', label: 'On Request' }
                        ].map(opt => {
                          const active = passbookStoreConfig.priceDisplay === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => updatePassbookConfig({ priceDisplay: opt.key })}
                              style={{
                                padding: '0.45rem 0.2rem',
                                borderRadius: 'var(--radius-sm)',
                                border: `1.5px solid ${active ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                                background: active ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
                                color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                fontWeight: 700,
                                fontSize: '0.72rem',
                                cursor: 'pointer',
                                textAlign: 'center'
                              }}
                            >
                              {active ? '✓ ' : ''}{opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.75rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={!!passbookStoreConfig.hideZeroPrice}
                          onChange={(e) => updatePassbookConfig({ hideZeroPrice: e.target.checked })}
                          style={{ cursor: 'pointer' }}
                        />
                        <span>Hide Items With ₹0 Price from List</span>
                      </label>
                    </div>

                    {/* Control 4: Packing Size / Unit */}
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Package size={15} style={{ color: 'var(--accent-primary)' }} />
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Packing Size &amp; Unit
                          </span>
                        </div>
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: passbookStoreConfig.showPackingSize ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                          {passbookStoreConfig.showPackingSize ? 'VISIBLE TO CUSTOMERS' : 'HIDDEN FROM CUSTOMERS'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', margin: '0 0 0.55rem 0' }}>
                        Display unit or pack size (e.g. 50 kg, 1 Litre, Bottle, Packet) on product cards.
                      </p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                        <button
                          type="button"
                          onClick={() => updatePassbookConfig({ showPackingSize: true })}
                          style={{
                            padding: '0.45rem',
                            borderRadius: 'var(--radius-sm)',
                            border: `1.5px solid ${passbookStoreConfig.showPackingSize ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                            background: passbookStoreConfig.showPackingSize ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
                            color: passbookStoreConfig.showPackingSize ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            cursor: 'pointer'
                          }}
                        >
                          {passbookStoreConfig.showPackingSize ? '✓ ' : ''}Show Packing Size
                        </button>
                        <button
                          type="button"
                          onClick={() => updatePassbookConfig({ showPackingSize: false })}
                          style={{
                            padding: '0.45rem',
                            borderRadius: 'var(--radius-sm)',
                            border: `1.5px solid ${!passbookStoreConfig.showPackingSize ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                            background: !passbookStoreConfig.showPackingSize ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
                            color: !passbookStoreConfig.showPackingSize ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            cursor: 'pointer'
                          }}
                        >
                          {!passbookStoreConfig.showPackingSize ? '✓ ' : ''}Hide Packing Size
                        </button>
                      </div>
                    </div>

                    {/* Control 5: Default Card Layout & Sort Order */}
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <LayoutGrid size={15} style={{ color: 'var(--accent-primary)' }} />
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Default Product View &amp; Order
                          </span>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.55rem' }}>
                        <button
                          type="button"
                          onClick={() => updatePassbookConfig({ layout: 'GRID' })}
                          style={{
                            padding: '0.45rem',
                            borderRadius: 'var(--radius-sm)',
                            border: `1.5px solid ${passbookStoreConfig.layout === 'GRID' ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                            background: passbookStoreConfig.layout === 'GRID' ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
                            color: passbookStoreConfig.layout === 'GRID' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            cursor: 'pointer'
                          }}
                        >
                          {passbookStoreConfig.layout === 'GRID' ? '✓ ' : ''}2-Column Grid View
                        </button>
                        <button
                          type="button"
                          onClick={() => updatePassbookConfig({ layout: 'LIST' })}
                          style={{
                            padding: '0.45rem',
                            borderRadius: 'var(--radius-sm)',
                            border: `1.5px solid ${passbookStoreConfig.layout === 'LIST' ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                            background: passbookStoreConfig.layout === 'LIST' ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-primary)',
                            color: passbookStoreConfig.layout === 'LIST' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            cursor: 'pointer'
                          }}
                        >
                          {passbookStoreConfig.layout === 'LIST' ? '✓ ' : ''}Compact List View
                        </button>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Default Product Order:</span>
                        <select
                          value={passbookStoreConfig.sortBy || 'POPULAR'}
                          onChange={(e) => updatePassbookConfig({ sortBy: e.target.value })}
                          style={{
                            background: 'var(--bg-primary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-sm)',
                            padding: '0.3rem 0.5rem',
                            fontSize: '0.75rem',
                            color: 'var(--text-primary)',
                            cursor: 'pointer'
                          }}
                        >
                          <option value="POPULAR">Fast-Moving / Most Sold First</option>
                          <option value="NAME_ASC">Alphabetical (A → Z)</option>
                          <option value="PRICE_ASC">Price: Low → High</option>
                          <option value="PRICE_DESC">Price: High → Low</option>
                        </select>
                      </div>
                    </div>

                    {/* Control 5B: Ordering Mode, Store Open Status & Hidden Groups */}
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Filter size={15} style={{ color: 'var(--accent-success)' }} />
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Ordering Rules &amp; Category Exclusions
                          </span>
                        </div>
                        <span style={{ fontSize: '0.7rem', fontWeight: 800, color: passbookStoreConfig.isOpen !== false ? '#10b981' : '#f59e0b' }}>
                          {passbookStoreConfig.isOpen !== false ? 'STORE OPEN' : 'PAUSED'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.6rem' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.75rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={passbookStoreConfig.isOpen !== false}
                            onChange={(e) => updatePassbookConfig({ isOpen: e.target.checked })}
                          />
                          <span>Accepting New Store Orders (uncheck to pause during off-hours)</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.75rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={passbookStoreConfig.enableOrdering !== false}
                            onChange={(e) => updatePassbookConfig({ enableOrdering: e.target.checked })}
                          />
                          <span>Enable Add-to-Cart &amp; WhatsApp Ordering (uncheck for Price List Only)</span>
                        </label>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: passbookStoreGroups.length > 0 ? '0.65rem' : 0 }}>
                        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                          Minimum Order Amount (₹, 0 = no min):
                        </span>
                        <input
                          type="number"
                          min="0"
                          value={passbookStoreConfig.minOrderAmount ?? 0}
                          onChange={(e) => updatePassbookConfig({ minOrderAmount: Math.max(0, Number(e.target.value) || 0) })}
                          style={{
                            width: '90px',
                            padding: '0.28rem 0.5rem',
                            fontSize: '0.76rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-primary)',
                            color: 'var(--text-primary)',
                            textAlign: 'right'
                          }}
                        />
                      </div>

                      {passbookStoreGroups.length > 0 && (
                        <div style={{ paddingTop: '0.5rem', borderTop: '1px dashed var(--border-subtle)' }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                            Click any Item Group below to HIDE it from Customers ({(passbookStoreConfig.hiddenGroups || []).length} hidden):
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', maxHeight: '110px', overflowY: 'auto' }}>
                            {passbookStoreGroups.map(grp => {
                              const isHidden = (passbookStoreConfig.hiddenGroups || []).some(
                                h => String(h).trim().toLowerCase() === grp.name.toLowerCase()
                              );
                              return (
                                <button
                                  key={grp.name}
                                  type="button"
                                  onClick={() => {
                                    const current = Array.isArray(passbookStoreConfig.hiddenGroups) ? passbookStoreConfig.hiddenGroups : [];
                                    const next = isHidden
                                      ? current.filter(h => String(h).trim().toLowerCase() !== grp.name.toLowerCase())
                                      : [...current, grp.name];
                                    updatePassbookConfig({ hiddenGroups: next });
                                  }}
                                  style={{
                                    padding: '0.2rem 0.5rem',
                                    borderRadius: '100px',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    border: `1px solid ${isHidden ? 'rgba(239, 68, 68, 0.45)' : 'var(--border-subtle)'}`,
                                    background: isHidden ? 'rgba(239, 68, 68, 0.12)' : 'var(--bg-primary)',
                                    color: isHidden ? '#ef4444' : 'var(--text-secondary)',
                                    textDecoration: isHidden ? 'line-through' : 'none',
                                    cursor: 'pointer'
                                  }}
                                  title={isHidden ? 'Hidden from customer Mini-Store (click to show)' : 'Visible to customers (click to hide)'}
                                >
                                  {isHidden ? '✕ ' : ''}{grp.name} ({grp.count})
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Control 6: Custom Announcement Banner */}
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Megaphone size={15} style={{ color: '#f59e0b' }} />
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Announcement Alert Banner (सूचना / ऑफर पट्टी)
                          </span>
                        </div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 700, color: passbookStoreConfig.announcementActive ? '#10b981' : 'var(--text-tertiary)' }}>
                          <input
                            type="checkbox"
                            checked={!!passbookStoreConfig.announcementActive}
                            onChange={(e) => updatePassbookConfig({ announcementActive: e.target.checked })}
                            style={{ cursor: 'pointer' }}
                          />
                          <span>{passbookStoreConfig.announcementActive ? 'ACTIVE' : 'OFF'}</span>
                        </label>
                      </div>
                      <p style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', margin: '0 0 0.55rem 0' }}>
                        Broadcast urgent notices, booking offers, or shop holiday updates directly at the top of customer passbooks.
                      </p>
                      <input
                        type="text"
                        value={passbookStoreConfig.announcementText || ''}
                        onChange={(e) => updatePassbookConfig({ announcementText: e.target.value })}
                        placeholder="Marathi / Default: उदा. 📢 खरीप हंगामासाठी खतांचे बुकिंग सुरू आहे!"
                        style={{
                          width: '100%',
                          padding: '0.48rem 0.65rem',
                          fontSize: '0.77rem',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-primary)',
                          color: 'var(--text-primary)',
                          marginBottom: '0.35rem'
                        }}
                      />
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem', marginBottom: '0.45rem' }}>
                        <input
                          type="text"
                          value={passbookStoreConfig.announcementTextHi || ''}
                          onChange={(e) => updatePassbookConfig({ announcementTextHi: e.target.value })}
                          placeholder="Hindi override (optional)"
                          style={{
                            width: '100%',
                            padding: '0.38rem 0.55rem',
                            fontSize: '0.73rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-primary)',
                            color: 'var(--text-primary)'
                          }}
                        />
                        <input
                          type="text"
                          value={passbookStoreConfig.announcementTextEn || ''}
                          onChange={(e) => updatePassbookConfig({ announcementTextEn: e.target.value })}
                          placeholder="English override (optional)"
                          style={{
                            width: '100%',
                            padding: '0.38rem 0.55rem',
                            fontSize: '0.73rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-primary)',
                            color: 'var(--text-primary)'
                          }}
                        />
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {[
                          { label: '🌾 खत बुकिंग', text: '📢 खरीप हंगामासाठी खतांचे व औषधांचे बुकिंग सुरू आहे! आजच ऑर्डर करा.', hi: '📢 खरीफ सीजन के लिए खाद और दवाइयों की बुकिंग शुरू है! आज ही ऑर्डर करें।', en: '📢 Kharif fertilizers & inputs booking open! Order today.' },
                          { label: '🏖️ सुट्टी सूचना', text: '📢 दुकान उद्या अमावस्येनिमित्त दुपारी २ नंतर बंद राहील.', hi: '📢 कल अमावस्या के कारण दुकान दोपहर 2 बजे के बाद बंद रहेगी।', en: '📢 Shop will remain closed after 2 PM tomorrow.' },
                          { label: '💰 रोख सवलत', text: '🎉 चालू आठवड्यात रोख पेमेंटवर २% अतिरिक्त कॅशबॅक सवलत उपलब्ध!', hi: '🎉 इस सप्ताह नकद भुगतान पर 2% अतिरिक्त छूट उपलब्ध है!', en: '🎉 Get 2% extra discount on cash payments this week!' }
                        ].map((chip, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => updatePassbookConfig({ announcementText: chip.text, announcementTextHi: chip.hi, announcementTextEn: chip.en, announcementActive: true })}
                            style={{
                              padding: '0.2rem 0.5rem',
                              fontSize: '0.68rem',
                              borderRadius: '100px',
                              border: '1px solid var(--border-subtle)',
                              background: 'var(--bg-tertiary)',
                              color: 'var(--text-secondary)',
                              cursor: 'pointer'
                            }}
                          >
                            + {chip.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Control 7: Passbook Tab Visibility Toggles */}
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.45rem' }}>
                        <Layers size={15} style={{ color: 'var(--accent-primary)' }} />
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Portal Navigation &amp; Tab Visibility
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.76rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={passbookStoreConfig.showStoreTab !== false}
                            onChange={(e) => updatePassbookConfig({ showStoreTab: e.target.checked })}
                          />
                          <span>🏪 WhatsApp Mini-Store &amp; Catalog Tab (खरेदी स्टोअर)</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.76rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={passbookStoreConfig.showBillsProductsTab !== false}
                            onChange={(e) => updatePassbookConfig({ showBillsProductsTab: e.target.checked })}
                          />
                          <span>📦 Products Purchased History Breakdown in Bills (वस्तू विश्लेषण)</span>
                        </label>
                      </div>
                    </div>

                    {/* Control 8: Optional Security PIN Lock */}
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <Lock size={15} style={{ color: '#ef4444' }} />
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            Passbook Security PIN Protection
                          </span>
                        </div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 700, color: passbookStoreConfig.requireSecurityPin ? '#ef4444' : 'var(--text-tertiary)' }}>
                          <input
                            type="checkbox"
                            checked={!!passbookStoreConfig.requireSecurityPin}
                            onChange={(e) => updatePassbookConfig({ requireSecurityPin: e.target.checked })}
                            style={{ cursor: 'pointer' }}
                          />
                          <span>{passbookStoreConfig.requireSecurityPin ? 'ENABLED' : 'DISABLED'}</span>
                        </label>
                      </div>
                      <p style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', margin: '0 0 0.55rem 0' }}>
                        Prevent unauthorized viewers from opening customer ledgers without entering a 4-digit verification code.
                      </p>
                      {passbookStoreConfig.requireSecurityPin && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.4rem', padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', cursor: 'pointer' }}>
                            <input
                              type="radio"
                              name="pinType"
                              checked={passbookStoreConfig.pinType !== 'CUSTOM'}
                              onChange={() => updatePassbookConfig({ pinType: 'LAST_4_MOBILE' })}
                            />
                            <span><strong>Customer Mobile Last 4 Digits</strong> (Auto per farmer, zero setup)</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.75rem', cursor: 'pointer' }}>
                            <input
                              type="radio"
                              name="pinType"
                              checked={passbookStoreConfig.pinType === 'CUSTOM'}
                              onChange={() => updatePassbookConfig({ pinType: 'CUSTOM' })}
                            />
                            <span><strong>Store-wide Custom PIN:</strong></span>
                            {passbookStoreConfig.pinType === 'CUSTOM' && (
                              <input
                                type="text"
                                maxLength={6}
                                value={passbookStoreConfig.customPin || ''}
                                onChange={(e) => updatePassbookConfig({ customPin: e.target.value.replace(/\D/g, '') })}
                                placeholder="4-digit PIN"
                                style={{ width: '80px', padding: '0.2rem 0.4rem', fontSize: '0.76rem', borderRadius: '4px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                              />
                            )}
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Live Interactive Customer Preview */}
                  <div style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '1.25rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.9rem',
                    position: 'sticky',
                    top: '1rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <Smartphone size={16} color="var(--accent-primary)" />
                        <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          Live Customer Portal Reflection
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        {passbookStoreConfig.requireSecurityPin && (
                          <span className="badge badge-red" style={{ fontSize: '0.6rem' }}>
                            🔒 PIN Protected
                          </span>
                        )}
                        <span className="badge badge-sky" style={{ fontSize: '0.62rem' }}>
                          {passbookStoreConfig.layout === 'LIST' ? 'List Layout' : '2-Col Grid'}
                        </span>
                      </div>
                    </div>
                    <p style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', margin: 0 }}>
                      Real-time preview of product cards, ordering mode, and bottom tabs rendered on customer phones.
                    </p>

                    {/* Announcement Banner Preview */}
                    {passbookStoreConfig.announcementActive && passbookStoreConfig.announcementText && (
                      <div style={{
                        background: 'linear-gradient(90deg, #f59e0b, #d97706)',
                        color: '#ffffff',
                        padding: '0.4rem 0.65rem',
                        borderRadius: '8px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        boxShadow: '0 2px 6px rgba(245, 158, 11, 0.3)'
                      }}>
                        <Megaphone size={13} style={{ flexShrink: 0 }} />
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {passbookStoreConfig.announcementText}
                        </span>
                      </div>
                    )}

                    {(passbookStoreConfig.isOpen === false || passbookStoreConfig.enableOrdering === false) && (
                      <div style={{
                        background: 'rgba(245, 158, 11, 0.12)',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                        color: '#d97706',
                        padding: '0.35rem 0.6rem',
                        borderRadius: '8px',
                        fontSize: '0.7rem',
                        fontWeight: 700
                      }}>
                        {passbookStoreConfig.isOpen === false
                          ? '⏸ Store Paused — Catalog browsing only'
                          : '📖 Catalog-Only Mode — Add to Cart buttons hidden'}
                      </div>
                    )}

                    {/* Dynamic GRID or LIST Preview */}
                    {(() => {
                      const previewSamples = [
                        { code: '#FERT_102', name: 'DAP 18:46:00 Fertilizer', cat: 'Fertilizers', mfg: 'IFFCO', unit: '50 KG Bag', stock: 48, sale: 1350, mrp: 1450, off: '7% OFF' },
                        { code: '#PEST_204', name: 'Roundup Herbicide', cat: 'Pesticides', mfg: 'Bayer', unit: '1 Litre', stock: 22, sale: 520, mrp: 580, off: '10% OFF' }
                      ];
                      const canOrderPreview = passbookStoreConfig.isOpen !== false && passbookStoreConfig.enableOrdering !== false;

                      if (passbookStoreConfig.layout === 'LIST') {
                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {previewSamples.map(item => (
                              <div key={item.code} style={{
                                background: 'var(--bg-primary)',
                                border: '1px solid var(--border-subtle)',
                                borderRadius: '12px',
                                padding: '0.75rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '0.6rem'
                              }}>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
                                    {passbookStoreConfig.stockDisplay !== 'HIDDEN' && (
                                      <span style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', padding: '0.08rem 0.4rem', borderRadius: '100px', fontSize: '0.64rem', fontWeight: 800 }}>
                                        {passbookStoreConfig.stockDisplay === 'EXACT' ? `Stock: ${item.stock}` : 'In Stock'}
                                      </span>
                                    )}
                                    {passbookStoreConfig.showPackingSize && (
                                      <span style={{ fontSize: '0.64rem', fontWeight: 700, color: 'var(--text-secondary)', background: 'var(--bg-tertiary)', padding: '0.08rem 0.35rem', borderRadius: '4px' }}>
                                        {item.unit}
                                      </span>
                                    )}
                                    {passbookStoreConfig.showManufacturer && (
                                      <span style={{ fontSize: '0.64rem', fontWeight: 700, color: '#3b82f6', background: 'rgba(59, 130, 246, 0.12)', padding: '0.08rem 0.35rem', borderRadius: '4px' }}>
                                        {item.mfg}
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontWeight: 800, fontSize: '0.84rem', color: 'var(--text-primary)' }}>{item.name}</div>
                                  <div style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)', display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                                    {passbookStoreConfig.showItemCode && (
                                      <span style={{ fontFamily: 'monospace', fontWeight: 700, background: 'var(--bg-tertiary)', padding: '0.05rem 0.3rem', borderRadius: '4px' }}>{item.code}</span>
                                    )}
                                    <span>{item.cat}</span>
                                  </div>
                                </div>
                                <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                                  {passbookStoreConfig.priceDisplay === 'ON_REQUEST' ? (
                                    <span style={{ fontSize: '0.7rem', fontWeight: 800, color: '#10b981', background: 'rgba(16, 185, 129, 0.12)', padding: '0.15rem 0.45rem', borderRadius: '6px' }}>Contact Price</span>
                                  ) : (
                                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem' }}>
                                      <span style={{ fontSize: '0.96rem', fontWeight: 900, color: 'var(--accent-success)' }}>₹{item.sale.toLocaleString('en-IN')}</span>
                                      {passbookStoreConfig.priceDisplay === 'FULL' && (
                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textDecoration: 'line-through' }}>₹{item.mrp}</span>
                                      )}
                                    </div>
                                  )}
                                  {canOrderPreview && (
                                    <span style={{ padding: '0.25rem 0.55rem', background: '#059669', color: '#fff', borderRadius: '6px', fontSize: '0.68rem', fontWeight: 700 }}>
                                      + Add
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      }

                      return (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                          {previewSamples.map(item => (
                            <div key={item.code} style={{
                              background: 'var(--bg-primary)',
                              border: '1.5px solid var(--border-subtle)',
                              borderRadius: '14px',
                              padding: '0.75rem',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              gap: '0.45rem'
                            }}>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.2rem', minHeight: '18px', marginBottom: '0.35rem' }}>
                                  {passbookStoreConfig.stockDisplay !== 'HIDDEN' ? (
                                    <span style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', padding: '0.1rem 0.4rem', borderRadius: '100px', fontSize: '0.62rem', fontWeight: 800 }}>
                                      {passbookStoreConfig.stockDisplay === 'EXACT' ? `Stock: ${item.stock}` : 'In Stock'}
                                    </span>
                                  ) : <span />}
                                  {passbookStoreConfig.showPackingSize && (
                                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-secondary)', background: 'var(--bg-tertiary)', padding: '0.08rem 0.35rem', borderRadius: '4px' }}>
                                      {item.unit}
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontWeight: 800, fontSize: '0.8rem', color: 'var(--text-primary)', lineHeight: 1.25, marginBottom: '0.2rem' }}>
                                  {item.name}
                                </div>
                                <div style={{ fontSize: '0.64rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.25rem', flexWrap: 'wrap' }}>
                                  {passbookStoreConfig.showItemCode && (
                                    <span style={{ fontFamily: 'monospace', fontWeight: 700, background: 'var(--bg-tertiary)', padding: '0.05rem 0.28rem', borderRadius: '4px' }}>{item.code}</span>
                                  )}
                                  {passbookStoreConfig.showManufacturer && (
                                    <span style={{ color: '#3b82f6', fontWeight: 700, background: 'rgba(59, 130, 246, 0.12)', padding: '0.05rem 0.28rem', borderRadius: '4px' }}>{item.mfg}</span>
                                  )}
                                  <span>{item.cat}</span>
                                </div>
                              </div>
                              <div>
                                {passbookStoreConfig.priceDisplay === 'ON_REQUEST' ? (
                                  <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#10b981', background: 'rgba(16, 185, 129, 0.12)', padding: '0.15rem 0.4rem', borderRadius: '6px', display: 'inline-block', marginBottom: '0.35rem' }}>
                                    📞 Contact
                                  </span>
                                ) : (
                                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                                    <span style={{ fontSize: '0.98rem', fontWeight: 900, color: 'var(--accent-success)' }}>₹{item.sale.toLocaleString('en-IN')}</span>
                                    {passbookStoreConfig.priceDisplay === 'FULL' && (
                                      <>
                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textDecoration: 'line-through' }}>₹{item.mrp}</span>
                                        <span style={{ fontSize: '0.58rem', fontWeight: 800, background: 'rgba(234, 88, 12, 0.15)', color: '#ea580c', padding: '0.05rem 0.25rem', borderRadius: '4px' }}>{item.off}</span>
                                      </>
                                    )}
                                  </div>
                                )}
                                {canOrderPreview && (
                                  <div style={{ width: '100%', padding: '0.38rem', background: '#059669', color: '#fff', borderRadius: '7px', fontWeight: 700, fontSize: '0.72rem', textAlign: 'center' }}>
                                    + Add to Cart
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {/* Bottom Nav Reflection */}
                    <div style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '10px',
                      padding: '0.45rem 0.6rem',
                      display: 'grid',
                      gridTemplateColumns: passbookStoreConfig.showStoreTab !== false ? 'repeat(4, 1fr)' : 'repeat(3, 1fr)',
                      gap: '0.25rem',
                      textAlign: 'center',
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)'
                    }}>
                      <span>🏠 Home</span>
                      <span>🧾 Bills</span>
                      {passbookStoreConfig.showStoreTab !== false && <span style={{ color: 'var(--accent-success)' }}>🛒 Store</span>}
                      <span>🏪 Profile</span>
                    </div>

                    <div style={{
                      padding: '0.65rem 0.85rem',
                      background: 'rgba(59, 130, 246, 0.08)',
                      border: '1px solid rgba(59, 130, 246, 0.2)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '0.72rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5
                    }}>
                      🔒 <strong>Shop Owner Enforcement:</strong> Settings saved here apply across all customer passbook sessions and Mini-Store ordering.{Number(passbookStoreConfig.minOrderAmount) > 0 ? ` Min order: ₹${passbookStoreConfig.minOrderAmount}.` : ''}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSavePassbookStoreConfig()}
                      disabled={savingPassbookStoreConfig}
                      className="btn btn-primary"
                      style={{ width: '100%', fontWeight: 800, padding: '0.65rem' }}
                    >
                      {savingPassbookStoreConfig ? <RefreshCw size={14} className="spinning" /> : <CheckCircle2 size={16} />}
                      <span>{savingPassbookStoreConfig ? 'Saving Changes...' : 'Save & Apply to Customer App'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ── 3. Content Card: Customer Accounts & Live Passbook Simulator ── */}
            <div className="content-card">
              <div className="content-card-header">
                <div>
                  <h3 className="content-card-title">
                    <Smartphone size={18} color="var(--accent-primary)" />
                    Customer Passbook &amp; Live Mobile Simulator
                  </h3>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', margin: '0.15rem 0 0 0' }}>
                    Select any farmer account from Busy ERP to inspect ledger records, dispatch passbook via WhatsApp, and preview interactive portal screen.
                  </p>
                </div>
                {passbookTestResult?.passbookUrl && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <button
                      type="button"
                      onClick={() => setPreviewReloadKey(k => k + 1)}
                      className="btn btn-ghost btn-sm"
                      title="Reload Screen"
                    >
                      <RefreshCw size={12} />
                      <span>Reload</span>
                    </button>
                    <a
                      href={passbookTestResult.passbookUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ textDecoration: 'none' }}
                      title="Open in new window"
                    >
                      <span>Fullscreen</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                )}
              </div>

              <div className="content-card-body" style={{ padding: '1.5rem' }}>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
                  gap: '1.75rem',
                  alignItems: 'start'
                }}>

                  {/* ===== LEFT COLUMN: Customer Selection & Details ===== */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    
                    {/* Account Selector Card */}
                    <div style={{
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '1rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.75rem'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <User size={14} color="var(--accent-primary)" /> Select Customer Account:
                        </span>
                        {passbookLoadingSamples && <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Loading accounts...</span>}
                      </div>

                      {/* Search Input for Accounts */}
                      <div style={{ position: 'relative' }}>
                        <input
                          type="text"
                          placeholder="Search customer name, village or mobile..."
                          value={passbookAccountSearch}
                          onChange={(e) => setPassbookAccountSearch(e.target.value)}
                          style={{
                            width: '100%',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            padding: '0.45rem 0.65rem 0.45rem 2rem',
                            color: 'var(--text-primary)',
                            fontSize: '0.8rem'
                          }}
                        />
                        <Search size={13} color="var(--text-tertiary)" style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)' }} />
                        {passbookAccountSearch && (
                          <button
                            type="button"
                            onClick={() => setPassbookAccountSearch('')}
                            style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '0.75rem' }}
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      {/* Customer Accounts Mini-Table */}
                      {passbookSamples.length > 0 ? (
                        <div style={{
                          maxHeight: '190px',
                          overflowY: 'auto',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--bg-secondary)'
                        }}>
                          <table className="page-table" style={{ width: '100%', fontSize: '0.76rem' }}>
                            <thead>
                              <tr>
                                <th style={{ padding: '0.45rem 0.75rem' }}>Customer / Party</th>
                                <th style={{ padding: '0.45rem 0.75rem' }}>Mobile</th>
                                <th style={{ padding: '0.45rem 0.75rem', textAlign: 'right' }}>Dues Balance</th>
                                <th style={{ padding: '0.45rem 0.5rem', textAlign: 'center' }}>WhatsApp</th>
                              </tr>
                            </thead>
                            <tbody>
                              {passbookSamples
                                .filter(s => {
                                  if (!passbookAccountSearch.trim()) return true;
                                  const q = passbookAccountSearch.toLowerCase();
                                  return (s.name && s.name.toLowerCase().includes(q)) ||
                                         (s.phone && s.phone.includes(q)) ||
                                         (s.address && s.address.toLowerCase().includes(q));
                                })
                                .map((s, idx) => {
                                  const isSelected = passbookTestPhone === s.phone;
                                  return (
                                    <tr
                                      key={idx}
                                      onClick={() => {
                                        setPassbookTestPhone(s.phone);
                                        handleGeneratePassbookTestLink(s.phone);
                                      }}
                                      style={{
                                        cursor: 'pointer',
                                        background: isSelected ? 'var(--badge-blue-bg)' : 'transparent',
                                        fontWeight: isSelected ? 700 : 500
                                      }}
                                    >
                                      <td style={{ padding: '0.45rem 0.75rem', color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                          {isSelected ? <Check size={12} color="var(--accent-primary)" /> : <User size={12} style={{ opacity: 0.5 }} />}
                                          <span>{s.name?.split(',')[0]?.substring(0, 22) || s.name?.substring(0, 22)}</span>
                                        </div>
                                      </td>
                                      <td style={{ padding: '0.45rem 0.75rem', color: 'var(--text-secondary)' }}>
                                        {s.phone}
                                      </td>
                                      <td style={{ padding: '0.45rem 0.75rem', textAlign: 'right', fontWeight: 700, color: (s.balance || 0) > 0 ? 'var(--accent-danger)' : 'var(--accent-success)' }}>
                                        ₹{Number(s.balance || 0).toLocaleString('en-IN')}
                                      </td>
                                      <td style={{ padding: '0.35rem 0.5rem', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                                        <a
                                          href={`https://wa.me/91${s.phone}?text=${encodeURIComponent(
                                            `नमस्कार ${s.name?.split(',')[0]?.trim() || s.name || 'शेतकरी'} 🙏,\nआपले चालू खाते विवरण, खरेदी बिले व डिजिटल पासबुक पाहण्यासाठी खालील लिंक उघडा:\n👉 https://passbook.busysync.in/?c=${s.phone}${s.accountCode ? `&acc=${encodeURIComponent(s.accountCode)}` : ''}`
                                          )}`}
                                          target="_blank"
                                          rel="noreferrer"
                                          className="btn btn-sm"
                                          style={{
                                            padding: '0.22rem 0.55rem',
                                            fontSize: '0.72rem',
                                            fontWeight: 700,
                                            background: '#25D366',
                                            color: '#ffffff',
                                            borderRadius: '6px',
                                            border: 'none',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.25rem',
                                            textDecoration: 'none',
                                            boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
                                          }}
                                          title={`Send WhatsApp passbook link to ${s.name}`}
                                        >
                                          <span>📲 Send</span>
                                        </a>
                                      </td>
                                    </tr>
                                  );
                                })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                          No sample accounts loaded from Busy. Enter mobile number below.
                        </div>
                      )}

                      {/* Manual Custom Mobile Input */}
                      <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.2rem' }}>
                        <input
                          type="text"
                          placeholder="Or enter custom 10-digit mobile number..."
                          value={passbookTestPhone}
                          onChange={(e) => setPassbookTestPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          style={{
                            flex: 1,
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            padding: '0.45rem 0.65rem',
                            color: 'var(--text-primary)',
                            fontSize: '0.82rem',
                            fontWeight: 600
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleGeneratePassbookTestLink()}
                          disabled={passbookTesting}
                          className="btn btn-primary"
                          style={{ padding: '0.45rem 0.85rem', fontSize: '0.78rem', fontWeight: 700 }}
                        >
                          {passbookTesting ? <RefreshCw size={13} className="spinning" /> : <Sparkles size={13} />}
                          <span>Load</span>
                        </button>
                      </div>
                    </div>

                    {/* Selected Account Overview & Action Buttons */}
                    {passbookTestResult && (
                      <div style={{
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 'var(--radius-lg)',
                        padding: '1.25rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.9rem',
                        boxShadow: 'var(--shadow-sm)'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <span style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                                {passbookTestResult.customerName}
                              </span>
                              <span className="badge badge-green">Verified Account</span>
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Phone size={12} color="var(--accent-primary)" /> +91 {passbookTestResult.phone}
                              </span>
                              {passbookTestResult.village && (
                                <>
                                  <span>•</span>
                                  <span>{passbookTestResult.village}</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div style={{ textAlign: 'right', flexShrink: 0 }}>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Net Ledger Dues</div>
                            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: passbookTestResult.balance > 0 ? 'var(--accent-danger)' : 'var(--accent-success)' }}>
                              ₹{Number(passbookTestResult.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </div>
                          </div>
                        </div>

                        {/* Metric Tiles Row */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                          <div style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.45rem 0.65rem' }}>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Financial Year</div>
                            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                              {passbookTestResult.financialYear?.label || getCurrentIndianFy().label}
                            </div>
                          </div>
                          <div style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.45rem 0.65rem' }}>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Bills &amp; Receipts</div>
                            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                              {passbookTestResult.vouchersCount || 0} Records
                            </div>
                          </div>
                          <div style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.45rem 0.65rem' }}>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Live Sync</div>
                            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-success)' }}>
                              100% Match
                            </div>
                          </div>
                        </div>

                        {/* Magic Link URL Field */}
                        <div style={{
                          background: 'var(--bg-tertiary)',
                          border: '1px solid var(--border-subtle)',
                          padding: '0.45rem 0.65rem',
                          borderRadius: 'var(--radius-sm)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: '0.74rem',
                          wordBreak: 'break-all'
                        }}>
                          <span style={{ color: 'var(--accent-primary)', fontFamily: 'monospace', fontWeight: 600 }}>
                            {passbookTestResult.passbookUrl}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(passbookTestResult.passbookUrl);
                              setPassbookCopiedUrl(true);
                              setTimeout(() => setPassbookCopiedUrl(false), 2000);
                            }}
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '0 0.35rem', flexShrink: 0 }}
                          >
                            {passbookCopiedUrl ? <Check size={14} color="var(--accent-success)" /> : <Copy size={14} />}
                          </button>
                        </div>

                        {/* Action Buttons (Send WhatsApp, Direct WA Web & Fullscreen) */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={handleSendPassbookTestWa}
                            disabled={passbookSendingWa}
                            className="btn btn-success"
                            style={{
                              padding: '0.55rem 0.65rem',
                              fontWeight: 700,
                              fontSize: '0.78rem'
                            }}
                          >
                            {passbookSendingWa ? <RefreshCw size={13} className="spinning" /> : <Send size={13} />}
                            <span>Send Bot WA</span>
                          </button>

                          <a
                            href={`https://wa.me/91${passbookTestResult.phone}?text=${encodeURIComponent(
                              `नमस्कार ${passbookTestResult.customerName?.split(',')[0]?.trim() || 'शेतकरी'} 🙏,\nआपले चालू खाते विवरण, खरेदी बिले व डिजिटल पासबुक पाहण्यासाठी खालील लिंक उघडा:\n👉 https://passbook.busysync.in/?c=${passbookTestResult.phone}${passbookTestResult.accountCode ? `&acc=${encodeURIComponent(passbookTestResult.accountCode)}` : ''}`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-sm"
                            style={{
                              padding: '0.55rem 0.65rem',
                              fontWeight: 700,
                              fontSize: '0.78rem',
                              background: '#25D366',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: 'var(--radius-md)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.3rem',
                              textDecoration: 'none'
                            }}
                            title="Send directly via WhatsApp Web in 1 click"
                          >
                            <span>📲 Web WA</span>
                          </a>

                          <a
                            href={passbookTestResult.passbookUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-secondary"
                            style={{
                              padding: '0.55rem 0.65rem',
                              fontWeight: 700,
                              fontSize: '0.78rem',
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.3rem'
                            }}
                          >
                            <span>Fullscreen ↗</span>
                            <ExternalLink size={12} />
                          </a>
                        </div>

                        {passbookSendResult && (
                          <div style={{
                            padding: '0.45rem 0.65rem',
                            borderRadius: 'var(--radius-sm)',
                            background: passbookSendResult.dispatched ? 'var(--badge-green-bg)' : 'var(--badge-amber-bg)',
                            color: passbookSendResult.dispatched ? 'var(--badge-green-text)' : 'var(--badge-amber-text)',
                            fontSize: '0.74rem',
                            fontWeight: 600
                          }}>
                            {passbookSendResult.message}
                          </div>
                        )}

                        {/* Token Expiry & Revocation Controls (Requirement 6/7) */}
                        {(() => {
                          const isCustomerRevoked = revokedList.some(r => 
                            (r.phone && r.phone === passbookTestResult.phone) ||
                            (r.token && r.token === passbookTestResult.token) ||
                            (r.accountCode && r.accountCode === passbookTestResult.accountCode)
                          );
                          return (
                            <div style={{
                              background: isCustomerRevoked ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-tertiary)',
                              border: `1px solid ${isCustomerRevoked ? 'rgba(239, 68, 68, 0.35)' : 'var(--border-subtle)'}`,
                              borderRadius: 'var(--radius-sm)',
                              padding: '0.55rem 0.75rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '0.6rem'
                            }}>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 700 }}>
                                  {isCustomerRevoked ? (
                                    <span style={{ color: 'var(--accent-danger)' }}>🚫 Link Stopped / Access Blocked</span>
                                  ) : (
                                    <span style={{ color: 'var(--accent-success)' }}>🔒 Passbook Link Active</span>
                                  )}
                                </div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.1rem' }}>
                                  {isCustomerRevoked 
                                    ? 'Customer is blocked from opening passbook (SIM transfer/privacy).'
                                    : 'Expire or rotate this passbook link to block customer access on demand.'}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleToggleRevokeCustomer(passbookTestResult.phone || passbookTestResult.token, isCustomerRevoked)}
                                disabled={revokingTarget}
                                className={`btn btn-sm ${isCustomerRevoked ? 'btn-success' : 'btn-danger'}`}
                                style={{ fontSize: '0.72rem', padding: '0.35rem 0.65rem', fontWeight: 700, flexShrink: 0 }}
                              >
                                {revokingTarget ? (
                                  <RefreshCw size={11} className="spinning" />
                                ) : isCustomerRevoked ? (
                                  <>
                                    <Unlock size={12} />
                                    <span>Re-activate</span>
                                  </>
                                ) : (
                                  <>
                                    <Lock size={12} />
                                    <span>Expire Link</span>
                                  </>
                                )}
                              </button>
                            </div>
                          );
                        })()}

                        {/* Display Mode Tweaks for Simulator */}
                        <div style={{
                          background: 'var(--bg-tertiary)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.75rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.55rem',
                          marginTop: '0.2rem'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <SlidersHorizontal size={13} color="var(--accent-primary)" /> Display Settings for Simulator:
                            </span>
                            <button
                              type="button"
                              onClick={() => setPreviewReloadKey(k => k + 1)}
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '0.15rem 0.35rem', fontSize: '0.7rem' }}
                            >
                              <RefreshCw size={11} /> Reload Screen
                            </button>
                          </div>

                          {/* Density toggle buttons */}
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                            <button
                              type="button"
                              onClick={() => handleUpdatePassbookViewPrefs({ mode: 'detailed' })}
                              className={`btn btn-sm ${passbookViewPrefs.mode === 'detailed' ? 'btn-primary' : 'btn-ghost'}`}
                              style={{ fontSize: '0.72rem', padding: '0.35rem 0.5rem' }}
                            >
                              <Grid size={11} /> Detailed
                            </button>
                            <button
                              type="button"
                              onClick={() => handleUpdatePassbookViewPrefs({ mode: 'compact' })}
                              className={`btn btn-sm ${passbookViewPrefs.mode === 'compact' ? 'btn-primary' : 'btn-ghost'}`}
                              style={{ fontSize: '0.72rem', padding: '0.35rem 0.5rem' }}
                            >
                              <List size={11} /> Compact
                            </button>
                          </div>

                          {/* Quick feature checkboxes */}
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem', fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={passbookViewPrefs.showSettlement !== false}
                                onChange={(e) => handleUpdatePassbookViewPrefs({ showSettlement: e.target.checked })}
                                style={{ width: '13px', height: '13px', accentColor: 'var(--accent-primary)' }}
                              />
                              <span>Settlement Box</span>
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={passbookViewPrefs.autoExpandItems === true}
                                onChange={(e) => handleUpdatePassbookViewPrefs({ autoExpandItems: e.target.checked })}
                                style={{ width: '13px', height: '13px', accentColor: 'var(--accent-primary)' }}
                              />
                              <span>Expand Items</span>
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={passbookViewPrefs.showGstTag !== false}
                                onChange={(e) => handleUpdatePassbookViewPrefs({ showGstTag: e.target.checked })}
                                style={{ width: '13px', height: '13px', accentColor: 'var(--accent-primary)' }}
                              />
                              <span>GST Badges</span>
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={passbookViewPrefs.groupByMonth === true}
                                onChange={(e) => handleUpdatePassbookViewPrefs({ groupByMonth: e.target.checked })}
                                style={{ width: '13px', height: '13px', accentColor: 'var(--accent-primary)' }}
                              />
                              <span>Group by Month</span>
                            </label>
                          </div>
                        </div>

                      </div>
                    )}

                  </div>

                  {/* ===== RIGHT COLUMN: Live Mobile Smartphone Previewer (Side by Side) ===== */}
                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    position: 'sticky',
                    top: '1rem'
                  }}>
                    {/* Smartphone Container */}
                    <div style={{
                      width: '100%',
                      maxWidth: '380px',
                      height: '690px',
                      borderRadius: '38px',
                      border: '10px solid #1e293b',
                      boxShadow: 'var(--shadow-lg)',
                      overflow: 'hidden',
                      background: 'var(--bg-secondary)',
                      position: 'relative',
                      display: 'flex',
                      flexDirection: 'column'
                    }}>
                      {/* Phone Top Notch & Dynamic Speaker Bar */}
                      <div style={{
                        height: '28px',
                        background: '#0f172a',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0 1rem',
                        color: '#94a3b8',
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        userSelect: 'none',
                        flexShrink: 0
                      }}>
                        <span>9:41</span>
                        {/* Speaker Pill */}
                        <div style={{
                          width: '60px',
                          height: '5px',
                          borderRadius: '3px',
                          background: '#334155'
                        }} />
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                          <span>5G</span>
                          <span>100%</span>
                        </div>
                      </div>

                      {/* Preview Toolbar */}
                      <div style={{
                        background: 'var(--bg-secondary)',
                        borderBottom: '1px solid var(--border-subtle)',
                        padding: '0.35rem 0.75rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.72rem',
                        color: 'var(--text-primary)',
                        fontWeight: 700,
                        flexShrink: 0
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', overflow: 'hidden' }}>
                          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-success)', display: 'inline-block', flexShrink: 0 }} />
                          <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                            {passbookTestResult?.customerName ? passbookTestResult.customerName.split(',')[0].trim() : 'Live Customer Passbook'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={() => setPreviewReloadKey(k => k + 1)}
                            title="Reload Mobile Screen"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '0.15rem 0.35rem', fontSize: '0.68rem' }}
                          >
                            <RefreshCw size={11} />
                          </button>
                          {passbookTestResult?.passbookUrl && (
                            <a
                              href={passbookTestResult.passbookUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="Open in New Tab"
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '0.15rem 0.35rem', fontSize: '0.68rem', textDecoration: 'none' }}
                            >
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Iframe Viewport or Empty / Loading State */}
                      <div style={{ flex: 1, position: 'relative', background: '#ffffff', overflow: 'hidden', height: '100%' }}>
                        {passbookTesting ? (
                          <div style={{
                            position: 'absolute',
                            top: 0, left: 0, right: 0, bottom: 0,
                            background: 'rgba(255, 255, 255, 0.94)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.75rem',
                            color: '#0f172a',
                            zIndex: 10
                          }}>
                            <RefreshCw size={24} className="spinning" color="var(--accent-primary)" />
                            <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>Loading account passbook...</div>
                          </div>
                        ) : null}

                        {passbookTestResult && (passbookTestResult.token || passbookTestResult.passbookUrl) ? (
                          <iframe
                            key={`${passbookTestResult.token || passbookTestResult.passbookUrl}_${previewReloadKey}`}
                            src={passbookTestResult.token ? `${window.location.origin}/p/${passbookTestResult.token}` : passbookTestResult.passbookUrl}
                            title="Customer Passbook Mobile Preview"
                            scrolling="yes"
                            style={{
                              width: '100%',
                              height: '100%',
                              border: 'none',
                              display: 'block',
                              background: '#ffffff',
                              overflowY: 'auto'
                            }}
                          />
                        ) : (
                          <div style={{
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '2rem',
                            textAlign: 'center',
                            color: 'var(--text-tertiary)',
                            gap: '0.75rem'
                          }}>
                            <div style={{ width: '54px', height: '54px', borderRadius: '50%', background: 'var(--badge-sky-bg)', color: 'var(--accent-info)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Smartphone size={26} />
                            </div>
                            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                              No Account Selected Yet
                            </div>
                            <div style={{ fontSize: '0.76rem', lineHeight: 1.4, color: 'var(--text-secondary)' }}>
                              👈 Please select any customer from the list on the left to preview their live passbook side-by-side.
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Phone Bottom Home Indicator Bar */}
                      <div style={{
                        height: '16px',
                        background: 'var(--bg-secondary)',
                        borderTop: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}>
                        <div style={{ width: '120px', height: '4px', borderRadius: '2px', background: 'var(--border-strong)' }} />
                      </div>

                    </div>
                  </div>

                </div>
              </div>
            </div>

            {/* ── 3. Content Card: Customer Payment Submissions & UTR Verifications (Requirement 1) ── */}
            <div className="content-card" style={{ marginTop: '1.25rem' }}>
              <div className="content-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 className="content-card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <CreditCard size={18} color="var(--accent-primary)" />
                    Customer Payment Proofs &amp; UPI UTR Verifications
                    {paymentSubmissions.filter(s => s.status === 'PENDING_VERIFICATION').length > 0 && (
                      <span className="badge badge-amber" style={{ fontSize: '0.72rem' }}>
                        {paymentSubmissions.filter(s => s.status === 'PENDING_VERIFICATION').length} Pending
                      </span>
                    )}
                  </h3>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', margin: '0.15rem 0 0 0' }}>
                    Customers submit their payment confirmation (with optional UPI UTR reference) from GPay, PhonePe, or Paytm after paying their dues. Verify to record receipts in Busy ERP.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={fetchPaymentSubmissions}
                    disabled={loadingSubmissions}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.75rem' }}
                  >
                    <RefreshCw size={12} className={loadingSubmissions ? 'spinning' : ''} />
                    <span>Refresh Submissions</span>
                  </button>
                </div>
              </div>

              <div className="content-card-body" style={{ padding: '0' }}>
                {paymentSubmissions.length === 0 ? (
                  <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    <CheckCircle2 size={36} color="var(--accent-success)" style={{ opacity: 0.5, marginBottom: '0.5rem' }} />
                    <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>No Payment Submissions Pending</div>
                    <div style={{ fontSize: '0.75rem', marginTop: '0.2rem' }}>
                      When customers tap "Send Payment Proof" on their digital passbook, their entries will show up here in real time.
                    </div>
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="table" style={{ width: '100%', fontSize: '0.78rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Customer &amp; Phone</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>UPI Ref / Payment No.</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Amount Paid</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Payment App</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Date &amp; Time</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Bill Ref / Notes</th>
                          <th style={{ padding: '0.65rem 0.85rem' }}>Status</th>
                          <th style={{ padding: '0.65rem 0.85rem', textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paymentSubmissions.map(sub => {
                          const isVerified = sub.status === 'VERIFIED';
                          return (
                            <tr key={sub.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '0.65rem 0.85rem' }}>
                                <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{sub.customerName || 'Customer'}</div>
                                <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>+91 {sub.phone}</div>
                              </td>
                              <td style={{ padding: '0.65rem 0.85rem' }}>
                                {sub.utr ? (
                                  <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-primary)', background: 'rgba(59, 130, 246, 0.1)', padding: '0.15rem 0.4rem', borderRadius: '4px' }}>
                                    {sub.utr}
                                  </span>
                                ) : (
                                  <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic', fontSize: '0.72rem' }}>
                                    Not provided
                                  </span>
                                )}
                              </td>
                              <td style={{ padding: '0.65rem 0.85rem' }}>
                                <span style={{ fontWeight: 800, color: 'var(--accent-success)', fontSize: '0.85rem' }}>
                                  ₹{Number(sub.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </span>
                              </td>
                              <td style={{ padding: '0.65rem 0.85rem' }}>
                                <span className="badge badge-blue" style={{ fontSize: '0.7rem' }}>
                                  {sub.paymentApp || 'UPI'}
                                </span>
                              </td>
                              <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)', fontSize: '0.72rem' }}>
                                {sub.submittedAt ? new Date(sub.submittedAt).toLocaleString('en-IN') : '-'}
                              </td>
                              <td style={{ padding: '0.65rem 0.85rem', maxWidth: '180px' }}>
                                {sub.vchNo && (
                                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Bill: {sub.vchNo}</div>
                                )}
                                {sub.notes && (
                                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                                    "{sub.notes}"
                                  </div>
                                )}
                                {!sub.vchNo && !sub.notes && <span style={{ color: 'var(--text-tertiary)' }}>-</span>}
                              </td>
                              <td style={{ padding: '0.65rem 0.85rem' }}>
                                {isVerified ? (
                                  <span className="badge badge-green" style={{ fontSize: '0.7rem' }}>
                                    ✓ Verified in Busy
                                  </span>
                                ) : (
                                  <span className="badge badge-amber" style={{ fontSize: '0.7rem' }}>
                                    ⏳ Pending Review
                                  </span>
                                )}
                              </td>
                              <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right' }}>
                                <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                                  {!isVerified && (
                                    <button
                                      type="button"
                                      onClick={() => handleVerifySubmission(sub.id)}
                                      className="btn btn-success btn-sm"
                                      style={{ fontSize: '0.72rem', padding: '0.3rem 0.6rem', fontWeight: 700 }}
                                      title="Confirm this UTR in your bank account and mark verified"
                                    >
                                      <Check size={12} />
                                      <span>Verify in Busy</span>
                                    </button>
                                  )}
                                  <a
                                    href={`https://wa.me/91${sub.phone}?text=${encodeURIComponent(
                                      `नमस्कार ${sub.customerName || ''} जी 🙏\n\nआपण जमा केलेला ₹${Number(sub.amount || 0).toLocaleString('en-IN')} चा पेमेंट${sub.utr ? ` (UTR: ${sub.utr})` : ''} आम्हाला मिळाला असून Busy ERP मध्ये जमा पावती नोंदवली आहे. धन्यवाद!`
                                    )}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="btn btn-secondary btn-sm"
                                    style={{ fontSize: '0.72rem', padding: '0.3rem 0.5rem', textDecoration: 'none' }}
                                    title="Send WhatsApp confirmation to customer"
                                  >
                                    <MessageSquare size={12} color="var(--accent-success)" />
                                    <span>Confirm WA</span>
                                  </a>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* ── 4. POPUP MODAL: Technical Settings & Tunnel Configuration Center (System UI Modal) ── */}
            {showPassbookSettingsModal && (
              <div className="modal-overlay" onClick={() => setShowPassbookSettingsModal(false)}>
                <div className="modal-content" style={{ maxWidth: '880px', width: '95%' }} onClick={e => e.stopPropagation()}>
                  
                  {/* Modal Header */}
                  <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                      <div className="stat-icon blue" style={{ width: '40px', height: '40px', minWidth: '40px' }}>
                        <Settings size={20} />
                      </div>
                      <div>
                        <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          Passbook &amp; Permanent Tunnel Configuration
                          <span className="badge badge-sky" style={{ textTransform: 'uppercase', fontSize: '0.65rem' }}>
                            Settings
                          </span>
                        </h2>
                        <p style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', margin: '0.15rem 0 0 0' }}>
                          Permanent Cloudflare domain routing, store profile &amp; multi-client deployment guide.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="modal-close"
                      onClick={() => setShowPassbookSettingsModal(false)}
                      title="Close Settings"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Modal Navigation Tabs (System UI Tab Pills) */}
                  <div style={{
                    display: 'flex',
                    background: 'var(--bg-tertiary)',
                    borderBottom: '1px solid var(--border-subtle)',
                    padding: '0.5rem 1.6rem',
                    gap: '0.5rem',
                    flexWrap: 'wrap'
                  }}>
                    {[
                      { key: 'DOMAIN', label: '🌐 Customer Website Link', icon: Globe },
                      { key: 'STORE', label: '🏪 Store Profile & UPI', icon: SlidersHorizontal },
                      { key: 'GUIDE', label: '📘 How to Set Up Guide', icon: FileText }
                    ].map(tab => {
                      const isActive = modalActiveTab === tab.key;
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => setModalActiveTab(tab.key)}
                          className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-ghost'}`}
                          style={{
                            borderRadius: 'var(--radius-md)',
                            fontWeight: isActive ? 700 : 500,
                            fontSize: '0.78rem'
                          }}
                        >
                          <Icon size={14} />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Modal Scrollable Body */}
                  <div style={{
                    padding: '1.5rem',
                    overflowY: 'auto',
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1.25rem',
                    background: 'var(--bg-secondary)'
                  }}>

                    {/* ═══ TAB 1: DOMAIN & CLOUDFLARE TUNNEL ═══ */}
                    {modalActiveTab === 'DOMAIN' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                        
                        {/* Live Tunnel Status Card */}
                        <div style={{
                          background: 'var(--bg-tertiary)',
                          border: '1px solid var(--border-subtle)',
                          padding: '1.25rem',
                          borderRadius: 'var(--radius-lg)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '1rem'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                            <div style={{
                              width: '42px',
                              height: '42px',
                              borderRadius: 'var(--radius-md)',
                              background: tunnelStatus.isPermanent ? 'var(--badge-green-bg)' : (tunnelStatus.running ? 'var(--badge-amber-bg)' : 'var(--badge-sky-bg)'),
                              color: tunnelStatus.isPermanent ? 'var(--accent-success)' : (tunnelStatus.running ? 'var(--accent-warning)' : 'var(--accent-info)'),
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}>
                              <Globe size={22} />
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                  Online Link Status:
                                </span>
                                {tunnelStatus.isPermanent ? (
                                  <span className="badge badge-green">
                                    🟢 Fixed Permanent Link
                                  </span>
                                ) : tunnelStatus.running ? (
                                  <span className="badge badge-amber">
                                    🟡 Quick 24h Link
                                  </span>
                                ) : (
                                  <span className="badge badge-neutral">
                                    ⚪ Offline
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                                {tunnelStatus.publicUrl ? (
                                  <span>Public Link: <strong style={{ color: 'var(--accent-primary)' }}>{tunnelStatus.publicUrl}</strong></span>
                                ) : (
                                  <span>Start online link so customers can open their passbook from anywhere.</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Quick Start / Restart / Stop Actions */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            {tunnelStatus.running ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleTunnelAction('restart', { tunnelType: tunnelStatus.tunnelType || 'QUICK' })}
                                  disabled={tunnelOperating}
                                  className="btn btn-secondary btn-sm"
                                  style={{ fontWeight: 600 }}
                                >
                                  <RefreshCw size={13} style={{ animation: tunnelOperating ? 'spin 1s linear infinite' : 'none' }} />
                                  <span>Restart</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTunnelAction('stop')}
                                  disabled={tunnelOperating}
                                  className="btn btn-danger btn-sm"
                                  style={{ fontWeight: 600 }}
                                >
                                  Stop
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleTunnelAction('start', { tunnelType: 'QUICK' })}
                                disabled={tunnelOperating || tunnelStatus.starting}
                                className="btn btn-primary"
                                style={{ fontWeight: 700 }}
                              >
                                <Globe size={15} />
                                <span>{tunnelOperating || tunnelStatus.starting ? 'Connecting...' : 'Go Online (Start Link)'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Permanent Mode Selector */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            Permanent Website Link Options:
                          </div>

                          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                            {[
                              { key: 'BUSYSYNC_SUBDOMAIN', label: '🌟 Option 1: Shop Subdomain (*.busysync.in)' },
                              { key: 'LOCALTUNNEL', label: '⚡ Option 2: Temporary Free Link (*.loca.lt)' },
                              { key: 'CLOUDFLARE_NAMED', label: '☁️ Option 3: Own Permanent Website Link' },
                              { key: 'CUSTOM', label: '🌐 Option 4: Custom Website / Static IP' }
                            ].map(opt => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => setPermanentModeTab(opt.key)}
                                className={`btn btn-sm ${permanentModeTab === opt.key ? 'btn-primary' : 'btn-ghost'}`}
                                style={{
                                  borderRadius: 'var(--radius-md)',
                                  fontWeight: permanentModeTab === opt.key ? 700 : 500
                                }}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Option 1: BusySync Official Subdomain */}
                        {permanentModeTab === 'BUSYSYNC_SUBDOMAIN' && (
                          <div style={{ background: 'var(--bg-tertiary)', padding: '1.2rem', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div>
                              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                <span>🌟 BusySync Official Domain (*.busysync.in) — Dedicated Client Subdomain</span>
                              </div>
                              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                                Assign a unique subdomain on <strong>busysync.in</strong> for each client machine (e.g. <code>client1.busysync.in</code>, <code>store1.busysync.in</code>).
                              </div>
                            </div>

                            {/* Subdomain Input & Preview */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                              <div>
                                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                                  1. Client Subdomain Handle:
                                </label>
                                <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                                  <span style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem', color: 'var(--text-tertiary)', background: 'var(--bg-tertiary)', borderRight: '1px solid var(--border-subtle)', userSelect: 'none' }}>
                                    https://
                                  </span>
                                  <input
                                    type="text"
                                    value={clientSubdomain}
                                    onChange={(e) => {
                                      const clean = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '');
                                      setClientSubdomain(clean);
                                      setPermCustomUrl(`https://${clean || 'passbook'}.busysync.in`);
                                    }}
                                    placeholder="client1 or store1"
                                    style={{
                                      flex: 1,
                                      background: 'transparent',
                                      border: 'none',
                                      padding: '0.45rem 0.65rem',
                                      color: 'var(--accent-primary)',
                                      fontWeight: 700,
                                      fontSize: '0.85rem',
                                      outline: 'none'
                                    }}
                                  />
                                  <span style={{ padding: '0.45rem 0.65rem', fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 700, background: 'var(--bg-tertiary)', borderLeft: '1px solid var(--border-subtle)', userSelect: 'none' }}>
                                    .busysync.in
                                  </span>
                                </div>
                                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Presets:</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const shopName = (busyReformatConfig.busyShopName || '').trim();
                                      let slug = shopName.toLowerCase().replace(/[^a-z0-9]/g, '');
                                      if (!slug || slug.length < 3) slug = 'client-' + Math.floor(100 + Math.random() * 900);
                                      setClientSubdomain(slug);
                                      setPermCustomUrl(`https://${slug}.busysync.in`);
                                    }}
                                    className="btn btn-ghost btn-sm"
                                    style={{ fontSize: '0.68rem', padding: '0.15rem 0.45rem' }}
                                  >
                                    Auto From Shop Name
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setClientSubdomain('passbook');
                                      setPermCustomUrl('https://passbook.busysync.in');
                                    }}
                                    className="btn btn-ghost btn-sm"
                                    style={{ fontSize: '0.68rem', padding: '0.15rem 0.45rem' }}
                                  >
                                    Default (passbook)
                                  </button>
                                </div>
                              </div>

                              <div>
                                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                                  2. Permanent Link Key (for this PC):
                                </label>
                                <input
                                  type="password"
                                  value={permCfToken}
                                  onChange={(e) => setPermCfToken(e.target.value)}
                                  placeholder="eyJhIjoi... (Paste permanent link key for this PC)"
                                  style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.45rem 0.65rem', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }}
                                />
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.35rem' }}>
                                  💡 Create a link key in Cloudflare Dashboard ➔ Networks ➔ Tunnels and paste it here.
                                </div>
                              </div>
                            </div>

                            {/* Live Preview & Connect Button */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Permanent Passbook Link:</span>
                                <code style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                                  https://{(clientSubdomain || 'passbook').trim().toLowerCase()}.busysync.in
                                </code>
                              </div>

                              <button
                                type="button"
                                disabled={tunnelOperating}
                                onClick={() => {
                                  const targetSub = (clientSubdomain || 'passbook').trim().toLowerCase();
                                  const targetUrl = `https://${targetSub}.busysync.in`;
                                  handleSavePermanentTunnel({
                                    tunnelType: 'CLOUDFLARE_NAMED',
                                    token: permCfToken,
                                    baseUrl: targetUrl,
                                    lockPermanent: true,
                                    restart: true
                                  });
                                }}
                                className="btn btn-primary"
                                style={{
                                  fontWeight: 700,
                                  fontSize: '0.82rem'
                                }}
                              >
                                {tunnelOperating ? <RefreshCw size={14} className="spinning" /> : <ShieldCheck size={14} />}
                                <span>{tunnelOperating ? 'Connecting...' : `🚀 Connect & Lock https://${(clientSubdomain || 'passbook').trim().toLowerCase()}.busysync.in`}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Option 2: Localtunnel */}
                        {permanentModeTab === 'LOCALTUNNEL' && (
                          <div style={{ background: 'var(--bg-tertiary)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                              Permanent Free Subdomain (No Account Required):
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>https://</span>
                              <input
                                type="text"
                                value={permSubdomain}
                                onChange={(e) => setPermSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                                placeholder="store-passbook"
                                style={{
                                  flex: 1,
                                  minWidth: '180px',
                                  background: 'var(--bg-secondary)',
                                  border: '1px solid var(--border-subtle)',
                                  borderRadius: 'var(--radius-md)',
                                  padding: '0.45rem 0.75rem',
                                  color: 'var(--accent-success)',
                                  fontWeight: 700,
                                  fontSize: '0.85rem'
                                }}
                              />
                              <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>.loca.lt</span>
                              <button
                                type="button"
                                disabled={tunnelOperating}
                                onClick={() => handleSavePermanentTunnel({
                                  tunnelType: 'LOCALTUNNEL',
                                  subdomain: permSubdomain || 'store',
                                  lockPermanent: true,
                                  baseUrl: `https://${(permSubdomain || 'store').trim()}.loca.lt`,
                                  restart: true
                                })}
                                className="btn btn-success"
                                style={{
                                  fontWeight: 700,
                                  fontSize: '0.82rem'
                                }}
                              >
                                {tunnelOperating ? 'Connecting...' : '🚀 1-Click Connect'}
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Option 3: Cloudflare Named */}
                        {permanentModeTab === 'CLOUDFLARE_NAMED' && (
                          <div style={{ background: 'var(--bg-tertiary)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                              <div>
                                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                                  Permanent Link Key:
                                </label>
                                <input
                                  type="password"
                                  value={permCfToken}
                                  onChange={(e) => setPermCfToken(e.target.value)}
                                  placeholder="eyJhIjoi..."
                                  style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.45rem 0.65rem', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                                />
                              </div>
                              <div>
                                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                                  Permanent Domain (e.g. https://passbook.myshop.com):
                                </label>
                                <input
                                  type="text"
                                  value={permCustomUrl}
                                  onChange={(e) => setPermCustomUrl(e.target.value)}
                                  placeholder="https://passbook.myshop.com"
                                  style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.45rem 0.65rem', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                                />
                              </div>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                disabled={tunnelOperating}
                                onClick={() => handleSavePermanentTunnel({
                                  tunnelType: 'CLOUDFLARE_NAMED',
                                  token: permCfToken,
                                  baseUrl: permCustomUrl,
                                  lockPermanent: true,
                                  restart: true
                                })}
                                className="btn btn-primary"
                                style={{
                                  fontWeight: 700,
                                  fontSize: '0.82rem'
                                }}
                              >
                                {tunnelOperating ? 'Connecting...' : '🔒 Connect Fixed Link'}
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Option 4: Custom URL / Static Lock */}
                        {permanentModeTab === 'CUSTOM' && (
                          <div style={{ background: 'var(--bg-tertiary)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                              Enter Custom Permanent URL / Domain:
                            </div>
                            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                              <input
                                type="text"
                                value={permCustomUrl}
                                onChange={(e) => setPermCustomUrl(e.target.value)}
                                placeholder="https://passbook.myshop.com or https://xxxx.ngrok-free.app"
                                style={{
                                  flex: 1,
                                  minWidth: '240px',
                                  background: 'var(--bg-secondary)',
                                  border: '1px solid var(--border-subtle)',
                                  borderRadius: 'var(--radius-md)',
                                  padding: '0.45rem 0.75rem',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.85rem'
                                }}
                              />
                              <button
                                type="button"
                                disabled={tunnelOperating}
                                onClick={() => handleSavePermanentTunnel({
                                  tunnelType: 'CUSTOM',
                                  baseUrl: permCustomUrl,
                                  lockPermanent: true,
                                  restart: false
                                })}
                                className="btn btn-primary"
                                style={{
                                  fontWeight: 700,
                                  fontSize: '0.82rem'
                                }}
                              >
                                💾 Save & Lock
                              </button>
                            </div>
                          </div>
                        )}

                      </div>
                    )}

                    {/* ═══ TAB 2: STORE PROFILE & UPI PAYMENTS ═══ */}
                    {modalActiveTab === 'STORE' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                        {/* Portal Base URL */}
                        <div>
                          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                            Passbook Base URL:
                          </label>
                          <input
                            type="text"
                            value={busyReformatConfig.busyPassbookBaseUrl || ''}
                            placeholder={`http://${window.location.hostname}:5173 (Default: Auto-detected)`}
                            onChange={(e) => setBusyReformatConfig(prev => ({ ...prev, busyPassbookBaseUrl: e.target.value }))}
                            style={{
                              width: '100%',
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: 'var(--radius-md)',
                              padding: '0.5rem 0.75rem',
                              color: 'var(--text-primary)',
                              fontSize: '0.82rem',
                              outline: 'none'
                            }}
                          />
                          <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                            <button
                              type="button"
                              onClick={() => {
                                const target = `https://${(clientSubdomain || 'passbook').trim().toLowerCase()}.busysync.in`;
                                handleToggleBusyReformat({ busyPassbookBaseUrl: target });
                              }}
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '0.7rem' }}
                            >
                              🌟 Set *.busysync.in Subdomain
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBusyReformat({ busyPassbookBaseUrl: 'https://passbook.busysync.in' })}
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '0.7rem' }}
                            >
                              🌐 Live Domain (passbook.busysync.in)
                            </button>
                            {busyReformatConfig.busyPassbookBaseUrl && (
                              <button
                                type="button"
                                onClick={() => handleToggleBusyReformat({ busyPassbookBaseUrl: 'https://passbook.busysync.in' })}
                                className="btn btn-danger btn-sm"
                                style={{ fontSize: '0.7rem' }}
                              >
                                Reset Live Default
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Shop Name & Phone */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                              Shop / Store Name:
                            </label>
                            <input
                              type="text"
                              value={busyReformatConfig.busyShopName || 'BusySync Store'}
                              onChange={(e) => setBusyReformatConfig(prev => ({ ...prev, busyShopName: e.target.value }))}
                              style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.45rem 0.65rem', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }}
                            />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                              Shop Phone / WhatsApp:
                            </label>
                            <input
                              type="text"
                              value={busyReformatConfig.busyShopPhone || ''}
                              placeholder="e.g. 9876543210"
                              onChange={(e) => setBusyReformatConfig(prev => ({ ...prev, busyShopPhone: e.target.value }))}
                              style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.45rem 0.65rem', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }}
                            />
                          </div>
                        </div>

                        {/* Subtitle & UPI ID */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                              Store Address / Subtitle:
                            </label>
                            <input
                              type="text"
                              value={busyReformatConfig.busyImageHeaderSubtitle || ''}
                              placeholder="e.g. Main Market Branch | Ph: +91 9876543210"
                              onChange={(e) => setBusyReformatConfig(prev => ({ ...prev, busyImageHeaderSubtitle: e.target.value }))}
                              style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.45rem 0.65rem', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }}
                            />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                              UPI ID for Payments (QR Code):
                            </label>
                            <input
                              type="text"
                              value={busyReformatConfig.busyUpiId || ''}
                              placeholder="e.g. yourshop@upi or merchant@okaxis"
                              onChange={(e) => setBusyReformatConfig(prev => ({ ...prev, busyUpiId: e.target.value }))}
                              style={{ width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.45rem 0.65rem', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }}
                            />
                          </div>
                        </div>

                        {/* Auto Append & Language */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', paddingTop: '0.35rem', borderTop: '1px dashed var(--border-subtle)' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={busyReformatConfig.busyAutoAppendPassbook !== false}
                              onChange={(e) => handleToggleBusyReformat({ busyAutoAppendPassbook: e.target.checked })}
                              style={{ width: '15px', height: '15px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                            />
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-primary)' }}>
                              Auto-Append Passbook Link to Invoice Messages
                            </span>
                          </label>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Default Language:</span>
                            <select
                              value={busyReformatConfig.busyPassbookDefaultLang || 'MARATHI'}
                              onChange={(e) => handleToggleBusyReformat({ busyPassbookDefaultLang: e.target.value })}
                              style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.25rem 0.5rem', color: 'var(--text-primary)', fontSize: '0.76rem', cursor: 'pointer' }}
                            >
                              <option value="MARATHI">Marathi</option>
                              <option value="ENGLISH">English</option>
                            </select>
                          </div>
                        </div>

                        {/* Detailed Account Ledger PDF Link Toggle */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', paddingTop: '0.35rem', borderTop: '1px dashed var(--border-subtle)' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={busyReformatConfig.enableLedgerPdfSharing !== false}
                              onChange={(e) => {
                                const val = e.target.checked;
                                handleToggleBusyReformat({ enableLedgerPdfSharing: val });
                                fetchCrmWaPreview({ ...busyReformatConfig, enableLedgerPdfSharing: val }, crmDocType);
                              }}
                              style={{ width: '15px', height: '15px', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                            />
                            <div>
                              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                📄 Detailed Account Ledger PDF Link (सविस्तर खाते उतारा)
                              </span>
                              <span style={{ display: 'block', fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                                Include direct link to downloadable Statement PDF in WhatsApp messages
                              </span>
                            </div>
                          </label>
                          <span className={`badge ${busyReformatConfig.enableLedgerPdfSharing !== false ? 'badge-green' : 'badge-slate'}`} style={{ fontSize: '0.7rem' }}>
                            {busyReformatConfig.enableLedgerPdfSharing !== false ? 'Enabled' : 'Disabled'}
                          </span>
                        </div>

                        {/* Passbook Mini-Store & Digital Catalog Notice */}
                        <div style={{
                          background: 'var(--bg-tertiary)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.75rem 0.9rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.75rem',
                          flexWrap: 'wrap'
                        }}>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                            <strong style={{ color: 'var(--text-primary)' }}>Catalog Display, Pricing &amp; Security PIN</strong> are managed in the <em>Passbook Mini-Store &amp; Catalog Display Customization</em> card on the Passbook tab.
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowPassbookSettingsModal(false)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.72rem', fontWeight: 700 }}
                          >
                            Edit Display Settings &rarr;
                          </button>
                        </div>

                        {/* Save Button */}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.4rem' }}>
                          <button
                            type="button"
                            onClick={() => handleToggleBusyReformat(busyReformatConfig)}
                            disabled={savingBusyReformat}
                            className="btn btn-primary"
                            style={{ fontWeight: 700, fontSize: '0.82rem' }}
                          >
                            {savingBusyReformat ? <RefreshCw size={13} className="spinning" /> : <CheckCircle2 size={14} />}
                            <span>Save Profile Configuration</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* ═══ TAB 3: DEPLOYMENT MANUAL & SETUP GUIDE ═══ */}
                    {modalActiveTab === 'GUIDE' && (
                      <CrmCloudflareGuideSection />
                    )}

                  </div>

                  {/* Modal Footer */}
                  <div style={{
                    padding: '0.9rem 1.6rem',
                    borderTop: '1px solid var(--border-subtle)',
                    background: 'var(--bg-tertiary)',
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: '0.5rem'
                  }}>
                    <button
                      type="button"
                      onClick={() => setShowPassbookSettingsModal(false)}
                      className="btn btn-primary"
                      style={{
                        padding: '0.5rem 1.4rem',
                        fontSize: '0.82rem',
                        fontWeight: 700
                      }}
                    >
                      Done / Close Settings
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}

        {/* Tab 2: WhatsApp Settings & Anti-Ban Controls */}
        {activeTab === 'settings' && (
          <div style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
            
            {/* Top Anti-Ban Protection Header & Card */}
            <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', padding: '1.75rem', borderRadius: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <ShieldCheck size={22} color="var(--accent-success)" />
                    Anti-Ban Protection &amp; Dispatch Controls
                  </h3>
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-tertiary)' }}>
                    Spreads automated WhatsApp dispatches across working hours with randomized anti-ban delay windows
                  </span>
                </div>

                <button
                  onClick={saveTemplate}
                  disabled={savingWaSettings}
                  style={{
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    border: 'none',
                    borderRadius: '0.65rem',
                    padding: '0.6rem 1.3rem',
                    color: '#ffffff',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    boxShadow: '0 4px 14px rgba(16,185,129,0.35)'
                  }}
                >
                  {savingWaSettings ? <RefreshCw size={15} className="spinning" /> : <Check size={15} />}
                  {savingWaSettings ? 'Saving Settings…' : '💾 Save WhatsApp Settings'}
                </button>
              </div>

              {/* ════════════════════════════════════════════════════════════════
                  SMART ANTI-BAN PROTECTION & AUTO-WARMUP ENGINE
              ════════════════════════════════════════════════════════════════ */}

              {/* 1. Automated Warm-Up Engine Hero Card */}
              <div className="glass-panel" style={{
                padding: '1.25rem',
                borderRadius: '0.75rem',
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(59, 130, 246, 0.05))',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                marginBottom: '1.25rem',
                boxShadow: '0 4px 18px rgba(0, 0, 0, 0.04)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
                      <Zap size={20} />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          Automated WhatsApp Warm-Up Engine
                        </span>
                        <span className={`badge ${warmupStatus?.isGraduated ? 'badge-green' : 'badge-amber'}`} style={{ fontSize: '0.72rem', textTransform: 'uppercase' }}>
                          {warmupStatus?.isGraduated ? '🏆 Full Capacity (1,000+ msgs)' : `🟢 Stage Day ${warmupStatus?.currentDay || 1} of 7: Warm-Up Active`}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '0.15rem 0 0 0' }}>
                        Protects new WhatsApp numbers from Meta spam bans by progressively ramping daily ceiling: <strong>50 ➔ 100 ➔ 200 ➔ 400 ➔ 600 ➔ 800 ➔ 1,000+ msgs</strong>.
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={handleResetWarmup}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.74rem', fontWeight: 700, gap: '0.35rem' }}
                      title="Reset warm-up to Day 1 (50 limit) when you link a fresh SIM/number"
                    >
                      <RefreshCw size={13} />
                      <span>Reset for New Number</span>
                    </button>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', background: 'var(--bg-secondary)', padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid var(--glass-border)' }}>
                      <input
                        type="checkbox"
                        checked={antiBanConfig.warmupEnabled !== false}
                        onChange={(e) => setAntiBanConfig({ ...antiBanConfig, warmupEnabled: e.target.checked })}
                        style={{ width: '15px', height: '15px', accentColor: '#10b981', cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Warm-Up Protection
                      </span>
                    </label>
                  </div>
                </div>

                {/* Progress Bar of Daily Ceiling */}
                <div style={{ background: 'var(--bg-secondary)', padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', marginBottom: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', fontSize: '0.78rem' }}>
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                      Today's Safe Message Quota (Warm-up Stage Day {warmupStatus?.currentDay || 1}):
                    </span>
                    <span style={{ fontWeight: 800, color: (warmupStatus?.sentToday || 0) >= (warmupStatus?.dailyCeiling || 200) ? '#ef4444' : '#10b981' }}>
                      {warmupStatus?.sentToday || 0} / {warmupStatus?.dailyCeiling || antiBanConfig.dailyCeilingLimit || 200} sent ({warmupStatus?.progressPercent || 0}%)
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '8px', background: 'var(--bg-primary)', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{
                      width: `${Math.min(100, warmupStatus?.progressPercent || 0)}%`,
                      height: '100%',
                      background: (warmupStatus?.sentToday || 0) >= (warmupStatus?.dailyCeiling || 200) ? '#ef4444' : 'linear-gradient(90deg, #10b981, #3b82f6)',
                      transition: 'width 0.4s ease'
                    }} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.35rem' }}>
                    <span>Remaining Today: {warmupStatus?.remaining !== undefined ? warmupStatus.remaining : 'Active'}</span>
                    <span>Reset Window: Midnight 00:00 IST</span>
                  </div>
                </div>

                {/* 7-Day Warm-up Visual Schedule Roadmap */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))', gap: '0.45rem' }}>
                  {[
                    { day: 1, limit: '50 msgs', label: 'Day 1' },
                    { day: 2, limit: '100 msgs', label: 'Day 2' },
                    { day: 3, limit: '200 msgs', label: 'Day 3' },
                    { day: 4, limit: '400 msgs', label: 'Day 4' },
                    { day: 5, limit: '600 msgs', label: 'Day 5' },
                    { day: 6, limit: '800 msgs', label: 'Day 6' },
                    { day: 7, limit: '1,000+ msgs', label: 'Day 7+' }
                  ].map(step => {
                    const isCurrent = (warmupStatus?.currentDay || 1) === step.day || (step.day === 7 && (warmupStatus?.currentDay || 1) >= 7);
                    const isPast = (warmupStatus?.currentDay || 1) > step.day;
                    return (
                      <div
                        key={step.day}
                        style={{
                          background: isCurrent ? 'rgba(16, 185, 129, 0.15)' : (isPast ? 'var(--bg-secondary)' : 'var(--bg-primary)'),
                          border: isCurrent ? '2px solid #10b981' : (isPast ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--glass-border)'),
                          borderRadius: '6px',
                          padding: '0.45rem',
                          textAlign: 'center'
                        }}
                      >
                        <div style={{ fontSize: '0.7rem', fontWeight: 800, color: isCurrent ? '#10b981' : (isPast ? 'var(--text-secondary)' : 'var(--text-tertiary)') }}>
                          {isPast ? '✔ ' : ''}{step.label}
                        </div>
                        <div style={{ fontSize: '0.68rem', fontWeight: 700, color: isCurrent ? '#10b981' : 'var(--text-primary)' }}>
                          {step.limit}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2. Dynamic Delay Jitter & Working Hours Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
                {/* Delay Jitter Box */}
                <div className="glass-panel" style={{ padding: '1.1rem', borderRadius: '0.6rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem', margin: 0 }}>
                      <Clock size={15} color="var(--accent-primary)" />
                      Dynamic Delay Jitter (4s – 14s)
                    </label>
                    <span style={{ fontSize: '0.68rem', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 700 }}>
                      GAUSSIAN JITTER
                    </span>
                  </div>
                  <p style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', margin: '0 0 0.65rem 0' }}>
                    Randomizes delay intervals between messages with microsecond decimal variations (e.g. 7.42s) to emulate natural human typing and avoid robotic cadence.
                  </p>

                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '0.65rem' }}>
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Min Delay (Sec)</span>
                      <input 
                        type="number"
                        min="2"
                        max="60"
                        value={antiBanConfig.minDelaySeconds}
                        onChange={(e) => setAntiBanConfig({ ...antiBanConfig, minDelaySeconds: Number(e.target.value) })}
                        style={{ width: '100%', padding: '0.45rem', borderRadius: '6px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: 700 }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Max Delay (Sec)</span>
                      <input 
                        type="number"
                        min="4"
                        max="120"
                        value={antiBanConfig.maxDelaySeconds}
                        onChange={(e) => setAntiBanConfig({ ...antiBanConfig, maxDelaySeconds: Number(e.target.value) })}
                        style={{ width: '100%', padding: '0.45rem', borderRadius: '6px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: 700 }}
                      />
                    </div>
                  </div>

                  {/* Preset Quick Buttons */}
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {[
                      { label: '⚡ Fast Safe (4s – 14s)', min: 4, max: 14 },
                      { label: '🛡️ High Caution (8s – 20s)', min: 8, max: 20 },
                      { label: '🐢 Bulk Promo (15s – 35s)', min: 15, max: 35 }
                    ].map(p => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setAntiBanConfig({ ...antiBanConfig, minDelaySeconds: p.min, maxDelaySeconds: p.max })}
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: '0.68rem', padding: '0.15rem 0.45rem', border: '1px solid var(--glass-border)' }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Business Hours & Daily Ceiling */}
                <div className="glass-panel" style={{ padding: '1.1rem', borderRadius: '0.6rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                    <Sliders size={15} style={{ marginRight: 6, verticalAlign: 'middle', color: 'var(--accent-warning)' }} />
                    Business Working Hours Window
                  </label>
                  <p style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', margin: '0 0 0.65rem 0' }}>
                    Messages queued outside this window will be paused safely until business hours resume, avoiding night-time spam flags.
                  </p>

                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <input 
                      type="time"
                      value={antiBanConfig.workingHoursStart}
                      onChange={(e) => setAntiBanConfig({ ...antiBanConfig, workingHoursStart: e.target.value })}
                      style={{ flex: 1, padding: '0.45rem', borderRadius: '6px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                    />
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>to</span>
                    <input 
                      type="time"
                      value={antiBanConfig.workingHoursEnd}
                      onChange={(e) => setAntiBanConfig({ ...antiBanConfig, workingHoursEnd: e.target.value })}
                      style={{ flex: 1, padding: '0.45rem', borderRadius: '6px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                    />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', minWidth: '120px' }}>Custom Daily Ceiling:</span>
                    <input 
                      type="number"
                      value={antiBanConfig.dailyCeilingLimit}
                      onChange={(e) => setAntiBanConfig({ ...antiBanConfig, dailyCeilingLimit: Number(e.target.value) })}
                      style={{ flex: 1, padding: '0.4rem 0.5rem', borderRadius: '6px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                    />
                  </div>
                </div>
              </div>

              {/* 3. Spintax AI Studio & Live Variation Spinner */}
              <div className="glass-panel" style={{
                padding: '1.25rem',
                borderRadius: '0.75rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                marginBottom: '1.25rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.65rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Sparkles size={18} color="#8b5cf6" />
                    <div>
                      <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        Spintax AI: Dynamic Message Phrasing Engine
                      </span>
                      <span className="badge badge-purple" style={{ marginLeft: '0.5rem', fontSize: '0.68rem' }}>
                        Anti-Fingerprint
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.76rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={antiBanConfig.spintaxEnabled !== false}
                        onChange={(e) => setAntiBanConfig({ ...antiBanConfig, spintaxEnabled: e.target.checked })}
                        style={{ width: '15px', height: '15px', accentColor: '#8b5cf6', cursor: 'pointer' }}
                      />
                      <span>Random Word Choices <code>&#123;A|B&#125;</code></span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.76rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={antiBanConfig.spintaxAiEnabled !== false}
                        onChange={(e) => setAntiBanConfig({ ...antiBanConfig, spintaxAiEnabled: e.target.checked })}
                        style={{ width: '15px', height: '15px', accentColor: '#8b5cf6', cursor: 'pointer' }}
                      />
                      <span>AI Auto-Greeting Variator</span>
                    </label>
                  </div>
                </div>

                <p style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', margin: '0 0 0.75rem 0' }}>
                  Creates slightly different wording for each outgoing message using <code>&#123;Option 1|Option 2|Option 3&#125;</code> so bulk bills do not look identical to WhatsApp.
                </p>

                {/* Spintax Quick-Insert Chips */}
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, alignSelf: 'center', marginRight: '0.2rem' }}>Quick Snippets:</span>
                  {[
                    { label: '🌾 Marathi Greetings', snip: '{नमस्कार|सस्नेह नमस्कार|सादर प्रणाम|सप्रेम नमस्कार}' },
                    { label: '🙏 Marathi Thanks', snip: '{खरेदी केल्याबद्दल मनःपूर्वक धन्यवाद!|आमच्या दुकानाला भेट दिल्याबद्दल मनापासून आभार!|आपल्या सहकार्याबद्दल धन्यवाद!}' },
                    { label: '💼 English Greetings', snip: '{Dear|Hello|Respected|Warm greetings to}' },
                    { label: '✨ English Thanks', snip: '{Thank you for your business!|Thank you for shopping with us!|We appreciate your prompt association!}' },
                    { label: '🤝 Sign-offs', snip: '{आपला स्नेही|आपले नम्र|आपला विश्वासू}' }
                  ].map(c => (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => setSpintaxTestInput(prev => prev ? prev + ' ' + c.snip : c.snip)}
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: '0.69rem', padding: '0.15rem 0.45rem', border: '1px solid rgba(139, 92, 246, 0.3)', color: '#8b5cf6', background: 'rgba(139, 92, 246, 0.08)' }}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                {/* Live Spintax Tester Input & Action */}
                <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <textarea
                    rows={2}
                    value={spintaxTestInput}
                    onChange={(e) => setSpintaxTestInput(e.target.value)}
                    placeholder="Enter message with {Option 1|Option 2|Option 3} to test variations..."
                    style={{ flex: 1, minWidth: '280px', padding: '0.55rem', borderRadius: '6px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.78rem', fontFamily: 'monospace' }}
                  />
                  <button
                    type="button"
                    onClick={handleTestSpintax}
                    disabled={spintaxTesting}
                    className="btn btn-primary btn-sm"
                    style={{ padding: '0.55rem 1rem', fontWeight: 700, fontSize: '0.78rem', gap: '0.35rem', background: '#8b5cf6', border: 'none' }}
                  >
                    {spintaxTesting ? <RefreshCw size={14} className="spinning" /> : <Play size={14} />}
                    <span>🎲 Spin 3 Variations</span>
                  </button>
                </div>

                {/* Spun Samples Output Grid */}
                {spintaxTestSamples.length > 0 && (
                  <div style={{ marginTop: '0.85rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.6rem' }}>
                    {spintaxTestSamples.map((sample, idx) => (
                      <div
                        key={idx}
                        style={{
                          background: 'var(--bg-primary)',
                          border: '1px solid rgba(139, 92, 246, 0.25)',
                          borderRadius: '6px',
                          padding: '0.65rem',
                          fontSize: '0.75rem',
                          position: 'relative'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem', fontSize: '0.67rem', color: '#8b5cf6', fontWeight: 800 }}>
                          <span>Sample #{idx + 1} (Unique Hash)</span>
                          <span>🔒 Salted</span>
                        </div>
                        <div style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.4 }}>
                          {sample}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Advanced Anti-Ban Safeguards & Human Simulation */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
                <div className="glass-panel" style={{ padding: '1.1rem', borderRadius: '0.6rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.6rem' }}>
                    <Activity size={15} style={{ marginRight: 6, verticalAlign: 'middle', color: '#10b981' }} />
                    Human Presence &amp; Natural Typing Indicator
                  </label>
                  <div style={{ marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <input 
                      type="checkbox" 
                      id="humanSimCheckCrm"
                      checked={antiBanConfig.humanSimulationEnabled}
                      onChange={(e) => setAntiBanConfig({ ...antiBanConfig, humanSimulationEnabled: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#10b981', cursor: 'pointer' }}
                    />
                    <label htmlFor="humanSimCheckCrm" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
                      Simulate genuine <em>"typing..."</em> presence before send
                    </label>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', minWidth: '130px' }}>Typing Speed (ms/char):</span>
                    <input 
                      type="number"
                      value={antiBanConfig.typingDelayPerCharMs}
                      onChange={(e) => setAntiBanConfig({ ...antiBanConfig, typingDelayPerCharMs: Number(e.target.value) })}
                      style={{ flex: 1, padding: '0.4rem 0.5rem', borderRadius: '6px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                    />
                  </div>
                </div>

                <div className="glass-panel" style={{ padding: '1.1rem', borderRadius: '0.6rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.6rem' }}>
                    <ShieldCheck size={15} style={{ marginRight: 6, verticalAlign: 'middle', color: '#3b82f6' }} />
                    Burst Limit &amp; Protection Circuit Breakers
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', minWidth: '120px' }}>Burst Message Limit:</span>
                    <input 
                      type="number"
                      value={antiBanConfig.burstProtectionLimit}
                      onChange={(e) => setAntiBanConfig({ ...antiBanConfig, burstProtectionLimit: Number(e.target.value) })}
                      style={{ flex: 1, padding: '0.4rem 0.5rem', borderRadius: '6px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <input 
                      type="checkbox" 
                      id="circuitBreakerCheckCrm"
                      checked={antiBanConfig.autoCircuitBreaker}
                      onChange={(e) => setAntiBanConfig({ ...antiBanConfig, autoCircuitBreaker: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#3b82f6', cursor: 'pointer' }}
                    />
                    <label htmlFor="circuitBreakerCheckCrm" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', cursor: 'pointer', userSelect: 'none' }}>
                      Auto Circuit Breaker (halts queue on server disconnects)
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Templates, Footers & Signatures */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', padding: '1.5rem', borderRadius: 'var(--radius-lg)' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Layers size={18} color="var(--accent-primary)" />
                Message Footers &amp; Ledger Templates
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
                {/* Payment Reminder */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Payment Reminder Template
                  </label>
                  <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                    {['{{partyName}}', '{{balance}}', '{{overdueDays}}', '{{companyName}}'].map(v => (
                      <span key={v} style={{ fontSize: '0.72rem', background: 'rgba(16, 185, 129, 0.12)', color: 'var(--accent-success)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: '0.1rem 0.45rem', borderRadius: '4px', fontWeight: 600 }}>{v}</span>
                    ))}
                  </div>
                  <textarea 
                    value={paymentReminderTemplate}
                    onChange={(e) => setPaymentReminderTemplate(e.target.value)}
                    rows={4}
                    style={{ width: '100%', padding: '0.65rem 0.75rem', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none', resize: 'vertical' }}
                  />
                </div>

                {/* Party Ledger Share */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Party Ledger Share Template
                  </label>
                  <div style={{ height: '24px', marginBottom: '0.4rem' }} />
                  <textarea 
                    value={partyLedgerTemplate}
                    onChange={(e) => setPartyLedgerTemplate(e.target.value)}
                    rows={4}
                    style={{ width: '100%', padding: '0.65rem 0.75rem', background: 'var(--bg-tertiary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none', resize: 'vertical' }}
                  />
                </div>
              </div>

              {/* Global Signature */}
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Global Message Footer / Signature
                  </label>
                  <span style={{ fontSize: '0.7rem', color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 600 }}>
                    🔓 Active & Editable
                  </span>
                </div>
                <textarea 
                  value={globalFooter || ''}
                  onChange={(e) => setGlobalFooter(e.target.value)}
                  rows={2}
                  placeholder="🚀 *Powered by BusySync*"
                  style={{ 
                    width: '100%', 
                    padding: '0.65rem 0.75rem', 
                    background: 'var(--bg-tertiary)', 
                    border: '1px solid var(--border-subtle)', 
                    borderRadius: 'var(--radius-md)', 
                    color: 'var(--text-primary)', 
                    fontSize: '0.84rem', 
                    outline: 'none', 
                    resize: 'vertical',
                    cursor: 'text'
                  }}
                />
                <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary, #64748b)', marginTop: '0.25rem' }}>
                  Global signature appended to WhatsApp dispatches and voucher text messages. Leave blank if not required.
                </div>
              </div>

              {/* Universal PDF Footer */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    📄 Universal PDF Generation Footer
                  </label>
                  <span style={{ fontSize: '0.7rem', color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 600 }}>
                    🔓 Active & Editable
                  </span>
                </div>
                <textarea 
                  value={universalPdfFooterText || ''}
                  onChange={(e) => setUniversalPdfFooterText(e.target.value)}
                  placeholder="Generated by BusySync | Enterprise Accounting & WhatsApp Automation"
                  rows={2}
                  style={{ 
                    width: '100%', 
                    padding: '0.65rem 0.75rem', 
                    background: 'var(--bg-tertiary)', 
                    border: '1px solid var(--border-subtle)', 
                    borderRadius: 'var(--radius-md)', 
                    color: 'var(--text-primary)', 
                    fontSize: '0.84rem', 
                    outline: 'none', 
                    resize: 'vertical',
                    cursor: 'text'
                  }}
                />
                <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary, #64748b)', marginTop: '0.25rem' }}>
                  Custom footer banner printed at the bottom of all shared PDF documents, Party Ledgers, Item Ledgers, receipts, and vouchers.
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button 
                  onClick={saveTemplate}
                  disabled={savingWaSettings}
                  style={{
                    padding: '0.7rem 2rem',
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 'var(--radius-md)',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(16,185,129,0.35)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem'
                  }}
                >
                  {savingWaSettings ? <RefreshCw size={16} className="spinning" /> : <Check size={16} />}
                  {savingWaSettings ? 'Saving Settings…' : 'Save WhatsApp Configurations'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Auto Stock Alerts */}
        {activeTab === 'stock-alerts' && (
          <div style={{ padding: '1.5rem' }}>
            {/* Top Toolbar Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <BellRing size={22} color="var(--accent-primary)" /> Automated Stock Info Rules
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  Smart inventory triggers, consolidated stock digests, evening scheduled dispatch, and branded PDF reports
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                <button 
                  onClick={fetchStockRules}
                  style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    color: 'var(--text-primary)',
                    borderRadius: '0.5rem',
                    padding: '0.55rem 0.9rem',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem'
                  }}
                  title="Refresh Rules"
                >
                  <RefreshCw size={14} /> Refresh
                </button>
                <button 
                  onClick={handleOpenNewRule}
                  style={{
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '0.5rem',
                    padding: '0.55rem 1.15rem',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
                  }}
                >
                  <Plus size={16} /> Create Stock Alert Rule
                </button>
              </div>
            </div>

            {/* Feature Highlights Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem', marginBottom: '1.5rem' }}>
              <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.7rem', padding: '0.9rem 1.1rem' }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>Active Alert Rules</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--accent-primary)', marginTop: '0.2rem' }}>
                  {stockRules.filter(r => r.isActive).length} / {stockRules.length}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>Scheduled background monitors</div>
              </div>
              <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.7rem', padding: '0.9rem 1.1rem' }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>Consolidated Digests</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#10b981', marginTop: '0.2rem' }}>
                  {stockRules.filter(r => (r.dispatchMode || 'CONSOLIDATED') === 'CONSOLIDATED').length} Rules
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>Anti-spam single message + PDF</div>
              </div>
              <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.7rem', padding: '0.9rem 1.1rem' }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>Smart Trigger Modes</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#f59e0b', marginTop: '0.2rem' }}>
                  4 Filters
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>All / Low Stock / Out of Stock / Movement</div>
              </div>
            </div>

            {/* Rules Table */}
            <div style={{ overflowX: 'auto', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem' }}>
              <table className="page-table" style={{ width: '100%' }}>
                <thead>
                  <tr style={{ background: 'rgba(0,0,0,0.05)' }}>
                    <th style={{ paddingLeft: '1.25rem' }}>Rule Name & Role</th>
                    <th>Trigger Condition</th>
                    <th>Mode & Schedule</th>
                    <th>Monitored Scope</th>
                    <th>WhatsApp Recipients</th>
                    <th>Last Sent</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center', paddingRight: '1.25rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {stockRules.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ padding: '3.5rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                          <BellRing size={36} color="var(--text-tertiary)" />
                          <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>No stock alert rules created yet</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', maxWidth: '400px' }}>
                            Create your first automated rule to dispatch daily evening stock digests to your mobile phone or godown keeper.
                          </div>
                          <button
                            onClick={handleOpenNewRule}
                            style={{
                              marginTop: '0.5rem',
                              background: 'var(--accent-primary)',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '0.4rem',
                              padding: '0.45rem 1rem',
                              fontSize: '0.82rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            + Create First Rule
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    stockRules.map(rule => {
                      const condition = rule.triggerCondition || 'ALL';
                      const mode = rule.dispatchMode || 'CONSOLIDATED';
                      const threshold = rule.stockThreshold !== undefined ? rule.stockThreshold : 10;
                      const role = rule.recipientRole || 'OWNER';
                      const schedule = rule.scheduleTime ? rule.scheduleTime : '20:30';
                      const scopeText = rule.selectedGroup && rule.selectedGroup !== 'ALL_GROUPS'
                        ? `🏷️ Group: ${rule.selectedGroup}`
                        : (rule.items?.length ? `📦 ${rule.items.length} Specific Items` : '🌐 All Catalog Items');

                      return (
                        <tr key={rule.id} className="table-row-hover">
                          <td style={{ paddingLeft: '1.25rem' }}>
                            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.88rem' }}>{rule.name}</div>
                            <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.2rem' }}>
                              <span style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem', borderRadius: '0.3rem', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-primary)', fontWeight: 600 }}>
                                {role === 'OWNER' ? '👤 Shop Owner' : (role === 'GODOWN_STAFF' ? '🏭 Godown Keeper' : (role === 'SUPPLIER_REP' ? '🏢 Supplier Rep' : '👥 Custom'))}
                              </span>
                              <span style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem', borderRadius: '0.3rem', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontWeight: 600 }}>
                                {rule.language || 'MARATHI'}
                              </span>
                              {rule.includeHealthSummary === false && (
                                <span style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem', borderRadius: '0.3rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', fontWeight: 600 }}>
                                  Summary Off
                                </span>
                              )}
                            </div>
                          </td>

                          <td>
                            {condition === 'LOW_STOCK' && (
                              <span style={{ fontSize: '0.74rem', padding: '0.2rem 0.55rem', borderRadius: '0.4rem', background: 'rgba(245, 158, 11, 0.15)', color: '#d97706', border: '1px solid rgba(245, 158, 11, 0.3)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <AlertTriangle size={12} /> Low Stock (≤ {threshold})
                              </span>
                            )}
                            {condition === 'OUT_OF_STOCK' && (
                              <span style={{ fontSize: '0.74rem', padding: '0.2rem 0.55rem', borderRadius: '0.4rem', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                🚨 Out of Stock (≤ 0)
                              </span>
                            )}
                            {condition === 'MOVEMENT_ONLY' && (
                              <span style={{ fontSize: '0.74rem', padding: '0.2rem 0.55rem', borderRadius: '0.4rem', background: 'rgba(99, 102, 241, 0.15)', color: '#6366f1', border: '1px solid rgba(99, 102, 241, 0.3)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                🔄 Active Movement
                              </span>
                            )}
                            {condition === 'ALL' && (
                              <span style={{ fontSize: '0.74rem', padding: '0.2rem 0.55rem', borderRadius: '0.4rem', background: 'var(--glass-bg-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--glass-border)', fontWeight: 600 }}>
                                📦 Always Send All
                              </span>
                            )}
                          </td>

                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: mode === 'CONSOLIDATED' ? '#10b981' : 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                {mode === 'CONSOLIDATED' ? '📑 Consolidated Digest' : '📄 Individual Item(s)'}
                              </span>
                              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Clock size={11} /> {rule.interval} at {schedule}
                              </span>
                            </div>
                          </td>

                          <td>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-primary)', fontWeight: 500 }}>
                              {scopeText}
                            </span>
                          </td>

                          <td>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontFamily: 'monospace', fontWeight: 600 }}>
                              {rule.whatsappNumber}
                            </div>
                          </td>

                          <td style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                            {rule.lastSent ? new Date(rule.lastSent).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Never'}
                          </td>

                          <td>
                            <button 
                              onClick={() => toggleStockRule(rule.id, rule.isActive)}
                              style={{
                                padding: '0.25rem 0.65rem',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                borderRadius: '0.4rem',
                                border: 'none',
                                cursor: 'pointer',
                                background: rule.isActive ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                color: rule.isActive ? '#10b981' : '#ef4444'
                              }}
                            >
                              {rule.isActive ? '● Active' : '○ Paused'}
                            </button>
                          </td>

                          <td style={{ textAlign: 'center', paddingRight: '1.25rem' }}>
                            <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                              <button 
                                onClick={() => sendNowStockRule(rule.id)} 
                                style={{ background: '#10b981', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.3rem 0.65rem', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                                title="Trigger Alert Now"
                              >
                                <Send size={11} /> Trigger
                              </button>
                              <button 
                                onClick={() => {
                                  setPdfViewerTitle(`Stock Alert PDF Preview — ${rule.name}`);
                                  const token = typeof window !== 'undefined' ? localStorage.getItem('busysync_token') : null;
                                  setPdfViewerUrl(`/api/crm/stock-alerts/${rule.id}/preview-pdf?t=${Date.now()}${token ? `&token=${encodeURIComponent(token)}` : ''}`);
                                }} 
                                style={{ background: 'rgba(59, 130, 246, 0.12)', color: 'var(--accent-primary)', border: '1px solid rgba(59, 130, 246, 0.3)', borderRadius: '0.4rem', padding: '0.3rem 0.65rem', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                                title="View Consolidated PDF Report"
                              >
                                <ScrollText size={11} /> View PDF
                              </button>
                              <button 
                                onClick={() => openRuleLogs(rule)}
                                style={{ background: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6', border: '1px solid rgba(139, 92, 246, 0.3)', borderRadius: '0.4rem', padding: '0.3rem 0.6rem', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                                title="View Sent History & Delivery Logs"
                              >
                                <History size={11} /> Logs {rule.logs?.length ? `(${rule.logs.length})` : ''}
                              </button>
                              <button 
                                onClick={() => handleEditRule(rule)} 
                                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '0.4rem', padding: '0.3rem 0.55rem', fontSize: '0.75rem', fontWeight: 500, cursor: 'pointer' }}
                                title="Edit Rule"
                              >
                                Edit
                              </button>
                              <button 
                                onClick={() => deleteStockRule(rule.id)} 
                                style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444', border: 'none', borderRadius: '0.4rem', padding: '0.3rem 0.5rem', fontSize: '0.75rem', cursor: 'pointer' }}
                                title="Delete Rule"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 4: Multi-Level WhatsApp Chatbot & Automations Builder */}
        {activeTab === 'chatbot' && (
          <div style={{ padding: '1.5rem' }}>
            {/* Top Toolbar Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', background: 'var(--glass-bg-subtle)', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid var(--glass-border)' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <Bot size={24} color="var(--accent-primary)" /> Multi-Level WhatsApp Chatbot & Automations Builder
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  Build, customize, edit and test multi-level automated menus, customer ledgers, live stock queries, and support flows.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button 
                  onClick={() => handleOpenTestModal('hi')}
                  style={{ background: 'var(--accent-success)', color: '#fff', border: 'none', borderRadius: '0.5rem', padding: '0.55rem 1.1rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Send size={15} /> 🧪 Test Bot via WhatsApp
                </button>
                <button 
                  onClick={() => handleOpenAddNode('')}
                  style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', borderRadius: '0.5rem', padding: '0.55rem 1.1rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Plus size={16} /> + Add Automation Node
                </button>
                <button 
                  onClick={handleResetDefaultNodes}
                  style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-secondary)', borderRadius: '0.5rem', padding: '0.55rem 0.9rem', fontSize: '0.82rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <RefreshCw size={14} /> Reset Defaults
                </button>
              </div>

            </div>

            {/* Master Bot Switch & Trigger Keywords */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ padding: '1rem 1.25rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.65rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>Master Bot Engine Switch</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Automatically respond to incoming customer messages via WhatsApp</div>
                </div>
                <input 
                  type="checkbox" 
                  checked={chatbotSettings.isActive || false} 
                  onChange={() => setChatbotSettings({ ...chatbotSettings, isActive: !chatbotSettings.isActive })}
                  style={{ width: 18, height: 18, cursor: 'pointer' }}
                />
              </div>

              <div style={{ padding: '1rem 1.25rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.65rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase', marginBottom: '0.2rem' }}>Main Menu Trigger Keywords</label>
                  <input 
                    type="text" 
                    value={chatbotSettings.triggerWords || ''} 
                    onChange={(e) => setChatbotSettings({ ...chatbotSettings, triggerWords: e.target.value })}
                    placeholder="hi, hello, menu, start, help, 0"
                    style={{ width: '100%', padding: '0.4rem 0.65rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.4rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }}
                  />
                </div>
                <button onClick={saveChatbotSettings} style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', padding: '0.55rem 0.9rem', borderRadius: '0.5rem', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', marginTop: '1rem' }}>
                  Save Master Config
                </button>
              </div>
            </div>

            {/* Main Interactive Grid: Tree Builder (Left) + Sandbox Simulator (Right) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: '1.5rem', marginBottom: '2rem' }}>
              
              {/* Left Column: Visual Multi-Level Tree Structure */}
              <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', padding: '1.25rem', borderRadius: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)' }}>
                  <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Layers size={18} color="var(--accent-primary)" /> Configured Multi-Level Menu Tree
                  </h4>
                  <span style={{ fontSize: '0.76rem', background: 'var(--bg-secondary)', color: 'var(--accent-primary)', border: '1px solid var(--glass-border)', padding: '0.2rem 0.6rem', borderRadius: '99px', fontWeight: 600 }}>
                    {chatbotNodes.length} Nodes Configured
                  </span>
                </div>

                {chatbotNodes.length === 0 ? (
                  <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    <Bot size={36} style={{ opacity: 0.4, marginBottom: '0.75rem' }} />
                    <p style={{ margin: '0 0 1rem 0', fontSize: '0.9rem' }}>No chatbot options defined yet.</p>
                    <button onClick={handleResetDefaultNodes} style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', padding: '0.5rem 1rem', borderRadius: '0.5rem', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>
                      Load Default 5-Option Menu
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Filter Root Nodes */}
                    {chatbotNodes.filter(n => !n.parentKey).sort((a,b) => a.sortOrder - b.sortOrder).map(rootNode => {
                      const childNodes = chatbotNodes.filter(n => n.parentKey === rootNode.triggerKey).sort((a,b) => a.sortOrder - b.sortOrder);
                      
                      const getActionBadgeColor = (action) => {
                        if (action === 'LEDGER_SUMMARY') return { bg: 'rgba(16, 185, 129, 0.12)', fg: 'var(--accent-success)', border: 'rgba(16, 185, 129, 0.3)' };
                        if (action === 'SUB_MENU') return { bg: 'rgba(59, 130, 246, 0.12)', fg: 'var(--accent-primary)', border: 'rgba(59, 130, 246, 0.3)' };
                        if (action === 'STOCK_SEARCH') return { bg: 'rgba(245, 158, 11, 0.12)', fg: 'var(--accent-warning)', border: 'rgba(245, 158, 11, 0.3)' };
                        if (action === 'LOYALTY_SUMMARY') return { bg: 'rgba(168, 85, 247, 0.12)', fg: '#a855f7', border: 'rgba(168, 85, 247, 0.3)' };
                        if (action === 'SUPPORT_REQUEST') return { bg: 'rgba(236, 72, 153, 0.12)', fg: '#ec4899', border: 'rgba(236, 72, 153, 0.3)' };
                        if (action === 'CATALOGUE_ITEMS') return { bg: 'rgba(14, 165, 233, 0.12)', fg: '#0ea5e9', border: 'rgba(14, 165, 233, 0.3)' };
                        return { bg: 'var(--bg-secondary)', fg: 'var(--text-secondary)', border: 'var(--glass-border)' };
                      };

                      const rootBadge = getActionBadgeColor(rootNode.actionType);

                      return (
                        <div key={rootNode.id} style={{ background: 'var(--bg-secondary)', border: `1px solid ${rootNode.isActive ? 'var(--glass-border)' : 'rgba(239,68,68,0.2)'}`, borderRadius: '0.65rem', overflow: 'hidden' }}>
                          
                          {/* Root Node Header */}
                          <div style={{ padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', background: 'var(--glass-bg-subtle)', borderBottom: childNodes.length > 0 ? '1px solid var(--glass-border)' : 'none' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1, minWidth: 0 }}>
                              <span style={{ width: 32, height: 32, borderRadius: '0.4rem', background: 'var(--accent-primary)', color: '#fff', fontWeight: 800, fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center', shrink: 0 }}>
                                {rootNode.triggerKey}
                              </span>
                              <div style={{ overflow: 'hidden' }}>
                                <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {rootNode.title}
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.15rem' }}>
                                  <span style={{ fontSize: '0.7rem', padding: '0.1rem 0.45rem', borderRadius: '4px', background: rootBadge.bg, color: rootBadge.fg, border: `1px solid ${rootBadge.border}`, fontWeight: 700 }}>
                                    {rootNode.actionType}
                                  </span>
                                  {!rootNode.isActive && (
                                    <span style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem', borderRadius: '4px', background: 'rgba(239,68,68,0.12)', color: 'var(--accent-danger)', fontWeight: 600 }}>Paused</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Node Actions */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              {rootNode.actionType === 'SUB_MENU' && (
                                <button onClick={() => handleOpenAddNode(rootNode.triggerKey)} title="Add Nested Sub-Option" style={{ background: 'rgba(59, 130, 246, 0.12)', color: 'var(--accent-primary)', border: 'none', padding: '0.3rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                                  <Plus size={13} /> Sub-Option
                                </button>
                              )}
                              <button onClick={() => handleOpenEditNode(rootNode)} title="Edit Node" style={{ background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.3rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.75rem', cursor: 'pointer' }}>
                                <Edit2 size={13} />
                              </button>
                              <button onClick={() => handleToggleNodeActive(rootNode)} title={rootNode.isActive ? 'Pause Node' : 'Activate Node'} style={{ background: rootNode.isActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)', color: rootNode.isActive ? 'var(--accent-success)' : 'var(--accent-danger)', border: 'none', padding: '0.3rem 0.5rem', borderRadius: '0.4rem', fontSize: '0.75rem', cursor: 'pointer' }}>
                                {rootNode.isActive ? <Power size={13} /> : <Play size={13} />}
                              </button>
                              <button onClick={() => handleDeleteNode(rootNode.id)} title="Delete Node" style={{ background: 'rgba(239, 68, 68, 0.12)', color: 'var(--accent-danger)', border: 'none', padding: '0.3rem 0.5rem', borderRadius: '0.4rem', fontSize: '0.75rem', cursor: 'pointer' }}>
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          {/* Nested Child Nodes */}
                          {childNodes.length > 0 && (
                            <div style={{ padding: '0.75rem 1rem 0.85rem 2rem', background: 'rgba(0,0,0,0.12)', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                              {childNodes.map(child => {
                                const childBadge = getActionBadgeColor(child.actionType);
                                return (
                                  <div key={child.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', padding: '0.55rem 0.85rem', borderRadius: '0.5rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                                      <CornerDownRight size={15} color="var(--accent-primary)" />
                                      <span style={{ fontSize: '0.76rem', fontWeight: 800, background: 'var(--accent-primary)', color: '#fff', padding: '0.15rem 0.45rem', borderRadius: '4px' }}>
                                        {child.triggerKey}
                                      </span>
                                      <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                                        {child.title}
                                      </span>
                                      <span style={{ fontSize: '0.68rem', padding: '0.08rem 0.4rem', borderRadius: '4px', background: childBadge.bg, color: childBadge.fg, border: `1px solid ${childBadge.border}`, fontWeight: 700 }}>
                                        {child.actionType}
                                      </span>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                      <button onClick={() => handleOpenEditNode(child)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                                        <Edit2 size={13} />
                                      </button>
                                      <button onClick={() => handleDeleteNode(child.id)} style={{ background: 'none', border: 'none', color: 'var(--accent-danger)', cursor: 'pointer' }}>
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Live Chatbot Simulator Sandbox */}
              <div style={{ background: '#0b141a', border: '1px solid #1f2c34', borderRadius: '0.75rem', display: 'flex', flexDirection: 'column', overflow: 'hidden', height: '580px', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}>
                {/* Simulator Header */}
                <div style={{ background: '#202c33', padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.65rem', borderBottom: '1px solid #2a3942' }}>
                  <div style={{ width: 34, height: 34, borderRadius: '50%', background: '#00a884', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                    <Bot size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#e9edef' }}>WhatsApp Chatbot Simulator</div>
                    <div style={{ fontSize: '0.72rem', color: '#00a884', fontWeight: 600 }}>Online • Real-Time Engine Preview</div>
                  </div>
                </div>

                {/* Chat History Messages Scroll Area */}
                <div style={{ flex: 1, padding: '1rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.75rem', background: '#0b141a' }}>
                  {simHistory.map((msgItem, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: msgItem.sender === 'user' ? 'flex-end' : 'flex-start' }}>
                      <div style={{
                        maxWidth: '82%',
                        padding: '0.65rem 0.85rem',
                        borderRadius: msgItem.sender === 'user' ? '0.75rem 0.75rem 0 0.75rem' : '0.75rem 0.75rem 0.75rem 0',
                        background: msgItem.sender === 'user' ? '#005c4b' : '#202c33',
                        color: '#e9edef',
                        fontSize: '0.82rem',
                        lineHeight: 1.5,
                        whiteSpace: 'pre-wrap',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.3)'
                      }}>
                        {msgItem.text}
                      </div>
                    </div>
                  ))}
                  {simLoading && (
                    <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                      <div style={{ background: '#202c33', color: '#8696a0', padding: '0.5rem 0.85rem', borderRadius: '0.75rem', fontSize: '0.78rem' }}>
                        Bot is generating response...
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Test Trigger Chips */}
                <div style={{ padding: '0.5rem 0.85rem', background: '#111b21', borderTop: '1px solid #202c33', display: 'flex', gap: '0.4rem', overflowX: 'auto' }}>
                  {['hi', 'BALANCE', 'STATEMENT', 'LAST BILL', 'STOCK', 'HELP', '1', '2', '3', '0'].map(chip => (
                    <button 
                      key={chip} 
                      onClick={() => handleSimulateChat(chip)}
                      style={{ background: '#202c33', color: '#00a884', border: '1px solid #2a3942', padding: '0.2rem 0.55rem', borderRadius: '99px', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {/* Input Controls */}
                <div style={{ padding: '0.65rem 0.85rem', background: '#202c33', borderTop: '1px solid #2a3942', display: 'flex', gap: '0.5rem' }}>
                  <input 
                    type="text" 
                    value={simInput}
                    onChange={e => setSimInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleSimulateChat()}
                    placeholder="Type a number or keyword (e.g. 1, hi, Urea)..."
                    style={{ flex: 1, padding: '0.55rem 0.75rem', background: '#2a3942', border: 'none', borderRadius: '0.5rem', color: '#e9edef', fontSize: '0.82rem', outline: 'none' }}
                  />
                  <button 
                    onClick={() => handleSimulateChat()}
                    disabled={simLoading}
                    style={{ background: '#00a884', color: '#fff', border: 'none', borderRadius: '0.5rem', width: 38, height: 38, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  >
                    <Send size={16} />
                  </button>
                </div>
              </div>

            </div>

            {/* Chatbot Interaction Logs Section */}
            <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', padding: '1.25rem', borderRadius: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <ScrollText size={18} color="var(--accent-primary)" /> Live WhatsApp Chatbot Audit Logs
                </h4>
                <button onClick={fetchChatbotLogs} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.3rem 0.65rem', borderRadius: '0.4rem', fontSize: '0.76rem', cursor: 'pointer' }}>
                  Refresh Logs
                </button>
              </div>

              {chatbotLogs.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  No recent chatbot interactions logged yet.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="page-table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Mobile Number</th>
                        <th>Incoming Message</th>
                        <th>Bot Reply Snippet</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {chatbotLogs.slice(0, 15).map(log => (
                        <tr key={log.id} className="table-row-hover">
                          <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{log.mobileNo}</td>
                          <td>
                            <span style={{ fontWeight: 600, color: 'var(--accent-primary)' }}>"{log.incomingMsg}"</span>
                          </td>
                          <td style={{ maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {log.replyMsg}
                          </td>
                          <td>
                            <span style={{ padding: '0.15rem 0.5rem', borderRadius: '0.4rem', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(16, 185, 129, 0.12)', color: 'var(--accent-success)' }}>
                              {log.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}


        {/* Tab: Message & Invoice Customizer Studio (PFA isolated vs Busy ERP) */}
        {(activeTab === 'customizer' || activeTab === 'busy-integration') && isPfaCompany && (
          <div style={{ padding: '1.5rem' }}>
            <React.Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading PFA Message &amp; Invoice Customizer…</div>}>
              <PfaMessageCustomizer
                onOpenDispatchLogs={() => setActiveTab('erp-autoshare')}
                onOpenAdsense={() => setActiveTab('adsense')}
              />
            </React.Suspense>
          </div>
        )}

        {(activeTab === 'customizer' || activeTab === 'busy-integration') && !isPfaCompany && (
          <div style={{ padding: '1.75rem' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 0.2rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {activeTab === 'customizer' ? '🎨 WhatsApp Message & Invoice Customizer' : 'Busy ERP Integration Setup'}
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 1.5rem 0' }}>
              {activeTab === 'customizer' 
                ? 'Customize WhatsApp templates for invoices, receipts, payment advices, reminders & invoice image overlays'
                : 'Configure Busy Accounting Software to send WhatsApp & SMS notifications'}
            </p>

            {/* Busy Message Customization Studio & Live Preview Card */}
            <div style={{ background: 'rgba(16, 185, 129, 0.07)', border: '1px solid rgba(16, 185, 129, 0.35)', padding: '1.5rem', borderRadius: '0.75rem', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <div style={{ background: '#10b981', color: '#fff', borderRadius: '0.5rem', width: '38px', height: '38px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '1.1rem' }}>
                    🌾
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      Incoming Busy Messages: WhatsApp Customization Studio
                      <span style={{ fontSize: '0.7rem', background: busyReformatConfig.busyReformatEnabled ? '#10b981' : '#64748b', color: '#fff', padding: '0.12rem 0.5rem', borderRadius: '1rem', fontWeight: 600 }}>
                        {busyReformatConfig.busyReformatEnabled ? 'ACTIVE' : 'OFF'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      Translates raw Busy invoice text into respectful Marathi / Bilingual WhatsApp receipts with smart settlement and 1-tap UPI links.
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <button
                    type="button"
                    onClick={() => handleToggleBusyReformat({ busySendNewFormatOnly: !(busyReformatConfig.busySendNewFormatOnly ?? true) })}
                    disabled={savingBusyReformat}
                    title="Toggle whether only new format is sent, or raw BUSY format is allowed"
                    style={{
                      background: (busyReformatConfig.busySendNewFormatOnly ?? true) ? '#10b981' : 'var(--bg-secondary)',
                      color: (busyReformatConfig.busySendNewFormatOnly ?? true) ? '#fff' : 'var(--text-primary)',
                      border: '1px solid ' + ((busyReformatConfig.busySendNewFormatOnly ?? true) ? '#10b981' : 'var(--glass-border)'),
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {(busyReformatConfig.busySendNewFormatOnly ?? true) ? '✨ Send New Format Only: ON' : '📄 Allow Raw BUSY Format'}
                  </button>

                  <button
                    onClick={() => handleToggleBusyReformat({ busyReformatEnabled: !busyReformatConfig.busyReformatEnabled })}
                    disabled={savingBusyReformat}
                    style={{
                      background: busyReformatConfig.busyReformatEnabled ? '#10b981' : 'var(--bg-secondary)',
                      color: busyReformatConfig.busyReformatEnabled ? '#fff' : 'var(--text-primary)',
                      border: '1px solid ' + (busyReformatConfig.busyReformatEnabled ? '#10b981' : 'var(--glass-border)'),
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {busyReformatConfig.busyReformatEnabled ? '✅ Auto-Reformat Active' : '❌ Raw Mode (Disabled)'}
                  </button>

                  <a
                    href="/settings"
                    style={{
                      textDecoration: 'none',
                      background: 'var(--bg-secondary)',
                      color: 'var(--accent-primary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    📝 Message Template →
                  </a>
                </div>
              </div>

              {/* Auto-Detection & Bifurcation Status Banner */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.08) 0%, rgba(16, 185, 129, 0.08) 100%)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                borderRadius: '0.5rem',
                padding: '0.75rem 1rem',
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <span style={{ fontSize: '1.25rem' }}>⚡</span>
                  <div>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Auto-Detection &amp; Bifurcation Engine Active
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      Incoming Busy messages are automatically identified as Sales Invoices, Payment Receipts (जमा पावती), Payment Vouchers (नावे पावती), or Reminders with dedicated templates, badges, and stamps.
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.7rem', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 700 }}>🧾 Invoices</span>
                  <span style={{ fontSize: '0.7rem', background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.3)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 700 }}>💵 Receipts</span>
                  <span style={{ fontSize: '0.7rem', background: 'rgba(14, 165, 233, 0.15)', color: '#0ea5e9', border: '1px solid rgba(14, 165, 233, 0.3)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 700 }}>💸 Payments</span>
                  <span style={{ fontSize: '0.7rem', background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', border: '1px solid rgba(139, 92, 246, 0.3)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 700 }}>⏰ Reminders</span>
                </div>
              </div>

              {/* Document Type Switcher */}
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', borderBottom: '1px solid rgba(16, 185, 129, 0.2)', paddingBottom: '0.6rem', flexWrap: 'wrap' }}>
                {[
                  { type: 'INVOICE', label: '🧾 Sales Invoice', sample: 'FULL_CASH' },
                  { type: 'RECEIPT', label: '💵 Payment Receipt', sample: 'RECEIPT_SAMPLE' },
                  { type: 'PAYMENT', label: '💸 Payment Voucher', sample: 'PAYMENT_SAMPLE' },
                  { type: 'REMINDER', label: '⏰ Payment Reminder', sample: 'REMINDER_SAMPLE' }
                ].map(d => (
                  <button
                    key={d.type}
                    type="button"
                    onClick={() => {
                      setCrmDocType(d.type);
                      setCrmSampleType(d.sample);
                      fetchCrmWaPreview(busyReformatConfig, d.type, d.sample);
                    }}
                    style={{
                      background: crmDocType === d.type ? (d.type === 'RECEIPT' ? '#3b82f6' : d.type === 'PAYMENT' ? '#0ea5e9' : d.type === 'REMINDER' ? '#8b5cf6' : '#10b981') : 'var(--bg-secondary)',
                      color: crmDocType === d.type ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid ' + (crmDocType === d.type ? 'transparent' : 'var(--glass-border)'),
                      borderRadius: '0.5rem',
                      padding: '0.35rem 0.75rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              {/* Format pills */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', marginBottom: '1rem' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>Quick Load Preset:</span>
                {[
                  { id: 'BUSY_EXACT', label: '⭐ Busy Exact' },
                  { id: 'MARATHI', label: '🌾 Marathi Template' },
                  { id: 'BILINGUAL', label: '🌐 Bilingual Template' },
                  { id: 'ENGLISH', label: '💼 Clean Modern English' }
                ].map(fmt => (
                  <button
                    key={fmt.id}
                    onClick={() => handleCrmSelectPreset(fmt.id)}
                    disabled={savingBusyReformat}
                    style={{
                      background: busyReformatConfig.busyMessageFormat === fmt.id ? '#10b981' : 'var(--bg-secondary)',
                      color: busyReformatConfig.busyMessageFormat === fmt.id ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid ' + (busyReformatConfig.busyMessageFormat === fmt.id ? '#10b981' : 'var(--glass-border)'),
                      borderRadius: '1rem',
                      padding: '0.25rem 0.75rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              {/* UPI Link in Invoice & Smart Rules Card */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '0.85rem', marginBottom: '1rem' }}>
                {/* 1. UPI Payment Link in Invoice Option */}
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.85rem', borderRadius: '0.6rem' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={busyReformatConfig.busyIncludeUpi ?? true}
                      onChange={(e) => handleToggleBusyReformat({ busyIncludeUpi: e.target.checked })}
                      style={{ width: '18px', height: '18px', accentColor: '#10b981', cursor: 'pointer', marginTop: '2px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.3rem' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          💳 Include UPI Link in Invoices
                        </span>
                        <span style={{ fontSize: '0.68rem', padding: '0.1rem 0.45rem', borderRadius: '4px', background: (busyReformatConfig.busyIncludeUpi ?? true) ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)', color: (busyReformatConfig.busyIncludeUpi ?? true) ? '#10b981' : '#ef4444', fontWeight: 700 }}>
                          {(busyReformatConfig.busyIncludeUpi ?? true) ? 'ACTIVE' : 'OFF'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', margin: '0.15rem 0 0.5rem 0' }}>
                        Appends 1-click PhonePe / Google Pay / Paytm link into invoice message (<code>&#123;&#123;upiSection&#123;&#123;</code> or <code>&#123;&#123;upiLink&#123;&#123;</code>).
                      </p>

                      {(busyReformatConfig.busyIncludeUpi ?? true) && (
                        <>
                          <div style={{ marginTop: '0.45rem', padding: '0.5rem 0.65rem', background: 'var(--bg-primary)', borderRadius: '6px', border: '1px solid var(--glass-border)' }}>
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.3rem' }}>
                              Amount to link in Invoice UPI:
                            </div>
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                              {[
                                { id: 'BILL_AMOUNT', label: '💵 Bill Total (₹amount)' },
                                { id: 'DUE_AMOUNT', label: '⚖️ Dues Only (₹credit)' },
                                { id: 'AUTO', label: '🔄 Auto (Credit if due)' }
                              ].map(opt => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => handleToggleBusyReformat({ busyInvoiceUpiMode: opt.id })}
                                  style={{
                                    background: (busyReformatConfig.busyInvoiceUpiMode || 'BILL_AMOUNT') === opt.id ? '#10b981' : 'var(--bg-secondary)',
                                    color: (busyReformatConfig.busyInvoiceUpiMode || 'BILL_AMOUNT') === opt.id ? '#fff' : 'var(--text-secondary)',
                                    border: '1px solid ' + ((busyReformatConfig.busyInvoiceUpiMode || 'BILL_AMOUNT') === opt.id ? '#10b981' : 'var(--glass-border)'),
                                    borderRadius: '5px',
                                    padding: '0.2rem 0.55rem',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                  }}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Custom UPI Section Editor */}
                          <div style={{ marginTop: '0.5rem', borderTop: '1px dashed var(--glass-border)', paddingTop: '0.45rem' }}>
                            <button
                              type="button"
                              onClick={() => setShowCustomUpiEditor(!showCustomUpiEditor)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#10b981',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.35rem'
                              }}
                            >
                              <span>{showCustomUpiEditor ? '▼ Hide' : '▶ Customize'} UPI Section Format ({`{{upiSection}}`})</span>
                              {busyReformatConfig.busyUpiTemplate && (
                                <span style={{ fontSize: '0.62rem', background: '#10b98125', color: '#10b981', padding: '0.08rem 0.35rem', borderRadius: '4px' }}>CUSTOM</span>
                              )}
                            </button>

                            {showCustomUpiEditor && (
                              <div style={{ marginTop: '0.45rem', padding: '0.55rem', background: 'var(--bg-primary)', borderRadius: '6px', border: '1px solid var(--glass-border)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', flexWrap: 'wrap', gap: '0.3rem' }}>
                                  <span style={{ fontSize: '0.69rem', color: 'var(--text-secondary)' }}>
                                    Custom layout for <code>&#123;&#123;upiSection&#123;&#123;</code>:
                                  </span>
                                  <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                                    {[
                                      { label: '⭐ Busy Exact', val: 'Pay via UPI (GPay/PhonePe):\n{{upiLink}}' },
                                      { label: '💳 Quick Pay', val: '💳 *Click to Pay via UPI (PhonePe / GPay):*\n{{upiLink}}' },
                                      { label: '🌐 Bilingual', val: '💳 *Pay via UPI (PhonePe / GPay / Paytm):*\n{{upiLink}}' },
                                      { label: '🔄 Auto', val: '' }
                                    ].map(p => (
                                      <button
                                        key={p.label}
                                        type="button"
                                        onClick={() => {
                                          handleToggleBusyReformat({ busyUpiTemplate: p.val });
                                          fetchCrmWaPreview({ ...busyReformatConfig, busyUpiTemplate: p.val }, crmDocType);
                                        }}
                                        style={{
                                          fontSize: '0.63rem',
                                          background: 'var(--bg-secondary)',
                                          border: '1px solid var(--glass-border)',
                                          borderRadius: '3px',
                                          padding: '0.1rem 0.35rem',
                                          color: 'var(--text-secondary)',
                                          cursor: 'pointer'
                                        }}
                                      >
                                        {p.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                                  {[
                                    { tag: '{{upiLink}}', label: '🔗 upiLink' },
                                    { tag: '{{amount}}', label: '💵 amount' },
                                    { tag: '{{shopName}}', label: '🏪 shopName' },
                                    { tag: '{{upiId}}', label: '🆔 upiId' }
                                  ].map(t => (
                                    <button
                                      key={t.tag}
                                      type="button"
                                      onClick={() => {
                                        const cur = busyReformatConfig.busyUpiTemplate || '';
                                        const updated = cur ? cur + '\n' + t.tag : t.tag;
                                        handleToggleBusyReformat({ busyUpiTemplate: updated });
                                        fetchCrmWaPreview({ ...busyReformatConfig, busyUpiTemplate: updated }, crmDocType);
                                      }}
                                      style={{
                                        fontSize: '0.63rem',
                                        background: '#10b98115',
                                        border: '1px solid #10b98130',
                                        borderRadius: '3px',
                                        padding: '0.1rem 0.35rem',
                                        color: '#10b981',
                                        fontWeight: 600,
                                        cursor: 'pointer'
                                      }}
                                    >
                                      {t.label}
                                    </button>
                                  ))}
                                </div>

                                <textarea
                                  rows={3}
                                  value={busyReformatConfig.busyUpiTemplate || ''}
                                  onChange={(e) => handleToggleBusyReformat({ busyUpiTemplate: e.target.value })}
                                  onBlur={() => fetchCrmWaPreview(busyReformatConfig, crmDocType)}
                                  placeholder={'Leave blank to use default preset or enter custom e.g.:\nPay via UPI (GPay/PhonePe):\n{{upiLink}}'}
                                  style={{
                                    width: '100%',
                                    padding: '0.45rem',
                                    borderRadius: '4px',
                                    background: 'var(--bg-secondary)',
                                    border: '1px solid var(--glass-border)',
                                    color: 'var(--text-primary)',
                                    fontSize: '0.75rem',
                                    fontFamily: 'monospace',
                                    lineHeight: 1.4,
                                    boxSizing: 'border-box'
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </label>
                </div>

                {/* 2. Smart Paid-In-Full Rule & Outstanding Section Customizer */}
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.85rem', borderRadius: '0.6rem' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={busyReformatConfig.busyHideOutstandingIfPaidFull ?? true}
                      onChange={(e) => handleToggleBusyReformat({ busyHideOutstandingIfPaidFull: e.target.checked })}
                      style={{ width: '18px', height: '18px', accentColor: '#10b981', cursor: 'pointer', marginTop: '2px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        🟢 Hide Outstanding if Paid Full in Cash
                      </span>
                      <p style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', margin: '0.15rem 0 0 0' }}>
                        When a customer pays in full with cash, hide previous old balance and display a clean Paid in Full status badge.
                      </p>
                    </div>
                  </label>

                  {/* Custom Outstanding Section Editor */}
                  <div style={{ marginTop: '0.6rem', borderTop: '1px dashed var(--glass-border)', paddingTop: '0.45rem' }}>
                    <button
                      type="button"
                      onClick={() => setShowCustomOutstandingEditor(!showCustomOutstandingEditor)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#3b82f6',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                    >
                      <span>{showCustomOutstandingEditor ? '▼ Hide' : '▶ Customize'} Outstanding Section ({`{{outstandingSection}}`})</span>
                      {busyReformatConfig.busyOutstandingTemplate && (
                        <span style={{ fontSize: '0.62rem', background: '#3b82f625', color: '#3b82f6', padding: '0.08rem 0.35rem', borderRadius: '4px' }}>CUSTOM</span>
                      )}
                    </button>

                    {showCustomOutstandingEditor && (
                      <div style={{ marginTop: '0.45rem', padding: '0.55rem', background: 'var(--bg-primary)', borderRadius: '6px', border: '1px solid var(--glass-border)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', flexWrap: 'wrap', gap: '0.3rem' }}>
                          <span style={{ fontSize: '0.69rem', color: 'var(--text-secondary)' }}>
                            Custom layout for <code>&#123;&#123;outstandingSection&#123;&#123;</code>:
                          </span>
                          <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                            {[
                              { label: '⭐ Busy Exact', val: 'Outstanding : *{{outstanding}}*' },
                              { label: '📊 Outstanding', val: '🔹 *Current Outstanding Balance*: ₹{{outstanding}}' },
                              { label: '🌐 Total Due', val: '🔹 *Total Outstanding Balance*: ₹{{outstanding}}' },
                              { label: '💼 English', val: '• *Total Due*: ₹{{outstanding}}' },
                              { label: '🔄 Auto', val: '' }
                            ].map(p => (
                              <button
                                key={p.label}
                                type="button"
                                onClick={() => {
                                  handleToggleBusyReformat({ busyOutstandingTemplate: p.val });
                                  fetchCrmWaPreview({ ...busyReformatConfig, busyOutstandingTemplate: p.val }, crmDocType);
                                }}
                                style={{
                                  fontSize: '0.63rem',
                                  background: 'var(--bg-secondary)',
                                  border: '1px solid var(--glass-border)',
                                  borderRadius: '3px',
                                  padding: '0.1rem 0.35rem',
                                  color: 'var(--text-secondary)',
                                  cursor: 'pointer'
                                }}
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                          {[
                            { tag: '{{outstanding}}', label: '⚖️ outstanding' },
                            { tag: '{{balance}}', label: '💰 balance' },
                            { tag: '{{amount}}', label: '💵 amount' },
                            { tag: '{{customerName}}', label: '👤 customerName' }
                          ].map(t => (
                            <button
                              key={t.tag}
                              type="button"
                              onClick={() => {
                                const cur = busyReformatConfig.busyOutstandingTemplate || '';
                                const updated = cur ? cur + ' ' + t.tag : t.tag;
                                handleToggleBusyReformat({ busyOutstandingTemplate: updated });
                                fetchCrmWaPreview({ ...busyReformatConfig, busyOutstandingTemplate: updated }, crmDocType);
                              }}
                              style={{
                                fontSize: '0.63rem',
                                background: '#3b82f615',
                                border: '1px solid #3b82f630',
                                borderRadius: '3px',
                                padding: '0.1rem 0.35rem',
                                color: '#3b82f6',
                                fontWeight: 600,
                                cursor: 'pointer'
                              }}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>

                        <textarea
                          rows={3}
                          value={busyReformatConfig.busyOutstandingTemplate || ''}
                          onChange={(e) => handleToggleBusyReformat({ busyOutstandingTemplate: e.target.value })}
                          onBlur={() => fetchCrmWaPreview(busyReformatConfig, crmDocType)}
                          placeholder={'Leave blank to use default preset or enter custom e.g.:\nOutstanding : *{{outstanding}}*'}
                          style={{
                            width: '100%',
                            padding: '0.45rem',
                            borderRadius: '4px',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--glass-border)',
                            color: 'var(--text-primary)',
                            fontSize: '0.75rem',
                            fontFamily: 'monospace',
                            lineHeight: 1.4,
                            boxSizing: 'border-box'
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Detailed Account Ledger PDF Option */}
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.85rem', borderRadius: '0.6rem' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={busyReformatConfig.enableLedgerPdfSharing !== false}
                      onChange={(e) => {
                        const val = e.target.checked;
                        handleToggleBusyReformat({ enableLedgerPdfSharing: val });
                        fetchCrmWaPreview({ ...busyReformatConfig, enableLedgerPdfSharing: val }, crmDocType);
                      }}
                      style={{ width: '18px', height: '18px', accentColor: '#10b981', cursor: 'pointer', marginTop: '2px' }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.3rem' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          📄 Detailed Account Ledger PDF Link
                        </span>
                        <span style={{
                          fontSize: '0.68rem',
                          padding: '0.1rem 0.45rem',
                          borderRadius: '4px',
                          background: (busyReformatConfig.enableLedgerPdfSharing !== false) ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                          color: (busyReformatConfig.enableLedgerPdfSharing !== false) ? '#10b981' : '#ef4444',
                          fontWeight: 700
                        }}>
                          {(busyReformatConfig.enableLedgerPdfSharing !== false) ? 'ACTIVE' : 'OFF'}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', margin: '0.15rem 0 0 0' }}>
                        When enabled, includes <code>📄 Detailed Account Ledger PDF: 👉 [link]</code> in WhatsApp messages. Turn off to only send the Digital Passbook link.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* ════════════════════════════════════════════════════════════════
    FULL 3-TAB WHATSAPP MESSAGE EDITOR
    Sales Invoice | Payment Receipt | Payment Reminder
════════════════════════════════════════════════════════════════ */}
              <div id="section-templates" style={{
                background: 'var(--bg-secondary)',
                borderRadius: '0.85rem',
                marginBottom: '1.25rem',
                border: '1px solid var(--glass-border)',
                overflow: 'hidden',
                boxShadow: '0 4px 24px rgba(0,0,0,0.08)'
              }}>
                {/* Section Header */}
                <div style={{
                  background: 'linear-gradient(135deg, #1e293b, #0f172a)',
                  padding: '0.9rem 1.1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem'
                }}>
                  <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'linear-gradient(135deg, #25d366, #128c7e)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem', flexShrink: 0 }}>✍️</div>
                  <div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#fff' }}>WhatsApp Message Templates</div>
                    <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.55)' }}>Customize messages sent for Sales Invoice, Receipt, Payment Voucher & Reminder</div>
                  </div>
                </div>

                {/* 6 Tab Buttons */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', borderBottom: '2px solid var(--glass-border)' }}>
                  {[
                    { type: 'INVOICE',     label: '🧾 Sales Bill',       color: '#10b981', bg: 'rgba(16,185,129,0.12)' },
                    { type: 'RECEIPT',     label: '📥 Receipt',          color: '#3b82f6', bg: 'rgba(59,130,246,0.12)' },
                    { type: 'PAYMENT',     label: '💸 Payment',          color: '#0ea5e9', bg: 'rgba(14,165,233,0.12)' },
                    { type: 'REMINDER',    label: '⏰ Reminder',         color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)' },
                    { type: 'PURCHASE',    label: '📦 Purchase',         color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' },
                    { type: 'SALE_RETURN', label: '🔄 Return',           color: '#ef4444', bg: 'rgba(239,68,68,0.12)' }
                  ].map(tab => (
                    <button
                      key={tab.type}
                      type="button"
                      onClick={() => {
                        setCrmDocType(tab.type);
                        const sample = tab.type === 'INVOICE' ? 'FULL_CASH' : tab.type === 'RECEIPT' ? 'RECEIPT_SAMPLE' : tab.type === 'PAYMENT' ? 'PAYMENT_SAMPLE' : tab.type === 'PURCHASE' ? 'PURCHASE_SAMPLE' : tab.type === 'SALE_RETURN' ? 'SALE_RETURN_SAMPLE' : 'REMINDER_SAMPLE';
                        setCrmSampleType(sample);
                        fetchCrmWaPreview(busyReformatConfig, tab.type, sample);
                      }}
                      style={{
                        padding: '0.7rem 0.5rem',
                        background: crmDocType === tab.type ? tab.bg : 'var(--bg-secondary)',
                        border: 'none',
                        borderBottom: crmDocType === tab.type ? `3px solid ${tab.color}` : '3px solid transparent',
                        color: crmDocType === tab.type ? tab.color : 'var(--text-secondary)',
                        fontSize: '0.79rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        transition: 'all 0.18s ease',
                        letterSpacing: '0.01em'
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Editor Panels - one per doc type */}
                {[
                  {
                    type: 'INVOICE',
                    field: 'busyCustomTemplate',
                    color: '#10b981',
                    icon: '🧾',
                    title: 'Sales Invoice Message',
                    subtitle: 'Sent when a sale is made via Busy Accounting',
                    hint: 'Use {{vchNo}}, {{amount}}, {{creditSection}}, {{upiSection}} for dynamic billing data.',
                    previewSample: 'FULL_CASH'
                  },
                  {
                    type: 'RECEIPT',
                    field: 'busyReceiptTemplate',
                    color: '#3b82f6',
                    icon: '💵',
                    title: 'Payment Receipt Message',
                    subtitle: 'Sent when a payment is received via Busy',
                    hint: 'Use {{amount}}, {{paymentMode}}, {{refBillNo}}, {{refBillSection}}, {{outstanding}}, {{passbookLink}} for digital passbook & reference bill details.',
                    previewSample: 'RECEIPT_SAMPLE'
                  },
                  {
                    type: 'PAYMENT',
                    field: 'busyPaymentTemplate',
                    color: '#0ea5e9',
                    icon: '💸',
                    title: 'Payment Voucher Message',
                    subtitle: 'Sent when a payment is made to a vendor / supplier via Busy',
                    hint: 'Use {{amount}}, {{paymentMode}}, {{voucherNo}}, {{refBillNo}}, {{refBillSection}}, {{outstanding}} for payment advice & reference bill details.',
                    previewSample: 'PAYMENT_SAMPLE'
                  },
                  {
                    type: 'REMINDER',
                    field: 'busyReminderTemplate',
                    color: '#8b5cf6',
                    icon: '⏰',
                    title: 'Payment Reminder Message',
                    subtitle: 'Sent for outstanding balance reminders',
                    hint: 'Use {{outstanding}}, {{outstandingSection}}, {{upiSection}} for balance recovery.',
                    previewSample: 'REMINDER_SAMPLE'
                  },
                  {
                    type: 'PURCHASE',
                    field: 'busyPurchaseTemplate',
                    color: '#f59e0b',
                    icon: '📦',
                    title: 'Purchase Bill Message',
                    subtitle: 'Sent when inward goods or vendor purchases are recorded via Busy',
                    hint: 'Use {{vchNo}}, {{amount}}, {{cash}}, {{creditSection}}, {{supplierName}} for purchase inward.',
                    previewSample: 'PURCHASE_SAMPLE'
                  },
                  {
                    type: 'SALE_RETURN',
                    field: 'busySaleReturnTemplate',
                    color: '#ef4444',
                    icon: '🔄',
                    title: 'Sale Return / Credit Note Message',
                    subtitle: 'Sent when goods are returned by a customer via Busy',
                    hint: 'Use {{vchNo}}, {{amount}}, {{customerName}}, {{creditSection}}, {{outstanding}} for return details.',
                    previewSample: 'SALE_RETURN_SAMPLE'
                  }
                ].map(panel => crmDocType !== panel.type ? null : (
                  <div key={panel.type} style={{ padding: '1rem 1.1rem 1.1rem' }}>

                    {/* Panel header row */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.7rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                        <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: panel.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.85rem', flexShrink: 0 }}>{panel.icon}</div>
                        <div>
                          <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)' }}>{panel.title}</div>
                          <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>{panel.subtitle}</div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        {['BUSY_EXACT', 'MARATHI', 'BILINGUAL', 'ENGLISH'].map(pk => (
                          <button
                            key={pk}
                            type="button"
                            onClick={() => {
                              const text = getCrmPresetBaseline(panel.type, pk);
                              handleToggleBusyReformat({ [panel.field]: text, busyMessageFormat: 'CUSTOM' });
                              fetchCrmWaPreview({ ...busyReformatConfig, [panel.field]: text }, panel.type, panel.previewSample);
                            }}
                            style={{
                              background: 'var(--bg-primary)',
                              border: `1px solid ${panel.color}40`,
                              color: panel.color,
                              borderRadius: '5px',
                              padding: '0.2rem 0.5rem',
                              fontSize: '0.68rem',
                              cursor: 'pointer',
                              fontWeight: 700
                            }}
                          >
                            {pk === 'BUSY_EXACT' ? '⭐ Busy Exact' : `🔄 ${pk}`}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Instant WhatsApp Sales Invoice Controls */}
                    {panel.type === 'INVOICE' && (
                      <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '8px', padding: '0.65rem 0.85rem', marginBottom: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              🧾 WhatsApp Sales Invoice &amp; Bill Format
                              <span style={{ fontSize: '0.62rem', background: (busyReformatConfig.busySendNewFormatOnly ?? true) ? '#10b981' : '#64748b', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 700 }}>
                                {(busyReformatConfig.busySendNewFormatOnly ?? true) ? 'NEW FORMAT ACTIVE' : 'RAW BUSY FORMAT'}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              {(busyReformatConfig.busySendNewFormatOnly ?? true)
                                ? 'Only sends new customized WhatsApp invoice format with dynamic tags & HD photo bill. Raw BUSY message is suppressed.'
                                : 'Standard raw BUSY message text and default print will be sent.'}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, color: (busyReformatConfig.busySendNewFormatOnly ?? true) ? '#10b981' : 'var(--text-primary)' }}>
                              <input
                                type="checkbox"
                                checked={busyReformatConfig.busySendNewFormatOnly ?? true}
                                onChange={(e) => handleToggleBusyReformat({ busySendNewFormatOnly: e.target.checked })}
                                style={{ accentColor: '#10b981', width: '16px', height: '16px' }}
                              />
                              Send New Format Only (Suppress BUSY Format)
                            </label>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Instant WhatsApp Payment Confirmation & Receipt Controls */}
                    {panel.type === 'RECEIPT' && (
                      <div style={{ background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: '8px', padding: '0.65rem 0.85rem', marginBottom: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              ⚡ Instant WhatsApp Payment Confirmation &amp; Receipt
                              <span style={{ fontSize: '0.62rem', background: '#10b981', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 700 }}>ACTIVE</span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              Automatically dispatches WhatsApp receipt &amp; updated balance reconciliation when customer pays via Cash or UPI.
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, color: (busyReformatConfig.busySendNewFormatOnly ?? true) ? '#10b981' : 'var(--text-primary)' }}>
                              <input
                                type="checkbox"
                                checked={busyReformatConfig.busySendNewFormatOnly ?? true}
                                onChange={(e) => handleToggleBusyReformat({ busySendNewFormatOnly: e.target.checked })}
                                style={{ accentColor: '#10b981', width: '16px', height: '16px' }}
                              />
                              Send New Format Only (Suppress BUSY Slip)
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                              <input
                                type="checkbox"
                                checked={busyReformatConfig.autoPaymentReceiptsEnabled ?? true}
                                onChange={(e) => handleToggleBusyReformat({ autoPaymentReceiptsEnabled: e.target.checked })}
                                style={{ accentColor: '#3b82f6' }}
                              />
                              Auto Send Confirmation
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                              <input
                                type="checkbox"
                                checked={busyReformatConfig.busyReceiptSendPdf ?? true}
                                onChange={(e) => handleToggleBusyReformat({ busyReceiptSendPdf: e.target.checked })}
                                style={{ accentColor: '#3b82f6' }}
                              />
                              Attach Branded Receipt PDF
                            </label>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Supplier Payment Advice Slip & WhatsApp Dispatch Controls */}
                    {panel.type === 'PAYMENT' && (
                      <div style={{ background: 'rgba(14, 165, 233, 0.08)', border: '1px solid rgba(14, 165, 233, 0.25)', borderRadius: '8px', padding: '0.65rem 0.85rem', marginBottom: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0ea5e9', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              📑 Supplier Payment Advice Slip &amp; WhatsApp Dispatch
                              <span style={{ fontSize: '0.62rem', background: '#10b981', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 700 }}>ACTIVE</span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              Auto-generates official Bank UTR/Cheque Payment Advice PDF &amp; dispatches WhatsApp confirmation to suppliers/distributors upon recording BUSY payment.
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, color: (busyReformatConfig.busySendNewFormatOnly ?? true) ? '#0ea5e9' : 'var(--text-primary)' }}>
                              <input
                                type="checkbox"
                                checked={busyReformatConfig.busySendNewFormatOnly ?? true}
                                onChange={(e) => handleToggleBusyReformat({ busySendNewFormatOnly: e.target.checked })}
                                style={{ accentColor: '#0ea5e9', width: '16px', height: '16px' }}
                              />
                              Send New Format Only (Suppress BUSY Slip)
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                              <input
                                type="checkbox"
                                checked={busyReformatConfig.autoSupplierPaymentAdviceEnabled ?? true}
                                onChange={(e) => handleToggleBusyReformat({ autoSupplierPaymentAdviceEnabled: e.target.checked })}
                                style={{ accentColor: '#0ea5e9' }}
                              />
                              Auto Send Advice
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                              <input
                                type="checkbox"
                                checked={busyReformatConfig.busyPaymentSendPdf ?? true}
                                onChange={(e) => handleToggleBusyReformat({ busyPaymentSendPdf: e.target.checked })}
                                style={{ accentColor: '#0ea5e9' }}
                              />
                              Attach Branded Advice PDF
                            </label>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Hint bar */}
                    <div style={{ background: `${panel.color}12`, border: `1px solid ${panel.color}30`, borderRadius: '6px', padding: '0.4rem 0.65rem', marginBottom: '0.65rem', fontSize: '0.72rem', color: panel.color, fontWeight: 600 }}>
                      💡 {panel.hint}
                    </div>

                    {/* Tag pill insert buttons */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', marginBottom: '0.55rem' }}>
                      {[
                        { tag: '{{customerName}}', emoji: '👤' },
                        { tag: '{{supplierName}}', emoji: '🏢' },
                        { tag: '{{village}}', emoji: '🏘️' },
                        { tag: '{{vchNo}}', emoji: '🔢' },
                        { tag: '{{date}}', emoji: '📅' },
                        { tag: '{{amount}}', emoji: '💰' },
                        { tag: '{{cash}}', emoji: '💵' },
                        { tag: '{{credit}}', emoji: '📋' },
                        { tag: '{{dueDate}}', emoji: '⏳' },
                        { tag: '{{dueDateSection}}', emoji: '📅' },
                        { tag: '{{outstanding}}', emoji: '⚖️' },
                        { tag: '{{previousBalance}}', emoji: '⏮️' },
                        { tag: '{{closingBalance}}', emoji: '⏭️' },
                        { tag: '{{bankName}}', emoji: '🏦' },
                        { tag: '{{refNo}}', emoji: '🔖' },
                        { tag: '{{bankDetailsSection}}', emoji: '🏛️' },
                        { tag: '{{reconciliationSection}}', emoji: '⚖️' },
                        { tag: '{{creditSection}}', emoji: '📊' },
                        { tag: '{{outstandingSection}}', emoji: '📉' },
                        { tag: '{{upiSection}}', emoji: '📲' },
                        { tag: '{{upiLink}}', emoji: '🔗' },
                        { tag: '{{passbookSection}}', emoji: '📒' },
                        { tag: '{{passbookLink}}', emoji: '📱' },
                        { tag: '{{paymentMode}}', emoji: '💳' },
                        { tag: '{{instType}}', emoji: '💳' },
                        { tag: '{{instrumentType}}', emoji: '💳' },
                        { tag: '{{instNo}}', emoji: '🔖' },
                        { tag: '{{shortNarration}}', emoji: '📝' },
                        { tag: '{{longNarration}}', emoji: '📄' },
                        { tag: '{{narration}}', emoji: '💬' },
                        { tag: '{{refBillNo}}', emoji: '🧾' },
                        { tag: '{{refBillDate}}', emoji: '📅' },
                        { tag: '{{refBillAmount}}', emoji: '💵' },
                        { tag: '{{refBillDetails}}', emoji: '📑' },
                        { tag: '{{refBillSection}}', emoji: '📑' },
                        { tag: '{{shopName}}', emoji: '🏪' },
                        { tag: '{{shopPhone}}', emoji: '📞' },
                        { tag: '{{tagline}}', emoji: '#️⃣' },
                        { tag: '{{customNote}}', emoji: '📝' }
                      ].map(({ tag, emoji }) => (
                        <button
                          key={tag}
                          type="button"
                          title={`Insert ${tag}`}
                          onMouseDown={(e) => {
                            // Prevent losing focus from textarea so selectionStart remains accurate
                            e.preventDefault();
                          }}
                          onClick={() => {
                            const textarea = document.getElementById(`wa-editor-${panel.type}`);
                            const cur = (busyReformatConfig[panel.field] !== undefined && busyReformatConfig[panel.field] !== null && busyReformatConfig[panel.field] !== '')
                              ? busyReformatConfig[panel.field]
                              : getCrmPresetBaseline(panel.type, busyReformatConfig.busyMessageFormat || 'MARATHI');
                            
                            let newVal = cur;
                            let nextCursorPos = cur.length + tag.length;

                            if (textarea && typeof textarea.selectionStart === 'number') {
                              const start = textarea.selectionStart;
                              const end = textarea.selectionEnd;
                              newVal = cur.substring(0, start) + tag + cur.substring(end);
                              nextCursorPos = start + tag.length;
                            } else {
                              const sep = cur.length > 0 && !cur.endsWith(' ') && !cur.endsWith('\n') ? ' ' : '';
                              newVal = cur + sep + tag;
                              nextCursorPos = newVal.length;
                            }

                            handleToggleBusyReformat({ [panel.field]: newVal, busyMessageFormat: 'CUSTOM' });

                            setTimeout(() => {
                              const el = document.getElementById(`wa-editor-${panel.type}`);
                              if (el) {
                                el.focus();
                                el.setSelectionRange(nextCursorPos, nextCursorPos);
                              }
                            }, 30);
                          }}
                          style={{
                            background: `${panel.color}10`,
                            border: `1px solid ${panel.color}35`,
                            color: panel.color,
                            borderRadius: '5px',
                            padding: '0.18rem 0.42rem',
                            fontSize: '0.68rem',
                            fontFamily: 'monospace',
                            cursor: 'pointer',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.2rem'
                          }}
                        >
                          {emoji} {tag}
                        </button>
                      ))}
                    </div>

                    {/* Main Textarea */}
                    <textarea
                      id={`wa-editor-${panel.type}`}
                      rows={10}
                      value={
                        (busyReformatConfig[panel.field] || '') !== ''
                          ? busyReformatConfig[panel.field]
                          : getCrmPresetBaseline(panel.type, busyReformatConfig.busyMessageFormat || 'MARATHI')
                      }
                      onChange={(e) => {
                        handleToggleBusyReformat({ [panel.field]: e.target.value, busyMessageFormat: 'CUSTOM' });
                      }}
                      onBlur={() => {
                        fetchCrmWaPreview(busyReformatConfig, panel.type, panel.previewSample);
                      }}
                      placeholder={`Write your custom ${panel.title} WhatsApp message here...\n\nUse the tag buttons above to insert dynamic fields.`}
                      style={{
                        width: '100%',
                        padding: '0.85rem',
                        borderRadius: '0.5rem',
                        background: 'var(--bg-primary)',
                        border: `1.5px solid ${panel.color}40`,
                        color: 'var(--text-primary)',
                        fontSize: '0.85rem',
                        fontFamily: "'Courier New', monospace",
                        lineHeight: 1.65,
                        boxSizing: 'border-box',
                        resize: 'vertical',
                        outline: 'none',
                        transition: 'border-color 0.2s ease'
                      }}
                      onFocus={(e) => { e.target.style.borderColor = panel.color; }}
                    />

                    {/* Footer: char count + WhatsApp format hints */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.45rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <div style={{ display: 'flex', gap: '0.6rem', fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                        <span>*bold*</span>
                        <span>_italic_</span>
                        <span>~strikethrough~</span>
                        <span>```code```</span>
                      </div>
                      <span style={{
                        fontSize: '0.7rem',
                        color: (busyReformatConfig[panel.field] || '').length > 900 ? '#ef4444' : 'var(--text-secondary)',
                        fontWeight: 600
                      }}>
                        {(busyReformatConfig[panel.field] || '').length} chars
                        {(busyReformatConfig[panel.field] || '').length > 900 && ' ⚠️ Long message'}
                      </span>
                    </div>

                    {/* Preview trigger button */}
                    <button
                      type="button"
                      onClick={() => fetchCrmWaPreview(busyReformatConfig, panel.type, panel.previewSample)}
                      style={{
                        marginTop: '0.65rem',
                        width: '100%',
                        padding: '0.5rem',
                        background: `linear-gradient(135deg, ${panel.color}22, ${panel.color}11)`,
                        border: `1px solid ${panel.color}40`,
                        color: panel.color,
                        borderRadius: '6px',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        letterSpacing: '0.02em'
                      }}
                    >
                      📱 Preview {panel.title} in WhatsApp Simulator ↓
                    </button>
                  </div>
                ))}
              </div>

{/* ─── INVOICE IMAGE STUDIO (PDF TO HD IMAGE CONVERSION & CUSTOM MATTER OVERLAYS) ─── */}
              <div id="section-overlays" style={{ background: 'var(--bg-secondary)', padding: '1.25rem', borderRadius: '0.65rem', marginBottom: '1.25rem', border: '1px solid var(--glass-border)', boxShadow: '0 4px 16px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'linear-gradient(135deg, #3b82f6, #1d4ed8)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '1.1rem' }}>
                      🎨
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        Invoice Image Studio (HD Photo Conversion)
                        <span style={{ fontSize: '0.66rem', background: '#10b981', color: '#fff', padding: '0.12rem 0.45rem', borderRadius: '9999px', fontWeight: 700 }}>NEW</span>
                      </h4>
                      <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                        Converts Busy PDF bills into HD photos with Logo, Header, footer note, UPI QR code, and status stamp.
                      </p>
                    </div>
                  </div>

                  {/* Live Preview Button */}
                  <button
                    type="button"
                    onClick={handleFetchCrmImagePreview}
                    disabled={crmInvoiceImageLoading}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      background: 'linear-gradient(135deg, #10b981, #059669)',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: crmInvoiceImageLoading ? 'not-allowed' : 'pointer'
                    }}
                  >
                    {crmInvoiceImageLoading ? '🔄 Generating...' : '🖼️ Live Invoice Image Preview'}
                  </button>
                </div>

                {/* Dispatch Mode Selector */}
                <div style={{ background: 'var(--bg-primary)', padding: '0.85rem', borderRadius: '0.5rem', marginBottom: '1rem', border: '1px solid var(--glass-border)' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                    🚀 WhatsApp Invoice Sending Mode:
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem' }}>
                    {[
                      { id: 'IMAGE_ONLY', title: '📸 Direct Photo Preview (Recommended)', desc: 'Customer views HD invoice directly in WhatsApp chat without opening PDF.' },
                      { id: 'IMAGE_AND_PDF', title: '📸 + 📄 Both (Photo + PDF Document)', desc: 'Send both HD invoice image and official PDF document.' },
                      { id: 'PDF_ONLY', title: '📄 Standard PDF Only', desc: 'Send standard Busy PDF document only.' }
                    ].map(mode => (
                      <div
                        key={mode.id}
                        onClick={() => {
                          handleToggleBusyReformat({
                            busySendAsImage: mode.id !== 'PDF_ONLY',
                            busySendImageMode: mode.id
                          });
                        }}
                        style={{
                          padding: '0.65rem',
                          borderRadius: '6px',
                          border: (busyReformatConfig.busySendImageMode || 'IMAGE_ONLY') === mode.id
                            ? '2px solid #10b981'
                            : '1px solid var(--glass-border)',
                          background: (busyReformatConfig.busySendImageMode || 'IMAGE_ONLY') === mode.id
                            ? 'rgba(16, 185, 129, 0.08)'
                            : 'var(--bg-secondary)',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: (busyReformatConfig.busySendImageMode || 'IMAGE_ONLY') === mode.id ? '#10b981' : 'var(--text-primary)' }}>
                          {mode.title}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                          {mode.desc}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Overlays Customization Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                  
                  {/* Left: Header & Logo */}
                  <div style={{ background: 'var(--bg-primary)', padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        🏷️ Header Banner &amp; Shop Logo
                      </span>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.73rem', fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={busyReformatConfig.busyImageHeaderEnabled ?? true}
                          onChange={(e) => handleToggleBusyReformat({ busyImageHeaderEnabled: e.target.checked })}
                          style={{ accentColor: '#10b981' }}
                        />
                        Enable
                      </label>
                    </div>

                    <div style={{ marginBottom: '0.5rem' }}>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                        Header Title
                      </label>
                      <input
                        type="text"
                        value={busyReformatConfig.busyImageHeaderTitle || ''}
                        onChange={(e) => handleToggleBusyReformat({ busyImageHeaderTitle: e.target.value })}
                        placeholder="e.g. My Business Store"
                        style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '5px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                      />
                    </div>

                    <div style={{ marginBottom: '0.5rem' }}>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                        Header Subtitle
                      </label>
                      <input
                        type="text"
                        value={busyReformatConfig.busyImageHeaderSubtitle || ''}
                        onChange={(e) => handleToggleBusyReformat({ busyImageHeaderSubtitle: e.target.value })}
                        placeholder="e.g. Main Market, Station Road | Ph. 9876543210"
                        style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '5px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                        Shop Logo
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        {busyReformatConfig.busyImageLogoUrl && (
                          <img
                            src={`${busyReformatConfig.busyImageLogoUrl}`}
                            alt="Logo"
                            style={{ width: '40px', height: '40px', borderRadius: '6px', objectFit: 'cover', border: '1px solid var(--glass-border)' }}
                          />
                        )}
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', border: '1px dashed #3b82f6', color: '#3b82f6', padding: '0.35rem 0.65rem', borderRadius: '5px', fontSize: '0.73rem', fontWeight: 700, cursor: 'pointer' }}>
                          <span>{crmUploadingLogo ? '⏳ Uploading...' : '📁 Upload Logo'}</span>
                          <input type="file" accept="image/*" onChange={handleUploadCrmLogo} style={{ display: 'none' }} />
                        </label>
                        {busyReformatConfig.busyImageLogoUrl && (
                          <button
                            type="button"
                            onClick={() => handleToggleBusyReformat({ busyImageLogoUrl: '' })}
                            style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '0.7rem', cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Footer & Payment Overlay */}
                  <div style={{ background: 'var(--bg-primary)', padding: '0.85rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        📝 Footer Matter, UPI &amp; Stamps
                      </span>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.73rem', fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={busyReformatConfig.busyImageFooterEnabled ?? true}
                          onChange={(e) => handleToggleBusyReformat({ busyImageFooterEnabled: e.target.checked })}
                          style={{ accentColor: '#10b981' }}
                        />
                        Enable
                      </label>
                    </div>

                    <div style={{ marginBottom: '0.5rem' }}>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                        Thank You Greeting
                      </label>
                      <input
                        type="text"
                        value={busyReformatConfig.busyImageFooterText || ''}
                        onChange={(e) => handleToggleBusyReformat({ busyImageFooterText: e.target.value })}
                        placeholder="e.g. Thank you for shopping with us! Please visit again."
                        style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '5px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                      />
                    </div>

                    <div style={{ marginBottom: '0.5rem' }}>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.2rem' }}>
                        Return Policy / Terms
                      </label>
                      <input
                        type="text"
                        value={busyReformatConfig.busyImageFooterNote || ''}
                        onChange={(e) => handleToggleBusyReformat({ busyImageFooterNote: e.target.value })}
                        placeholder="e.g. Note: Goods can be returned/exchanged within 7 days."
                        style={{ width: '100%', padding: '0.4rem 0.6rem', borderRadius: '5px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem', boxSizing: 'border-box' }}
                      />
                    </div>

                    {/* Shop UPI ID Setting in Quick Customizer */}
                    <div style={{ marginTop: '0.65rem', padding: '0.65rem 0.75rem', background: 'var(--bg-primary)', borderRadius: '6px', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                          💳 Shop UPI ID (Dynamic QR &amp; Payments)
                        </label>
                        <span style={{ fontSize: '0.68rem', color: 'var(--accent-success)', fontWeight: 600 }}>Active</span>
                      </div>
                      <input
                        type="text"
                        value={busyReformatConfig.busyUpiId || ''}
                        onChange={(e) => handleToggleBusyReformat({ busyUpiId: e.target.value })}
                        placeholder="e.g. yourshop@upi or merchant@okaxis"
                        style={{ width: '100%', padding: '0.42rem 0.65rem', borderRadius: '5px', background: 'var(--bg-secondary)', border: '1.5px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: 700, boxSizing: 'border-box' }}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', marginTop: '0.6rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        <input
                          type="checkbox"
                          checked={busyReformatConfig.busyImageShowUpiQr ?? true}
                          onChange={(e) => handleToggleBusyReformat({ busyImageShowUpiQr: e.target.checked })}
                          style={{ accentColor: '#10b981' }}
                        />
                        📲 Scannable UPI QR
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        <input
                          type="checkbox"
                          checked={busyReformatConfig.busyImageShowStamp ?? true}
                          onChange={(e) => handleToggleBusyReformat({ busyImageShowStamp: e.target.checked })}
                          style={{ accentColor: '#10b981' }}
                        />
                        🏷️ Status Stamp
                      </label>
                    </div>

                    <div style={{ marginTop: '0.85rem', padding: '0.85rem', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                        <label style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          📢 Promotional Advertisement Banner
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span style={{ fontSize: '0.68rem', color: '#8b5cf6', background: 'rgba(139, 92, 246, 0.12)', border: '1px solid rgba(139, 92, 246, 0.25)', padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 800 }}>
                            📐 1200 × 240 px (~5:1 Ratio)
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveTab('adsense')}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.72rem', padding: '0.15rem 0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--accent-warning)', fontWeight: 700 }}
                            title="Open AdSense & Daily Sponsor Ads Studio"
                          >
                            <Megaphone size={12} /> Open AdSense Studio
                          </button>
                        </div>
                      </div>

                      {/* Prominent Size Hint Box */}
                      <div style={{ background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.08) 0%, rgba(245, 158, 11, 0.08) 100%)', border: '1px solid rgba(139, 92, 246, 0.2)', borderRadius: '6px', padding: '0.65rem 0.8rem', marginBottom: '0.8rem' }}>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-primary)', fontWeight: 700, marginBottom: '0.2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.3rem' }}>
                          <span>📏 Placement &amp; Specifications: <strong style={{ color: 'var(--accent-success)' }}>📍 Ad Above Footer (Footer at Last)</strong></span>
                          <span style={{ color: 'var(--accent-success)', fontSize: '0.7rem', fontWeight: 600 }}>⚡ Auto-synced with AdSense</span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                          &bull; <strong>Hierarchy:</strong> Header Space &rarr; Invoice &rarr; <strong>Big Ad (Below Invoice to Above Footer)</strong> &rarr; <strong>Footer (At Last)</strong><br />
                          &bull; <strong>Width × Height:</strong> <code>1200 × 300 px</code> to <code>1200 × 380 px</code> (Big High-Impact Banner)<br />
                          &bull; <strong>Aspect Ratio:</strong> ~3:1 to 4:1 &bull; <strong>Min Width:</strong> 800 px &bull; <strong>Max Height:</strong> 380 px<br />
                          &bull; <strong>File Formats:</strong> JPG, PNG, WEBP, SVG (Max 5MB)
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
                          💡 <em>Placed right above the footer of WhatsApp invoice images, with footer at last. If no custom banner is set below, the active rotating sponsor ad from <strong>AdSense</strong> is dynamically embedded.</em>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                        {busyReformatConfig.busyImageBannerUrl && (
                          <div style={{ position: 'relative' }}>
                            <img
                              src={`${busyReformatConfig.busyImageBannerUrl}`}
                              alt="Advertisement Banner"
                              style={{ height: '38px', maxWidth: '140px', borderRadius: '5px', objectFit: 'cover', border: '1.5px solid #8b5cf6', boxShadow: '0 2px 8px rgba(139, 92, 246, 0.2)' }}
                            />
                          </div>
                        )}
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.15), rgba(99, 102, 241, 0.15))', border: '1px dashed #8b5cf6', color: '#8b5cf6', padding: '0.4rem 0.8rem', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>
                          <UploadCloud size={14} />
                          <span>{crmUploadingBanner ? '⏳ Uploading Banner...' : '📁 Upload Custom Fixed Banner'}</span>
                          <input type="file" accept="image/*" onChange={handleUploadCrmBanner} style={{ display: 'none' }} />
                        </label>
                        {busyReformatConfig.busyImageBannerUrl ? (
                          <button
                            type="button"
                            onClick={() => handleToggleBusyReformat({ busyImageBannerUrl: '' })}
                            style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#ef4444', borderRadius: '5px', padding: '0.35rem 0.65rem', fontSize: '0.72rem', cursor: 'pointer', fontWeight: 600 }}
                          >
                            ✕ Switch back to Dynamic AdSense
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.73rem', color: 'var(--accent-success)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                            <CheckCircle size={13} /> Using Dynamic AdSense Daily Rotation
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={handleFetchCrmImagePreview}
                          disabled={crmInvoiceImageLoading}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.74rem', padding: '0.38rem 0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700 }}
                          title="Generate and preview converted invoice with ad banner"
                        >
                          <Eye size={13} /> {crmInvoiceImageLoading ? '⏳ Generating...' : '👁️ Preview on Invoice'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Converted Image Preview */}
                {crmInvoiceImagePreviewUrl && (
                  <div style={{ background: '#0f172a', padding: '0.85rem', borderRadius: '0.6rem', border: '1px solid #334155', marginTop: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#f8fafc' }}>
                        🖼️ HD Converted Invoice Image Preview:
                      </span>
                      <button
                        type="button"
                        onClick={() => setCrmInvoiceImagePreviewUrl('')}
                        style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', padding: '0.2rem 0.5rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}
                      >
                        ✕ Close
                      </button>
                    </div>
                    <div style={{ maxHeight: '500px', overflowY: 'auto', textAlign: 'center', background: '#1e293b', padding: '0.75rem', borderRadius: '6px' }}>
                      <img
                        src={crmInvoiceImagePreviewUrl}
                        alt="Preview"
                        style={{ maxWidth: '100%', maxHeight: '460px', objectFit: 'contain', borderRadius: '5px', boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Live Preview Bubble Simulation */}
              <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '0.6rem', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      📱 Live WhatsApp Simulation Preview
                    </span>

                    {/* Option to view image along message in preview */}
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        cursor: 'pointer',
                        fontSize: '0.73rem',
                        fontWeight: 700,
                        color: crmShowImageInWaPreview ? '#10b981' : 'var(--text-secondary)',
                        background: crmShowImageInWaPreview ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-primary)',
                        border: `1px solid ${crmShowImageInWaPreview ? 'rgba(16, 185, 129, 0.35)' : 'var(--glass-border)'}`,
                        padding: '0.22rem 0.6rem',
                        borderRadius: '5px',
                        userSelect: 'none',
                        transition: 'all 0.2s ease'
                      }}
                      title="Toggle viewing converted HD invoice photo together with the message text"
                    >
                      <input
                        type="checkbox"
                        checked={crmShowImageInWaPreview}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setCrmShowImageInWaPreview(checked);
                          if (checked && !crmInvoiceImagePreviewUrl && !crmInvoiceImageLoading) {
                            handleFetchCrmImagePreview(crmSampleType, true);
                          }
                        }}
                        style={{ accentColor: '#10b981', cursor: 'pointer' }}
                      />
                      <span>🖼️ View Image Along Message</span>
                    </label>
                  </div>

                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setCrmSampleType('FULL_CASH');
                        setCrmDocType('INVOICE');
                        fetchCrmWaPreview(busyReformatConfig, 'INVOICE', 'FULL_CASH');
                        if (crmShowImageInWaPreview) {
                          handleFetchCrmImagePreview('FULL_CASH', 'INVOICE', true);
                        }
                      }}
                      style={{
                        background: crmSampleType === 'FULL_CASH' ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-primary)',
                        border: crmSampleType === 'FULL_CASH' ? '1px solid #10b981' : '1px solid var(--glass-border)',
                        color: crmSampleType === 'FULL_CASH' ? '#10b981' : 'var(--text-secondary)',
                        borderRadius: '4px',
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      🟢 1. Full Cash (Hidden Balance)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCrmSampleType('CREDIT_DUE');
                        setCrmDocType('INVOICE');
                        fetchCrmWaPreview(busyReformatConfig, 'INVOICE', 'CREDIT_DUE');
                        if (crmShowImageInWaPreview) {
                          handleFetchCrmImagePreview('CREDIT_DUE', 'INVOICE', true);
                        }
                      }}
                      style={{
                        background: crmSampleType === 'CREDIT_DUE' ? 'rgba(239, 68, 68, 0.2)' : 'var(--bg-primary)',
                        border: crmSampleType === 'CREDIT_DUE' ? '1px solid #ef4444' : '1px solid var(--glass-border)',
                        color: crmSampleType === 'CREDIT_DUE' ? '#ef4444' : 'var(--text-secondary)',
                        borderRadius: '4px',
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      🔴 2. Credit Bill (Balance Shown)
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCrmSampleType('RECEIPT_SAMPLE');
                        setCrmDocType('RECEIPT');
                        fetchCrmWaPreview(busyReformatConfig, 'RECEIPT', 'RECEIPT_SAMPLE');
                        if (crmShowImageInWaPreview) {
                          handleFetchCrmImagePreview('RECEIPT_SAMPLE', 'RECEIPT', true);
                        }
                      }}
                      style={{
                        background: crmSampleType === 'RECEIPT_SAMPLE' ? 'rgba(59, 130, 246, 0.2)' : 'var(--bg-primary)',
                        border: crmSampleType === 'RECEIPT_SAMPLE' ? '1px solid #3b82f6' : '1px solid var(--glass-border)',
                        color: crmSampleType === 'RECEIPT_SAMPLE' ? '#3b82f6' : 'var(--text-secondary)',
                        borderRadius: '4px',
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      💵 3. Receipt
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCrmSampleType('PAYMENT_SAMPLE');
                        setCrmDocType('PAYMENT');
                        fetchCrmWaPreview(busyReformatConfig, 'PAYMENT', 'PAYMENT_SAMPLE');
                        if (crmShowImageInWaPreview) {
                          handleFetchCrmImagePreview('PAYMENT_SAMPLE', 'PAYMENT', true);
                        }
                      }}
                      style={{
                        background: crmSampleType === 'PAYMENT_SAMPLE' ? 'rgba(14, 165, 233, 0.2)' : 'var(--bg-primary)',
                        border: crmSampleType === 'PAYMENT_SAMPLE' ? '1px solid #0ea5e9' : '1px solid var(--glass-border)',
                        color: crmSampleType === 'PAYMENT_SAMPLE' ? '#0ea5e9' : 'var(--text-secondary)',
                        borderRadius: '4px',
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      💸 4. Payment
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCrmSampleType('PURCHASE_SAMPLE');
                        setCrmDocType('PURCHASE');
                        fetchCrmWaPreview(busyReformatConfig, 'PURCHASE', 'PURCHASE_SAMPLE');
                        if (crmShowImageInWaPreview) {
                          handleFetchCrmImagePreview('PURCHASE_SAMPLE', 'PURCHASE', true);
                        }
                      }}
                      style={{
                        background: crmSampleType === 'PURCHASE_SAMPLE' ? 'rgba(245, 158, 11, 0.2)' : 'var(--bg-primary)',
                        border: crmSampleType === 'PURCHASE_SAMPLE' ? '1px solid #f59e0b' : '1px solid var(--glass-border)',
                        color: crmSampleType === 'PURCHASE_SAMPLE' ? '#f59e0b' : 'var(--text-secondary)',
                        borderRadius: '4px',
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      📦 5. Purchase Bill
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCrmSampleType('REMINDER_SAMPLE');
                        setCrmDocType('REMINDER');
                        fetchCrmWaPreview(busyReformatConfig, 'REMINDER', 'REMINDER_SAMPLE');
                        setCrmInvoiceImagePreviewUrl('');
                      }}
                      style={{
                        background: crmSampleType === 'REMINDER_SAMPLE' ? 'rgba(139, 92, 246, 0.2)' : 'var(--bg-primary)',
                        border: crmSampleType === 'REMINDER_SAMPLE' ? '1px solid #8b5cf6' : '1px solid var(--glass-border)',
                        color: crmSampleType === 'REMINDER_SAMPLE' ? '#8b5cf6' : 'var(--text-secondary)',
                        borderRadius: '4px',
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      ⏰ 6. Reminder
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCrmSampleType('SALE_RETURN_SAMPLE');
                        setCrmDocType('SALE_RETURN');
                        fetchCrmWaPreview(busyReformatConfig, 'SALE_RETURN', 'SALE_RETURN_SAMPLE');
                        if (crmShowImageInWaPreview) {
                          handleFetchCrmImagePreview('SALE_RETURN_SAMPLE', 'SALE_RETURN', true);
                        }
                      }}
                      style={{
                        background: crmSampleType === 'SALE_RETURN_SAMPLE' ? 'rgba(239, 68, 68, 0.2)' : 'var(--bg-primary)',
                        border: crmSampleType === 'SALE_RETURN_SAMPLE' ? '1px solid #ef4444' : '1px solid var(--glass-border)',
                        color: crmSampleType === 'SALE_RETURN_SAMPLE' ? '#ef4444' : 'var(--text-secondary)',
                        borderRadius: '4px',
                        padding: '0.2rem 0.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      🔄 7. Sale Return
                    </button>
                  </div>
                </div>

                <div style={{ background: '#efeae2', borderRadius: '0.5rem', padding: '0.85rem', backgroundImage: 'radial-gradient(#d4cdc0 1px, transparent 1px)', backgroundSize: '14px 14px', display: 'flex', justifyContent: 'flex-start' }}>
                  <div style={{
                    background: '#fff',
                    borderRadius: '0.55rem',
                    overflow: 'hidden',
                    color: '#111b21',
                    fontSize: '0.8rem',
                    lineHeight: 1.45,
                    maxWidth: '430px',
                    width: '100%',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.18)',
                    border: '1px solid rgba(0,0,0,0.06)'
                  }}>
                    {/* Optional Converted HD Image Attachment (WhatsApp Photo Message) */}
                    {crmShowImageInWaPreview && (
                      <div style={{ position: 'relative', width: '100%', background: '#0f172a', borderBottom: '1px solid #e2e8f0' }}>
                        {crmDocType === 'REMINDER' ? (
                          <div style={{ padding: '0.85rem 1rem', background: '#1e293b', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                            <span style={{ fontSize: '1.3rem' }}>⏰</span>
                            <div>
                              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f1f5f9' }}>Payment Reminder (Instant WhatsApp Alert)</div>
                              <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Sent directly as high-priority text message with live passbook link & UPI payment QR.</div>
                            </div>
                          </div>
                        ) : crmInvoiceImageLoading ? (
                          <div style={{ padding: '1.75rem 1rem', textAlign: 'center', background: '#1e293b', color: '#94a3b8', fontSize: '0.78rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}>
                            <span style={{ fontSize: '1.4rem' }}>⏳</span>
                            <span style={{ fontWeight: 600, color: '#f1f5f9' }}>
                              Generating HD {crmDocType === 'RECEIPT' ? 'Receipt Slip' : crmDocType === 'PAYMENT' ? 'Payment Advice' : crmDocType === 'PURCHASE' ? 'Purchase Bill' : crmDocType === 'SALE_RETURN' ? 'Sale Return Note' : 'Invoice Photo'}...
                            </span>
                            <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Rendering official shop banner, UPI QR & status stamp</span>
                          </div>
                        ) : crmInvoiceImagePreviewUrl ? (
                          <div style={{ position: 'relative' }}>
                            <img
                              src={crmInvoiceImagePreviewUrl}
                              alt="WhatsApp Voucher Image Preview"
                              style={{
                                width: '100%',
                                maxHeight: '360px',
                                objectFit: 'contain',
                                display: 'block',
                                background: '#0f172a',
                                cursor: 'zoom-in'
                              }}
                              onClick={() => window.open(crmInvoiceImagePreviewUrl, '_blank')}
                              title="Click to view full HD image in new tab"
                            />
                            <div style={{
                              position: 'absolute',
                              top: '8px',
                              right: '8px',
                              display: 'flex',
                              gap: '0.35rem',
                              zIndex: 2
                            }}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleFetchCrmImagePreview(crmSampleType, crmDocType, true);
                                }}
                                style={{
                                  background: 'rgba(0,0,0,0.7)',
                                  border: '1px solid rgba(255,255,255,0.3)',
                                  color: '#fff',
                                  fontSize: '0.66rem',
                                  padding: '0.2rem 0.45rem',
                                  borderRadius: '4px',
                                  cursor: 'pointer',
                                  backdropFilter: 'blur(4px)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  fontWeight: 600
                                }}
                                title="Regenerate Photo Slip Preview"
                              >
                                🔄 Refresh
                              </button>
                              <a
                                href={crmInvoiceImagePreviewUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                style={{
                                  background: 'rgba(0,0,0,0.7)',
                                  border: '1px solid rgba(255,255,255,0.3)',
                                  color: '#fff',
                                  fontSize: '0.66rem',
                                  padding: '0.2rem 0.45rem',
                                  borderRadius: '4px',
                                  textDecoration: 'none',
                                  backdropFilter: 'blur(4px)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  fontWeight: 600
                                }}
                                title="Open in Full Resolution"
                              >
                                ↗ Full View
                              </a>
                            </div>
                            <div style={{
                              position: 'absolute',
                              bottom: '6px',
                              left: '8px',
                              background: 'rgba(0,0,0,0.65)',
                              color: '#fff',
                              fontSize: '0.62rem',
                              padding: '0.12rem 0.42rem',
                              borderRadius: '3px',
                              backdropFilter: 'blur(4px)',
                              fontWeight: 600
                            }}>
                              {crmDocType === 'RECEIPT' ? '💵 Official Payment Receipt Slip' :
                               crmDocType === 'PAYMENT' ? '💸 Official Supplier Payment Advice' :
                               crmDocType === 'PURCHASE' ? '📦 Purchase Invoice Voucher' :
                               crmDocType === 'SALE_RETURN' ? '🔄 Sale Return Note' :
                               '📸 Converted Invoice Photo'}
                            </div>
                          </div>
                        ) : (
                          <div style={{ padding: '0.85rem 1rem', background: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <div style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>
                              📸 <strong>HD {crmDocType === 'RECEIPT' ? 'Receipt Slip' : crmDocType === 'PAYMENT' ? 'Payment Advice' : 'Photo Slip'} Mode</strong>
                              <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Preview converted slip with header, details & stamp</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleFetchCrmImagePreview(crmSampleType, crmDocType, true)}
                              style={{
                                background: 'linear-gradient(135deg, #10b981, #059669)',
                                color: '#fff',
                                border: 'none',
                                borderRadius: '5px',
                                padding: '0.35rem 0.7rem',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem'
                              }}
                            >
                              🖼️ Load {crmDocType === 'RECEIPT' ? 'Receipt' : crmDocType === 'PAYMENT' ? 'Payment' : 'Slip'} Photo
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* WhatsApp Message Caption / Text */}
                    <div style={{ padding: '0.75rem 0.85rem' }}>
                      <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: 1.5 }}>
                        {crmWaLoading ? 'Loading preview...' : (crmWaPreview || 'Configure settings above to see preview.')}
                      </div>
                      <div style={{ textAlign: 'right', fontSize: '0.65rem', color: '#667781', marginTop: '0.4rem', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.25rem' }}>
                        <span>Just now</span>
                        <span style={{ color: '#53bdeb', fontWeight: 700, fontSize: '0.75rem' }}>✓✓</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', padding: '1.25rem', borderRadius: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>Localhost GET API URL (Busy SMS / WhatsApp API)</div>
                <span style={{ fontSize: '0.72rem', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>Supports Sale, Purchase, Receipts & Payments</span>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                <input 
                  readOnly 
                  value={`http://${typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : 'localhost'}:3001/api/crm/busy-send?mobile=<$MOBILE_NO$>&message=<$SMS_TEXT$>&docType=<$VCH_TYPE$>&file=<$ATTACHMENT$>`} 
                  style={{ flex: 1, padding: '0.55rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--accent-primary)', fontFamily: 'monospace', fontSize: '0.82rem' }} 
                />
                <button 
                  onClick={() => {
                    const hostToCopy = typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : 'localhost';
                    const portToCopy = typeof window !== 'undefined' && window.location.port && window.location.port !== '5173' ? window.location.port : '3001';
                    navigator.clipboard.writeText(`http://${hostToCopy}:${portToCopy}/api/crm/busy-send?mobile=<$MOBILE_NO$>&message=<$SMS_TEXT$>&docType=<$VCH_TYPE$>&file=<$ATTACHMENT$>`);
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 2000);
                  }}
                  style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.55rem 0.9rem', borderRadius: '0.5rem', fontSize: '0.8rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Copy size={13} /> {copiedUrl ? 'Copied!' : 'Copy URL'}
                </button>
              </div>
              <div style={{ marginTop: '0.65rem', fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.5, background: 'var(--bg-secondary)', padding: '0.65rem 0.85rem', borderRadius: '0.4rem', border: '1px solid var(--glass-border)' }}>
                💡 <strong>Sale vs. Purchase Identification:</strong> The parameter <code>&docType=&lt;$VCH_TYPE$&gt;</code> instructs Busy to automatically provide the document type (e.g. <code>Sales</code>, <code>Purchase</code>, <code>Receipt</code>, <code>Payment</code>), ensuring BusySync applies the right template and billing logic.
              </div>
            </div>

            {/* Test Workbench */}
            <div id="section-test-logs" style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', padding: '1.25rem', borderRadius: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.75rem' }}>Test Integration Endpoint</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 140px auto', gap: '0.75rem', alignItems: 'flex-end' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Test Mobile Number</label>
                  <input 
                    value={testReceiver} 
                    onChange={(e) => setTestReceiver(e.target.value)} 
                    placeholder="9876543210" 
                    style={{ width: '100%', padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Message Content</label>
                  <input 
                    value={testMsgText} 
                    onChange={(e) => setTestMsgText(e.target.value)} 
                    style={{ width: '100%', padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Voucher Type</label>
                  <select
                    value={testDocType}
                    onChange={(e) => setTestDocType(e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.84rem', outline: 'none' }}
                  >
                    <option value="SALES">Sales (Invoice)</option>
                    <option value="PURCHASE">Purchase Bill</option>
                    <option value="RECEIPT">Payment Receipt</option>
                    <option value="PAYMENT">Payment Voucher</option>
                    <option value="SALE_RETURN">Sale Return</option>
                    <option value="REMINDER">Payment Due</option>
                  </select>
                </div>
                <button onClick={handleTestBusyIntegration} disabled={testBusyLoading} style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', borderRadius: '0.5rem', padding: '0.55rem 1.1rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                  {testBusyLoading ? 'Sending...' : 'Send Test'}
                </button>
              </div>
            </div>

            {/* Request Audit Logs */}
            <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', padding: '1.25rem', borderRadius: '0.75rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)', marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Live Request Audit Log</span>
                <button onClick={fetchBusyLogs} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.3rem 0.65rem', borderRadius: '0.4rem', fontSize: '0.76rem', cursor: 'pointer' }}>
                  Refresh
                </button>
              </div>
              {busyLogs.length === 0 ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>No Busy send requests logged yet.</div>
              ) : (
                <table className="page-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Method / IP</th>
                      <th>Receiver</th>
                      <th>Doc Type</th>
                      <th>Message Snippet</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {busyLogs.map(log => (
                      <tr key={log.id} className="table-row-hover">
                        <td>{log.timestamp}</td>
                        <td><span style={{ fontWeight: 600, color: 'var(--accent-primary)' }}>[{log.method}]</span> {log.ip}</td>
                        <td>{log.receiverId}</td>
                        <td>
                          <span style={{
                            padding: '0.2rem 0.5rem',
                            borderRadius: '0.4rem',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            display: 'inline-block',
                            background: log.docType === 'PURCHASE' ? 'rgba(245, 158, 11, 0.15)' :
                                        log.docType === 'RECEIPT' ? 'rgba(59, 130, 246, 0.15)' :
                                        log.docType === 'PAYMENT' ? 'rgba(14, 165, 233, 0.15)' :
                                        log.docType === 'SALE_RETURN' ? 'rgba(239, 68, 68, 0.15)' :
                                        'rgba(16, 185, 129, 0.15)',
                            color: log.docType === 'PURCHASE' ? '#f59e0b' :
                                   log.docType === 'RECEIPT' ? '#3b82f6' :
                                   log.docType === 'PAYMENT' ? '#0ea5e9' :
                                   log.docType === 'SALE_RETURN' ? '#ef4444' :
                                   '#10b981'
                          }}>
                            {log.docType === 'PURCHASE' ? '📦 PURCHASE' :
                             log.docType === 'RECEIPT' ? '💵 RECEIPT' :
                             log.docType === 'PAYMENT' ? '💸 PAYMENT' :
                             log.docType === 'SALE_RETURN' ? '🔄 SALE RETURN' :
                             log.docType === 'REMINDER' ? '⏰ REMINDER' :
                             '🧾 SALE / INVOICE'}
                          </span>
                          {log.detectionSource && (
                            <div style={{ fontSize: '0.66rem', color: 'var(--text-secondary)', marginTop: '0.2rem', fontFamily: 'monospace' }}>
                              {log.detectionSource}
                            </div>
                          )}
                        </td>
                        <td style={{ maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{log.messageSnippet}</td>
                        <td>
                          <span style={{ padding: '0.2rem 0.5rem', borderRadius: '0.4rem', fontSize: '0.74rem', fontWeight: 600, background: log.status === 'SUCCESS' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)', color: log.status === 'SUCCESS' ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                            {log.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

          </div>
        )}

        {/* Tab 6: Customer Reviews Hub Redirection */}
        {activeTab === 'reviews' && (
          <div style={{ padding: '3.5rem 1.5rem', textAlign: 'center', maxWidth: '640px', margin: '0 auto' }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(217, 119, 6, 0.05))',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem',
              color: '#f59e0b',
              boxShadow: '0 8px 24px rgba(245, 158, 11, 0.15)'
            }}>
              <Star size={32} fill="#f59e0b" />
            </div>
            <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 0.5rem 0' }}>
              Automated Customer Reviews Hub
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6, margin: '0 0 1.75rem 0' }}>
              All customer review polls, post-sale satisfaction scores, follow-up automations, and sentiment responses are consolidated inside the dedicated Customer Review System.
            </p>
            <a
              href="/feedback"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.7rem 1.6rem',
                borderRadius: '0.65rem',
                background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.9rem',
                textDecoration: 'none',
                boxShadow: '0 4px 18px rgba(245, 158, 11, 0.35)',
                transition: 'all 0.2s ease'
              }}
            >
              <span>Launch Customer Review System</span>
              <span style={{ fontSize: '1.1rem' }}>↗</span>
            </a>
          </div>
        )}

        {/* Tab: Credit Limit & Overdue Days Breach Alerts */}
        {activeTab === 'credit-breach' && (
          <div style={{ padding: '1.75rem' }}>
            <CreditBreachSettingsPanel />
          </div>
        )}

        {/* Tab: Daily Closing Business Summary Digest */}
        {activeTab === 'daily-closing' && (
          <div style={{ padding: '1.75rem' }}>
            <DailyClosingSettingsPanel />
          </div>
        )}

        {/* Tab 7: AdSense & Daily Sponsor Ads Studio */}
        {activeTab === 'erp-autoshare' && (
          getSoftwareMeta(selectedCompany)?.key === 'ADV'
            ? <React.Suspense fallback={<div className="content-card" style={{ padding: '1.5rem' }}>Loading AdvPACK Studio…</div>}><PfaAutoSharePanel /></React.Suspense>
            : <ErpAutoSharePanel />
        )}
        {activeTab === 'adsense' && (
          <div style={{ padding: '1.75rem' }}>
            <AdSenseStudio />
          </div>
        )}

      </div>

      {/* Enhanced Stock Rule Modal */}
      {showRuleModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(6px)', padding: '1rem' }}>
          <div style={{ width: '96%', maxWidth: '1150px', maxHeight: '92vh', overflowY: 'auto', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.9rem', boxShadow: '0 16px 50px rgba(0,0,0,0.5)', padding: '1.75rem' }}>
            
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <BellRing size={22} color="var(--accent-primary)" />
                  {editRuleId ? 'Edit Stock Alert Rule' : 'Create Smart Stock Alert Rule'}
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                  Configure smart thresholds, consolidated digest mode, evening scheduled time, and live WhatsApp templates.
                </p>
              </div>
              <button 
                onClick={() => { setShowRuleModal(false); setEditRuleId(null); }} 
                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-secondary)', cursor: 'pointer', borderRadius: '0.4rem', padding: '0.35rem', display: 'flex' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Two-Column Responsive Layout */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.5rem', alignItems: 'start' }}>
              
              {/* Left Column: Form Controls */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                
                {/* 1. Basic Info & Recipient */}
                <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Smartphone size={15} /> 1. Basic Information & Recipients
                  </div>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.25rem' }}>Rule Name</label>
                      <input 
                        type="text" 
                        value={newRule.name} 
                        onChange={e => setNewRule({ ...newRule, name: e.target.value })}
                        placeholder="e.g. Daily Evening Stock Digest"
                        style={{ width: '100%', padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.25rem' }}>Recipient Role</label>
                      <select
                        value={newRule.recipientRole || 'OWNER'}
                        onChange={e => setNewRule({ ...newRule, recipientRole: e.target.value })}
                        style={{ width: '100%', padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }}
                      >
                        <option value="OWNER">👤 Shop Owner / Manager</option>
                        <option value="GODOWN_STAFF">🏭 Godown Keeper / Warehouse</option>
                        <option value="SUPPLIER_REP">🏢 Company Supplier / Area Rep</option>
                        <option value="CUSTOM">👥 Custom Recipient</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.25rem' }}>
                      Target WhatsApp Numbers (Supports multiple, separated by comma or space)
                    </label>
                    <input 
                      type="text" 
                      value={newRule.whatsappNumber} 
                      onChange={e => setNewRule({ ...newRule, whatsappNumber: e.target.value })}
                      placeholder="e.g. 9876543210, 9822000000"
                      style={{ width: '100%', padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', fontFamily: 'monospace' }}
                    />
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.2rem', display: 'block' }}>
                      Tip: Enter 10-digit mobile numbers. Alerts will be broadcasted to all recipients.
                    </span>
                  </div>
                </div>

                {/* 2. Smart Trigger Conditions & Threshold */}
                <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Sliders size={15} /> 2. Smart Alert Trigger & Stock Threshold
                  </div>

                  <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Select Trigger Condition
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', marginBottom: '0.85rem' }}>
                    {[
                      { id: 'ALL', label: '📦 Always Send All', desc: 'Include full inventory ledger' },
                      { id: 'LOW_STOCK', label: '⚠️ Low Stock Alert', desc: `Only items ≤ threshold (${newRule.stockThreshold || 10})` },
                      { id: 'OUT_OF_STOCK', label: '🚨 Critical Out of Stock', desc: 'Only items with 0 or negative stock' },
                      { id: 'MOVEMENT_ONLY', label: '🔄 Active Movement', desc: 'Only items sold or purchased' }
                    ].map(cond => {
                      const isSel = (newRule.triggerCondition || 'ALL') === cond.id;
                      return (
                        <div
                          key={cond.id}
                          onClick={() => setNewRule({ ...newRule, triggerCondition: cond.id })}
                          style={{
                            padding: '0.6rem 0.75rem',
                            borderRadius: '0.5rem',
                            border: `1.5px solid ${isSel ? 'var(--accent-primary)' : 'var(--glass-border)'}`,
                            background: isSel ? 'rgba(59, 130, 246, 0.1)' : 'var(--bg-secondary)',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: isSel ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                            {cond.label}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                            {cond.desc}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Stock Threshold Setting */}
                  <div style={{ background: 'rgba(245, 158, 11, 0.07)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '0.5rem', padding: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                      <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#d97706' }}>
                        Minimum Stock Threshold Level:
                      </label>
                      <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#d97706', background: 'rgba(245, 158, 11, 0.15)', padding: '0.1rem 0.5rem', borderRadius: '0.3rem' }}>
                        ≤ {newRule.stockThreshold !== undefined ? newRule.stockThreshold : 10} Units
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <input 
                        type="range"
                        min="0"
                        max="100"
                        step="1"
                        value={newRule.stockThreshold !== undefined ? newRule.stockThreshold : 10}
                        onChange={e => setNewRule({ ...newRule, stockThreshold: parseFloat(e.target.value) || 0 })}
                        style={{ flex: 1, accentColor: '#d97706', cursor: 'pointer' }}
                      />
                      <input 
                        type="number"
                        min="0"
                        max="9999"
                        value={newRule.stockThreshold !== undefined ? newRule.stockThreshold : 10}
                        onChange={e => setNewRule({ ...newRule, stockThreshold: parseFloat(e.target.value) || 0 })}
                        style={{ width: '70px', padding: '0.35rem 0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.4rem', color: 'var(--text-primary)', fontSize: '0.8rem', textAlign: 'center', fontWeight: 700 }}
                      />
                    </div>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.3rem', display: 'block' }}>
                      Items with closing stock less than or equal to this quantity will trigger the warning alert.
                    </span>
                  </div>
                </div>

                {/* 3. Delivery Mode & Scheduled Dispatch */}
                <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Clock size={15} /> 3. Delivery Mode & Scheduled Dispatch Time
                  </div>

                  {/* Dispatch Mode Selector */}
                  <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.35rem' }}>
                    WhatsApp Dispatch Mode
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', marginBottom: '0.85rem' }}>
                    <div 
                      onClick={() => setNewRule({ ...newRule, dispatchMode: 'CONSOLIDATED' })}
                      style={{
                        padding: '0.65rem 0.8rem',
                        borderRadius: '0.5rem',
                        border: `1.5px solid ${(newRule.dispatchMode || 'CONSOLIDATED') === 'CONSOLIDATED' ? '#10b981' : 'var(--glass-border)'}`,
                        background: (newRule.dispatchMode || 'CONSOLIDATED') === 'CONSOLIDATED' ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-secondary)',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: (newRule.dispatchMode || 'CONSOLIDATED') === 'CONSOLIDATED' ? '#10b981' : 'var(--text-primary)' }}>
                        📑 Consolidated Digest (Recommended)
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                        1 single WhatsApp summary message + complete multi-item stock audit PDF table. Zero spam.
                      </div>
                    </div>

                    <div 
                      onClick={() => setNewRule({ ...newRule, dispatchMode: 'INDIVIDUAL' })}
                      style={{
                        padding: '0.65rem 0.8rem',
                        borderRadius: '0.5rem',
                        border: `1.5px solid ${newRule.dispatchMode === 'INDIVIDUAL' ? 'var(--accent-primary)' : 'var(--glass-border)'}`,
                        background: newRule.dispatchMode === 'INDIVIDUAL' ? 'rgba(59, 130, 246, 0.1)' : 'var(--bg-secondary)',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: newRule.dispatchMode === 'INDIVIDUAL' ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                        📄 Individual Item Ledger
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                        Sends individual detailed WhatsApp ledger PDF per item. Suitable for 1 or 2 specific items.
                      </div>
                    </div>
                  </div>

                  {/* Interval & Scheduled Delivery Time */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.25rem' }}>
                        Dispatch Frequency
                      </label>
                      <select 
                        value={newRule.interval} 
                        onChange={e => setNewRule({ ...newRule, interval: e.target.value })}
                        style={{ width: '100%', padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }}
                      >
                        <option value="DAILY">Daily</option>
                        <option value="WEEKLY">Weekly</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.25rem' }}>
                        Scheduled Delivery Time (24h)
                      </label>
                      <input 
                        type="time" 
                        value={newRule.scheduleTime || '20:30'} 
                        onChange={e => setNewRule({ ...newRule, scheduleTime: e.target.value })}
                        style={{ width: '100%', padding: '0.45rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', fontWeight: 700 }}
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Scope: Category / Manufacturer Filter & Items */}
                <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Filter size={15} /> 4. Inventory Scope & Ledger Period
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.25rem' }}>
                        Category / Manufacturer Filter
                      </label>
                      <select
                        value={newRule.selectedGroup || 'ALL_GROUPS'}
                        onChange={e => setNewRule({ ...newRule, selectedGroup: e.target.value })}
                        style={{ width: '100%', padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }}
                      >
                        <option value="ALL_GROUPS">🌐 All Groups / Entire Inventory</option>
                        {itemGroups.map(grp => (
                          <option key={grp} value={grp}>🏷️ {grp}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.25rem' }}>
                        Ledger Period Scope
                      </label>
                      <select 
                        value={newRule.dataDuration} 
                        onChange={e => {
                          const duration = e.target.value;
                          const todayStr = new Date().toISOString().split('T')[0];
                          setNewRule({ 
                            ...newRule, 
                            dataDuration: duration,
                            dateTo: duration === 'CUSTOM' ? todayStr : newRule.dateTo 
                          });
                        }}
                        style={{ width: '100%', padding: '0.5rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }}
                      >
                        <option value="ALL">All Time Historical</option>
                        <option value="MONTH">Current Month</option>
                        <option value="YEAR">Current Financial Year (FY)</option>
                        <option value="CUSTOM">Custom Date Range</option>
                      </select>
                    </div>
                  </div>

                  {newRule.dataDuration === 'CUSTOM' && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', background: 'rgba(59, 130, 246, 0.05)', padding: '0.75rem', borderRadius: '0.5rem', border: '1px solid rgba(59, 130, 246, 0.2)', marginBottom: '0.75rem' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--accent-primary)', fontWeight: 600, marginBottom: '0.2rem' }}>From Date</label>
                        <input 
                          type="date"
                          value={newRule.dateFrom || ''}
                          onChange={e => setNewRule({ ...newRule, dateFrom: e.target.value })}
                          style={{ width: '100%', padding: '0.4rem 0.6rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.4rem', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }}
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--accent-primary)', fontWeight: 600, marginBottom: '0.2rem' }}>To Date</label>
                        <input 
                          type="date"
                          value={newRule.dateTo || new Date().toISOString().split('T')[0]}
                          onChange={e => setNewRule({ ...newRule, dateTo: e.target.value })}
                          style={{ width: '100%', padding: '0.4rem 0.6rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.4rem', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Specific items picker (optional) */}
                  <details style={{ background: 'var(--bg-secondary)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', padding: '0.5rem 0.75rem' }}>
                    <summary style={{ cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', outline: 'none' }}>
                      🔍 Handpick Specific Items ({newRule.itemCodes?.length || 0} selected)
                    </summary>
                    <div style={{ marginTop: '0.5rem' }}>
                      <input 
                        type="text" 
                        placeholder="Search item name…" 
                        id="modalItemSearchInput2"
                        onChange={(e) => {
                          const val = e.target.value.toLowerCase();
                          const itemsEls = document.querySelectorAll('.modal-item-row-2');
                          itemsEls.forEach(el => {
                            const name = el.getAttribute('data-name') || '';
                            el.style.display = (!val || name.includes(val)) ? 'flex' : 'none';
                          });
                        }}
                        style={{ width: '100%', padding: '0.4rem 0.65rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.4rem', color: 'var(--text-primary)', fontSize: '0.78rem', outline: 'none', marginBottom: '0.4rem' }}
                      />
                      <div style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                        {allItems.map(item => {
                          const code = item.itemCode || item.code || item.id;
                          const isSelected = (newRule.itemCodes || []).includes(code);
                          return (
                            <label 
                              key={code} 
                              className="modal-item-row-2"
                              data-name={(item.name || item.itemName || '').toLowerCase()}
                              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.3rem 0.4rem', borderRadius: '0.25rem', cursor: 'pointer', fontSize: '0.78rem', color: 'var(--text-primary)', background: isSelected ? 'rgba(59, 130, 246, 0.1)' : 'transparent' }}
                            >
                              <input 
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  const current = newRule.itemCodes || [];
                                  if (e.target.checked) setNewRule({ ...newRule, itemCodes: [...current, code] });
                                  else setNewRule({ ...newRule, itemCodes: current.filter(c => c !== code) });
                                }}
                              />
                              <span>{item.name || item.itemName}</span>
                              {item.parentGrp && <span style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)', marginLeft: 'auto' }}>{item.parentGrp}</span>}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </details>
                </div>

                {/* 5. Language Presets & Custom Message Template */}
                <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <MessageSquare size={15} /> 5. Language Presets & WhatsApp Message Template
                  </div>

                  {/* Preset language & format buttons */}
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                    {[
                      { lang: 'MARATHI', label: '🇮🇳 Marathi Preset', key: 'MARATHI_CONSOLIDATED' },
                      { lang: 'HINDI', label: '🇮🇳 Hindi Preset', key: 'HINDI_CONSOLIDATED' },
                      { lang: 'ENGLISH', label: '🇬🇧 English Digest', key: 'ENGLISH_CONSOLIDATED' },
                      { lang: 'CLEAN', label: '📋 Clean Format (Item = Stock)', key: 'CLEAN_ITEM_STOCK_FORMAT' }
                    ].map(p => {
                      const isSel = (newRule.language || 'MARATHI') === p.lang;
                      return (
                        <button
                          key={p.lang}
                          type="button"
                          onClick={() => {
                            if (p.lang === 'CLEAN') {
                              setNewRule({
                                ...newRule,
                                language: 'CLEAN',
                                includeHealthSummary: false,
                                messageTemplate: `{{ruleName}} :\n\n{{itemsStockList}}`
                              });
                            } else {
                              const found = (stockPresets || []).find(pr => pr.language === p.lang);
                              const tpl = found ? found.template : '';
                              setNewRule({ 
                                ...newRule, 
                                language: p.lang, 
                                includeHealthSummary: true,
                                messageTemplate: tpl || newRule.messageTemplate 
                              });
                            }
                          }}
                          style={{
                            fontSize: '0.76rem',
                            padding: '0.3rem 0.65rem',
                            borderRadius: '0.4rem',
                            border: `1px solid ${isSel ? 'var(--accent-primary)' : 'var(--glass-border)'}`,
                            background: isSel ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                            color: isSel ? '#fff' : 'var(--text-primary)',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Option to Disable / Enable Inventory Health Summary */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.65rem 0.85rem',
                    background: newRule.includeHealthSummary !== false ? 'rgba(59, 130, 246, 0.08)' : 'var(--bg-secondary)',
                    border: `1px solid ${newRule.includeHealthSummary !== false ? 'rgba(59, 130, 246, 0.25)' : 'var(--glass-border)'}`,
                    borderRadius: '0.5rem',
                    marginBottom: '0.75rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <span style={{ fontSize: '1.1rem' }}>📊</span>
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Include 📊 Inventory Health Summary
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                          Shows Total, Healthy, Low-Stock warning & Out-of-Stock count breakdown
                        </div>
                      </div>
                    </div>

                    <label style={{ position: 'relative', display: 'inline-block', width: '38px', height: '22px', cursor: 'pointer' }}>
                      <input 
                        type="checkbox"
                        checked={newRule.includeHealthSummary !== false}
                        onChange={e => {
                          const checked = e.target.checked;
                          let tpl = newRule.messageTemplate || '';
                          if (!checked) {
                            tpl = tpl.replace(/📊[^\n]*\n(?:[•*-][^\n]*\n*)+/gi, '');
                            tpl = tpl.replace(/📊\s*\*?.*(?:Summary|सारांश|स्टेटस|Health).*?\*?\n*/gi, '');
                            tpl = tpl.replace(/\n{3,}/g, '\n\n').trim();
                          } else {
                            if (!tpl.includes('📊')) {
                              const summaryBlock = `\n\n📊 *Stock Health Summary:*\n• Total Products: {{totalItems}}\n• Safe Stock: {{healthyCount}}\n• Low Stock (Warning): {{lowStockCount}}\n• Out of Stock (Zero): {{outOfStockCount}}`;
                              tpl = tpl + summaryBlock;
                            }
                          }
                          setNewRule({
                            ...newRule,
                            includeHealthSummary: checked,
                            messageTemplate: tpl
                          });
                        }}
                        style={{ opacity: 0, width: 0, height: 0 }}
                      />
                      <span style={{
                        position: 'absolute',
                        cursor: 'pointer',
                        top: 0, left: 0, right: 0, bottom: 0,
                        background: newRule.includeHealthSummary !== false ? '#3b82f6' : 'var(--glass-border)',
                        transition: '.2s',
                        borderRadius: '22px'
                      }}>
                        <span style={{
                          position: 'absolute',
                          content: '""',
                          height: '16px',
                          width: '16px',
                          left: newRule.includeHealthSummary !== false ? '19px' : '3px',
                          bottom: '3px',
                          background: 'white',
                          transition: '.2s',
                          borderRadius: '50%'
                        }} />
                      </span>
                    </label>
                  </div>

                  {/* Variable helper chips */}
                  <div style={{ marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--accent-primary)', fontWeight: 600, display: 'block', marginBottom: '0.3rem' }}>
                      Click tag to insert dynamic data:
                    </span>
                    <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                      {[
                        { tag: '{{ruleName}}', label: 'Rule Name' },
                        { tag: '{{itemsStockList}}', label: 'Item = Current Stock Format' },
                        { tag: '{{date}}', label: 'Current Date' },
                        { tag: '{{totalItems}}', label: 'Total Items' },
                        { tag: '{{healthyCount}}', label: 'Healthy Count' },
                        { tag: '{{lowStockCount}}', label: 'Low Stock Count' },
                        { tag: '{{outOfStockCount}}', label: 'Out of Stock Count' },
                        { tag: '{{stockThreshold}}', label: 'Threshold Level' },
                        { tag: '{{itemsSummaryTable}}', label: 'Items Status Breakdown' },
                        { tag: '{{itemsList}}', label: 'Items Name List' }
                      ].map(v => (
                        <button
                          key={v.tag}
                          type="button"
                          onClick={() => {
                            const textarea = document.getElementById('stock-alert-template-editor');
                            const current = newRule.messageTemplate || '';
                            let newVal = current;
                            let nextPos = current.length + v.tag.length;

                            if (textarea && typeof textarea.selectionStart === 'number') {
                              const start = textarea.selectionStart;
                              const end = textarea.selectionEnd;
                              newVal = current.substring(0, start) + v.tag + current.substring(end);
                              nextPos = start + v.tag.length;
                            } else {
                              const sep = current.length > 0 && !current.endsWith(' ') && !current.endsWith('\n') ? ' ' : '';
                              newVal = current + sep + v.tag;
                              nextPos = newVal.length;
                            }

                            setNewRule({ ...newRule, messageTemplate: newVal });

                            setTimeout(() => {
                              const el = document.getElementById('stock-alert-template-editor');
                              if (el) {
                                el.focus();
                                el.setSelectionRange(nextPos, nextPos);
                              }
                            }, 30);
                          }}
                          style={{
                            fontSize: '0.68rem',
                            background: 'rgba(59, 130, 246, 0.1)',
                            color: 'var(--accent-primary)',
                            border: '1px solid rgba(59, 130, 246, 0.25)',
                            padding: '0.15rem 0.4rem',
                            borderRadius: '0.3rem',
                            cursor: 'pointer',
                            fontWeight: 600
                          }}
                          title={`Insert ${v.label}`}
                        >
                          {v.tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea 
                    id="stock-alert-template-editor"
                    rows={6}
                    value={newRule.messageTemplate || ''} 
                    onChange={e => setNewRule({ ...newRule, messageTemplate: e.target.value })}
                    placeholder="Enter WhatsApp template message..."
                    style={{ width: '100%', padding: '0.65rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', resize: 'vertical', fontFamily: 'inherit', lineHeight: '1.45' }}
                  />

                  {/* Attach PDF Toggle */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.65rem 0.85rem', background: newRule.attachPdf ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-secondary)', border: `1px solid ${newRule.attachPdf ? 'rgba(16, 185, 129, 0.25)' : 'var(--glass-border)'}`, borderRadius: '0.5rem', marginTop: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <ScrollText size={18} color={newRule.attachPdf ? '#10b981' : 'var(--text-secondary)'} />
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          Attach Branded Stock Digest PDF
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                          Generates government-grade formatted inventory ledger PDF document
                        </div>
                      </div>
                    </div>

                    <label style={{ position: 'relative', display: 'inline-block', width: '38px', height: '22px', cursor: 'pointer' }}>
                      <input 
                        type="checkbox"
                        checked={newRule.attachPdf !== false}
                        onChange={e => setNewRule({ ...newRule, attachPdf: e.target.checked })}
                        style={{ opacity: 0, width: 0, height: 0 }}
                      />
                      <span style={{ position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0, background: newRule.attachPdf !== false ? '#10b981' : 'var(--glass-border)', transition: '.2s', borderRadius: '22px' }}>
                        <span style={{ position: 'absolute', content: '""', height: '16px', width: '16px', left: newRule.attachPdf !== false ? '19px' : '3px', bottom: '3px', background: 'white', transition: '.2s', borderRadius: '50%' }} />
                      </span>
                    </label>
                  </div>
                </div>

              </div>

              {/* Right Column: Live WhatsApp Chat Simulation */}
              <div style={{ position: 'sticky', top: '1rem' }}>
                <div style={{ background: '#075e54', borderTopLeftRadius: '0.85rem', borderTopRightRadius: '0.85rem', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#fff' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: '#128c7e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.9rem' }}>
                    🌾
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, whiteIndex: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {busyReformatConfig.busyShopName || 'Store Official'} (Auto Alert)
                    </div>
                    <div style={{ fontSize: '0.68rem', opacity: 0.85, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#25d366', display: 'inline-block' }} /> online • Scheduled at {newRule.scheduleTime || '20:30'}
                    </div>
                  </div>
                </div>

                {/* WhatsApp Chat Body Container */}
                <div style={{
                  background: '#e5ddd5',
                  backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
                  backgroundSize: '16px 16px',
                  padding: '1rem',
                  borderBottomLeftRadius: '0.85rem',
                  borderBottomRightRadius: '0.85rem',
                  border: '1px solid #cbd5e1',
                  borderTop: 'none',
                  minHeight: '460px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-start'
                }}>
                  
                  {/* WhatsApp Message Bubble */}
                  <div style={{
                    background: '#ffffff',
                    color: '#111b21',
                    borderRadius: '0.5rem',
                    borderTopLeftRadius: '0',
                    padding: '0.6rem 0.75rem',
                    maxWidth: '96%',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.15)',
                    position: 'relative',
                    fontSize: '0.82rem',
                    lineHeight: '1.45'
                  }}>
                    
                    {/* PDF Document Attachment Card Preview */}
                    {newRule.attachPdf !== false && (
                      <div style={{
                        background: '#f0f2f5',
                        border: '1px solid #e2e8f0',
                        borderRadius: '0.45rem',
                        padding: '0.5rem 0.65rem',
                        marginBottom: '0.6rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.65rem'
                      }}>
                        <div style={{ width: '34px', height: '38px', background: '#ef4444', borderRadius: '0.3rem', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: '0.65rem' }}>
                          PDF
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {newRule.dispatchMode === 'INDIVIDUAL' ? 'Item_Ledger_Report.pdf' : 'Consolidated_Stock_Digest.pdf'}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: '#64748b', marginTop: '0.1rem' }}>
                            148 KB • Document attached
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Formatted Message Text */}
                    <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: '#111b21', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
                      {(() => {
                        const templateText = newRule.messageTemplate || (stockPresets && stockPresets[0]?.template) || '';
                        const threshold = newRule.stockThreshold !== undefined ? newRule.stockThreshold : 10;
                        const sampleTable = `⚠️ *Item Urea 50kg*: 4 Bags\n🚨 *Item DAP 50kg*: 0 Bags\n⚠️ *Item Confidor 100ml*: 2 Pcs`;
                        const sampleStockList = `Item Urea 50kg =\n4 Bags\n\nItem DAP 50kg =\n0 Bags\n\nItem Confidor 100ml =\n2 Pcs`;
                        let rendered = templateText
                          .replace(/{{ruleName}}/g, newRule.name || 'Evening Stock Report')
                          .replace(/{{date}}/g, new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))
                          .replace(/{{dateFrom}}/g, '01-Apr-2025')
                          .replace(/{{dateTo}}/g, new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }))
                          .replace(/{{totalItems}}/g, '28')
                          .replace(/{{healthyCount}}/g, '23')
                          .replace(/{{lowStockCount}}/g, '4')
                          .replace(/{{outOfStockCount}}/g, '1')
                          .replace(/{{stockThreshold}}/g, String(threshold))
                          .replace(/{{itemsSummaryTable}}/g, sampleTable)
                          .replace(/{{itemsStockList}}/g, sampleStockList)
                          .replace(/{{itemsList}}/g, 'Urea 50kg, DAP 50kg, Potash 50kg...');

                        if (newRule.includeHealthSummary === false) {
                          rendered = rendered.replace(/📊[^\n]*\n(?:[•*-][^\n]*\n*)+/gi, '');
                          rendered = rendered.replace(/📊\s*\*?.*(?:Summary|सारांश|स्टेटस|Health).*?\*?\n*/gi, '');
                          rendered = rendered.replace(/\n{3,}/g, '\n\n').trim();
                        }

                        // Simple bold parsing for *bold*
                        return rendered.split('\n').map((line, lIdx) => {
                          const segments = line.split(/(\*[^*]+\*)/g);
                          return (
                            <div key={lIdx} style={{ minHeight: '1.2em' }}>
                              {segments.map((seg, sIdx) => {
                                if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
                                  return <strong key={sIdx} style={{ fontWeight: 700 }}>{seg.slice(1, -1)}</strong>;
                                }
                                return seg;
                              })}
                            </div>
                          );
                        });
                      })()}
                    </div>

                    {/* Timestamp & WhatsApp Double Checkmarks */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.25rem', marginTop: '0.4rem', fontSize: '0.65rem', color: '#667781' }}>
                      <span>{newRule.scheduleTime || '20:30'}</span>
                      <CheckCheck size={13} color="#53bdeb" />
                    </div>
                  </div>

                  <div style={{ marginTop: 'auto', paddingTop: '0.75rem', textAlign: 'center', fontSize: '0.7rem', color: '#64748b' }}>
                    🔒 Live simulated WhatsApp chat representation.
                  </div>
                </div>
              </div>

            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--glass-border)' }}>
              <button 
                type="button"
                onClick={() => { setShowRuleModal(false); setEditRuleId(null); }} 
                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.55rem 1.15rem', borderRadius: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button 
                type="button"
                onClick={createStockRule} 
                style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: '#fff', border: 'none', padding: '0.55rem 1.4rem', borderRadius: '0.5rem', fontSize: '0.84rem', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)' }}
              >
                {editRuleId ? 'Save Rule Changes' : 'Create & Activate Rule'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Delivery & Execution Logs Modal */}
      {showLogsModal && logsRule && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, backdropFilter: 'blur(6px)', padding: '1rem' }}>
          <div style={{ width: '95%', maxWidth: '750px', maxHeight: '85vh', overflowY: 'auto', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.85rem', boxShadow: '0 16px 50px rgba(0,0,0,0.6)', padding: '1.5rem' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <History size={20} color="var(--accent-primary)" />
                  Dispatch & Delivery History: {logsRule.name}
                </h3>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  Past automated and manual executions, items evaluated, and delivery status
                </p>
              </div>
              <button 
                onClick={() => { setShowLogsModal(false); setLogsRule(null); }}
                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-secondary)', cursor: 'pointer', borderRadius: '0.4rem', padding: '0.35rem' }}
              >
                <X size={18} />
              </button>
            </div>

            {loadingLogs ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <RefreshCw size={24} className="spinning" style={{ margin: '0 auto 0.5rem auto' }} />
                <div>Loading delivery history...</div>
              </div>
            ) : ruleLogs.length === 0 ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                <Clock size={36} color="var(--text-tertiary)" style={{ margin: '0 auto 0.5rem auto' }} />
                <div style={{ fontWeight: 600 }}>No dispatch logs recorded yet</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>
                  Logs will appear here when the scheduled background job or manual Trigger executes.
                </div>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="page-table" style={{ width: '100%', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ background: 'rgba(0,0,0,0.04)' }}>
                      <th>Date & Time</th>
                      <th>Recipient Number</th>
                      <th>Items Evaluated</th>
                      <th>Summary</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ruleLogs.map(l => (
                      <tr key={l.id} className="table-row-hover">
                        <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {new Date(l.sentAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{l.recipientPhone}</td>
                        <td style={{ textAlign: 'center', fontWeight: 700, color: 'var(--accent-primary)' }}>{l.itemCount}</td>
                        <td style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={l.itemsSummary}>
                          {l.itemsSummary || '—'}
                        </td>
                        <td>
                          {l.status === 'SENT' ? (
                            <span style={{ fontSize: '0.72rem', padding: '0.15rem 0.5rem', borderRadius: '0.3rem', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontWeight: 700 }}>
                              ✓ SENT
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.72rem', padding: '0.15rem 0.5rem', borderRadius: '0.3rem', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', fontWeight: 700 }} title={l.errorMessage}>
                              ✗ FAILED
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem', paddingTop: '0.75rem', borderTop: '1px solid var(--glass-border)' }}>
              <button 
                onClick={() => { setShowLogsModal(false); setLogsRule(null); }}
                style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', padding: '0.5rem 1.25rem', borderRadius: '0.45rem', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}
              >
                Close Logs
              </button>
            </div>

          </div>
        </div>
      )}

      {/* In-App PDF Viewer Modal */}
      {pdfViewerUrl && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, backdropFilter: 'blur(8px)', padding: '1rem' }}>
          <div style={{ width: '95%', maxWidth: '900px', height: '88vh', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.85rem', boxShadow: '0 16px 50px rgba(0,0,0,0.6)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            
            {/* Modal Header */}
            <div style={{ padding: '0.9rem 1.25rem', background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.95rem' }}>
                <ScrollText size={18} color="var(--accent-primary)" />
                {pdfViewerTitle || 'PDF Report Preview'}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <a 
                  href={pdfViewerUrl} 
                  target="_blank" 
                  rel="noreferrer"
                  style={{ fontSize: '0.78rem', padding: '0.3rem 0.7rem', borderRadius: '0.4rem', background: 'rgba(59, 130, 246, 0.12)', color: 'var(--accent-primary)', border: '1px solid rgba(59, 130, 246, 0.25)', textDecoration: 'none', fontWeight: 600 }}
                >
                  Open in New Tab ↗
                </a>
                <button 
                  onClick={() => setPdfViewerUrl(null)} 
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', padding: '0.2rem' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body / PDF Viewer Object & Embed */}
            <div style={{ flex: 1, background: '#1e293b', position: 'relative', overflow: 'hidden' }}>
              <object 
                data={pdfViewerUrl} 
                type="application/pdf"
                style={{ width: '100%', height: '100%', border: 'none' }}
              >
                <embed src={pdfViewerUrl} type="application/pdf" style={{ width: '100%', height: '100%' }} />
                <div style={{ padding: '3rem', textAlign: 'center', color: '#fff' }}>
                  <p style={{ marginBottom: '1rem', fontSize: '0.9rem' }}>Your browser does not support embedded PDF rendering directly inside an iframe.</p>
                  <a 
                    href={pdfViewerUrl} 
                    target="_blank" 
                    rel="noreferrer"
                    style={{ background: 'var(--accent-primary)', color: '#fff', padding: '0.6rem 1.2rem', borderRadius: '0.5rem', textDecoration: 'none', fontWeight: 600, fontSize: '0.85rem' }}
                  >
                    Click to Open & Download PDF ↗
                  </a>
                </div>
              </object>
            </div>

          </div>
        </div>
      )}

      {/* Node Editor Modal */}
      {showNodeModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1050, backdropFilter: 'blur(6px)' }}>
          <div style={{ width: '95%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.85rem', boxShadow: '0 12px 40px rgba(0,0,0,0.5)', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Bot size={20} color="var(--accent-primary)" />
                {editingNode ? 'Edit Automation Node' : 'Add New Automation Node'}
              </h3>
              <button onClick={() => setShowNodeModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              
              {/* Row 1: Title & Trigger Key */}
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.3rem' }}>Option Title / Name *</label>
                  <input 
                    type="text" 
                    value={nodeForm.title} 
                    onChange={e => setNodeForm({ ...nodeForm, title: e.target.value })}
                    placeholder="e.g. Account Ledger & Outstanding"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.3rem' }}>Trigger Key *</label>
                  <input 
                    type="text" 
                    value={nodeForm.triggerKey} 
                    onChange={e => setNodeForm({ ...nodeForm, triggerKey: e.target.value })}
                    placeholder="e.g. 1 or 21"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', fontWeight: 700 }}
                  />
                </div>
              </div>

              {/* Row 2: Parent Key & Action Type */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.3rem' }}>Parent Level</label>
                  <select 
                    value={nodeForm.parentKey} 
                    onChange={e => setNodeForm({ ...nodeForm, parentKey: e.target.value })}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }}
                  >
                    <option value="">None (Root Main Menu Option)</option>
                    {chatbotNodes.filter(n => n.id !== editingNode?.id).map(n => (
                      <option key={n.id} value={n.triggerKey}>
                        [{n.triggerKey}] {n.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.3rem' }}>Action Type</label>
                  <select 
                    value={nodeForm.actionType} 
                    onChange={e => setNodeForm({ ...nodeForm, actionType: e.target.value })}
                    style={{ width: '100%', padding: '0.55rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }}
                  >
                    <option value="TEXT_REPLY">Custom Text Message</option>
                    <option value="LEDGER_SUMMARY">Account Ledger & Outstanding Balance</option>
                    <option value="SUB_MENU">Sub-Menu Container (Nested Menu)</option>
                    <option value="CATALOGUE_ITEMS">Catalogue Items List (Category Search)</option>
                    <option value="STOCK_SEARCH">Live Stock Search Prompt</option>
                    <option value="LOYALTY_SUMMARY">Loyalty Points & Tier Summary</option>
                    <option value="SUPPORT_REQUEST">Talk to Store Representative</option>
                  </select>
                </div>
              </div>

              {/* Category Search Keywords (if CATALOGUE_ITEMS) */}
              {nodeForm.actionType === 'CATALOGUE_ITEMS' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.3rem' }}>Category Search Keywords (comma separated)</label>
                  <input 
                    type="text" 
                    value={nodeForm.categoryTerms} 
                    onChange={e => setNodeForm({ ...nodeForm, categoryTerms: e.target.value })}
                    placeholder="fertiliser,fertilizer,urea,dap,potash"
                    style={{ width: '100%', padding: '0.55rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }}
                  />
                </div>
              )}

              {/* Reply Message Template & Interactive Placeholder Tags */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>WhatsApp Response Template</label>
                  <span style={{ fontSize: '0.7rem', color: 'var(--accent-primary)', fontWeight: 600 }}>Click tag to insert:</span>
                </div>

                {/* Variable helper chips */}
                <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
                  {[
                    { tag: '{{name}}', label: 'Customer Name' },
                    { tag: '{{balanceText}}', label: 'Balance' },
                    { tag: '{{recentTransactions}}', label: 'Recent Transactions' },
                    { tag: '{{points}}', label: 'Loyalty Points' },
                    { tag: '{{tier}}', label: 'Loyalty Tier' },
                    { tag: '{{shopName}}', label: 'Shop Name' },
                    { tag: '{{shopPhone}}', label: 'Shop Phone' },
                    { tag: '{{itemList}}', label: 'Item List' },
                  ].map(item => (
                    <button 
                      key={item.tag} 
                      type="button"
                      onClick={() => setNodeForm({ ...nodeForm, replyText: (nodeForm.replyText || '') + ' ' + item.tag })}
                      style={{ fontSize: '0.71rem', background: 'rgba(59, 130, 246, 0.12)', color: 'var(--accent-primary)', border: '1px solid rgba(59, 130, 246, 0.25)', padding: '0.1rem 0.45rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 600 }}
                    >
                      + {item.tag}
                    </button>
                  ))}
                </div>

                <textarea 
                  value={nodeForm.replyText} 
                  onChange={e => setNodeForm({ ...nodeForm, replyText: e.target.value })}
                  rows={5}
                  placeholder="Enter response message template..."
                  style={{ width: '100%', padding: '0.65rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none', resize: 'vertical' }}
                />
              </div>

              {/* Row 3: Sort Order & Active Switch */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--glass-bg-subtle)', padding: '0.75rem 1rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Sort Order:</label>
                  <input 
                    type="number" 
                    value={nodeForm.sortOrder} 
                    onChange={e => setNodeForm({ ...nodeForm, sortOrder: parseInt(e.target.value) || 0 })}
                    style={{ width: 60, padding: '0.35rem 0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.4rem', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none' }}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={nodeForm.isActive} 
                    onChange={e => setNodeForm({ ...nodeForm, isActive: e.target.checked })}
                    style={{ width: 16, height: 16 }}
                  />
                  Node Active
                </label>
              </div>

            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--glass-border)' }}>
              <button onClick={() => setShowNodeModal(false)} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.55rem 1.1rem', borderRadius: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}>
                Cancel
              </button>
              <button onClick={handleSaveNode} style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', padding: '0.55rem 1.35rem', borderRadius: '0.5rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                Save Node
              </button>
            </div>
          </div>
        </div>
      )}

      {/* End of CrmDashboard */}

    </div>
  );
};

export default CrmDashboard;



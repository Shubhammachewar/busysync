import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { 
  Search, MessageSquare, Edit3, X, CheckCircle, UploadCloud, 
  Info, Layers, Zap, Image, Send, 
  Building2, Filter, RotateCcw, Download, SlidersHorizontal, Tag,
  FileSpreadsheet, CheckCircle2, AlertCircle, Sparkles, RefreshCw,
  Phone, Globe, Check, Eye, Trash2, Plus, Clock, ArrowRight, ShieldCheck,
  ChevronDown, ChevronUp, Copy, BookOpen, AlertTriangle
} from 'lucide-react';
import WhatsAppHealthBadge from '../components/WhatsAppHealthBadge';
import { useLanguage } from '../contexts/LanguageContext';
import UiTipBanner from '../components/UiTipBanner';

// 🌾 Pre-built Agronomy Advisory Presets (Bilingual Marathi & English)
// 🌾 Pre-built Agronomy Advisory Presets (Trilingual Marathi, Hindi & English)
const AGRI_PRESETS = [
  {
    id: 'insecticide',
    nameMr: '🐛 कीटकनाशक (Insecticide)',
    nameHi: '🐛 कीटनाशक (Insecticide)',
    nameEn: '🐛 Insecticide Guide',
    textMr: 'नमस्कार {{customerName}} जी, आपल्या खरेदीबद्दल धन्यवाद! 🙏\n\n🐛 *{{itemName}} (कीटकनाशक) फवारणी मार्गदर्शन:*\n• *प्रमाण:* २ ते २.५ मिली प्रति लिटर पाणी (३०-३५ मिली प्रति १५ लिटर पंप).\n• औषध चांगले विरघळण्यासाठी *स्टिकर (Spreader)* अवश्य वापरा.\n• फवारणी करताना तोंडाला मास्क व हातमोजे वापरा.\n\nबिल क्र: {{billNo}} | तारीख: {{date}}\nअधिक माहितीसाठी संपर्क: {{storePhone}}\n{{storeName}} 🌾',
    textHi: 'नमस्कार {{customerName}} जी! 🙏\n\n🐛 *{{itemName}} (कीटनाशक) छिड़काव मार्गदर्शन:*\n• *मात्रा:* 2 से 2.5 मिली प्रति लीटर पानी (30-35 मिली प्रति 15L पंप).\n• बेहतर परिणाम हेतु *सिलिकॉन स्टीकर (Spreader)* का उपयोग अवश्य करें.\n• छिड़काव के समय मास्क व दस्ताने पहनें.\n\nबिल संख्या: {{billNo}} | दिनांक: {{date}}\nहेल्पलाइन: {{storePhone}}\n{{storeName}} 🌾',
    textEn: 'Hello {{customerName}}, thank you for your purchase! 🙏\n\n🐛 *{{itemName}} (Insecticide) Application Guide:*\n• *Dosage:* 2 to 2.5 ml per litre of water (30-35 ml per 15L spray pump).\n• Always mix a *Silicon Spreader/Sticker* for maximum rain-fastness.\n• Wear protective mask and gloves while spraying.\n\nBill No: {{billNo}} | Date: {{date}}\nFor assistance, call: {{storePhone}}\n{{storeName}} 🌾'
  },
  {
    id: 'weedicide',
    nameMr: '🌾 तणनाशक (Weedicide)',
    nameHi: '🌾 खरपतवारनाशक (Weedicide)',
    nameEn: '🌾 Weedicide Guide',
    textMr: 'नमस्कार {{customerName}} जी! 🙏\n\n🌾 *{{itemName}} (तणनाशक) वापरताना महत्त्वाची काळजी:*\n• जमिनीत पुरेसा ओलावा (वाफसा) असतानाच फवारणी करावी.\n• फवारणीसाठी *फ्लॅट फॅन (कट) नोझल* वापरा.\n• गढूळ पाण्याचा वापर टाळा, स्वच्छ पाणी वापरा.\n• वाऱ्याचा वेग जास्त असताना फवारणी करू नका.\n\nबिल क्र: {{billNo}} | खरेदी: {{qty}} नग\nआपला डिजिटल पासबुक: {{passbookUrl}}\n{{storeName}} 📞 {{storePhone}}',
    textHi: 'नमस्कार {{customerName}} जी! 🙏\n\n🌾 *{{itemName}} (खरपतवारनाशक) उपयोग सावधानियां:*\n• खेत में पर्याप्त नमी (ओट) होने पर ही छिड़काव करें.\n• छिड़काव के लिए *फ्लैट-फैन (कट) नोजल* का उपयोग करें.\n• साफ पानी का इस्तेमाल करें, मटमैले पानी से बचें.\n• तेज हवा के समय छिड़काव न करें.\n\nबिल क्र: {{billNo}} | मात्रा: {{qty}} नग\nडिजिटल पासबुक: {{passbookUrl}}\n{{storeName}} 📞 {{storePhone}}',
    textEn: 'Hello {{customerName}}! 🙏\n\n🌾 *{{itemName}} (Herbicide/Weedicide) Precautionary Advisory:*\n• Apply strictly when adequate soil moisture is present.\n• Use a *Flat-Fan / FloodJet Nozzle* for uniform ground coverage.\n• Use clear, clean water; avoid muddy water.\n• Avoid spraying during high winds to prevent drift.\n\nBill No: {{billNo}} | Qty: {{qty}}\nView your Passbook: {{passbookUrl}}\n{{storeName}} 📞 {{storePhone}}'
  },
  {
    id: 'fungicide',
    nameMr: '🍄 बुरशीनाशक (Fungicide)',
    nameHi: '🍄 फफूंदनाशक (Fungicide)',
    nameEn: '🍄 Fungicide Guide',
    textMr: 'नमस्कार {{customerName}} जी! 🙏\n\n🍄 *{{itemName}} (बुरशीनाशक) फवारणी सल्ला:*\n• *प्रमाण:* २ ग्रॅम/मिली प्रति लिटर पाणी (३० ग्रॅम/मिली प्रति पंप).\n• पानांच्या खालच्या व वरच्या दोन्ही बाजूंवर व्यवस्थित फवारा बसेल याची काळजी घ्या.\n• प्रादुर्भाव दिसताच त्वरित पहिली फवारणी करा.\n\nबिल क्र: {{billNo}} | {{storeName}}\nसंपर्क: {{storePhone}} 🌱',
    textHi: 'नमस्कार {{customerName}} जी! 🙏\n\n🍄 *{{itemName}} (फफूंदनाशक) उपयोग सलाह:*\n• *मात्रा:* 2 ग्राम/मिली प्रति लीटर पानी (30 ग्राम/मिली प्रति पंप).\n• पत्तियों के ऊपरी और निचले दोनों हिस्सों पर अच्छी तरह छिड़काव करें.\n• रोग के लक्षण दिखते ही तुरंत पहला छिड़काव करें.\n\nबिल क्र: {{billNo}} | {{storeName}}\nहेल्पलाइन: {{storePhone}} 🌱',
    textEn: 'Hello {{customerName}}! 🙏\n\n🍄 *{{itemName}} (Fungicide) Protective Advisory:*\n• *Dosage:* 2 gm/ml per litre of water (30 gm/ml per spray pump).\n• Ensure thorough coverage on both upper and lower leaf surfaces.\n• Apply at first sign of disease onset for best curative control.\n\nBill No: {{billNo}} | {{storeName}}\nHelpline: {{storePhone}} 🌱'
  },
  {
    id: 'growth_promoter',
    nameMr: '🌿 टॉनिक व पोषक (Plant Tonic)',
    nameHi: '🌿 टॉनिक व पोषक तत्व (Plant Tonic)',
    nameEn: '🌿 Nutrient & Tonic',
    textMr: 'प्रिय {{customerName}} जी, सस्नेह नमस्कार! 🌱\n\n🌿 *{{itemName}} (संजीवक व टॉनिक) वापर मार्गदर्शक:*\n• पिकाच्या वाढीच्या अवस्थेत अथवा फुले लागण्यापूर्वी फवारणी करावी.\n• *प्रमाण:* १ ते १.५ मिली प्रति लिटर पाणी.\n• कीटकनाशक अथवा बुरशीनाशकासोबत एकत्रित फवारता येते.\n• उत्तम फुटवे व निरोगी वाढीसाठी फायदेशीर!\n\nबिल क्र: {{billNo}} | {{storeName}} 📞 {{storePhone}}',
    textHi: 'प्रिय {{customerName}} जी, सादर नमस्कार! 🌱\n\n🌿 *{{itemName}} (संजीवक एवं टॉनिक) उपयोग निर्देश:*\n• फसल की बढ़वार अवस्था या फूल आने से पूर्व छिड़काव करें.\n• *मात्रा:* 1 से 1.5 मिली प्रति लीटर पानी.\n• उत्तम कल्ले (फुटाव) व चमकदार उपज के लिए अत्यंत लाभकारी!\n\nबिल क्र: {{billNo}} | {{storeName}} 📞 {{storePhone}}',
    textEn: 'Dear {{customerName}}, warm greetings! 🌱\n\n🌿 *{{itemName}} (Growth Booster & Micronutrient) Advisory:*\n• Recommended at vegetative growth stage and before flowering.\n• *Dosage:* 1 to 1.5 ml per litre of water.\n• Compatible with standard insecticides and fungicides.\n• Promotes profuse tillering and robust flowering!\n\nBill No: {{billNo}} | {{storeName}} 📞 {{storePhone}}'
  },
  {
    id: 'seed_treatment',
    nameMr: '🌱 बीजप्रक्रिया (Seed Treatment)',
    nameHi: '🌱 बीज उपचार (Seed Treatment)',
    nameEn: '🌱 Seed Treatment',
    textMr: 'नमस्कार {{customerName}} जी! 🌾\n\n🌱 *{{itemName}} (बीजप्रक्रिया) पद्धत:*\n• पेरणीपूर्वी १ किलो बियाणास ३ ते ५ मिली औषध चोळावे.\n• सावलीत १५-२० मिनिटे सुकवून मगच पेरणी करावी.\n• उगवण क्षमता वाढते व सुरुवातीच्या किडी/रोगांपासून १००% संरक्षण मिळते.\n\nपेरणीच्या हार्दिक शुभेच्छा! 🚜\n{{storeName}} | संपर्क: {{storePhone}}',
    textHi: 'नमस्कार {{customerName}} जी! 🌾\n\n🌱 *{{itemName}} (बीज उपचार) विधि:*\n• बुवाई से पूर्व 1 किलो बीज में 3 से 5 मिली दवा मिलाकर अच्छी तरह उपचारित करें.\n• छाया में 15-20 मिनट सुखाकर ही बुवाई करें.\n• अंकुरण क्षमता बढ़ती है और शुरुआती कीट-रोगों से सुरक्षा मिलती है.\n\nशुभ बुवाई! 🚜\n{{storeName}} | संपर्क: {{storePhone}}',
    textEn: 'Hello {{customerName}}! 🌾\n\n🌱 *{{itemName}} (Seed Treatment) Method:*\n• Mix 3 to 5 ml per 1 kg of seed thoroughly before sowing.\n• Dry in shade for 15-20 minutes before planting.\n• Maximizes germination rate and guards seedlings against soil-borne pests.\n\nHappy Sowing Season! 🚜\n{{storeName}} | Helpline: {{storePhone}}'
  },
  {
    id: 'water_soluble_fert',
    nameMr: '💧 विद्राव्य खत व ठिबक (WSF Fertilizer)',
    nameHi: '💧 घुलनशील खाद व ड्रिप (WSF Fertilizer)',
    nameEn: '💧 Water Soluble Fertilizer',
    textMr: 'नमस्कार {{customerName}} जी! 🌱\n\n💧 *{{itemName}} (विद्राव्य खत) वापर पद्धती:*\n• ठिबक सिंचनातून (Drip) अथवा फवारणीद्वारे वापरता येते.\n• *फवारणी प्रमाण:* ५ ते ६ ग्रॅम प्रति लिटर पाणी (७५-९० ग्रॅम प्रति पंप).\n• सकाळी अथवा संध्याकाळी थंड हवेत द्यावे.\n\nबिल क्र: {{billNo}} | {{storeName}} 📞 {{storePhone}}',
    textHi: 'नमस्कार {{customerName}} जी! 🌱\n\n💧 *{{itemName}} (घुलनशील उर्वरक) उपयोग विधि:*\n• ड्रिप सिंचाई द्वारा या फोलियर स्प्रे के माध्यम से उपयोग करें.\n• *छिड़काव मात्रा:* 5 से 6 ग्राम प्रति लीटर पानी.\n• सुबह या शाम के ठंडे समय में ही दें.\n\nबिल क्र: {{billNo}} | {{storeName}} 📞 {{storePhone}}',
    textEn: 'Hello {{customerName}}! 🌱\n\n💧 *{{itemName}} (Water Soluble Fertilizer) Application:*\n• Suitable for fertigation (drip) and foliar spray application.\n• *Dosage:* 5 to 6 gm per litre of water (75-90 gm per 15L pump).\n• Apply during cool morning or evening hours for optimum assimilation.\n\nBill No: {{billNo}} | {{storeName}} 📞 {{storePhone}}'
  },
  {
    id: 'machinery_warranty',
    nameMr: '🚜 औजारे व वॉरंटी (Machinery)',
    nameHi: '🚜 कृषि यंत्र व वारंटी (Machinery)',
    nameEn: '🚜 Tools & Warranty',
    textMr: 'नमस्कार {{customerName}} जी, आपल्या खरेदीबद्दल अभिनंदन! 🚜\n\n🔧 *{{itemName}} वॉरंटी व देखभाल सूचना:*\n• आपले बिल क्र: *{{billNo}}* हेच आपले वॉरंटी कार्ड आहे.\n• मशिन/औजाराचा वापर करण्यापूर्वी सर्व नट-बोल्ट व ऑइल तपासून घ्यावे.\n• वॉरंटी व सर्व्हिससाठी खालील लिंकवरून आपले डिजिटल बिल डाउनलोड करा:\n👉 {{passbookUrl}}\n\nअधिकृत डीलर: {{storeName}} ({{storePhone}})',
    textHi: 'नमस्कार {{customerName}} जी, नई खरीद की बधाई! 🚜\n\n🔧 *{{itemName}} वारंटी एवं रखरखाव सूचना:*\n• आपका बिल क्र: *{{billNo}}* ही आपका आधिकारिक वारंटी कार्ड है.\n• उपयोग से पूर्व नट-बोल्ट और ऑयल लेवल की जांच कर लें.\n• डिजिटल बिल डाउनलोड करें:\n👉 {{passbookUrl}}\n\nअधिकृत डीलर: {{storeName}} ({{storePhone}})',
    textEn: 'Congratulations {{customerName}} on your purchase! 🚜\n\n🔧 *{{itemName}} Warranty & Maintenance Advisory:*\n• Invoice No: *{{billNo}}* serves as your verified warranty receipt.\n• Inspect oil levels and fasteners before initial operation.\n• Access your warranty and digital bill anytime via your Passbook:\n👉 {{passbookUrl}}\n\nAuthorized Dealer: {{storeName}} ({{storePhone}})'
  }
];

const VARIABLE_TAGS = [
  { tag: '{{customerName}}', label: 'Customer Name', desc: 'Party Name' },
  { tag: '{{itemName}}', label: 'Item Name', desc: 'Product Name' },
  { tag: '{{qty}}', label: 'Quantity (Qty)', desc: 'Purchase Qty' },
  { tag: '{{rate}}', label: 'Rate (₹)', desc: 'Unit Price' },
  { tag: '{{amount}}', label: 'Amount (₹)', desc: 'Total Item Price' },
  { tag: '{{billNo}}', label: 'Bill No', desc: 'Invoice Number' },
  { tag: '{{date}}', label: 'Date', desc: 'Invoice Date' },
  { tag: '{{storeName}}', label: 'Store Name', desc: 'Shop Name from Store Profile' },
  { tag: '{{storePhone}}', label: 'Store Phone', desc: 'Contact Phone from Store Profile' },
  { tag: '{{waLink}}', label: '1-Tap WhatsApp Link', desc: 'https://wa.me/91...' },
  { tag: '{{callLink}}', label: '1-Tap Dial Link', desc: 'tel:+91...' },
  { tag: '{{storeAddress}}', label: 'Store Address', desc: 'Store Address from Store Profile' },
  { tag: '{{storeGstin}}', label: 'GSTIN', desc: 'Store GSTIN' },
  { tag: '{{passbookUrl}}', label: 'Passbook Link', desc: 'Secure Customer Passbook' }
];

const SmartMessaging = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Store Profile contact phone and branding (directly linked to Settings > Shop Profile)
  const [storeProfile, setStoreProfile] = useState({
    shopName: 'SHUBHAM KRISHI KENDRA',
    shopPhone: '7020954451',
    shopAddress: '1721, Behind Sahakari Bhat Girni, Soundad, Tah-Sadak Arjuni, Dist-Gondia',
    shopGstin: '27BETPM1437B1ZI',
    shopEmail: 'shubhamkksoundad@gmail.com'
  });
  
  // Navigation Tabs: 'ITEMS' | 'GROUP_RULES' | 'HISTORY'
  const [activeTab, setActiveTab] = useState('ITEMS');

  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMfg, setSelectedMfg] = useState('ALL');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  // Edit State (for item)
  const [editingItem, setEditingItem] = useState(null);
  const [messageText, setMessageText] = useState('');
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const { language: globalLang, setLanguage: setGlobalLang } = useLanguage();
  const [presetLang, setPresetLang] = useState(() => (globalLang ? globalLang.toUpperCase() : 'MR'));

  useEffect(() => {
    if (globalLang) {
      setPresetLang(globalLang.toUpperCase());
    }
  }, [globalLang]);

  const handlePresetLangChange = (l) => {
    setPresetLang(l);
    setGlobalLang(l.toLowerCase());
  };

  // Master Brand & Group Rules State
  const [groupRules, setGroupRules] = useState([]);
  const [loadingRules, setLoadingRules] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleType, setRuleType] = useState('GROUP'); // 'GROUP' | 'MANUFACTURER'
  const [ruleTarget, setRuleTarget] = useState('');
  const [ruleText, setRuleText] = useState('');
  const [ruleMediaUrl, setRuleMediaUrl] = useState('');
  const [ruleEnabled, setRuleEnabled] = useState(true);
  const [savingRule, setSavingRule] = useState(false);

  // Broadcast Delivery History State
  const [historyList, setHistoryList] = useState([]);
  const [historyStats, setHistoryStats] = useState({ total: 0, sent: 0, pending: 0, failed: 0 });
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [retryingId, setRetryingId] = useState(null);

  // Testing states
  const [testingItem, setTestingItem] = useState(null);
  const [testPhone, setTestPhone] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testStatus, setTestStatus] = useState(null);
  
  // Info modal state
  const [showInfo, setShowInfo] = useState(false);

  // Excel Import state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef(null);
  const textAreaRef = useRef(null);
  const ruleTextAreaRef = useRef(null);

  // Smart Broadcast Master Enable / Disable State
  const [isBroadcastEnabled, setIsBroadcastEnabled] = useState(true);
  const [isTogglingBroadcast, setIsTogglingBroadcast] = useState(false);

  useEffect(() => {
    fetchItems();
    fetchGroupRules();
    fetchStoreProfile();
    fetchBroadcastStatus();
  }, []);

  const fetchBroadcastStatus = async () => {
    try {
      const res = await fetch('/api/dashboards/smart-messaging/status');
      const data = await res.json();
      if (data && data.success) {
        setIsBroadcastEnabled(data.enabled !== false);
      }
    } catch (e) {
      console.warn('Notice fetching broadcast status:', e);
    }
  };

  const handleToggleBroadcast = async () => {
    const nextState = !isBroadcastEnabled;
    setIsTogglingBroadcast(true);
    try {
      const res = await fetch('/api/dashboards/smart-messaging/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextState })
      });
      const data = await res.json();
      if (data && data.success) {
        setIsBroadcastEnabled(data.enabled);
        if (data.enabled) {
          toast.success('Smart Broadcast Activated! Automatic messages will send on new sales.');
        } else {
          toast('Smart Broadcast Disabled. Automatic messaging paused.', { icon: '⏸️' });
        }
      } else {
        toast.error(data?.error || 'Failed to update broadcast status');
      }
    } catch (err) {
      toast.error('Network error updating broadcast status');
    } finally {
      setIsTogglingBroadcast(false);
    }
  };

  const fetchStoreProfile = async () => {
    try {
      const host = window.location.hostname || 'localhost';
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      const headers = { 
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      let res;
      try {
        res = await fetch('/api/dashboards/settings/shop-profile', { headers });
      } catch (_) {
        res = await fetch(`http://${host}:3001/api/dashboards/settings/shop-profile`, { headers });
      }

      if (res && res.ok) {
        const data = await res.json();
        if (data && (data.shopPhone || data.shopName)) {
          setStoreProfile({
            shopName: data.shopName || 'SHUBHAM KRISHI KENDRA',
            shopPhone: data.shopPhone || '7020954451',
            shopAddress: data.shopAddress || '',
            shopGstin: data.shopGstin || '',
            shopEmail: data.shopEmail || ''
          });
        }
      }
    } catch (err) {
      console.warn('Failed to load store profile:', err);
    }
  };

  const fetchItems = async () => {
    try {
      const res = await fetch(`/api/dashboards/items`);
      const data = await res.json();
      setItems(data || []);
    } catch (e) {
      console.error('Error fetching items:', e);
    } finally {
      setLoading(false);
    }
  };

  const fetchGroupRules = async () => {
    setLoadingRules(true);
    try {
      const res = await fetch('/api/dashboards/smart-messaging/group-rules');
      const data = await res.json();
      if (data && data.success) {
        setGroupRules(data.rules || []);
      }
    } catch (e) {
      console.warn('Notice loading group rules:', e);
    } finally {
      setLoadingRules(false);
    }
  };

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch('/api/dashboards/smart-messaging/history');
      const data = await res.json();
      if (data && data.success) {
        setHistoryList(data.history || []);
        if (data.stats) setHistoryStats(data.stats);
      }
    } catch (e) {
      console.warn('Notice loading history:', e);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    if (tab === 'GROUP_RULES') fetchGroupRules();
    if (tab === 'HISTORY') fetchHistory();
  };

  // Extract unique sorted Manufacturers and Groups
  const manufacturers = useMemo(() => {
    const set = new Set();
    items.forEach(i => {
      if (i.mfgData && i.mfgData.trim()) {
        set.add(i.mfgData.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const groups = useMemo(() => {
    const set = new Set();
    items.forEach(i => {
      const g = (i.parentGrp || i.group || '').trim();
      if (g) set.add(g);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  // Filtering Logic
  const filteredItems = useMemo(() => {
    return items.filter(i => {
      const itemMfg = (i.mfgData || '').trim();
      const itemGrp = (i.parentGrp || i.group || '').trim();
      const name = (i.name || '').toLowerCase();
      const code = (i.itemCode || i.id || '').toString().toLowerCase();
      const search = searchTerm.toLowerCase().trim();

      // 1. Text Search across Name, Code, Group, Manufacturer
      const matchesSearch = !search || 
        name.includes(search) || 
        code.includes(search) || 
        itemGrp.toLowerCase().includes(search) || 
        itemMfg.toLowerCase().includes(search);

      // 2. Manufacturer filter
      let matchesMfg = true;
      if (selectedMfg === 'UNASSIGNED') {
        matchesMfg = !itemMfg;
      } else if (selectedMfg !== 'ALL') {
        matchesMfg = itemMfg === selectedMfg;
      }

      // 3. Group filter
      let matchesGroup = true;
      if (selectedGroup === 'UNASSIGNED') {
        matchesGroup = !itemGrp;
      } else if (selectedGroup !== 'ALL') {
        matchesGroup = itemGrp === selectedGroup;
      }

      // 4. Status filter
      let matchesStatus = true;
      if (selectedStatus === 'CONFIGURED') {
        matchesStatus = !!i.smartMessage;
      } else if (selectedStatus === 'NOT_CONFIGURED') {
        matchesStatus = !i.smartMessage;
      } else if (selectedStatus === 'HAS_MEDIA') {
        matchesStatus = !!i.mediaUrl;
      }

      return matchesSearch && matchesMfg && matchesGroup && matchesStatus;
    });
  }, [items, searchTerm, selectedMfg, selectedGroup, selectedStatus]);

  const hasActiveFilters = searchTerm !== '' || selectedMfg !== 'ALL' || selectedGroup !== 'ALL' || selectedStatus !== 'ALL';

  const resetFilters = () => {
    setSearchTerm('');
    setSelectedMfg('ALL');
    setSelectedGroup('ALL');
    setSelectedStatus('ALL');
  };

  const handleEdit = (item) => {
    setEditingItem(item);
    setMessageText(item.smartMessage || '');
    setMediaUrl(item.mediaUrl || '');
    setMediaFile(null);
  };

  // Insert Dynamic Tag at cursor in textarea
  const insertTag = (tag) => {
    setMessageText(prev => {
      if (!textAreaRef.current) return prev + ' ' + tag;
      const start = textAreaRef.current.selectionStart || prev.length;
      const end = textAreaRef.current.selectionEnd || prev.length;
      return prev.substring(0, start) + tag + prev.substring(end);
    });
  };

  // Apply Pre-built Agronomy Advisory Preset (Trilingual: Marathi MR, Hindi HI, English EN)
  const handleApplyPreset = (preset) => {
    const text = presetLang === 'MR' ? preset.textMr : presetLang === 'HI' ? preset.textHi : preset.textEn;
    const name = presetLang === 'MR' ? preset.nameMr : presetLang === 'HI' ? preset.nameHi : preset.nameEn;
    setMessageText(text);
    toast.success(`Applied ${name}`);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      let finalMediaUrl = mediaUrl;
      
      if (mediaFile) {
        const formData = new FormData();
        formData.append('media', mediaFile);
        
        const uploadRes = await fetch(`/api/dashboards/upload`, {
          method: 'POST',
          body: formData
        });
        
        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          finalMediaUrl = uploadData.filePath;
        }
      }

      const res = await fetch(`/api/dashboards/items/${editingItem.id}/smart-message`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ smartMessage: messageText, mediaUrl: finalMediaUrl })
      });
      if (res.ok) {
        setItems(items.map(i => i.id === editingItem.id ? { ...i, smartMessage: messageText, mediaUrl: finalMediaUrl } : i));
        setEditingItem(null);
        toast.success('Smart Message updated successfully!');
      }
    } catch (e) {
      console.error('Error saving smart message:', e);
      toast.error('Failed to save message');
    } finally {
      setSaving(false);
    }
  };

  // Master Group & Manufacturer Rules Handlers
  const handleOpenRuleModal = (rule = null) => {
    if (rule) {
      setEditingRule(rule);
      setRuleType(rule.type || 'GROUP');
      setRuleTarget(rule.targetName || '');
      setRuleText(rule.smartMessage || '');
      setRuleMediaUrl(rule.mediaUrl || '');
      setRuleEnabled(rule.isEnabled !== false);
    } else {
      setEditingRule(null);
      setRuleType('GROUP');
      setRuleTarget(groups[0] || 'Insecticide');
      setRuleText(AGRI_PRESETS[0].textMr);
      setRuleMediaUrl('');
      setRuleEnabled(true);
    }
    setRuleModalOpen(true);
  };

  const insertRuleTag = (tag) => {
    setRuleText(prev => {
      if (!ruleTextAreaRef.current) return prev + ' ' + tag;
      const start = ruleTextAreaRef.current.selectionStart || prev.length;
      const end = ruleTextAreaRef.current.selectionEnd || prev.length;
      return prev.substring(0, start) + tag + prev.substring(end);
    });
  };

  const handleApplyPresetToRule = (preset) => {
    const text = presetLang === 'MR' ? preset.textMr : presetLang === 'HI' ? preset.textHi : preset.textEn;
    const name = presetLang === 'MR' ? preset.nameMr : presetLang === 'HI' ? preset.nameHi : preset.nameEn;
    setRuleText(text);
    toast.success(`Applied ${name}`);
  };

  const handleSaveRule = async () => {
    if (!ruleTarget.trim()) {
      toast.error('Please enter or select a Target Group/Brand');
      return;
    }
    if (!ruleText.trim()) {
      toast.error('Please enter message advisory content');
      return;
    }

    setSavingRule(true);
    try {
      const res = await fetch('/api/dashboards/smart-messaging/group-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingRule?.id,
          type: ruleType,
          targetName: ruleTarget.trim(),
          smartMessage: ruleText,
          mediaUrl: ruleMediaUrl.trim(),
          isEnabled: ruleEnabled
        })
      });
      const data = await res.json();
      if (data && data.success) {
        setGroupRules(data.rules || []);
        setRuleModalOpen(false);
        toast.success(`Cascade rule for "${ruleTarget}" saved!`);
      } else {
        toast.error(data.error || 'Failed to save rule');
      }
    } catch (e) {
      toast.error('Network error saving rule');
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeleteRule = async (id, name) => {
    if (!window.confirm(`Delete rule for "${name}"? Items under this category will no longer inherit this advisory.`)) return;
    try {
      const res = await fetch(`/api/dashboards/smart-messaging/group-rules/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data && data.success) {
        setGroupRules(data.rules || []);
        toast.success('Rule removed.');
      }
    } catch (_) {
      toast.error('Failed to delete rule');
    }
  };

  const handleRetryMessage = async (id) => {
    setRetryingId(id);
    try {
      const res = await fetch(`/api/dashboards/smart-messaging/retry/${id}`, { method: 'POST' });
      const data = await res.json();
      if (data && data.success) {
        toast.success('Message queued for immediate dispatch!');
        fetchHistory();
      } else {
        toast.error('Dispatch failed');
      }
    } catch (_) {
      toast.error('Network error');
    } finally {
      setRetryingId(null);
    }
  };

  const handleOpenTest = (item) => {
    setTestingItem(item);
    setTestPhone('');
    setTestStatus(null);
  };

  const handleSendTest = async () => {
    if (!testPhone) {
      toast.error("Please enter a WhatsApp phone number");
      return;
    }
    setIsTesting(true);
    setTestStatus(null);
    try {
      const res = await fetch(`/api/dashboards/items/${testingItem.id}/test-smart-message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: testPhone })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTestStatus({ type: 'success', text: 'Test message sent successfully!' });
      } else {
        setTestStatus({ type: 'error', text: data.error || 'Failed to send message.' });
      }
    } catch {
      setTestStatus({ type: 'error', text: 'Network error sending test message.' });
    } finally {
      setIsTesting(false);
    }
  };

  const handleExport = () => {
    window.open(`/api/dashboards/items/export-smart-messages`, '_blank');
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setImportFile(file);
      setImportResult(null);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setImportFile(file);
      setImportResult(null);
    }
  };

  const handleImportExcel = async () => {
    if (!importFile) {
      setImportResult({ type: 'error', text: 'Please select an Excel file (.xlsx, .xls, .csv) to import.' });
      return;
    }

    setIsImporting(true);
    setImportResult(null);

    try {
      const formData = new FormData();
      formData.append('file', importFile);

      const res = await fetch(`/api/dashboards/items/import-smart-messages`, {
        method: 'POST',
        body: formData
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setImportResult({
          type: 'success',
          text: data.message || `Successfully imported and updated ${data.updatedCount} item(s)!`
        });
        fetchItems();
      } else {
        setImportResult({
          type: 'error',
          text: data.error || 'Failed to import Excel file. Please ensure column headers match.'
        });
      }
    } catch (err) {
      console.error('Error importing Excel:', err);
      setImportResult({
        type: 'error',
        text: 'Network error occurred while uploading Excel file.'
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleCloseImportModal = () => {
    setShowImportModal(false);
    setImportFile(null);
    setImportResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Helper to render live WhatsApp formatting in preview
  const renderFormattedPreview = (rawText, sampleItem) => {
    if (!rawText) return <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Message preview will appear here...</span>;

    // Simulate variable resolution linked directly to Store Profile
    const activeStorePhone = storeProfile.shopPhone || '7020954451';
    const activeStoreName = storeProfile.shopName || 'SHUBHAM KRISHI KENDRA';
    const activeStoreAddress = storeProfile.shopAddress || '1721, Behind Sahakari Bhat Girni, Soundad, Tah-Sadak Arjuni, Dist-Gondia';
    const activeStoreGstin = storeProfile.shopGstin || '27BETPM1437B1ZI';
    const cleanDigits = activeStorePhone.replace(/\D/g, '').slice(-10);
    const activeWaLink = `https://wa.me/91${cleanDigits}`;
    const activeCallLink = `tel:+91${cleanDigits}`;

    let preview = rawText
      .replace(/{{customerName}}/gi, 'Shubham Patil')
      .replace(/{{itemName}}/gi, sampleItem?.name || sampleItem?.targetName || 'Coragen Insecticide (FMC)')
      .replace(/{{qty}}/gi, '2 PCS')
      .replace(/{{rate}}/gi, '1,850')
      .replace(/{{amount}}/gi, '3,700')
      .replace(/{{billNo}}/gi, 'INV-2026-0842')
      .replace(/{{invoiceNo}}/gi, 'INV-2026-0842')
      .replace(/{{date}}/gi, new Date().toLocaleDateString('en-IN'))
      .replace(/{{storeName}}/gi, activeStoreName)
      .replace(/{{shopName}}/gi, activeStoreName)
      .replace(/{{storePhone}}/gi, activeStorePhone)
      .replace(/{{shopPhone}}/gi, activeStorePhone)
      .replace(/{{storeContact}}/gi, activeStorePhone)
      .replace(/{{phone}}/gi, activeStorePhone)
      .replace(/{{storeAddress}}/gi, activeStoreAddress)
      .replace(/{{shopAddress}}/gi, activeStoreAddress)
      .replace(/{{storeGstin}}/gi, activeStoreGstin)
      .replace(/{{shopGstin}}/gi, activeStoreGstin)
      .replace(/{{storeEmail}}/gi, storeProfile.shopEmail || 'shubhamkksoundad@gmail.com')
      .replace(/{{shopEmail}}/gi, storeProfile.shopEmail || 'shubhamkksoundad@gmail.com')
      .replace(/{{waLink}}/gi, activeWaLink)
      .replace(/{{callLink}}/gi, activeCallLink)
      .replace(/{{passbookUrl}}/gi, 'https://busysync.in/p/9822012345_a7f9');

    // Convert *bold* to <strong> and _italic_ to <em>
    const lines = preview.split('\n');
    return lines.map((line, idx) => {
      // Bold regex
      let parsed = line.replace(/\*(.*?)\*/g, '<strong>$1</strong>');
      // Italic regex
      parsed = parsed.replace(/_(.*?)_/g, '<em>$1</em>');
      return (
        <span key={idx} style={{ display: 'block', minHeight: '1.2em' }}>
          <span dangerouslySetInnerHTML={{ __html: parsed }} />
        </span>
      );
    });
  };

  const activeRulesCount = items.filter(i => i.smartMessage).length;
  const mediaCount = items.filter(i => i.mediaUrl).length;

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* Page Header */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <MessageSquare size={26} color="var(--accent-primary)" />
            Item Smart Messaging Studio
          </h1>
          <p className="page-subtitle">Automated item-level agronomy guidelines, usage advisory, and brochures sent directly on WhatsApp</p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Smart Broadcast Master Enable / Disable Toggle Switch */}
          <div
            onClick={!isTogglingBroadcast ? handleToggleBroadcast : undefined}
            title={isBroadcastEnabled ? "Click to Disable Smart Broadcast" : "Click to Enable Smart Broadcast"}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.65rem',
              padding: '0.42rem 0.85rem',
              borderRadius: '0.65rem',
              cursor: isTogglingBroadcast ? 'wait' : 'pointer',
              background: isBroadcastEnabled 
                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.16) 0%, rgba(5, 150, 105, 0.25) 100%)' 
                : 'rgba(100, 116, 139, 0.14)',
              border: isBroadcastEnabled 
                ? '1px solid rgba(16, 185, 129, 0.5)' 
                : '1px solid rgba(148, 163, 184, 0.35)',
              boxShadow: isBroadcastEnabled 
                ? '0 0 16px rgba(16, 185, 129, 0.3)' 
                : 'none',
              transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
              userSelect: 'none'
            }}
          >
            <div style={{
              width: 36,
              height: 20,
              borderRadius: 20,
              background: isBroadcastEnabled ? '#10b981' : '#64748b',
              position: 'relative',
              transition: 'background 0.25s ease'
            }}>
              <div style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                background: '#ffffff',
                position: 'absolute',
                top: 3,
                left: isBroadcastEnabled ? 19 : 3,
                transition: 'left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                boxShadow: '0 1px 3px rgba(0,0,0,0.35)'
              }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
              <span style={{
                fontSize: '0.78rem',
                fontWeight: 800,
                letterSpacing: '0.02em',
                lineHeight: 1.15,
                color: isBroadcastEnabled ? '#10b981' : '#94a3b8'
              }}>
                {isBroadcastEnabled ? 'BROADCAST ACTIVE' : 'BROADCAST DISABLED'}
              </span>
              <span style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)', lineHeight: 1, marginTop: 2 }}>
                {isBroadcastEnabled ? 'Auto-send enabled' : 'Click to enable'}
              </span>
            </div>
          </div>

          <WhatsAppHealthBadge showFullDetails={true} />
          
          <button 
            className="btn btn-primary" 
            onClick={() => setShowImportModal(true)} 
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '0.5rem', fontWeight: 600 }}
            title="Import smart messages and brochure links from Excel"
          >
            <UploadCloud size={15} /> Import Excel
          </button>

          <button 
            className="btn btn-secondary" 
            onClick={handleExport} 
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '0.5rem' }}
            title="Export configured items to Excel"
          >
            <Download size={15} /> Export Excel
          </button>

          <button 
            className="btn btn-secondary" 
            onClick={() => setShowInfo(true)} 
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '0.5rem' }}
          >
            <Info size={15} /> How it Works
          </button>
        </div>
      </div>

      {/* Dynamic Agronomy Broadcast Tip in Selected Language */}
      <UiTipBanner tipKey="smartBroadcastTip" badge="AGRONOMY BROADCAST TIP" style={{ marginBottom: '1.25rem' }} />

      {/* ⚠️ PAUSED BROADCAST ALERT BANNER */}
      {!isBroadcastEnabled && (
        <div style={{
          background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(245, 158, 11, 0.12) 100%)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          borderRadius: '0.85rem',
          padding: '0.9rem 1.35rem',
          marginBottom: '1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
          boxShadow: '0 4px 18px rgba(239, 68, 68, 0.12)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ padding: '0.45rem', borderRadius: '0.5rem', background: 'rgba(239, 68, 68, 0.2)', display: 'flex' }}>
              <AlertTriangle size={20} color="#ef4444" />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#ef4444' }}>
                Smart Broadcast is Currently Disabled
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Automatic WhatsApp advisory messages for newly synced bills are paused. Click the button or switch to re-activate.
              </div>
            </div>
          </div>
          <button
            onClick={handleToggleBroadcast}
            disabled={isTogglingBroadcast}
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: '#fff',
              border: 'none',
              borderRadius: '0.55rem',
              padding: '0.5rem 1.15rem',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)'
            }}
          >
            Re-Enable Broadcast
          </button>
        </div>
      )}

      {/* 🏬 STORE PROFILE LIVE INTEGRATION BANNER */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(59, 130, 246, 0.08) 100%)',
        border: '1px solid rgba(16, 185, 129, 0.25)',
        borderRadius: '0.85rem',
        padding: '1rem 1.35rem',
        marginBottom: '1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem',
        boxShadow: '0 4px 20px rgba(0,0,0,0.04)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          <div style={{
            width: 44,
            height: 44,
            borderRadius: '0.65rem',
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
          }}>
            <Building2 size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                {storeProfile.shopName}
              </span>
              <span style={{
                fontSize: '0.7rem',
                fontWeight: 700,
                color: '#10b981',
                background: 'rgba(16, 185, 129, 0.15)',
                padding: '0.2rem 0.55rem',
                borderRadius: '1rem',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem'
              }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                Synchronized with Store Profile
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginTop: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Phone size={13} style={{ color: '#10b981' }} />
                Helpline: <strong style={{ color: 'var(--text-primary)' }}>+91 {storeProfile.shopPhone}</strong>
              </span>
              {storeProfile.shopGstin && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ShieldCheck size={13} style={{ color: 'var(--accent-primary)' }} />
                  GSTIN: <strong style={{ color: 'var(--text-primary)' }}>{storeProfile.shopGstin}</strong>
                </span>
              )}
              {storeProfile.shopAddress && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', maxWidth: '420px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <Globe size={13} style={{ color: 'var(--text-tertiary)' }} />
                  {storeProfile.shopAddress}
                </span>
              )}
            </div>
          </div>
        </div>

        <a
          href="/settings"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.45rem 0.95rem',
            borderRadius: '0.5rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            color: 'var(--text-primary)',
            fontSize: '0.8rem',
            fontWeight: 600,
            textDecoration: 'none',
            transition: 'all 0.15s'
          }}
        >
          Manage Store Profile <ArrowRight size={14} />
        </a>
      </div>

      {/* 4-Card Executive Overview KPI Grid */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
            <div className="stat-icon blue"><Layers size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Total Catalog Items</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{items.length}</span>
              <span className="stat-meta">Inventory Master</span>
            </div>
          </div>
        </div>

        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><MessageSquare size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Custom Item Rules</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{activeRulesCount}</span>
              <span className="stat-meta positive">Specific Items</span>
            </div>
          </div>
        </div>

        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6' }}>
            <div className="stat-icon purple"><Building2 size={22} color="#8b5cf6" /></div>
            <div className="stat-body">
              <span className="stat-label">Brand &amp; Category Rules</span>
              <span className="stat-value" style={{ color: '#8b5cf6' }}>{groupRules.length}</span>
              <span className="stat-meta">Cascade Fallbacks</span>
            </div>
          </div>
        </div>

        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
            <div className="stat-icon amber"><Zap size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Total Dispatched</span>
              <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>{historyStats.sent || 0}</span>
              <span className="stat-meta">Delivered to Farmers</span>
            </div>
          </div>
        </div>
      </div>

      {/* 🌟 3-Tab Studio Navigation 🌟 */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--glass-border)', marginBottom: '1.5rem', paddingBottom: '0.25rem' }}>
        <button
          onClick={() => handleTabChange('ITEMS')}
          style={{
            padding: '0.65rem 1.25rem',
            borderRadius: '0.5rem',
            border: 'none',
            background: activeTab === 'ITEMS' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'ITEMS' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '0.86rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            transition: 'all 0.15s'
          }}
        >
          <Layers size={16} /> 1. Item Master Rules ({items.length})
        </button>

        <button
          onClick={() => handleTabChange('GROUP_RULES')}
          style={{
            padding: '0.65rem 1.25rem',
            borderRadius: '0.5rem',
            border: 'none',
            background: activeTab === 'GROUP_RULES' ? '#8b5cf6' : 'transparent',
            color: activeTab === 'GROUP_RULES' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '0.86rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            transition: 'all 0.15s'
          }}
        >
          <Building2 size={16} /> 2. Brand &amp; Category Master Rules ({groupRules.length})
        </button>

        <button
          onClick={() => handleTabChange('HISTORY')}
          style={{
            padding: '0.65rem 1.25rem',
            borderRadius: '0.5rem',
            border: 'none',
            background: activeTab === 'HISTORY' ? 'var(--accent-success)' : 'transparent',
            color: activeTab === 'HISTORY' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: 700,
            fontSize: '0.86rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            transition: 'all 0.15s'
          }}
        >
          <Clock size={16} /> 3. Broadcast History &amp; Queue ({historyStats.total || 0})
        </button>
      </div>

      {/* ========================================================================= */}
      {/* 📦 TAB 1: ITEM MASTER RULES */}
      {/* ========================================================================= */}
      {activeTab === 'ITEMS' && (
        <div className="content-card">
          {/* Filter Bar */}
          <div style={{ padding: '1.25rem 1.5rem', background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', alignItems: 'center', justifyContent: 'space-between' }}>
              
              <div style={{ position: 'relative', minWidth: '260px', flex: '1 1 300px', maxWidth: '420px' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search by name, manufacturer or group…"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{ width: '100%', padding: '0.5rem 2.25rem 0.5rem 2.25rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.83rem', outline: 'none' }}
                />
                {searchTerm && (
                  <button onClick={() => setSearchTerm('')} style={{ position: 'absolute', right: '0.6rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                    <X size={14} />
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
                {/* Manufacturer Filter */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', padding: '0.3rem 0.6rem' }}>
                  <Building2 size={14} style={{ color: 'var(--accent-primary)' }} />
                  <select value={selectedMfg} onChange={(e) => setSelectedMfg(e.target.value)} style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', cursor: 'pointer' }}>
                    <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Manufacturers ({manufacturers.length})</option>
                    <option value="UNASSIGNED" style={{ background: 'var(--bg-primary)' }}>Unassigned Manufacturer</option>
                    {manufacturers.map(mfg => (
                      <option key={mfg} value={mfg} style={{ background: 'var(--bg-primary)' }}>{mfg}</option>
                    ))}
                  </select>
                </div>

                {/* Group Filter */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', padding: '0.3rem 0.6rem' }}>
                  <Tag size={14} style={{ color: 'var(--accent-info)' }} />
                  <select value={selectedGroup} onChange={(e) => setSelectedGroup(e.target.value)} style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', cursor: 'pointer' }}>
                    <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Groups ({groups.length})</option>
                    <option value="UNASSIGNED" style={{ background: 'var(--bg-primary)' }}>Unassigned Group</option>
                    {groups.map(grp => (
                      <option key={grp} value={grp} style={{ background: 'var(--bg-primary)' }}>{grp}</option>
                    ))}
                  </select>
                </div>

                {/* Status Filter */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', padding: '0.3rem 0.6rem' }}>
                  <Filter size={14} style={{ color: 'var(--accent-warning)' }} />
                  <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', cursor: 'pointer' }}>
                    <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Statuses</option>
                    <option value="CONFIGURED" style={{ background: 'var(--bg-primary)' }}>Custom Item Rules</option>
                    <option value="NOT_CONFIGURED" style={{ background: 'var(--bg-primary)' }}>Not Configured</option>
                    <option value="HAS_MEDIA" style={{ background: 'var(--bg-primary)' }}>Has Media Attachment</option>
                  </select>
                </div>

                {hasActiveFilters && (
                  <button onClick={resetFilters} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: 'rgba(239, 68, 68, 0.12)', color: 'var(--accent-danger)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '0.5rem', padding: '0.35rem 0.65rem', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>
                    <RotateCcw size={13} /> Reset
                  </button>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              <div>
                Showing <strong>{filteredItems.length}</strong> of <strong>{items.length}</strong> catalog items
                {hasActiveFilters && <span style={{ marginLeft: '0.5rem', color: 'var(--accent-primary)', fontSize: '0.78rem', fontWeight: 500 }}>(Filtered)</span>}
              </div>
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: 'auto' }}>
            {loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
                <div className="loader" style={{ width: 34, height: 34 }}></div>
              </div>
            ) : (
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ paddingLeft: '1.5rem' }}>Item Master Name</th>
                    <th>Group</th>
                    <th>Manufacturer</th>
                    <th>Smart Message Content</th>
                    <th>Media Attachment</th>
                    <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                          <SlidersHorizontal size={32} style={{ opacity: 0.4 }} />
                          <span>No matching inventory items found for current filters.</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map(item => {
                      const mfg = (item.mfgData || '').trim();
                      const grp = (item.parentGrp || item.group || 'General').trim();
                      const hasCustom = !!item.smartMessage;
                      const mfgRule = !hasCustom && mfg ? groupRules.find(r => r.isEnabled !== false && r.type === 'MANUFACTURER' && r.targetName?.toLowerCase() === mfg.toLowerCase()) : null;
                      const grpRule = !hasCustom && !mfgRule && grp ? groupRules.find(r => r.isEnabled !== false && (r.type === 'GROUP' || !r.type) && r.targetName?.toLowerCase() === grp.toLowerCase()) : null;
                      const activeAdvisory = hasCustom ? item.smartMessage : mfgRule?.smartMessage || grpRule?.smartMessage || '';

                      return (
                        <tr key={item.id} className="table-row-hover">
                          <td style={{ paddingLeft: '1.5rem' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem' }}>{item.name}</div>
                          </td>
                          <td>
                            <span style={{ fontSize: '0.78rem', padding: '0.2rem 0.6rem', borderRadius: '0.4rem', background: 'var(--glass-bg-subtle)', color: 'var(--text-secondary)', border: '1px solid var(--glass-border)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <Tag size={12} style={{ color: 'var(--accent-info)' }} /> {grp}
                            </span>
                          </td>
                          <td>
                            {mfg ? (
                              <span style={{ fontSize: '0.78rem', padding: '0.2rem 0.6rem', borderRadius: '0.4rem', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-primary)', border: '1px solid rgba(59, 130, 246, 0.2)', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                                <Building2 size={12} /> {mfg}
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>Unassigned</span>
                            )}
                          </td>
                          <td style={{ maxWidth: '320px' }}>
                            {hasCustom ? (
                              <div>
                                <span style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  padding: '0.15rem 0.5rem',
                                  borderRadius: '0.35rem',
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  color: 'var(--accent-success)',
                                  border: '1px solid rgba(16, 185, 129, 0.3)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  marginBottom: '0.25rem'
                                }}>
                                  🏷️ Custom Item Advisory
                                </span>
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {item.smartMessage}
                                </div>
                              </div>
                            ) : mfgRule ? (
                              <div>
                                <span style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  padding: '0.15rem 0.5rem',
                                  borderRadius: '0.35rem',
                                  background: 'rgba(139, 92, 246, 0.15)',
                                  color: '#8b5cf6',
                                  border: '1px solid rgba(139, 92, 246, 0.3)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  marginBottom: '0.25rem'
                                }}>
                                  🏢 Brand Rule: {mfgRule.targetName}
                                </span>
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontStyle: 'italic' }}>
                                  {mfgRule.smartMessage}
                                </div>
                              </div>
                            ) : grpRule ? (
                              <div>
                                <span style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  padding: '0.15rem 0.5rem',
                                  borderRadius: '0.35rem',
                                  background: 'rgba(59, 130, 246, 0.15)',
                                  color: 'var(--accent-primary)',
                                  border: '1px solid rgba(59, 130, 246, 0.3)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  marginBottom: '0.25rem'
                                }}>
                                  📦 Category Rule: {grpRule.targetName}
                                </span>
                                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontStyle: 'italic' }}>
                                  {grpRule.smartMessage}
                                </div>
                              </div>
                            ) : (
                              <div>
                                <span style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  padding: '0.15rem 0.5rem',
                                  borderRadius: '0.35rem',
                                  background: 'rgba(148, 163, 184, 0.15)',
                                  color: 'var(--text-tertiary)',
                                  border: '1px solid rgba(148, 163, 184, 0.25)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem'
                                }}>
                                  ⚠️ No Advisory Configured
                                </span>
                              </div>
                            )}
                          </td>
                          <td>
                            {item.mediaUrl || mfgRule?.mediaUrl || grpRule?.mediaUrl ? (
                              <span style={{ fontSize: '0.76rem', padding: '0.2rem 0.6rem', borderRadius: '0.4rem', background: 'rgba(16, 185, 129, 0.15)', color: 'var(--accent-success)', border: '1px solid rgba(16, 185, 129, 0.25)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                                <CheckCircle size={12} /> {item.mediaUrl ? 'Attached' : 'Inherited'}
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>None</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                            <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center' }}>
                              <button onClick={() => handleEdit(item)} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '0.5rem', padding: '0.35rem 0.75rem', fontSize: '0.78rem', fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                                <Edit3 size={13} color="var(--accent-primary)" /> Edit
                              </button>
                              <button
                                onClick={() => handleOpenTest(item)}
                                disabled={!activeAdvisory}
                                title={activeAdvisory ? "Send test WhatsApp message" : "No message or cascade rule configured"}
                                style={{
                                  background: activeAdvisory ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                                  color: activeAdvisory ? '#fff' : 'var(--text-tertiary)',
                                  border: 'none',
                                  borderRadius: '0.5rem',
                                  padding: '0.35rem 0.75rem',
                                  fontSize: '0.78rem',
                                  fontWeight: 600,
                                  cursor: activeAdvisory ? 'pointer' : 'not-allowed',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  opacity: activeAdvisory ? 1 : 0.6
                                }}
                              >
                                <Send size={12} /> Test
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 🏢 TAB 2: BRAND & CATEGORY MASTER RULES */}
      {/* ========================================================================= */}
      {activeTab === 'GROUP_RULES' && (
        <div className="content-card">
          <div style={{ padding: '1.25rem 1.5rem', background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Building2 size={20} color="#8b5cf6" /> Brand &amp; Product Group Cascade Rules
              </h3>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Items that do not have custom item-level messages will automatically inherit these master agronomy rules based on their Manufacturer or Group.
              </p>
            </div>
            <button
              onClick={() => handleOpenRuleModal()}
              style={{
                background: '#8b5cf6',
                color: '#ffffff',
                border: 'none',
                borderRadius: '0.5rem',
                padding: '0.5rem 1rem',
                fontWeight: 600,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <Plus size={16} /> Add Master Rule
            </button>
          </div>

          <div style={{ padding: '1.5rem' }}>
            {groupRules.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                <Building2 size={36} style={{ opacity: 0.3, margin: '0 auto 0.5rem' }} />
                <div>No master category rules defined yet. Click "Add Master Rule" to create one.</div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '1rem' }}>
                {groupRules.map(rule => {
                  const isMfg = rule.type === 'MANUFACTURER';
                  const coveredCount = items.filter(i => {
                    if (isMfg) return (i.mfgData || '').trim().toLowerCase() === (rule.targetName || '').trim().toLowerCase();
                    return (i.parentGrp || i.group || '').trim().toLowerCase() === (rule.targetName || '').trim().toLowerCase();
                  }).length;

                  return (
                    <div 
                      key={rule.id}
                      style={{
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--glass-border)',
                        borderRadius: '0.75rem',
                        padding: '1.25rem',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '0.85rem'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                          <span style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            padding: '0.15rem 0.5rem',
                            borderRadius: '0.3rem',
                            background: isMfg ? 'rgba(59, 130, 246, 0.15)' : 'rgba(139, 92, 246, 0.15)',
                            color: isMfg ? 'var(--accent-primary)' : '#8b5cf6'
                          }}>
                            {isMfg ? '🏢 Manufacturer Brand' : '🏷️ Product Group'}
                          </span>
                          <span style={{ fontSize: '0.75rem', color: rule.isEnabled ? 'var(--accent-success)' : 'var(--text-tertiary)', fontWeight: 600 }}>
                            {rule.isEnabled ? '● Active' : '○ Paused'}
                          </span>
                        </div>

                        <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {rule.targetName}
                        </div>

                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                          ⚡ Automatically covers <strong>{coveredCount}</strong> items in inventory
                        </div>

                        <div style={{
                          marginTop: '0.75rem',
                          padding: '0.65rem',
                          background: 'var(--bg-primary)',
                          borderRadius: '0.5rem',
                          fontSize: '0.8rem',
                          color: 'var(--text-primary)',
                          maxHeight: '90px',
                          overflowY: 'auto',
                          lineHeight: 1.4,
                          border: '1px solid var(--glass-border)'
                        }}>
                          {rule.smartMessage}
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--glass-border)', paddingTop: '0.75rem' }}>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          {rule.mediaUrl ? '📎 Has Brochure' : 'No Brochure'}
                        </span>
                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                          <button
                            onClick={() => handleOpenRuleModal(rule)}
                            style={{
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--glass-border)',
                              color: 'var(--text-primary)',
                              borderRadius: '0.4rem',
                              padding: '0.3rem 0.65rem',
                              fontSize: '0.78rem',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem'
                            }}
                          >
                            <Edit3 size={13} /> Edit
                          </button>
                          <button
                            onClick={() => handleDeleteRule(rule.id, rule.targetName)}
                            style={{
                              background: 'rgba(239, 68, 68, 0.1)',
                              border: '1px solid rgba(239, 68, 68, 0.25)',
                              color: 'var(--accent-danger)',
                              borderRadius: '0.4rem',
                              padding: '0.3rem 0.65rem',
                              fontSize: '0.78rem',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem'
                            }}
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 📊 TAB 3: BROADCAST HISTORY & QUEUE */}
      {/* ========================================================================= */}
      {activeTab === 'HISTORY' && (
        <div className="content-card">
          <div style={{ padding: '1.25rem 1.5rem', background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Clock size={20} color="var(--accent-success)" /> WhatsApp Delivery Logs &amp; Pending Queue
              </h3>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Real-time records of item smart messages triggered during sales synchronization.
              </p>
            </div>
            <button
              onClick={fetchHistory}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)',
                borderRadius: '0.5rem',
                padding: '0.45rem 0.85rem',
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <RefreshCw size={14} className={loadingHistory ? 'spin' : ''} /> Refresh History
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            {loadingHistory ? (
              <div style={{ textAlign: 'center', padding: '3rem' }}>
                <RefreshCw size={24} className="spin" style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} />
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Loading transmission logs...</div>
              </div>
            ) : historyList.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                <Clock size={32} style={{ opacity: 0.3, margin: '0 auto 0.5rem' }} />
                <div>No smart messages dispatched yet. Synced sales with configured items will appear here.</div>
              </div>
            ) : (
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ paddingLeft: '1.5rem' }}>Date &amp; Time</th>
                    <th>Customer Name</th>
                    <th>Mobile No</th>
                    <th>Item Purchased</th>
                    <th>Message Advisory Content</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {historyList.map(item => {
                    const isSent = item.status === 'SENT';
                    const isPending = item.status === 'PENDING';
                    const isFailed = item.status === 'FAILED';
                    return (
                      <tr key={item.id} className="table-row-hover">
                        <td style={{ paddingLeft: '1.5rem', fontSize: '0.78rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {new Date(item.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                          {item.customerName || 'Customer'}
                        </td>
                        <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                          +91 {item.mobileNo}
                        </td>
                        <td style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-primary)', maxWidth: '200px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.itemName || item.name || 'Agro Item'}
                        </td>
                        <td style={{ maxWidth: '320px' }}>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {item.message}
                          </div>
                        </td>
                        <td>
                          <span style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '0.2rem 0.55rem',
                            borderRadius: '0.35rem',
                            background: isSent ? 'rgba(16, 185, 129, 0.15)' : isPending ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                            color: isSent ? 'var(--accent-success)' : isPending ? 'var(--accent-warning)' : 'var(--accent-danger)'
                          }}>
                            {isSent ? '✓ Sent' : isPending ? '⏳ In Queue' : '⚠️ Failed'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                          {!isSent && (
                            <button
                              onClick={() => handleRetryMessage(item.id)}
                              disabled={retryingId === item.id}
                              style={{
                                background: 'var(--accent-primary)',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '0.4rem',
                                padding: '0.25rem 0.6rem',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              {retryingId === item.id ? 'Sending...' : 'Send Now'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 📱 RICH SIDE-BY-SIDE CONFIGURATION MODAL (WITH LIVE WHATSAPP PREVIEW) */}
      {/* ========================================================================= */}
      {editingItem && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', backdropFilter: 'blur(5px)' }}>
          <div style={{ width: '100%', maxWidth: '960px', maxHeight: '92vh', overflowY: 'auto', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '1rem', padding: '1.75rem', boxShadow: '0 12px 40px rgba(0,0,0,0.5)' }}>
            
            {/* Modal Top Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.85rem' }}>
              <div>
                <h3 style={{ color: 'var(--text-primary)', fontSize: '1.2rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Sparkles size={18} color="var(--accent-primary)" /> Configure Item Smart Message &amp; Advisory
                </h3>
                <p style={{ fontSize: '0.9rem', color: 'var(--accent-primary)', fontWeight: 700, margin: '0.25rem 0 0 0' }}>{editingItem.name}</p>
                <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.25rem', fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                  <span>Group: <strong>{editingItem.parentGrp || editingItem.group || 'General'}</strong></span>
                  <span>•</span>
                  <span>Manufacturer: <strong>{editingItem.mfgData || 'Unassigned'}</strong></span>
                </div>
              </div>
              <button onClick={() => setEditingItem(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.2rem' }}>
                <X size={20} />
              </button>
            </div>

            {/* Modal Body: 2-Column Grid (Left: Editor & Presets, Right: Live WhatsApp Bubble) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.25fr) minmax(320px, 1fr)', gap: '1.5rem' }}>
              
              {/* Left Column: Form & Presets */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                
                {/* 1-Click Agri Advisory Presets Bar */}
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                    <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Sparkles size={13} color="#f59e0b" /> 1-Click Agronomy Presets:
                    </span>
                    <div style={{ display: 'flex', gap: '0.2rem', background: 'var(--bg-primary)', padding: '0.15rem', borderRadius: '0.4rem', border: '1px solid var(--glass-border)' }}>
                      <button
                        type="button"
                        onClick={() => handlePresetLangChange('MR')}
                        style={{
                          background: presetLang === 'MR' ? 'var(--accent-primary)' : 'transparent',
                          color: presetLang === 'MR' ? '#fff' : 'var(--text-secondary)',
                          border: 'none',
                          borderRadius: '0.25rem',
                          padding: '0.15rem 0.45rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        🚩 Marathi
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePresetLangChange('HI')}
                        style={{
                          background: presetLang === 'HI' ? 'var(--accent-primary)' : 'transparent',
                          color: presetLang === 'HI' ? '#fff' : 'var(--text-secondary)',
                          border: 'none',
                          borderRadius: '0.25rem',
                          padding: '0.15rem 0.45rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        🇮🇳 Hindi
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePresetLangChange('EN')}
                        style={{
                          background: presetLang === 'EN' ? 'var(--accent-primary)' : 'transparent',
                          color: presetLang === 'EN' ? '#fff' : 'var(--text-secondary)',
                          border: 'none',
                          borderRadius: '0.25rem',
                          padding: '0.15rem 0.45rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        🇬🇧 English
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {AGRI_PRESETS.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleApplyPreset(p)}
                        style={{
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--glass-border)',
                          color: 'var(--text-primary)',
                          borderRadius: '0.4rem',
                          padding: '0.3rem 0.55rem',
                          fontSize: '0.74rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          transition: 'all 0.15s'
                        }}
                      >
                        {presetLang === 'MR' ? p.nameMr : presetLang === 'HI' ? p.nameHi : p.nameEn}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Variable Insert Pills */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                      Click to Insert Dynamic Customer &amp; Bill Placeholders:
                    </label>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      fontSize: '0.72rem',
                      color: '#10b981',
                      background: 'rgba(16, 185, 129, 0.12)',
                      padding: '0.2rem 0.6rem',
                      borderRadius: '1rem',
                      fontWeight: 700,
                      border: '1px solid rgba(16, 185, 129, 0.25)'
                    }}>
                      <Phone size={11} /> Store Profile Phone: <strong>{storeProfile.shopPhone}</strong>
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                    {VARIABLE_TAGS.map(t => (
                      <button
                        key={t.tag}
                        type="button"
                        onClick={() => insertTag(t.tag)}
                        title={t.desc}
                        style={{
                          background: 'rgba(59, 130, 246, 0.1)',
                          border: '1px solid rgba(59, 130, 246, 0.25)',
                          color: 'var(--accent-primary)',
                          borderRadius: '0.35rem',
                          padding: '0.2rem 0.45rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        + {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Textarea */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: '0.35rem' }}>
                    WhatsApp Message Text Body
                  </label>
                  <textarea
                    ref={textAreaRef}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    rows={7}
                    placeholder="Enter custom advisory message to append when this item is billed..."
                    style={{
                      width: '100%',
                      padding: '0.75rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.5rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.84rem',
                      fontFamily: 'inherit',
                      outline: 'none',
                      resize: 'vertical',
                      lineHeight: 1.45
                    }}
                  />
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem', textAlign: 'right' }}>
                    {messageText.length} characters &bull; Supports *bold*, _italics_, and emojis
                  </div>
                </div>

                {/* Media Attachment */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: '0.35rem' }}>
                    Media Attachment (PDF Brochure or Image URL)
                  </label>
                  <input
                    type="text"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder="https://example.com/brochure.pdf or image link"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.75rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.5rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      outline: 'none',
                      marginBottom: '0.45rem'
                    }}
                  />
                  <input
                    type="file"
                    onChange={(e) => setMediaFile(e.target.files?.[0])}
                    style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}
                  />
                </div>

                {/* Save Buttons */}
                <div style={{ marginTop: '0.5rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--glass-border)', paddingTop: '0.85rem' }}>
                  <button
                    onClick={() => setEditingItem(null)}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      padding: '0.5rem 1rem',
                      borderRadius: '0.5rem',
                      fontSize: '0.84rem',
                      cursor: 'pointer'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    style={{
                      background: 'var(--accent-primary)',
                      color: '#ffffff',
                      border: 'none',
                      padding: '0.5rem 1.4rem',
                      borderRadius: '0.5rem',
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {saving ? 'Saving...' : 'Save Configuration'}
                  </button>
                </div>

              </div>

              {/* Right Column: Live WhatsApp Chat Bubble Preview */}
              <div style={{
                background: '#0c1317',
                borderRadius: '1rem',
                border: '2px solid #2a3942',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 8px 24px rgba(0,0,0,0.3)'
              }}>
                {/* Mock WhatsApp Header */}
                <div style={{
                  background: '#202c33',
                  padding: '0.75rem 1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  borderBottom: '1px solid #2a3942'
                }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: '#059669',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 800,
                    fontSize: '0.9rem'
                  }}>
                    🌾
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#e9edef' }}>
                      Shubham Agro Center
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#8696a0' }}>
                      Official Business Account &bull; Verified
                    </div>
                  </div>
                </div>

                {/* Mock Chat Wallpaper & Message Bubble */}
                <div style={{
                  flex: 1,
                  padding: '1.25rem 1rem',
                  background: '#0b141a',
                  backgroundImage: 'radial-gradient(#1f2c34 1px, transparent 1px)',
                  backgroundSize: '16px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-start'
                }}>
                  {/* WhatsApp Message Bubble */}
                  <div style={{
                    background: '#005c4b',
                    color: '#e9edef',
                    borderRadius: '0.65rem',
                    borderTopLeftRadius: '0.1rem',
                    padding: '0.85rem 1rem',
                    maxWidth: '92%',
                    fontSize: '0.82rem',
                    lineHeight: 1.45,
                    boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
                    wordBreak: 'break-word'
                  }}>
                    {/* Media preview card if mediaUrl present */}
                    {(mediaUrl || mediaFile) && (
                      <div style={{
                        background: 'rgba(0,0,0,0.25)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        borderRadius: '0.45rem',
                        padding: '0.5rem',
                        marginBottom: '0.6rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        fontSize: '0.75rem'
                      }}>
                        <Image size={18} color="#25d366" />
                        <span style={{ fontWeight: 600, color: '#25d366' }}>
                          {mediaFile ? mediaFile.name : 'Attached Brochure / Product Guide'}
                        </span>
                      </div>
                    )}

                    {/* Formatted Text Content */}
                    <div>
                      {renderFormattedPreview(messageText, editingItem)}
                    </div>

                    {/* Timestamp and Double Checkmark */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: '0.25rem',
                      marginTop: '0.35rem',
                      fontSize: '0.65rem',
                      color: '#8696a0'
                    }}>
                      <span>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                      <span style={{ color: '#53bdeb' }}>✓✓</span>
                    </div>
                  </div>
                </div>

                {/* Footer preview note */}
                <div style={{ background: '#111b21', padding: '0.5rem 0.85rem', textAlign: 'center', fontSize: '0.7rem', color: '#8696a0' }}>
                  Live Preview: Formatted with sample farmer and invoice details
                </div>

              </div>

            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 🏢 MODAL: CREATE / EDIT MASTER CATEGORY OR BRAND RULE (SIDE-BY-SIDE WITH LIVE PREVIEW) */}
      {/* ========================================================================= */}
      {ruleModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', backdropFilter: 'blur(5px)' }}>
          <div style={{ width: '100%', maxWidth: '980px', maxHeight: '92vh', overflowY: 'auto', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '1rem', padding: '1.5rem', boxShadow: '0 12px 40px rgba(0,0,0,0.5)' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ color: 'var(--text-primary)', fontSize: '1.15rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Building2 size={18} color="#8b5cf6" /> {editingRule ? 'Edit Cascade Master Rule' : 'New Brand or Category Master Rule'}
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  Any item matching this brand or group will automatically inherit this agronomy advisory.
                </p>
              </div>
              <button onClick={() => setRuleModalOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(320px, 1fr)', gap: '1.5rem' }}>
              
              {/* Left Column: Rule Editor */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                      Rule Scope:
                    </label>
                    <select
                      value={ruleType}
                      onChange={(e) => setRuleType(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.45rem',
                        borderRadius: '0.5rem',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--glass-border)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem'
                      }}
                    >
                      <option value="GROUP">Product Group (Category)</option>
                      <option value="MANUFACTURER">Manufacturer (Brand)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                      Target Name (e.g. Bayer, Insecticide, Weedicide):
                    </label>
                    <input
                      type="text"
                      value={ruleTarget}
                      onChange={(e) => setRuleTarget(e.target.value)}
                      placeholder="Enter Group or Brand name..."
                      style={{
                        width: '100%',
                        padding: '0.45rem 0.65rem',
                        borderRadius: '0.5rem',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--glass-border)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem'
                      }}
                    />
                  </div>
                </div>

                {/* 1-Click Bilingual Presets */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                    <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                      Quick 1-Click Advisory Presets:
                    </label>
                    <div style={{ display: 'flex', gap: '0.3rem' }}>
                      <button
                        type="button"
                        onClick={() => handlePresetLangChange('MR')}
                        style={{
                          background: presetLang === 'MR' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                          color: presetLang === 'MR' ? '#fff' : 'var(--text-secondary)',
                          border: 'none',
                          borderRadius: '0.3rem',
                          padding: '0.15rem 0.4rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        🚩 Marathi
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePresetLangChange('HI')}
                        style={{
                          background: presetLang === 'HI' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                          color: presetLang === 'HI' ? '#fff' : 'var(--text-secondary)',
                          border: 'none',
                          borderRadius: '0.3rem',
                          padding: '0.15rem 0.4rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        🇮🇳 Hindi
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePresetLangChange('EN')}
                        style={{
                          background: presetLang === 'EN' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                          color: presetLang === 'EN' ? '#fff' : 'var(--text-secondary)',
                          border: 'none',
                          borderRadius: '0.3rem',
                          padding: '0.15rem 0.4rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        🇬🇧 English
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {AGRI_PRESETS.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleApplyPresetToRule(p)}
                        style={{
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--glass-border)',
                          color: 'var(--text-primary)',
                          borderRadius: '0.4rem',
                          padding: '0.25rem 0.5rem',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        {presetLang === 'MR' ? p.nameMr : presetLang === 'HI' ? p.nameHi : p.nameEn}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Variable Insert Pills with Store Phone Linked Badge */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                    <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                      Insert Dynamic Placeholders:
                    </label>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      fontSize: '0.72rem',
                      color: '#10b981',
                      background: 'rgba(16, 185, 129, 0.12)',
                      padding: '0.2rem 0.6rem',
                      borderRadius: '1rem',
                      fontWeight: 700,
                      border: '1px solid rgba(16, 185, 129, 0.25)'
                    }}>
                      <Phone size={11} /> Store Profile Phone: <strong>{storeProfile.shopPhone}</strong>
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                    {VARIABLE_TAGS.map(t => (
                      <button
                        key={t.tag}
                        type="button"
                        onClick={() => insertRuleTag(t.tag)}
                        title={t.desc}
                        style={{
                          background: 'rgba(139, 92, 246, 0.12)',
                          border: '1px solid rgba(139, 92, 246, 0.3)',
                          color: '#a78bfa',
                          borderRadius: '0.35rem',
                          padding: '0.2rem 0.45rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        + {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Textarea */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Advisory Message Text:
                  </label>
                  <textarea
                    ref={ruleTextAreaRef}
                    value={ruleText}
                    onChange={(e) => setRuleText(e.target.value)}
                    rows={6}
                    placeholder="Enter custom advisory message to cascade across this brand/group..."
                    style={{
                      width: '100%',
                      padding: '0.65rem',
                      borderRadius: '0.5rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      lineHeight: 1.45,
                      fontFamily: 'inherit'
                    }}
                  />
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem', textAlign: 'right' }}>
                    {ruleText.length} characters &bull; Supports *bold*, _italics_, and emojis
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Brochure or Image Link (Optional):
                  </label>
                  <input
                    type="text"
                    value={ruleMediaUrl}
                    onChange={(e) => setRuleMediaUrl(e.target.value)}
                    placeholder="https://example.com/company-brochure.pdf"
                    style={{
                      width: '100%',
                      padding: '0.45rem 0.65rem',
                      borderRadius: '0.5rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    type="checkbox"
                    id="ruleEnabledChk"
                    checked={ruleEnabled}
                    onChange={(e) => setRuleEnabled(e.target.checked)}
                  />
                  <label htmlFor="ruleEnabledChk" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
                    Enable this rule immediately for all matching items
                  </label>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--glass-border)', paddingTop: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={() => setRuleModalOpen(false)}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 1rem',
                      fontSize: '0.82rem',
                      cursor: 'pointer'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveRule}
                    disabled={savingRule}
                    style={{
                      background: '#8b5cf6',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 1.25rem',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {savingRule ? 'Saving...' : 'Save Master Rule'}
                  </button>
                </div>

              </div>

              {/* Right Column: Live WhatsApp Chat Bubble Preview */}
              <div style={{
                background: '#0b141a',
                borderRadius: '0.75rem',
                border: '1px solid rgba(255,255,255,0.08)',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.5)'
              }}>
                {/* WhatsApp Chat Bar */}
                <div style={{
                  background: '#202c33',
                  padding: '0.65rem 0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  borderBottom: '1px solid rgba(255,255,255,0.06)'
                }}>
                  <div style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: '#8b5cf6',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: '0.82rem'
                  }}>
                    🏢
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ color: '#e9edef', fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {storeProfile.shopName || 'Krushi Kendra Advisory'}
                    </div>
                    <div style={{ color: '#8696a0', fontSize: '0.7rem' }}>
                      📞 {storeProfile.shopPhone || 'Store Profile Contact'} &bull; Online
                    </div>
                  </div>
                </div>

                {/* WhatsApp Chat Body */}
                <div style={{
                  flex: 1,
                  padding: '1rem',
                  background: 'radial-gradient(circle at center, #0f1c24 0%, #0b141a 100%)',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  minHeight: '260px'
                }}>
                  <div style={{
                    alignSelf: 'center',
                    background: '#182229',
                    color: '#8696a0',
                    fontSize: '0.66rem',
                    padding: '0.2rem 0.6rem',
                    borderRadius: '0.35rem',
                    marginBottom: '0.3rem',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.3)'
                  }}>
                    TODAY &bull; CASCADE RULE PREVIEW
                  </div>

                  {/* WhatsApp Message Bubble */}
                  <div style={{
                    alignSelf: 'flex-start',
                    maxWidth: '92%',
                    background: '#005c4b',
                    color: '#e9edef',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '0.5rem 0.5rem 0.5rem 0',
                    fontSize: '0.78rem',
                    lineHeight: 1.45,
                    boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
                    position: 'relative',
                    wordBreak: 'break-word'
                  }}>
                    {/* Media preview card if ruleMediaUrl present */}
                    {ruleMediaUrl && (
                      <div style={{
                        background: 'rgba(0,0,0,0.25)',
                        borderRadius: '0.4rem',
                        padding: '0.5rem',
                        marginBottom: '0.5rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        border: '1px solid rgba(255,255,255,0.1)'
                      }}>
                        <div style={{ background: '#8b5cf6', color: '#fff', padding: '0.3rem', borderRadius: '0.3rem', display: 'flex' }}>
                          <Image size={16} />
                        </div>
                        <span style={{ fontSize: '0.72rem', color: '#8696a0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          Media Attachment Attached
                        </span>
                      </div>
                    )}

                    {/* Formatted Text Content */}
                    <div>
                      {renderFormattedPreview(ruleText, { name: `${ruleTarget || 'Agro Product'} (${ruleType === 'MANUFACTURER' ? 'Brand' : 'Group'})` })}
                    </div>

                    {/* Timestamp and Double Checkmark */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: '0.25rem',
                      marginTop: '0.35rem',
                      fontSize: '0.65rem',
                      color: '#8696a0'
                    }}>
                      <span>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                      <span style={{ color: '#53bdeb' }}>✓✓</span>
                    </div>
                  </div>
                </div>

                {/* Footer preview note */}
                <div style={{ background: '#111b21', padding: '0.45rem 0.85rem', textAlign: 'center', fontSize: '0.68rem', color: '#8696a0' }}>
                  Live Preview: Rendered with Store Profile Phone ({storeProfile.shopPhone})
                </div>

              </div>

            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 🧪 TEST MODAL */}
      {/* ========================================================================= */}
      {testingItem && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }}>
          <div style={{ width: '95%', maxWidth: '440px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1.5rem', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ color: 'var(--text-primary)', fontSize: '1.1rem', fontWeight: 600, margin: 0 }}>Send Test WhatsApp Message</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>Item: {testingItem.name}</p>
              </div>
              <button onClick={() => setTestingItem(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, marginBottom: '0.35rem' }}>Target WhatsApp Number</label>
                <input
                  type="text"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: '0.85rem', outline: 'none' }}
                />
              </div>

              {testStatus && (
                <div style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: '0.4rem',
                  fontSize: '0.82rem',
                  background: testStatus.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  color: testStatus.type === 'success' ? 'var(--accent-success)' : 'var(--accent-danger)'
                }}>
                  {testStatus.text}
                </div>
              )}

              <div style={{ marginTop: '0.5rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button onClick={() => setTestingItem(null)} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.5rem 1rem', borderRadius: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}>Close</button>
                <button onClick={handleSendTest} disabled={isTesting} style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
                  {isTesting ? 'Sending…' : 'Send Test'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 📥 EXCEL IMPORT MODAL */}
      {/* ========================================================================= */}
      {showImportModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(5px)' }}>
          <div style={{ width: '95%', maxWidth: '580px', maxHeight: '92vh', overflowY: 'auto', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.85rem', padding: '1.75rem', boxShadow: '0 12px 40px rgba(0,0,0,0.5)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: 38, height: 38, borderRadius: '0.6rem', background: 'rgba(34, 197, 94, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#22c55e' }}>
                  <FileSpreadsheet size={22} />
                </div>
                <div>
                  <h3 style={{ color: 'var(--text-primary)', fontSize: '1.15rem', fontWeight: 600, margin: 0 }}>Import Item Smart Messages from Excel</h3>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>Bulk update promotional text and brochures for inventory items</p>
                </div>
              </div>
              <button onClick={handleCloseImportModal} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.2rem' }}>
                <X size={18} />
              </button>
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: isDragOver ? '2px dashed #22c55e' : '2px dashed var(--glass-border)',
                background: isDragOver ? 'rgba(34, 197, 94, 0.08)' : 'var(--bg-secondary)',
                borderRadius: '0.75rem',
                padding: '2rem 1.5rem',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                marginBottom: '1.25rem'
              }}
            >
              <input type="file" ref={fileInputRef} onChange={handleFileSelect} accept=".xlsx, .xls, .csv" style={{ display: 'none' }} />
              <div style={{ width: 46, height: 46, borderRadius: '50%', background: 'rgba(59, 130, 246, 0.12)', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.75rem auto' }}>
                <UploadCloud size={24} />
              </div>
              {importFile ? (
                <div>
                  <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.92rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                    <FileSpreadsheet size={16} color="#22c55e" /> {importFile.name}
                  </div>
                  <div style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem', marginTop: '0.25rem' }}>
                    {(importFile.size / 1024).toFixed(1)} KB • Click or drop another file to replace
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.25rem' }}>Click to choose file or drag &amp; drop Excel spreadsheet</div>
                  <div style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>Supports Microsoft Excel (.xlsx, .xls) and CSV (.csv)</div>
                </div>
              )}
            </div>

            <div style={{ background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', borderRadius: '0.65rem', padding: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>Supported Column Headers:</span>
                <button type="button" onClick={handleExport} style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem', padding: 0 }}>
                  <Download size={13} /> Download Current Catalog Excel
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.76rem' }}>
                <div style={{ padding: '0.4rem 0.6rem', background: 'var(--bg-secondary)', borderRadius: '0.4rem', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontWeight: 700, color: '#22c55e' }}>itemCode</span> or <span style={{ fontWeight: 700 }}>Item Code</span>
                </div>
                <div style={{ padding: '0.4rem 0.6rem', background: 'var(--bg-secondary)', borderRadius: '0.4rem', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontWeight: 700, color: '#3b82f6' }}>name</span> or <span style={{ fontWeight: 700 }}>Item Name</span>
                </div>
                <div style={{ padding: '0.4rem 0.6rem', background: 'var(--bg-secondary)', borderRadius: '0.4rem', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontWeight: 700, color: '#a78bfa' }}>smartMessage</span> or <span style={{ fontWeight: 700 }}>Smart Message</span>
                </div>
                <div style={{ padding: '0.4rem 0.6rem', background: 'var(--bg-secondary)', borderRadius: '0.4rem', border: '1px solid var(--glass-border)' }}>
                  <span style={{ fontWeight: 700, color: '#f59e0b' }}>mediaUrl</span> or <span style={{ fontWeight: 700 }}>Media URL</span>
                </div>
              </div>
            </div>

            {importResult && (
              <div style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.6rem',
                padding: '0.75rem 1rem',
                borderRadius: '0.5rem',
                fontSize: '0.84rem',
                lineHeight: 1.4,
                marginBottom: '1.25rem',
                background: importResult.type === 'success' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                border: importResult.type === 'success' ? '1px solid rgba(34, 197, 94, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)',
                color: importResult.type === 'success' ? '#22c55e' : 'var(--accent-danger)'
              }}>
                {importResult.type === 'success' ? <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} /> : <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} />}
                <div>{importResult.text}</div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button type="button" onClick={handleCloseImportModal} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', padding: '0.55rem 1.15rem', borderRadius: '0.5rem', fontSize: '0.84rem', fontWeight: 500, cursor: 'pointer' }}>
                {importResult?.type === 'success' ? 'Done' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleImportExcel}
                disabled={!importFile || isImporting}
                style={{
                  background: 'var(--accent-primary)',
                  color: '#fff',
                  border: 'none',
                  padding: '0.55rem 1.4rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  cursor: (!importFile || isImporting) ? 'not-allowed' : 'pointer',
                  opacity: (!importFile || isImporting) ? 0.6 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem'
                }}
              >
                {isImporting ? 'Importing Excel…' : <><UploadCloud size={15} /> Upload &amp; Apply</>}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ℹ️ HOW IT WORKS MODAL */}
      {/* ========================================================================= */}
      {showInfo && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }}>
          <div style={{ width: '95%', maxWidth: '540px', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem', padding: '1.5rem', boxShadow: '0 8px 32px rgba(0,0,0,0.4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Info size={20} color="var(--accent-primary)" />
                <h3 style={{ color: 'var(--text-primary)', fontSize: '1.1rem', fontWeight: 600, margin: 0 }}>How Item Smart Messaging Works</h3>
              </div>
              <button onClick={() => setShowInfo(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.85rem', lineHeight: 1.5 }}>
              <p>
                <strong>Item Smart Messaging Studio</strong> automatically delivers customized agronomy instructions, mixing dosages, or PDF brochures when farmers purchase specific inventory items.
              </p>
              
              <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>Rule Cascade Hierarchy:</div>
                <div style={{ fontSize: '0.8rem' }}>
                  1. <strong>Custom Item Rule</strong> (Highest priority - applied to specific item code)<br/>
                  2. <strong>Manufacturer Brand Rule</strong> (Fallback - applied to brand like Bayer, UPL)<br/>
                  3. <strong>Product Group Rule</strong> (Fallback - applied to categories like Weedicide, Insecticide)
                </div>
              </div>

              <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>Automated WhatsApp Dispatch:</div>
                When a sales bill is synchronized from Busy ERP, BusySync resolves all dynamic placeholders ({{customerName}}, {{itemName}}, {{qty}}, {{billNo}}, {{passbookUrl}}) and queues the message safely via WhatsApp.
              </div>
            </div>

            <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowInfo(false)} style={{ background: 'var(--accent-primary)', color: '#fff', border: 'none', padding: '0.5rem 1.25rem', borderRadius: '0.5rem', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>Got It</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default SmartMessaging;

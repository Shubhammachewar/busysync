import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  MessageCircle, X, Send, Copy, Check, FileText, Phone, 
  ExternalLink, Sparkles, CheckCircle2, AlertTriangle, 
  ShieldCheck, Download, Paperclip, CheckCheck, Globe, Calendar,
  Receipt, Eye, QrCode, CreditCard
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import UiTipBanner from '../UiTipBanner';

// ── Overdue Bills / Reminder Templates ──────────────────────────────────────
const STATEMENT_TEMPLATES = {
  FRIENDLY: {
    nameMr: '🌿 सस्नेह आठवण (Friendly)',
    nameHi: '🌿 सौम्य स्मरण (Friendly)',
    nameEn: '🌿 Gentle Reminder',
    textMr: `नमस्कार {{customerName}} जी! 🙏\n\nआपल्या {{storeName}} खात्यावरील खाते उतारा ({{periodText}}):\n• एकूण येणे बाकी रक्कम: *₹{{balance}}*\n{{unpaidSummary}}\n\nआपले डिजिटल पासबुक व खातावही पाहण्यासाठी खालील लिंकवर क्लिक करा:\n👉 {{passbookUrl}}\n\n{{upiSection}}काही विचारणा अथवा खात्याचा मेळ घालावयाचा असल्यास संपर्क साधावा.\nआपला नम्र,\n{{storeName}} 🌾\n📞 {{storePhone}}`,
    textHi: `नमस्कार {{customerName}} जी! 🙏\n\nआपके {{storeName}} खाते का विवरण ({{periodText}}):\n• कुल शेष बकाया राशि: *₹{{balance}}*\n{{unpaidSummary}}\n\nअपना डिजिटल पासबुक व खाता बही देखने हेतु लिंक पर क्लिक करें:\n👉 {{passbookUrl}}\n\n{{upiSection}}किसी भी सहायता अथवा मिलान हेतु संपर्क करें.\nधन्यवाद,\n{{storeName}} 🌾\n📞 {{storePhone}}`,
    textEn: `Hello {{customerName}}! 🙏\n\nThis is a friendly statement regarding your account at {{storeName}} ({{periodText}}):\n• Total Outstanding Balance: *₹{{balance}}*\n{{unpaidSummary}}\n\nYou can access your verified digital passbook and invoices anytime via:\n👉 {{passbookUrl}}\n\n{{upiSection}}For any questions or reconciliation, feel free to contact us.\nWarm regards,\n{{storeName}} 🌾\n📞 {{storePhone}}`
  },
  DETAILED: {
    nameMr: '📋 सविस्तर बिल सूची (Bill Details)',
    nameHi: '📋 विस्तृत बिल सूची (Bill Details)',
    nameEn: '📋 Bill Details List',
    textMr: `प्रति, {{customerName}} जी 🙏\n\n*{{storeName}} - खाते उतारा व थकबाकी तपशील:*\n• कालावधी: {{periodText}}\n• एकूण बाकी रक्कम: *₹{{balance}}*\n{{billList}}\n\nआपले डिजिटल पासबुक व सर्व बिलांची प्रत डाउनलोड करा:\n👉 {{passbookUrl}}\n\n{{upiSection}}कृपया उर्वरित रकमेचा भरणा लवकरात लवकर करावा ही नम्र विनंती.\nहेल्पलाइन: {{storePhone}} 🌾`,
    textHi: `प्रति, {{customerName}} जी 🙏\n\n*{{storeName}} - खाता विवरण व बकाया सूची:*\n• अवधि: {{periodText}}\n• कुल बकाया राशि: *₹{{balance}}*\n{{billList}}\n\nडिजिटल पासबुक व बिल रसीद डाउनलोड करने हेतु:\n👉 {{passbookUrl}}\n\n{{upiSection}}कृपया बकाया राशि का भुगतान शीघ्रातिशीघ्र करें.\nहेल्पलाइन: {{storePhone}} 🌾`,
    textEn: `Dear {{customerName}}, 🙏\n\n*{{storeName}} - Official Statement of Account:*\n• Period: {{periodText}}\n• Total Outstanding Due: *₹{{balance}}*\n{{billList}}\n\nAccess your invoices and digital passbook here:\n👉 {{passbookUrl}}\n\n{{upiSection}}Kindly arrange for the settlement at your earliest convenience.\nHelpline: {{storePhone}} 🌾`
  },
  URGENT: {
    nameMr: '🚨 तातडीची सूचना (Urgent Overdue)',
    nameHi: '🚨 अति आवश्यक सूचना (Urgent)',
    nameEn: '🚨 Overdue Notice',
    textMr: `अत्यंत महत्त्वाचे: {{customerName}} जी! ⚠️\n\nआपल्या {{storeName}} खात्यावरील *₹{{balance}}* ची थकबाकी मुदत उलटून गेली आहे.\n• कालावधी: {{periodText}}\n{{unpaidSummary}}\n\nपुढील सेवा व खरेदी सुरळीत राहण्यासाठी कृपया थकबाकी रक्कम तातडीने जमा करावी.\n👉 पासबुक लिंक: {{passbookUrl}}\n\n{{upiSection}}अधिक माहितीसाठी त्वरित संपर्क करा: {{storePhone}}\n{{storeName}}`,
    textHi: `अति आवश्यक: {{customerName}} जी! ⚠️\n\nआपके {{storeName}} खाते में *₹{{balance}}* की बकाया राशि की समयावधि समाप्त हो चुकी है.\n• अवधि: {{periodText}}\n{{unpaidSummary}}\n\nनिरंतर सेवा व आपूर्ति बनाए रखने हेतु कृपया तुरंत भुगतान करें.\n👉 पासबुक लिंक: {{passbookUrl}}\n\n{{upiSection}}संपर्क सूत्र: {{storePhone}}\n{{storeName}}`,
    textEn: `Important Notice: {{customerName}} ⚠️\n\nYour account balance of *₹{{balance}}* with {{storeName}} is currently overdue beyond credit terms.\n• Scope: {{periodText}}\n{{unpaidSummary}}\n\nTo ensure uninterrupted supplies and services, please settle the outstanding balance promptly.\n👉 Passbook Link: {{passbookUrl}}\n\n{{upiSection}}For assistance, please call immediately: {{storePhone}}\n{{storeName}}`
  }
};

// ── Detailed Ledger Templates (Line-by-line Dr/Cr & Opening/Closing Balances) ──
const LEDGER_TEMPLATES = {
  LEDGER_DETAILED: {
    nameMr: '📋 अधिकृत सविस्तर खातेवही (Detailed Ledger)',
    nameHi: '📋 विस्तृत खाता बही (Detailed Ledger)',
    nameEn: '📋 Detailed Ledger Statement',
    textMr: `प्रति, *{{customerName}} जी* 🙏\n\n*{{storeName}}* - अधिकृत सविस्तर खातेवही उतारा (Detailed Ledger):\n━━━━━━━━━━━━━━━━━━━━━━━━━━\n• कालावधी: {{periodText}}\n• प्रारंभिक शिल्लक: *₹{{openingBal}}*\n• एकूण खरेदी/नावे (Dr): *₹{{totalDebit}}*\n• एकूण भरणा/जमा (Cr): *₹{{totalCredit}}*\n━━━━━━━━━━━━━━━━━━━━━━━━━━\n💰 *अंतिम शिल्लक बाकी: ₹{{closingBal}}*\n\n📋 *मुख्य व्यवहार सारांश (Recent Transactions):*\n{{ledgerRowsSummary}}\n\n📄 सविस्तर खातावही PDF सोबत जोडली आहे.\n📱 डिजिटल पासबुक: 👉 {{passbookUrl}}\n\n{{upiSection}}काही तफावत असल्यास कृपया संपर्क साधावा.\n*{{storeName}}* 🌾\n📞 {{storePhone}}`,
    textHi: `प्रति, *{{customerName}} जी* 🙏\n\n*{{storeName}}* - आधिकारिक विस्तृत खाता बही (Detailed Ledger):\n━━━━━━━━━━━━━━━━━━━━━━━━━━\n• अवधि: {{periodText}}\n• प्रारंभिक शेष: *₹{{openingBal}}*\n• कुल नामे/बिक्री (Dr): *₹{{totalDebit}}*\n• कुल जमा/भुगतान (Cr): *₹{{totalCredit}}*\n━━━━━━━━━━━━━━━━━━━━━━━━━━\n💰 *अंतिम देय शेष राशि: ₹{{closingBal}}*\n\n📋 *लेनदेन सारांश (Recent Transactions):*\n{{ledgerRowsSummary}}\n\n📄 विस्तृत खाता बही PDF संलग्न है.\n📱 डिजिटल पासबुक: 👉 {{passbookUrl}}\n\n{{upiSection}}किसी भी मिलान हेतु संपर्क करें.\n*{{storeName}}* 🌾\n📞 {{storePhone}}`,
    textEn: `Dear *{{customerName}}*, 🙏\n\n*{{storeName}}* - Official Detailed Ledger Statement:\n━━━━━━━━━━━━━━━━━━━━━━━━━━\n• Period: {{periodText}}\n• Opening Balance: *₹{{openingBal}}*\n• Total Billed/Debit (Dr): *₹{{totalDebit}}*\n• Total Receipts/Credit (Cr): *₹{{totalCredit}}*\n━━━━━━━━━━━━━━━━━━━━━━━━━━\n💰 *Closing Balance Due: ₹{{closingBal}}*\n\n📋 *Recent Transactions Summary:*\n{{ledgerRowsSummary}}\n\n📄 Detailed vector ledger PDF is attached.\n📱 Verified digital passbook: 👉 {{passbookUrl}}\n\n{{upiSection}}Please feel free to reach out for reconciliation.\nWarm regards,\n*{{storeName}}* 🌾\n📞 {{storePhone}}`
  },
  LEDGER_CONFIRMATION: {
    nameMr: '⚖️ शिल्लक मेळ पुष्टी (Balance Confirmation)',
    nameHi: '⚖️ शेष राशि पुष्टि (Balance Confirmation)',
    nameEn: '⚖️ Balance Confirmation',
    textMr: `सस्नेह नमस्कार *{{customerName}} जी* 🙏\n\n*{{storeName}}* - खाते शिल्लक मेळ व पडताळणी:\n━━━━━━━━━━━━━━━━━━━━━━━━━━\nआमच्या खात्यानुसार {{periodText}} अखेर आपले येणे बाकी *₹{{closingBal}}* आहे.\n\n• प्रारंभिक शिल्लक: ₹{{openingBal}}\n• एकूण खरेदी (Dr): ₹{{totalDebit}}\n• एकूण जमा रक्कम (Cr): ₹{{totalCredit}}\n• *अंतिम बाकी शिल्लक: ₹{{closingBal}}*\n━━━━━━━━━━━━━━━━━━━━━━━━━━\nकृपया सोबत जोडलेली सविस्तर खातेवही तपासून घ्यावी. काही तफावत असल्यास ३ दिवसांत संपर्क साधावा.\n\n👉 पासबुक लिंक: {{passbookUrl}}\n{{upiSection}}आपला स्नेही,\n*{{storeName}}* 🌾\n📞 {{storePhone}}`,
    textHi: `सादर नमस्कार *{{customerName}} जी* 🙏\n\n*{{storeName}}* - खाता शेष राशि मिलान पुष्टि (Balance Confirmation):\n━━━━━━━━━━━━━━━━━━━━━━━━━━\nहमारे बही-खातों के अनुसार {{periodText}} समाप्ति पर आपकी बकाया देय राशि *₹{{closingBal}}* है.\n\n• प्रारंभिक शेष: ₹{{openingBal}}\n• कुल बिक्री (Dr): ₹{{totalDebit}}\n• कुल भुगतान प्राप्त (Cr): ₹{{totalCredit}}\n• *अंतिम देय शेष: ₹{{closingBal}}*\n━━━━━━━━━━━━━━━━━━━━━━━━━━\nकृपया संलग्न विस्तृत खाता बही का मिलान कर लें. किसी भी अंतर हेतु ३ दिनों में सूचित करें.\n\n👉 पासबुक लिंक: {{passbookUrl}}\n{{upiSection}}सादर धन्यवाद,\n*{{storeName}}* 🌾\n📞 {{storePhone}}`,
    textEn: `Dear *{{customerName}}*, 🙏\n\n*{{storeName}}* - Ledger Balance Confirmation Notice:\n━━━━━━━━━━━━━━━━━━━━━━━━━━\nAs per our books of accounts, your outstanding balance as of {{periodText}} stands at *₹{{closingBal}}*.\n\n• Opening Balance: ₹{{openingBal}}\n• Total Debits (Dr): ₹{{totalDebit}}\n• Total Credits (Cr): ₹{{totalCredit}}\n• *Net Closing Balance Due: ₹{{closingBal}}*\n━━━━━━━━━━━━━━━━━━━━━━━━━━\nKindly review the attached line-by-line detailed ledger statement. Please inform us within 3 days in case of discrepancies.\n\n👉 Passbook Link: {{passbookUrl}}\n{{upiSection}}Best regards,\n*{{storeName}}* 🌾\n📞 {{storePhone}}`
  },
  LEDGER_GENTLE: {
    nameMr: '🌿 सौम्य खाते उतारा (Gentle Summary)',
    nameHi: '🌿 सौम्य खाता विवरण (Gentle Summary)',
    nameEn: '🌿 Gentle Ledger Summary',
    textMr: `नमस्कार *{{customerName}} जी* 🙏\n\nआपल्या *{{storeName}}* खात्यावरील चालू कालावधीचा ({{periodText}}) खाते उतारा:\n• एकूण खरेदी (Dr): *₹{{totalDebit}}*\n• एकूण जमा भरणा (Cr): *₹{{totalCredit}}*\n• *चालू येणे बाकी: ₹{{closingBal}}*\n\nसोबत अधिकृत सविस्तर खातावही PDF जोडली आहे.\n👉 डिजिटल पासबुक: {{passbookUrl}}\n\n{{upiSection}}धन्यवाद!\n*{{storeName}}* 🌾\n📞 {{storePhone}}`,
    textHi: `नमस्कार *{{customerName}} जी* 🙏\n\nआपके *{{storeName}}* खाते का चालू अवधि ({{periodText}}) का खाता सारांश:\n• कुल खरीद/नामे: *₹{{totalDebit}}*\n• कुल भुगतान जमा: *₹{{totalCredit}}*\n• *चालू बकाया राशि: ₹{{closingBal}}*\n\nसाथ में आधिकारिक विस्तृत खाता बही PDF संलग्न है.\n👉 डिजिटल पासबुक: {{passbookUrl}}\n\n{{upiSection}}सधन्यवाद,\n*{{storeName}}* 🌾\n📞 {{storePhone}}`,
    textEn: `Hello *{{customerName}}*! 🙏\n\nSharing your account statement summary for {{periodText}} with *{{storeName}}*:\n• Total Billed (Dr): *₹{{totalDebit}}*\n• Total Paid (Cr): *₹{{totalCredit}}*\n• *Current Balance Due: ₹{{closingBal}}*\n\nOfficial detailed ledger PDF is attached.\n👉 Passbook: {{passbookUrl}}\n\n{{upiSection}}Warm regards,\n*{{storeName}}* 🌾\n📞 {{storePhone}}`
  }
};

const PartyWhatsAppModal = ({
  isOpen,
  onClose,
  data,
  initialBill = null,
  initialBills = null,
  initialMode = 'STATEMENT', // 'STATEMENT' | 'DETAILED_LEDGER'
  onSendPdf,
  isSendingPdf = false
}) => {
  const { language: globalLang, setLanguage: setGlobalLang } = useLanguage();

  // Mode: 'STATEMENT' (Bill Reminders & Unpaid) vs 'DETAILED_LEDGER' (Official Line-by-Line Ledger)
  const [modalMode, setModalMode] = useState(initialMode || 'STATEMENT');

  // Selected Template inside active mode
  const [selectedTemplate, setSelectedTemplate] = useState(() => {
    return initialMode === 'DETAILED_LEDGER' ? 'LEDGER_DETAILED' : 'FRIENDLY';
  });

  const [lang, setLang] = useState(() => (globalLang ? globalLang.toUpperCase() : 'MR'));
  const [phone, setPhone] = useState('');
  const [customMessage, setCustomMessage] = useState('');
  const [includePdf, setIncludePdf] = useState(true);
  const [includeItems, setIncludeItems] = useState(true);
  const [includeUpi, setIncludeUpi] = useState(true);
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef(null);

  // Normalize initial bills (support both initialBill and initialBills array)
  const billsList = useMemo(() => {
    if (Array.isArray(initialBills) && initialBills.length > 0) return initialBills;
    if (initialBill) return [initialBill];
    return [];
  }, [initialBills, initialBill]);

  // Statement Duration Selector: 'SELECTED_BILLS' | 'THIS_MONTH' | 'LAST_30_DAYS' | 'THIS_FY' | 'ALL_TIME'
  const [statementScope, setStatementScope] = useState(() => {
    return billsList.length > 0 ? 'SELECTED_BILLS' : 'THIS_FY';
  });

  // Re-sync mode and scope when initialMode or billsList changes
  useEffect(() => {
    if (initialMode) {
      setModalMode(initialMode);
      setSelectedTemplate(initialMode === 'DETAILED_LEDGER' ? 'LEDGER_DETAILED' : 'FRIENDLY');
    }
  }, [initialMode]);

  useEffect(() => {
    if (billsList.length > 0) {
      setStatementScope('SELECTED_BILLS');
      setModalMode('STATEMENT');
    } else if (modalMode === 'DETAILED_LEDGER' && statementScope === 'SELECTED_BILLS') {
      setStatementScope('THIS_FY');
    }
  }, [billsList, modalMode]);

  // Sync with global language changes
  useEffect(() => {
    if (globalLang) {
      setLang(globalLang.toUpperCase());
    }
  }, [globalLang]);

  const handleLangChange = (newLang) => {
    setLang(newLang);
    setGlobalLang(newLang.toLowerCase());
  };

  const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);

  const { selectedCompany } = useAuth();
  const storeName = data?.storeProfile?.shopName || selectedCompany?.name || 'Our Store';
  const storePhone = data?.storeProfile?.shopPhone || selectedCompany?.phone || '';
  const customerName = data?.account?.name || 'Customer';
  const rawBalance = data?.kpis?.amountReceivable || 0;
  const unpaidBills = data?.unpaidBills || [];

  // Handle Escape key to close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Initialize phone when modal opens
  useEffect(() => {
    if (data?.account) {
      const clean = (data.account.cleanPhone || data.account.mobileNo || '').replace(/\D/g, '').slice(-10);
      setPhone(clean);
    }
  }, [data]);

  // Compute active balance based on selected scope
  const activeBalance = useMemo(() => {
    if (modalMode === 'STATEMENT' && statementScope === 'SELECTED_BILLS' && billsList.length > 0) {
      return billsList.reduce((sum, b) => sum + (b.pendingAmount || 0), 0);
    }
    return rawBalance;
  }, [modalMode, statementScope, billsList, rawBalance]);

  const balanceStr = fmt(activeBalance).replace('₹', '').trim();
  const passbookUrl = useMemo(() => {
    let pUrl = data?.account?.passbookUrl;
    // Base public URL for live customer passbooks (strictly never localhost)
    const liveBase = (data?.account?.passbookBaseUrl || 'https://passbook.busysync.in').replace(/\/+$/, '');

    if (pUrl && !pUrl.includes('/api/adv/party-ledger-html')) {
      if (pUrl.startsWith('http') && !pUrl.includes('localhost') && !pUrl.includes('127.0.0.1')) {
        return pUrl;
      }
      const cleanPath = pUrl.replace(/^https?:\/\/[^/]+/, '');
      return `${liveBase}${cleanPath.startsWith('/') ? '' : '/'}${cleanPath}`;
    }
    if (data?.account?.passbookToken) {
      return `${liveBase}/p/${data.account.passbookToken}`;
    }
    const clean = (data?.account?.cleanPhone || data?.account?.mobileNo || '').replace(/\D/g, '').slice(-10);
    if (clean && clean.length === 10) {
      return `${liveBase}/p/${clean}`;
    }
    if (data?.account?.masterCode) {
      return `${liveBase}/p?acc=${encodeURIComponent(data.account.masterCode)}`;
    }
    return `${liveBase}/p`;
  }, [data?.account?.passbookUrl, data?.account?.passbookBaseUrl, data?.account?.passbookToken, data?.account?.cleanPhone, data?.account?.mobileNo, data?.account?.masterCode]);

  // Human-readable Period Scope Text
  const periodText = useMemo(() => {
    if (statementScope === 'SELECTED_BILLS' && billsList.length > 0) {
      return lang === 'MR' 
        ? `निवडलेली ${billsList.length} थकीत बिले` 
        : lang === 'HI' 
        ? `चयनित ${billsList.length} बकाया बिल` 
        : `${billsList.length} Selected Overdue Bills`;
    }
    if (statementScope === 'THIS_MONTH') {
      const monthName = new Date().toLocaleString(lang === 'MR' ? 'mr-IN' : lang === 'HI' ? 'hi-IN' : 'en-IN', { month: 'long', year: 'numeric' });
      return lang === 'MR' 
        ? `चालू महिना (${monthName})` 
        : lang === 'HI' 
        ? `चालू माह (${monthName})` 
        : `This Month (${monthName})`;
    }
    if (statementScope === 'LAST_30_DAYS') {
      return lang === 'MR' ? 'मागील ३० दिवस' : lang === 'HI' ? 'पिछले 30 दिन' : 'Last 30 Days';
    }
    if (statementScope === 'THIS_FY') {
      return lang === 'MR' ? 'चालू आर्थिक वर्ष' : lang === 'HI' ? 'चालू वित्त वर्ष' : 'Current Financial Year';
    }
    return lang === 'MR' ? 'संपूर्ण खातेवही' : lang === 'HI' ? 'पूरा खाता विवरण' : 'All-Time Ledger';
  }, [statementScope, billsList, lang]);

  // Construct unpaid bills text snippets
  const { unpaidSummary, billList } = useMemo(() => {
    if (statementScope === 'SELECTED_BILLS' && billsList.length > 0) {
      const summaryText = lang === 'MR'
        ? `• निवडलेली थकबाकी बिले: *${billsList.length} नग* (एकूण: *₹${balanceStr}*)`
        : lang === 'HI'
        ? `• चयनित बकाया बिल: *${billsList.length}* (कुल: *₹${balanceStr}*)`
        : `• Selected Pending Bills: *${billsList.length}* (Total: *₹${balanceStr}*)`;

      const formattedBills = billsList.map(b => {
        const dateStr = new Date(b.date).toLocaleDateString('en-IN');
        const overdueText = b.daysOverdue > 0 ? ` (${b.daysOverdue}d Overdue)` : '';
        return `• #${b.vchNo} (${dateStr}) : *₹${fmt(b.pendingAmount).replace('₹', '').trim()}*${overdueText}`;
      }).join('\n');

      return {
        unpaidSummary: summaryText,
        billList: formattedBills
      };
    }

    if (unpaidBills.length === 0) {
      return {
        unpaidSummary: lang === 'MR' ? '• सद्यस्थितीत सर्व बिले पूर्ण भरलेली आहेत.' : lang === 'HI' ? '• वर्तमान में सभी बिल पूरी तरह चुकता हैं।' : '• All sales invoices are fully settled.',
        billList: lang === 'MR' ? '• कोणतीही थकबाकी बिले प्रलंबित नाहीत.' : lang === 'HI' ? '• कोई बकाया बिल लंबित नहीं है।' : '• No pending overdue bills.'
      };
    }

    const summaryText = lang === 'MR'
      ? `• एकूण थकबाकी बिले: *${unpaidBills.length} नग*`
      : lang === 'HI'
      ? `• कुल बकाया बिल: *${unpaidBills.length}*`
      : `• Total Pending Bills: *${unpaidBills.length}*`;

    const topBills = unpaidBills.slice(0, 4).map(b => {
      const dateStr = new Date(b.date).toLocaleDateString('en-IN');
      const overdueText = b.daysOverdue > 0 ? ` (${b.daysOverdue}d Overdue)` : '';
      return `• #${b.vchNo} (${dateStr}) : *₹${fmt(b.pendingAmount).replace('₹', '').trim()}*${overdueText}`;
    }).join('\n');

    const extraCount = unpaidBills.length > 4 
      ? `\n_... (अधिक ${unpaidBills.length - 4} बिले सोबत जोडलेल्या PDF मध्ये पहा)_`
      : '';

    return {
      unpaidSummary: summaryText,
      billList: topBills + extraCount
    };
  }, [unpaidBills, billsList, statementScope, balanceStr, lang]);

  // 🌟 Detailed Ledger Calculations: Opening, Debits, Credits, Closing & Row Snippets 🌟
  const ledgerMetrics = useMemo(() => {
    const timeline = data?.timeline || [];
    const now = new Date();
    let filtered = timeline;

    if (statementScope === 'THIS_MONTH') {
      const curMonth = now.getMonth();
      const curYear = now.getFullYear();
      filtered = timeline.filter(t => {
        if (!t.date) return false;
        const d = new Date(t.date);
        return d.getMonth() === curMonth && d.getFullYear() === curYear;
      });
    } else if (statementScope === 'LAST_30_DAYS') {
      const cutoff = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000));
      filtered = timeline.filter(t => t.date && new Date(t.date) >= cutoff);
    } else if (statementScope === 'THIS_FY') {
      const curYear = now.getFullYear();
      const fyStart = now.getMonth() >= 3 
        ? new Date(curYear, 3, 1) 
        : new Date(curYear - 1, 3, 1);
      filtered = timeline.filter(t => t.date && new Date(t.date) >= fyStart);
    }

    if (!filtered.length && timeline.length) {
      filtered = timeline.slice(0, 15);
    }

    const periodDebit = filtered.reduce((s, t) => s + (Number(t.debit) || 0), 0);
    const periodCredit = filtered.reduce((s, t) => s + (Number(t.credit) || 0), 0);
    const closingBal = activeBalance;
    const openingBal = Math.max(0, closingBal - periodDebit + periodCredit);

    // Format top 5 recent vouchers for message with item details
    const topVouchers = filtered.slice(0, 5).map(v => {
      const d = v.date ? new Date(v.date).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit' }) : '';
      const vch = v.vchNo ? `#${v.vchNo}` : '';
      const typeLabel = v.type ? v.type.charAt(0) + v.type.slice(1).toLowerCase().replace('_', ' ') : 'Vch';
      const drText = v.debit > 0 ? `+₹${fmt(v.debit).replace('₹', '').trim()}` : '';
      const crText = v.credit > 0 ? `-₹${fmt(v.credit).replace('₹', '').trim()}` : '';
      const amtPart = drText || crText || `₹${fmt(v.balance).replace('₹', '').trim()}`;

      let itemSnippet = '';
      if (Array.isArray(v.items) && v.items.length > 0) {
        const itemNames = v.items.slice(0, 3).map(it => {
          const itName = it.itemName || it.name || 'Product';
          const qtyStr = it.qty ? ` (${it.qty})` : '';
          return `${itName}${qtyStr}`;
        }).join(', ');
        const extra = v.items.length > 3 ? ` +${v.items.length - 3} more` : '';
        itemSnippet = `\n  📦 _${itemNames}${extra}_`;
      }

      return `• ${d} ${typeLabel} ${vch}: *${amtPart}*${itemSnippet}`;
    }).join('\n');

    const extraCount = filtered.length > 5 
      ? `\n_... (अधिक ${filtered.length - 5} नोंदी सोबत जोडलेल्या PDF मध्ये समाविष्ट)_` 
      : '';

    return {
      openingBal,
      totalDebit: periodDebit,
      totalCredit: periodCredit,
      closingBal,
      ledgerRowsSummary: topVouchers + extraCount
    };
  }, [data?.timeline, activeBalance, statementScope]);

  // 1-Tap UPI Deep Link Generation
  const upiId = (data?.storeProfile?.upiId || '').trim();
  const upiSection = useMemo(() => {
    if (!includeUpi || activeBalance <= 0 || !upiId) return '';
    const cleanUpi = upiId.trim();
    const cleanShop = storeName.replace(/[^a-zA-Z0-9 ]/g, '').trim();
    const upiLink = `upi://pay?pa=${cleanUpi}&pn=${encodeURIComponent(cleanShop)}&am=${Math.round(activeBalance)}&cu=INR&tn=${encodeURIComponent(customerName.slice(0, 20) + ' Ledger Settlement')}`;
    
    if (lang === 'MR') {
      return `💳 *1-Tap UPI द्वारे लगेच पेमेंट करा (PhonePe/GPay/Paytm):*\n👉 ${upiLink}\n\n`;
    }
    if (lang === 'HI') {
      return `💳 *1-टैप UPI से तुरंत भुगतान करें (PhonePe/GPay/Paytm):*\n👉 ${upiLink}\n\n`;
    }
    return `💳 *1-Tap Quick UPI Settlement (PhonePe / GPay / Paytm):*\n👉 ${upiLink}\n\n`;
  }, [includeUpi, activeBalance, upiId, storeName, customerName, lang]);

  // Generate template message text based on active mode
  useEffect(() => {
    let generated = '';

    if (modalMode === 'DETAILED_LEDGER') {
      const tmplObj = LEDGER_TEMPLATES[selectedTemplate] || LEDGER_TEMPLATES.LEDGER_DETAILED;
      const rawTemplate = lang === 'MR' ? tmplObj.textMr : lang === 'HI' ? tmplObj.textHi : tmplObj.textEn;

      generated = rawTemplate
        .replace(/{{customerName}}/g, customerName)
        .replace(/{{storeName}}/g, storeName)
        .replace(/{{storePhone}}/g, storePhone)
        .replace(/{{balance}}/g, balanceStr)
        .replace(/{{periodText}}/g, periodText)
        .replace(/{{passbookUrl}}/g, passbookUrl)
        .replace(/{{openingBal}}/g, fmt(ledgerMetrics.openingBal).replace('₹', '').trim())
        .replace(/{{totalDebit}}/g, fmt(ledgerMetrics.totalDebit).replace('₹', '').trim())
        .replace(/{{totalCredit}}/g, fmt(ledgerMetrics.totalCredit).replace('₹', '').trim())
        .replace(/{{closingBal}}/g, fmt(ledgerMetrics.closingBal).replace('₹', '').trim())
        .replace(/{{ledgerRowsSummary}}/g, ledgerMetrics.ledgerRowsSummary)
        .replace(/{{upiSection}}/g, upiSection);
    } else {
      const tmplObj = STATEMENT_TEMPLATES[selectedTemplate] || STATEMENT_TEMPLATES.FRIENDLY;
      const rawTemplate = lang === 'MR' ? tmplObj.textMr : lang === 'HI' ? tmplObj.textHi : tmplObj.textEn;

      generated = rawTemplate
        .replace(/{{customerName}}/g, customerName)
        .replace(/{{storeName}}/g, storeName)
        .replace(/{{storePhone}}/g, storePhone)
        .replace(/{{balance}}/g, balanceStr)
        .replace(/{{periodText}}/g, periodText)
        .replace(/{{passbookUrl}}/g, passbookUrl)
        .replace(/{{unpaidSummary}}/g, unpaidSummary)
        .replace(/{{billList}}/g, billList)
        .replace(/{{upiSection}}/g, upiSection);
    }

    setCustomMessage(generated);
  }, [
    modalMode, selectedTemplate, lang, customerName, storeName, storePhone,
    balanceStr, periodText, passbookUrl, unpaidSummary, billList, ledgerMetrics, upiSection
  ]);

  // PDF Document File Name matching the selected mode & scope
  const pdfFileName = useMemo(() => {
    const safeName = customerName.replace(/[^a-zA-Z0-9_-]/g, '_');
    if (modalMode === 'DETAILED_LEDGER') {
      return `${safeName}_${includeItems ? 'Detailed_Itemized' : 'Simple'}_Ledger_${statementScope}.pdf`;
    }
    if (statementScope === 'SELECTED_BILLS') return `${safeName}_Selected_Bills_Reminder.pdf`;
    if (statementScope === 'THIS_MONTH') return `${safeName}_ThisMonth_Statement.pdf`;
    if (statementScope === 'LAST_30_DAYS') return `${safeName}_30Days_Statement.pdf`;
    if (statementScope === 'THIS_FY') return `${safeName}_FY_Statement.pdf`;
    return `${safeName}_Full_Ledger_Statement.pdf`;
  }, [modalMode, statementScope, customerName, includeItems]);

  if (!isOpen) return null;

  // Insert tag helper
  const insertTag = (tag) => {
    setCustomMessage(prev => {
      if (!textareaRef.current) return prev + ' ' + tag;
      const start = textareaRef.current.selectionStart || prev.length;
      const end = textareaRef.current.selectionEnd || prev.length;
      return prev.substring(0, start) + tag + prev.substring(end);
    });
  };

  // 1-Tap WhatsApp Web/App launcher
  const handleLaunchWhatsApp = () => {
    const cleanDigits = phone.replace(/\D/g, '').slice(-10);
    if (!cleanDigits) {
      toast.error('Please enter a valid 10-digit customer mobile number');
      return;
    }
    const url = `https://wa.me/91${cleanDigits}?text=${encodeURIComponent(customMessage)}`;
    window.open(url, '_blank');
    toast.success('Opening WhatsApp chat…');
  };

  // 1-Tap PDF Preview in new tab
  const handlePreviewPdf = () => {
    const code = data?.account?.masterCode || data?.account?.id;
    if (!code) {
      toast.error('No account master code available to preview PDF');
      return;
    }
    const pdfUrl = `/api/dashboards/party-ledger/pdf?accountCode=${encodeURIComponent(code)}&includeItems=${includeItems ? 'true' : 'false'}`;
    window.open(pdfUrl, '_blank');
  };

  // Copy message text
  const handleCopyMessage = () => {
    navigator.clipboard.writeText(customMessage);
    setCopied(true);
    toast.success('Message copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  // Format preview for WhatsApp bubble (*bold* and _italic_)
  const renderFormattedBubble = (text) => {
    if (!text) return null;
    return text.split('\n').map((line, idx) => {
      let parsed = line.replace(/\*(.*?)\*/g, '<strong style="color: #fff; font-weight: 700;">$1</strong>');
      parsed = parsed.replace(/_(.*?)_/g, '<em style="color: #d1fae5;">$1</em>');
      return (
        <span key={idx} style={{ display: 'block', minHeight: '1.25em' }}>
          <span dangerouslySetInnerHTML={{ __html: parsed }} />
        </span>
      );
    });
  };

  // Scope Options for Statement Duration Selector
  const scopeOptions = [
    ...(modalMode === 'STATEMENT' && billsList.length > 0 ? [{
      id: 'SELECTED_BILLS',
      label: lang === 'MR' ? `🧾 निवडलेली बिले (${billsList.length})` : lang === 'HI' ? `🧾 चयनित बिल (${billsList.length})` : `🧾 Selected Bills (${billsList.length})`
    }] : []),
    {
      id: 'THIS_MONTH',
      label: lang === 'MR' ? '📅 चालू महिना' : lang === 'HI' ? '📅 इस महीने' : '📅 This Month'
    },
    {
      id: 'LAST_30_DAYS',
      label: lang === 'MR' ? '📅 ३० दिवस' : lang === 'HI' ? '📅 30 दिन' : '📅 30 Days'
    },
    {
      id: 'THIS_FY',
      label: lang === 'MR' ? '📅 चालू आर्थिक वर्ष' : lang === 'HI' ? '📅 चालू वित्त वर्ष' : '📅 This FY'
    },
    {
      id: 'ALL_TIME',
      label: lang === 'MR' ? '📚 संपूर्ण खातेवही' : lang === 'HI' ? '📚 पूरा खाता' : '📚 Full Ledger'
    }
  ];

  return (
    <div 
      style={{ 
        position: 'fixed', 
        inset: 0, 
        background: 'rgba(0,0,0,0.82)', 
        zIndex: 1000, 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        padding: '1rem',
        backdropFilter: 'blur(6px)'
      }}
      onClick={onClose}
    >
      <div 
        style={{ 
          width: '100%', 
          maxWidth: '1060px', 
          maxHeight: '94vh', 
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-primary)', 
          border: '1px solid var(--border-strong)', 
          borderRadius: 'var(--radius-xl)', 
          boxShadow: 'var(--shadow-lg)', 
          overflow: 'hidden'
        }}
        onClick={e => e.stopPropagation()}
      >
        
        {/* ========================================================================= */}
        {/* 🌟 MODAL TOP HEADER BAR 🌟 */}
        {/* ========================================================================= */}
        <div style={{
          padding: '1rem 1.5rem',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'linear-gradient(90deg, rgba(37, 211, 102, 0.12) 0%, rgba(37, 99, 235, 0.08) 100%)',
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
              background: modalMode === 'DETAILED_LEDGER' 
                ? 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)' 
                : 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: modalMode === 'DETAILED_LEDGER' 
                ? '0 4px 14px rgba(59, 130, 246, 0.35)' 
                : '0 4px 14px rgba(37, 211, 102, 0.35)',
              flexShrink: 0
            }}>
              {modalMode === 'DETAILED_LEDGER' ? <FileText size={22} /> : <MessageCircle size={22} />}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {modalMode === 'DETAILED_LEDGER' 
                    ? (lang === 'MR' ? 'सविस्तर खातेवही पाठवा (WhatsApp)' : lang === 'HI' ? 'विस्तृत खाता विवरण भेजें (WhatsApp)' : 'Send Detailed Ledger via WhatsApp')
                    : (lang === 'MR' ? 'थकबाकी बिल आठवण पाठवा' : lang === 'HI' ? 'बकाया बिल स्मरण भेजें' : 'Send WhatsApp Statement & Dues')}
                </h2>
                <span className="badge badge-green" style={{ fontSize: '0.74rem', padding: '0.2rem 0.6rem' }}>
                  {customerName}
                </span>
                {billsList.length > 0 && modalMode === 'STATEMENT' && (
                  <span className="badge badge-blue" style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem' }}>
                    {billsList.length} Bills Selected
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.2rem', fontSize: '0.78rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                <span>Balance Due: <strong style={{ color: 'var(--accent-danger)' }}>{fmt(activeBalance)}</strong></span>
                <span>&bull;</span>
                <span>Period: <strong>{periodText.replace(/\*/g, '')}</strong></span>
                <span>&bull;</span>
                <span>Sender: <strong>{storeName}</strong></span>
              </div>
            </div>
          </div>

          <button 
            type="button"
            onClick={onClose} 
            className="modal-close"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* ========================================================================= */}
        {/* 🌟 2-COLUMN MODAL BODY (LEFT: COMPOSER, RIGHT: LIVE WHATSAPP BUBBLE) 🌟 */}
        {/* ========================================================================= */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.25fr) minmax(360px, 1fr)',
          overflowY: 'auto',
          flex: 1,
          padding: '1.25rem 1.5rem',
          gap: '1.25rem',
          background: 'var(--bg-primary)'
        }}>

          {/* ------------------------------------------------------------- */}
          {/* LEFT COLUMN: MESSAGE COMPOSER & PRESET CONTROLS */}
          {/* ------------------------------------------------------------- */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            
            {/* 📑 MODE SWITCHER: BILL REMINDER vs DETAILED LEDGER */}
            <div style={{
              display: 'flex',
              gap: '0.35rem',
              background: 'var(--bg-tertiary)',
              padding: '4px',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-subtle)'
            }}>
              <button
                type="button"
                onClick={() => {
                  setModalMode('STATEMENT');
                  setSelectedTemplate('FRIENDLY');
                }}
                style={{
                  flex: 1,
                  padding: '0.5rem 0.85rem',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  background: modalMode === 'STATEMENT' ? 'var(--bg-secondary)' : 'transparent',
                  color: modalMode === 'STATEMENT' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  boxShadow: modalMode === 'STATEMENT' ? 'var(--shadow-sm)' : 'none',
                  transition: 'all var(--transition-fast)'
                }}
              >
                <Receipt size={15} />
                {lang === 'MR' ? '🧾 थकबाकी बिल आठवण' : lang === 'HI' ? '🧾 बकाया बिल स्मरण' : '🧾 Bill Reminder & Dues'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setModalMode('DETAILED_LEDGER');
                  setSelectedTemplate('LEDGER_DETAILED');
                  if (statementScope === 'SELECTED_BILLS') setStatementScope('THIS_FY');
                }}
                style={{
                  flex: 1,
                  padding: '0.5rem 0.85rem',
                  borderRadius: 'var(--radius-md)',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  background: modalMode === 'DETAILED_LEDGER' ? 'var(--bg-secondary)' : 'transparent',
                  color: modalMode === 'DETAILED_LEDGER' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  boxShadow: modalMode === 'DETAILED_LEDGER' ? 'var(--shadow-sm)' : 'none',
                  transition: 'all var(--transition-fast)'
                }}
              >
                <FileText size={15} />
                {lang === 'MR' ? '📑 सविस्तर खातेवही (Ledger)' : lang === 'HI' ? '📑 विस्तृत खाता बही (Ledger)' : '📑 Detailed Ledger'}
              </button>
            </div>

            {/* 🗓️ STATEMENT DURATION SELECTOR */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '0.75rem 0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Calendar size={13} color="var(--accent-primary)" /> Statement Duration / Scope:
                </span>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                  Active: <strong style={{ color: 'var(--accent-primary)' }}>{fmt(activeBalance)}</strong>
                </span>
              </div>

              <div style={{ display: 'flex', gap: '0.3rem', background: 'var(--bg-tertiary)', padding: '3px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                {scopeOptions.map(opt => {
                  const isSelected = statementScope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatementScope(opt.id)}
                      style={{
                        padding: '0.32rem 0.65rem',
                        borderRadius: 'var(--radius-sm)',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '0.72rem',
                        fontWeight: isSelected ? 700 : 500,
                        background: isSelected ? 'var(--bg-secondary)' : 'transparent',
                        color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        boxShadow: isSelected ? 'var(--shadow-sm)' : 'none',
                        transition: 'all var(--transition-fast)'
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Detailed Ledger KPI Snapshot Pills when in DETAILED_LEDGER mode */}
              {modalMode === 'DETAILED_LEDGER' && (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '0.45rem',
                  marginTop: '0.65rem',
                  paddingTop: '0.65rem',
                  borderTop: '1px dashed var(--border-subtle)'
                }}>
                  <div style={{ background: 'var(--bg-tertiary)', padding: '0.35rem 0.5rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Opening Bal</div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>₹{fmt(ledgerMetrics.openingBal).replace('₹', '').trim()}</div>
                  </div>
                  <div style={{ background: 'rgba(59, 130, 246, 0.08)', padding: '0.35rem 0.5rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.65rem', color: 'var(--accent-primary)', fontWeight: 600 }}>Total Debit (Dr)</div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--accent-primary)' }}>₹{fmt(ledgerMetrics.totalDebit).replace('₹', '').trim()}</div>
                  </div>
                  <div style={{ background: 'rgba(16, 185, 129, 0.08)', padding: '0.35rem 0.5rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.65rem', color: 'var(--accent-success)', fontWeight: 600 }}>Total Credit (Cr)</div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--accent-success)' }}>₹{fmt(ledgerMetrics.totalCredit).replace('₹', '').trim()}</div>
                  </div>
                  <div style={{ background: 'rgba(239, 68, 68, 0.08)', padding: '0.35rem 0.5rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.65rem', color: 'var(--accent-danger)', fontWeight: 600 }}>Closing Due</div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--accent-danger)' }}>₹{fmt(ledgerMetrics.closingBal).replace('₹', '').trim()}</div>
                  </div>
                </div>
              )}
            </div>

            {/* Tone Selector & Language Switcher Header */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '0.75rem 0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Sparkles size={13} color="var(--accent-warning)" /> Select Template:
                </span>
                
                {/* 3-Way Language Switcher */}
                <div style={{ display: 'flex', gap: '0.2rem', background: 'var(--bg-tertiary)', padding: '2px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => handleLangChange('MR')}
                    style={{
                      background: lang === 'MR' ? 'var(--bg-secondary)' : 'transparent',
                      color: lang === 'MR' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      boxShadow: lang === 'MR' ? 'var(--shadow-sm)' : 'none',
                      border: 'none',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.15rem 0.45rem',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    🚩 मराठी
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLangChange('HI')}
                    style={{
                      background: lang === 'HI' ? 'var(--bg-secondary)' : 'transparent',
                      color: lang === 'HI' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      boxShadow: lang === 'HI' ? 'var(--shadow-sm)' : 'none',
                      border: 'none',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.15rem 0.45rem',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    🇮🇳 हिंदी
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLangChange('EN')}
                    style={{
                      background: lang === 'EN' ? 'var(--bg-secondary)' : 'transparent',
                      color: lang === 'EN' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      boxShadow: lang === 'EN' ? 'var(--shadow-sm)' : 'none',
                      border: 'none',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.15rem 0.45rem',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    🇬🇧 English
                  </button>
                </div>
              </div>

              {/* Template Buttons */}
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {Object.entries(modalMode === 'DETAILED_LEDGER' ? LEDGER_TEMPLATES : STATEMENT_TEMPLATES).map(([key, tmpl]) => {
                  const isSelected = selectedTemplate === key;
                  const label = lang === 'MR' ? tmpl.nameMr : lang === 'HI' ? tmpl.nameHi : tmpl.nameEn;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedTemplate(key)}
                      style={{
                        padding: '0.35rem 0.75rem',
                        borderRadius: 'var(--radius-md)',
                        fontSize: '0.74rem',
                        fontWeight: isSelected ? 700 : 500,
                        border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        background: isSelected ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-tertiary)',
                        color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)',
                        cursor: 'pointer',
                        transition: 'all var(--transition-fast)'
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recipient Phone Input */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '0.75rem 0.85rem' }}>
              <label style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.4rem' }}>
                <Phone size={13} color="var(--accent-primary)" /> WhatsApp Mobile Number (10 Digits):
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-tertiary)', background: 'var(--bg-tertiary)', padding: '0.45rem 0.65rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                  +91
                </span>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="e.g. 9876543210"
                  style={{
                    flex: 1,
                    padding: '0.45rem 0.75rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    outline: 'none'
                  }}
                />
              </div>
            </div>

            {/* Dynamic Insertion Chips */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '0.65rem 0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 700 }}>
                  Click to Insert Dynamic Tags:
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--accent-success)', fontWeight: 600 }}>
                  Store: {storePhone}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {[
                  { tag: `*₹${balanceStr}*`, label: `+ Balance (₹${balanceStr})` },
                  ...(modalMode === 'DETAILED_LEDGER' ? [
                    { tag: `*₹${fmt(ledgerMetrics.openingBal).replace('₹', '').trim()}*`, label: '+ Opening Bal' },
                    { tag: `*₹${fmt(ledgerMetrics.totalDebit).replace('₹', '').trim()}*`, label: '+ Total Dr' },
                    { tag: `*₹${fmt(ledgerMetrics.totalCredit).replace('₹', '').trim()}*`, label: '+ Total Cr' }
                  ] : []),
                  { tag: periodText, label: '+ Period Scope' },
                  { tag: passbookUrl, label: '+ Passbook Link' },
                  { tag: `*${customerName}*`, label: '+ Customer Name' },
                  { tag: storePhone, label: '+ Store Phone' }
                ].map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => insertTag(item.tag)}
                    style={{
                      background: 'rgba(37, 211, 102, 0.1)',
                      border: '1px solid rgba(37, 211, 102, 0.25)',
                      color: '#25D366',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.2rem 0.45rem',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Message Body Textarea */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Message Text (WhatsApp Markdown Supported)
                </label>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                  *bold*, _italic_
                </span>
              </div>
              <textarea
                ref={textareaRef}
                value={customMessage}
                onChange={e => setCustomMessage(e.target.value)}
                rows={5}
                style={{
                  width: '100%',
                  padding: '0.7rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontFamily: 'inherit',
                  lineHeight: 1.45,
                  resize: 'vertical',
                  outline: 'none'
                }}
              />
            </div>

            {/* Attachments & 1-Tap UPI Options Bar */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '0.65rem 0.85rem'
            }}>
              {/* PDF Toggle & Preview Button */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.78rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={includePdf}
                    onChange={e => setIncludePdf(e.target.checked)}
                    style={{ accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                  />
                  <Paperclip size={14} color="var(--accent-primary)" />
                  Attach PDF {modalMode === 'DETAILED_LEDGER' ? 'Detailed Ledger' : 'Statement'} ({pdfFileName})
                </label>

                {modalMode === 'DETAILED_LEDGER' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={includeItems}
                        onChange={e => setIncludeItems(e.target.checked)}
                        style={{ accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                      />
                      {lang === 'MR' ? 'तपशीलवार माल (Itemized)' : lang === 'HI' ? 'आइटम विवरण (Itemized)' : 'Detailed Itemize'}
                    </label>
                    <button
                      type="button"
                      onClick={handlePreviewPdf}
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--accent-primary)', fontWeight: 700 }}
                      title="Preview Official Vector PDF in browser"
                    >
                      <Eye size={13} /> {includeItems ? (lang === 'MR' ? 'तपशीलवार PDF पहा' : lang === 'HI' ? 'विस्तृत PDF देखें' : 'View Detailed PDF') : (lang === 'MR' ? 'साधी PDF पहा' : lang === 'HI' ? 'सरल PDF देखें' : 'View Simple PDF')}
                    </button>
                  </div>
                )}
              </div>

              {/* 1-Tap UPI Payment Link Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px dashed var(--border-subtle)', paddingTop: '0.45rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.76rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={includeUpi}
                    onChange={e => setIncludeUpi(e.target.checked)}
                    style={{ accentColor: '#10b981', cursor: 'pointer' }}
                  />
                  <CreditCard size={14} color="#10b981" />
                  {lang === 'MR' ? '1-टॅप UPI पेमेंट लिंक जोडा (GPay/PhonePe)' : lang === 'HI' ? '1-टैप UPI भुगतान लिंक जोड़ें (GPay/PhonePe)' : 'Include 1-Tap UPI Pay Link (PhonePe / GPay / Paytm)'}
                </label>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                  UPI: {upiId}
                </span>
              </div>
            </div>

          </div>

          {/* ------------------------------------------------------------- */}
          {/* RIGHT COLUMN: AUTHENTIC WHATSAPP SIMULATOR PREVIEW */}
          {/* ------------------------------------------------------------- */}
          <div style={{
            background: '#0b141a',
            border: '1px solid #222e35',
            borderRadius: 'var(--radius-lg)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.5)'
          }}>
            
            {/* Simulator Header */}
            <div style={{
              background: '#202c33',
              padding: '0.65rem 0.95rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              borderBottom: '1px solid rgba(255,255,255,0.06)'
            }}>
              <div style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: '#2a3942',
                color: '#aebac1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '0.8rem'
              }}>
                {customerName.charAt(0).toUpperCase()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#e9edef', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {customerName}
                </div>
                <div style={{ fontSize: '0.68rem', color: '#8696a0' }}>
                  +91 {phone || '98XXXXXXXX'} &bull; online
                </div>
              </div>
              <div style={{
                padding: '0.15rem 0.5rem',
                borderRadius: '9999px',
                background: modalMode === 'DETAILED_LEDGER' ? 'rgba(59, 130, 246, 0.25)' : 'rgba(37, 211, 102, 0.2)',
                color: modalMode === 'DETAILED_LEDGER' ? '#60a5fa' : '#25D366',
                fontSize: '0.66rem',
                fontWeight: 700
              }}>
                {modalMode === 'DETAILED_LEDGER' ? '📑 Detailed Ledger' : '🧾 Bill Statement'}
              </div>
            </div>

            {/* Chat Body Wallpaper */}
            <div style={{
              flex: 1,
              padding: '1rem',
              overflowY: 'auto',
              background: '#0b141a radial-gradient(circle at center, rgba(37, 211, 102, 0.03) 0%, transparent 70%)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'flex-start'
            }}>
              
              {/* WhatsApp Message Bubble */}
              <div style={{
                background: '#005c4b',
                color: '#e9edef',
                borderRadius: '0.65rem 0.65rem 0.15rem 0.65rem',
                padding: '0.75rem 0.95rem',
                fontSize: '0.8rem',
                lineHeight: 1.45,
                boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                maxWidth: '96%',
                alignSelf: 'flex-end',
                position: 'relative'
              }}>

                {/* Attached Document Card inside Bubble */}
                {includePdf && (
                  <div style={{
                    background: '#025144',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '0.5rem',
                    padding: '0.55rem 0.75rem',
                    marginBottom: '0.65rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.65rem'
                  }}>
                    <div style={{
                      width: 32,
                      height: 32,
                      borderRadius: '0.4rem',
                      background: '#ef4444',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      flexShrink: 0
                    }}>
                      PDF
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#e9edef', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {pdfFileName}
                      </div>
                      <div style={{ fontSize: '0.65rem', color: '#8696a0' }}>
                        {modalMode === 'DETAILED_LEDGER' ? 'Official Vector Ledger Statement' : 'Verified Busy Statement'} &bull; 142 KB
                      </div>
                    </div>
                  </div>
                )}

                {/* Message Text with formatting */}
                <div>
                  {renderFormattedBubble(customMessage)}
                </div>

                {/* Digital Passbook Rich Link Card */}
                {customMessage.includes(passbookUrl) && (
                  <div style={{
                    background: '#025144',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '0.5rem',
                    padding: '0.55rem 0.75rem',
                    marginTop: '0.65rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.65rem'
                  }}>
                    <div style={{
                      width: 32,
                      height: 32,
                      borderRadius: '0.4rem',
                      background: 'rgba(59, 130, 246, 0.25)',
                      color: '#60a5fa',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <ExternalLink size={16} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#53bdeb' }}>
                        BusySync Digital Passbook
                      </div>
                      <div style={{ fontSize: '0.65rem', color: '#8696a0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {passbookUrl}
                      </div>
                    </div>
                  </div>
                )}

                {/* Timestamp & Double Checkmarks */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '0.25rem',
                  marginTop: '0.4rem',
                  fontSize: '0.65rem',
                  color: '#8696a0'
                }}>
                  <span>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</span>
                  <CheckCheck size={14} color="#53bdeb" />
                </div>

              </div>

            </div>

            {/* Simulator Footer Note */}
            <div style={{ background: '#111b21', padding: '0.45rem 0.85rem', textAlign: 'center', fontSize: '0.68rem', color: '#8696a0', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
              Live WhatsApp Recipient Simulator &bull; End-to-end encrypted
            </div>

          </div>

        </div>

        {/* ========================================================================= */}
        {/* 🌟 MODAL BOTTOM ACTION BAR 🌟 */}
        {/* ========================================================================= */}
        <div style={{
          padding: '0.85rem 1.5rem',
          borderTop: '1px solid var(--border-subtle)',
          background: 'var(--bg-secondary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          
          {/* Left Action: Copy Formatted Message */}
          <button
            type="button"
            onClick={handleCopyMessage}
            className="btn btn-secondary btn-sm"
          >
            {copied ? <Check size={14} color="var(--accent-success)" /> : <Copy size={14} />}
            {copied ? 'Copied!' : 'Copy Formatted Text'}
          </button>

          {/* Right Actions: Cancel, 1-Tap WhatsApp, Dispatch PDF */}
          <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost btn-sm"
            >
              Cancel
            </button>

            {/* 1-Tap Launch in WhatsApp Web / App */}
            <button
              type="button"
              onClick={handleLaunchWhatsApp}
              style={{
                background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
                border: 'none',
                color: '#ffffff',
                borderRadius: 'var(--radius-md)',
                padding: '0.45rem 1rem',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                boxShadow: '0 4px 14px rgba(37, 211, 102, 0.35)'
              }}
            >
              <MessageCircle size={15} /> 1-Tap WhatsApp Chat
            </button>

            {/* Generate PDF & Dispatch via Bot */}
            <button
              type="button"
              onClick={() => onSendPdf && onSendPdf(phone, customMessage, { 
                includePdf, 
                statementScope, 
                bills: billsList,
                isDetailedLedger: modalMode === 'DETAILED_LEDGER',
                includeItems: modalMode === 'DETAILED_LEDGER' ? includeItems : false,
                openingBalance: ledgerMetrics.openingBal,
                totalDebit: ledgerMetrics.totalDebit,
                totalCredit: ledgerMetrics.totalCredit,
                closingBalance: ledgerMetrics.closingBal
              })}
              disabled={isSendingPdf}
              className="btn btn-primary btn-sm"
              style={{
                padding: '0.45rem 1.15rem',
                fontSize: '0.82rem',
                fontWeight: 700,
                opacity: isSendingPdf ? 0.7 : 1,
                background: modalMode === 'DETAILED_LEDGER' 
                  ? (includeItems 
                      ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' 
                      : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)')
                  : undefined
              }}
            >
              <Send size={14} /> {isSendingPdf 
                ? (modalMode === 'DETAILED_LEDGER' ? (includeItems ? 'Generating Itemized PDF...' : 'Generating Simple PDF...') : 'Generating PDF...') 
                : (modalMode === 'DETAILED_LEDGER' ? (includeItems ? 'Dispatch Detailed Ledger (With Items)' : 'Dispatch Simple Ledger') : 'Dispatch PDF Statement')}
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};

export default PartyWhatsAppModal;

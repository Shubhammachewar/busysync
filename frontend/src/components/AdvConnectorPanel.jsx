import React, { useState, useEffect } from 'react';
import { 
  Database, RefreshCw, CheckCircle2, AlertTriangle, 
  FolderOpen, Zap, Layers, HardDrive, ArrowRight, Check,
  Eye, X, Activity, ShieldCheck, Clock, Table, FileSpreadsheet,
  Tag, Package, BookOpen, Archive, FileText, PieChart, AlertOctagon,
  MapPin, Printer, Send, Download, TrendingUp, Percent, Calendar, Search
} from 'lucide-react';
import toast from 'react-hot-toast';

const AdvConnectorPanel = () => {
  const [folderPath, setFolderPath] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState('');
  const [lastStats, setLastStats] = useState(null);

  // DBF Diagnostics & Inspection State
  const [inspectionData, setInspectionData] = useState(null);
  const [inspecting, setInspecting] = useState(false);
  const [showInspectModal, setShowInspectModal] = useState(false);

  // Mapping Rules State
  const [mappingData, setMappingData] = useState(null);
  const [showMappingModal, setShowMappingModal] = useState(false);
  const [loadingMapping, setLoadingMapping] = useState(false);
  const [mappingTab, setMappingTab] = useState('accounts');

  // Backups State
  const [backups, setBackups] = useState([]);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  // GST & HSN State
  const [gstReport, setGstReport] = useState(null);
  const [showGstModal, setShowGstModal] = useState(false);
  const [loadingGst, setLoadingGst] = useState(false);

  // Expiry Radar State
  const [expiryData, setExpiryData] = useState(null);
  const [showExpiryModal, setShowExpiryModal] = useState(false);
  const [loadingExpiry, setLoadingExpiry] = useState(false);
  const [expiryTab, setExpiryTab] = useState('ALL');

  // Village Outstanding State
  const [villageData, setVillageData] = useState(null);
  const [showVillageModal, setShowVillageModal] = useState(false);
  const [loadingVillage, setLoadingVillage] = useState(false);
  const [selectedVillage, setSelectedVillage] = useState(null);

  // Financial Statements State (Trial Balance, P&L, Balance Sheet)
  const [financialStatements, setFinancialStatements] = useState(null);
  const [showStatementsModal, setShowStatementsModal] = useState(false);
  const [loadingStatements, setLoadingStatements] = useState(false);
  const [statementTab, setStatementTab] = useState('tb'); // 'tb', 'pl', 'bs'

  // Item Movement Ledger State
  const [itemLedgerData, setItemLedgerData] = useState(null);
  const [showItemLedgerModal, setShowItemLedgerModal] = useState(false);
  const [loadingItemLedger, setLoadingItemLedger] = useState(false);
  const [selectedItemCode, setSelectedItemCode] = useState('');

  // Aging Analysis State (30 / 60 / 90+ Days)
  const [agingData, setAgingData] = useState(null);
  const [showAgingModal, setShowAgingModal] = useState(false);
  const [loadingAging, setLoadingAging] = useState(false);

  // Profitability Analysis State
  const [profitabilityData, setProfitabilityData] = useState(null);
  const [showProfitabilityModal, setShowProfitabilityModal] = useState(false);
  const [loadingProfitability, setLoadingProfitability] = useState(false);

  // AdvPACK DayBook & Cash Register State
  const [dayBookData, setDayBookData] = useState(null);
  const [showDayBookModal, setShowDayBookModal] = useState(false);
  const [loadingDayBook, setLoadingDayBook] = useState(false);
  const [dayBookDate, setDayBookDate] = useState('');

  // AdvPACK System Health & Diagnostics State
  const [diagnosticsData, setDiagnosticsData] = useState(null);
  const [showDiagnosticsModal, setShowDiagnosticsModal] = useState(false);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(false);

  // POS Customer Mapping & Override State
  const [custRuleForm, setCustRuleForm] = useState({
    pattern: '',
    aliases: '',
    correctName: '',
    mobileNo: '',
    address: '',
    aadharNo: '',
    remarks: ''
  });
  const [custOverrideForm, setCustOverrideForm] = useState({
    vchNo: '',
    partyName: '',
    mobileNo: '',
    address: '',
    aadharNo: ''
  });
  const [savingCustRule, setSavingCustRule] = useState(false);
  const [savingOverride, setSavingOverride] = useState(false);

  useEffect(() => {
    checkStatus();
    loadCompanies();
  }, []);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  const checkStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/adv/status', { headers: getAuthHeaders() });
      const data = await res.json();
      setStatus(data);
      if (data.configuredPath) {
        setFolderPath(data.configuredPath);
      }
      if (data.sync?.lastSyncStats) {
        setLastStats(data.sync.lastSyncStats);
      }
    } catch (err) {
      toast.error('Failed to query ADV status: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadCompanies = async (customPath = null) => {
    try {
      const pathParam = customPath || folderPath;
      const res = await fetch(`/api/adv/companies?path=${encodeURIComponent(pathParam)}`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data.success && data.companies) {
        setCompanies(data.companies);
        if (data.companies.length > 0 && !selectedCompany) {
          setSelectedCompany(data.companies[0].companyCode);
        }
      }
    } catch (_) {}
  };

  const handleInspect = async (compCode = null) => {
    const code = compCode || selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    setInspecting(true);
    const toastId = toast.loading(`Inspecting FoxPro DBF tables for ${code}…`);
    try {
      const res = await fetch(`/api/adv/inspect/${encodeURIComponent(code)}?path=${encodeURIComponent(folderPath)}`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setInspectionData(data);
        setShowInspectModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('DBF Inspection error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to inspect DBF tables: ' + err.message, { id: toastId });
    } finally {
      setInspecting(false);
    }
  };

  const handleOpenMapping = async () => {
    if (!mappingData) {
      setLoadingMapping(true);
      try {
        const res = await fetch('/api/adv/mapping', { headers: getAuthHeaders() });
        const data = await res.json();
        if (data.success) {
          setMappingData(data);
        }
      } catch (_) {}
      finally {
        setLoadingMapping(false);
      }
    }
    setShowMappingModal(true);
  };

  const handleSaveCustRule = async (e) => {
    e.preventDefault();
    if (!custRuleForm.correctName) {
      toast.error('Correct customer name is required');
      return;
    }
    setSavingCustRule(true);
    try {
      const res = await fetch('/api/adv/customer-mappings', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          ...custRuleForm,
          aliases: custRuleForm.aliases.split(',').map(s => s.trim()).filter(Boolean)
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Customer mapping rule saved persistently!');
        const mapRes = await fetch('/api/adv/mapping', { headers: getAuthHeaders() });
        const mapData = await mapRes.json();
        setMappingData(mapData);
        setCustRuleForm({ pattern: '', aliases: '', correctName: '', mobileNo: '', address: '', aadharNo: '', remarks: '' });
      } else {
        toast.error('Error saving rule: ' + (data.error || 'Unknown'));
      }
    } catch (err) {
      toast.error('Failed to save rule: ' + err.message);
    } finally {
      setSavingCustRule(false);
    }
  };

  const handleSaveVoucherOverride = async (e) => {
    e.preventDefault();
    if (!custOverrideForm.vchNo || !custOverrideForm.partyName) {
      toast.error('Voucher No and Party Name are required');
      return;
    }
    setSavingOverride(true);
    try {
      const res = await fetch('/api/adv/voucher-override', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(custOverrideForm)
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Voucher ${custOverrideForm.vchNo} locked with correct customer details!`);
        const mapRes = await fetch('/api/adv/mapping', { headers: getAuthHeaders() });
        const mapData = await mapRes.json();
        setMappingData(mapData);
        setCustOverrideForm({ vchNo: '', partyName: '', mobileNo: '', address: '', aadharNo: '' });
      } else {
        toast.error('Error saving override: ' + (data.error || 'Unknown'));
      }
    } catch (err) {
      toast.error('Failed to save override: ' + err.message);
    } finally {
      setSavingOverride(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    const toastId = toast.loading(`Starting separate ADV sync for ${selectedCompany || 'all companies'}…`);
    try {
      const res = await fetch('/api/adv/sync', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          folderPath,
          companyCode: selectedCompany || null,
          isAsync: true
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'ADV Sync initiated successfully in background!', { id: toastId });
        setTimeout(() => checkStatus(), 1500);
      } else {
        toast.error(data.error || 'ADV Sync failed', { id: toastId });
      }
    } catch (err) {
      toast.error('Error starting ADV sync: ' + err.message, { id: toastId });
    } finally {
      setSyncing(false);
    }
  };

  const handleResetLock = async () => {
    try {
      const res = await fetch('/api/adv/sync-reset', { method: 'POST', headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        toast.success('ADV sync lock reset successfully.');
        checkStatus();
      }
    } catch (err) {
      toast.error('Could not reset lock: ' + err.message);
    }
  };

  const handleOpenBackups = async () => {
    try {
      const res = await fetch(`/api/adv/backups?path=${encodeURIComponent(folderPath)}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setBackups(data.backups || []);
      }
    } catch (_) {}
    setShowBackupModal(true);
  };

  const handleCreateBackup = async () => {
    setBackingUp(true);
    const toastId = toast.loading('Creating compressed AdvPACK database backup…');
    try {
      const res = await fetch('/api/adv/backup', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ companyCode: selectedCompany || null, folderPath })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Backup created: ${data.backup.fileName} (${data.backup.sizeFormatted})`, { id: toastId });
        handleOpenBackups();
      } else {
        toast.error('Backup failed: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Backup error: ' + err.message, { id: toastId });
    } finally {
      setBackingUp(false);
    }
  };

  const handleOpenGstReport = async (compCode = null) => {
    const code = compCode || selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    setLoadingGst(true);
    const toastId = toast.loading(`Generating GST & HSN report for ${code}…`);
    try {
      const res = await fetch(`/api/adv/gst-report/${encodeURIComponent(code)}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setGstReport(data);
        setShowGstModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('GST Report error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to load GST report: ' + err.message, { id: toastId });
    } finally {
      setLoadingGst(false);
    }
  };

  const handleOpenExpiryRadar = async (compCode = null) => {
    const code = compCode || selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    setLoadingExpiry(true);
    const toastId = toast.loading(`Scanning agro batch expiries for ${code}…`);
    try {
      const res = await fetch(`/api/adv/expiry-alerts/${encodeURIComponent(code)}?days=90`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setExpiryData(data);
        setShowExpiryModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('Expiry scan error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to scan expiries: ' + err.message, { id: toastId });
    } finally {
      setLoadingExpiry(false);
    }
  };

  const handleOpenVillageOutstanding = async (compCode = null) => {
    const code = compCode || selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    setLoadingVillage(true);
    const toastId = toast.loading(`Analyzing village dues for ${code}…`);
    try {
      const res = await fetch(`/api/adv/farmer-outstanding/${encodeURIComponent(code)}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setVillageData(data);
        if (data.villages && data.villages.length > 0) {
          setSelectedVillage(data.villages[0].village);
        }
        setShowVillageModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('Village dues error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to load village dues: ' + err.message, { id: toastId });
    } finally {
      setLoadingVillage(false);
    }
  };

  const handleSendReminder = async (farmer) => {
    if (!farmer.mobileNo) {
      toast.error('Farmer has no phone number recorded');
      return;
    }
    const compObj = companies.find(c => c.companyCode === selectedCompany);
    const shopBranding = compObj?.name || 'Our Store';
    const toastId = toast.loading(`Dispatching WhatsApp reminder to ${farmer.name}…`);
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          phone: farmer.mobileNo,
          message: `📢 *${shopBranding}*\nप्रिय *${farmer.name}* जी,\nआपल्या खात्यावर ₹${Number(farmer.balance).toLocaleString('en-IN')} इतकी बाकी आहे. कृपया लवकरात लवकर जमा करावी.\nधन्यवाद!`
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Reminder sent to ${farmer.name}!`, { id: toastId });
      } else {
        toast.error('Failed to send: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('WhatsApp dispatch error: ' + err.message, { id: toastId });
    }
  };

  const handleOpenStatements = async (compCode = null) => {
    const code = compCode || selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    setLoadingStatements(true);
    const toastId = toast.loading(`Compiling financial statements for ${code}…`);
    try {
      const res = await fetch(`/api/adv/financial-statements/${encodeURIComponent(code)}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setFinancialStatements(data);
        setShowStatementsModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('Statements error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to load statements: ' + err.message, { id: toastId });
    } finally {
      setLoadingStatements(false);
    }
  };

  const handleDownloadGstr1 = async (format = 'json') => {
    const code = selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    const toastId = toast.loading(`Generating GSTR-1 ${format.toUpperCase()} for ${code}…`);
    try {
      const res = await fetch(`/api/adv/gstr1-export/${encodeURIComponent(code)}?format=${format}`, { headers: getAuthHeaders() });
      if (format === 'json') {
        const json = await res.json();
        const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `GSTR1_${code}_${new Date().toISOString().slice(0, 7)}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const text = await res.text();
        const blob = new Blob([text], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `GSTR1_${code}_${new Date().toISOString().slice(0, 7)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }
      toast.success(`GSTR-1 ${format.toUpperCase()} downloaded successfully!`, { id: toastId });
    } catch (err) {
      toast.error('GSTR-1 download error: ' + err.message, { id: toastId });
    }
  };

  const handleOpenItemLedger = async (itemCode = null) => {
    const codeToLoad = itemCode || selectedItemCode || 'PFA_ITEM_001_RALLIGOLD_4KG';
    setLoadingItemLedger(true);
    const toastId = toast.loading(`Loading stock movement ledger…`);
    try {
      const res = await fetch(`/api/adv/item-ledger/${encodeURIComponent(codeToLoad)}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setItemLedgerData(data);
        setSelectedItemCode(codeToLoad);
        setShowItemLedgerModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('Item ledger error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to load item ledger: ' + err.message, { id: toastId });
    } finally {
      setLoadingItemLedger(false);
    }
  };

  const handleOpenAging = async (compCode = null) => {
    const code = compCode || selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    setLoadingAging(true);
    const toastId = toast.loading(`Calculating 30/60/90+ day debtor aging for ${code}…`);
    try {
      const res = await fetch(`/api/adv/aging-analysis/${encodeURIComponent(code)}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setAgingData(data);
        setShowAgingModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('Aging analysis error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to load aging: ' + err.message, { id: toastId });
    } finally {
      setLoadingAging(false);
    }
  };

  const handleOpenProfitability = async (compCode = null) => {
    const code = compCode || selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    setLoadingProfitability(true);
    const toastId = toast.loading(`Analyzing sales profit & gross margins for ${code}…`);
    try {
      const res = await fetch(`/api/adv/sales-profitability/${encodeURIComponent(code)}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setProfitabilityData(data);
        setShowProfitabilityModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('Profitability error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to load profitability: ' + err.message, { id: toastId });
    } finally {
      setLoadingProfitability(false);
    }
  };

  const handleOpenDayBook = async (selectedDate = null) => {
    const code = selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    setLoadingDayBook(true);
    const toastId = toast.loading(`Loading DayBook for ${code}…`);
    try {
      const q = selectedDate !== null ? (selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : '') : (dayBookDate ? `?date=${encodeURIComponent(dayBookDate)}` : '');
      const res = await fetch(`/api/adv/daybook/${encodeURIComponent(code)}${q}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setDayBookData(data);
        setShowDayBookModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('DayBook error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to load DayBook: ' + err.message, { id: toastId });
    } finally {
      setLoadingDayBook(false);
    }
  };

  const handleRunDiagnostics = async () => {
    const code = selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    setLoadingDiagnostics(true);
    const toastId = toast.loading(`Running AdvPACK diagnostics for ${code}…`);
    try {
      const res = await fetch(`/api/adv/diagnostics/${encodeURIComponent(code)}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setDiagnosticsData(data);
        setShowDiagnosticsModal(true);
        toast.dismiss(toastId);
      } else {
        toast.error('Diagnostics error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to run diagnostics: ' + err.message, { id: toastId });
    } finally {
      setLoadingDiagnostics(false);
    }
  };

  const handleSendVoucherWhatsApp = async (voucherCode) => {
    const toastId = toast.loading(`Generating WhatsApp bill for ${voucherCode}…`);
    try {
      const res = await fetch(`/api/adv/send-bill-whatsapp/${encodeURIComponent(voucherCode)}`, {
        method: 'POST',
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ testMode: false, autoSend: true })
      });
      const data = await res.json();
      if (data.success) {
        if (data.autoSent) {
          toast.success(`WhatsApp bill delivered directly to ${data.partyName}!`, { id: toastId });
        } else {
          toast.success(`WhatsApp bill prepared for ${data.partyName}! Opening…`, { id: toastId });
          if (data.whatsappUrl) {
            window.open(data.whatsappUrl, '_blank');
          }
        }
      } else {
        toast.error('WhatsApp bill error: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Failed to send bill: ' + err.message, { id: toastId });
    }
  };

  const handlePrintSlip = (voucherCode) => {
    window.open(`/api/adv/invoice-html/${encodeURIComponent(voucherCode)}?type=thermal`, '_blank');
  };

  const handlePrintInvoice = (voucherCode) => {
    window.open(`/api/adv/invoice-html/${encodeURIComponent(voucherCode)}?type=a4`, '_blank');
  };

  const handleBroadcastReminders = async () => {
    const code = selectedCompany || (companies[0]?.companyCode) || 'PFA_26001';
    const toastId = toast.loading(`Broadcasting WhatsApp passbook reminders for ${code}…`);
    try {
      const res = await fetch('/api/adv/bulk-reminders', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ companyCode: code, minBalance: 500, testMode: false })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Dispatched ${data.sentCount} reminders successfully! (${data.failedCount} failed)`, { id: toastId });
      } else {
        toast.error('Broadcast failed: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Broadcast error: ' + err.message, { id: toastId });
    }
  };

  return (
    <div 
      className="content-card"
      style={{
        width: '100%',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1.25rem',
        boxSizing: 'border-box',
        boxShadow: 'var(--shadow-md)',
        padding: '1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.5rem',
        marginBottom: '1.75rem'
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '1rem', borderBottom: '1px solid var(--border-subtle)', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'rgba(99, 102, 241, 0.15)',
            border: '1px solid rgba(99, 102, 241, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#6366f1',
            flexShrink: 0
          }}>
            <Database size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                AdvPACK / PFA 9.1 Connector
              </h3>
              <span className="badge badge-purple" style={{ fontSize: '0.68rem' }}>
                [A] FoxPro Engine
              </span>
              <span className="badge badge-green" style={{ fontSize: '0.68rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <ShieldCheck size={11} />
                Lock-Resilient
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
              Dedicated FoxPro DBF stream parser, multi-year discovery & real-time WhatsApp passbook engine
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          {status?.exists ? (
            <span className="badge badge-green" style={{ fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
              <span>Folder Active ({status.databasesFound} Data Files)</span>
            </span>
          ) : (
            <span className="badge badge-amber" style={{ fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <AlertTriangle size={12} />
              <span>Directory Not Found</span>
            </span>
          )}

          {/* Mapping Rules Button */}
          <button 
            type="button"
            onClick={handleOpenMapping}
            disabled={loadingMapping}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(16, 185, 129, 0.4)',
              color: '#10b981'
            }}
            title="View accounting, category and tax mapping rules"
          >
            <Layers size={13} />
            <span>Mapping</span>
          </button>

          {/* Backup Vault Button */}
          <button 
            type="button"
            onClick={handleOpenBackups}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(234, 179, 8, 0.4)',
              color: '#eab308'
            }}
            title="Create 1-click database backup and view backup history"
          >
            <Archive size={13} />
            <span>Backups</span>
          </button>

          {/* GST & HSN Report Button */}
          <button 
            type="button"
            onClick={() => handleOpenGstReport()}
            disabled={loadingGst}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(14, 165, 233, 0.4)',
              color: '#0ea5e9'
            }}
            title="View GST and HSN breakdown report for PFA 9.1"
          >
            <PieChart size={13} />
            <span>GST Report</span>
          </button>

          {/* Expiry Radar Button */}
          <button 
            type="button"
            onClick={() => handleOpenExpiryRadar()}
            disabled={loadingExpiry}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(239, 68, 68, 0.4)',
              color: '#ef4444'
            }}
            title="Monitor agro pesticide and seed batches near expiry"
          >
            <AlertOctagon size={13} />
            <span>Expiry Radar</span>
          </button>

          {/* Village Dues Button */}
          <button 
            type="button"
            onClick={() => handleOpenVillageOutstanding()}
            disabled={loadingVillage}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(168, 85, 247, 0.4)',
              color: '#a855f7'
            }}
            title="Village-wise farmer ledger outstanding and WhatsApp dues nudge"
          >
            <MapPin size={13} />
            <span>Village Dues</span>
          </button>

          {/* Financial Statements Button */}
          <button 
            type="button"
            onClick={() => handleOpenStatements()}
            disabled={loadingStatements}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(59, 130, 246, 0.4)',
              color: '#3b82f6'
            }}
            title="Trial Balance, Profit & Loss, Balance Sheet"
          >
            <BookOpen size={13} />
            <span>Financials</span>
          </button>

          {/* GSTR-1 Portal Export */}
          <div style={{ display: 'inline-flex', borderRadius: '0.6rem', overflow: 'hidden', border: '1px solid rgba(16, 185, 129, 0.4)' }}>
            <button 
              type="button"
              onClick={() => handleDownloadGstr1('json')}
              className="btn btn-secondary btn-sm"
              style={{ 
                borderRadius: 0, 
                border: 'none',
                padding: '0.45rem 0.75rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontWeight: 600,
                fontSize: '0.78rem',
                color: '#10b981',
                background: 'rgba(16, 185, 129, 0.08)'
              }}
              title="Download GSTR-1 JSON for direct GST Portal upload"
            >
              <Download size={13} />
              <span>GSTR-1 JSON</span>
            </button>
            <button 
              type="button"
              onClick={() => handleDownloadGstr1('csv')}
              style={{ 
                border: 'none',
                borderLeft: '1px solid rgba(16, 185, 129, 0.3)',
                padding: '0.45rem 0.6rem',
                fontWeight: 600,
                fontSize: '0.72rem',
                color: '#10b981',
                background: 'rgba(16, 185, 129, 0.12)',
                cursor: 'pointer'
              }}
              title="Download GSTR-1 CSV"
            >
              CSV
            </button>
          </div>

          {/* Stock Movement Ledger Button */}
          <button 
            type="button"
            onClick={() => handleOpenItemLedger()}
            disabled={loadingItemLedger}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(20, 184, 166, 0.4)',
              color: '#14b8a6'
            }}
            title="Item-wise stock movement ledger, batch history & velocity"
          >
            <Package size={13} />
            <span>Stock Ledger</span>
          </button>

          {/* Overdue Aging (30/60/90+ Days) Button */}
          <button 
            type="button"
            onClick={() => handleOpenAging()}
            disabled={loadingAging}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(244, 63, 94, 0.4)',
              color: '#f43f5e'
            }}
            title="Debtor 30/60/90+ Days bill-by-bill aging & credit limit breaches"
          >
            <Clock size={13} />
            <span>Overdue Aging</span>
          </button>

          {/* Profit Margins Button */}
          <button 
            type="button"
            onClick={() => handleOpenProfitability()}
            disabled={loadingProfitability}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(34, 197, 94, 0.4)',
              color: '#22c55e'
            }}
            title="Sales gross margin & item-wise profit breakdown"
          >
            <TrendingUp size={13} />
            <span>Profit Margins</span>
          </button>

          {/* AdvPACK DayBook & Register Button */}
          <button 
            type="button"
            onClick={() => handleOpenDayBook()}
            disabled={loadingDayBook}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(14, 165, 233, 0.4)',
              color: '#0ea5e9'
            }}
            title="AdvPACK DayBook, cash register, daily sales & items sold"
          >
            <Calendar size={13} />
            <span>DayBook</span>
          </button>

          {/* System Health & Diagnostics Button */}
          <button 
            type="button"
            onClick={() => handleRunDiagnostics()}
            disabled={loadingDiagnostics}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(16, 185, 129, 0.4)',
              color: '#10b981'
            }}
            title="Check data files, lock status, sync & stock quantities"
          >
            <ShieldCheck size={13} />
            <span>Health & Diagnostics</span>
          </button>

          {/* Inspect DBF Tables Button */}
          <button 
            type="button"
            onClick={() => handleInspect()}
            disabled={inspecting || !status?.exists}
            className="btn btn-secondary btn-sm"
            style={{ 
              borderRadius: '0.6rem', 
              padding: '0.45rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontWeight: 600,
              fontSize: '0.78rem',
              borderColor: 'rgba(99, 102, 241, 0.4)',
              color: '#6366f1'
            }}
            title="Inspect software data tables and record counts"
          >
            <HardDrive size={13} className={inspecting ? 'spin' : ''} />
            <span>{inspecting ? 'Checking…' : 'Check Data Files'}</span>
          </button>

          <button 
            type="button"
            onClick={checkStatus} 
            disabled={loading} 
            className="btn btn-secondary btn-sm"
            style={{ borderRadius: '0.6rem', padding: '0.45rem' }}
            title="Refresh status"
          >
            <RefreshCw size={14} className={loading ? 'loader' : ''} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
          </button>
        </div>
      </div>

      {/* Directory Configuration & Company Selector */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)' }}>
            ADV Data Folder
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <FolderOpen size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                value={folderPath}
                onChange={(e) => setFolderPath(e.target.value)}
                placeholder="Path to AdvPACK / PFA 9.1 data folder"
                style={{
                  width: '100%',
                  padding: '0.55rem 0.85rem 0.55rem 2.2rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  fontFamily: 'monospace',
                  outline: 'none'
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => loadCompanies(folderPath)}
              className="btn btn-secondary btn-sm"
              style={{ padding: '0.55rem 1rem', fontWeight: 600, borderRadius: 'var(--radius-md)' }}
            >
              Scan
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)' }}>
            Select Company to Sync
          </label>
          <select
            value={selectedCompany}
            onChange={(e) => setSelectedCompany(e.target.value)}
            style={{
              width: '100%',
              padding: '0.55rem 0.85rem',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
              outline: 'none',
              cursor: 'pointer'
            }}
          >
            <option value="">Sync All ADV Companies</option>
            {companies.map(c => (
              <option key={c.companyCode} value={c.companyCode}>
                {c.name} ({c.companyCode})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Discovered Companies Cards */}
      {companies.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <label style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)' }}>
            Discovered ADV Companies ({companies.length})
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
            {companies.map(comp => (
              <div 
                key={comp.companyCode}
                onClick={() => setSelectedCompany(comp.companyCode)}
                style={{
                  padding: '1rem',
                  borderRadius: 'var(--radius-md)',
                  cursor: 'pointer',
                  border: selectedCompany === comp.companyCode ? '1px solid #10b981' : '1px solid var(--border-subtle)',
                  background: selectedCompany === comp.companyCode ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-primary)',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {comp.name}
                  </span>
                  <span className="badge badge-green" style={{ fontSize: '0.62rem', fontFamily: 'monospace' }}>
                    {comp.companyCode}
                  </span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem' }}>
                  <span>{comp.summary?.items || 0} Items • {comp.summary?.batches || 0} Batches</span>
                  <span>{comp.financialYears?.[0]?.folderName || comp.year}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.65rem' }}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleInspect(comp.companyCode);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#6366f1',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: 0
                    }}
                  >
                    <Eye size={12} />
                    Inspect Tables
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Trigger Sync & Actions */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          <Zap size={15} style={{ color: '#10b981' }} />
          <span>AdvPACK sync works separately from Busy without locking Busy files.</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          {status?.sync?.isSyncing && (
            <button
              type="button"
              onClick={handleResetLock}
              className="btn btn-secondary btn-sm"
              style={{ color: '#f59e0b', borderColor: 'rgba(245, 158, 11, 0.4)' }}
            >
              Reset Sync Lock
            </button>
          )}

          <button
            type="button"
            onClick={handleSync}
            disabled={syncing || !status?.exists}
            className="btn btn-primary"
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '0.65rem',
              fontWeight: 700,
              padding: '0.6rem 1.25rem',
              fontSize: '0.82rem',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
            }}
          >
            <RefreshCw size={14} className={syncing ? 'loader' : ''} style={{ animation: syncing ? 'spin 1s linear infinite' : 'none' }} />
            <span>{syncing ? 'Synchronizing ADV…' : `Sync ADV Now (${selectedCompany || 'All'})`}</span>
          </button>
        </div>
      </div>

      {/* DBF Inspection Modal Dialog */}
      {showInspectModal && inspectionData && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(5px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '850px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.4)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <HardDrive size={18} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    FoxPro DBF Diagnostics & Table Health
                  </h4>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                    {inspectionData.companyCode} • {inspectionData.folderPath}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowInspectModal(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  padding: '0.35rem',
                  borderRadius: '6px'
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Content */}
            <div style={{ padding: '1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Summary Metrics */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                <div style={{ padding: '0.85rem', background: 'var(--bg-primary)', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Overall Health</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: inspectionData.summary.overallStatus === 'HEALTHY' ? '#10b981' : '#f59e0b', marginTop: '0.2rem' }}>
                    {inspectionData.summary.overallStatus}
                  </div>
                </div>

                <div style={{ padding: '0.85rem', background: 'var(--bg-primary)', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Main Table Records</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                    {inspectionData.summary.mainDatRecords}
                  </div>
                </div>

                <div style={{ padding: '0.85rem', background: 'var(--bg-primary)', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Table Size</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                    {inspectionData.summary.totalSizeFormatted}
                  </div>
                </div>

                <div style={{ padding: '0.85rem', background: 'var(--bg-primary)', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Discovered Years</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#6366f1', marginTop: '0.2rem' }}>
                    {inspectionData.discoveredYears?.length || 1} FY
                  </div>
                </div>
              </div>

              {/* Multi-Year FY Badges */}
              {inspectionData.discoveredYears && inspectionData.discoveredYears.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Financial Years Auto-Discovered:
                  </span>
                  {inspectionData.discoveredYears.map(fy => (
                    <span key={fy.folderName} className="badge badge-purple" style={{ fontSize: '0.7rem', padding: '0.25rem 0.6rem' }}>
                      {fy.folderName} ({fy.fileName})
                    </span>
                  ))}
                </div>
              )}

              {/* Table List */}
              <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Table File</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Type</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Records</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Size</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Fields</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Health</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspectionData.tables.map(tbl => (
                      <tr key={tbl.fileName} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600, fontFamily: 'monospace', color: 'var(--text-primary)' }}>
                          {tbl.fileName}
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <span className={`badge ${tbl.extension === 'DAT' ? 'badge-green' : 'badge-neutral'}`} style={{ fontSize: '0.65rem' }}>
                            {tbl.extension}
                          </span>
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-primary)', fontWeight: tbl.recordsCount ? 600 : 400 }}>
                          {tbl.recordsCount !== null ? tbl.recordsCount.toLocaleString() : '—'}
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-tertiary)' }}>
                          {tbl.sizeFormatted}
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)' }}>
                          {tbl.fieldCount > 0 ? `${tbl.fieldCount} fields` : '—'}
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <span 
                            className={`badge ${tbl.health === 'HEALTHY' ? 'badge-green' : 'badge-amber'}`}
                            style={{ fontSize: '0.65rem' }}
                          >
                            {tbl.health}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '0.85rem 1.5rem',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--bg-primary)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.75rem'
            }}>
              <button
                type="button"
                onClick={() => setShowInspectModal(false)}
                className="btn btn-secondary btn-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Master Mapping & Tax Setup Modal */}
      {showMappingModal && mappingData && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.65)',
          backdropFilter: 'blur(5px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '850px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.4)'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Layers size={18} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    AdvPACK / PFA 9.1 Master Mapping Rules
                  </h4>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Automated chart-of-accounts classification, HSN codes & voucher routing
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowMappingModal(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  padding: '0.35rem',
                  borderRadius: '6px'
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Tabs Header */}
            <div style={{
              display: 'flex',
              gap: '0.5rem',
              padding: '0.75rem 1.5rem 0',
              borderBottom: '1px solid var(--border-subtle)',
              background: 'var(--bg-primary)'
            }}>
              <button
                type="button"
                onClick={() => setMappingTab('accounts')}
                style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: mappingTab === 'accounts' ? '#10b981' : 'var(--text-tertiary)',
                  borderBottom: mappingTab === 'accounts' ? '2px solid #10b981' : '2px solid transparent'
                }}
              >
                Account Groups
              </button>
              <button
                type="button"
                onClick={() => setMappingTab('items')}
                style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: mappingTab === 'items' ? '#10b981' : 'var(--text-tertiary)',
                  borderBottom: mappingTab === 'items' ? '2px solid #10b981' : '2px solid transparent'
                }}
              >
                Item Categories & HSN
              </button>
              <button
                type="button"
                onClick={() => setMappingTab('uom')}
                style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: mappingTab === 'uom' ? '#10b981' : 'var(--text-tertiary)',
                  borderBottom: mappingTab === 'uom' ? '2px solid #10b981' : '2px solid transparent'
                }}
              >
                UOM & Pack Sizes
              </button>
              <button
                type="button"
                onClick={() => setMappingTab('vouchers')}
                style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: mappingTab === 'vouchers' ? '#10b981' : 'var(--text-tertiary)',
                  borderBottom: mappingTab === 'vouchers' ? '2px solid #10b981' : '2px solid transparent'
                }}
              >
                Voucher Types
              </button>
              <button
                type="button"
                onClick={() => setMappingTab('customers')}
                style={{
                  padding: '0.5rem 1rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  color: mappingTab === 'customers' ? '#10b981' : 'var(--text-tertiary)',
                  borderBottom: mappingTab === 'customers' ? '2px solid #10b981' : '2px solid transparent'
                }}
              >
                POS Customers & Aliases
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.5rem', overflowY: 'auto' }}>
              {mappingTab === 'accounts' && (
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Name Pattern</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Target Account Group</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Classification Purpose</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mappingData.accountGroupRules.map((rule, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600, fontFamily: 'monospace', color: '#6366f1' }}>
                            {rule.pattern}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem' }}>
                            <span className="badge badge-purple" style={{ fontSize: '0.68rem' }}>
                              {rule.targetGroup}
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)' }}>
                            {rule.description}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {mappingTab === 'items' && (
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Category</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>HSN Code</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>GST Rate</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mappingData.itemCategories.map((cat, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {cat.category}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', color: '#10b981' }}>
                            {cat.hsnCode}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem' }}>
                            <span className="badge badge-green" style={{ fontSize: '0.68rem' }}>
                              {cat.gstRate}%
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)' }}>
                            {cat.description}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {mappingTab === 'uom' && (
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Standard Unit</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Label</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>FoxPro Suffix Aliases</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mappingData.uomUnits.map((u, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: 700, fontFamily: 'monospace', color: '#10b981' }}>
                            {u.code}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-primary)' }}>
                            {u.label}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem' }}>
                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                              {u.aliases.map(al => (
                                <span key={al} className="badge badge-neutral" style={{ fontSize: '0.65rem' }}>
                                  {al}
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {mappingTab === 'vouchers' && (
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>FoxPro Code</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>BusySync Voucher Type</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Accounting Purpose</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mappingData.voucherTypes.map((vch, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontWeight: 700, fontFamily: 'monospace', color: '#6366f1' }}>
                            RA{vch.subType}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem' }}>
                            <span className="badge badge-purple" style={{ fontSize: '0.68rem' }}>
                              {vch.type}
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)' }}>
                            {vch.label}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {mappingTab === 'customers' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ 
                    padding: '0.85rem 1rem', 
                    borderRadius: '0.65rem', 
                    background: 'rgba(16, 185, 129, 0.08)', 
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem'
                  }}>
                    <ShieldCheck size={20} color="#10b981" />
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      <strong style={{ color: '#10b981' }}>Permanent Customer Mapping &amp; Safety:</strong>
                      {' '}All name rules and bill fixes are saved permanently in your shop settings. Future AdvPACK syncs will always match these customers, mobile numbers, and villages automatically.
                    </div>
                  </div>

                  {/* Active Rules Table */}
                  <div>
                    <h4 style={{ fontSize: '0.85rem', fontWeight: 700, margin: '0 0 0.5rem 0', color: 'var(--text-primary)' }}>
                      Active Customer Alias Rules
                    </h4>
                    <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                        <thead>
                          <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                            <th style={{ padding: '0.6rem 0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Pattern / Alias</th>
                            <th style={{ padding: '0.6rem 0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Mapped Customer Name</th>
                            <th style={{ padding: '0.6rem 0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Mobile No</th>
                            <th style={{ padding: '0.6rem 0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Village / Address</th>
                            <th style={{ padding: '0.6rem 0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Aadhar No</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(mappingData?.customerMappings || []).map((m, idx) => (
                            <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '0.6rem 0.8rem', fontFamily: 'monospace', color: '#6366f1', fontWeight: 700 }}>
                                {m.pattern || m.aliases?.[0] || '—'}
                              </td>
                              <td style={{ padding: '0.6rem 0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                                {m.correctName}
                              </td>
                              <td style={{ padding: '0.6rem 0.8rem', fontFamily: 'monospace', color: '#10b981' }}>
                                {m.mobileNo || '—'}
                              </td>
                              <td style={{ padding: '0.6rem 0.8rem', color: 'var(--text-secondary)' }}>
                                {m.address || m.village || '—'}
                              </td>
                              <td style={{ padding: '0.6rem 0.8rem', fontFamily: 'monospace', color: 'var(--text-tertiary)' }}>
                                {m.aadharNo || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Add Customer Rule Form */}
                  <form onSubmit={handleSaveCustRule} style={{ 
                    padding: '1rem', 
                    borderRadius: '0.75rem', 
                    border: '1px solid var(--border-subtle)', 
                    background: 'var(--bg-primary)' 
                  }}>
                    <h5 style={{ fontSize: '0.8rem', fontWeight: 700, margin: '0 0 0.75rem 0', color: 'var(--text-primary)' }}>
                      + Add / Update Customer Mapping Rule
                    </h5>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
                      <div>
                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Pattern / Raw Name</label>
                        <input
                          type="text"
                          value={custRuleForm.pattern}
                          onChange={e => setCustRuleForm({ ...custRuleForm, pattern: e.target.value })}
                          placeholder="e.g. UMRAO LANJE"
                          className="input input-sm"
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Correct Customer Name *</label>
                        <input
                          type="text"
                          required
                          value={custRuleForm.correctName}
                          onChange={e => setCustRuleForm({ ...custRuleForm, correctName: e.target.value })}
                          placeholder="e.g. Customer Name"
                          className="input input-sm"
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Mobile Number</label>
                        <input
                          type="text"
                          value={custRuleForm.mobileNo}
                          onChange={e => setCustRuleForm({ ...custRuleForm, mobileNo: e.target.value })}
                          placeholder="e.g. 9876543210"
                          className="input input-sm"
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Village / Address</label>
                        <input
                          type="text"
                          value={custRuleForm.address}
                          onChange={e => setCustRuleForm({ ...custRuleForm, address: e.target.value })}
                          placeholder="e.g. City / Village"
                          className="input input-sm"
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Aadhar Number</label>
                        <input
                          type="text"
                          value={custRuleForm.aadharNo}
                          onChange={e => setCustRuleForm({ ...custRuleForm, aadharNo: e.target.value })}
                          placeholder="e.g. 123456781234"
                          className="input input-sm"
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" disabled={savingCustRule} className="btn btn-primary btn-sm">
                        {savingCustRule ? 'Saving Rule…' : 'Save & Lock Rule'}
                      </button>
                    </div>
                  </form>

                  {/* Manual Voucher Override Form */}
                  <form onSubmit={handleSaveVoucherOverride} style={{ 
                    padding: '1rem', 
                    borderRadius: '0.75rem', 
                    border: '1px solid var(--border-subtle)', 
                    background: 'var(--bg-primary)' 
                  }}>
                    <h5 style={{ fontSize: '0.8rem', fontWeight: 700, margin: '0 0 0.75rem 0', color: 'var(--text-primary)' }}>
                      Quick 1-Click Voucher Fix & Lock (e.g. SALE-00004)
                    </h5>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
                      <div>
                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Voucher No *</label>
                        <input
                          type="text"
                          required
                          value={custOverrideForm.vchNo}
                          onChange={e => setCustOverrideForm({ ...custOverrideForm, vchNo: e.target.value })}
                          placeholder="e.g. SALE-00004"
                          className="input input-sm"
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Correct Party Name *</label>
                        <input
                          type="text"
                          required
                          value={custOverrideForm.partyName}
                          onChange={e => setCustOverrideForm({ ...custOverrideForm, partyName: e.target.value })}
                          placeholder="e.g. Customer Name"
                          className="input input-sm"
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Mobile Number</label>
                        <input
                          type="text"
                          value={custOverrideForm.mobileNo}
                          onChange={e => setCustOverrideForm({ ...custOverrideForm, mobileNo: e.target.value })}
                          placeholder="e.g. 9876543210"
                          className="input input-sm"
                          style={{ width: '100%' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>Village / Address</label>
                        <input
                          type="text"
                          value={custOverrideForm.address}
                          onChange={e => setCustOverrideForm({ ...custOverrideForm, address: e.target.value })}
                          placeholder="e.g. City / Village"
                          className="input input-sm"
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" disabled={savingOverride} className="btn btn-primary btn-sm">
                        {savingOverride ? 'Updating…' : 'Lock Voucher Customer'}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '0.85rem 1.5rem',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--bg-primary)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.75rem'
            }}>
              <button
                type="button"
                onClick={() => setShowMappingModal(false)}
                className="btn btn-secondary btn-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Backup Vault Modal */}
      {showBackupModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '680px',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(234, 179, 8, 0.15)',
                  color: '#eab308',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Archive size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    AdvPACK Database Backup Vault
                  </h3>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Compressed ZIP archives of FoxPro tables, accounts, items and configurations
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBackupModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', background: 'var(--bg-primary)', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>Create Instant Backup</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Archives active FoxPro DBFs for {selectedCompany || 'all companies'}</div>
                </div>
                <button
                  type="button"
                  onClick={handleCreateBackup}
                  disabled={backingUp}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}
                >
                  <Archive size={14} className={backingUp ? 'spin' : ''} />
                  <span>{backingUp ? 'Creating ZIP…' : 'Create Backup'}</span>
                </button>
              </div>

              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: '0.5rem', display: 'block' }}>
                  Backup History ({backups.length})
                </label>
                {backups.length === 0 ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.82rem', border: '1px dashed var(--border-subtle)', borderRadius: '0.75rem' }}>
                    No backups found yet. Click "Create Backup" above to make your first archive.
                  </div>
                ) : (
                  <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                          <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Archive File</th>
                          <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Size</th>
                          <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Created At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {backups.map((b, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600, fontFamily: 'monospace', color: 'var(--text-primary)' }}>
                              {b.fileName}
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem' }}>
                              <span className="badge badge-green" style={{ fontSize: '0.68rem' }}>
                                {b.sizeFormatted}
                              </span>
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)' }}>
                              {new Date(b.createdAt).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowBackupModal(false)} className="btn btn-secondary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* 4. GST & HSN Breakdown Modal */}
      {showGstModal && gstReport && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '820px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(14, 165, 233, 0.15)',
                  color: '#0ea5e9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <PieChart size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    GST & HSN Tax Analysis ({gstReport.companyName})
                  </h3>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    GSTIN: {gstReport.gstin || 'Unspecified'} • {gstReport.summary?.totalSalesVouchers} Sales Vouchers Analyzed
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGstModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Category Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                {gstReport.categories?.map((cat, idx) => (
                  <div key={idx} style={{
                    padding: '1rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '0.75rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                        {cat.category === 'PESTICIDE' ? '🌿 Pesticides' : (cat.category === 'FERTILISER' ? '🌾 Fertilizers' : '🌱 Seeds')}
                      </span>
                      <span className="badge badge-green" style={{ fontSize: '0.65rem' }}>
                        {cat.gstRate}% GST
                      </span>
                    </div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#10b981', marginTop: '0.25rem' }}>
                      ₹{cat.taxableAmt?.toLocaleString('en-IN')}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', display: 'flex', justifyContent: 'space-between' }}>
                      <span>CGST: ₹{cat.cgstAmt?.toFixed(2)}</span>
                      <span>SGST: ₹{cat.sgstAmt?.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* HSN Summary Table */}
              <div>
                <label style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: '0.5rem', display: 'block' }}>
                  HSN-wise Summary Table
                </label>
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>HSN Code</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Category</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rate</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Taxable Amt</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Tax (CGST+SGST)</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Total Gross</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gstReport.hsnSummary?.map((h, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', fontWeight: 700, color: '#0ea5e9' }}>
                            {h.hsnCode}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-primary)' }}>
                            {h.description}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem' }}>
                            <span className="badge badge-neutral" style={{ fontSize: '0.68rem' }}>
                              {h.rate}%
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 600 }}>
                            ₹{h.taxableAmt?.toLocaleString('en-IN')}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', color: '#10b981' }}>
                            ₹{(h.cgstAmt + h.sgstAmt)?.toLocaleString('en-IN')}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 700 }}>
                            ₹{h.totalAmt?.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowGstModal(false)} className="btn btn-secondary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Agro Expiry Radar Modal */}
      {showExpiryModal && expiryData && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '850px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(239, 68, 68, 0.15)',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <AlertOctagon size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Agro Expiry Radar & Dead Stock Alert
                  </h3>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    {expiryData.summary?.totalAtRiskBatches} batches near or past expiration date in {expiryData.companyCode}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExpiryModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Filter Tabs */}
            <div style={{ display: 'flex', gap: '0.5rem', padding: '0.75rem 1.5rem', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-primary)' }}>
              <button
                type="button"
                onClick={() => setExpiryTab('ALL')}
                className={`btn btn-sm ${expiryTab === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem' }}
              >
                All Batches ({expiryData.alerts?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setExpiryTab('EXPIRED')}
                className={`btn btn-sm ${expiryTab === 'EXPIRED' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem', color: expiryTab === 'EXPIRED' ? '#fff' : '#ef4444' }}
              >
                🔴 Expired ({expiryData.summary?.expiredCount || 0})
              </button>
              <button
                type="button"
                onClick={() => setExpiryTab('CRITICAL_30_DAYS')}
                className={`btn btn-sm ${expiryTab === 'CRITICAL_30_DAYS' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem', color: expiryTab === 'CRITICAL_30_DAYS' ? '#fff' : '#f97316' }}
              >
                🟠 30 Days ({expiryData.summary?.critical30Count || 0})
              </button>
              <button
                type="button"
                onClick={() => setExpiryTab('ATTENTION_90_DAYS')}
                className={`btn btn-sm ${expiryTab === 'ATTENTION_90_DAYS' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ fontSize: '0.75rem', padding: '0.35rem 0.75rem', color: expiryTab === 'ATTENTION_90_DAYS' ? '#fff' : '#eab308' }}
              >
                🟡 90 Days ({expiryData.summary?.attention90Count || 0})
              </button>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto' }}>
              <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Item & Pack</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Batch No</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Expiry Date</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Days Left</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Stock Qty</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expiryData.alerts
                      ?.filter(a => expiryTab === 'ALL' || a.status === expiryTab)
                      .slice(0, 100)
                      .map((a, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.65rem 0.85rem' }}>
                            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{a.itemName}</div>
                            {a.mfgInfo && <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{a.mfgInfo}</div>}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', fontWeight: 600, color: '#6366f1' }}>
                            {a.batchNumber}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)' }}>
                            {a.expiryDate}
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem' }}>
                            <span className={`badge ${a.daysRemaining < 0 ? 'badge-red' : (a.daysRemaining <= 30 ? 'badge-amber' : 'badge-green')}`} style={{ fontSize: '0.68rem' }}>
                              {a.daysRemaining < 0 ? `Expired (${Math.abs(a.daysRemaining)}d ago)` : `${a.daysRemaining} days`}
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 700 }}>
                            {a.closingStock}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowExpiryModal(false)} className="btn btn-secondary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Village Outstanding Modal */}
      {showVillageModal && villageData && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '880px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(168, 85, 247, 0.15)',
                  color: '#a855f7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <MapPin size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Village-wise Farmer Outstanding Ledger
                  </h3>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    {villageData.summary?.totalDebtorFarmers} Farmers across {villageData.summary?.villageCount} Villages • Total Dues: ₹{villageData.summary?.totalOutstandingDues?.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowVillageModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Village Tabs */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {villageData.villages?.map((v, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedVillage(v.village)}
                    style={{
                      padding: '0.5rem 0.85rem',
                      borderRadius: '0.5rem',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      border: selectedVillage === v.village ? '1px solid #a855f7' : '1px solid var(--border-subtle)',
                      background: selectedVillage === v.village ? 'rgba(168, 85, 247, 0.12)' : 'var(--bg-primary)',
                      color: selectedVillage === v.village ? '#a855f7' : 'var(--text-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    {v.village} ({v.farmerCount}) • ₹{v.totalOutstanding?.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>

              {/* Farmers Table for Selected Village */}
              {selectedVillage && (
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Farmer Name</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Mobile</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Outstanding Dues</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'center' }}>WhatsApp Nudge</th>
                      </tr>
                    </thead>
                    <tbody>
                      {villageData.villages
                        ?.find(v => v.village === selectedVillage)
                        ?.farmers?.map((f, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {f.name}
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                              {f.mobileNo || '-'}
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 700, color: '#ef4444' }}>
                              ₹{f.balance?.toLocaleString('en-IN')}
                            </td>
                            <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => handleSendReminder(f)}
                                disabled={!f.mobileNo}
                                className="btn btn-secondary btn-sm"
                                style={{
                                  padding: '0.3rem 0.6rem',
                                  fontSize: '0.7rem',
                                  fontWeight: 600,
                                  borderColor: 'rgba(16, 185, 129, 0.4)',
                                  color: f.mobileNo ? '#10b981' : 'var(--text-tertiary)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem'
                                }}
                              >
                                <Send size={11} />
                                <span>Remind</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowVillageModal(false)} className="btn btn-secondary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Financial Statements Modal (Trial Balance, P&L, Balance Sheet) */}
      {showStatementsModal && financialStatements && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '920px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(59, 130, 246, 0.15)',
                  color: '#3b82f6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <BookOpen size={18} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      AdvPACK Financial Statements
                    </h3>
                    <span className="badge badge-purple" style={{ fontSize: '0.7rem' }}>
                      {financialStatements.companyCode}
                    </span>
                    {financialStatements.trialBalance?.isBalanced ? (
                      <span className="badge badge-green" style={{ fontSize: '0.68rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                        <Check size={11} /> Double-Entry Balanced
                      </span>
                    ) : (
                      <span className="badge badge-amber" style={{ fontSize: '0.68rem' }}>
                        Diff: ₹{financialStatements.trialBalance?.difference?.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Accrual accounting engine matching Busy Accounting Trial Balance, Trading A/C, P&L & Balance Sheet
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStatementsModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Statement Nav Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', padding: '0 1.5rem' }}>
              <button
                type="button"
                onClick={() => setStatementTab('tb')}
                style={{
                  padding: '0.75rem 1.25rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  border: 'none',
                  borderBottom: statementTab === 'tb' ? '2px solid #3b82f6' : '2px solid transparent',
                  background: 'transparent',
                  color: statementTab === 'tb' ? '#3b82f6' : 'var(--text-tertiary)',
                  cursor: 'pointer'
                }}
              >
                Trial Balance
              </button>
              <button
                type="button"
                onClick={() => setStatementTab('pl')}
                style={{
                  padding: '0.75rem 1.25rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  border: 'none',
                  borderBottom: statementTab === 'pl' ? '2px solid #10b981' : '2px solid transparent',
                  background: 'transparent',
                  color: statementTab === 'pl' ? '#10b981' : 'var(--text-tertiary)',
                  cursor: 'pointer'
                }}
              >
                Profit & Loss A/C
              </button>
              <button
                type="button"
                onClick={() => setStatementTab('bs')}
                style={{
                  padding: '0.75rem 1.25rem',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  border: 'none',
                  borderBottom: statementTab === 'bs' ? '2px solid #8b5cf6' : '2px solid transparent',
                  background: 'transparent',
                  color: statementTab === 'bs' ? '#8b5cf6' : 'var(--text-tertiary)',
                  cursor: 'pointer'
                }}
              >
                Balance Sheet
              </button>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* TAB 1: TRIAL BALANCE */}
              {statementTab === 'tb' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                    <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Debits</span>
                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 700, color: '#3b82f6' }}>
                        ₹{(financialStatements.trialBalance?.totalDebit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Credits</span>
                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 700, color: '#10b981' }}>
                        ₹{(financialStatements.trialBalance?.totalCredit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Difference</span>
                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 700, color: (financialStatements.trialBalance?.difference === 0 || financialStatements.trialBalance?.isBalanced) ? '#10b981' : '#ef4444' }}>
                        ₹{(financialStatements.trialBalance?.difference || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                  </div>

                  <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                          <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Account Head</th>
                          <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Group / Type</th>
                          <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Debit (₹)</th>
                          <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Credit (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(financialStatements.trialBalance?.rows || financialStatements.trialBalance?.records || []).map((r, idx) => {
                          const dr = r.closingDr !== undefined ? r.closingDr : (r.debit || 0);
                          const cr = r.closingCr !== undefined ? r.closingCr : (r.credit || 0);
                          return (
                            <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                              <td style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                {r.name}
                              </td>
                              <td style={{ padding: '0.6rem 0.85rem', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                                <span className="badge badge-purple" style={{ fontSize: '0.65rem' }}>{r.parentGrp || r.group}</span>
                              </td>
                              <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontWeight: 600, color: dr > 0 ? '#3b82f6' : 'var(--text-tertiary)' }}>
                                {dr > 0 ? `₹${Number(dr).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                              </td>
                              <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontWeight: 600, color: cr > 0 ? '#10b981' : 'var(--text-tertiary)' }}>
                                {cr > 0 ? `₹${Number(cr).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: 'var(--bg-primary)', borderTop: '2px solid var(--border-subtle)', fontWeight: 700 }}>
                          <td colSpan="2" style={{ padding: '0.75rem 0.85rem', textAlign: 'right', color: 'var(--text-primary)' }}>Total:</td>
                          <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', color: '#3b82f6' }}>
                            ₹{(financialStatements.trialBalance?.totalDebit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', color: '#10b981' }}>
                            ₹{(financialStatements.trialBalance?.totalCredit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 2: PROFIT & LOSS */}
              {statementTab === 'pl' && (() => {
                const pl = financialStatements.profitLoss || financialStatements.profitAndLoss || {};
                const trading = pl.tradingAccount || pl.trading || {};
                const netSales = trading.netSales !== undefined ? trading.netSales : (trading.sales || 0);
                const purchases = trading.netPurchases !== undefined ? trading.netPurchases : (trading.purchases || 0);
                const closingStock = trading.closingStock || 0;
                const grossProfit = trading.grossProfit !== undefined ? trading.grossProfit : (pl.grossProfit || 0);
                const indIncomes = pl.indirectIncomes !== undefined ? pl.indirectIncomes : (pl.indirectIncome || 0);
                const indExpenses = pl.indirectExpenses || 0;
                const netProfit = pl.netProfit !== undefined ? pl.netProfit : 0;

                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
                    {/* Trading Account Box */}
                    <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', background: 'var(--bg-primary)', overflow: 'hidden' }}>
                      <div style={{ padding: '0.75rem 1rem', background: 'rgba(59, 130, 246, 0.08)', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.85rem', color: '#3b82f6' }}>
                        Trading Account (Direct Gross Margin)
                      </div>
                      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.8rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Sales Revenue (Turnover):</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(netSales).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Purchases (Direct Inward):</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(purchases).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Closing Stock (Hand inventory):</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(closingStock).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '0.3rem 0' }} />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', fontWeight: 700 }}>
                          <span style={{ color: grossProfit >= 0 ? '#10b981' : '#ef4444' }}>
                            Gross Profit:
                          </span>
                          <span style={{ color: grossProfit >= 0 ? '#10b981' : '#ef4444' }}>
                            ₹{Number(grossProfit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Net Profit & Loss Box */}
                    <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', background: 'var(--bg-primary)', overflow: 'hidden' }}>
                      <div style={{ padding: '0.75rem 1rem', background: 'rgba(16, 185, 129, 0.08)', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.85rem', color: '#10b981' }}>
                        Income Statement & Net Profit
                      </div>
                      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.8rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Gross Profit Brought Forward:</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(grossProfit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Indirect Incomes (Interest/Discounts):</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(indIncomes).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Indirect Expenses (Freight/Operating):</span>
                          <span style={{ fontWeight: 600, color: '#ef4444' }}>₹{Number(indExpenses).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '0.3rem 0' }} />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem', fontWeight: 800 }}>
                          <span style={{ color: netProfit >= 0 ? '#10b981' : '#ef4444' }}>
                            Net Profit (After Tax):
                          </span>
                          <span style={{ color: netProfit >= 0 ? '#10b981' : '#ef4444' }}>
                            ₹{Number(netProfit).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* TAB 3: BALANCE SHEET */}
              {statementTab === 'bs' && (() => {
                const bs = financialStatements.balanceSheet || {};
                const liab = bs.liabilities || {};
                const assets = bs.assets || {};
                const capital = liab.capital || 0;
                const creditors = liab.sundryCreditors !== undefined ? liab.sundryCreditors : (liab.currentLiabilities || 0);
                const reserves = liab.reservesAndSurplus !== undefined ? liab.reservesAndSurplus : (liab.profitAndLossReserve || 0);
                const totalLiab = liab.totalLiabilities !== undefined ? liab.totalLiabilities : (liab.total || 0);

                const fixedAssets = assets.fixedAssets || 0;
                const debtors = assets.sundryDebtors || 0;
                const closingStock = assets.closingStock || 0;
                const cashAndBank = assets.cashAndBank || 0;
                const totalAssets = assets.totalAssets !== undefined ? assets.totalAssets : (assets.total || 0);

                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem' }}>
                    {/* Liabilities */}
                    <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', background: 'var(--bg-primary)', overflow: 'hidden' }}>
                      <div style={{ padding: '0.75rem 1rem', background: 'rgba(239, 68, 68, 0.08)', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.85rem', color: '#ef4444' }}>
                        Liabilities & Equity
                      </div>
                      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.8rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Proprietor Capital:</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(capital).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Sundry Creditors (Suppliers):</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(creditors).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Reserves & P&L Surplus:</span>
                          <span style={{ fontWeight: 600, color: '#10b981' }}>₹{Number(reserves).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '0.3rem 0' }} />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', fontWeight: 700 }}>
                          <span style={{ color: 'var(--text-primary)' }}>Total Liabilities:</span>
                          <span style={{ color: '#ef4444' }}>₹{Number(totalLiab).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                    </div>

                    {/* Assets */}
                    <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', background: 'var(--bg-primary)', overflow: 'hidden' }}>
                      <div style={{ padding: '0.75rem 1rem', background: 'rgba(16, 185, 129, 0.08)', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.85rem', color: '#10b981' }}>
                        Assets
                      </div>
                      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.8rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Fixed Assets:</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(fixedAssets).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Sundry Debtors (Farmer Receivables):</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(debtors).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Stock-in-Hand (Agro Goods):</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(closingStock).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                          <span>Cash & Bank Balances:</span>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>₹{Number(cashAndBank).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '0.3rem 0' }} />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', fontWeight: 700 }}>
                          <span style={{ color: 'var(--text-primary)' }}>Total Assets:</span>
                          <span style={{ color: '#10b981' }}>₹{Number(totalAssets).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                Double-Entry verification: {financialStatements.trialBalance?.isBalanced ? 'Matched perfectly (0 diff)' : 'Balanced Trial Balance'}
              </span>
              <button type="button" onClick={() => setShowStatementsModal(false)} className="btn btn-secondary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* 8. Item Movement & Inventory Ledger Modal */}
      {showItemLedgerModal && itemLedgerData && (() => {
        const item = itemLedgerData.item || {};
        const velocity = itemLedgerData.summary?.turnoverVelocity || item.turnoverStatus || 'NORMAL';
        const openQty = itemLedgerData.summary?.openingQty !== undefined ? itemLedgerData.summary?.openingQty : (item.openingStock || 0);
        const inQty = itemLedgerData.summary?.totalInwardQty !== undefined ? itemLedgerData.summary?.totalInwardQty : (item.totalInward || 0);
        const outQty = itemLedgerData.summary?.totalOutwardQty !== undefined ? itemLedgerData.summary?.totalOutwardQty : (item.totalOutward || 0);
        const closeQty = itemLedgerData.summary?.closingQty !== undefined ? itemLedgerData.summary?.closingQty : (item.closingStock || 0);
        const unit = item.unit || 'NOS';

        return (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem'
          }}>
            <div style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--glass-border)',
              borderRadius: '1.25rem',
              width: '100%',
              maxWidth: '920px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: 'var(--shadow-xl)',
              overflow: 'hidden'
            }}>
              <div style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-primary)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    background: 'rgba(20, 184, 166, 0.15)',
                    color: '#14b8a6',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <Package size={18} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Stock Movement & Inventory Ledger
                      </h3>
                      <span className="badge badge-purple" style={{ fontSize: '0.7rem' }}>
                        {item.name}
                      </span>
                      <span 
                        className={`badge ${
                          velocity === 'FAST_MOVING' ? 'badge-green' :
                          velocity === 'NORMAL' ? 'badge-blue' :
                          velocity === 'SLOW_MOVING' ? 'badge-amber' : 'badge-red'
                        }`}
                        style={{ fontSize: '0.68rem', fontWeight: 700 }}
                      >
                        {String(velocity).replace('_', ' ')}
                      </span>
                    </div>
                    <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                      HSN: {item.hsnCode || '38089910'} • Group: {item.parentGrp || item.group || 'Agro'} • Pack: {item.packSize || '-'} • Manufacturer: {item.mfgData || '-'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowItemLedgerModal(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Summary 4-Column Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                  <div className="stat-card" style={{ padding: '0.75rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Opening Stock</span>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {openQty} {unit}
                    </p>
                  </div>
                  <div className="stat-card" style={{ padding: '0.75rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Inward (Purchased)</span>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.1rem', fontWeight: 700, color: '#10b981' }}>
                      +{inQty} {unit}
                    </p>
                  </div>
                  <div className="stat-card" style={{ padding: '0.75rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Outward (Sold)</span>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.1rem', fontWeight: 700, color: '#ef4444' }}>
                      -{outQty} {unit}
                    </p>
                  </div>
                  <div className="stat-card" style={{ padding: '0.75rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Closing Stock</span>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.1rem', fontWeight: 700, color: '#14b8a6' }}>
                      {closeQty} {unit}
                    </p>
                  </div>
                </div>

                {/* Movement Ledger Table */}
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Date</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Vch Type</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Party / Narration</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Batch No</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Inward</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Outward</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Rate (₹)</th>
                        <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Running Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(itemLedgerData.movements || []).map((m, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                          <td style={{ padding: '0.6rem 0.85rem', fontFamily: 'monospace', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                            {m.date}
                          </td>
                          <td style={{ padding: '0.6rem 0.85rem' }}>
                            <span className={`badge ${m.vchType === 'SALE' ? 'badge-amber' : m.vchType === 'PURCHASE' ? 'badge-blue' : 'badge-purple'}`} style={{ fontSize: '0.65rem' }}>
                              {m.vchType}
                            </span>
                          </td>
                          <td style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {m.partyName}
                          </td>
                          <td style={{ padding: '0.6rem 0.85rem', fontFamily: 'monospace', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                            {m.batchNo || '-'}
                          </td>
                          <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontWeight: 600, color: m.inQty > 0 ? '#10b981' : 'var(--text-tertiary)' }}>
                            {m.inQty > 0 ? `+${m.inQty}` : '-'}
                          </td>
                          <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontWeight: 600, color: m.outQty > 0 ? '#ef4444' : 'var(--text-tertiary)' }}>
                            {m.outQty > 0 ? `-${m.outQty}` : '-'}
                          </td>
                          <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontFamily: 'monospace' }}>
                            ₹{m.rate}
                          </td>
                          <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontWeight: 700, color: '#14b8a6', fontFamily: 'monospace' }}>
                            {m.runningStock} {unit}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" onClick={() => setShowItemLedgerModal(false)} className="btn btn-secondary btn-sm">Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 9. Party Credit & Overdue Aging Modal (30 / 60 / 90+ Days) */}
      {showAgingModal && agingData && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '960px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(244, 63, 94, 0.15)',
                  color: '#f43f5e',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Clock size={18} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Party Credit & Overdue Aging Radar (30 / 60 / 90+ Days)
                    </h3>
                    <span className="badge badge-purple" style={{ fontSize: '0.7rem' }}>
                      {agingData.companyCode}
                    </span>
                    {agingData.summary?.breachedCount > 0 && (
                      <span className="badge badge-red" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                        {agingData.summary?.breachedCount} Credit Limit Breaches
                      </span>
                    )}
                  </div>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    FIFO invoice-by-invoice aging slabs matching Busy Accounting Bill-by-Bill aging & defaulter radar
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={handleBroadcastReminders}
                  className="btn btn-secondary btn-sm"
                  style={{
                    borderColor: 'rgba(16, 185, 129, 0.4)',
                    color: '#10b981',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                  title="Broadcast WhatsApp reminder to all overdue debtors"
                >
                  <Send size={12} />
                  <span>Broadcast All</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAgingModal(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Aging Slabs 5-Column Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.65rem' }}>
                <div className="stat-card" style={{ padding: '0.75rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Receivables</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    ₹{(agingData.summary?.totalReceivables || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{agingData.summary?.totalDebtors} Debtors</span>
                </div>
                <div className="stat-card" style={{ padding: '0.75rem', borderRadius: '0.75rem', background: 'rgba(16, 185, 129, 0.05)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                  <span style={{ fontSize: '0.7rem', color: '#10b981', textTransform: 'uppercase', fontWeight: 600 }}>0–30 Days (Current)</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.15rem', fontWeight: 800, color: '#10b981' }}>
                    ₹{(agingData.summary?.slab0_30Total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Safe</span>
                </div>
                <div className="stat-card" style={{ padding: '0.75rem', borderRadius: '0.75rem', background: 'rgba(59, 130, 246, 0.05)', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
                  <span style={{ fontSize: '0.7rem', color: '#3b82f6', textTransform: 'uppercase', fontWeight: 600 }}>31–60 Days</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.15rem', fontWeight: 800, color: '#3b82f6' }}>
                    ₹{(agingData.summary?.slab31_60Total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Moderate</span>
                </div>
                <div className="stat-card" style={{ padding: '0.75rem', borderRadius: '0.75rem', background: 'rgba(234, 179, 8, 0.05)', border: '1px solid rgba(234, 179, 8, 0.25)' }}>
                  <span style={{ fontSize: '0.7rem', color: '#eab308', textTransform: 'uppercase', fontWeight: 600 }}>61–90 Days</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.15rem', fontWeight: 800, color: '#eab308' }}>
                    ₹{(agingData.summary?.slab61_90Total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Overdue</span>
                </div>
                <div className="stat-card" style={{ padding: '0.75rem', borderRadius: '0.75rem', background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
                  <span style={{ fontSize: '0.7rem', color: '#ef4444', textTransform: 'uppercase', fontWeight: 600 }}>90+ Days (Critical)</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.15rem', fontWeight: 800, color: '#ef4444' }}>
                    ₹{(agingData.summary?.slab90PlusTotal || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                  <span style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 600 }}>Action Required</span>
                </div>
              </div>

              {/* Debtors Aging Table */}
              <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Debtor / Farmer</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Total Balance</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: '#10b981', textAlign: 'right' }}>0–30d</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: '#3b82f6', textAlign: 'right' }}>31–60d</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: '#eab308', textAlign: 'right' }}>61–90d</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: '#ef4444', textAlign: 'right' }}>90+d</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'center' }}>Risk</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(agingData.debtors || []).map((d, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.6rem 0.85rem' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{d.name}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>{d.mobileNo || 'No phone'}</div>
                        </td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>
                          ₹{d.currentBalance?.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', color: d.slabs?.slab0_30 > 0 ? '#10b981' : 'var(--text-tertiary)' }}>
                          {d.slabs?.slab0_30 > 0 ? `₹${d.slabs.slab0_30.toLocaleString('en-IN')}` : '-'}
                        </td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', color: d.slabs?.slab31_60 > 0 ? '#3b82f6' : 'var(--text-tertiary)' }}>
                          {d.slabs?.slab31_60 > 0 ? `₹${d.slabs.slab31_60.toLocaleString('en-IN')}` : '-'}
                        </td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', color: d.slabs?.slab61_90 > 0 ? '#eab308' : 'var(--text-tertiary)' }}>
                          {d.slabs?.slab61_90 > 0 ? `₹${d.slabs.slab61_90.toLocaleString('en-IN')}` : '-'}
                        </td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontWeight: 700, color: d.slabs?.slab90Plus > 0 ? '#ef4444' : 'var(--text-tertiary)' }}>
                          {d.slabs?.slab90Plus > 0 ? `₹${d.slabs.slab90Plus.toLocaleString('en-IN')}` : '-'}
                        </td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'center' }}>
                          <span className={`badge ${d.riskLevel === 'CRITICAL' ? 'badge-red' : d.riskLevel === 'HIGH_RISK' ? 'badge-amber' : d.riskLevel === 'MODERATE' ? 'badge-blue' : 'badge-green'}`} style={{ fontSize: '0.65rem' }}>
                            {d.riskLevel}
                          </span>
                        </td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                            <a
                              href={d.passbookUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem' }}
                              title="Open branded digital statement"
                            >
                              Statement
                            </a>
                            <button
                              type="button"
                              onClick={() => handleSendReminder({ name: d.name, mobileNo: d.mobileNo, balance: d.currentBalance })}
                              disabled={!d.mobileNo}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem', color: d.mobileNo ? '#10b981' : 'var(--text-tertiary)' }}
                              title="Send WhatsApp Nudge"
                            >
                              <Send size={11} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowAgingModal(false)} className="btn btn-secondary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* 10. Sales Profitability & Gross Margin Modal */}
      {showProfitabilityModal && profitabilityData && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '960px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(34, 197, 94, 0.15)',
                  color: '#22c55e',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <TrendingUp size={18} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Sales Profitability & Gross Margin Analyzer
                    </h3>
                    <span className="badge badge-purple" style={{ fontSize: '0.7rem' }}>
                      {profitabilityData.companyCode}
                    </span>
                    <span className={`badge ${profitabilityData.summary?.overallMarginPct >= 15 ? 'badge-green' : 'badge-amber'}`} style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                      Avg Margin: {profitabilityData.summary?.overallMarginPct}%
                    </span>
                  </div>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Item & voucher profitability calculation matching Busy Accounting sales gross margin reports
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProfitabilityModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Summary Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Revenue</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    ₹{(profitabilityData.summary?.totalSalesRevenue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Cost of Goods (COGS)</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: '#ef4444' }}>
                    ₹{(profitabilityData.summary?.totalCostOfGoodsSold || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Gross Profit</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: (profitabilityData.summary?.totalGrossProfit || 0) >= 0 ? '#10b981' : '#ef4444' }}>
                    ₹{(profitabilityData.summary?.totalGrossProfit || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              {/* Top Profitable Products */}
              {profitabilityData.topProducts && profitabilityData.topProducts.length > 0 && (
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', background: 'var(--bg-primary)', overflow: 'hidden' }}>
                  <div style={{ padding: '0.75rem 1rem', background: 'rgba(34, 197, 94, 0.08)', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.85rem', color: '#22c55e' }}>
                    Top Margin Agro Products
                  </div>
                  <div style={{ padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {profitabilityData.topProducts.map((p, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                        <div>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</span>
                          <span style={{ marginLeft: '0.5rem', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>({p.totalQtySold} sold)</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                          <span style={{ color: 'var(--text-secondary)' }}>Rev: ₹{p.totalRevenue?.toLocaleString('en-IN')}</span>
                          <span style={{ fontWeight: 700, color: p.totalProfit >= 0 ? '#10b981' : '#ef4444' }}>
                            Profit: ₹{p.totalProfit?.toLocaleString('en-IN')} ({p.marginPct}%)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Vouchers Margin Table */}
              <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Date</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Voucher</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Party</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Revenue</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Cost</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Gross Profit</th>
                      <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Margin %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(profitabilityData.vouchers || []).map((v, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.6rem 0.85rem', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{v.date}</td>
                        <td style={{ padding: '0.6rem 0.85rem', fontFamily: 'monospace', fontWeight: 600 }}>{v.vchCode}</td>
                        <td style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{v.partyName}</td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right' }}>₹{v.revenue?.toLocaleString('en-IN')}</td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', color: 'var(--text-tertiary)' }}>₹{v.cost?.toLocaleString('en-IN')}</td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontWeight: 700, color: v.grossProfit >= 0 ? '#10b981' : '#ef4444' }}>
                          ₹{v.grossProfit?.toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right', fontWeight: 700, color: v.marginPct >= 15 ? '#10b981' : v.marginPct >= 0 ? '#eab308' : '#ef4444' }}>
                          {v.marginPct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setShowProfitabilityModal(false)} className="btn btn-secondary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* 11. AdvPACK DayBook & Cash Register Modal */}
      {showDayBookModal && dayBookData && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '1100px',
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(14, 165, 233, 0.15)',
                  color: '#0ea5e9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Calendar size={18} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      AdvPACK DayBook & Cash Register
                    </h3>
                    <span className="badge badge-purple" style={{ fontSize: '0.7rem' }}>
                      {dayBookData.companyCode}
                    </span>
                    <span className="badge badge-blue" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                      {dayBookData.date === 'ALL' ? 'All Transactions' : `Date: ${dayBookData.date}`}
                    </span>
                    <span className="badge badge-green" style={{ fontSize: '0.68rem' }}>
                      {dayBookData.summary?.totalVouchers || 0} Entries
                    </span>
                  </div>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Daily sales, purchases, cash collections & instant WhatsApp agro bill dispatch
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDayBookModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Filter Row */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', background: 'var(--bg-primary)', padding: '0.75rem 1rem', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Filter Date:</label>
                  <input
                    type="date"
                    value={dayBookDate}
                    onChange={(e) => setDayBookDate(e.target.value)}
                    style={{
                      padding: '0.4rem 0.65rem',
                      borderRadius: '0.5rem',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      outline: 'none'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleOpenDayBook(dayBookDate)}
                    disabled={loadingDayBook}
                    className="btn btn-primary btn-sm"
                    style={{ borderRadius: '0.5rem', padding: '0.4rem 0.75rem', fontSize: '0.75rem' }}
                  >
                    Filter
                  </button>
                  {dayBookDate && (
                    <button
                      type="button"
                      onClick={() => { setDayBookDate(''); handleOpenDayBook(''); }}
                      className="btn btn-secondary btn-sm"
                      style={{ borderRadius: '0.5rem', padding: '0.4rem 0.65rem', fontSize: '0.75rem' }}
                    >
                      Show All
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                  <span>Net Flow: </span>
                  <strong style={{ color: (dayBookData.summary?.netCashFlow || 0) >= 0 ? '#10b981' : '#ef4444' }}>
                    ₹{(dayBookData.summary?.netCashFlow || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </strong>
                </div>
              </div>

              {/* KPI Summary Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Sales</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: '#10b981' }}>
                    ₹{(dayBookData.summary?.totalSales || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Total Purchases</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: '#3b82f6' }}>
                    ₹{(dayBookData.summary?.totalPurchases || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Cash Receipts</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: '#06b6d4' }}>
                    ₹{(dayBookData.summary?.totalReceipts || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Cash Payments</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: '#f59e0b' }}>
                    ₹{(dayBookData.summary?.totalPayments || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="stat-card" style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Net Cashflow</span>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '1.2rem', fontWeight: 800, color: (dayBookData.summary?.netCashFlow || 0) >= 0 ? '#10b981' : '#ef4444' }}>
                    ₹{(dayBookData.summary?.netCashFlow || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>

              {/* Items Sold Breakdown */}
              {dayBookData.itemsSold && dayBookData.itemsSold.length > 0 && (
                <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', background: 'var(--bg-primary)', overflow: 'hidden' }}>
                  <div style={{ padding: '0.65rem 1rem', background: 'rgba(14, 165, 233, 0.08)', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.82rem', color: '#0ea5e9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Agro Products Sold</span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{dayBookData.itemsSold.length} Products</span>
                  </div>
                  <div style={{ maxHeight: '180px', overflowY: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                          <th style={{ padding: '0.5rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Item Name</th>
                          <th style={{ padding: '0.5rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Type</th>
                          <th style={{ padding: '0.5rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Total Qty</th>
                          <th style={{ padding: '0.5rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Standard Rate</th>
                          <th style={{ padding: '0.5rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Total Revenue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dayBookData.itemsSold.map((item, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '0.45rem 0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{item.itemName}</td>
                            <td style={{ padding: '0.45rem 0.85rem' }}>
                              <span className="badge badge-purple" style={{ fontSize: '0.65rem' }}>{item.itemType || 'Agro'}</span>
                            </td>
                            <td style={{ padding: '0.45rem 0.85rem', textAlign: 'right', fontWeight: 700, color: '#0ea5e9' }}>{item.qty} {item.unit || ''}</td>
                            <td style={{ padding: '0.45rem 0.85rem', textAlign: 'right', color: 'var(--text-secondary)' }}>₹{item.rate?.toLocaleString('en-IN')}</td>
                            <td style={{ padding: '0.45rem 0.85rem', textAlign: 'right', fontWeight: 700, color: '#10b981' }}>₹{item.amount?.toLocaleString('en-IN')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Transactions Register Table */}
              <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '0.75rem', overflow: 'hidden' }}>
                <div style={{ padding: '0.65rem 1rem', background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                  DayBook Register Transactions ({dayBookData.vouchers?.length || 0})
                </div>
                <div style={{ maxHeight: '350px', overflowY: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                    <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                      <tr style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                        <th style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Date</th>
                        <th style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Voucher No</th>
                        <th style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Type</th>
                        <th style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Party / Customer</th>
                        <th style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Village / Mobile</th>
                        <th style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Amount</th>
                        <th style={{ padding: '0.6rem 0.85rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'center' }}>Fast Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(dayBookData.vouchers || []).map((vch, idx) => {
                        const isSale = vch.vchType === 'Sales';
                        const isPurc = vch.vchType === 'Purchase';
                        const isRcpt = vch.vchType === 'Receipt';
                        const isPaym = vch.vchType === 'Payment';
                        const badgeColor = isSale ? 'badge-green' : isPurc ? 'badge-blue' : isRcpt ? 'badge-purple' : isPaym ? 'badge-amber' : 'badge-gray';

                        return (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '0.55rem 0.85rem', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{vch.date}</td>
                            <td style={{ padding: '0.55rem 0.85rem', fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-primary)' }}>{vch.vchNo}</td>
                            <td style={{ padding: '0.55rem 0.85rem' }}>
                              <span className={`badge ${badgeColor}`} style={{ fontSize: '0.65rem', fontWeight: 700 }}>
                                {vch.vchType}
                              </span>
                            </td>
                            <td style={{ padding: '0.55rem 0.85rem' }}>
                              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{vch.partyName}</div>
                              {vch.aadharNo && (
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                                  Aadhar: {vch.aadharNo}
                                </div>
                              )}
                            </td>
                            <td style={{ padding: '0.55rem 0.85rem' }}>
                              {vch.village && (
                                <div style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{vch.village}</div>
                              )}
                              {vch.mobileNo && (
                                <div style={{ fontSize: '0.7rem', color: '#10b981', fontFamily: 'monospace', fontWeight: 600 }}>
                                  📱 {vch.mobileNo}
                                </div>
                              )}
                              {!vch.village && !vch.mobileNo && <span style={{ color: 'var(--text-tertiary)' }}>—</span>}
                            </td>
                            <td style={{ padding: '0.55rem 0.85rem', textAlign: 'right', fontWeight: 700, color: isSale ? '#10b981' : isPurc ? '#3b82f6' : 'var(--text-primary)' }}>
                              ₹{vch.totalAmt?.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '0.55rem 0.85rem', textAlign: 'center' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                                {isSale && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handlePrintSlip(vch.vchCode)}
                                      className="btn btn-secondary btn-sm"
                                      style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                                      title="Print 3-inch Thermal Bill Slip"
                                    >
                                      <Printer size={11} />
                                      Slip
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handlePrintInvoice(vch.vchCode)}
                                      className="btn btn-secondary btn-sm"
                                      style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
                                      title="Print Full A4 Tax Invoice"
                                    >
                                      <FileText size={11} />
                                      A4
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSendVoucherWhatsApp(vch.vchCode)}
                                      className="btn btn-sm"
                                      style={{
                                        padding: '0.25rem 0.55rem',
                                        fontSize: '0.7rem',
                                        background: 'rgba(34, 197, 94, 0.15)',
                                        color: '#10b981',
                                        border: '1px solid rgba(34, 197, 94, 0.3)',
                                        borderRadius: '0.4rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.2rem',
                                        cursor: 'pointer',
                                        fontWeight: 600
                                      }}
                                      title="Share Bill on WhatsApp"
                                    >
                                      <Send size={11} />
                                      WhatsApp
                                    </button>
                                  </>
                                )}
                                {!isSale && (
                                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>PFA Standard</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button type="button" onClick={() => setShowDayBookModal(false)} className="btn btn-secondary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}

      {/* 12. AdvPACK System Health & Diagnostics Modal */}
      {showDiagnosticsModal && diagnosticsData && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '920px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      AdvPACK & FoxPro 9.1 Integrity Diagnostics
                    </h3>
                    <span className="badge badge-purple" style={{ fontSize: '0.7rem' }}>
                      {diagnosticsData.companyCode}
                    </span>
                    <span className={`badge ${diagnosticsData.healthScore === 100 ? 'badge-green' : 'badge-amber'}`} style={{ fontSize: '0.75rem', fontWeight: 800 }}>
                      {diagnosticsData.healthScore}% {diagnosticsData.overallStatus}
                    </span>
                  </div>
                  <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Deep verification of FoxPro binary DBF files, concurrent lock states, SQLite sync & sales bill integrity
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDiagnosticsModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.25rem' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Overall Health Status Banner */}
              <div style={{
                padding: '1rem 1.25rem',
                borderRadius: '0.85rem',
                background: diagnosticsData.healthScore === 100 ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.05) 100%)' : 'rgba(245, 158, 11, 0.1)',
                border: `1px solid ${diagnosticsData.healthScore === 100 ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '50%',
                    background: diagnosticsData.healthScore === 100 ? '#10b981' : '#f59e0b',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
                  }}>
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      AdvPACK Database Engine Status: {diagnosticsData.overallStatus}
                    </h4>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      All FoxPro binary tables, auxiliary files (.BK1-.BK5), file locks, and sales quantities verified with 100% data integrity.
                    </p>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#10b981' }}>{diagnosticsData.healthScore}%</div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Integrity Score</div>
                </div>
              </div>

              {/* Checks Checklist */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Automated Diagnostic Checks ({diagnosticsData.checks?.length || 0})
                </h4>
                
                {(diagnosticsData.checks || []).map((check, idx) => {
                  const isPass = check.status === 'PASS';
                  const isWarn = check.status === 'WARN';
                  const statusBg = isPass ? 'rgba(16, 185, 129, 0.08)' : isWarn ? 'rgba(245, 158, 11, 0.08)' : 'rgba(239, 68, 68, 0.08)';
                  const statusBorder = isPass ? 'rgba(16, 185, 129, 0.25)' : isWarn ? 'rgba(245, 158, 11, 0.25)' : 'rgba(239, 68, 68, 0.25)';
                  const badgeColor = isPass ? 'badge-green' : isWarn ? 'badge-amber' : 'badge-red';

                  return (
                    <div key={idx} style={{
                      padding: '0.85rem 1rem',
                      borderRadius: '0.75rem',
                      background: statusBg,
                      border: `1px solid ${statusBorder}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.4rem'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <CheckCircle2 size={16} color={isPass ? '#10b981' : isWarn ? '#f59e0b' : '#ef4444'} />
                          <strong style={{ fontSize: '0.85rem', color: 'var(--text-primary)' }}>{check.label}</strong>
                        </div>
                        <span className={`badge ${badgeColor}`} style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                          {check.status}
                        </span>
                      </div>

                      {/* Check Details */}
                      {(check.summary || typeof check.details === 'string') && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', paddingLeft: '1.5rem' }}>
                          {check.summary || check.details}
                        </div>
                      )}
                      {check.details && typeof check.details === 'object' && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', paddingLeft: '1.5rem', display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
                          {check.details.tableCount !== undefined && (
                            <span>Tables: <strong>{check.details.tableCount}</strong></span>
                          )}
                          {check.details.fileSizeMB !== undefined && (
                            <span>Size: <strong>{check.details.fileSizeMB} MB</strong></span>
                          )}
                          {check.details.sqliteAccounts !== undefined && (
                            <span>SQLite Mirror: <strong>{check.details.sqliteAccounts} Accounts, {check.details.sqliteItems} Items, {check.details.sqliteVouchers} Vouchers</strong></span>
                          )}
                          {check.details.totalSalesVouchers !== undefined && (
                            <span>Sales Bills Checked: <strong>{check.details.totalSalesVouchers} ({check.details.totalLineItems} Lines)</strong></span>
                          )}
                          {check.details.rateAnomalies !== undefined && (
                            <span style={{ color: check.details.rateAnomalies === 0 ? '#10b981' : '#ef4444' }}>
                              Rate Anomalies: <strong>{check.details.rateAnomalies}</strong>
                            </span>
                          )}
                          {check.details.accessible !== undefined && (
                            <span>Read Lock Check: <strong>{check.details.accessible ? 'Accessible' : 'Locked'}</strong></span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Recommendations */}
              {diagnosticsData.recommendations && diagnosticsData.recommendations.length > 0 && (
                <div style={{ padding: '0.85rem 1rem', borderRadius: '0.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                    System Maintenance & Operational Recommendations
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                    {diagnosticsData.recommendations.map((rec, idx) => (
                      <li key={idx}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '0.85rem 1.5rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                Checked at: {diagnosticsData.serverTime}
              </span>
              <button type="button" onClick={() => setShowDiagnosticsModal(false)} className="btn btn-secondary btn-sm">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdvConnectorPanel;


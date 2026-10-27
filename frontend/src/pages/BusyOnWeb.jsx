import React, { useState, useEffect, useMemo, useRef } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { 
  Globe, Server, Zap, RefreshCw, CheckCircle2, AlertCircle, 
  Search, Package, Edit3, Save, RotateCcw, FileCode, Check, 
  Layers, Tag, DollarSign, ShieldCheck, History, ArrowRight,
  ExternalLink, Info, Filter, Plus, ChevronRight, Hash, Box,
  Users, UserPlus, Phone, MapPin, Building2, CreditCard, Shield, AlertTriangle,
  TrendingUp, ShoppingCart, Receipt as ReceiptIcon, ClipboardList,
  FileText, Truck, ArrowLeftRight, Wallet, Database, Sparkles, ChevronDown, Eye
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSearchParams } from 'react-router-dom';
import BulkPriceEditor from '../components/busyWeb/BulkPriceEditor';
import PaymentReceiptEntry from '../components/busyWeb/PaymentReceiptEntry';
import RecentWebVouchers from '../components/busyWeb/RecentWebVouchers';
import SalesBillEntry from '../components/busyWeb/SalesBillEntry';
import PurchaseBillEntry from '../components/busyWeb/PurchaseBillEntry';
import PosTerminal from '../components/busyWeb/PosTerminal';
import StockTransferEntry from '../components/busyWeb/StockTransferEntry';
import SalesReturnEntry from '../components/busyWeb/SalesReturnEntry';
import ContraCashFlowEntry from '../components/busyWeb/ContraCashFlowEntry';
import PurchaseReturnEntry from '../components/busyWeb/PurchaseReturnEntry';
import SupplierPaymentExpenseEntry from '../components/busyWeb/SupplierPaymentExpenseEntry';
import UniversalVoucherModifier from '../components/busyWeb/UniversalVoucherModifier';
import GlobalCommandPalette from '../components/busyWeb/GlobalCommandPalette';
import PartyLedgerPeekModal from '../components/busyWeb/PartyLedgerPeekModal';
import QuickAddPartyModal from '../components/busyWeb/QuickAddPartyModal';
import QuickAddItemModal from '../components/busyWeb/QuickAddItemModal';

export default function BusyOnWeb() {
  const { selectedCompany } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.code || 'default';

  // Server & Direct BDS Engine Status
  const [serverStatus, setServerStatus] = useState({
    loading: true,
    online: false,
    port: 981,
    latencyMs: null,
    server: '',
    directBdsActive: true,
    bdsPath: '',
    mode: 'STANDALONE_BDS',
    error: null,
    checkedAt: null
  });

  // Items State
  const [items, setItems] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [selectedItem, setSelectedItem] = useState(null);

  // Edit Form State (Items)
  const [editForm, setEditForm] = useState({
    name: '',
    printName: '',
    itemCode: '',
    parentGrp: '',
    hsnCode: '',
    taxCategory: 'GST 18%',
    mfgData: '',
    salePrice: '',
    purchasePrice: '',
    mrp: '',
    minSalePrice: '',
    mainUnit: 'BOTTLE',
    altUnit: 'CASE',
    conFactor: '12',
    notes: ''
  });

  // Parties / Accounts State
  const [accounts, setAccounts] = useState([]);
  const [accountGroups, setAccountGroups] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [partySearchQuery, setPartySearchQuery] = useState('');
  const [selectedAccountGroup, setSelectedAccountGroup] = useState('ALL');
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [accountStats, setAccountStats] = useState({ totalDebtors: 0, totalCreditors: 0, totalWithGst: 0 });

  // Edit Form State (Parties)
  const [accountEditForm, setAccountEditForm] = useState({
    name: '',
    printName: '',
    parentGrp: 'Sundry Debtors',
    address: '',
    address2: '',
    city: '',
    state: '',
    pincode: '',
    mobileNo: '',
    email: '',
    gstNo: '',
    panNo: '',
    creditLimit: '',
    creditDays: '30',
    notes: ''
  });
  const [savingAccount, setSavingAccount] = useState(false);

  // GST Validation State
  const [gstValidation, setGstValidation] = useState({
    checked: false,
    valid: null,
    stateCode: '',
    stateName: '',
    pan: '',
    entityType: '',
    message: ''
  });

  // New Account Form State
  const [newAccountForm, setNewAccountForm] = useState({
    name: '',
    printName: '',
    parentGrp: 'Sundry Debtors',
    address: '',
    address2: '',
    city: '',
    state: '',
    pincode: '',
    mobileNo: '',
    email: '',
    gstNo: '',
    panNo: '',
    openingBal: 0,
    creditLimit: '',
    creditDays: '30'
  });
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [newAccountGstValidation, setNewAccountGstValidation] = useState({
    checked: false,
    valid: null,
    stateCode: '',
    stateName: '',
    pan: '',
    entityType: '',
    message: ''
  });

  // Active Tab synchronized with URL search parameter (?tab=POS, ?tab=SALES_BILL, etc.)
  const [searchParams, setSearchParams] = useSearchParams();
  const rawUrlTab = searchParams.get('tab');
  const VALID_TABS = useMemo(() => [
    'POS', 'SALES_BILL', 'PURCHASE_BILL', 'PURCHASE_RETURN', 'SALES_RETURN', 'PAYMENT', 'CONTRA',
    'VOUCHER_MODIFY', 'STOCK_TRANSFER', 'PARTY_MODIFY', 'MODIFY', 'RECEIPT', 'BULK_PRICE', 'REGISTER', 'PARTY_ADD', 'ADD', 'AUDIT'
  ], []);

  const [saving, setSaving] = useState(false);
  const [showXmlModal, setShowXmlModal] = useState(false);
  const [generatedXml, setGeneratedXml] = useState('');
  const [xmlModalTitle, setXmlModalTitle] = useState('Generated BUSY XML Payload (Port 981)');
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [voucherRefreshCount, setVoucherRefreshCount] = useState(0);

  // Grouped Navigation Categories for BusySync System UI
  const WORKSPACE_CATEGORIES = useMemo(() => [
    {
      id: 'billing',
      label: 'Billing & POS',
      badge: '3',
      icon: <Zap size={14} />,
      tabs: [
        { id: 'POS', label: 'Quick POS Counter', icon: <Zap size={13} />, badge: 'Fast POS' },
        { id: 'SALES_BILL', label: 'Sales Bill (Invoice)', icon: <FileText size={13} /> },
        { id: 'SALES_RETURN', label: 'Sales Return (Credit Note)', icon: <RotateCcw size={13} /> }
      ]
    },
    {
      id: 'purchase',
      label: 'Purchases & Inward',
      badge: '2',
      icon: <Truck size={14} />,
      tabs: [
        { id: 'PURCHASE_BILL', label: 'Purchase Bill (Inward)', icon: <Truck size={13} /> },
        { id: 'PURCHASE_RETURN', label: 'Purchase Return (Debit Note)', icon: <Truck size={13} /> }
      ]
    },
    {
      id: 'cash_bank',
      label: 'Cash & Banking',
      badge: '3',
      icon: <Wallet size={14} />,
      tabs: [
        { id: 'PAYMENT', label: 'Supplier Payment & Expenses', icon: <Wallet size={13} /> },
        { id: 'RECEIPT', label: 'Payment Receipt', icon: <ReceiptIcon size={13} /> },
        { id: 'CONTRA', label: 'Contra & Cash Register', icon: <ArrowLeftRight size={13} /> }
      ]
    },
    {
      id: 'operations',
      label: 'Voucher Studio',
      badge: '3',
      icon: <Edit3 size={14} />,
      tabs: [
        { id: 'VOUCHER_MODIFY', label: 'Modify Vouchers', icon: <Edit3 size={13} />, badge: 'Universal' },
        { id: 'STOCK_TRANSFER', label: 'Stock Transfer', icon: <ArrowLeftRight size={13} /> },
        { id: 'BULK_PRICE', label: 'Bulk Price & Price Lists', icon: <TrendingUp size={13} /> }
      ]
    },
    {
      id: 'masters',
      label: 'Masters & Registry',
      badge: `${(accounts?.length || 0) + (items?.length || 0)}`,
      icon: <Users size={14} />,
      tabs: [
        { id: 'PARTY_MODIFY', label: 'Party Masters', icon: <Users size={13} />, badge: accounts?.length || undefined },
        { id: 'MODIFY', label: 'Item Masters', icon: <Package size={13} />, badge: items?.length || undefined },
        { id: 'REGISTER', label: 'Vouchers Register', icon: <ClipboardList size={13} /> },
        { id: 'PARTY_ADD', label: '+ Add Party', icon: <UserPlus size={13} /> },
        { id: 'ADD', label: '+ Add Item', icon: <Plus size={13} /> },
        { id: 'AUDIT', label: 'Audit History', icon: <History size={13} />, badge: auditLogs?.length || undefined }
      ]
    }
  ], [accounts?.length, items?.length, auditLogs?.length]);

  const getCategoryForTab = (tabId) => {
    for (const cat of WORKSPACE_CATEGORIES) {
      if (cat.tabs.some(t => t.id === tabId)) return cat.id;
    }
    return 'billing';
  };

  const initialTab = (rawUrlTab && VALID_TABS.includes(rawUrlTab)) ? rawUrlTab : 'POS';
  const [activeTab, setActiveTabState] = useState(initialTab);
  const [activeCategory, setActiveCategory] = useState(() => getCategoryForTab(initialTab));
  const [modifyTargetVoucher, setModifyTargetVoucher] = useState(null);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showQuickPartyModal, setShowQuickPartyModal] = useState(false);
  const [showQuickItemModal, setShowQuickItemModal] = useState(false);
  const [ledgerPeekTarget, setLedgerPeekTarget] = useState({ isOpen: false, partyCode: null, partyName: null });

  const setActiveTab = (tabId) => {
    setActiveTabState(tabId);
    setSearchParams({ tab: tabId }, { replace: true });
    const targetCat = getCategoryForTab(tabId);
    setActiveCategory(targetCat);
    if (tabId === 'PARTY_MODIFY' && typeof fetchAccounts === 'function') fetchAccounts();
    if (tabId === 'AUDIT' && typeof fetchAuditLogs === 'function') fetchAuditLogs();
  };

  const handleOpenPartyModifyFromSearch = (code) => {
    setActiveTab('PARTY_MODIFY');
    const matched = accounts.find(a => String(a.masterCode) === String(code) || String(a.id) === String(code));
    if (matched) selectAccountForEdit(matched);
  };

  const handleOpenItemModifyFromSearch = (code) => {
    setActiveTab('MODIFY');
    const matched = items.find(i => String(i.itemCode) === String(code) || String(i.id) === String(code));
    if (matched) selectItemForEdit(matched);
  };

  const handleOpenVoucherModifyFromSearch = (vchNoOrCode) => {
    setModifyTargetVoucher(vchNoOrCode);
    setActiveTab('VOUCHER_MODIFY');
  };

  const handleOpenLedgerPeek = (partyCode, partyName) => {
    setLedgerPeekTarget({ isOpen: true, partyCode, partyName });
  };

  // Global Keyboard Shortcuts (Ctrl+K, F2, F4, F7, F9)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName);
      
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette(prev => !prev);
        return;
      }

      if (!isInput) {
        if (e.key === 'F2') {
          e.preventDefault();
          setActiveTab('POS');
        } else if (e.key === 'F4') {
          e.preventDefault();
          setActiveTab('CONTRA');
        } else if (e.key === 'F7') {
          e.preventDefault();
          setActiveTab('VOUCHER_MODIFY');
        } else if (e.key === 'F9') {
          e.preventDefault();
          setActiveTab('REGISTER');
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Sync state if URL search param changes (e.g. user clicked sidebar submodule link or back button)
  useEffect(() => {
    if (rawUrlTab && VALID_TABS.includes(rawUrlTab) && rawUrlTab !== activeTab) {
      setActiveTabState(rawUrlTab);
      const targetCat = getCategoryForTab(rawUrlTab);
      setActiveCategory(targetCat);
      if (rawUrlTab === 'PARTY_MODIFY' && typeof fetchAccounts === 'function') fetchAccounts();
      if (rawUrlTab === 'AUDIT' && typeof fetchAuditLogs === 'function') fetchAuditLogs();
    }
  }, [rawUrlTab, activeTab, VALID_TABS, WORKSPACE_CATEGORIES]);

  // Set default ?tab=POS in URL on mount if none specified
  useEffect(() => {
    if (!searchParams.get('tab')) {
      setSearchParams({ tab: initialTab }, { replace: true });
    }
  }, []);

  const activeCategoryData = useMemo(() => {
    return WORKSPACE_CATEGORIES.find(c => c.id === activeCategory) || WORKSPACE_CATEGORIES[0];
  }, [activeCategory, WORKSPACE_CATEGORIES]);

  const activeTabMeta = useMemo(() => {
    for (const cat of WORKSPACE_CATEGORIES) {
      const match = cat.tabs.find(t => t.id === activeTab);
      if (match) return { label: match.label, categoryLabel: cat.label, icon: match.icon };
    }
    return { label: activeTab, categoryLabel: 'Operations', icon: <FileText size={13} /> };
  }, [activeTab, WORKSPACE_CATEGORIES]);

  // New Item Form
  const [newItemForm, setNewItemForm] = useState({
    name: '',
    printName: '',
    itemCode: '',
    parentGrp: '',
    hsnCode: '',
    taxCategory: 'GST 18%',
    mfgData: '',
    openingStock: 0,
    salePrice: '',
    mrp: ''
  });
  const [creatingItem, setCreatingItem] = useState(false);

  // 1. Check Busy Web Server & Direct BDS Engine Status
  const checkServerStatus = async () => {
    setServerStatus(prev => ({ ...prev, loading: true }));
    try {
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const res = await fetch(`/api/busy-web/status?companyCode=${compCode}`);
      const data = await res.json();
      setServerStatus({
        loading: false,
        online: Boolean(data && data.online),
        port: data.port || 981,
        latencyMs: data.latencyMs || null,
        server: data.server || 'Busy 21 Web Server',
        directBdsActive: data.directBdsActive !== undefined ? data.directBdsActive : true,
        bdsPath: data.bdsInfo?.path || '',
        mode: data.mode || (data.online ? 'HYBRID' : 'STANDALONE_BDS'),
        error: data.online ? null : (data.error || null),
        checkedAt: new Date().toLocaleTimeString()
      });
    } catch (e) {
      setServerStatus(prev => ({
        ...prev,
        loading: false,
        online: false,
        error: e.message,
        checkedAt: new Date().toLocaleTimeString()
      }));
    }
  };

  // 2. Fetch Items
  const fetchItems = async () => {
    setLoadingItems(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const params = new URLSearchParams({
        search: searchQuery,
        group: selectedGroup,
        limit: 250
      });
      if (selectedCompany?.id) params.append('companyId', selectedCompany.id);
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      if (compCode) params.append('companyCode', compCode);

      const res = await fetch(`/api/busy-web/items?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        }
      });
      const data = await res.json();
      if (data && data.success) {
        setItems(data.items || []);
        setGroups(data.groups || []);
        // Auto select first item if none selected
        if (!selectedItem && data.items && data.items.length > 0) {
          selectItemForEdit(data.items[0]);
        }
      }
    } catch (e) {
      console.error('Failed to load items:', e);
    } finally {
      setLoadingItems(false);
    }
  };

  // 3. Fetch Audit Logs
  const fetchAuditLogs = async () => {
    setLoadingAudit(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const res = await fetch('/api/busy-web/history', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (data && data.success) {
        setAuditLogs(data.logs || []);
      }
    } catch (e) {
      console.error('Failed to load audit logs:', e);
    } finally {
      setLoadingAudit(false);
    }
  };

  useEffect(() => {
    checkServerStatus();
    fetchItems();
    fetchAccounts();
  }, [selectedCompany]);

  // Real-time automatic background refresh on BDS delta sync
  useEffect(() => {
    const socket = io();
    const handleDeltaSync = (data) => {
      if (!data?.companyCode || !selectedCompany?.companyCode || data.companyCode.toUpperCase() === selectedCompany.companyCode.toUpperCase()) {
        fetchItems();
        fetchAccounts();
      }
    };

    socket.on('bds_delta_synced', handleDeltaSync);
    socket.on('sync_complete', handleDeltaSync);

    return () => {
      socket.off('bds_delta_synced', handleDeltaSync);
      socket.off('sync_complete', handleDeltaSync);
      socket.disconnect();
    };
  }, [selectedCompany]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchItems();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedGroup]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAccounts();
    }, 300);
    return () => clearTimeout(timer);
  }, [partySearchQuery, selectedAccountGroup]);

  // Select Item for Edit
  const selectItemForEdit = (item) => {
    setSelectedItem(item);
    setEditForm({
      name: item.name || '',
      printName: item.name || '',
      itemCode: item.itemCode || '',
      parentGrp: item.parentGrp || '',
      hsnCode: item.hsnCode || '',
      taxCategory: item.taxCategory || 'GST 18%',
      mfgData: item.mfgData || '',
      salePrice: '',
      purchasePrice: '',
      mrp: '',
      minSalePrice: '',
      mainUnit: 'BOTTLE',
      altUnit: 'CASE',
      conFactor: '12',
      notes: ''
    });
  };

  // Check which fields are modified
  const modifiedFields = useMemo(() => {
    if (!selectedItem) return [];
    const diffs = [];
    if (editForm.name.trim().toUpperCase() !== (selectedItem.name || '').toUpperCase()) {
      diffs.push({ field: 'Item Name', oldVal: selectedItem.name, newVal: editForm.name.toUpperCase() });
    }
    if (editForm.parentGrp.trim().toUpperCase() !== (selectedItem.parentGrp || '').toUpperCase()) {
      diffs.push({ field: 'Group', oldVal: selectedItem.parentGrp || 'None', newVal: editForm.parentGrp.toUpperCase() });
    }
    if (editForm.hsnCode.trim() !== (selectedItem.hsnCode || '').trim()) {
      diffs.push({ field: 'HSN Code', oldVal: selectedItem.hsnCode || 'None', newVal: editForm.hsnCode.trim() });
    }
    if (editForm.taxCategory.trim() !== (selectedItem.taxCategory || '').trim()) {
      diffs.push({ field: 'Tax Category', oldVal: selectedItem.taxCategory || 'None', newVal: editForm.taxCategory.trim() });
    }
    if (editForm.mfgData.trim().toUpperCase() !== (selectedItem.mfgData || '').toUpperCase()) {
      diffs.push({ field: 'Brand / Mfg', oldVal: selectedItem.mfgData || 'None', newVal: editForm.mfgData.toUpperCase() });
    }
    if (editForm.salePrice) {
      diffs.push({ field: 'Sale Price', oldVal: '—', newVal: `₹${editForm.salePrice}` });
    }
    if (editForm.mrp) {
      diffs.push({ field: 'MRP', oldVal: '—', newVal: `₹${editForm.mrp}` });
    }
    return diffs;
  }, [selectedItem, editForm]);

  // Handle Save Modification
  const handleSaveModification = async (e) => {
    if (e) e.preventDefault();
    if (!selectedItem) return;

    if (!editForm.name.trim()) {
      toast.error('Item name cannot be empty');
      return;
    }

    setSaving(true);
    const toastId = toast.loading(`Pushing modification for "${editForm.name}" to BUSY ERP...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const res = await fetch('/api/busy-web/item/modify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify({
          itemCode: selectedItem.itemCode,
          companyId: selectedCompany?.id,
          companyCode: compCode,
          ...editForm
        })
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(data.message || 'Item updated in BUSY ERP and BusySync!', { id: toastId });
        // Update local items list
        setItems(prev => prev.map(i => i.itemCode === selectedItem.itemCode ? { ...i, ...data.item } : i));
        setSelectedItem(prev => ({ ...prev, ...data.item }));
        fetchAuditLogs();
      } else {
        toast.error(data?.error || 'Failed to update item in BUSY', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  // Handle Create New Item
  const handleCreateNewItem = async (e) => {
    e.preventDefault();
    if (!newItemForm.name.trim()) {
      toast.error('Item name is required');
      return;
    }

    setCreatingItem(true);
    const toastId = toast.loading(`Creating item "${newItemForm.name}" in BUSY ERP...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const res = await fetch('/api/busy-web/item/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify({
          ...newItemForm,
          companyId: selectedCompany?.id,
          companyCode: compCode
        })
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(data.message || 'Item created successfully in BUSY BDS!', { id: toastId });
        setNewItemForm({
          name: '',
          printName: '',
          itemCode: '',
          parentGrp: '',
          hsnCode: '',
          taxCategory: 'GST 18%',
          mfgData: '',
          openingStock: 0,
          salePrice: '',
          mrp: ''
        });
        setActiveTab('MODIFY');
        fetchItems();
      } else {
        toast.error(data?.error || 'Failed to create item', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setCreatingItem(false);
    }
  };



  // ── PARTY / ACCOUNT MASTER HANDLERS ──

  // 1. Fetch Accounts
  const fetchAccounts = async () => {
    setLoadingAccounts(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const params = new URLSearchParams({
        search: partySearchQuery,
        group: selectedAccountGroup,
        limit: 250
      });
      if (selectedCompany?.id) params.append('companyId', selectedCompany.id);
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      if (compCode) params.append('companyCode', compCode);

      const res = await fetch(`/api/busy-web/accounts?${params.toString()}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        }
      });
      const data = await res.json();
      if (data && data.success) {
        setAccounts(data.accounts || []);
        setAccountGroups(data.groups || []);
        if (data.stats) setAccountStats(data.stats);
        if (!selectedAccount && data.accounts && data.accounts.length > 0) {
          selectAccountForEdit(data.accounts[0]);
        }
      }
    } catch (e) {
      console.error('Failed to load accounts:', e);
    } finally {
      setLoadingAccounts(false);
    }
  };

  // 2. Select Account for Edit
  const selectAccountForEdit = (acc) => {
    setSelectedAccount(acc);
    setAccountEditForm({
      name: acc.name || '',
      printName: acc.name || '',
      parentGrp: acc.parentGrp || 'Sundry Debtors',
      address: acc.address || '',
      address2: '',
      city: '',
      state: '',
      pincode: '',
      mobileNo: acc.mobileNo || '',
      email: '',
      gstNo: acc.gstNo || '',
      panNo: acc.panNo || '',
      creditLimit: acc.creditLimit ? String(acc.creditLimit) : '',
      creditDays: acc.creditDays ? String(acc.creditDays) : '30',
      notes: ''
    });
    if (acc.gstNo) {
      handleValidateGst(acc.gstNo, false);
    } else {
      setGstValidation({ checked: false, valid: null, stateCode: '', stateName: '', pan: '', entityType: '', message: '' });
    }
  };

  // 3. Live GSTIN Validation and State / PAN Extraction
  const handleValidateGst = async (gstin, isNew = false) => {
    const raw = (gstin || '').trim().toUpperCase();
    if (!raw) {
      const emptyState = { checked: false, valid: null, stateCode: '', stateName: '', pan: '', entityType: '', message: '' };
      if (isNew) setNewAccountGstValidation(emptyState);
      else setGstValidation(emptyState);
      return;
    }
    try {
      const res = await fetch(`/api/busy-web/gst-lookup/${encodeURIComponent(raw)}`);
      const data = await res.json();
      if (data && data.success) {
        const valResult = {
          checked: true,
          valid: data.valid,
          stateCode: data.stateCode,
          stateName: data.stateName,
          pan: data.pan,
          entityType: data.entityType,
          message: data.message
        };
        if (isNew) {
          setNewAccountGstValidation(valResult);
          if (data.valid) {
            setNewAccountForm(prev => ({
              ...prev,
              panNo: prev.panNo || data.pan,
              state: prev.state || data.stateName
            }));
          }
        } else {
          setGstValidation(valResult);
          if (data.valid) {
            setAccountEditForm(prev => ({
              ...prev,
              panNo: prev.panNo || data.pan,
              state: prev.state || data.stateName
            }));
          }
        }
      }
    } catch (_) {}
  };

  // 4. Party Modified Fields Diff Bar
  const accountModifiedFields = useMemo(() => {
    if (!selectedAccount) return [];
    const diffs = [];
    if (accountEditForm.name.trim().toUpperCase() !== (selectedAccount.name || '').toUpperCase()) {
      diffs.push({ field: 'Party Name', oldVal: selectedAccount.name, newVal: accountEditForm.name.toUpperCase() });
    }
    if (accountEditForm.parentGrp.trim().toUpperCase() !== (selectedAccount.parentGrp || '').toUpperCase()) {
      diffs.push({ field: 'Group', oldVal: selectedAccount.parentGrp || 'None', newVal: accountEditForm.parentGrp });
    }
    if ((accountEditForm.gstNo || '').trim().toUpperCase() !== (selectedAccount.gstNo || '').trim().toUpperCase()) {
      diffs.push({ field: 'GSTIN', oldVal: selectedAccount.gstNo || 'None', newVal: (accountEditForm.gstNo || '').toUpperCase() || 'Removed' });
    }
    if ((accountEditForm.mobileNo || '').trim() !== (selectedAccount.mobileNo || '').trim()) {
      diffs.push({ field: 'Mobile', oldVal: selectedAccount.mobileNo || 'None', newVal: accountEditForm.mobileNo || 'Removed' });
    }
    if ((accountEditForm.address || '').trim() !== (selectedAccount.address || '').trim()) {
      diffs.push({ field: 'Address', oldVal: selectedAccount.address || 'None', newVal: accountEditForm.address || 'Removed' });
    }
    if (accountEditForm.creditLimit && parseFloat(accountEditForm.creditLimit) !== (selectedAccount.creditLimit || 0)) {
      diffs.push({ field: 'Credit Limit', oldVal: `₹${selectedAccount.creditLimit || 0}`, newVal: `₹${accountEditForm.creditLimit}` });
    }
    if (accountEditForm.creditDays && parseInt(accountEditForm.creditDays, 10) !== (selectedAccount.creditDays || 30)) {
      diffs.push({ field: 'Credit Days', oldVal: `${selectedAccount.creditDays || 30} days`, newVal: `${accountEditForm.creditDays} days` });
    }
    return diffs;
  }, [selectedAccount, accountEditForm]);

  // 5. Save Account Modification
  const handleSaveAccountModification = async (e) => {
    if (e) e.preventDefault();
    if (!selectedAccount) return;

    if (!accountEditForm.name.trim()) {
      toast.error('Party name cannot be empty');
      return;
    }

    setSavingAccount(true);
    const toastId = toast.loading(`Pushing "${accountEditForm.name}" to BUSY ERP...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const res = await fetch('/api/busy-web/account/modify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify({
          masterCode: selectedAccount.masterCode,
          companyId: selectedCompany?.id,
          companyCode: compCode,
          ...accountEditForm
        })
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(data.message || 'Party updated in BUSY ERP and BusySync!', { id: toastId });
        setAccounts(prev => prev.map(a => a.masterCode === selectedAccount.masterCode ? { ...a, ...data.account } : a));
        setSelectedAccount(prev => ({ ...prev, ...data.account }));
        fetchAuditLogs();
      } else {
        toast.error(data?.error || 'Failed to update party in BUSY', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setSavingAccount(false);
    }
  };

  // 6. Create New Account
  const handleCreateNewAccount = async (e) => {
    e.preventDefault();
    if (!newAccountForm.name.trim()) {
      toast.error('Party name is required');
      return;
    }

    setCreatingAccount(true);
    const toastId = toast.loading(`Creating party "${newAccountForm.name}" in BUSY ERP...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;
      const res = await fetch('/api/busy-web/account/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify({
          ...newAccountForm,
          companyId: selectedCompany?.id,
          companyCode: compCode
        })
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(data.message || 'Party created successfully in BUSY BDS!', { id: toastId });
        setNewAccountForm({
          name: '',
          printName: '',
          parentGrp: 'Sundry Debtors',
          address: '',
          address2: '',
          city: '',
          state: '',
          pincode: '',
          mobileNo: '',
          email: '',
          gstNo: '',
          panNo: '',
          openingBal: 0,
          creditLimit: '',
          creditDays: '30'
        });
        setActiveTab('PARTY_MODIFY');
        fetchAccounts();
      } else {
        toast.error(data?.error || 'Failed to create party', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setCreatingAccount(false);
    }
  };



  return (
    <div className="page-wrapper" style={{ maxWidth: 1600, margin: '0 auto' }}>
      
      {/* ── 1. UNIFIED SYSTEM EXECUTIVE COMMAND HERO BANNER ── */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        padding: '1.25rem 1.5rem',
        marginBottom: '1.25rem',
        boxShadow: 'var(--shadow-sm)',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Subtle decorative ambient gradient line at top */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background: 'linear-gradient(90deg, #3b82f6 0%, #8b5cf6 50%, #10b981 100%)'
        }} />

        {/* Top Meta Bar: Breadcrumbs & Live Engine Indicators */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          paddingBottom: '0.85rem',
          marginBottom: '0.85rem',
          borderBottom: '1px solid var(--border-subtle)'
        }}>
          {/* Breadcrumb + Active Company Pill */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.72rem',
              fontWeight: 800,
              color: 'var(--text-tertiary)',
              textTransform: 'uppercase',
              letterSpacing: '0.06em'
            }}>
              <Globe size={13} color="var(--accent-primary)" />
              Operations &bull; Live Database Sync
            </span>
            <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>/</span>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              background: 'var(--glass-bg-hover)',
              padding: '0.25rem 0.65rem',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--text-primary)'
            }}>
              <Building2 size={13} color="var(--accent-primary)" />
              <span>{selectedCompany?.name || 'G AND COUNTRY LIQUAR'}</span>
              <span style={{
                fontSize: '0.65rem',
                padding: '0.1rem 0.35rem',
                borderRadius: 4,
                background: 'rgba(37, 99, 235, 0.1)',
                color: 'var(--accent-primary)',
                fontFamily: 'monospace'
              }}>
                {selectedCompany?.companyCode || selectedCompany?.code || 'COMP0002'}
              </span>
            </div>
          </div>

          {/* Engine Status Cluster */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {/* Direct BDS Engine Badge */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.25rem 0.65rem',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 700,
              background: 'rgba(16, 185, 129, 0.1)',
              color: '#10b981',
              border: '1px solid rgba(16, 185, 129, 0.3)'
            }} title={`Direct BDS Engine: ${serverStatus.bdsPath || 'Direct Access via OLEDB'}`}>
              <span style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: '#10b981',
                boxShadow: '0 0 8px #10b981',
                display: 'inline-block'
              }} />
              <span>⚡ Direct BDS Engine: Active</span>
            </div>

            {/* Target Database File */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.25rem 0.6rem',
              borderRadius: 'var(--radius-md)',
              fontSize: '0.72rem',
              fontWeight: 600,
              fontFamily: 'monospace',
              background: 'var(--bg-tertiary)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)'
            }} title={serverStatus.bdsPath || 'C:\\Busy Data\\db12026.bds'}>
              <Database size={12} color="var(--accent-warning)" />
              <span>{serverStatus.bdsPath ? serverStatus.bdsPath.split('\\').pop() : 'db12026.bds'}</span>
            </div>

            {/* Bridge Port 981 / Latency */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.25rem 0.6rem',
              borderRadius: 'var(--radius-md)',
              fontSize: '0.72rem',
              fontWeight: 600,
              background: serverStatus.online ? 'rgba(59, 130, 246, 0.1)' : 'var(--glass-bg-subtle)',
              color: serverStatus.online ? '#3b82f6' : 'var(--text-tertiary)',
              border: `1px solid ${serverStatus.online ? 'rgba(59, 130, 246, 0.25)' : 'var(--border-subtle)'}`
            }}>
              <span style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: serverStatus.online ? '#3b82f6' : '#64748b'
              }} />
              <span>{serverStatus.online ? `Desktop Bridge (Port ${serverStatus.port || 981})` : 'Standalone BDS Mode'}</span>
              {serverStatus.latencyMs !== null && (
                <span style={{ fontWeight: 800, color: '#10b981' }}>⚡ {serverStatus.latencyMs}ms</span>
              )}
            </div>

            {/* Check Engine Refresh Button */}
            <button
              type="button"
              onClick={checkServerStatus}
              disabled={serverStatus.loading}
              className="btn btn-secondary btn-sm"
              style={{ padding: '0.25rem 0.65rem', fontSize: '0.72rem', height: 28 }}
              title="Re-test BDS connection & latency"
            >
              <RefreshCw size={11} className={serverStatus.loading ? 'animate-spin' : ''} style={{ marginRight: 4 }} />
              {serverStatus.loading ? 'Testing...' : 'Check'}
            </button>
          </div>
        </div>

        {/* Main Header Content: Title on Left, Quick Command Actions on Right */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1.25rem'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <h1 style={{
                margin: 0,
                fontSize: '1.6rem',
                fontWeight: 900,
                color: 'var(--text-primary)',
                letterSpacing: '-0.025em'
              }}>
                Busy On Web
              </h1>
              <span className="badge badge-purple" style={{ fontSize: '0.7rem', fontWeight: 800 }}>
                BDS Voucher &amp; Master Studio
              </span>
              <span className="badge badge-green" style={{ fontSize: '0.7rem', fontWeight: 700 }}>
                Direct OLEDB Sync
              </span>
            </div>
            <p style={{
              margin: '0.35rem 0 0',
              fontSize: '0.82rem',
              color: 'var(--text-tertiary)',
              maxWidth: 720,
              lineHeight: 1.45
            }}>
              Direct bidirectional Master &amp; Voucher database sync &bull; Zero delay (&lt;350ms) &bull; Operates with or without Busy Desktop open
            </p>
          </div>

          {/* Quick Action Button Cluster */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {/* Search & Jump (Ctrl+K) */}
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: 'var(--glass-bg-hover)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text-primary)',
                padding: '0.45rem 0.85rem',
                fontSize: '0.8rem',
                fontWeight: 600
              }}
              title="Global Command Palette (Ctrl + K)"
            >
              <Search size={13} color="var(--accent-primary)" />
              <span>Search &amp; Jump</span>
              <kbd style={{
                fontSize: '0.65rem',
                padding: '0.1rem 0.35rem',
                borderRadius: 4,
                background: 'var(--bg-tertiary)',
                color: 'var(--text-tertiary)',
                fontFamily: 'monospace'
              }}>
                Ctrl+K
              </kbd>
            </button>

            {/* Quick Add Party */}
            <button
              type="button"
              onClick={() => setShowQuickPartyModal(true)}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: '#ec4899',
                borderColor: 'rgba(236, 72, 153, 0.35)',
                padding: '0.45rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 700
              }}
              title="Create new Party master directly in Busy BDS"
            >
              <UserPlus size={13} />
              <span>+ Party</span>
            </button>

            {/* Quick Add Item */}
            <button
              type="button"
              onClick={() => setShowQuickItemModal(true)}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: '#14b8a6',
                borderColor: 'rgba(20, 184, 166, 0.35)',
                padding: '0.45rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 700
              }}
              title="Create new Item master directly in Busy BDS"
            >
              <Plus size={13} />
              <span>+ Item</span>
            </button>

            {/* Quick POS Button */}
            <button
              type="button"
              onClick={() => setActiveTab('POS')}
              className={`btn btn-sm ${activeTab === 'POS' ? 'btn-primary' : 'btn-secondary'}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.95rem',
                fontSize: '0.82rem',
                fontWeight: 700
              }}
            >
              <Zap size={13} />
              <span>Quick POS</span>
            </button>

            {/* Modify Voucher Button */}
            <button
              type="button"
              onClick={() => setActiveTab('VOUCHER_MODIFY')}
              className={`btn btn-sm ${activeTab === 'VOUCHER_MODIFY' ? 'btn-primary' : 'btn-secondary'}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.95rem',
                fontSize: '0.82rem',
                fontWeight: 700
              }}
            >
              <Edit3 size={13} />
              <span>Modify Voucher</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. EXECUTIVE KPI COMMAND TILES ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '1rem',
        marginBottom: '1.25rem'
      }}>
        {/* KPI 1: Quick POS Counter */}
        <div
          onClick={() => setActiveTab('POS')}
          style={{
            cursor: 'pointer',
            background: 'var(--bg-secondary)',
            border: activeTab === 'POS' ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.1rem 1.25rem',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: activeTab === 'POS' ? '0 4px 20px rgba(99, 102, 241, 0.18)' : 'var(--shadow-sm)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: '#8b5cf6' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(139, 92, 246, 0.12)',
              color: '#8b5cf6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Zap size={20} />
            </div>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: activeTab === 'POS' ? 'var(--accent-primary)' : 'var(--text-tertiary)',
              display: 'flex',
              alignItems: 'center',
              gap: 2
            }}>
              Launch <ArrowRight size={11} />
            </span>
          </div>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Quick POS Counter
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)', margin: '0.2rem 0 0.35rem' }}>
            Fast POS
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Barcode &bull; 80mm Slip &bull; Split Tender
          </div>
        </div>

        {/* KPI 2: Party Masters */}
        <div
          onClick={() => setActiveTab('PARTY_MODIFY')}
          style={{
            cursor: 'pointer',
            background: 'var(--bg-secondary)',
            border: activeTab === 'PARTY_MODIFY' ? '1.5px solid #3b82f6' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.1rem 1.25rem',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: activeTab === 'PARTY_MODIFY' ? '0 4px 20px rgba(59, 130, 246, 0.18)' : 'var(--shadow-sm)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: '#3b82f6' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(59, 130, 246, 0.12)',
              color: '#3b82f6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Users size={20} />
            </div>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: activeTab === 'PARTY_MODIFY' ? '#3b82f6' : 'var(--text-tertiary)',
              display: 'flex',
              alignItems: 'center',
              gap: 2
            }}>
              Manage <ArrowRight size={11} />
            </span>
          </div>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Party Masters
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)', margin: '0.2rem 0 0.35rem' }}>
            {loadingAccounts ? 'Loading...' : `${accounts.length.toLocaleString()} Parties`}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {accountStats.totalDebtors || 0} Debtors &bull; {accountStats.totalCreditors || 0} Creditors
          </div>
        </div>

        {/* KPI 3: Item Masters */}
        <div
          onClick={() => setActiveTab('MODIFY')}
          style={{
            cursor: 'pointer',
            background: 'var(--bg-secondary)',
            border: activeTab === 'MODIFY' ? '1.5px solid var(--accent-warning)' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.1rem 1.25rem',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: activeTab === 'MODIFY' ? '0 4px 20px rgba(245, 158, 11, 0.18)' : 'var(--shadow-sm)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'var(--accent-warning)' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(245, 158, 11, 0.12)',
              color: 'var(--accent-warning)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Package size={20} />
            </div>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: activeTab === 'MODIFY' ? 'var(--accent-warning)' : 'var(--text-tertiary)',
              display: 'flex',
              alignItems: 'center',
              gap: 2
            }}>
              Catalog <ArrowRight size={11} />
            </span>
          </div>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Item Masters
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)', margin: '0.2rem 0 0.35rem' }}>
            {loadingItems ? 'Loading...' : `${items.length.toLocaleString()} Items`}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {groups.length} Groups &bull; Batch &amp; Expiry Active
          </div>
        </div>

        {/* KPI 4: Live Cash Desk & Contra */}
        <div
          onClick={() => setActiveTab('CONTRA')}
          style={{
            cursor: 'pointer',
            background: 'var(--bg-secondary)',
            border: activeTab === 'CONTRA' ? '1.5px solid var(--accent-success)' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.1rem 1.25rem',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: activeTab === 'CONTRA' ? '0 4px 20px rgba(16, 185, 129, 0.18)' : 'var(--shadow-sm)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'var(--accent-success)' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(16, 185, 129, 0.12)',
              color: 'var(--accent-success)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Wallet size={20} />
            </div>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: activeTab === 'CONTRA' ? 'var(--accent-success)' : 'var(--text-tertiary)',
              display: 'flex',
              alignItems: 'center',
              gap: 2
            }}>
              Desk <ArrowRight size={11} />
            </span>
          </div>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Live Cash Desk
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)', margin: '0.2rem 0 0.35rem' }}>
            Cash Flow
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Contra (Vch 6) &bull; Drawer Audit
          </div>
        </div>

        {/* KPI 5: Universal Voucher Studio */}
        <div
          onClick={() => setActiveTab('VOUCHER_MODIFY')}
          style={{
            cursor: 'pointer',
            background: 'var(--bg-secondary)',
            border: activeTab === 'VOUCHER_MODIFY' ? '1.5px solid #0284c7' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.1rem 1.25rem',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: activeTab === 'VOUCHER_MODIFY' ? '0 4px 20px rgba(2, 132, 199, 0.18)' : 'var(--shadow-sm)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: '#0284c7' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(2, 132, 199, 0.12)',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Edit3 size={20} />
            </div>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: activeTab === 'VOUCHER_MODIFY' ? '#0284c7' : 'var(--text-tertiary)',
              display: 'flex',
              alignItems: 'center',
              gap: 2
            }}>
              Studio <ArrowRight size={11} />
            </span>
          </div>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Voucher Studio
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)', margin: '0.2rem 0 0.35rem' }}>
            Modify Bills
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Direct BDS Voucher Editor
          </div>
        </div>

        {/* KPI 6: Vouchers Register */}
        <div
          onClick={() => setActiveTab('REGISTER')}
          style={{
            cursor: 'pointer',
            background: 'var(--bg-secondary)',
            border: activeTab === 'REGISTER' ? '1.5px solid #6366f1' : '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.1rem 1.25rem',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: activeTab === 'REGISTER' ? '0 4px 20px rgba(99, 102, 241, 0.18)' : 'var(--shadow-sm)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: '#6366f1' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(99, 102, 241, 0.12)',
              color: '#6366f1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <ClipboardList size={20} />
            </div>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: activeTab === 'REGISTER' ? '#6366f1' : 'var(--text-tertiary)',
              display: 'flex',
              alignItems: 'center',
              gap: 2
            }}>
              Register <ArrowRight size={11} />
            </span>
          </div>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Vouchers Register
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)', margin: '0.2rem 0 0.35rem' }}>
            Live Register
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Audit Trail &bull; Recent Vouchers
          </div>
        </div>
      </div>

      {/* ── 3. WORKSPACE CATEGORY SELECTOR & SUB-NAVIGATION ── */}
      <div style={{ marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        
        {/* Tier 1: Category Segmented Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-xl)',
          padding: '0.35rem',
          gap: '0.4rem',
          boxShadow: 'var(--shadow-sm)',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            {WORKSPACE_CATEGORIES.map(cat => {
              const isCatActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat.id);
                    // If the current activeTab is not inside this category, switch to the first tab of this category
                    if (!cat.tabs.some(t => t.id === activeTab)) {
                      const firstTab = cat.tabs[0].id;
                      setActiveTab(firstTab);
                    }
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.55rem 1.05rem',
                    borderRadius: 'var(--radius-lg)',
                    fontSize: '0.84rem',
                    fontWeight: isCatActive ? 700 : 500,
                    border: 'none',
                    cursor: 'pointer',
                    background: isCatActive ? 'var(--accent-primary)' : 'transparent',
                    color: isCatActive ? '#ffffff' : 'var(--text-secondary)',
                    boxShadow: isCatActive ? '0 4px 12px rgba(37, 99, 235, 0.3)' : 'none',
                    transition: 'all var(--transition-fast)'
                  }}
                >
                  {cat.icon}
                  <span>{cat.label}</span>
                  <span style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '0.1rem 0.45rem',
                    borderRadius: '999px',
                    background: isCatActive ? 'rgba(255, 255, 255, 0.25)' : 'var(--bg-tertiary)',
                    color: isCatActive ? '#ffffff' : 'var(--text-tertiary)'
                  }}>
                    {cat.badge}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Current Active Sub-Module Indicator Pill */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', paddingRight: '0.4rem' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
              Active Module:
            </span>
            <span className="badge badge-info" style={{ fontSize: '0.72rem', fontWeight: 700, gap: '0.35rem' }}>
              {activeTabMeta.icon}
              {activeTabMeta.label}
            </span>
          </div>
        </div>

        {/* Tier 2: Sub-Navigation Pills for the Active Category */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.4rem 0.65rem',
          background: 'var(--glass-bg-subtle)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          overflowX: 'auto'
        }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginRight: '0.25rem', whiteSpace: 'nowrap' }}>
            {activeCategoryData?.label}:
          </span>
          {activeCategoryData?.tabs.map(t => {
            const isTabActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.42rem 0.85rem',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.8rem',
                  fontWeight: isTabActive ? 700 : 500,
                  cursor: 'pointer',
                  border: isTabActive ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  background: isTabActive ? 'var(--glass-bg-active)' : 'var(--bg-secondary)',
                  color: isTabActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  boxShadow: isTabActive ? '0 1px 4px rgba(37, 99, 235, 0.15)' : 'none',
                  transition: 'all var(--transition-fast)',
                  whiteSpace: 'nowrap'
                }}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '0.05rem 0.4rem',
                    borderRadius: '999px',
                    background: isTabActive ? 'rgba(37, 99, 235, 0.15)' : 'var(--bg-tertiary)',
                    color: isTabActive ? 'var(--accent-primary)' : 'var(--text-tertiary)'
                  }}>
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

      </div>

      {/* ── 3. TAB 1: PARTY / ACCOUNT MASTER WORKSPACE ── */}
      {activeTab === 'PARTY_MODIFY' && (
        <div style={{ display: 'grid', gridTemplateColumns: '370px 1fr', gap: '1.25rem', alignItems: 'start' }}>
          
          {/* Left Column: Accounts Search & List */}
          <div className="content-card" style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '0.85rem',
            padding: '0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            maxHeight: 'calc(100vh - 220px)',
            overflow: 'hidden'
          }}>
            {/* Search Input */}
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder="Search Party, GSTIN, Mobile..."
                value={partySearchQuery}
                onChange={(e) => setPartySearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 0.65rem 0.45rem 2rem',
                  fontSize: '0.82rem',
                  borderRadius: '0.45rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              />
            </div>

            {/* Group Filter Chips */}
            <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
              <button
                type="button"
                onClick={() => setSelectedAccountGroup('ALL')}
                style={{
                  padding: '0.25rem 0.55rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  borderRadius: '0.35rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  border: 'none',
                  background: selectedAccountGroup === 'ALL' ? '#6366f1' : 'var(--bg-primary)',
                  color: selectedAccountGroup === 'ALL' ? '#fff' : 'var(--text-secondary)'
                }}
              >
                All ({accounts.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedAccountGroup('Sundry Debtors')}
                style={{
                  padding: '0.25rem 0.55rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  borderRadius: '0.35rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  border: 'none',
                  background: selectedAccountGroup === 'Sundry Debtors' ? '#6366f1' : 'var(--bg-primary)',
                  color: selectedAccountGroup === 'Sundry Debtors' ? '#fff' : 'var(--text-secondary)'
                }}
              >
                Debtors ({accountStats.totalDebtors || 0})
              </button>
              <button
                type="button"
                onClick={() => setSelectedAccountGroup('Sundry Creditors')}
                style={{
                  padding: '0.25rem 0.55rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  borderRadius: '0.35rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  border: 'none',
                  background: selectedAccountGroup === 'Sundry Creditors' ? '#ec4899' : 'var(--bg-primary)',
                  color: selectedAccountGroup === 'Sundry Creditors' ? '#fff' : 'var(--text-secondary)'
                }}
              >
                Creditors ({accountStats.totalCreditors || 0})
              </button>
            </div>

            {/* Accounts List */}
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1, paddingRight: '0.2rem' }}>
              {loadingAccounts ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
                  Loading Parties from BUSY database...
                </div>
              ) : accounts.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
                  No parties match search criteria
                </div>
              ) : (
                accounts.map(acc => {
                  const isSelected = selectedAccount?.masterCode === acc.masterCode;
                  const isDebtor = (acc.parentGrp || '').toLowerCase().includes('debtor');
                  return (
                    <div
                      key={acc.masterCode}
                      onClick={() => selectAccountForEdit(acc)}
                      style={{
                        padding: '0.65rem 0.75rem',
                        borderRadius: '0.55rem',
                        cursor: 'pointer',
                        background: isSelected ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-primary)',
                        border: `1.5px solid ${isSelected ? '#6366f1' : 'var(--border-subtle)'}`,
                        transition: 'all 0.15s ease',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.3rem'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 800, color: isSelected ? '#6366f1' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {acc.name}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <code style={{ fontSize: '0.7rem', padding: '0.1rem 0.35rem', borderRadius: 4, background: 'rgba(255,255,255,0.06)', color: 'var(--text-tertiary)' }}>
                            #{acc.masterCode}
                          </code>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenLedgerPeek(acc.masterCode, acc.name);
                            }}
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '0.15rem 0.35rem', height: 'auto', color: '#818cf8' }}
                            title="Quick View Ledger & Balances"
                          >
                            <Eye size={12} />
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.35rem',
                          borderRadius: 3,
                          background: isDebtor ? 'rgba(99, 102, 241, 0.15)' : 'rgba(236, 72, 153, 0.15)',
                          color: isDebtor ? '#818cf8' : '#f472b6'
                        }}>
                          {acc.parentGrp || 'Sundry Debtors'}
                        </span>
                        {acc.mobileNo ? (
                          <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: 'var(--text-secondary)' }}>
                            <Phone size={10} /> {acc.mobileNo}
                          </span>
                        ) : null}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                        {acc.gstNo ? (
                          <span style={{ color: '#10b981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 3 }}>
                            <CheckCircle2 size={11} /> {acc.gstNo}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>Unregistered (No GST)</span>
                        )}
                        {acc.openingBal ? (
                          <span style={{ fontWeight: 700, color: acc.openingBal > 0 ? '#ef4444' : '#10b981' }}>
                            Bal: ₹{Math.abs(acc.openingBal).toLocaleString('en-IN')} {acc.openingBal > 0 ? 'Dr' : 'Cr'}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Detailed Party Editor */}
          {selectedAccount ? (
            <div className="content-card" style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '0.85rem',
              padding: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.15rem'
            }}>
              {/* Editor Header */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid var(--border-subtle)',
                paddingBottom: '0.85rem'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Building2 size={18} color="#6366f1" />
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Modify Party Master: {selectedAccount.name}
                    </h3>
                  </div>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                    BUSY Master Code: <code>{selectedAccount.masterCode}</code> | Type: Account (MasterType 2)
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => handleOpenLedgerPeek(selectedAccount.masterCode, selectedAccount.name)}
                    className="btn btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#818cf8', borderColor: 'rgba(99, 102, 241, 0.4)' }}
                  >
                    <Eye size={13} /> View Ledger
                  </button>
                  <button
                    type="button"
                    onClick={() => selectAccountForEdit(selectedAccount)}
                    className="btn btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                  >
                    <RotateCcw size={13} /> Reset
                  </button>
                </div>
              </div>

              {/* Modified Fields Diff Bar (If any) */}
              {accountModifiedFields.length > 0 && (
                <div style={{
                  padding: '0.65rem 0.95rem',
                  borderRadius: '0.5rem',
                  background: 'rgba(99, 102, 241, 0.1)',
                  border: '1px solid rgba(99, 102, 241, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  flexWrap: 'wrap'
                }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#818cf8' }}>
                    PENDING CHANGES ({accountModifiedFields.length}):
                  </span>
                  {accountModifiedFields.map(diff => (
                    <span key={diff.field} style={{
                      fontSize: '0.72rem',
                      padding: '0.15rem 0.5rem',
                      borderRadius: '4px',
                      background: 'rgba(99, 102, 241, 0.2)',
                      color: '#a5b4fc',
                      fontWeight: 700
                    }}>
                      {diff.field}: {diff.newVal}
                    </span>
                  ))}
                </div>
              )}

              {/* Party Edit Form */}
              <form onSubmit={handleSaveAccountModification} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                {/* 1. Basic Identity */}
                <div>
                  <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                    1. Party Identity &amp; Classification
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.5fr 1fr', gap: '0.85rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        PARTY NAME (MASTER) *
                      </label>
                      <input
                        type="text"
                        value={accountEditForm.name}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, name: e.target.value })}
                        required
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem',
                          fontWeight: 700
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        PRINT NAME ON INVOICE
                      </label>
                      <input
                        type="text"
                        value={accountEditForm.printName}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, printName: e.target.value })}
                        placeholder="Same as Party Name"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        ACCOUNT GROUP *
                      </label>
                      <select
                        value={accountEditForm.parentGrp}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, parentGrp: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      >
                        <option value="Sundry Debtors">Sundry Debtors (Customer)</option>
                        <option value="Sundry Creditors">Sundry Creditors (Supplier)</option>
                        {accountGroups.filter(g => g !== 'Sundry Debtors' && g !== 'Sundry Creditors').map(grp => (
                          <option key={grp} value={grp}>{grp}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 2. Statutory & GST Details with Live Validation */}
                <div style={{
                  padding: '0.95rem',
                  borderRadius: '0.65rem',
                  background: 'rgba(99, 102, 241, 0.05)',
                  border: '1px solid rgba(99, 102, 241, 0.2)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.82rem', fontWeight: 800, color: '#818cf8', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Shield size={14} /> 2. Statutory &amp; GSTIN Verification
                    </h4>
                    {gstValidation.checked && gstValidation.valid && (
                      <span style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <CheckCircle2 size={13} /> {gstValidation.message}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: '0.85rem', alignItems: 'start' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        GSTIN / UIN NUMBER (15-DIGIT)
                      </label>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <input
                          type="text"
                          maxLength={15}
                          value={accountEditForm.gstNo}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            setAccountEditForm({ ...accountEditForm, gstNo: val });
                            if (val.length === 15) handleValidateGst(val, false);
                          }}
                          placeholder="e.g. 07AAAAA0000A1Z5"
                          style={{
                            width: '100%',
                            padding: '0.5rem 0.75rem',
                            borderRadius: '0.45rem',
                            background: 'var(--bg-primary)',
                            border: `1px solid ${gstValidation.checked ? (gstValidation.valid ? '#10b981' : '#ef4444') : 'var(--border-subtle)'}`,
                            color: 'var(--text-primary)',
                            fontSize: '0.85rem',
                            fontFamily: 'monospace',
                            fontWeight: 700
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => handleValidateGst(accountEditForm.gstNo, false)}
                          className="btn btn-secondary"
                          style={{ fontSize: '0.75rem', padding: '0.45rem 0.65rem', whiteSpace: 'nowrap' }}
                        >
                          Verify
                        </button>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        PAN NUMBER (10-DIGIT)
                      </label>
                      <input
                        type="text"
                        maxLength={10}
                        value={accountEditForm.panNo}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, panNo: e.target.value.toUpperCase() })}
                        placeholder="e.g. AAAAA0000A"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem',
                          fontFamily: 'monospace'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        STATE (AUTO-DETECT)
                      </label>
                      <input
                        type="text"
                        value={accountEditForm.state}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, state: e.target.value })}
                        placeholder="State name"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>
                  </div>

                  {/* GSTIN Details Sub-badge */}
                  {gstValidation.checked && (
                    <div style={{
                      marginTop: '0.65rem',
                      padding: '0.45rem 0.75rem',
                      borderRadius: '0.45rem',
                      fontSize: '0.74rem',
                      background: gstValidation.valid ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                      border: `1px solid ${gstValidation.valid ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                      color: gstValidation.valid ? '#10b981' : '#f87171',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6
                    }}>
                      {gstValidation.valid ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                      <span>{gstValidation.message} {gstValidation.valid && `• State Code: ${gstValidation.stateCode} • Entity: ${gstValidation.entityType}`}</span>
                    </div>
                  )}
                </div>

                {/* 3. Contact & Communication */}
                <div>
                  <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                    3. Contact &amp; Communication Details
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        MOBILE NUMBER (FOR WHATSAPP INVOICING)
                      </label>
                      <input
                        type="text"
                        maxLength={10}
                        value={accountEditForm.mobileNo}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, mobileNo: e.target.value.replace(/\D/g, '') })}
                        placeholder="10-digit mobile number"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        EMAIL ADDRESS
                      </label>
                      <input
                        type="email"
                        value={accountEditForm.email}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, email: e.target.value })}
                        placeholder="office@client.com"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Billing Address */}
                <div>
                  <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                    4. Registered Billing Address
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    <input
                      type="text"
                      value={accountEditForm.address}
                      onChange={(e) => setAccountEditForm({ ...accountEditForm, address: e.target.value })}
                      placeholder="Address Line 1: Shop/Office/Building No, Street"
                      style={{
                        width: '100%',
                        padding: '0.5rem 0.75rem',
                        borderRadius: '0.45rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.85rem'
                      }}
                    />

                    <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: '0.85rem' }}>
                      <input
                        type="text"
                        value={accountEditForm.address2}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, address2: e.target.value })}
                        placeholder="Address Line 2: Area / Landmark"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                      <input
                        type="text"
                        value={accountEditForm.city}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, city: e.target.value })}
                        placeholder="City"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                      <input
                        type="text"
                        maxLength={6}
                        value={accountEditForm.pincode}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, pincode: e.target.value.replace(/\D/g, '') })}
                        placeholder="PIN Code"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 5. Credit & Financial Terms */}
                <div>
                  <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                    5. Credit Terms &amp; Financial Controls
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.5fr', gap: '0.85rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        CREDIT LIMIT (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={accountEditForm.creditLimit}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, creditLimit: e.target.value })}
                        placeholder="e.g. 50000"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        CREDIT PERIOD (DAYS)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={accountEditForm.creditDays}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, creditDays: e.target.value })}
                        placeholder="e.g. 30"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        MODIFICATION NOTES / REASON
                      </label>
                      <input
                        type="text"
                        value={accountEditForm.notes}
                        onChange={(e) => setAccountEditForm({ ...accountEditForm, notes: e.target.value })}
                        placeholder="e.g. Updated GST &amp; Billing address"
                        style={{
                          width: '100%',
                          padding: '0.5rem 0.75rem',
                          borderRadius: '0.45rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Submit Action Bar */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: '1rem',
                  marginTop: '0.5rem'
                }}>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                    Direct sync with BDS Master1, MasterAddressInfo and Port 981
                  </span>

                  <button
                    type="submit"
                    disabled={savingAccount}
                    className="btn btn-primary"
                    style={{
                      background: '#6366f1',
                      border: 'none',
                      padding: '0.6rem 1.4rem',
                      fontSize: '0.86rem',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      boxShadow: '0 4px 14px rgba(99, 102, 241, 0.4)'
                    }}
                  >
                    <Save size={15} />
                    {savingAccount ? 'Syncing to BUSY...' : 'Push Changes to BUSY ERP'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="content-card" style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '0.85rem',
              padding: '3rem',
              textAlign: 'center',
              color: 'var(--text-tertiary)'
            }}>
              <Users size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
              <h4>Select a Party to View or Edit</h4>
              <p style={{ fontSize: '0.82rem' }}>Choose any debtor or creditor from the left list to update contact, GSTIN, address, or credit terms.</p>
            </div>
          )}
        </div>
      )}

      {/* ── 4. TAB 2: ADD NEW PARTY (DEBTOR / CREDITOR) TO BUSY ── */}
      {activeTab === 'PARTY_ADD' && (
        <div className="content-card" style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1.5rem',
          maxWidth: 820,
          margin: '0 auto',
          width: '100%'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
            <UserPlus size={22} color="#06b6d4" />
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Create New Party Master in BUSY ERP
              </h3>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Directly writes a new Sundry Debtor or Creditor into BUSY via Web Server (Port 981) &amp; BDS Database
              </span>
            </div>
          </div>

          <form onSubmit={handleCreateNewAccount} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  PARTY NAME *
                </label>
                <input
                  type="text"
                  placeholder="e.g. M/S ROYAL BEVERAGES &amp; TRADERS"
                  value={newAccountForm.name}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, name: e.target.value })}
                  required
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    fontWeight: 700
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  ACCOUNT GROUP *
                </label>
                <select
                  value={newAccountForm.parentGrp}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, parentGrp: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                >
                  <option value="Sundry Debtors">Sundry Debtors (Customer)</option>
                  <option value="Sundry Creditors">Sundry Creditors (Supplier)</option>
                  {accountGroups.filter(g => g !== 'Sundry Debtors' && g !== 'Sundry Creditors').map(grp => (
                    <option key={grp} value={grp}>{grp}</option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  PRINT NAME (ON INVOICES)
                </label>
                <input
                  type="text"
                  placeholder="Leave empty to use Party Name"
                  value={newAccountForm.printName}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, printName: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  MOBILE NUMBER (10 DIGITS)
                </label>
                <input
                  type="text"
                  maxLength={10}
                  placeholder="e.g. 9876543210"
                  value={newAccountForm.mobileNo}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, mobileNo: e.target.value.replace(/\D/g, '') })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>
            </div>

            {/* GSTIN & PAN Section */}
            <div style={{
              padding: '0.85rem',
              borderRadius: '0.55rem',
              background: 'rgba(6, 182, 212, 0.05)',
              border: '1px solid rgba(6, 182, 212, 0.2)'
            }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    GSTIN / UIN NUMBER (OPTIONAL)
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    placeholder="e.g. 07AAAAA0000A1Z5"
                    value={newAccountForm.gstNo}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setNewAccountForm({ ...newAccountForm, gstNo: val });
                      if (val.length === 15) handleValidateGst(val, true);
                    }}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '0.45rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      fontFamily: 'monospace',
                      fontWeight: 700
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    PAN NUMBER (AUTO-EXTRACTED)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="e.g. AAAAA0000A"
                    value={newAccountForm.panNo}
                    onChange={(e) => setNewAccountForm({ ...newAccountForm, panNo: e.target.value.toUpperCase() })}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '0.45rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      fontFamily: 'monospace'
                    }}
                  />
                </div>
              </div>

              {newAccountGstValidation.checked && (
                <div style={{
                  marginTop: '0.5rem',
                  fontSize: '0.74rem',
                  color: newAccountGstValidation.valid ? '#10b981' : '#f87171',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4
                }}>
                  {newAccountGstValidation.valid ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                  <span>{newAccountGstValidation.message} {newAccountGstValidation.valid && `• State: ${newAccountGstValidation.stateName} • Entity: ${newAccountGstValidation.entityType}`}</span>
                </div>
              )}
            </div>

            {/* Address */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  ADDRESS LINE 1
                </label>
                <input
                  type="text"
                  placeholder="Shop / Building / Street"
                  value={newAccountForm.address}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, address: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  CITY
                </label>
                <input
                  type="text"
                  placeholder="e.g. New Delhi"
                  value={newAccountForm.city}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, city: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>
            </div>

            {/* Financial Terms */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  OPENING BALANCE (₹)
                </label>
                <input
                  type="number"
                  placeholder="0.00"
                  value={newAccountForm.openingBal}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, openingBal: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  CREDIT LIMIT (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="e.g. 50000"
                  value={newAccountForm.creditLimit}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, creditLimit: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  CREDIT DAYS
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="30"
                  value={newAccountForm.creditDays}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, creditDays: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.45rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setActiveTab('PARTY_MODIFY')}
                className="btn btn-secondary"
                style={{ fontSize: '0.84rem' }}
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={creatingAccount}
                className="btn btn-primary"
                style={{
                  background: '#06b6d4',
                  border: 'none',
                  padding: '0.6rem 1.4rem',
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  boxShadow: '0 4px 14px rgba(6, 182, 212, 0.4)'
                }}
              >
                <Plus size={16} />
                {creatingAccount ? 'Writing to BUSY BDS...' : 'Create Party in BUSY ERP'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── 5. TAB 3: ITEM MODIFICATION WORKSPACE ── */}
      {activeTab === 'MODIFY' && (
        <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: '1.25rem', alignItems: 'start' }}>
          
          {/* Left Column: Items Search & Selection */}
          <div className="content-card" style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '0.85rem',
            padding: '0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
            maxHeight: 'calc(100vh - 220px)',
            overflow: 'hidden'
          }}>
            {/* Search Input */}
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder="Search Item Name, Code, HSN..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 0.65rem 0.45rem 2rem',
                  fontSize: '0.82rem',
                  borderRadius: '0.45rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              />
            </div>

            {/* Group Filter */}
            {groups.length > 0 && (
              <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
                <button
                  type="button"
                  onClick={() => setSelectedGroup('ALL')}
                  style={{
                    padding: '0.25rem 0.55rem',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    borderRadius: '0.35rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    border: 'none',
                    background: selectedGroup === 'ALL' ? '#f59e0b' : 'var(--bg-primary)',
                    color: selectedGroup === 'ALL' ? '#fff' : 'var(--text-secondary)'
                  }}
                >
                  All ({items.length})
                </button>
                {groups.map(grp => (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => setSelectedGroup(grp)}
                    style={{
                      padding: '0.25rem 0.55rem',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      borderRadius: '0.35rem',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      border: 'none',
                      background: selectedGroup === grp ? '#f59e0b' : 'var(--bg-primary)',
                      color: selectedGroup === grp ? '#fff' : 'var(--text-secondary)'
                    }}
                  >
                    {grp}
                  </button>
                ))}
              </div>
            )}

            {/* Items List */}
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1, paddingRight: '0.2rem' }}>
              {loadingItems ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
                  Loading Items from BUSY database...
                </div>
              ) : items.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
                  No items match search criteria
                </div>
              ) : (
                items.map(item => {
                  const isSelected = selectedItem?.itemCode === item.itemCode;
                  return (
                    <div
                      key={item.itemCode}
                      onClick={() => selectItemForEdit(item)}
                      style={{
                        padding: '0.65rem 0.75rem',
                        borderRadius: '0.55rem',
                        cursor: 'pointer',
                        background: isSelected ? 'rgba(245, 158, 11, 0.14)' : 'var(--bg-primary)',
                        border: `1.5px solid ${isSelected ? '#f59e0b' : 'var(--border-subtle)'}`,
                        transition: 'all 0.15s ease',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.25rem'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 800, color: isSelected ? '#f59e0b' : 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.name}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span>{item.parentGrp || 'General'}</span>
                        <span style={{ color: '#10b981', fontWeight: 700 }}>
                          Stock: {item.openingStock || 0}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Detailed Editor */}
          {selectedItem ? (
            <div className="content-card" style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '0.85rem',
              padding: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.15rem'
            }}>
              {/* Editor Header */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid var(--border-subtle)',
                paddingBottom: '0.85rem'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Package size={18} color="#f59e0b" />
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Modify Item Master: {selectedItem.name}
                    </h3>
                  </div>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                    Group: <strong>{selectedItem.parentGrp || 'General'}</strong>{selectedItem.mfgData ? ` • Mfg: ${selectedItem.mfgData}` : ''}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => selectItemForEdit(selectedItem)}
                    className="btn btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                  >
                    <RotateCcw size={13} /> Reset
                  </button>
                </div>
              </div>

              {/* Modified Fields Diff Bar (If any) */}
              {modifiedFields.length > 0 && (
                <div style={{
                  padding: '0.65rem 0.95rem',
                  borderRadius: '0.5rem',
                  background: 'rgba(245, 158, 11, 0.1)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  flexWrap: 'wrap'
                }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b' }}>
                    PENDING CHANGES ({modifiedFields.length}):
                  </span>
                  {modifiedFields.map(diff => (
                    <span key={diff.field} style={{
                      fontSize: '0.72rem',
                      padding: '0.15rem 0.5rem',
                      borderRadius: '4px',
                      background: 'rgba(245, 158, 11, 0.2)',
                      color: '#f59e0b',
                      fontWeight: 700
                    }}>
                      {diff.field}: {diff.newVal}
                    </span>
                  ))}
                </div>
              )}

              {/* Edit Form */}
              <form onSubmit={handleSaveModification} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                
                {/* 1. Identity & Name */}
                <div>
                  <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                    1. General Identification
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.85rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        ITEM NAME IN BUSY *
                      </label>
                      <input
                        type="text"
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        required
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1.5px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem',
                          fontWeight: 700
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        PRINT NAME
                      </label>
                      <input
                        type="text"
                        value={editForm.printName}
                        onChange={(e) => setEditForm({ ...editForm, printName: e.target.value })}
                        placeholder="Print Name on Bills"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Classification & Tax */}
                <div>
                  <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                    2. Classification &amp; Tax Structure
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.85rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        ITEM GROUP / PARENT
                      </label>
                      <input
                        type="text"
                        value={editForm.parentGrp}
                        onChange={(e) => setEditForm({ ...editForm, parentGrp: e.target.value })}
                        placeholder="e.g. BEER / IMFL / PGR"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        HSN / SAC CODE
                      </label>
                      <input
                        type="text"
                        value={editForm.hsnCode}
                        onChange={(e) => setEditForm({ ...editForm, hsnCode: e.target.value })}
                        placeholder="e.g. 22030000"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem',
                          fontFamily: 'monospace'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        TAX CATEGORY
                      </label>
                      <select
                        value={editForm.taxCategory}
                        onChange={(e) => setEditForm({ ...editForm, taxCategory: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      >
                        <option value="GST 18%">GST 18%</option>
                        <option value="GST 28%">GST 28%</option>
                        <option value="GST 12%">GST 12%</option>
                        <option value="GST 5%">GST 5%</option>
                        <option value="Exempted">Exempted / Non-GST</option>
                        <option value="State Excise">State Excise</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* 3. Pricing Matrix */}
                <div>
                  <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                    3. Pricing Matrix
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '0.85rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#10b981', marginBottom: 4 }}>
                        SALE PRICE (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.salePrice}
                        onChange={(e) => setEditForm({ ...editForm, salePrice: e.target.value })}
                        placeholder="e.g. 180.00"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1.5px solid rgba(16, 185, 129, 0.4)',
                          color: '#10b981',
                          fontSize: '0.85rem',
                          fontWeight: 800
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b', marginBottom: 4 }}>
                        MRP (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.mrp}
                        onChange={(e) => setEditForm({ ...editForm, mrp: e.target.value })}
                        placeholder="e.g. 180.00"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1.5px solid rgba(245, 158, 11, 0.4)',
                          color: '#f59e0b',
                          fontSize: '0.85rem',
                          fontWeight: 800
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        PURCHASE PRICE (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.purchasePrice}
                        onChange={(e) => setEditForm({ ...editForm, purchasePrice: e.target.value })}
                        placeholder="e.g. 140.00"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        MIN SALE PRICE (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={editForm.minSalePrice}
                        onChange={(e) => setEditForm({ ...editForm, minSalePrice: e.target.value })}
                        placeholder="e.g. 170.00"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Units & Packaging */}
                <div>
                  <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                    4. Units &amp; Packaging Conversion
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '0.85rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        MAIN UNIT
                      </label>
                      <input
                        type="text"
                        value={editForm.mainUnit}
                        onChange={(e) => setEditForm({ ...editForm, mainUnit: e.target.value.toUpperCase() })}
                        placeholder="e.g. BOTTLE / PCS / KG"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        ALT UNIT
                      </label>
                      <input
                        type="text"
                        value={editForm.altUnit}
                        onChange={(e) => setEditForm({ ...editForm, altUnit: e.target.value.toUpperCase() })}
                        placeholder="e.g. CASE / BOX / BAG"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        PCS PER CASE (CONVERSION)
                      </label>
                      <input
                        type="number"
                        value={editForm.conFactor}
                        onChange={(e) => setEditForm({ ...editForm, conFactor: e.target.value })}
                        placeholder="e.g. 12 or 24"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        BRAND / MANUFACTURER
                      </label>
                      <input
                        type="text"
                        value={editForm.mfgData}
                        onChange={(e) => setEditForm({ ...editForm, mfgData: e.target.value.toUpperCase() })}
                        placeholder="e.g. KINGFISHER / BUDWEISER"
                        style={{
                          width: '100%',
                          padding: '0.55rem',
                          borderRadius: '0.4rem',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem'
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 5. Active Batches & Expiry (BDS Tran3 Tracking) */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                    <h4 style={{ margin: 0, fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Tag size={13} color="#f59e0b" />
                      5. Active Batches &amp; Expiry Dates ({selectedItem.batches?.length || 0})
                    </h4>
                    <span className="badge badge-info" style={{ fontSize: '0.68rem' }}>
                      BDS Tran3 Batch Tracking Active
                    </span>
                  </div>

                  {Array.isArray(selectedItem.batches) && selectedItem.batches.length > 0 ? (
                    <div style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                        <thead>
                          <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-tertiary)' }}>
                            <th style={{ padding: '0.45rem 0.65rem' }}>Batch Number</th>
                            <th style={{ padding: '0.45rem 0.65rem' }}>Expiry Date</th>
                            <th style={{ padding: '0.45rem 0.65rem', textAlign: 'right' }}>Closing Stock</th>
                            <th style={{ padding: '0.45rem 0.65rem', textAlign: 'center' }}>Health Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedItem.batches.map((b, bIdx) => {
                            const bNum = b.batchNumber || b.batchNo;
                            const isExpired = b.expiryDate && new Date(b.expiryDate) < new Date();
                            const isNearExpiry = b.expiryDate && !isExpired && new Date(b.expiryDate) < new Date(Date.now() + 90 * 86400000);

                            return (
                              <tr key={b.id || bIdx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                                <td style={{ padding: '0.45rem 0.65rem', fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-primary)' }}>
                                  {bNum}
                                </td>
                                <td style={{ padding: '0.45rem 0.65rem', color: 'var(--text-secondary)' }}>
                                  {b.expiryDate ? new Date(b.expiryDate).toLocaleDateString('en-IN') : 'No Expiry Set'}
                                </td>
                                <td style={{ padding: '0.45rem 0.65rem', textAlign: 'right', fontWeight: 700, color: parseFloat(b.closingStock) > 0 ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>
                                  {b.closingStock || 0} {selectedItem.unit || 'PCS'}
                                </td>
                                <td style={{ padding: '0.45rem 0.65rem', textAlign: 'center' }}>
                                  {isExpired ? (
                                    <span className="badge badge-danger" style={{ fontSize: '0.66rem' }}>⚠️ Expired</span>
                                  ) : isNearExpiry ? (
                                    <span className="badge badge-warning" style={{ fontSize: '0.66rem' }}>⏰ Expiring Soon</span>
                                  ) : (
                                    <span className="badge badge-success" style={{ fontSize: '0.66rem' }}>✓ Fresh / Valid</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div style={{
                      padding: '0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(255,255,255,0.02)',
                      border: '1px dashed var(--border-subtle)',
                      fontSize: '0.78rem',
                      color: 'var(--text-tertiary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}>
                      <Tag size={14} />
                      <span>No batch records currently registered. Items inwarded via Purchase Bill will automatically populate here with their Batch # and Expiry Date.</span>
                    </div>
                  )}
                </div>

                {/* Submit Action Button */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '0.75rem',
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: '1rem',
                  marginTop: '0.5rem'
                }}>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn btn-primary"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.65rem 1.4rem',
                      fontSize: '0.88rem',
                      fontWeight: 800,
                      background: '#f59e0b',
                      border: 'none',
                      color: '#fff',
                      boxShadow: '0 4px 15px rgba(245, 158, 11, 0.4)'
                    }}
                  >
                    <Save size={16} />
                    {saving ? 'Pushing to BUSY ERP...' : '💾 Push Modification to BUSY ERP'}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="content-card" style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '0.85rem',
              padding: '3rem',
              textAlign: 'center',
              color: 'var(--text-tertiary)'
            }}>
              <Package size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
              <h4>Select an Item to Modify</h4>
              <p style={{ fontSize: '0.82rem' }}>Choose any item from the left pane to edit its names, groups, HSN, or pricing matrix.</p>
            </div>
          )}
        </div>
      )}

      {/* ── 4. TAB 2: ADD NEW ITEM TO BUSY ── */}
      {activeTab === 'ADD' && (
        <div className="content-card" style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1.5rem',
          maxWidth: 800,
          margin: '0 auto',
          width: '100%'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
            <Plus size={20} color="#10b981" />
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Create New Item Master in BUSY ERP
              </h3>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Directly writes a new product master into BUSY via Web Server (Port 981)
              </span>
            </div>
          </div>

          <form onSubmit={handleCreateNewItem} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  ITEM NAME *
                </label>
                <input
                  type="text"
                  placeholder="e.g. BUDWEISER MAGNUM 650ML"
                  value={newItemForm.name}
                  onChange={(e) => setNewItemForm({ ...newItemForm, name: e.target.value })}
                  required
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    fontWeight: 700
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b', marginBottom: 4 }}>
                  ITEM CODE / ALIAS
                </label>
                <input
                  type="text"
                  placeholder="Leave blank for auto-code"
                  value={newItemForm.itemCode}
                  onChange={(e) => setNewItemForm({ ...newItemForm, itemCode: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: '#f59e0b',
                    fontSize: '0.85rem',
                    fontFamily: 'monospace'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  ITEM GROUP
                </label>
                <input
                  type="text"
                  placeholder="e.g. BEER"
                  value={newItemForm.parentGrp}
                  onChange={(e) => setNewItemForm({ ...newItemForm, parentGrp: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  HSN / SAC CODE
                </label>
                <input
                  type="text"
                  placeholder="e.g. 22030000"
                  value={newItemForm.hsnCode}
                  onChange={(e) => setNewItemForm({ ...newItemForm, hsnCode: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  TAX CATEGORY
                </label>
                <select
                  value={newItemForm.taxCategory}
                  onChange={(e) => setNewItemForm({ ...newItemForm, taxCategory: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                >
                  <option value="GST 18%">GST 18%</option>
                  <option value="GST 28%">GST 28%</option>
                  <option value="GST 12%">GST 12%</option>
                  <option value="GST 5%">GST 5%</option>
                  <option value="Exempted">Exempted / Non-GST</option>
                  <option value="State Excise">State Excise</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#10b981', marginBottom: 4 }}>
                  SALE PRICE (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={newItemForm.salePrice}
                  onChange={(e) => setNewItemForm({ ...newItemForm, salePrice: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1.5px solid rgba(16, 185, 129, 0.4)',
                    color: '#10b981',
                    fontSize: '0.85rem',
                    fontWeight: 800
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#f59e0b', marginBottom: 4 }}>
                  MRP (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={newItemForm.mrp}
                  onChange={(e) => setNewItemForm({ ...newItemForm, mrp: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1.5px solid rgba(245, 158, 11, 0.4)',
                    color: '#f59e0b',
                    fontSize: '0.85rem',
                    fontWeight: 800
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  OPENING STOCK
                </label>
                <input
                  type="number"
                  placeholder="0"
                  value={newItemForm.openingStock}
                  onChange={(e) => setNewItemForm({ ...newItemForm, openingStock: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    borderRadius: '0.4rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
              <button
                type="submit"
                disabled={creatingItem}
                className="btn btn-primary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  padding: '0.65rem 1.4rem',
                  background: '#10b981',
                  border: 'none',
                  color: '#fff',
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)'
                }}
              >
                <Plus size={16} />
                {creatingItem ? 'Creating in BUSY...' : 'Save & Create in BUSY ERP'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── 5. TAB 3: AUDIT & SYNC HISTORY ── */}
      {activeTab === 'AUDIT' && (
        <div className="content-card" style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                BusyOnWeb Modification &amp; Sync Audit Trail
              </h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                Chronological ledger of all modifications, vouchers, and Port 981 XML payloads dispatched to BUSY ERP
              </p>
            </div>
            <button
              type="button"
              onClick={fetchAuditLogs}
              className="btn btn-secondary"
              style={{ fontSize: '0.78rem', padding: '0.4rem 0.75rem' }}
            >
              <RefreshCw size={12} /> Refresh Logs
            </button>
          </div>

          {loadingAudit ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
              Loading audit logs...
            </div>
          ) : auditLogs.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
              No modifications recorded yet. Any item, party, or voucher processed via BusyOnWeb will appear here.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ padding: '0.65rem 0.85rem' }}>Timestamp</th>
                    <th style={{ padding: '0.65rem 0.85rem' }}>Action</th>
                    <th style={{ padding: '0.65rem 0.85rem' }}>Target / Party</th>
                    <th style={{ padding: '0.65rem 0.85rem' }}>Details &amp; Diff</th>
                    <th style={{ padding: '0.65rem 0.85rem' }}>User</th>
                    <th style={{ padding: '0.65rem 0.85rem' }}>BUSY Status</th>
                    <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>Port 981 XML</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => {
                    const hasXml = Boolean(log.xml || log.exportedFile);
                    return (
                      <tr key={log.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-tertiary)', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <span style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '0.15rem 0.45rem',
                            borderRadius: '4px',
                            background: log.type === 'ACCOUNT_CREATION' ? 'rgba(6, 182, 212, 0.15)' :
                                        log.type === 'ACCOUNT_MODIFICATION' ? 'rgba(99, 102, 241, 0.15)' :
                                        log.type === 'ITEM_CREATION' ? 'rgba(16, 185, 129, 0.15)' :
                                        log.type === 'ITEM_MODIFICATION' ? 'rgba(245, 158, 11, 0.15)' :
                                        log.type === 'SALES_BILL_CREATION' ? 'rgba(16, 185, 129, 0.2)' :
                                        log.type === 'PURCHASE_BILL_CREATION' ? 'rgba(249, 115, 22, 0.15)' :
                                        log.type === 'SALES_ORDER_CREATION' ? 'rgba(59, 130, 246, 0.15)' :
                                        log.type === 'RECEIPT_CREATION' ? 'rgba(139, 92, 246, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                            color: log.type === 'ACCOUNT_CREATION' ? '#06b6d4' :
                                   log.type === 'ACCOUNT_MODIFICATION' ? '#818cf8' :
                                   log.type === 'ITEM_CREATION' ? '#10b981' :
                                   log.type === 'ITEM_MODIFICATION' ? '#f59e0b' :
                                   log.type === 'SALES_BILL_CREATION' ? '#10b981' :
                                   log.type === 'PURCHASE_BILL_CREATION' ? '#f97316' :
                                   log.type === 'SALES_ORDER_CREATION' ? '#3b82f6' :
                                   log.type === 'RECEIPT_CREATION' ? '#a855f7' : '#f59e0b'
                          }}>
                            {log.type}
                          </span>
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem', fontWeight: 700 }}>
                          <div>
                            {log.partyName || log.accountName || log.itemName || 'System Operation'}
                          </div>
                          {(log.vchNo || log.masterCode || log.itemCode) && (
                            <code style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                              #{log.vchNo || log.masterCode || log.itemCode}
                            </code>
                          )}
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          {log.totalAmt !== undefined ? (
                            <div style={{ fontSize: '0.74rem', color: '#10b981', fontWeight: 800 }}>
                              ₹{typeof log.totalAmt === 'number' ? log.totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : log.totalAmt}
                              {log.itemCount !== undefined && <span style={{ color: 'var(--text-tertiary)', fontWeight: 500 }}> ({log.itemCount} items)</span>}
                            </div>
                          ) : null}
                          {log.amount !== undefined ? (
                            <div style={{ fontSize: '0.74rem', color: '#10b981', fontWeight: 800 }}>
                              Amount: ₹{typeof log.amount === 'number' ? log.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : log.amount}
                              {log.paymentMode && <span style={{ color: 'var(--text-tertiary)', fontWeight: 500 }}> ({log.paymentMode})</span>}
                            </div>
                          ) : null}
                          {log.oldName && log.oldName !== (log.accountName || log.itemName) ? (
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              Name: <del>{log.oldName}</del> → <b style={{ color: '#10b981' }}>{log.accountName || log.itemName}</b>
                            </div>
                          ) : null}
                          {log.newGroup ? (
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              Group: {log.newGroup}
                            </div>
                          ) : null}
                          {log.gstNo ? (
                            <div style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 700 }}>
                              GSTIN: {log.gstNo}
                            </div>
                          ) : null}
                          {log.mobileNo ? (
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                              Mobile: {log.mobileNo}
                            </div>
                          ) : null}
                          {log.notes ? (
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                              {log.notes}
                            </div>
                          ) : null}
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem', fontSize: '0.75rem' }}>
                          {log.user || 'Admin'}
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem' }}>
                          <span style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            color: log.bdsWritten ? '#10b981' : (log.busyServerStatus === 200 || log.busyServerStatus === '200 OK' ? '#10b981' : '#3b82f6'),
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.25rem'
                          }}>
                            <CheckCircle2 size={13} /> {log.bdsWritten ? 'BDS DIRECT' : (log.busyServerStatus || 'XML QUEUED')}
                          </span>
                        </td>
                        <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                          {hasXml ? (
                            <button
                              type="button"
                              onClick={() => {
                                setGeneratedXml(log.xml || `<!-- XML was written to:\n${log.exportedFile}\n\n(File recorded on BUSY host machine) -->`);
                                setXmlModalTitle(`BUSY XML Log: ${log.type} (${log.vchNo || log.itemCode || log.masterCode || log.id})`);
                                setShowXmlModal(true);
                              }}
                              className="btn btn-secondary btn-sm"
                              style={{
                                fontSize: '0.72rem',
                                padding: '0.22rem 0.55rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                color: '#6366f1',
                                borderColor: 'rgba(99, 102, 241, 0.3)'
                              }}
                              title="View Port 981 XML Payload"
                            >
                              <FileCode size={12} /> View XML
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── 5. TAB: BULK PRICE & MRP SPREADSHEET EDITOR (PHASE 2) ── */}
      {activeTab === 'POS' && (
        <PosTerminal
          accounts={accounts}
          items={items}
          selectedCompany={selectedCompany}
          onSaleComplete={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
          }}
        />
      )}

      {activeTab === 'BULK_PRICE' && (
        <BulkPriceEditor
          items={items}
          groups={groups}
          accounts={accounts}
          selectedCompany={selectedCompany}
          onSuccess={() => {
            fetchItems();
            fetchAccounts();
            fetchAuditLogs();
          }}
          onAccountsUpdated={() => {
            fetchAccounts();
          }}
        />
      )}

      {/* ── 5B. TAB: SALES BILL (TAX INVOICE) ENTRY ── */}
      {activeTab === 'SALES_BILL' && (
        <SalesBillEntry
          accounts={accounts}
          items={items}
          selectedCompany={selectedCompany}
          onBillCreated={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
          }}
        />
      )}

      {/* ── 5C. TAB: PURCHASE BILL (VENDOR INWARD) ENTRY ── */}
      {activeTab === 'PURCHASE_BILL' && (
        <PurchaseBillEntry
          accounts={accounts}
          items={items}
          selectedCompany={selectedCompany}
          onBillCreated={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
          }}
        />
      )}

      {/* ── 5D. TAB: STOCK TRANSFER (MC TO MC) ENTRY ── */}
      {activeTab === 'STOCK_TRANSFER' && (
        <StockTransferEntry
          items={items}
          selectedCompany={selectedCompany}
          onTransferCreated={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
            fetchItems();
          }}
          onPreviewXml={(xml) => {
            setGeneratedXml(xml);
            setXmlModalTitle('BUSY XML Payload • Stock Transfer');
            setShowXmlModal(true);
          }}
        />
      )}

      {/* ── 5D2. TAB: PURCHASE RETURN (DEBIT NOTE) ── */}
      {activeTab === 'PURCHASE_RETURN' && (
        <PurchaseReturnEntry
          accounts={accounts}
          items={items}
          selectedCompany={selectedCompany}
          onReturnRecorded={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
            fetchItems();
          }}
        />
      )}

      {/* ── 5E. TAB: SALES RETURN (CREDIT NOTE) ── */}
      {activeTab === 'SALES_RETURN' && (
        <SalesReturnEntry
          accounts={accounts}
          items={items}
          selectedCompany={selectedCompany}
          onReturnRecorded={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
            fetchItems();
          }}
        />
      )}

      {/* ── 5E2. TAB: SUPPLIER PAYMENT & EXPENSES ── */}
      {activeTab === 'PAYMENT' && (
        <SupplierPaymentExpenseEntry
          accounts={accounts}
          selectedCompany={selectedCompany}
          onPaymentRecorded={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
          }}
        />
      )}

      {/* ── 5F. TAB: CONTRA VOUCHER & CASH FLOW REGISTER ── */}
      {activeTab === 'CONTRA' && (
        <ContraCashFlowEntry
          selectedCompany={selectedCompany}
          onContraRecorded={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
          }}
        />
      )}

      {/* ── 5F2. TAB: UNIVERSAL VOUCHER MODIFIER (SALES, PURCHASE, PAYMENTS, RETURNS, CONTRAS) ── */}
      {activeTab === 'VOUCHER_MODIFY' && (
        <UniversalVoucherModifier
          accounts={accounts}
          items={items}
          selectedCompany={selectedCompany}
          initialVchCode={modifyTargetVoucher?.vchCode || null}
          initialVchNo={modifyTargetVoucher?.vchNo || null}
          onVoucherModified={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
            fetchItems();
          }}
        />
      )}

      {/* ── 7. TAB: PAYMENT RECEIPT ENTRY (PHASE 3) ── */}
      {activeTab === 'RECEIPT' && (
        <PaymentReceiptEntry
          accounts={accounts}
          selectedCompany={selectedCompany}
          onReceiptRecorded={() => {
            setVoucherRefreshCount(c => c + 1);
            fetchAuditLogs();
          }}
        />
      )}

      {/* ── 8. TAB: WEB VOUCHERS & ORDERS REGISTER (PHASE 3) ── */}
      {activeTab === 'REGISTER' && (
        <RecentWebVouchers
          selectedCompany={selectedCompany}
          refreshTrigger={voucherRefreshCount}
          onModifyVoucher={(v) => {
            setModifyTargetVoucher(v);
            setActiveTab('VOUCHER_MODIFY');
          }}
        />
      )}

      {/* ── 9. XML PREVIEW MODAL ── */}
      {showXmlModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 10001,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: 680,
            overflow: 'hidden',
            boxShadow: '0 20px 40px rgba(0,0,0,0.4)'
          }}>
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-primary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <FileCode size={18} color="#6366f1" />
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {xmlModalTitle}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowXmlModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.1rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ padding: '1rem' }}>
              <pre style={{
                background: '#090d16',
                padding: '0.85rem',
                borderRadius: '0.5rem',
                fontSize: '0.78rem',
                color: '#34d399',
                fontFamily: 'monospace',
                maxHeight: '350px',
                overflowY: 'auto',
                whiteSpace: 'pre-wrap',
                margin: 0
              }}>
                {generatedXml}
              </pre>
            </div>

            <div style={{ padding: '0.75rem 1rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(generatedXml);
                  toast.success('XML copied to clipboard!');
                }}
                className="btn btn-secondary"
                style={{ fontSize: '0.78rem' }}
              >
                Copy XML
              </button>
              <button
                type="button"
                onClick={() => setShowXmlModal(false)}
                className="btn btn-primary"
                style={{ fontSize: '0.78rem' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── STICKY SYSTEM STATUS & SHORTCUT BAR ── */}
      <div style={{
        position: 'sticky',
        bottom: 0,
        zIndex: 50,
        margin: '2rem -1.5rem -1.5rem',
        padding: '0.65rem 1.5rem',
        background: 'var(--bg-secondary, #0f172a)',
        borderTop: '1px solid var(--border-subtle, #334155)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
        boxShadow: '0 -4px 15px rgba(0, 0, 0, 0.25)',
        fontSize: '0.76rem'
      }}>
        {/* Left: Engine Health */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontWeight: 700,
            color: serverStatus.online ? '#34d399' : '#f87171'
          }}>
            <span style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: serverStatus.online ? '#10b981' : '#ef4444',
              boxShadow: serverStatus.online ? '0 0 8px #10b981' : 'none'
            }} />
            {serverStatus.online ? 'BDS Engine Active' : 'Offline'}
          </span>
          <span style={{ color: 'var(--text-tertiary)' }}>&bull;</span>
          <span style={{ color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
            {serverStatus.bdsPath ? serverStatus.bdsPath.split('\\').pop() : 'db12026.bds'}
          </span>
          {serverStatus.latencyMs && (
            <span className="badge badge-success" style={{ fontSize: '0.65rem', padding: '0.1rem 0.4rem' }}>
              {serverStatus.latencyMs}ms
            </span>
          )}
        </div>

        {/* Center: Interactive Shortcut Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowCommandPalette(true)}
            className="duration-pill-btn"
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem', display: 'flex', alignItems: 'center', gap: 4 }}
          >
            <Search size={11} color="var(--accent-primary)" />
            <span>Search (Ctrl+K)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('POS')}
            className={`duration-pill-btn ${activeTab === 'POS' ? 'active' : ''}`}
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem' }}
          >
            F2 POS
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('CONTRA')}
            className={`duration-pill-btn ${activeTab === 'CONTRA' ? 'active' : ''}`}
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem' }}
          >
            F4 Cash Flow
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('VOUCHER_MODIFY')}
            className={`duration-pill-btn ${activeTab === 'VOUCHER_MODIFY' ? 'active' : ''}`}
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem' }}
          >
            F7 Modify
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('REGISTER')}
            className={`duration-pill-btn ${activeTab === 'REGISTER' ? 'active' : ''}`}
            style={{ fontSize: '0.72rem', padding: '0.2rem 0.55rem' }}
          >
            F9 Register
          </button>
        </div>

        {/* Right: Master Counts & Synchronized Time */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-tertiary)' }}>
          <span>
            👥 <strong>{accounts.length}</strong> Parties &bull; 📦 <strong>{items.length}</strong> Items
          </span>
          <span>&bull;</span>
          <span>{serverStatus.checkedAt ? `Sync: ${serverStatus.checkedAt}` : 'Live'}</span>
        </div>
      </div>

      {/* ── GLOBAL COMMAND PALETTE MODAL ── */}
      <GlobalCommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        onSelectTab={(tabId) => setActiveTab(tabId)}
        onOpenModifyParty={handleOpenPartyModifyFromSearch}
        onOpenModifyItem={handleOpenItemModifyFromSearch}
        onOpenModifyVoucher={handleOpenVoucherModifyFromSearch}
        onOpenLedgerPeek={handleOpenLedgerPeek}
        onOpenQuickAddParty={() => setShowQuickPartyModal(true)}
        onOpenQuickAddItem={() => setShowQuickItemModal(true)}
      />

      {/* ── LIVE PARTY LEDGER PEEK MODAL ── */}
      <PartyLedgerPeekModal
        isOpen={ledgerPeekTarget.isOpen}
        partyCode={ledgerPeekTarget.partyCode}
        partyName={ledgerPeekTarget.partyName}
        onClose={() => setLedgerPeekTarget({ isOpen: false, partyCode: null, partyName: null })}
        onOpenModifyParty={handleOpenPartyModifyFromSearch}
      />

      {/* ── QUICK ADD PARTY MODAL ── */}
      <QuickAddPartyModal
        isOpen={showQuickPartyModal}
        onClose={() => setShowQuickPartyModal(false)}
        selectedCompany={selectedCompany}
        onPartyCreated={(newParty) => {
          if (typeof fetchAccounts === 'function') fetchAccounts();
          setShowQuickPartyModal(false);
          toast.success(`Party "${newParty.name}" created and loaded into masters!`);
        }}
      />

      {/* ── QUICK ADD ITEM MODAL ── */}
      <QuickAddItemModal
        isOpen={showQuickItemModal}
        onClose={() => setShowQuickItemModal(false)}
        selectedCompany={selectedCompany}
        onItemCreated={(newItem) => {
          if (typeof fetchItems === 'function') fetchItems();
          setShowQuickItemModal(false);
          toast.success(`Item "${newItem.name}" created and loaded into inventory!`);
        }}
      />

    </div>
  );
}

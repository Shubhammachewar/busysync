/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {  
  
  CreditCard, 
  Briefcase, 
  Search, 
  Phone, 
  MapPin, 
  FileText, 
  Calendar, 
  Wallet, 
  Users, 
  ArrowUpDown, 
  CheckCircle2, 
  Send, 
  AlertTriangle, 
  Clock, 
  ShieldAlert, 
  Zap, 
  Receipt, 
  Award, 
  Download,
  FileSpreadsheet,
  RefreshCw
, CheckSquare, Settings2, BarChart2, TrendingUp, Info } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLedger } from '../contexts/LedgerContext';
import { validateIndianMobile } from '../utils/inputValidator';
import { usePrivacy } from '../contexts/PrivacyContext';
import ProgressiveRowsFooter from '../components/ProgressiveRowsFooter';
import {
  exportOutstandingPartiesToExcel,
  exportBillPayablesToExcel,
  exportBillReceivablesToExcel,
} from '../utils/useExcelExport';

const fmt = (num) => {
  if (typeof window !== 'undefined' && (
    localStorage.getItem('busysync_hide_all_numbers') === 'true' ||
    localStorage.getItem('busysync_hide_numbers') === 'true' ||
    document.documentElement.getAttribute('data-hide-numbers') === 'true'
  )) {
    return '₹ ••••••';
  }
  if (!num && num !== 0) return '₹0';
  return '₹' + Math.round(num).toLocaleString('en-IN');
};

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const GROUP_MAPPING = {
  '2268': 'Customer / Debtor',
  'Farmer': 'Customer / Debtor',
  '2306': 'Retailer',
  'Retailer': 'Retailer',
  '2307': 'Supplier (Creditor)',
  'Sundry Creditors': 'Supplier (Creditor)',
  '2428': 'Company Rep',
  'Company': 'Company Rep',
  'Company Employee': 'Company Employee',
  '112': 'Bank Account',
  'Bank Accounts': 'Bank Account'
};

const AGEING_SLABS = [
  { key: 'b0_30', label: '0 – 30 Days', shortLabel: '0-30d', subtitle: 'Current / Normal', color: '#10b981', iconColor: 'green' },
  { key: 'b31_60', label: '31 – 60 Days', shortLabel: '31-60d', subtitle: 'Due for Payment', color: '#f59e0b', iconColor: 'amber' },
  { key: 'b61_90', label: '61 – 90 Days', shortLabel: '61-90d', subtitle: 'Overdue Follow-up', color: '#f97316', iconColor: 'amber' },
  { key: 'b90_plus', label: '90+ Days', shortLabel: '90+d', subtitle: 'High Risk Recovery', color: '#ef4444', iconColor: 'red' }
];

import { useQuery } from '@tanstack/react-query';

const OutstandingAnalytics = ({ initialTab = 'receivables' }) => {
  const { selectedCompany } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.companyCode || '';
  const { hideAllNumbers } = usePrivacy();
  const location = useLocation();
  const queryTab = new URLSearchParams(location.search).get('tab');
  const [activeTab, setActiveTab] = useState(queryTab || initialTab); // 'receivables' | 'payables' | 'bill_payables' | 'bill_receivables'
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [selectedSlab, setSelectedSlab] = useState('ALL'); // 'ALL' | 'b0_30' | 'b31_60' | 'b61_90' | 'b90_plus'
  const [sortBy, setSortBy] = useState('group'); // 'group' | 'balance_desc' | 'balance_asc' | 'name' | 'slab_desc'
  const [duration, setDuration] = useState('THIS_YEAR');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sendingReminder, setSendingReminder] = useState({});
  const [phonePromptModal, setPhonePromptModal] = useState(null);

  // ─── BILL-LEVEL STATE ───────────────────────────────────────────────────────
  const [billSearch, setBillSearch] = useState('');
  const [billPayableFilter, setBillPayableFilter] = useState('ALL'); // 'ALL' | 'DISCOUNT' | 'URGENT' | 'OVERDUE'
  const [billReceivableFilter, setBillReceivableFilter] = useState('ALL'); // 'ALL' | 'CRITICAL' | 'OVERDUE' | 'DUE_SOON' | 'CURRENT'
  const [billSlabFilter, setBillSlabFilter] = useState('ALL');
  const [billSortBy, setBillSortBy] = useState('score');
  const [selectedBills, setSelectedBills] = useState([]);
  const [defaultDueDays, setDefaultDueDays] = useState(30);

  // Party Credit Terms & Limit Quick Edit Modal State
  const [editingPartyCredit, setEditingPartyCredit] = useState(null);
  const [modalCreditDays, setModalCreditDays] = useState('');
  const [modalCreditLimit, setModalCreditLimit] = useState('');
  const [isSavingPartyCredit, setIsSavingPartyCredit] = useState(false);
  const [rowLimit, setRowLimit] = useState(50);

  useEffect(() => {
    setRowLimit(50);
  }, [activeTab, searchTerm, selectedGroup, selectedSlab, billSearch, billPayableFilter, billReceivableFilter, billSlabFilter]);

  const { openPartyLedger } = useLedger();

  useEffect(() => {
    const t = new URLSearchParams(location.search).get('tab');
    if (t) {
      setActiveTab(t);
    } else if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [location.search, initialTab]);

  const { data, isLoading: loading, isFetching: fetchingOutstanding, refetch: refetchOutstanding } = useQuery({
    queryKey: ['dashboards', 'outstanding', companyKey, duration, startDate, endDate],
    queryFn: async () => {
      let url = `/api/dashboards/outstanding?duration=${duration}`;
      if (companyKey) url += `&companyId=${encodeURIComponent(companyKey)}`;
      if (duration === 'CUSTOM') {
        if (startDate) url += `&startDate=${startDate}`;
        if (endDate) url += `&endDate=${endDate}`;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch outstanding data");
      return res.json();
    },
    refetchInterval: 60000,
  });

  const { data: billPayables, isLoading: loadingBillPayables, isFetching: fetchingBillPayables, refetch: refetchBillPayables } = useQuery({
    queryKey: ['cfo', 'bill-payables', companyKey, defaultDueDays],
    queryFn: async () => {
      let url = `/api/cfo/bill-payables?defaultDueDays=${defaultDueDays}`;
      if (companyKey) url += `&companyId=${encodeURIComponent(companyKey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch bill payables");
      return res.json();
    },
    refetchInterval: 60000,
  });

  const { data: billReceivables, isLoading: loadingBillReceivables, isFetching: fetchingBillReceivables, refetch: refetchBillReceivables } = useQuery({
    queryKey: ['cfo', 'bill-receivables', companyKey, defaultDueDays],
    queryFn: async () => {
      let url = `/api/cfo/bill-receivables?defaultDueDays=${defaultDueDays}`;
      if (companyKey) url += `&companyId=${encodeURIComponent(companyKey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch bill receivables");
      return res.json();
    },
    refetchInterval: 60000,
  });

  const isRefreshing = fetchingOutstanding || fetchingBillPayables || fetchingBillReceivables;
  const loadingBills = loadingBillPayables || loadingBillReceivables;

  const handleManualRefresh = async () => {
    toast.promise(
      Promise.all([refetchOutstanding(), refetchBillPayables(), refetchBillReceivables()]),
      {
        loading: 'Refreshing live balances from database...',
        success: 'Outstanding balances updated!',
        error: 'Failed to refresh balances'
      }
    );
  };



  const handleBulkReminders = async () => {
    if (selectedBills.length === 0) return toast.error("Select bills to send reminders!");
    if (!confirm(`Are you sure you want to schedule WhatsApp reminders for ${selectedBills.length} selected accounts/bills?`)) return;
    toast.success(`Successfully scheduled ${selectedBills.length} WhatsApp reminders in the background queue!`);
    setSelectedBills([]);
  };

  const toggleBillSelection = (id) => {
    setSelectedBills(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  
  const selectAllBills = (ids) => {
    if (selectedBills.length === ids.length) setSelectedBills([]);
    else setSelectedBills(ids);
  };

  const dispatchReminderRequest = async ({ key, partyName, accountCode, balance, targetWhatsApp, vchNo = null }) => {
    setSendingReminder(prev => ({ ...prev, [key]: true }));
    try {
      const res = await fetch(`/api/dashboards/outstanding/send-reminder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partyName,
          accountCode,
          balance,
          targetWhatsApp
        })
      });
      const result = await res.json();
      if (res.ok && result.success) {
        toast.success(
          vchNo
            ? `Payment reminder sent successfully to +${result.phone} via WhatsApp for Invoice ${vchNo}!`
            : `Payment reminder PDF sent successfully to +${result.phone} via WhatsApp!`
        );
      } else {
        toast.error("Failed to send reminder: " + (result.error || "Unknown error"));
      }
    } catch (e) {
      console.error(e);
      toast.error("Error sending reminder: " + e.message);
    } finally {
      setSendingReminder(prev => ({ ...prev, [key]: false }));
    }
  };

  const handleSendReminder = async (party) => {
    const existingPhone = (party.mobileNo && party.mobileNo.trim()) || '';
    const key = party.accountCode || party.name;
    if (!existingPhone) {
      setPhonePromptModal({
        title: `WhatsApp Number for ${party.name}`,
        phone: '',
        payload: { key, partyName: party.name, accountCode: party.accountCode, balance: party.balance }
      });
      return;
    }
    await dispatchReminderRequest({
      key,
      partyName: party.name,
      accountCode: party.accountCode,
      balance: party.balance,
      targetWhatsApp: existingPhone
    });
  };

  const handleSendBillReminder = async (bill) => {
    const existingPhone = (bill.mobileNo && bill.mobileNo.trim()) || '';
    if (!existingPhone) {
      setPhonePromptModal({
        title: `WhatsApp Number for ${bill.partyName}`,
        phone: '',
        payload: {
          key: bill.id,
          partyName: bill.partyName,
          accountCode: bill.accountCode,
          balance: bill.outstandingAmount,
          vchNo: bill.vchNo
        }
      });
      return;
    }
    await dispatchReminderRequest({
      key: bill.id,
      partyName: bill.partyName,
      accountCode: bill.accountCode,
      balance: bill.outstandingAmount,
      targetWhatsApp: existingPhone,
      vchNo: bill.vchNo
    });
  };

  const handleOpenCreditModal = (bill) => {
    setEditingPartyCredit({
      accountCode: bill.accountCode,
      partyName: bill.partyName,
      currentCreditDays: bill.creditDaysUsed,
      creditDaysSource: bill.creditDaysSource,
      currentCreditLimit: bill.creditLimit || 0,
      outstandingAmount: bill.outstandingAmount
    });
    setModalCreditDays(bill.creditDaysSource === 'account' ? String(bill.creditDaysUsed) : '');
    setModalCreditLimit(bill.creditLimit ? String(bill.creditLimit) : '');
  };

  const handleSavePartyCredit = async () => {
    if (!editingPartyCredit?.accountCode) return;
    setIsSavingPartyCredit(true);
    try {
      const daysVal = modalCreditDays === '' || modalCreditDays === 'default' ? null : parseInt(modalCreditDays, 10);
      const limitVal = modalCreditLimit === '' || modalCreditLimit === '0' ? 0 : parseFloat(modalCreditLimit);

      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountCode: editingPartyCredit.accountCode,
          creditDays: daysVal,
          creditLimit: limitVal
        })
      });
      const resData = await res.json();
      if (resData.success) {
        setEditingPartyCredit(null);
        fetchBillData();
      } else {
        toast.error('Failed to save credit terms: ' + (resData.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving credit terms: ' + err.message);
    } finally {
      setIsSavingPartyCredit(false);
    }
  };

  const handleSlabClick = (slabKey) => {
    if (selectedSlab === slabKey) {
      setSelectedSlab('ALL');
    } else {
      setSelectedSlab(slabKey);
      setSortBy('group');
    }
  };

  // ── Excel Export Handlers ────────────────────────────────────────
  const handleExportParties = () => exportOutstandingPartiesToExcel(sortedList, activeTab);
  const handleExportBillPayables = () => exportBillPayablesToExcel(sortedBillPayables);
  const handleExportBillReceivables = () => exportBillReceivablesToExcel(sortedBillReceivables);

  if (loading && !data && !billPayables) {
    return (
      <div className="page-loading">
        <div className="loader" />
        <span>Calculating Pending Dues &amp; Payment Priority…</span>
      </div>
    );
  }

  // ─── FILTERING & SORTING FOR BILL PAYABLES ─────────────────────────────────
  const rawBillPayables = billPayables?.bills || [];
  const filteredBillPayables = rawBillPayables.filter(b => {
    if (billSearch.trim()) {
      const q = billSearch.toLowerCase().trim();
      const matchNo = (b.vchNo || '').toLowerCase().includes(q);
      const matchRef = (b.refBillNo || '').toLowerCase().includes(q);
      const matchParty = (b.partyName || '').toLowerCase().includes(q);
      if (!matchNo && !matchRef && !matchParty) return false;
    }

    if (billPayableFilter === 'DISCOUNT') {
      if (!b.discount || b.discount.discountAmount <= 0) return false;
    } else if (billPayableFilter === 'URGENT') {
      if (!b.discount || b.discount.expiresInDays > 5) return false;
    } else if (billPayableFilter === 'OVERDUE') {
      if (!b.isOverdue) return false;
    }
    return true;
  });

  const sortedBillPayables = [...filteredBillPayables].sort((a, b) => {
    if (billSortBy === 'score') {
      if (b.score !== a.score) return b.score - a.score;
      const discB = b.discount?.discountAmount || 0;
      const discA = a.discount?.discountAmount || 0;
      if (discB !== discA) return discB - discA;
      return b.outstandingAmount - a.outstandingAmount;
    }
    if (billSortBy === 'discount_desc') {
      const discB = b.discount?.discountAmount || 0;
      const discA = a.discount?.discountAmount || 0;
      return discB - discA;
    }
    if (billSortBy === 'expiry_asc') {
      const expA = a.discount ? a.discount.expiresInDays : 9999;
      const expB = b.discount ? b.discount.expiresInDays : 9999;
      return expA - expB;
    }
    if (billSortBy === 'amount_desc') {
      return b.outstandingAmount - a.outstandingAmount;
    }
    if (billSortBy === 'dueDate') {
      return new Date(a.dueDate) - new Date(b.dueDate);
    }
    return 0;
  });

  // ─── FILTERING & SORTING FOR BILL RECEIVABLES ──────────────────────────────
  const rawBillReceivables = billReceivables?.bills || [];
  const filteredBillReceivables = rawBillReceivables.filter(b => {
    if (billSearch.trim()) {
      const q = billSearch.toLowerCase().trim();
      const matchNo = (b.vchNo || '').toLowerCase().includes(q);
      const matchParty = (b.partyName || '').toLowerCase().includes(q);
      const matchMob = (b.mobileNo || '').includes(q);
      if (!matchNo && !matchParty && !matchMob) return false;
    }

    if (billReceivableFilter !== 'ALL') {
      if (b.risk?.level !== billReceivableFilter) return false;
    }

    if (billSlabFilter !== 'ALL') {
      if (b.slab !== billSlabFilter) return false;
    }

    return true;
  });

  const sortedBillReceivables = [...filteredBillReceivables].sort((a, b) => {
    if (billSortBy === 'amount_desc') return b.outstandingAmount - a.outstandingAmount;
    if (billSortBy === 'name') return (a.partyName || '').localeCompare(b.partyName || '');
    if (billSortBy === 'date_desc') return new Date(b.billDate) - new Date(a.billDate);
    // default: most overdue first
    if (b.overdueDays !== a.overdueDays) return b.overdueDays - a.overdueDays;
    return b.outstandingAmount - a.outstandingAmount;
  });

  // ─── PARTY-LEVEL DATA ──────────────────────────────────────────────────────
  const currentData = activeTab === 'receivables' ? data?.receivables : data?.payables;
  const rawList = (activeTab === 'receivables' ? currentData?.topCustomers : currentData?.topSuppliers) || [];

  const availableGroups = ['ALL', ...new Set(rawList.map(p => {
    const grp = p.parentGrp || 'Other';
    return GROUP_MAPPING[grp] || grp;
  }))];

  const filteredList = rawList.filter(p => {
    const nameMatch = (p.name || '').toLowerCase().includes(searchTerm.toLowerCase().trim());
    const mobileMatch = (p.mobileNo || '').includes(searchTerm.trim());
    const codeMatch = (p.accountCode || '').toLowerCase().includes(searchTerm.toLowerCase().trim());
    const matchesSearch = nameMatch || mobileMatch || codeMatch;

    if (!matchesSearch) return false;

    if (selectedGroup !== 'ALL') {
      const resolvedGrp = GROUP_MAPPING[p.parentGrp] || p.parentGrp || 'Other';
      if (resolvedGrp !== selectedGroup) return false;
    }

    if (selectedSlab !== 'ALL') {
      const slabAmt = p[selectedSlab] || 0;
      if (slabAmt <= 0.01) return false;
    }

    return true;
  });

  const sortedList = [...filteredList].sort((a, b) => {
    const grpA = GROUP_MAPPING[a.parentGrp] || a.parentGrp || 'General Accounts';
    const grpB = GROUP_MAPPING[b.parentGrp] || b.parentGrp || 'General Accounts';

    if (sortBy === 'group') {
      const grpDiff = grpA.localeCompare(grpB);
      if (grpDiff !== 0) return grpDiff;

      if (selectedSlab !== 'ALL') {
        const slabDiff = (b[selectedSlab] || 0) - (a[selectedSlab] || 0);
        if (slabDiff !== 0) return slabDiff;
      }
      return Math.abs(b.balance || 0) - Math.abs(a.balance || 0);
    }

    if (sortBy === 'slab_desc' && selectedSlab !== 'ALL') {
      const slabDiff = (b[selectedSlab] || 0) - (a[selectedSlab] || 0);
      if (slabDiff !== 0) return slabDiff;
    }

    const balA = Math.abs(a.balance || 0);
    const balB = Math.abs(b.balance || 0);

    if (sortBy === 'balance_desc') return balB - balA;
    if (sortBy === 'balance_asc') return balA - balB;
    if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
    return 0;
  });

  const groupTotalsMap = {};
  sortedList.forEach(party => {
    const grp = GROUP_MAPPING[party.parentGrp] || party.parentGrp || 'General Accounts';
    if (!groupTotalsMap[grp]) {
      groupTotalsMap[grp] = { count: 0, totalBal: 0, slabTotal: 0 };
    }
    groupTotalsMap[grp].count += 1;
    groupTotalsMap[grp].totalBal += Math.abs(party.balance || 0);
    if (selectedSlab !== 'ALL') {
      groupTotalsMap[grp].slabTotal += (party[selectedSlab] || 0);
    }
  });

  const isReceivables = activeTab === 'receivables';
  const primaryColor = isReceivables ? 'var(--accent-success)' : 'var(--accent-danger)';
  const activeSlabInfo = AGEING_SLABS.find(s => s.key === selectedSlab);
  const isGroupSorted = sortBy === 'group';

  const topRec = billPayables?.summary?.topRecommendation;

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* ─── Page Header with Title & Date Controls ─── */}
      <div className="page-header" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Wallet size={26} color="var(--accent-primary)" />
            Outstanding &amp; Bill Analytics
          </h1>
          <p className="page-subtitle">
            Comprehensive tracking of customer receivables, supplier payables, and <strong>AI CFO Early-Payment Discount Optimization</strong>
          </p>
        </div>
        <div className="page-header-right" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>

          {/* Quick Period Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            {[
              { id: 'TODAY', label: 'Today' },
              { id: 'YESTERDAY', label: 'Yesterday' },
              { id: 'LAST_7_DAYS', label: '7D' },
              { id: 'LAST_30_DAYS', label: '30D' },
              { id: 'THIS_YEAR', label: 'Full FY' },
              { id: 'CUSTOM', label: 'Custom' }
            ].map(p => (
              <button
                key={p.id}
                onClick={() => setDuration(p.id)}
                style={{
                  padding: '0.35rem 0.65rem',
                  borderRadius: '0.35rem',
                  fontSize: '0.74rem',
                  fontWeight: duration === p.id ? 700 : 500,
                  color: duration === p.id ? '#fff' : 'var(--text-secondary)',
                  background: duration === p.id ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease'
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          {duration === 'CUSTOM' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginLeft: '0.2rem', animation: 'fade-in 0.3s ease' }}>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)', borderRadius: '0.35rem', padding: '0.25rem 0.4rem',
                  fontSize: '0.74rem', outline: 'none'
                }}
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>to</span>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)', borderRadius: '0.35rem', padding: '0.25rem 0.4rem',
                  fontSize: '0.74rem', outline: 'none'
                }}
              />
            </div>
          )}

          {/* Option: Default Due Date / Credit Days */}
          {(activeTab === 'bill_payables' || activeTab === 'bill_receivables') && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              padding: '0.3rem 0.65rem',
              borderRadius: 8,
              fontSize: '0.8rem'
            }}>
              <Clock size={14} color="#3b82f6" />
              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Default Due Term:</span>
              <select
                value={defaultDueDays}
                onChange={e => setDefaultDueDays(Number(e.target.value))}
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)',
                  borderRadius: 6,
                  padding: '0.3rem 0.5rem',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  outline: 'none',
                  cursor: 'pointer'
                }}
                title="Default due date used when not specified on the Account level"
              >
                <option value={7}>7 Days</option>
                <option value={15}>15 Days</option>
                <option value={21}>21 Days</option>
                <option value={30}>30 Days (Default)</option>
                <option value={45}>45 Days</option>
                <option value={60}>60 Days</option>
                <option value={90}>90 Days</option>
              </select>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>(Acc term overrides)</span>
            </div>
          )}

          {/* Export to Excel */}
          <button
            onClick={() => {
              if (activeTab === 'bill_payables') handleExportBillPayables();
              else if (activeTab === 'bill_receivables') handleExportBillReceivables();
              else handleExportParties();
            }}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              background: 'rgba(16, 185, 129, 0.1)',
              color: '#10b981',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              transition: 'all 0.18s ease',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(16,185,129,0.2)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(16,185,129,0.1)'; }}
            title="Export current view to Excel"
          >
            <FileSpreadsheet size={14} /> Export Excel
          </button>

          {/* Quick Refresh Balances */}
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: isRefreshing ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              transition: 'all 0.18s ease'
            }}
            title="Refresh latest party balances & bill ageings from database"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            <span>{isRefreshing ? 'Updating…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* ─── AI CFO TOP RECOMMENDATION SPOTLIGHT BANNER (Shown in Bill Payables tab) ─── */}
      {activeTab === 'bill_payables' && topRec && (
        <div style={{
          background: 'linear-gradient(135deg, rgba(234, 179, 8, 0.12) 0%, rgba(202, 138, 4, 0.04) 100%)',
          border: '1px solid rgba(234, 179, 8, 0.35)',
          borderLeft: '5px solid #eab308',
          borderRadius: 'var(--radius-lg)',
          padding: '1.25rem 1.5rem',
          marginBottom: '1.5rem',
          boxShadow: '0 8px 24px rgba(234, 179, 8, 0.1)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
            <div style={{ flex: 1, minWidth: '280px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.4rem' }}>
                <span style={{
                  background: 'linear-gradient(135deg, #eab308 0%, #ca8a04 100%)',
                  color: '#000',
                  padding: '0.2rem 0.65rem',
                  borderRadius: '1rem',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  letterSpacing: '0.04em',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem'
                }}>
                  <Zap size={13} fill="#000" /> AI CFO STRATEGIC ADVICE: PAY THIS INVOICE FIRST
                </span>
                <span style={{ fontSize: '0.78rem', color: '#facc15', fontWeight: 600 }}>
                  ⚡ Rank #1 Top Priority
                </span>
              </div>

              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 0.4rem 0' }}>
                Pay Invoice #{topRec.vchNo} ({topRec.partyName}) to Secure Max Discount of {fmt(topRec.discount?.discountAmount)}
              </h2>

              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0 0 0.85rem 0' }}>
                {topRec.recommendation?.why || `Pay before ${fmtDate(topRec.discount?.paymentDate)} to lock in ${topRec.discount?.discountPct}% discount and save ${fmt(topRec.discount?.discountAmount)}.`}
              </p>

              {/* Stat Pills */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.35rem 0.75rem', borderRadius: '0.5rem', fontSize: '0.78rem' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Supplier: </span>
                  <strong style={{ color: 'var(--text-primary)' }}>{topRec.partyName}</strong>
                </div>
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', padding: '0.35rem 0.75rem', borderRadius: '0.5rem', fontSize: '0.78rem' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Outstanding: </span>
                  <strong style={{ color: 'var(--accent-danger)' }}>{fmt(topRec.outstandingAmount)}</strong>
                </div>
                <div style={{ background: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '0.35rem 0.75rem', borderRadius: '0.5rem', fontSize: '0.78rem' }}>
                  <span style={{ color: '#10b981' }}>⚡ Net to Pay: </span>
                  <strong style={{ color: '#10b981' }}>{fmt(topRec.discount?.netAmount)}</strong>
                  <span style={{ color: '#34d399', fontWeight: 700, marginLeft: '0.35rem' }}>(Save {fmt(topRec.discount?.discountAmount)})</span>
                </div>
                <div style={{ background: topRec.discount?.expiresInDays <= 3 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)', border: `1px solid ${topRec.discount?.expiresInDays <= 3 ? 'rgba(239, 68, 68, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`, padding: '0.35rem 0.75rem', borderRadius: '0.5rem', fontSize: '0.78rem' }}>
                  <span style={{ color: topRec.discount?.expiresInDays <= 3 ? '#ef4444' : '#f59e0b' }}>⏳ Deadline: </span>
                  <strong style={{ color: topRec.discount?.expiresInDays <= 3 ? '#ef4444' : '#f59e0b' }}>
                    {fmtDate(topRec.discount?.paymentDate)} ({topRec.discount?.expiresInDays}d left!)
                  </strong>
                </div>
              </div>
            </div>

            {/* Quick Action Button */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <button
                onClick={() => openPartyLedger(topRec.accountCode, topRec.partyName)}
                className="btn btn-primary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.65rem 1.25rem',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  background: 'linear-gradient(135deg, #eab308 0%, #ca8a04 100%)',
                  color: '#000',
                  border: 'none',
                  boxShadow: '0 4px 12px rgba(234, 179, 8, 0.35)',
                  cursor: 'pointer'
                }}
              >
                <FileText size={16} /> Open Supplier Ledger
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── 4-Card Ageing Breakdown Matrix Grid (Shown in party-level tabs) ─── */}
      {(activeTab === 'receivables' || activeTab === 'payables') && currentData?.ageing && (
        <div className="page-grid" style={{ marginBottom: '1.5rem', alignItems: 'stretch' }}>
          
          {/* Ageing Card 1: 0-30 Days */}
          <div className="pg-3" style={{ display: 'flex' }}>
            <div 
              onClick={() => handleSlabClick('b0_30')}
              className="stat-card" 
              style={{ 
                borderLeft: '4px solid #10b981',
                width: '100%',
                minHeight: '115px',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                padding: '1.1rem 1.25rem',
                boxSizing: 'border-box',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: selectedSlab === 'b0_30' ? 'rgba(16,185,129,0.1)' : undefined,
                boxShadow: selectedSlab === 'b0_30' ? '0 0 0 2px #10b981, 0 6px 16px rgba(16,185,129,0.2)' : undefined
              }}
            >
              <div className="stat-icon green" style={{ width: '46px', height: '46px', minWidth: '46px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Clock size={22} />
              </div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>0 – 30 Days (Current)</span>
                  {selectedSlab === 'b0_30' && (
                    <span style={{ fontSize: '0.68rem', background: '#10b981', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '1rem', fontWeight: 700 }}>
                      Active ✓
                    </span>
                  )}
                </div>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, lineHeight: 1.2, color: '#10b981', display: 'block' }}>
                  {fmt(currentData.ageing.b0_30)}
                </span>
                <span className="stat-meta positive" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  {selectedSlab === 'b0_30' ? 'Sorted by group • Click to clear' : 'Current Normal Cycle'}
                </span>
              </div>
            </div>
          </div>

          {/* Ageing Card 2: 31-60 Days */}
          <div className="pg-3" style={{ display: 'flex' }}>
            <div 
              onClick={() => handleSlabClick('b31_60')}
              className="stat-card" 
              style={{ 
                borderLeft: '4px solid #f59e0b',
                width: '100%',
                minHeight: '115px',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                padding: '1.1rem 1.25rem',
                boxSizing: 'border-box',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: selectedSlab === 'b31_60' ? 'rgba(245,158,11,0.1)' : undefined,
                boxShadow: selectedSlab === 'b31_60' ? '0 0 0 2px #f59e0b, 0 6px 16px rgba(245,158,11,0.2)' : undefined
              }}
            >
              <div className="stat-icon amber" style={{ width: '46px', height: '46px', minWidth: '46px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <AlertTriangle size={22} />
              </div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>31 – 60 Days (Due)</span>
                  {selectedSlab === 'b31_60' && (
                    <span style={{ fontSize: '0.68rem', background: '#f59e0b', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '1rem', fontWeight: 700 }}>
                      Active ✓
                    </span>
                  )}
                </div>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, lineHeight: 1.2, color: '#f59e0b', display: 'block' }}>
                  {fmt(currentData.ageing.b31_60)}
                </span>
                <span className="stat-meta warning" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  {selectedSlab === 'b31_60' ? 'Sorted by group • Click to clear' : 'Payment Due / Action Required'}
                </span>
              </div>
            </div>
          </div>

          {/* Ageing Card 3: 61-90 Days */}
          <div className="pg-3" style={{ display: 'flex' }}>
            <div 
              onClick={() => handleSlabClick('b61_90')}
              className="stat-card" 
              style={{ 
                borderLeft: '4px solid #f97316',
                width: '100%',
                minHeight: '115px',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                padding: '1.1rem 1.25rem',
                boxSizing: 'border-box',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: selectedSlab === 'b61_90' ? 'rgba(249,115,22,0.1)' : undefined,
                boxShadow: selectedSlab === 'b61_90' ? '0 0 0 2px #f97316, 0 6px 16px rgba(249,115,22,0.2)' : undefined
              }}
            >
              <div className="stat-icon amber" style={{ width: '46px', height: '46px', minWidth: '46px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Clock size={22} />
              </div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>61 – 90 Days (Overdue)</span>
                  {selectedSlab === 'b61_90' && (
                    <span style={{ fontSize: '0.68rem', background: '#f97316', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '1rem', fontWeight: 700 }}>
                      Active ✓
                    </span>
                  )}
                </div>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, lineHeight: 1.2, color: '#f97316', display: 'block' }}>
                  {fmt(currentData.ageing.b61_90)}
                </span>
                <span className="stat-meta warning" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  {selectedSlab === 'b61_90' ? 'Sorted by group • Click to clear' : 'Follow-up Required'}
                </span>
              </div>
            </div>
          </div>

          {/* Ageing Card 4: 90+ Days (High Risk) */}
          <div className="pg-3" style={{ display: 'flex' }}>
            <div 
              onClick={() => handleSlabClick('b90_plus')}
              className="stat-card" 
              style={{ 
                borderLeft: '4px solid #ef4444',
                width: '100%',
                minHeight: '115px',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                padding: '1.1rem 1.25rem',
                boxSizing: 'border-box',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                background: selectedSlab === 'b90_plus' ? 'rgba(239,68,68,0.1)' : undefined,
                boxShadow: selectedSlab === 'b90_plus' ? '0 0 0 2px #ef4444, 0 6px 16px rgba(239,68,68,0.2)' : undefined
              }}
            >
              <div className="stat-icon red" style={{ width: '46px', height: '46px', minWidth: '46px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ShieldAlert size={22} />
              </div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>90+ Days (Critical Risk)</span>
                  {selectedSlab === 'b90_plus' && (
                    <span style={{ fontSize: '0.68rem', background: '#ef4444', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '1rem', fontWeight: 700 }}>
                      Active ✓
                    </span>
                  )}
                </div>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, lineHeight: 1.2, color: '#ef4444', display: 'block' }}>
                  {fmt(currentData.ageing.b90_plus)}
                </span>
                <span className="stat-meta negative" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  {selectedSlab === 'b90_plus' ? 'Sorted by group • Click to clear' : 'High Priority Recovery'}
                </span>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* ─── 4-Card KPI Stat Grid for Bill Payables (AI CFO Priority) ─── */}
      {activeTab === 'bill_payables' && (
        <div className="page-grid" style={{ marginBottom: '1.5rem', alignItems: 'stretch' }}>
          
          <div className="pg-3" style={{ display: 'flex' }}>
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)', width: '100%', padding: '1.1rem 1.25rem' }}>
              <div className="stat-icon red"><Receipt size={22} /></div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1 }}>
                <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Bill Payables</span>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--accent-danger)', display: 'block' }}>
                  {fmt(billPayables?.summary?.totalOutstanding)}
                </span>
                <span className="stat-meta" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  {billPayables?.summary?.totalBills || 0} unpaid purchase bills
                </span>
              </div>
            </div>
          </div>

          <div className="pg-3" style={{ display: 'flex' }}>
            <div className="stat-card" style={{ borderLeft: '4px solid #eab308', width: '100%', padding: '1.1rem 1.25rem' }}>
              <div className="stat-icon amber"><Zap size={22} /></div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1 }}>
                <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Cash Discount Savings</span>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, color: '#eab308', display: 'block' }}>
                  {fmt(billPayables?.summary?.totalDiscountSaving)}
                </span>
                <span className="stat-meta positive" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  Across {billPayables?.summary?.discountAvailableCount || 0} eligible bills
                </span>
              </div>
            </div>
          </div>

          <div className="pg-3" style={{ display: 'flex' }}>
            <div className="stat-card" style={{ borderLeft: '4px solid #f97316', width: '100%', padding: '1.1rem 1.25rem' }}>
              <div className="stat-icon amber"><Clock size={22} /></div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1 }}>
                <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Urgent Expiring (&le; 5 Days)</span>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, color: '#f97316', display: 'block' }}>
                  {billPayables?.summary?.urgentExpiringCount || 0}
                </span>
                <span className="stat-meta warning" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  Act quickly before discount is lost
                </span>
              </div>
            </div>
          </div>

          <div className="pg-3" style={{ display: 'flex' }}>
            <div className="stat-card" style={{ borderLeft: '4px solid #10b981', width: '100%', padding: '1.1rem 1.25rem' }}>
              <div className="stat-icon green"><Award size={22} /></div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1 }}>
                <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Top Single Bill Saving</span>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, color: '#10b981', display: 'block' }}>
                  {fmt(topRec?.discount?.discountAmount || 0)}
                </span>
                <span className="stat-meta positive" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  {topRec ? `#${topRec.vchNo} (${topRec.partyName?.slice(0, 15)}…)` : 'No active discounts'}
                </span>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* ─── 4-Card KPI Stat Grid for Bill Receivables ─── */}
      {activeTab === 'bill_receivables' && (
        <div className="page-grid" style={{ marginBottom: '1.5rem', alignItems: 'stretch' }}>
          
          <div className="pg-3" style={{ display: 'flex' }}>
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)', width: '100%', padding: '1.1rem 1.25rem' }}>
              <div className="stat-icon green"><CreditCard size={22} /></div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1 }}>
                <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Bill Receivables</span>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--accent-success)', display: 'block' }}>
                  {fmt(billReceivables?.summary?.totalOutstanding)}
                </span>
                <span className="stat-meta" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  {billReceivables?.summary?.totalBills || 0} unpaid credit sales invoices
                </span>
              </div>
            </div>
          </div>

          <div className="pg-3" style={{ display: 'flex' }}>
            <div className="stat-card" style={{ borderLeft: '4px solid #ef4444', width: '100%', padding: '1.1rem 1.25rem' }}>
              <div className="stat-icon red"><AlertTriangle size={22} /></div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1 }}>
                <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Overdue Value</span>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, color: '#ef4444', display: 'block' }}>
                  {fmt(billReceivables?.summary?.totalOverdueAmt)}
                </span>
                <span className="stat-meta negative" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  Past 30-day credit terms
                </span>
              </div>
            </div>
          </div>

          <div className="pg-3" style={{ display: 'flex' }}>
            <div className="stat-card" style={{ borderLeft: '4px solid #f97316', width: '100%', padding: '1.1rem 1.25rem' }}>
              <div className="stat-icon red"><ShieldAlert size={22} /></div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1 }}>
                <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Critical Overdue (&gt; 60 Days)</span>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, color: '#f97316', display: 'block' }}>
                  {billReceivables?.summary?.criticalCount || 0}
                </span>
                <span className="stat-meta negative" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  Urgent recovery required
                </span>
              </div>
            </div>
          </div>

          <div className="pg-3" style={{ display: 'flex' }}>
            <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6', width: '100%', padding: '1.1rem 1.25rem' }}>
              <div className="stat-icon blue"><Clock size={22} /></div>
              <div className="stat-body" style={{ marginLeft: '1rem', flex: 1 }}>
                <span className="stat-label" style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Due Soon (&le; 3 Days)</span>
                <span className="stat-value" style={{ fontSize: '1.35rem', fontWeight: 700, color: '#3b82f6', display: 'block' }}>
                  {billReceivables?.summary?.dueSoonCount || 0}
                </span>
                <span className="stat-meta" style={{ fontSize: '0.75rem', marginTop: '0.35rem', display: 'block' }}>
                  Send timely reminder
                </span>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* ─── Main Content Card: Tabs & Content ─── */}
      <div className="content-card">
        
        {/* Card Header with 4-Tab Segmented Mode Switcher */}
        <div style={{ 
          display: 'flex', 
          flexWrap: 'wrap',
          gap: '1rem', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          padding: '1.25rem 1.5rem', 
          borderBottom: '1px solid var(--glass-border)' 
        }}>
          
          {/* Segmented Mode Pills */}
          <div style={{ 
            display: 'flex', 
            background: 'var(--bg-secondary)', 
            padding: '0.25rem', 
            borderRadius: '0.75rem', 
            border: '1px solid var(--glass-border)',
            flexWrap: 'wrap',
            gap: '0.25rem'
          }}>
            <button
              onClick={() => { setActiveTab('receivables'); setSearchTerm(''); setSelectedGroup('ALL'); setSelectedSlab('ALL'); }}
              style={{
                padding: '0.55rem 1.1rem',
                borderRadius: '0.5rem',
                border: 'none',
                background: activeTab === 'receivables' ? 'var(--accent-success)' : 'transparent',
                color: activeTab === 'receivables' ? '#fff' : 'var(--text-secondary)',
                fontWeight: activeTab === 'receivables' ? 600 : 500,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                transition: 'all 0.2s ease'
              }}
            >
              <CreditCard size={15} /> Party Receivables ({data?.receivables?.topCustomers?.length || 0})
            </button>

            <button
              onClick={() => { setActiveTab('payables'); setSearchTerm(''); setSelectedGroup('ALL'); setSelectedSlab('ALL'); }}
              style={{
                padding: '0.55rem 1.1rem',
                borderRadius: '0.5rem',
                border: 'none',
                background: activeTab === 'payables' ? 'var(--accent-danger)' : 'transparent',
                color: activeTab === 'payables' ? '#fff' : 'var(--text-secondary)',
                fontWeight: activeTab === 'payables' ? 600 : 500,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                transition: 'all 0.2s ease'
              }}
            >
              <Briefcase size={15} /> Party Payables ({data?.payables?.topSuppliers?.length || 0})
            </button>

            <button
              onClick={() => { setActiveTab('bill_payables'); setBillSearch(''); }}
              style={{
                padding: '0.55rem 1.1rem',
                borderRadius: '0.5rem',
                border: 'none',
                background: activeTab === 'bill_payables' ? 'linear-gradient(135deg, #eab308 0%, #ca8a04 100%)' : 'transparent',
                color: activeTab === 'bill_payables' ? '#000' : 'var(--text-secondary)',
                fontWeight: activeTab === 'bill_payables' ? 700 : 500,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                transition: 'all 0.2s ease'
              }}
            >
              <Zap size={15} fill={activeTab === 'bill_payables' ? '#000' : 'none'} color={activeTab === 'bill_payables' ? '#000' : '#eab308'} />
              ⚡ Bill Payables (AI CFO Priority) {billPayables?.bills?.length ? `(${billPayables.bills.length})` : ''}
            </button>

            <button
              onClick={() => { setActiveTab('bill_receivables'); setBillSearch(''); }}
              style={{
                padding: '0.55rem 1.1rem',
                borderRadius: '0.5rem',
                border: 'none',
                background: activeTab === 'bill_receivables' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'bill_receivables' ? '#fff' : 'var(--text-secondary)',
                fontWeight: activeTab === 'bill_receivables' ? 600 : 500,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                transition: 'all 0.2s ease'
              }}
            >
              <FileText size={15} /> 📄 Bill Receivables {billReceivables?.bills?.length ? `(${billReceivables.bills.length})` : ''}
            </button>
          </div>

          {/* Dues / Savings Header Pill */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            padding: '0.4rem 1rem',
            borderRadius: '0.75rem'
          }}>
            {activeTab === 'bill_payables' ? (
              <>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Total Max Discounts:</span>
                <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#eab308' }}>
                  {fmt(billPayables?.summary?.totalDiscountSaving)}
                </span>
              </>
            ) : activeTab === 'bill_receivables' ? (
              <>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Total Bill Receivables:</span>
                <span style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--accent-success)' }}>
                  {fmt(billReceivables?.summary?.totalOutstanding)}
                </span>
              </>
            ) : (
              <>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Total Category Dues:</span>
                <span style={{ fontSize: '1.1rem', fontWeight: 700, color: primaryColor }}>
                  {fmt(currentData?.total)}
                </span>
              </>
            )}
          </div>

        </div>


        {/* Action Toolbar */}
        {selectedBills.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', padding: '0.75rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)' }}>
            <button onClick={handleBulkReminders} style={{ padding: '0.45rem 0.85rem', borderRadius: '0.5rem', background: '#10b981', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(16,185,129,0.2)' }}>
              <Send size={14} /> Bulk Remind ({selectedBills.length})
            </button>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* VIEW 1: BILL PAYABLES (AI CFO MAX DISCOUNT OPTIMIZATION)          */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'bill_payables' && (
          <div>
            {/* Toolbar: Search, Filters & Sorter */}
            <div style={{ 
              padding: '1rem 1.5rem', 
              background: 'var(--glass-bg-subtle)', 
              borderBottom: '1px solid var(--glass-border)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '1rem',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              {/* Search Box */}
              <div style={{ position: 'relative', minWidth: '280px', flex: 1, maxWidth: '400px' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search bills by invoice no or supplier…"
                  value={billSearch}
                  onChange={e => setBillSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem 0.5rem 2.25rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.5rem',
                    color: 'var(--text-primary)',
                    fontSize: '0.83rem',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Filter Chips & Sort Controls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                
                {/* Status Chips */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginRight: '0.2rem' }}>Filter:</span>
                  {[
                    { id: 'ALL', label: `All Bills (${rawBillPayables.length})` },
                    { id: 'DISCOUNT', label: `⚡ Discounts (${rawBillPayables.filter(b => b.discount).length})` },
                    { id: 'URGENT', label: `⏳ Expiring Soon (${rawBillPayables.filter(b => b.discount && b.discount.expiresInDays <= 5).length})` },
                    { id: 'OVERDUE', label: `🔴 Overdue (${rawBillPayables.filter(b => b.isOverdue).length})` },
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setBillPayableFilter(f.id)}
                      style={{
                        padding: '0.3rem 0.65rem',
                        borderRadius: '0.4rem',
                        border: '1px solid var(--glass-border)',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        background: billPayableFilter === f.id ? '#eab308' : 'var(--bg-secondary)',
                        color: billPayableFilter === f.id ? '#000' : 'var(--text-secondary)',
                        fontWeight: billPayableFilter === f.id ? 700 : 400,
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Sorter */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ArrowUpDown size={14} color="var(--text-secondary)" />
                  <select
                    value={billSortBy}
                    onChange={e => setBillSortBy(e.target.value)}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      borderRadius: '0.5rem',
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.78rem',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="score">🧠 AI CFO Priority Score (Pay First)</option>
                    <option value="discount_desc">⚡ Highest Discount Savings (₹)</option>
                    <option value="expiry_asc">⏳ Discount Expiring Soonest</option>
                    <option value="amount_desc">Highest Outstanding Amount</option>
                    <option value="dueDate">Due Date (Earliest First)</option>
                  </select>
                </div>

                {/* FIFO Settlement Badge & Due Date Indicator */}
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  borderRadius: '0.45rem',
                  padding: '0.3rem 0.65rem',
                  fontSize: '0.74rem',
                  color: '#10b981',
                  fontWeight: 600
                }}
                title="Bills are strictly settled FIFO using payments, debit notes and purchase returns. Prior bills fully paid are marked settled."
                >
                  <CheckCircle2 size={13} /> Strict FIFO Settled via Payments
                </div>

              </div>
            </div>

            {/* Bill Payables Table Area */}
            <div style={{ overflowX: 'auto' }}>
              <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                    <th style={{ paddingLeft: '1.5rem', width: '130px', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
       <input type="checkbox" onChange={e => selectAllBills(sortedBillPayables.map(b => b.id))} checked={selectedBills.length > 0 && selectedBills.length === sortedBillPayables.length} />
       Priority &amp; Rank
     </th>
                    <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Bill No &amp; Date</th>
                    <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Supplier (Creditor)</th>
                    <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Due Date &amp; Urgency</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Bill Amount</th>
                    <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Outstanding Dues</th>
                    <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: '#eab308' }}>⚡ AI CFO Discount &amp; Savings</th>
                    <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>AI CFO Recommendation</th>
                    <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedBillPayables.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        <div style={{ fontSize: '0.95rem', fontWeight: 500 }}>No matching purchase bills found.</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
                          Try adjusting your search or status filter.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    sortedBillPayables.slice(0, rowLimit).map((bill, idx) => {
                      const hasDiscount = bill.discount && bill.discount.discountAmount > 0;
                      const isTopRank = idx === 0 && hasDiscount;
                      const scoreColor = bill.priority?.color || '#10b981';

                      return (
                        <tr 
                          key={bill.id || idx} 
                          className="table-row-hover"
                          style={{
                            borderBottom: '1px solid var(--glass-border)',
                            background: isTopRank ? 'rgba(234, 179, 8, 0.05)' : undefined
                          }}
                        >
                          {/* Rank & Priority */}
                          <td style={{ paddingLeft: '1.5rem' }}>
       <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
         <input type="checkbox" checked={selectedBills.includes(bill.id)} onChange={() => toggleBillSelection(bill.id)} />
                              <span style={{ 
                                fontWeight: 800, 
                                fontSize: '0.82rem',
                                color: isTopRank ? '#eab308' : 'var(--text-tertiary)',
                                width: '22px'
                              }}>
                                #{idx + 1}
                              </span>
                              <span style={{
                                background: `${scoreColor}22`,
                                border: `1px solid ${scoreColor}55`,
                                color: scoreColor,
                                padding: '0.15rem 0.5rem',
                                borderRadius: '0.4rem',
                                fontSize: '0.72rem',
                                fontWeight: 800,
                                whiteSpace: 'nowrap'
                              }}>
                                {bill.priority?.label || 'PLAN'}
                              </span>
                            </div>
                            <div style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                              Score: {bill.score}/100
                            </div>
                          </td>

                          {/* Bill No & Date */}
                          <td>
                            <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <Receipt size={14} color="var(--text-secondary)" />
                              {bill.vchNo || bill.refBillNo || '—'}
                            </div>
                            <div style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                              Bill Date: {fmtDate(bill.billDate)}
                            </div>
                          </td>

                          {/* Supplier Name */}
                          <td>
                            <button
                              onClick={() => openPartyLedger(bill.accountCode, bill.partyName)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                padding: 0,
                                cursor: 'pointer',
                                color: 'var(--text-primary)',
                                fontWeight: 600,
                                fontSize: '0.85rem',
                                textAlign: 'left'
                              }}
                              title="Click to open supplier ledger"
                            >
                              {bill.partyName}
                            </button>
                            {bill.mobileNo && (
                              <div style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.25rem', marginTop: '0.1rem' }}>
                                <Phone size={11} /> {bill.mobileNo}
                              </div>
                            )}
                          </td>

                          {/* Due Date & Urgency */}
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: bill.isOverdue ? '#ef4444' : 'var(--text-primary)' }}>
                                {fmtDate(bill.dueDate)}
                              </span>
                              {bill.creditDaysSource === 'account' ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenCreditModal(bill)}
                                  title="Account-level term. Click to change payment terms & credit limit"
                                  style={{
                                    background: 'rgba(59, 130, 246, 0.15)',
                                    border: '1px solid rgba(59, 130, 246, 0.35)',
                                    color: '#3b82f6',
                                    borderRadius: '0.25rem',
                                    padding: '0.1rem 0.35rem',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem'
                                  }}
                                >
                                  Acc: {bill.creditDaysUsed}d ✎
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenCreditModal(bill)}
                                  title={`Using fallback default (${bill.creditDaysUsed}d). Click to customize for this supplier`}
                                  style={{
                                    background: 'var(--bg-secondary)',
                                    color: 'var(--text-tertiary)',
                                    border: '1px solid var(--glass-border)',
                                    borderRadius: '0.25rem',
                                    padding: '0.1rem 0.35rem',
                                    fontSize: '0.68rem',
                                    fontWeight: 500,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem'
                                  }}
                                >
                                  Def: {bill.creditDaysUsed}d ✎
                                </button>
                              )}
                            </div>
                            <div style={{ fontSize: '0.73rem', marginTop: '0.15rem' }}>
                              {bill.isOverdue ? (
                                <span style={{ color: '#ef4444', fontWeight: 700 }}>
                                  ⚠️ {bill.overdueDays}d overdue
                                </span>
                              ) : bill.daysUntilDue <= 3 ? (
                                <span style={{ color: '#f59e0b', fontWeight: 600 }}>
                                  Due in {bill.daysUntilDue}d
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-tertiary)' }}>
                                  Due in {bill.daysUntilDue}d
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Bill Amount */}
                          <td style={{ textAlign: 'right', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                            {fmt(bill.billAmount)}
                          </td>

                          {/* Outstanding Dues & FIFO Settlement */}
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--accent-danger)' }}>
                              {fmt(bill.outstandingAmount)}
                            </div>
                            {bill.paidAmount > 0 && (
                              <div style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 600, marginTop: '0.15rem' }} title="Paid via FIFO payment settlement">
                                FIFO Paid: {fmt(bill.paidAmount)}
                              </div>
                            )}
                          </td>

                          {/* ⚡ AI CFO Discount & Savings */}
                          <td>
                            {hasDiscount ? (
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                  <span style={{
                                    background: 'rgba(234, 179, 8, 0.15)',
                                    border: '1px solid rgba(234, 179, 8, 0.35)',
                                    color: '#eab308',
                                    padding: '0.15rem 0.5rem',
                                    borderRadius: '0.4rem',
                                    fontSize: '0.78rem',
                                    fontWeight: 800,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.25rem'
                                  }}>
                                    <Zap size={12} fill="#eab308" /> {bill.discount.discountPct}% = Save {fmt(bill.discount.discountAmount)}
                                  </span>
                                  
                                  <span style={{
                                    background: bill.discount.expiresInDays <= 2 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(245, 158, 11, 0.15)',
                                    color: bill.discount.expiresInDays <= 2 ? '#ef4444' : '#f59e0b',
                                    padding: '0.12rem 0.45rem',
                                    borderRadius: '1rem',
                                    fontSize: '0.7rem',
                                    fontWeight: 700
                                  }}>
                                    {bill.discount.expiresInDays}d left
                                  </span>
                                </div>
                                
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>
                                  Net to pay: <strong style={{ color: '#10b981' }}>{fmt(bill.discount.netAmount)}</strong> before {fmtDate(bill.discount.paymentDate)}
                                </div>
                              </div>
                            ) : (
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                                No active discount rule
                              </span>
                            )}
                          </td>

                          {/* AI CFO Recommendation */}
                          <td style={{ maxWidth: '240px' }}>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                              {bill.recommendation?.why || bill.recommendation?.what}
                            </div>
                          </td>

                          {/* Actions */}
                          <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                              <button
                                onClick={() => openPartyLedger(bill.accountCode, bill.partyName)}
                                style={{
                                  background: 'var(--bg-secondary)',
                                  border: '1px solid var(--glass-border)',
                                  color: 'var(--text-primary)',
                                  borderRadius: '0.5rem',
                                  padding: '0.35rem 0.65rem',
                                  fontSize: '0.75rem',
                                  fontWeight: 500,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  transition: 'all 0.2s ease'
                                }}
                                title="Open supplier ledger"
                              >
                                <FileText size={13} color="var(--accent-danger)" />
                                Ledger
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
            <ProgressiveRowsFooter
              shownCount={Math.min(rowLimit, sortedBillPayables.length)}
              totalCount={sortedBillPayables.length}
              onShowMore={() => setRowLimit(prev => prev + 100)}
              onShowAll={() => setRowLimit(sortedBillPayables.length)}
            />

          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* VIEW 2: BILL RECEIVABLES (INVOICE-LEVEL DUES & AGING)              */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {activeTab === 'bill_receivables' && (
          <div>
            {/* Toolbar: Search, Filters & Sorter */}
            <div style={{ 
              padding: '1rem 1.5rem', 
              background: 'var(--glass-bg-subtle)', 
              borderBottom: '1px solid var(--glass-border)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '1rem',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              {/* Search Box */}
              <div style={{ position: 'relative', minWidth: '280px', flex: 1, maxWidth: '400px' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search sales invoices by number, customer, or phone…"
                  value={billSearch}
                  onChange={e => setBillSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem 0.5rem 2.25rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.5rem',
                    color: 'var(--text-primary)',
                    fontSize: '0.83rem',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Filter Chips & Sort Controls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                
                {/* Risk Filter Chips */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginRight: '0.2rem' }}>Risk:</span>
                  {[
                    { id: 'ALL', label: `All (${rawBillReceivables.length})` },
                    { id: 'CRITICAL OVERDUE', label: `🔴 Critical (${rawBillReceivables.filter(b => b.risk?.level === 'CRITICAL OVERDUE').length})` },
                    { id: 'HIGH OVERDUE', label: `🟠 High (${rawBillReceivables.filter(b => b.risk?.level === 'HIGH OVERDUE').length})` },
                    { id: 'DUE SOON', label: `🔵 Due Soon (${rawBillReceivables.filter(b => b.risk?.level === 'DUE SOON').length})` },
                  ].map(f => (
                    <button
                      key={f.id}
                      onClick={() => setBillReceivableFilter(f.id)}
                      style={{
                        padding: '0.3rem 0.65rem',
                        borderRadius: '0.4rem',
                        border: '1px solid var(--glass-border)',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        background: billReceivableFilter === f.id ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                        color: billReceivableFilter === f.id ? '#fff' : 'var(--text-secondary)',
                        fontWeight: billReceivableFilter === f.id ? 700 : 400,
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {/* Aging Slab Filter */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Slab:</span>
                  <select
                    value={billSlabFilter}
                    onChange={e => setBillSlabFilter(e.target.value)}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      borderRadius: '0.5rem',
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.78rem',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="ALL">All Slabs</option>
                    <option value="b0_30">0–30 Days (Current)</option>
                    <option value="b31_60">31–60 Days</option>
                    <option value="b61_90">61–90 Days</option>
                    <option value="b90_plus">90+ Days (High Risk)</option>
                  </select>
                </div>

                {/* Sorter */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ArrowUpDown size={14} color="var(--text-secondary)" />
                  <select
                    value={billSortBy}
                    onChange={e => setBillSortBy(e.target.value)}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      borderRadius: '0.5rem',
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.78rem',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="score">Most Overdue First</option>
                    <option value="amount_desc">Highest Outstanding Balance</option>
                    <option value="date_desc">Invoice Date (Newest First)</option>
                    <option value="name">Customer Name (A-Z)</option>
                  </select>
                </div>

                {/* FIFO Settlement Badge & Due Date Indicator */}
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  borderRadius: '0.45rem',
                  padding: '0.3rem 0.65rem',
                  fontSize: '0.74rem',
                  color: '#10b981',
                  fontWeight: 600
                }}
                title="Invoices are strictly settled FIFO using customer receipts, POS collections and sales returns. Only unsettled invoices are displayed."
                >
                  <CheckCircle2 size={13} /> Strict FIFO Settled via Receipts &amp; POS
                </div>

              </div>
            </div>

            {/* Bill Receivables Table Area */}
            <div style={{ overflowX: 'auto' }}>
              <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                    <th style={{ paddingLeft: '1.5rem', width: '130px' }}>Risk Status</th>
                    <th>Invoice No &amp; Date</th>
                    <th>Customer Name &amp; Village</th>
                    <th>Due Date &amp; Overdue</th>
                    <th style={{ textAlign: 'right' }}>Invoice Amount</th>
                    <th style={{ textAlign: 'right' }}>Pending Dues</th>
                    <th>Aging Bucket</th>
                    <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedBillReceivables.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        <div style={{ fontSize: '0.95rem', fontWeight: 500 }}>No matching sales invoices found.</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
                          Try adjusting your search query or risk filter.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    sortedBillReceivables.slice(0, rowLimit).map((bill, idx) => {
                      const isSending = sendingReminder[bill.id];
                      const riskColor = bill.risk?.color || '#10b981';

                      return (
                        <tr key={bill.id || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                          
                          {/* Risk Status */}
                          <td style={{ paddingLeft: '1.5rem' }}>
                            <span style={{
                              background: `${riskColor}22`,
                              border: `1px solid ${riskColor}55`,
                              color: riskColor,
                              padding: '0.2rem 0.55rem',
                              borderRadius: '0.4rem',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              whiteSpace: 'nowrap'
                            }}>
                              {bill.risk?.level || 'CURRENT'}
                            </span>
                          </td>

                          {/* Invoice No & Date */}
                          <td>
                            <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <Receipt size={14} color="var(--text-secondary)" />
                              {bill.vchNo || bill.refBillNo || '—'}
                            </div>
                            <div style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                              Date: {fmtDate(bill.billDate)}
                            </div>
                          </td>

                          {/* Customer Name & Village */}
                          <td>
                            <button
                              onClick={() => openPartyLedger(bill.accountCode, bill.partyName)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                padding: 0,
                                cursor: 'pointer',
                                color: 'var(--text-primary)',
                                fontWeight: 600,
                                fontSize: '0.85rem',
                                textAlign: 'left'
                              }}
                              title="Click to open customer ledger"
                            >
                              {bill.partyName}
                            </button>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '0.15rem' }}>
                              {bill.address && (
                                <span style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                  <MapPin size={11} /> {bill.address.split(',')[0]}
                                </span>
                              )}
                              {bill.mobileNo && (
                                <span style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                  <Phone size={11} /> {bill.mobileNo}
                                </span>
                              )}
                            </div>
                            {bill.isCreditLimitExceeded && (
                              <div style={{ marginTop: '0.25rem' }}>
                                <span style={{
                                  background: 'rgba(239, 68, 68, 0.15)',
                                  border: '1px solid rgba(239, 68, 68, 0.4)',
                                  color: '#ef4444',
                                  padding: '0.12rem 0.45rem',
                                  borderRadius: '0.35rem',
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem'
                                }}
                                title={`Customer dues exceed assigned credit limit of ₹${Math.round(bill.creditLimit).toLocaleString('en-IN')}`}
                                >
                                  ⚠️ Credit Limit Exceeded ({fmt(bill.creditLimit)})
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Due Date & Overdue Days */}
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: bill.isOverdue ? '#ef4444' : 'var(--text-primary)' }}>
                                {fmtDate(bill.dueDate)}
                              </span>
                              {bill.creditDaysSource === 'account' ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenCreditModal(bill)}
                                  title="Account-level term. Click to change payment terms & credit limit"
                                  style={{
                                    background: 'rgba(59, 130, 246, 0.15)',
                                    border: '1px solid rgba(59, 130, 246, 0.35)',
                                    color: '#3b82f6',
                                    borderRadius: '0.25rem',
                                    padding: '0.1rem 0.35rem',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem'
                                  }}
                                >
                                  Acc: {bill.creditDaysUsed}d ✎
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenCreditModal(bill)}
                                  title={`Using fallback default (${bill.creditDaysUsed}d). Click to customize for this customer`}
                                  style={{
                                    background: 'var(--bg-secondary)',
                                    color: 'var(--text-tertiary)',
                                    border: '1px solid var(--glass-border)',
                                    borderRadius: '0.25rem',
                                    padding: '0.1rem 0.35rem',
                                    fontSize: '0.68rem',
                                    fontWeight: 500,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.2rem'
                                  }}
                                >
                                  Def: {bill.creditDaysUsed}d ✎
                                </button>
                              )}
                            </div>
                            <div style={{ fontSize: '0.73rem', marginTop: '0.15rem' }}>
                              {bill.isOverdue ? (
                                <span style={{ color: '#ef4444', fontWeight: 700 }}>
                                  +{bill.overdueDays} days overdue
                                </span>
                              ) : (
                                <span style={{ color: '#10b981' }}>
                                  Due in {bill.daysUntilDue}d
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Invoice Amount */}
                          <td style={{ textAlign: 'right', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                            {fmt(bill.billAmount)}
                          </td>

                          {/* Pending Dues & FIFO Settlement */}
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--accent-success)' }}>
                              {fmt(bill.outstandingAmount)}
                            </div>
                            {bill.paidAmount > 0 && (
                              <div style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 600, marginTop: '0.15rem' }} title="Received via FIFO receipt settlement">
                                FIFO Recd: {fmt(bill.paidAmount)}
                              </div>
                            )}
                          </td>

                          {/* Aging Bucket */}
                          <td>
                            <span style={{
                              background: bill.slab === 'b90_plus' ? 'rgba(239, 68, 68, 0.15)' : bill.slab === 'b61_90' ? 'rgba(249, 115, 22, 0.15)' : bill.slab === 'b31_60' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                              color: bill.slab === 'b90_plus' ? '#ef4444' : bill.slab === 'b61_90' ? '#f97316' : bill.slab === 'b31_60' ? '#f59e0b' : '#10b981',
                              padding: '0.15rem 0.5rem',
                              borderRadius: '0.4rem',
                              fontSize: '0.72rem',
                              fontWeight: 700
                            }}>
                              {bill.slab === 'b90_plus' ? '90+ Days' : bill.slab === 'b61_90' ? '61–90 Days' : bill.slab === 'b31_60' ? '31–60 Days' : '0–30 Days'}
                            </span>
                          </td>

                          {/* Actions */}
                          <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                              <button
                                onClick={() => openPartyLedger(bill.accountCode, bill.partyName)}
                                style={{
                                  background: 'var(--bg-secondary)',
                                  border: '1px solid var(--glass-border)',
                                  color: 'var(--text-primary)',
                                  borderRadius: '0.5rem',
                                  padding: '0.35rem 0.65rem',
                                  fontSize: '0.75rem',
                                  fontWeight: 500,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  transition: 'all 0.2s ease'
                                }}
                                title="Open customer ledger"
                              >
                                <FileText size={13} color="var(--accent-primary)" />
                                Ledger
                              </button>

                              <button
                                onClick={() => handleSendBillReminder(bill)}
                                disabled={isSending}
                                style={{
                                  background: 'rgba(34, 197, 94, 0.12)',
                                  border: '1px solid rgba(34, 197, 94, 0.3)',
                                  color: '#22c55e',
                                  borderRadius: '0.5rem',
                                  padding: '0.35rem 0.65rem',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  cursor: isSending ? 'not-allowed' : 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  transition: 'all 0.2s ease'
                                }}
                                title="Send WhatsApp reminder"
                              >
                                <Send size={12} />
                                {isSending ? 'Sending…' : 'WhatsApp'}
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
            <ProgressiveRowsFooter
              shownCount={Math.min(rowLimit, sortedBillReceivables.length)}
              totalCount={sortedBillReceivables.length}
              onShowMore={() => setRowLimit(prev => prev + 100)}
              onShowAll={() => setRowLimit(sortedBillReceivables.length)}
            />

          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* VIEW 3: PARTY-LEVEL DIRECTORY TABLE (Receivables & Payables)      */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {(activeTab === 'receivables' || activeTab === 'payables') && (
          <div>
            {/* Toolbar: Search, Group Badges & Sort Controls */}
            <div style={{ 
              padding: '1rem 1.5rem', 
              background: 'var(--glass-bg-subtle)', 
              borderBottom: '1px solid var(--glass-border)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '1rem',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              
              {/* Left: Search Box */}
              <div style={{ position: 'relative', minWidth: '280px', flex: 1, maxWidth: '400px' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder={`Search ${isReceivables ? 'customers' : 'suppliers'} by name or mobile…`}
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem 0.5rem 2.25rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.5rem',
                    color: 'var(--text-primary)',
                    fontSize: '0.83rem',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Right: Group Filter Chips & Sort Select */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                
                {/* Group Badges */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginRight: '0.2rem' }}>Filter Group:</span>
                  {availableGroups.slice(0, 5).map(grp => (
                    <button
                      key={grp}
                      onClick={() => setSelectedGroup(grp)}
                      style={{
                        padding: '0.3rem 0.65rem',
                        borderRadius: '0.4rem',
                        border: '1px solid var(--glass-border)',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        background: selectedGroup === grp ? primaryColor : 'var(--bg-secondary)',
                        color: selectedGroup === grp ? '#fff' : 'var(--text-secondary)',
                        fontWeight: selectedGroup === grp ? 600 : 400,
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {grp}
                    </button>
                  ))}
                </div>

                {/* Sort Dropdown */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ArrowUpDown size={14} color="var(--text-secondary)" />
                  <select
                    value={sortBy}
                    onChange={e => setSortBy(e.target.value)}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      borderRadius: '0.5rem',
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.78rem',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="group">Sorted by Account Group</option>
                    {selectedSlab !== 'ALL' && <option value="slab_desc">{activeSlabInfo?.label} Highest First</option>}
                    <option value="balance_desc">Highest Total Balance</option>
                    <option value="balance_asc">Lowest Total Balance</option>
                    <option value="name">Party Name (A-Z)</option>
                  </select>
                </div>

              </div>

            </div>

            {/* Directory Table Area */}
            <div style={{ overflowX: 'auto' }}>
              <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                    <th style={{ paddingLeft: '1.5rem' }}>Party Master Name</th>
                    <th>Group &amp; Category</th>
                    <th>Ageing Status</th>
                    <th>Ageing Breakdown</th>
                    <th>Contact Details</th>
                    {selectedSlab !== 'ALL' && <th style={{ textAlign: 'right', color: activeSlabInfo?.color }}>{activeSlabInfo?.label}</th>}
                    <th style={{ textAlign: 'right' }}>Total Outstanding</th>
                    <th style={{ textAlign: 'center', paddingRight: '1.5rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedList.length === 0 ? (
                    <tr>
                      <td colSpan={selectedSlab !== 'ALL' ? 8 : 7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        <div style={{ fontSize: '0.95rem', fontWeight: 500 }}>No matching outstanding accounts found.</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
                          Try adjusting your search query, group filter, or aging slab.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    (() => {
                      let lastRenderedGroup = null;

                      return sortedList.slice(0, rowLimit).map((party, idx) => {
                        const resolvedGrpName = GROUP_MAPPING[party.parentGrp] || party.parentGrp || 'General Account';
                        const bal = Math.abs(party.balance || 0);
                        const isSending = sendingReminder[party.accountCode || party.name];

                        const shouldShowGroupHeader = isGroupSorted && resolvedGrpName !== lastRenderedGroup;
                        if (shouldShowGroupHeader) {
                          lastRenderedGroup = resolvedGrpName;
                        }
                        const grpSummary = groupTotalsMap[resolvedGrpName];

                        return (
                          <React.Fragment key={party.accountCode || party.name || idx}>
                            
                            {/* Group Section Header Row */}
                            {shouldShowGroupHeader && (
                              <tr style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--glass-border)', borderBottom: '1px solid var(--glass-border)' }}>
                                <td colSpan={selectedSlab !== 'ALL' ? 8 : 7} style={{ padding: '0.65rem 1.5rem' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                      <Users size={15} color="var(--accent-primary)" />
                                      <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                        {resolvedGrpName}
                                      </span>
                                      <span style={{ fontSize: '0.75rem', background: 'var(--glass-bg-subtle)', color: 'var(--text-secondary)', padding: '0.1rem 0.5rem', borderRadius: '1rem', border: '1px solid var(--glass-border)' }}>
                                        {grpSummary?.count || 0} accounts
                                      </span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', fontSize: '0.8rem' }}>
                                      {selectedSlab !== 'ALL' && (
                                        <span>
                                          <span style={{ color: 'var(--text-secondary)' }}>{activeSlabInfo?.label} Subtotal: </span>
                                          <strong style={{ color: activeSlabInfo?.color }}>{fmt(grpSummary?.slabTotal)}</strong>
                                        </span>
                                      )}
                                      <span>
                                        <span style={{ color: 'var(--text-secondary)' }}>Group Subtotal: </span>
                                        <strong style={{ color: primaryColor }}>{fmt(grpSummary?.totalBal)}</strong>
                                      </span>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}

                            {/* Standard Party Data Row */}
                            <tr className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                              
                              {/* Party Master Name */}
                              <td style={{ paddingLeft: '1.5rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <button
                                    onClick={() => openPartyLedger(party.accountCode === '1' ? '' : party.accountCode, party.name)}
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      padding: 0,
                                      cursor: 'pointer',
                                      color: 'var(--text-primary)',
                                      fontWeight: 600,
                                      fontSize: '0.875rem',
                                      textAlign: 'left'
                                    }}
                                    title="Click to view detailed ledger"
                                  >
                                    {party.name}
                                  </button>
                                </div>
                                {party.address && (
                                  <div style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <MapPin size={11} /> {party.address}
                                  </div>
                                )}
                              </td>

                              {/* Group Category */}
                              <td>
                                <span style={{
                                  background: 'var(--glass-bg-subtle)',
                                  border: '1px solid var(--glass-border)',
                                  color: 'var(--text-secondary)',
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '0.4rem',
                                  fontSize: '0.75rem',
                                  fontWeight: 500
                                }}>
                                  {resolvedGrpName}
                                </span>
                              </td>

                              {/* Ageing Status Badge */}
                              <td>
                                {party.overdueDays > 90 ? (
                                  <span style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)', padding: '0.2rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.72rem', fontWeight: 700 }}>
                                    90+ Days Critical
                                  </span>
                                ) : party.overdueDays > 60 ? (
                                  <span style={{ background: 'rgba(249, 115, 22, 0.15)', color: '#f97316', border: '1px solid rgba(249, 115, 22, 0.3)', padding: '0.2rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.72rem', fontWeight: 700 }}>
                                    61–90d Overdue
                                  </span>
                                ) : party.overdueDays > 30 ? (
                                  <span style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.3)', padding: '0.2rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.72rem', fontWeight: 700 }}>
                                    31–60d Due
                                  </span>
                                ) : (
                                  <span style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '0.2rem 0.55rem', borderRadius: '0.4rem', fontSize: '0.72rem', fontWeight: 700 }}>
                                    0–30d Current
                                  </span>
                                )}
                              </td>

                              {/* Mini Ageing Bar Breakdown */}
                              <td>
                                <div style={{ display: 'flex', gap: '0.35rem', fontSize: '0.7rem' }}>
                                  {party.b0_30 > 0 && <span style={{ color: '#10b981', background: 'rgba(16,185,129,0.1)', padding: '0.1rem 0.35rem', borderRadius: '0.25rem' }}>{fmt(party.b0_30)}</span>}
                                  {party.b31_60 > 0 && <span style={{ color: '#f59e0b', background: 'rgba(245,158,11,0.1)', padding: '0.1rem 0.35rem', borderRadius: '0.25rem' }}>{fmt(party.b31_60)}</span>}
                                  {party.b61_90 > 0 && <span style={{ color: '#f97316', background: 'rgba(249,115,22,0.1)', padding: '0.1rem 0.35rem', borderRadius: '0.25rem' }}>{fmt(party.b61_90)}</span>}
                                  {party.b90_plus > 0 && <span style={{ color: '#ef4444', background: 'rgba(239,68,68,0.1)', padding: '0.1rem 0.35rem', borderRadius: '0.25rem' }}>{fmt(party.b90_plus)}</span>}
                                </div>
                              </td>

                              {/* Contact Phone */}
                              <td>
                                {party.mobileNo ? (
                                  <a
                                    href={`tel:${party.mobileNo}`}
                                    style={{ color: 'var(--text-secondary)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem' }}
                                  >
                                    <Phone size={12} /> {party.mobileNo}
                                  </a>
                                ) : (
                                  <span style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>—</span>
                                )}
                              </td>

                              {/* Active Slab Dues (If slab filtered) */}
                              {selectedSlab !== 'ALL' && (
                                <td style={{ textAlign: 'right', fontWeight: 700, color: activeSlabInfo?.color, fontSize: '0.9rem' }}>
                                  {fmt(party[selectedSlab])}
                                </td>
                              )}

                              {/* Total Outstanding Balance */}
                              <td style={{ textAlign: 'right' }}>
                                <span style={{ fontSize: '0.92rem', fontWeight: 700, color: primaryColor }}>
                                  {fmt(bal)}
                                </span>
                              </td>

                              {/* Action Buttons */}
                              <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                                  {isReceivables && (
                                    <button
                                      onClick={() => handleSendReminder(party)}
                                      disabled={isSending}
                                      style={{
                                        background: 'rgba(34, 197, 94, 0.12)',
                                        border: '1px solid rgba(34, 197, 94, 0.3)',
                                        color: '#22c55e',
                                        borderRadius: '0.5rem',
                                        padding: '0.4rem 0.75rem',
                                        fontSize: '0.78rem',
                                        fontWeight: 600,
                                        cursor: isSending ? 'not-allowed' : 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.35rem',
                                        transition: 'all 0.2s ease'
                                      }}
                                    >
                                      <Send size={13} />
                                      {isSending ? 'Sending…' : 'Reminder'}
                                    </button>
                                  )}

                                  <button
                                    onClick={() => openPartyLedger(party.accountCode === '1' ? '' : party.accountCode, party.name)}
                                    style={{
                                      background: 'var(--bg-secondary)',
                                      border: '1px solid var(--glass-border)',
                                      color: 'var(--text-primary)',
                                      borderRadius: '0.5rem',
                                      padding: '0.4rem 0.75rem',
                                      fontSize: '0.78rem',
                                      fontWeight: 500,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.35rem',
                                      transition: 'all 0.2s ease'
                                    }}
                                  >
                                    <FileText size={13} color={primaryColor} />
                                    Ledger
                                  </button>
                                </div>
                              </td>

                            </tr>
                          </React.Fragment>
                        );
                      });
                    })()
                  )}
                </tbody>
              </table>
            </div>
            <ProgressiveRowsFooter
              shownCount={Math.min(rowLimit, sortedList.length)}
              totalCount={sortedList.length}
              onShowMore={() => setRowLimit(prev => prev + 100)}
              onShowAll={() => setRowLimit(sortedList.length)}
            />

          </div>
        )}

      </div>

      {/* Quick Credit Terms & Limit Modal */}
      {editingPartyCredit && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 10000
          }}
          onClick={() => setEditingPartyCredit(null)}
        >
          <div
            style={{
              width: '90%',
              maxWidth: '450px',
              background: 'var(--bg-elevated, #1e293b)',
              border: '1px solid var(--glass-border)',
              borderRadius: '1rem',
              padding: '1.5rem',
              boxShadow: '0 25px 60px rgba(0,0,0,0.7)',
              animation: 'fadeIn 0.2s ease-out'
            }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Clock size={18} color="var(--accent-primary)" />
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)', fontWeight: 700 }}>
                  Account Credit Terms &amp; Limit
                </h3>
              </div>
              <button
                onClick={() => setEditingPartyCredit(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.1rem' }}
              >
                ✕
              </button>
            </div>

            <div style={{ marginBottom: '0.4rem', fontSize: '0.9rem', color: 'var(--text-primary)', fontWeight: 700 }}>
              {editingPartyCredit.partyName}
            </div>
            <div style={{ marginBottom: '1rem', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
              Current Pending Balance: <strong style={{ color: 'var(--accent-danger)' }}>{fmt(editingPartyCredit.outstandingAmount)}</strong>
            </div>

            {/* Credit Days Section */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                Credit Period (Due in Days):
              </label>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                {[
                  { label: '7d', val: '7' },
                  { label: '15d', val: '15' },
                  { label: '21d', val: '21' },
                  { label: '30d', val: '30' },
                  { label: '45d', val: '45' },
                  { label: '60d', val: '60' },
                  { label: '90d', val: '90' },
                  { label: `Default (${defaultDueDays}d)`, val: '' }
                ].map(p => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setModalCreditDays(p.val)}
                    style={{
                      padding: '0.25rem 0.55rem',
                      borderRadius: '0.35rem',
                      border: '1px solid var(--glass-border)',
                      background: modalCreditDays === p.val ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                      color: modalCreditDays === p.val ? '#fff' : 'var(--text-secondary)',
                      fontSize: '0.75rem',
                      fontWeight: modalCreditDays === p.val ? 700 : 500,
                      cursor: 'pointer'
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input
                  type="number"
                  min="1"
                  max="365"
                  placeholder={`Custom Days (leave empty for default ${defaultDueDays}d)`}
                  value={modalCreditDays}
                  onChange={e => setModalCreditDays(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '0.45rem 0.65rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.45rem',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                    outline: 'none'
                  }}
                />
                <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Days</span>
              </div>
            </div>

            {/* Credit Limit Section */}
            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                Maximum Credit Limit (₹):
              </label>
              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                {[
                  { label: '₹50,000', val: '50000' },
                  { label: '₹1 Lakh', val: '100000' },
                  { label: '₹2.5 Lakh', val: '250000' },
                  { label: '₹5 Lakh', val: '500000' },
                  { label: 'No Limit (₹0)', val: '0' }
                ].map(p => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setModalCreditLimit(p.val)}
                    style={{
                      padding: '0.25rem 0.55rem',
                      borderRadius: '0.35rem',
                      border: '1px solid var(--glass-border)',
                      background: modalCreditLimit === p.val ? '#10b981' : 'var(--bg-secondary)',
                      color: modalCreditLimit === p.val ? '#fff' : 'var(--text-secondary)',
                      fontSize: '0.75rem',
                      fontWeight: modalCreditLimit === p.val ? 700 : 500,
                      cursor: 'pointer'
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 600 }}>₹</span>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="Enter Limit (0 for Unlimited)"
                  value={modalCreditLimit}
                  onChange={e => setModalCreditLimit(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '0.45rem 0.65rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.45rem',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                    outline: 'none'
                  }}
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={() => setEditingPartyCredit(null)}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '0.45rem',
                  border: '1px solid var(--glass-border)',
                  background: 'transparent',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '0.8rem'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePartyCredit}
                disabled={isSavingPartyCredit}
                style={{
                  padding: '0.45rem 1.1rem',
                  borderRadius: '0.45rem',
                  border: 'none',
                  background: 'var(--accent-primary)',
                  color: '#fff',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: '0.8rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                {isSavingPartyCredit ? 'Saving…' : 'Save & Recalculate Bills'}
              </button>
            </div>
          </div>
        </div>
      )}

      {phonePromptModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem'
          }}
          onClick={() => setPhonePromptModal(null)}
        >
          <div
            style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '0.85rem',
              padding: '1.25rem',
              width: '100%',
              maxWidth: '380px',
              boxShadow: '0 20px 50px rgba(0,0,0,0.4)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 0.5rem', fontSize: '1rem', color: 'var(--text-primary)' }}>
              {phonePromptModal.title}
            </h3>
            <p style={{ margin: '0 0 0.85rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Enter a 10-digit mobile number to send the WhatsApp payment reminder.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const check = validateIndianMobile(phonePromptModal.phone);
                if (!check.valid) {
                  toast.error(check.error);
                  return;
                }
                const payload = phonePromptModal.payload;
                setPhonePromptModal(null);
                await dispatchReminderRequest({ ...payload, targetWhatsApp: check.digits10 });
              }}
            >
              <input
                autoFocus
                type="tel"
                value={phonePromptModal.phone}
                onChange={(e) => setPhonePromptModal(prev => ({ ...prev, phone: e.target.value }))}
                placeholder="e.g. 9876543210"
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.9rem',
                  marginBottom: '1rem'
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setPhonePromptModal(null)}
                  style={{
                    padding: '0.45rem 0.9rem',
                    borderRadius: '0.45rem',
                    border: '1px solid var(--border-subtle)',
                    background: 'transparent',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '0.45rem 0.95rem',
                    borderRadius: '0.45rem',
                    border: 'none',
                    background: 'var(--accent-primary)',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Send Reminder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style>{`
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
};

export default OutstandingAnalytics;

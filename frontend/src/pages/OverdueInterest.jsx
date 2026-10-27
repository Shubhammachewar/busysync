/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Percent, 
  Search, 
  Phone, 
  MapPin, 
  Calendar, 
  Clock, 
  Send, 
  Download, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle2, 
  Sliders, 
  HelpCircle, 
  FileText, 
  Gift, 
  ArrowUpDown, 
  X, 
  Check, 
  ChevronRight, 
  DollarSign,
  TrendingUp,
  Receipt,
  Users,
  BellRing,
  Play,
  History,
  ShieldAlert,
  Zap,
  Layers
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { usePrivacy } from '../contexts/PrivacyContext';

const DEFAULT_SLABS = [
  { minDays: 0, maxDays: 30, rate: 0, label: 'Grace Period', color: '#10b981' },
  { minDays: 31, maxDays: 60, rate: 1.5, label: 'Standard Rate', color: '#f59e0b' },
  { minDays: 61, maxDays: 90, rate: 2.0, label: 'Overdue Penalty', color: '#f97316' },
  { minDays: 91, maxDays: 9999, rate: 2.5, label: 'High-Risk Penalty', color: '#ef4444' }
];

const OverdueInterest = () => {
  const { selectedCompany } = useAuth();
  const { isAllHidden, isSaleHidden } = usePrivacy();

  const [loading, setLoading] = useState(true);
  const [parties, setParties] = useState([]);
  const [summary, setSummary] = useState({
    totalParties: 0,
    totalPrincipal: 0,
    totalVyaaj: 0,
    grandTotal: 0,
    calculationMode: 'TIERED'
  });

  // Settings & Slabs State
  const [calculationMode, setCalculationMode] = useState('TIERED'); // 'TIERED' | 'FLAT'
  const [slabs, setSlabs] = useState(DEFAULT_SLABS);
  const [flatMonthlyRate, setFlatMonthlyRate] = useState(1.5);
  const [flatGraceDays, setFlatGraceDays] = useState(30);
  const [ownerPhone, setOwnerPhone] = useState('919876543210');
  const [configUpi, setConfigUpi] = useState('');
  const [configShop, setConfigShop] = useState('');
  const [autoCronEnabled, setAutoCronEnabled] = useState(true);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [slabFilter, setSlabFilter] = useState('ALL'); // ALL, GRACE, STANDARD, OVERDUE, HIGH_RISK
  const [onlyWithVyaaj, setOnlyWithVyaaj] = useState(false);
  const [sortBy, setSortBy] = useState('vyaaj_desc'); // vyaaj_desc, principal_desc, days_desc, name_asc

  // Modals state
  const [selectedParty, setSelectedParty] = useState(null);
  const [showWaiveModal, setShowWaiveModal] = useState(false);
  const [waiverType, setWaiverType] = useState('FULL');
  const [customWaiverAmt, setCustomWaiverAmt] = useState(0);
  const [waiverNote, setWaiverNote] = useState('');
  const [submittingWaiver, setSubmittingWaiver] = useState(false);

  // WhatsApp Preview Modal
  const [showWaModal, setShowWaModal] = useState(false);
  const [waParty, setWaParty] = useState(null);
  const [sendingWa, setSendingWa] = useState(false);

  // Settings Modal
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Monthly Closing Cron Modal / History
  const [showClosingModal, setShowClosingModal] = useState(false);
  const [runningClosing, setRunningClosing] = useState(false);
  const [closingResult, setClosingResult] = useState(null);
  const [closingHistory, setClosingHistory] = useState([]);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  const fmtCurrency = (val) => {
    if (isAllHidden || isSaleHidden) return '₹ ••••••';
    if (!val && val !== 0) return '₹0';
    return '₹' + Math.round(val).toLocaleString('en-IN');
  };

  // Fetch initial config
  const fetchConfig = async () => {
    try {
      const res = await fetch('/api/interest/config', { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && data.config) {
        setCalculationMode(data.config.calculationMode || 'TIERED');
        if (Array.isArray(data.config.slabs) && data.config.slabs.length > 0) {
          setSlabs(data.config.slabs);
        }
        setFlatMonthlyRate(data.config.monthlyRate || 1.5);
        setFlatGraceDays(data.config.gracePeriodDays ?? 30);
        setConfigUpi(data.config.upiVpa || '');
        setConfigShop(data.config.shopName || '');
        setOwnerPhone(data.config.ownerPhone || '');
        setAutoCronEnabled(data.config.autoCronEnabled !== false);
      }
    } catch (_) {}
  };

  // Fetch data
  const fetchData = async () => {
    setLoading(true);
    try {
      const companyKey = selectedCompany?.id || selectedCompany?.companyCode || '';
      let url = `/api/interest/parties?calculationMode=${calculationMode}`;
      if (companyKey) url += `&companyId=${encodeURIComponent(companyKey)}`;

      const res = await fetch(url, { headers: getAuthHeaders() });
      const data = await res.json();

      if (data.success && Array.isArray(data.parties)) {
        setParties(data.parties);
        setSummary(data.summary || {});
      } else {
        toast.error(data.error || 'Failed to fetch interest data');
      }
    } catch (err) {
      toast.error('Network error loading interest ledger');
    } finally {
      setLoading(false);
    }
  };

  // Fetch Closing History
  const fetchHistory = async () => {
    try {
      const res = await fetch('/api/interest/cron/history', { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success) {
        setClosingHistory(data.history || []);
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchConfig();
    fetchData();
    fetchHistory();
  }, [selectedCompany]);

  // Save Config
  const handleSaveConfig = async () => {
    try {
      const res = await fetch('/api/interest/config', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          calculationMode,
          slabs,
          monthlyRate: flatMonthlyRate,
          gracePeriodDays: flatGraceDays,
          upiVpa: configUpi,
          shopName: configShop,
          ownerPhone,
          autoCronEnabled
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Configuration saved!');
        setShowSettingsModal(false);
        fetchData();
      } else {
        toast.error(data.error || 'Failed to save settings');
      }
    } catch (_) {
      toast.error('Error saving settings');
    }
  };

  // Run Monthly Closing Now
  const handleRunClosingNow = async () => {
    setRunningClosing(true);
    const toastId = toast.loading('Executing Monthly Vyaaj Closing run...');
    try {
      const res = await fetch('/api/interest/cron/run-now', {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data.success) {
        setClosingResult(data.runResult);
        toast.success('Monthly Closing Run completed & WhatsApp summary dispatched!', { id: toastId });
        fetchHistory();
        fetchData();
      } else {
        toast.error(data.error || 'Monthly closing failed', { id: toastId });
      }
    } catch (_) {
      toast.error('Error executing monthly closing', { id: toastId });
    } finally {
      setRunningClosing(false);
    }
  };

  // Filter & Sort
  const filteredParties = useMemo(() => {
    return parties.filter(p => {
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const matchesName = p.partyName?.toLowerCase().includes(q);
        const matchesMobile = p.mobile?.includes(q);
        const matchesVillage = p.village?.toLowerCase().includes(q);
        if (!matchesName && !matchesMobile && !matchesVillage) return false;
      }

      if (onlyWithVyaaj && p.accruedVyaaj <= 0) return false;

      if (slabFilter === 'GRACE' && p.maxOverdueDays > 30) return false;
      if (slabFilter === 'STANDARD' && (p.maxOverdueDays <= 30 || p.maxOverdueDays > 60)) return false;
      if (slabFilter === 'OVERDUE' && (p.maxOverdueDays <= 60 || p.maxOverdueDays > 90)) return false;
      if (slabFilter === 'HIGH_RISK' && p.maxOverdueDays <= 90) return false;

      return true;
    }).sort((a, b) => {
      if (sortBy === 'vyaaj_desc') return b.accruedVyaaj - a.accruedVyaaj;
      if (sortBy === 'principal_desc') return b.principalBalance - a.principalBalance;
      if (sortBy === 'days_desc') return b.maxOverdueDays - a.maxOverdueDays;
      if (sortBy === 'name_asc') return a.partyName.localeCompare(b.partyName);
      return 0;
    });
  }, [parties, searchTerm, onlyWithVyaaj, slabFilter, sortBy]);

  // Handle Waiver
  const handleConfirmWaiver = async () => {
    if (!selectedParty) return;
    setSubmittingWaiver(true);

    let waiveAmt = 0;
    if (waiverType === 'FULL') waiveAmt = selectedParty.accruedVyaaj;
    else if (waiverType === 'HALF') waiveAmt = Math.round(selectedParty.accruedVyaaj / 2);
    else waiveAmt = Number(customWaiverAmt) || 0;

    try {
      const res = await fetch('/api/interest/waive', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          partyCode: selectedParty.partyCode,
          partyName: selectedParty.partyName,
          principal: selectedParty.principalBalance,
          accruedInterest: selectedParty.accruedVyaaj,
          waiverAmount: waiveAmt,
          settledAmount: selectedParty.principalBalance + (selectedParty.accruedVyaaj - waiveAmt),
          note: waiverNote
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Waiver recorded!');
        setShowWaiveModal(false);
        setParties(prev => prev.map(item => {
          if (item.partyCode === selectedParty.partyCode) {
            return {
              ...item,
              accruedVyaaj: Math.max(0, item.accruedVyaaj - waiveAmt),
              totalPayable: item.principalBalance + Math.max(0, item.accruedVyaaj - waiveAmt)
            };
          }
          return item;
        }));
      } else {
        toast.error(data.error || 'Waiver failed');
      }
    } catch (_) {
      toast.error('Network error');
    } finally {
      setSubmittingWaiver(false);
    }
  };

  // Handle WhatsApp Statement
  const handleSendWhatsApp = async (p) => {
    setSendingWa(true);
    try {
      const res = await fetch('/api/interest/whatsapp-statement', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          mobile: p.mobile,
          partyName: p.partyName,
          principal: p.principalBalance,
          accruedVyaaj: p.accruedVyaaj,
          totalPayable: p.totalPayable,
          overdueDays: p.maxOverdueDays,
          currentSlab: p.currentSlab,
          nextSlab: p.nextSlab,
          daysUntilNextSlab: p.daysUntilNextSlab,
          upiVpa: configUpi
        })
      });
      const data = await res.json();
      if (data.success) {
        if (data.waLink) {
          window.open(data.waLink, '_blank');
          toast.success('Opened WhatsApp statement!');
        } else {
          toast.success('WhatsApp statement dispatched!');
        }
        setShowWaModal(false);
      } else {
        toast.error(data.error || 'Failed to dispatch WhatsApp');
      }
    } catch (_) {
      toast.error('Error dispatching WhatsApp statement');
    } finally {
      setSendingWa(false);
    }
  };

  const getSlabBadgeColor = (days) => {
    if (days <= 30) return { bg: 'rgba(16, 185, 129, 0.15)', text: '#10b981', label: '0% Grace (0-30d)' };
    if (days <= 60) return { bg: 'rgba(245, 158, 11, 0.15)', text: '#f59e0b', label: '1.5% Standard (31-60d)' };
    if (days <= 90) return { bg: 'rgba(249, 115, 22, 0.15)', text: '#f97316', label: '2.0% Overdue (61-90d)' };
    return { bg: 'rgba(239, 68, 68, 0.15)', text: '#ef4444', label: '2.5% High-Risk (90+d)' };
  };

  return (
    <div className="dashboard-page" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', color: 'var(--text-primary)' }}>
      {/* ── HEADER TITLE & CONTROLS ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div style={{
            width: 40,
            height: 40,
            borderRadius: '0.75rem',
            background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            boxShadow: '0 4px 12px rgba(245, 158, 11, 0.35)'
          }}>
            <Percent size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.45rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>
              Overdue Interest &amp; Vyaaj Engine
            </h1>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Stepped penalty matrix, automatic 1st-of-month closing cron, and WhatsApp rate hike notices.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            onClick={() => setShowClosingModal(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '0.6rem',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
              color: '#ffffff',
              border: 'none',
              boxShadow: '0 4px 12px rgba(139, 92, 246, 0.3)'
            }}
          >
            <Calendar size={14} /> Monthly Closing &amp; Cron
          </button>

          <button
            onClick={() => setShowSettingsModal(true)}
            className="btn-secondary"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.55rem 0.9rem',
              borderRadius: '0.6rem',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Sliders size={14} /> Slabs &amp; Rules
          </button>

          <button
            onClick={() => fetchData()}
            disabled={loading}
            className="btn-primary"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.55rem 1rem',
              borderRadius: '0.6rem',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              color: '#ffffff',
              border: 'none'
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            {loading ? 'Recalculating…' : 'Recalculate'}
          </button>
        </div>
      </div>

      {/* ── STEPPED SLAB MATRIX BANNER (FEATURE 1) ── */}
      <div className="content-card" style={{
        padding: '1.15rem 1.35rem',
        borderRadius: '1rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--glass-border)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Layers size={16} style={{ color: '#f59e0b' }} />
            <span style={{ fontSize: '0.85rem', fontWeight: 800 }}>
              Active Stepped Penalty Matrix ({calculationMode === 'TIERED' ? 'Tiered Progressive Slabs' : 'Flat Rate'})
            </span>
          </div>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
            Longer delays are automatically penalized with higher rate tiers.
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
          {/* Slab 1: Grace */}
          <div style={{ padding: '0.75rem 0.9rem', borderRadius: '0.65rem', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase' }}>Slab 1: Grace</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#10b981' }}>0.0% / mo</span>
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '0.2rem' }}>0 – 30 Days</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>Free grace period</div>
          </div>

          {/* Slab 2: Standard */}
          <div style={{ padding: '0.75rem 0.9rem', borderRadius: '0.65rem', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase' }}>Slab 2: Standard</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#f59e0b' }}>1.5% / mo</span>
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '0.2rem' }}>31 – 60 Days</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>Due for collection</div>
          </div>

          {/* Slab 3: Overdue */}
          <div style={{ padding: '0.75rem 0.9rem', borderRadius: '0.65rem', background: 'rgba(249, 115, 22, 0.08)', border: '1px solid rgba(249, 115, 22, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#f97316', textTransform: 'uppercase' }}>Slab 3: Overdue</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#f97316' }}>2.0% / mo</span>
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '0.2rem' }}>61 – 90 Days</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>Warning threshold</div>
          </div>

          {/* Slab 4: High-Risk */}
          <div style={{ padding: '0.75rem 0.9rem', borderRadius: '0.65rem', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#ef4444', textTransform: 'uppercase' }}>Slab 4: High-Risk</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#ef4444' }}>2.5% / mo</span>
            </div>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '0.2rem' }}>90+ Days</div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>Severe recovery tier</div>
          </div>
        </div>
      </div>

      {/* ── TOP KPI SUMMARY CARDS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <div className="content-card" style={{ padding: '1.2rem', borderRadius: '1rem', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Total Overdue Principal
            </span>
            <DollarSign size={16} style={{ color: '#3b82f6' }} />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#3b82f6' }}>
            {fmtCurrency(summary.totalPrincipal)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Across {summary.totalParties || 0} debit accounts
          </div>
        </div>

        <div className="content-card" style={{ padding: '1.2rem', borderRadius: '1rem', background: 'var(--bg-elevated)', border: '1px solid rgba(245, 158, 11, 0.3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#f59e0b', textTransform: 'uppercase' }}>
              Total Accrued Vyaaj
            </span>
            <TrendingUp size={16} style={{ color: '#f59e0b' }} />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#f59e0b' }}>
            {fmtCurrency(summary.totalVyaaj)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Tiered penalty interest
          </div>
        </div>

        <div className="content-card" style={{ padding: '1.2rem', borderRadius: '1rem', background: 'var(--bg-elevated)', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#10b981', textTransform: 'uppercase' }}>
              Grand Total Receivable
            </span>
            <Receipt size={16} style={{ color: '#10b981' }} />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#10b981' }}>
            {fmtCurrency(summary.grandTotal)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Principal + Accrued Vyaaj
          </div>
        </div>

        <div className="content-card" style={{ padding: '1.2rem', borderRadius: '1rem', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Monthly Auto-Cron
            </span>
            <Clock size={16} style={{ color: '#8b5cf6' }} />
          </div>
          <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#8b5cf6' }}>
            {autoCronEnabled ? 'Active (1st 08:00 AM)' : 'Disabled'}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Owner: {ownerPhone || 'Not set'}
          </div>
        </div>
      </div>

      {/* ── SEARCH & TABLE FILTER BAR ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ position: 'relative', flex: '1 1 300px', maxWidth: '400px' }}>
          <Search size={15} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
          <input
            type="text"
            placeholder="Search party name, village, or mobile…"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '0.55rem 0.85rem 0.55rem 2.25rem',
              borderRadius: '0.65rem',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Slab Filter */}
          <select
            value={slabFilter}
            onChange={e => setSlabFilter(e.target.value)}
            style={{
              padding: '0.55rem 0.85rem',
              borderRadius: '0.65rem',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              cursor: 'pointer'
            }}
          >
            <option value="ALL">All Slabs</option>
            <option value="GRACE">Slab 1: Grace (0-30d)</option>
            <option value="STANDARD">Slab 2: Standard 1.5% (31-60d)</option>
            <option value="OVERDUE">Slab 3: Overdue 2.0% (61-90d)</option>
            <option value="HIGH_RISK">Slab 4: High-Risk 2.5% (90+d)</option>
          </select>

          {/* Sort By */}
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value)}
            style={{
              padding: '0.55rem 0.85rem',
              borderRadius: '0.65rem',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              cursor: 'pointer'
            }}
          >
            <option value="vyaaj_desc">Sort: Highest Vyaaj</option>
            <option value="principal_desc">Sort: Highest Principal</option>
            <option value="days_desc">Sort: Longest Overdue</option>
            <option value="name_asc">Sort: Name (A-Z)</option>
          </select>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', cursor: 'pointer', marginLeft: '0.5rem' }}>
            <input
              type="checkbox"
              checked={onlyWithVyaaj}
              onChange={e => setOnlyWithVyaaj(e.target.checked)}
              style={{ cursor: 'pointer' }}
            />
            Vyaaj &gt; ₹0 Only
          </label>
        </div>
      </div>

      {/* ── MAIN DATA TABLE ── */}
      <div className="content-card" style={{ borderRadius: '1rem', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: 'rgba(255, 255, 255, 0.03)', borderBottom: '1px solid var(--glass-border)' }}>
                <th style={{ padding: '0.85rem 1rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Party Details</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Contact / Station</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: 700, color: 'var(--text-secondary)', textAlign: 'right' }}>Principal Due</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: 700, color: 'var(--text-secondary)', textAlign: 'center' }}>Overdue Tier &amp; Rate</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#f59e0b', textAlign: 'right' }}>Accrued Vyaaj</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#10b981', textAlign: 'right' }}>Total Collectible</th>
                <th style={{ padding: '0.85rem 1rem', fontWeight: 700, color: 'var(--text-secondary)', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    <RefreshCw size={24} className="spin" style={{ margin: '0 auto 0.5rem', display: 'block', color: '#f59e0b' }} />
                    Calculating interest for all accounts…
                  </td>
                </tr>
              ) : filteredParties.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    No overdue accounts match your filter.
                  </td>
                </tr>
              ) : (
                filteredParties.map((p, idx) => {
                  const hasVyaaj = p.accruedVyaaj > 0;
                  const slabInfo = getSlabBadgeColor(p.maxOverdueDays);

                  return (
                    <tr
                      key={p.partyCode || idx}
                      style={{
                        borderBottom: '1px solid var(--glass-border)',
                        background: idx % 2 === 0 ? 'transparent' : 'rgba(255, 255, 255, 0.015)'
                      }}
                    >
                      {/* Name & Code */}
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{p.partyName}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Code: {p.partyCode}</div>
                      </td>

                      {/* Contact / Station */}
                      <td style={{ padding: '0.85rem 1rem' }}>
                        {p.mobile ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)' }}>
                            <Phone size={12} /> {p.mobile}
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>No mobile</span>
                        )}
                        {p.village && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            <MapPin size={11} /> {p.village}
                          </div>
                        )}
                      </td>

                      {/* Principal Due */}
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: 700 }}>
                        {fmtCurrency(p.principalBalance)}
                      </td>

                      {/* Overdue Tier & Rate */}
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                          <span style={{
                            padding: '0.2rem 0.6rem',
                            borderRadius: '0.45rem',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            background: slabInfo.bg,
                            color: slabInfo.text
                          }}>
                            {slabInfo.label}
                          </span>
                          <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                            {p.maxOverdueDays} days elapsed
                          </span>
                          {/* Urgency Alert Chip */}
                          {p.urgencyText && (
                            <span style={{
                              fontSize: '0.65rem',
                              fontWeight: 700,
                              color: '#ef4444',
                              background: 'rgba(239, 68, 68, 0.1)',
                              padding: '0.15rem 0.4rem',
                              borderRadius: '0.35rem'
                            }}>
                              ⚡ {p.urgencyText}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Accrued Vyaaj */}
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                        <div style={{ fontWeight: 800, color: hasVyaaj ? '#f59e0b' : 'var(--text-muted)' }}>
                          {hasVyaaj ? fmtCurrency(p.accruedVyaaj) : '₹0'}
                        </div>
                      </td>

                      {/* Total Collectible */}
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: 800, color: '#10b981' }}>
                        {fmtCurrency(p.totalPayable)}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                          <button
                            onClick={() => {
                              setWaParty(p);
                              setShowWaModal(true);
                            }}
                            title="Send Vyaaj Statement on WhatsApp with Rate Hike Alert"
                            style={{
                              padding: '0.4rem 0.65rem',
                              borderRadius: '0.5rem',
                              border: 'none',
                              background: '#25D366',
                              color: '#ffffff',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              boxShadow: '0 2px 8px rgba(37, 211, 102, 0.25)'
                            }}
                          >
                            <Send size={12} /> WhatsApp
                          </button>

                          {hasVyaaj && (
                            <button
                              onClick={() => {
                                setSelectedParty(p);
                                setWaiverType('FULL');
                                setCustomWaiverAmt(p.accruedVyaaj);
                                setShowWaiveModal(true);
                              }}
                              title="1-Click Settlement with Interest Waiver"
                              style={{
                                padding: '0.4rem 0.65rem',
                                borderRadius: '0.5rem',
                                border: '1px solid rgba(245, 158, 11, 0.4)',
                                background: 'rgba(245, 158, 11, 0.1)',
                                color: '#f59e0b',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.3rem'
                              }}
                            >
                              <Gift size={12} /> Settle / Waive
                            </button>
                          )}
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

      {/* ── MODAL: MONTHLY CLOSING & AUTO-CRON (FEATURE 2) ── */}
      {showClosingModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(5px)',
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
            maxWidth: '560px',
            padding: '1.75rem',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)',
            maxHeight: '90vh',
            overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Calendar size={20} style={{ color: '#8b5cf6' }} />
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
                  Automated Monthly Vyaaj Closing Run
                </h3>
              </div>
              <button onClick={() => setShowClosingModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1rem', borderRadius: '0.85rem', background: 'rgba(139, 92, 246, 0.08)', border: '1px solid rgba(139, 92, 246, 0.25)', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                <Clock size={16} style={{ color: '#8b5cf6' }} />
                <span style={{ fontWeight: 800, fontSize: '0.88rem' }}>Automated Cron Schedule: 1st of Every Month @ 08:00 AM</span>
              </div>
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                On the 1st of every month, BusySync automatically recalculates accrued interest across all customer accounts and delivers an executive summary directly to the owner's WhatsApp number.
              </p>
            </div>

            {/* Run Button */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', padding: '0.75rem 1rem', borderRadius: '0.75rem', background: 'var(--bg-main)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>Execute Monthly Closing Now (Test / Manual)</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Recalculates ledger &amp; triggers WhatsApp owner report immediately.</div>
              </div>
              <button
                onClick={handleRunClosingNow}
                disabled={runningClosing}
                style={{
                  padding: '0.55rem 1.15rem',
                  borderRadius: '0.6rem',
                  border: 'none',
                  background: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: '0 4px 12px rgba(139, 92, 246, 0.3)'
                }}
              >
                <Play size={14} className={runningClosing ? 'spin' : ''} />
                {runningClosing ? 'Executing…' : 'Run Now'}
              </button>
            </div>

            {/* Closing Result Preview */}
            {closingResult && (
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#10b981', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <CheckCircle2 size={14} /> Report Dispatched Successfully:
                </div>
                <div style={{
                  background: '#075E54',
                  color: '#ffffff',
                  padding: '0.85rem',
                  borderRadius: '0.75rem',
                  fontFamily: 'monospace',
                  fontSize: '0.78rem',
                  lineHeight: 1.45,
                  whiteSpace: 'pre-wrap'
                }}>
                  {closingResult.summaryMessage}
                </div>
              </div>
            )}

            {/* Past Runs History */}
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <History size={14} /> Past Monthly Closing Runs
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '200px', overflowY: 'auto' }}>
                {closingHistory.length === 0 ? (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>
                    No closing runs recorded yet. Click "Run Now" to test.
                  </div>
                ) : (
                  closingHistory.map(h => (
                    <div key={h.id} style={{ padding: '0.65rem 0.85rem', borderRadius: '0.55rem', background: 'var(--bg-main)', border: '1px solid var(--glass-border)', fontSize: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                        <span>📅 {new Date(h.runDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                        <span style={{ color: '#f59e0b' }}>Total Vyaaj: {fmtCurrency(h.totalVyaaj)}</span>
                      </div>
                      <div style={{ color: 'var(--text-secondary)', marginTop: '0.2rem', display: 'flex', justifyContent: 'space-between' }}>
                        <span>Parties: {h.totalParties} ({h.partiesWithVyaaj} with Vyaaj)</span>
                        <span>Recovered (30d): {fmtCurrency(h.recoveredLastMonth)}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: WHATSAPP STATEMENT PREVIEW (WITH URGENCY SLAB) ── */}
      {showWaModal && waParty && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(5px)',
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
            maxWidth: '500px',
            padding: '1.75rem',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Send size={18} style={{ color: '#25D366' }} />
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  Send WhatsApp Vyaaj Statement
                </h3>
              </div>
              <button onClick={() => setShowWaModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{
              background: '#075E54',
              color: '#ffffff',
              padding: '1rem',
              borderRadius: '0.85rem',
              fontFamily: 'monospace',
              fontSize: '0.78rem',
              lineHeight: 1.5,
              whiteSpace: 'pre-wrap',
              maxHeight: '320px',
              overflowY: 'auto',
              marginBottom: '1.25rem'
            }}>
              📋 *{(configShop || 'KISAN AGRO CENTER').toUpperCase()} - OVERDUE INTEREST (ब्याज) STATEMENT*{"\n"}
              ━━━━━━━━━━━━━━━━━━━━{"\n"}
              👤 *Customer:* {waParty.partyName}{"\n"}
              📅 *Date:* {new Date().toLocaleDateString('en-IN')}{"\n"}
              ⏳ *Overdue Period:* {waParty.maxOverdueDays} Days{"\n"}
              📈 *Current Slab:* {waParty.currentSlab?.label || 'Overdue'} ({waParty.currentSlab?.rate || 1.5}% / mo){"\n\n"}
              💵 *Principal Balance:* ₹{Math.round(waParty.principalBalance).toLocaleString('en-IN')}{"\n"}
              ⚠️ *Accrued Vyaaj (Interest):* ₹{Math.round(waParty.accruedVyaaj).toLocaleString('en-IN')}{"\n"}
              ━━━━━━━━━━━━━━━━━━━━{"\n"}
              💰 *Total Amount Payable:* ₹{Math.round(waParty.totalPayable).toLocaleString('en-IN')}{"\n"}
              ━━━━━━━━━━━━━━━━━━━━{"\n"}
              {waParty.nextSlab && waParty.daysUntilNextSlab > 0 && waParty.daysUntilNextSlab <= 30 && (
                <>
                  {"\n"}⏳ *RATE INCREASE NOTICE:*{"\n"}
                  ⚠️ Your interest rate is scheduled to increase from *{waParty.currentSlab?.rate}%* to *{waParty.nextSlab.rate}%* in *{waParty.daysUntilNextSlab} days*. Clear today to freeze penalty.{"\n"}
                </>
              )}
              {"\n"}🎁 *Special Settlement Offer:*{"\n"}
              Pay your principal balance promptly to discuss a *100% Interest Waiver*.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button onClick={() => setShowWaModal(false)} className="btn-secondary" style={{ padding: '0.55rem 1rem', borderRadius: '0.6rem', cursor: 'pointer' }}>
                Cancel
              </button>
              <button
                onClick={() => handleSendWhatsApp(waParty)}
                disabled={sendingWa}
                style={{
                  padding: '0.55rem 1.25rem',
                  borderRadius: '0.6rem',
                  border: 'none',
                  background: '#25D366',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: '0 4px 12px rgba(37, 211, 102, 0.3)'
                }}
              >
                <Send size={15} />
                {sendingWa ? 'Dispatching…' : 'Dispatch via WhatsApp'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: 1-CLICK WAIVER & SETTLE ── */}
      {showWaiveModal && selectedParty && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(5px)',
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
            maxWidth: '480px',
            padding: '1.75rem',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Gift size={20} style={{ color: '#f59e0b' }} />
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  1-Click Interest Waiver &amp; Settlement
                </h3>
              </div>
              <button onClick={() => setShowWaiveModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '0.9rem', borderRadius: '0.75rem', background: 'rgba(255, 255, 255, 0.03)', border: '1px solid var(--glass-border)', marginBottom: '1.25rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{selectedParty.partyName}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Principal Due:</span>
                <span style={{ fontWeight: 700 }}>{fmtCurrency(selectedParty.principalBalance)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.25rem', fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Accrued Interest (Vyaaj):</span>
                <span style={{ fontWeight: 700, color: '#f59e0b' }}>{fmtCurrency(selectedParty.accruedVyaaj)}</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.25rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Select Settlement Incentive:</label>

              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                padding: '0.65rem 0.85rem',
                borderRadius: '0.6rem',
                border: waiverType === 'FULL' ? '1px solid #10b981' : '1px solid var(--glass-border)',
                background: waiverType === 'FULL' ? 'rgba(16, 185, 129, 0.1)' : 'transparent',
                cursor: 'pointer'
              }}>
                <input type="radio" name="waiverType" checked={waiverType === 'FULL'} onChange={() => setWaiverType('FULL')} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#10b981' }}>
                    100% Full Waiver (Waive {fmtCurrency(selectedParty.accruedVyaaj)})
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    Customer pays full principal ({fmtCurrency(selectedParty.principalBalance)}) on the spot.
                  </div>
                </div>
              </label>

              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                padding: '0.65rem 0.85rem',
                borderRadius: '0.6rem',
                border: waiverType === 'HALF' ? '1px solid #f59e0b' : '1px solid var(--glass-border)',
                background: waiverType === 'HALF' ? 'rgba(245, 158, 11, 0.1)' : 'transparent',
                cursor: 'pointer'
              }}>
                <input type="radio" name="waiverType" checked={waiverType === 'HALF'} onChange={() => setWaiverType('HALF')} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#f59e0b' }}>
                    50% Partial Waiver (Waive {fmtCurrency(selectedParty.accruedVyaaj / 2)})
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    Customer pays principal + 50% interest.
                  </div>
                </div>
              </label>

              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                padding: '0.65rem 0.85rem',
                borderRadius: '0.6rem',
                border: waiverType === 'CUSTOM' ? '1px solid #3b82f6' : '1px solid var(--glass-border)',
                background: waiverType === 'CUSTOM' ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                cursor: 'pointer'
              }}>
                <input type="radio" name="waiverType" checked={waiverType === 'CUSTOM'} onChange={() => setWaiverType('CUSTOM')} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>Custom Waiver Amount</div>
                  {waiverType === 'CUSTOM' && (
                    <input
                      type="number"
                      value={customWaiverAmt}
                      onChange={e => setCustomWaiverAmt(Number(e.target.value))}
                      style={{
                        width: '100%',
                        marginTop: '0.35rem',
                        padding: '0.4rem 0.6rem',
                        borderRadius: '0.4rem',
                        border: '1px solid var(--glass-border)',
                        background: 'var(--bg-main)',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem'
                      }}
                    />
                  )}
                </div>
              </label>
            </div>

            <input
              type="text"
              placeholder="Settlement note / reason (optional)…"
              value={waiverNote}
              onChange={e => setWaiverNote(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.85rem',
                borderRadius: '0.6rem',
                border: '1px solid var(--glass-border)',
                background: 'var(--bg-main)',
                color: 'var(--text-primary)',
                fontSize: '0.82rem',
                marginBottom: '1.25rem',
                boxSizing: 'border-box'
              }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button onClick={() => setShowWaiveModal(false)} className="btn-secondary" style={{ padding: '0.55rem 1rem', borderRadius: '0.6rem', cursor: 'pointer' }}>
                Cancel
              </button>
              <button
                onClick={handleConfirmWaiver}
                disabled={submittingWaiver}
                style={{
                  padding: '0.55rem 1.25rem',
                  borderRadius: '0.6rem',
                  border: 'none',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {submittingWaiver ? 'Applying Waiver…' : 'Confirm Settlement'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: SETTINGS (SLABS & RULES) ── */}
      {showSettingsModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(5px)',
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
            maxWidth: '520px',
            padding: '1.75rem',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)',
            maxHeight: '90vh',
            overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Sliders size={18} style={{ color: '#f59e0b' }} />
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                  Vyaaj Engine &amp; Slabs Configuration
                </h3>
              </div>
              <button onClick={() => setShowSettingsModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
              {/* Calculation Mode Toggle */}
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.4rem' }}>
                  Calculation Model
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setCalculationMode('TIERED')}
                    style={{
                      flex: 1,
                      padding: '0.6rem',
                      borderRadius: '0.6rem',
                      border: calculationMode === 'TIERED' ? '1px solid #f59e0b' : '1px solid var(--glass-border)',
                      background: calculationMode === 'TIERED' ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
                      color: calculationMode === 'TIERED' ? '#f59e0b' : 'var(--text-secondary)',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer'
                    }}
                  >
                    Stepped Slabs (Graduated)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalculationMode('FLAT')}
                    style={{
                      flex: 1,
                      padding: '0.6rem',
                      borderRadius: '0.6rem',
                      border: calculationMode === 'FLAT' ? '1px solid #3b82f6' : '1px solid var(--glass-border)',
                      background: calculationMode === 'FLAT' ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                      color: calculationMode === 'FLAT' ? '#3b82f6' : 'var(--text-secondary)',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer'
                    }}
                  >
                    Flat Rate
                  </button>
                </div>
              </div>

              {/* Slabs Customization */}
              {calculationMode === 'TIERED' && (
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.4rem' }}>
                    Slabs Rate Structure (% per month)
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {slabs.map((s, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.45rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-main)', border: '1px solid var(--glass-border)', fontSize: '0.8rem' }}>
                        <span>{s.label} ({s.minDays} – {s.maxDays > 9000 ? '90+' : s.maxDays}d)</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <input
                            type="number"
                            step="0.1"
                            value={s.rate}
                            onChange={e => {
                              const val = Number(e.target.value);
                              setSlabs(prev => prev.map((item, i) => i === idx ? { ...item, rate: val } : item));
                            }}
                            style={{ width: '60px', padding: '0.25rem 0.4rem', borderRadius: '0.35rem', border: '1px solid var(--glass-border)', background: 'var(--bg-elevated)', color: 'var(--text-primary)', textAlign: 'right', fontSize: '0.8rem' }}
                          />
                          <span>%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Owner Phone for Cron */}
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Owner WhatsApp Number for 1st-of-Month Closing Report
                </label>
                <input
                  type="text"
                  placeholder="e.g. 919876543210"
                  value={ownerPhone}
                  onChange={e => setOwnerPhone(e.target.value)}
                  style={{
                    width: '100%',
                    marginTop: '0.35rem',
                    padding: '0.55rem 0.85rem',
                    borderRadius: '0.6rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-main)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Shop Name */}
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Shop Name for WhatsApp Statements
                </label>
                <input
                  type="text"
                  value={configShop}
                  onChange={e => setConfigShop(e.target.value)}
                  style={{
                    width: '100%',
                    marginTop: '0.35rem',
                    padding: '0.55rem 0.85rem',
                    borderRadius: '0.6rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-main)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* UPI ID */}
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Store UPI ID for Instant Payment QR (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. store@icici"
                  value={configUpi}
                  onChange={e => setConfigUpi(e.target.value)}
                  style={{
                    width: '100%',
                    marginTop: '0.35rem',
                    padding: '0.55rem 0.85rem',
                    borderRadius: '0.6rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-main)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button onClick={() => setShowSettingsModal(false)} className="btn-secondary" style={{ padding: '0.55rem 1rem', borderRadius: '0.6rem', cursor: 'pointer' }}>
                Cancel
              </button>
              <button
                onClick={handleSaveConfig}
                className="btn-primary"
                style={{
                  padding: '0.55rem 1.25rem',
                  borderRadius: '0.6rem',
                  border: 'none',
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                  color: '#ffffff',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OverdueInterest;

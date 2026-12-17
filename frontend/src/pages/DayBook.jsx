/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import { useLedger } from '../contexts/LedgerContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { roundCurrency } from '../utils/precisionMath';
import {
  BookOpen, Calendar, Filter, Search, Download, RefreshCw,
  TrendingUp, TrendingDown, ArrowLeftRight, Banknote, CreditCard, Receipt, FileText,
  ArrowUpRight, ArrowDownLeft, Eye, ChevronLeft, ChevronRight, X, ArrowUpDown,
  Printer, Scale, Layers, Tag, ChevronDown, ChevronUp, Sparkles, BarChart2, ArrowRight
} from 'lucide-react';

const TYPE_ORDER = [
  'SALES', 'SALES_RETURN', 'PURCHASE', 'PURCHASE_RETURN',
  'RECEIPT', 'PAYMENT', 'CONTRA', 'JOURNAL', 'CREDIT_NOTE', 'DEBIT_NOTE'
];

const TYPE_LABELS = {
  SALES: 'Sales',
  SALES_RETURN: 'Sale Return',
  PURCHASE: 'Purchase',
  PURCHASE_RETURN: 'Purchase Return',
  RECEIPT: 'Receipt',
  PAYMENT: 'Payment',
  CONTRA: 'Contra',
  JOURNAL: 'Journal',
  CREDIT_NOTE: 'Credit Note',
  DEBIT_NOTE: 'Debit Note',
  ALL: 'All Types'
};

const TYPE_COLORS = {
  SALES: '#10b981',
  SALES_RETURN: '#ef4444',
  PURCHASE: '#3b82f6',
  PURCHASE_RETURN: '#f59e0b',
  RECEIPT: '#06b6d4',
  PAYMENT: '#8b5cf6',
  CONTRA: '#64748b',
  JOURNAL: '#94a3b8',
  CREDIT_NOTE: '#ec4899',
  DEBIT_NOTE: '#f97316'
};

const TYPE_ICONS = {
  SALES: TrendingUp,
  SALES_RETURN: TrendingDown,
  PURCHASE: CreditCard,
  PURCHASE_RETURN: TrendingDown,
  RECEIPT: Banknote,
  PAYMENT: ArrowLeftRight,
  CONTRA: ArrowLeftRight,
  JOURNAL: FileText,
  CREDIT_NOTE: Receipt,
  DEBIT_NOTE: Receipt
};

// Flow classification helper
const getFlowCategory = (type) => {
  if (['RECEIPT', 'SALES', 'PURCHASE_RETURN', 'DEBIT_NOTE'].includes(type)) return 'INFLOW';
  if (['PAYMENT', 'PURCHASE', 'SALES_RETURN', 'CREDIT_NOTE'].includes(type)) return 'OUTFLOW';
  return 'TRANSFER'; // CONTRA, JOURNAL
};

const DayBook = () => {
  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);

  // ── Mode Switcher ─────────────────────────────────────────────────────
  // 'DAYWISE_SALES': Aggregated Full Day Sales view with period selector
  // 'DETAILED': Existing individual voucher journal view
  const [viewMode, setViewMode] = useState('DAYWISE_SALES');
  const [drilledFromDaywise, setDrilledFromDaywise] = useState(false);

  // ── Detailed Journal States ───────────────────────────────────────────
  const [date, setDate] = useState(todayStr);
  const [rangeMode, setRangeMode] = useState(false);
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [activePreset, setActivePreset] = useState('TODAY');

  const [typeFilter, setTypeFilter] = useState('ALL');
  const [flowFilter, setFlowFilter] = useState('ALL'); // ALL, INFLOW, OUTFLOW, TRANSFER
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('DATE_DESC'); // DATE_DESC, DATE_ASC, VCH_ASC, VCH_DESC, AMT_DESC, AMT_ASC
  const [showSundrySummary, setShowSundrySummary] = useState(true);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  // ── Day-Wise Full Day Sales States ───────────────────────────────────
  const [daywiseActivePreset, setDaywiseActivePreset] = useState('THIS_MONTH');
  const [daywiseStartDate, setDaywiseStartDate] = useState(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
  });
  const [daywiseEndDate, setDaywiseEndDate] = useState(todayStr);
  const [daywiseData, setDaywiseData] = useState(null);
  const [daywiseLoading, setDaywiseLoading] = useState(false);
  const [daywiseSearch, setDaywiseSearch] = useState('');
  const [daywiseSortBy, setDaywiseSortBy] = useState('DATE_DESC'); // DATE_DESC, DATE_ASC, AMT_DESC, AMT_ASC, BILLS_DESC, BILLS_ASC

  const { openVoucher, openPartyLedger } = useLedger();

  // Helper date shifts with local date safety (avoids UTC offset day leaps)
  const shiftDate = (currentDateStr, days) => {
    if (!currentDateStr) return '';
    const parts = currentDateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return currentDateStr;
    const [y, m, d] = parts;
    const dateObj = new Date(y, m - 1, d + days);
    const ry = dateObj.getFullYear();
    const rm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const rd = String(dateObj.getDate()).padStart(2, '0');
    return `${ry}-${rm}-${rd}`;
  };

  const goToPrevDay = () => {
    if (rangeMode) {
      setRangeMode(false);
      setActivePreset('CUSTOM_DAY');
    }
    setDate(prev => shiftDate(prev, -1));
  };

  const goToNextDay = () => {
    if (rangeMode) {
      setRangeMode(false);
      setActivePreset('CUSTOM_DAY');
    }
    setDate(prev => shiftDate(prev, 1));
  };

  const handlePresetChange = (preset) => {
    setActivePreset(preset);
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    if (preset === 'TODAY') {
      setRangeMode(false);
      setDate(today);
    } else if (preset === 'YESTERDAY') {
      setRangeMode(false);
      setDate(shiftDate(today, -1));
    } else if (preset === 'LAST_7_DAYS') {
      setRangeMode(true);
      setStartDate(shiftDate(today, -6));
      setEndDate(today);
    } else if (preset === 'THIS_MONTH') {
      setRangeMode(true);
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      setStartDate(`${y}-${m}-01`);
      setEndDate(today);
    } else if (preset === 'CUSTOM_RANGE') {
      setRangeMode(true);
    }
  };

  // Preset handler for Day-Wise Full Day Sales
  const handleDaywisePresetChange = (preset) => {
    setDaywiseActivePreset(preset);
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    if (preset === 'TODAY') {
      setDaywiseStartDate(today);
      setDaywiseEndDate(today);
    } else if (preset === 'YESTERDAY') {
      const yest = shiftDate(today, -1);
      setDaywiseStartDate(yest);
      setDaywiseEndDate(yest);
    } else if (preset === 'LAST_7_DAYS') {
      setDaywiseStartDate(shiftDate(today, -6));
      setDaywiseEndDate(today);
    } else if (preset === 'THIS_MONTH') {
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      setDaywiseStartDate(`${y}-${m}-01`);
      setDaywiseEndDate(today);
    } else if (preset === 'LAST_30_DAYS') {
      setDaywiseStartDate(shiftDate(today, -29));
      setDaywiseEndDate(today);
    } else if (preset === 'THIS_FY') {
      const currentYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
      setDaywiseStartDate(`${currentYear}-04-01`);
      setDaywiseEndDate(today);
    } else if (preset === 'CUSTOM_RANGE') {
      // Keep dates as user selected
    }
  };

  useEffect(() => {
    fetchDayBook();
  }, [date, rangeMode, startDate, endDate, typeFilter]);

  useEffect(() => {
    if (viewMode === 'DAYWISE_SALES') {
      fetchDaywiseSales();
    }
  }, [viewMode, daywiseStartDate, daywiseEndDate]);

  async function fetchDayBook() {
    setLoading(true);
    try {
      const host = window.location.hostname;
      const params = new URLSearchParams();

      const selectedFyId = sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId');
      if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
        params.set('financialYearId', selectedFyId);
      }
      if (rangeMode) {
        params.set('startDate', startDate);
        params.set('endDate', endDate);
      } else {
        params.set('date', date);
      }
      if (typeFilter !== 'ALL') params.set('type', typeFilter);

      const res = await fetch(`/api/dashboards/day-book?${params.toString()}`);
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error('[DayBook] fetch error:', err);
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  async function fetchDaywiseSales() {
    setDaywiseLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('startDate', daywiseStartDate);
      params.set('endDate', daywiseEndDate);
      const selectedFyId = sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId');
      if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
        params.set('financialYearId', selectedFyId);
      }
      const res = await fetch(`/api/dashboards/daywise-sales?${params.toString()}`);
      const json = await res.json();
      if (json && json.success) {
        setDaywiseData(json);
      } else {
        setDaywiseData(null);
      }
    } catch (err) {
      console.error('[DayWiseSales] fetch error:', err);
      setDaywiseData(null);
    } finally {
      setDaywiseLoading(false);
    }
  }

  const { hideSaleNumbers, hideAllNumbers } = usePrivacy();

  const fmt = (v, isSale = false) => {
    if (hideAllNumbers || (hideSaleNumbers && isSale)) return '₹ ••••••';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(v || 0);
  };

  const fmtD = (d) => {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  // Filter & Sort for Day-Wise Full Day Sales
  const filteredDaywiseRows = useMemo(() => {
    const list = daywiseData?.daywiseSales || [];
    let result = list;

    if (daywiseSearch.trim()) {
      const q = daywiseSearch.toLowerCase().trim();
      result = result.filter(d =>
        d.date.toLowerCase().includes(q) ||
        (d.formattedDate || '').toLowerCase().includes(q) ||
        (d.dayOfWeek || '').toLowerCase().includes(q) ||
        String(d.saleAmount).includes(q) ||
        String(d.billCount).includes(q)
      );
    }

    return [...result].sort((a, b) => {
      if (daywiseSortBy === 'DATE_DESC') return b.date.localeCompare(a.date);
      if (daywiseSortBy === 'DATE_ASC') return a.date.localeCompare(b.date);
      if (daywiseSortBy === 'AMT_DESC') return (b.saleAmount || 0) - (a.saleAmount || 0);
      if (daywiseSortBy === 'AMT_ASC') return (a.saleAmount || 0) - (b.saleAmount || 0);
      if (daywiseSortBy === 'BILLS_DESC') return (b.billCount || 0) - (a.billCount || 0);
      if (daywiseSortBy === 'BILLS_ASC') return (a.billCount || 0) - (b.billCount || 0);
      return 0;
    });
  }, [daywiseData, daywiseSearch, daywiseSortBy]);

  const daywiseSummary = daywiseData?.summary || {
    totalPeriodSales: 0,
    totalInvoices: 0,
    activeDaysCount: 0,
    avgDailySale: 0,
    avgBillValue: 0,
    totalCashSales: 0,
    totalCreditSales: 0,
    peakDay: null
  };

  const handleDaywiseExport = () => {
    if (!filteredDaywiseRows.length) return;
    const headers = ['Date', 'Day', 'Full Day Sale Amount', 'Invoices Count', 'Average Bill Value'];
    const rows = filteredDaywiseRows.map(d => [
      `"${d.formattedDate || d.date}"`,
      `"${d.dayOfWeek || ''}"`,
      d.saleAmount,
      d.billCount,
      d.avgBillAmount
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DayWise_Sales_${daywiseStartDate}_to_${daywiseEndDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDaywisePdf = () => {
    const token = localStorage.getItem('busysync_token') || sessionStorage.getItem('token') || '';
    const companyId = sessionStorage.getItem('selectedCompanyId') || localStorage.getItem('selectedCompanyId') || '';
    const fyId = sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId') || '';
    const params = new URLSearchParams();
    if (daywiseStartDate) params.set('startDate', daywiseStartDate);
    if (daywiseEndDate) params.set('endDate', daywiseEndDate);
    if (companyId) params.set('companyId', companyId);
    if (fyId && fyId !== 'all' && fyId !== 'ALL') params.set('financialYearId', fyId);
    if (token) params.set('token', token);
    window.open(`/api/dashboards/daywise-sales/pdf?${params.toString()}`, '_blank');
  };

  const handleDrilldownToDay = (targetDate) => {
    setDate(targetDate);
    setRangeMode(false);
    setActivePreset('CUSTOM_DAY');
    setTypeFilter('SALES');
    setDrilledFromDaywise(true);
    setViewMode('DETAILED');
  };

  // Filter & Sort Rows
  const filteredRows = useMemo(() => {
    const rawRows = data?.rows || [];
    let result = rawRows;

    // Flow category filter
    if (flowFilter !== 'ALL') {
      result = result.filter(r => getFlowCategory(r.type) === flowFilter);
    }

    // Search filter
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      result = result.filter(r =>
        (r.party || '').toLowerCase().includes(q) ||
        (r.vchNo || '').toString().toLowerCase().includes(q) ||
        (r.narration || '').toLowerCase().includes(q) ||
        (r.typeLabel || '').toLowerCase().includes(q) ||
        (r.instNo || '').toLowerCase().includes(q)
      );
    }

    // Sorting
    return [...result].sort((a, b) => {
      if (sortBy === 'DATE_DESC') return new Date(b.date) - new Date(a.date) || b.id - a.id;
      if (sortBy === 'DATE_ASC') return new Date(a.date) - new Date(b.date) || a.id - b.id;
      if (sortBy === 'VCH_ASC') return String(a.vchNo).localeCompare(String(b.vchNo), undefined, { numeric: true });
      if (sortBy === 'VCH_DESC') return String(b.vchNo).localeCompare(String(a.vchNo), undefined, { numeric: true });
      if (sortBy === 'AMT_DESC') return (b.amount || 0) - (a.amount || 0);
      if (sortBy === 'AMT_ASC') return (a.amount || 0) - (b.amount || 0);
      return 0;
    });
  }, [data, searchTerm, flowFilter, sortBy]);

  // Executive KPI calculations across currently loaded daybook data
  const metrics = useMemo(() => {
    const rows = data?.rows || [];

    let totalInflow = 0;
    let inflowCount = 0;
    let totalOutflow = 0;
    let outflowCount = 0;
    let transferVolume = 0;
    let transferCount = 0;
    let grossTurnover = 0;

    rows.forEach(r => {
      const amt = Number(r.amount) || 0;
      grossTurnover = roundCurrency(grossTurnover + amt);
      const cat = getFlowCategory(r.type);
      if (cat === 'INFLOW') {
        totalInflow = roundCurrency(totalInflow + amt);
        inflowCount++;
      } else if (cat === 'OUTFLOW') {
        totalOutflow = roundCurrency(totalOutflow + amt);
        outflowCount++;
      } else {
        transferVolume = roundCurrency(transferVolume + amt);
        transferCount++;
      }
    });

    const netDifferential = roundCurrency(totalInflow - totalOutflow);

    return {
      totalInflow,
      inflowCount,
      totalOutflow,
      outflowCount,
      transferVolume,
      transferCount,
      netDifferential,
      grossTurnover,
      totalCount: rows.length
    };
  }, [data]);

  const filteredTotalAmount = useMemo(() => {
    return filteredRows.reduce((sum, r) => sum + (r.amount || 0), 0);
  }, [filteredRows]);

  const summary = data?.summary || [];
  const orderedSummary = TYPE_ORDER.map(t => summary.find(s => s.type === t)).filter(Boolean);

  const handleExport = () => {
    if (!filteredRows.length) return;
    const headers = ['Voucher No', 'Date', 'Type', 'Flow', 'Party / Account', 'Narration', 'Amount'];
    const rows = filteredRows.map(r => [
      `"${r.vchNo || ''}"`,
      `"${fmtD(r.date)}"`,
      `"${r.typeLabel}"`,
      `"${getFlowCategory(r.type)}"`,
      `"${(r.party || '').replace(/"/g, '""')}"`,
      `"${(r.narration || '').replace(/"/g, '""')}"`,
      r.amount
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DayBook_${rangeMode ? `${startDate}_to_${endDate}` : date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="page-wrapper animate-fade-in">

      {/* ── System Header ────────────────────────────────────────────── */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', margin: 0 }}>
              <BookOpen size={26} color="var(--accent-primary)" />
              Day Book &amp; Daily Journal
            </h1>

            {/* Mode Switcher Tabs */}
            <div style={{
              display: 'inline-flex',
              background: 'var(--bg-secondary)',
              borderRadius: '9999px',
              padding: '0.22rem',
              border: '1px solid var(--border-subtle)',
              boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
            }}>
              <button
                onClick={() => { setViewMode('DAYWISE_SALES'); setDrilledFromDaywise(false); }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.35rem 0.9rem',
                  borderRadius: '9999px',
                  fontSize: '0.8rem',
                  fontWeight: viewMode === 'DAYWISE_SALES' ? 700 : 500,
                  background: viewMode === 'DAYWISE_SALES' ? 'var(--accent-primary)' : 'transparent',
                  color: viewMode === 'DAYWISE_SALES' ? '#fff' : 'var(--text-secondary)',
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: viewMode === 'DAYWISE_SALES' ? '0 2px 8px rgba(59, 130, 246, 0.35)' : 'none',
                  transition: 'all var(--transition-fast)'
                }}
              >
                <TrendingUp size={14} />
                <span>Day-Wise Full Day Sales</span>
                <span style={{
                  fontSize: '0.65rem',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '9999px',
                  background: viewMode === 'DAYWISE_SALES' ? 'rgba(255,255,255,0.25)' : 'rgba(16, 185, 129, 0.15)',
                  color: viewMode === 'DAYWISE_SALES' ? '#fff' : '#10b981',
                  fontWeight: 800
                }}>
                  NEW
                </span>
              </button>

              <button
                onClick={() => setViewMode('DETAILED')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.35rem 0.9rem',
                  borderRadius: '9999px',
                  fontSize: '0.8rem',
                  fontWeight: viewMode === 'DETAILED' ? 700 : 500,
                  background: viewMode === 'DETAILED' ? 'var(--accent-primary)' : 'transparent',
                  color: viewMode === 'DETAILED' ? '#fff' : 'var(--text-secondary)',
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: viewMode === 'DETAILED' ? '0 2px 8px rgba(59, 130, 246, 0.35)' : 'none',
                  transition: 'all var(--transition-fast)'
                }}
              >
                <FileText size={14} />
                <span>Detailed Journal</span>
              </button>
            </div>
          </div>

          <p className="page-subtitle" style={{ marginTop: '0.35rem' }}>
            {viewMode === 'DAYWISE_SALES'
              ? 'Aggregated full day sales revenue, bill counts, cash vs credit split, and daily trends over selectable time periods.'
              : 'Real-time daily transaction audit, cash & bank entries, sales, purchases, and vouchers journal.'}
          </p>
        </div>

        {/* Global Controls & Actions */}
        <div className="page-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          {viewMode === 'DAYWISE_SALES' ? (
            <>
              {/* Day-Wise Period Presets */}
              <div style={{
                display: 'flex',
                background: 'var(--bg-secondary)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '0.2rem',
                gap: '0.2rem',
                flexWrap: 'wrap'
              }}>
                {[
                  { id: 'TODAY', label: 'Today' },
                  { id: 'YESTERDAY', label: 'Yesterday' },
                  { id: 'LAST_7_DAYS', label: '7 Days' },
                  { id: 'THIS_MONTH', label: 'This Month' },
                  { id: 'LAST_30_DAYS', label: 'Last 30 Days' },
                  { id: 'THIS_FY', label: 'This FY' },
                  { id: 'CUSTOM_RANGE', label: 'Custom' }
                ].map(p => (
                  <button
                    key={p.id}
                    onClick={() => handleDaywisePresetChange(p.id)}
                    style={{
                      padding: '0.35rem 0.75rem',
                      fontSize: '0.78rem',
                      fontWeight: daywiseActivePreset === p.id ? 700 : 500,
                      color: daywiseActivePreset === p.id ? '#fff' : 'var(--text-secondary)',
                      background: daywiseActivePreset === p.id ? 'var(--accent-primary)' : 'transparent',
                      border: 'none',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                      transition: 'all var(--transition-fast)'
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Day-Wise Date Picker Range */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                background: 'var(--bg-secondary)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '0.3rem 0.65rem'
              }}>
                <Calendar size={14} color="var(--text-tertiary)" />
                <input
                  type="date"
                  value={daywiseStartDate}
                  onChange={e => {
                    setDaywiseStartDate(e.target.value);
                    setDaywiseActivePreset('CUSTOM_RANGE');
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    outline: 'none',
                    padding: '0.1rem 0.2rem'
                  }}
                />
                <span style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>to</span>
                <input
                  type="date"
                  value={daywiseEndDate}
                  onChange={e => {
                    setDaywiseEndDate(e.target.value);
                    setDaywiseActivePreset('CUSTOM_RANGE');
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    outline: 'none',
                    padding: '0.1rem 0.2rem'
                  }}
                />
              </div>

              <button
                onClick={fetchDaywiseSales}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                title="Refresh Day-Wise Sales"
              >
                <RefreshCw size={14} className={daywiseLoading ? 'spin' : ''} /> Refresh
              </button>

              <button
                onClick={handleDaywiseExport}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                title="Download Day-Wise Sales CSV"
              >
                <Download size={14} /> CSV
              </button>

              <button
                onClick={handleDaywisePdf}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                title="Open Official Day-Wise Sales Statement PDF"
              >
                <FileText size={14} /> PDF
              </button>

              <button
                onClick={handlePrint}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                title="Print Sales Report"
              >
                <Printer size={14} /> Print
              </button>
            </>
          ) : (
            <>
              {/* Detailed Mode Quick Date Range Preset Buttons */}
              <div style={{
                display: 'flex',
                background: 'var(--bg-secondary)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '0.2rem',
                gap: '0.2rem'
              }}>
                {[
                  { id: 'TODAY', label: 'Today' },
                  { id: 'YESTERDAY', label: 'Yesterday' },
                  { id: 'LAST_7_DAYS', label: '7 Days' },
                  { id: 'THIS_MONTH', label: 'This Month' },
                  { id: 'CUSTOM_RANGE', label: 'Custom' }
                ].map(p => (
                  <button
                    key={p.id}
                    onClick={() => handlePresetChange(p.id)}
                    style={{
                      padding: '0.35rem 0.75rem',
                      fontSize: '0.78rem',
                      fontWeight: activePreset === p.id ? 700 : 500,
                      color: activePreset === p.id ? '#fff' : 'var(--text-secondary)',
                      background: activePreset === p.id ? 'var(--accent-primary)' : 'transparent',
                      border: 'none',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                      transition: 'all var(--transition-fast)'
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Date Selector Navigation */}
              {!rangeMode ? (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  background: 'var(--bg-secondary)',
                  border: 'var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.2rem 0.35rem',
                  gap: '0.3rem'
                }}>
                  <button
                    onClick={goToPrevDay}
                    title="Previous Day"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '0.3rem 0.45rem', height: 'auto', borderRadius: 'var(--radius-sm)' }}
                  >
                    <ChevronLeft size={15} />
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Calendar size={14} color="var(--text-tertiary)" />
                    <input
                      type="date"
                      value={date}
                      onChange={e => {
                        setDate(e.target.value);
                        setActivePreset('CUSTOM_DAY');
                      }}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-primary)',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        outline: 'none',
                        padding: '0.2rem 0.3rem',
                        cursor: 'pointer'
                      }}
                    />
                  </div>

                  <button
                    onClick={goToNextDay}
                    title="Next Day"
                    className="btn btn-ghost btn-sm"
                    style={{ padding: '0.3rem 0.45rem', height: 'auto', borderRadius: 'var(--radius-sm)' }}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              ) : (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: 'var(--bg-secondary)',
                  border: 'var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.3rem 0.65rem'
                }}>
                  <Calendar size={14} color="var(--text-tertiary)" />
                  <input
                    type="date"
                    value={startDate}
                    onChange={e => {
                      setStartDate(e.target.value);
                      setActivePreset('CUSTOM_RANGE');
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      outline: 'none',
                      padding: '0.1rem 0.2rem'
                    }}
                  />
                  <span style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>to</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={e => {
                      setEndDate(e.target.value);
                      setActivePreset('CUSTOM_RANGE');
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      outline: 'none',
                      padding: '0.1rem 0.2rem'
                    }}
                  />
                </div>
              )}

              {/* Action Buttons */}
              <button
                onClick={fetchDayBook}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                title="Refresh Day Book"
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
              </button>

              <button
                onClick={handleExport}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                title="Download CSV"
              >
                <Download size={14} /> CSV
              </button>

              <button
                onClick={handlePrint}
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                title="Print Day Book"
              >
                <Printer size={14} /> Print
              </button>
            </>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────── */}
      {/* ── DAY-WISE FULL DAY SALES VIEW ────────────────────────────── */}
      {/* ─────────────────────────────────────────────────────────────── */}
      {viewMode === 'DAYWISE_SALES' && (
        <>
          {/* ── Executive 5-Card Period Sales KPI Grid ─────────────────── */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '1.25rem',
            marginBottom: '1.5rem'
          }}>
            {/* Card 1: Total Period Sales */}
            <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #10b981' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Period Total Sales
                  </span>
                  <span style={{ fontSize: '1.45rem', fontWeight: 800, color: '#10b981', lineHeight: 1.2, marginTop: '0.2rem' }}>
                    {fmt(daywiseSummary.totalPeriodSales, true)}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                    Across <strong>{daywiseSummary.activeDaysCount || 0}</strong> Active Selling Days
                  </span>
                </div>
                <div style={{
                  width: 44,
                  height: 44,
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <TrendingUp size={22} />
                </div>
              </div>
            </div>

            {/* Card 2: Average Daily Sales */}
            <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #3b82f6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Average Daily Sale
                  </span>
                  <span style={{ fontSize: '1.45rem', fontWeight: 800, color: '#3b82f6', lineHeight: 1.2, marginTop: '0.2rem' }}>
                    {fmt(daywiseSummary.avgDailySale, true)}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                    Mean daily full day sales revenue
                  </span>
                </div>
                <div style={{
                  width: 44,
                  height: 44,
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(59, 130, 246, 0.15)',
                  color: '#3b82f6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Scale size={22} />
                </div>
              </div>
            </div>

            {/* Card 3: Invoices / Bills Issued */}
            <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #8b5cf6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Total Invoices Issued
                  </span>
                  <span style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.2, marginTop: '0.2rem' }}>
                    {daywiseSummary.totalInvoices || 0} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Bills</span>
                  </span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                    Avg Ticket: <strong>{fmt(daywiseSummary.avgBillValue, true)}</strong> / bill
                  </span>
                </div>
                <div style={{
                  width: 44,
                  height: 44,
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(139, 92, 246, 0.15)',
                  color: '#8b5cf6',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Receipt size={22} />
                </div>
              </div>
            </div>

            {/* Card 4: Peak Sale Day */}
            <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #f59e0b' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Peak Sales Day
                  </span>
                  <span style={{ fontSize: '1.45rem', fontWeight: 800, color: '#f59e0b', lineHeight: 1.2, marginTop: '0.2rem' }}>
                    {daywiseSummary.peakDay ? fmt(daywiseSummary.peakDay.saleAmount, true) : '—'}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                    {daywiseSummary.peakDay ? `${daywiseSummary.peakDay.formattedDate} (${daywiseSummary.peakDay.billCount} bills)` : 'No sales recorded'}
                  </span>
                </div>
                <div style={{
                  width: 44,
                  height: 44,
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: '#f59e0b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Sparkles size={22} />
                </div>
              </div>
            </div>
          </div>

          {/* ── Main Day-Wise Sales Table Card ─────────────────────────── */}
          <div className="content-card">
            {/* Content Card Header */}
            <div className="content-card-header" style={{
              padding: '1.1rem 1.5rem',
              borderBottom: 'var(--border-subtle)',
              background: 'var(--glass-bg-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem'
            }}>
              {/* Title & Count Badge */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <TrendingUp size={18} color="var(--accent-primary)" />
                  Day-Wise Full Day Sales Statement
                </h3>
                <span style={{
                  fontSize: '0.76rem',
                  color: 'var(--text-secondary)',
                  background: 'var(--bg-primary)',
                  padding: '0.2rem 0.6rem',
                  borderRadius: 'var(--radius-sm)',
                  border: 'var(--border-subtle)',
                  fontWeight: 600
                }}>
                  {daywiseLoading ? 'Fetching...' : `${filteredDaywiseRows.length} Days`}
                </span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                  Period Sum: <strong style={{ color: '#10b981' }}>{fmt(daywiseSummary.totalPeriodSales, true)}</strong>
                </span>
              </div>

              {/* Sort Dropdown & Search Input */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                {/* Sort Dropdown */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ArrowUpDown size={14} color="var(--text-tertiary)" />
                  <select
                    value={daywiseSortBy}
                    onChange={e => setDaywiseSortBy(e.target.value)}
                    style={{
                      background: 'var(--bg-primary)',
                      border: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.38rem 0.65rem',
                      fontSize: '0.78rem',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="DATE_DESC">Date (Newest First)</option>
                    <option value="DATE_ASC">Date (Oldest First)</option>
                    <option value="AMT_DESC">Sale Amount (High to Low)</option>
                    <option value="AMT_ASC">Sale Amount (Low to High)</option>
                    <option value="BILLS_DESC">Invoices (Most to Least)</option>
                    <option value="BILLS_ASC">Invoices (Least to Most)</option>
                  </select>
                </div>

                {/* Search Input */}
                <div style={{ position: 'relative' }}>
                  <Search
                    size={14}
                    style={{
                      position: 'absolute',
                      left: '0.65rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-tertiary)'
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Search date, day, amount…"
                    value={daywiseSearch}
                    onChange={e => setDaywiseSearch(e.target.value)}
                    style={{
                      paddingLeft: '2.1rem',
                      paddingRight: daywiseSearch ? '2rem' : '0.75rem',
                      paddingTop: '0.42rem',
                      paddingBottom: '0.42rem',
                      background: 'var(--bg-primary)',
                      border: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '0.8rem',
                      outline: 'none',
                      width: 210,
                      transition: 'border-color var(--transition-fast)'
                    }}
                  />
                  {daywiseSearch && (
                    <button
                      onClick={() => setDaywiseSearch('')}
                      style={{
                        position: 'absolute',
                        right: '0.5rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        padding: 0
                      }}
                      title="Clear search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Day-Wise Table */}
            <div style={{ overflowX: 'auto' }}>
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ paddingLeft: '1.5rem', width: 60, textAlign: 'center' }}>#</th>
                    <th style={{ width: 170 }}>Date &amp; Day</th>
                    <th style={{ textAlign: 'right', width: 180 }}>Full Day Sale Amount</th>
                    <th style={{ textAlign: 'center', width: 130 }}>Invoices / Bills</th>
                    <th style={{ textAlign: 'right', width: 150 }}>Avg Bill Value</th>
                    <th style={{ textAlign: 'center', width: 160, paddingRight: '1.5rem' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Loading State */}
                  {daywiseLoading && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '4rem 1.5rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', color: 'var(--text-secondary)' }}>
                          <div className="loader" style={{ width: 28, height: 28 }} />
                          <span style={{ fontSize: '0.875rem' }}>Calculating Day-Wise Sales across selected period…</span>
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Empty State */}
                  {!daywiseLoading && filteredDaywiseRows.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '4rem 1.5rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', color: 'var(--text-tertiary)' }}>
                          <TrendingUp size={36} strokeWidth={1.5} color="var(--text-tertiary)" />
                          <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            No sales vouchers recorded in this period
                          </div>
                          <div style={{ fontSize: '0.8rem', maxWidth: 380 }}>
                            {daywiseSearch
                              ? `No day matches the search "${daywiseSearch}". Try clearing the search query.`
                              : `No sales entries found between ${daywiseStartDate} and ${daywiseEndDate}. Select a broader date period like "This Month" or "Last 30 Days".`}
                          </div>
                          {daywiseSearch && (
                            <button
                              onClick={() => setDaywiseSearch('')}
                              className="btn btn-secondary btn-sm"
                              style={{ marginTop: '0.5rem' }}
                            >
                              Reset Search
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Day-Wise Rows */}
                  {!daywiseLoading && filteredDaywiseRows.map((row, idx) => {
                    const isToday = row.date === todayStr;
                    const isPeak = daywiseSummary.peakDay && row.date === daywiseSummary.peakDay.date;

                    return (
                      <tr key={row.date} className="hover-row">
                        {/* Index */}
                        <td style={{ paddingLeft: '1.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                          {idx + 1}
                        </td>

                        {/* Date & Day */}
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                              {row.formattedDate || row.date}
                            </span>
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              padding: '0.12rem 0.45rem',
                              borderRadius: '4px',
                              background: 'var(--bg-secondary)',
                              color: 'var(--text-secondary)',
                              border: '1px solid var(--border-subtle)'
                            }}>
                              {row.dayOfWeek}
                            </span>
                            {isToday && (
                              <span style={{
                                fontSize: '0.65rem',
                                fontWeight: 800,
                                padding: '0.1rem 0.4rem',
                                borderRadius: '9999px',
                                background: 'rgba(16, 185, 129, 0.15)',
                                color: '#10b981'
                              }}>
                                TODAY
                              </span>
                            )}
                            {isPeak && (
                              <span style={{
                                fontSize: '0.65rem',
                                fontWeight: 800,
                                padding: '0.1rem 0.4rem',
                                borderRadius: '9999px',
                                background: 'rgba(245, 158, 11, 0.15)',
                                color: '#f59e0b',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 2
                              }} title="Highest sale amount in this period">
                                <Sparkles size={10} /> PEAK
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Full Day Sale Amount */}
                        <td style={{
                          textAlign: 'right',
                          fontWeight: 800,
                          fontSize: '1.02rem',
                          color: '#10b981',
                          whiteSpace: 'nowrap'
                        }}>
                          {fmt(row.saleAmount, true)}
                        </td>

                        {/* Invoices / Bills */}
                        <td style={{ textAlign: 'center' }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            padding: '0.2rem 0.65rem',
                            borderRadius: '9999px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            background: 'rgba(59, 130, 246, 0.12)',
                            color: '#3b82f6',
                            border: '1px solid rgba(59, 130, 246, 0.25)'
                          }}>
                            <Receipt size={12} />
                            {row.billCount} {row.billCount === 1 ? 'Bill' : 'Bills'}
                          </span>
                        </td>

                        {/* Average Bill Value */}
                        <td style={{
                          textAlign: 'right',
                          fontSize: '0.85rem',
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap'
                        }}>
                          {fmt(row.avgBillAmount, true)}
                        </td>

                        {/* Action: Drill-down to that day's individual vouchers */}
                        <td style={{ textAlign: 'center', paddingRight: '1.5rem' }}>
                          <button
                            onClick={() => handleDrilldownToDay(row.date)}
                            className="btn btn-secondary btn-sm"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              padding: '0.3rem 0.65rem',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              color: 'var(--accent-primary)',
                              borderColor: 'rgba(59, 130, 246, 0.35)'
                            }}
                            title={`Inspect all ${row.billCount} detailed sales vouchers for ${row.formattedDate || row.date}`}
                          >
                            <Eye size={13} />
                            <span>View Day's Bills</span>
                            <ChevronRight size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                  {/* Day-Wise Table Footer Totals */}
                  {!daywiseLoading && filteredDaywiseRows.length > 0 && (
                    <tr style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--border-strong)' }}>
                      <td colSpan={2} style={{ paddingLeft: '1.5rem', fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', paddingTop: '0.85rem', paddingBottom: '0.85rem' }}>
                        Period Total ({filteredDaywiseRows.length} Active Days)
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 800, fontSize: '1.05rem', color: '#10b981', paddingTop: '0.85rem', paddingBottom: '0.85rem', whiteSpace: 'nowrap' }}>
                        {fmt(daywiseSummary.totalPeriodSales, true)}
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 700, fontSize: '0.85rem', color: '#3b82f6', paddingTop: '0.85rem', paddingBottom: '0.85rem' }}>
                        {daywiseSummary.totalInvoices} Bills
                      </td>
                      <td style={{ textAlign: 'right', fontSize: '0.82rem', color: 'var(--text-secondary)', paddingTop: '0.85rem', paddingBottom: '0.85rem' }}>
                        Avg {fmt(daywiseSummary.avgBillValue, true)}
                      </td>
                      <td style={{ paddingRight: '1.5rem' }}></td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────── */}
      {/* ── DETAILED JOURNAL VIEW ────────────────────────────────────── */}
      {/* ─────────────────────────────────────────────────────────────── */}
      {viewMode === 'DETAILED' && (
        <>
          {/* Drill-down Back Banner if navigated from Day-Wise Sales */}
          {drilledFromDaywise && (
            <div style={{
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              borderRadius: 'var(--radius-md)',
              padding: '0.65rem 1rem',
              marginBottom: '1.25rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.5rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                <Calendar size={16} color="var(--accent-primary)" />
                <span>
                  Drill-down active: Showing all individual sales vouchers for <strong>{fmtD(date)}</strong>
                </span>
              </div>
              <button
                onClick={() => { setViewMode('DAYWISE_SALES'); setDrilledFromDaywise(false); }}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem' }}
              >
                <ChevronLeft size={14} /> Back to Day-Wise Sales Statement
              </button>
            </div>
          )}

          {/* ── Executive 4-Card System KPI Grid ───────────────────────────── */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '1.25rem',
        marginBottom: '1.5rem'
      }}>
        {/* Card 1: Total Inflow */}
        <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Total Inflow / Credits
              </span>
              <span style={{ fontSize: '1.45rem', fontWeight: 800, color: '#10b981', lineHeight: 1.2, marginTop: '0.2rem' }}>
                {fmt(metrics.totalInflow)}
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                {metrics.inflowCount} Inflow Vouchers (Sales &amp; Receipts)
              </span>
            </div>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(16, 185, 129, 0.15)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <ArrowDownLeft size={22} />
            </div>
          </div>
        </div>

        {/* Card 2: Total Outflow */}
        <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #ef4444' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Total Outflow / Debits
              </span>
              <span style={{ fontSize: '1.45rem', fontWeight: 800, color: '#ef4444', lineHeight: 1.2, marginTop: '0.2rem' }}>
                {fmt(metrics.totalOutflow)}
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                {metrics.outflowCount} Outflow Vouchers (Purchases &amp; Payments)
              </span>
            </div>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(239, 68, 68, 0.15)',
              color: '#ef4444',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <ArrowUpRight size={22} />
            </div>
          </div>
        </div>

        {/* Card 3: Net Cash / Journal Flow */}
        <div className="glass-panel" style={{
          padding: '1.25rem',
          borderLeft: `4px solid ${metrics.netDifferential >= 0 ? '#10b981' : '#f59e0b'}`
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Net Day Differential
              </span>
              <span style={{
                fontSize: '1.45rem',
                fontWeight: 800,
                color: metrics.netDifferential >= 0 ? '#10b981' : '#f59e0b',
                lineHeight: 1.2,
                marginTop: '0.2rem'
              }}>
                {metrics.netDifferential >= 0 ? `+${fmt(metrics.netDifferential)}` : `-${fmt(Math.abs(metrics.netDifferential))}`}
              </span>
              <span style={{ fontSize: '0.74rem', color: metrics.netDifferential >= 0 ? 'var(--accent-success)' : 'var(--accent-warning)', marginTop: '0.35rem' }}>
                {metrics.netDifferential >= 0 ? 'Positive Operating Surplus' : 'Net Liquidity Disbursed'}
              </span>
            </div>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-md)',
              background: metrics.netDifferential >= 0 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
              color: metrics.netDifferential >= 0 ? '#10b981' : '#f59e0b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Scale size={22} />
            </div>
          </div>
        </div>

        {/* Card 4: Audited Vouchers & Turnover */}
        <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid var(--accent-primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Audited Transactions
              </span>
              <span style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.2, marginTop: '0.2rem' }}>
                {metrics.totalCount} <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Vouchers</span>
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                Turnover: <strong>{fmt(metrics.grossTurnover, true)}</strong>
              </span>
            </div>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(59, 130, 246, 0.15)',
              color: 'var(--accent-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Layers size={22} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Voucher Type Filter Pills Strip ───────────────────────────── */}
      {orderedSummary.length > 0 && (
        <div style={{
          display: 'flex',
          gap: '0.55rem',
          flexWrap: 'wrap',
          marginBottom: '1.25rem',
          alignItems: 'center'
        }}>
          {/* All Types Pill */}
          <button
            onClick={() => setTypeFilter('ALL')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '9999px',
              fontSize: '0.78rem',
              fontWeight: typeFilter === 'ALL' ? 700 : 500,
              background: typeFilter === 'ALL' ? 'var(--accent-primary)' : 'var(--bg-secondary)',
              color: typeFilter === 'ALL' ? '#ffffff' : 'var(--text-secondary)',
              border: `1px solid ${typeFilter === 'ALL' ? 'var(--accent-primary)' : 'var(--glass-border)'}`,
              cursor: 'pointer',
              boxShadow: typeFilter === 'ALL' ? '0 2px 8px rgba(59, 130, 246, 0.35)' : 'none',
              transition: 'all var(--transition-fast)'
            }}
          >
            <BookOpen size={14} />
            <span>All Types</span>
            <span style={{
              fontSize: '0.72rem',
              padding: '0.1rem 0.4rem',
              borderRadius: '99px',
              background: typeFilter === 'ALL' ? 'rgba(255,255,255,0.25)' : 'var(--glass-bg-active)',
              color: typeFilter === 'ALL' ? '#fff' : 'var(--text-primary)',
              fontWeight: 700
            }}>
              {data?.total || 0}
            </span>
          </button>

          {/* Individual Type Pills */}
          {orderedSummary.map(s => {
            const IconComp = TYPE_ICONS[s.type] || FileText;
            const isSelected = typeFilter === s.type;
            const color = s.typeColor || 'var(--accent-primary)';

            return (
              <button
                key={s.type}
                onClick={() => setTypeFilter(isSelected ? 'ALL' : s.type)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.45rem 0.85rem',
                  borderRadius: '9999px',
                  fontSize: '0.78rem',
                  fontWeight: isSelected ? 700 : 500,
                  background: isSelected ? color : 'var(--bg-secondary)',
                  color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                  border: `1px solid ${isSelected ? color : 'var(--glass-border)'}`,
                  cursor: 'pointer',
                  boxShadow: isSelected ? `0 2px 10px ${color}44` : 'none',
                  transition: 'all var(--transition-fast)'
                }}
              >
                <IconComp size={14} color={isSelected ? '#fff' : color} />
                <span>{s.typeLabel}</span>
                <span style={{
                  fontSize: '0.72rem',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '99px',
                  background: isSelected ? 'rgba(255,255,255,0.25)' : `${color}18`,
                  color: isSelected ? '#fff' : color,
                  fontWeight: 700
                }}>
                  {s.count}
                </span>
                <span style={{
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  opacity: isSelected ? 0.95 : 0.8,
                  marginLeft: 2
                }}>
                  {fmt(s.total)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* ── Bill Sundry & Tax Summary (Sundrywise breakdown for the audited daybook) ── */}
      {data?.sundrySummary && data.sundrySummary.length > 0 && (
        <div
          className="glass-panel"
          style={{
            marginBottom: '1.25rem',
            padding: '1rem 1.25rem',
            borderLeft: '4px solid #3b82f6',
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              cursor: 'pointer',
              userSelect: 'none',
              flexWrap: 'wrap',
              gap: '0.5rem'
            }}
            onClick={() => setShowSundrySummary(prev => !prev)}
            title="Click to toggle Bill Sundry & Tax Summary"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '6px',
                  background: 'rgba(59, 130, 246, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#3b82f6'
                }}
              >
                <Tag size={15} />
              </div>
              <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Bill Sundry & Tax Summary
              </span>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  padding: '0.15rem 0.55rem',
                  borderRadius: '9999px',
                  background: 'rgba(59, 130, 246, 0.12)',
                  color: '#3b82f6',
                  border: '1px solid rgba(59, 130, 246, 0.25)'
                }}
              >
                {data.sundrySummary.length} {data.sundrySummary.length === 1 ? 'Sundry Type' : 'Sundry Types'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Net Sundry Total:{' '}
                <strong style={{ color: 'var(--text-primary)' }}>
                  {fmt(data.sundrySummary.reduce((acc, s) => {
                    const name = (s.name || '').toLowerCase();
                    const isDed = (Number(s.totalAmount) < 0) || name.includes('discount') || name.includes('(-)') || name.includes('less');
                    const absVal = Math.abs(Number(s.totalAmount) || 0);
                    return acc + (isDed ? -absVal : absVal);
                  }, 0))}
                </strong>
              </span>
              <button
                type="button"
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '6px',
                  padding: '0.2rem 0.45rem',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  fontSize: '0.72rem',
                  fontWeight: 600
                }}
              >
                <span>{showSundrySummary ? 'Hide' : 'Show'}</span>
                {showSundrySummary ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>

          {showSundrySummary && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                gap: '0.65rem',
                marginTop: '0.85rem',
                paddingTop: '0.85rem',
                borderTop: '1px dashed var(--border-subtle)'
              }}
            >
              {data.sundrySummary.map((s, sIdx) => {
                let displayName = s.name || 'Sundry';
                const lower = displayName.toLowerCase();
                let rateVal = Number(s.rate) || 0;
                if (!rateVal) {
                  const m = displayName.match(/(\d+(?:\.\d+)?)\s*%/);
                  if (m) rateVal = parseFloat(m[1]);
                }

                let icon = '⚖️';
                if (lower.includes('cgst')) {
                  displayName = 'Tax - CGST';
                  icon = '🏛️';
                } else if (lower.includes('sgst')) {
                  displayName = 'Tax - SGST';
                  icon = '🏛️';
                } else if (lower.includes('igst')) {
                  displayName = 'Tax - IGST';
                  icon = '🏛️';
                } else if (lower.includes('gst') || lower.includes('tax')) {
                  displayName = lower.startsWith('tax') ? s.name : `Tax - ${s.name}`;
                  icon = '🏛️';
                } else if (lower.includes('discount')) {
                  displayName = 'Discount';
                  icon = '🏷️';
                } else if (lower.includes('freight') || lower.includes('carting') || lower.includes('delivery')) {
                  displayName = 'Freight Charges';
                  icon = '🚚';
                } else if (lower.includes('round')) {
                  displayName = 'Round Off';
                  icon = '⚖️';
                }

                const isDeduction = (Number(s.totalAmount) < 0) || lower.includes('discount') || lower.includes('(-)') || lower.includes('less');
                const absAmt = Math.abs(Number(s.totalAmount) || 0);
                const sign = isDeduction ? '-' : '+';
                const color = isDeduction ? '#10b981' : (lower.includes('gst') || lower.includes('tax')) ? '#3b82f6' : '#f59e0b';

                return (
                  <div
                    key={sIdx}
                    style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      padding: '0.6rem 0.85rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.3rem',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span>{icon}</span>
                        <span style={{ maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={s.name}>
                          {displayName}
                        </span>
                      </span>
                      <span
                        style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.4rem',
                          borderRadius: '4px',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-tertiary)',
                          border: '1px solid var(--border-subtle)'
                        }}
                      >
                        {s.count} {s.count === 1 ? 'vch' : 'vchs'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '2px' }}>
                      {rateVal > 0 ? (
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                          Rate: {rateVal}%
                        </span>
                      ) : <span />}
                      <span style={{ fontSize: '0.9rem', fontWeight: 800, color }}>
                        {sign}{fmt(absAmt)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Main Content Card & Table ─────────────────────────────────── */}
      <div className="content-card">

        {/* Content Card Header */}
        <div className="content-card-header" style={{
          padding: '1.1rem 1.5rem',
          borderBottom: 'var(--border-subtle)',
          background: 'var(--glass-bg-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          {/* Title & Count Badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <FileText size={18} color="var(--accent-primary)" />
              Voucher Entries
            </h3>
            <span style={{
              fontSize: '0.76rem',
              color: 'var(--text-secondary)',
              background: 'var(--bg-primary)',
              padding: '0.2rem 0.6rem',
              borderRadius: 'var(--radius-sm)',
              border: 'var(--border-subtle)',
              fontWeight: 600
            }}>
              {loading ? 'Fetching...' : `${filteredRows.length} Records`}
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
              Filtered Sum: <strong style={{ color: 'var(--text-primary)' }}>{fmt(filteredTotalAmount)}</strong>
            </span>
          </div>

          {/* Flow Category Selector & Search & Sort */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            
            {/* Flow Filter Pills */}
            <div style={{
              display: 'flex',
              background: 'var(--bg-primary)',
              border: 'var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '0.2rem',
              gap: '0.2rem'
            }}>
              {[
                { id: 'ALL', label: 'All Flows' },
                { id: 'INFLOW', label: 'Inflow Only' },
                { id: 'OUTFLOW', label: 'Outflow Only' },
                { id: 'TRANSFER', label: 'Transfers' }
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setFlowFilter(f.id)}
                  style={{
                    padding: '0.25rem 0.65rem',
                    fontSize: '0.72rem',
                    fontWeight: flowFilter === f.id ? 700 : 500,
                    borderRadius: 'var(--radius-sm)',
                    border: 'none',
                    cursor: 'pointer',
                    background: flowFilter === f.id ? 'var(--accent-primary)' : 'transparent',
                    color: flowFilter === f.id ? '#ffffff' : 'var(--text-secondary)',
                    transition: 'all var(--transition-fast)'
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Sort Dropdown */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <ArrowUpDown size={14} color="var(--text-tertiary)" />
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                style={{
                  background: 'var(--bg-primary)',
                  border: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.38rem 0.65rem',
                  fontSize: '0.78rem',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="DATE_DESC">Date (Newest First)</option>
                <option value="DATE_ASC">Date (Oldest First)</option>
                <option value="AMT_DESC">Amount (High to Low)</option>
                <option value="AMT_ASC">Amount (Low to High)</option>
                <option value="VCH_ASC">Voucher No (Asc)</option>
                <option value="VCH_DESC">Voucher No (Desc)</option>
              </select>
            </div>

            {/* Search Input */}
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: '0.65rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-tertiary)'
                }}
              />
              <input
                type="text"
                placeholder="Search party, vch, narration…"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                style={{
                  paddingLeft: '2.1rem',
                  paddingRight: searchTerm ? '2rem' : '0.75rem',
                  paddingTop: '0.42rem',
                  paddingBottom: '0.42rem',
                  background: 'var(--bg-primary)',
                  border: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.8rem',
                  outline: 'none',
                  width: 230,
                  transition: 'border-color var(--transition-fast)'
                }}
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  style={{
                    position: 'absolute',
                    right: '0.5rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-tertiary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    padding: 0
                  }}
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Unified Table View */}
        <div style={{ overflowX: 'auto' }}>
          <table className="page-table">
            <thead>
              <tr>
                <th style={{ paddingLeft: '1.5rem', width: 60, textAlign: 'center' }}>#</th>
                <th style={{ width: 120 }}>Voucher No</th>
                <th style={{ width: 110 }}>Date</th>
                <th style={{ width: 130 }}>Type</th>
                <th>Party / Ledger Account</th>
                <th>Narration</th>
                <th style={{ width: 100, textAlign: 'center' }}>Flow</th>
                <th style={{ textAlign: 'right', paddingRight: '1.5rem', width: 140 }}>Amount</th>
                <th style={{ textAlign: 'center', width: 70 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {/* Loading State */}
              {loading && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '4rem 1.5rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', color: 'var(--text-secondary)' }}>
                      <div className="loader" style={{ width: 28, height: 28 }} />
                      <span style={{ fontSize: '0.875rem' }}>Loading Day Book vouchers…</span>
                    </div>
                  </td>
                </tr>
              )}

              {/* Empty State */}
              {!loading && filteredRows.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '4rem 1.5rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', color: 'var(--text-tertiary)' }}>
                      <BookOpen size={36} strokeWidth={1.5} color="var(--text-tertiary)" />
                      <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        No transactions recorded for this period
                      </div>
                      <div style={{ fontSize: '0.8rem', maxWidth: 380 }}>
                        {searchTerm
                          ? `No voucher matches the search term "${searchTerm}". Try clearing the search or filters.`
                          : typeFilter !== 'ALL'
                            ? `No entries found for type "${TYPE_LABELS[typeFilter]}".`
                            : 'Select another date or switch to Date Range mode to inspect vouchers.'}
                      </div>
                      {(searchTerm || typeFilter !== 'ALL' || flowFilter !== 'ALL') && (
                        <button
                          onClick={() => {
                            setSearchTerm('');
                            setTypeFilter('ALL');
                            setFlowFilter('ALL');
                          }}
                          className="btn btn-secondary btn-sm"
                          style={{ marginTop: '0.5rem' }}
                        >
                          Reset Filters
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}

              {/* Rows */}
              {!loading && filteredRows.map((row, idx) => {
                const flow = getFlowCategory(row.type);
                const color = row.typeColor || 'var(--text-secondary)';

                return (
                  <tr key={row.id} className="hover-row">
                    {/* Index */}
                    <td style={{ paddingLeft: '1.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>
                      {idx + 1}
                    </td>

                    {/* Voucher No with Clickable Ledger Link */}
                    <td>
                      <span
                        className="ledger-link"
                        onClick={() => openVoucher(row.id)}
                        style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title="Click to view full voucher breakdown"
                      >
                        #{row.vchNo}
                      </span>
                    </td>

                    {/* Date */}
                    <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                      {fmtD(row.date)}
                    </td>

                    {/* Type Badge */}
                    <td>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.2rem 0.6rem',
                        borderRadius: '9999px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        background: `${color}18`,
                        color: color,
                        border: `1px solid ${color}33`,
                        whiteSpace: 'nowrap'
                      }}>
                        {row.typeLabel}
                      </span>
                    </td>

                    {/* Party / Ledger Account */}
                    <td>
                      <span
                        className="ledger-link"
                        onClick={() => {
                          const isCashOrGeneric = (c) => !c || c === '1' || String(c).toLowerCase().includes('cash') || String(c).toLowerCase().includes('sales') || String(c).toLowerCase().includes('purchase');
                          const isGenericParty = !row.party || ['cash', 'cash a/c', 'cash account', 'cash sales', 'cash purchase'].includes(row.party.toLowerCase().trim());
                          const rawCode = row.accountCode2 || row.accountCode;
                          const effectiveCode = (!isGenericParty && isCashOrGeneric(rawCode)) ? null : rawCode;
                          if (effectiveCode || row.party) {
                            openPartyLedger(effectiveCode, row.party);
                          } else {
                            openVoucher(row.id);
                          }
                        }}
                        style={{
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                          display: 'inline-block',
                          maxWidth: 260,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          cursor: 'pointer'
                        }}
                        title={`Click to view ledger for ${row.party}`}
                      >
                        {row.party}
                      </span>
                    </td>

                    {/* Narration */}
                    <td style={{
                      fontSize: '0.78rem',
                      color: 'var(--text-tertiary)',
                      maxWidth: 240,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }} title={row.narration || ''}>
                      {row.narration || '—'}
                    </td>

                    {/* Flow Pill */}
                    <td style={{ textAlign: 'center' }}>
                      {flow === 'INFLOW' && (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                          padding: '0.15rem 0.5rem',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: 'rgba(16, 185, 129, 0.12)',
                          color: '#10b981'
                        }}>
                          <ArrowDownLeft size={11} /> Inflow
                        </span>
                      )}
                      {flow === 'OUTFLOW' && (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                          padding: '0.15rem 0.5rem',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: 'rgba(239, 68, 68, 0.12)',
                          color: '#ef4444'
                        }}>
                          <ArrowUpRight size={11} /> Outflow
                        </span>
                      )}
                      {flow === 'TRANSFER' && (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                          padding: '0.15rem 0.5rem',
                          borderRadius: 'var(--radius-sm)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: 'rgba(100, 116, 139, 0.12)',
                          color: '#94a3b8'
                        }}>
                          <ArrowLeftRight size={11} /> Transfer
                        </span>
                      )}
                    </td>

                    {/* Amount */}
                    <td style={{
                      textAlign: 'right',
                      paddingRight: '1.5rem',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      color: flow === 'INFLOW' ? '#10b981' : (flow === 'OUTFLOW' ? '#ef4444' : 'var(--text-primary)'),
                      whiteSpace: 'nowrap'
                    }}>
                      {fmt(row.amount, row.type === 'SALES')}
                    </td>

                    {/* Action */}
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <button
                          onClick={() => openVoucher(row.id)}
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '0.25rem 0.45rem', borderRadius: 'var(--radius-sm)', color: 'var(--text-secondary)' }}
                          title="View Voucher Details"
                        >
                          <Eye size={14} />
                        </button>
                        <a
                          href={`/api/adv/invoice-html/${row.vchCode || row.id}?format=a4`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '0.25rem 0.45rem', borderRadius: 'var(--radius-sm)', color: '#0f766e', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
                          title="Print Tax Invoice / Bill Receipt (A4 / Thermal)"
                        >
                          <Printer size={14} />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* Table Footer Totals */}
              {!loading && filteredRows.length > 0 && (
                <tr style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--border-strong)' }}>
                  <td colSpan={4} style={{ paddingLeft: '1.5rem', fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', paddingTop: '0.75rem', paddingBottom: '0.75rem' }}>
                    Total ({filteredRows.length} Audited Entries)
                  </td>
                  <td colSpan={3} style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', paddingTop: '0.75rem', paddingBottom: '0.75rem' }}>
                    Inflow: <strong style={{ color: '#10b981' }}>{fmt(metrics.totalInflow)}</strong> • Outflow: <strong style={{ color: '#ef4444' }}>{fmt(metrics.totalOutflow)}</strong>
                  </td>
                  <td style={{ textAlign: 'right', paddingRight: '1.5rem', fontWeight: 800, fontSize: '1rem', color: 'var(--accent-primary)', paddingTop: '0.75rem', paddingBottom: '0.75rem', whiteSpace: 'nowrap' }}>
                    {fmt(filteredTotalAmount)}
                  </td>
                  <td></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
    </div>
  );
};

export default DayBook;

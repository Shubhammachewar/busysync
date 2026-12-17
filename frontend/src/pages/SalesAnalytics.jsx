/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import { useLedger } from '../contexts/LedgerContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useAuth } from '../contexts/AuthContext';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { 
  TrendingUp, TrendingDown, Activity, FileText, Receipt, Search, 
  Award, PackageOpen, Banknote, Smartphone, Clock, 
  Split, Filter, ChevronRight, Building2, Layers, Tag,
  BarChart2, Download, User, X, FileSpreadsheet, Calendar,
  MapPin, Check, Edit2
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  exportSalesItemsToExcel,
  exportSalesCustomersToExcel,
  exportSalesCategoriesToExcel,
  exportSalesInvoicesToExcel,
  exportSalesFullReport,
} from '../utils/useExcelExport';

import { useQuery } from '@tanstack/react-query';
import ProgressiveRowsFooter from '../components/ProgressiveRowsFooter';

const SalesAnalytics = () => {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'itemwise' | 'customerwise' | 'categorywise'
  const [duration, setDuration] = useState('THIS_YEAR');
  const [paymentMode, setPaymentMode] = useState('ALL'); // 'ALL' | 'CASH' | 'UPI' | 'CREDIT'
  const [chartType, setChartType] = useState('velocity'); // 'velocity' | 'bifurcation'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [registerSearch, setRegisterSearch] = useState('');
  const [customerPage, setCustomerPage] = useState(1);
  const customerPageSize = 100;
  const [productLimit, setProductLimit] = useState(5);
  const [customerLimit, setCustomerLimit] = useState(5);
  const [brandLimit, setBrandLimit] = useState(5);
  const [categoryLimit, setCategoryLimit] = useState(5);
  const [itemRowLimit, setItemRowLimit] = useState(50);

  useEffect(() => {
    setItemRowLimit(50);
  }, [activeTab, registerSearch, paymentMode, duration]);
  const { openPartyLedger, openItemLedger, openVoucher } = useLedger();

  // Address Inline Edit State
  const [editingAddressKey, setEditingAddressKey] = useState(null);
  const [editingAddressVal, setEditingAddressVal] = useState('');
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [addressOverrides, setAddressOverrides] = useState({});

  const saveRowAddress = async ({ key, accountCode, partyName, voucherId, vchNo }) => {
    setIsSavingAddress(true);
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const cleanAddress = editingAddressVal.trim();
      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          accountCode: accountCode || undefined,
          partyName: partyName || undefined,
          voucherId: voucherId || undefined,
          vchNo: vchNo || undefined,
          address: cleanAddress
        })
      });
      const resData = await res.json();
      if (resData.success) {
        setAddressOverrides(prev => ({
          ...prev,
          [key]: cleanAddress,
          ...(partyName ? { [`party-${partyName}`]: cleanAddress } : {}),
          ...(accountCode ? { [`acc-${accountCode}`]: cleanAddress } : {})
        }));
        setEditingAddressKey(null);
        toast.success('Address updated successfully');
      } else {
        toast.error('Failed to update address: ' + (resData.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving address: ' + err.message);
    } finally {
      setIsSavingAddress(false);
    }
  };

  const getTodayStr = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const getMonthStartStr = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
  };

  const handleDurationChange = (newDuration) => {
    setDuration(newDuration);
    if (newDuration === 'CUSTOM' && (!startDate || !endDate)) {
      if (!startDate) setStartDate(getMonthStartStr());
      if (!endDate) setEndDate(getTodayStr());
    }
  };

  const handleStartDateChange = (val) => {
    setStartDate(val);
    if (endDate && val && val > endDate) {
      setEndDate(val);
    }
  };

  const handleEndDateChange = (val) => {
    setEndDate(val);
    if (startDate && val && val < startDate) {
      setStartDate(val);
    }
  };

  useEffect(() => {
    setCustomerPage(1);
  }, [registerSearch, activeTab]);

  const { selectedCompany } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.companyCode || '';
  const selectedFyId = typeof window !== 'undefined' ? (sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId') || 'all') : 'all';

  const { data, isLoading: loading, error, refetch, isFetching } = useQuery({
    queryKey: ['dashboards', 'sales', companyKey, duration, startDate, endDate, paymentMode, selectedFyId],
    queryFn: async () => {
      let url = `/api/dashboards/sales?duration=${duration}&mode=${paymentMode}`;
      if (companyKey) url += `&companyId=${encodeURIComponent(companyKey)}`;
      if (duration === 'CUSTOM') {
        if (startDate) url += `&startDate=${startDate}`;
        if (endDate) url += `&endDate=${endDate}`;
      } else {
        if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
          url += `&financialYearId=${selectedFyId}`;
        }
      }
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

      const readErrorMsg = async (response) => {
        try {
          const body = await response.json();
          return body?.message || body?.error || `HTTP ${response.status}`;
        } catch (_) {
          return `HTTP ${response.status}`;
        }
      };

      let res = null;
      let primaryErr = null;
      try {
        res = await fetch(url, { headers });
      } catch (err) {
        primaryErr = err;
      }

      const shouldTryDirectBackend =
        !res ||
        ((res.status === 502 || res.status === 503 || res.status === 504 || res.status === 404) &&
          typeof window !== 'undefined' &&
          window.location.port !== '3001');

      if (shouldTryDirectBackend) {
        const host = typeof window !== 'undefined' ? (window.location.hostname || 'localhost') : 'localhost';
        try {
          const fallbackRes = await fetch(`http://${host}:3001${url}`, { headers });
          res = fallbackRes;
        } catch (fallbackErr) {
          if (!res) {
            throw new Error(fallbackErr?.message || primaryErr?.message || 'Unable to reach BusySync backend server');
          }
        }
      }

      if (!res.ok) {
        throw new Error(await readErrorMsg(res));
      }

      const payload = await res.json();
      if (!payload || payload.error || !payload.kpis) {
        throw new Error(payload?.message || payload?.error || 'Invalid sales analytics payload received');
      }
      return payload;
    },
    refetchInterval: 60000, // Background refresh every 60 seconds for real-time sales
  });

  const { hideSaleNumbers, hideAllNumbers, isSaleHidden, isAllHidden } = usePrivacy();

  const fmt  = v => (hideSaleNumbers || hideAllNumbers) ? '₹ ••••••' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtN = v => (hideSaleNumbers || hideAllNumbers) ? '••••' : new Intl.NumberFormat('en-IN').format(v || 0);
  const fmtD = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A';

  const recentSalesList = data?.recentSales || data?.recentTransactions || [];

  const filteredInvoices = useMemo(() => {
    if (!searchTerm.trim()) return recentSalesList;
    const q = searchTerm.toLowerCase().trim();
    return recentSalesList.filter(v => 
      (v.vchNo && String(v.vchNo).toLowerCase().includes(q)) ||
      (v.partyName || v.customerName || '').toLowerCase().includes(q) ||
      (v.address || '').toLowerCase().includes(q) ||
      (v.mobileNo || '').toLowerCase().includes(q) ||
      (v.modeDisplay || v.primaryMode || '').toLowerCase().includes(q)
    );
  }, [recentSalesList, searchTerm]);

  // Registers Filter Logic
  const filteredItemsRegister = useMemo(() => {
    const list = data?.itemsRegister || [];
    if (!registerSearch.trim()) return list;
    const q = registerSearch.toLowerCase().trim();
    return list.filter(it => 
      (it.name || '').toLowerCase().includes(q) ||
      (it.brand || it.mfgData || '').toLowerCase().includes(q) ||
      (it.category || it.parentGrp || '').toLowerCase().includes(q) ||
      String(it.itemCode || '').includes(q)
    );
  }, [data?.itemsRegister, registerSearch]);

  const filteredCustomersRegister = useMemo(() => {
    const list = data?.customersRegister || [];
    if (!registerSearch.trim()) return list;
    const q = registerSearch.toLowerCase().trim();
    return list.filter(c => 
      (c.name || '').toLowerCase().includes(q) ||
      (c.address || '').toLowerCase().includes(q) ||
      (c.mobileNo || '').includes(q)
    );
  }, [data?.customersRegister, registerSearch]);

  const customerTotalPages = Math.ceil(filteredCustomersRegister.length / customerPageSize) || 1;
  const paginatedCustomers = useMemo(() => {
    const start = (customerPage - 1) * customerPageSize;
    return filteredCustomersRegister.slice(start, start + customerPageSize);
  }, [filteredCustomersRegister, customerPage, customerPageSize]);

  const filteredCategoriesRegister = useMemo(() => {
    const list = data?.categoriesRegister || data?.topCategories || [];
    if (!registerSearch.trim()) return list;
    const q = registerSearch.toLowerCase().trim();
    return list.filter(c => (c.name || '').toLowerCase().includes(q));
  }, [data?.categoriesRegister, data?.topCategories, registerSearch]);

  // Register Totals
  const itemsRegisterTotals = useMemo(() => {
    return filteredItemsRegister.reduce((acc, it) => {
      acc.qty += (it.qty || 0);
      acc.taxable += (it.taxableAmount || 0);
      acc.amount += (it.amount || 0);
      return acc;
    }, { qty: 0, taxable: 0, amount: 0 });
  }, [filteredItemsRegister]);

  const customersRegisterTotals = useMemo(() => {
    return filteredCustomersRegister.reduce((acc, c) => {
      acc.sales += (c.sales || 0);
      return acc;
    }, { sales: 0 });
  }, [filteredCustomersRegister]);

  const categoriesRegisterTotals = useMemo(() => {
    return filteredCategoriesRegister.reduce((acc, c) => {
      acc.skus += (c.itemCount || 0);
      acc.qty += (c.qty || 0);
      acc.amount += (c.amount || 0);
      return acc;
    }, { skus: 0, qty: 0, amount: 0 });
  }, [filteredCategoriesRegister]);

  // ── Excel Export Handlers (upgraded from CSV) ─────────────────────────────
  const exportItemsCsv   = () => exportSalesItemsToExcel(filteredItemsRegister);
  const exportCustomersCsv = () => exportSalesCustomersToExcel(filteredCustomersRegister);
  const exportCategoriesCsv = () => exportSalesCategoriesToExcel(filteredCategoriesRegister);
  const exportInvoicesCsv = () => exportSalesInvoicesToExcel(filteredInvoices);
  const exportFullReport = () => exportSalesFullReport(data);

  const bifurcation = data?.bifurcation || {
    cash: { amount: 0, percentage: 0, txCount: 0 },
    upi: { amount: 0, percentage: 0, txCount: 0 },
    credit: { amount: 0, percentage: 0, txCount: 0 },
    total: 0
  };

  const growthMetrics = useMemo(() => {
    const trend = data?.monthlyTrend || [];
    let momGrowth = null;
    let prevMonthName = '';
    let currMonthName = '';

    if (trend.length >= 2) {
      const prev = trend[trend.length - 2];
      const curr = trend[trend.length - 1];
      prevMonthName = prev.name;
      currMonthName = curr.name;
      if (prev.net > 0) {
        const diff = ((curr.net - prev.net) / prev.net) * 100;
        momGrowth = Number(diff.toFixed(1));
      }
    }

    const netSales = data?.kpis?.netSales || 0;
    const grossSales = data?.kpis?.grossSales || 0;
    const totalInvoices = data?.kpis?.totalInvoices || 0;
    const avgTicket = totalInvoices > 0 ? Math.round(netSales / totalInvoices) : 0;
    const realizationRate = grossSales > 0 ? Number(((netSales / grossSales) * 100).toFixed(1)) : 100;

    return { momGrowth, prevMonthName, currMonthName, avgTicket, realizationRate };
  }, [data?.monthlyTrend, data?.kpis]);

  const modeBadge = (mode, display, cashAmt, upiAmt, creditAmt) => {
    const isSplit = mode === 'MIXED' || (display && display.startsWith('Split'));
    if (isSplit) {
      return (
        <span 
          title={`Cash: ${fmt(cashAmt)} | UPI: ${fmt(upiAmt)} | Credit: ${fmt(creditAmt)}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.2rem 0.6rem',
            borderRadius: '9999px',
            fontSize: '0.72rem',
            fontWeight: 600,
            background: 'rgba(59, 130, 246, 0.12)',
            color: 'var(--accent-primary)',
            border: '1px solid rgba(59, 130, 246, 0.25)',
            cursor: 'help'
          }}
        >
          <Split size={11} /> {display || 'Split'}
        </span>
      );
    }
    if (mode === 'CASH') {
      return (
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          padding: '0.2rem 0.6rem',
          borderRadius: '9999px',
          fontSize: '0.72rem',
          fontWeight: 600,
          background: 'rgba(16, 185, 129, 0.12)',
          color: '#10b981',
          border: '1px solid rgba(16, 185, 129, 0.25)'
        }}>
          <Banknote size={11} /> Cash
        </span>
      );
    }
    if (mode === 'UPI') {
      return (
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.35rem',
          padding: '0.2rem 0.6rem',
          borderRadius: '9999px',
          fontSize: '0.72rem',
          fontWeight: 600,
          background: 'rgba(139, 92, 246, 0.12)',
          color: '#8b5cf6',
          border: '1px solid rgba(139, 92, 246, 0.25)'
        }}>
          <Smartphone size={11} /> UPI / QR
        </span>
      );
    }
    return (
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
        padding: '0.2rem 0.6rem',
        borderRadius: '9999px',
        fontSize: '0.72rem',
        fontWeight: 600,
        background: 'rgba(245, 158, 11, 0.12)',
        color: '#f59e0b',
        border: '1px solid rgba(245, 158, 11, 0.25)'
      }}>
        <Clock size={11} /> Credit
      </span>
    );
  };

  if (loading && !data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
        <div className="loader" style={{ width: 34, height: 34 }} />
      </div>
    </div>
  );

  if (!data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{
        padding: '1.1rem 1.25rem',
        borderRadius: '0.65rem',
        background: 'rgba(239, 68, 68, 0.1)',
        border: '1px solid rgba(239, 68, 68, 0.25)',
        color: 'var(--accent-danger)',
        margin: '2rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        flexWrap: 'wrap'
      }}>
        <div>
          <div style={{ fontWeight: 700 }}>Failed to load sales analytics data.</div>
          {error?.message && (
            <div style={{ fontSize: '0.82rem', opacity: 0.9, marginTop: '0.25rem' }}>{error.message}</div>
          )}
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="btn btn-sm"
          style={{
            background: 'rgba(239, 68, 68, 0.16)',
            color: 'var(--accent-danger)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            cursor: 'pointer'
          }}
        >
          {isFetching ? 'Retrying…' : 'Retry'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* ── Page Header ── */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <TrendingUp size={26} color="var(--accent-primary)" />
            Sales &amp; Revenue Intelligence
          </h1>
          <p className="page-subtitle">Real-time revenue velocity, Cash/UPI/Credit bifurcation, customer &amp; item registers, and returns monitoring.</p>
        </div>

        {/* Action Controls & Navigation Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem' }}>
          
          {/* Main Tab Switcher */}
          <div style={{
            display: 'flex',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '0.6rem',
            padding: '0.25rem',
            gap: '0.25rem'
          }}>
            <button
              onClick={() => setActiveTab('overview')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: activeTab === 'overview' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'overview' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <BarChart2 size={14} /> Overview
            </button>

            <button
              onClick={() => setActiveTab('itemwise')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: activeTab === 'itemwise' ? 'linear-gradient(135deg, #10b981, #059669)' : 'transparent',
                color: activeTab === 'itemwise' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <Layers size={14} /> Itemwise
            </button>

            <button
              onClick={() => setActiveTab('customerwise')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: activeTab === 'customerwise' ? 'linear-gradient(135deg, #3b82f6, #1d4ed8)' : 'transparent',
                color: activeTab === 'customerwise' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <User size={14} /> Customerwise
            </button>

            <button
              onClick={() => setActiveTab('categorywise')}
              style={{
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                border: 'none',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: activeTab === 'categorywise' ? 'linear-gradient(135deg, #8b5cf6, #7c3aed)' : 'transparent',
                color: activeTab === 'categorywise' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <Tag size={14} /> Categorywise
            </button>
          </div>

          {/* Payment Mode Selector Pills */}
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '0.25rem', 
            background: 'var(--bg-secondary)', 
            padding: '0.2rem', 
            borderRadius: '0.5rem', 
            border: '1px solid var(--glass-border)' 
          }}>
            {[
              { id: 'ALL', label: 'All', icon: Filter },
              { id: 'CASH', label: 'Cash', icon: Banknote },
              { id: 'UPI', label: 'UPI', icon: Smartphone },
              { id: 'CREDIT', label: 'Credit', icon: Clock }
            ].map(m => {
              const IconComponent = m.icon;
              const isSelected = paymentMode === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setPaymentMode(m.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: '0.35rem',
                    fontSize: '0.74rem',
                    fontWeight: isSelected ? 700 : 500,
                    border: 'none',
                    cursor: 'pointer',
                    background: isSelected ? 'var(--accent-primary)' : 'transparent',
                    color: isSelected ? '#fff' : 'var(--text-secondary)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <IconComponent size={12} /> {m.label}
                </button>
              );
            })}
          </div>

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
                onClick={() => handleDurationChange(p.id)}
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

            {duration === 'CUSTOM' && (
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                marginLeft: '0.25rem',
                background: 'var(--bg-secondary)',
                padding: '0.2rem 0.5rem',
                borderRadius: '0.45rem',
                border: '1px solid var(--glass-border)'
              }}>
                <Calendar size={13} color="var(--accent-primary)" />
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={e => handleStartDateChange(e.target.value)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.74rem',
                    outline: 'none',
                    colorScheme: 'dark',
                    cursor: 'pointer'
                  }}
                />
                <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>to</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={e => handleEndDateChange(e.target.value)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.74rem',
                    outline: 'none',
                    colorScheme: 'dark',
                    cursor: 'pointer'
                  }}
                />
              </div>
            )}
          </div>

          {/* Export Excel Report Button */}
          <button
            onClick={() => {
              if (activeTab === 'itemwise') exportItemsCsv();
              else if (activeTab === 'customerwise') exportCustomersCsv();
              else if (activeTab === 'categorywise') exportCategoriesCsv();
              else exportFullReport();
            }}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
            title="Download formatted Excel spreadsheet"
          >
            <Download size={14} /> Export Excel
          </button>

        </div>
      </div>

      {/* ─── TAB: ITEMWISE SALES REGISTER ────────────────────────────────────── */}
      {activeTab === 'itemwise' && (
        <div className="content-card">
          <div style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--glass-border)',
            background: 'linear-gradient(90deg, rgba(16, 185, 129, 0.08), transparent)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <Layers size={20} color="var(--accent-success)" />
                Itemwise Sales &amp; Revenue Register
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Product-by-product sales breakdown: Product Description, Group, Brand, Quantity Sold, Average Selling Price, Taxable Amount, Total Revenue, and Share %.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <div style={{ 
                padding: '0.4rem 0.85rem', 
                borderRadius: '0.5rem', 
                background: 'rgba(16, 185, 129, 0.12)', 
                border: '1px solid rgba(16, 185, 129, 0.25)', 
                color: 'var(--accent-success)',
                fontSize: '0.82rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}>
                Total Revenue: {fmt(itemsRegisterTotals.amount)} | Qty Sold: {fmtN(itemsRegisterTotals.qty)}
              </div>
            </div>
          </div>

          {/* Search Toolbar */}
          <div style={{ padding: '0.9rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 300px', maxWidth: '450px' }}>
              <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input 
                type="text" 
                placeholder="Search product name, brand or category…" 
                value={registerSearch}
                onChange={(e) => setRegisterSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 2rem 0.45rem 2.25rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.5rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  outline: 'none'
                }}
              />
              {registerSearch && (
                <button 
                  onClick={() => setRegisterSearch('')}
                  style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
              Showing <strong>{filteredItemsRegister.length}</strong> items in register
            </div>
          </div>

          {/* Register Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '180px' }}>Product Description</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Group</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Brand / Manufacturer</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)' }}>Sold Qty</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Avg Selling Rate</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Taxable Amount</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Total Revenue (GST)</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Revenue Share</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredItemsRegister.length === 0 ? (
                  <tr>
                    <td colSpan="10" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      No matching sold items found in register.
                    </td>
                  </tr>
                ) : (
                  filteredItemsRegister.slice(0, itemRowLimit).map((item, idx) => (
                    <tr key={item.itemCode || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                        {idx + 1}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem' }}>
                        <div 
                          onClick={() => openItemLedger && openItemLedger(item.itemCode, item.name)}
                          style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', cursor: 'pointer' }}
                          title="Click to view Item Movement Ledger"
                        >
                          {item.name}
                        </div>
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {item.category || item.parentGrp}
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {item.brand || item.mfgData}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontWeight: 600, fontSize: '0.84rem', color: 'var(--accent-success)' }}>
                        {fmtN(item.qty)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {fmt(item.avgRate)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {fmt(item.taxableAmount)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                        {fmt(item.amount)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {item.percentage}%
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <button
                          onClick={() => openItemLedger && openItemLedger(item.itemCode, item.name)}
                          style={{
                            background: 'rgba(59, 130, 246, 0.1)',
                            border: '1px solid rgba(59, 130, 246, 0.25)',
                            color: 'var(--accent-primary)',
                            borderRadius: '0.35rem',
                            padding: '0.2rem 0.5rem',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          Ledger
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredItemsRegister.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                    <td colSpan="4" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                      Grand Register Total ({filteredItemsRegister.length} products)
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--accent-success)', fontSize: '0.88rem' }}>
                      {fmtN(itemsRegisterTotals.qty)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      —
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.75rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      {fmt(itemsRegisterTotals.taxable)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: 'var(--accent-primary)', fontSize: '0.94rem' }}>
                      {fmt(itemsRegisterTotals.amount)}
                    </td>
                    <td colSpan="2" style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      —
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <ProgressiveRowsFooter
            shownCount={Math.min(itemRowLimit, filteredItemsRegister.length)}
            totalCount={filteredItemsRegister.length}
            onShowMore={() => setItemRowLimit(prev => prev + 100)}
            onShowAll={() => setItemRowLimit(filteredItemsRegister.length)}
          />
        </div>
      )}

      {/* ─── TAB: CUSTOMERWISE SALES REGISTER ────────────────────────────────── */}
      {activeTab === 'customerwise' && (
        <div className="content-card">
          <div style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--glass-border)',
            background: 'linear-gradient(90deg, rgba(59, 130, 246, 0.08), transparent)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <User size={20} color="var(--accent-primary)" />
                Partywise / Customer Sales Register
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Customer-by-customer sales ledger tracking: Location, Contact, Total Sales Revenue Billed, and Revenue Share %.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <div style={{ 
                padding: '0.4rem 0.85rem', 
                borderRadius: '0.5rem', 
                background: 'rgba(59, 130, 246, 0.12)', 
                border: '1px solid rgba(59, 130, 246, 0.25)', 
                color: 'var(--accent-primary)',
                fontSize: '0.82rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}>
                Total Sales: {fmt(customersRegisterTotals.sales)} | Customers: {fmtN(filteredCustomersRegister.length)}
              </div>
            </div>
          </div>

          {/* Search Toolbar */}
          <div style={{ padding: '0.9rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 300px', maxWidth: '450px' }}>
              <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input 
                type="text" 
                placeholder="Search customer name, city or mobile…" 
                value={registerSearch}
                onChange={(e) => setRegisterSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 2rem 0.45rem 2.25rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.5rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  outline: 'none'
                }}
              />
              {registerSearch && (
                <button 
                  onClick={() => setRegisterSearch('')}
                  style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
              Showing <strong>{filteredCustomersRegister.length}</strong> customers in register
            </div>
          </div>

          {/* Register Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '180px' }}>Customer Name</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Town / Station</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Mobile</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Total Sales Revenue</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Share %</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomersRegister.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      No matching customers found in register.
                    </td>
                  </tr>
                ) : (
                  paginatedCustomers.map((c, idx) => {
                    const overallIdx = (customerPage - 1) * customerPageSize + idx + 1;
                    return (
                      <tr key={c.accountCode || overallIdx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                          {overallIdx}
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem' }}>
                          <div 
                            onClick={() => openPartyLedger && openPartyLedger(c.accountCode, c.name)}
                            style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', cursor: 'pointer' }}
                            title="Click to view Customer Ledger"
                          >
                            {c.name}
                          </div>
                        </td>
                        <td style={{ padding: '0.5rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          {(() => {
                            const rowKey = `cust-${c.accountCode || c.name}`;
                            const currentAddr = addressOverrides[rowKey] ?? addressOverrides[`acc-${c.accountCode}`] ?? addressOverrides[`party-${c.name}`] ?? c.address ?? '';
                            const isEditing = editingAddressKey === rowKey;
                            if (isEditing) {
                              return (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                                  <input
                                    type="text"
                                    value={editingAddressVal}
                                    onChange={(e) => setEditingAddressVal(e.target.value)}
                                    placeholder="Enter address..."
                                    style={{
                                      background: 'var(--bg-elevated)',
                                      border: '1px solid var(--accent-primary)',
                                      borderRadius: '0.35rem',
                                      padding: '0.15rem 0.4rem',
                                      fontSize: '0.74rem',
                                      color: 'var(--text-primary)',
                                      outline: 'none',
                                      width: '130px'
                                    }}
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') saveRowAddress({ key: rowKey, accountCode: c.accountCode, partyName: c.name });
                                      if (e.key === 'Escape') setEditingAddressKey(null);
                                    }}
                                  />
                                  <button
                                    onClick={() => saveRowAddress({ key: rowKey, accountCode: c.accountCode, partyName: c.name })}
                                    disabled={isSavingAddress}
                                    title="Save address"
                                    style={{
                                      background: 'var(--accent-primary)',
                                      border: 'none',
                                      borderRadius: '0.3rem',
                                      color: '#fff',
                                      padding: '0.2rem 0.4rem',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center'
                                    }}
                                  >
                                    <Check size={11} />
                                  </button>
                                  <button
                                    onClick={() => setEditingAddressKey(null)}
                                    title="Cancel"
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      color: 'var(--text-tertiary)',
                                      cursor: 'pointer',
                                      padding: '0.1rem'
                                    }}
                                  >
                                    <X size={12} />
                                  </button>
                                </div>
                              );
                            }
                            return (
                              <div
                                onClick={() => {
                                  setEditingAddressKey(rowKey);
                                  setEditingAddressVal(currentAddr);
                                }}
                                title="Click to edit address"
                                style={{
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.3rem',
                                  padding: '0.15rem 0.35rem',
                                  borderRadius: '0.3rem',
                                  transition: 'background 0.15s'
                                }}
                              >
                                <span>{currentAddr || '—'}</span>
                                <Edit2 size={10} style={{ opacity: 0.5, flexShrink: 0 }} />
                              </div>
                            );
                          })()}
                        </td>
                        <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          {c.mobileNo || '—'}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                          {fmt(c.sales)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          {c.percentage}%
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                          <button
                            onClick={() => openPartyLedger && openPartyLedger(c.accountCode, c.name)}
                            style={{
                              background: 'rgba(59, 130, 246, 0.1)',
                              border: '1px solid rgba(59, 130, 246, 0.25)',
                              color: 'var(--accent-primary)',
                              borderRadius: '0.35rem',
                              padding: '0.2rem 0.5rem',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            Ledger
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredCustomersRegister.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                    <td colSpan="4" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                      Grand Customer Total ({filteredCustomersRegister.length} customers)
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: 'var(--accent-primary)', fontSize: '0.94rem' }}>
                      {fmt(customersRegisterTotals.sales)}
                    </td>
                    <td colSpan="2" style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      —
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Pagination Controls for High-Volume Customers */}
          {customerTotalPages > 1 && (
            <div style={{
              padding: '0.85rem 1.5rem',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.75rem',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderTop: '1px solid var(--glass-border)',
              background: 'var(--glass-bg-subtle)'
            }}>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Showing <strong>{(customerPage - 1) * customerPageSize + 1}</strong> to <strong>{Math.min(customerPage * customerPageSize, filteredCustomersRegister.length)}</strong> of <strong>{fmtN(filteredCustomersRegister.length)}</strong> customers
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button 
                  disabled={customerPage === 1}
                  onClick={() => setCustomerPage(prev => Math.max(prev - 1, 1))}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '0.4rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)',
                    color: customerPage === 1 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                    cursor: customerPage === 1 ? 'not-allowed' : 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600
                  }}
                >
                  Previous
                </button>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0 0.4rem', fontWeight: 500 }}>
                  Page {customerPage} of {customerTotalPages}
                </span>
                <button 
                  disabled={customerPage === customerTotalPages}
                  onClick={() => setCustomerPage(prev => Math.min(prev + 1, customerTotalPages))}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '0.4rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)',
                    color: customerPage === customerTotalPages ? 'var(--text-tertiary)' : 'var(--text-primary)',
                    cursor: customerPage === customerTotalPages ? 'not-allowed' : 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB: CATEGORYWISE SALES REGISTER ────────────────────────────────── */}
      {activeTab === 'categorywise' && (
        <div className="content-card">
          <div style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--glass-border)',
            background: 'linear-gradient(90deg, rgba(139, 92, 246, 0.08), transparent)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <Tag size={20} color="#a78bfa" />
                Categorywise Sales Register
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Category-level consolidated sales revenue tracking: Total SKUs Sold, Quantity Moved, Total Revenue Billed, and Revenue Share %.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <div style={{ 
                padding: '0.4rem 0.85rem', 
                borderRadius: '0.5rem', 
                background: 'rgba(139, 92, 246, 0.12)', 
                border: '1px solid rgba(139, 92, 246, 0.25)', 
                color: '#a78bfa',
                fontSize: '0.82rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}>
                <Tag size={14} /> Total Categories: {filteredCategoriesRegister.length}
              </div>
            </div>
          </div>

          {/* Search Toolbar */}
          <div style={{ padding: '0.9rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 300px', maxWidth: '450px' }}>
              <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input 
                type="text" 
                placeholder="Search category name…" 
                value={registerSearch}
                onChange={(e) => setRegisterSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 2rem 0.45rem 2.25rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.5rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  outline: 'none'
                }}
              />
              {registerSearch && (
                <button 
                  onClick={() => setRegisterSearch('')}
                  style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
              Showing <strong>{filteredCategoriesRegister.length}</strong> categories
            </div>
          </div>

          {/* Register Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Category / Group Name</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Total SKUs Sold</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)' }}>Sold Qty</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Total Revenue</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Revenue Share</th>
                </tr>
              </thead>
              <tbody>
                {filteredCategoriesRegister.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      No matching categories found in register.
                    </td>
                  </tr>
                ) : (
                  filteredCategoriesRegister.map((cat, idx) => (
                    <tr key={cat.name || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                        {idx + 1}
                      </td>
                      <td style={{ padding: '0.65rem 0.85rem' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.86rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Tag size={13} style={{ color: '#a78bfa' }} /> {cat.name}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <span style={{ fontSize: '0.74rem', padding: '0.15rem 0.55rem', borderRadius: '0.35rem', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-primary)', fontWeight: 600 }}>
                          {cat.itemCount} Products
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontWeight: 600, color: 'var(--accent-success)', fontSize: '0.84rem' }}>
                        {fmtN(cat.qty)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                        {fmt(cat.amount)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {cat.percentage}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredCategoriesRegister.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                    <td colSpan="2" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                      Grand Category Total ({filteredCategoriesRegister.length} categories)
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--accent-primary)', fontSize: '0.85rem' }}>
                      {categoriesRegisterTotals.skus} Products
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--accent-success)', fontSize: '0.86rem' }}>
                      {fmtN(categoriesRegisterTotals.qty)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: 'var(--accent-primary)', fontSize: '0.92rem' }}>
                      {fmt(categoriesRegisterTotals.amount)}
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      —
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <ProgressiveRowsFooter
            shownCount={Math.min(itemRowLimit, filteredItemsRegister.length)}
            totalCount={filteredItemsRegister.length}
            onShowMore={() => setItemRowLimit(prev => prev + 100)}
            onShowAll={() => setItemRowLimit(filteredItemsRegister.length)}
          />
        </div>
      )}

      {/* ─── TAB: ANALYTICS OVERVIEW ─────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <>
          {/* ── 4-Card Executive Overview KPI Grid ── */}
          <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
            
            {/* Card 1: Gross Sales */}
            <div className="pg-3">
              <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6' }}>
                <div className="stat-icon blue"><TrendingUp size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Gross Revenue Billed</span>
                  <span className="stat-value" style={{ color: '#3b82f6' }}>{fmt(data.kpis?.grossSales)}</span>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.2rem' }}>
                    <span className="stat-meta positive">+Total Sales Billed</span>
                    {growthMetrics.realizationRate < 100 && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                        {growthMetrics.realizationRate}% Realized
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Sales Returns */}
            <div className="pg-3">
              <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
                <div className="stat-icon red"><TrendingDown size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Sales Returns / Credit Notes</span>
                  <span className="stat-value" style={{ color: 'var(--accent-danger)' }}>{fmt(data.kpis?.salesReturns)}</span>
                  <span className="stat-meta negative">Customer Returns &amp; Debits</span>
                </div>
              </div>
            </div>

            {/* Card 3: Net Realized Sales */}
            <div className="pg-3">
              <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
                <div className="stat-icon green"><Activity size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Net Realized Revenue</span>
                  <span className="stat-value" style={{ color: '#10b981' }}>{fmt(data.kpis?.netSales)}</span>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.2rem' }}>
                    <span className="stat-meta">Gross Minus Returns</span>
                    {growthMetrics.momGrowth !== null && (
                      <span 
                        title={`MoM Growth: ${growthMetrics.currMonthName} vs ${growthMetrics.prevMonthName}`}
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.12rem 0.45rem',
                          borderRadius: '9999px',
                          background: growthMetrics.momGrowth >= 0 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: growthMetrics.momGrowth >= 0 ? '#10b981' : 'var(--accent-danger)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem'
                        }}
                      >
                        {growthMetrics.momGrowth >= 0 ? '+' : ''}{growthMetrics.momGrowth}% MoM
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Card 4: Total Invoices */}
            <div className="pg-3">
              <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6' }}>
                <div className="stat-icon" style={{ background: 'rgba(139,92,246,0.15)', color: '#8b5cf6' }}>
                  <Receipt size={22} />
                </div>
                <div className="stat-body">
                  <span className="stat-label">Invoices Issued</span>
                  <span className="stat-value" style={{ color: '#8b5cf6' }}>{fmtN(data.kpis?.totalInvoices)}</span>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.2rem' }}>
                    <span className="stat-meta">Total Tax &amp; POS</span>
                    {growthMetrics.avgTicket > 0 && (
                      <span 
                        title="Average Order Value / Basket Size (Net Sales / Invoices)"
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          color: 'var(--text-secondary)',
                          background: 'rgba(139, 92, 246, 0.12)',
                          padding: '0.12rem 0.45rem',
                          borderRadius: '9999px'
                        }}
                      >
                        AOV: {fmt(growthMetrics.avgTicket)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* ── Monthly Velocity & Bifurcation AreaChart ── */}
          <div className="content-card" style={{ marginBottom: '1.5rem' }}>
            <div style={{
              padding: '1.1rem 1.5rem',
              borderBottom: '1px solid var(--glass-border)',
              background: 'var(--glass-bg-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.75rem'
            }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <TrendingUp size={18} color="var(--accent-primary)" />
                  Monthly Sales Velocity &amp; Realization
                </h3>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', fontWeight: 500 }}>
                  Monthly distribution of gross revenue vs net realized collections
                </span>
              </div>

              {/* View Toggle */}
              <div style={{ display: 'flex', gap: '0.35rem', background: 'var(--bg-secondary)', padding: '0.2rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)' }}>
                <button
                  onClick={() => setChartType('velocity')}
                  style={{
                    padding: '0.3rem 0.7rem',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    borderRadius: '0.35rem',
                    border: 'none',
                    cursor: 'pointer',
                    background: chartType === 'velocity' ? 'var(--accent-primary)' : 'transparent',
                    color: chartType === 'velocity' ? '#fff' : 'var(--text-secondary)'
                  }}
                >
                  Revenue Velocity
                </button>
                <button
                  onClick={() => setChartType('bifurcation')}
                  style={{
                    padding: '0.3rem 0.7rem',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    borderRadius: '0.35rem',
                    border: 'none',
                    cursor: 'pointer',
                    background: chartType === 'bifurcation' ? 'var(--accent-primary)' : 'transparent',
                    color: chartType === 'bifurcation' ? '#fff' : 'var(--text-secondary)'
                  }}
                >
                  Payment Modes
                </button>
              </div>
            </div>

            <div style={{ padding: '1.5rem', height: 320 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.monthlyTrend || []} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorSalesGross" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorSalesNet" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorSalesReturn" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorSalesCash" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorSalesUpi" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorSalesCredit" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--text-tertiary)" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                  <YAxis stroke="var(--text-tertiary)" tickFormatter={v => (hideSaleNumbers || hideAllNumbers) ? '••••' : `₹${(v/1000).toFixed(0)}k`} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--glass-border)', borderRadius: 8, color: 'var(--text-primary)' }} formatter={v => [(hideSaleNumbers || hideAllNumbers) ? '••••••' : `₹${(v || 0).toLocaleString('en-IN')}`, '']} />
                  <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }} />
                  
                  {chartType === 'velocity' ? (
                    <>
                      <Area type="monotone" name="Gross Revenue" dataKey="gross" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorSalesGross)" />
                      <Area type="monotone" name="Net Realized" dataKey="net" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#colorSalesNet)" />
                      <Area type="monotone" name="Returns" dataKey="returns" stroke="#ef4444" strokeWidth={1.8} fillOpacity={1} fill="url(#colorSalesReturn)" />
                    </>
                  ) : (
                    <>
                      <Area type="monotone" name="Cash Sales" dataKey="cash" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorSalesCash)" />
                      <Area type="monotone" name="UPI / QR Sales" dataKey="upi" stroke="#8b5cf6" strokeWidth={2} fillOpacity={1} fill="url(#colorSalesUpi)" />
                      <Area type="monotone" name="Credit Sales" dataKey="credit" stroke="#f59e0b" strokeWidth={2} fillOpacity={1} fill="url(#colorSalesCredit)" />
                    </>
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* ── 3 Payment Bifurcation Cards ── */}
          <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
            <div className="pg-4">
              <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
                <div className="stat-icon green"><Banknote size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Cash Collections</span>
                  <span className="stat-value" style={{ color: '#10b981' }}>{fmt(bifurcation.cash?.amount)}</span>
                  <span className="stat-meta">{bifurcation.cash?.percentage}% of Total • {bifurcation.cash?.txCount} Bills</span>
                </div>
              </div>
            </div>

            <div className="pg-4">
              <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6' }}>
                <div className="stat-icon purple"><Smartphone size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">UPI / QR Digital Collections</span>
                  <span className="stat-value" style={{ color: '#8b5cf6' }}>{fmt(bifurcation.upi?.amount)}</span>
                  <span className="stat-meta">{bifurcation.upi?.percentage}% of Total • {bifurcation.upi?.txCount} Bills</span>
                </div>
              </div>
            </div>

            <div className="pg-4">
              <div className="stat-card" style={{ borderLeft: '4px solid #f59e0b' }}>
                <div className="stat-icon amber"><Clock size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Credit Sales (Receivables)</span>
                  <span className="stat-value" style={{ color: '#f59e0b' }}>{fmt(bifurcation.credit?.amount)}</span>
                  <span className="stat-meta">{bifurcation.credit?.percentage}% of Total • {bifurcation.credit?.txCount} Bills</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Brand & Product Category Intelligence Grid ── */}
          <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
            
            {/* Top Manufacturers & Brands */}
            <div className="pg-6">
              <div className="content-card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <div style={{
                  padding: '1.1rem 1.5rem',
                  borderBottom: '1px solid var(--glass-border)',
                  background: 'var(--glass-bg-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.6rem'
                }}>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Building2 size={18} color="var(--accent-primary)" />
                      Top Manufacturers &amp; Brands
                    </h3>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Revenue concentration by brand &amp; manufacturer</span>
                  </div>
                  
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    {[5, 10, 20].map(cnt => (
                      <button
                        key={cnt}
                        onClick={() => setBrandLimit(cnt)}
                        style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.35rem',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          border: 'none',
                          cursor: 'pointer',
                          background: brandLimit === cnt ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                          color: brandLimit === cnt ? '#fff' : 'var(--text-secondary)'
                        }}
                      >
                        Top {cnt}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ padding: '1.25rem 1.5rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {(data.topBrands || []).slice(0, brandLimit).map((brand, idx) => (
                    <div key={brand.name || idx}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', width: 18 }}>
                            #{idx + 1}
                          </span>
                          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {brand.name}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', background: 'var(--bg-secondary)', padding: '0.1rem 0.4rem', borderRadius: '0.3rem', border: '1px solid var(--glass-border)' }}>
                            {brand.itemCount} SKUs
                          </span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                            {fmt(brand.amount)}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginLeft: '0.4rem' }}>
                            ({brand.percentage}%)
                          </span>
                        </div>
                      </div>
                      
                      <div style={{ height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div 
                          style={{ 
                            width: `${Math.min(100, Math.max(2, brand.percentage))}%`, 
                            height: '100%', 
                            background: 'linear-gradient(90deg, var(--accent-primary), #60a5fa)',
                            borderRadius: '3px'
                          }} 
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Top Product Categories */}
            <div className="pg-6">
              <div className="content-card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <div style={{
                  padding: '1.1rem 1.5rem',
                  borderBottom: '1px solid var(--glass-border)',
                  background: 'var(--glass-bg-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.6rem'
                }}>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Layers size={18} color="var(--accent-info)" />
                      Top Product Categories
                    </h3>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Revenue split by product category</span>
                  </div>
                  
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    {[5, 10, 20].map(cnt => (
                      <button
                        key={cnt}
                        onClick={() => setCategoryLimit(cnt)}
                        style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.35rem',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          border: 'none',
                          cursor: 'pointer',
                          background: categoryLimit === cnt ? 'var(--accent-info)' : 'var(--bg-secondary)',
                          color: categoryLimit === cnt ? '#fff' : 'var(--text-secondary)'
                        }}
                      >
                        Top {cnt}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ padding: '1.25rem 1.5rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {(data.topCategories || []).slice(0, categoryLimit).map((cat, idx) => (
                    <div key={cat.name || idx}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', width: 18 }}>
                            #{idx + 1}
                          </span>
                          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {cat.name}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', background: 'var(--bg-secondary)', padding: '0.1rem 0.4rem', borderRadius: '0.3rem', border: '1px solid var(--glass-border)' }}>
                            {cat.itemCount} SKUs
                          </span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--accent-info)' }}>
                            {fmt(cat.amount)}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginLeft: '0.4rem' }}>
                            ({cat.percentage}%)
                          </span>
                        </div>
                      </div>
                      
                      <div style={{ height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div 
                          style={{ 
                            width: `${Math.min(100, Math.max(2, cat.percentage))}%`, 
                            height: '100%', 
                            background: 'linear-gradient(90deg, var(--accent-info), #a78bfa)',
                            borderRadius: '3px'
                          }} 
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

          </div>

          {/* ── Top Customers & Top Sold Products Tables Grid ── */}
          <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
            
            {/* Top Customers */}
            <div className="pg-6">
              <div className="content-card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <div style={{
                  padding: '1.1rem 1.5rem',
                  borderBottom: '1px solid var(--glass-border)',
                  background: 'var(--glass-bg-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.6rem'
                }}>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <User size={18} color="var(--accent-primary)" />
                      Top Customers
                    </h3>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Ranked by total revenue billed</span>
                  </div>

                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    {[5, 10, 20].map(cnt => (
                      <button
                        key={cnt}
                        onClick={() => setCustomerLimit(cnt)}
                        style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.35rem',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          border: 'none',
                          cursor: 'pointer',
                          background: customerLimit === cnt ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                          color: customerLimit === cnt ? '#fff' : 'var(--text-secondary)'
                        }}
                      >
                        Top {cnt}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ overflowX: 'auto', flex: 1 }}>
                  <table className="page-table">
                    <thead>
                      <tr>
                        <th style={{ width: '45px', textAlign: 'center' }}>#</th>
                        <th>Customer Name</th>
                        <th>Town / Location</th>
                        <th style={{ textAlign: 'right', paddingRight: '1.5rem' }}>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.topCustomers || []).slice(0, customerLimit).map((cust, idx) => (
                        <tr key={cust.accountCode || idx} className="table-row-hover">
                          <td style={{ textAlign: 'center' }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              width: '20px',
                              height: '20px',
                              borderRadius: '50%',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              background: idx === 0 ? 'linear-gradient(135deg, #f59e0b, #d97706)' : idx === 1 ? 'linear-gradient(135deg, #94a3b8, #64748b)' : idx === 2 ? 'linear-gradient(135deg, #b45309, #78350f)' : 'var(--bg-secondary)',
                              color: idx < 3 ? '#fff' : 'var(--text-secondary)'
                            }}>
                              {idx + 1}
                            </span>
                          </td>
                          <td>
                            <span 
                              className="ledger-link" 
                              onClick={() => openPartyLedger(cust.accountCode, cust.name)}
                              style={{ fontWeight: 600, color: 'var(--text-primary)' }}
                              title={`Click to view ledger for ${cust.name}`}
                            >
                              {cust.name}
                            </span>
                          </td>
                          <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {(() => {
                              const rowKey = `cust-${cust.accountCode || cust.name}`;
                              const currentAddr = addressOverrides[rowKey] ?? addressOverrides[`acc-${cust.accountCode}`] ?? addressOverrides[`party-${cust.name}`] ?? cust.address ?? '';
                              const isEditing = editingAddressKey === rowKey;
                              if (isEditing) {
                                return (
                                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                                    <input
                                      type="text"
                                      value={editingAddressVal}
                                      onChange={(e) => setEditingAddressVal(e.target.value)}
                                      placeholder="Address..."
                                      style={{
                                        background: 'var(--bg-elevated)',
                                        border: '1px solid var(--accent-primary)',
                                        borderRadius: '0.35rem',
                                        padding: '0.15rem 0.4rem',
                                        fontSize: '0.74rem',
                                        color: 'var(--text-primary)',
                                        outline: 'none',
                                        width: '120px'
                                      }}
                                      autoFocus
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') saveRowAddress({ key: rowKey, accountCode: cust.accountCode, partyName: cust.name });
                                        if (e.key === 'Escape') setEditingAddressKey(null);
                                      }}
                                    />
                                    <button
                                      onClick={() => saveRowAddress({ key: rowKey, accountCode: cust.accountCode, partyName: cust.name })}
                                      disabled={isSavingAddress}
                                      style={{ background: 'var(--accent-primary)', border: 'none', borderRadius: '0.3rem', color: '#fff', padding: '0.2rem 0.4rem', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                    >
                                      <Check size={11} />
                                    </button>
                                    <button onClick={() => setEditingAddressKey(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.1rem' }}>
                                      <X size={12} />
                                    </button>
                                  </div>
                                );
                              }
                              return (
                                <div
                                  onClick={() => {
                                    setEditingAddressKey(rowKey);
                                    setEditingAddressVal(currentAddr);
                                  }}
                                  title="Click to edit address"
                                  style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.35rem', borderRadius: '0.3rem' }}
                                >
                                  <span>{currentAddr || '—'}</span>
                                  <Edit2 size={10} style={{ opacity: 0.5, flexShrink: 0 }} />
                                </div>
                              );
                            })()}
                          </td>
                          <td style={{ textAlign: 'right', paddingRight: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                            {fmt(cust.sales)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Top Sold Products */}
            <div className="pg-6">
              <div className="content-card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
                <div style={{
                  padding: '1.1rem 1.5rem',
                  borderBottom: '1px solid var(--glass-border)',
                  background: 'var(--glass-bg-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.6rem'
                }}>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <PackageOpen size={18} color="var(--accent-success)" />
                      Top Sold Products
                    </h3>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Ranked by revenue volume (incl. GST)</span>
                  </div>

                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    {[5, 10, 20].map(cnt => (
                      <button
                        key={cnt}
                        onClick={() => setProductLimit(cnt)}
                        style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.35rem',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          border: 'none',
                          cursor: 'pointer',
                          background: productLimit === cnt ? 'var(--accent-success)' : 'var(--bg-secondary)',
                          color: productLimit === cnt ? '#fff' : 'var(--text-secondary)'
                        }}
                      >
                        Top {cnt}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ overflowX: 'auto', flex: 1 }}>
                  <table className="page-table">
                    <thead>
                      <tr>
                        <th style={{ width: '45px', textAlign: 'center' }}>#</th>
                        <th>Product Description</th>
                        <th>Category</th>
                        <th style={{ textAlign: 'right' }}>Qty Sold</th>
                        <th style={{ textAlign: 'right', paddingRight: '1.5rem' }}>Total Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.topItems || []).slice(0, productLimit).map((item, idx) => (
                        <tr key={item.itemCode || idx} className="table-row-hover">
                          <td style={{ textAlign: 'center' }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              width: '20px',
                              height: '20px',
                              borderRadius: '50%',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              background: idx === 0 ? 'linear-gradient(135deg, #10b981, #059669)' : idx === 1 ? 'linear-gradient(135deg, #34d399, #059669)' : 'var(--bg-secondary)',
                              color: idx < 2 ? '#fff' : 'var(--text-secondary)'
                            }}>
                              {idx + 1}
                            </span>
                          </td>
                          <td>
                            <span 
                              className="ledger-link" 
                              onClick={() => openItemLedger(item.itemCode, item.name)}
                              style={{ fontWeight: 600, color: 'var(--text-primary)' }}
                              title={`Click to view ledger for ${item.name}`}
                            >
                              {item.name}
                            </span>
                          </td>
                          <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {item.parentGrp || 'General'}
                          </td>
                          <td style={{ textAlign: 'right', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            {fmtN(item.qty)}
                          </td>
                          <td style={{ textAlign: 'right', paddingRight: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                            {fmt(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

          </div>

          {/* ── Recent Sales Invoices Log Table ── */}
          <div className="content-card" style={{ marginBottom: '1.5rem' }}>
            <div style={{
              padding: '1.1rem 1.5rem',
              borderBottom: '1px solid var(--glass-border)',
              background: 'var(--glass-bg-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '1rem'
            }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Receipt size={18} color="var(--accent-primary)" />
                  Recent Sales Invoices
                </h3>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                  Chronological log of customer invoices issued with payment mode classification
                </span>
              </div>

              <div style={{ position: 'relative', minWidth: '260px' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input 
                  type="text" 
                  placeholder="Search invoice, customer, town, mobile..." 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.45rem 0.75rem 0.45rem 2.2rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.5rem',
                    color: 'var(--text-primary)',
                    fontSize: '0.83rem',
                    outline: 'none'
                  }}
                />
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="page-table">
                <thead>
                  <tr>
                    <th style={{ paddingLeft: '1.5rem' }}>Invoice No</th>
                    <th>Date</th>
                    <th>Customer Name</th>
                    <th>Town / Station</th>
                    <th>Payment Mode</th>
                    <th>Mobile No</th>
                    <th style={{ textAlign: 'right', paddingRight: '1.5rem' }}>Invoice Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.map(v => (
                    <tr key={v.id || v.vchNo} className="table-row-hover">
                      <td style={{ paddingLeft: '1.5rem' }}>
                        <span className="ledger-link" onClick={() => openVoucher(v.id || v.vchNo)} style={{ fontWeight: 600 }}>
                          #{v.vchNo}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{fmtD(v.date)}</td>
                      <td>
                        <span className="ledger-link" onClick={() => openPartyLedger(v.accountCode, v.partyName || v.customerName)}>
                          {v.partyName || v.customerName || 'Cash'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {(() => {
                          const rowKey = `inv-${v.id || v.vchNo}`;
                          const partyName = v.partyName || v.customerName;
                          const currentAddr = addressOverrides[rowKey] ?? addressOverrides[`party-${partyName}`] ?? addressOverrides[`acc-${v.accountCode}`] ?? v.address ?? '';
                          const isEditing = editingAddressKey === rowKey;
                          if (isEditing) {
                            return (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                                <input
                                  type="text"
                                  value={editingAddressVal}
                                  onChange={(e) => setEditingAddressVal(e.target.value)}
                                  placeholder="Address..."
                                  style={{
                                    background: 'var(--bg-elevated)',
                                    border: '1px solid var(--accent-primary)',
                                    borderRadius: '0.35rem',
                                    padding: '0.15rem 0.4rem',
                                    fontSize: '0.74rem',
                                    color: 'var(--text-primary)',
                                    outline: 'none',
                                    width: '120px'
                                  }}
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') saveRowAddress({ key: rowKey, voucherId: v.id, vchNo: v.vchNo, accountCode: v.accountCode, partyName });
                                    if (e.key === 'Escape') setEditingAddressKey(null);
                                  }}
                                />
                                <button
                                  onClick={() => saveRowAddress({ key: rowKey, voucherId: v.id, vchNo: v.vchNo, accountCode: v.accountCode, partyName })}
                                  disabled={isSavingAddress}
                                  style={{ background: 'var(--accent-primary)', border: 'none', borderRadius: '0.3rem', color: '#fff', padding: '0.2rem 0.4rem', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                >
                                  <Check size={11} />
                                </button>
                                <button onClick={() => setEditingAddressKey(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.1rem' }}>
                                  <X size={12} />
                                </button>
                              </div>
                            );
                          }
                          return (
                            <div
                              onClick={() => {
                                setEditingAddressKey(rowKey);
                                setEditingAddressVal(currentAddr);
                              }}
                              title="Click to edit address"
                              style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.35rem', borderRadius: '0.3rem' }}
                            >
                              <span>{currentAddr || '—'}</span>
                              <Edit2 size={10} style={{ opacity: 0.5, flexShrink: 0 }} />
                            </div>
                          );
                        })()}
                      </td>
                      <td>
                        {modeBadge(v.primaryMode, v.modeDisplay, v.cashAmt, v.upiAmt, v.creditAmt)}
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {v.mobileNo || '—'}
                      </td>
                      <td style={{ textAlign: 'right', paddingRight: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                        {fmt(v.amount || v.totalAmt)}
                      </td>
                    </tr>
                  ))}
                  {filteredInvoices.length === 0 && (
                    <tr>
                      <td colSpan="7" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                        No matching {paymentMode !== 'ALL' ? `${paymentMode} ` : ''}sales invoices found.
                      </td>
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

export default SalesAnalytics;

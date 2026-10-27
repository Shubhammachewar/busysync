/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import { 
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, Cell 
} from 'recharts';
import { 
  Truck, TrendingUp, Award, CreditCard, Search, Calendar, 
  Download, Phone, MessageSquare, MapPin, DollarSign, Clock, 
  Layers, ShieldAlert, CheckCircle2, ChevronRight, X, ExternalLink, 
  AlertTriangle, Filter, BarChart2, Check
} from 'lucide-react';
import PartyLedgerModal from '../components/PartyLedgerModal';
import { useLedger } from '../contexts/LedgerContext';
import { usePrivacy } from '../contexts/PrivacyContext';

const SupplierDashboard = () => {
  const { openPartyLedger } = useLedger();
  const { hideAllNumbers } = usePrivacy();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedParty, setSelectedParty] = useState(null);
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'register' | 'concentration'
  
  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [balanceFilter, setBalanceFilter] = useState('ALL'); // 'ALL' | 'DUE' | 'ZERO'
  const [selectedTown, setSelectedTown] = useState('ALL');
  const [sortBy, setSortBy] = useState('netPurchases'); // 'netPurchases' | 'outstandingPayable' | 'lastPurchaseDate' | 'name'
  const [duration, setDuration] = useState('THIS_YEAR');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    fetchSupplierData();
  }, [duration, startDate, endDate]);

  function fetchSupplierData() {
    setLoading(true);
    let url = `/api/dashboards/suppliers?duration=${duration}`;
    if (duration === 'CUSTOM') {
      if (startDate) url += `&startDate=${startDate}`;
      if (endDate) url += `&endDate=${endDate}`;
    }

    const selectedFyId = localStorage.getItem('selectedFyId');
    if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
      url += `&financialYearId=${selectedFyId}`;
    }

    fetch(url)
      .then(r => r.json())
      .then(result => { setData(result); })
      .catch(() => { setData(null); })
      .finally(() => setLoading(false));
  }

  const fmt  = v => hideAllNumbers ? '₹ ••••••' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtN = v => hideAllNumbers ? '••••' : new Intl.NumberFormat('en-IN').format(v || 0);
  const fmtD = d => d ? new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A';

  // Towns list
  const uniqueTowns = useMemo(() => {
    if (!data?.supplierDirectory) return [];
    const set = new Set();
    data.supplierDirectory.forEach(s => {
      if (s.town && s.town !== 'Local / Other') set.add(s.town);
    });
    return Array.from(set).sort();
  }, [data?.supplierDirectory]);

  // Filtered Supplier Directory
  const filteredSuppliers = useMemo(() => {
    let list = data?.supplierDirectory || [];

    // Balance filter
    if (balanceFilter === 'DUE') {
      list = list.filter(s => (s.outstandingPayable || 0) > 0);
    } else if (balanceFilter === 'ZERO') {
      list = list.filter(s => (s.outstandingPayable || 0) <= 0);
    }

    // Town filter
    if (selectedTown !== 'ALL') {
      list = list.filter(s => s.town === selectedTown);
    }

    // Search query
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      list = list.filter(s => 
        (s.name || '').toLowerCase().includes(q) ||
        (s.mobileNo || '').includes(q) ||
        (s.address || '').toLowerCase().includes(q) ||
        (s.town || '').toLowerCase().includes(q) ||
        String(s.accountCode || '').includes(q)
      );
    }

    // Sorting
    return [...list].sort((a, b) => {
      if (sortBy === 'netPurchases') return (b.netPurchases || 0) - (a.netPurchases || 0);
      if (sortBy === 'outstandingPayable') return (b.outstandingPayable || 0) - (a.outstandingPayable || 0);
      if (sortBy === 'lastPurchaseDate') return new Date(b.lastPurchaseDate || 0) - new Date(a.lastPurchaseDate || 0);
      if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
      return 0;
    });
  }, [data?.supplierDirectory, balanceFilter, selectedTown, searchTerm, sortBy]);

  // Aggregate Totals for Filtered Suppliers
  const directoryTotals = useMemo(() => {
    return filteredSuppliers.reduce((acc, s) => {
      acc.spend += (s.netPurchases || 0);
      acc.payable += (s.outstandingPayable || 0);
      acc.payments += (s.totalPayments || 0);
      acc.bills += (s.invoiceCount || 0);
      return acc;
    }, { spend: 0, payable: 0, payments: 0, bills: 0 });
  }, [filteredSuppliers]);

  // WhatsApp Messaging helper
  const openWhatsAppMessage = (mobile, name, customMsg) => {
    if (!mobile) return;
    const cleanMobile = String(mobile).replace(/\D/g, '');
    const mobileWithCode = cleanMobile.length === 10 ? `91${cleanMobile}` : cleanMobile;
    const defaultMsg = `Dear ${name || 'Vendor Partner'},\n\nGreetings! Regarding our recent procurement account reconciliation, please share your updated ledger statement for verification.\n\nThank you!`;
    const message = encodeURIComponent(customMsg || defaultMsg);
    window.open(`https://wa.me/${mobileWithCode}?text=${message}`, '_blank');
  };

  // CSV Export Handler
  const exportSupplierRegisterCsv = () => {
    if (filteredSuppliers.length === 0) return;
    const headers = ['Sr No', 'Supplier Name', 'Station / Town', 'Contact Mobile', 'Net Purchases (INR)', 'Pending Liabilities (INR)', 'Payments Settled (INR)', 'Spend Share %', 'Bills Count', 'Last Purchase Date'];
    const rows = filteredSuppliers.map((s, idx) => [
      idx + 1,
      `"${(s.name || '').replace(/"/g, '""')}"`,
      `"${(s.town || '').replace(/"/g, '""')}"`,
      `"${s.mobileNo || ''}"`,
      s.netPurchases || 0,
      s.outstandingPayable || 0,
      s.totalPayments || 0,
      s.percentage || 0,
      s.invoiceCount || 0,
      s.lastPurchaseDate ? new Date(s.lastPurchaseDate).toISOString().slice(0, 10) : 'N/A'
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.href = encodedUri;
    link.download = `supplier_payables_register_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading && !data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '1rem' }}>
        <div className="loader" style={{ width: 40, height: 40, borderWidth: '3px' }} />
        <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
          Analyzing vendor procurement, net spend &amp; pending liabilities…
        </span>
      </div>
    </div>
  );

  if (!data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ padding: '1.5rem', borderRadius: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: 'var(--accent-danger)', margin: '2rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <AlertTriangle size={24} />
        <div>
          <h4 style={{ margin: 0, fontWeight: 600 }}>Failed to Load Supplier Analytics</h4>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem' }}>Unable to retrieve vendor payables data from the server.</p>
        </div>
      </div>
    </div>
  );

  const kpis = data.kpis || {};

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* ── Page Header ── */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Truck size={26} color="var(--accent-primary)" />
            Supplier Analytics &amp; Payables
          </h1>
          <p className="page-subtitle">Vendor directory, net procurement spend, pending liabilities, and sourcing risk management.</p>
        </div>

        {/* Action Controls & Navigation Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem' }}>
          
          {/* Period Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            <Calendar size={14} color="var(--accent-primary)" />
            <select
              value={duration}
              onChange={e => setDuration(e.target.value)}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)',
                borderRadius: '0.5rem',
                padding: '0.42rem 0.75rem',
                fontSize: '0.82rem',
                cursor: 'pointer',
                outline: 'none',
                fontWeight: 500
              }}
            >
              <option value="TODAY">Today</option>
              <option value="YESTERDAY">Yesterday</option>
              <option value="LAST_7_DAYS">Last 7 Days</option>
              <option value="LAST_30_DAYS">Last 30 Days</option>
              <option value="THIS_YEAR">This Year (Full FY)</option>
              <option value="CUSTOM">Custom Date Range</option>
            </select>
          </div>

          {duration === 'CUSTOM' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '0.45rem', padding: '0.35rem 0.6rem', fontSize: '0.8rem', outline: 'none' }}
              />
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>to</span>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '0.45rem', padding: '0.35rem 0.6rem', fontSize: '0.8rem', outline: 'none' }}
              />
            </div>
          )}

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
              onClick={() => setActiveTab('register')}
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
                background: activeTab === 'register' ? 'linear-gradient(135deg, #10b981, #059669)' : 'transparent',
                color: activeTab === 'register' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <Truck size={14} /> Supplier Register
            </button>

            <button
              onClick={() => setActiveTab('concentration')}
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
                background: activeTab === 'concentration' ? 'linear-gradient(135deg, #8b5cf6, #6d28d9)' : 'transparent',
                color: activeTab === 'concentration' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <Layers size={14} /> Sourcing Risk
            </button>
          </div>

          {/* 1-Click CSV Export */}
          <button
            onClick={exportSupplierRegisterCsv}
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
            title="Download formatted CSV spreadsheet"
          >
            <Download size={14} /> Export CSV
          </button>

        </div>
      </div>

      {/* ─── TAB: OVERVIEW ────────────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <>
          {/* 5-Card Executive Stat Grid */}
          <div className="page-grid" style={{ marginBottom: '1.5rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            
            {/* Card 1: Active Suppliers */}
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
              <div className="stat-icon blue"><Truck size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">Active Suppliers</span>
                <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{fmtN(kpis.totalActiveSuppliers)}</span>
                <span className="stat-meta">Vendors Procured From</span>
              </div>
            </div>

            {/* Card 2: Net Spend */}
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
              <div className="stat-icon green"><TrendingUp size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">Net Procurement Spend</span>
                <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{fmt(kpis.totalNetSpend)}</span>
                <span className="stat-meta positive">Avg: {fmt(kpis.avgSpend)} / Vendor</span>
              </div>
            </div>

            {/* Card 3: Outstanding Payables */}
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
              <div className="stat-icon red"><CreditCard size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">Amount Payable to Vendors</span>
                <span className="stat-value" style={{ color: 'var(--accent-danger)' }}>{fmt(kpis.totalOutstandingPayable)}</span>
                <span className="stat-meta warning">Pending Liabilities</span>
              </div>
            </div>

            {/* Card 4: Top 3 Sourcing Share */}
            <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6' }}>
              <div className="stat-icon purple"><Award size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">Top 3 Vendor Share</span>
                <span className="stat-value" style={{ color: '#8b5cf6' }}>{kpis.top3ConcentrationPct}%</span>
                <span className="stat-meta">Top 5: {kpis.top5ConcentrationPct}% of Total Spend</span>
              </div>
            </div>

            {/* Card 5: Disbursed Payments */}
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
              <div className="stat-icon amber"><DollarSign size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">Disbursed Payments</span>
                <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>{fmt(kpis.totalPayments)}</span>
                <span className="stat-meta">Cleared Vendor Settlements</span>
              </div>
            </div>

          </div>

          {/* Charts Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
            
            {/* Top 10 Suppliers By Procurement Volume */}
            <div className="content-card">
              <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Award size={18} color="var(--accent-primary)" />
                  Top 10 Suppliers By Procurement Spend
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Click bar to open ledger</span>
              </div>
              <div style={{ padding: '1.5rem', height: 350 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.topSuppliers} layout="vertical" margin={{ left: 50, right: 30, top: 10, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border)" horizontal={false} />
                    <XAxis type="number" stroke="var(--text-tertiary)" tickFormatter={v => `₹${(v/100000).toFixed(1)}L`} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" stroke="var(--text-tertiary)" width={140} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <Tooltip formatter={fmt} contentStyle={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--glass-border)', borderRadius: 8, color: 'var(--text-primary)' }} />
                    <Bar 
                      name="Net Sourcing Spend" 
                      dataKey="netPurchases" 
                      fill="var(--accent-primary)" 
                      radius={[0, 4, 4, 0]}
                      onClick={(entry) => openPartyLedger && openPartyLedger(entry.accountCode, entry.name)}
                      cursor="pointer"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Monthly Sourcing Trend Velocity */}
            <div className="content-card">
              <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <TrendingUp size={18} color="var(--accent-success)" />
                  Monthly Procurement Sourcing Trend (Past 6 Months)
                </h3>
              </div>
              <div style={{ padding: '1.5rem', height: 350 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthlyTrend || []} margin={{ top: 15, right: 30, left: 20, bottom: 10 }}>
                    <defs>
                      <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border)" />
                    <XAxis dataKey="name" stroke="var(--text-tertiary)" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                    <YAxis stroke="var(--text-tertiary)" tickFormatter={v => `₹${(v/100000).toFixed(0)}L`} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <Tooltip formatter={fmt} contentStyle={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--glass-border)', borderRadius: 8, color: 'var(--text-primary)' }} />
                    <Area type="monotone" dataKey="netPurchases" name="Net Purchases" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#spendGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

          </div>
        </>
      )}

      {/* ─── TAB: SUPPLIER REGISTER ─────────────────────────────────────────── */}
      {activeTab === 'register' && (
        <div className="content-card">
          
          {/* Header & Stats Banner */}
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
                <Truck size={20} color="var(--accent-success)" />
                Master Supplier Register &amp; Procurement Ledger
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Audit procurement spend, pending liabilities, settled disbursements, and sourcing share across all vendor partners.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ 
                padding: '0.4rem 0.85rem', 
                borderRadius: '0.5rem', 
                background: 'rgba(16, 185, 129, 0.12)', 
                border: '1px solid rgba(16, 185, 129, 0.25)', 
                color: 'var(--accent-success)',
                fontSize: '0.82rem',
                fontWeight: 600
              }}>
                Spend: {fmt(directoryTotals.spend)}
              </div>
              <div style={{ 
                padding: '0.4rem 0.85rem', 
                borderRadius: '0.5rem', 
                background: 'rgba(239, 68, 68, 0.12)', 
                border: '1px solid rgba(239, 68, 68, 0.25)', 
                color: 'var(--accent-danger)',
                fontSize: '0.82rem',
                fontWeight: 600
              }}>
                Payable: {fmt(directoryTotals.payable)}
              </div>
            </div>
          </div>

          {/* Filtering Toolbar */}
          <div style={{
            padding: '0.9rem 1.5rem',
            borderBottom: '1px solid var(--glass-border)',
            background: 'var(--glass-bg-subtle)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.75rem',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center', flex: '1 1 500px' }}>
              
              {/* Search Bar */}
              <div style={{ position: 'relative', minWidth: '240px', flex: '1 1 240px' }}>
                <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input 
                  type="text" 
                  placeholder="Search vendor name, town, mobile…" 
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
                {searchTerm && (
                  <button 
                    onClick={() => setSearchTerm('')}
                    style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Balance Filter */}
              <select
                value={balanceFilter}
                onChange={(e) => setBalanceFilter(e.target.value)}
                style={{
                  padding: '0.45rem 0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontWeight: 500
                }}
              >
                <option value="ALL">All Liabilities</option>
                <option value="DUE">Pending Payable (&gt; ₹0)</option>
                <option value="ZERO">Zero Balance / Settled</option>
              </select>

              {/* Town Filter */}
              {uniqueTowns.length > 0 && (
                <select
                  value={selectedTown}
                  onChange={(e) => setSelectedTown(e.target.value)}
                  style={{
                    padding: '0.45rem 0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                    fontWeight: 500,
                    maxWidth: '160px'
                  }}
                >
                  <option value="ALL">All Stations</option>
                  {uniqueTowns.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              )}

              {/* Sort By */}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                style={{
                  padding: '0.45rem 0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontWeight: 500
                }}
              >
                <option value="netPurchases">Sort by Spend</option>
                <option value="outstandingPayable">Sort by Payable Dues</option>
                <option value="lastPurchaseDate">Sort by Date</option>
                <option value="name">Sort Alphabetically</option>
              </select>

              {(balanceFilter !== 'ALL' || selectedTown !== 'ALL' || searchTerm) && (
                <button
                  onClick={() => {
                    setBalanceFilter('ALL');
                    setSelectedTown('ALL');
                    setSearchTerm('');
                  }}
                  style={{
                    padding: '0.45rem 0.65rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--glass-border)',
                    background: 'rgba(239, 68, 68, 0.1)',
                    color: 'var(--accent-danger)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Reset
                </button>
              )}

            </div>

            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
              Showing <strong>{filteredSuppliers.length}</strong> suppliers in register
            </div>

          </div>

          {/* Supplier Register Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '200px' }}>Supplier / Vendor Name</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Station / City</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Contact Mobile</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Last Order</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Disbursed Payments</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)' }}>Net Sourcing Spend</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Share %</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      No matching supplier accounts found with current filters.
                    </td>
                  </tr>
                ) : (
                  filteredSuppliers.map((s, idx) => (
                    <tr key={s.accountCode || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                        {idx + 1}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem' }}>
                        <div 
                          onClick={() => openPartyLedger && openPartyLedger(s.accountCode, s.name)}
                          style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', cursor: 'pointer' }}
                          title="Click to view Supplier Ledger &amp; Invoices"
                        >
                          {s.name}
                        </div>
                        {s.isHighDependency && (
                          <div style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 600 }}>
                            ⚠️ High Dependency
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {s.town || 'Local / Other'}
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.78rem' }}>
                        {s.mobileNo ? (
                          <span 
                            onClick={() => openWhatsAppMessage(s.mobileNo, s.name)}
                            style={{ color: '#10b981', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: 500 }}
                            title="Click to WhatsApp vendor"
                          >
                            <Phone size={12} /> {s.mobileNo}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>—</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {fmtD(s.lastPurchaseDate)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {fmt(s.totalPayments)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-success)', fontSize: '0.88rem' }}>
                        {fmt(s.netPurchases)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {s.percentage}%
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                          <button
                            onClick={() => openPartyLedger && openPartyLedger(s.accountCode, s.name)}
                            style={{
                              background: 'rgba(59, 130, 246, 0.1)',
                              border: '1px solid rgba(59, 130, 246, 0.25)',
                              color: 'var(--accent-primary)',
                              borderRadius: '0.35rem',
                              padding: '0.2rem 0.45rem',
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                            title="Open Busy Statement / Ledger"
                          >
                            Ledger
                          </button>
                          {s.mobileNo && (
                            <button
                              onClick={() => openWhatsAppMessage(s.mobileNo, s.name)}
                              style={{
                                background: 'rgba(16, 185, 129, 0.1)',
                                border: '1px solid rgba(16, 185, 129, 0.25)',
                                color: '#10b981',
                                borderRadius: '0.35rem',
                                padding: '0.2rem 0.4rem',
                                fontSize: '0.72rem',
                                cursor: 'pointer'
                              }}
                              title="Send WhatsApp Message"
                            >
                              <MessageSquare size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredSuppliers.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                    <td colSpan="5" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                      Grand Register Total ({filteredSuppliers.length} vendors)
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.75rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      {fmt(directoryTotals.payments)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: 'var(--accent-success)', fontSize: '0.94rem' }}>
                      {fmt(directoryTotals.spend)}
                    </td>
                    <td colSpan="2" style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      —
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

        </div>
      )}

      {/* ─── TAB: SOURCING RISK & CONCENTRATION ─────────────────────────────────── */}
      {activeTab === 'concentration' && (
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
                <Layers size={20} color="#8b5cf6" />
                Sourcing Concentration &amp; Supply Chain Risk
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Identify procurement vulnerabilities where single suppliers account for an outsized portion of total purchasing volume.
              </p>
            </div>
          </div>

          {/* Metric Cards */}
          <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
            <div style={{ padding: '1rem 1.25rem', borderRadius: '0.6rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Top 3 Vendor Sourcing Share</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#8b5cf6', marginTop: '0.25rem' }}>{kpis.top3ConcentrationPct}%</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>Share of total procurement spend</div>
            </div>

            <div style={{ padding: '1rem 1.25rem', borderRadius: '0.6rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Top 5 Vendor Sourcing Share</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--accent-primary)', marginTop: '0.25rem' }}>{kpis.top5ConcentrationPct}%</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>Majority procurement concentration</div>
            </div>

            <div style={{ padding: '1rem 1.25rem', borderRadius: '0.6rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>High Dependency Suppliers (&gt;15%)</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 700, color: (data.concentrationRisk?.highDependencyCount || 0) > 0 ? 'var(--accent-danger)' : 'var(--accent-success)', marginTop: '0.25rem' }}>
                {data.concentrationRisk?.highDependencyCount || 0}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>Vendors with &gt;15% individual spend share</div>
            </div>
          </div>

          {/* Critical Supplier Breakdown Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '200px' }}>Supplier Name</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Station</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Procured Volume</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: '#8b5cf6' }}>Sourcing Share</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Dependency Status</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {(data.topSuppliers || []).map((s, idx) => (
                  <tr key={s.accountCode || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                    <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '0.65rem 0.75rem' }}>
                      <div 
                        onClick={() => openPartyLedger && openPartyLedger(s.accountCode, s.name)}
                        style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', cursor: 'pointer' }}
                      >
                        {s.name}
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {s.town || 'Local / Other'}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                      {fmt(s.netPurchases)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontWeight: 600, color: '#8b5cf6', fontSize: '0.84rem' }}>
                      {s.percentage}%
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                      <span style={{
                        padding: '0.2rem 0.55rem',
                        borderRadius: '0.4rem',
                        background: s.percentage >= 15 ? 'rgba(239, 68, 68, 0.12)' : s.percentage >= 8 ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                        color: s.percentage >= 15 ? '#ef4444' : s.percentage >= 8 ? '#f59e0b' : '#10b981',
                        fontSize: '0.72rem',
                        fontWeight: 600
                      }}>
                        {s.percentage >= 15 ? '⚠️ High Dependency' : s.percentage >= 8 ? 'Moderate Dependency' : 'Balanced'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                      <button
                        onClick={() => openPartyLedger && openPartyLedger(s.accountCode, s.name)}
                        style={{
                          padding: '0.2rem 0.5rem',
                          borderRadius: '0.35rem',
                          border: '1px solid rgba(59, 130, 246, 0.25)',
                          background: 'rgba(59, 130, 246, 0.1)',
                          color: 'var(--accent-primary)',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        Ledger
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

        </div>
      )}

      {/* Fallback Party Ledger Modal */}
      {selectedParty && (
        <PartyLedgerModal
          accountCode={selectedParty.code}
          partyName={selectedParty.name}
          onClose={() => setSelectedParty(null)}
        />
      )}

    </div>
  );
};

export default SupplierDashboard;

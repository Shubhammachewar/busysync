/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { 
  Users, TrendingUp, Award, UserCheck, Search, Download, 
  AlertTriangle, Phone, MessageSquare, MapPin, DollarSign, 
  Calendar, Clock, ArrowUpRight, Layers, Filter, ShieldAlert, 
  CheckCircle2, X, ExternalLink, BarChart2, ChevronLeft, ChevronRight,
  Smartphone
} from 'lucide-react';
import toast from 'react-hot-toast';
import PartyLedgerModal from '../components/PartyLedgerModal';
import { useLedger } from '../contexts/LedgerContext';
import { useAuth } from '../contexts/AuthContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { downloadGoogleContactsCsv } from '../utils/googleContactsCsv';

const TIER_COLORS = {
  'VIP Platinum': { bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.3)', text: '#10b981', dot: '#10b981' },
  'Gold Regular': { bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.3)', text: '#f59e0b', dot: '#f59e0b' },
  'Silver Regular': { bg: 'rgba(99, 102, 241, 0.12)', border: 'rgba(99, 102, 241, 0.3)', text: '#6366f1', dot: '#6366f1' },
  'New / Growing': { bg: 'rgba(6, 182, 212, 0.12)', border: 'rgba(6, 182, 212, 0.3)', text: '#06b6d4', dot: '#06b6d4' },
  'At-Risk (Slipping)': { bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.3)', text: '#ef4444', dot: '#ef4444' },
  'Dormant': { bg: 'rgba(148, 163, 184, 0.12)', border: 'rgba(148, 163, 184, 0.3)', text: '#94a3b8', dot: '#94a3b8' },
  'Cash Counter': { bg: 'rgba(100, 116, 139, 0.12)', border: 'rgba(100, 116, 139, 0.3)', text: '#64748b', dot: '#64748b' }
};

const CustomerDashboard = () => {
  const { selectedCompany } = useAuth();
  const { openPartyLedger } = useLedger();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedParty, setSelectedParty] = useState(null);
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'directory' | 'atRisk' | 'townwise'
  
  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTier, setSelectedTier] = useState('ALL');
  const [selectedBalanceFilter, setSelectedBalanceFilter] = useState('ALL'); // 'ALL' | 'DUE' | 'ZERO'
  const [selectedTown, setSelectedTown] = useState('ALL');
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 100;

  useEffect(() => {
    fetchCustomerData();
  }, []);

  function fetchCustomerData() {
    setLoading(true);
    const selectedFyId = localStorage.getItem('selectedFyId');
    let url = `/api/dashboards/customers`;
    if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
      url += `?financialYearId=${selectedFyId}`;
    }

    fetch(url)
      .then(r => r.json())
      .then(result => { setData(result); })
      .catch(() => { setData(null); })
      .finally(() => setLoading(false));
  }

  // Reset pagination when search or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedTier, selectedBalanceFilter, selectedTown, activeTab]);

  const { hideSaleNumbers, hideAllNumbers } = usePrivacy();

  const fmt  = v => (hideSaleNumbers || hideAllNumbers) ? '₹ ••••••' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtN = v => (hideSaleNumbers || hideAllNumbers) ? '••••' : new Intl.NumberFormat('en-IN').format(v || 0);
  const fmtD = d => d ? new Date(d).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A';

  // Extract clean town list for dropdown
  const uniqueTowns = useMemo(() => {
    if (!data?.topTowns) return [];
    return data.topTowns.map(t => t.town).filter(t => t && t !== 'Local / Other');
  }, [data?.topTowns]);

  // Filtered Customer Directory
  const filteredDirectory = useMemo(() => {
    let list = data?.customerDirectory || [];
    
    // Tier filter
    if (selectedTier !== 'ALL') {
      list = list.filter(c => c.rfmTier === selectedTier);
    }

    // Balance filter
    if (selectedBalanceFilter === 'DUE') {
      list = list.filter(c => (c.outstanding || 0) > 0);
    } else if (selectedBalanceFilter === 'ZERO') {
      list = list.filter(c => (c.outstanding || 0) <= 0);
    }

    // Town filter
    if (selectedTown !== 'ALL') {
      list = list.filter(c => c.town === selectedTown);
    }

    // Search query
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      list = list.filter(c => 
        (c.name || '').toLowerCase().includes(q) ||
        (c.mobileNo || '').includes(q) ||
        (c.address || '').toLowerCase().includes(q) ||
        (c.town || '').toLowerCase().includes(q) ||
        String(c.accountCode || '').includes(q)
      );
    }

    return list;
  }, [data?.customerDirectory, selectedTier, selectedBalanceFilter, selectedTown, searchTerm]);

  // Paginated records
  const totalPages = Math.ceil(filteredDirectory.length / pageSize) || 1;
  const paginatedDirectory = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredDirectory.slice(start, start + pageSize);
  }, [filteredDirectory, currentPage, pageSize]);

  // Aggregate Totals for Filtered Directory
  const directoryTotals = useMemo(() => {
    return filteredDirectory.reduce((acc, c) => {
      acc.sales += (c.totalSales || 0);
      acc.outstanding += (c.outstanding || 0);
      acc.invoices += (c.invoiceCount || 0);
      return acc;
    }, { sales: 0, outstanding: 0, invoices: 0 });
  }, [filteredDirectory]);

  // WhatsApp helper
  const openWhatsAppMessage = (mobile, name, customMsg) => {
    if (!mobile) return;
    const cleanMobile = String(mobile).replace(/\D/g, '');
    const mobileWithCode = cleanMobile.length === 10 ? `91${cleanMobile}` : cleanMobile;
    const defaultMsg = `Dear ${name || 'Customer'},\n\nGreetings from our team! We noticed you haven't visited us recently. We have received fresh inventory and special offers. Would you like us to share our latest product updates?\n\nThank you!`;
    const message = encodeURIComponent(customMsg || defaultMsg);
    window.open(`https://wa.me/${mobileWithCode}?text=${message}`, '_blank');
  };

  // CSV Export Handlers
  const exportDirectoryCsv = () => {
    if (filteredDirectory.length === 0) return;
    const headers = ['Sr No', 'Customer Name', 'Customer ID', 'Town / Station', 'Mobile', 'Recency (Days Inactive)', 'RFM Tier', 'Outstanding Dues (INR)', 'Lifetime Sales (INR)', 'Sales Share %', 'Invoices Count'];
    const rows = filteredDirectory.map((c, idx) => [
      idx + 1,
      `"${(c.name || '').replace(/"/g, '""')}"`,
      `"${c.accountCode || ''}"`,
      `"${(c.town || '').replace(/"/g, '""')}"`,
      `"${c.mobileNo || ''}"`,
      c.daysSinceLastPurchase === 999 ? 'No Purchase' : c.daysSinceLastPurchase,
      `"${c.rfmTier || ''}"`,
      c.outstanding || 0,
      c.totalSales || 0,
      c.percentage || 0,
      c.invoiceCount || 0
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.href = encodedUri;
    link.download = `customer_directory_register_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportAtRiskCsv = () => {
    const atRiskList = data?.atRiskCustomers || [];
    if (atRiskList.length === 0) return;
    const headers = ['Sr No', 'At-Risk Customer Name', 'Town', 'Mobile', 'Days Since Last Order', 'Historical Spend (INR)', 'Outstanding Dues (INR)', 'Invoices Count'];
    const rows = atRiskList.map((c, idx) => [
      idx + 1,
      `"${(c.name || '').replace(/"/g, '""')}"`,
      `"${(c.town || '').replace(/"/g, '""')}"`,
      `"${c.mobileNo || ''}"`,
      c.daysSinceLastPurchase,
      c.totalSales || 0,
      c.outstanding || 0,
      c.invoiceCount || 0
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.href = encodedUri;
    link.download = `at_risk_customers_retention_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportTownsCsv = () => {
    const towns = data?.topTowns || [];
    if (towns.length === 0) return;
    const headers = ['Sr No', 'Town / Station', 'Active Customers Count', 'Total Sales Revenue (INR)', 'Outstanding Receivables (INR)'];
    const rows = towns.map((t, idx) => [
      idx + 1,
      `"${(t.town || '').replace(/"/g, '""')}"`,
      t.count || 0,
      t.revenue || 0,
      t.outstanding || 0
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.href = encodedUri;
    link.download = `townwise_customer_distribution_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportGoogleContactsCsv = () => {
    try {
      const targetList = activeTab === 'atRisk' 
        ? (data?.atRiskCustomers || []) 
        : filteredDirectory;

      if (!targetList || targetList.length === 0) {
        toast.error('No customer records available to export.');
        return;
      }

      const res = downloadGoogleContactsCsv(targetList, 'google_contacts_customers', {
        shopName: selectedCompany?.name || 'Customer',
        groupLabel: activeTab === 'atRisk' ? 'At-Risk Customers' : 'BusySync Customers',
        includeTownInName: true
      });

      toast.success(`✅ Downloaded ${res.exported} contacts in official Google Contacts format!`);
    } catch (err) {
      toast.error(`❌ Export failed: ${err.message}`);
    }
  };

  if (loading && !data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '1rem' }}>
        <div className="loader" style={{ width: 40, height: 40, borderWidth: '3px' }} />
        <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
          Analyzing 3,700+ customer records, RFM segments &amp; outstanding dues…
        </span>
      </div>
    </div>
  );

  if (!data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ padding: '1.5rem', borderRadius: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: 'var(--accent-danger)', margin: '2rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <AlertTriangle size={24} />
        <div>
          <h4 style={{ margin: 0, fontWeight: 600 }}>Failed to Load Customer Intelligence</h4>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem' }}>Unable to retrieve customer directory data from the server.</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* ── Page Header ── */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Users size={26} color="var(--accent-primary)" />
            Customer Summary &amp; Directory
          </h1>
          <p className="page-subtitle">All customer accounts, regular vs inactive customers, credit dues, and follow-up actions.</p>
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
              onClick={() => setActiveTab('directory')}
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
                background: activeTab === 'directory' ? 'linear-gradient(135deg, #3b82f6, #1d4ed8)' : 'transparent',
                color: activeTab === 'directory' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <Users size={14} /> Customer Register
            </button>

            <button
              onClick={() => setActiveTab('atRisk')}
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
                background: activeTab === 'atRisk' ? 'linear-gradient(135deg, #ef4444, #b91c1c)' : 'transparent',
                color: activeTab === 'atRisk' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <ShieldAlert size={14} /> At-Risk &amp; Churn
              {data.kpis?.atRiskCount > 0 && (
                <span style={{
                  background: activeTab === 'atRisk' ? '#ffffff' : 'var(--accent-danger)',
                  color: activeTab === 'atRisk' ? '#b91c1c' : '#ffffff',
                  fontSize: '0.68rem',
                  padding: '0.1rem 0.4rem',
                  borderRadius: '1rem',
                  fontWeight: 700
                }}>
                  {data.kpis.atRiskCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('townwise')}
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
                background: activeTab === 'townwise' ? 'linear-gradient(135deg, #8b5cf6, #6d28d9)' : 'transparent',
                color: activeTab === 'townwise' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <MapPin size={14} /> Station / Townwise
            </button>
          </div>

          {/* Google Contacts CSV Export Button */}
          <button
            onClick={exportGoogleContactsCsv}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              background: 'linear-gradient(135deg, #047857 0%, #059669 100%)',
              color: '#ffffff',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.25)',
              transition: 'all 0.15s ease'
            }}
            title="Download Google Contacts compatible CSV ready to upload on contacts.google.com"
          >
            <Smartphone size={14} /> Google Contacts CSV
          </button>

          {/* 1-Click CSV Export Button */}
          <button
            onClick={() => {
              if (activeTab === 'atRisk') exportAtRiskCsv();
              else if (activeTab === 'townwise') exportTownsCsv();
              else exportDirectoryCsv();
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
            
            {/* Card 1: Total Active Customers */}
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
              <div className="stat-icon blue"><Users size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">Active Billed Customers</span>
                <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{fmtN(data.kpis.totalActiveCustomers)}</span>
                <span className="stat-meta">Across {fmtN(data.kpis.directorySize)} Total Master Accounts</span>
              </div>
            </div>

            {/* Card 2: Total Revenue */}
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
              <div className="stat-icon green"><TrendingUp size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">Total Customer Revenue</span>
                <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{fmt(data.kpis.totalRevenue)}</span>
                <span className="stat-meta positive">Avg: {fmt(data.kpis.avgRevenue)} / Account</span>
              </div>
            </div>

            {/* Card 3: At-Risk Churn Revenue */}
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
              <div className="stat-icon red"><ShieldAlert size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">At-Risk Revenue (60–180d)</span>
                <span className="stat-value" style={{ color: 'var(--accent-danger)' }}>{fmt(data.kpis.atRiskRevenue)}</span>
                <span className="stat-meta warning">{data.kpis.atRiskCount} High-Value Accounts Inactive</span>
              </div>
            </div>

            {/* Card 4: Total Outstanding Receivables */}
            <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
              <div className="stat-icon amber"><DollarSign size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">Outstanding Receivables</span>
                <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>{fmt(data.kpis.totalOutstandingReceivables)}</span>
                <span className="stat-meta">Current Customer Balance Dues</span>
              </div>
            </div>

            {/* Card 5: High-Tier Champions */}
            <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6' }}>
              <div className="stat-icon purple"><Award size={22} /></div>
              <div className="stat-body">
                <span className="stat-label">VIP &amp; Gold Customers</span>
                <span className="stat-value" style={{ color: '#8b5cf6' }}>{(data.kpis.vipCount || 0) + (data.kpis.goldCount || 0)}</span>
                <span className="stat-meta">{data.kpis.vipCount} Platinum VIP | {data.kpis.goldCount} Gold</span>
              </div>
            </div>

          </div>

          {/* Charts Row: Top Customers & RFM Distribution */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
            
            {/* Top 10 Customers By Lifetime Revenue */}
            <div className="content-card">
              <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Award size={18} color="var(--accent-primary)" />
                  Top 10 Customers By Sales Revenue
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Click bar to open ledger</span>
              </div>
              <div style={{ padding: '1.5rem', height: 350 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.topCustomers} layout="vertical" margin={{ left: 50, right: 30, top: 10, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border)" horizontal={false} />
                    <XAxis type="number" stroke="var(--text-tertiary)" tickFormatter={v => hideSaleNumbers ? '••••' : `₹${(v/100000).toFixed(1)}L`} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" stroke="var(--text-tertiary)" width={140} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
                    <Tooltip formatter={fmt} contentStyle={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--glass-border)', borderRadius: 8, color: 'var(--text-primary)' }} />
                    <Bar 
                      name="Total Revenue" 
                      dataKey="totalSales" 
                      fill="var(--accent-primary)" 
                      radius={[0, 4, 4, 0]}
                      onClick={(entry) => openPartyLedger && openPartyLedger(entry.accountCode, entry.name)}
                      cursor="pointer"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* RFM Customer Lifecycle Tiers */}
            <div className="content-card">
              <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Layers size={18} color="#8b5cf6" />
                  RFM Lifecycle &amp; Customer Segmentation
                </h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Recency &amp; Spend Distribution</span>
              </div>
              
              <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {(data.rfmDistribution || []).map((seg) => {
                  const cfg = TIER_COLORS[seg.tier] || TIER_COLORS['Silver Regular'];
                  const totalRev = data.kpis?.totalRevenue || 1;
                  const revPct = Math.round((seg.revenue / totalRev) * 100);
                  return (
                    <div 
                      key={seg.tier} 
                      onClick={() => {
                        setSelectedTier(seg.tier);
                        setActiveTab('directory');
                      }}
                      style={{
                        padding: '0.75rem 1rem',
                        borderRadius: '0.6rem',
                        background: 'var(--bg-secondary)',
                        border: `1px solid ${cfg.border}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                      title="Click to view all customers in this tier"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ width: 10, height: 10, borderRadius: '50%', background: cfg.dot }} />
                        <div>
                          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>{seg.tier}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{fmtN(seg.count)} accounts ({revPct}% revenue)</div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: cfg.text }}>{fmt(seg.revenue)}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Filter &rarr;</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>

          {/* Quick Action Station & Top Towns */}
          <div className="content-card">
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <MapPin size={18} color="var(--accent-primary)" />
                Top Sourcing Stations &amp; Town Concentration
              </h3>
              <button 
                onClick={() => setActiveTab('townwise')} 
                style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.2rem' }}
              >
                View All Stations &rarr;
              </button>
            </div>
            
            <div style={{ padding: '1.25rem 1.5rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
              {(data.topTowns || []).slice(0, 8).map((t, idx) => (
                <div 
                  key={t.town}
                  onClick={() => {
                    setSelectedTown(t.town);
                    setActiveTab('directory');
                  }}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '0.6rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Rank #{idx + 1}</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0.2rem 0' }}>{t.town}</div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-primary)' }}>{fmt(t.revenue)}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                    {t.count} accounts | Dues: {fmt(t.outstanding)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* ─── TAB: DIRECTORY REGISTER ─────────────────────────────────────────── */}
      {activeTab === 'directory' && (
        <div className="content-card">
          
          {/* Header & Stats Banner */}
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
                <Users size={20} color="var(--accent-primary)" />
                Master Customer Register &amp; Directory
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Search and audit customer accounts by name, station, mobile, outstanding balances, recency, and RFM status.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ 
                padding: '0.4rem 0.85rem', 
                borderRadius: '0.5rem', 
                background: 'rgba(59, 130, 246, 0.12)', 
                border: '1px solid rgba(59, 130, 246, 0.25)', 
                color: 'var(--accent-primary)',
                fontSize: '0.82rem',
                fontWeight: 600
              }}>
                Sales: {fmt(directoryTotals.sales)}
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
                Receivables: {fmt(directoryTotals.outstanding)}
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
                  placeholder="Search customer, mobile, town…" 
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

              {/* Tier Filter */}
              <select
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value)}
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
                <option value="ALL">All RFM Tiers</option>
                <option value="VIP Platinum">VIP Platinum</option>
                <option value="Gold Regular">Gold Regular</option>
                <option value="Silver Regular">Silver Regular</option>
                <option value="New / Growing">New / Growing</option>
                <option value="At-Risk (Slipping)">At-Risk (Slipping)</option>
                <option value="Dormant">Dormant</option>
              </select>

              {/* Balance Filter */}
              <select
                value={selectedBalanceFilter}
                onChange={(e) => setSelectedBalanceFilter(e.target.value)}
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
                <option value="ALL">All Balances</option>
                <option value="DUE">With Dues (&gt; ₹0)</option>
                <option value="ZERO">Zero / Advance</option>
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
                  <option value="ALL">All Towns</option>
                  {uniqueTowns.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              )}

              {(selectedTier !== 'ALL' || selectedBalanceFilter !== 'ALL' || selectedTown !== 'ALL' || searchTerm) && (
                <button
                  onClick={() => {
                    setSelectedTier('ALL');
                    setSelectedBalanceFilter('ALL');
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
              Showing <strong>{filteredDirectory.length}</strong> matching customers
            </div>

          </div>

          {/* Directory Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '200px' }}>Customer Name</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Town / Station</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Mobile</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Recency</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Lifecycle Tier</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Lifetime Sales</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Share %</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDirectory.length === 0 ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      No matching customer accounts found with current filters.
                    </td>
                  </tr>
                ) : (
                  paginatedDirectory.map((c, idx) => {
                    const overallIdx = (currentPage - 1) * pageSize + idx + 1;
                    const tierCfg = TIER_COLORS[c.rfmTier] || TIER_COLORS['Silver Regular'];
                    const isOverdue = c.outstanding > 0 && c.overdueDays > 45;
                    return (
                      <tr key={c.accountCode || overallIdx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                          {overallIdx}
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem' }}>
                          <div 
                            onClick={() => openPartyLedger && openPartyLedger(c.accountCode, c.name)}
                            style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', cursor: 'pointer' }}
                            title="Click to view Customer Movement Ledger"
                          >
                            {c.name}
                          </div>
                          {c.accountType === 'Registered Account' && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                              Registered Account
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {c.town || 'Local / Other'}
                        </td>
                        <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.78rem' }}>
                          {c.mobileNo ? (
                            <span 
                              onClick={() => openWhatsAppMessage(c.mobileNo, c.name)}
                              style={{ color: '#10b981', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: 500 }}
                              title="Click to WhatsApp customer"
                            >
                              <Phone size={12} /> {c.mobileNo}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-tertiary)' }}>—</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem', fontSize: '0.74rem' }}>
                          {c.daysSinceLastPurchase === 999 ? (
                            <span style={{ color: 'var(--text-tertiary)' }}>Never</span>
                          ) : (
                            <span style={{
                              padding: '0.15rem 0.45rem',
                              borderRadius: '0.35rem',
                              background: c.daysSinceLastPurchase <= 30 ? 'rgba(16, 185, 129, 0.1)' : c.daysSinceLastPurchase <= 90 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                              color: c.daysSinceLastPurchase <= 30 ? '#10b981' : c.daysSinceLastPurchase <= 90 ? '#f59e0b' : '#ef4444',
                              fontWeight: 600
                            }}>
                              {c.daysSinceLastPurchase}d ago
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                          <span style={{
                            padding: '0.2rem 0.55rem',
                            borderRadius: '0.4rem',
                            background: tierCfg.bg,
                            border: `1px solid ${tierCfg.border}`,
                            color: tierCfg.text,
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            whiteSpace: 'nowrap'
                          }}>
                            {c.rfmTier}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                          {fmt(c.totalSales)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                          {c.percentage}%
                        </td>
                        <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                          <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                            <button
                              onClick={() => openPartyLedger && openPartyLedger(c.accountCode, c.name)}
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
                            {c.mobileNo && (
                              <button
                                onClick={() => openWhatsAppMessage(c.mobileNo, c.name)}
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
                    );
                  })
                )}
              </tbody>
              {filteredDirectory.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                    <td colSpan="6" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                      Grand Register Total ({filteredDirectory.length} accounts)
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.75rem', color: 'var(--accent-danger)', fontSize: '0.9rem' }}>
                      {fmt(directoryTotals.outstanding)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: 'var(--accent-primary)', fontSize: '0.94rem' }}>
                      {fmt(directoryTotals.sales)}
                    </td>
                    <td colSpan="2" style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      —
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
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
                Showing <strong>{(currentPage - 1) * pageSize + 1}</strong> to <strong>{Math.min(currentPage * pageSize, filteredDirectory.length)}</strong> of <strong>{fmtN(filteredDirectory.length)}</strong> entries
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button 
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '0.4rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)',
                    color: currentPage === 1 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                    cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.2rem'
                  }}
                >
                  <ChevronLeft size={14} /> Previous
                </button>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0 0.4rem', fontWeight: 500 }}>
                  Page {currentPage} of {totalPages}
                </span>
                <button 
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '0.4rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)',
                    color: currentPage === totalPages ? 'var(--text-tertiary)' : 'var(--text-primary)',
                    cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.2rem'
                  }}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ─── TAB: AT-RISK & CHURN ACTION CENTER ───────────────────────────────── */}
      {activeTab === 'atRisk' && (
        <div className="content-card">
          
          {/* Urgent Churn Alert Banner */}
          <div style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid var(--glass-border)',
            background: 'linear-gradient(90deg, rgba(239, 68, 68, 0.12), transparent)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-danger)' }}>
                <ShieldAlert size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--accent-danger)', margin: 0 }}>
                  Revenue Protection: At-Risk &amp; Slipping Accounts
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  High-value customers who spent heavily in the past but have placed <strong>zero orders in the last 60 to 180 days</strong>.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <div style={{
                padding: '0.45rem 0.95rem',
                borderRadius: '0.5rem',
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: 'var(--accent-danger)',
                fontWeight: 700,
                fontSize: '0.88rem'
              }}>
                {data.kpis?.atRiskCount} Accounts | {fmt(data.kpis?.atRiskRevenue)} Revenue at Stake
              </div>
            </div>
          </div>

          {/* At-Risk Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '200px' }}>Customer Name</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Town</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Contact Mobile</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-danger)' }}>Days Inactive</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Outstanding Dues</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Historical Revenue</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Re-Engagement Action</th>
                </tr>
              </thead>
              <tbody>
                {(data.atRiskCustomers || []).length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
                      <CheckCircle2 size={32} color="#10b981" style={{ margin: '0 auto 0.5rem auto' }} />
                      <div>No at-risk accounts detected. All high-value customers have purchased recently!</div>
                    </td>
                  </tr>
                ) : (
                  (data.atRiskCustomers || []).map((c, idx) => (
                    <tr key={c.accountCode || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                        {idx + 1}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem' }}>
                        <div 
                          onClick={() => openPartyLedger && openPartyLedger(c.accountCode, c.name)}
                          style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', cursor: 'pointer' }}
                          title="Click to view Customer Ledger"
                        >
                          {c.name}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                          Last Purchase: {fmtD(c.lastPurchaseDate)}
                        </div>
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {c.town || 'Local / Other'}
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.78rem' }}>
                        {c.mobileNo || <span style={{ color: 'var(--text-tertiary)' }}>—</span>}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.4rem',
                          background: 'rgba(239, 68, 68, 0.12)',
                          color: '#ef4444',
                          fontWeight: 700,
                          fontSize: '0.76rem'
                        }}>
                          {c.daysSinceLastPurchase} days inactive
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.84rem' }}>
                        {c.outstanding > 0 ? (
                          <span style={{ fontWeight: 600, color: 'var(--accent-danger)' }}>{fmt(c.outstanding)}</span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>₹0</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                        {fmt(c.totalSales)}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                          <button
                            onClick={() => openPartyLedger && openPartyLedger(c.accountCode, c.name)}
                            style={{
                              padding: '0.25rem 0.6rem',
                              borderRadius: '0.35rem',
                              border: '1px solid rgba(59, 130, 246, 0.25)',
                              background: 'rgba(59, 130, 246, 0.1)',
                              color: 'var(--accent-primary)',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            Ledger
                          </button>
                          {c.mobileNo && (
                            <button
                              onClick={() => openWhatsAppMessage(
                                c.mobileNo, 
                                c.name, 
                                `Dear ${c.name},\n\nGreetings from our team! We noticed you haven't visited us in over ${c.daysSinceLastPurchase} days. We have fresh inventory and special offers ready for you. Would you like to review our catalog?`
                              )}
                              style={{
                                padding: '0.25rem 0.6rem',
                                borderRadius: '0.35rem',
                                border: '1px solid rgba(16, 185, 129, 0.25)',
                                background: 'rgba(16, 185, 129, 0.1)',
                                color: '#10b981',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                              title="Re-engage via WhatsApp"
                            >
                              <MessageSquare size={12} /> WhatsApp
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

        </div>
      )}

      {/* ─── TAB: STATION / TOWNWISE BREAKDOWN ─────────────────────────────────── */}
      {activeTab === 'townwise' && (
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
                <MapPin size={20} color="#8b5cf6" />
                Station &amp; Town Geographic Distribution
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Regional concentration of customer accounts, billed revenue, and current credit receivables.
              </p>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '50px', textAlign: 'center', padding: '0.7rem 0.5rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '180px' }}>Town / Station</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Customer Accounts</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Total Sales Revenue</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-danger)' }}>Outstanding Receivables</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {(data.topTowns || []).map((t, idx) => (
                  <tr key={t.town || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                    <td style={{ textAlign: 'center', padding: '0.65rem 0.5rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '0.65rem 0.75rem', fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <MapPin size={14} color="#8b5cf6" />
                        {t.town}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {fmtN(t.count)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                      {fmt(t.revenue)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.65rem 0.75rem', fontSize: '0.84rem', color: t.outstanding > 0 ? 'var(--accent-danger)' : 'var(--text-tertiary)', fontWeight: 600 }}>
                      {t.outstanding > 0 ? fmt(t.outstanding) : '₹0'}
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                      <button
                        onClick={() => {
                          setSelectedTown(t.town);
                          setActiveTab('directory');
                        }}
                        style={{
                          padding: '0.2rem 0.5rem',
                          borderRadius: '0.35rem',
                          border: '1px solid var(--glass-border)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.74rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        View {t.count} Customers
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

export default CustomerDashboard;

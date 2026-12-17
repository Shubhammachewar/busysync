/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import {
  TrendingUp, TrendingDown, DollarSign, Package, Layers, Users,
  AlertTriangle, Download, Send, Search, Filter, ArrowUpDown,
  RefreshCw, CheckCircle, Clock, PieChart, ShieldAlert, ChevronRight, X
} from 'lucide-react';
import toast from 'react-hot-toast';

const PERIODS = [
  { key: 'TODAY', label: 'Today' },
  { key: '7D', label: 'Last 7 Days' },
  { key: '30D', label: 'Last 30 Days' },
  { key: 'THIS_YEAR', label: 'This FY' },
  { key: 'ALL', label: 'All Time' }
];

const MARGIN_TIERS = [
  { key: 'ALL', label: 'All Tiers' },
  { key: 'HIGH', label: '🟢 High (>25%)' },
  { key: 'HEALTHY', label: '🟡 Healthy (12-25%)' },
  { key: 'THIN', label: '🟠 Thin (0-12%)' },
  { key: 'NEGATIVE', label: '🔴 Negative / Loss' }
];

const CUSTOMER_TIERS = [
  { key: 'ALL', label: 'All Customers' },
  { key: 'ELITE_VIP', label: '🏆 Elite VIP (>₹25k Profit, Low Debt)' },
  { key: 'GROWTH', label: '🥈 Growth' },
  { key: 'CAPITAL_TRAP', label: '⚠️ Capital Trap (High Debt/Profit)' }
];

const ProfitabilityDashboard = () => {
  const { selectedCompany } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.companyCode || '';
  const [activeTab, setActiveTab] = useState('products'); // 'products' | 'categories' | 'customers' | 'dead_stock'
  const [period, setPeriod] = useState('THIS_YEAR');

  // Product Filters
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedMarginTier, setSelectedMarginTier] = useState('ALL');
  const [productSortBy, setProductSortBy] = useState('profit');
  const [productSortOrder, setProductSortOrder] = useState('desc');

  // Customer Filters
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerTier, setSelectedCustomerTier] = useState('ALL');

  // Dead Stock Filters
  const [deadStockDays, setDeadStockDays] = useState(90);

  // Digest Modal
  const [isDigestOpen, setIsDigestOpen] = useState(false);
  const [digestText, setDigestText] = useState('');
  const [digestPhone, setDigestPhone] = useState('');
  const [isSendingDigest, setIsSendingDigest] = useState(false);

  // Export Loading
  const [isExporting, setIsExporting] = useState(false);

  // Compute Date Boundaries based on Period
  const dateParams = useMemo(() => {
    const now = new Date();
    if (period === 'TODAY') {
      const todayStr = now.toISOString().slice(0, 10);
      return `startDate=${todayStr}&endDate=${todayStr}`;
    }
    if (period === '7D') {
      const d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      return `startDate=${d.toISOString().slice(0, 10)}&endDate=${now.toISOString().slice(0, 10)}`;
    }
    if (period === '30D') {
      const d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return `startDate=${d.toISOString().slice(0, 10)}&endDate=${now.toISOString().slice(0, 10)}`;
    }
    if (period === 'ALL') {
      return 'financialYearId=ALL';
    }
    return ''; // Default active FY
  }, [period]);

  const authToken = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
  const authHeaders = authToken ? { Authorization: `Bearer ${authToken}` } : {};

  // 1. Fetch Executive KPI Summary
  const { data: summaryData, isLoading: isSummaryLoading, refetch: refetchSummary } = useQuery({
    queryKey: ['profitability-summary', companyKey, dateParams],
    queryFn: async () => {
      const compParam = companyKey ? `&companyId=${encodeURIComponent(companyKey)}` : '';
      const res = await fetch(`/api/dashboards/profitability/summary?${dateParams}${compParam}`, {
        headers: authHeaders
      });
      const json = await res.json();
      return json.data || {};
    }
  });

  // 2. Fetch Products Profitability
  const { data: productsData, isLoading: isProductsLoading } = useQuery({
    queryKey: ['profitability-products', companyKey, dateParams, productSearch, selectedCategory, selectedMarginTier, productSortBy, productSortOrder],
    queryFn: async () => {
      const params = new URLSearchParams({
        search: productSearch,
        category: selectedCategory,
        marginTier: selectedMarginTier,
        sortBy: productSortBy,
        sortOrder: productSortOrder,
        limit: 100
      });
      if (companyKey) params.set('companyId', companyKey);
      if (dateParams) {
        dateParams.split('&').forEach(p => {
          const [k, v] = p.split('=');
          if (k && v) params.set(k, v);
        });
      }
      const res = await fetch(`/api/dashboards/profitability/products?${params.toString()}`, {
        headers: authHeaders
      });
      return await res.json();
    },
    enabled: activeTab === 'products' || activeTab === 'categories'
  });

  // 3. Fetch Categories Matrix
  const { data: categoriesData, isLoading: isCategoriesLoading } = useQuery({
    queryKey: ['profitability-categories', companyKey, dateParams],
    queryFn: async () => {
      const compParam = companyKey ? `&companyId=${encodeURIComponent(companyKey)}` : '';
      const res = await fetch(`/api/dashboards/profitability/categories?${dateParams}${compParam}`, {
        headers: authHeaders
      });
      return await res.json();
    },
    enabled: activeTab === 'categories'
  });

  // 4. Fetch Customers LTV
  const { data: customersData, isLoading: isCustomersLoading } = useQuery({
    queryKey: ['profitability-customers', companyKey, dateParams, customerSearch, selectedCustomerTier],
    queryFn: async () => {
      const params = new URLSearchParams({
        search: customerSearch,
        tier: selectedCustomerTier,
        limit: 100
      });
      if (companyKey) params.set('companyId', companyKey);
      if (dateParams) {
        dateParams.split('&').forEach(p => {
          const [k, v] = p.split('=');
          if (k && v) params.set(k, v);
        });
      }
      const res = await fetch(`/api/dashboards/profitability/customers?${params.toString()}`, {
        headers: authHeaders
      });
      return await res.json();
    },
    enabled: activeTab === 'customers'
  });

  // 5. Fetch Dead Stock Bleed
  const { data: deadStockData, isLoading: isDeadStockLoading } = useQuery({
    queryKey: ['profitability-dead-stock', companyKey, deadStockDays],
    queryFn: async () => {
      const compParam = companyKey ? `&companyId=${encodeURIComponent(companyKey)}` : '';
      const res = await fetch(`/api/dashboards/profitability/dead-stock?thresholdDays=${deadStockDays}&limit=100${compParam}`, {
        headers: authHeaders
      });
      const json = await res.json();
      return json.data || {};
    },
    enabled: activeTab === 'dead_stock'
  });

  // Handle Excel Export
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      toast.loading('Generating 5-Sheet Excel Intelligence Workbook...', { id: 'export-profit' });
      const res = await fetch(`/api/dashboards/profitability/export-excel?${dateParams}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (!res.ok) throw new Error('Failed to generate Excel report');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BusySync_Profitability_Intelligence_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast.success('Excel Workbook downloaded successfully!', { id: 'export-profit' });
    } catch (err) {
      toast.error(`Export failed: ${err.message}`, { id: 'export-profit' });
    } finally {
      setIsExporting(false);
    }
  };

  // Open WhatsApp Digest Preview
  const handleOpenDigest = async () => {
    try {
      toast.loading('Compiling WhatsApp Profitability Digest...', { id: 'wa-digest' });
      const res = await fetch(`/api/dashboards/profitability/whatsapp-digest?${dateParams}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ previewOnly: true })
      });
      const data = await res.json();
      toast.dismiss('wa-digest');
      setDigestText(data.preview || '');
      setIsDigestOpen(true);
    } catch (err) {
      toast.error('Failed to compile digest: ' + err.message, { id: 'wa-digest' });
    }
  };

  // Send WhatsApp Digest
  const handleSendDigest = async () => {
    if (!digestPhone || digestPhone.replace(/[^0-9]/g, '').length < 10) {
      toast.error('Please enter a valid 10-digit mobile number');
      return;
    }
    try {
      setIsSendingDigest(true);
      const res = await fetch(`/api/dashboards/profitability/whatsapp-digest?${dateParams}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ phoneNumber: digestPhone })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Digest sent to WhatsApp!');
        setIsDigestOpen(false);
      } else {
        toast.error(data.error || 'Failed to dispatch WhatsApp digest');
      }
    } catch (err) {
      toast.error('Dispatch error: ' + err.message);
    } finally {
      setIsSendingDigest(false);
    }
  };

  const summary = summaryData || {};
  const isGrossProfitable = (summary.grossProfit || 0) >= 0;

  // Category list extracted for filter dropdown
  const categoryOptions = useMemo(() => {
    const list = new Set();
    (productsData?.items || []).forEach(p => {
      if (p.category) list.add(p.category);
    });
    return Array.from(list).sort();
  }, [productsData]);

  return (
    <div className="page-wrapper animate-fade-in" style={{ padding: '1.25rem' }}>

      {/* ── Page Header & Action Controls ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem',
        marginBottom: '1.25rem'
      }}>
        <div>
          <h1 style={{
            margin: 0,
            fontSize: '1.45rem',
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            color: 'var(--text-primary)'
          }}>
            <TrendingUp size={24} color="#10b981" />
            Business Intelligence & Profitability Suite
          </h1>
          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
            Product gross margins, category contribution matrix, customer LTV, and dead capital bleed
          </p>
        </div>

        {/* Toolbar: Period Pills + Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          {/* Period Selector */}
          <div style={{
            display: 'inline-flex',
            padding: '0.2rem',
            borderRadius: '999px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)'
          }}>
            {PERIODS.map(p => (
              <button
                key={p.key}
                onClick={() => setPeriod(p.key)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '999px',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  border: 'none',
                  cursor: 'pointer',
                  background: period === p.key ? 'var(--accent-primary)' : 'transparent',
                  color: period === p.key ? '#ffffff' : 'var(--text-secondary)',
                  transition: 'all 0.2s ease'
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* WhatsApp Digest Button */}
          <button
            onClick={handleOpenDigest}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '0.5rem',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
              border: '1px solid #10b981',
              background: 'rgba(16, 185, 129, 0.1)',
              color: '#10b981'
            }}
          >
            <Send size={14} />
            <span>WhatsApp Digest</span>
          </button>

          {/* Export Excel Button */}
          <button
            onClick={handleExportExcel}
            disabled={isExporting}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.95rem',
              borderRadius: '0.5rem',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: isExporting ? 'not-allowed' : 'pointer',
              border: 'none',
              background: '#10b981',
              color: '#ffffff',
              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)'
            }}
          >
            <Download size={14} />
            <span>{isExporting ? 'Exporting...' : 'Export Full Excel'}</span>
          </button>
        </div>
      </div>

      {/* ── Executive Stat Cards ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '0.85rem',
        marginBottom: '1.25rem'
      }}>
        {/* Total Revenue */}
        <div style={{
          padding: '1rem',
          borderRadius: '0.75rem',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-tertiary)', fontSize: '0.74rem', fontWeight: 600 }}>
            <span>TOTAL SALES TURNOVER</span>
            <DollarSign size={15} color="#3b82f6" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.35rem' }}>
            ₹{(summary.revenue || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
            Across {Number(summary.totalItemsSold || 0).toLocaleString('en-IN')} units sold
          </div>
        </div>

        {/* Cost of Goods Sold */}
        <div style={{
          padding: '1rem',
          borderRadius: '0.75rem',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-tertiary)', fontSize: '0.74rem', fontWeight: 600 }}>
            <span>COST OF GOODS (COGS)</span>
            <Package size={15} color="#8b5cf6" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.35rem' }}>
            ₹{(summary.cogs || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
            Weighted average purchase cost
          </div>
        </div>

        {/* Gross Profit & Margin % */}
        <div style={{
          padding: '1rem',
          borderRadius: '0.75rem',
          background: isGrossProfitable ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
          border: `1px solid ${isGrossProfitable ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)'}`,
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: isGrossProfitable ? '#10b981' : '#ef4444', fontSize: '0.74rem', fontWeight: 700 }}>
            <span>NET GROSS PROFIT</span>
            <span style={{ padding: '0.1rem 0.4rem', borderRadius: '4px', background: isGrossProfitable ? '#10b981' : '#ef4444', color: '#fff', fontSize: '0.68rem' }}>
              {summary.grossMarginPct || 0}% Margin
            </span>
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: isGrossProfitable ? '#10b981' : '#ef4444', marginTop: '0.35rem' }}>
            ₹{(summary.grossProfit || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
            Markup: {summary.markupPct || 0}% over cost
          </div>
        </div>

        {/* Blocked Dead Capital */}
        <div style={{
          padding: '1rem',
          borderRadius: '0.75rem',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#f59e0b', fontSize: '0.74rem', fontWeight: 600 }}>
            <span>BLOCKED DEAD STOCK (&gt;90D)</span>
            <Clock size={15} color="#f59e0b" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.35rem' }}>
            ₹{(summary.deadCapitalValue || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#ef4444', marginTop: '0.2rem', fontWeight: 600 }}>
            Interest Bleed: ~₹{Math.round((summary.deadCapitalValue || 0) * 0.01).toLocaleString('en-IN')}/mo
          </div>
        </div>

        {/* Active Customer Reach */}
        <div style={{
          padding: '1rem',
          borderRadius: '0.75rem',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-tertiary)', fontSize: '0.74rem', fontWeight: 600 }}>
            <span>ACTIVE CUSTOMERS</span>
            <Users size={15} color="#06b6d4" />
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.35rem' }}>
            {summary.activeCustomersCount || 0}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
            Unique billing accounts in period
          </div>
        </div>
      </div>

      {/* ── Tabbed View Selector ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        borderBottom: '1px solid var(--border-subtle)',
        marginBottom: '1rem',
        flexWrap: 'wrap'
      }}>
        {[
          { key: 'products', label: '📦 Product Profitability', desc: 'Item-level margin & markup' },
          { key: 'categories', label: '🏷️ Category Matrix', desc: '4-Quadrant strategic contribution' },
          { key: 'customers', label: '👥 Customer Profit & LTV', desc: 'True profit vs debt ratio' },
          { key: 'dead_stock', label: '⏳ Dead Capital Bleed', desc: 'Holding costs & liquidation' }
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            style={{
              padding: '0.65rem 1.1rem',
              border: 'none',
              background: 'none',
              cursor: 'pointer',
              fontSize: '0.85rem',
              fontWeight: activeTab === t.key ? 700 : 500,
              color: activeTab === t.key ? 'var(--accent-primary)' : 'var(--text-tertiary)',
              borderBottom: `2px solid ${activeTab === t.key ? 'var(--accent-primary)' : 'transparent'}`,
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* TAB 1: PRODUCT PROFITABILITY & MARGIN MATRIX                           */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'products' && (
        <div style={{ background: 'var(--bg-secondary)', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>

          {/* Filters Bar */}
          <div style={{
            padding: '0.85rem 1rem',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.65rem',
            background: 'var(--bg-primary)'
          }}>
            {/* Search */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '220px', maxWidth: '380px' }}>
              <div style={{
                position: 'relative',
                width: '100%'
              }}>
                <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search SKU, Product Name, Brand..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.4rem 0.65rem 0.4rem 2rem',
                    borderRadius: '0.45rem',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem'
                  }}
                />
              </div>
            </div>

            {/* Category Dropdown */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                style={{
                  padding: '0.4rem 0.75rem',
                  borderRadius: '0.45rem',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 600
                }}
              >
                <option value="ALL">All Categories</option>
                {categoryOptions.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              {/* Margin Tier Pills */}
              <select
                value={selectedMarginTier}
                onChange={(e) => setSelectedMarginTier(e.target.value)}
                style={{
                  padding: '0.4rem 0.75rem',
                  borderRadius: '0.45rem',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 600
                }}
              >
                {MARGIN_TIERS.map(t => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>

              {/* Sort selector */}
              <select
                value={productSortBy}
                onChange={(e) => setProductSortBy(e.target.value)}
                style={{
                  padding: '0.4rem 0.75rem',
                  borderRadius: '0.45rem',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem'
                }}
              >
                <option value="profit">Sort by Gross Profit</option>
                <option value="margin">Sort by Margin %</option>
                <option value="revenue">Sort by Revenue</option>
                <option value="qty">Sort by Units Sold</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600 }}>PRODUCT / SKU</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600 }}>CATEGORY</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>UNITS SOLD</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>REVENUE (₹)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>AVG SELL RATE</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>COST RATE (COGS)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>GROSS PROFIT</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>MARGIN %</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'center' }}>TIER</th>
                </tr>
              </thead>
              <tbody>
                {isProductsLoading ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      <RefreshCw size={24} className="spinning" style={{ margin: '0 auto 0.5rem auto', display: 'block' }} />
                      Calculating Product Gross Margins & COGS...
                    </td>
                  </tr>
                ) : (productsData?.items || []).length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      No products found matching the selected filters.
                    </td>
                  </tr>
                ) : (
                  (productsData?.items || []).map((p, idx) => {
                    const isProfit = (p.grossProfit || 0) >= 0;
                    return (
                      <tr
                        key={p.itemCode || idx}
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          transition: 'background 0.15s ease',
                          background: idx % 2 === 0 ? 'transparent' : 'rgba(0,0,0,0.02)'
                        }}
                      >
                        <td style={{ padding: '0.65rem 1rem' }}>
                          <strong style={{ color: 'var(--text-primary)', display: 'block' }}>{p.name}</strong>
                          {p.brand ? <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{p.brand}</span> : null}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', color: 'var(--text-secondary)' }}>
                          {p.category}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 600 }}>
                          {p.qtySold}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 700 }}>
                          ₹{(p.revenue || 0).toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                          ₹{p.avgSellingPrice}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                          ₹{p.cogsRate}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 800, color: isProfit ? '#10b981' : '#ef4444' }}>
                          ₹{(p.grossProfit || 0).toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 700, color: isProfit ? '#10b981' : '#ef4444' }}>
                          {p.grossMarginPct}%
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>
                          <span style={{
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            background:
                              p.marginTier === 'HIGH' ? 'rgba(16, 185, 129, 0.15)' :
                                p.marginTier === 'HEALTHY' ? 'rgba(245, 158, 11, 0.15)' :
                                  p.marginTier === 'THIN' ? 'rgba(234, 88, 12, 0.15)' :
                                    'rgba(239, 68, 68, 0.15)',
                            color:
                              p.marginTier === 'HIGH' ? '#10b981' :
                                p.marginTier === 'HEALTHY' ? '#f59e0b' :
                                  p.marginTier === 'THIN' ? '#ea580c' :
                                    '#ef4444'
                          }}>
                            {p.marginTier}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* TAB 2: CATEGORY CONTRIBUTION 4-QUADRANT MATRIX                         */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'categories' && (
        <div>
          {/* 4 Quadrants Visual Showcase */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '0.85rem',
            marginBottom: '1.25rem'
          }}>
            {[
              {
                id: 'STARS',
                title: '🌟 Star Categories',
                subtitle: 'High Volume + High Margin (>12%)',
                color: '#10b981',
                bg: 'rgba(16, 185, 129, 0.08)',
                border: 'rgba(16, 185, 129, 0.25)',
                strategy: 'Top inventory priority, feature on store catalog'
              },
              {
                id: 'CASH_COWS',
                title: '🐄 Cash Cows',
                subtitle: 'High Volume (>10%) + Low Margin (<12%)',
                color: '#3b82f6',
                bg: 'rgba(59, 130, 246, 0.08)',
                border: 'rgba(59, 130, 246, 0.25)',
                strategy: 'Ensure rapid cash turns, enforce strict payment terms'
              },
              {
                id: 'NICHE_GEMS',
                title: '💎 Niche Gems',
                subtitle: 'Low Volume (<10%) + High Margin (>12%)',
                color: '#8b5cf6',
                bg: 'rgba(139, 92, 246, 0.08)',
                border: 'rgba(139, 92, 246, 0.25)',
                strategy: 'Cross-sell with cash cows, bundle deals'
              },
              {
                id: 'DRAGS',
                title: '⚠️ Drags / Loss Leaders',
                subtitle: 'Low Volume + Thin Margin (<12%)',
                color: '#ef4444',
                bg: 'rgba(239, 68, 68, 0.08)',
                border: 'rgba(239, 68, 68, 0.25)',
                strategy: 'Review distributor prices, discontinue slow variants'
              }
            ].map(q => {
              const matchedCats = (categoriesData?.categories || []).filter(c => c.quadrant === q.id);
              const qRevenue = matchedCats.reduce((acc, c) => acc + c.revenue, 0);
              const qProfit = matchedCats.reduce((acc, c) => acc + c.grossProfit, 0);
              return (
                <div
                  key={q.id}
                  style={{
                    padding: '1rem',
                    borderRadius: '0.75rem',
                    background: q.bg,
                    border: `1px solid ${q.border}`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <strong style={{ color: q.color, fontSize: '0.9rem' }}>{q.title}</strong>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.1rem 0.4rem', borderRadius: '4px', background: q.color, color: '#fff' }}>
                        {matchedCats.length} Categories
                      </span>
                    </div>
                    <p style={{ margin: '0.2rem 0 0.5rem 0', fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                      {q.subtitle}
                    </p>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      ₹{qProfit.toLocaleString('en-IN')} <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-tertiary)' }}>Profit</span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                      Turnover: ₹{qRevenue.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div style={{ marginTop: '0.65rem', paddingTop: '0.5rem', borderTop: `1px dashed ${q.border}`, fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                    💡 <strong>Strategy:</strong> {q.strategy}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Category Table */}
          <div style={{ background: 'var(--bg-secondary)', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600 }}>CATEGORY / GROUP</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'center' }}>SKU COUNT</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>UNITS SOLD</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>REVENUE (₹)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>REVENUE SHARE</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>GROSS PROFIT (₹)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>PROFIT SHARE</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>MARGIN %</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'center' }}>STRATEGIC QUADRANT</th>
                </tr>
              </thead>
              <tbody>
                {isCategoriesLoading ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      <RefreshCw size={24} className="spinning" style={{ margin: '0 auto 0.5rem auto', display: 'block' }} />
                      Computing Category Contribution Matrix...
                    </td>
                  </tr>
                ) : (categoriesData?.categories || []).map((c, idx) => (
                  <tr key={c.categoryName || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.65rem 1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {c.categoryName}
                    </td>
                    <td style={{ padding: '0.65rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                      {c.itemCount}
                    </td>
                    <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 600 }}>
                      {c.qtySold.toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 700 }}>
                      ₹{c.revenue.toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '0.65rem 1rem', textAlign: 'right' }}>
                      <span style={{ fontWeight: 600 }}>{c.revenueSharePct}%</span>
                    </td>
                    <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 800, color: c.grossProfit >= 0 ? '#10b981' : '#ef4444' }}>
                      ₹{c.grossProfit.toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '0.65rem 1rem', textAlign: 'right' }}>
                      <span style={{ fontWeight: 600 }}>{c.profitSharePct}%</span>
                    </td>
                    <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 700, color: c.blendedMarginPct >= 12 ? '#10b981' : '#ea580c' }}>
                      {c.blendedMarginPct}%
                    </td>
                    <td style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>
                      <span style={{
                        padding: '0.15rem 0.5rem',
                        borderRadius: '999px',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        background:
                          c.quadrant === 'STARS' ? 'rgba(16, 185, 129, 0.15)' :
                            c.quadrant === 'CASH_COWS' ? 'rgba(59, 130, 246, 0.15)' :
                              c.quadrant === 'NICHE_GEMS' ? 'rgba(139, 92, 246, 0.15)' :
                                'rgba(239, 68, 68, 0.15)',
                        color:
                          c.quadrant === 'STARS' ? '#10b981' :
                            c.quadrant === 'CASH_COWS' ? '#3b82f6' :
                              c.quadrant === 'NICICE_GEMS' ? '#8b5cf6' :
                                '#ef4444'
                      }}>
                        {c.quadrant.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* TAB 3: CUSTOMER PROFITABILITY & LTV INTELLIGENCE                       */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'customers' && (
        <div style={{ background: 'var(--bg-secondary)', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>

          {/* Customer Filter Bar */}
          <div style={{
            padding: '0.85rem 1rem',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.65rem',
            background: 'var(--bg-primary)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '220px', maxWidth: '380px' }}>
              <div style={{ position: 'relative', width: '100%' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search customer name, phone, code..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.4rem 0.65rem 0.4rem 2rem',
                    borderRadius: '0.45rem',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem'
                  }}
                />
              </div>
            </div>

            <select
              value={selectedCustomerTier}
              onChange={(e) => setSelectedCustomerTier(e.target.value)}
              style={{
                padding: '0.4rem 0.75rem',
                borderRadius: '0.45rem',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                fontWeight: 600
              }}
            >
              {CUSTOMER_TIERS.map(t => (
                <option key={t.key} value={t.key}>{t.label}</option>
              ))}
            </select>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600 }}>CUSTOMER / PARTY</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'center' }}>BILLS COUNT</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>TOTAL SALES (₹)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>GROSS PROFIT (₹)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>MARGIN %</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>OUTSTANDING DEBT (₹)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>DEBT / PROFIT RATIO</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'center' }}>TIER</th>
                </tr>
              </thead>
              <tbody>
                {isCustomersLoading ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      <RefreshCw size={24} className="spinning" style={{ margin: '0 auto 0.5rem auto', display: 'block' }} />
                      Auditing Customer Profitability & Debt Ratio...
                    </td>
                  </tr>
                ) : (customersData?.customers || []).length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      No customer records match the criteria.
                    </td>
                  </tr>
                ) : (
                  (customersData?.customers || []).map((c, idx) => {
                    const isTrap = c.customerTier === 'CAPITAL_TRAP';
                    const isVip = c.customerTier === 'ELITE_VIP';
                    return (
                      <tr key={c.accountCode || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.65rem 1rem' }}>
                          <strong style={{ color: 'var(--text-primary)', display: 'block' }}>{c.partyName}</strong>
                          {c.mobileNo ? <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>📞 {c.mobileNo}</span> : null}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'center', fontWeight: 600 }}>
                          {c.billsCount}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 700 }}>
                          ₹{c.revenue.toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 800, color: c.grossProfit >= 0 ? '#10b981' : '#ef4444' }}>
                          ₹{c.grossProfit.toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 700 }}>
                          {c.effectiveMarginPct}%
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 700, color: c.outstanding > 0 ? '#ef4444' : 'var(--text-tertiary)' }}>
                          ₹{c.outstanding.toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 800, color: isTrap ? '#ef4444' : '#10b981' }}>
                          {c.debtToProfitRatio}x
                        </td>
                        <td style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>
                          <span style={{
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            background:
                              isVip ? 'rgba(16, 185, 129, 0.15)' :
                                isTrap ? 'rgba(239, 68, 68, 0.15)' :
                                  'rgba(59, 130, 246, 0.15)',
                            color:
                              isVip ? '#10b981' :
                                isTrap ? '#ef4444' :
                                  '#3b82f6'
                          }}>
                            {c.customerTier.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* TAB 4: DEAD CAPITAL BLEED ENGINE                                       */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'dead_stock' && (
        <div style={{ background: 'var(--bg-secondary)', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>

          {/* Header & Aging Threshold */}
          <div style={{
            padding: '0.85rem 1rem',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.65rem',
            background: 'var(--bg-primary)'
          }}>
            <div>
              <strong style={{ fontSize: '0.85rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <AlertTriangle size={16} color="#f59e0b" />
                Dead Stock Capital Bleed Audit
              </strong>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                Holding cost computed at standard 12% p.a. bank CC capital interest rate
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Idle Days Threshold:</span>
              {[60, 90, 180].map(days => (
                <button
                  key={days}
                  onClick={() => setDeadStockDays(days)}
                  style={{
                    padding: '0.3rem 0.65rem',
                    borderRadius: '0.4rem',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    border: 'none',
                    cursor: 'pointer',
                    background: deadStockDays === days ? '#f59e0b' : 'var(--bg-secondary)',
                    color: deadStockDays === days ? '#fff' : 'var(--text-secondary)'
                  }}
                >
                  {days} Days
                </button>
              ))}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600 }}>PRODUCT NAME</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600 }}>CATEGORY</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>STOCK QTY</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>UNIT COST (₹)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>BLOCKED CAPITAL (₹)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'right' }}>MONTHLY BLEED (₹/mo)</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'center' }}>DAYS IDLE</th>
                  <th style={{ padding: '0.65rem 1rem', fontWeight: 600, textAlign: 'center' }}>RECOMMENDED ACTION</th>
                </tr>
              </thead>
              <tbody>
                {isDeadStockLoading ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      <RefreshCw size={24} className="spinning" style={{ margin: '0 auto 0.5rem auto', display: 'block' }} />
                      Auditing Unsold Physical Stock & Holding Interest Bleed...
                    </td>
                  </tr>
                ) : (deadStockData?.deadItems || []).length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '3rem', color: '#10b981', fontWeight: 600 }}>
                      🎉 Excellent inventory velocity! No dead stock past {deadStockDays} days.
                    </td>
                  </tr>
                ) : (
                  (deadStockData?.deadItems || []).map((d, idx) => (
                    <tr key={d.itemCode || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '0.65rem 1rem' }}>
                        <strong style={{ color: 'var(--text-primary)' }}>{d.name}</strong>
                      </td>
                      <td style={{ padding: '0.65rem 1rem', color: 'var(--text-secondary)' }}>
                        {d.category}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 600 }}>
                        {d.stockQty}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                        ₹{d.unitCost}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 800, color: '#ef4444' }}>
                        ₹{d.blockedCapital.toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 700, color: '#f59e0b' }}>
                        ₹{d.monthlyInterestBleed.toLocaleString('en-IN')}
                      </td>
                      <td style={{ padding: '0.65rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                        {d.daysIdle} days
                      </td>
                      <td style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>
                        <span style={{
                          padding: '0.15rem 0.5rem',
                          borderRadius: '4px',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: 'rgba(245, 158, 11, 0.15)',
                          color: '#f59e0b'
                        }}>
                          {d.recommendedAction}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── WhatsApp Digest Preview Modal ── */}
      {isDigestOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '0.85rem',
            width: '100%',
            maxWidth: '520px',
            overflow: 'hidden',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.2)'
          }}>
            <div style={{
              padding: '1rem 1.25rem',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-secondary)'
            }}>
              <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Send size={16} color="#10b981" />
                WhatsApp Executive Profitability Digest
              </strong>
              <button
                onClick={() => setIsDigestOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Recipient Phone Number (Store Owner)
              </label>
              <input
                type="text"
                placeholder="e.g. 9876543210"
                value={digestPhone}
                onChange={(e) => setDigestPhone(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '0.45rem',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  marginBottom: '1rem'
                }}
              />

              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Message Preview
              </label>
              <div style={{
                background: '#075e54',
                color: '#fff',
                padding: '1rem',
                borderRadius: '0.65rem',
                fontSize: '0.78rem',
                whiteSpace: 'pre-wrap',
                fontFamily: 'monospace',
                maxHeight: '260px',
                overflowY: 'auto',
                lineHeight: '1.45'
              }}>
                {digestText}
              </div>
            </div>

            <div style={{
              padding: '0.85rem 1.25rem',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '0.65rem',
              background: 'var(--bg-secondary)'
            }}>
              <button
                onClick={() => setIsDigestOpen(false)}
                style={{
                  padding: '0.45rem 0.95rem',
                  borderRadius: '0.45rem',
                  border: '1px solid var(--border-subtle)',
                  background: 'transparent',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '0.78rem'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleSendDigest}
                disabled={isSendingDigest}
                style={{
                  padding: '0.45rem 1.1rem',
                  borderRadius: '0.45rem',
                  border: 'none',
                  background: '#10b981',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: '0.78rem',
                  cursor: isSendingDigest ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                <Send size={13} />
                <span>{isSendingDigest ? 'Sending...' : 'Send to WhatsApp'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default ProfitabilityDashboard;


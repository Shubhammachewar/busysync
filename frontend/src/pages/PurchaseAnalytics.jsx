/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getSelectedFyId } from '../utils/fyHelper';
import { useLedger } from '../contexts/LedgerContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend
} from 'recharts';
import {
  ShoppingCart, ArrowDownRight, TrendingUp, TrendingDown, FileText, User,
  PackageOpen, Calendar, Receipt, Search, Clock, Filter,
  Building2, Layers, Award, Activity, ExternalLink, BarChart2,
  Download, Tag, X, ChevronRight, FileSpreadsheet
} from 'lucide-react';
import {
  exportPurchaseItemsToExcel,
  exportPurchaseSuppliersToExcel,
  exportPurchaseCategoriesToExcel,
  exportPurchaseInvoicesToExcel,
  exportPurchaseFullReport,
} from '../utils/useExcelExport';

const PurchaseAnalytics = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'itemwise' | 'supplierwise' | 'categorywise'
  const [duration, setDuration] = useState(() => searchParams.get('duration') || 'THIS_YEAR');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [registerSearch, setRegisterSearch] = useState('');
  const [supplierLimit, setSupplierLimit] = useState(5);
  const [productLimit, setProductLimit] = useState(5);
  const [brandLimit, setBrandLimit] = useState(5);
  const [categoryLimit, setCategoryLimit] = useState(5);

  const { openPartyLedger, openItemLedger, openVoucher } = useLedger();
  const { hideAllNumbers } = usePrivacy();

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
    const next = new URLSearchParams(searchParams);
    next.set('duration', newDuration);
    setSearchParams(next, { replace: true });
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
    fetchPurchaseData();
  }, [duration, startDate, endDate]);

  function fetchPurchaseData() {
    setLoading(true);
    let url = `/api/dashboards/purchase?duration=${duration}`;
    if (duration === 'CUSTOM') {
      if (startDate) url += `&startDate=${startDate}`;
      if (endDate) url += `&endDate=${endDate}`;
    } else {
      const selectedFyId = getSelectedFyId();
      if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
        url += `&financialYearId=${selectedFyId}`;
      }
    }

    fetch(url)
      .then(async r => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) {
          throw new Error(body?.message || body?.error || `Request failed (${r.status})`);
        }
        return body;
      })
      .then(result => setData(result))
      .catch(err => {
        console.error(err);
        setData({ error: err?.message || 'Failed to load purchase analytics data.' });
      })
      .finally(() => setLoading(false));
  }

  const fmt  = v => hideAllNumbers ? '₹ ••••••' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtN = v => hideAllNumbers ? '••••' : new Intl.NumberFormat('en-IN').format(v || 0);
  const fmtD = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A';
  const fmtShort = v => {
    if (hideAllNumbers) return '₹ ••••••';
    const abs = Math.abs(v || 0);
    if (abs >= 10000000) return `₹${(abs / 10000000).toFixed(1)}Cr`;
    if (abs >= 100000) return `₹${(abs / 100000).toFixed(1)}L`;
    return fmt(v);
  };

  const recentInvoicesList = data?.recentInvoices || data?.recentTransactions || [];

  const filteredInvoices = useMemo(() => {
    if (!searchTerm.trim()) return recentInvoicesList;
    const q = searchTerm.toLowerCase().trim();
    return recentInvoicesList.filter(v => 
      (v.vchNo && String(v.vchNo).toLowerCase().includes(q)) ||
      (v.partyName && v.partyName.toLowerCase().includes(q)) ||
      (v.address && v.address.toLowerCase().includes(q)) ||
      (v.mobileNo && v.mobileNo.includes(q))
    );
  }, [recentInvoicesList, searchTerm]);

  // Registers Filter Logic
  const filteredItemsRegister = useMemo(() => {
    const list = data?.itemsRegister || [];
    if (!registerSearch.trim()) return list;
    const q = registerSearch.toLowerCase().trim();
    return list.filter(it => 
      (it.name || '').toLowerCase().includes(q) ||
      (it.brand || '').toLowerCase().includes(q) ||
      (it.category || '').toLowerCase().includes(q) ||
      String(it.itemCode || '').includes(q)
    );
  }, [data?.itemsRegister, registerSearch]);

  const filteredSuppliersRegister = useMemo(() => {
    const list = data?.suppliersRegister || [];
    if (!registerSearch.trim()) return list;
    const q = registerSearch.toLowerCase().trim();
    return list.filter(s => 
      (s.name || '').toLowerCase().includes(q) ||
      (s.address || '').toLowerCase().includes(q) ||
      (s.mobileNo || '').includes(q)
    );
  }, [data?.suppliersRegister, registerSearch]);

  const filteredCategoriesRegister = useMemo(() => {
    const list = data?.categoriesRegister || data?.topCategories || [];
    if (!registerSearch.trim()) return list;
    const q = registerSearch.toLowerCase().trim();
    return list.filter(c => (c.name || '').toLowerCase().includes(q));
  }, [data?.categoriesRegister, data?.topCategories, registerSearch]);

  // Register Totals
  const itemsRegisterTotals = useMemo(() => {
    return filteredItemsRegister.reduce((acc, it) => {
      acc.qty += (it.totalQty || it.qty || 0);
      acc.amount += (it.totalAmount || it.amount || 0);
      return acc;
    }, { qty: 0, amount: 0 });
  }, [filteredItemsRegister]);

  const suppliersRegisterTotals = useMemo(() => {
    return filteredSuppliersRegister.reduce((acc, s) => {
      acc.bills += (s.invoicesCount || 0);
      acc.gross += (s.gross || 0);
      acc.returns += (s.returns || 0);
      acc.net += (s.netPurchase || 0);
      return acc;
    }, { bills: 0, gross: 0, returns: 0, net: 0 });
  }, [filteredSuppliersRegister]);

  const categoriesRegisterTotals = useMemo(() => {
    return filteredCategoriesRegister.reduce((acc, c) => {
      acc.skus += (c.itemCount || 0);
      acc.qty += (c.qty || 0);
      acc.amount += (c.amount || 0);
      return acc;
    }, { skus: 0, qty: 0, amount: 0 });
  }, [filteredCategoriesRegister]);

  // ── Excel Export Handlers (upgraded from CSV) ─────────────────────────────
  const exportItemsCsv      = () => exportPurchaseItemsToExcel(filteredItemsRegister);
  const exportSuppliersCsv  = () => exportPurchaseSuppliersToExcel(filteredSuppliersRegister);
  const exportCategoriesCsv = () => exportPurchaseCategoriesToExcel(filteredCategoriesRegister);
  const exportInvoicesCsv   = () => exportPurchaseInvoicesToExcel(recentInvoicesList);
  const exportFullReport    = () => exportPurchaseFullReport(data);

  if (loading && !data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'center', padding: '5rem', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
        <div className="loader" style={{ width: 36, height: 36 }} />
        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>Loading Purchase Analytics…</span>
      </div>
    </div>
  );

  if (!data || data.error) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ padding: '1.25rem', borderRadius: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: 'var(--accent-danger)', margin: '2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <span>{data?.error || 'Failed to load purchase analytics data.'}</span>
        <button onClick={fetchPurchaseData} className="btn btn-primary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.82rem' }}>
          Retry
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
            <ShoppingCart size={26} color="var(--accent-primary)" />
            Purchase &amp; Procurement Intelligence
          </h1>
          <p className="page-subtitle">Real-time procurement spend, manufacturer &amp; category registers, returns monitoring, and supplier performance.</p>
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
              onClick={() => setActiveTab('supplierwise')}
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
                background: activeTab === 'supplierwise' ? 'linear-gradient(135deg, #3b82f6, #1d4ed8)' : 'transparent',
                color: activeTab === 'supplierwise' ? '#ffffff' : 'var(--text-secondary)',
                transition: 'all 0.15s ease'
              }}
            >
              <User size={14} /> Supplierwise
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

          {/* Quick Period Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
            {[
              { id: 'TODAY', label: 'Today' },
              { id: 'YESTERDAY', label: 'Yesterday' },
              { id: 'LAST_7_DAYS', label: '7 Days' },
              { id: 'LAST_30_DAYS', label: '30 Days' },
              { id: 'THIS_YEAR', label: 'Full FY' },
              { id: 'CUSTOM', label: 'Custom' }
            ].map(p => (
              <button
                key={p.id}
                onClick={() => handleDurationChange(p.id)}
                style={{
                  padding: '0.4rem 0.75rem',
                  borderRadius: '0.4rem',
                  fontSize: '0.78rem',
                  fontWeight: duration === p.id ? 600 : 500,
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

          {/* Export CSV Button */}
          <button
            onClick={
              activeTab === 'itemwise' ? exportItemsCsv :
              activeTab === 'supplierwise' ? exportSuppliersCsv :
              activeTab === 'categorywise' ? exportCategoriesCsv :
              exportItemsCsv
            }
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

      {/* ─── TAB: ITEMWISE PROCUREMENT REGISTER ──────────────────────────────── */}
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
                Itemwise Purchase &amp; Procurement Register
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Item-by-item procurement ledger tracking: Product Description, Group, Manufacturer/Brand, Inward Qty, Average Landed Cost Rate, Total Spend, and Sourcing Share %.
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
                Total Spend: {fmt(itemsRegisterTotals.amount)} | Qty: {fmtN(itemsRegisterTotals.qty)}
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
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Manufacturer / Brand</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)' }}>Purchased Qty</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Avg Landed Rate</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Total Spend</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Spend Share</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredItemsRegister.length === 0 ? (
                  <tr>
                    <td colSpan="9" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      No matching procured items found in register.
                    </td>
                  </tr>
                ) : (
                  filteredItemsRegister.map((item, idx) => (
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
                        {item.category}
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {item.brand}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontWeight: 600, fontSize: '0.84rem', color: 'var(--accent-success)' }}>
                        {fmtN(item.totalQty || item.qty)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {fmt(item.avgRate)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontSize: '0.88rem' }}>
                        {fmt(item.totalAmount || item.amount)}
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
                      Summary Total ({filteredItemsRegister.length} items)
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--accent-success)', fontSize: '0.88rem' }}>
                      {fmtN(itemsRegisterTotals.qty)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      —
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
        </div>
      )}

      {/* ─── TAB: SUPPLIERWISE PROCUREMENT REGISTER ───────────────────────────── */}
      {activeTab === 'supplierwise' && (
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
                Partywise / Supplier Procurement Register
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Supplier-by-supplier procurement ledger tracking: Location, Contact, Purchase Invoices, Gross Spend, Debit Returns, Net Spend, and Share %.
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
                Net Spend: {fmt(suppliersRegisterTotals.net)} | Bills: {fmtN(suppliersRegisterTotals.bills)}
              </div>
            </div>
          </div>

          {/* Search Toolbar */}
          <div style={{ padding: '0.9rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ position: 'relative', minWidth: '280px', flex: '1 1 300px', maxWidth: '450px' }}>
              <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input 
                type="text" 
                placeholder="Search supplier name, city or mobile…" 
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
              Showing <strong>{filteredSuppliersRegister.length}</strong> suppliers in register
            </div>
          </div>

          {/* Register Table */}
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead>
                <tr style={{ background: 'var(--glass-bg-subtle)', borderBottom: '1px solid var(--glass-border)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.7rem 0.4rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>#</th>
                  <th style={{ padding: '0.7rem 0.75rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', minWidth: '180px' }}>Supplier Name</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Location / City</th>
                  <th style={{ padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Mobile</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Bills Count</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Gross Spend</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-warning)' }}>Returns / Debits</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: '#10b981' }}>Net Spend</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Share %</th>
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredSuppliersRegister.length === 0 ? (
                  <tr>
                    <td colSpan="10" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                      No matching suppliers found in register.
                    </td>
                  </tr>
                ) : (
                  filteredSuppliersRegister.map((s, idx) => (
                    <tr key={s.accountCode || idx} className="table-row-hover" style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.4rem', color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>
                        {idx + 1}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem' }}>
                        <div 
                          onClick={() => openPartyLedger && openPartyLedger(s.accountCode, s.name)}
                          style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', cursor: 'pointer' }}
                          title="Click to view Party Ledger"
                        >
                          {s.name}
                        </div>
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {s.address || '—'}
                      </td>
                      <td style={{ padding: '0.65rem 0.6rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {s.mobileNo || '—'}
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <span style={{ fontSize: '0.74rem', padding: '0.12rem 0.45rem', borderRadius: '0.35rem', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent-primary)', fontWeight: 600 }}>
                          {s.invoicesCount} Bills
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {fmt(s.gross)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.6rem', fontSize: '0.82rem', color: s.returns > 0 ? 'var(--accent-warning)' : 'var(--text-tertiary)' }}>
                        {s.returns > 0 ? fmt(s.returns) : '—'}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontWeight: 700, color: '#10b981', fontSize: '0.88rem' }}>
                        {fmt(s.netPurchase)}
                      </td>
                      <td style={{ textAlign: 'right', padding: '0.65rem 0.85rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {s.percentage}%
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.65rem 0.6rem' }}>
                        <button
                          onClick={() => openPartyLedger && openPartyLedger(s.accountCode, s.name)}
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
              {filteredSuppliersRegister.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--glass-bg-subtle)', borderTop: '2px solid var(--glass-border)', fontWeight: 700 }}>
                    <td colSpan="4" style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                      Grand Supplier Total ({filteredSuppliersRegister.length} vendors)
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.85rem 0.6rem', color: 'var(--accent-primary)', fontSize: '0.85rem' }}>
                      {suppliersRegisterTotals.bills} Bills
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      {fmt(suppliersRegisterTotals.gross)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.6rem', color: 'var(--accent-warning)', fontSize: '0.85rem' }}>
                      {fmt(suppliersRegisterTotals.returns)}
                    </td>
                    <td style={{ textAlign: 'right', padding: '0.85rem 0.85rem', color: '#10b981', fontSize: '0.94rem' }}>
                      {fmt(suppliersRegisterTotals.net)}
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

      {/* ─── TAB: CATEGORYWISE PROCUREMENT REGISTER ──────────────────────────── */}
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
                Categorywise Procurement Register
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0 0' }}>
                Category-level consolidated procurement spend highlighting total SKUs sourced, inward quantity, total capital invested, and spend share %.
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
                  <th style={{ textAlign: 'center', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Total SKUs Sourced</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.6rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-success)' }}>Purchased Qty</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--accent-primary)' }}>Total Spend</th>
                  <th style={{ textAlign: 'right', padding: '0.7rem 0.85rem', fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>Spend Share</th>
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
        </div>
      )}

      {/* ─── TAB: ANALYTICS OVERVIEW ─────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <>
          {/* ── 4-Card Executive Overview KPI Grid ── */}
          <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
            
            {/* Card 1: Gross Procurement Spend */}
            <div className="pg-3">
              <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6' }}>
                <div className="stat-icon blue"><ShoppingCart size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Gross Procurement Spend</span>
                  <span className="stat-value" style={{ color: '#3b82f6' }}>
                    {fmt(data.kpis.grossPurchase ?? data.kpis.grossSales)}
                  </span>
                  <span className="stat-meta positive">+Total Procurement Spend</span>
                </div>
              </div>
            </div>

            {/* Card 2: Purchase Returns */}
            <div className="pg-3">
              <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
                <div className="stat-icon amber"><TrendingDown size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Purchase Returns / Debits</span>
                  <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>
                    {fmt(data.kpis.purchaseReturns ?? data.kpis.salesReturns)}
                  </span>
                  <span className="stat-meta warning">Debit Notes Issued</span>
                </div>
              </div>
            </div>

            {/* Card 3: Net Procurement Spend */}
            <div className="pg-3">
              <div className="stat-card" style={{ borderLeft: '4px solid #10b981' }}>
                <div className="stat-icon green"><Activity size={22} /></div>
                <div className="stat-body">
                  <span className="stat-label">Net Realized Spend</span>
                  <span className="stat-value" style={{ color: '#10b981' }}>
                    {fmt(data.kpis.netPurchase ?? data.kpis.netSales)}
                  </span>
                  <span className="stat-meta">Gross Minus Returns</span>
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
                  <span className="stat-label">Purchase Invoices Received</span>
                  <span className="stat-value" style={{ color: '#8b5cf6' }}>
                    {fmtN(data?.kpis?.totalInvoices ?? recentInvoicesList.length)}
                  </span>
                  <span className="stat-meta">Bills Logged in Period</span>
                </div>
              </div>
            </div>

          </div>

          {/* ── Monthly Velocity & Sourcing Trend Chart ── */}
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
                  Monthly Procurement Spend &amp; Returns
                </h3>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', fontWeight: 500 }}>
                  Tracking gross spend, debit returns, and net realized procurement across months
                </span>
              </div>
            </div>

            <div style={{ padding: '1.5rem', height: 320 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.monthlyTrend || []} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorPurchGross" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorPurchNet" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorPurchReturn" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--text-tertiary)" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                  <YAxis stroke="var(--text-tertiary)" tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--glass-border)', borderRadius: 8, color: 'var(--text-primary)' }} formatter={v => [`₹${(v || 0).toLocaleString('en-IN')}`, '']} />
                  <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }} />
                  
                  <Area type="monotone" name="Gross Spend" dataKey="gross" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorPurchGross)" />
                  <Area type="monotone" name="Net Realized" dataKey="net" stroke="#10b981" strokeWidth={2.5} fillOpacity={1} fill="url(#colorPurchNet)" />
                  <Area type="monotone" name="Debit Returns" dataKey="returns" stroke="#ef4444" strokeWidth={1.8} fillOpacity={1} fill="url(#colorPurchReturn)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* ── Brand & Product Category Sourcing Intelligence Grid ── */}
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
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Procurement concentration by brand &amp; manufacturer</span>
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

                  {(!data.topBrands || data.topBrands.length === 0) && (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      No manufacturer sourcing data logged.
                    </div>
                  )}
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
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Procurement spend split by product family</span>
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

                  {(!data.topCategories || data.topCategories.length === 0) && (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                      No category sourcing data logged.
                    </div>
                  )}
                </div>
              </div>
            </div>

          </div>

          {/* ── Top Suppliers & Top Purchased Products Tables Grid ── */}
          <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
            
            {/* Top Suppliers by Procurement Volume */}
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
                      Top Suppliers &amp; Vendors
                    </h3>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Ranked by total procurement spend</span>
                  </div>

                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    {[5, 10, 20].map(cnt => (
                      <button
                        key={cnt}
                        onClick={() => setSupplierLimit(cnt)}
                        style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.35rem',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          border: 'none',
                          cursor: 'pointer',
                          background: supplierLimit === cnt ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                          color: supplierLimit === cnt ? '#fff' : 'var(--text-secondary)'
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
                        <th>Supplier Name</th>
                        <th>Town / Location</th>
                        <th style={{ textAlign: 'right' }}>Invoices</th>
                        <th style={{ textAlign: 'right', paddingRight: '1.5rem' }}>Total Spend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data.topSuppliers || []).slice(0, supplierLimit).map((sup, idx) => (
                        <tr key={sup.accountCode || idx} className="table-row-hover">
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
                              onClick={() => openPartyLedger(sup.accountCode || sup.partyCode, sup.name)}
                              style={{ fontWeight: 600, color: 'var(--text-primary)' }}
                              title={`Click to view ledger for ${sup.name}`}
                            >
                              {sup.name}
                            </span>
                          </td>
                          <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {sup.address || '—'}
                          </td>
                          <td style={{ textAlign: 'right', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                            {fmtN(sup.count)}
                          </td>
                          <td style={{ textAlign: 'right', paddingRight: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                            {fmt(sup.netPurchase || sup.sales)}
                          </td>
                        </tr>
                      ))}
                      {(!data.topSuppliers || data.topSuppliers.length === 0) && (
                        <tr>
                          <td colSpan="5" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                            No supplier data found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Top Purchased Products */}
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
                      Top Purchased Products
                    </h3>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>Ranked by total procurement spend</span>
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
                        <th style={{ textAlign: 'right' }}>Inward Qty</th>
                        <th style={{ textAlign: 'right', paddingRight: '1.5rem' }}>Total Spend</th>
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
                            {item.category || item.parentGrp || 'General'}
                          </td>
                          <td style={{ textAlign: 'right', fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            {fmtN(item.totalQty || item.qty)}
                          </td>
                          <td style={{ textAlign: 'right', paddingRight: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                            {fmt(item.totalAmount || item.amount)}
                          </td>
                        </tr>
                      ))}
                      {(!data.topItems || data.topItems.length === 0) && (
                        <tr>
                          <td colSpan="5" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                            No purchased product records found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

          </div>

          {/* ── Recent Purchase Invoices Log Table ── */}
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
                  Recent Purchase Invoices &amp; Inward Receipts
                </h3>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                  Chronological log of supplier bills received with instant voucher and ledger drilldowns
                </span>
              </div>

              <div style={{ position: 'relative', minWidth: '260px' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input 
                  type="text" 
                  placeholder="Search invoice, supplier, town, mobile..." 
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
                    <th>Supplier Name</th>
                    <th>Town / Station</th>
                    <th>Due Date</th>
                    <th style={{ textAlign: 'right', paddingRight: '1.5rem' }}>Invoice Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.map(v => (
                    <tr key={v.id || v.vchNo} className="table-row-hover">
                      <td style={{ paddingLeft: '1.5rem' }}>
                        <span 
                          className="ledger-link" 
                          onClick={() => openVoucher(v.id || v.vchNo)} 
                          style={{ fontWeight: 600 }}
                          title="Click to view voucher breakdown"
                        >
                          #{v.vchNo}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{fmtD(v.date)}</td>
                      <td>
                        <span 
                          className="ledger-link" 
                          onClick={() => openPartyLedger(v.partyCode || v.accountCode, v.partyName)}
                          style={{ fontWeight: 600 }}
                          title={`Click to view ledger for ${v.partyName}`}
                        >
                          {v.partyName || '—'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {v.address || '—'}
                      </td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {fmtD(v.dueDate)}
                      </td>
                      <td style={{ textAlign: 'right', paddingRight: '1.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                        {fmt(v.amount || v.totalAmt)}
                      </td>
                    </tr>
                  ))}
                  {filteredInvoices.length === 0 && (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
                        No matching purchase invoices found.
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

export default PurchaseAnalytics;

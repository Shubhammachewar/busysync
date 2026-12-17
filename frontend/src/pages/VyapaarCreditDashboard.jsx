/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Shield, ShieldAlert, ShieldCheck, AlertTriangle, Users, Lock, Unlock,
  Search, Filter, ArrowUpDown, RefreshCw, Download, Send, Phone,
  CheckCircle2, Clock, ChevronRight, X, Info, FileSpreadsheet,
  TrendingDown, TrendingUp, Award, AlertCircle, Copy, ExternalLink,
  Sliders, MessageSquare, ChevronDown
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { usePrivacy } from '../contexts/PrivacyContext';

const TIERS = [
  { key: 'ALL', label: 'All Accounts', color: 'var(--accent-primary, #6366f1)', desc: 'Complete Ledger' },
  { key: 'PRIME', label: '🟢 Prime (750-900)', color: '#10b981', desc: 'VIP / Low Risk' },
  { key: 'STANDARD', label: '🟡 Standard (600-749)', color: '#f59e0b', desc: 'Moderate Risk' },
  { key: 'CAUTION', label: '🟠 Caution (450-599)', color: '#f97316', desc: 'High Risk / Adv Req' },
  { key: 'LOCKOUT', label: '🔴 Lockout (<450)', color: '#ef4444', desc: 'Cash Only / Overdue' }
];

const STATUS_FILTERS = [
  { key: 'ALL', label: 'All Statuses' },
  { key: 'BREACHED', label: '⚠️ Limit Breached' },
  { key: 'WARNING', label: '🟡 Near Limit (>80%)' },
  { key: 'LOCKED', label: '🔒 Locked Accounts' },
  { key: 'NORMAL', label: '✅ Healthy Within Limit' }
];

const SORT_OPTIONS = [
  { key: 'balance', label: 'Outstanding Dues (Highest)' },
  { key: 'creditScore', label: 'Credit Score (Lowest First)' },
  { key: 'excessAmount', label: 'Over-Limit Breach (Highest)' },
  { key: 'overdueDays', label: 'Days Overdue (Highest)' },
  { key: 'totalSales', label: 'Sales Turnover (Highest)' }
];

export default function VyapaarCreditDashboard() {
  const { selectedCompany } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.companyCode || '';
  const { hideAllNumbers } = usePrivacy();

  const [activeTier, setActiveTier] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedTown, setSelectedTown] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('balance');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  // Modals & Drawer state
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);

  // Edit form state
  const [editLimit, setEditLimit] = useState('');
  const [editDays, setEditDays] = useState(30);
  const [editIsLocked, setEditIsLocked] = useState(false);
  const [editNote, setEditNote] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // WhatsApp form state
  const [waPhone, setWaPhone] = useState('');
  const [waPreview, setWaPreview] = useState('');
  const [isSendingWa, setIsSendingWa] = useState(false);

  // Export state
  const [isExporting, setIsExporting] = useState(false);

  // Currency Formatter with privacy support
  const fmt = (val) => {
    if (val === null || val === undefined) return '₹0';
    if (hideAllNumbers) return '••••••';
    const num = Number(val) || 0;
    return `₹${Math.round(num).toLocaleString('en-IN')}`;
  };

  // 1. Fetch Executive Portfolio Summary
  const { data: summaryData, isLoading: isSummaryLoading, refetch: refetchSummary } = useQuery({
    queryKey: ['credit-portfolio-summary', companyKey],
    queryFn: async () => {
      let url = '/api/dashboards/credit-score/summary';
      if (companyKey) url += `?companyId=${encodeURIComponent(companyKey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to load portfolio summary');
      const json = await res.json();
      return json.data || {};
    },
    refetchInterval: 60000
  });

  // 2. Fetch Paginated Customer Ratings List
  const { data: customersData, isLoading: isCustomersLoading, isFetching: isCustomersFetching, refetch: refetchCustomers } = useQuery({
    queryKey: ['credit-customers-list', companyKey, activeTier, selectedStatus, selectedTown, searchQuery, sortBy, sortOrder, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        tier: activeTier,
        status: selectedStatus,
        town: selectedTown,
        search: searchQuery,
        sortBy,
        sortOrder,
        page: String(page),
        limit: '40'
      });
      if (companyKey) params.set('companyId', companyKey);
      const res = await fetch(`/api/dashboards/credit-score/customers?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load customers');
      return await res.json();
    },
    refetchInterval: 60000
  });

  // Handle Export Excel
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      let url = '/api/dashboards/credit-score/export-excel';
      if (companyKey) url += `?companyId=${encodeURIComponent(companyKey)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Excel generation failed');
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `Vyapaar_Credit_Audit_${Date.now()}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(blobUrl);
      toast.success('Credit audit workbook downloaded successfully!');
    } catch (err) {
      toast.error(`Export failed: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Open Edit Limit / Lock Modal
  const openEditModal = (customer) => {
    setSelectedCustomer(customer);
    setEditLimit(customer.assignedLimit || customer.recommendedCap || '');
    setEditDays(customer.creditDays || 30);
    setEditIsLocked(Boolean(customer.isManuallyLocked || customer.tier === 'LOCKOUT'));
    setEditNote(customer.manualNote || '');
    setIsEditModalOpen(true);
  };

  // Save Credit Override
  const handleSaveEdit = async () => {
    if (!selectedCustomer) return;
    try {
      setIsSavingEdit(true);
      const res = await fetch('/api/dashboards/credit-score/override', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountCode: selectedCustomer.accountCode,
          creditLimit: parseFloat(editLimit) || 0,
          creditDays: parseInt(editDays, 10) || 30,
          isLocked: editIsLocked,
          note: editNote,
          companyId: companyKey
        })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to update credit settings');
      toast.success(`Credit settings updated for ${selectedCustomer.name}`);
      setIsEditModalOpen(false);
      refetchSummary();
      refetchCustomers();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Open WhatsApp Advisory Modal
  const openWhatsAppModal = async (customer) => {
    setSelectedCustomer(customer);
    setWaPhone(customer.mobileNo || '');
    setIsWhatsAppModalOpen(true);
    setWaPreview('Generating personalized credit advisory...');
    try {
      let url = '/api/dashboards/credit-score/whatsapp-advisory';
      if (companyKey) url += `?companyId=${encodeURIComponent(companyKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountCode: customer.accountCode,
          phoneNumber: '' // triggers preview only
        })
      });
      const json = await res.json();
      setWaPreview(json.preview || 'Preview unavailable');
    } catch (err) {
      setWaPreview('Unable to generate preview. Check network.');
    }
  };

  // Dispatch WhatsApp Message
  const handleSendWhatsApp = async () => {
    if (!selectedCustomer) return;
    try {
      setIsSendingWa(true);
      let url = '/api/dashboards/credit-score/whatsapp-advisory';
      if (companyKey) url += `?companyId=${encodeURIComponent(companyKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountCode: selectedCustomer.accountCode,
          phoneNumber: waPhone
        })
      });
      const json = await res.json();
      if (json.sent) {
        toast.success(`Credit statement sent to ${waPhone}!`);
      } else {
        toast(json.message || 'Advisory preview generated', { icon: 'ℹ️' });
      }
      setIsWhatsAppModalOpen(false);
    } catch (err) {
      toast.error(`Dispatch failed: ${err.message}`);
    } finally {
      setIsSendingWa(false);
    }
  };

  // Open Deep-Dive Drawer
  const openDetailDrawer = (customer) => {
    setSelectedCustomer(customer);
    setIsDetailOpen(true);
  };

  // Score color helper
  const getScoreColor = (score) => {
    if (score >= 750) return '#10b981'; // Green
    if (score >= 600) return '#f59e0b'; // Amber
    if (score >= 450) return '#f97316'; // Orange
    return '#ef4444'; // Red
  };

  const getTierBadge = (tier) => {
    switch (tier) {
      case 'PRIME':
        return { label: 'PRIME', icon: '🟢', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.3)', color: '#10b981' };
      case 'STANDARD':
        return { label: 'STANDARD', icon: '🟡', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.3)', color: '#f59e0b' };
      case 'CAUTION':
        return { label: 'CAUTION', icon: '🟠', bg: 'rgba(249, 115, 22, 0.12)', border: 'rgba(249, 115, 22, 0.3)', color: '#f97316' };
      case 'LOCKOUT':
      default:
        return { label: 'LOCKOUT', icon: '🔴', bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.3)', color: '#ef4444' };
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'LOCKED':
        return { label: 'LOCKED', icon: <Lock size={12} />, bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.35)' };
      case 'BREACHED':
        return { label: 'BREACHED', icon: <AlertTriangle size={12} />, bg: 'rgba(249, 115, 22, 0.15)', color: '#f97316', border: 'rgba(249, 115, 22, 0.35)' };
      case 'WARNING':
        return { label: 'NEAR LIMIT', icon: <AlertCircle size={12} />, bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', border: 'rgba(245, 158, 11, 0.35)' };
      case 'NORMAL':
      default:
        return { label: 'HEALTHY', icon: <CheckCircle2 size={12} />, bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: 'rgba(16, 185, 129, 0.35)' };
    }
  };

  const customers = customersData?.customers || [];
  const totalCount = customersData?.totalCount || 0;
  const totalPages = customersData?.totalPages || 1;
  const towns = customersData?.towns || [];

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1440px', margin: '0 auto', color: 'var(--text-primary)' }}>

      {/* ── 1. HEADER ────────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{
            width: '42px', height: '42px', borderRadius: '12px',
            background: 'linear-gradient(135deg, #6366f1, #3b82f6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)'
          }}>
            <ShieldCheck size={24} color="#ffffff" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 style={{ fontSize: '1.4rem', fontWeight: 800, letterSpacing: '-0.02em', margin: 0, color: 'var(--text-primary)' }}>
                Vyapaar Credit Score & Bad Debt Shield
              </h1>
              <span style={{
                fontSize: '0.72rem', fontWeight: 700, padding: '2px 8px', borderRadius: '99px',
                background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8', border: '1px solid rgba(99, 102, 241, 0.3)'
              }}>
                0–900 CIBIL-Style
              </span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
              Automated debtor credit rating, bad debt lockout protection & POS risk enforcement • {selectedCompany?.companyName || 'Active Workspace'}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <button
            onClick={handleExportExcel}
            disabled={isExporting}
            style={{
              display: 'flex', alignItems: 'center', gap: '7px',
              padding: '8px 14px', borderRadius: '8px',
              background: 'var(--card-bg, #ffffff)', border: '1px solid var(--glass-border, #cbd5e1)',
              color: 'var(--text-primary)', fontSize: '0.82rem', fontWeight: 600,
              cursor: isExporting ? 'not-allowed' : 'pointer',
              boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
            }}
          >
            <Download size={14} />
            {isExporting ? 'Exporting...' : 'Export Audit'}
          </button>

          <button
            onClick={() => { refetchSummary(); refetchCustomers(); }}
            style={{
              display: 'flex', alignItems: 'center', gap: '7px',
              padding: '8px 16px', borderRadius: '8px',
              background: 'var(--accent-primary, #6366f1)', border: 'none',
              color: '#ffffff', fontSize: '0.82rem', fontWeight: 600,
              cursor: 'pointer', boxShadow: '0 2px 8px rgba(99, 102, 241, 0.4)'
            }}
          >
            <RefreshCw size={14} className={isCustomersFetching ? 'spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* ── 2. EXECUTIVE KPI CARDS ───────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>

        {/* Card 1: Market Receivables */}
        <div style={{
          background: 'var(--card-bg)', border: '1px solid var(--glass-border)',
          borderRadius: '12px', padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Market Dues (Udhar Receivable)
            </span>
            <Users size={16} color="var(--accent-primary, #6366f1)" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            {fmt(summaryData?.totalMarketOutstanding || 0)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            Across <strong style={{ color: 'var(--text-primary)' }}>{summaryData?.totalDebtorsCount || 0}</strong> credit customers
          </div>
        </div>

        {/* Card 2: Average Credit Score */}
        <div style={{
          background: 'var(--card-bg)', border: '1px solid var(--glass-border)',
          borderRadius: '12px', padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Overall Udhar Trust Score
            </span>
            <Award size={16} color={getScoreColor(summaryData?.averageScore || 500)} />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '1.65rem', fontWeight: 800, color: getScoreColor(summaryData?.averageScore || 500), letterSpacing: '-0.02em' }}>
              {summaryData?.averageScore || 0}
            </span>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>/ 900</span>
            <span style={{
              fontSize: '0.72rem', fontWeight: 700, padding: '2px 6px', borderRadius: '4px',
              background: `${getScoreColor(summaryData?.averageScore || 500)}1a`,
              color: getScoreColor(summaryData?.averageScore || 500)
            }}>
              {summaryData?.averageScore >= 750 ? 'PRIME' : summaryData?.averageScore >= 600 ? 'STANDARD' : summaryData?.averageScore >= 450 ? 'CAUTION' : 'LOCKOUT'}
            </span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            Weighted payment punctuality & recovery
          </div>
        </div>

        {/* Card 3: Safe Credit Capital */}
        <div style={{
          background: 'var(--card-bg)', border: '1px solid var(--glass-border)',
          borderRadius: '12px', padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Safe Credit Capital
            </span>
            <ShieldCheck size={16} color="#10b981" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#10b981', letterSpacing: '-0.02em' }}>
            {fmt(summaryData?.safeCreditTotal || 0)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            In Prime & Standard low-risk tiers
          </div>
        </div>

        {/* Card 4: High-Risk Capital Exposure */}
        <div style={{
          background: 'var(--card-bg)', border: '1px solid var(--glass-border)',
          borderRadius: '12px', padding: '16px 18px', boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Bad Debt Shield / At-Risk
            </span>
            <ShieldAlert size={16} color="#ef4444" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#ef4444', letterSpacing: '-0.02em' }}>
            {fmt(summaryData?.atRiskCapital || 0)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '4px' }}>
            <strong>{summaryData?.atRiskCapitalPct || 0}%</strong> of balance in Caution/Lockout
          </div>
        </div>

      </div>

      {/* ── 3. TIER DISTRIBUTION BAR & SEGMENTED TABS ───────────────────────── */}
      <div style={{
        background: 'var(--card-bg)', border: '1px solid var(--glass-border)',
        borderRadius: '12px', padding: '14px 16px', marginBottom: '1.25rem',
        boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
      }}>
        {/* Tier Distribution Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
            Portfolio Credit Health Distribution
          </span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
            {summaryData?.breachedCount || 0} Accounts Breached Credit Caps ({fmt(summaryData?.totalBreachAmount || 0)} excess)
          </span>
        </div>

        <div style={{ height: '8px', width: '100%', borderRadius: '99px', display: 'flex', overflow: 'hidden', background: 'var(--bg-secondary)', marginBottom: '14px' }}>
          {['PRIME', 'STANDARD', 'CAUTION', 'LOCKOUT'].map(tierKey => {
            const total = summaryData?.totalMarketOutstanding || 1;
            const bal = summaryData?.tierStats?.[tierKey]?.balance || 0;
            const pct = Math.max(0, Math.min(100, (bal / total) * 100));
            const color = tierKey === 'PRIME' ? '#10b981' : tierKey === 'STANDARD' ? '#f59e0b' : tierKey === 'CAUTION' ? '#f97316' : '#ef4444';
            return (
              <div
                key={tierKey}
                style={{ width: `${pct}%`, background: color, transition: 'width 0.4s ease' }}
                title={`${tierKey}: ${pct.toFixed(1)}% (${fmt(bal)})`}
              />
            );
          })}
        </div>

        {/* Tier Selector Tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px' }}>
          {TIERS.map(t => {
            const isActive = activeTier === t.key;
            const count = t.key === 'ALL'
              ? summaryData?.totalDebtorsCount || 0
              : summaryData?.tierStats?.[t.key]?.count || 0;
            const balance = t.key === 'ALL'
              ? summaryData?.totalMarketOutstanding || 0
              : summaryData?.tierStats?.[t.key]?.balance || 0;

            return (
              <button
                key={t.key}
                onClick={() => { setActiveTier(t.key); setPage(1); }}
                style={{
                  display: 'flex', flexDirection: 'column', gap: '2px',
                  padding: '10px 12px', borderRadius: '8px',
                  background: isActive ? 'var(--bg-secondary, rgba(99, 102, 241, 0.08))' : 'transparent',
                  border: isActive ? `1.5px solid ${t.color}` : '1px solid var(--glass-border)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s ease'
                }}
              >
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: isActive ? t.color : 'var(--text-primary)' }}>
                  {t.label}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginTop: '2px', color: 'var(--text-tertiary)' }}>
                  <span>{count} Parties</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fmt(balance)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── 4. FILTER & SEARCH TOOLBAR ───────────────────────────────────────── */}
      <div style={{
        background: 'var(--card-bg)', border: '1px solid var(--glass-border)', borderRadius: '12px',
        padding: '12px 14px', marginBottom: '1.25rem', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center'
      }}>
        {/* Search */}
        <div style={{ flex: '1 1 260px', position: 'relative' }}>
          <Search size={15} color="var(--text-tertiary)" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
            placeholder="Search party name, mobile, town, or code..."
            style={{
              width: '100%', boxSizing: 'border-box',
              background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '8px',
              padding: '8px 12px 8px 34px', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none'
            }}
          />
          {searchQuery && (
            <X
              size={14}
              color="var(--text-tertiary)"
              onClick={() => { setSearchQuery(''); setPage(1); }}
              style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer' }}
            />
          )}
        </div>

        {/* Status Filter */}
        <div style={{ minWidth: '150px' }}>
          <select
            value={selectedStatus}
            onChange={(e) => { setSelectedStatus(e.target.value); setPage(1); }}
            style={{
              width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '8px',
              padding: '8px 10px', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', cursor: 'pointer'
            }}
          >
            {STATUS_FILTERS.map(f => (
              <option key={f.key} value={f.key}>{f.label}</option>
            ))}
          </select>
        </div>

        {/* Town Filter */}
        <div style={{ minWidth: '150px' }}>
          <select
            value={selectedTown}
            onChange={(e) => { setSelectedTown(e.target.value); setPage(1); }}
            style={{
              width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '8px',
              padding: '8px 10px', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', cursor: 'pointer'
            }}
          >
            <option value="ALL">All Towns ({towns.length})</option>
            {towns.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        {/* Sort Field */}
        <div style={{ minWidth: '190px' }}>
          <select
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); }}
            style={{
              width: '100%', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '8px',
              padding: '8px 10px', color: 'var(--text-primary)', fontSize: '0.82rem', outline: 'none', cursor: 'pointer'
            }}
          >
            {SORT_OPTIONS.map(s => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </div>

        {/* Sort Order Toggle */}
        <button
          onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
          style={{
            padding: '8px 12px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '8px',
            color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.82rem', fontWeight: 600
          }}
          title="Toggle sort direction"
        >
          <ArrowUpDown size={13} />
          {sortOrder.toUpperCase()}
        </button>
      </div>

      {/* ── 5. MAIN DATA TABLE ──────────────────────────────────────────────── */}
      <div style={{
        background: 'var(--card-bg)', border: '1px solid var(--glass-border)',
        borderRadius: '12px', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{
                background: 'var(--bg-secondary)', borderBottom: '1px solid var(--glass-border)',
                color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px'
              }}>
                <th style={{ padding: '12px 16px' }}>Party / Debtor Name</th>
                <th style={{ padding: '12px 14px', width: '170px' }}>Vyapaar Credit Score</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Outstanding Dues</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Credit Limit & Cap</th>
                <th style={{ padding: '12px 14px', textAlign: 'center' }}>Recovery %</th>
                <th style={{ padding: '12px 14px', textAlign: 'center' }}>Shield Status</th>
                <th style={{ padding: '12px 16px', textAlign: 'center', width: '130px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isCustomersLoading ? (
                <tr>
                  <td colSpan={7} style={{ padding: '48px', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    <div style={{ display: 'inline-block', width: '28px', height: '28px', border: '3px solid var(--glass-border)', borderTopColor: 'var(--accent-primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite', marginBottom: '8px' }} />
                    <div>Auditing customer credit health records...</div>
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '48px', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    <ShieldAlert size={36} color="var(--text-tertiary)" style={{ marginBottom: '8px' }} />
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>No customer records match active filters</div>
                    <div style={{ fontSize: '0.75rem', marginTop: '4px' }}>Try switching tiers or clearing your search query.</div>
                  </td>
                </tr>
              ) : (
                customers.map((c, idx) => {
                  const scoreColor = getScoreColor(c.creditScore);
                  const tierBadge = getTierBadge(c.tier);
                  const statusBadge = getStatusBadge(c.status);

                  return (
                    <tr
                      key={c.accountCode || idx}
                      style={{
                        borderBottom: '1px solid var(--glass-border)',
                        transition: 'background 0.15s ease',
                        cursor: 'pointer'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-secondary)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                      onClick={() => openDetailDrawer(c)}
                    >
                      {/* 1. Party Name & Location */}
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                          {c.name}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px', flexWrap: 'wrap' }}>
                          <span style={{
                            fontSize: '0.68rem', fontWeight: 600, padding: '1px 6px', borderRadius: '4px',
                            background: 'var(--bg-secondary)', color: 'var(--text-tertiary)', border: '1px solid var(--glass-border)'
                          }}>
                            {c.town || 'LOCAL'}
                          </span>
                          <span style={{
                            fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px',
                            background: 'rgba(99, 102, 241, 0.08)', color: 'var(--accent-primary, #6366f1)'
                          }}>
                            {c.parentGrp || 'Debtor'}
                          </span>
                          {c.mobileNo && (
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                              • {c.mobileNo}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. Vyapaar Score & Gauge */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: '3px' }}>
                            <span style={{ fontSize: '1.05rem', fontWeight: 800, color: scoreColor }}>
                              {c.creditScore}
                            </span>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>/900</span>
                          </div>
                          <span style={{
                            fontSize: '0.68rem', fontWeight: 700, padding: '1px 6px', borderRadius: '4px',
                            background: tierBadge.bg, color: tierBadge.color, border: `1px solid ${tierBadge.border}`
                          }}>
                            {tierBadge.label}
                          </span>
                        </div>
                        <div style={{ height: '4px', width: '100%', borderRadius: '99px', background: 'var(--bg-secondary)', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${(c.creditScore / 900) * 100}%`, background: scoreColor, borderRadius: '99px' }} />
                        </div>
                      </td>

                      {/* 3. Outstanding Dues */}
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <div style={{ fontWeight: 800, fontSize: '0.9rem', color: c.balance > 0 ? 'var(--text-primary)' : '#10b981' }}>
                          {fmt(c.balance)}
                        </div>
                        <div style={{ fontSize: '0.7rem', marginTop: '2px', color: c.overdueDays > 60 ? '#ef4444' : 'var(--text-tertiary)' }}>
                          {c.balance <= 0 ? (
                            <span style={{ color: '#10b981', fontWeight: 600 }}>Zero Dues</span>
                          ) : (
                            <span>{c.overdueDays}d overdue</span>
                          )}
                        </div>
                      </td>

                      {/* 4. Credit Limit & Utilization */}
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                          {fmt(c.effectiveLimit)}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: c.excessAmount > 0 ? '#ef4444' : 'var(--text-tertiary)', marginTop: '2px' }}>
                          {c.excessAmount > 0 ? (
                            <strong style={{ color: '#ef4444' }}>+{fmt(c.excessAmount)} Over</strong>
                          ) : (
                            <span>{c.utilizationPct}% Utilized</span>
                          )}
                        </div>
                      </td>

                      {/* 5. Payment Recovery Clearing Ratio */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <div style={{ fontWeight: 700, color: c.clearingRatio >= 75 ? '#10b981' : c.clearingRatio >= 40 ? '#f59e0b' : '#ef4444' }}>
                          {c.clearingRatio}%
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                          {c.billsCount} Bills • {c.vintageMonths}m
                        </div>
                      </td>

                      {/* 6. Shield Status Badge */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: '4px',
                          fontSize: '0.7rem', fontWeight: 700, padding: '3px 8px', borderRadius: '6px',
                          background: statusBadge.bg, color: statusBadge.color, border: `1px solid ${statusBadge.border}`
                        }}>
                          {statusBadge.icon}
                          {statusBadge.label}
                        </span>
                      </td>

                      {/* 7. Actions */}
                      <td style={{ padding: '12px 16px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          {/* WhatsApp Advisory */}
                          <button
                            onClick={() => openWhatsAppModal(c)}
                            title="Send WhatsApp Credit Statement & Advisory"
                            style={{
                              padding: '6px', borderRadius: '6px', border: '1px solid var(--glass-border)',
                              background: 'var(--bg-secondary)', color: '#25d366', cursor: 'pointer', display: 'flex'
                            }}
                          >
                            <MessageSquare size={14} />
                          </button>

                          {/* Edit Limit & Lock */}
                          <button
                            onClick={() => openEditModal(c)}
                            title="Edit Credit Limit & Lock Status"
                            style={{
                              padding: '6px', borderRadius: '6px', border: '1px solid var(--glass-border)',
                              background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', display: 'flex'
                            }}
                          >
                            <Sliders size={14} />
                          </button>

                          {/* View Deep-Dive */}
                          <button
                            onClick={() => openDetailDrawer(c)}
                            title="View Full Credit Profile & Aging"
                            style={{
                              padding: '6px', borderRadius: '6px', border: '1px solid var(--glass-border)',
                              background: 'var(--bg-secondary)', color: 'var(--accent-primary, #6366f1)', cursor: 'pointer', display: 'flex'
                            }}
                          >
                            <ChevronRight size={14} />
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

        {/* ── PAGINATION BAR ──────────────────────────────────────────────── */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '12px 16px', background: 'var(--bg-secondary)', borderTop: '1px solid var(--glass-border)',
          fontSize: '0.78rem', color: 'var(--text-tertiary)', flexWrap: 'wrap', gap: '8px'
        }}>
          <div>
            Showing <strong style={{ color: 'var(--text-primary)' }}>{customers.length}</strong> of <strong style={{ color: 'var(--text-primary)' }}>{totalCount}</strong> debtor accounts
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
              style={{
                padding: '5px 12px', borderRadius: '6px', border: '1px solid var(--glass-border)',
                background: 'var(--card-bg)', color: page <= 1 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                cursor: page <= 1 ? 'not-allowed' : 'pointer', fontWeight: 600
              }}
            >
              Previous
            </button>
            <span style={{ padding: '0 8px', fontWeight: 700, color: 'var(--text-primary)' }}>
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              style={{
                padding: '5px 12px', borderRadius: '6px', border: '1px solid var(--glass-border)',
                background: 'var(--card-bg)', color: page >= totalPages ? 'var(--text-tertiary)' : 'var(--text-primary)',
                cursor: page >= totalPages ? 'not-allowed' : 'pointer', fontWeight: 600
              }}
            >
              Next
            </button>
          </div>
        </div>

      </div>

      {/* ── 6. EDIT CREDIT LIMIT & LOCK MODAL ─────────────────────────────────── */}
      {isEditModalOpen && selectedCustomer && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
        }}>
          <div style={{
            background: 'var(--card-bg)', border: '1px solid var(--glass-border)', borderRadius: '14px',
            width: '100%', maxWidth: '480px', padding: '20px', boxShadow: '0 12px 32px rgba(0,0,0,0.25)',
            color: 'var(--text-primary)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Manage Customer Credit Limit (Udhar Risk)</h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{selectedCustomer.name}</p>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

              {/* Credit Limit Input */}
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Custom Credit Limit (₹)
                </label>
                <input
                  type="number"
                  value={editLimit}
                  onChange={(e) => setEditLimit(e.target.value)}
                  placeholder={`Recommended: ₹${selectedCustomer.recommendedCap || 0}`}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '9px 12px',
                    borderRadius: '8px', border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.85rem'
                  }}
                />
                <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '3px', display: 'block' }}>
                  Recommended safe credit cap based on sales velocity: ₹{(selectedCustomer.recommendedCap || 0).toLocaleString('en-IN')}
                </span>
              </div>

              {/* Credit Days Input */}
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Payment Credit Terms (Days)
                </label>
                <input
                  type="number"
                  value={editDays}
                  onChange={(e) => setEditDays(e.target.value)}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '9px 12px',
                    borderRadius: '8px', border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.85rem'
                  }}
                />
              </div>

              {/* Hard Lockout Switch */}
              <div style={{
                padding: '12px', borderRadius: '8px', background: editIsLocked ? 'rgba(239, 68, 68, 0.1)' : 'var(--bg-secondary)',
                border: editIsLocked ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid var(--glass-border)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between'
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.82rem', color: editIsLocked ? '#ef4444' : 'var(--text-primary)' }}>
                    Hard Credit Lockout (Block Sales)
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                    Disallow new bill generation at POS counter until old dues are settled
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={editIsLocked}
                  onChange={(e) => setEditIsLocked(e.target.checked)}
                  style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#ef4444' }}
                />
              </div>

              {/* Internal Risk Note */}
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Manager Credit Audit Note
                </label>
                <textarea
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="e.g., Post-dated cheque accepted until 15th, restrict further credit..."
                  rows={2}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '8px 12px',
                    borderRadius: '8px', border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.8rem', resize: 'vertical'
                  }}
                />
              </div>

            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '18px' }}>
              <button
                onClick={() => setIsEditModalOpen(false)}
                style={{
                  padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--glass-border)',
                  background: 'transparent', color: 'var(--text-primary)', fontSize: '0.82rem', cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={isSavingEdit}
                style={{
                  padding: '8px 18px', borderRadius: '8px', border: 'none',
                  background: 'var(--accent-primary, #6366f1)', color: '#ffffff',
                  fontSize: '0.82rem', fontWeight: 700, cursor: isSavingEdit ? 'not-allowed' : 'pointer'
                }}
              >
                {isSavingEdit ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 7. WHATSAPP ADVISORY MODAL ────────────────────────────────────────── */}
      {isWhatsAppModalOpen && selectedCustomer && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.6)',
          backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
        }}>
          <div style={{
            background: 'var(--card-bg)', border: '1px solid var(--glass-border)', borderRadius: '14px',
            width: '100%', maxWidth: '520px', padding: '20px', boxShadow: '0 12px 32px rgba(0,0,0,0.25)',
            color: 'var(--text-primary)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(37, 211, 102, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <MessageSquare size={18} color="#25d366" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Dispatch WhatsApp Credit Notice</h3>
                  <p style={{ margin: '1px 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{selectedCustomer.name}</p>
                </div>
              </div>
              <button
                onClick={() => setIsWhatsAppModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Customer WhatsApp Number
                </label>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Enter 10-digit mobile number..."
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '8px 12px',
                    borderRadius: '8px', border: '1px solid var(--glass-border)',
                    background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.85rem'
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  Message Preview (Automated Bilingual Template)
                </label>
                <pre style={{
                  padding: '12px', borderRadius: '8px', background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)', fontSize: '0.75rem', color: 'var(--text-primary)',
                  whiteSpace: 'pre-wrap', maxHeight: '200px', overflowY: 'auto', margin: 0, fontFamily: 'inherit'
                }}>
                  {waPreview}
                </pre>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px' }}>
              <button
                onClick={() => setIsWhatsAppModalOpen(false)}
                style={{
                  padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--glass-border)',
                  background: 'transparent', color: 'var(--text-primary)', fontSize: '0.82rem', cursor: 'pointer'
                }}
              >
                Close
              </button>
              <button
                onClick={handleSendWhatsApp}
                disabled={isSendingWa || !waPhone}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  padding: '8px 18px', borderRadius: '8px', border: 'none',
                  background: '#25d366', color: '#ffffff',
                  fontSize: '0.82rem', fontWeight: 700, cursor: (isSendingWa || !waPhone) ? 'not-allowed' : 'pointer'
                }}
              >
                <Send size={14} />
                {isSendingWa ? 'Sending...' : 'Send Statement'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 8. DEEP-DIVE CUSTOMER CREDIT PROFILE DRAWER ──────────────────────── */}
      {isDetailOpen && selectedCustomer && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9998, background: 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(3px)', display: 'flex', justifyContent: 'flex-end'
        }} onClick={() => setIsDetailOpen(false)}>
          <div
            style={{
              width: '100%', maxWidth: '460px', height: '100%', background: 'var(--card-bg)',
              borderLeft: '1px solid var(--glass-border)', padding: '24px', boxSizing: 'border-box',
              overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '18px',
              color: 'var(--text-primary)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <span style={{
                  fontSize: '0.7rem', fontWeight: 700, padding: '2px 8px', borderRadius: '4px',
                  background: getTierBadge(selectedCustomer.tier).bg, color: getTierBadge(selectedCustomer.tier).color
                }}>
                  {getTierBadge(selectedCustomer.tier).label} RATING
                </span>
                <h2 style={{ margin: '6px 0 2px', fontSize: '1.2rem', fontWeight: 800 }}>{selectedCustomer.name}</h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                  {[selectedCustomer.town, selectedCustomer.parentGrp].filter(Boolean).join(' • ') || 'Customer Account'}
                </div>
              </div>
              <button
                onClick={() => setIsDetailOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Score Big Display */}
            <div style={{
              padding: '16px', borderRadius: '12px', background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between'
            }}>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                  Vyapaar Credit Score
                </div>
                <div style={{ fontSize: '2rem', fontWeight: 900, color: getScoreColor(selectedCustomer.creditScore) }}>
                  {selectedCustomer.creditScore} <span style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>/ 900</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                  Clearing Ratio: <strong>{selectedCustomer.clearingRatio}%</strong>
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '4px',
                  fontSize: '0.75rem', fontWeight: 700, padding: '4px 10px', borderRadius: '6px',
                  background: getStatusBadge(selectedCustomer.status).bg, color: getStatusBadge(selectedCustomer.status).color
                }}>
                  {getStatusBadge(selectedCustomer.status).label}
                </span>
              </div>
            </div>

            {/* 4 Score Pillars Breakdown */}
            <div>
              <h4 style={{ margin: '0 0 10px', fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                4-Factor Score Pillar Breakdown
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>

                {/* 1. Punctuality */}
                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 600 }}>1. Aging & Overdue Punctuality</span>
                    <strong>{selectedCustomer.scoreComponents?.punctualityScore || 0} / 350 pts</strong>
                  </div>
                  <div style={{ height: '4px', width: '100%', background: 'var(--glass-border)', borderRadius: '99px' }}>
                    <div style={{ height: '100%', width: `${((selectedCustomer.scoreComponents?.punctualityScore || 0) / 350) * 100}%`, background: '#6366f1', borderRadius: '99px' }} />
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                    Overdue: {selectedCustomer.overdueDays} days • Max 30d credit terms
                  </div>
                </div>

                {/* 2. Consistency */}
                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 600 }}>2. Payment Recovery Consistency</span>
                    <strong>{selectedCustomer.scoreComponents?.consistencyScore || 0} / 250 pts</strong>
                  </div>
                  <div style={{ height: '4px', width: '100%', background: 'var(--glass-border)', borderRadius: '99px' }}>
                    <div style={{ height: '100%', width: `${((selectedCustomer.scoreComponents?.consistencyScore || 0) / 250) * 100}%`, background: '#10b981', borderRadius: '99px' }} />
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                    Receipts: {fmt(selectedCustomer.totalReceipts)} of {fmt(selectedCustomer.totalSales)} sales
                  </div>
                </div>

                {/* 3. Vintage & Frequency */}
                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 600 }}>3. Longevity & Frequency</span>
                    <strong>{selectedCustomer.scoreComponents?.vintageScore || 0} / 150 pts</strong>
                  </div>
                  <div style={{ height: '4px', width: '100%', background: 'var(--glass-border)', borderRadius: '99px' }}>
                    <div style={{ height: '100%', width: `${((selectedCustomer.scoreComponents?.vintageScore || 0) / 150) * 100}%`, background: '#f59e0b', borderRadius: '99px' }} />
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                    Vintage: {selectedCustomer.vintageMonths} months • {selectedCustomer.billsCount} lifetime vouchers
                  </div>
                </div>

                {/* 4. Debt-to-Sales Safety */}
                <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 600 }}>4. Debt-to-Sales Cushion</span>
                    <strong>{selectedCustomer.scoreComponents?.profitMarginScore || 0} / 150 pts</strong>
                  </div>
                  <div style={{ height: '4px', width: '100%', background: 'var(--glass-border)', borderRadius: '99px' }}>
                    <div style={{ height: '100%', width: `${((selectedCustomer.scoreComponents?.profitMarginScore || 0) / 150) * 100}%`, background: '#3b82f6', borderRadius: '99px' }} />
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                    Debt/Sales: {selectedCustomer.debtToSalesRatio}% of total annual turnover
                  </div>
                </div>

              </div>
            </div>

            {/* Aging Waterfall Slabs */}
            <div>
              <h4 style={{ margin: '0 0 10px', fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                Aging Waterfall Slabs
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>0-30 Days (Current)</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#10b981' }}>{fmt(selectedCustomer.aging?.b0_30 || 0)}</div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>31-60 Days</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#f59e0b' }}>{fmt(selectedCustomer.aging?.b31_60 || 0)}</div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>61-90 Days</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#f97316' }}>{fmt(selectedCustomer.aging?.b61_90 || 0)}</div>
                </div>
                <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>90+ Days (Overdue)</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#ef4444' }}>{fmt(selectedCustomer.aging?.b90_plus || 0)}</div>
                </div>
              </div>
            </div>

            {/* Quick Action Footer */}
            <div style={{ display: 'flex', gap: '10px', marginTop: 'auto', paddingTop: '16px' }}>
              <button
                onClick={() => { setIsDetailOpen(false); openWhatsAppModal(selectedCustomer); }}
                style={{
                  flex: 1, padding: '10px', borderRadius: '8px', border: 'none',
                  background: '#25d366', color: '#ffffff', fontWeight: 700, fontSize: '0.82rem',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                <MessageSquare size={15} />
                Send WhatsApp
              </button>
              <button
                onClick={() => { setIsDetailOpen(false); openEditModal(selectedCustomer); }}
                style={{
                  flex: 1, padding: '10px', borderRadius: '8px', border: '1px solid var(--glass-border)',
                  background: 'var(--card-bg)', color: 'var(--text-primary)', fontWeight: 700, fontSize: '0.82rem',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px'
                }}
              >
                <Sliders size={15} />
                Edit Limits
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

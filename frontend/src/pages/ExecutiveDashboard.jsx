import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useLedger } from '../contexts/LedgerContext';
import { usePrivacy } from '../contexts/PrivacyContext';
import { useAuth } from '../contexts/AuthContext';
import useStore from '../store/useStore';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis, Legend
} from 'recharts';
import {
  ArrowUpRight, TrendingUp, ShieldCheck, Activity, Package,
  CheckCircle2, XCircle, AlertTriangle, ShoppingCart, CreditCard,
  ReceiptText, AlertCircle, Landmark, Sparkles, Wallet, RefreshCw
} from 'lucide-react';

// ─── Executive Score Ring SVG ──────────────────────────────────────────────────
function ScoreRing({ score = 0, size = 190 }) {
  const safeScore = Math.max(0, Math.min(100, Math.round(score || 0)));
  const radius = (size - 28) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (safeScore / 100) * circ;
  
  const color = safeScore >= 75 ? '#10b981' : safeScore >= 50 ? '#f59e0b' : '#ef4444';
  const glow = safeScore >= 75 ? 'rgba(16,185,129,0.35)' : safeScore >= 50 ? 'rgba(245,158,11,0.35)' : 'rgba(239,68,68,0.35)';
  const grade = safeScore >= 90 ? 'A+' : safeScore >= 80 ? 'A' : safeScore >= 70 ? 'B+' : safeScore >= 60 ? 'B' : safeScore >= 50 ? 'C' : 'D';

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)', filter: `drop-shadow(0 0 10px ${glow})` }}>
        <defs>
          <linearGradient id="scoreGradientGreen" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
          <linearGradient id="scoreGradientAmber" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#d97706" />
          </linearGradient>
          <linearGradient id="scoreGradientRed" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f87171" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>
        </defs>

        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--glass-border)" strokeWidth={14} />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke={safeScore >= 75 ? 'url(#scoreGradientGreen)' : safeScore >= 50 ? 'url(#scoreGradientAmber)' : 'url(#scoreGradientRed)'}
          strokeWidth={14}
          strokeDasharray={circ} strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 1.4s cubic-bezier(.4,0,.2,1)' }}
        />
      </svg>

      <div style={{
        position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 2
      }}>
        <span style={{ fontSize: '2.6rem', fontWeight: 900, color, lineHeight: 1, textShadow: `0 0 20px ${glow}` }}>
          {safeScore}
        </span>
        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Out of 100
        </span>
        <span style={{
          marginTop: 6, fontSize: '0.85rem', fontWeight: 800, color,
          background: `${color}18`, border: `1px solid ${color}45`,
          borderRadius: '0.5rem', padding: '0.15rem 0.75rem',
          boxShadow: `0 2px 8px ${glow}`
        }}>
          GRADE {grade}
        </span>
      </div>
    </div>
  );
}

// ─── Executive KPI Progress Row ───────────────────────────────────────────────
function KpiRow({ label, score = 0, maxScore = 1, detail, icon: Icon, _warn, onClick }) {
  const safeMax = maxScore || 1;
  const pct = Math.min(100, Math.max(0, Math.round(((score || 0) / safeMax) * 100)));
  const color = pct >= 75 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#ef4444';
  const StatusIcon = pct >= 75 ? CheckCircle2 : pct >= 50 ? AlertTriangle : XCircle;

  let accentColor = '#3b82f6';
  const l = (label || '').toLowerCase();
  if (l.includes('receivable')) accentColor = '#3b82f6';
  else if (l.includes('liquidity') || l.includes('cash')) accentColor = '#10b981';
  else if (l.includes('inventory') || l.includes('stock')) accentColor = '#a855f7';
  else if (l.includes('consistency') || l.includes('sales')) accentColor = '#f59e0b';
  else if (l.includes('retention') || l.includes('customer')) accentColor = '#ec4899';

  return (
    <div
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: '0.9rem',
        padding: '0.8rem 1.1rem',
        borderRadius: '0.75rem',
        background: 'var(--glass-bg-subtle)',
        border: `1px solid var(--glass-border)`,
        borderLeft: `4px solid ${accentColor}`,
        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
        cursor: onClick ? 'pointer' : 'default',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)'
      }}
      className="table-row-hover"
      title="Click to view detailed analytics page"
    >
      <div style={{
        width: 36, height: 36, borderRadius: '0.5rem',
        background: `${accentColor}18`, border: `1px solid ${accentColor}35`,
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
      }}>
        <Icon size={18} color={accentColor} />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>{label}</span>
          <span style={{ fontSize: '0.8rem', fontWeight: 800, color }}>{score}/{maxScore} pts</span>
        </div>
        <div style={{ height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 999, overflow: 'hidden' }}>
          <div style={{
            height: '100%', width: `${pct}%`, background: color, borderRadius: 999,
            transition: 'width 1.2s cubic-bezier(.4,0,.2,1)',
            boxShadow: `0 0 8px ${color}60`
          }} />
        </div>
        {detail && <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 4, marginBottom: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{detail}</p>}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
        <StatusIcon size={16} color={color} />
        <ArrowUpRight size={15} style={{ color: 'var(--text-tertiary)' }} />
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
const ExecutiveDashboard = () => {
  const navigate = useNavigate();
  const { openPartyLedger } = useLedger();
  const selectedDashboardPeriod = useStore((state) => state.selectedDashboardPeriod);

  const getKpiRoute = (label) => {
    const l = (label || '').toLowerCase();
    if (l.includes('working capital') || l.includes('liquidity')) return '/cash-flow';
    if (l.includes('margin') || l.includes('profit') || l.includes('sales')) return '/sales';
    if (l.includes('inventory') || l.includes('turnover') || l.includes('stock')) return '/inventory';
    if (l.includes('debtor') || l.includes('collection') || l.includes('receivable')) return '/outstanding';
    if (l.includes('supplier') || l.includes('vendor') || l.includes('payable')) return '/outstanding';
    return '/sales';
  };

  const { selectedCompany } = useAuth();
  const selectedCompanyId = selectedCompany?.id || (typeof window !== 'undefined' ? (sessionStorage.getItem('selectedCompanyId') || localStorage.getItem('selectedCompanyId')) : null) || 'all';
  const selectedFyId = (typeof window !== 'undefined' ? (sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId')) : null) || 'all';

  const { data: queryData, isLoading: loading, error, refetch, isFetching } = useQuery({
    queryKey: ['executiveDashboard', selectedCompanyId, selectedFyId, selectedDashboardPeriod],
    queryFn: async () => {
      const base = `/api/dashboards`;
      const queryParams = (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') ? `?financialYearId=${selectedFyId}&fyId=${selectedFyId}` : '';

      const [exec, hlth, sathi] = await Promise.all([
        fetch(`${base}/executive${queryParams}`)
          .then(async r => {
            if (!r.ok) {
              const err = await r.json().catch(() => ({}));
              console.warn('[ExecutiveDashboard] Executive API non-OK response:', err);
              return { kpis: {}, monthlyTrend: [] };
            }
            return r.json();
          })
          .catch(err => {
            console.error('[ExecutiveDashboard] Executive fetch failed:', err);
            return { kpis: {}, monthlyTrend: [] };
          }),
        fetch(`${base}/executive/health${queryParams}`)
          .then(async r => {
            if (!r.ok) {
              const err = await r.json().catch(() => ({}));
              console.warn('[ExecutiveDashboard] Health API non-OK response:', err);
              return { totalScore: 0, breakdown: {}, financialSuggestions: [] };
            }
            return r.json();
          })
          .catch(err => {
            console.error('[ExecutiveDashboard] Health fetch failed:', err);
            return { totalScore: 0, breakdown: {}, financialSuggestions: [] };
          }),
        fetch(`/api/sathi/status`).then(r => r.ok ? r.json() : {}).catch(() => ({}))
      ]);

      return { exec, hlth, sathi };
    }
  });

  const data = queryData ? {
    totalSales:      queryData.exec?.kpis?.totalSales || 0,
    totalPurchases:  queryData.exec?.kpis?.totalPurchases || 0,
    totalPayable:    queryData.exec?.kpis?.totalPayable || 0,
    totalReceivable: queryData.exec?.kpis?.totalOutstanding || 0,
    cashInHand:      queryData.exec?.kpis?.cashInHand || 0,
    totalBank:       queryData.exec?.kpis?.totalBankBalance || 0,
    stockValue:      queryData.exec?.kpis?.inventoryValue || 0,
    monthlyTrend:    queryData.exec?.monthlyTrend || [],
  } : null;

  const health = queryData?.hlth || null;
  const sathiStatus = queryData?.sathi?.success ? queryData.sathi : null;
  const { hideSaleNumbers, hideAllNumbers, isSaleHidden, isAllHidden } = usePrivacy();

  const fmt = v => isAllHidden ? '₹ ••••••' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtSale = v => (isSaleHidden || isAllHidden) ? '₹ ••••••' : fmt(v);
  const fmtBank = v => isAllHidden ? '₹ ••••••' : fmt(v);

  if (loading && !data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
        <div className="loader" style={{ width: 34, height: 34 }} />
      </div>
    </div>
  );

  const chartData = data?.monthlyTrend || [];
  const h = health || {};
  const totalScore = h.totalScore || 0;
  const radarData = h.breakdown ? Object.entries(h.breakdown).map(([_key, val]) => ({
    metric: val?.label || _key,
    score: Math.round(((val?.score || 0) / (val?.max || 1)) * 100)
  })) : [];

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* Page Header */}
      <div className="page-header" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Activity size={26} color="var(--accent-primary)" />
            Business Overview
          </h1>
          <p className="page-subtitle">Shop summary, business health score, cash &amp; bank strength, and profit trends.</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            onClick={() => refetch()}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, padding: '0.4rem 0.85rem' }}
            title="Refresh Executive Intelligence metrics"
          >
            <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* 4-Card Primary Executive Overview KPI Grid */}
      <div className="page-grid" style={{ marginBottom: '1.25rem' }}>
        
        {/* Card 1: Total Sales */}
        <div className="pg-3">
          <div
            className="stat-card"
            onClick={() => navigate('/sales')}
            style={{ borderLeft: '4px solid var(--accent-success)', cursor: 'pointer', transition: 'transform 0.15s ease, boxShadow 0.15s ease' }}
            title="Click to view Sales Analytics"
          >
            <div className="stat-icon green"><TrendingUp size={22} /></div>
            <div className="stat-body">
              <span className="stat-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                Total Sales Revenue <ArrowUpRight size={14} color="var(--text-tertiary)" />
              </span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{fmtSale(data?.totalSales)}</span>
              <span className="stat-meta positive">Billed Turnover</span>
            </div>
          </div>
        </div>

        {/* Card 2: Total Purchases */}
        <div className="pg-3">
          <div
            className="stat-card"
            onClick={() => navigate('/purchase')}
            style={{ borderLeft: '4px solid var(--accent-primary)', cursor: 'pointer', transition: 'transform 0.15s ease, boxShadow 0.15s ease' }}
            title="Click to view Purchase Analytics"
          >
            <div className="stat-icon blue"><ShoppingCart size={22} /></div>
            <div className="stat-body">
              <span className="stat-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                Total Procurement Spend <ArrowUpRight size={14} color="var(--text-tertiary)" />
              </span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{fmt(data?.totalPurchases)}</span>
              <span className="stat-meta">Net Purchases</span>
            </div>
          </div>
        </div>

        {/* Card 3: Total Payable */}
        <div className="pg-3">
          <div
            className="stat-card"
            onClick={() => navigate('/outstanding')}
            style={{ borderLeft: '4px solid var(--accent-warning)', cursor: 'pointer', transition: 'transform 0.15s ease, boxShadow 0.15s ease' }}
            title="Click to view Vendor Payables"
          >
            <div className="stat-icon amber"><CreditCard size={22} /></div>
            <div className="stat-body">
              <span className="stat-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                Outstanding Payable <ArrowUpRight size={14} color="var(--text-tertiary)" />
              </span>
              <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>{fmt(data?.totalPayable)}</span>
              <span className="stat-meta warning">Vendor Liabilities</span>
            </div>
          </div>
        </div>

        {/* Card 4: Total Receivable */}
        <div className="pg-3">
          <div
            className="stat-card"
            onClick={() => navigate('/outstanding')}
            style={{ borderLeft: '4px solid var(--accent-info)', cursor: 'pointer', transition: 'transform 0.15s ease, boxShadow 0.15s ease' }}
            title="Click to view Customer Receivables"
          >
            <div className="stat-icon sky"><ReceiptText size={22} /></div>
            <div className="stat-body">
              <span className="stat-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                Outstanding Receivable <ArrowUpRight size={14} color="var(--text-tertiary)" />
              </span>
              <span className="stat-value">{fmt(data?.totalReceivable)}</span>
              <span className="stat-meta">Customer Dues</span>
            </div>
          </div>
        </div>

      </div>

      {/* Secondary Row: Cash in Hand (Assigned to Cash Ledger), Bank Accounts & Inventory */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        {/* Card 5: Cash in Hand (Directly opens Cash Ledger) */}
        <div className="pg-3">
          <div
            className="stat-card"
            onClick={() => openPartyLedger('1', 'Cash')}
            style={{ borderLeft: '4px solid var(--accent-success)', cursor: 'pointer', transition: 'transform 0.15s ease, boxShadow 0.15s ease' }}
            title="Click to open Cash Ledger"
          >
            <div className="stat-icon green"><Wallet size={22} /></div>
            <div className="stat-body">
              <span className="stat-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                Cash in Hand <ArrowUpRight size={14} color="var(--text-tertiary)" />
              </span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{fmt(data?.cashInHand)}</span>
              <span className="stat-meta positive">Cash Ledger • View</span>
            </div>
          </div>
        </div>

        {/* Card 6: Bank Accounts Balance */}
        <div className="pg-3">
          <div
            className="stat-card"
            onClick={() => navigate('/cash-flow')}
            style={{ borderLeft: '4px solid #0284c7', cursor: 'pointer', transition: 'transform 0.15s ease, boxShadow 0.15s ease' }}
            title="Click to view Bank Accounts & Cash Flow Treasury"
          >
            <div className="stat-icon sky"><Landmark size={22} /></div>
            <div className="stat-body">
              <span className="stat-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                Bank Accounts Balance <ArrowUpRight size={14} color="var(--text-tertiary)" />
              </span>
              <span className="stat-value" style={{ color: '#0284c7' }}>{fmtBank(data?.totalBank)}</span>
              <span className="stat-meta">Total Bank Balance</span>
            </div>
          </div>
        </div>

        {/* Card 7: Inventory Valuation */}
        <div className="pg-3">
          <div
            className="stat-card"
            onClick={() => navigate('/inventory')}
            style={{ borderLeft: '4px solid var(--accent-warning)', cursor: 'pointer', transition: 'transform 0.15s ease, boxShadow 0.15s ease' }}
            title="Click to view Inventory Dashboard"
          >
            <div className="stat-icon amber"><Package size={22} /></div>
            <div className="stat-body">
              <span className="stat-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                Inventory Valuation <ArrowUpRight size={14} color="var(--text-tertiary)" />
              </span>
              <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>{fmt(data?.stockValue)}</span>
              <span className="stat-meta">Stock Value on Hand</span>
            </div>
          </div>
        </div>

        {/* Card 8: SATHI Sync Status */}
        <div className="pg-3">
          <div
            className="stat-card"
            onClick={() => navigate('/sathi-integration')}
            style={{ borderLeft: '4px solid #8b5cf6', cursor: 'pointer', transition: 'transform 0.15s ease, boxShadow 0.15s ease' }}
            title="Click to view SATHI Auto-Push Integration"
          >
            <div className="stat-icon purple" style={{ background: '#8b5cf622', color: '#8b5cf6' }}><ShieldCheck size={22} /></div>
            <div className="stat-body">
              <span className="stat-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                SATHI Sync Status <ArrowUpRight size={14} color="var(--text-tertiary)" />
              </span>
              <span className="stat-value" style={{ color: '#8b5cf6', fontSize: '1.2rem', marginTop: '0.2rem' }}>
                {sathiStatus ? `${sathiStatus.totalPushed} Pushed` : 'Active'}
              </span>
              <span className="stat-meta" style={{ color: sathiStatus?.totalErrors > 0 ? 'var(--accent-danger)' : 'var(--text-tertiary)', fontWeight: sathiStatus?.totalErrors > 0 ? 600 : 500 }}>
                {sathiStatus?.totalErrors > 0 ? `⚠️ ${sathiStatus.totalErrors} Sync Errors` : 'All Systems Nominal'}
              </span>
            </div>
          </div>
        </div>

      </div>

      {/* ── COMPANY HEALTH SCORE & FINANCIAL AUDIT CARD (THEME-ADAPTIVE) ── */}
      <div
        className="content-card"
        style={{
          marginBottom: '1.75rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1.25rem',
          boxShadow: 'var(--shadow-md)',
          overflow: 'hidden'
        }}
      >
        {/* Header Bar */}
        <div style={{
          padding: '1.25rem 1.75rem',
          borderBottom: '1px solid var(--glass-border)',
          background: 'var(--glass-bg-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: 42, height: 42, borderRadius: '0.75rem',
              background: 'rgba(59, 130, 246, 0.15)',
              border: '1px solid rgba(59, 130, 246, 0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <ShieldCheck size={24} color="#3b82f6" />
            </div>

            <div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                Business Health Score &amp; Checkup
              </h3>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
                Full checkup across pending collections, cash strength, stock speed &amp; sales consistency.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{
              padding: '0.3rem 0.85rem',
              borderRadius: '1rem',
              fontSize: '0.78rem',
              fontWeight: 700,
              background: totalScore >= 75 ? 'rgba(16, 185, 129, 0.15)' : totalScore >= 50 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)',
              color: totalScore >= 75 ? '#10b981' : totalScore >= 50 ? '#f59e0b' : '#ef4444',
              border: `1px solid ${totalScore >= 75 ? 'rgba(16, 185, 129, 0.4)' : totalScore >= 50 ? 'rgba(245, 158, 11, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`
            }}>
              {totalScore >= 75 ? '🟢 EXCELLENT FINANCIAL HEALTH' : totalScore >= 50 ? '🟡 GOOD FINANCIAL STANDING' : '🔴 ACTION REQUIRED'}
            </span>
          </div>
        </div>

        {/* Audit Dashboard Content Grid */}
        <div style={{ padding: '1.75rem', display: 'flex', gap: '2.25rem', alignItems: 'center', flexWrap: 'wrap' }}>
          
          {/* Gauge Score Ring */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', minWidth: 210 }}>
            <ScoreRing score={totalScore} size={190} />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-tertiary)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                Executive Audit Status
              </div>
              {h.interpretation && (
                <div style={{
                  marginTop: 6, fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)',
                  background: 'var(--glass-bg-subtle)', borderRadius: '0.5rem',
                  padding: '0.45rem 0.85rem', border: '1px solid var(--glass-border)'
                }}>
                  {h.interpretation}
                </div>
              )}
            </div>
          </div>

          {/* 5-Pillar Breakdown Rows */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.75rem', minWidth: 300 }}>
            {h.breakdown && Object.values(h.breakdown).map(item => (
              <KpiRow
                key={item.label}
                label={item.label}
                score={item.score}
                maxScore={item.max}
                detail={item.detail}
                icon={item.score / item.max >= 0.75 ? CheckCircle2 : item.score / item.max >= 0.5 ? Activity : AlertCircle}
                warn={item.score / item.max < 0.5}
                onClick={() => navigate(getKpiRoute(item.label))}
              />
            ))}
          </div>

          {/* Radar Audit Chart */}
          {radarData.length > 0 && (
            <div style={{
              width: 260, height: 260, flexShrink: 0,
              padding: '0.75rem', borderRadius: '1rem',
              background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)'
            }}>
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} margin={{ top: 12, right: 24, bottom: 12, left: 24 }}>
                  <PolarGrid stroke="var(--glass-border)" />
                  <PolarAngleAxis dataKey="metric" tick={{ fill: 'var(--text-secondary)', fontSize: 10, fontWeight: 600 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar name="Score" dataKey="score" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.3} strokeWidth={2.5} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          )}

        </div>

        {/* Suggested Financial Action Items (ONLY Finance Related) */}
        {Array.isArray(h.financialSuggestions) && h.financialSuggestions.length > 0 && (
          <div style={{
            padding: '1.5rem 1.75rem',
            borderTop: '1px solid var(--glass-border)',
            background: 'var(--glass-bg-subtle)'
          }}>
            <h4 style={{
              margin: '0 0 1rem 0',
              fontSize: '0.94rem',
              fontWeight: 800,
              color: 'var(--accent-warning)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              textTransform: 'uppercase',
              letterSpacing: '0.05em'
            }}>
              <Sparkles size={18} color="var(--accent-warning)" />
              Suggested Financial Actions to Improve Health Score
            </h4>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
              {h.financialSuggestions.map((sugg) => (
                <div
                  key={sugg.id}
                  style={{
                    padding: '1rem 1.2rem',
                    borderRadius: '0.85rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    transition: 'all 0.2s ease'
                  }}
                  className="table-row-hover"
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <span style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)' }}>{sugg.title}</span>
                      <span style={{
                        padding: '0.15rem 0.6rem',
                        borderRadius: '0.35rem',
                        background: 'rgba(34, 197, 94, 0.18)',
                        color: 'var(--accent-success)',
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        border: '1px solid rgba(16, 185, 129, 0.3)',
                        whiteSpace: 'nowrap'
                      }}>
                        +{sugg.potentialPoints} Pts Boost
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {sugg.description}
                    </p>
                  </div>

                  <button
                    onClick={() => navigate(sugg.targetRoute)}
                    className="btn btn-primary btn-sm"
                    style={{
                      alignSelf: 'flex-start',
                      padding: '0.45rem 0.95rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
                    }}
                  >
                    {sugg.actionLabel} <ArrowUpRight size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Full-Width Monthly Sales vs Purchases Trend Chart */}
      <div style={{ marginBottom: '1.5rem' }}>
        <div className="content-card">
          <div
            onClick={() => navigate('/sales')}
            style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            title="Click to open Sales Analytics"
          >
            <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TrendingUp size={18} color="var(--accent-primary)" />
              Sales vs Purchases Monthly Trend
            </h3>
            <ArrowUpRight size={16} color="var(--text-tertiary)" />
          </div>
          <div style={{ padding: '1.5rem', height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--text-tertiary)" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                <YAxis stroke="var(--text-tertiary)" tickFormatter={v => (isAllHidden || isSaleHidden) ? '••••' : `₹${(v / 1000).toFixed(0)}k`} tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
                <Tooltip 
                  formatter={(value, name) => [(isAllHidden || (isSaleHidden && (name === 'Sales' || name === 'sales'))) ? '••••••' : fmt(value), name]}
                  contentStyle={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--glass-border)', borderRadius: 8, color: 'var(--text-primary)' }} 
                />
                <Legend verticalAlign="top" height={34} wrapperStyle={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }} />
                <Bar dataKey="sales" name="Sales" fill="var(--accent-success)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="purchases" name="Purchases" fill="var(--accent-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

    </div>
  );
};

export default ExecutiveDashboard;

import React, { useState, useEffect, useCallback } from 'react';
import {
  Zap, AlertTriangle, CheckCircle2, Clock, RefreshCw, Plus, Trash2,
  Edit2, X, BarChart2, CreditCard, ArrowUpRight, ArrowDownRight,
  DollarSign, Percent, Shield, Star, Activity, 
  Calendar, Copy, Download, TrendingUp, Package
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine
} from 'recharts';

const API = `/api/cfo`;

// ─── FORMATTERS ───────────────────────────────────────────────────────────────
const fmtCurr = (n) => {
  if (typeof window !== 'undefined' && (
    localStorage.getItem('busysync_hide_sale_numbers') === 'true' ||
    localStorage.getItem('busysync_hide_all_numbers') === 'true' ||
    localStorage.getItem('busysync_hide_numbers') === 'true' ||
    document.documentElement.getAttribute('data-hide-sales') === 'true' ||
    document.documentElement.getAttribute('data-hide-numbers') === 'true'
  )) {
    return '₹ ••••••';
  }
  if (!n && n !== 0) return '₹0';
  const abs = Math.abs(n);
  if (abs >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
};
const fmtFull = (n) => {
  if (typeof window !== 'undefined' && (
    localStorage.getItem('busysync_hide_sale_numbers') === 'true' ||
    localStorage.getItem('busysync_hide_all_numbers') === 'true' ||
    localStorage.getItem('busysync_hide_numbers') === 'true' ||
    document.documentElement.getAttribute('data-hide-sales') === 'true' ||
    document.documentElement.getAttribute('data-hide-numbers') === 'true'
  )) {
    return '₹ ••••••';
  }
  return n ? `₹${Math.round(n).toLocaleString('en-IN')}` : '₹0';
};
const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const RULE_TYPES = [
  'EARLY_PAYMENT_DISCOUNT', 'CASH_DISCOUNT', 'QUANTITY_DISCOUNT', 'VOLUME_DISCOUNT',
  'DUE_DATE_RULE', 'LATE_PAYMENT_PENALTY', 'SUPPLIER_CREDIT_RULE',
  'CUSTOMER_COLLECTION_RULE', 'MINIMUM_PAYMENT_RULE', 'CUSTOM_RULE'
];

const LEVEL_INFO = [
  { pts: 0,     name: 'Trainee CFO', badge: '🎓', cls: 'badge-info'   },
  { pts: 200,   name: 'Junior CFO',  badge: '📊', cls: 'badge-blue'   },
  { pts: 800,   name: 'CFO',         badge: '💼', cls: 'badge-purple' },
  { pts: 2000,  name: 'Senior CFO',  badge: '⭐', cls: 'badge-amber'  },
  { pts: 5000,  name: 'Master CFO',  badge: '🏆', cls: 'badge-amber'  },
  { pts: 10000, name: 'Legend CFO',  badge: '👑', cls: 'badge-red'    },
];

// ─── HERO BAR ─────────────────────────────────────────────────────────────────
// ─── HERO BAR (SYSTEM UI KPI GRID) ──────────────────────────────────────────
function HeroBar({ cashPos, cfoHealth, rewards }) {
  const pts = rewards?.points || 0;
  const li = rewards?.levelInfo || {};
  const thresholds = [0, 200, 800, 2000, 5000, 10000];
  const lvl = Math.max(0, (li.level || 1) - 1);
  const prevT = thresholds[lvl] || 0;
  const nextT = thresholds[Math.min(thresholds.length - 1, li.level || 1)] || 200;
  const lvlPct = nextT > prevT ? Math.min(100, ((pts - prevT) / (nextT - prevT)) * 100) : 100;
  const savPct = Math.min(100, ((rewards?.totalSavings || 0) / 1000000) * 100);
  const hScore = cfoHealth?.score || 0;
  const hColor = hScore >= 80 ? 'var(--accent-success)' : hScore >= 60 ? 'var(--accent-warning)' : 'var(--accent-danger)';
  const netPos = cashPos?.netCashPosition || 0;
  const isNetSurplus = netPos >= 0;

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
      gap: '1rem',
      marginBottom: '1.5rem'
    }}>
      {/* 1. Cash Balance */}
      <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 0, right: 0, width: 64, height: 64, background: 'rgba(59,130,246,0.06)', borderRadius: '0 0 0 64px', pointerEvents: 'none' }} />
        <div className="stat-icon blue"><CreditCard size={20} /></div>
        <div className="stat-body">
          <span className="stat-label">Cash &amp; Bank Balance</span>
          <span className="stat-value" style={{ color: '#3b82f6' }}>{fmtCurr(cashPos?.cashBalance)}</span>
          <span className="stat-meta" style={{ color: 'var(--text-tertiary)' }}>
            Available liquid funds
          </span>
        </div>
      </div>

      {/* 2. Receivables */}
      <div className="stat-card" style={{ borderLeft: '4px solid #10b981', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 0, right: 0, width: 64, height: 64, background: 'rgba(16,185,129,0.06)', borderRadius: '0 0 0 64px', pointerEvents: 'none' }} />
        <div className="stat-icon green"><ArrowDownRight size={20} /></div>
        <div className="stat-body">
          <span className="stat-label">Total Receivables</span>
          <span className="stat-value" style={{ color: '#10b981' }}>{fmtCurr(cashPos?.totalReceivable)}</span>
          <span className="stat-meta" style={{ color: 'var(--text-tertiary)' }}>
            Customer payments pending
          </span>
        </div>
      </div>

      {/* 3. Payables */}
      <div className="stat-card" style={{ borderLeft: '4px solid #ef4444', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 0, right: 0, width: 64, height: 64, background: 'rgba(239,68,68,0.06)', borderRadius: '0 0 0 64px', pointerEvents: 'none' }} />
        <div className="stat-icon red"><ArrowUpRight size={20} /></div>
        <div className="stat-body">
          <span className="stat-label">Total Payables</span>
          <span className="stat-value" style={{ color: '#ef4444' }}>{fmtCurr(cashPos?.totalPayable)}</span>
          <span className="stat-meta" style={{ color: 'var(--text-tertiary)' }}>
            Supplier dues pending
          </span>
        </div>
      </div>

      {/* 4. Net Position */}
      <div className="stat-card" style={{ borderLeft: `4px solid ${isNetSurplus ? '#10b981' : '#ef4444'}`, position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 0, right: 0, width: 64, height: 64, background: `rgba(${isNetSurplus ? '16,185,129' : '239,68,68'},0.06)`, borderRadius: '0 0 0 64px', pointerEvents: 'none' }} />
        <div className={`stat-icon ${isNetSurplus ? 'green' : 'red'}`}><Activity size={20} /></div>
        <div className="stat-body">
          <span className="stat-label">Net Cash Position</span>
          <span className="stat-value" style={{ color: isNetSurplus ? '#10b981' : '#ef4444' }}>{fmtCurr(netPos)}</span>
          <span className="stat-meta" style={{ color: isNetSurplus ? 'var(--accent-success)' : 'var(--accent-danger)', fontWeight: 600 }}>
            {isNetSurplus ? 'Extra Cash Available' : 'Cash Low — Be Careful'}
          </span>
        </div>
      </div>

      {/* 5. CFO Health */}
      <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 0, right: 0, width: 64, height: 64, background: 'rgba(139,92,246,0.06)', borderRadius: '0 0 0 64px', pointerEvents: 'none' }} />
        <div className="stat-icon purple"><Shield size={20} /></div>
        <div className="stat-body" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="stat-label">Cash Health Score</span>
            <span className="badge badge-purple" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>Grade {cfoHealth?.grade || '—'}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem' }}>
            <span className="stat-value" style={{ color: hColor }}>{hScore}</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>/ 100</span>
          </div>
          <div style={{ height: 6, background: 'var(--glass-border)', borderRadius: 99, overflow: 'hidden', marginTop: 4 }}>
            <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, hScore))}%`, background: hColor, borderRadius: 99, transition: 'width 0.8s ease' }} />
          </div>
        </div>
      </div>

      {/* 6. Level & Savings */}
      <div className="stat-card" style={{ borderLeft: '4px solid #f59e0b', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: 0, right: 0, width: 64, height: 64, background: 'rgba(245,158,11,0.06)', borderRadius: '0 0 0 64px', pointerEvents: 'none' }} />
        <div className="stat-icon amber"><Star size={20} /></div>
        <div className="stat-body" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="stat-label" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              <span>{li.badge || '⭐'}</span> {li.name || 'Trainee CFO'}
            </span>
            <span className="badge badge-amber" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>Lv.{li.level || 1}</span>
          </div>
          <span className="stat-value" style={{ color: '#f59e0b' }}>{fmtCurr(rewards?.totalSavings || 0)}</span>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{pts} pts earned</span>
            {li.next && <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)' }}>{li.needed} to {li.next}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ALERT BANNER ─────────────────────────────────────────────────────────────
function AlertBanner({ alert }) {
  const map = {
    SAVING:   { cls: 'badge-green',  border: 'rgba(16,185,129,0.2)',  bg: 'rgba(16,185,129,0.06)' },
    COLLECTION:{ cls: 'badge-red',   border: 'rgba(239,68,68,0.2)',   bg: 'rgba(239,68,68,0.06)'  },
    CASHFLOW:  { cls: 'badge-amber', border: 'rgba(245,158,11,0.2)',  bg: 'rgba(245,158,11,0.06)' },
  };
  const s = map[alert.type] || map.CASHFLOW;
  return (
    <div style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: 'var(--radius-md)', padding: '0.65rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
      <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>{alert.emoji}</span>
      <div>
        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>{alert.title}</div>
        <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{alert.message}</div>
      </div>
    </div>
  );
}

// ─── PRIORITY BADGE ───────────────────────────────────────────────────────────
function PriBadge({ label, emoji, _color }) {
  if (!label) return null;
  const clsMap = {
    'PAY NOW': 'badge-red', 'PAY SOON': 'badge-amber', 'PLAN': 'badge-amber',
    'HOLD': 'badge-green', 'COLLECT IMMEDIATELY': 'badge-red', 'FOLLOW UP': 'badge-amber',
    'EXPECTED': 'badge-blue', 'LOW PRIORITY': 'badge-green'
  };
  return <span className={`badge ${clsMap[label] || 'badge-blue'}`}>{emoji} {label}</span>;
}

// ─── ACTION CARD (dashboard) ──────────────────────────────────────────────────
function ActionCard({ action, onMarkDone }) {
  const [done, setDone] = useState(false);
  if (done) return null;
  const colorMap = { 'PAY NOW': '#ef4444', 'PAY SOON': '#f97316', 'PLAN': '#f59e0b', 'HOLD': '#10b981' };
  const c = colorMap[action.priority?.label] || 'var(--accent-primary)';
  return (
    <div style={{ background: 'var(--glass-bg-subtle)', border: `1px solid var(--glass-border)`, borderLeft: `3px solid ${c}`, borderRadius: 'var(--radius-md)', padding: '0.85rem 1rem', display: 'flex', alignItems: 'flex-start', gap: '0.85rem', transition: 'background var(--transition-fast)' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: 5 }}>
          <PriBadge {...(action.priority || {})} />
          <span style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-primary)' }}>{action.party}</span>
          <span style={{ fontWeight: 700, color: 'var(--accent-success)', fontSize: '0.875rem' }}>{fmtFull(action.amount)}</span>
        </div>
        {action.discount && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.22)', borderRadius: 'var(--radius-sm)', padding: '3px 8px', fontSize: '0.75rem', color: 'var(--accent-success)', marginBottom: 4 }}>
            <Zap size={11} />
            Save {fmtFull(action.discount.discountAmount)} — Pay {fmtFull(action.discount.netAmount)} by <strong>{fmtDate(action.discount.paymentDate)}</strong> ({action.discount.expiresInDays}d left)
          </div>
        )}
        {action.isOverdue && <span className="badge badge-red">⚠ OVERDUE</span>}
      </div>
      <button className="btn btn-success btn-sm" style={{ flexShrink: 0 }}
        onClick={() => { setDone(true); onMarkDone(action); }}>
        <CheckCircle2 size={13} /> Done
      </button>
    </div>
  );
}

// ─── STAT CARD ────────────────────────────────────────────────────────────────
function StatCard({ label, value, subLabel, iconCls, icon }) {
  return (
    <div className="stat-card card-hover" style={{ flex: 1, minWidth: 160 }}>
      <div className={`stat-icon ${iconCls}`}>{icon}</div>
      <div className="stat-body">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {subLabel && <div className="stat-meta">{subLabel}</div>}
      </div>
    </div>
  );
}

// ─── SECTION LABEL ────────────────────────────────────────────────────────────
function SecLabel({ children }) {
  return <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-tertiary)', marginBottom: '0.65rem' }}>{children}</div>;
}

// ─── TAB NAV ──────────────────────────────────────────────────────────────────
// ─── TAB NAV (SYSTEM PILL SWITCHER WITH ICONS) ─────────────────────────────────
function TabBar({ tabs, active, onChange }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.35rem',
      background: 'var(--bg-secondary)',
      border: '1px solid var(--glass-border)',
      borderRadius: 'var(--radius-lg)',
      padding: '0.35rem',
      marginBottom: '1.5rem',
      overflowX: 'auto'
    }}>
      {tabs.map(t => {
        const IconComponent = t.icon;
        const isActive = active === t.id;
        return (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.5rem 0.9rem',
              fontSize: '0.8rem',
              fontWeight: isActive ? 600 : 500,
              borderRadius: 'var(--radius-md)',
              border: isActive ? '1px solid rgba(255,255,255,0.15)' : '1px solid transparent',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              background: isActive ? 'var(--accent-primary)' : 'transparent',
              color: isActive ? '#ffffff' : 'var(--text-secondary)',
              boxShadow: isActive ? '0 2px 8px rgba(59, 130, 246, 0.25)' : 'none',
              transition: 'all var(--transition-fast)'
            }}
          >
            {IconComponent && <IconComponent size={14} style={{ flexShrink: 0 }} />}
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════════
function DashboardTab({ data, onMarkDone }) {
  if (!data) return <div className="page-loading"><div className="loader" /><span>Loading CFO Dashboard…</span></div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

      {/* Alerts */}
      {data.alerts?.length > 0 && (
        <div>
          <SecLabel>⚡ Smart Alerts</SecLabel>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.alerts.map((a, i) => <AlertBanner key={i} alert={a} />)}
          </div>
        </div>
      )}

      {/* Today's Actions */}
      <div>
        <SecLabel>🔴 Action Required Today</SecLabel>
        {data.todaysActions?.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.todaysActions.map((a, i) => <ActionCard key={i} action={a} onMarkDone={onMarkDone} />)}
          </div>
        ) : (
          <div className="content-card" style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--accent-success)', fontSize: '0.875rem' }}>
            ✅ No critical actions required today — well managed!
          </div>
        )}
      </div>

      {/* Quick KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
        <StatCard label="Discount Opportunities" value={fmtCurr(data.discountOpportunity)} subLabel="Available now" iconCls="green" icon={<Percent size={20} />} />
        <StatCard label="Overdue Receivables"    value={fmtCurr(data.overdueReceivable)}   subLabel="Needs collection" iconCls="red"   icon={<AlertTriangle size={20} />} />
        <StatCard label="Available for Payment"  value={fmtCurr(data.cashPosition?.availableForPayment)} subLabel={`Min reserve: ${fmtCurr(data.cashPosition?.minReserve)}`} iconCls="blue" icon={<Shield size={20} />} />
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: PAYABLES
// ═══════════════════════════════════════════════════════════════════════════════
function PayablesTab({ onMarkDone }) {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    fetch(`${API}/payables`).then(r => r.json()).then(setData).catch(console.error);
  }, []);

  if (!data) return <div className="page-loading"><div className="loader" /><span>Loading payables…</span></div>;

  const filtered = (data.payables || []).filter(p => {
    const ms = !search || (p.party || '').toLowerCase().includes(search.toLowerCase());
    if (filter === 'DISCOUNT') return ms && p.discount;
    if (filter === 'OVERDUE')  return ms && p.isOverdue;
    if (filter === 'PAY_NOW')  return ms && p.score >= 75;
    return ms;
  });

  return (
    <div>
      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
        <StatCard label="Total Outstanding"  value={fmtCurr(data.summary?.totalOutstanding)}  iconCls="red"   icon={<CreditCard size={20} />} />
        <StatCard label="Pay Now (Critical)" value={data.summary?.payNow}                     iconCls="amber" icon={<AlertTriangle size={20} />} />
        <StatCard label="Discount Savings"   value={fmtCurr(data.summary?.totalDiscountSaving)} subLabel="Available" iconCls="green" icon={<Zap size={20} />} />
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginBottom: '0.9rem', alignItems: 'center' }}>
        <input className="flex-1" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search supplier…"
          style={{ minWidth: 160, flex: 1, background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', padding: '0.4rem 0.75rem', fontSize: '0.855rem' }} />
        <div style={{ display: 'flex', background: 'var(--bg-secondary)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.2rem' }}>
          {['ALL', 'PAY_NOW', 'DISCOUNT', 'OVERDUE'].map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{
              padding: '0.35rem 0.75rem', fontSize: '0.775rem', fontWeight: 600, borderRadius: 'var(--radius-sm)',
              border: 'none', cursor: 'pointer',
              background: filter === f ? 'var(--accent-primary)' : 'transparent',
              color: filter === f ? '#fff' : 'var(--text-secondary)',
              transition: 'all var(--transition-fast)'
            }}>{f.replace('_', ' ')}</button>
          ))}
        </div>
      </div>

      {filter === 'DISCOUNT' && (
        <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: 'var(--radius-md)', padding: '0.65rem 1rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.82rem' }}>
          <Zap size={16} color="var(--accent-success)" />
          <div>
            Showing all invoices with <strong>Early Payment Discounts</strong>. Note the <strong>Payment Date</strong> to pay on time and claim cash savings!
          </div>
        </div>
      )}

      {/* Table */}
      <div className="content-card">
        <div className="table-responsive">
          <table className="page-table">
            <thead>
              <tr>
                <th>Priority</th><th>Score</th><th>Supplier</th><th className="text-right">Invoice</th>
                <th className="text-right">Outstanding</th><th>Invoice Date</th><th>Due Date</th>
                <th>Discount &amp; Payment Date</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: '2rem' }}>No payables found</td></tr>
              )}
              {filtered.map((p, i) => (
                <React.Fragment key={p.id || i}>
                  <tr className="hover-row" style={{ cursor: 'pointer' }} onClick={() => setExpanded(expanded === i ? null : i)}>
                    <td><PriBadge {...(p.priority || {})} /></td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <div style={{ width: 42, height: 5, background: 'var(--glass-border)', borderRadius: 99, overflow: 'hidden' }}>
                          <div style={{ width: `${p.score}%`, height: '100%', background: p.score >= 75 ? 'var(--accent-danger)' : p.score >= 50 ? 'var(--accent-warning)' : 'var(--accent-primary)', borderRadius: 99 }} />
                        </div>
                        <span className="muted" style={{ fontSize: '0.8rem' }}>{p.score}</span>
                      </div>
                    </td>
                    <td style={{ fontWeight: 600 }}>{p.party}</td>
                    <td className="text-right muted">{fmtFull(p.invoiceAmount)}</td>
                    <td className="text-right accent-blue" style={{ fontWeight: 700 }}>{fmtFull(p.outstanding)}</td>
                    <td className="muted">{fmtDate(p.invoiceDate)}</td>
                    <td className={p.isOverdue ? 'accent-danger' : 'muted'} style={{ fontWeight: p.isOverdue ? 700 : 400 }}>{fmtDate(p.dueDate)}</td>
                    <td>
                      {p.discount ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <span className="badge badge-green" style={{ width: 'fit-content' }}>
                            <Zap size={10} /> {p.discount.discountPct}% = {fmtFull(p.discount.discountAmount)}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: (p.discount.expiresInDays <= 2 ? 'var(--accent-danger)' : 'var(--accent-warning)'), fontWeight: 600, display: 'flex', alignItems: 'center', gap: 3 }}>
                            <Calendar size={11} /> Pay by: {fmtDate(p.discount.paymentDate)} ({p.discount.expiresInDays}d left)
                          </span>
                        </div>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td>
                      <button className="btn btn-success btn-sm"
                        onClick={e => { e.stopPropagation(); onMarkDone({ party: p.party, amount: p.outstanding, type: 'PAYABLE', discount: p.discount }); }}>
                        ✓ Done
                      </button>
                    </td>
                  </tr>
                  {expanded === i && p.recommendation && (
                    <tr>
                      <td colSpan={9} style={{ background: 'var(--glass-bg-subtle)', padding: '0.9rem 1rem' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem', fontSize: '0.78rem' }}>
                          {[['WHAT', p.recommendation.what], ['WHY', p.recommendation.why], ['WHEN', p.recommendation.when], ['BENEFIT', p.recommendation.benefit], ['RISK', p.recommendation.risk]].map(([k, v]) => (
                            <div key={k}>
                              <div style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>{k}</div>
                              <div style={{ color: 'var(--text-secondary)' }}>{v}</div>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: DISCOUNTS
// ═══════════════════════════════════════════════════════════════════════════════
function DiscountsTab({ onMarkDone, onNavigateRules }) {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    fetch(`${API}/payables`).then(r => r.json()).then(setData).catch(console.error);
  }, []);

  if (!data) return <div className="page-loading"><div className="loader" /><span>Loading discount opportunities…</span></div>;

  const discountPayables = (data.payables || []).filter(p => {
    const ms = !search || (p.party || '').toLowerCase().includes(search.toLowerCase());
    return ms && p.discount;
  });

  const totalDiscountSaving = discountPayables.reduce((s, p) => s + (p.discount?.discountAmount || 0), 0);
  const totalNetPayable = discountPayables.reduce((s, p) => s + (p.discount?.netAmount || p.outstanding), 0);
  const expiringSoonCount = discountPayables.filter(p => (p.discount?.expiresInDays || 0) <= 3).length;

  return (
    <div>
      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
        <StatCard label="Total Discount Savings" value={fmtCurr(totalDiscountSaving)} subLabel="Available to claim" iconCls="green" icon={<Zap size={20} />} />
        <StatCard label="Net Payable to Claim"   value={fmtCurr(totalNetPayable)}       subLabel="After discounts" iconCls="blue"  icon={<CreditCard size={20} />} />
        <StatCard label="Eligible Invoices"      value={discountPayables.length}         subLabel="Suppliers offering discounts" iconCls="purple" icon={<Percent size={20} />} />
        <StatCard label="Expiring Soon (≤3d)"    value={expiringSoonCount}               subLabel="Urgent payments" iconCls={expiringSoonCount > 0 ? "red" : "green"} icon={<Clock size={20} />} />
      </div>

      {/* Action Banner */}
      <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: 'var(--radius-md)', padding: '0.85rem 1.15rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <Zap size={20} color="var(--accent-success)" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-primary)' }}>
              Early Payment &amp; Cash Discount Opportunities
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Pay on or before the <strong>Payment Date</strong> to claim discount savings before terms expire.
            </div>
          </div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={onNavigateRules} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          ⚙️ Manage Discount Rules
        </button>
      </div>

      {/* Filter / Search */}
      <div style={{ marginBottom: '0.9rem' }}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search supplier with discount…"
          style={{ width: '100%', maxWidth: '400px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', padding: '0.4rem 0.75rem', fontSize: '0.855rem' }}
        />
      </div>

      {/* Table */}
      <div className="content-card">
        <div className="table-responsive">
          <table className="page-table">
            <thead>
              <tr>
                <th>Priority</th>
                <th>Supplier</th>
                <th className="text-right">Original Bill</th>
                <th className="text-right">Discount Savings</th>
                <th className="text-right">Net Amount to Pay</th>
                <th>Invoice Date</th>
                <th style={{ color: 'var(--accent-warning)', fontWeight: 700 }}>📅 Payment Date (Deadline)</th>
                <th>Expires In</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {discountPayables.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: '3rem 1rem' }}>
                    <div style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>💰</div>
                    <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                      No active discount invoices found
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', maxWidth: '420px', margin: '0 auto 1rem' }}>
                      Add or configure supplier discount rules in the <strong>⚙️ Rules</strong> tab to start auto-detecting early-payment savings.
                    </div>
                    <button className="btn btn-primary btn-sm" onClick={onNavigateRules}>
                      + Configure Rules
                    </button>
                  </td>
                </tr>
              )}
              {discountPayables.map((p, i) => {
                const exp = p.discount?.expiresInDays || 0;
                const isUrgent = exp <= 2;
                return (
                  <React.Fragment key={p.id || i}>
                    <tr className="hover-row" style={{ cursor: 'pointer' }} onClick={() => setExpanded(expanded === i ? null : i)}>
                      <td><PriBadge {...(p.priority || {})} /></td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.party}</div>
                        {p.discount?.ruleName && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Rule: {p.discount.ruleName}</div>
                        )}
                      </td>
                      <td className="text-right muted">{fmtFull(p.invoiceAmount)}</td>
                      <td className="text-right accent" style={{ fontWeight: 700 }}>
                        <span className="badge badge-green">
                          <Zap size={10} /> {p.discount?.discountPct}% ({fmtFull(p.discount?.discountAmount)})
                        </span>
                      </td>
                      <td className="text-right accent-blue" style={{ fontWeight: 800, fontSize: '0.95rem' }}>
                        {fmtFull(p.discount?.netAmount)}
                      </td>
                      <td className="muted">{fmtDate(p.invoiceDate)}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Calendar size={14} color={isUrgent ? 'var(--accent-danger)' : 'var(--accent-warning)'} />
                          <strong style={{ color: isUrgent ? 'var(--accent-danger)' : 'var(--text-primary)', fontSize: '0.875rem' }}>
                            {fmtDate(p.discount?.paymentDate)}
                          </strong>
                        </div>
                      </td>
                      <td>
                        {isUrgent ? (
                          <span className="badge badge-red">🔥 {exp === 0 ? 'Expires TODAY' : `${exp}d left`}</span>
                        ) : exp <= 5 ? (
                          <span className="badge badge-amber">⏱️ {exp}d left</span>
                        ) : (
                          <span className="badge badge-blue">🗓️ {exp}d left</span>
                        )}
                      </td>
                      <td>
                        <button className="btn btn-success btn-sm"
                          onClick={e => { e.stopPropagation(); onMarkDone({ party: p.party, amount: p.outstanding, type: 'PAYABLE', discount: p.discount }); }}>
                          ✓ Mark Paid
                        </button>
                      </td>
                    </tr>
                    {expanded === i && p.recommendation && (
                      <tr>
                        <td colSpan={9} style={{ background: 'var(--glass-bg-subtle)', padding: '0.9rem 1rem' }}>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', fontSize: '0.78rem' }}>
                            <div>
                              <div style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: 3 }}>WHAT TO PAY</div>
                              <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Pay {fmtFull(p.discount?.netAmount)} (Saving {fmtFull(p.discount?.discountAmount)})</div>
                            </div>
                            <div>
                              <div style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--accent-warning)', textTransform: 'uppercase', marginBottom: 3 }}>📅 PAYMENT DEADLINE</div>
                              <div style={{ color: 'var(--accent-warning)', fontWeight: 700 }}>Pay on or before {fmtDate(p.discount?.paymentDate)} ({exp} days left)</div>
                            </div>
                            <div>
                              <div style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: 3 }}>DISCOUNT BENEFIT</div>
                              <div style={{ color: 'var(--accent-success)' }}>{p.recommendation.benefit}</div>
                            </div>
                            <div>
                              <div style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: 3 }}>RISK IF DELAYED</div>
                              <div style={{ color: 'var(--accent-danger)' }}>{p.recommendation.risk}</div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: SUPPLIER NEGOTIATION ADVISOR
// ═══════════════════════════════════════════════════════════════════════════════
function SupplierAdvisorTab({ onNavigateRules, showToast }) {
  const [data, setData] = useState(null);
  const [period, setPeriod] = useState('LAST_FY');
  const [search, setSearch] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState(null);

  const load = (p) => {
    fetch(`${API}/supplier-negotiation-advisor?period=${p}`)
      .then(r => r.json())
      .then(setData)
      .catch(console.error);
  };

  useEffect(() => { load(period); }, [period]);

  const copyPitch = (sup) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(sup.pitchText);
    }
    showToast(`Negotiation pitch for ${sup.partyName} copied!`);
  };

  if (!data) return <div className="page-loading"><div className="loader" /><span>Analyzing supplier purchase volumes…</span></div>;

  const filtered = (data.suppliers || []).filter(s =>
    !search || s.partyName.toLowerCase().includes(search.toLowerCase().trim())
  );

  return (
    <div>
      {/* Top Banner */}
      <div style={{ background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.22)', borderRadius: 'var(--radius-md)', padding: '0.9rem 1.25rem', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <TrendingUp size={22} color="var(--accent-primary)" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
              🤝 Supplier Volume &amp; Early-Pay Negotiation Advisor
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Leverage your annual purchase turnover to negotiate extended credit periods (45–60 days) and upfront volume rebates.
            </div>
          </div>
        </div>

        {/* Period Selector */}
        <div style={{ display: 'flex', background: 'var(--bg-secondary)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.2rem' }}>
          {[
            ['LAST_FY', '⏮️ Last FY (2025-26)'],
            ['CURRENT_FY', '📅 Current FY (2026-27)'],
            ['COMBINED_2YR', '📈 2-Year Combined']
          ].map(([p, label]) => (
            <button key={p} onClick={() => setPeriod(p)} style={{
              padding: '0.35rem 0.85rem', fontSize: '0.775rem', fontWeight: 600, borderRadius: 'var(--radius-sm)',
              border: 'none', cursor: 'pointer',
              background: period === p ? 'var(--accent-primary)' : 'transparent',
              color: period === p ? '#fff' : 'var(--text-secondary)',
              transition: 'all var(--transition-fast)'
            }}>{label}</button>
          ))}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
        <StatCard label="Turnover Analyzed" value={fmtCurr(data.summary?.totalTurnoverAnalyzed)} subLabel={`${data.summary?.totalSuppliers} qualified suppliers`} iconCls="blue" icon={<CreditCard size={20} />} />
        <StatCard label="Negotiable Savings" value={fmtCurr(data.summary?.totalPotentialSavings)} subLabel="Extra annual profit potential" iconCls="green" icon={<Zap size={20} />} />
        <StatCard label="Anchor Partners (₹1Cr+)" value={data.summary?.tier1Count} subLabel="Maximum leverage (Demand 60d)" iconCls="purple" icon={<Shield size={20} />} />
        <StatCard label="Core Suppliers (₹50L+)" value={data.summary?.tier2Count} subLabel="High leverage (Demand 45d)" iconCls="amber" icon={<Percent size={20} />} />
      </div>

      {/* Search Filter */}
      <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search major supplier (e.g. Bayer, VNR, Mahyco, Paradeep)..."
          style={{ width: '100%', maxWidth: '420px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', padding: '0.45rem 0.75rem', fontSize: '0.855rem' }}
        />
        <span className="muted" style={{ fontSize: '0.8rem' }}>Showing {filtered.length} suppliers</span>
      </div>

      {/* Table */}
      <div className="content-card">
        <div className="table-responsive">
          <table className="page-table">
            <thead>
              <tr>
                <th>Tier</th>
                <th>Supplier Name</th>
                <th className="text-right">Selected Turnover</th>
                <th className="text-right">Invoices</th>
                <th className="text-right">Last FY</th>
                <th className="text-right">Current FY</th>
                <th>YoY Growth</th>
                <th style={{ color: 'var(--accent-primary)', fontWeight: 700 }}>Target Credit</th>
                <th style={{ color: 'var(--accent-success)', fontWeight: 700 }}>Target Rebate</th>
                <th className="text-right" style={{ color: 'var(--accent-success)' }}>Potential Profit</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={11} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: '2rem' }}>No suppliers found</td></tr>
              )}
              {filtered.map((s, i) => (
                <React.Fragment key={s.partyName || i}>
                  <tr className="hover-row" style={{ cursor: 'pointer' }} onClick={() => setSelectedSupplier(selectedSupplier === i ? null : i)}>
                    <td>
                      <span className={`badge ${s.tierBadge.includes('Tier 1') ? 'badge-purple' : s.tierBadge.includes('Tier 2') ? 'badge-blue' : s.tierBadge.includes('Tier 3') ? 'badge-amber' : 'badge-sky'}`}>
                        {s.tierBadge}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{s.partyName}</td>
                    <td className="text-right accent-blue" style={{ fontWeight: 700 }}>{fmtFull(s.selectedVolume)}</td>
                    <td className="text-right muted">{s.invoiceCount}</td>
                    <td className="text-right muted">{fmtCurr(s.lastYearVolume)}</td>
                    <td className="text-right muted">{fmtCurr(s.currentYearVolume)}</td>
                    <td>
                      {s.yoyGrowth !== null ? (
                        <span className={`badge ${s.yoyGrowth >= 0 ? 'badge-green' : 'badge-red'}`}>
                          {s.yoyGrowth >= 0 ? `+${s.yoyGrowth}%` : `${s.yoyGrowth}%`}
                        </span>
                      ) : <span className="muted">—</span>}
                    </td>
                    <td><strong style={{ color: 'var(--accent-primary)' }}>{s.targetCreditDays} Days</strong></td>
                    <td><strong style={{ color: 'var(--accent-success)' }}>{s.targetRebatePct}%</strong></td>
                    <td className="text-right accent" style={{ fontWeight: 800 }}>+{fmtFull(s.potentialSavings)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }} onClick={e => e.stopPropagation()}>
                        <button className="btn btn-ghost btn-sm" title="Copy Negotiation Pitch" onClick={() => copyPitch(s)}>
                          <Copy size={13} /> Pitch
                        </button>
                        <button className="btn btn-primary btn-sm" title="Configure Discount Rule" onClick={onNavigateRules}>
                          + Rule
                        </button>
                      </div>
                    </td>
                  </tr>
                  {selectedSupplier === i && (
                    <tr>
                      <td colSpan={11} style={{ background: 'var(--glass-bg-subtle)', padding: '1rem 1.25rem' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
                          <div>
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: 4 }}>
                              🎯 Strategic Recommendation
                            </div>
                            <div style={{ fontSize: '0.855rem', color: 'var(--text-primary)', fontWeight: 600, marginBottom: 6 }}>
                              {s.recommendedTerms}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                              Based on {fmtFull(s.selectedVolume)} annual turnover, you are one of {s.partyName}'s key regional accounts. Citing these numbers gives you strong leverage to secure improved margins.
                            </div>
                          </div>
                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent-primary)', textTransform: 'uppercase' }}>
                                📱 Pre-Drafted ASM Negotiation Pitch
                              </span>
                              <button className="btn btn-ghost btn-sm" style={{ padding: '2px 8px', fontSize: '0.72rem' }} onClick={() => copyPitch(s)}>
                                <Copy size={11} /> Copy Pitch Text
                              </button>
                            </div>
                            <pre style={{ background: 'var(--bg-secondary)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.75rem', fontSize: '0.76rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', maxHeight: '140px', overflowY: 'auto', fontFamily: 'inherit' }}>
                              {s.pitchText}
                            </pre>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: ANNUAL ITEM PURCHASE & DEMAND PLANNER
// ═══════════════════════════════════════════════════════════════════════════════
function PurchasePlannerTab() {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('ALL');
  const [growthBuffer, setGrowthBuffer] = useState(1.10);

  useEffect(() => {
    fetch(`${API}/annual-purchase-planner?group=${encodeURIComponent(group)}&search=${encodeURIComponent(search)}`)
      .then(r => r.json())
      .then(setData)
      .catch(console.error);
  }, [group, search]);

  if (!data) return <div className="page-loading"><div className="loader" /><span>Loading annual item purchase planner…</span></div>;

  const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];

  const chartData = (data.monthlySummary || []).map(m => ({
    month: m.month,
    'Last Year Spend (₹ Lakhs)': Math.round(m.lastYearAmount / 100000),
    'Quantity (Units)': m.lastYearQty
  }));

  const exportCsv = () => {
    const headers = ['Item Name', 'Category', 'Manufacturer', 'Peak Season', 'Peak Month', 'Advance Booking Window', 'Last Year Total Qty', 'Projected Qty', ...MONTHS.map(m => `${m} Qty`), 'Last Year Spend (₹)'];
    const rows = (data.items || []).map(it => [
      `"${(it.name || '').replace(/"/g, '""')}"`,
      `"${it.group}"`,
      `"${it.mfg}"`,
      `"${it.season}"`,
      `"${it.peakMonth}"`,
      `"${it.advanceBookingWindow}"`,
      it.totalLastYearQty,
      Math.round(it.totalLastYearQty * growthBuffer),
      ...it.monthlyQty,
      it.totalLastYearAmount
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Annual_Item_Purchase_Plan_${group}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div>
      {/* Header Banner */}
      <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.22)', borderRadius: 'var(--radius-md)', padding: '0.9rem 1.25rem', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Package size={22} color="var(--accent-success)" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
              📦 Annual Item Purchase &amp; Seasonality Demand Planner
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Month-wise customer demand and inventory procurement planning based on <strong>Last Year Net Sales (Sales minus Sale Returns)</strong>. Pre-book peak seasonal lines to lock in manufacturer volume rebates.
            </div>
          </div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={exportCsv} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <Download size={14} /> Export Plan (CSV)
        </button>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
        <StatCard label="Net Annual Sales Value"    value={fmtCurr(data.summary?.totalLastYearSpend)} subLabel="Net of sale returns (FY 25-26)" iconCls="blue" icon={<CreditCard size={20} />} />
        <StatCard label="Net Sell Qty (Units)"      value={(data.summary?.totalLastYearUnits || 0).toLocaleString()} subLabel={`Gross ${data.summary?.totalGrossUnits?.toLocaleString() || 0} − Returns ${data.summary?.totalReturnUnits?.toLocaleString() || 0}`} iconCls="purple" icon={<Package size={20} />} />
        <StatCard label="Kharif Peak Month"         value="May (₹1.85 Cr)" subLabel="Pre-season booking surge" iconCls="amber" icon={<Calendar size={20} />} />
        <StatCard label="Rabi Peak Month"           value="December (₹1.05 Cr)" subLabel="Second major seasonal surge" iconCls="green" icon={<Calendar size={20} />} />
      </div>

      {/* Month-by-Month Spend Chart */}
      <div className="content-card" style={{ marginBottom: '1.25rem' }}>
        <div className="content-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="content-card-title">
            <BarChart2 size={16} color="var(--accent-primary)" /> Last Year Month-Wise Net Sales Demand (in ₹ Lakhs)
          </span>
          <span className="muted" style={{ fontSize: '0.75rem' }}>Apr 2025 – Mar 2026</span>
        </div>
        <div className="chart-area" style={{ height: 230 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 5 }}>
              <defs>
                <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="month" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--text-tertiary)', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${v}L`} />
              <Tooltip contentStyle={{ background: 'var(--bg-secondary)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)', fontSize: '0.78rem' }}
                formatter={(v, name) => [`₹${v} Lakhs`, name]} />
              <Area type="monotone" dataKey="Last Year Spend (₹ Lakhs)" stroke="#10b981" fill="url(#spendGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Controls & Category Filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search item or brand (e.g. 20.20.0.13, Arize, VNR, Kaveri)..."
            style={{ width: '280px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', padding: '0.4rem 0.75rem', fontSize: '0.855rem' }}
          />
          <select value={group} onChange={e => setGroup(e.target.value)} style={{ padding: '0.4rem 0.75rem', fontSize: '0.82rem' }}>
            {(data.availableGroups || []).map(g => (
              <option key={g} value={g}>{g === 'ALL' ? 'All Categories' : g}</option>
            ))}
          </select>
        </div>

        {/* Growth Buffer Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span className="muted" style={{ fontSize: '0.75rem', fontWeight: 600 }}>Demand Buffer:</span>
          <div style={{ display: 'flex', background: 'var(--bg-secondary)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.15rem' }}>
            {[
              [1.0, '0% (Exact)'],
              [1.10, '+10% Growth'],
              [1.20, '+20% Peak']
            ].map(([b, l]) => (
              <button key={b} onClick={() => setGrowthBuffer(b)} style={{
                padding: '0.25rem 0.65rem', fontSize: '0.72rem', fontWeight: 600, borderRadius: 'var(--radius-sm)',
                border: 'none', cursor: 'pointer',
                background: growthBuffer === b ? 'var(--accent-primary)' : 'transparent',
                color: growthBuffer === b ? '#fff' : 'var(--text-secondary)'
              }}>{l}</button>
            ))}
          </div>
        </div>
      </div>

      {/* Item Month-Wise Demand Grid */}
      <div className="content-card">
        <div className="table-responsive">
          <table className="page-table" style={{ fontSize: '0.8rem' }}>
            <thead>
              <tr>
                <th style={{ minWidth: 180 }}>Item Name &amp; Brand</th>
                <th>Season &amp; Window</th>
                <th className="text-right" title="Gross Sales minus Sale Returns">Last Year Net Sell</th>
                <th className="text-right" style={{ color: 'var(--accent-primary)', fontWeight: 700 }} title="Recommended purchase units based on net sales + buffer">Projected Purchase</th>
                {MONTHS.map(m => (
                  <th key={m} className="text-right" style={{ minWidth: 42, padding: '6px 4px' }}>{m}</th>
                ))}
                <th className="text-right" style={{ minWidth: 90 }}>Net Sales (₹)</th>
              </tr>
            </thead>
            <tbody>
              {(data.items || []).length === 0 && (
                <tr><td colSpan={17} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: '2rem' }}>No items found matching filter</td></tr>
              )}
              {(data.items || []).map((it, i) => {
                const projected = Math.round(it.totalLastYearQty * growthBuffer);
                return (
                  <tr key={it.itemCode || i} className="hover-row">
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{it.name}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                        {it.mfg} · <span className="badge badge-sky" style={{ fontSize: '0.65rem', padding: '1px 5px' }}>{it.group}</span>
                      </div>
                    </td>
                    <td>
                      <div>
                        <span className={`badge ${it.season.includes('Kharif') ? 'badge-amber' : it.season.includes('Rabi') ? 'badge-green' : 'badge-blue'}`} style={{ fontSize: '0.72rem' }}>
                          {it.season}
                        </span>
                        <div style={{ fontSize: '0.68rem', color: 'var(--accent-warning)', marginTop: 2 }}>
                          📅 Pre-book: {it.advanceBookingWindow}
                        </div>
                      </div>
                    </td>
                    <td className="text-right">
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{it.totalLastYearQty.toLocaleString()}</div>
                      {it.returnLastYearQty > 0 && (
                        <div style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)' }}>
                          Gross {it.grossLastYearQty} − Ret {it.returnLastYearQty}
                        </div>
                      )}
                    </td>
                    <td className="text-right accent-blue" style={{ fontWeight: 800 }}>{projected.toLocaleString()}</td>
                    {it.monthlyQty.map((q, mIdx) => {
                      const isPeak = q > 0 && q === Math.max(...it.monthlyQty);
                      return (
                        <td key={mIdx} className="text-right" style={{
                          padding: '6px 4px',
                          background: isPeak ? 'rgba(59, 130, 246, 0.15)' : q > 0 ? 'rgba(255, 255, 255, 0.02)' : 'transparent',
                          color: isPeak ? 'var(--accent-primary)' : q > 0 ? 'var(--text-primary)' : 'var(--text-tertiary)',
                          fontWeight: isPeak ? 700 : 400
                        }}>
                          {q > 0 ? q.toLocaleString() : '—'}
                        </td>
                      );
                    })}
                    <td className="text-right accent" style={{ fontWeight: 700 }}>{fmtFull(it.totalLastYearAmount)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: RECEIVABLES
// ═══════════════════════════════════════════════════════════════════════════════
function ReceivablesTab({ onMarkDone }) {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');

  useEffect(() => {
    fetch(`${API}/receivables`).then(r => r.json()).then(setData).catch(console.error);
  }, []);

  if (!data) return <div className="page-loading"><div className="loader" /><span>Loading receivables…</span></div>;

  const filtered = (data.receivables || []).filter(r => {
    const ms = !search || (r.party || '').toLowerCase().includes(search.toLowerCase());
    if (filter === 'OVERDUE')      return ms && r.isOverdue;
    if (filter === 'COLLECT_NOW')  return ms && r.risk?.label === 'COLLECT IMMEDIATELY';
    if (filter === 'FOLLOW_UP')    return ms && r.risk?.label === 'FOLLOW UP';
    return ms;
  });

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
        <StatCard label="Total Outstanding"   value={fmtCurr(data.summary?.totalOutstanding)} iconCls="green" icon={<ArrowUpRight size={20} />} />
        <StatCard label="Collect Immediately" value={data.summary?.collectImmediately} subLabel="Critical" iconCls="red" icon={<AlertTriangle size={20} />} />
        <StatCard label="Total Overdue"       value={fmtCurr(data.summary?.totalOverdue)} subLabel="Past due date" iconCls="amber" icon={<Clock size={20} />} />
      </div>

      <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginBottom: '0.9rem', alignItems: 'center' }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search customer…"
          style={{ minWidth: 160, flex: 1, background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', borderRadius: 'var(--radius-md)', padding: '0.4rem 0.75rem', fontSize: '0.855rem' }} />
        <div style={{ display: 'flex', background: 'var(--bg-secondary)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.2rem' }}>
          {['ALL', 'COLLECT_NOW', 'FOLLOW_UP', 'OVERDUE'].map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{
              padding: '0.35rem 0.75rem', fontSize: '0.775rem', fontWeight: 600, borderRadius: 'var(--radius-sm)',
              border: 'none', cursor: 'pointer',
              background: filter === f ? 'var(--accent-primary)' : 'transparent',
              color: filter === f ? '#fff' : 'var(--text-secondary)',
              transition: 'all var(--transition-fast)'
            }}>{f.replace('_', ' ')}</button>
          ))}
        </div>
      </div>

      <div className="content-card">
        <div className="table-responsive">
          <table className="page-table">
            <thead>
              <tr>
                <th>Risk</th><th>Customer</th><th className="text-right">Invoice</th>
                <th className="text-right">Outstanding</th><th>Invoice Date</th><th>Due Date</th>
                <th>Days Outstanding</th><th>Avg Pay Days</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: '2rem' }}>No receivables found</td></tr>
              )}
              {filtered.map((r, i) => (
                <tr key={r.id || i} className="hover-row">
                  <td><PriBadge label={r.risk?.label} emoji={r.risk?.emoji} color={r.risk?.color} /></td>
                  <td style={{ fontWeight: 600 }}>{r.party}</td>
                  <td className="text-right muted">{fmtFull(r.invoiceAmount)}</td>
                  <td className="text-right accent" style={{ fontWeight: 700 }}>{fmtFull(r.outstanding)}</td>
                  <td className="muted">{fmtDate(r.invoiceDate)}</td>
                  <td className={r.isOverdue ? 'accent-danger' : 'muted'} style={{ fontWeight: r.isOverdue ? 700 : 400 }}>{fmtDate(r.dueDate)}</td>
                  <td className={r.daysOutstanding > 60 ? 'accent-danger' : 'muted'}>{r.daysOutstanding}d</td>
                  <td className="muted">{r.avgPaymentDays ? `${r.avgPaymentDays}d` : '—'}</td>
                  <td>
                    <button className="btn btn-ghost btn-sm"
                      onClick={() => onMarkDone({ party: r.party, amount: r.outstanding, type: 'RECEIVABLE', overdueCollected: r.isOverdue ? r.outstanding : 0 })}>
                      Collected
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: CASH FLOW
// ═══════════════════════════════════════════════════════════════════════════════
function CashFlowTab() {
  const [data, setData] = useState(null);
  const [view, setView] = useState('7');

  useEffect(() => {
    fetch(`${API}/cashflow-forecast`).then(r => r.json()).then(setData).catch(console.error);
  }, []);

  if (!data) return <div className="page-loading"><div className="loader" /><span>Loading cash flow forecast…</span></div>;

  const forecast = view === '7' ? data.forecast7 : view === '30' ? data.forecast30 : data.forecast90;
  const chartData = (forecast?.dailyData || []).map(d => ({
    date: d.date ? new Date(d.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '',
    'Cash Balance': d.closingCash,
    Inflow:  d.expectedIn,
    Outflow: d.expectedOut
  }));

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
        <StatCard label="Opening Cash"    value={fmtCurr(data.openingCash)}     iconCls="blue"   icon={<DollarSign size={20} />} />
        <StatCard label="Expected Inflow" value={fmtCurr(forecast?.totalIn)}    subLabel={`Next ${view} days`} iconCls="green"  icon={<ArrowUpRight size={20} />} />
        <StatCard label="Expected Outflow"value={fmtCurr(forecast?.totalOut)}   subLabel={`Next ${view} days`} iconCls="red"    icon={<ArrowDownRight size={20} />} />
        <StatCard label="Closing Cash"    value={fmtCurr(forecast?.closingCash)} subLabel="Projected" iconCls="purple" icon={<BarChart2 size={20} />} />
      </div>

      {/* Period switcher */}
      <div style={{ display: 'flex', background: 'var(--bg-secondary)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.2rem', width: 'fit-content', marginBottom: '1rem' }}>
        {[['7','7 Days'],['30','30 Days'],['90','90 Days']].map(([v, l]) => (
          <button key={v} onClick={() => setView(v)} style={{
            padding: '0.35rem 1rem', fontSize: '0.8rem', fontWeight: 600, borderRadius: 'var(--radius-sm)',
            border: 'none', cursor: 'pointer',
            background: view === v ? 'var(--accent-primary)' : 'transparent',
            color: view === v ? '#fff' : 'var(--text-secondary)',
            transition: 'all var(--transition-fast)'
          }}>{l}</button>
        ))}
      </div>

      {/* Chart */}
      <div className="content-card" style={{ marginBottom: '1.25rem' }}>
        <div className="content-card-header">
          <span className="content-card-title"><BarChart2 size={16} color="var(--accent-primary)" /> Cash Flow Forecast — Next {view} Days</span>
        </div>
        <div className="chart-area" style={{ height: 280 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
              <defs>
                <linearGradient id="cashGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#3b82f6" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="date" tick={{ fill: 'var(--text-tertiary)', fontSize: 10 }} axisLine={false} tickLine={false}
                interval={Math.max(0, Math.floor(chartData.length / 7))} />
              <YAxis tick={{ fill: 'var(--text-tertiary)', fontSize: 10 }} axisLine={false} tickLine={false}
                tickFormatter={v => fmtCurr(v)} />
              <Tooltip contentStyle={{ background: 'var(--bg-secondary)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)', fontSize: '0.78rem', color: 'var(--text-primary)' }}
                formatter={(v, n) => [fmtFull(v), n]} />
              <ReferenceLine y={data.minReserve} stroke="var(--accent-warning)" strokeDasharray="4 4"
                label={{ value: 'Min Reserve', fill: 'var(--accent-warning)', fontSize: 10 }} />
              <Area type="monotone" dataKey="Cash Balance" stroke="var(--accent-primary)" fill="url(#cashGrad)" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Table — only rows with cash movement */}
      <div className="content-card">
        <div className="content-card-header">
          <span className="content-card-title">Day-by-Day Movement</span>
        </div>
        <div className="table-responsive">
          <table className="page-table">
            <thead>
              <tr>
                <th>Date</th><th className="text-right">Inflow</th><th className="text-right">Outflow</th><th className="text-right">Closing Cash</th>
              </tr>
            </thead>
            <tbody>
              {(forecast?.dailyData || []).filter(d => d.expectedIn > 0 || d.expectedOut > 0).slice(0, 30).map((d, i) => (
                <tr key={i} className="hover-row">
                  <td className="muted">{fmtDate(d.date)}</td>
                  <td className="text-right accent">{d.expectedIn > 0 ? fmtFull(d.expectedIn) : <span className="muted">—</span>}</td>
                  <td className="text-right accent-danger">{d.expectedOut > 0 ? fmtFull(d.expectedOut) : <span className="muted">—</span>}</td>
                  <td className={`text-right ${d.closingCash >= 200000 ? '' : 'accent-danger'}`} style={{ fontWeight: 700 }}>{fmtFull(d.closingCash)}</td>
                </tr>
              ))}
              {(forecast?.dailyData || []).filter(d => d.expectedIn > 0 || d.expectedOut > 0).length === 0 && (
                <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: '2rem' }}>No day-by-day movements (no due dates set on invoices)</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: WEEKLY PLAN
// ═══════════════════════════════════════════════════════════════════════════════
function WeeklyPlanTab({ _onMarkDone }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    fetch(`${API}/weekly-plan`).then(r => r.json()).then(setData).catch(console.error);
  }, []);
  if (!data) return <div className="page-loading"><div className="loader" /><span>Loading weekly plan…</span></div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        <StatCard label="Pay This Week"    value={fmtCurr(data.summary?.totalToPay)}     iconCls="red"   icon={<CreditCard size={20} />} />
        <StatCard label="Collect This Week"value={fmtCurr(data.summary?.totalToCollect)} iconCls="green" icon={<ArrowUpRight size={20} />} />
        <StatCard label="Potential Savings"value={fmtCurr(data.summary?.potentialSavings)} iconCls="amber" icon={<Zap size={20} />} />
        <StatCard label="On Hold"          value={fmtCurr(data.summary?.totalOnHold)}    iconCls="sky"   icon={<Clock size={20} />} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.15rem' }}>

        {/* Pay */}
        <div className="content-card">
          <div className="content-card-header">
            <span className="content-card-title"><ArrowDownRight size={15} color="var(--accent-danger)" /> Money to Pay</span>
          </div>
          <div className="content-card-body">
            {data.toPay?.length === 0 && <div style={{ color: 'var(--text-tertiary)', fontSize: '0.855rem' }}>No urgent payments this week</div>}
            {(data.toPay || []).map((p, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0', borderBottom: 'var(--border-subtle)' }}>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.855rem' }}>{p.party}</div>
                  <div style={{ fontSize: '0.72rem', color: p.discount ? 'var(--accent-success)' : 'var(--text-tertiary)' }}>{p.reason}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 700, color: 'var(--accent-danger)', fontSize: '0.875rem' }}>{fmtFull(p.amount)}</div>
                  {p.discount && <div style={{ fontSize: '0.68rem', color: 'var(--accent-success)' }}>Save {fmtFull(p.discount.discountAmount)}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Collect */}
        <div className="content-card">
          <div className="content-card-header">
            <span className="content-card-title"><ArrowUpRight size={15} color="var(--accent-success)" /> Money to Collect</span>
          </div>
          <div className="content-card-body">
            {data.toCollect?.length === 0 && <div style={{ color: 'var(--text-tertiary)', fontSize: '0.855rem' }}>No urgent collections this week</div>}
            {(data.toCollect || []).map((c, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0', borderBottom: 'var(--border-subtle)' }}>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.855rem' }}>{c.party}</div>
                  <PriBadge label={c.risk?.label} emoji={c.risk?.emoji} />
                </div>
                <div style={{ fontWeight: 700, color: 'var(--accent-success)', fontSize: '0.875rem' }}>{fmtFull(c.amount)}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Hold */}
        <div className="content-card">
          <div className="content-card-header">
            <span className="content-card-title"><Clock size={15} color="var(--text-tertiary)" /> On Hold — No Urgency</span>
          </div>
          <div className="content-card-body">
            {data.toHold?.length === 0 && <div style={{ color: 'var(--text-tertiary)', fontSize: '0.855rem' }}>All payments accounted for</div>}
            {(data.toHold || []).slice(0, 8).map((h, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.6rem 0', borderBottom: 'var(--border-subtle)' }}>
                <div style={{ fontWeight: 500, color: 'var(--text-secondary)', fontSize: '0.855rem' }}>{h.party}</div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.855rem' }}>{fmtFull(h.amount)}</div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>{h.reason}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: RULES
// ═══════════════════════════════════════════════════════════════════════════════
function RulesTab() {
  const [rules, setRules] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [supplierSearch, setSupplierSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editRule, setEditRule] = useState(null);
  const [slabs, setSlabs] = useState([]);
  const [form, setForm] = useState({
    ruleName: '',
    ruleType: 'EARLY_PAYMENT_DISCOUNT',
    suppliers: [],
    supplier: '',
    discountPct: '',
    daysFrom: 0,
    daysTo: 30,
    active: true,
    notes: ''
  });

  const load = () => {
    fetch(`${API}/rules`).then(r => r.json()).then(setRules).catch(console.error);
    fetch(`${API}/suppliers`).then(r => r.json()).then(setSuppliers).catch(console.error);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    const payload = {
      ...form,
      supplier: form.suppliers.length === 1 ? form.suppliers[0] : (form.suppliers.length > 1 ? `${form.suppliers.length} Suppliers` : ''),
      slabs: slabs.length > 0 ? slabs : undefined,
      discountPct: parseFloat(form.discountPct) || 0,
      daysFrom: parseInt(form.daysFrom) || 0,
      daysTo: parseInt(form.daysTo) || 30
    };
    const url = editRule ? `${API}/rules/${editRule.id}` : `${API}/rules`;
    await fetch(url, { method: editRule ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    setShowForm(false); setEditRule(null); setSlabs([]); load();
  };

  const del = async (id) => {
    if (!window.confirm('Delete this rule?')) return;
    await fetch(`${API}/rules/${id}`, { method: 'DELETE' });
    load();
  };

  const toggleActive = async (rule) => {
    await fetch(`${API}/rules/${rule.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...rule, active: !rule.active }) });
    load();
  };

  const openNew = () => {
    setEditRule(null);
    setForm({
      ruleName: '',
      ruleType: 'EARLY_PAYMENT_DISCOUNT',
      suppliers: [],
      supplier: '',
      discountPct: '',
      daysFrom: 0,
      daysTo: 30,
      active: true,
      notes: ''
    });
    setSupplierSearch('');
    setSlabs([]);
    setShowForm(true);
  };

  const openEdit = (r) => {
    setEditRule(r);
    const initialSuppliers = Array.isArray(r.suppliers) && r.suppliers.length > 0
      ? r.suppliers
      : (r.supplier && r.supplier.trim() && !r.supplier.includes('Suppliers') ? [r.supplier.trim()] : []);
    setForm({
      ...r,
      suppliers: initialSuppliers,
      supplier: r.supplier || ''
    });
    setSupplierSearch('');
    setSlabs(r.slabs || []);
    setShowForm(true);
  };

  const filteredSuppliers = suppliers.filter(s =>
    !supplierSearch || s.name.toLowerCase().includes(supplierSearch.toLowerCase().trim())
  );

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
        <div style={{ color: 'var(--text-secondary)', fontSize: '0.855rem' }}>{rules.length} discount rule{rules.length !== 1 ? 's' : ''} configured</div>
        <button className="btn btn-primary btn-sm" onClick={openNew}><Plus size={14} /> Add Rule</button>
      </div>

      {/* Form */}
      {showForm && (
        <div className="content-card" style={{ marginBottom: '1.25rem' }}>
          <div className="content-card-header">
            <span className="content-card-title">{editRule ? 'Edit Rule' : 'New Discount Rule'}</span>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowForm(false)}><X size={14} /></button>
          </div>
          <div className="content-card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '0.9rem' }}>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600, display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Rule Name</label>
                <input type="text" value={form.ruleName} onChange={e => setForm(f => ({ ...f, ruleName: e.target.value }))} placeholder="e.g. BAYER / UPL 7%" style={{ width: '100%' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600, display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Rule Type</label>
                <select value={form.ruleType} onChange={e => setForm(f => ({ ...f, ruleType: e.target.value }))} style={{ width: '100%' }}>
                  {RULE_TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600, display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Discount %</label>
                <input type="number" value={form.discountPct} onChange={e => setForm(f => ({ ...f, discountPct: e.target.value }))} placeholder="7" style={{ width: '100%' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600, display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Days From Invoice (from)</label>
                <input type="number" value={form.daysFrom} onChange={e => setForm(f => ({ ...f, daysFrom: e.target.value }))} style={{ width: '100%' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600, display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Days From Invoice (to)</label>
                <input type="number" value={form.daysTo} onChange={e => setForm(f => ({ ...f, daysTo: e.target.value }))} style={{ width: '100%' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600, display: 'block', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Notes</label>
                <input type="text" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Optional notes" style={{ width: '100%' }} />
              </div>
            </div>

            {/* Multi-Supplier Picker */}
            <div style={{ marginBottom: '1rem', background: 'var(--glass-bg-subtle)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)', padding: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    🏢 Target Suppliers
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginLeft: '0.5rem' }}>
                    {form.suppliers.length === 0 ? '(Applies to All Suppliers)' : `(${form.suppliers.length} Selected)`}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button type="button" className="btn btn-ghost btn-sm" style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                    onClick={() => setForm(f => ({ ...f, suppliers: [] }))}>
                    Apply to All
                  </button>
                  {form.suppliers.length > 0 && (
                    <button type="button" className="btn btn-ghost btn-sm" style={{ fontSize: '0.72rem', padding: '3px 8px', color: 'var(--accent-danger)' }}
                      onClick={() => setForm(f => ({ ...f, suppliers: [] }))}>
                      Clear Selection
                    </button>
                  )}
                </div>
              </div>

              {/* Selected Chips */}
              {form.suppliers.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.65rem', maxHeight: '90px', overflowY: 'auto', padding: '6px', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', border: 'var(--border-subtle)' }}>
                  {form.suppliers.map(s => (
                    <span key={s} className="badge badge-blue" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '3px 8px', cursor: 'default' }}>
                      {s}
                      <X size={11} style={{ cursor: 'pointer' }} onClick={() => setForm(f => ({ ...f, suppliers: f.suppliers.filter(x => x !== s) }))} />
                    </span>
                  ))}
                </div>
              )}

              {/* Search & Checkbox List */}
              <div style={{ background: 'var(--bg-secondary)', border: 'var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '0.5rem' }}>
                <input
                  type="text"
                  placeholder="🔍 Search suppliers (e.g. Bayer, Aries, Sumitomo)..."
                  value={supplierSearch}
                  onChange={e => setSupplierSearch(e.target.value)}
                  style={{ width: '100%', marginBottom: '0.5rem', fontSize: '0.8rem', padding: '0.35rem 0.6rem' }}
                />
                <div style={{ maxHeight: '140px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {filteredSuppliers.slice(0, 40).map(sup => {
                    const isSelected = form.suppliers.includes(sup.name);
                    return (
                      <div
                        key={sup.name}
                        onClick={() => {
                          setForm(f => {
                            const next = isSelected ? f.suppliers.filter(x => x !== sup.name) : [...f.suppliers, sup.name];
                            return { ...f, suppliers: next };
                          });
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '5px 8px',
                          borderRadius: 'var(--radius-sm)',
                          cursor: 'pointer',
                          fontSize: '0.78rem',
                          background: isSelected ? 'rgba(59, 130, 246, 0.12)' : 'transparent',
                          color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)',
                          transition: 'background var(--transition-fast)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <input type="checkbox" checked={isSelected} readOnly style={{ cursor: 'pointer', margin: 0 }} />
                          <span style={{ fontWeight: isSelected ? 600 : 400 }}>{sup.name}</span>
                        </div>
                        {sup.outstanding > 0 && (
                          <span className="muted" style={{ fontSize: '0.72rem' }}>Due: {fmtCurr(sup.outstanding)}</span>
                        )}
                      </div>
                    );
                  })}
                  {filteredSuppliers.length === 0 && (
                    <div style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.75rem', padding: '0.5rem' }}>
                      No suppliers found matching "{supplierSearch}"
                    </div>
                  )}
                  {filteredSuppliers.length > 40 && (
                    <div style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.7rem', padding: '4px' }}>
                      Showing top 40 matches (type to search all {suppliers.length} suppliers)
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Multi-slab */}
            <div style={{ marginBottom: '0.9rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Multi-Slab (optional) — e.g. 0–15d = 5%, 16–30d = 3%</div>
              {slabs.map((sl, i) => (
                <div key={i} style={{ display: 'flex', gap: '0.5rem', marginBottom: 6, alignItems: 'center' }}>
                  <input type="number" value={sl.daysFrom} onChange={e => setSlabs(s => s.map((x, j) => j === i ? { ...x, daysFrom: +e.target.value } : x))} placeholder="From" style={{ width: 75 }} />
                  <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>–</span>
                  <input type="number" value={sl.daysTo} onChange={e => setSlabs(s => s.map((x, j) => j === i ? { ...x, daysTo: +e.target.value } : x))} placeholder="To" style={{ width: 75 }} />
                  <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>days</span>
                  <input type="number" value={sl.discountPct} onChange={e => setSlabs(s => s.map((x, j) => j === i ? { ...x, discountPct: +e.target.value } : x))} placeholder="%" style={{ width: 70 }} />
                  <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>%</span>
                  <button className="btn btn-danger btn-sm" onClick={() => setSlabs(s => s.filter((_, j) => j !== i))}><X size={12} /></button>
                </div>
              ))}
              <button className="btn btn-ghost btn-sm" onClick={() => setSlabs(s => [...s, { daysFrom: 0, daysTo: 30, discountPct: 0 }])}>+ Add Slab</button>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-primary" onClick={save}>Save Rule</button>
              <button className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Rules list */}
      {rules.length === 0 && !showForm && (
        <div className="content-card" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}>
          No rules configured. Add your first discount rule using the button above.
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        {rules.map(rule => {
          const ruleSups = Array.isArray(rule.suppliers) && rule.suppliers.length > 0
            ? rule.suppliers
            : (rule.supplier && rule.supplier.trim() && !rule.supplier.includes('Suppliers') ? [rule.supplier.trim()] : []);

          return (
            <div key={rule.id} className="content-card" style={{ padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: 4 }}>
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.875rem' }}>{rule.ruleName || 'Unnamed Rule'}</span>
                  <span className="badge badge-blue">{(rule.ruleType || '').replace(/_/g, ' ')}</span>
                  {ruleSups.length === 0 ? (
                    <span className="badge badge-green">All Suppliers</span>
                  ) : ruleSups.length === 1 ? (
                    <span className="badge badge-sky">🏢 {ruleSups[0]}</span>
                  ) : (
                    <span className="badge badge-sky">🏢 {ruleSups.length} Suppliers: {ruleSups.slice(0, 2).join(', ')}{ruleSups.length > 2 ? ` +${ruleSups.length - 2} more` : ''}</span>
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {rule.slabs?.length > 0
                    ? rule.slabs.map((s, _i) => `${s.daysFrom}–${s.daysTo}d: ${s.discountPct}%`).join(' | ')
                    : `${rule.daysFrom || 0}–${rule.daysTo || 30} days: ${rule.discountPct || 0}% discount`}
                  {rule.notes && ` · ${rule.notes}`}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                <button onClick={() => toggleActive(rule)} className={`btn btn-sm ${rule.active ? 'btn-success' : 'btn-ghost'}`}>
                  {rule.active ? 'Active' : 'Inactive'}
                </button>
                <button onClick={() => openEdit(rule)} className="btn btn-ghost btn-sm"><Edit2 size={13} /></button>
                <button onClick={() => del(rule.id)} className="btn btn-danger btn-sm"><Trash2 size={13} /></button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB: REWARDS
// ═══════════════════════════════════════════════════════════════════════════════
function RewardsTab({ rewards }) {
  const li = rewards?.levelInfo || {};
  const pts = rewards?.points || 0;
  const thresholds = [0, 200, 800, 2000, 5000, 10000];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

      {/* KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem' }}>
        <StatCard label="Total Points"       value={(pts).toLocaleString()}                  iconCls="amber"  icon={<Star size={20} />} />
        <StatCard label="Total Savings"      value={fmtCurr(rewards?.totalSavings || 0)}     iconCls="green"  icon={<Zap size={20} />} />
        <StatCard label="Actions Done"       value={rewards?.actionsCompleted || 0}           iconCls="blue"   icon={<CheckCircle2 size={20} />} />
        <StatCard label="Current Streak"     value={`${rewards?.currentStreak || 0}d`}       iconCls="purple" icon={<Activity size={20} />} />
        <StatCard label="Discounts Captured" value={rewards?.discountsCaptured || 0}          iconCls="sky"    icon={<Percent size={20} />} />
      </div>

      {/* Current Level Card */}
      <div className="glass-panel" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem', borderLeft: `4px solid var(--accent-primary)` }}>
        <div style={{ fontSize: '3rem', lineHeight: 1 }}>{li.badge || '🎓'}</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>Current Level</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: 8 }}>{li.name || 'Trainee CFO'}</div>
          <div style={{ height: 8, background: 'var(--glass-border)', borderRadius: 99, overflow: 'hidden', marginBottom: 6 }}>
            <div style={{
              height: '100%',
              width: `${Math.min(100, (((pts) - (thresholds[Math.max(0, (li.level || 1) - 1)] || 0)) / Math.max(1, ((thresholds[Math.min(thresholds.length - 1, (li.level || 1))] || 200) - (thresholds[Math.max(0, (li.level || 1) - 1)] || 0)))) * 100)}%`,
              background: 'var(--accent-primary)', borderRadius: 99, transition: 'width 0.8s ease'
            }} />
          </div>
          {li.next && <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{li.needed} more points to unlock <strong style={{ color: 'var(--accent-warning)' }}>{li.next}</strong></div>}
        </div>
      </div>

      {/* Level Roadmap */}
      <div>
        <SecLabel>Level Roadmap</SecLabel>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.75rem' }}>
          {LEVEL_INFO.map((lv, _idx) => {
            const unlocked = pts >= lv.pts;
            return (
              <div key={lv.name} className={`content-card card-hover`} style={{ padding: '1rem', textAlign: 'center', opacity: unlocked ? 1 : 0.45 }}>
                <div style={{ fontSize: '1.6rem', marginBottom: 4 }}>{lv.badge}</div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>{lv.name}</div>
                <div style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)', marginBottom: 4 }}>{lv.pts.toLocaleString()} pts</div>
                {unlocked && <span className={`badge ${lv.cls}`}>✓ Unlocked</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* How to Earn */}
      <div className="content-card">
        <div className="content-card-header">
          <span className="content-card-title">💡 How to Earn Points</span>
        </div>
        <div className="content-card-body">
          <table className="page-table">
            <thead>
              <tr><th>Action</th><th className="text-right">Points Earned</th></tr>
            </thead>
            <tbody>
              {[
                ['✓ Mark any CFO action as done', '+10 pts'],
                ['💰 Capture early-payment discount', '+1 pt per ₹1,000 saved (max +50)'],
                ['🚨 Collect overdue receivable', '+1 pt per ₹5,000 collected (max +30)'],
                ['🔥 Follow CFO for 7 days straight', '+20 pts streak bonus'],
              ].map(([a, p]) => (
                <tr key={a} className="hover-row">
                  <td style={{ color: 'var(--text-secondary)' }}>{a}</td>
                  <td className="text-right accent-warn" style={{ fontWeight: 700 }}>{p}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════
const TABS = [
  { id: 'dashboard',   label: 'Dashboard',        icon: BarChart2 },
  { id: 'payables',    label: 'Payables',         icon: ArrowUpRight },
  { id: 'discounts',   label: 'Discounts',        icon: Percent },
  { id: 'advisor',     label: 'Supplier Advisor', icon: Shield },
  { id: 'planner',     label: 'Purchase Planner', icon: Package },
  { id: 'receivables', label: 'Receivables',      icon: ArrowDownRight },
  { id: 'cashflow',    label: 'Cash Flow',        icon: TrendingUp },
  { id: 'weekly',      label: 'Weekly Plan',      icon: Calendar },
  { id: 'rules',       label: 'Rules Engine',     icon: Zap },
  { id: 'rewards',     label: 'CFO Rewards',      icon: Star },
];

export default function AiCfoDashboard() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashData, setDashData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    fetch(`${API}/dashboard`)
      .then(r => r.json())
      .then(d => { setDashData(d); setLoading(false); })
      .catch(err => { console.error('[CFO]', err); setLoading(false); });
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(null), 3000); };

  const handleMarkDone = async (action) => {
    try {
      const body = { actionType: action.type || 'PAYABLE', party: action.party, amount: action.amount, discountSaved: action.discount?.discountAmount || 0, overdueCollected: action.overdueCollected || 0 };
      const r = await fetch(`${API}/actions/mark-done`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json();
      if (d.success) { showToast(`+${d.pointsEarned} pts earned!`); loadDashboard(); }
    } catch (err) { console.error('[CFO]', err); }
  };

  return (
    <div className="page-wrapper animate-fade-in">

      {/* Page Header */}
      <div className="page-header">
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', margin: 0 }}>
              <span style={{ fontSize: '1.4rem' }}>🧠</span> Smart Purchase &amp; Cash Planner
            </h1>
            <span className="badge badge-purple" style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <Zap size={11} /> Live Money Advice
            </span>
            <span className="badge badge-blue" style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <Activity size={11} /> Cash Balance Sync
            </span>
          </div>
          <p className="page-subtitle" style={{ marginTop: '0.25rem' }}>
            Smart Cash Flow, Purchase Planning &amp; Supplier Discount Tracker
          </p>
        </div>
        <div className="page-header-right">
          <button
            className="btn btn-secondary btn-sm"
            onClick={loadDashboard}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.45rem 0.9rem' }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Hero Bar */}
      <HeroBar cashPos={dashData?.cashPosition} cfoHealth={dashData?.cfoHealth} rewards={dashData?.rewards} />

      {/* Tab Navigation */}
      <TabBar tabs={TABS} active={activeTab} onChange={setActiveTab} />

      {/* Tab Content */}
      {activeTab === 'dashboard'   && <DashboardTab data={dashData} onMarkDone={handleMarkDone} />}
      {activeTab === 'payables'    && <PayablesTab onMarkDone={handleMarkDone} />}
      {activeTab === 'discounts'   && <DiscountsTab onMarkDone={handleMarkDone} onNavigateRules={() => setActiveTab('rules')} />}
      {activeTab === 'advisor'     && <SupplierAdvisorTab onNavigateRules={() => setActiveTab('rules')} showToast={showToast} />}
      {activeTab === 'planner'     && <PurchasePlannerTab />}
      {activeTab === 'receivables' && <ReceivablesTab onMarkDone={handleMarkDone} />}
      {activeTab === 'cashflow'    && <CashFlowTab />}
      {activeTab === 'weekly'      && <WeeklyPlanTab onMarkDone={handleMarkDone} />}
      {activeTab === 'rules'       && <RulesTab />}
      {activeTab === 'rewards'     && <RewardsTab rewards={dashData?.rewards} />}

      {/* Toast Notification */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24,
          background: 'var(--accent-success)', color: '#fff',
          borderRadius: 'var(--radius-md)', padding: '0.75rem 1.2rem',
          fontSize: '0.875rem', fontWeight: 700, zIndex: 9999,
          boxShadow: 'var(--shadow-lg)',
          animation: 'fadeIn 0.25s ease',
          display: 'flex', alignItems: 'center', gap: '0.5rem'
        }}>
          <Star size={15} fill="white" /> {toast}
        </div>
      )}

      <style>{`.spin { animation: spin 1s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

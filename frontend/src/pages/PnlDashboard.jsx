/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import {
  ComposedChart, AreaChart, Area, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend
} from 'recharts';
import {
  TrendingUp, TrendingDown, DollarSign, ShoppingCart, Activity,
  BarChart2, Calendar, ArrowUpRight, ArrowDownRight, Package
} from 'lucide-react';

const PnlDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [duration, setDuration] = useState('ALL_TIME');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [activeTab, setActiveTab] = useState('items');

  useEffect(() => {
    fetchPnl();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duration, startDate, endDate]);

  async function fetchPnl() {
    setLoading(true);
    try {
      let url = `/api/dashboards/pnl`;
      const params = new URLSearchParams();
      if (duration !== 'ALL') {
        const now = new Date();
        if (duration === 'THIS_YEAR') {
          const fyStart = now.getMonth() >= 3
            ? new Date(now.getFullYear(), 3, 1)
            : new Date(now.getFullYear() - 1, 3, 1);
          params.set('startDate', fyStart.toISOString().slice(0, 10));
          params.set('endDate', now.toISOString().slice(0, 10));
        } else if (duration === 'LAST_6M') {
          const s = new Date(now); s.setMonth(s.getMonth() - 6);
          params.set('startDate', s.toISOString().slice(0, 10));
          params.set('endDate', now.toISOString().slice(0, 10));
        } else if (duration === 'LAST_3M') {
          const s = new Date(now); s.setMonth(s.getMonth() - 3);
          params.set('startDate', s.toISOString().slice(0, 10));
          params.set('endDate', now.toISOString().slice(0, 10));
        } else if (duration === 'THIS_MONTH') {
          const mStr = String(now.getMonth() + 1).padStart(2, '0');
          const dStr = String(now.getDate()).padStart(2, '0');
          params.set('startDate', `${now.getFullYear()}-${mStr}-01`);
          params.set('endDate', `${now.getFullYear()}-${mStr}-${dStr}`);
        } else if (duration === 'CUSTOM' && startDate && endDate) {
          params.set('startDate', startDate);
          params.set('endDate', endDate);
        }
      }
      const qs = params.toString();
      const res = await fetch(qs ? `${url}?${qs}` : url);
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error(err);
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  const fmt = v => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtShort = v => {
    const abs = Math.abs(v || 0);
    if (abs >= 10000000) return `₹${(abs / 10000000).toFixed(1)}Cr`;
    if (abs >= 100000) return `₹${(abs / 100000).toFixed(1)}L`;
    if (abs >= 1000) return `₹${(abs / 1000).toFixed(0)}K`;
    return `₹${abs}`;
  };

  const PERIODS = [
    { id: 'ALL_TIME', label: 'All Time' },
    { id: 'THIS_YEAR', label: 'Full FY' },
    { id: 'LAST_6M', label: 'Last 6M' },
    { id: 'LAST_3M', label: 'Last 3M' },
    { id: 'THIS_MONTH', label: 'This Month' },
    { id: 'CUSTOM', label: 'Custom' },
  ];

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
      <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', borderRadius: '0.65rem', padding: '0.85rem 1rem', boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
        <p style={{ fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 0.5rem', fontSize: '0.85rem' }}>{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color, margin: '0.2rem 0', fontSize: '0.8rem' }}>
            <span style={{ fontWeight: 600 }}>{p.name}:</span> {fmtShort(p.value)}
          </p>
        ))}
      </div>
    );
  };

  const topMax = useMemo(() => {
    if (activeTab === 'items' && data?.itemWiseProfit?.length) return data.itemWiseProfit[0].profit || 1;
    if (activeTab === 'categories' && data?.categoryWiseProfit?.length) return data.categoryWiseProfit[0].profit || 1;
    if (activeTab === 'mfgs' && data?.mfgWiseProfit?.length) return data.mfgWiseProfit[0].profit || 1;
    return 1;
  }, [data, activeTab]);

  if (loading && !data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '5rem', flexDirection: 'column', gap: '1rem' }}>
        <div className="loader" style={{ width: 38, height: 38 }} />
        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>Computing Profit & Loss…</span>
      </div>
    </div>
  );

  if (!data) return (
    <div className="page-wrapper animate-fade-in">
      <div style={{ padding: '1rem 1.5rem', borderRadius: '0.65rem', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#f87171', margin: '2rem' }}>
        Failed to load Profit & Loss data. Please ensure the server is running.
      </div>
    </div>
  );

  const isProfitable = (data.netProfit || 0) >= 0;
  const isGrossProfitable = (data.grossProfit || 0) >= 0;

  return (
    <div className="page-wrapper animate-fade-in">

      {/* ── Page Header ── */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <BarChart2 size={26} color="var(--accent-primary)" />
            Profit & Loss Statement
          </h1>
          <p className="page-subtitle">Income statement with gross margin, net profit, and monthly revenue trend</p>
        </div>

        {/* Period Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          {PERIODS.map(p => (
            <button
              key={p.id}
              onClick={() => setDuration(p.id)}
              style={{
                padding: '0.4rem 0.85rem',
                borderRadius: '0.4rem',
                fontSize: '0.78rem',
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
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '0.4rem', padding: '0.3rem 0.5rem', fontSize: '0.78rem', outline: 'none' }} />
              <span style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>to</span>
              <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', color: 'var(--text-primary)', borderRadius: '0.4rem', padding: '0.3rem 0.5rem', fontSize: '0.78rem', outline: 'none' }} />
            </div>
          )}
        </div>
      </div>

      {/* ── KPI Cards Row ── */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>

        {/* Revenue */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid #3b82f6', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, right: 0, width: 80, height: 80, background: 'rgba(59,130,246,0.06)', borderRadius: '0 0 0 80px' }} />
            <div className="stat-icon blue"><DollarSign size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">Net Revenue</span>
              <span className="stat-value" style={{ color: '#3b82f6' }}>{fmtShort(data.revenue)}</span>
              <span className="stat-meta" style={{ color: 'var(--text-tertiary)', fontSize: '0.72rem' }}>
                Gross {fmtShort(data.grossRevenue)} - Returns {fmtShort(data.salesReturns)}
              </span>
            </div>
          </div>
        </div>

        {/* COGS */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid #f59e0b', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, right: 0, width: 80, height: 80, background: 'rgba(245,158,11,0.06)', borderRadius: '0 0 0 80px' }} />
            <div className="stat-icon" style={{ background: 'rgba(245,158,11,0.15)', color: '#f59e0b' }}><ShoppingCart size={20} /></div>
            <div className="stat-body">
              <span className="stat-label">Cost of Goods Sold</span>
              <span className="stat-value" style={{ color: '#f59e0b' }}>{fmtShort(data.cogs)}</span>
              <span className="stat-meta" style={{ color: 'var(--text-tertiary)', fontSize: '0.72rem' }}>
                Purchases {fmtShort(data.grossPurchases)} - Returns {fmtShort(data.purchaseReturns)}
              </span>
            </div>
          </div>
        </div>

        {/* Gross Profit */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: `4px solid ${isGrossProfitable ? '#10b981' : '#ef4444'}`, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, right: 0, width: 80, height: 80, background: `rgba(${isGrossProfitable ? '16,185,129' : '239,68,68'},0.06)`, borderRadius: '0 0 0 80px' }} />
            <div className={`stat-icon ${isGrossProfitable ? 'green' : 'red'}`}>
              {isGrossProfitable ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
            </div>
            <div className="stat-body">
              <span className="stat-label">Gross Profit</span>
              <span className="stat-value" style={{ color: isGrossProfitable ? '#10b981' : '#ef4444' }}>{fmtShort(data.grossProfit)}</span>
              <span className="stat-meta" style={{ color: isGrossProfitable ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                {data.grossMarginPct}% Gross Margin
              </span>
            </div>
          </div>
        </div>

        {/* Net Profit */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: `4px solid ${isProfitable ? '#8b5cf6' : '#ef4444'}`, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, right: 0, width: 80, height: 80, background: `rgba(${isProfitable ? '139,92,246' : '239,68,68'},0.06)`, borderRadius: '0 0 0 80px' }} />
            <div className="stat-icon" style={{ background: `rgba(${isProfitable ? '139,92,246' : '239,68,68'},0.15)`, color: isProfitable ? '#8b5cf6' : '#ef4444' }}>
              {isProfitable ? <ArrowUpRight size={20} /> : <ArrowDownRight size={20} />}
            </div>
            <div className="stat-body">
              <span className="stat-label">Net Profit</span>
              <span className="stat-value" style={{ color: isProfitable ? '#8b5cf6' : '#ef4444' }}>{fmtShort(data.netProfit)}</span>
              <span className="stat-meta" style={{ color: isProfitable ? '#8b5cf6' : '#ef4444', fontWeight: 600 }}>
                {data.netMarginPct}% Net Margin
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Monthly Trend Chart ── */}
      <div className="content-card" style={{ marginBottom: '1.5rem' }}>
        <div style={{ padding: '1.1rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Activity size={17} color="var(--accent-primary)" /> Monthly Revenue vs Cost Trend
          </h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', fontSize: '0.75rem' }}>
            {[{ c: '#3b82f6', l: 'Revenue' }, { c: '#f59e0b', l: 'COGS' }, { c: '#10b981', l: 'Gross Profit' }].map(item => (
              <span key={item.l} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)' }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: item.c }} />
                {item.l}
              </span>
            ))}
          </div>
        </div>
        <div style={{ padding: '1.5rem', height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data.monthlyTrend || []} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--glass-border)" vertical={false} />
              <XAxis dataKey="name" stroke="var(--text-tertiary)" tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
              <YAxis stroke="var(--text-tertiary)" tickFormatter={v => fmtShort(v)} tick={{ fill: 'var(--text-secondary)', fontSize: 11 }} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#3b82f6" strokeWidth={2.5} fill="url(#revGrad)" />
              <Bar dataKey="cogs" name="COGS" fill="#f59e0b" opacity={0.7} radius={[3, 3, 0, 0]} barSize={14} />
              <Bar dataKey="grossProfit" name="Gross Profit" fill="#10b981" opacity={0.85} radius={[3, 3, 0, 0]} barSize={14} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── Bottom Row: Income Statement + Profit Breakdowns ── */}
      <div className="page-grid">

        {/* Premium Formal Income Statement */}
        <div className="pg-5">
          <div className="content-card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'linear-gradient(to right, rgba(16,185,129,0.05), transparent)' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <BarChart2 size={18} color="#10b981" /> Financial Income Statement
              </h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Standard accounting format</p>
            </div>
            
            <div style={{ padding: '1.5rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              {[
                { label: 'Gross Sales (Revenue)', value: data.grossRevenue, color: 'var(--text-primary)', indent: false, bold: true },
                { label: '(-) Sales Returns', value: -data.salesReturns, color: '#ef4444', indent: true, bold: false },
                { label: 'Net Revenue', value: data.revenue, color: '#3b82f6', indent: false, bold: true, divider: 'solid' },
                
                { label: 'Purchases (Cost)', value: data.grossPurchases, color: 'var(--text-secondary)', indent: false, bold: false, marginTop: true },
                { label: '(-) Purchase Returns', value: -data.purchaseReturns, color: '#10b981', indent: true, bold: false },
                { label: 'Cost of Goods Sold (COGS)', value: -data.cogs, color: '#f59e0b', indent: false, bold: true, divider: 'dashed' },
                
                { label: 'Gross Profit', value: data.grossProfit, color: isGrossProfitable ? '#10b981' : '#ef4444', indent: false, bold: true, divider: 'solid', bg: isGrossProfitable ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)' },
                
                { label: '(-) Operating Expenses', value: -data.operatingExpenses, color: '#ef4444', indent: false, bold: false, marginTop: true },
                { label: 'Net Profit / (Loss)', value: data.netProfit, color: isProfitable ? '#8b5cf6' : '#ef4444', indent: false, bold: true, divider: 'double', bg: isProfitable ? 'rgba(139,92,246,0.1)' : 'rgba(239,68,68,0.1)', big: true },
              ].map((row, i) => (
                <div key={i} style={{ marginTop: row.marginTop ? '0.75rem' : 0 }}>
                  {row.divider && <div style={{ 
                    borderTop: row.divider === 'double' ? '3px double var(--glass-border)' : row.divider === 'dashed' ? '1px dashed var(--glass-border)' : '1px solid var(--glass-border)', 
                    margin: '0.4rem 0' 
                  }} />}
                  <div style={{ 
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                    padding: row.bg ? '0.65rem 1rem' : '0.4rem 1rem', 
                    paddingLeft: row.indent ? '2rem' : '1rem',
                    background: row.bg || 'transparent',
                    borderRadius: row.bg ? '0.5rem' : 0,
                    transition: 'background 0.2s ease',
                  }}>
                    <span style={{ fontSize: row.big ? '1.05rem' : '0.85rem', fontWeight: row.bold ? 700 : 500, color: row.bold ? row.color : 'var(--text-secondary)' }}>
                      {row.label}
                    </span>
                    <span style={{ fontSize: row.big ? '1.15rem' : '0.9rem', fontWeight: row.bold ? 800 : 500, color: row.color, fontFamily: 'monospace' }}>
                      {Math.abs(row.value) === 0 ? '₹0' : row.value < 0 ? `(${fmt(Math.abs(row.value))})` : fmt(row.value)}
                    </span>
                  </div>
                </div>
              ))}

              {/* Margin Badges - Premium Look */}
              <div style={{ display: 'flex', gap: '1rem', marginTop: 'auto', paddingTop: '1.5rem' }}>
                <div style={{ flex: 1, background: 'linear-gradient(135deg, rgba(16,185,129,0.1), rgba(16,185,129,0.02))', border: '1px solid rgba(16,185,129,0.2)', borderRadius: '0.65rem', padding: '1rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700, marginBottom: '0.2rem' }}>Gross Margin</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#10b981' }}>{data.grossMarginPct}%</div>
                </div>
                <div style={{ flex: 1, background: 'linear-gradient(135deg, rgba(139,92,246,0.1), rgba(139,92,246,0.02))', border: '1px solid rgba(139,92,246,0.2)', borderRadius: '0.65rem', padding: '1rem', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: 1, fontWeight: 700, marginBottom: '0.2rem' }}>Net Margin</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#8b5cf6' }}>{data.netMarginPct}%</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Dynamic Profit Breakdowns (Tabs) */}
        <div className="pg-7">
          <div className="content-card" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--glass-bg-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Activity size={18} color="#f59e0b" /> Profitability Analysis
              </h3>
              
              {/* Premium Tabs */}
              <div style={{ display: 'flex', background: 'var(--bg-primary)', padding: '0.25rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
                {[
                  { id: 'items', label: 'By Item' },
                  { id: 'categories', label: 'By Category' },
                  { id: 'mfgs', label: 'By Brand' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      padding: '0.4rem 1rem', borderRadius: '0.35rem', fontSize: '0.75rem', fontWeight: activeTab === tab.id ? 700 : 500,
                      color: activeTab === tab.id ? '#fff' : 'var(--text-secondary)',
                      background: activeTab === tab.id ? 'var(--accent-primary)' : 'transparent',
                      border: 'none', cursor: 'pointer', transition: 'all 0.2s'
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ padding: '1rem', flex: 1, overflowY: 'auto', maxHeight: '550px', overflowX: 'auto' }}>
              <div style={{ minWidth: '600px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '30px 2fr 1fr 1fr 1fr', gap: '15px', padding: '0 1rem 0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, borderBottom: '1px solid var(--glass-border)', marginBottom: '0.5rem' }}>
                <div>#</div>
                <div>Name</div>
                <div style={{ textAlign: 'right' }}>Sales</div>
                <div style={{ textAlign: 'right' }}>COGS</div>
                <div style={{ textAlign: 'right' }}>Profit</div>
              </div>

              {(() => {
                const list = activeTab === 'items' ? (data.itemWiseProfit || []) 
                           : activeTab === 'categories' ? (data.categoryWiseProfit || []) 
                           : (data.mfgWiseProfit || []);
                           
                if (list.length === 0) return <p style={{ color: 'var(--text-tertiary)', textAlign: 'center', padding: '3rem' }}>No profit data available for this view.</p>;
                
                return list.map((item, i) => {
                  const pct = topMax > 0 ? (item.profit / topMax) * 100 : 0;
                  const isLoss = item.profit < 0;
                  
                  return (
                    <div key={item.name || i} style={{ padding: '0.65rem 1rem', borderRadius: '0.5rem', transition: 'background 0.2s', cursor: 'default' }} onMouseOver={e => e.currentTarget.style.background='var(--glass-bg-subtle)'} onMouseOut={e => e.currentTarget.style.background='transparent'}>
                      <div style={{ display: 'grid', gridTemplateColumns: '30px 2fr 1fr 1fr 1fr', gap: '15px', alignItems: 'center' }}>
                        
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)' }}>{i + 1}</div>
                        
                        <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.name || 'Unknown'}
                        </div>
                        
                        <div style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary)', textAlign: 'right', fontFamily: 'monospace' }}>
                          {fmtShort(item.netSales)}
                        </div>
                        
                        <div style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-tertiary)', textAlign: 'right', fontFamily: 'monospace' }}>
                          {fmtShort(item.netPurchases)}
                        </div>
                        
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: isLoss ? '#ef4444' : '#10b981', fontFamily: 'monospace', padding: '0.15rem 0.4rem', background: isLoss ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)', borderRadius: '0.25rem' }}>
                            {fmtShort(item.profit)}
                          </span>
                        </div>
                      </div>
                      
                      {/* Profit Progress Bar */}
                      <div style={{ height: 4, background: 'var(--bg-primary)', borderRadius: 99, marginTop: '0.75rem', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, pct))}%`, background: isLoss ? '#ef4444' : `hsl(${150 + i * 2}, 80%, 45%)`, borderRadius: 99, transition: 'width 0.6s ease' }} />
                      </div>
                    </div>
                  );
                });
              })()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PnlDashboard;

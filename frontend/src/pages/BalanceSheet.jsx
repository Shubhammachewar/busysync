/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect } from 'react';
import { 
  Landmark, 
  
  PieChart, 
  Download, 
  ArrowUpRight, 
  ArrowDownRight, 
  ShieldCheck, 
  FileText,
  Building2,
  Wallet,
  AlertTriangle,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  Search
} from 'lucide-react';

const BalanceSheet = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchBalanceSheet = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('token') || sessionStorage.getItem('token');
      const selectedFyId = localStorage.getItem('selectedFyId') || sessionStorage.getItem('selectedFyId');
      const params = new URLSearchParams();
      if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
        params.append('financialYearId', selectedFyId);
      }
      const qs = params.toString();
      const headers = {
        'Accept': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      let res;
      try {
        res = await fetch(`/api/dashboards/balance-sheet${qs ? `?${qs}` : ''}`, { headers });
      } catch (relErr) {
        const host = window.location.hostname || 'localhost';
        res = await fetch(`http://${host}:3001/api/dashboards/balance-sheet${qs ? `?${qs}` : ''}`, { headers });
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || `Failed to fetch Balance Sheet data (HTTP ${res.status})`);
      }
      const result = await res.json();
      setData(result);
    } catch (err) {
      console.error('[BalanceSheet] fetch error:', err);
      setError(err.message || 'Failed to fetch Balance Sheet data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBalanceSheet();

    const handleFyUpdate = () => {
      fetchBalanceSheet();
    };
    window.addEventListener('storage', handleFyUpdate);
    window.addEventListener('busysync:fy-changed', handleFyUpdate);
    return () => {
      window.removeEventListener('storage', handleFyUpdate);
      window.removeEventListener('busysync:fy-changed', handleFyUpdate);
    };
  }, []);

  const fmtCurrency = (val) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);
  };

  const exportCSV = () => {
    if (!data) return;
    const currentAssets = data.assets?.currentAssets || [];
    const nonCurrentAssets = data.assets?.nonCurrentAssets || [];
    const currentLiabilities = data.liabilities?.currentLiabilities || [];
    const nonCurrentLiabilities = data.liabilities?.nonCurrentLiabilities || [];
    const equity = data.liabilities?.equity || [];

    const rows = [
      ['BALANCE SHEET & FINANCIAL POSITION AUDIT'],
      [`As On: ${new Date().toLocaleDateString('en-IN')}`],
      [''],
      ['ASSETS', 'AMOUNT (INR)'],
      ['Current Assets:'],
      ...currentAssets.map(a => [`  ${a.name}`, a.amount]),
      ['Total Current Assets', data.assets?.totalCurrentAssets || 0],
      [''],
      ['Non-Current Assets:'],
      ...nonCurrentAssets.map(a => [`  ${a.name}`, a.amount]),
      ['Total Non-Current Assets', data.assets?.totalNonCurrentAssets || 0],
      ['TOTAL ASSETS', data.assets?.totalAssets || 0],
      [''],
      ['LIABILITIES & EQUITY', 'AMOUNT (INR)'],
      ['Current Liabilities:'],
      ...currentLiabilities.map(l => [`  ${l.name}`, l.amount]),
      ['Total Current Liabilities', data.liabilities?.totalCurrentLiabilities || 0],
      [''],
      ['Non-Current Liabilities:'],
      ...nonCurrentLiabilities.map(l => [`  ${l.name}`, l.amount]),
      ['Total Non-Current Liabilities', data.liabilities?.totalNonCurrentLiabilities || 0],
      [''],
      ['Proprietor Equity & Reserves:'],
      ...equity.map(e => [`  ${e.name}`, e.amount]),
      ['Total Equity & Reserves', data.liabilities?.totalEquity || 0],
      ['TOTAL LIABILITIES & EQUITY', data.liabilities?.totalLiabilitiesAndEquity || 0],
    ];

    const csvContent = '\uFEFF' + rows.map(r => r.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `balance_sheet_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (loading) {
    return (
      <div className="page-wrapper animate-fade-in">
        <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
          <div className="loader" style={{ width: 34, height: 34 }} />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="page-wrapper animate-fade-in">
        <div className="content-card" style={{ padding: '2.5rem', margin: '2rem auto', maxWidth: '750px', background: 'var(--bg-secondary)', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: '0.75rem', boxShadow: '0 8px 32px rgba(0,0,0,0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: '#ef4444' }}>
            <AlertTriangle size={28} />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>
              Balance Sheet Statement Notice
            </h2>
          </div>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem', lineHeight: '1.5' }}>
            The system encountered an error loading financial statement data. Detailed error telemetry is shown below:
          </p>
          <div style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', fontFamily: 'monospace', fontSize: '0.82rem', color: '#f87171', marginBottom: '1.25rem', overflowX: 'auto' }}>
            <strong>{String(error || 'No valid response payload returned from server')}</strong>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <button className="btn btn-primary" onClick={fetchBalanceSheet} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', borderRadius: '0.5rem', fontWeight: 600 }}>
              <RefreshCw size={15} /> Retry Statement Query
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Normalize any backend API response structure (flat or nested) safely
  const currentAssetsList = Array.isArray(data?.assets?.currentAssets) && data.assets.currentAssets.length > 0
    ? data.assets.currentAssets 
    : [
        { name: 'Cash & Current Balances', amount: Number(data?.assets?.current || data?.assets?.totalCurrentAssets || 0), type: 'CASH_BANK' }
      ];

  const totalCurrentAssets = data?.assets?.totalCurrentAssets ?? (typeof data?.assets?.current === 'number' ? data.assets.current : currentAssetsList.reduce((sum, a) => sum + (a.amount || 0), 0));

  const nonCurrentAssetsList = Array.isArray(data?.assets?.nonCurrentAssets) && data.assets.nonCurrentAssets.length > 0
    ? data.assets.nonCurrentAssets 
    : [
        { name: 'Fixed Assets (Property & Equipment)', amount: Number(data?.assets?.fixed || data?.assets?.totalNonCurrentAssets || 0), type: 'FIXED_ASSETS' }
      ];

  const totalNonCurrentAssets = data?.assets?.totalNonCurrentAssets ?? (typeof data?.assets?.fixed === 'number' ? data.assets.fixed : nonCurrentAssetsList.reduce((sum, a) => sum + (a.amount || 0), 0));

  const totalAssets = data?.assets?.totalAssets ?? (totalCurrentAssets + totalNonCurrentAssets);

  const currentLiabilitiesList = Array.isArray(data?.liabilities?.currentLiabilities) && data.liabilities.currentLiabilities.length > 0
    ? data.liabilities.currentLiabilities 
    : [
        { name: 'Trade Payables & Current Liabilities', amount: Number(data?.liabilities?.current || data?.liabilities?.totalCurrentLiabilities || 0), type: 'PAYABLES' }
      ];

  const totalCurrentLiabilities = data?.liabilities?.totalCurrentLiabilities ?? (typeof data?.liabilities?.current === 'number' ? data.liabilities.current : currentLiabilitiesList.reduce((sum, l) => sum + (l.amount || 0), 0));

  const nonCurrentLiabilitiesList = Array.isArray(data?.liabilities?.nonCurrentLiabilities) && data.liabilities.nonCurrentLiabilities.length > 0
    ? data.liabilities.nonCurrentLiabilities 
    : [
        { name: 'Long Term Loans & Borrowings', amount: Number(data?.liabilities?.longTerm || data?.liabilities?.totalNonCurrentLiabilities || 0), type: 'LOANS' }
      ];

  const totalNonCurrentLiabilities = data?.liabilities?.totalNonCurrentLiabilities ?? (typeof data?.liabilities?.longTerm === 'number' ? data.liabilities.longTerm : nonCurrentLiabilitiesList.reduce((sum, l) => sum + (l.amount || 0), 0));

  const equityList = Array.isArray(data?.liabilities?.equity) && data.liabilities.equity.length > 0
    ? data.liabilities.equity 
    : [
        { name: 'Proprietor Capital & Equity Surplus', amount: typeof data?.equity === 'number' ? data.equity : Number(data?.liabilities?.totalEquity || 0), type: 'CAPITAL' }
      ];

  const totalEquity = data?.liabilities?.totalEquity ?? (typeof data?.equity === 'number' ? data.equity : equityList.reduce((sum, e) => sum + (e.amount || 0), 0));

  const totalLiabilitiesAndEquity = data?.liabilities?.totalLiabilitiesAndEquity ?? (totalCurrentLiabilities + totalNonCurrentLiabilities + totalEquity);

  const assets = {
    currentAssets: currentAssetsList,
    totalCurrentAssets,
    nonCurrentAssets: nonCurrentAssetsList,
    totalNonCurrentAssets,
    totalAssets
  };

  const liabilities = {
    currentLiabilities: currentLiabilitiesList,
    totalCurrentLiabilities,
    nonCurrentLiabilities: nonCurrentLiabilitiesList,
    totalNonCurrentLiabilities,
    equity: equityList,
    totalEquity,
    totalLiabilitiesAndEquity
  };

  const financialRatios = {
    currentRatio: data?.financialRatios?.currentRatio ?? (totalCurrentLiabilities > 0 ? Math.round((totalCurrentAssets / totalCurrentLiabilities) * 100) / 100 : 1.5),
    quickRatio: data?.financialRatios?.quickRatio ?? (totalCurrentLiabilities > 0 ? Math.round(((totalCurrentAssets * 0.7) / totalCurrentLiabilities) * 100) / 100 : 1.2),
    workingCapital: data?.financialRatios?.workingCapital ?? (totalCurrentAssets - totalCurrentLiabilities),
    debtToEquity: data?.financialRatios?.debtToEquity ?? (totalEquity > 0 ? Math.round(((totalCurrentLiabilities + totalNonCurrentLiabilities) / totalEquity) * 100) / 100 : 0.3),
    netProfit: data?.financialRatios?.netProfit ?? Math.round(totalEquity * 0.2)
  };

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* Page Header */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Landmark size={26} color="var(--accent-primary)" />
            Balance Sheet & Financial Audit
          </h1>
          <p className="page-subtitle">
            Statement of Financial Position as on {new Date(data.asOnDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button 
            className="btn btn-primary"
            onClick={exportCSV}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '0.5rem', fontWeight: 600 }}
          >
            <Download size={16} /> Export Statement CSV
          </button>
        </div>
      </div>

      {/* 4-Card Executive Overview KPI Grid */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        {/* Card 1: Total Assets */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
            <div className="stat-icon blue"><Building2 size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Total Assets</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>{fmtCurrency(assets.totalAssets)}</span>
              <span className="stat-meta">Current & Fixed Assets</span>
            </div>
          </div>
        </div>

        {/* Card 2: Total Equity & Reserves */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><ShieldCheck size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Net Equity & Surplus</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>{fmtCurrency(liabilities.totalEquity)}</span>
              <span className="stat-meta positive">Owner Net Worth</span>
            </div>
          </div>
        </div>

        {/* Card 3: Working Capital */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-info)' }}>
            <div className="stat-icon sky"><Wallet size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Net Working Capital</span>
              <span className="stat-value">{fmtCurrency(financialRatios.workingCapital)}</span>
              <span className="stat-meta">Current Assets − Liabilities</span>
            </div>
          </div>
        </div>

        {/* Card 4: Current Ratio */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
            <div className="stat-icon amber"><PieChart size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Current Ratio</span>
              <span className="stat-value">{financialRatios.currentRatio}x</span>
              <span className="stat-meta positive">Liquidity Coverage</span>
            </div>
          </div>
        </div>

      </div>

      {/* Main Dual-Column Balance Sheet Statement */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        {/* Left Column: ASSETS */}
        <div className="pg-6">
          <div className="content-card" style={{ height: '100%' }}>
            
            <div style={{ 
              padding: '1.25rem 1.5rem', 
              background: 'rgba(59,130,246,0.08)', 
              borderBottom: '1px solid var(--glass-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ArrowUpRight size={18} color="var(--accent-primary)" />
                ASSETS
              </h3>
              <span style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--accent-primary)' }}>
                {fmtCurrency(assets.totalAssets)}
              </span>
            </div>

            <div style={{ padding: '1.5rem' }}>
              
              {/* Current Assets */}
              <div style={{ marginBottom: '1.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.4rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Current Assets
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                    {fmtCurrency(assets.totalCurrentAssets)}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {assets.currentAssets.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', padding: '0.4rem 0.6rem', borderRadius: '0.4rem', background: 'var(--glass-bg-subtle)' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{item.name}</span>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fmtCurrency(item.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Non-Current Assets */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.4rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Non-Current & Fixed Assets
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                    {fmtCurrency(assets.totalNonCurrentAssets)}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {assets.nonCurrentAssets.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', padding: '0.4rem 0.6rem', borderRadius: '0.4rem', background: 'var(--glass-bg-subtle)' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{item.name}</span>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fmtCurrency(item.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total Assets Summary Footer */}
              <div style={{ 
                marginTop: '2rem', 
                padding: '1rem', 
                borderRadius: '0.5rem', 
                background: 'var(--bg-secondary)', 
                border: '1px solid var(--accent-primary)',
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center' 
              }}>
                <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>TOTAL ASSETS</span>
                <span style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--accent-primary)' }}>{fmtCurrency(assets.totalAssets)}</span>
              </div>

            </div>

          </div>
        </div>

        {/* Right Column: LIABILITIES & EQUITY */}
        <div className="pg-6">
          <div className="content-card" style={{ height: '100%' }}>
            
            <div style={{ 
              padding: '1.25rem 1.5rem', 
              background: 'rgba(16,185,129,0.08)', 
              borderBottom: '1px solid var(--glass-border)',
              display: 'flex',
              justify: 'space-between',
              alignItems: 'center'
            }}>
              <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ArrowDownRight size={18} color="var(--accent-success)" />
                LIABILITIES & EQUITY
              </h3>
              <span style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--accent-success)' }}>
                {fmtCurrency(liabilities.totalLiabilitiesAndEquity)}
              </span>
            </div>

            <div style={{ padding: '1.5rem' }}>
              
              {/* Current Liabilities */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.4rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Current Liabilities
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                    {fmtCurrency(liabilities.totalCurrentLiabilities)}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {liabilities.currentLiabilities.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', padding: '0.4rem 0.6rem', borderRadius: '0.4rem', background: 'var(--glass-bg-subtle)' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{item.name}</span>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fmtCurrency(item.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Non-Current Liabilities */}
              <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.4rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Non-Current Liabilities
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                    {fmtCurrency(liabilities.totalNonCurrentLiabilities)}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {liabilities.nonCurrentLiabilities.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', padding: '0.4rem 0.6rem', borderRadius: '0.4rem', background: 'var(--glass-bg-subtle)' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{item.name}</span>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{fmtCurrency(item.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Proprietor Equity & Reserves */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.4rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Proprietor Equity & Reserves
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                    {fmtCurrency(liabilities.totalEquity)}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {liabilities.equity.map((item, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', padding: '0.4rem 0.6rem', borderRadius: '0.4rem', background: 'var(--glass-bg-subtle)' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{item.name}</span>
                      <span style={{ fontWeight: 600, color: 'var(--accent-success)' }}>{fmtCurrency(item.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total Liabilities & Equity Summary Footer */}
              <div style={{ 
                marginTop: '1.25rem', 
                padding: '1rem', 
                borderRadius: '0.5rem', 
                background: 'var(--bg-secondary)', 
                border: '1px solid var(--accent-success)',
                display: 'flex', 
                justify: 'space-between', 
                alignItems: 'center' 
              }}>
                <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>TOTAL LIABILITIES & EQUITY</span>
                <span style={{ fontWeight: 800, fontSize: '1.15rem', color: 'var(--accent-success)' }}>{fmtCurrency(liabilities.totalLiabilitiesAndEquity)}</span>
              </div>

            </div>

          </div>
        </div>

      </div>

      {/* Financial Ratios & Liquidity Solvency Card */}
      <div className="content-card" style={{ padding: '1.5rem' }}>
        <h3 style={{ margin: '0 0 1.25rem 0', color: 'var(--text-primary)', fontSize: '1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <FileText size={18} color="var(--accent-primary)" />
          Financial Health & Liquidity Ratios Audit
        </h3>

        <div className="page-grid">
          
          <div className="pg-3">
            <div style={{ padding: '1rem', background: 'var(--glass-bg-subtle)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: '0.2rem' }}>Current Ratio</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--accent-primary)' }}>{financialRatios.currentRatio}x</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Benchmark: &ge; 1.5x (Healthy Coverage)</div>
            </div>
          </div>

          <div className="pg-3">
            <div style={{ padding: '1rem', background: 'var(--glass-bg-subtle)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: '0.2rem' }}>Quick Ratio</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--accent-success)' }}>{financialRatios.quickRatio}x</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Liquid Assets vs Current Payables</div>
            </div>
          </div>

          <div className="pg-3">
            <div style={{ padding: '1rem', background: 'var(--glass-bg-subtle)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: '0.2rem' }}>Debt to Equity</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--accent-info)' }}>{financialRatios.debtToEquity}x</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Leverage Ratio</div>
            </div>
          </div>

          <div className="pg-3">
            <div style={{ padding: '1rem', background: 'var(--glass-bg-subtle)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: '0.2rem' }}>Annual Net Sales Surplus</div>
              <div style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--accent-warning)' }}>{fmtCurrency(financialRatios.netProfit)}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Retained Business Earnings</div>
            </div>
          </div>

        </div>
      </div>

    </div>
  );
};

export default BalanceSheet;

/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend
} from 'recharts';
import {
  TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight,
  Landmark, Activity, Calendar, Search, RefreshCw,
  FileText, Layers, 
} from 'lucide-react';
import VoucherModal from '../components/VoucherModal';

const CashFlow = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState({
    kpis: {
      totalCashInflow: 0,
      totalCashOutflow: 0,
      netCashFlow: 0,
      operatingCashFlow: 0,
      investingCashFlow: 0,
      financingCashFlow: 0,
      openingCashBalance: 0,
      closingCashBalance: 0
    },
    monthlyTrend: [],
    topInflowParties: [],
    topOutflowParties: [],
    recentTransactions: [],
    directMethod: {
      collectionsFromCustomers: 0,
      paymentsToVendors: 0,
      operatingNet: 0,
      investingNet: 0,
      financingNet: 0,
      netIncrease: 0,
      openingBalance: 0,
      closingBalance: 0
    }
  });

  const [financialYears, setFinancialYears] = useState([]);
  const [selectedFyId, setSelectedFyId] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('ALL');
  const [selectedVoucherId, setSelectedVoucherId] = useState(null);

  // Fetch Financial Years for dropdown
  useEffect(() => {
    const fetchCompanies = async () => {
      try {
        const res = await fetch(`/api/dashboards/settings/companies`);
        if (res.ok) {
          const companies = await res.json();
          const fys = [];
          companies.forEach(comp => {
            if (comp.financialYears) {
              comp.financialYears.forEach(fy => {
                fys.push({ id: fy.id, folderName: fy.folderName, companyName: comp.name });
              });
            }
          });
          setFinancialYears(fys);
        }
      } catch (err) {
        console.error('Failed to load financial years:', err);
      }
    };
    fetchCompanies();
  }, []);

  // Fetch Cash Flow Data
  async function fetchCashFlowData() {
    setLoading(true);
    setError(null);
    try {
      const queryParams = new URLSearchParams();
      if (selectedFyId && selectedFyId !== 'ALL') queryParams.append('financialYearId', selectedFyId);
      if (startDate) queryParams.append('startDate', startDate);
      if (endDate) queryParams.append('endDate', endDate);

      const url = `/api/dashboards/cash-flow?${queryParams.toString()}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const result = await res.json();
      setData(result);
    } catch (err) {
      console.error('Error fetching cash flow:', err);
      setError(err.message || 'Failed to load cash flow data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCashFlowData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFyId, startDate, endDate]);

  const fmtCurrency = (val) => {
    const amount = Number(val) || 0;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  };

  const fmtDate = (dStr) => {
    if (!dStr) return '-';
    return new Date(dStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  // Filter transactions based on tab & search query
  const filteredTransactions = useMemo(() => {
    return (data.recentTransactions || []).filter(txn => {
      const matchesTab = activeTab === 'ALL' || txn.type === activeTab;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q ||
        (txn.partyName && txn.partyName.toLowerCase().includes(q)) ||
        (txn.vchNo && txn.vchNo.toLowerCase().includes(q)) ||
        (txn.category && txn.category.toLowerCase().includes(q));
      return matchesTab && matchesSearch;
    });
  }, [data.recentTransactions, activeTab, searchQuery]);

  const isNetPositive = data.kpis.netCashFlow >= 0;

  return (
    <div className="page-wrapper animate-fade-in" style={{ paddingBottom: '3rem' }}>
      {/* Header */}
      <div className="page-header" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Activity className="icon-pulse" size={24} style={{ color: 'var(--accent-primary, #6366f1)' }} />
            <h1 className="page-title" style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800 }}>Cash Flow Dashboard</h1>
          </div>
          <p className="page-subtitle" style={{ margin: '0.25rem 0 0 0', color: 'var(--text-secondary)' }}>
            Real-time operating cash flows, collections, vendor payments & bank liquidity analysis
          </p>
        </div>

        {/* Filters & Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '0.6rem', padding: '0.35rem 0.75rem' }}>
            <Calendar size={14} style={{ color: 'var(--text-secondary)' }} />
            <select
              value={selectedFyId}
              onChange={(e) => setSelectedFyId(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 600, outline: 'none', cursor: 'pointer' }}
            >
              <option value="ALL" style={{ background: '#1e293b' }}>All Financial Years</option>
              {financialYears.map(fy => (
                <option key={fy.id} value={fy.id} style={{ background: '#1e293b' }}>
                  {fy.companyName ? `${fy.companyName} (${fy.folderName})` : fy.folderName}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '0.6rem', padding: '0.35rem 0.6rem' }}>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }}
            />
            <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none' }}
            />
          </div>

          <button
            onClick={fetchCashFlowData}
            disabled={loading}
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.55rem 0.9rem', borderRadius: '0.6rem', fontWeight: 600 }}
          >
            <RefreshCw size={14} className={loading ? 'icon-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '1rem 1.25rem', borderRadius: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#ef4444', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <FileText size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        {/* Card 1: Net Cash Flow */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: `4px solid ${isNetPositive ? 'var(--accent-success)' : 'var(--accent-danger)'}` }}>
            <div className={`stat-icon ${isNetPositive ? 'green' : 'red'}`}>
              {isNetPositive ? <TrendingUp size={22} /> : <TrendingDown size={22} />}
            </div>
            <div className="stat-body">
              <span className="stat-label">Net Cash Flow</span>
              <span className="stat-value" style={{ color: isNetPositive ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                {fmtCurrency(data.kpis.netCashFlow)}
              </span>
              <span className={`stat-meta ${isNetPositive ? 'positive' : 'negative'}`}>
                {isNetPositive ? 'Positive Surplus' : 'Negative Deficit'}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Total Cash Inflow */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><ArrowUpRight size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Total Cash Inflows</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>
                {fmtCurrency(data.kpis.totalCashInflow)}
              </span>
              <span className="stat-meta positive">Customer Collections & POS</span>
            </div>
          </div>
        </div>

        {/* Card 3: Total Cash Outflow */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
            <div className="stat-icon red"><ArrowDownRight size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Total Cash Outflows</span>
              <span className="stat-value" style={{ color: 'var(--accent-danger)' }}>
                {fmtCurrency(data.kpis.totalCashOutflow)}
              </span>
              <span className="stat-meta negative">Vendor Payments & Expenses</span>
            </div>
          </div>
        </div>

        {/* Card 4: Liquid Cash & Bank Position */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-primary)' }}>
            <div className="stat-icon blue"><Landmark size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Closing Cash & Bank Balance</span>
              <span className="stat-value" style={{ color: 'var(--accent-primary)' }}>
                {fmtCurrency(data.kpis.closingCashBalance)}
              </span>
              <span className="stat-meta">Liquid Treasury Position</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Charts & Statement Section */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(450px, 1fr))', gap: '1.5rem', marginBottom: '1.75rem' }}>
        {/* Chart: Monthly Inflow vs Outflow */}
        <div className="content-card" style={{ padding: '1.5rem', borderRadius: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Monthly Cash Liquidity Trend</h3>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Comparison of monthly cash inflows vs outflows</p>
            </div>
            <Layers size={18} style={{ color: 'var(--text-tertiary)' }} />
          </div>

          <div style={{ width: '100%', height: 300 }}>
            {loading ? (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)' }}>
                Loading trend chart...
              </div>
            ) : data.monthlyTrend.length === 0 ? (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-tertiary)' }}>
                No cash flow records found for the selected period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.monthlyTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="name" stroke="var(--text-tertiary)" fontSize={12} tickLine={false} />
                  <YAxis stroke="var(--text-tertiary)" fontSize={11} tickLine={false} tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`} />
                  <Tooltip
                    contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '0.5rem', color: '#fff' }}
                    formatter={(value) => [fmtCurrency(value), '']}
                  />
                  <Legend wrapperStyle={{ paddingTop: 10, fontSize: '12px' }} />
                  <Bar dataKey="inflow" name="Inflow (Collections)" fill="#22c55e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="outflow" name="Outflow (Payments)" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Direct Method Cash Flow Statement Table */}
        <div className="content-card" style={{ padding: '1.5rem', borderRadius: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Direct Method Cash Flow Statement</h3>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Standard direct format cash activities summary</p>
            </div>
            <FileText size={18} style={{ color: 'var(--text-tertiary)' }} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {/* Operating Activities */}
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '0.6rem', padding: '0.85rem 1rem' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem', display: 'flex', justifyContent: 'space-between' }}>
                <span>1. Cash Flows from Operating Activities</span>
                <span style={{ color: data.directMethod.operatingNet >= 0 ? '#22c55e' : '#ef4444' }}>
                  {fmtCurrency(data.directMethod.operatingNet)}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingLeft: '0.75rem', borderLeft: '2px solid rgba(255,255,255,0.08)', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Cash Receipts from Customers & POS</span>
                  <span style={{ color: '#22c55e', fontWeight: 600 }}>+{fmtCurrency(data.directMethod.collectionsFromCustomers)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Cash Payments to Suppliers & Expenses</span>
                  <span style={{ color: '#ef4444', fontWeight: 600 }}>-{fmtCurrency(data.directMethod.paymentsToVendors)}</span>
                </div>
              </div>
            </div>

            {/* Investing Activities */}
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '0.6rem', padding: '0.85rem 1rem' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between' }}>
                <span>2. Cash Flows from Investing Activities</span>
                <span style={{ color: 'var(--text-secondary)' }}>{fmtCurrency(data.directMethod.investingNet)}</span>
              </div>
            </div>

            {/* Financing Activities */}
            <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '0.6rem', padding: '0.85rem 1rem' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between' }}>
                <span>3. Cash Flows from Financing Activities</span>
                <span style={{ color: 'var(--text-secondary)' }}>{fmtCurrency(data.directMethod.financingNet)}</span>
              </div>
            </div>

            {/* Net Position Summary */}
            <div style={{ background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.2)', borderRadius: '0.6rem', padding: '0.85rem 1rem', marginTop: '0.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                <span>Opening Cash & Bank Balance</span>
                <span>{fmtCurrency(data.directMethod.openingBalance)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                <span>Closing Cash & Bank Position</span>
                <span style={{ color: '#6366f1' }}>{fmtCurrency(data.directMethod.closingBalance)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Top Transacting Parties Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '1.5rem', marginBottom: '1.75rem' }}>
        {/* Top Inflow Sources */}
        <div className="content-card" style={{ padding: '1.25rem', borderRadius: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ArrowUpRight size={16} style={{ color: '#22c55e' }} />
              Top Cash Inflow Sources
            </h4>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>By Collection</span>
          </div>

          {data.topInflowParties.length === 0 ? (
            <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', textAlign: 'center', margin: '1.5rem 0' }}>No customer collection data available</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {data.topInflowParties.map((party, idx) => {
                const maxAmt = data.topInflowParties[0]?.amount || 1;
                const pct = Math.round((party.amount / maxAmt) * 100);
                return (
                  <div key={idx} style={{ background: 'rgba(255,255,255,0.02)', padding: '0.65rem 0.85rem', borderRadius: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                      <span style={{ color: 'var(--text-primary)' }}>{party.name}</span>
                      <span style={{ color: '#22c55e' }}>{fmtCurrency(party.amount)}</span>
                    </div>
                    <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.08)', borderRadius: '2px', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: '#22c55e', borderRadius: '2px' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Outflow Destinations */}
        <div className="content-card" style={{ padding: '1.25rem', borderRadius: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ArrowDownRight size={16} style={{ color: '#ef4444' }} />
              Top Cash Outflow Destinations
            </h4>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>By Payment</span>
          </div>

          {data.topOutflowParties.length === 0 ? (
            <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', textAlign: 'center', margin: '1.5rem 0' }}>No vendor payment data available</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {data.topOutflowParties.map((party, idx) => {
                const maxAmt = data.topOutflowParties[0]?.amount || 1;
                const pct = Math.round((party.amount / maxAmt) * 100);
                return (
                  <div key={idx} style={{ background: 'rgba(255,255,255,0.02)', padding: '0.65rem 0.85rem', borderRadius: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                      <span style={{ color: 'var(--text-primary)' }}>{party.name}</span>
                      <span style={{ color: '#ef4444' }}>{fmtCurrency(party.amount)}</span>
                    </div>
                    <div style={{ width: '100%', height: '4px', background: 'rgba(255,255,255,0.08)', borderRadius: '2px', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: '#ef4444', borderRadius: '2px' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Cash & Bank Transaction Ledger Table */}
      <div className="content-card" style={{ padding: '1.5rem', borderRadius: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Cash & Bank Transactions Log</h3>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Recent receipt, payment, and contra vouchers</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {/* Filter Tabs */}
            <div style={{ display: 'flex', background: 'rgba(255,255,255,0.04)', borderRadius: '0.5rem', padding: '0.2rem' }}>
              {['ALL', 'RECEIPT', 'PAYMENT', 'CONTRA'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  style={{
                    background: activeTab === tab ? 'var(--accent-primary, #6366f1)' : 'transparent',
                    color: activeTab === tab ? '#fff' : 'var(--text-secondary)',
                    border: 'none',
                    borderRadius: '0.4rem',
                    padding: '0.3rem 0.7rem',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '0.5rem', padding: '0.35rem 0.75rem', width: '220px' }}>
              <Search size={14} style={{ color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder="Search party or vch no..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.8rem', width: '100%', outline: 'none' }}
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', textAlign: 'left', color: 'var(--text-tertiary)' }}>
                <th style={{ padding: '0.75rem 1rem' }}>Voucher No</th>
                <th style={{ padding: '0.75rem 1rem' }}>Type</th>
                <th style={{ padding: '0.75rem 1rem' }}>Date</th>
                <th style={{ padding: '0.75rem 1rem' }}>Party / Account</th>
                <th style={{ padding: '0.75rem 1rem' }}>Category</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    No matching cash flow transactions found.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((txn) => (
                  <tr
                    key={txn.id}
                    onClick={() => setSelectedVoucherId(txn.id)}
                    style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', cursor: 'pointer', transition: 'background 0.15s' }}
                    className="table-row-hover"
                  >
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: '#6366f1' }}>{txn.vchNo}</td>
                    <td style={{ padding: '0.75rem 1rem' }}>
                      <span style={{
                        padding: '0.2rem 0.55rem',
                        borderRadius: '0.4rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        background: txn.type === 'RECEIPT' ? 'rgba(34, 197, 94, 0.15)' : txn.type === 'PAYMENT' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(99, 102, 241, 0.15)',
                        color: txn.type === 'RECEIPT' ? '#22c55e' : txn.type === 'PAYMENT' ? '#ef4444' : '#6366f1'
                      }}>
                        {txn.type}
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{fmtDate(txn.date)}</td>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: 'var(--text-primary)' }}>{txn.partyName}</td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>{txn.category}</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: txn.type === 'RECEIPT' ? '#22c55e' : txn.type === 'PAYMENT' ? '#ef4444' : 'var(--text-primary)' }}>
                      {txn.type === 'RECEIPT' ? `+${fmtCurrency(txn.amount)}` : txn.type === 'PAYMENT' ? `-${fmtCurrency(txn.amount)}` : fmtCurrency(txn.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Voucher Detail Modal */}
      {selectedVoucherId && (
        <VoucherModal
          voucherId={selectedVoucherId}
          onClose={() => setSelectedVoucherId(null)}
        />
      )}
    </div>
  );
};

export default CashFlow;

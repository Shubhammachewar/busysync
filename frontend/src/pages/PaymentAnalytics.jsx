/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect } from 'react';
import { usePrivacy } from '../contexts/PrivacyContext';
import { 
  CreditCard, 
  ArrowDownLeft, 
  ArrowUpRight, 
  Scale, 
  Smartphone, 
  Banknote, 
  FileText, 
  TrendingUp, 
  RefreshCw, 
  Download, 
  Search, 
  Users, 
  Building2, 
  
  
} from 'lucide-react';

const PaymentAnalytics = () => {
  const [activeTab, setActiveTab] = useState('customers'); // 'customers' | 'suppliers' | 'transactions'
  const [loading, setLoading] = useState(true);
  
  // Date Filters
  const [dateFilter, setDateFilter] = useState('all'); // 'today' | 'week' | 'month' | 'fy' | 'all' | 'custom'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Overview KPIs
  const [overview, setOverview] = useState({
    totalInflow: 0,
    totalOutflow: 0,
    netCashFlow: 0,
    totalCashInflow: 0,
    totalDigitalInflow: 0,
    cashOutflow: 0,
    bankOutflow: 0,
    digitalAdoptionPct: 0,
    totalTransactions: 0,
    receiptCount: 0,
    paymentCount: 0,
    avgCollectionSize: 0
  });

  // Modes
  const [modesData, setModesData] = useState({
    grandTotal: 0,
    modes: []
  });

  // Trends
  const [trends, setTrends] = useState([]);

  // Parties
  const [parties, setParties] = useState({
    topCustomers: [],
    topSuppliers: []
  });

  // Transactions Table
  const [transactions, setTransactions] = useState([]);
  const [txTotal, setTxTotal] = useState(0);
  const [txPage, setTxPage] = useState(1);
  const [txType, setTxType] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const { hideAllNumbers } = usePrivacy();

  const formatINR = (val) => {
    if (hideAllNumbers) return '₹ ••••••';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const computeDateRange = (filter) => {
    const now = new Date();
    let s = '';
    let e = '';

    if (filter === 'today') {
      s = now.toISOString().split('T')[0];
      e = s;
    } else if (filter === 'week') {
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - now.getDay());
      s = startOfWeek.toISOString().split('T')[0];
      e = now.toISOString().split('T')[0];
    } else if (filter === 'month') {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      s = startOfMonth.toISOString().split('T')[0];
      e = now.toISOString().split('T')[0];
    } else if (filter === 'fy') {
      const currentMonth = now.getMonth();
      const currentYr = now.getFullYear();
      const fyStartYr = currentMonth >= 3 ? currentYr : currentYr - 1;
      s = `${fyStartYr}-04-01`;
      e = `${fyStartYr + 1}-03-31`;
    }
    return { s, e };
  };

  const handleDateFilterChange = (filter) => {
    setDateFilter(filter);
    if (filter !== 'custom' && filter !== 'all') {
      const { s, e } = computeDateRange(filter);
      setStartDate(s);
      setEndDate(e);
    } else if (filter === 'all') {
      setStartDate('');
      setEndDate('');
    }
  };

  async function fetchAllData() {
    try {
      setLoading(true);
      const host = window.location.hostname;
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const queryStr = params.toString() ? `?${params.toString()}` : '';

      const [overviewRes, modesRes, trendsRes, partiesRes] = await Promise.all([
        fetch(`http://${host}:3001/api/dashboards/payment-analytics/overview${queryStr}`),
        fetch(`http://${host}:3001/api/dashboards/payment-analytics/modes${queryStr}`),
        fetch(`http://${host}:3001/api/dashboards/payment-analytics/trends${queryStr}`),
        fetch(`http://${host}:3001/api/dashboards/payment-analytics/parties${queryStr}`)
      ]);

      if (overviewRes.ok) setOverview(await overviewRes.json());
      if (modesRes.ok) setModesData(await modesRes.json());
      if (trendsRes.ok) setTrends(await trendsRes.json());
      if (partiesRes.ok) setParties(await partiesRes.json());
    } catch (err) {
      console.error('Failed to load payment analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  async function fetchTransactions() {
    try {
      const host = window.location.hostname;
      const params = new URLSearchParams();
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);
      if (txType !== 'ALL') params.append('type', txType);
      if (searchQuery) params.append('search', searchQuery);
      params.append('page', txPage);
      params.append('limit', 50);

      const res = await fetch(`http://${host}:3001/api/dashboards/payment-analytics/transactions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setTransactions(data.items || []);
        setTxTotal(data.total || 0);
      }
    } catch (err) {
      console.error('Failed to fetch transactions:', err);
    }
  };

  useEffect(() => {
    fetchAllData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  useEffect(() => {
    fetchTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, txType, searchQuery, txPage]);

  // Export to CSV
  const handleExportCsv = () => {
    if (transactions.length === 0) return;
    const headers = ['Voucher No', 'Date', 'Type', 'Party Name', 'Account / Mode', 'Amount', 'Payment Mode'];
    const rows = transactions.map(t => [
      `"${t.vchNo}"`,
      new Date(t.date).toLocaleDateString('en-IN'),
      t.type,
      `"${t.partyName}"`,
      `"${t.accountName}"`,
      t.amount,
      t.mode
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Payment_Ledger_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="dashboard-container" style={{ padding: '1.5rem', maxWidth: '1400px', margin: '0 auto' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--text-primary)' }}>
            <CreditCard size={28} color="var(--accent-primary)" />
            Payment Analytics &amp; Cashflow Intelligence
          </h1>
          <p style={{ margin: '0.35rem 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}>
            Live cash vs. digital collection breakdown, customer payment velocity, and vendor disbursement monitoring.
          </p>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
          
          {/* Quick Date Filters */}
          <div style={{ display: 'flex', background: 'var(--bg-secondary)', padding: '0.25rem', borderRadius: '8px', border: 'var(--border-subtle)' }}>
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'This Week' },
              { id: 'month', label: 'This Month' },
              { id: 'fy', label: 'Current FY' }
            ].map(f => (
              <button
                key={f.id}
                onClick={() => handleDateFilterChange(f.id)}
                style={{
                  padding: '0.4rem 0.75rem',
                  fontSize: '0.785rem',
                  fontWeight: 600,
                  borderRadius: '6px',
                  border: 'none',
                  background: dateFilter === f.id ? 'var(--accent-primary)' : 'transparent',
                  color: dateFilter === f.id ? '#ffffff' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            onClick={fetchAllData}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 0.85rem' }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </button>

          <button
            onClick={handleExportCsv}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 0.95rem' }}
          >
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Metric Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.15rem', marginBottom: '1.75rem' }}>
        
        {/* Total Inflow */}
        <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Total Collections (Inflow)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#10b981', marginTop: '0.2rem' }}>
                {formatINR(overview.totalInflow)}
              </div>
            </div>
            <div style={{ padding: '0.5rem', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)' }}>
              <ArrowDownLeft size={22} color="#10b981" />
            </div>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.5rem', display: 'flex', gap: '0.75rem' }}>
            <span>💵 Cash: <strong>{formatINR(overview.totalCashInflow)}</strong></span>
            <span>📱 Digital: <strong>{formatINR(overview.totalDigitalInflow)}</strong></span>
          </div>
        </div>

        {/* Total Outflow */}
        <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #ef4444' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Total Disbursements (Outflow)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#ef4444', marginTop: '0.2rem' }}>
                {formatINR(overview.totalOutflow)}
              </div>
            </div>
            <div style={{ padding: '0.5rem', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.15)' }}>
              <ArrowUpRight size={22} color="#ef4444" />
            </div>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
            <span>{overview.paymentCount} Payments to Suppliers &amp; Expenses</span>
          </div>
        </div>

        {/* Net Cash Flow */}
        <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: `4px solid ${overview.netCashFlow >= 0 ? '#3b82f6' : '#f59e0b'}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Net Cash Flow Balance</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: overview.netCashFlow >= 0 ? '#3b82f6' : '#f59e0b', marginTop: '0.2rem' }}>
                {formatINR(overview.netCashFlow)}
              </div>
            </div>
            <div style={{ padding: '0.5rem', borderRadius: '10px', background: 'rgba(59, 130, 246, 0.15)' }}>
              <Scale size={22} color="#3b82f6" />
            </div>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
            <span>{overview.netCashFlow >= 0 ? '🟢 Positive Liquidity Surplus' : '⚠️ Net Outflow Exceeds Inflow'}</span>
          </div>
        </div>

        {/* Digital Payment Adoption */}
        <div className="glass-panel" style={{ padding: '1.25rem', borderLeft: '4px solid #8b5cf6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Digital Inflow Share</div>
              <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#8b5cf6', marginTop: '0.2rem' }}>
                {overview.digitalAdoptionPct}%
              </div>
            </div>
            <div style={{ padding: '0.5rem', borderRadius: '10px', background: 'rgba(139, 92, 246, 0.15)' }}>
              <Smartphone size={22} color="#8b5cf6" />
            </div>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#8b5cf6', marginTop: '0.5rem', fontWeight: 600 }}>
            <span>UPI, NEFT, RTGS &amp; POS Card Swipes</span>
          </div>
        </div>
      </div>

      {/* Payment Modes Breakdown & Cash Flow Comparison */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginBottom: '1.75rem' }}>
        
        {/* Payment Modes Cards */}
        <div className="content-card" style={{ padding: '1.5rem' }}>
          <h3 style={{ margin: '0 0 1.25rem 0', fontSize: '1.05rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Banknote size={18} color="#10b981" />
            Payment Channel Breakdown
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {modesData.modes.map((m) => (
              <div key={m.mode} style={{ padding: '0.85rem', background: 'var(--glass-bg-subtle)', borderRadius: '8px', border: 'var(--border-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: m.color }} />
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>{m.mode}</span>
                    <span style={{ fontSize: '0.725rem', color: 'var(--text-tertiary)' }}>({m.txCount} txns)</span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>{formatINR(m.amount)}</span>
                    <span style={{ marginLeft: '0.4rem', fontSize: '0.785rem', color: m.color, fontWeight: 700 }}>({m.percentage}%)</span>
                  </div>
                </div>

                {/* Progress Track */}
                <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, m.percentage)}%`, height: '100%', background: m.color, borderRadius: '3px', transition: 'width 0.4s ease' }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Monthly Trend Timeline */}
        <div className="content-card" style={{ padding: '1.5rem' }}>
          <h3 style={{ margin: '0 0 1.25rem 0', fontSize: '1.05rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <TrendingUp size={18} color="#3b82f6" />
            Monthly Inflow vs. Outflow Trends
          </h3>

          {trends.length === 0 ? (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
              No monthly trend data found for the selected period.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', maxHeight: '300px', overflowY: 'auto' }}>
              {trends.map(t => (
                <div key={t.key} style={{ padding: '0.75rem', background: 'var(--glass-bg-subtle)', borderRadius: '8px', border: 'var(--border-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)' }}>{t.label}</span>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: t.net >= 0 ? '#10b981' : '#ef4444' }}>
                      Net: {formatINR(t.net)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    <span>📥 Collections: <strong style={{ color: '#10b981' }}>{formatINR(t.inflow)}</strong></span>
                    <span>📤 Payouts: <strong style={{ color: '#ef4444' }}>{formatINR(t.outflow)}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tabs Navigation */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--border-subtle)', marginBottom: '1.5rem' }}>
        <button
          onClick={() => setActiveTab('customers')}
          style={{
            padding: '0.75rem 1.25rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'customers' ? '2px solid var(--accent-primary)' : '2px solid transparent',
            color: activeTab === 'customers' ? 'var(--accent-primary)' : 'var(--text-tertiary)',
            fontWeight: 700,
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <Users size={16} /> Top Paying Customers ({parties.topCustomers.length})
        </button>

        <button
          onClick={() => setActiveTab('suppliers')}
          style={{
            padding: '0.75rem 1.25rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'suppliers' ? '2px solid var(--accent-primary)' : '2px solid transparent',
            color: activeTab === 'suppliers' ? 'var(--accent-primary)' : 'var(--text-tertiary)',
            fontWeight: 700,
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <Building2 size={16} /> Vendor &amp; Supplier Disbursements ({parties.topSuppliers.length})
        </button>

        <button
          onClick={() => setActiveTab('transactions')}
          style={{
            padding: '0.75rem 1.25rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'transactions' ? '2px solid var(--accent-primary)' : '2px solid transparent',
            color: activeTab === 'transactions' ? 'var(--accent-primary)' : 'var(--text-tertiary)',
            fontWeight: 700,
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <FileText size={16} /> Complete Payment &amp; Receipt Ledger ({txTotal})
        </button>
      </div>

      {/* Tab 1: Top Paying Customers */}
      {activeTab === 'customers' && (
        <div className="content-card" style={{ padding: '1.5rem' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Rank &amp; Customer Name</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Category</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Total Paid (₹)</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Receipts Count</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Average Receipt</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Last Payment Date</th>
                </tr>
              </thead>
              <tbody>
                {parties.topCustomers.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      No customer payment data found for this period.
                    </td>
                  </tr>
                ) : (
                  parties.topCustomers.map((c, idx) => (
                    <tr key={c.partyCode + idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: idx < 3 ? 'rgba(245, 158, 11, 0.2)' : 'var(--bg-secondary)', color: idx < 3 ? '#f59e0b' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.725rem', fontWeight: 800 }}>
                            {idx + 1}
                          </span>
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{c.partyName}</div>
                            {c.mobileNo && <div style={{ fontSize: '0.725rem', color: 'var(--text-tertiary)' }}>{c.mobileNo}</div>}
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                          {c.group}
                        </span>
                      </td>

                      <td style={{ padding: '0.85rem 1rem', fontWeight: 800, color: '#10b981', fontSize: '0.95rem' }}>
                        {formatINR(c.totalPaid)}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                        {c.txCount} payments
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                        {formatINR(c.avgPayment)}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right', color: 'var(--text-tertiary)' }}>
                        {new Date(c.lastPaymentDate).toLocaleDateString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Supplier Disbursements */}
      {activeTab === 'suppliers' && (
        <div className="content-card" style={{ padding: '1.5rem' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Rank &amp; Vendor / Supplier</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Category</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Total Disbursed (₹)</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Payment Count</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Average Payout</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Last Payout Date</th>
                </tr>
              </thead>
              <tbody>
                {parties.topSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      No supplier disbursement data found for this period.
                    </td>
                  </tr>
                ) : (
                  parties.topSuppliers.map((s, idx) => (
                    <tr key={s.partyCode + idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <span style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.725rem', fontWeight: 800 }}>
                            {idx + 1}
                          </span>
                          <div>
                            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{s.partyName}</div>
                            {s.mobileNo && <div style={{ fontSize: '0.725rem', color: 'var(--text-tertiary)' }}>{s.mobileNo}</div>}
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                          {s.group}
                        </span>
                      </td>

                      <td style={{ padding: '0.85rem 1rem', fontWeight: 800, color: '#ef4444', fontSize: '0.95rem' }}>
                        {formatINR(s.totalDisbursed)}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                        {s.txCount} payments
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                        {formatINR(s.avgPayout)}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right', color: 'var(--text-tertiary)' }}>
                        {new Date(s.lastPaymentDate).toLocaleDateString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Complete Transaction Ledger */}
      {activeTab === 'transactions' && (
        <div className="content-card" style={{ padding: '1.5rem' }}>
          
          {/* Filters Bar */}
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder="Search by party name, voucher no, or phone..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setTxPage(1); }}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem 0.55rem 2.25rem',
                  borderRadius: '8px',
                  background: 'var(--bg-primary)',
                  border: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem'
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <select
                value={txType}
                onChange={(e) => { setTxType(e.target.value); setTxPage(1); }}
                style={{
                  padding: '0.55rem 0.85rem',
                  borderRadius: '8px',
                  background: 'var(--bg-primary)',
                  border: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  fontWeight: 600
                }}
              >
                <option value="ALL">All Voucher Types</option>
                <option value="RECEIPT">📥 Receipts Only</option>
                <option value="PAYMENT">📤 Payments Only</option>
                <option value="JOURNAL">⚖️ Journal Entries</option>
                <option value="CONTRA">🏦 Contra / Bank Transfers</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Voucher No &amp; Date</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Type</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Party / Account</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Account / Bank</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Payment Mode</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      No payment vouchers found matching your search.
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => (
                    <tr key={t.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>#{t.vchNo}</div>
                        <div style={{ fontSize: '0.725rem', color: 'var(--text-tertiary)' }}>{new Date(t.date).toLocaleDateString('en-IN')}</div>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        {t.type === 'RECEIPT' && (
                          <span style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700 }}>
                            RECEIPT
                          </span>
                        )}
                        {t.type === 'PAYMENT' && (
                          <span style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700 }}>
                            PAYMENT
                          </span>
                        )}
                        {t.type !== 'RECEIPT' && t.type !== 'PAYMENT' && (
                          <span style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                            {t.type}
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {t.partyName}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                        {t.accountName}
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: t.mode === 'CASH' ? '#10b981' : '#8b5cf6' }}>
                          {t.mode === 'CASH' ? '💵 CASH' : '📱 BANK/DIGITAL'}
                        </span>
                      </td>

                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: 800, fontSize: '0.95rem', color: t.type === 'RECEIPT' ? '#10b981' : '#ef4444' }}>
                        {t.type === 'RECEIPT' ? '+' : '-'}{formatINR(t.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {txTotal > 50 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                Showing {(txPage - 1) * 50 + 1} to {Math.min(txPage * 50, txTotal)} of {txTotal} vouchers
              </span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  disabled={txPage <= 1}
                  onClick={() => setTxPage(p => p - 1)}
                  style={{ padding: '0.4rem 0.8rem', borderRadius: '6px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', cursor: txPage <= 1 ? 'not-allowed' : 'pointer', fontSize: '0.8rem' }}
                >
                  Previous
                </button>
                <button
                  disabled={txPage * 50 >= txTotal}
                  onClick={() => setTxPage(p => p + 1)}
                  style={{ padding: '0.4rem 0.8rem', borderRadius: '6px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', cursor: txPage * 50 >= txTotal ? 'not-allowed' : 'pointer', fontSize: '0.8rem' }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PaymentAnalytics;

import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  Users, UserMinus, UserCheck, Activity, AlertTriangle, 
  TrendingDown, TrendingUp, Search, Send, Clock, 
  BarChart2, ShieldAlert, Target, Mail, X, Settings, CheckCircle2, Gift, Tag
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import '../styles/design-system.css';

// Formatters
const fmtCurr = (n) => {
  if (!n && n !== 0) return '₹0';
  const abs = Math.abs(n);
  if (abs >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
};

// Fallback default data
const DEFAULT_KPI = {
  activeCustomers: 0, retentionRate: 0, churnRate: 0, atRiskCount: 0, predictedLostRevenue: 0
};

const CustomerRetentionDashboard = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [_loading, setLoading] = useState(true);
  const [kpiData, setKpiData] = useState(DEFAULT_KPI);
  const [atRiskCustomers, setAtRiskCustomers] = useState([]);
  const [churnReasons, setChurnReasons] = useState([]);
  const [historicalTrends, setHistoricalTrends] = useState([]);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showSendModal, setShowSendModal] = useState(false);
  const [customMessage, setCustomMessage] = useState('');
  const [selectedCustomers, setSelectedCustomers] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, _setItemsPerPage] = useState(10);
  const [sortConfig, setSortConfig] = useState({ key: 'riskScore', direction: 'desc' });
  const [analyticsData, setAnalyticsData] = useState({ totalMessagesSent: 0, totalConversions: 0, conversionRate: 0, totalRecoveredRevenue: 0, recentLogs: [] });
  
  const [autoConfig, setAutoConfig] = useState({
    enabled: true,
    riskThreshold: 60,
    dripTemplate1: "Hi {{customerName}}, it's been a while! Since you loved buying {{nextBestOffer}}, here's a 5% discount code: COMEBACK5.",
    dripTemplate2: "Hi {{customerName}}, we really miss you! We've upgraded your offer to 10% off your next purchase of {{nextBestOffer}}. Code: COMEBACK10",
    dripTemplate3: "Hi {{customerName}}, final offer! Get 15% off {{nextBestOffer}} before your exclusive discount expires tomorrow. Code: COMEBACK15"
  });
  
  const [activeDripTab, setActiveDripTab] = useState(1);

  async function fetchData() {
    setLoading(true);
    try {
      const response = await fetch('/api/retention/data');
      const data = await response.json();
      if (data.success) {
        setKpiData(data.kpiData);
        setAtRiskCustomers(data.atRiskCustomers);
        setChurnReasons(data.churnReasons);
        setHistoricalTrends(data.historicalTrends || []);
      }
      
      const settingsRes = await fetch('/api/retention/settings');
      const settingsData = await settingsRes.json();
      if (settingsData.success && settingsData.setting) {
        setAutoConfig(settingsData.setting);
      }
      
      const analyticsRes = await fetch('/api/retention/analytics');
      const analyticsJson = await analyticsRes.json();
      if (analyticsJson.success) {
         setAnalyticsData(analyticsJson.analytics);
      }
    } catch (error) {
      console.error('Error fetching retention data:', error);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const _handleReEngage = async (customer) => {
    if (!customer.mobileNo) {
      toast.error(`No mobile number found for ${customer.name}`);
      return;
    }
    
    setIsProcessing(true);
    let msg = autoConfig.dripTemplate1
      .replace('{{customerName}}', customer.name.split(' ')[0] || 'Customer')
      .replace('{{nextBestOffer}}', customer.nextBestOffer || 'our products')
      
    try {
      const res = await fetch('/api/retention/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNo: customer.mobileNo, message: msg })
      });
      const data = await res.json();
      setIsProcessing(false);
      if (data.success) {
        toast.error(`Personalized WhatsApp sent to ${customer.name}!`);
      } else {
        toast.error(`Failed to send: ${data.error}`);
      }
    } catch  {
      setIsProcessing(false);
      toast.error('Error sending message. Is the backend running?');
    }
  };

  const getRiskColor = (score) => {
    if (score >= 80) return 'var(--accent-danger, #ef4444)';
    if (score >= 60) return 'var(--accent-warning, #f59e0b)';
    return 'var(--accent-success, #10b981)';
  };

  // Sorting
  const requestSort = (key) => {
    let direction = 'desc';
    if (sortConfig.key === key && sortConfig.direction === 'desc') {
      direction = 'asc';
    }
    setSortConfig({ key, direction });
  };

  // Filtering & Sorting Data
  const processedCustomers = React.useMemo(() => {
    let filtered = atRiskCustomers.filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()));
    
    filtered.sort((a, b) => {
      if (a[sortConfig.key] < b[sortConfig.key]) {
        return sortConfig.direction === 'asc' ? -1 : 1;
      }
      if (a[sortConfig.key] > b[sortConfig.key]) {
        return sortConfig.direction === 'asc' ? 1 : -1;
      }
      return 0;
    });
    return filtered;
  }, [atRiskCustomers, searchTerm, sortConfig]);

  // Pagination
  const paginatedCustomers = React.useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return processedCustomers.slice(start, start + itemsPerPage);
  }, [processedCustomers, currentPage, itemsPerPage]);

  const totalPages = Math.ceil(processedCustomers.length / itemsPerPage);

  // Bulk Selection
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedCustomers(paginatedCustomers.map(c => c.id));
    } else {
      setSelectedCustomers([]);
    }
  };

  const handleSelectCustomer = (id) => {
    setSelectedCustomers(prev => 
      prev.includes(id) ? prev.filter(cId => cId !== id) : [...prev, id]
    );
  };

  const openSendModal = () => {
    const customersToMessage = atRiskCustomers.filter(c => selectedCustomers.includes(c.id) && c.mobileNo);
    if (customersToMessage.length === 0) {
      toast.error("No valid customers selected (missing mobile numbers).");
      return;
    }
    setCustomMessage(autoConfig.dripTemplate1);
    setShowSendModal(true);
  };

  const handleBulkReEngage = async () => {
    const customersToMessage = atRiskCustomers.filter(c => selectedCustomers.includes(c.id) && c.mobileNo);
    
    setIsProcessing(true);
    let successCount = 0;
    
    for (const customer of customersToMessage) {
      let msg = customMessage
        .replace('{{customerName}}', customer.name.split(' ')[0] || 'Customer')
        .replace('{{nextBestOffer}}', customer.nextBestOffer || 'our products')
        .replace('{{lastPurchase}}', customer.lastPurchase);
        
      try {
        const res = await fetch('/api/retention/send-message', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mobileNo: customer.mobileNo, message: msg, customerName: customer.name, accountCode: customer.id })
        });
        if ((await res.json()).success) successCount++;
      } catch (err) {
        console.error(err);
      }
    }
    setIsProcessing(false);
    setSelectedCustomers([]);
    setShowSendModal(false);
    toast.success(`Successfully sent WhatsApp messages to ${successCount} out of ${customersToMessage.length} customers!`);
    fetchData(); // refresh analytics
  };

  return (
    <div className="dashboard-layout" style={{ height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-primary)' }}>
      {/* Header */}
      <div style={{ padding: '1.5rem 2rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '800', margin: 0, display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-primary)' }}>
            <Target className="text-accent" size={28} /> Retention & Churn AI
          </h2>
          <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Predictive intelligence to identify at-risk customers and reduce churn
          </p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <button 
            style={{
              padding: '0.6rem 1.2rem', borderRadius: '8px', background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)', color: 'white',
              border: 'none', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer',
              transition: 'all 0.3s ease', boxShadow: '0 4px 15px rgba(99, 102, 241, 0.4)'
            }}
            onClick={() => toast.error("AI Model is re-calculating risk scores...")}
          >
            <Activity size={18} /> Re-run AI Analysis
          </button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '2rem' }}>
        {/* KPI Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
          
          <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)', boxShadow: '0 8px 24px rgba(0,0,0,0.03)', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', right: '-15px', top: '-15px', opacity: 0.05 }}><Users size={120} /></div>
            <h4 style={{ color: 'var(--text-secondary)', margin: '0 0 0.5rem 0', fontSize: '0.9rem', fontWeight: 600 }}>Active Customers</h4>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
              <span style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)' }}>{kpiData.activeCustomers}</span>
              <span style={{ color: 'var(--accent-success)', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center' }}><TrendingUp size={14}/> +2.4%</span>
            </div>
          </div>

          <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)', boxShadow: '0 8px 24px rgba(0,0,0,0.03)', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', right: '-15px', top: '-15px', opacity: 0.05 }}><UserCheck size={120} /></div>
            <h4 style={{ color: 'var(--text-secondary)', margin: '0 0 0.5rem 0', fontSize: '0.9rem', fontWeight: 600 }}>Retention Rate</h4>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
              <span style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)' }}>{kpiData.retentionRate}%</span>
              <span style={{ color: 'var(--accent-warning)', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center' }}><TrendingDown size={14}/> -0.5%</span>
            </div>
          </div>

          <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)', boxShadow: '0 8px 24px rgba(0,0,0,0.03)', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', right: '-15px', top: '-15px', opacity: 0.05 }}><UserMinus size={120} /></div>
            <h4 style={{ color: 'var(--text-secondary)', margin: '0 0 0.5rem 0', fontSize: '0.9rem', fontWeight: 600 }}>Churn Rate</h4>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
              <span style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--accent-danger)' }}>{kpiData.churnRate}%</span>
              <span style={{ color: 'var(--accent-danger)', fontSize: '0.85rem', fontWeight: 600, display: 'flex', alignItems: 'center' }}><TrendingUp size={14}/> +1.2%</span>
            </div>
          </div>

          <div style={{ background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(220, 38, 38, 0.02) 100%)', padding: '1.5rem', borderRadius: '16px', border: '1px solid rgba(239, 68, 68, 0.2)', boxShadow: '0 8px 24px rgba(239, 68, 68, 0.05)', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', right: '-15px', top: '-15px', opacity: 0.05, color: '#ef4444' }}><AlertTriangle size={120} /></div>
            <h4 style={{ color: 'var(--text-secondary)', margin: '0 0 0.5rem 0', fontSize: '0.9rem', fontWeight: 600 }}>Revenue at Risk</h4>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
              <span style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--text-primary)' }}>₹{(kpiData.predictedLostRevenue/100000).toFixed(1)}L</span>
              <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>from {kpiData.atRiskCount} accounts</span>
            </div>
          </div>

          {/* New Analytics Card */}
          <div style={{ background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(5, 150, 105, 0.02) 100%)', padding: '1.5rem', borderRadius: '16px', border: '1px solid rgba(16, 185, 129, 0.2)', boxShadow: '0 8px 24px rgba(16, 185, 129, 0.05)', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', right: '-15px', top: '-15px', opacity: 0.05, color: '#10b981' }}><Activity size={120} /></div>
            <h4 style={{ color: 'var(--text-secondary)', margin: '0 0 0.5rem 0', fontSize: '0.9rem', fontWeight: 600 }}>Recovered Revenue (Analytics)</h4>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
              <span style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--accent-success)' }}>{fmtCurr(analyticsData.totalRecoveredRevenue)}</span>
              <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>from {analyticsData.totalConversions} conversions</span>
            </div>
            <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
              Out of {analyticsData.totalMessagesSent} messages sent ({analyticsData.conversionRate}% conversion rate)
            </div>
          </div>

        </div>

        {/* Historical Trends Graph */}
        {historicalTrends.length > 0 && (
          <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)', boxShadow: '0 8px 24px rgba(0,0,0,0.03)', marginBottom: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
              <Activity size={18} className="text-accent" /> Historical Churn vs Active Trends
            </h3>
            <div style={{ width: '100%', height: '250px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={historicalTrends.slice().reverse()} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorActive" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent-success, #10b981)" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="var(--accent-success, #10b981)" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorChurn" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent-danger, #ef4444)" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="var(--accent-danger, #ef4444)" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-subtle)" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--text-tertiary)' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--text-tertiary)' }} />
                  <Tooltip contentStyle={{ background: 'var(--bg-primary)', border: '1px solid var(--border-strong)', borderRadius: '8px' }} />
                  <Area type="monotone" dataKey="active" stroke="var(--accent-success, #10b981)" strokeWidth={3} fillOpacity={1} fill="url(#colorActive)" name="Active" />
                  <Area type="monotone" dataKey="churned" stroke="var(--accent-danger, #ef4444)" strokeWidth={3} fillOpacity={1} fill="url(#colorChurn)" name="Churned" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Charts & Tables Section */}
        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap' }}>
          
          {/* Main Table: At-Risk Customers */}
          <div style={{ flex: '1 1 600px', background: 'var(--bg-secondary)', borderRadius: '16px', border: '1px solid var(--border-subtle)', overflow: 'hidden', boxShadow: '0 8px 24px rgba(0,0,0,0.03)' }}>
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <ShieldAlert size={18} className="text-danger" /> High-Risk Customers (Requires Action)
              </h3>
              
              <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                {selectedCustomers.length > 0 && (
                  <button 
                    onClick={openSendModal}
                    disabled={isProcessing}
                    style={{
                      padding: '0.5rem 1rem', borderRadius: '8px', background: 'var(--accent-primary)', color: 'white',
                      border: 'none', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer',
                      transition: 'all 0.3s ease', boxShadow: '0 4px 15px rgba(99, 102, 241, 0.3)'
                    }}
                  >
                    <Send size={16} /> Send Custom Message ({selectedCustomers.length})
                  </button>
                )}
                <div style={{ position: 'relative' }}>
                  <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input 
                    type="text" 
                    placeholder="Search customers..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{ padding: '0.5rem 1rem 0.5rem 2.2rem', borderRadius: '8px', border: '1px solid var(--border-strong)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none', width: '200px' }}
                  />
                </div>
              </div>
            </div>
            
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead style={{ background: 'var(--bg-primary)' }}>
                  <tr>
                    <th style={{ padding: '1rem 1.5rem', width: '40px' }}>
                      <input 
                        type="checkbox" 
                        checked={paginatedCustomers.length > 0 && selectedCustomers.length === paginatedCustomers.length}
                        onChange={handleSelectAll}
                        style={{ accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                      />
                    </th>
                    <th onClick={() => requestSort('name')} style={{ padding: '1rem 1.5rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', cursor: 'pointer' }}>
                      Customer Name {sortConfig.key === 'name' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => requestSort('segment')} style={{ padding: '1rem 1.5rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', cursor: 'pointer' }}>
                      Segment {sortConfig.key === 'segment' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                    </th>
                    <th style={{ padding: '1rem 1.5rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Next Best Offer</th>
                    <th onClick={() => requestSort('lastPurchase')} style={{ padding: '1rem 1.5rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', cursor: 'pointer' }}>
                      Last Purchase {sortConfig.key === 'lastPurchase' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => requestSort('lifetimeValue')} style={{ padding: '1rem 1.5rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', cursor: 'pointer' }}>
                      LTV {sortConfig.key === 'lifetimeValue' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                    </th>
                    <th onClick={() => requestSort('riskScore')} style={{ padding: '1rem 1.5rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', cursor: 'pointer' }}>
                      Churn Risk {sortConfig.key === 'riskScore' && (sortConfig.direction === 'asc' ? '↑' : '↓')}
                    </th>
                    <th style={{ padding: '1rem 1.5rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedCustomers.map((customer, idx) => (
                    <tr key={customer.id} style={{ borderBottom: '1px solid var(--border-subtle)', background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                      <td style={{ padding: '1rem 1.5rem' }}>
                        <input 
                          type="checkbox" 
                          checked={selectedCustomers.includes(customer.id)}
                          onChange={() => handleSelectCustomer(customer.id)}
                          style={{ accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                        />
                      </td>
                      <td style={{ padding: '1rem 1.5rem', color: 'var(--text-primary)' }}>
                        <div style={{ fontWeight: 600 }}>{customer.name}</div>
                        {customer.mobileNo && <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{customer.mobileNo}</div>}
                      </td>
                      <td style={{ padding: '1rem 1.5rem' }}>
                        <span style={{ padding: '0.25rem 0.6rem', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 600, background: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}>
                           <Tag size={12} style={{ display: 'inline', marginRight: '4px' }}/>{customer.segment || 'Unknown'}
                        </span>
                      </td>
                      <td style={{ padding: '1rem 1.5rem', color: 'var(--accent-primary)', fontSize: '0.85rem', fontWeight: 600 }}>
                        <Gift size={14} style={{ display: 'inline', marginRight: '4px' }}/>{customer.nextBestOffer || 'Standard'}
                      </td>
                      <td style={{ padding: '1rem 1.5rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Clock size={14} /> {new Date(customer.lastPurchase).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </div>
                      </td>
                      <td style={{ padding: '1rem 1.5rem', color: 'var(--text-secondary)', fontSize: '0.9rem', fontWeight: 500 }}>
                        {fmtCurr(customer.lifetimeValue || customer.avgOrderValue)}
                      </td>
                      <td style={{ padding: '1rem 1.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <div style={{ flex: 1, height: '6px', background: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                            <div style={{ width: `${customer.riskScore}%`, height: '100%', background: getRiskColor(customer.riskScore), borderRadius: '3px' }} />
                          </div>
                          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: getRiskColor(customer.riskScore) }}>{customer.riskScore}%</span>
                        </div>
                      </td>
                      <td style={{ padding: '1rem 1.5rem', textAlign: 'right' }}>
                        <button 
                          onClick={() => {
                             const isChecked = selectedCustomers.includes(customer.id);
                             if (!isChecked) {
                               setSelectedCustomers([customer.id]);
                             }
                             // Open custom modal for just this customer
                             setCustomMessage(autoConfig.dripTemplate1);
                             setShowSendModal(true);
                          }}
                          disabled={isProcessing || !customer.mobileNo}
                          style={{
                            padding: '0.5rem 1rem', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 600,
                            background: customer.mobileNo ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-tertiary)', 
                            color: customer.mobileNo ? 'var(--accent-primary)' : 'var(--text-tertiary)',
                            border: 'none', cursor: customer.mobileNo ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                            transition: 'background 0.2s'
                          }}
                        >
                          <Send size={14} /> {isProcessing && selectedCustomers.includes(customer.id) ? 'Sending...' : (customer.mobileNo ? 'Send Offer' : 'No Number')}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {paginatedCustomers.length === 0 && (
                    <tr>
                      <td colSpan="8" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>No customers found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div style={{ padding: '1rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Showing {(currentPage - 1) * itemsPerPage + 1} to {Math.min(currentPage * itemsPerPage, processedCustomers.length)} of {processedCustomers.length} entries
                </span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button 
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                    style={{ padding: '0.4rem 0.8rem', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', color: currentPage === 1 ? 'var(--text-tertiary)' : 'var(--text-primary)', cursor: currentPage === 1 ? 'not-allowed' : 'pointer' }}
                  >
                    Previous
                  </button>
                  <button 
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                    style={{ padding: '0.4rem 0.8rem', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)', color: currentPage === totalPages ? 'var(--text-tertiary)' : 'var(--text-primary)', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer' }}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Mini Analytics */}
          <div style={{ flex: '1 1 300px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* Cohort Analysis / Segment Summary */}
            <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)', boxShadow: '0 8px 24px rgba(0,0,0,0.03)' }}>
              <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <BarChart2 size={18} className="text-accent" /> Churn Reasons (Predicted)
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {churnReasons.map((item, i) => (
                  <div key={i}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.3rem', color: 'var(--text-secondary)' }}>
                      <span>{item.reason}</span>
                      <span style={{ fontWeight: 600 }}>{item.pct}%</span>
                    </div>
                    <div style={{ height: '6px', background: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{ width: `${item.pct}%`, height: '100%', background: item.color, borderRadius: '3px' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Action */}
            <div style={{ background: 'linear-gradient(135deg, var(--accent-primary) 0%, #312e81 100%)', padding: '1.5rem', borderRadius: '16px', color: 'white', boxShadow: '0 8px 24px rgba(79, 70, 229, 0.3)' }}>
               <h3 style={{ margin: '0 0 0.75rem 0', fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Mail size={18} /> Automated Retention
              </h3>
              <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.9rem', opacity: 0.9, lineHeight: 1.5 }}>
                Enable AI-driven automated WhatsApp messages with personalized discount offers to customers at high risk of churning.
              </p>
              <div style={{ display: 'flex', gap: '1rem', flexDirection: 'column' }}>
                <button 
                  onClick={() => setShowConfigModal(true)}
                  style={{ 
                  width: '100%', padding: '0.75rem', borderRadius: '8px', background: 'white', color: '#4f46e5',
                  border: 'none', fontWeight: '700', cursor: 'pointer', transition: 'transform 0.2s',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                }}>
                  Configure Automation Rules
                </button>
                <button 
                  onClick={async () => {
                    setIsProcessing(true);
                    try {
                      const res = await fetch('/api/retention/run-cron', { method: 'POST' });
                      const data = await res.json();
                      if (data.success) {
                         toast.error(data.message);
                      } else {
                         toast.error("Error: " + data.error);
                      }
                    } catch  {
                      toast.error("Error manually running cron");
                    }
                    setIsProcessing(false);
                  }}
                  disabled={isProcessing}
                  style={{ 
                  width: '100%', padding: '0.75rem', borderRadius: '8px', background: 'rgba(255,255,255,0.2)', color: 'white',
                  border: '1px solid rgba(255,255,255,0.4)', fontWeight: '600', cursor: 'pointer', transition: 'background 0.2s'
                }}>
                  {isProcessing ? 'Triggering...' : 'Trigger Auto-Messages Now'}
                </button>
              </div>
            </div>

          </div>
        </div>

        {/* Recent WhatsApp Logs */}
        <div style={{ marginTop: '2rem', background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '16px', border: '1px solid var(--border-subtle)', boxShadow: '0 8px 24px rgba(0,0,0,0.03)' }}>
          <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
            <Activity size={18} className="text-accent" /> Recent WhatsApp Dispatches & Conversions
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead style={{ background: 'var(--bg-primary)' }}>
                <tr>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Sent Date</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Customer</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Message Snippet</th>
                  <th style={{ padding: '0.75rem 1rem', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {analyticsData.recentLogs?.length > 0 ? analyticsData.recentLogs.map((log, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{new Date(log.sentAt).toLocaleString()}</td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-primary)', fontSize: '0.85rem', fontWeight: 500 }}>
                      {log.customerName} <br/><span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>{log.mobileNo}</span>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.85rem', maxWidth: '300px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {log.messageContent}
                    </td>
                    <td style={{ padding: '0.75rem 1rem' }}>
                      {log.converted ? (
                        <span style={{ padding: '0.2rem 0.5rem', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>Converted: {fmtCurr(log.recoveredAmount)}</span>
                      ) : (
                        <span style={{ padding: '0.2rem 0.5rem', background: 'rgba(107, 114, 128, 0.1)', color: 'var(--text-secondary)', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>Sent</span>
                      )}
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="4" style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>No recent logs found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>

      {/* Custom Message Send Modal */}
      {showSendModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }}>
          <div style={{ background: 'var(--bg-primary)', width: '90%', maxWidth: '500px', borderRadius: '16px', boxShadow: '0 24px 48px rgba(0,0,0,0.2)', overflow: 'hidden' }}>
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)', fontSize: '1.25rem' }}>
                <Send className="text-accent" size={20} /> Share Custom Message
              </h3>
              <button onClick={() => setShowSendModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={24} /></button>
            </div>
            
            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                Sending to <strong>{selectedCustomers.length}</strong> selected customer(s). You can customize the message below before sending.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <textarea 
                  value={customMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  rows={5}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontFamily: 'inherit', resize: 'vertical' }}
                />
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                  Placeholders <code style={{ background: 'var(--bg-tertiary)', padding: '2px 4px', borderRadius: '4px' }}>{`{{customerName}}`}</code>, <code style={{ background: 'var(--bg-tertiary)', padding: '2px 4px', borderRadius: '4px' }}>{`{{lastPurchase}}`}</code> will be automatically replaced per customer.
                </p>
              </div>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', background: 'var(--bg-secondary)', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
              <button 
                onClick={() => setShowSendModal(false)}
                style={{ padding: '0.6rem 1.2rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'transparent', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600 }}>
                Cancel
              </button>
              <button 
                onClick={handleBulkReEngage}
                disabled={isProcessing}
                style={{ padding: '0.6rem 1.2rem', borderRadius: '8px', background: 'var(--accent-primary)', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Send size={16} /> {isProcessing ? 'Sending...' : 'Confirm Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Configuration Modal */}
      {showConfigModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }}>
          <div style={{ background: 'var(--bg-primary)', width: '90%', maxWidth: '500px', borderRadius: '16px', boxShadow: '0 24px 48px rgba(0,0,0,0.2)', overflow: 'hidden' }}>
            <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)', fontSize: '1.25rem' }}>
                <Settings className="text-accent" size={24} /> Automation Rules
              </h3>
              <button onClick={() => setShowConfigModal(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><X size={24} /></button>
            </div>
            
            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              
              {/* Enable Toggle */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h4 style={{ margin: '0 0 0.25rem 0', color: 'var(--text-primary)' }}>Enable Auto-Retention</h4>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Automatically message high-risk customers.</p>
                </div>
                <div 
                  onClick={() => setAutoConfig({...autoConfig, enabled: !autoConfig.enabled})}
                  style={{ width: '48px', height: '24px', background: autoConfig.enabled ? 'var(--accent-primary)' : 'var(--border-subtle)', borderRadius: '12px', position: 'relative', cursor: 'pointer', transition: 'background 0.3s' }}>
                  <div style={{ width: '20px', height: '20px', background: 'white', borderRadius: '50%', position: 'absolute', top: '2px', left: autoConfig.enabled ? '26px' : '2px', transition: 'left 0.3s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                </div>
              </div>

              {/* Risk Threshold Slider */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <h4 style={{ margin: 0, color: 'var(--text-primary)' }}>Trigger Risk Threshold</h4>
                  <span style={{ fontWeight: 'bold', color: 'var(--accent-primary)' }}>{autoConfig.riskThreshold}%+</span>
                </div>
                <input 
                  type="range" min="50" max="100" value={autoConfig.riskThreshold}
                  onChange={(e) => setAutoConfig({...autoConfig, riskThreshold: parseInt(e.target.value)})}
                  style={{ width: '100%', accentColor: 'var(--accent-primary)' }}
                />
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Customers with a churn risk score above this value will receive the automated message.</p>
              </div>

              {/* Message Template */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ margin: 0, color: 'var(--text-primary)' }}>Drip Campaign Templates</h4>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    {[1, 2, 3].map(tab => (
                      <button 
                        key={tab}
                        onClick={() => setActiveDripTab(tab)}
                        style={{
                          padding: '0.25rem 0.75rem', fontSize: '0.8rem', fontWeight: 600,
                          borderRadius: '12px', border: 'none', cursor: 'pointer',
                          background: activeDripTab === tab ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                          color: activeDripTab === tab ? 'white' : 'var(--text-secondary)'
                        }}>
                        Stage {tab}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea 
                  value={activeDripTab === 1 ? autoConfig.dripTemplate1 : activeDripTab === 2 ? autoConfig.dripTemplate2 : autoConfig.dripTemplate3}
                  onChange={(e) => {
                     if (activeDripTab === 1) setAutoConfig({...autoConfig, dripTemplate1: e.target.value});
                     if (activeDripTab === 2) setAutoConfig({...autoConfig, dripTemplate2: e.target.value});
                     if (activeDripTab === 3) setAutoConfig({...autoConfig, dripTemplate3: e.target.value});
                  }}
                  rows={4}
                  style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontFamily: 'inherit', resize: 'vertical' }}
                />
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Use placeholders: <code style={{ background: 'var(--bg-tertiary)', padding: '2px 4px', borderRadius: '4px' }}>{`{{customerName}}`}</code>, <code style={{ background: 'var(--bg-tertiary)', padding: '2px 4px', borderRadius: '4px' }}>{`{{nextBestOffer}}`}</code>
                </p>
              </div>

            </div>

            <div style={{ padding: '1.25rem 1.5rem', background: 'var(--bg-secondary)', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
              <button 
                onClick={() => setShowConfigModal(false)}
                style={{ padding: '0.6rem 1.2rem', borderRadius: '8px', border: '1px solid var(--border-subtle)', background: 'transparent', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600 }}>
                Cancel
              </button>
              <button 
                onClick={async () => {
                  try {
                    await fetch('/api/retention/settings', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(autoConfig)
                    });
                    setShowConfigModal(false);
                    toast.success('Retention automation rules saved successfully!');
                  } catch  {
                    toast.error('Error saving configuration');
                  }
                }}
                style={{ padding: '0.6rem 1.2rem', borderRadius: '8px', background: 'var(--accent-primary)', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <CheckCircle2 size={18} /> Save Configuration
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default CustomerRetentionDashboard;

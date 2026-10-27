import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Award, Gift, Star, Users, Settings as SettingsIcon, Plus, Trash2, 
  Search, RefreshCw, Send, CheckCircle2, AlertTriangle, TrendingUp, X, Phone, Coins, Sparkles, Download, MessageSquare, 
  CheckCheck, FileText, 
} from 'lucide-react';
import { useLedger } from '../contexts/LedgerContext';

export default function LoyaltyDashboard() {
  const { openPartyLedger, _openVoucher } = useLedger();
  const [activeTab, setActiveTab] = useState('overview'); // overview, customers, rules, tiers, automation
  const [loading, setLoading] = useState(true);
  const [_refreshing, setRefreshing] = useState(false);
  const [notification, setNotification] = useState(null);

  // Core Loyalty Data
  const [analytics, setAnalytics] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [items, setItems] = useState([]);
  const [rules, setRules] = useState([]);
  const [tiers, setTiers] = useState([]);
  const [settings, setSettings] = useState({
    messageTemplate: 'Hello {{name}},\n\n⭐ *SHUBHAM KRUSHI KENDRA LOYALTY REWARDS*\n\nYou have earned *{{points}}* reward points!\n• Current Balance: *{{totalPoints}} Points*\n• VIP Tier: *{{tier}}*\n• Benefits: {{benefits}}\n\nThank you for choosing us! 🌾',
    startDate: '',
    globalPointsPerAmount: 0.01,
    enabled: true,
    autoCalculateOnSync: true
  });

  // Filters & Search
  const [customerSearch, setCustomerSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [customerSort, setCustomerSort] = useState('points_desc'); // points_desc, points_asc, name_asc
  const [rulesSearch, setRulesSearch] = useState('');

  // Modals State
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerProfile, setCustomerProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({ accountCode: '', points: '', reason: 'BONUS', notes: '' });
  const [adjusting, setAdjusting] = useState(false);

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({ itemCode: '', pointsPerUnit: 1, pointsPerAmount: 0, isActive: true });
  const [savingRule, setSavingRule] = useState(false);

  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [tierForm, setTierForm] = useState({ id: null, name: '', minPoints: 500, benefits: '' });
  const [savingTier, setSavingTier] = useState(false);

  // Recalculation & WhatsApp State
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [testMobileNo, setTestMobileNo] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Universal Safe API caller
  const callLoyaltyApi = async (endpoint, options = {}) => {
    const urls = [
      `/api/loyalty/${endpoint}`,
      `/api/loyalty/${endpoint}`,
      `http://localhost:3001/api/loyalty/${endpoint}`,
      `http://127.0.0.1:3001/api/loyalty/${endpoint}`
    ];
    let lastError = null;
    for (const u of urls) {
      try {
        const res = await fetch(u, options);
        if (res.ok || res.status === 400 || res.status === 404 || res.status === 500) {
          const data = await res.json().catch(() => ({}));
          return { ok: res.ok, status: res.status, data };
        }
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error('Backend server connection failed.');
  };

  const showNotification = (type, message) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 5000);
  };

  // ─── Data Loaders ──────────────────────────────────────────────────────────
  async function fetchAllData(showSpinner = true) {
    if (showSpinner) setLoading(true);
    try {
      const [analyticsRes, customersRes, itemsRes, rulesRes, tiersRes, settingsRes] = await Promise.all([
        callLoyaltyApi('analytics'),
        callLoyaltyApi('customers'),
        callLoyaltyApi('items'),
        callLoyaltyApi('rules'),
        callLoyaltyApi('tiers'),
        callLoyaltyApi('settings')
      ]);

      if (analyticsRes.ok && analyticsRes.data) setAnalytics(analyticsRes.data);
      if (customersRes.ok && Array.isArray(customersRes.data)) setCustomers(customersRes.data);
      if (itemsRes.ok && Array.isArray(itemsRes.data)) setItems(itemsRes.data);
      if (rulesRes.ok && Array.isArray(rulesRes.data)) setRules(rulesRes.data);
      if (tiersRes.ok && Array.isArray(tiersRes.data)) setTiers(tiersRes.data);
      if (settingsRes.ok && settingsRes.data && Object.keys(settingsRes.data).length > 0) {
        setSettings(prev => ({ ...prev, ...settingsRes.data }));
      }
    } catch (err) {
      console.error('Error fetching loyalty data:', err);
      showNotification('error', 'Failed to load loyalty data: ' + err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAllData(true);
  }, []);

  // Open Customer Statement Profile
  const openCustomerProfile = async (accountCode) => {
    setSelectedCustomer(accountCode);
    setLoadingProfile(true);
    try {
      const res = await callLoyaltyApi(`customer/${encodeURIComponent(accountCode)}`);
      if (res.ok && res.data) {
        setCustomerProfile(res.data);
      } else {
        showNotification('error', 'Could not load customer rewards profile.');
      }
    } catch (err) {
      showNotification('error', 'Error loading profile: ' + err.message);
    } finally {
      setLoadingProfile(false);
    }
  };

  // Send WhatsApp Statement to customer
  const sendWhatsAppStatement = async (accountCode) => {
    try {
      showNotification('info', 'Dispatching WhatsApp statement…');
      const res = await callLoyaltyApi('whatsapp/statement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountCode })
      });
      if (res.ok) {
        showNotification('success', res.data.message || 'WhatsApp statement sent successfully!');
      } else {
        showNotification('error', res.data.error || 'Failed to send WhatsApp message.');
      }
    } catch (err) {
      showNotification('error', 'WhatsApp dispatch error: ' + err.message);
    }
  };

  // Adjust Points Submit
  const handleAdjustPointsSubmit = async (e) => {
    e.preventDefault();
    if (!adjustForm.accountCode || !adjustForm.points) {
      toast.error('Please select a customer and specify points.');
      return;
    }
    setAdjusting(true);
    try {
      const res = await callLoyaltyApi('adjust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountCode: adjustForm.accountCode,
          points: parseFloat(adjustForm.points),
          reason: adjustForm.reason || 'MANUAL_ADJUST',
          notes: adjustForm.notes || ''
        })
      });
      if (res.ok) {
        showNotification('success', 'Successfully adjusted loyalty points!');
        setAdjustModalOpen(false);
        setAdjustForm({ accountCode: '', points: '', reason: 'BONUS', notes: '' });
        fetchAllData(false);
        if (selectedCustomer === adjustForm.accountCode) {
          openCustomerProfile(adjustForm.accountCode);
        }
      } else {
        showNotification('error', res.data.error || 'Failed to adjust points.');
      }
    } catch (err) {
      showNotification('error', 'Adjustment error: ' + err.message);
    } finally {
      setAdjusting(false);
    }
  };

  // Save Item Rule
  const handleSaveRule = async (e) => {
    e.preventDefault();
    if (!ruleForm.itemCode) {
      toast.error('Please select an item SKU.');
      return;
    }
    setSavingRule(true);
    try {
      const res = await callLoyaltyApi('rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ruleForm)
      });
      if (res.ok) {
        showNotification('success', 'SKU Reward Rule saved successfully!');
        setRuleModalOpen(false);
        fetchAllData(false);
      } else {
        showNotification('error', res.data.error || 'Failed to save rule.');
      }
    } catch (err) {
      showNotification('error', 'Save rule error: ' + err.message);
    } finally {
      setSavingRule(false);
    }
  };

  // Delete Item Rule
  const handleDeleteRule = async (itemCode) => {
    if (!window.confirm('Delete bonus loyalty rule for this item?')) return;
    try {
      const res = await callLoyaltyApi(`rules/${encodeURIComponent(itemCode)}`, { method: 'DELETE' });
      if (res.ok) {
        showNotification('success', 'Rule deleted successfully.');
        fetchAllData(false);
      } else {
        showNotification('error', res.data.error || 'Failed to delete rule.');
      }
    } catch (err) {
      showNotification('error', 'Delete error: ' + err.message);
    }
  };

  // Save Tier
  const handleSaveTier = async (e) => {
    e.preventDefault();
    if (!tierForm.name || tierForm.minPoints === '') {
      toast.error('Please provide a tier name and minimum qualifying points.');
      return;
    }
    setSavingTier(true);
    try {
      const res = await callLoyaltyApi('tiers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tierForm)
      });
      if (res.ok) {
        showNotification('success', 'VIP Tier saved successfully!');
        setTierModalOpen(false);
        fetchAllData(false);
      } else {
        showNotification('error', res.data.error || 'Failed to save tier.');
      }
    } catch (err) {
      showNotification('error', 'Save tier error: ' + err.message);
    } finally {
      setSavingTier(false);
    }
  };

  // Delete Tier
  const handleDeleteTier = async (id) => {
    if (!window.confirm('Delete this VIP tier? Member ranks will be recalculated.')) return;
    try {
      const res = await callLoyaltyApi(`tiers/${id}`, { method: 'DELETE' });
      if (res.ok) {
        showNotification('success', 'Tier deleted successfully.');
        fetchAllData(false);
      } else {
        showNotification('error', res.data.error || 'Failed to delete tier.');
      }
    } catch (err) {
      showNotification('error', 'Delete error: ' + err.message);
    }
  };

  // Save Settings
  const handleSaveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await callLoyaltyApi('settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      if (res.ok) {
        showNotification('success', 'Loyalty settings updated successfully!');
      } else {
        showNotification('error', res.data.error || 'Failed to save settings.');
      }
    } catch (err) {
      showNotification('error', 'Error saving settings: ' + err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleLoyaltyEnabled = async (enabled) => {
    try {
      const updated = { ...settings, enabled };
      setSettings(updated);
      const res = await callLoyaltyApi('settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled })
      });
      if (res.ok) {
        showNotification('success', enabled ? 'Loyalty system is now ACTIVE!' : 'Loyalty system PAUSED.');
      }
    } catch (err) {
      showNotification('error', 'Error toggling loyalty: ' + err.message);
    }
  };

  const handleRecalculate = async () => {
    if (!window.confirm('Recalculate all loyalty points from sales voucher history? This will reprocess customer balances based on active rules.')) return;
    try {
      setIsRecalculating(true);
      const res = await callLoyaltyApi('recalculate', { method: 'POST' });
      if (res.ok) {
        showNotification('success', res.data.message || 'Recalculation complete!');
        fetchAllData(false);
      } else {
        showNotification('error', res.data.message || 'Failed to recalculate loyalty points.');
      }
    } catch (err) {
      showNotification('error', 'Recalculation error: ' + err.message);
    } finally {
      setIsRecalculating(false);
    }
  };

  const handleTestWhatsApp = async () => {
    if (!testMobileNo.trim()) {
      toast.error('Please enter a valid mobile number (e.g., 9876543210).');
      return;
    }
    try {
      setSendingTest(true);
      const res = await callLoyaltyApi('settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobileNo: testMobileNo, messageTemplate: settings.messageTemplate })
      });
      if (res.ok) {
        showNotification('success', 'Test WhatsApp message sent to ' + testMobileNo + '!');
      } else {
        showNotification('error', res.data.error || 'Failed to send test message.');
      }
    } catch (err) {
      showNotification('error', 'Error sending test WhatsApp: ' + err.message);
    } finally {
      setSendingTest(false);
    }
  };

  // Filtered Customers List
  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      const matchesSearch = !customerSearch || 
        c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
        (c.mobileNo && c.mobileNo.includes(customerSearch)) ||
        (c.accountCode && c.accountCode.toLowerCase().includes(customerSearch.toLowerCase()));
      
      const matchesTier = tierFilter === 'all' || 
        (tierFilter === 'unranked' ? !c.tierId : String(c.tierId) === String(tierFilter));

      return matchesSearch && matchesTier;
    }).sort((a, b) => {
      if (customerSort === 'points_desc') return b.totalPoints - a.totalPoints;
      if (customerSort === 'points_asc') return a.totalPoints - b.totalPoints;
      if (customerSort === 'name_asc') return a.name.localeCompare(b.name);
      return 0;
    });
  }, [customers, customerSearch, tierFilter, customerSort]);

  // Filtered Rules List
  const filteredRules = useMemo(() => {
    return rules.filter(r => {
      if (!rulesSearch) return true;
      const q = rulesSearch.toLowerCase();
      return (r.item?.name || '').toLowerCase().includes(q) ||
             (r.itemCode || '').toLowerCase().includes(q) ||
             (r.item?.parentGrp || '').toLowerCase().includes(q);
    });
  }, [rules, rulesSearch]);

  // Export CSV
  const exportCustomersCSV = () => {
    const headers = ['Account Code', 'Customer Name', 'Mobile', 'Tier', 'Total Points', 'Next Tier', 'Points Needed'];
    const rows = filteredCustomers.map(c => [
      `"${c.accountCode}"`,
      `"${(c.name || '').replace(/"/g, '""')}"`,
      `"${c.mobileNo || ''}"`,
      `"${c.tier || 'Standard'}"`,
      c.totalPoints || 0,
      `"${c.nextTier || 'Max'}"`,
      c.pointsToNext || 0
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `BusySync_Loyalty_Members_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Tier Badge Style Helper
  const getTierBadgeStyle = (tierName) => {
    const t = (tierName || '').toLowerCase();
    if (t.includes('diamond') || t.includes('platinum')) {
      return { background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.3)' };
    }
    if (t.includes('gold')) {
      return { background: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.3)' };
    }
    if (t.includes('silver')) {
      return { background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.3)' };
    }
    return { background: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8', border: '1px solid rgba(148, 163, 184, 0.3)' };
  };

  const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);

  if (loading && !analytics && customers.length === 0) {
    return (
      <div className="page-wrapper animate-fade-in">
        <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
          <div className="loader" style={{ width: 34, height: 34 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="page-wrapper animate-fade-in">
      
      {/* ─── 1. PAGE HEADER ─── */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Award size={26} color="var(--accent-primary)" />
              Loyalty &amp; Rewards Intelligence
            </h1>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.25rem 0.65rem',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '0.04em',
              background: settings.enabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
              color: settings.enabled ? '#34d399' : '#f87171',
              border: `1px solid ${settings.enabled ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
            }}>
              {settings.enabled ? '● ACTIVE' : '○ PAUSED'}
            </span>
          </div>
          <p className="page-subtitle">
            Customer reward points, VIP tier progression, automated point allocation &amp; WhatsApp rewards statements.
          </p>
        </div>

        {/* Global Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {/* Quick Adjust Button */}
          <button
            onClick={() => {
              setAdjustForm({ accountCode: customers[0]?.accountCode || '', points: '', reason: 'BONUS', notes: '' });
              setAdjustModalOpen(true);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.45rem 0.9rem',
              borderRadius: '0.45rem',
              fontSize: '0.8rem',
              fontWeight: 600,
              color: 'var(--text-primary)',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
            title="Manually credit or debit reward points for any customer"
          >
            <Coins size={15} color="var(--accent-warning)" />
            <span>Adjust Points</span>
          </button>

          {/* Recalculate Button */}
          <button
            onClick={handleRecalculate}
            disabled={isRecalculating}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.45rem 0.95rem',
              borderRadius: '0.45rem',
              fontSize: '0.8rem',
              fontWeight: 600,
              color: '#fff',
              background: 'var(--accent-primary)',
              border: 'none',
              cursor: isRecalculating ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 8px rgba(59, 130, 246, 0.35)',
              transition: 'all 0.2s ease'
            }}
            title="Recalculate all customer points from sales voucher history"
          >
            <RefreshCw size={14} className={isRecalculating ? 'spinning' : ''} />
            <span>{isRecalculating ? 'Recalculating…' : 'Recalculate Points'}</span>
          </button>

          {/* Master Enable/Disable Toggle */}
          <label style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.4rem 0.75rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '0.45rem',
            cursor: 'pointer',
            fontSize: '0.78rem',
            fontWeight: 500,
            color: 'var(--text-secondary)'
          }}>
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) => toggleLoyaltyEnabled(e.target.checked)}
              style={{ cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
            />
            <span>{settings.enabled ? 'System Active' : 'Paused'}</span>
          </label>
        </div>
      </div>

      {/* ─── NOTIFICATION BANNER ─── */}
      {notification && (
        <div style={{
          padding: '0.75rem 1.1rem',
          borderRadius: '0.5rem',
          marginBottom: '1.25rem',
          fontSize: '0.85rem',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          background: notification.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : notification.type === 'info' ? 'rgba(59, 130, 246, 0.12)' : 'rgba(239, 68, 68, 0.12)',
          border: `1px solid ${notification.type === 'success' ? 'rgba(16, 185, 129, 0.3)' : notification.type === 'info' ? 'rgba(59, 130, 246, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
          color: notification.type === 'success' ? 'var(--accent-success)' : notification.type === 'info' ? 'var(--accent-primary)' : 'var(--accent-danger)'
        }}>
          {notification.type === 'success' ? <CheckCircle2 size={18} /> : notification.type === 'info' ? <Sparkles size={18} /> : <AlertTriangle size={18} />}
          <span style={{ flex: 1 }}>{notification.message}</span>
          <button onClick={() => setNotification(null)} style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* ─── 2. 4-CARD EXECUTIVE OVERVIEW KPI GRID ─── */}
      <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
        
        {/* Card 1: Total Enrolled Members */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-info)' }}>
            <div className="stat-icon sky"><Users size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Enrolled Members</span>
              <span className="stat-value" style={{ color: 'var(--accent-info)' }}>
                {(analytics?.kpis?.totalMembers || customers.length || 0).toLocaleString('en-IN')}
              </span>
              <span className="stat-meta positive">Active loyalty accounts</span>
            </div>
          </div>
        </div>

        {/* Card 2: Active Points Balance */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-warning)' }}>
            <div className="stat-icon amber"><Coins size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Active Points Balance</span>
              <span className="stat-value" style={{ color: 'var(--accent-warning)' }}>
                {(analytics?.kpis?.totalActivePoints || 0).toLocaleString('en-IN')}
              </span>
              <span className="stat-meta warning">Available for redemption</span>
            </div>
          </div>
        </div>

        {/* Card 3: Monetary Valuation */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
            <div className="stat-icon green"><Gift size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Estimated Valuation</span>
              <span className="stat-value" style={{ color: 'var(--accent-success)' }}>
                {fmt(analytics?.kpis?.monetaryValue || (analytics?.kpis?.totalActivePoints || 0))}
              </span>
              <span className="stat-meta positive">At ₹1.00 / point baseline</span>
            </div>
          </div>
        </div>

        {/* Card 4: Lifetime Points Issued */}
        <div className="pg-3">
          <div className="stat-card" style={{ borderLeft: '4px solid #8b5cf6' }}>
            <div className="stat-icon purple"><Star size={22} /></div>
            <div className="stat-body">
              <span className="stat-label">Total Points Issued</span>
              <span className="stat-value" style={{ color: '#8b5cf6' }}>
                {(analytics?.kpis?.totalPointsIssued || 0).toLocaleString('en-IN')}
              </span>
              <span className="stat-meta">Lifetime rewards allocated</span>
            </div>
          </div>
        </div>

      </div>

      {/* ─── 3. SEGMENTED TAB NAVIGATION ─── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        marginBottom: '1.5rem',
        overflowX: 'auto',
        paddingBottom: '0.25rem'
      }}>
        {[
          { id: 'overview', label: 'Overview & VIP Analytics', icon: <TrendingUp size={15} /> },
          { id: 'customers', label: `Members Directory (${customers.length})`, icon: <Users size={15} /> },
          { id: 'rules', label: `SKU Earning Rules (${rules.length})`, icon: <Coins size={15} /> },
          { id: 'tiers', label: `VIP Membership Tiers (${tiers.length})`, icon: <Award size={15} /> },
          { id: 'automation', label: 'WhatsApp & Automation', icon: <MessageSquare size={15} /> }
        ].map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.5rem 1rem',
                borderRadius: '0.5rem',
                fontSize: '0.82rem',
                fontWeight: isActive ? 600 : 500,
                color: isActive ? '#fff' : 'var(--text-secondary)',
                background: isActive ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                boxShadow: isActive ? '0 2px 8px rgba(59, 130, 246, 0.35)' : 'none',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                whiteSpace: 'nowrap'
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ─── 4. TAB CONTENT ─── */}

      {/* ── TAB 1: OVERVIEW & VIP ANALYTICS ── */}
      {activeTab === 'overview' && (
        <div className="page-grid">
          
          {/* VIP Tier Breakdown */}
          <div className="pg-6">
            <div className="content-card">
              <div className="content-card-header">
                <div className="content-card-title">
                  <Award size={18} style={{ color: 'var(--accent-warning)' }} />
                  <span>VIP Tier Distribution</span>
                </div>
                <button
                  onClick={() => setActiveTab('tiers')}
                  style={{ background: 'transparent', border: 'none', color: 'var(--accent-primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Configure Tiers →
                </button>
              </div>

              <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {tiers.map(t => {
                  const badgeStyle = getTierBadgeStyle(t.name);
                  const count = analytics?.kpis?.tierCounts?.[t.name] || 0;
                  const total = customers.length || 1;
                  const pct = Math.round((count / total) * 100);

                  return (
                    <div key={t.id} style={{
                      padding: '0.85rem 1rem',
                      borderRadius: '0.5rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{
                            padding: '0.2rem 0.55rem',
                            borderRadius: '0.35rem',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            ...badgeStyle
                          }}>
                            {t.name}
                          </span>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                            ({t.minPoints.toLocaleString('en-IN')} pts min)
                          </span>
                        </div>
                        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {count} members ({pct}%)
                        </span>
                      </div>

                      {/* Progress Bar */}
                      <div style={{ width: '100%', height: '6px', background: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.max(pct, 4)}%`, height: '100%', background: 'var(--accent-primary)', borderRadius: '3px' }} />
                      </div>
                      
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.45rem' }}>
                        🎁 Perks: {t.benefits || 'Standard benefits'}
                      </div>
                    </div>
                  );
                })}

                {tiers.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                    No VIP tiers configured yet.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Top VIP Super-Earners Leaderboard */}
          <div className="pg-6">
            <div className="content-card">
              <div className="content-card-header">
                <div className="content-card-title">
                  <Star size={18} style={{ color: 'var(--accent-warning)' }} />
                  <span>Top VIP Super-Earners</span>
                </div>
                <button
                  onClick={() => setActiveTab('customers')}
                  style={{ background: 'transparent', border: 'none', color: 'var(--accent-primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  View All {customers.length} Members →
                </button>
              </div>

              <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {customers.slice(0, 5).map((c, idx) => {
                  const badgeStyle = getTierBadgeStyle(c.tier);
                  return (
                    <div
                      key={c.id}
                      onClick={() => openCustomerProfile(c.accountCode)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.75rem 0.95rem',
                        borderRadius: '0.5rem',
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--glass-border)',
                        cursor: 'pointer',
                        transition: 'transform 0.15s ease, border-color 0.15s ease'
                      }}
                      title="Click to view Customer Rewards Statement"
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '50%',
                          background: idx === 0 ? 'rgba(245,158,11,0.2)' : idx === 1 ? 'rgba(148,163,184,0.2)' : idx === 2 ? 'rgba(217,119,6,0.2)' : 'var(--bg-tertiary)',
                          color: idx === 0 ? '#fbbf24' : idx === 1 ? '#cbd5e1' : idx === 2 ? '#f59e0b' : 'var(--text-secondary)',
                          fontWeight: 700,
                          fontSize: '0.78rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: idx === 0 ? '1px solid rgba(245,158,11,0.4)' : 'none'
                        }}>
                          #{idx + 1}
                        </div>
                        <div>
                          <div style={{ fontSize: '0.855rem', fontWeight: 600, color: 'var(--text-primary)' }}>{c.name}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{c.mobileNo || 'Customer'}</div>
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--accent-warning)' }}>
                          {(c.totalPoints || 0).toLocaleString('en-IN')} <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>pts</span>
                        </div>
                        <span style={{
                          display: 'inline-block',
                          marginTop: '0.2rem',
                          padding: '0.15rem 0.45rem',
                          borderRadius: '0.3rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          ...badgeStyle
                        }}>
                          {c.tier}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {customers.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                    No loyalty members recorded yet. Click "Recalculate Points" above to process points from sales vouchers!
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Live Recent Activity Feed */}
          <div className="pg-12">
            <div className="content-card">
              <div className="content-card-header">
                <div className="content-card-title">
                  <Coins size={18} style={{ color: 'var(--accent-primary)' }} />
                  <span>Recent Loyalty Transactions Feed</span>
                </div>
              </div>

              <div className="content-card-body no-pad">
                <div style={{ overflowX: 'auto' }}>
                  <table className="page-table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Customer Name</th>
                        <th>Voucher Ref / Note</th>
                        <th>Points Movement</th>
                        <th>Timestamp</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(analytics?.recentActivity || []).map((tx, i) => (
                        <tr key={i}>
                          <td>
                            <span style={{
                              display: 'inline-block',
                              padding: '0.2rem 0.5rem',
                              borderRadius: '0.3rem',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              background: tx.points >= 0 ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                              color: tx.points >= 0 ? '#34d399' : '#f87171',
                              border: `1px solid ${tx.points >= 0 ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                            }}>
                              {tx.points >= 0 ? '+ EARNED' : '- REDEEMED'}
                            </span>
                          </td>
                          <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                            <span
                              onClick={() => openCustomerProfile(tx.accountCode)}
                              style={{ cursor: 'pointer', color: 'var(--accent-primary)' }}
                              title="Click to view Statement"
                            >
                              {tx.accountName}
                            </span>
                          </td>
                          <td className="muted" style={{ fontSize: '0.8rem' }}>
                            {tx.voucherId || '—'}
                          </td>
                          <td style={{ fontWeight: 700, color: tx.points >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                            {tx.points >= 0 ? `+${tx.points}` : `${tx.points}`} pts
                          </td>
                          <td className="muted" style={{ fontSize: '0.78rem' }}>
                            {new Date(tx.date).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="text-right">
                            <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => openCustomerProfile(tx.accountCode)}
                              >
                                Statement
                              </button>
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => openPartyLedger(tx.accountCode, tx.accountName)}
                                title="Open Full Account Party Ledger"
                              >
                                Ledger
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {(!analytics?.recentActivity || analytics.recentActivity.length === 0) && (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-tertiary)' }}>
                            No loyalty transactions recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* ── TAB 2: MEMBERS DIRECTORY & CRM ── */}
      {activeTab === 'customers' && (
        <div>
          {/* Search, Filter & Export Bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            marginBottom: '1.25rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1, minWidth: '280px' }}>
              {/* Search input */}
              <div style={{ position: 'relative', flex: 1, maxWidth: '380px' }}>
                <Search size={15} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search customer name, mobile, code…"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  style={{
                    width: '100%',
                    paddingLeft: '2.2rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.45rem',
                    color: 'var(--text-primary)'
                  }}
                />
              </div>

              {/* Tier Filter */}
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)',
                  borderRadius: '0.45rem',
                  padding: '0.45rem 0.75rem',
                  fontSize: '0.82rem'
                }}
              >
                <option value="all">All VIP Tiers</option>
                {tiers.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
                <option value="unranked">Unranked</option>
              </select>

              {/* Sort selector */}
              <select
                value={customerSort}
                onChange={(e) => setCustomerSort(e.target.value)}
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)',
                  borderRadius: '0.45rem',
                  padding: '0.45rem 0.75rem',
                  fontSize: '0.82rem'
                }}
              >
                <option value="points_desc">Points: Highest First</option>
                <option value="points_asc">Points: Lowest First</option>
                <option value="name_asc">Name: A to Z</option>
              </select>
            </div>

            {/* Export CSV button */}
            <button
              onClick={exportCustomersCSV}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '0.45rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: 'var(--text-primary)',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                cursor: 'pointer'
              }}
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
          </div>

          {/* Members Table */}
          <div className="content-card">
            <div className="content-card-body no-pad">
              <div style={{ overflowX: 'auto' }}>
                <table className="page-table">
                  <thead>
                    <tr>
                      <th>Rank &amp; Customer</th>
                      <th>Contact Mobile</th>
                      <th>VIP Tier</th>
                      <th>Active Points</th>
                      <th>Tier Progression</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCustomers.map((c, idx) => {
                      const badgeStyle = getTierBadgeStyle(c.tier);

                      return (
                        <tr key={c.id}>
                          {/* Rank & Customer Name */}
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                              <span style={{
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                color: idx === 0 ? 'var(--accent-warning)' : 'var(--text-tertiary)'
                              }}>
                                #{idx + 1}
                              </span>
                              <div>
                                <div
                                  onClick={() => openCustomerProfile(c.accountCode)}
                                  style={{ fontWeight: 600, color: 'var(--accent-primary)', cursor: 'pointer' }}
                                  title="Click to view Statement"
                                >
                                  {c.name}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Contact */}
                          <td>
                            {c.mobileNo ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)' }}>
                                <Phone size={13} style={{ color: 'var(--accent-info)' }} />
                                <span>{c.mobileNo}</span>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>—</span>
                            )}
                          </td>

                          {/* Current VIP Tier */}
                          <td>
                            <span style={{
                              display: 'inline-block',
                              padding: '0.2rem 0.55rem',
                              borderRadius: '0.35rem',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              ...badgeStyle
                            }}>
                              {c.tier}
                            </span>
                          </td>

                          {/* Active Points */}
                          <td>
                            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--accent-warning)' }}>
                              {(c.totalPoints || 0).toLocaleString('en-IN')} <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>pts</span>
                            </div>
                          </td>

                          {/* Next Tier Progression */}
                          <td style={{ minWidth: '160px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: '0.25rem' }}>
                              <span style={{ color: 'var(--text-secondary)' }}>{c.nextTier}</span>
                              <span style={{ color: 'var(--text-tertiary)' }}>{c.pointsToNext > 0 ? `${c.pointsToNext} pts to go` : 'Max Tier'}</span>
                            </div>
                            <div style={{ width: '100%', height: '5px', background: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                              <div style={{ width: `${Math.max(c.progressPercent || 0, 4)}%`, height: '100%', background: 'var(--accent-primary)', borderRadius: '3px' }} />
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="text-right">
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                              {/* View Statement */}
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => openCustomerProfile(c.accountCode)}
                                title="View rewards ledger & statement"
                              >
                                Statement
                              </button>

                              {/* Party Ledger */}
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => openPartyLedger(c.accountCode, c.name)}
                                title="Open full financial ledger"
                              >
                                Ledger
                              </button>

                              {/* Quick Adjust */}
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => {
                                  setAdjustForm({ accountCode: c.accountCode, points: '', reason: 'BONUS', notes: '' });
                                  setAdjustModalOpen(true);
                                }}
                                title="Add or deduct points manually"
                              >
                                Adjust
                              </button>

                              {/* WhatsApp notify */}
                              {c.mobileNo && (
                                <button
                                  className="btn btn-success btn-sm"
                                  onClick={() => sendWhatsAppStatement(c.accountCode)}
                                  title="Send live WhatsApp Rewards Statement"
                                >
                                  <Send size={12} />
                                  <span>WhatsApp</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredCustomers.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                          No members match your search filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: EARNING RULES ENGINE ── */}
      {activeTab === 'rules' && (
        <div>
          {/* Top Section: Global Rule Card & Add Rule Button */}
          <div className="page-grid" style={{ marginBottom: '1.5rem' }}>
            
            {/* Global Spend Rule Card */}
            <div className="pg-6">
              <div className="content-card">
                <div className="content-card-header">
                  <div className="content-card-title">
                    <Coins size={18} style={{ color: 'var(--accent-warning)' }} />
                    <span>Global Invoice Spend Rule</span>
                  </div>
                </div>
                <div className="content-card-body">
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 0.85rem 0' }}>
                    Base point accumulation rate across all sales invoices regardless of individual product SKUs.
                  </p>
                  
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '180px' }}>
                      <label style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                        Points earned per ₹1.00 spent:
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        value={settings.globalPointsPerAmount ?? 0.01}
                        onChange={(e) => setSettings({ ...settings, globalPointsPerAmount: parseFloat(e.target.value) || 0 })}
                        style={{
                          width: '100%',
                          fontWeight: 700,
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--glass-border)'
                        }}
                      />
                    </div>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={handleSaveSettings}
                      disabled={savingSettings}
                      style={{ alignSelf: 'flex-end' }}
                    >
                      {savingSettings ? 'Saving…' : 'Update Rate'}
                    </button>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.5rem' }}>
                    💡 Example: <code>0.01</code> = 1 reward point earned per ₹100 spent on any sales bill.
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Add Custom Item Rule */}
            <div className="pg-6">
              <div className="content-card" style={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div className="content-card-header">
                    <div className="content-card-title">
                      <Plus size={18} style={{ color: 'var(--accent-success)' }} />
                      <span>Item-Specific Bonus Rules</span>
                    </div>
                  </div>
                  <div className="content-card-body">
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
                      Assign bonus loyalty points to specific high-margin products, featured seed bags, or promotional SKUs.
                    </p>
                  </div>
                </div>

                <div style={{ padding: '1.25rem', paddingTop: 0 }}>
                  <button
                    className="btn btn-success btn-sm"
                    onClick={() => {
                      setRuleForm({ itemCode: items[0]?.itemCode || '', pointsPerUnit: 1, pointsPerAmount: 0, isActive: true });
                      setRuleModalOpen(true);
                    }}
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <Plus size={15} />
                    <span>Add Item Bonus Rule</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Item Rules Table */}
          <div className="content-card">
            <div className="content-card-header">
              <div className="content-card-title">
                <span>Active SKU Reward Matrix ({filteredRules.length} items configured)</span>
              </div>
              <input
                type="text"
                placeholder="Search rule by item name / code…"
                value={rulesSearch}
                onChange={(e) => setRulesSearch(e.target.value)}
                style={{
                  maxWidth: '260px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  fontSize: '0.82rem'
                }}
              />
            </div>

            <div className="content-card-body no-pad">
              <div style={{ overflowX: 'auto' }}>
                <table className="page-table">
                  <thead>
                    <tr>
                      <th>Item Name</th>
                      <th>Points per Qty Unit</th>
                      <th>Points per ₹ Amount</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRules.map((r) => (
                      <tr key={r.id}>
                        <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {r.item?.name || 'Item'}
                        </td>
                        <td style={{ fontWeight: 700, color: 'var(--accent-warning)' }}>
                          {r.pointsPerUnit > 0 ? `+${r.pointsPerUnit} pts / unit` : '—'}
                        </td>
                        <td style={{ fontWeight: 700, color: 'var(--accent-success)' }}>
                          {r.pointsPerAmount > 0 ? `+${r.pointsPerAmount} pts / ₹` : '—'}
                        </td>
                        <td>
                          <span style={{
                            display: 'inline-block',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '0.3rem',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            background: r.isActive ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                            color: r.isActive ? '#34d399' : '#f87171',
                            border: `1px solid ${r.isActive ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                          }}>
                            {r.isActive ? 'ACTIVE' : 'INACTIVE'}
                          </span>
                        </td>
                        <td className="text-right">
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setRuleForm({
                                  itemCode: r.itemCode,
                                  pointsPerUnit: r.pointsPerUnit,
                                  pointsPerAmount: r.pointsPerAmount,
                                  isActive: r.isActive
                                });
                                setRuleModalOpen(true);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDeleteRule(r.itemCode)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {filteredRules.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                          No specific item bonus rules configured yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 4: VIP TIER CONFIGURATION ── */}
      {activeTab === 'tiers' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                VIP Club Membership Tiers
              </h2>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                Customers automatically upgrade to higher tiers as their lifetime earned points increase.
              </p>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                setTierForm({ id: null, name: '', minPoints: 500, benefits: '' });
                setTierModalOpen(true);
              }}
            >
              <Plus size={15} />
              <span>Create New VIP Tier</span>
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
            {tiers.map(t => {
              const badgeStyle = getTierBadgeStyle(t.name);
              const count = analytics?.kpis?.tierCounts?.[t.name] || 0;

              return (
                <div key={t.id} className="content-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.85rem' }}>
                      <div>
                        <span style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.35rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          ...badgeStyle
                        }}>
                          {t.name}
                        </span>
                        <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.65rem' }}>
                          {t.minPoints.toLocaleString('en-IN')} <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>min points</span>
                        </div>
                      </div>

                      <Award size={24} style={{ color: 'var(--accent-warning)' }} />
                    </div>

                    <div style={{ background: 'var(--bg-secondary)', borderRadius: '0.45rem', border: '1px solid var(--glass-border)', padding: '0.75rem', marginBottom: '1rem' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.2rem' }}>
                        Membership Perks &amp; Benefits
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        {t.benefits || 'Standard reward rate'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--glass-border)', paddingTop: '0.75rem' }}>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      👥 <strong style={{ color: 'var(--text-primary)' }}>{count}</strong> members enrolled
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setTierForm({ id: t.id, name: t.name, minPoints: t.minPoints, benefits: t.benefits || '' });
                          setTierModalOpen(true);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDeleteTier(t.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TAB 5: WHATSAPP & AUTOMATION ── */}
      {activeTab === 'automation' && (
        <div className="page-grid">
          
          {/* WhatsApp Template Editor */}
          <div className="pg-6">
            <div className="content-card">
              <div className="content-card-header">
                <div className="content-card-title">
                  <MessageSquare size={18} style={{ color: 'var(--accent-success)' }} />
                  <span>WhatsApp Rewards Statement Template</span>
                </div>
              </div>
              <div className="content-card-body">
                <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 0.85rem 0' }}>
                  Personalized message sent to customers upon point accrual or when clicking "Send WhatsApp".
                </p>

                <div style={{ marginBottom: '0.85rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                    Available Dynamic Smart Tags (Click to insert):
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {['{{name}}', '{{points}}', '{{totalPoints}}', '{{tier}}', '{{benefits}}', '{{companyName}}'].map(tag => (
                      <span
                        key={tag}
                        onClick={() => setSettings({ ...settings, messageTemplate: (settings.messageTemplate || '') + ' ' + tag })}
                        style={{
                          cursor: 'pointer',
                          padding: '0.2rem 0.5rem',
                          borderRadius: '0.35rem',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          background: 'rgba(56, 189, 248, 0.12)',
                          color: '#38bdf8',
                          border: '1px solid rgba(56, 189, 248, 0.25)'
                        }}
                        title="Click to insert tag"
                      >
                        + {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <textarea
                  rows={6}
                  value={settings.messageTemplate || ''}
                  onChange={(e) => setSettings({ ...settings, messageTemplate: e.target.value })}
                  style={{
                    width: '100%',
                    fontFamily: 'monospace',
                    fontSize: '0.82rem',
                    marginBottom: '0.85rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)'
                  }}
                />

                <button
                  className="btn btn-primary btn-sm"
                  onClick={handleSaveSettings}
                  disabled={savingSettings}
                >
                  {savingSettings ? 'Saving…' : 'Save WhatsApp Template'}
                </button>

                {/* Test WhatsApp Sender */}
                <div style={{ borderTop: '1px solid var(--glass-border)', marginTop: '1.25rem', paddingTop: '1rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.45rem' }}>
                    Test Message Dispatcher
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="text"
                      placeholder="Mobile Number (e.g. 9876543210)"
                      value={testMobileNo || ''}
                      onChange={(e) => setTestMobileNo(e.target.value)}
                      style={{
                        flex: 1,
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--glass-border)'
                      }}
                    />
                    <button
                      className="btn btn-success btn-sm"
                      onClick={handleTestWhatsApp}
                      disabled={sendingTest}
                    >
                      <Send size={13} />
                      <span>{sendingTest ? 'Sending…' : 'Send Test'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Live Mobile WhatsApp Preview & Automation Rules */}
          <div className="pg-6">
            
            {/* Live Preview Box */}
            <div className="content-card" style={{ marginBottom: '1.25rem' }}>
              <div className="content-card-header">
                <div className="content-card-title">
                  <Sparkles size={18} style={{ color: 'var(--accent-primary)' }} />
                  <span>Live WhatsApp Chat Preview</span>
                </div>
              </div>
              <div className="content-card-body" style={{ background: '#0b141a', borderRadius: '0 0 var(--radius-lg) var(--radius-lg)', padding: '1rem' }}>
                {/* Chat Bubble Mock */}
                <div style={{
                  background: '#005c4b',
                  color: '#e9edef',
                  borderRadius: '0.5rem 0.5rem 0.5rem 0',
                  padding: '0.85rem 1rem',
                  maxWidth: '90%',
                  fontSize: '0.85rem',
                  lineHeight: '1.45',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
                  whiteSpace: 'pre-line'
                }}>
                  {(settings.messageTemplate || '')
                    .replace(/{{name}}/g, 'Ramesh Patil')
                    .replace(/{{points}}/g, '50')
                    .replace(/{{totalPoints}}/g, '1,450')
                    .replace(/{{tier}}/g, 'Gold VIP')
                    .replace(/{{benefits}}/g, '1.25x Points multiplier + Priority Delivery')
                    .replace(/{{companyName}}/g, 'SHUBHAM KRUSHI KENDRA')}
                  
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.25rem', marginTop: '0.35rem', fontSize: '0.68rem', color: 'rgba(255,255,255,0.6)' }}>
                    <span>12:45 PM</span>
                    <CheckCheck size={14} color="#53bdeb" />
                  </div>
                </div>
              </div>
            </div>

            {/* Sync & Automation Settings */}
            <div className="content-card">
              <div className="content-card-header">
                <div className="content-card-title">
                  <SettingsIcon size={18} style={{ color: 'var(--accent-primary)' }} />
                  <span>Sync Calculation &amp; Cutoff Rules</span>
                </div>
              </div>

              <div className="content-card-body">
                {/* Auto-calculate on Sync toggle */}
                <div style={{
                  padding: '0.85rem',
                  borderRadius: '0.45rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  marginBottom: '1rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.855rem', color: 'var(--text-primary)' }}>
                      Auto-Calculate on Every Sync
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.autoCalculateOnSync}
                      onChange={(e) => {
                        const val = e.target.checked;
                        setSettings({ ...settings, autoCalculateOnSync: val });
                        callLoyaltyApi('settings', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ autoCalculateOnSync: val })
                        }).then(() => showNotification('success', 'Auto-calculation setting updated!'));
                      }}
                      style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                    />
                  </div>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', margin: 0 }}>
                    When enabled, every Busy background sync will automatically compute &amp; allocate reward points.
                  </p>
                </div>

                {/* Start Date Cutoff */}
                <div style={{
                  padding: '0.85rem',
                  borderRadius: '0.45rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)'
                }}>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '0.855rem', color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                    Loyalty Start Date Cutoff (Optional)
                  </label>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', margin: '0 0 0.65rem 0' }}>
                    If configured, only sales vouchers dated on or after this date will be counted toward points.
                  </p>
                  
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="date"
                      value={settings.startDate ? new Date(settings.startDate).toISOString().slice(0, 10) : ''}
                      onChange={(e) => setSettings({ ...settings, startDate: e.target.value })}
                      style={{
                        flex: 1,
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--glass-border)'
                      }}
                    />
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={handleSaveSettings}
                    >
                      Save Date
                    </button>
                  </div>
                </div>
              </div>
            </div>

          </div>

        </div>
      )}

      {/* ─── 5. CUSTOMER PROFILE & STATEMENT MODAL ─── */}
      {selectedCustomer && (
        <div className="modal-overlay" style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 9999, padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1rem',
            width: '100%',
            maxWidth: '720px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '1.5rem',
            boxShadow: 'var(--shadow-lg)'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  background: 'rgba(59,130,246,0.15)',
                  color: 'var(--accent-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '1.1rem',
                  border: '1px solid rgba(59,130,246,0.3)'
                }}>
                  {customerProfile?.account?.name ? customerProfile.account.name[0] : 'C'}
                </div>
                <div>
                  <h2 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                    {customerProfile?.account?.name || 'Customer Rewards Profile'}
                  </h2>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                    Code: {selectedCustomer} {customerProfile?.account?.mobileNo ? `• 📞 ${customerProfile.account.mobileNo}` : ''}
                  </div>
                </div>
              </div>

              <button
                onClick={() => { setSelectedCustomer(null); setCustomerProfile(null); }}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {loadingProfile ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--accent-primary)' }}>
                <div className="loader" style={{ margin: '0 auto 0.75rem' }} />
                <div style={{ fontSize: '0.85rem' }}>Loading rewards history…</div>
              </div>
            ) : (
              <div>
                {/* 3-Card Summary Bar */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '0.75rem',
                  marginBottom: '1.25rem'
                }}>
                  <div style={{ background: 'var(--bg-primary)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', padding: '0.85rem', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Active Points Balance</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--accent-warning)', marginTop: '0.2rem' }}>
                      {(customerProfile?.loyalty?.totalPoints || 0).toLocaleString('en-IN')} <span style={{ fontSize: '0.75rem' }}>pts</span>
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-primary)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', padding: '0.85rem', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>VIP Club Tier</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.35rem' }}>
                      {customerProfile?.loyalty?.tier || 'Bronze'}
                    </div>
                  </div>
                  <div style={{ background: 'var(--bg-primary)', borderRadius: '0.5rem', border: '1px solid var(--glass-border)', padding: '0.85rem', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>Next Tier Status</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent-success)', marginTop: '0.35rem' }}>
                      {customerProfile?.loyalty?.pointsToNext > 0 ? `${customerProfile.loyalty.pointsToNext} pts to go` : 'Max Tier 🏆'}
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => {
                      setAdjustForm({ accountCode: selectedCustomer, points: '', reason: 'BONUS', notes: '' });
                      setAdjustModalOpen(true);
                    }}
                    style={{
                      flex: 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.45rem',
                      padding: '0.45rem 0.75rem',
                      borderRadius: '0.45rem',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--glass-border)',
                      cursor: 'pointer'
                    }}
                  >
                    <Coins size={14} color="var(--accent-warning)" /> Adjust Points
                  </button>

                  <button
                    onClick={() => openPartyLedger(selectedCustomer, customerProfile?.account?.name)}
                    style={{
                      flex: 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.45rem',
                      padding: '0.45rem 0.75rem',
                      borderRadius: '0.45rem',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--glass-border)',
                      cursor: 'pointer'
                    }}
                  >
                    <FileText size={14} color="var(--accent-info)" /> Open Financial Ledger
                  </button>

                  {customerProfile?.account?.mobileNo && (
                    <button
                      onClick={() => sendWhatsAppStatement(selectedCustomer)}
                      style={{
                        flex: 1,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.45rem',
                        padding: '0.45rem 0.75rem',
                        borderRadius: '0.45rem',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: '#fff',
                        background: 'var(--accent-success)',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      <Send size={14} /> Send WhatsApp Statement
                    </button>
                  )}
                </div>

                {/* History Table */}
                <h3 style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.65rem' }}>
                  Rewards Activity &amp; Point History
                </h3>

                <div style={{ maxHeight: '260px', overflowY: 'auto', border: '1px solid var(--glass-border)', borderRadius: '0.5rem' }}>
                  <table className="page-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Voucher Ref</th>
                        <th>Description / Note</th>
                        <th className="text-right">Points</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(customerProfile?.loyalty?.history || []).map((h, i) => (
                        <tr key={i}>
                          <td className="muted" style={{ fontSize: '0.78rem' }}>
                            {new Date(h.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </td>
                          <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                            {h.vchNo || '—'}
                          </td>
                          <td className="muted" style={{ fontSize: '0.8rem' }}>
                            {h.description}
                          </td>
                          <td className="text-right" style={{ fontWeight: 700, color: h.points >= 0 ? 'var(--accent-success)' : 'var(--accent-danger)' }}>
                            {h.points >= 0 ? `+${h.points}` : `${h.points}`}
                          </td>
                        </tr>
                      ))}
                      {(!customerProfile?.loyalty?.history || customerProfile.loyalty.history.length === 0) && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)' }}>
                            No point transactions recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── 6. ADJUST POINTS MODAL ─── */}
      {adjustModalOpen && (
        <div className="modal-overlay" style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 9999, padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1rem',
            width: '100%', maxWidth: '460px',
            padding: '1.5rem',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Coins size={18} style={{ color: 'var(--accent-warning)' }} />
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>Adjust Loyalty Points</h3>
              </div>
              <button onClick={() => setAdjustModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAdjustPointsSubmit}>
              <div style={{ marginBottom: '0.85rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                  Target Customer Account:
                </label>
                <select
                  value={adjustForm.accountCode}
                  onChange={(e) => setAdjustForm({ ...adjustForm, accountCode: e.target.value })}
                  style={{ width: '100%', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}
                  required
                >
                  <option value="">Select a Customer Account…</option>
                  {customers.map(c => (
                    <option key={c.accountCode} value={c.accountCode}>
                      {c.name} - {c.totalPoints} pts
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: '0.85rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                  Points to Credit (+) or Debit (-):
                </label>
                <input
                  type="number"
                  placeholder="e.g. 50 (to add) or -25 (to deduct)"
                  value={adjustForm.points}
                  onChange={(e) => setAdjustForm({ ...adjustForm, points: e.target.value })}
                  style={{ width: '100%', fontWeight: 700, background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}
                  required
                />
              </div>

              <div style={{ marginBottom: '1.15rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                  Adjustment Reason / Note:
                </label>
                <input
                  type="text"
                  placeholder="e.g. Festival bonus / Goodwill / Desk redemption"
                  value={adjustForm.notes}
                  onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
                  style={{ width: '100%', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAdjustModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={adjusting}
                >
                  {adjusting ? 'Saving…' : 'Confirm Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 7. ADD/EDIT ITEM RULE MODAL ─── */}
      {ruleModalOpen && (
        <div className="modal-overlay" style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 9999, padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1rem',
            width: '100%', maxWidth: '460px',
            padding: '1.5rem',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                Item SKU Reward Rule
              </h3>
              <button onClick={() => setRuleModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveRule}>
              <div style={{ marginBottom: '0.85rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                  Target Product / Item:
                </label>
                <select
                  value={ruleForm.itemCode}
                  onChange={(e) => setRuleForm({ ...ruleForm, itemCode: e.target.value })}
                  style={{ width: '100%', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}
                  required
                >
                  <option value="">Select an Item…</option>
                  {items.map(item => (
                    <option key={item.itemCode} value={item.itemCode}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '0.85rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                    Points per Qty:
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="e.g. 5"
                    value={ruleForm.pointsPerUnit}
                    onChange={(e) => setRuleForm({ ...ruleForm, pointsPerUnit: parseFloat(e.target.value) || 0 })}
                    style={{ width: '100%', fontWeight: 700, background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                    Points per ₹ Amount:
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 0.02"
                    value={ruleForm.pointsPerAmount}
                    onChange={(e) => setRuleForm({ ...ruleForm, pointsPerAmount: parseFloat(e.target.value) || 0 })}
                    style={{ width: '100%', fontWeight: 700, background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '1.15rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={ruleForm.isActive}
                    onChange={(e) => setRuleForm({ ...ruleForm, isActive: e.target.checked })}
                    style={{ accentColor: 'var(--accent-primary)' }}
                  />
                  <span>Rule is Active</span>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setRuleModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={savingRule}
                >
                  {savingRule ? 'Saving…' : 'Save Rule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── 8. ADD/EDIT VIP TIER MODAL ─── */}
      {tierModalOpen && (
        <div className="modal-overlay" style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center',
          justifyContent: 'center', zIndex: 9999, padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1rem',
            width: '100%', maxWidth: '460px',
            padding: '1.5rem',
            boxShadow: 'var(--shadow-lg)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                {tierForm.id ? 'Edit VIP Membership Tier' : 'Create New VIP Membership Tier'}
              </h3>
              <button onClick={() => setTierModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveTier}>
              <div style={{ marginBottom: '0.85rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                  Tier Name:
                </label>
                <input
                  type="text"
                  placeholder="e.g. Gold VIP / Platinum Elite"
                  value={tierForm.name}
                  onChange={(e) => setTierForm({ ...tierForm, name: e.target.value })}
                  style={{ width: '100%', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}
                  required
                />
              </div>

              <div style={{ marginBottom: '0.85rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                  Minimum Points Required to Qualify:
                </label>
                <input
                  type="number"
                  placeholder="e.g. 500"
                  value={tierForm.minPoints}
                  onChange={(e) => setTierForm({ ...tierForm, minPoints: parseFloat(e.target.value) || 0 })}
                  style={{ width: '100%', fontWeight: 700, background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}
                  required
                />
              </div>

              <div style={{ marginBottom: '1.15rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                  Tier Perks &amp; Benefits Description:
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. 1.25x Points multiplier + Priority Billing & Free Delivery"
                  value={tierForm.benefits}
                  onChange={(e) => setTierForm({ ...tierForm, benefits: e.target.value })}
                  style={{ width: '100%', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setTierModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={savingTier}
                >
                  {savingTier ? 'Saving…' : 'Save VIP Tier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

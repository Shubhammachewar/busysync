import React, { useState, useEffect, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import { 
  Cake, Heart, Calendar, Send, Sparkles, Search, RefreshCw, 
  Settings, CheckCircle2, Clock, MessageSquare, Phone, MapPin, 
  ExternalLink, Gift, User, ArrowUpRight, Users, 
  AlertCircle, Edit3, Save, X, Download, Filter, Eye, ChevronRight,
  SlidersHorizontal, Check, Copy, Flame, Smile, ShieldCheck, ArrowRight
} from 'lucide-react';
import { useLedger } from '../contexts/LedgerContext';
import { exportToCsv } from '../utils/exportUtils';

const VARIABLE_TAGS = [
  { tag: '{{partyName}}', label: 'Customer Name', desc: 'Party account name' },
  { tag: '{{shopName}}', label: 'Store Name', desc: 'Your shop or business name' },
  { tag: '{{occasion}}', label: 'Occasion Type', desc: 'Birthday or Anniversary' },
  { tag: '{{date}}', label: 'Celebration Date', desc: 'Current date' },
  { tag: '{{phone}}', label: 'Customer Mobile', desc: 'Party mobile number' },
];

const MONTH_OPTIONS = [
  { value: 'ALL', label: 'All Months' },
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export default function OccasionsManager() {
  const { openPartyLedger } = useLedger();

  // Navigation Tabs: 'TODAY' | 'UPCOMING' | 'DIRECTORY' | 'SETTINGS'
  const [activeTab, setActiveTab] = useState('TODAY');
  const [loading, setLoading] = useState(true);

  // Core Data
  const [data, setData] = useState({
    kpis: {
      todayBirthdaysCount: 0,
      todayAnniversariesCount: 0,
      upcoming7DaysCount: 0,
      upcoming30DaysCount: 0,
      registeredDobCount: 0,
      registeredAnniversaryCount: 0,
      totalCustomers: 0
    },
    todayBirthdays: [],
    todayAnniversaries: [],
    upcomingCelebrations: [],
    allAccounts: [],
    settings: {
      birthdayTemplate: '',
      anniversaryTemplate: '',
      autoOccasionWishesEnabled: true
    }
  });

  // Action States
  const [sendingId, setSendingId] = useState(null);
  const [bulkSending, setBulkSending] = useState(false);
  const [actionNotice, setActionNotice] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [upcomingFilter, setUpcomingFilter] = useState(30); // 7, 15, 30 days
  const [occasionTypeFilter, setOccasionTypeFilter] = useState('ALL'); // 'ALL' | 'BIRTHDAY' | 'ANNIVERSARY'
  const [directoryFilter, setDirectoryFilter] = useState('ALL'); // 'ALL' | 'HAS_DATES' | 'MISSING_DATES'
  const [selectedMonth, setSelectedMonth] = useState('ALL');

  // Inline editing in Directory
  const [editingRowId, setEditingRowId] = useState(null);
  const [editDob, setEditDob] = useState('');
  const [editAnniv, setEditAnniv] = useState('');
  const [savingRow, setSavingRow] = useState(false);

  // Settings & Templates Form
  const [settingsForm, setSettingsForm] = useState({
    birthdayTemplate: '',
    anniversaryTemplate: '',
    autoOccasionWishesEnabled: true
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [previewTab, setPreviewTab] = useState('BIRTHDAY'); // 'BIRTHDAY' | 'ANNIVERSARY'
  const birthdayTextareaRef = useRef(null);
  const anniversaryTextareaRef = useRef(null);

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/crm/occasions/dashboard`);
      if (!res.ok) throw new Error('Failed to load occasions data');
      const json = await res.json();
      setData(json);
      setSettingsForm(json.settings || {
        birthdayTemplate: '',
        anniversaryTemplate: '',
        autoOccasionWishesEnabled: true
      });
    } catch (err) {
      console.error('Occasions dashboard fetch error:', err);
      toast.error('Unable to fetch occasion celebrations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  // Send Single Wish
  const handleSendWish = async (item) => {
    if (!item.mobileNo || !item.mobileNo.trim()) {
      toast.error('This customer does not have a valid mobile number recorded.');
      return;
    }
    setSendingId(`${item.accountCode}_${item.occasionType}`);
    setActionNotice(null);

    try {
      const res = await fetch(`/api/crm/occasions/send-wish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountCode: item.accountCode,
          partyName: item.partyName,
          mobileNo: item.mobileNo,
          occasionType: item.occasionType
        })
      });
      const result = await res.json();
      if (result.success) {
        toast.success(`Greeting dispatched for ${item.partyName}!`);
        setActionNotice({
          type: 'success',
          msg: result.message || `Greeting queued successfully for ${item.partyName}`,
          waWebUrl: result.waWebUrl
        });
        fetchDashboard();
      } else {
        toast.error('Failed to send wish: ' + (result.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error sending wish: ' + err.message);
    } finally {
      setSendingId(null);
    }
  };

  // Bulk Send All Today's Celebrations
  const handleBulkSendToday = async () => {
    const allToday = [...data.todayBirthdays, ...data.todayAnniversaries].filter(i => i.mobileNo && !i.isSentToday);
    if (allToday.length === 0) {
      toast.error('All celebrations for today have already received greetings!');
      return;
    }

    if (!confirm(`Queue automated WhatsApp greetings for ${allToday.length} celebration(s) today via the anti-ban queue?`)) {
      return;
    }

    setBulkSending(true);
    try {
      const res = await fetch(`/api/crm/occasions/bulk-wish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ occasions: allToday })
      });
      const result = await res.json();
      if (result.success) {
        toast.success(`Queued ${allToday.length} WhatsApp greetings!`);
        setActionNotice({
          type: 'success',
          msg: result.message || `Queued ${allToday.length} greetings via safe dispatch queue.`
        });
        fetchDashboard();
      } else {
        toast.error('Bulk dispatch failed: ' + (result.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error in bulk dispatch: ' + err.message);
    } finally {
      setBulkSending(false);
    }
  };

  // Save Settings
  const handleSaveSettings = async (e) => {
    e?.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/crm/occasions/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsForm)
      });
      const result = await res.json();
      if (result.success) {
        toast.success('Occasion greetings settings and templates updated!');
      } else {
        toast.error('Failed to save settings: ' + (result.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving settings: ' + err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  // Insert Variable Tag into Active Template
  const handleInsertTag = (tag) => {
    if (previewTab === 'BIRTHDAY') {
      const el = birthdayTextareaRef.current;
      if (el) {
        const start = el.selectionStart || settingsForm.birthdayTemplate.length;
        const end = el.selectionEnd || settingsForm.birthdayTemplate.length;
        const text = settingsForm.birthdayTemplate;
        const updated = text.substring(0, start) + tag + text.substring(end);
        setSettingsForm(prev => ({ ...prev, birthdayTemplate: updated }));
        setTimeout(() => {
          el.focus();
          el.setSelectionRange(start + tag.length, start + tag.length);
        }, 50);
      } else {
        setSettingsForm(prev => ({ ...prev, birthdayTemplate: prev.birthdayTemplate + ' ' + tag }));
      }
    } else {
      const el = anniversaryTextareaRef.current;
      if (el) {
        const start = el.selectionStart || settingsForm.anniversaryTemplate.length;
        const end = el.selectionEnd || settingsForm.anniversaryTemplate.length;
        const text = settingsForm.anniversaryTemplate;
        const updated = text.substring(0, start) + tag + text.substring(end);
        setSettingsForm(prev => ({ ...prev, anniversaryTemplate: updated }));
        setTimeout(() => {
          el.focus();
          el.setSelectionRange(start + tag.length, start + tag.length);
        }, 50);
      } else {
        setSettingsForm(prev => ({ ...prev, anniversaryTemplate: prev.anniversaryTemplate + ' ' + tag }));
      }
    }
  };

  // Inline Save Row from Directory
  const handleSaveRowDates = async (acc) => {
    setSavingRow(true);
    try {
      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountCode: acc.accountCode,
          dob: editDob,
          anniversary: editAnniv
        })
      });
      const result = await res.json();
      if (result.success) {
        toast.success(`Dates updated for ${acc.partyName}`);
        setEditingRowId(null);
        fetchDashboard();
      } else {
        toast.error('Failed to save dates: ' + (result.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving dates: ' + err.message);
    } finally {
      setSavingRow(false);
    }
  };

  // Export Directory to CSV
  const handleExportDirectory = () => {
    if (!filteredDirectory.length) {
      toast.error('No customers match the current filter to export.');
      return;
    }
    const exportData = filteredDirectory.map(acc => ({
      PartyName: acc.partyName || '',
      AccountGroup: acc.parentGroup || '',
      MobileNo: acc.mobileNo || '',
      Address: acc.address || '',
      DateOfBirth: acc.dob || '',
      Anniversary: acc.anniversary || ''
    }));
    exportToCsv(`Customer_Occasions_Directory_${new Date().toISOString().slice(0, 10)}.csv`, exportData);
    toast.success(`Exported ${exportData.length} customer occasion records!`);
  };

  // Filtered Upcoming Celebrations
  const filteredUpcoming = useMemo(() => {
    return (data.upcomingCelebrations || []).filter(item => {
      const matchesDays = item.daysUntil <= upcomingFilter;
      const matchesType = occasionTypeFilter === 'ALL' || item.occasionType === occasionTypeFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || 
        item.partyName?.toLowerCase().includes(q) || 
        item.mobileNo?.includes(q) || 
        item.address?.toLowerCase().includes(q);
      return matchesDays && matchesType && matchesSearch;
    });
  }, [data.upcomingCelebrations, upcomingFilter, occasionTypeFilter, searchQuery]);

  // Filtered Directory
  const filteredDirectory = useMemo(() => {
    return (data.allAccounts || []).filter(acc => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch = !q || 
        acc.partyName?.toLowerCase().includes(q) || 
        acc.mobileNo?.includes(q) || 
        acc.address?.toLowerCase().includes(q);

      let matchesFilter = true;
      if (directoryFilter === 'HAS_DATES') {
        matchesFilter = Boolean(acc.dob || acc.anniversary);
      } else if (directoryFilter === 'MISSING_DATES') {
        matchesFilter = !acc.dob && !acc.anniversary;
      }

      let matchesMonth = true;
      if (selectedMonth !== 'ALL') {
        const targetMo = Number(selectedMonth);
        const dobMo = acc.dob ? Number(acc.dob.split('-')[1] || acc.dob.split('/')[1] || 0) : null;
        const annivMo = acc.anniversary ? Number(acc.anniversary.split('-')[1] || acc.anniversary.split('/')[1] || 0) : null;
        matchesMonth = (dobMo === targetMo || annivMo === targetMo);
      }

      return matchesSearch && matchesFilter && matchesMonth;
    });
  }, [data.allAccounts, searchQuery, directoryFilter, selectedMonth]);

  const totalToday = data.todayBirthdays.length + data.todayAnniversaries.length;
  const unsentTodayCount = [...data.todayBirthdays, ...data.todayAnniversaries].filter(i => !i.isSentToday && i.mobileNo).length;
  const coveragePercent = data.kpis.totalCustomers > 0 
    ? Math.round(((data.kpis.registeredDobCount + data.kpis.registeredAnniversaryCount) / data.kpis.totalCustomers) * 100) 
    : 0;

  // Render Simulated WhatsApp Message
  const renderSimulatedMessage = (template, sampleName = 'Ramesh Patil') => {
    if (!template) return 'No template defined yet.';
    return template
      .replace(/\{\{partyName\}\}/g, sampleName)
      .replace(/\{\{customerName\}\}/g, sampleName)
      .replace(/\{\{shopName\}\}/g, 'Krushak Agro Centre')
      .replace(/\{\{storeName\}\}/g, 'Krushak Agro Centre')
      .replace(/\{\{occasion\}\}/g, previewTab === 'BIRTHDAY' ? 'Birthday' : 'Wedding Anniversary')
      .replace(/\{\{date\}\}/g, new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }))
      .replace(/\{\{phone\}\}/g, '+91 98765 43210');
  };

  return (
    <div style={{ padding: '1.25rem 1.5rem', maxWidth: '1440px', margin: '0 auto', color: 'var(--text-primary)' }}>
      {/* ══════════════════════════════════════════════════════════════════════
          HERO BANNER (MATCHED SYSTEM UI)
      ══════════════════════════════════════════════════════════════════════ */}
      <div className="wa-studio-header" style={{
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(236, 72, 153, 0.08) 50%, rgba(59, 130, 246, 0.05) 100%)',
        border: '1px solid rgba(245, 158, 11, 0.25)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1.25rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: '320px', flex: '1 1 auto' }}>
          <div className="wa-brand-icon-badge" style={{
            background: 'linear-gradient(135deg, #f59e0b 0%, #ec4899 50%, #8b5cf6 100%)',
            boxShadow: '0 4px 18px rgba(245, 158, 11, 0.4)'
          }}>
            <Gift size={24} color="#ffffff" />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                Birthday & Anniversary Manager
              </h1>
              <span className="badge badge-warning" style={{ fontSize: '0.68rem', padding: '0.2rem 0.55rem' }}>
                CRM Greetings Suite
              </span>
              {settingsForm.autoOccasionWishesEnabled ? (
                <span className="badge badge-success" style={{ fontSize: '0.68rem', padding: '0.2rem 0.55rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Clock size={11} /> 09:30 AM Auto-Send Active
                </span>
              ) : (
                <span className="badge badge-neutral" style={{ fontSize: '0.68rem', padding: '0.2rem 0.55rem' }}>
                  Manual Dispatch Mode
                </span>
              )}
            </div>
            <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
              Strengthen customer relationships with automated personalized WhatsApp wishes on birthdays & wedding milestones.
            </p>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          {unsentTodayCount > 0 && (
            <button
              onClick={handleBulkSendToday}
              disabled={bulkSending}
              className="wa-action-btn-green"
              style={{
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                fontSize: '0.82rem',
                padding: '0.55rem 1rem'
              }}
            >
              <Send size={14} />
              {bulkSending ? 'Queuing Wishes...' : `Send All Today (${unsentTodayCount})`}
            </button>
          )}

          <button
            onClick={fetchDashboard}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 0.95rem',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              fontSize: '0.82rem',
              fontWeight: 600,
              boxShadow: 'var(--shadow-sm)',
              transition: 'all 0.2s ease'
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          ACTION NOTIFICATION BANNER
      ══════════════════════════════════════════════════════════════════════ */}
      {actionNotice && (
        <div style={{
          marginBottom: '1.25rem',
          padding: '0.85rem 1.15rem',
          borderRadius: 'var(--radius-lg)',
          background: actionNotice.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
          border: `1px solid ${actionNotice.type === 'success' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', color: actionNotice.type === 'success' ? '#10b981' : '#ef4444', fontWeight: 600, fontSize: '0.86rem' }}>
            <CheckCircle2 size={18} />
            <span>{actionNotice.msg}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            {actionNotice.waWebUrl && (
              <a
                href={actionNotice.waWebUrl}
                target="_blank"
                rel="noreferrer"
                className="wa-action-btn-green"
                style={{ padding: '0.35rem 0.75rem', fontSize: '0.76rem', textDecoration: 'none' }}
              >
                Launch WhatsApp Web <ArrowUpRight size={13} />
              </a>
            )}
            <button
              onClick={() => setActionNotice(null)}
              style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.2rem' }}
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          4 SYSTEM KPI METRIC CARDS
      ══════════════════════════════════════════════════════════════════════ */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
        gap: '1rem',
        marginBottom: '1.25rem'
      }}>
        {/* Card 1: Today's Birthdays */}
        <div className="wa-metric-card" style={{ borderLeft: '3px solid #f59e0b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.6rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Today's Birthdays
            </span>
            <div className="wa-metric-icon-wrap" style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}>
              <Cake size={19} />
            </div>
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, color: '#f59e0b', lineHeight: 1 }}>
            {data.kpis.todayBirthdaysCount}
          </div>
          <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            {data.kpis.todayBirthdaysCount > 0 ? (
              <span style={{ color: '#10b981', fontWeight: 600 }}>🎉 Active customer birthdays today</span>
            ) : (
              <span>No birthdays today</span>
            )}
          </div>
        </div>

        {/* Card 2: Today's Anniversaries */}
        <div className="wa-metric-card" style={{ borderLeft: '3px solid #ec4899' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.6rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Today's Anniversaries
            </span>
            <div className="wa-metric-icon-wrap" style={{ background: 'rgba(236, 72, 153, 0.15)', color: '#ec4899' }}>
              <Heart size={19} />
            </div>
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, color: '#ec4899', lineHeight: 1 }}>
            {data.kpis.todayAnniversariesCount}
          </div>
          <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            {data.kpis.todayAnniversariesCount > 0 ? (
              <span style={{ color: '#ec4899', fontWeight: 600 }}>💍 Wedding milestones today</span>
            ) : (
              <span>No anniversaries today</span>
            )}
          </div>
        </div>

        {/* Card 3: Upcoming Timeline */}
        <div className="wa-metric-card" style={{ borderLeft: '3px solid var(--accent-primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.6rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Upcoming (7 Days)
            </span>
            <div className="wa-metric-icon-wrap" style={{ background: 'rgba(59, 130, 246, 0.15)', color: 'var(--accent-primary)' }}>
              <Calendar size={19} />
            </div>
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--accent-primary)', lineHeight: 1 }}>
            {data.kpis.upcoming7DaysCount}
          </div>
          <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
            <strong>{data.kpis.upcoming30DaysCount}</strong> total scheduled in next 30 days
          </div>
        </div>

        {/* Card 4: Date Records Coverage */}
        <div className="wa-metric-card" style={{ borderLeft: '3px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.6rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Profile Date Coverage
            </span>
            <div className="wa-metric-icon-wrap" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
              <Users size={19} />
            </div>
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, color: '#10b981', lineHeight: 1 }}>
            {data.kpis.registeredDobCount + data.kpis.registeredAnniversaryCount}
          </div>
          <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
            {data.kpis.registeredDobCount} Birthdays • {data.kpis.registeredAnniversaryCount} Anniversaries
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          SYSTEM NAVIGATION TABS CONTAINER
      ══════════════════════════════════════════════════════════════════════ */}
      <div className="wa-nav-tabs-container" style={{ width: '100%', display: 'flex', justifyContent: 'flex-start', overflowX: 'auto' }}>
        {[
          { id: 'TODAY', label: "Today's Celebrations", count: totalToday, icon: <Sparkles size={15} /> },
          { id: 'UPCOMING', label: 'Upcoming Calendar', count: data.kpis.upcoming30DaysCount, icon: <Calendar size={15} /> },
          { id: 'DIRECTORY', label: 'Customer Directory & Dates', count: data.kpis.totalCustomers, icon: <Users size={15} /> },
          { id: 'SETTINGS', label: 'Automation & Templates', icon: <Settings size={15} /> }
        ].map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`wa-nav-tab-btn ${isActive ? 'active' : ''}`}
            >
              {tab.icon}
              {tab.label}
              {tab.count !== undefined && (
                <span style={{
                  background: isActive ? 'rgba(255, 255, 255, 0.25)' : 'var(--glass-bg-subtle)',
                  color: isActive ? '#ffffff' : 'var(--text-secondary)',
                  padding: '0.12rem 0.5rem',
                  borderRadius: '9999px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  marginLeft: '0.2rem'
                }}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 1: TODAY'S CELEBRATIONS
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'TODAY' && (
        <div>
          {totalToday === 0 ? (
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-xl)',
              padding: '3.5rem 1.5rem',
              textAlign: 'center',
              boxShadow: 'var(--shadow-sm)'
            }}>
              <div style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: 'rgba(59, 130, 246, 0.1)',
                color: 'var(--accent-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '1.25rem'
              }}>
                <Sparkles size={32} />
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 0.5rem 0', color: 'var(--text-primary)' }}>
                No Celebrations Scheduled for Today
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: '480px', margin: '0 auto 1.5rem auto', lineHeight: 1.5 }}>
                There are no customer birthdays or wedding anniversaries falling on today's date. Review the upcoming schedule or register dates for customers in the directory.
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  onClick={() => setActiveTab('UPCOMING')}
                  style={{
                    background: 'var(--accent-primary)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.6rem 1.25rem',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    boxShadow: '0 4px 12px rgba(59,130,246,0.3)'
                  }}
                >
                  <Calendar size={15} />
                  View Upcoming Calendar
                </button>
                <button
                  onClick={() => setActiveTab('DIRECTORY')}
                  style={{
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.6rem 1.25rem',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem'
                  }}
                >
                  <Users size={15} />
                  Customer Directory & Dates
                </button>
              </div>
            </div>
          ) : (
            <div>
              {/* Toolbar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Showing <strong style={{ color: 'var(--text-primary)' }}>{totalToday}</strong> active celebration{totalToday !== 1 ? 's' : ''} today
                </div>

                {unsentTodayCount > 0 && (
                  <button
                    onClick={handleBulkSendToday}
                    disabled={bulkSending}
                    className="wa-action-btn-green"
                    style={{ fontSize: '0.82rem', padding: '0.5rem 1rem' }}
                  >
                    <Send size={14} />
                    {bulkSending ? 'Queuing Greetings...' : `Send All (${unsentTodayCount} Pending)`}
                  </button>
                )}
              </div>

              {/* Cards Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '1rem' }}>
                {[...data.todayBirthdays, ...data.todayAnniversaries].map((item, idx) => {
                  const isBirthday = item.occasionType === 'BIRTHDAY';
                  const accentColor = isBirthday ? '#f59e0b' : '#ec4899';
                  const isSendingThis = sendingId === `${item.accountCode}_${item.occasionType}`;
                  const isPreviewing = previewItem === `${item.accountCode}_${item.occasionType}`;

                  return (
                    <div
                      key={`today_${item.accountCode}_${item.occasionType}_${idx}`}
                      className="glass-card-hover"
                      style={{
                        background: 'var(--bg-secondary)',
                        border: `1px solid ${accentColor}44`,
                        borderRadius: 'var(--radius-lg)',
                        padding: '1.25rem',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '0.95rem',
                        boxShadow: 'var(--shadow-sm)',
                        position: 'relative'
                      }}
                    >
                      {/* Top Header Badge */}
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.2rem 0.65rem',
                            borderRadius: '9999px',
                            background: `${accentColor}18`,
                            color: accentColor,
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em'
                          }}>
                            {isBirthday ? <Cake size={13} /> : <Heart size={13} />}
                            {item.occasionLabel} Today
                          </span>

                          {item.isSentToday ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              padding: '0.2rem 0.55rem',
                              borderRadius: 'var(--radius-sm)',
                              background: 'rgba(16,185,129,0.15)',
                              color: '#10b981',
                              fontSize: '0.72rem',
                              fontWeight: 700
                            }}>
                              <CheckCircle2 size={12} /> Wish Sent Today
                            </span>
                          ) : (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              padding: '0.2rem 0.55rem',
                              borderRadius: 'var(--radius-sm)',
                              background: 'rgba(245,158,11,0.12)',
                              color: '#f59e0b',
                              fontSize: '0.72rem',
                              fontWeight: 700
                            }}>
                              <Clock size={12} /> Pending Wish
                            </span>
                          )}
                        </div>

                        {/* Customer Info */}
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                          <div className="wa-contact-avatar" style={{
                            background: isBirthday ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #ec4899, #be185d)',
                            color: '#ffffff',
                            width: 38,
                            height: 38
                          }}>
                            {item.partyName ? item.partyName.trim()[0].toUpperCase() : 'C'}
                          </div>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              onClick={() => openPartyLedger(item.accountCode, item.partyName)}
                              className="ledger-link"
                              style={{
                                fontSize: '1.05rem',
                                fontWeight: 800,
                                color: 'var(--text-primary)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                marginBottom: '0.25rem'
                              }}
                            >
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {item.partyName}
                              </span>
                              <ExternalLink size={12} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                              {item.mobileNo ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                  <Phone size={12} color="var(--accent-primary)" /> +91 {item.mobileNo}
                                </div>
                              ) : (
                                <div style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.74rem' }}>
                                  <AlertCircle size={12} /> No mobile number saved
                                </div>
                              )}
                              {item.address && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  <MapPin size={12} color="var(--text-tertiary)" /> {item.address}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Toggle Message Preview Button */}
                        <div style={{ marginTop: '0.75rem' }}>
                          <button
                            onClick={() => setPreviewItem(isPreviewing ? null : `${item.accountCode}_${item.occasionType}`)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--accent-primary)',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              padding: 0
                            }}
                          >
                            <Eye size={12} /> {isPreviewing ? 'Hide Message Preview' : 'Preview WhatsApp Message'}
                          </button>

                          {isPreviewing && (
                            <div style={{
                              marginTop: '0.5rem',
                              padding: '0.75rem',
                              borderRadius: 'var(--radius-md)',
                              background: 'var(--bg-primary)',
                              border: '1px solid var(--border-subtle)',
                              fontSize: '0.78rem',
                              lineHeight: 1.45,
                              whiteSpace: 'pre-wrap',
                              color: 'var(--text-secondary)'
                            }}>
                              {renderSimulatedMessage(
                                isBirthday ? settingsForm.birthdayTemplate : settingsForm.anniversaryTemplate,
                                item.partyName
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card Footer Actions */}
                      <div style={{ display: 'flex', gap: '0.5rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)' }}>
                        <button
                          onClick={() => handleSendWish(item)}
                          disabled={isSendingThis || !item.mobileNo}
                          className="wa-action-btn-green"
                          style={{
                            flex: 1,
                            justifyContent: 'center',
                            fontSize: '0.8rem',
                            padding: '0.5rem 0.85rem'
                          }}
                        >
                          <MessageSquare size={13} />
                          {isSendingThis ? 'Sending...' : item.isSentToday ? 'Resend Wish' : 'Send WhatsApp Wish'}
                        </button>

                        <button
                          onClick={() => openPartyLedger(item.accountCode, item.partyName)}
                          title="Open Customer Ledger"
                          style={{
                            background: 'var(--bg-elevated)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 'var(--radius-md)',
                            padding: '0.5rem 0.75rem',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <User size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 2: UPCOMING TIMELINE & CALENDAR
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'UPCOMING' && (
        <div>
          {/* Controls toolbar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1.25rem',
            flexWrap: 'wrap',
            gap: '0.85rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '0.75rem 1rem'
          }}>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Days filters */}
              {[
                { days: 7, label: 'Next 7 Days' },
                { days: 15, label: 'Next 15 Days' },
                { days: 30, label: 'Next 30 Days' }
              ].map(f => (
                <button
                  key={f.days}
                  onClick={() => setUpcomingFilter(f.days)}
                  className={`duration-pill-btn ${upcomingFilter === f.days ? 'active' : ''}`}
                >
                  {f.label}
                </button>
              ))}

              <div style={{ width: '1px', height: '20px', background: 'var(--border-subtle)', margin: '0 0.25rem' }} />

              {/* Occasion type filters */}
              {[
                { type: 'ALL', label: 'All Celebrations' },
                { type: 'BIRTHDAY', label: '🎂 Birthdays' },
                { type: 'ANNIVERSARY', label: '💍 Anniversaries' }
              ].map(t => (
                <button
                  key={t.type}
                  onClick={() => setOccasionTypeFilter(t.type)}
                  style={{
                    padding: '0.4rem 0.75rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid',
                    borderColor: occasionTypeFilter === t.type ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: occasionTypeFilter === t.type ? 'rgba(59, 130, 246, 0.12)' : 'transparent',
                    color: occasionTypeFilter === t.type ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    fontWeight: 600,
                    fontSize: '0.78rem',
                    cursor: 'pointer'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Search */}
            <div style={{ position: 'relative', width: '260px' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder="Search upcoming customer..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.45rem 0.75rem 0.45rem 2.2rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  outline: 'none'
                }}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '2px' }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {filteredUpcoming.length === 0 ? (
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              padding: '3rem 1.5rem',
              textAlign: 'center',
              color: 'var(--text-secondary)'
            }}>
              <Calendar size={36} color="var(--text-tertiary)" style={{ margin: '0 auto 0.75rem auto' }} />
              <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                No upcoming celebrations found in the next {upcomingFilter} days
              </div>
              <p style={{ fontSize: '0.82rem', marginTop: '0.35rem', color: 'var(--text-secondary)' }}>
                Add birthdays and anniversaries in the Customer Directory tab to track more occasions!
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {filteredUpcoming.map((item, idx) => {
                const isBirthday = item.occasionType === 'BIRTHDAY';
                const accentColor = isBirthday ? '#f59e0b' : '#ec4899';
                const isSendingThis = sendingId === `${item.accountCode}_${item.occasionType}`;

                return (
                  <div
                    key={`upcoming_${item.accountCode}_${item.occasionType}_${idx}`}
                    className="glass-card-hover"
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.9rem 1.25rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '1rem',
                      flexWrap: 'wrap'
                    }}
                  >
                    {/* Left: Occasion Icon & Party Info */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: '1 1 320px' }}>
                      <div style={{
                        width: 38,
                        height: 38,
                        borderRadius: 'var(--radius-md)',
                        background: `${accentColor}18`,
                        color: accentColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}>
                        {isBirthday ? <Cake size={18} /> : <Heart size={18} />}
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
                          <span
                            onClick={() => openPartyLedger(item.accountCode, item.partyName)}
                            className="ledger-link"
                            style={{ fontSize: '0.94rem', fontWeight: 700, color: 'var(--text-primary)' }}
                          >
                            {item.partyName}
                          </span>
                          <span style={{
                            padding: '0.12rem 0.5rem',
                            borderRadius: '9999px',
                            background: `${accentColor}18`,
                            color: accentColor,
                            fontSize: '0.68rem',
                            fontWeight: 700
                          }}>
                            {item.occasionLabel}
                          </span>
                          {item.parentGrp && (
                            <span className="account-group-tag" style={{ fontSize: '0.65rem', padding: '0.1rem 0.4rem' }}>
                              {item.parentGrp}
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', gap: '0.85rem', color: 'var(--text-secondary)', fontSize: '0.76rem', flexWrap: 'wrap' }}>
                          {item.mobileNo && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                              <Phone size={11} color="var(--accent-primary)" /> {item.mobileNo}
                            </span>
                          )}
                          {item.address && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                              <MapPin size={11} color="var(--text-tertiary)" /> {item.address}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Date, Countdown & Action */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.88rem', fontWeight: 800, color: accentColor }}>
                          {item.displayDate}
                        </div>
                        <div style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: item.daysUntil === 1 ? '#ef4444' : 'var(--text-tertiary)'
                        }}>
                          {item.daysUntil === 1 ? '🔥 Tomorrow' : `In ${item.daysUntil} days`}
                        </div>
                      </div>

                      <button
                        onClick={() => handleSendWish(item)}
                        disabled={isSendingThis || !item.mobileNo}
                        style={{
                          background: 'var(--glass-bg-subtle)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: 'var(--radius-md)',
                          padding: '0.45rem 0.85rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          cursor: !item.mobileNo ? 'not-allowed' : 'pointer',
                          opacity: !item.mobileNo ? 0.5 : 1,
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <MessageSquare size={13} color="#10b981" />
                        {isSendingThis ? 'Sending...' : 'Send Early Wish'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 3: CUSTOMER DIRECTORY & DATE REGISTER
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'DIRECTORY' && (
        <div>
          {/* Filter Toolbar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1rem',
            flexWrap: 'wrap',
            gap: '0.75rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-lg)'
          }}>
            <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Search */}
              <div style={{ position: 'relative', minWidth: '240px' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Search party name, mobile, address..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.45rem 0.75rem 0.45rem 2.2rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)',
                    fontSize: '0.8rem',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Status Filter */}
              <select
                value={directoryFilter}
                onChange={(e) => setDirectoryFilter(e.target.value)}
                style={{
                  padding: '0.45rem 0.75rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="ALL">All Customers ({data.allAccounts.length})</option>
                <option value="HAS_DATES">With Dates ({data.kpis.registeredDobCount + data.kpis.registeredAnniversaryCount})</option>
                <option value="MISSING_DATES">Missing Dates ({data.allAccounts.length - (data.kpis.registeredDobCount + data.kpis.registeredAnniversaryCount)})</option>
              </select>

              {/* Month Selector */}
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                style={{
                  padding: '0.45rem 0.75rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                {MONTH_OPTIONS.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <button
                onClick={handleExportDirectory}
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.45rem 0.85rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
              >
                <Download size={13} /> Export to CSV
              </button>

              <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                Showing <strong>{filteredDirectory.length}</strong> of {data.allAccounts.length} profiles
              </span>
            </div>
          </div>

          {/* Directory Table */}
          <div style={{
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            background: 'var(--bg-secondary)',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)' }}>Customer / Party</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)' }}>Mobile / Location</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 700, color: '#f59e0b' }}>🎂 Date of Birth</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'left', fontWeight: 700, color: '#ec4899' }}>💍 Anniversary</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700, color: 'var(--text-secondary)' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDirectory.slice(0, 100).map((acc) => {
                  const isEditing = editingRowId === acc.accountCode;

                  return (
                    <tr key={`dir_${acc.accountCode}`} className="ledger-row" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      {/* Customer Name */}
                      <td style={{ padding: '0.75rem 1rem' }}>
                        <div
                          onClick={() => openPartyLedger(acc.accountCode, acc.partyName)}
                          className="ledger-link"
                          style={{ fontWeight: 700, color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                        >
                          {acc.partyName}
                        </div>
                        {acc.parentGroup && (
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                            <span className="account-group-tag" style={{ fontSize: '0.65rem', padding: '0.1rem 0.4rem' }}>
                              {acc.parentGroup}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Mobile & Address */}
                      <td style={{ padding: '0.75rem 1rem' }}>
                        {acc.mobileNo ? (
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <Phone size={11} color="var(--accent-primary)" /> +91 {acc.mobileNo}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>—</span>
                        )}
                        {acc.address && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', maxWidth: '240px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>
                            <MapPin size={11} style={{ display: 'inline', marginRight: '3px' }} />
                            {acc.address}
                          </div>
                        )}
                      </td>

                      {/* DOB */}
                      <td style={{ padding: '0.75rem 1rem' }}>
                        {isEditing ? (
                          <input
                            type="date"
                            value={editDob}
                            onChange={(e) => setEditDob(e.target.value)}
                            style={{
                              padding: '0.3rem 0.5rem',
                              borderRadius: 'var(--radius-sm)',
                              background: 'var(--bg-primary)',
                              border: '1px solid #f59e0b',
                              color: 'var(--text-primary)',
                              fontSize: '0.76rem',
                              outline: 'none'
                            }}
                          />
                        ) : acc.dob ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.2rem 0.55rem',
                            borderRadius: '9999px',
                            background: 'rgba(245, 158, 11, 0.12)',
                            color: '#f59e0b',
                            fontWeight: 700,
                            fontSize: '0.76rem'
                          }}>
                            <Cake size={12} />
                            {acc.dob}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.74rem' }}>+ Not Set</span>
                        )}
                      </td>

                      {/* Anniversary */}
                      <td style={{ padding: '0.75rem 1rem' }}>
                        {isEditing ? (
                          <input
                            type="date"
                            value={editAnniv}
                            onChange={(e) => setEditAnniv(e.target.value)}
                            style={{
                              padding: '0.3rem 0.5rem',
                              borderRadius: 'var(--radius-sm)',
                              background: 'var(--bg-primary)',
                              border: '1px solid #ec4899',
                              color: 'var(--text-primary)',
                              fontSize: '0.76rem',
                              outline: 'none'
                            }}
                          />
                        ) : acc.anniversary ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.2rem 0.55rem',
                            borderRadius: '9999px',
                            background: 'rgba(236, 72, 153, 0.12)',
                            color: '#ec4899',
                            fontWeight: 700,
                            fontSize: '0.76rem'
                          }}>
                            <Heart size={12} />
                            {acc.anniversary}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.74rem' }}>+ Not Set</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                        {isEditing ? (
                          <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                            <button
                              onClick={() => handleSaveRowDates(acc)}
                              disabled={savingRow}
                              style={{
                                background: '#10b981',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 'var(--radius-sm)',
                                padding: '0.3rem 0.65rem',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              {savingRow ? 'Saving...' : 'Save'}
                            </button>
                            <button
                              onClick={() => setEditingRowId(null)}
                              style={{
                                background: 'transparent',
                                color: 'var(--text-tertiary)',
                                border: 'none',
                                cursor: 'pointer',
                                padding: '0.3rem'
                              }}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setEditingRowId(acc.accountCode);
                              setEditDob(acc.dob || '');
                              setEditAnniv(acc.anniversary || '');
                            }}
                            style={{
                              background: 'var(--bg-elevated)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '0.3rem 0.65rem',
                              color: 'var(--text-primary)',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem'
                            }}
                          >
                            <Edit3 size={12} /> Edit Dates
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredDirectory.length > 100 && (
              <div style={{ padding: '0.75rem 1rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.78rem', background: 'var(--bg-elevated)' }}>
                Showing top 100 profiles. Use the search box above to narrow down results.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 4: AUTOMATION & MESSAGE TEMPLATES
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'SETTINGS' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem', alignItems: 'flex-start' }}>
          {/* Left Column: Form & Template Editors */}
          <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Morning Scheduler Card */}
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              padding: '1.25rem 1.5rem',
              boxShadow: 'var(--shadow-sm)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--text-primary)' }}>
                  <Clock size={16} color="var(--accent-primary)" />
                  Automated Morning Occasion Greetings
                </h3>

                <input
                  type="checkbox"
                  className="custom-toggle"
                  checked={settingsForm.autoOccasionWishesEnabled}
                  onChange={(e) => setSettingsForm(prev => ({ ...prev, autoOccasionWishesEnabled: e.target.checked }))}
                />
              </div>

              <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: 0, lineHeight: 1.5 }}>
                When enabled, BusySync automatically scans for today's customer birthdays and wedding anniversaries every morning at <strong>09:30 AM</strong> and dispatches personalized WhatsApp greetings through the safe anti-ban queue.
              </p>
            </div>

            {/* Variable Tags Chip Bar */}
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              padding: '0.85rem 1.15rem'
            }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
                Click to Insert Variable Tag into Active Template:
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {VARIABLE_TAGS.map(t => (
                  <button
                    key={t.tag}
                    type="button"
                    onClick={() => handleInsertTag(t.tag)}
                    style={{
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.25rem 0.55rem',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      color: 'var(--accent-primary)',
                      cursor: 'pointer',
                      fontFamily: 'monospace'
                    }}
                    title={t.desc}
                  >
                    {t.tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Birthday Template Card */}
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              padding: '1.25rem 1.5rem',
              boxShadow: 'var(--shadow-sm)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Cake size={15} /> Birthday Greeting WhatsApp Template
                </h4>
                <button
                  type="button"
                  onClick={() => setPreviewTab('BIRTHDAY')}
                  style={{
                    background: previewTab === 'BIRTHDAY' ? 'rgba(245,158,11,0.15)' : 'transparent',
                    border: '1px solid #f59e0b44',
                    color: '#f59e0b',
                    padding: '0.2rem 0.55rem',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {previewTab === 'BIRTHDAY' ? '✓ Previewing' : 'Show in Preview'}
                </button>
              </div>

              <textarea
                ref={birthdayTextareaRef}
                rows={5}
                value={settingsForm.birthdayTemplate}
                onFocus={() => setPreviewTab('BIRTHDAY')}
                onChange={(e) => setSettingsForm(prev => ({ ...prev, birthdayTemplate: e.target.value }))}
                placeholder="Enter personalized birthday message..."
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.84rem',
                  lineHeight: 1.5,
                  outline: 'none',
                  fontFamily: 'inherit',
                  resize: 'vertical'
                }}
              />
            </div>

            {/* Anniversary Template Card */}
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              padding: '1.25rem 1.5rem',
              boxShadow: 'var(--shadow-sm)'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: '#ec4899', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Heart size={15} /> Wedding Anniversary WhatsApp Template
                </h4>
                <button
                  type="button"
                  onClick={() => setPreviewTab('ANNIVERSARY')}
                  style={{
                    background: previewTab === 'ANNIVERSARY' ? 'rgba(236,72,153,0.15)' : 'transparent',
                    border: '1px solid #ec489944',
                    color: '#ec4899',
                    padding: '0.2rem 0.55rem',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {previewTab === 'ANNIVERSARY' ? '✓ Previewing' : 'Show in Preview'}
                </button>
              </div>

              <textarea
                ref={anniversaryTextareaRef}
                rows={5}
                value={settingsForm.anniversaryTemplate}
                onFocus={() => setPreviewTab('ANNIVERSARY')}
                onChange={(e) => setSettingsForm(prev => ({ ...prev, anniversaryTemplate: e.target.value }))}
                placeholder="Enter personalized anniversary message..."
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.84rem',
                  lineHeight: 1.5,
                  outline: 'none',
                  fontFamily: 'inherit',
                  resize: 'vertical'
                }}
              />
            </div>

            {/* Save Button */}
            <button
              type="submit"
              disabled={savingSettings}
              className="wa-action-btn-green"
              style={{
                alignSelf: 'flex-start',
                padding: '0.65rem 1.5rem',
                fontSize: '0.88rem'
              }}
            >
              <Save size={15} />
              {savingSettings ? 'Saving Settings...' : 'Save Settings & Templates'}
            </button>
          </form>

          {/* Right Column: Live WhatsApp Chat Bubble Preview */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-xl)',
            padding: '1.5rem',
            position: 'sticky',
            top: '1rem',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <MessageSquare size={16} color="#10b981" />
                Live WhatsApp Greeting Preview
              </h4>

              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => setPreviewTab('BIRTHDAY')}
                  style={{
                    padding: '0.25rem 0.6rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid',
                    borderColor: previewTab === 'BIRTHDAY' ? '#f59e0b' : 'var(--border-subtle)',
                    background: previewTab === 'BIRTHDAY' ? 'rgba(245,158,11,0.15)' : 'transparent',
                    color: previewTab === 'BIRTHDAY' ? '#f59e0b' : 'var(--text-secondary)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  🎂 Birthday
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewTab('ANNIVERSARY')}
                  style={{
                    padding: '0.25rem 0.6rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid',
                    borderColor: previewTab === 'ANNIVERSARY' ? '#ec4899' : 'var(--border-subtle)',
                    background: previewTab === 'ANNIVERSARY' ? 'rgba(236,72,153,0.15)' : 'transparent',
                    color: previewTab === 'ANNIVERSARY' ? '#ec4899' : 'var(--text-secondary)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  💍 Anniversary
                </button>
              </div>
            </div>

            {/* WhatsApp Chat Device Mockup Container */}
            <div style={{
              background: '#0b141a',
              borderRadius: 'var(--radius-lg)',
              overflow: 'hidden',
              boxShadow: '0 8px 30px rgba(0, 0, 0, 0.4)',
              border: '1px solid rgba(255, 255, 255, 0.1)'
            }}>
              {/* WhatsApp Header Bar */}
              <div style={{
                background: '#202c33',
                padding: '0.65rem 0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
              }}>
                <div style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: '#25D366',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff'
                }}>
                  <Smile size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#e9edef' }}>
                    Krushak Agro Centre
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#8696a0' }}>
                    BusySync Automated Bot
                  </div>
                </div>
              </div>

              {/* Chat Bubble Canvas */}
              <div style={{
                padding: '1.25rem 1rem',
                minHeight: '220px',
                backgroundImage: 'radial-gradient(#1f2c34 1px, transparent 1px)',
                backgroundSize: '16px 16px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-start'
              }}>
                <div style={{
                  maxWidth: '90%',
                  background: '#005c4b',
                  color: '#e9edef',
                  borderRadius: '8px 0px 8px 8px',
                  padding: '0.65rem 0.85rem',
                  fontSize: '0.82rem',
                  lineHeight: 1.5,
                  alignSelf: 'flex-end',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
                  position: 'relative'
                }}>
                  <div style={{ whiteSpace: 'pre-wrap' }}>
                    {renderSimulatedMessage(
                      previewTab === 'BIRTHDAY' ? settingsForm.birthdayTemplate : settingsForm.anniversaryTemplate
                    )}
                  </div>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    gap: '0.25rem',
                    fontSize: '0.64rem',
                    color: '#8696a0',
                    marginTop: '0.35rem'
                  }}>
                    <span>09:30 AM</span>
                    <span style={{ color: '#53bdeb' }}>✓✓</span>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.85rem', lineHeight: 1.4 }}>
              💡 <strong>Pro-Tip:</strong> WhatsApp messages are dispatched with random jitter delays (15–30s) to safeguard your sender phone number against automated spam flags.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

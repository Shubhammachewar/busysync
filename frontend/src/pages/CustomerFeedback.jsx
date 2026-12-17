/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { 
  Star, 
  MessageSquare, 
  Send, 
  Settings, 
  CheckCircle2, 
  
  ExternalLink, 
  RefreshCw, 
  Search, 
  Sparkles, 
  Sliders, 
  Eye, 
  ThumbsUp, 
  Smile, 
  X 
} from 'lucide-react';

const CustomerFeedback = () => {
  const { selectedCompany } = useAuth();
  const [activeTab, setActiveTab] = useState('logs'); // 'logs' | 'settings' | 'preview'
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState([]);
  const [metrics, setMetrics] = useState({
    totalSent: 0,
    totalRated: 0,
    positiveReviews: 0,
    googleLinksSent: 0,
    averageRating: 5.0,
    responseRate: 0,
    positiveRate: 0,
    starCounts: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }
  });

  const [settings, setSettings] = useState({
    isEnabled: true,
    delayHours: 24,
    googleReviewLink: '',
    shopName: '',
    minInvoiceAmount: 0,
    cooldownDays: 30,
    feedbackPromptTemplate: "Namaste {{customerName}} ji 🙏\n\nThank you for shopping with *{{shopName}}* on {{voucherDate}} (Bill #{{voucherNo}}).\n\nHow was your experience today? Please reply with a rating from *1 to 5*:\n\n⭐ 5 - Excellent\n⭐ 4 - Good\n⭐ 3 - Average\n⭐ 2 - Below Average\n⭐ 1 - Poor\n\nYour feedback helps us serve you better!",
    positiveReplyTemplate: "Thank you so much for the {{rating}}⭐ rating, {{customerName}} ji! ⭐\n\nCould you please take 10 seconds to share your kind review on our official Google Profile? It helps our local business tremendously:\n\n👉 {{googleReviewLink}}\n\nThank you for supporting *{{shopName}}*!",
    negativeReplyTemplate: "Thank you for your honest feedback, {{customerName}} ji. We are sorry your experience wasn't 5-star. Our store manager has been notified and will look into this immediately to serve you better."
  });

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [ratingFilter, setRatingFilter] = useState('ALL');
  
  // Instant Send Modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualForm, setManualForm] = useState({ mobileNo: '', customerName: '', voucherNo: '' });
  const [_sendingManual, _setSendingManual] = useState(false);

  const fetchSettingsAndMetrics = async () => {
    try {
      setLoading(true);
      const host = window.location.hostname;
      const res = await fetch(`/api/crm/google-reviews/settings`);
      if (res.ok) {
        const data = await res.json();
        if (data.setting) {
          setSettings(prev => ({ ...prev, ...data.setting }));
        }
        if (data.metrics) {
          setMetrics(data.metrics);
        }
      }
    } catch (err) {
      console.error('Failed to load review settings:', err);
    } finally {
      setLoading(false);
    }
  };

  async function fetchLogs() {
    try {
      const host = window.location.hostname;
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (ratingFilter !== 'ALL') params.append('rating', ratingFilter);
      if (searchQuery) params.append('search', searchQuery);

      const res = await fetch(`/api/crm/google-reviews/logs?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.items || []);
      }
    } catch (err) {
      console.error('Failed to load feedback logs:', err);
    }
  };

  useEffect(() => {
    fetchSettingsAndMetrics();
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, ratingFilter, searchQuery]);

  const handleSaveSettings = async () => {
    try {
      setSaving(true);
      const host = window.location.hostname;
      const res = await fetch(`/api/crm/google-reviews/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      if (res.ok) {
        toast.success('Google Review & Customer Feedback settings saved successfully!');
        fetchSettingsAndMetrics();
      } else {
        toast.error('Failed to save settings');
      }
    } catch (err) {
      toast.error('Error saving settings: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSendInstant = async (id = null, mobileNo = null, customerName = null, voucherNo = null) => {
    try {
      const host = window.location.hostname;
      const res = await fetch(`/api/crm/google-reviews/send-now`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, mobileNo, customerName, voucherNo })
      });
      if (res.ok) {
        toast.success('Feedback request dispatched successfully via WhatsApp!');
        fetchLogs();
        fetchSettingsAndMetrics();
        setShowManualModal(false);
      } else {
        const errData = await res.json();
        toast.error('Failed: ' + (errData.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error sending prompt: ' + err.message);
    }
  };

  const handleCancelScheduled = async (id) => {
    if (!window.confirm('Cancel this scheduled feedback request?')) return;
    try {
      const host = window.location.hostname;
      const res = await fetch(`/api/crm/google-reviews/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      if (res.ok) {
        fetchLogs();
      }
    } catch (err) {
      toast.error('Error cancelling: ' + err.message);
    }
  };

  return (
    <div className="dashboard-container" style={{ padding: '1.5rem', maxWidth: '1400px', margin: '0 auto' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--text-primary)' }}>
            <Star size={28} color="#f59e0b" fill="#f59e0b" />
            Automated Google Reviews &amp; Feedback Collector
          </h1>
          <p style={{ margin: '0.35rem 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.875rem' }}>
            Automatically requests 1-5⭐ customer ratings post-sale and converts happy buyers into 5-star Google Business reviews.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            onClick={() => { fetchSettingsAndMetrics(); fetchLogs(); }}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.55rem 0.95rem' }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
          </button>

          <button
            onClick={() => setShowManualModal(true)}
            style={{
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              border: 'none',
              borderRadius: '8px',
              padding: '0.55rem 1.1rem',
              color: '#ffffff',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              boxShadow: '0 4px 14px rgba(245, 158, 11, 0.35)'
            }}
          >
            <Send size={15} /> Send Review Prompt Now
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem', marginBottom: '1.75rem' }}>
        
        {/* Average Rating Card */}
        <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', borderLeft: '4px solid #f59e0b' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(245, 158, 11, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Star size={24} color="#f59e0b" fill="#f59e0b" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Store Rating Score</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'baseline', gap: '0.3rem' }}>
              {metrics.averageRating || '5.0'}
              <span style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', fontWeight: 500 }}>/ 5.0</span>
            </div>
            <div style={{ fontSize: '0.725rem', color: '#10b981', fontWeight: 600 }}>
              Based on {metrics.totalRated} verified customer ratings
            </div>
          </div>
        </div>

        {/* Response Rate Card */}
        <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', borderLeft: '4px solid #10b981' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ThumbsUp size={24} color="#10b981" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Feedback Response Rate</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              {metrics.responseRate}%
            </div>
            <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)' }}>
              {metrics.totalRated} replied of {metrics.totalSent} prompts sent
            </div>
          </div>
        </div>

        {/* Positive Review Rate */}
        <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', borderLeft: '4px solid #3b82f6' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Smile size={24} color="#3b82f6" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Happy Customer Rate</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              {metrics.positiveRate}%
            </div>
            <div style={{ fontSize: '0.725rem', color: '#3b82f6', fontWeight: 600 }}>
              {metrics.positiveReviews} ratings with 4⭐ or 5⭐
            </div>
          </div>
        </div>

        {/* Google Reviews Generated */}
        <div className="glass-panel" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem', borderLeft: '4px solid #8b5cf6' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(139, 92, 246, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Sparkles size={24} color="#8b5cf6" />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Google Reviews Channeled</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              {metrics.googleLinksSent}
            </div>
            <div style={{ fontSize: '0.725rem', color: '#8b5cf6', fontWeight: 600 }}>
              Direct Google Profile links delivered
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--border-subtle)', marginBottom: '1.5rem' }}>
        <button
          onClick={() => setActiveTab('logs')}
          style={{
            padding: '0.75rem 1.25rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'logs' ? '2px solid var(--accent-primary)' : '2px solid transparent',
            color: activeTab === 'logs' ? 'var(--accent-primary)' : 'var(--text-tertiary)',
            fontWeight: 700,
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <MessageSquare size={16} /> Customer Ratings &amp; Reviews Log
        </button>

        <button
          onClick={() => setActiveTab('settings')}
          style={{
            padding: '0.75rem 1.25rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'settings' ? '2px solid var(--accent-primary)' : '2px solid transparent',
            color: activeTab === 'settings' ? 'var(--accent-primary)' : 'var(--text-tertiary)',
            fontWeight: 700,
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <Settings size={16} /> Google Review URL &amp; Automation Rules
        </button>

        <button
          onClick={() => setActiveTab('preview')}
          style={{
            padding: '0.75rem 1.25rem',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'preview' ? '2px solid var(--accent-primary)' : '2px solid transparent',
            color: activeTab === 'preview' ? 'var(--accent-primary)' : 'var(--text-tertiary)',
            fontWeight: 700,
            fontSize: '0.9rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}
        >
          <Eye size={16} /> WhatsApp Live Conversation Preview
        </button>
      </div>

      {/* Tab 1: Logs & Ratings */}
      {activeTab === 'logs' && (
        <div className="content-card" style={{ padding: '1.5rem' }}>
          {/* Filters Bar */}
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                placeholder="Search by customer name, phone, or invoice..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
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
                value={ratingFilter}
                onChange={(e) => setRatingFilter(e.target.value)}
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
                <option value="ALL">⭐ All Ratings</option>
                <option value="5">⭐⭐⭐⭐⭐ 5 Stars Only</option>
                <option value="4">⭐⭐⭐⭐ 4 Stars Only</option>
                <option value="3">⭐⭐⭐ 3 Stars Only</option>
                <option value="2">⭐⭐ 2 Stars Only</option>
                <option value="1">⭐ 1 Star Only</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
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
                <option value="ALL">All Statuses</option>
                <option value="RATED">⭐ Rated / Completed</option>
                <option value="SENT">📨 Sent (Awaiting Reply)</option>
                <option value="SCHEDULED">⏰ Scheduled (24h Delay)</option>
                <option value="CANCELLED">❌ Cancelled</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.75rem 1rem' }}>Customer / Contact</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Invoice / Bill</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Status</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Customer Rating</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Feedback / Reply</th>
                  <th style={{ padding: '0.75rem 1rem' }}>Google Profile Link</th>
                  <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-tertiary)' }}>
                      <Star size={36} style={{ margin: '0 auto 0.5rem auto', display: 'block', opacity: 0.3 }} />
                      No feedback logs found. When POS invoices are sent via WhatsApp, review prompts will automatically appear here.
                    </td>
                  </tr>
                ) : (
                  logs.map((item) => (
                    <tr key={item.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{item.customerName || 'Valued Customer'}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{item.mobileNo}</div>
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>#{item.voucherNo || 'POS-Bill'}</div>
                        {item.voucherAmount > 0 && (
                          <div style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 600 }}>₹{item.voucherAmount}</div>
                        )}
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        {item.status === 'RATED' && (
                          <span style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', padding: '0.2rem 0.55rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700 }}>
                            ⭐ RATED
                          </span>
                        )}
                        {item.status === 'SENT' && (
                          <span style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', padding: '0.2rem 0.55rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                            📨 SENT
                          </span>
                        )}
                        {item.status === 'SCHEDULED' && (
                          <span style={{ background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', padding: '0.2rem 0.55rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600 }}>
                            ⏰ SCHEDULED ({new Date(item.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                          </span>
                        )}
                        {item.status === 'CANCELLED' && (
                          <span style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', padding: '0.2rem 0.55rem', borderRadius: '4px', fontSize: '0.75rem' }}>
                            CANCELLED
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        {item.rating ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                            {[1, 2, 3, 4, 5].map(st => (
                              <Star
                                key={st}
                                size={15}
                                color={st <= item.rating ? '#f59e0b' : 'rgba(255,255,255,0.2)'}
                                fill={st <= item.rating ? '#f59e0b' : 'transparent'}
                              />
                            ))}
                            <span style={{ fontWeight: 800, marginLeft: '0.3rem', color: item.rating >= 4 ? '#10b981' : '#f59e0b' }}>
                              ({item.rating}★)
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>Awaiting reply</span>
                        )}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', maxWidth: '240px' }}>
                        {item.feedbackComment ? (
                          <div style={{ color: 'var(--text-primary)', fontStyle: 'italic', fontSize: '0.8rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            "{item.feedbackComment}"
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>—</span>
                        )}
                      </td>

                      <td style={{ padding: '0.85rem 1rem' }}>
                        {item.googleReviewSent ? (
                          <span style={{ color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.3rem', fontWeight: 600, fontSize: '0.78rem' }}>
                            <CheckCircle2 size={14} /> Link Sent
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.75rem' }}>—</span>
                        )}
                      </td>

                      <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                          {item.status === 'SCHEDULED' && (
                            <>
                              <button
                                onClick={() => handleSendInstant(item.id)}
                                title="Send Now"
                                style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', background: '#10b981', color: '#fff', border: 'none', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600 }}
                              >
                                Send Now
                              </button>
                              <button
                                onClick={() => handleCancelScheduled(item.id)}
                                title="Cancel"
                                style={{ padding: '0.3rem 0.5rem', borderRadius: '4px', background: 'rgba(239,68,68,0.2)', color: '#ef4444', border: 'none', cursor: 'pointer', fontSize: '0.75rem' }}
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {item.status === 'SENT' && (
                            <button
                              onClick={() => handleSendInstant(item.id)}
                              title="Re-send Prompt"
                              style={{ padding: '0.3rem 0.6rem', borderRadius: '4px', background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: 'var(--border-subtle)', cursor: 'pointer', fontSize: '0.75rem' }}
                            >
                              Re-send
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Settings & Automation Rules */}
      {activeTab === 'settings' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
          
          {/* Main Config Panel */}
          <div className="content-card" style={{ padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Sliders size={18} color="var(--accent-primary)" />
              Automation Engine Rules
            </h3>

            {/* Global Enable Toggle */}
            <div style={{ padding: '1rem', background: 'var(--glass-bg-subtle)', borderRadius: '8px', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.9rem' }}>Automated Review Collection</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Automatically schedule feedback messages post-sale invoice generation</div>
              </div>
              <input
                type="checkbox"
                checked={settings.isEnabled}
                onChange={(e) => setSettings({ ...settings, isEnabled: e.target.checked })}
                style={{ width: '18px', height: '18px', accentColor: '#10b981', cursor: 'pointer' }}
              />
            </div>

            {/* Google Business Profile URL */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                ⭐ Official Google Business Review Link
              </label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text"
                  placeholder="https://g.page/r/your-shop-id/review or https://search.google.com/local/writereview?placeid=..."
                  value={settings.googleReviewLink}
                  onChange={(e) => setSettings({ ...settings, googleReviewLink: e.target.value })}
                  style={{
                    flex: 1,
                    padding: '0.55rem 0.75rem',
                    borderRadius: '6px',
                    background: 'var(--bg-primary)',
                    border: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
                {settings.googleReviewLink && (
                  <a
                    href={settings.googleReviewLink}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '0.55rem 0.85rem',
                      background: 'rgba(59, 130, 246, 0.15)',
                      color: '#3b82f6',
                      borderRadius: '6px',
                      textDecoration: 'none',
                      fontSize: '0.8rem',
                      fontWeight: 600
                    }}
                  >
                    Test <ExternalLink size={13} />
                  </a>
                )}
              </div>
              <div style={{ fontSize: '0.725rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
                Customers rating 4⭐ or 5⭐ will automatically be given this direct link to submit their review on Google.
              </div>
            </div>

            {/* Shop Display Name */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
                🏪 Shop Display Name
              </label>
              <input
                type="text"
                value={settings.shopName}
                onChange={(e) => setSettings({ ...settings, shopName: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  background: 'var(--bg-primary)',
                  border: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem'
                }}
              />
            </div>

            {/* Delay & Thresholds Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.785rem', color: 'var(--text-tertiary)', marginBottom: '0.3rem' }}>
                  ⏰ Delay After Sale (Hours)
                </label>
                <input
                  type="number"
                  value={settings.delayHours}
                  onChange={(e) => setSettings({ ...settings, delayHours: Number(e.target.value) })}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.785rem', color: 'var(--text-tertiary)', marginBottom: '0.3rem' }}>
                  💰 Min Invoice Amount (₹)
                </label>
                <input
                  type="number"
                  value={settings.minInvoiceAmount}
                  onChange={(e) => setSettings({ ...settings, minInvoiceAmount: Number(e.target.value) })}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.785rem', color: 'var(--text-tertiary)', marginBottom: '0.3rem' }}>
                  🛡️ Cooldown Buffer (Days)
                </label>
                <input
                  type="number"
                  value={settings.cooldownDays}
                  onChange={(e) => setSettings({ ...settings, cooldownDays: Number(e.target.value) })}
                  style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
                />
              </div>
            </div>

            <button
              onClick={handleSaveSettings}
              disabled={saving}
              style={{
                width: '100%',
                padding: '0.75rem',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.9rem',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
              }}
            >
              {saving ? 'Saving Settings...' : '💾 Save Google Review & Feedback Settings'}
            </button>
          </div>

          {/* Message Template Customizer */}
          <div className="content-card" style={{ padding: '1.5rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <MessageSquare size={18} color="#8b5cf6" />
              Customizable WhatsApp Response Templates
            </h3>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                1. Initial Feedback Rating Prompt
              </label>
              <textarea
                rows="6"
                value={settings.feedbackPromptTemplate}
                onChange={(e) => setSettings({ ...settings, feedbackPromptTemplate: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.65rem',
                  borderRadius: '6px',
                  background: 'var(--bg-primary)',
                  border: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontFamily: 'monospace'
                }}
              />
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 700, color: '#10b981', marginBottom: '0.35rem' }}>
                2. Positive Rating (4⭐ &amp; 5⭐) Google Review Prompt
              </label>
              <textarea
                rows="5"
                value={settings.positiveReplyTemplate}
                onChange={(e) => setSettings({ ...settings, positiveReplyTemplate: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.65rem',
                  borderRadius: '6px',
                  background: 'var(--bg-primary)',
                  border: '1px solid rgba(16,185,129,0.3)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontFamily: 'monospace'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.825rem', fontWeight: 700, color: '#f59e0b', marginBottom: '0.35rem' }}>
                3. Low Rating (1-3⭐) Private Resolution Message
              </label>
              <textarea
                rows="4"
                value={settings.negativeReplyTemplate}
                onChange={(e) => setSettings({ ...settings, negativeReplyTemplate: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.65rem',
                  borderRadius: '6px',
                  background: 'var(--bg-primary)',
                  border: '1px solid rgba(245,158,11,0.3)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontFamily: 'monospace'
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Live Conversation Preview */}
      {activeTab === 'preview' && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ width: '100%', maxWidth: '480px', background: '#0b141a', borderRadius: '18px', padding: '1.5rem', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
              <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800 }}>
                SK
              </div>
              <div>
                <div style={{ color: '#e9edef', fontWeight: 700, fontSize: '0.9rem' }}>{settings.shopName || selectedCompany?.name || 'Enterprise Store'}</div>
                <div style={{ color: '#8696a0', fontSize: '0.725rem' }}>WhatsApp Business Official</div>
              </div>
            </div>

            {/* Outgoing Prompt */}
            <div style={{ background: '#005c4b', color: '#e9edef', padding: '0.85rem', borderRadius: '8px 8px 0 8px', marginBottom: '0.85rem', fontSize: '0.825rem', whiteSpace: 'pre-line' }}>
              {settings.feedbackPromptTemplate
                ?.replace('{{customerName}}', 'Ramesh Patil')
                ?.replace('{{shopName}}', settings.shopName || selectedCompany?.name || 'Enterprise Store')
                ?.replace('{{voucherDate}}', new Date().toLocaleDateString('en-IN'))
                ?.replace('{{voucherNo}}', 'POS-8921')}
            </div>

            {/* Customer Reply */}
            <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: '0.85rem' }}>
              <div style={{ background: '#202c33', color: '#e9edef', padding: '0.65rem 0.95rem', borderRadius: '8px 8px 8px 0', fontSize: '0.85rem', fontWeight: 700 }}>
                5 ⭐
              </div>
            </div>

            {/* Bot Automated Positive Google Review Reply */}
            <div style={{ background: '#005c4b', color: '#e9edef', padding: '0.85rem', borderRadius: '8px 8px 0 8px', fontSize: '0.825rem', whiteSpace: 'pre-line' }}>
              {settings.positiveReplyTemplate
                ?.replace('{{customerName}}', 'Ramesh Patil')
                ?.replace('{{rating}}', '5')
                ?.replace('{{shopName}}', settings.shopName || selectedCompany?.name || 'Enterprise Store')
                ?.replace('{{googleReviewLink}}', settings.googleReviewLink || 'https://g.page/r/your-shop/review')}
            </div>
          </div>
        </div>
      )}

      {/* Manual Instant Send Modal */}
      {showManualModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1rem' }}>
          <div className="glass-panel" style={{ width: '100%', maxWidth: '440px', padding: '1.75rem', background: 'var(--bg-secondary)', borderRadius: '14px' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Send size={18} color="#f59e0b" />
                Dispatch Instant Review Prompt
              </h3>
              <button
                onClick={() => setShowManualModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Customer Mobile Number *</label>
              <input
                type="text"
                placeholder="e.g. 9876543210"
                value={manualForm.mobileNo}
                onChange={(e) => setManualForm({ ...manualForm, mobileNo: e.target.value })}
                style={{ width: '100%', padding: '0.55rem', borderRadius: '6px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Customer Name (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Ramesh Patil"
                value={manualForm.customerName}
                onChange={(e) => setManualForm({ ...manualForm, customerName: e.target.value })}
                style={{ width: '100%', padding: '0.55rem', borderRadius: '6px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>Invoice / Bill No (Optional)</label>
              <input
                type="text"
                placeholder="e.g. POS-1024"
                value={manualForm.voucherNo}
                onChange={(e) => setManualForm({ ...manualForm, voucherNo: e.target.value })}
                style={{ width: '100%', padding: '0.55rem', borderRadius: '6px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                onClick={() => setShowManualModal(false)}
                style={{ flex: 1, padding: '0.65rem', borderRadius: '6px', background: 'var(--bg-primary)', border: 'var(--border-subtle)', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={() => handleSendInstant(null, manualForm.mobileNo, manualForm.customerName, manualForm.voucherNo)}
                disabled={!manualForm.mobileNo}
                style={{
                  flex: 1,
                  padding: '0.65rem',
                  borderRadius: '6px',
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                  color: '#fff',
                  border: 'none',
                  fontWeight: 700,
                  cursor: manualForm.mobileNo ? 'pointer' : 'not-allowed'
                }}
              >
                Send via WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerFeedback;

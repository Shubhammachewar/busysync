import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import {
  AlertCircle, Send, CheckCircle2, RefreshCw, FileText, 
  Building2, Phone, MessageSquare, Clock, Download, 
  Terminal, ChevronDown, ChevronUp, Copy, Check, RotateCcw, 
  Bug, Sparkles, AlertTriangle, ShieldCheck, User, Zap, Globe, Layers
} from 'lucide-react';
import { getSupportPhone, getSupportWhatsAppUrl } from '../config/appDefaults';

const DeveloperFeedbackModule = () => {
  // Config state
  const [devConfig, setDevConfig] = useState({
    developerPhone: getSupportPhone(),
    companyName: 'BusySync Business',
    companyCode: '',
    whatsappStatus: 'INITIALIZING',
    activeBaseUrl: '',
    tunnelRunning: false
  });
  const [editingDevPhone, setEditingDevPhone] = useState(false);
  const [tempDevPhone, setTempDevPhone] = useState(getSupportPhone());
  const [savingConfig, setSavingConfig] = useState(false);

  // Form state
  const [category, setCategory] = useState('BUG_REPORT');
  const [location, setLocation] = useState('Busy ERP Sync Engine');
  const [customLocation, setCustomLocation] = useState('');
  const [message, setMessage] = useState('');
  const [senderName, setSenderName] = useState('Admin');
  const [senderPhone, setSenderPhone] = useState('');
  const [includeLogs, setIncludeLogs] = useState(true);

  // Live errors state
  const [liveErrors, setLiveErrors] = useState([]);
  const [loadingErrors, setLoadingErrors] = useState(false);
  const [showErrorDrawer, setShowErrorDrawer] = useState(false);

  // History state
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [quickSending, setQuickSending] = useState(false);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  useEffect(() => {
    fetchConfig();
    fetchRecentErrors();
    fetchHistory();
  }, []);

  const fetchConfig = async () => {
    try {
      const res = await fetch('/api/dashboards/settings/feedback/config', {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setDevConfig(data);
        setTempDevPhone(data.developerPhone || getSupportPhone());
      }
    } catch (err) {
      console.error('Failed to load feedback config:', err);
    }
  };

  const handleSaveDevPhone = async () => {
    if (!tempDevPhone || !tempDevPhone.trim()) {
      toast.error('Please enter a valid developer WhatsApp number.');
      return;
    }
    setSavingConfig(true);
    try {
      const res = await fetch('/api/dashboards/settings/feedback/config', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ developerPhone: tempDevPhone.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDevConfig(prev => ({ ...prev, developerPhone: data.developerPhone }));
        setEditingDevPhone(false);
        toast.success(`Developer WhatsApp number updated to ${data.developerPhone}!`);
      } else {
        toast.error(data.error || 'Failed to save developer phone');
      }
    } catch (err) {
      toast.error('Error saving developer phone: ' + err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const fetchRecentErrors = async () => {
    setLoadingErrors(true);
    try {
      const res = await fetch('/api/dashboards/settings/feedback/recent-errors', {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setLiveErrors(Array.isArray(data.errors) ? data.errors : []);
      }
    } catch (err) {
      console.error('Failed to load recent errors:', err);
    } finally {
      setLoadingErrors(false);
    }
  };

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch('/api/dashboards/settings/feedback/history', {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setHistory(Array.isArray(data.history) ? data.history : []);
      }
    } catch (err) {
      console.error('Failed to load feedback history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    const finalLocation = location === 'OTHER' ? (customLocation.trim() || 'Other Module') : location;
    if (!message.trim() && !includeLogs) {
      toast.error('Please enter feedback details or check "Attach latest system error logs".');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        developerPhone: devConfig.developerPhone,
        category,
        location: finalLocation,
        message: message.trim(),
        senderName: senderName.trim(),
        senderPhone: senderPhone.trim(),
        includeLogs
      };

      const res = await fetch('/api/dashboards/settings/feedback/submit', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success(data.message || 'Report and .txt log file sent to developer via WhatsApp!');
        setMessage('');
        fetchHistory();
        fetchRecentErrors();
      } else {
        toast.error(data.errorMessage || data.message || 'Failed to dispatch report to WhatsApp');
        fetchHistory();
      }
    } catch (err) {
      toast.error('Submission error: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickSendLiveErrors = async () => {
    setQuickSending(true);
    try {
      const payload = {
        developerPhone: devConfig.developerPhone,
        category: 'CRITICAL_ERROR',
        location: 'System Diagnostics & Live Log Buffer',
        message: 'Quick diagnostic snapshot: Automated capture of live system errors and environment telemetry.',
        senderName: senderName || 'Admin',
        senderPhone: senderPhone || '',
        includeLogs: true
      };

      const res = await fetch('/api/dashboards/settings/feedback/submit', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success('⚡ Live system errors wrapped into .txt file and sent to developer via WhatsApp!');
        fetchHistory();
      } else {
        toast.error(data.errorMessage || 'Failed to dispatch quick error report');
      }
    } catch (err) {
      toast.error('Quick send error: ' + err.message);
    } finally {
      setQuickSending(false);
    }
  };

  const handleResend = async (id) => {
    try {
      toast.loading('Re-dispatching report to developer WhatsApp...', { id: 'resend-toast' });
      const res = await fetch(`/api/dashboards/settings/feedback/resend/${id}`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Report re-sent successfully!', { id: 'resend-toast' });
        fetchHistory();
      } else {
        toast.error(data.error || 'Failed to re-send', { id: 'resend-toast' });
      }
    } catch (err) {
      toast.error('Re-send error: ' + err.message, { id: 'resend-toast' });
    }
  };

  const handleDownloadLog = (id, fileName) => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    window.open(`/api/dashboards/settings/feedback/download/${id}${token ? `?token=${token}` : ''}`, '_blank');
  };

  const formatTime = (isoString) => {
    if (!isoString) return 'Just now';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) + ', ' + d.toLocaleDateString('en-IN');
    } catch (_) {
      return isoString;
    }
  };

  const isConnected = devConfig.whatsappStatus === 'CONNECTED';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', animation: 'fadeIn 0.3s ease' }}>
      
      {/* ── TOP BANNER & DEVELOPER WHATSAPP SETTINGS ── */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(59, 130, 246, 0.08) 100%)',
        border: '1px solid rgba(239, 68, 68, 0.25)',
        borderRadius: '1rem',
        padding: '1.4rem 1.6rem',
        boxShadow: '0 8px 30px rgba(0,0,0,0.15)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1.25rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}>
          <div style={{
            width: '46px',
            height: '46px',
            borderRadius: '0.75rem',
            background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 4px 14px rgba(239, 68, 68, 0.4)'
          }}>
            <Bug size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Developer Feedback &amp; Instant Error Dispatch
              </h3>
              <span style={{
                fontSize: '0.72rem',
                padding: '0.2rem 0.6rem',
                borderRadius: '999px',
                fontWeight: 700,
                background: isConnected ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                color: isConnected ? '#10b981' : '#ef4444',
                border: `1px solid ${isConnected ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}>
                <span style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: isConnected ? '#10b981' : '#ef4444'
                }} />
                WhatsApp: {isConnected ? 'CONNECTED' : 'STANDBY / OFFLINE'}
              </span>

              {devConfig.activeBaseUrl && (
                <span style={{
                  fontSize: '0.72rem',
                  padding: '0.2rem 0.65rem',
                  borderRadius: '999px',
                  fontWeight: 700,
                  background: devConfig.tunnelRunning ? 'rgba(56, 189, 248, 0.15)' : 'rgba(100, 116, 139, 0.15)',
                  color: devConfig.tunnelRunning ? '#38bdf8' : '#94a3b8',
                  border: `1px solid ${devConfig.tunnelRunning ? 'rgba(56, 189, 248, 0.35)' : 'rgba(100, 116, 139, 0.3)'}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }} title="Live Public Tunnel Base Link attached to developer feedback reports">
                  <Globe size={11} />
                  <span>Active Link: {devConfig.activeBaseUrl.replace(/^https?:\/\//, '')}</span>
                </span>
              )}
            </div>
            <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Any error or manual feedback will be automatically compiled into a clean <strong>.txt</strong> diagnostic file alongside company name, software environment, and where the error happened, and dispatched directly to the developer's WhatsApp.
            </p>
          </div>
        </div>

        {/* Developer WhatsApp Target Pill */}
        <div style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '0.85rem',
          padding: '0.75rem 1rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.4rem',
          minWidth: '240px'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Developer WhatsApp
            </span>
            {!editingDevPhone ? (
              <button
                type="button"
                onClick={() => setEditingDevPhone(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--accent-primary)',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  padding: 0
                }}
              >
                Change
              </button>
            ) : null}
          </div>

          {!editingDevPhone ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Phone size={16} color="#10b981" />
              <span style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                {devConfig.developerPhone || 'Not configured'}
              </span>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <input
                type="text"
                value={tempDevPhone}
                onChange={(e) => setTempDevPhone(e.target.value)}
                placeholder="10-digit mobile"
                style={{
                  width: '120px',
                  padding: '0.35rem 0.5rem',
                  borderRadius: '0.4rem',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontFamily: 'monospace'
                }}
              />
              <button
                type="button"
                onClick={handleSaveDevPhone}
                disabled={savingConfig}
                style={{
                  padding: '0.35rem 0.65rem',
                  borderRadius: '0.4rem',
                  border: 'none',
                  background: 'var(--accent-primary)',
                  color: '#fff',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => { setEditingDevPhone(false); setTempDevPhone(devConfig.developerPhone); }}
                style={{
                  padding: '0.35rem 0.5rem',
                  borderRadius: '0.4rem',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.75rem',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
            </div>
          )}

          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <Building2 size={12} />
            <span>Company: <strong>{devConfig.companyName}</strong> ({devConfig.companyCode})</span>
          </div>
        </div>
      </div>

      {/* ── TWO COLUMN MAIN WORKSPACE ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(380px, 1.2fr) minmax(320px, 0.8fr)', gap: '1.5rem', alignItems: 'start' }}>
        
        {/* ── LEFT: MANUAL FEEDBACK & ERROR SUBMISSION FORM ── */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1rem',
          padding: '1.5rem',
          boxShadow: '0 4px 20px rgba(0,0,0,0.06)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <MessageSquare size={18} color="var(--accent-primary)" />
                Submit Feedback / Report an Issue
              </h4>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Fill details below or directly send live error telemetry to the developer.
              </p>
            </div>

            <button
              type="button"
              onClick={handleQuickSendLiveErrors}
              disabled={quickSending}
              className="btn btn-secondary btn-sm"
              style={{
                fontSize: '0.76rem',
                padding: '0.4rem 0.75rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: '#ef4444',
                borderColor: 'rgba(239, 68, 68, 0.35)',
                background: 'rgba(239, 68, 68, 0.08)',
                fontWeight: 700
              }}
              title="Immediately grab current system errors and environment telemetry and send via WhatsApp"
            >
              <Zap size={14} />
              {quickSending ? 'Sending Telemetry…' : '⚡ 1-Click Send Live Errors'}
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            
            {/* Row 1: Category & Where Error Happened */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Issue Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem',
                    outline: 'none'
                  }}
                >
                  <option value="BUG_REPORT">🐛 Bug / System Error</option>
                  <option value="SYNC_ISSUE">⚙️ Busy ERP Sync Issue</option>
                  <option value="WHATSAPP_ISSUE">💬 WhatsApp Gateway Issue</option>
                  <option value="FEATURE_REQUEST">💡 Feature Suggestion</option>
                  <option value="URGENT_HELP">🚨 Urgent Technical Assistance</option>
                  <option value="GENERAL_FEEDBACK">📝 General Feedback</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Where Did Error Happen? *
                </label>
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem',
                    outline: 'none'
                  }}
                >
                  <option value="Busy ERP Sync Engine">Busy ERP Sync Engine (BDS / MS Access)</option>
                  <option value="Real-Time BDS Watcher">Real-Time BDS File Watcher</option>
                  <option value="WhatsApp Gateway / QR Scan">WhatsApp Gateway / QR Login</option>
                  <option value="Automated Reminders & Anti-Ban">Smart Reminders &amp; Anti-Ban Queue</option>
                  <option value="Invoice Photo & HD Overlay">Invoice Photo &amp; HD Overlay Studio</option>
                  <option value="Party Ledger & Statement Sharing">Customer / Supplier Ledger</option>
                  <option value="Digital Passbook Portal">Digital Passbook &amp; Tunnel</option>
                  <option value="Item Analytics & Stock Alert">Item Analytics &amp; Auto Stock Alert</option>
                  <option value="GST Reports & GSTR-2B">GST Reports &amp; GSTR-2B Reconciler</option>
                  <option value="OTHER">Other / Custom Screen...</option>
                </select>
              </div>
            </div>

            {location === 'OTHER' && (
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  Specify Screen / Location Where Error Happened:
                </label>
                <input
                  type="text"
                  value={customLocation}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder="e.g. DayBook print button, Loyalty recalculation"
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem'
                  }}
                />
              </div>
            )}

            {/* Row 2: User Contact Details (Optional) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Your Name (Reporter)
                </label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="e.g. Store Manager / Operator"
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Contact Mobile (For Developer Callback)
                </label>
                <input
                  type="text"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '0.5rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem'
                  }}
                />
              </div>
            </div>

            {/* Row 3: Description / Notes */}
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Detailed Feedback / What Went Wrong:
              </label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe what happened, what button was clicked, or write your feedback / suggestions for the developer..."
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  lineHeight: 1.5,
                  resize: 'vertical',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Auto-Attached Context Info Bar */}
            <div style={{
              background: 'rgba(56, 189, 248, 0.08)',
              border: '1px solid rgba(56, 189, 248, 0.25)',
              borderRadius: '0.55rem',
              padding: '0.65rem 0.95rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem',
              fontSize: '0.78rem',
              color: 'var(--text-secondary)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Globe size={15} color="#38bdf8" />
                <span>Active Base Link Attached: <strong style={{ color: '#38bdf8', fontFamily: 'monospace' }}>{devConfig.activeBaseUrl || 'Detecting live link...'}</strong></span>
              </div>
              <span style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 600 }}>✓ Auto-included in WhatsApp report &amp; .txt log</span>
            </div>

            {/* Row 4: Attach Logs Toggle & Live Preview */}
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '0.65rem',
              padding: '0.85rem 1rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={includeLogs}
                    onChange={(e) => setIncludeLogs(e.target.checked)}
                    style={{ accentColor: 'var(--accent-primary)', width: '16px', height: '16px' }}
                  />
                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Attach full diagnostic system error logs (.txt file)
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowErrorDrawer(!showErrorDrawer)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--accent-primary)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem'
                  }}
                >
                  <Terminal size={13} />
                  <span>{showErrorDrawer ? 'Hide Logs' : `Preview Errors (${liveErrors.length})`}</span>
                  {showErrorDrawer ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
              </div>

              {showErrorDrawer && (
                <div style={{ marginTop: '0.75rem', borderTop: '1px solid var(--glass-border)', paddingTop: '0.65rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                      RECENT SYSTEM LOG BUFFER:
                    </span>
                    <button
                      type="button"
                      onClick={fetchRecentErrors}
                      disabled={loadingErrors}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-secondary)',
                        fontSize: '0.72rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.25rem'
                      }}
                    >
                      <RefreshCw size={11} className={loadingErrors ? 'spin' : ''} />
                      Refresh Logs
                    </button>
                  </div>

                  <div style={{
                    maxHeight: '140px',
                    overflowY: 'auto',
                    background: '#090d16',
                    padding: '0.65rem',
                    borderRadius: '0.4rem',
                    fontSize: '0.72rem',
                    fontFamily: 'monospace',
                    color: '#94a3b8',
                    lineHeight: 1.45,
                    border: '1px solid #1e293b'
                  }}>
                    {liveErrors.length > 0 ? (
                      liveErrors.map((err, idx) => (
                        <div key={idx} style={{ color: err.toLowerCase().includes('error') ? '#f87171' : '#cbd5e1', marginBottom: '3px' }}>
                          • {err}
                        </div>
                      ))
                    ) : (
                      <div style={{ color: '#10b981', fontStyle: 'italic' }}>
                        ✓ Clean server log buffer. No critical runtime crashes currently recorded.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Submit Action */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="submit"
                disabled={submitting}
                style={{
                  padding: '0.65rem 1.4rem',
                  borderRadius: '0.65rem',
                  border: 'none',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#ffffff',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                  transition: 'all 0.2s ease'
                }}
              >
                <Send size={16} />
                <span>{submitting ? 'Packaging & Sending via WhatsApp…' : 'Send Report to Developer via WhatsApp'}</span>
              </button>
            </div>

          </form>
        </div>

        {/* ── RIGHT: SUMMARY & HOW IT WORKS GUIDE ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* Quick Guide Card */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1rem',
            padding: '1.25rem',
            boxShadow: '0 4px 16px rgba(0,0,0,0.06)'
          }}>
            <h5 style={{ margin: '0 0 0.75rem 0', fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <ShieldCheck size={16} color="#10b981" />
              What Is Included In The .txt Report?
            </h5>
            
            <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              <li><strong>Company Identity:</strong> Name, Company Code, and shop contact details.</li>
              <li><strong>Error Location:</strong> Pinpointed screen / module where the problem occurred.</li>
              <li><strong>User Description:</strong> Your manual notes or bug instructions.</li>
              <li><strong>System Telemetry:</strong> Windows OS, Node.js, CPU memory, app uptime.</li>
              <li><strong>Integration State:</strong> BDS Watcher file triggers, Database record totals.</li>
              <li><strong>Error Buffer:</strong> Recent stack traces and unhandled exception logs.</li>
            </ul>

            <div style={{
              marginTop: '1rem',
              padding: '0.65rem 0.85rem',
              borderRadius: '0.5rem',
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.2)',
              fontSize: '0.74rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.45
            }}>
              💡 <em>The developer receives both a formatted WhatsApp summary message and the complete diagnostic <strong>.txt</strong> file attachment for instant debugging without remote desktop delays.</em>
            </div>
          </div>

          {/* Direct WhatsApp Quick Contact Card */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(59, 130, 246, 0.05) 100%)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            borderRadius: '1rem',
            padding: '1.25rem'
          }}>
            <h5 style={{ margin: '0 0 0.5rem 0', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Direct Developer Hotline
            </h5>
            <p style={{ margin: '0 0 0.85rem 0', fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Need immediate emergency support or custom feature changes? Chat directly with the engineering lead.
            </p>

            <a
              href={getSupportWhatsAppUrl(`Hi, I am reaching out from ${devConfig.companyName}${devConfig.companyCode ? ` (${devConfig.companyCode})` : ''} regarding BusySync.`, devConfig.developerPhone)}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1rem',
                borderRadius: '0.5rem',
                background: '#10b981',
                color: '#fff',
                textDecoration: 'none',
                fontSize: '0.82rem',
                fontWeight: 700,
                boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)'
              }}
            >
              <MessageSquare size={15} />
              Open WhatsApp Chat{devConfig.developerPhone ? ` (${devConfig.developerPhone})` : ''}
            </a>
          </div>

        </div>

      </div>

      {/* ── SUBMITTED FEEDBACK & ERROR HISTORY TABLE ("also manual entry of feedback also shows thier") ── */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1rem',
        padding: '1.5rem',
        boxShadow: '0 4px 20px rgba(0,0,0,0.06)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Clock size={18} color="var(--accent-primary)" />
              Feedback &amp; Error Submission History
            </h4>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              All previously generated reports and manual feedback submitted to the developer are tracked here.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchHistory}
            disabled={loadingHistory}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <RefreshCw size={13} className={loadingHistory ? 'spin' : ''} />
            Refresh History ({history.length})
          </button>
        </div>

        {history.length === 0 ? (
          <div style={{
            padding: '2.5rem',
            textAlign: 'center',
            color: 'var(--text-tertiary)',
            fontSize: '0.85rem',
            background: 'var(--bg-primary)',
            borderRadius: '0.75rem',
            border: '1px dashed var(--glass-border)'
          }}>
            No feedback or error reports logged yet. Any feedback or error report you submit will appear here with its .txt log file.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="page-table" style={{ width: '100%', fontSize: '0.82rem' }}>
              <thead>
                <tr>
                  <th style={{ padding: '0.65rem 0.85rem' }}>Date &amp; Time</th>
                  <th style={{ padding: '0.65rem 0.85rem' }}>Category</th>
                  <th style={{ padding: '0.65rem 0.85rem' }}>Where It Happened</th>
                  <th style={{ padding: '0.65rem 0.85rem' }}>User Notes / Feedback</th>
                  <th style={{ padding: '0.65rem 0.85rem' }}>Developer Target</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>Status</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => {
                  const isSent = item.status === 'SENT';
                  return (
                    <tr key={item.id} className="table-row-hover">
                      <td style={{ padding: '0.65rem 0.85rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontSize: '0.76rem' }}>
                        {formatTime(item.createdAt)}
                      </td>

                      <td style={{ padding: '0.65rem 0.85rem', whiteSpace: 'nowrap' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.4rem',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: item.category === 'BUG_REPORT' || item.category === 'CRITICAL_ERROR'
                            ? 'rgba(239, 68, 68, 0.15)'
                            : item.category === 'FEATURE_REQUEST'
                            ? 'rgba(139, 92, 246, 0.15)'
                            : 'rgba(59, 130, 246, 0.15)',
                          color: item.category === 'BUG_REPORT' || item.category === 'CRITICAL_ERROR'
                            ? '#ef4444'
                            : item.category === 'FEATURE_REQUEST'
                            ? '#8b5cf6'
                            : '#3b82f6'
                        }}>
                          {item.category}
                        </span>
                      </td>

                      <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {item.location}
                      </td>

                      <td style={{ padding: '0.65rem 0.85rem', maxWidth: '280px', color: 'var(--text-secondary)' }}>
                        <div style={{
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }} title={item.message || 'No description'}>
                          {item.message || <em>(System diagnostic snapshot)</em>}
                        </div>
                      </td>

                      <td style={{ padding: '0.65rem 0.85rem', whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: '0.78rem' }}>
                        {item.developerPhone}
                      </td>

                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.35rem',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: isSent ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: isSent ? '#10b981' : '#ef4444'
                        }}>
                          {isSent ? '✓ SENT' : 'FAILED'}
                        </span>
                      </td>

                      <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem' }}>
                          {item.txtFileName && (
                            <button
                              type="button"
                              onClick={() => handleDownloadLog(item.id, item.txtFileName)}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '0.25rem 0.55rem', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                              title="Download full .txt report file"
                            >
                              <Download size={12} />
                              .txt
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleResend(item.id)}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '0.25rem 0.55rem', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                            title="Re-send this report to developer WhatsApp"
                          >
                            <RotateCcw size={12} />
                            Re-send
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── BUSYSYNC DESIGN LANGUAGE & SYSTEM UI EXPORT CARD ── */}
      <div className="glass-panel" style={{ padding: '1.4rem 1.6rem', borderLeft: '4px solid #2563eb' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(37, 99, 235, 0.12)',
              color: '#2563eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <Layers size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  BusySync Design Language &amp; System UI Package
                </h3>
                <span className="badge badge-blue">v2.5 Release</span>
              </div>
              <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.835rem', color: 'var(--text-secondary)', maxWidth: 650, lineHeight: 1.5 }}>
                Export the complete BusySync design system for use in another software, website, or mobile application. Includes standalone CSS tokens, W3C JSON tokens, Tailwind CSS preset, TypeScript definitions, component specs, and an interactive offline HTML styleguide.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
                <span className="badge badge-neutral">CSS Tokens</span>
                <span className="badge badge-neutral">W3C Tokens.json</span>
                <span className="badge badge-neutral">Tailwind Preset</span>
                <span className="badge badge-neutral">Interactive Showcase</span>
                <span className="badge badge-neutral">TypeScript Types</span>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <a
              href="/api/download/design-system"
              download="busysync-design-system.zip"
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
            >
              <Download size={15} /> Download Design System (.ZIP)
            </a>
          </div>
        </div>
      </div>

    </div>
  );
};

export default DeveloperFeedbackModule;

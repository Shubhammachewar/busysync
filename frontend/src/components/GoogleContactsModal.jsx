/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect } from 'react';
import {
  X, Check, AlertCircle, RefreshCw, Smartphone,
  ShieldCheck, UserCheck, Key, Sparkles, ExternalLink,
  Calendar, CreditCard, Cake, Users, Tag, MapPin, Download
} from 'lucide-react';

const GoogleContactsModal = ({ isOpen, onClose, onSyncComplete }) => {
  const [_loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncStats, setSyncStats] = useState(null);
  const [showCredentialsSetup, setShowCredentialsSetup] = useState(false);
  const [message, setMessage] = useState(null);
  const [syncProgress, setSyncProgress] = useState(null);

  // Settings State
  const [status, setStatus] = useState({
    connected: false,
    userEmail: '',
    hasCredentials: false,
    clientId: '',
    namePrefix: '',
    nameSuffix: '',
    contactLabel: '',
    includeAadhar: true,
    includeDob: true,
    includeAnniversary: true,
    includeTownInName: false,
    townSeparator: ', ',
    includeBillingCustomers: true,
    autoSyncOnBusySync: false,
    lastSyncAt: null,
    lastSyncStats: null
  });

  const [clientIdInput, setClientIdInput] = useState('');
  const [clientSecretInput, setClientSecretInput] = useState('');
  const [prefixInput, setPrefixInput] = useState('');
  const [suffixInput, setSuffixInput] = useState('');
  const [contactLabelInput, setContactLabelInput] = useState('');
  const [autoSyncInput, setAutoSyncInput] = useState(false);
  const [includeAadhar, setIncludeAadhar] = useState(true);
  const [includeDob, setIncludeDob] = useState(true);
  const [includeAnniversary, setIncludeAnniversary] = useState(true);
  const [includeTownInName, setIncludeTownInName] = useState(false);
  const [townSeparator, setTownSeparator] = useState(', ');
  const [includeBillingCustomers, setIncludeBillingCustomers] = useState(true);

  const backendHost = ``;
  const apiBase = `${backendHost}/api/crm/google-contacts`;

  useEffect(() => {
    if (isOpen) {
      fetchStatus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  async function fetchStatus() {
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/status`);
      const data = await res.json();
      if (data.success) {
        setStatus(data);
        setPrefixInput(data.namePrefix || '');
        setSuffixInput(data.nameSuffix || '');
        setContactLabelInput(data.contactLabel || '');
        setAutoSyncInput(Boolean(data.autoSyncOnBusySync));
        setIncludeAadhar(data.includeAadhar !== false);
        setIncludeDob(data.includeDob !== false);
        setIncludeAnniversary(data.includeAnniversary !== false);
        setIncludeTownInName(Boolean(data.includeTownInName));
        setTownSeparator(data.townSeparator || ', ');
        setIncludeBillingCustomers(data.includeBillingCustomers !== false);
        if (data.lastSyncStats) setSyncStats(data.lastSyncStats);
      }
    } catch (err) {
      console.error('Failed to fetch Google Contacts status:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const payload = {
        namePrefix: prefixInput,
        nameSuffix: suffixInput,
        contactLabel: contactLabelInput.trim(),
        autoSyncOnBusySync: autoSyncInput,
        includeAadhar,
        includeDob,
        includeAnniversary,
        includeTownInName,
        townSeparator,
        includeBillingCustomers,
        ...(clientIdInput ? { clientId: clientIdInput } : {}),
        ...(clientSecretInput ? { clientSecret: clientSecretInput } : {})
      };

      const res = await fetch(`${apiBase}/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ type: 'success', text: 'Settings saved successfully!' });
        setShowCredentialsSetup(false);
        fetchStatus();
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to save settings.' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleConnectGoogle = async () => {
    setMessage(null);
    try {
      const redirectUri = `/api/crm/google-contacts/oauth-callback-popup`;
      const res = await fetch(`${apiBase}/auth-url?redirectUri=${encodeURIComponent(redirectUri)}`);
      const data = await res.json();

      if (!data.success) {
        if (!status.hasCredentials) {
          setShowCredentialsSetup(true);
          setMessage({ type: 'error', text: 'Please enter your Google OAuth Client ID & Secret first.' });
          return;
        }
        throw new Error(data.error || 'Failed to generate Google Login URL');
      }

      const popup = window.open(data.url, 'GoogleAuthPopup', 'width=550,height=650,left=300,top=100');

      let cleanupListeners = null;
      const finishAuth = (email) => {
        if (cleanupListeners) cleanupListeners();
        setMessage({ type: 'success', text: `Connected successfully${email ? ` as ${email}` : ''}!` });
        fetchStatus();
      };

      const messageListener = (event) => {
        if (event.data?.type === 'GOOGLE_AUTH_DONE') {
          finishAuth(event.data.email);
        }
      };

      const storageListener = (e) => {
        if (e.key === 'google_contacts_auth_done') {
          finishAuth();
        }
      };

      const pollTimer = setInterval(async () => {
        try {
          const res = await fetch(`${apiBase}/status`);
          const st = await res.json();
          if (st.connected) {
            finishAuth(st.userEmail);
          }
          if (popup && popup.closed) {
            clearInterval(pollTimer);
          }
        } catch  {}
      }, 1500);

      cleanupListeners = () => {
        clearInterval(pollTimer);
        window.removeEventListener('message', messageListener);
        window.removeEventListener('storage', storageListener);
      };

      window.addEventListener('message', messageListener);
      window.addEventListener('storage', storageListener);

    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Are you sure you want to disconnect Google Contacts integration?')) return;
    setSaving(true);
    try {
      const res = await fetch(`${apiBase}/disconnect`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setMessage({ type: 'success', text: 'Google Account disconnected.' });
        fetchStatus();
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncAll = async () => {
    setSyncing(true);
    setMessage(null);
    setSyncProgress({ total: 0, processed: 0, created: 0, updated: 0, existing: 0, failed: 0, currentName: '', statusMsg: 'Connecting...' });

    try {
      const res = await fetch(`${apiBase}/sync-all`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ includeBillingCustomers })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Sync request failed.');
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        setSyncProgress(null);
        if (data.success && data.stats) {
          setSyncStats(data.stats);
          const bMsg = data.stats.busysyncUpdated ? ` · BusySync updated: ${data.stats.busysyncUpdated}` : '';
          setMessage({
            type: 'success',
            text: `Sync Complete! Created: ${data.stats.created}, Updated: ${data.stats.updated || 0}, In Sync: ${data.stats.existing}, Errors: ${data.stats.failed}${bMsg}`
          });
          if (onSyncComplete) onSyncComplete(data.stats);
          fetchStatus();
        } else {
          setMessage({ type: 'error', text: data.error || 'Sync failed.' });
        }
        return;
      }

      if (!res.body) throw new Error('Readable stream not supported by browser.');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith(':')) continue;
          
          let evt = null;
          if (trimmed.startsWith('data: ')) {
            try { evt = JSON.parse(trimmed.slice(6)); } catch  {}
          } else if (trimmed.startsWith('{')) {
            try {
              const rawObj = JSON.parse(trimmed);
              if (rawObj.stats) evt = { type: 'done', stats: rawObj.stats };
              else evt = rawObj;
            } catch  {}
          }

          if (evt) {
            try {
              if (evt.type === 'status') {
                setSyncProgress(p => ({ ...p, statusMsg: evt.message }));
              } else if (evt.type === 'total') {
                setSyncProgress(p => ({ ...p, total: evt.total, statusMsg: 'Scanning contacts...' }));
              } else if (evt.type === 'progress') {
                setSyncProgress({
                  total: evt.total,
                  processed: evt.processed,
                  created: evt.created,
                  updated: evt.updated || 0,
                  existing: evt.existing,
                  failed: evt.failed,
                  currentName: evt.currentName,
                  statusMsg: evt.result === 'created' ? 'Creating...' : evt.result === 'updated' ? 'Updating DOB/Anniv...' : evt.result === 'existing' ? 'In Sync' : 'Processing...'
                });
              } else if (evt.type === 'done') {
                setSyncStats(evt.stats);
                setSyncProgress(null);
                const bMsg = evt.stats.busysyncUpdated ? ` · BusySync updated: ${evt.stats.busysyncUpdated}` : '';
                setMessage({
                  type: 'success',
                  text: `Sync Complete! Created: ${evt.stats.created}, Updated: ${evt.stats.updated || 0}, In Sync: ${evt.stats.existing}, Errors: ${evt.stats.failed}${bMsg}`
                });
                if (onSyncComplete) onSyncComplete(evt.stats);
                fetchStatus();
              } else if (evt.type === 'error') {
                setSyncProgress(null);
                setMessage({ type: 'error', text: evt.error || 'Sync failed.' });
              }
            } catch  {}
          }
        }
      }
    } catch (err) {
      setSyncProgress(null);
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSyncing(false);
    }
  };

  if (!isOpen) return null;

  // Live preview formatting
  const sampleName = 'Sample Customer';
  const sampleTown = 'Market City';
  let formattedPreview = sampleName;
  if (includeTownInName) formattedPreview = `${formattedPreview}${townSeparator}${sampleTown}`;
  if (prefixInput) formattedPreview = `${prefixInput} ${formattedPreview}`.trim();
  if (suffixInput) formattedPreview = `${formattedPreview} ${suffixInput}`.trim();

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div 
        className="modal-content"
        style={{
          width: '95%',
          maxWidth: '680px',
          maxHeight: '90vh',
          background: 'var(--bg-secondary)',
          border: 'var(--border-strong)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-lg)'
        }}
      >
        
        {/* Header */}
        <div className="modal-header" style={{ padding: '1rem 1.5rem', background: 'var(--glass-bg-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div 
              style={{
                width: '38px',
                height: '38px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(59, 130, 246, 0.12)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-primary)',
                flexShrink: 0
              }}
            >
              <Users size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h2 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                  Google Contacts Auto-Sync
                </h2>
                <span className="badge badge-blue">Bi-Directional Auto-Update</span>
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '0.15rem 0 0 0' }}>
                Auto-syncs contacts, birthdates, anniversaries & details both ways between BusySync & Google Contacts
              </p>
            </div>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem', flex: 1 }}>
          
          {/* Notification Alert */}
          {message && (
            <div 
              style={{
                padding: '0.75rem 1rem',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                fontSize: '0.82rem',
                backgroundColor: message.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                border: `1px solid ${message.type === 'success' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                color: message.type === 'success' ? 'var(--accent-success)' : 'var(--accent-danger)'
              }}
            >
              {message.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
              <span>{message.text}</span>
            </div>
          )}

          {/* Live Sync Progress Bar */}
          {syncProgress && (
            <div
              style={{
                padding: '1.15rem',
                borderRadius: 'var(--radius-lg)',
                background: 'var(--bg-primary)',
                border: '1px solid rgba(59, 130, 246, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}
            >
              {/* Header row */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{
                    display: 'inline-block',
                    width: '9px',
                    height: '9px',
                    borderRadius: '50%',
                    background: 'var(--accent-primary)',
                    boxShadow: '0 0 0 3px rgba(59, 130, 246, 0.25)',
                    animation: 'spin 1.5s linear infinite'
                  }} />
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Syncing to Google Contacts
                  </span>
                  <span className="badge badge-purple">
                    {syncProgress.statusMsg}
                  </span>
                </div>
                <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--accent-primary)', fontFamily: 'monospace' }}>
                  {syncProgress.total > 0
                    ? `${Math.round((syncProgress.processed / syncProgress.total) * 100)}%`
                    : '—'}
                </span>
              </div>

              {/* Progress Bar Track */}
              <div style={{
                height: '8px',
                borderRadius: '99px',
                background: 'var(--glass-bg-active)',
                overflow: 'hidden',
                position: 'relative'
              }}>
                <div style={{
                  height: '100%',
                  borderRadius: '99px',
                  background: 'linear-gradient(90deg, var(--accent-primary) 0%, #7c3aed 100%)',
                  width: syncProgress.total > 0
                    ? `${Math.max(2, Math.round((syncProgress.processed / syncProgress.total) * 100))}%`
                    : '3%',
                  transition: 'width 0.25s ease'
                }} />
              </div>

              {/* Count label + current contact name */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                  {syncProgress.processed} / {syncProgress.total || '?'} contacts processed
                </span>
                {syncProgress.currentName && (
                  <span style={{
                    fontSize: '0.72rem',
                    color: 'var(--text-tertiary)',
                    maxWidth: '260px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    fontStyle: 'italic'
                  }}>
                    ↳ {syncProgress.currentName}
                  </span>
                )}
              </div>

              {/* Live counters */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.45rem', textAlign: 'center' }}>
                <div style={{ padding: '0.5rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--accent-success)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Created</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.1rem' }}>{syncProgress.created}</div>
                </div>
                <div style={{ padding: '0.5rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Updated</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.1rem' }}>{syncProgress.updated || 0}</div>
                </div>
                <div style={{ padding: '0.5rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>In Sync</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.1rem' }}>{syncProgress.existing}</div>
                </div>
                <div style={{ padding: '0.5rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--accent-danger)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Failed</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.1rem' }}>{syncProgress.failed}</div>
                </div>
              </div>
            </div>
          )}

          {/* 1. Account Connection Status Banner */}
          <div 
            style={{
              padding: '1.15rem 1.25rem',
              borderRadius: 'var(--radius-lg)',
              border: status.connected ? '1px solid rgba(16, 185, 129, 0.3)' : 'var(--border-subtle)',
              background: status.connected ? 'rgba(16, 185, 129, 0.04)' : 'var(--bg-primary)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div 
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: 'var(--radius-md)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: status.connected ? 'rgba(16, 185, 129, 0.12)' : 'rgba(59, 130, 246, 0.12)',
                    color: status.connected ? 'var(--accent-success)' : 'var(--accent-primary)',
                    border: `1px solid ${status.connected ? 'rgba(16, 185, 129, 0.25)' : 'rgba(59, 130, 246, 0.25)'}`,
                    flexShrink: 0
                  }}
                >
                  {status.connected ? <UserCheck size={20} /> : <Smartphone size={20} />}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem' }}>Google Account</span>
                    {status.connected ? (
                      <span className="badge badge-success">● Connected</span>
                    ) : (
                      <span className="badge badge-warning">Disconnected</span>
                    )}
                  </div>
                  {status.connected ? (
                    <div style={{ marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Signed in as:</span>
                      <code style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--accent-primary)', background: 'rgba(59, 130, 246, 0.08)', padding: '0.1rem 0.45rem', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
                        {status.userEmail || 'Google Account'}
                      </code>
                    </div>
                  ) : (
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                      Authenticate with Google to start syncing contacts
                    </p>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                {status.connected ? (
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={handleDisconnect}
                    disabled={saving || syncing}
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={handleConnectGoogle}
                    disabled={saving || syncing}
                    style={{ gap: '0.35rem' }}
                  >
                    <ExternalLink size={13} /> Sign in with Google
                  </button>
                )}
                
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowCredentialsSetup(!showCredentialsSetup)}
                  title="Google OAuth API Credentials"
                  style={{ padding: '0.45rem' }}
                >
                  <Key size={15} />
                </button>
              </div>
            </div>

            {/* Collapsible API Credentials Drawer */}
            {showCredentialsSetup && (
              <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: 'var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Key size={13} color="var(--accent-warning)" /> Google Cloud OAuth 2.0 Credentials
                  </span>
                  <a
                    href="https://console.cloud.google.com/apis/credentials"
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    Google Cloud Console <ExternalLink size={11} />
                  </a>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '0.3rem', fontWeight: 500 }}>Client ID</label>
                    <input
                      type="text"
                      placeholder="e.g. 123456789.apps.googleusercontent.com"
                      value={clientIdInput}
                      onChange={(e) => setClientIdInput(e.target.value)}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        background: 'var(--bg-secondary)',
                        border: 'var(--border-subtle)',
                        borderRadius: 'var(--radius-md)',
                        padding: '0.5rem 0.75rem',
                        fontSize: '0.8rem',
                        color: 'var(--text-primary)',
                        outline: 'none'
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '0.3rem', fontWeight: 500 }}>Client Secret</label>
                    <input
                      type="password"
                      placeholder="e.g. GOCSPX-xxxxxxxx"
                      value={clientSecretInput}
                      onChange={(e) => setClientSecretInput(e.target.value)}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        background: 'var(--bg-secondary)',
                        border: 'var(--border-subtle)',
                        borderRadius: 'var(--radius-md)',
                        padding: '0.5rem 0.75rem',
                        fontSize: '0.8rem',
                        color: 'var(--text-primary)',
                        outline: 'none'
                      }}
                    />
                  </div>
                </div>
                <p style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', margin: 0 }}>
                  Redirect URI: <code style={{ color: 'var(--text-secondary)', background: 'var(--bg-secondary)', padding: '0.15rem 0.4rem', borderRadius: 'var(--radius-sm)', border: 'var(--border-subtle)' }}>{(typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001')}/api/crm/google-contacts/oauth-callback-popup</code>
                </p>
              </div>
            )}
          </div>

          {/* 2. Contact Name Formatting */}
          <div 
            style={{
              padding: '1.15rem 1.25rem',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: 'var(--bg-primary)',
              border: 'var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.9rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Sparkles size={13} color="var(--accent-primary)" /> Contact Name Formatting
              </h3>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Prefix · Suffix · Town</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Prefix (Before Contact Name)
                </label>
                <input
                  type="text"
                  placeholder="e.g. [SKK] or Farmer -"
                  value={prefixInput}
                  onChange={(e) => setPrefixInput(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: 'var(--bg-secondary)',
                    border: 'var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.5rem 0.75rem',
                    fontSize: '0.84rem',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                />
                <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                  {['[SKK] ', 'Farmer - ', '[Busy] '].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setPrefixInput(tag)}
                      style={{
                        fontSize: '0.7rem',
                        background: 'var(--glass-bg-hover)',
                        color: 'var(--text-secondary)',
                        border: 'var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '0.15rem 0.5rem',
                        cursor: 'pointer'
                      }}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Suffix (After Contact Name)
                </label>
                <input
                  type="text"
                  placeholder="e.g. (SKK) or (Customer)"
                  value={suffixInput}
                  onChange={(e) => setSuffixInput(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: 'var(--bg-secondary)',
                    border: 'var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.5rem 0.75rem',
                    fontSize: '0.84rem',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                />
                <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                  {[' (SKK)', ' (Customer)', ' (Busy)', ',{town}'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setSuffixInput(tag)}
                      style={{
                        fontSize: '0.7rem',
                        background: tag === ',{town}' ? 'rgba(59, 130, 246, 0.1)' : 'var(--glass-bg-hover)',
                        color: tag === ',{town}' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        border: tag === ',{town}' ? '1px solid rgba(59, 130, 246, 0.25)' : 'var(--border-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '0.15rem 0.5rem',
                        cursor: 'pointer'
                      }}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Town / Village in Contact Name Toggle */}
            <div 
              style={{
                padding: '0.8rem 1rem',
                borderRadius: 'var(--radius-md)',
                background: includeTownInName ? 'rgba(59, 130, 246, 0.05)' : 'var(--bg-secondary)',
                border: includeTownInName ? '1px solid rgba(59, 130, 246, 0.25)' : 'var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1 }}>
                <div 
                  style={{
                    padding: '0.4rem',
                    borderRadius: 'var(--radius-sm)',
                    background: includeTownInName ? 'rgba(59, 130, 246, 0.15)' : 'var(--glass-bg-hover)',
                    color: includeTownInName ? 'var(--accent-primary)' : 'var(--text-tertiary)',
                    display: 'flex', 
                    alignItems: 'center'
                  }}
                >
                  <MapPin size={15} />
                </div>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Include Town / Village in Contact Name
                  </div>
                  <div style={{ fontSize: '0.71rem', color: 'var(--text-tertiary)', marginTop: '0.1rem' }}>
                    Appends the customer town after name &nbsp;
                    <span style={{ color: 'var(--accent-primary)', fontFamily: 'monospace', fontSize: '0.7rem' }}>
                      e.g. Sample Customer{townSeparator}Market City
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                {includeTownInName && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>Sep:</span>
                    {[[', ', 'Comma'], [' - ', 'Dash'], [' | ', 'Pipe'], ['/', 'Slash']].map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setTownSeparator(val)}
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          padding: '0.15rem 0.45rem',
                          borderRadius: 'var(--radius-sm)',
                          cursor: 'pointer',
                          background: townSeparator === val ? 'rgba(59, 130, 246, 0.2)' : 'var(--glass-bg-hover)',
                          color: townSeparator === val ? 'var(--accent-primary)' : 'var(--text-secondary)',
                          border: townSeparator === val ? '1px solid rgba(59, 130, 246, 0.4)' : 'var(--border-subtle)',
                          transition: 'all 0.15s'
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Custom Toggle Switch */}
                <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '0.45rem' }}>
                  <input
                    type="checkbox"
                    className="custom-toggle"
                    checked={includeTownInName}
                    onChange={(e) => setIncludeTownInName(e.target.checked)}
                  />
                  <span style={{ fontSize: '0.76rem', fontWeight: 600, color: includeTownInName ? 'var(--accent-primary)' : 'var(--text-tertiary)' }}>
                    {includeTownInName ? 'On' : 'Off'}
                  </span>
                </label>
              </div>
            </div>

            {/* Live Name Preview Card */}
            <div 
              style={{
                padding: '0.75rem 1rem',
                backgroundColor: 'var(--bg-secondary)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid rgba(59, 130, 246, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem'
              }}
            >
              <div>
                <span style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block' }}>
                  Live Name Preview:
                </span>
                <span style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--accent-primary)', fontFamily: 'monospace' }}>
                  {formattedPreview}
                </span>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>+91 98765 43210</span>
            </div>
          </div>

          {/* 3. Contact Label / Group Tag */}
          <div 
            style={{
              padding: '1.15rem 1.25rem',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: 'var(--bg-primary)',
              border: 'var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Tag size={13} color="var(--accent-warning)" /> Contact Label / Group Tag
              </h3>
              <span className="badge badge-warning">Google Contacts Label</span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Label Name <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}>(assigned to all synced contacts)</span>
              </label>
              <input
                type="text"
                placeholder="e.g. BusySync Customers, SKK Farmers, Wholesale Clients…"
                value={contactLabelInput}
                onChange={(e) => setContactLabelInput(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  background: 'var(--bg-secondary)',
                  border: 'var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.5rem 0.75rem',
                  fontSize: '0.84rem',
                  color: 'var(--text-primary)',
                  outline: 'none'
                }}
              />
              <p style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', margin: '0.35rem 0 0 0' }}>
                A Google Contacts label with this name will be automatically created and assigned to each synced customer. Leave blank to skip labelling.
              </p>
            </div>

            {/* Quick Presets */}
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>Quick:</span>
              {['BusySync Customers', 'SKK Clients', 'Farmers', 'Distributors', 'Retailers'].map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setContactLabelInput(lbl)}
                  style={{
                    fontSize: '0.7rem',
                    background: contactLabelInput === lbl ? 'rgba(245, 158, 11, 0.15)' : 'var(--glass-bg-hover)',
                    color: contactLabelInput === lbl ? 'var(--accent-warning)' : 'var(--text-secondary)',
                    border: contactLabelInput === lbl ? '1px solid rgba(245, 158, 11, 0.35)' : 'var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '0.15rem 0.5rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    transition: 'all 0.15s'
                  }}
                >
                  <Tag size={9} /> {lbl}
                </button>
              ))}
              {contactLabelInput && (
                <button
                  type="button"
                  onClick={() => setContactLabelInput('')}
                  style={{
                    fontSize: '0.7rem',
                    background: 'transparent',
                    color: 'var(--accent-danger)',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.2rem',
                    padding: '0.15rem 0.35rem'
                  }}
                >
                  <X size={10} /> Clear
                </button>
              )}
            </div>

            {/* Active Label Banner */}
            {contactLabelInput && (
              <div 
                style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(245, 158, 11, 0.06)',
                  border: '1px solid rgba(245, 158, 11, 0.22)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem'
                }}
              >
                <Tag size={13} color="var(--accent-warning)" />
                <span style={{ fontSize: '0.78rem', color: 'var(--text-primary)' }}>
                  Contacts will be added to Google Contacts group <strong style={{ color: 'var(--accent-warning)' }}>"{contactLabelInput}"</strong>
                </span>
              </div>
            )}
          </div>

          {/* 4. Custom Fields (Aadhar, DOB, Anniversary) */}
          <div 
            style={{
              padding: '1.15rem 1.25rem',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: 'var(--bg-primary)',
              border: 'var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem'
            }}
          >
            <h3 style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <CreditCard size={13} color="var(--accent-success)" /> Included Custom Fields & Metadata
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.65rem' }}>
              
              <label 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '0.6rem', 
                  padding: '0.65rem 0.85rem', 
                  borderRadius: 'var(--radius-md)', 
                  background: includeAadhar ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-secondary)', 
                  border: includeAadhar ? '1px solid rgba(16, 185, 129, 0.25)' : 'var(--border-subtle)', 
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                <input
                  type="checkbox"
                  className="custom-toggle"
                  checked={includeAadhar}
                  onChange={(e) => setIncludeAadhar(e.target.checked)}
                />
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <CreditCard size={12} color="var(--accent-success)" /> Aadhar No
                  </div>
                  <div style={{ fontSize: '0.67rem', color: 'var(--text-tertiary)' }}>Custom Field</div>
                </div>
              </label>

              <label 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '0.6rem', 
                  padding: '0.65rem 0.85rem', 
                  borderRadius: 'var(--radius-md)', 
                  background: includeDob ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-secondary)', 
                  border: includeDob ? '1px solid rgba(16, 185, 129, 0.25)' : 'var(--border-subtle)', 
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                <input
                  type="checkbox"
                  className="custom-toggle"
                  checked={includeDob}
                  onChange={(e) => setIncludeDob(e.target.checked)}
                />
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Cake size={12} color="#f472b6" /> Birth Date
                  </div>
                  <div style={{ fontSize: '0.67rem', color: 'var(--text-tertiary)' }}>Google Birthday</div>
                </div>
              </label>

              <label 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '0.6rem', 
                  padding: '0.65rem 0.85rem', 
                  borderRadius: 'var(--radius-md)', 
                  background: includeAnniversary ? 'rgba(16, 185, 129, 0.05)' : 'var(--bg-secondary)', 
                  border: includeAnniversary ? '1px solid rgba(16, 185, 129, 0.25)' : 'var(--border-subtle)', 
                  cursor: 'pointer',
                  transition: 'all 0.15s'
                }}
              >
                <input
                  type="checkbox"
                  className="custom-toggle"
                  checked={includeAnniversary}
                  onChange={(e) => setIncludeAnniversary(e.target.checked)}
                />
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Calendar size={12} color="var(--accent-warning)" /> Anniversary
                  </div>
                  <div style={{ fontSize: '0.67rem', color: 'var(--text-tertiary)' }}>Google Event</div>
                </div>
              </label>

            </div>
          </div>

          {/* 5. Include Billing / Counter Customers Toggle */}
          <div 
            style={{
              padding: '1.15rem 1.25rem',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: 'var(--bg-primary)',
              border: 'var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: 1, minWidth: '240px' }}>
              <div 
                style={{ 
                  padding: '0.5rem', 
                  borderRadius: 'var(--radius-md)', 
                  background: 'rgba(16, 185, 129, 0.12)', 
                  color: 'var(--accent-success)',
                  border: '1px solid rgba(16, 185, 129, 0.2)'
                }}
              >
                <Users size={18} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <h4 style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                    Include Billing & Counter Customers
                  </h4>
                  <span className="badge badge-green">3,000+ Retail Contacts</span>
                </div>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  Syncs counter sale, POS and cash sale customers directly from billing vouchers into Google Contacts
                </p>
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                className="custom-toggle"
                checked={includeBillingCustomers}
                onChange={(e) => setIncludeBillingCustomers(e.target.checked)}
              />
            </label>
          </div>

          {/* 6. Auto-Sync Toggle */}
          <div 
            style={{
              padding: '1.15rem 1.25rem',
              borderRadius: 'var(--radius-lg)',
              backgroundColor: 'var(--bg-primary)',
              border: 'var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <div 
                style={{ 
                  padding: '0.5rem', 
                  borderRadius: 'var(--radius-md)', 
                  background: 'rgba(59, 130, 246, 0.12)', 
                  color: 'var(--accent-primary)',
                  border: '1px solid rgba(59, 130, 246, 0.2)'
                }}
              >
                <ShieldCheck size={18} />
              </div>
              <div>
                <h4 style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                  Auto-Sync on Busy ERP Sync
                </h4>
                <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', margin: '0.15rem 0 0 0' }}>
                  Automatically sync newly created/modified customers to Google Contacts with duplicate checks
                </p>
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '0.45rem' }}>
              <input
                type="checkbox"
                className="custom-toggle"
                checked={autoSyncInput}
                onChange={(e) => setAutoSyncInput(e.target.checked)}
              />
              <span style={{ fontSize: '0.76rem', fontWeight: 600, color: autoSyncInput ? 'var(--accent-primary)' : 'var(--text-tertiary)' }}>
                {autoSyncInput ? 'Enabled' : 'Disabled'}
              </span>
            </label>
          </div>

          {/* 6. Batch Synchronization & Report Card */}
          {syncStats && (
            <div 
              style={{
                padding: '1.15rem 1.25rem',
                backgroundColor: 'var(--bg-primary)',
                borderRadius: 'var(--radius-lg)',
                border: 'var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h4 style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  Last Sync Statistics
                </h4>
                {status.lastSyncAt && (
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                    {new Date(status.lastSyncAt).toLocaleString()}
                  </span>
                )}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.45rem', textAlign: 'center' }}>
                <div style={{ padding: '0.6rem 0.35rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.1rem' }}>{syncStats.total || 0}</div>
                </div>
                <div style={{ padding: '0.6rem 0.35rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--accent-success)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Created</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent-success)', marginTop: '0.1rem' }}>{syncStats.created || 0}</div>
                </div>
                <div style={{ padding: '0.6rem 0.35rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Updated</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent-primary)', marginTop: '0.1rem' }}>{syncStats.updated || 0}</div>
                </div>
                <div style={{ padding: '0.6rem 0.35rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>In Sync</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.1rem' }}>{syncStats.existing || 0}</div>
                </div>
                <div style={{ padding: '0.6rem 0.35rem', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', border: 'var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--accent-danger)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Failed</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent-danger)', marginTop: '0.1rem' }}>{syncStats.failed || 0}</div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div 
          style={{
            padding: '1rem 1.5rem',
            borderTop: 'var(--border-subtle)',
            backgroundColor: 'var(--glass-bg-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            flexShrink: 0
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button
              className="btn btn-ghost btn-sm"
              onClick={handleSaveSettings}
              disabled={saving || syncing}
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
            <a
              href="/api/crm/google-contacts/export-csv"
              download="google_contacts_import.csv"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', textDecoration: 'none' }}
              title="Download official Google Contacts CSV for manual upload at contacts.google.com"
            >
              <Download size={14} /> Download Google CSV
            </a>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <button
              className="btn btn-ghost btn-sm"
              onClick={onClose}
            >
              Close
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleSyncAll}
              disabled={!status.connected || syncing || saving}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem'
              }}
            >
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing...' : 'Sync All to Google'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default GoogleContactsModal;

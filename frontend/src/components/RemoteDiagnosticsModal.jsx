/* eslint-disable react/prop-types */
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { 
  X, Globe, Terminal, ShieldCheck, RefreshCw, Copy, Check, ExternalLink, 
  AlertTriangle, Database, Activity, Wifi, Laptop, Wrench, HardDrive, 
  Share2, QrCode, Cpu, Clock, CheckCircle2, Zap, FolderSync, Archive, 
  Trash2, Sparkles, Unlock, MessageSquare, Power, RotateCw, Server, Play, 
  PowerOff, Search, Sliders
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function RemoteDiagnosticsModal({ isOpen, onClose, initialTab = 'overview' }) {
  const [activeTab, setActiveTab] = useState(initialTab || 'overview'); // 'overview' | 'logs' | 'tools' | 'supervisor'
  const [logFilter, setLogFilter] = useState('all'); // 'all' | 'errors' | 'sync' | 'whatsapp' | 'cron'
  const [logSearch, setLogSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [diagData, setDiagData] = useState(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);
  const [runningAction, setRunningAction] = useState(null);
  const [lastActionResult, setLastActionResult] = useState(null);
  const [reconnecting, setReconnecting] = useState(false);

  // Live Terminal & Server Console State
  const [terminalLogs, setTerminalLogs] = useState([]);
  const [autoScrollLogs, setAutoScrollLogs] = useState(true);
  const [copiedTerminalLogs, setCopiedTerminalLogs] = useState(false);
  const terminalLogEndRef = useRef(null);

  // Server & Startup Control State
  const [startupEnabled, setStartupEnabled] = useState(false);
  const [startingBackend, setStartingBackend] = useState(false);
  const [startingFrontend, setStartingFrontend] = useState(false);
  const [stoppingServers, setStoppingServers] = useState(false);
  const [togglingStartup, setTogglingStartup] = useState(false);
  const [serverStatusBanner, setServerStatusBanner] = useState(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    const handleOpenDiagEvent = (e) => {
      if (e.detail?.tab) {
        setActiveTab(e.detail.tab);
      }
    };
    window.addEventListener('busysync:open-diagnostics', handleOpenDiagEvent);
    return () => window.removeEventListener('busysync:open-diagnostics', handleOpenDiagEvent);
  }, []);

  const getApiBase = () => {
    // If accessing via HTTPS (Cloudflare tunnel or reverse proxy) or on production port
    if (window.location.protocol === 'https:' || window.location.port === '' || window.location.port === '80' || window.location.port === '443') {
      return '';
    }
    return `http://${window.location.hostname}:3001`;
  };

  const fetchDiagnostics = useCallback(async () => {
    setLoading(true);
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/system/remote-diagnostics`);
      if (res.ok) {
        const data = await res.json();
        setDiagData(data);
      }
    } catch (err) {
      console.error('Failed to load remote diagnostics:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTerminalLogs = useCallback(async () => {
    try {
      const apiBase = getApiBase();
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      const res = await fetch(`${apiBase}/api/dashboards/settings/terminal-logs`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.logs)) {
          setTerminalLogs(data.logs);
        }
      }
    } catch (err) {
      console.warn('Failed to load terminal logs:', err.message);
    }
  }, []);

  const fetchServerStatus = useCallback(async () => {
    try {
      const apiBase = getApiBase();
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      const res = await fetch(`${apiBase}/api/dashboards/settings/server-status`, {
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      if (res.ok) {
        const data = await res.json();
        if (data) setStartupEnabled(!!data.startupEnabled);
      }
    } catch (_) {}
  }, []);

  const handleClearTerminalLogs = async () => {
    try {
      const apiBase = getApiBase();
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      await fetch(`${apiBase}/api/dashboards/settings/terminal-logs/clear`, {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      setTerminalLogs([]);
      toast.success('Console buffer cleared');
    } catch (err) {
      toast.error('Error clearing console');
    }
  };

  const copyTerminalLogs = () => {
    const textToCopy = filteredTerminalLogs.join('\n');
    navigator.clipboard.writeText(textToCopy);
    setCopiedTerminalLogs(true);
    toast.success('Console logs copied to clipboard!');
    setTimeout(() => setCopiedTerminalLogs(false), 2000);
  };

  const handleStartBackend = async () => {
    try {
      setStartingBackend(true);
      const apiBase = getApiBase();
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      const res = await fetch(`${apiBase}/api/dashboards/settings/server/start-backend`, {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setServerStatusBanner({ type: 'success', message: data.message || 'Backend Server is ACTIVE & RUNNING on port 3001' });
        fetchTerminalLogs();
        fetchDiagnostics();
      } else {
        setServerStatusBanner({ type: 'error', message: 'Backend check: ' + (data.error || 'Server error') });
      }
    } catch (_) {
      setServerStatusBanner({ type: 'error', message: 'Backend server is currently offline or unreachable.' });
    } finally {
      setStartingBackend(false);
      setTimeout(() => setServerStatusBanner(null), 8000);
    }
  };

  const handleStartFrontend = async () => {
    try {
      setStartingFrontend(true);
      const apiBase = getApiBase();
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      const res = await fetch(`${apiBase}/api/dashboards/settings/server/start-frontend`, {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const activeOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
        setServerStatusBanner({ type: 'success', message: data.message || `Frontend Vite Server is ACTIVE & RUNNING on ${activeOrigin}` });
        fetchTerminalLogs();
      } else {
        setServerStatusBanner({ type: 'error', message: 'Failed to launch frontend: ' + (data.error || 'Unknown error') });
      }
    } catch (_) {
      setServerStatusBanner({ type: 'error', message: 'Frontend launch failed. Verify Node.js is installed.' });
    } finally {
      setStartingFrontend(false);
      setTimeout(() => setServerStatusBanner(null), 8000);
    }
  };

  const handleToggleStartup = async () => {
    try {
      setTogglingStartup(true);
      const apiBase = getApiBase();
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      const res = await fetch(`${apiBase}/api/dashboards/settings/toggle-startup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ enable: !startupEnabled })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data) {
        setStartupEnabled(data.startupEnabled);
        setServerStatusBanner({ type: 'success', message: data.message });
        toast.success(data.message);
      } else {
        setServerStatusBanner({ type: 'error', message: 'Failed to update startup: ' + (data?.error || 'Unknown error') });
      }
    } catch (err) {
      setServerStatusBanner({ type: 'error', message: 'Error updating Windows startup: ' + err.message });
    } finally {
      setTogglingStartup(false);
      setTimeout(() => setServerStatusBanner(null), 8000);
    }
  };

  const handleStopAllServers = async () => {
    if (!window.confirm('Are you sure you want to stop BusySync background servers and close all active Node.js processes?')) {
      return;
    }
    try {
      setStoppingServers(true);
      const apiBase = getApiBase();
      const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
      const res = await fetch(`${apiBase}/api/dashboards/settings/server/stop-all`, {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      setServerStatusBanner({ type: 'success', message: data?.message || 'BusySync servers stopped successfully.' });
      toast.success('Servers stopped.');
    } catch (_) {
      setServerStatusBanner({ type: 'error', message: 'Servers stopped or already terminated.' });
    } finally {
      setStoppingServers(false);
      setTimeout(() => setServerStatusBanner(null), 8000);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchDiagnostics();
      const interval = setInterval(fetchDiagnostics, 8000); // live refresh every 8s
      return () => clearInterval(interval);
    }
  }, [isOpen, fetchDiagnostics]);

  useEffect(() => {
    if (isOpen && activeTab === 'logs') {
      fetchTerminalLogs();
      fetchServerStatus();
      const interval = setInterval(fetchTerminalLogs, 2000); // live stream every 2s
      return () => clearInterval(interval);
    }
  }, [isOpen, activeTab, fetchTerminalLogs, fetchServerStatus]);

  useEffect(() => {
    if (autoScrollLogs && activeTab === 'logs' && terminalLogEndRef.current) {
      terminalLogEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [terminalLogs, autoScrollLogs, activeTab]);

  const copyPublicUrl = (url) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedUrl(true);
    toast.success('Public Online URL copied!');
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const copyDiagnosticReport = () => {
    if (!diagData) return;
    const m = diagData.machine || {};
    const d = diagData.database || {};
    const b = diagData.bdsWatcher || {};
    const w = diagData.whatsapp || {};
    const bk = diagData.autoBackup || {};
    const t = diagData.tunnel || {};

    const uptimeHrs = m.uptimeSeconds ? (m.uptimeSeconds / 3600).toFixed(1) : '0';

    const report = `*🩺 BUSYSYNC REMOTE DIAGNOSTIC REPORT*
*Generated:* ${new Date().toLocaleString('en-IN')}
━━━━━━━━━━━━━━━━━━━━━━━━━━
*🖥️ Machine & System:*
• Host: ${m.hostname || 'Unknown'} (${m.platform || 'Windows'})
• App Version: BusySync v${m.appVersion || '1.3.1'} (Node ${m.nodeVersion})
• PID: ${m.pid} | Uptime: ${uptimeHrs} hours
• RAM RSS: ${m.processRssMb} MB (Free: ${m.freeMemMb} MB / ${m.totalMemMb} MB)

*🌐 Online Cloud Access:*
• Public URL: ${t.publicUrl || 'Local Network Only'}
• Status: ${t.running ? 'ONLINE ✅' : 'OFFLINE ⚠️'} (${t.type || 'QUICK'})

*📊 Database & BDS Sync:*
• SQLite Status: ${d.status || 'OK'} (${d.vouchersCount} vouchers, ${d.accountsCount} parties, ${d.itemsCount} items)
• BDS Watcher: ${b.status || 'IDLE'} (${b.totalTriggers || 0} sync events)
• Path: ${b.watchedPath || 'Not set'}

*🤖 WhatsApp & Backup:*
• WhatsApp Bot: ${w.status} (${w.phoneNumber || 'Not linked'})
• Auto-Backup: ${bk.lastBackupStatus || 'PENDING'} (${bk.totalArchives} archives, ${bk.totalVaultSizeMb} MB)

*🚨 Recent Error Logs:*
${(diagData.recentErrors || []).slice(-5).map(e => `• ${String(e.message || e.text || JSON.stringify(e)).slice(0, 100)}`).join('\n') || 'No critical errors recorded.'}
━━━━━━━━━━━━━━━━━━━━━━━━━━
_Report created via BusySync ERP Remote Sentinel_`;

    navigator.clipboard.writeText(report);
    setCopiedReport(true);
    toast.success('Complete Diagnostic Summary copied! Ready to paste into WhatsApp.');
    setTimeout(() => setCopiedReport(false), 2500);
  };

  const executeRepairAction = async (action, actionLabel) => {
    setRunningAction(action);
    setLastActionResult(null);
    try {
      const token = localStorage.getItem('token') || '';
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/system/self-repair`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || `${actionLabel} executed successfully!`, { duration: 5000 });
        setLastActionResult({ action, success: true, message: data.message, results: data.results });
        fetchDiagnostics();
      } else {
        toast.error(data.error || `${actionLabel} failed`, { duration: 6000 });
        setLastActionResult({ action, success: false, error: data.error });
      }
    } catch (err) {
      toast.error(`Emergency action failed: ${err.message}`);
      setLastActionResult({ action, success: false, error: err.message });
    } finally {
      setRunningAction(null);
    }
  };

  const pollReconnection = () => {
    let attempts = 0;
    const pollInterval = setInterval(async () => {
      attempts++;
      try {
        const apiBase = getApiBase();
        const res = await fetch(`${apiBase}/api/system/remote-diagnostics`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          setDiagData(data);
          setReconnecting(false);
          clearInterval(pollInterval);
          toast.success('🟢 Remote Backend is back ONLINE and verified!');
        }
      } catch (_) {
        if (attempts >= 25) {
          clearInterval(pollInterval);
          setReconnecting(false);
          toast.error('Reconnection timed out. Please verify host PC power.');
        }
      }
    }, 2000);
  };

  const executeSupervisorAction = async (action, actionLabel) => {
    setRunningAction(action);
    try {
      const token = localStorage.getItem('token') || '';
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/system/supervisor`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || `${actionLabel} dispatched to supervisor!`);
        if (action === 'restart-backend' || action === 'clean-recycle') {
          setReconnecting(true);
          setTimeout(() => pollReconnection(), 2500);
        }
      } else {
        toast.error(data.error || `${actionLabel} failed`);
      }
    } catch (err) {
      if (action === 'restart-backend' || action === 'clean-recycle') {
        // Self-termination causes connection close, which is expected
        toast.success('Service self-terminating for watchdog supervisor recycle...');
        setReconnecting(true);
        setTimeout(() => pollReconnection(), 2500);
      } else {
        toast.error(`Supervisor command error: ${err.message}`);
      }
    } finally {
      setRunningAction(null);
    }
  };

  const m = diagData?.machine || {};
  const d = diagData?.database || {};
  const b = diagData?.bdsWatcher || {};
  const w = diagData?.whatsapp || {};
  const bk = diagData?.autoBackup || {};
  const t = diagData?.tunnel || {};

  // Terminal and log stream filtering
  const filteredTerminalLogs = useMemo(() => {
    let list = terminalLogs && terminalLogs.length > 0 
      ? [...terminalLogs] 
      : ((diagData?.terminalLogs || []).map(l => typeof l === 'string' ? l : String(l.message || l.text || JSON.stringify(l))));

    // If still empty and recentErrors exist, fallback
    if (list.length === 0 && diagData?.recentErrors?.length) {
      list = diagData.recentErrors.map(e => String(e.message || e.text || JSON.stringify(e)));
    }

    if (logFilter === 'errors') {
      list = list.filter(l => /error|fail|exception|crash|fatal|uncaught/i.test(l));
    } else if (logFilter === 'sync') {
      list = list.filter(l => /syncengine|bds|voucher|incremental|masters|account|item/i.test(l));
    } else if (logFilter === 'whatsapp') {
      list = list.filter(l => /whatsapp|anti-ban|typing|communitybuilder|busyapi/i.test(l));
    } else if (logFilter === 'cron') {
      list = list.filter(l => /cron|queue|loyalty|watchdog|healthaudit|sqlexport/i.test(l));
    }

    if (logSearch && logSearch.trim()) {
      const q = logSearch.toLowerCase();
      list = list.filter(l => String(l).toLowerCase().includes(q));
    }
    return list;
  }, [terminalLogs, diagData, logFilter, logSearch]);

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.78)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10003,
      padding: '1rem',
      animation: 'fadeIn 0.15s ease-out'
    }} onClick={onClose}>
      <div 
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-strong)',
          borderRadius: '1.25rem',
          width: '100%',
          maxWidth: '920px',
          maxHeight: '92vh',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.85)',
          overflow: 'hidden',
          color: 'var(--text-primary)',
          display: 'flex',
          flexDirection: 'column'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '1.25rem 1.75rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '0.75rem',
              background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 4px 14px rgba(59, 130, 246, 0.35)',
              flexShrink: 0
            }}>
              <Globe size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                  Remote Online Diagnostics &amp; Error Sentinel
                </h3>
                <span style={{
                  padding: '0.22rem 0.65rem',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  borderRadius: '9999px',
                  letterSpacing: '0.03em',
                  backgroundColor: t.publicUrl ? 'rgba(16, 185, 129, 0.15)' : 'rgba(234, 179, 8, 0.15)',
                  color: t.publicUrl ? '#10b981' : '#eab308',
                  border: `1px solid ${t.publicUrl ? 'rgba(16, 185, 129, 0.35)' : 'rgba(234, 179, 8, 0.35)'}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: t.publicUrl ? '0 0 12px rgba(16, 185, 129, 0.2)' : 'none'
                }}>
                  <span style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    backgroundColor: t.publicUrl ? '#10b981' : '#eab308',
                    boxShadow: t.publicUrl ? '0 0 8px #10b981' : 'none'
                  }} />
                  {t.publicUrl ? 'CLOUD ACCESSIBLE' : 'LOCAL LAN ONLY'}
                </span>
              </div>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Inspect live errors, crash recovery telemetry, and server health from anywhere in the world
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={fetchDiagnostics}
              disabled={loading}
              title="Refresh live metrics"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.5rem',
                padding: '0.45rem',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '0.4rem',
                borderRadius: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Status Metrics Banner Row (Matching System UI Hero Row) */}
        <div style={{
          padding: '0.9rem 1.75rem',
          background: 'rgba(59, 130, 246, 0.04)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '1rem'
        }}>
          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Globe size={13} color="#3b82f6" /> Remote Cloud Gateway
            </div>
            <div style={{ fontSize: '0.92rem', fontWeight: 700, marginTop: '0.2rem', color: t.publicUrl ? '#10b981' : '#eab308' }}>
              {t.publicUrl ? 'Online (Zero Trust) 🟢' : 'Local LAN Only 🟡'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Laptop size={13} color="#8b5cf6" /> Host Machine &amp; Uptime
            </div>
            <div style={{ fontSize: '0.92rem', fontWeight: 700, marginTop: '0.2rem' }}>
              {m.hostname || 'Localhost'} • {m.uptimeSeconds ? (m.uptimeSeconds / 3600).toFixed(1) + ' hrs' : 'Active'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Database size={13} color="#10b981" /> SQLite &amp; BDS Sync
            </div>
            <div style={{ fontSize: '0.92rem', fontWeight: 700, marginTop: '0.2rem', color: d.status === 'OK' ? '#10b981' : '#ef4444' }}>
              {d.status === 'OK' ? `${d.vouchersCount || 0} Vouchers (WAL)` : 'Check Database'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <MessageSquare size={13} color="#06b6d4" /> WhatsApp Automation
            </div>
            <div style={{ fontSize: '0.92rem', fontWeight: 700, marginTop: '0.2rem', color: w.status === 'CONNECTED' ? '#10b981' : 'var(--text-primary)' }}>
              {w.status || 'Active'}
            </div>
          </div>
        </div>

        {/* Public Online Link Bar (Redesigned Cloud Accessible Bar) */}
        <div style={{
          padding: '0.9rem 1.75rem',
          background: 'rgba(59, 130, 246, 0.06)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: '280px' }}>
            <div style={{
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              background: t.publicUrl ? '#10b981' : '#eab308',
              boxShadow: t.publicUrl ? '0 0 10px #10b981' : 'none',
              flexShrink: 0
            }} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                Live Cloudflare Zero Trust Remote URL:
              </div>
              <div style={{
                fontFamily: 'monospace',
                fontSize: '0.86rem',
                color: 'var(--accent-primary)',
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                {t.publicUrl || 'Initializing secure public tunnel link...'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {t.publicUrl && (
              <>
                <button
                  onClick={() => copyPublicUrl(t.publicUrl)}
                  style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '0.5rem',
                    padding: '0.45rem 0.85rem',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    color: 'var(--text-primary)'
                  }}
                  title="Copy public URL to clipboard"
                >
                  {copiedUrl ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                  {copiedUrl ? 'Copied' : 'Copy Link'}
                </button>
                <a
                  href={t.publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                    color: '#fff',
                    borderRadius: '0.5rem',
                    padding: '0.45rem 0.85rem',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)'
                  }}
                  title="Open live remote instance in a new browser tab"
                >
                  <ExternalLink size={14} /> Open Online
                </a>
              </>
            )}

            <button
              onClick={() => executeRepairAction('tunnel-restart', 'Cloud Tunnel Reconnect')}
              disabled={Boolean(runningAction)}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.5rem',
                padding: '0.45rem 0.85rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: runningAction ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: 'var(--text-secondary)'
              }}
              title="Restart Cloudflare edge tunnel and obtain fresh live link"
            >
              <RotateCw size={14} className={runningAction === 'tunnel-restart' ? 'animate-spin' : ''} />
              Reconnect Cloud
            </button>

            <button
              onClick={copyDiagnosticReport}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.5rem',
                padding: '0.45rem 0.85rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: 'var(--text-primary)'
              }}
              title="Generate and copy formatted WhatsApp diagnostic report"
            >
              {copiedReport ? <Check size={14} color="#10b981" /> : <Share2 size={14} />}
              {copiedReport ? 'Copied' : 'Export Report'}
            </button>
          </div>
        </div>

        {/* Tab Selector */}
        <div style={{
          display: 'flex',
          borderBottom: '1px solid var(--border-subtle)',
          padding: '0 1.75rem',
          background: 'var(--bg-elevated)',
          gap: '1.25rem',
          overflowX: 'auto'
        }}>
          {[
            { id: 'overview', label: 'Health Matrix', icon: <Activity size={15} /> },
            { id: 'logs', label: `Live Terminal & Console (${filteredTerminalLogs.length})`, icon: <Terminal size={15} /> },
            { id: 'tools', label: 'Self-Healing Arsenal', icon: <Wrench size={15} /> },
            { id: 'supervisor', label: 'Host Supervisor & Power', icon: <Power size={15} /> }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background: 'none',
                border: 'none',
                borderBottom: activeTab === tab.id ? '2px solid #3b82f6' : '2px solid transparent',
                color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
                fontWeight: activeTab === tab.id ? 700 : 500,
                fontSize: '0.86rem',
                padding: '0.8rem 0',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                transition: 'all 0.15s ease',
                whiteSpace: 'nowrap'
              }}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Body */}
        <div style={{
          padding: '1.5rem 1.75rem',
          overflowY: 'auto',
          flex: 1
        }}>
          {/* Reconnecting / Recycling Banner */}
          {reconnecting && (
            <div style={{
              marginBottom: '1rem',
              padding: '0.85rem 1.25rem',
              borderRadius: '0.75rem',
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.2) 0%, rgba(16, 185, 129, 0.2) 100%)',
              border: '1px solid rgba(59, 130, 246, 0.45)',
              color: '#93c5fd',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              fontSize: '0.84rem',
              fontWeight: 600,
              boxShadow: '0 4px 16px rgba(59, 130, 246, 0.15)'
            }}>
              <RefreshCw size={18} className="animate-spin" />
              <span>Supervisor is cycling the backend service. Watching heartbeat and reconnecting automatically...</span>
            </div>
          )}

          {/* TAB 1: HEALTH MATRIX */}
          {activeTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '1rem'
              }}>
                {/* Machine / OS */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>Host Machine</span>
                    <Laptop size={16} color="#3b82f6" />
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 700 }}>{m.hostname || 'Local PC'}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                    {m.platform} • PID {m.pid}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                    RAM: {m.processRssMb} MB (Free {m.freeMemMb} MB)
                  </div>
                </div>

                {/* Database Health */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>SQLite Database</span>
                    <Database size={16} color="#10b981" />
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: d.status === 'OK' ? '#10b981' : '#ef4444' }}>
                    {d.status === 'OK' ? 'Healthy (WAL Mode)' : 'Database Alert'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                    {d.vouchersCount} Vouchers • {d.accountsCount} Parties
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                    Inventory: {d.itemsCount} Items indexed
                  </div>
                </div>

                {/* Real-Time BDS Watcher */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>Real-Time BDS Sync</span>
                    <Zap size={16} color="#eab308" />
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: b.status === 'ACTIVE' ? '#10b981' : '#eab308' }}>
                    {b.status || 'Active'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                    {b.totalTriggers || 0} sub-second syncs triggered
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.4rem', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    Watching: {b.watchedPath || 'Not configured'}
                  </div>
                </div>

                {/* Auto-Backup Status */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>Disaster Recovery</span>
                    <ShieldCheck size={16} color="#10b981" />
                  </div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: bk.lastBackupStatus === 'SUCCESS' ? '#10b981' : '#eab308' }}>
                    {bk.lastBackupStatus === 'SUCCESS' ? 'Protected ✅' : 'Backup Pending'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                    {bk.totalArchives} Archives ({bk.totalVaultSizeMb} MB)
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                    Scheduled: Daily at {bk.scheduleTime}
                  </div>
                </div>
              </div>

              {/* Recent Error Summary Card */}
              <div style={{
                padding: '1.25rem',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.85rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.92rem' }}>
                    <AlertTriangle size={16} color="#ef4444" />
                    <span>Recent Critical Issues &amp; Exceptions ({diagData?.recentErrors?.length || 0})</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <button
                      onClick={() => executeRepairAction('full-tuneup', 'Master 360° Tune-Up')}
                      disabled={Boolean(runningAction)}
                      style={{
                        background: 'rgba(59, 130, 246, 0.12)',
                        border: '1px solid rgba(59, 130, 246, 0.25)',
                        color: '#3b82f6',
                        borderRadius: '0.4rem',
                        padding: '0.2rem 0.6rem',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: runningAction ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem'
                      }}
                    >
                      {runningAction === 'full-tuneup' ? <RefreshCw size={12} className="animate-spin" /> : <Sparkles size={12} />}
                      1-Click Auto-Repair
                    </button>
                    <button
                      onClick={() => { setActiveTab('logs'); setLogFilter('errors'); }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--accent-primary)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      View All in Terminal &rarr;
                    </button>
                  </div>
                </div>

                {(!diagData?.recentErrors || diagData.recentErrors.length === 0) ? (
                  <div style={{ fontSize: '0.82rem', color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <CheckCircle2 size={16} /> Zero critical errors logged in current runtime session!
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {diagData.recentErrors.slice(-3).map((err, idx) => (
                      <div
                        key={idx}
                        style={{
                          background: 'rgba(239, 68, 68, 0.08)',
                          border: '1px solid rgba(239, 68, 68, 0.25)',
                          borderRadius: '0.5rem',
                          padding: '0.65rem 0.85rem',
                          fontSize: '0.78rem',
                          fontFamily: 'monospace',
                          color: '#f87171',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word'
                        }}
                      >
                        {String(err.message || err.text || JSON.stringify(err))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: LIVE TERMINAL & SERVER CONSOLE */}
          {activeTab === 'logs' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              
              {/* Header Info & Live Stream Status */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.85rem',
                padding: '0.85rem 1.15rem',
                background: 'rgba(59, 130, 246, 0.08)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                borderRadius: '0.85rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: 'rgba(59, 130, 246, 0.18)',
                    border: '1px solid rgba(59, 130, 246, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <Terminal size={20} color="#60a5fa" />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary, #f8fafc)' }}>
                        Live Terminal &amp; Server Console
                      </h4>
                      <span style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.15rem 0.55rem',
                        borderRadius: '9999px',
                        background: 'rgba(16, 185, 129, 0.15)',
                        color: '#34d399',
                        border: '1px solid rgba(16, 185, 129, 0.3)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#34d399', boxShadow: '0 0 6px #34d399' }} />
                        LIVE STREAM (2s)
                      </span>
                    </div>
                    <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.76rem', color: 'var(--text-secondary, #94a3b8)' }}>
                      Real-time Node.js stdout telemetry, Busy sync events, WhatsApp automation, and background CRON
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #64748b)' }}>
                    Buffer: <strong style={{ color: 'var(--accent-primary, #93c5fd)' }}>{filteredTerminalLogs.length}</strong> lines
                  </span>
                </div>
              </div>

              {/* Server Controls & Windows Startup Bar */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.85rem 1.15rem',
                background: 'var(--bg-elevated, #0f172a)',
                border: '1px solid var(--border-subtle, #1e293b)',
                borderRadius: '0.85rem',
                flexWrap: 'wrap',
                gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <Server size={17} color="var(--accent-primary, #38bdf8)" />
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary, #f8fafc)' }}>
                    Server Controls &amp; Windows Integration:
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                  {/* Start / Verify Backend */}
                  <button
                    onClick={handleStartBackend}
                    disabled={startingBackend}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.4rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: 'rgba(59, 130, 246, 0.18)',
                      color: '#60a5fa',
                      border: '1px solid rgba(59, 130, 246, 0.35)',
                      borderRadius: '0.5rem',
                      cursor: startingBackend ? 'not-allowed' : 'pointer'
                    }}
                    title="Checks status or triggers backend server on port 3001"
                  >
                    {startingBackend ? <RefreshCw size={13} className="animate-spin" /> : <Play size={13} />}
                    <span>{startingBackend ? 'Checking…' : 'Start / Verify Backend'}</span>
                  </button>

                  {/* Start / Launch Frontend */}
                  <button
                    onClick={handleStartFrontend}
                    disabled={startingFrontend}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.4rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: 'rgba(16, 185, 129, 0.18)',
                      color: '#34d399',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      borderRadius: '0.5rem',
                      cursor: startingFrontend ? 'not-allowed' : 'pointer'
                    }}
                    title="Launches Vite Frontend Dev Server in background"
                  >
                    {startingFrontend ? <RefreshCw size={13} className="animate-spin" /> : <Play size={13} />}
                    <span>{startingFrontend ? 'Launching…' : 'Start / Launch Frontend'}</span>
                  </button>

                  {/* Windows Startup Toggle */}
                  <button
                    onClick={handleToggleStartup}
                    disabled={togglingStartup}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.4rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: startupEnabled ? 'rgba(168, 85, 247, 0.2)' : 'rgba(245, 158, 11, 0.18)',
                      color: startupEnabled ? '#c084fc' : '#fbbf24',
                      border: startupEnabled ? '1px solid rgba(168, 85, 247, 0.4)' : '1px solid rgba(245, 158, 11, 0.35)',
                      borderRadius: '0.5rem',
                      cursor: togglingStartup ? 'not-allowed' : 'pointer'
                    }}
                    title="Enables automatic silent background startup of BusySync on Windows boot"
                  >
                    {togglingStartup ? (
                      <RefreshCw size={13} className="animate-spin" />
                    ) : startupEnabled ? (
                      <CheckCircle2 size={13} />
                    ) : (
                      <Power size={13} />
                    )}
                    <span>
                      {togglingStartup
                        ? 'Updating…'
                        : startupEnabled
                        ? 'Windows Startup: Enabled ✅'
                        : 'Add to Windows Startup'}
                    </span>
                  </button>

                  {/* Stop Servers */}
                  <button
                    onClick={handleStopAllServers}
                    disabled={stoppingServers}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.4rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background: 'rgba(239, 68, 68, 0.18)',
                      color: '#f87171',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      borderRadius: '0.5rem',
                      cursor: stoppingServers ? 'not-allowed' : 'pointer'
                    }}
                    title="Stops BusySync background servers and releases process locks"
                  >
                    {stoppingServers ? <RefreshCw size={13} className="animate-spin" /> : <PowerOff size={13} />}
                    <span>{stoppingServers ? 'Stopping…' : 'Stop Servers'}</span>
                  </button>
                </div>
              </div>

              {/* Status Banner */}
              {serverStatusBanner && (
                <div style={{
                  padding: '0.65rem 1rem',
                  borderRadius: '0.6rem',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  background: serverStatusBanner.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  border: `1px solid ${serverStatusBanner.type === 'success' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
                  color: serverStatusBanner.type === 'success' ? '#34d399' : '#f87171'
                }}>
                  {serverStatusBanner.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                  <span>{serverStatusBanner.message}</span>
                </div>
              )}

              {/* Toolbar: Category Chips, Search, Auto-Scroll, Copy, Clear */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem' }}>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {[
                    { id: 'all', label: 'All Streams' },
                    { id: 'errors', label: 'Errors & Warnings' },
                    { id: 'sync', label: 'SyncEngine & BDS' },
                    { id: 'whatsapp', label: 'WhatsApp & CRM' },
                    { id: 'cron', label: 'CRON & Queue' }
                  ].map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => setLogFilter(cat.id)}
                      style={{
                        background: logFilter === cat.id ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                        color: logFilter === cat.id ? '#fff' : 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '0.5rem',
                        padding: '0.35rem 0.65rem',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                  {/* Search Filter */}
                  <div style={{ position: 'relative', width: '180px' }}>
                    <Search size={13} style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                    <input
                      type="text"
                      placeholder="Filter text..."
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      style={{
                        padding: '0.35rem 0.6rem 0.35rem 1.8rem',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '0.5rem',
                        color: 'var(--text-primary)',
                        fontSize: '0.78rem',
                        width: '100%',
                        boxSizing: 'border-box',
                        outline: 'none'
                      }}
                    />
                  </div>

                  {/* Auto Scroll Checkbox */}
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', color: '#94a3b8', cursor: 'pointer', background: 'var(--bg-elevated)', padding: '0.35rem 0.65rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)' }}>
                    <input
                      type="checkbox"
                      checked={autoScrollLogs}
                      onChange={(e) => setAutoScrollLogs(e.target.checked)}
                      style={{ accentColor: '#3b82f6', cursor: 'pointer' }}
                    />
                    <span>Auto-Scroll</span>
                  </label>

                  {/* Copy Logs Button */}
                  <button
                    onClick={copyTerminalLogs}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.35rem 0.75rem',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      background: 'var(--bg-elevated)',
                      color: copiedTerminalLogs ? '#34d399' : '#e2e8f0',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.5rem',
                      cursor: 'pointer'
                    }}
                  >
                    {copiedTerminalLogs ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedTerminalLogs ? 'Copied!' : 'Copy'}</span>
                  </button>

                  {/* Clear Console Button */}
                  <button
                    onClick={handleClearTerminalLogs}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.35rem 0.75rem',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      background: 'rgba(239, 68, 68, 0.15)',
                      color: '#f87171',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      borderRadius: '0.5rem',
                      cursor: 'pointer'
                    }}
                  >
                    <Trash2 size={13} />
                    <span>Clear</span>
                  </button>
                </div>
              </div>

              {/* Terminal Window with High-Definition Syntax Highlighting */}
              <div style={{
                background: '#04070d',
                border: '1px solid #1e293b',
                borderRadius: '0.75rem',
                padding: '0.85rem 1rem',
                height: '420px',
                overflowY: 'auto',
                fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
                fontSize: '0.78rem',
                lineHeight: 1.55,
                color: '#cbd5e1',
                boxShadow: 'inset 0 2px 10px rgba(0, 0, 0, 0.8)'
              }}>
                {filteredTerminalLogs.length === 0 ? (
                  <div style={{ color: '#64748b', fontStyle: 'italic', textAlign: 'center', padding: '4rem 0' }}>
                    {logSearch ? 'No log lines match your filter.' : 'Live stream initialized. Listening for stdout/stderr logs...'}
                  </div>
                ) : (
                  filteredTerminalLogs.map((rawLine, i) => {
                    const line = typeof rawLine === 'string' ? rawLine : String(rawLine.message || rawLine.text || JSON.stringify(rawLine));
                    let color = '#cbd5e1';
                    let fontWeight = 400;

                    if (/error|failed|exception|fatal|uncaught/i.test(line)) {
                      color = '#f87171';
                      fontWeight = 600;
                    } else if (/warn|notice/i.test(line)) {
                      color = '#fbbf24';
                    } else if (line.includes('[SyncEngine]') || line.includes('BDS Watcher')) {
                      color = '#60a5fa';
                    } else if (line.includes('[WhatsApp') || line.includes('WhatsApp')) {
                      color = '#34d399';
                    } else if (line.includes('CRON') || line.includes('Loyalty')) {
                      color = '#c084fc';
                    } else if (line.includes('QUEUE')) {
                      color = '#38bdf8';
                    } else if (line.includes('success') || line.includes('ONLINE')) {
                      color = '#4ade80';
                    }

                    return (
                      <div key={i} style={{ color, fontWeight, wordBreak: 'break-word', whiteSpace: 'pre-wrap', marginBottom: '2px', display: 'flex', gap: '0.5rem' }}>
                        <span style={{ color: '#475569', userSelect: 'none', minWidth: '34px', textAlign: 'right', fontSize: '0.72rem' }}>
                          {i + 1}
                        </span>
                        <span style={{ flex: 1 }}>{line}</span>
                      </div>
                    );
                  })
                )}
                <div ref={terminalLogEndRef} />
              </div>

              {/* Terminal Footer */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', color: '#64748b', padding: '0 0.25rem' }}>
                <span>Host: <strong style={{ color: '#94a3b8' }}>{m.hostname || 'Localhost'}</strong> (PID: {m.pid || 'Active'})</span>
                <span>Auto-refreshing every 2s • Buffer holds up to 1,000 active entries</span>
              </div>

            </div>
          )}

          {/* TAB 3: EMERGENCY REPAIR TOOLS ARSENAL */}
          {activeTab === 'tools' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Master 1-Click System Tune-Up Banner */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.15) 0%, rgba(147, 51, 234, 0.15) 100%)',
                border: '1px solid rgba(147, 51, 234, 0.35)',
                borderRadius: '0.85rem',
                padding: '1.15rem 1.35rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '1rem',
                boxShadow: '0 4px 16px rgba(147, 51, 234, 0.1)'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, fontSize: '0.98rem', color: '#c084fc' }}>
                    <Sparkles size={18} />
                    <span>Master 360° System Tune-Up &amp; Auto-Healer</span>
                    <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem', borderRadius: '4px', background: '#9333ea', color: '#fff' }}>
                      RECOMMENDED
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                    Purges Chrome locks, checkpoints SQLite WAL, runs DB integrity doctor, clears stuck sync locks, and recalibrates BDS watcher in one click.
                  </div>
                </div>
                <button
                  onClick={() => executeRepairAction('full-tuneup', 'Master 360° Tune-Up')}
                  disabled={Boolean(runningAction)}
                  style={{
                    background: 'linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '0.65rem',
                    padding: '0.65rem 1.25rem',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: runningAction ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    flexShrink: 0,
                    boxShadow: '0 4px 14px rgba(139, 92, 246, 0.35)'
                  }}
                >
                  {runningAction === 'full-tuneup' ? <RefreshCw size={15} className="animate-spin" /> : <Sparkles size={15} />}
                  Run 360° Tune-Up
                </button>
              </div>

              {/* Action Feedback Banner */}
              {lastActionResult && (
                <div style={{
                  padding: '0.85rem 1.15rem',
                  borderRadius: '0.75rem',
                  background: lastActionResult.success ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                  border: `1px solid ${lastActionResult.success ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                  color: lastActionResult.success ? '#34d399' : '#f87171',
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem'
                }}>
                  {lastActionResult.success ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                  <span style={{ fontWeight: 600 }}>
                    {lastActionResult.message || lastActionResult.error}
                  </span>
                </div>
              )}

              {/* Grid of Specialized Repair Tools */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '0.85rem' }}>
                {/* 1. Chrome Locks & WAL Checkpoint */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem' }}>
                      <Wrench size={16} color="#3b82f6" />
                      <span>Chrome Locks &amp; WAL Truncate</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Kills dead DevToolsActivePort locks, forces SQLite WAL checkpoint, and auto-heals blank party names.
                    </div>
                  </div>
                  <button
                    onClick={() => executeRepairAction('chrome-locks-wal', 'Lock & WAL Repair')}
                    disabled={Boolean(runningAction)}
                    style={{
                      background: 'rgba(59, 130, 246, 0.15)',
                      color: '#3b82f6',
                      border: '1px solid rgba(59, 130, 246, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: runningAction ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {runningAction === 'chrome-locks-wal' ? <RefreshCw size={14} className="animate-spin" /> : <Wrench size={14} />}
                    Clean Locks &amp; Checkpoint
                  </button>
                </div>

                {/* 2. SQLite Database Doctor */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem' }}>
                      <Database size={16} color="#10b981" />
                      <span>SQLite Database Doctor &amp; Index Rebuilder</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Runs PRAGMA integrity_check, re-indexes corrupt B-trees, tests foreign keys, and defragments pages.
                    </div>
                  </div>
                  <button
                    onClick={() => executeRepairAction('db-doctor-vacuum', 'DB Doctor')}
                    disabled={Boolean(runningAction)}
                    style={{
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: '#10b981',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: runningAction ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {runningAction === 'db-doctor-vacuum' ? <RefreshCw size={14} className="animate-spin" /> : <Database size={14} />}
                    Run DB Doctor &amp; Reindex
                  </button>
                </div>

                {/* 3. WhatsApp Session Purge */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem' }}>
                      <MessageSquare size={16} color="#22c55e" />
                      <span>WhatsApp Session Cleanse &amp; Respawn</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Safely terminates zombie Chrome sessions, purges auth locks, and spins up a clean WhatsApp instance.
                    </div>
                  </div>
                  <button
                    onClick={() => executeRepairAction('whatsapp-reset', 'WhatsApp Reset')}
                    disabled={Boolean(runningAction)}
                    style={{
                      background: 'rgba(34, 197, 94, 0.15)',
                      color: '#22c55e',
                      border: '1px solid rgba(34, 197, 94, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: runningAction ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {runningAction === 'whatsapp-reset' ? <RefreshCw size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                    Clean &amp; Respawn WhatsApp
                  </button>
                </div>

                {/* 4. Cloudflare Tunnel Reconnect */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem' }}>
                      <Globe size={16} color="#06b6d4" />
                      <span>Cloudflare Tunnel Edge Reconnect</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Kills existing cloudflared worker and initiates a fresh edge connection for public online access.
                    </div>
                  </div>
                  <button
                    onClick={() => executeRepairAction('tunnel-restart', 'Cloudflare Tunnel Restart')}
                    disabled={Boolean(runningAction)}
                    style={{
                      background: 'rgba(6, 182, 212, 0.15)',
                      color: '#06b6d4',
                      border: '1px solid rgba(6, 182, 212, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: runningAction ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {runningAction === 'tunnel-restart' ? <RefreshCw size={14} className="animate-spin" /> : <Globe size={14} />}
                    Reconnect Cloudflare Tunnel
                  </button>
                </div>

                {/* 5. BDS Watcher Recalibration */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem' }}>
                      <FolderSync size={16} color="#f59e0b" />
                      <span>BDS File Watcher Recalibration</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Verifies read permissions on Busy data path and re-attaches real-time chokidar event listeners.
                    </div>
                  </div>
                  <button
                    onClick={() => executeRepairAction('watcher-restart', 'BDS Watcher Restart')}
                    disabled={Boolean(runningAction)}
                    style={{
                      background: 'rgba(245, 158, 11, 0.15)',
                      color: '#f59e0b',
                      border: '1px solid rgba(245, 158, 11, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: runningAction ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {runningAction === 'watcher-restart' ? <RefreshCw size={14} className="animate-spin" /> : <FolderSync size={14} />}
                    Recalibrate BDS Watcher
                  </button>
                </div>

                {/* 6. Clear Stuck Sync Lock */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem' }}>
                      <Unlock size={16} color="#e11d48" />
                      <span>Unlock Stuck Synchronization Lock</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Frees the isSyncing mutex flag if a previous synchronization crashed or was interrupted mid-way.
                    </div>
                  </div>
                  <button
                    onClick={() => executeRepairAction('sync-reset', 'Unlock Sync Lock')}
                    disabled={Boolean(runningAction)}
                    style={{
                      background: 'rgba(225, 29, 72, 0.15)',
                      color: '#e11d48',
                      border: '1px solid rgba(225, 29, 72, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: runningAction ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {runningAction === 'sync-reset' ? <RefreshCw size={14} className="animate-spin" /> : <Unlock size={14} />}
                    Unlock Sync Process
                  </button>
                </div>

                {/* 7. Emergency Instant Backup Snapshot */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem' }}>
                      <Archive size={16} color="#8b5cf6" />
                      <span>Instant Emergency Backup Snapshot</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Immediately creates a verified, compressed .zip vault with SHA-256 integrity checksum.
                    </div>
                  </div>
                  <button
                    onClick={() => executeRepairAction('create-backup', 'Instant Backup')}
                    disabled={Boolean(runningAction)}
                    style={{
                      background: 'rgba(139, 92, 246, 0.15)',
                      color: '#8b5cf6',
                      border: '1px solid rgba(139, 92, 246, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: runningAction ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {runningAction === 'create-backup' ? <RefreshCw size={14} className="animate-spin" /> : <Archive size={14} />}
                    Snapshot Vault Now
                  </button>
                </div>

                {/* 8. Force Immediate Incremental Sync */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem' }}>
                      <Zap size={16} color="#10b981" />
                      <span>Force Immediate Incremental Sync</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Manually pulls latest vouchers and party accounts from Busy BDS files directly into SQLite.
                    </div>
                  </div>
                  <button
                    onClick={() => executeRepairAction('sync-now', 'Force Incremental Sync')}
                    disabled={Boolean(runningAction)}
                    style={{
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: '#10b981',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: runningAction ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {runningAction === 'sync-now' ? <RefreshCw size={14} className="animate-spin" /> : <Zap size={14} />}
                    Force Sync Now
                  </button>
                </div>

                {/* 9. Flush Server Log Buffer */}
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.88rem' }}>
                      <Trash2 size={16} color="#94a3b8" />
                      <span>Flush In-Memory Log Buffer</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      Clears circular log stream and resets error counters to isolate new events cleanly.
                    </div>
                  </div>
                  <button
                    onClick={() => executeRepairAction('clear-logs', 'Flush Logs')}
                    disabled={Boolean(runningAction)}
                    style={{
                      background: 'rgba(148, 163, 184, 0.15)',
                      color: '#cbd5e1',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      borderRadius: '0.5rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: runningAction ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    {runningAction === 'clear-logs' ? <RefreshCw size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    Flush Log Stream
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: REMOTE SUPERVISOR & POWER CONTROL (NO ANYDESK) */}
          {activeTab === 'supervisor' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Supervisor Status Header */}
              <div style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.85rem',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.95rem' }}>
                    <Power size={18} color="#3b82f6" />
                    <span>Remote Supervisor Watchdog (Autonomous Daemon Controller)</span>
                  </div>
                  <span style={{
                    padding: '0.2rem 0.6rem',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    borderRadius: '9999px',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#10b981',
                    border: '1px solid rgba(16, 185, 129, 0.3)'
                  }}>
                    WATCHDOG ARMED &amp; SUPERVISING
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Remotely control application process lifecycles and background workers without AnyDesk, TeamViewer, or physical access. The autonomous supervisor intercepts recovery commands, clears orphaned process locks, handles crash backoffs, and maintains persistent service availability.
                </div>
              </div>

              {/* Controls Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '0.85rem' }}>
                {/* 1. Graceful Backend Restart */}
                <div style={{
                  padding: '1.15rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.85rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.9rem' }}>
                      <RotateCw size={16} color="#3b82f6" />
                      <span>Graceful Backend Service Restart</span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem', lineHeight: 1.4 }}>
                      Sends a recycling signal to the watchdog supervisor. Kills the current Node worker, clears port 3001, and relaunches fresh in ~3 seconds.
                    </div>
                  </div>
                  <button
                    onClick={() => executeSupervisorAction('restart-backend', 'Backend Restart')}
                    disabled={Boolean(runningAction) || reconnecting}
                    style={{
                      background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '0.5rem',
                      padding: '0.55rem 1rem',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: runningAction || reconnecting ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.45rem'
                    }}
                  >
                    {runningAction === 'restart-backend' ? <RefreshCw size={14} className="animate-spin" /> : <RotateCw size={14} />}
                    Restart Backend Worker (3s)
                  </button>
                </div>

                {/* 2. Cold Full-Stack Recycle */}
                <div style={{
                  padding: '1.15rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.85rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.9rem' }}>
                      <Zap size={16} color="#f59e0b" />
                      <span>Full-Stack Cold Recycle &amp; Port Purge</span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem', lineHeight: 1.4 }}>
                      Hard-kills all orphaned node.exe and chrome.exe background processes on Windows, flushes SQLite WAL, and boots both frontend &amp; backend from scratch.
                    </div>
                  </div>
                  <button
                    onClick={() => executeSupervisorAction('clean-recycle', 'Cold Recycle')}
                    disabled={Boolean(runningAction) || reconnecting}
                    style={{
                      background: 'rgba(245, 158, 11, 0.15)',
                      color: '#f59e0b',
                      border: '1px solid rgba(245, 158, 11, 0.35)',
                      borderRadius: '0.5rem',
                      padding: '0.55rem 1rem',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: runningAction || reconnecting ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.45rem'
                    }}
                  >
                    {runningAction === 'clean-recycle' ? <RefreshCw size={14} className="animate-spin" /> : <Zap size={14} />}
                    Full Cold Recycle (5s)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

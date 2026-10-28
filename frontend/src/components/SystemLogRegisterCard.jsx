import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Activity, 
  RefreshCw, 
  Trash2, 
  Download, 
  Search, 
  Sparkles, 
  ShieldCheck, 
  EyeOff, 
  Eye, 
  CheckCircle2, 
  Clock, 
  Monitor, 
  MousePointer, 
  LogIn, 
  AlertTriangle,
  FileSpreadsheet
} from 'lucide-react';
import toast from 'react-hot-toast';
import { usePrivacy } from '../contexts/PrivacyContext';

const ACTION_COLORS = {
  PAGE_VIEW: { bg: 'rgba(59, 130, 246, 0.15)', text: '#3b82f6', border: 'rgba(59, 130, 246, 0.35)', icon: Monitor },
  CLICK: { bg: 'rgba(139, 92, 246, 0.15)', text: '#8b5cf6', border: 'rgba(139, 92, 246, 0.35)', icon: MousePointer },
  LOGIN: { bg: 'rgba(16, 185, 129, 0.15)', text: '#10b981', border: 'rgba(16, 185, 129, 0.35)', icon: LogIn },
  PUSH_ATTEMPT: { bg: 'rgba(245, 158, 11, 0.15)', text: '#f59e0b', border: 'rgba(245, 158, 11, 0.35)', icon: AlertTriangle },
  EXPORT: { bg: 'rgba(6, 182, 212, 0.15)', text: '#06b6d4', border: 'rgba(6, 182, 212, 0.35)', icon: Download },
  SEARCH: { bg: 'rgba(236, 72, 153, 0.15)', text: '#ec4899', border: 'rgba(236, 72, 153, 0.35)', icon: Search },
};

const PAGE_LABELS = {
  '/': 'Executive Dashboard',
  '/sales': 'Sales Analytics',
  '/purchase': 'Purchase Analytics',
  '/inventory': 'Inventory',
  '/customer': 'Customer Directory & RFM',
  '/supplier': 'Supplier Analytics',
  '/excise-import': 'Excise Purchase Inward',
  '/liquor': 'Excise Liquor Suite',
  '/day-book': 'Day Book Register',
  '/outstanding': 'Outstanding Analytics',
  '/payment-analytics': 'Payment Analytics',
  '/settings': 'Settings & System',
  '/login': 'Authentication Gate'
};

const SystemLogRegisterCard = () => {
  const { isDemoMode, toggleDemoMode } = usePrivacy();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [clearing, setClearing] = useState(false);

  const fetchLogs = useCallback(async (showToast = false) => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/demo-logs');
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        if (showToast) toast.success(`System logs refreshed (${data.logs?.length || 0} entries)`);
      } else {
        if (showToast) toast.error('Failed to load system logs');
      }
    } catch (err) {
      if (showToast) toast.error('Error fetching logs: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLogs(false);
    const interval = setInterval(() => {
      fetchLogs(false);
    }, 8000);
    return () => clearInterval(interval);
  }, [fetchLogs]);

  const handleClearLogs = async () => {
    if (!window.confirm('Are you sure you want to clear all records from the System Log Register?')) {
      return;
    }
    setClearing(true);
    try {
      const res = await fetch('/api/auth/demo-logs', { method: 'DELETE' });
      if (res.ok) {
        setLogs([]);
        toast.success('System Log Register cleared.');
      } else {
        toast.error('Could not clear logs.');
      }
    } catch (err) {
      toast.error('Clear failed: ' + err.message);
    } finally {
      setClearing(false);
    }
  };

  const exportCsv = () => {
    if (logs.length === 0) {
      toast.error('No logs available to export.');
      return;
    }

    const headers = ['Entry ID', 'Timestamp', 'Formatted Time', 'User', 'Action', 'Page / Screen', 'Details', 'IP Address'];
    const rows = logs.map(l => [
      `"${l.id || ''}"`,
      `"${l.timestamp || ''}"`,
      `"${l.formattedTime || ''}"`,
      `"${l.user || l.username || 'demo'}"`,
      `"${l.action || 'PAGE_VISIT'}"`,
      `"${PAGE_LABELS[l.page] || l.page || '/'}"`,
      `"${(l.details || '').replace(/"/g, '""')}"`,
      `"${l.ip || '127.0.0.1'}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `System_Log_Register_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('System Log Register exported to CSV!');
  };

  const filteredLogs = useMemo(() => {
    return logs.filter(l => {
      if (actionFilter !== 'ALL' && l.action !== actionFilter) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const screen = (PAGE_LABELS[l.page] || l.page || '').toLowerCase();
        const details = (l.details || '').toLowerCase();
        const action = (l.action || '').toLowerCase();
        return screen.includes(q) || details.includes(q) || action.includes(q);
      }
      return true;
    });
  }, [logs, actionFilter, searchTerm]);

  return (
    <div className="content-card demo-system-log-table" style={{ width: '100%', padding: '1.75rem', boxSizing: 'border-box' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            background: 'rgba(245, 158, 11, 0.18)',
            color: '#f59e0b',
            border: '1px solid rgba(245, 158, 11, 0.35)'
          }}>
            <Activity size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.18rem', fontWeight: 700 }}>
                System Log Register (Demo &amp; Session Audit)
              </h3>
              <span style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                padding: '0.2rem 0.65rem',
                borderRadius: '999px',
                background: isDemoMode ? 'rgba(245, 158, 11, 0.2)' : 'rgba(148, 163, 184, 0.15)',
                color: isDemoMode ? '#f59e0b' : 'var(--text-tertiary)',
                border: isDemoMode ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid var(--border-subtle)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}>
                <span style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  background: isDemoMode ? '#f59e0b' : '#94a3b8',
                  boxShadow: isDemoMode ? '0 0 8px #f59e0b' : 'none'
                }} />
                {isDemoMode ? 'DEMO AUDIT ACTIVE' : 'STANDBY'}
              </span>
            </div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginTop: '0.2rem' }}>
              Live audit ledger tracking all screen visits, actions, and interactions performed by demo guests.
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => fetchLogs(true)}
            disabled={loading}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-tertiary)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
            title="Refresh logs from backend"
          >
            <RefreshCw size={13} className={loading ? 'spinning-loader' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={exportCsv}
            disabled={logs.length === 0}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid rgba(6, 182, 212, 0.4)',
              background: 'rgba(6, 182, 212, 0.12)',
              color: '#06b6d4',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: logs.length === 0 ? 'not-allowed' : 'pointer',
              opacity: logs.length === 0 ? 0.5 : 1
            }}
            title="Download CSV report of demo session logs"
          >
            <Download size={13} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={handleClearLogs}
            disabled={clearing || logs.length === 0}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.4rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              background: 'rgba(239, 68, 68, 0.1)',
              color: '#ef4444',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: logs.length === 0 ? 'not-allowed' : 'pointer',
              opacity: logs.length === 0 ? 0.5 : 1
            }}
            title="Clear all demo session audit logs"
          >
            <Trash2 size={13} />
            <span>Clear Logs</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
        {/* KPI 1: Total Logs */}
        <div style={{
          padding: '1rem',
          borderRadius: '10px',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.25rem'
        }}>
          <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontWeight: 700, letterSpacing: '0.04em' }}>
            Total Audit Entries
          </span>
          <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {logs.length}
          </span>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
            Recorded interactions
          </span>
        </div>

        {/* KPI 2: Demo Mode Toggle */}
        <div style={{
          padding: '1rem',
          borderRadius: '10px',
          background: isDemoMode ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-tertiary)',
          border: isDemoMode ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem'
        }}>
          <div>
            <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', color: isDemoMode ? '#f59e0b' : 'var(--text-tertiary)', fontWeight: 700, letterSpacing: '0.04em' }}>
              Demo Presentation
            </span>
            <div style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
              {isDemoMode ? 'Active (Full Numbers Visible)' : 'Disabled'}
            </div>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              {isDemoMode ? 'Realistic 1-year synthetic figures & transactions visible' : 'Full real figures visible'}
            </span>
          </div>

          <label style={{ position: 'relative', display: 'inline-block', width: '48px', height: '24px', flexShrink: 0 }}>
            <input
              type="checkbox"
              checked={isDemoMode}
              onChange={(e) => toggleDemoMode(e.target.checked)}
              style={{ opacity: 0, width: 0, height: 0 }}
            />
            <span style={{
              position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: isDemoMode ? '#f59e0b' : 'var(--glass-border)',
              transition: '0.3s', borderRadius: '34px',
              boxShadow: isDemoMode ? '0 0 10px rgba(245, 158, 11, 0.4)' : 'none'
            }}>
              <span style={{
                position: 'absolute', content: '""', height: '18px', width: '18px', left: '3px', bottom: '3px',
                backgroundColor: 'var(--text-primary)', transition: '0.3s', borderRadius: '50%',
                transform: isDemoMode ? 'translateX(24px)' : 'none'
              }} />
            </span>
          </label>
        </div>

        {/* KPI 3: Privacy Masking Protection */}
        <div style={{
          padding: '1rem',
          borderRadius: '10px',
          background: 'var(--bg-tertiary)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.25rem'
        }}>
          <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontWeight: 700, letterSpacing: '0.04em' }}>
            Data Masking Rules
          </span>
          <span style={{ fontSize: '0.98rem', fontWeight: 700, color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <ShieldCheck size={16} /> Names &amp; Numbers
          </span>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Party, customer, phone, ₹ amount masked with <code style={{ fontFamily: 'monospace' }}>****</code>
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '220px' }}>
          <div style={{ position: 'relative', width: '100%' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            <input
              type="text"
              placeholder="Search by screen, action, or activity..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem 0.5rem 2.2rem',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-primary)',
                color: 'var(--text-primary)',
                fontSize: '0.84rem'
              }}
            />
          </div>
        </div>

        {/* Action Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          {['ALL', 'PAGE_VIEW', 'CLICK', 'LOGIN', 'PUSH_ATTEMPT', 'EXPORT'].map(act => (
            <button
              key={act}
              type="button"
              onClick={() => setActionFilter(act)}
              style={{
                padding: '0.35rem 0.7rem',
                borderRadius: '6px',
                border: actionFilter === act ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                background: actionFilter === act ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-tertiary)',
                color: actionFilter === act ? 'var(--accent-primary)' : 'var(--text-secondary)',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {act === 'ALL' ? 'All Events' : act.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Logs Table */}
      <div style={{
        overflowX: 'auto',
        borderRadius: '8px',
        border: '1px solid var(--border-subtle)',
        background: 'var(--bg-primary)',
        maxHeight: '420px',
        overflowY: 'auto'
      }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
          <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-secondary)', zIndex: 2 }}>
            <tr style={{ borderBottom: '1px solid var(--border-strong)', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontSize: '0.7rem', letterSpacing: '0.04em' }}>
              <th style={{ padding: '0.65rem 0.85rem', width: '50px' }}>#</th>
              <th style={{ padding: '0.65rem 0.85rem', width: '180px' }}>Time</th>
              <th style={{ padding: '0.65rem 0.85rem', width: '130px' }}>Action</th>
              <th style={{ padding: '0.65rem 0.85rem', width: '180px' }}>Screen / Module</th>
              <th style={{ padding: '0.65rem 0.85rem' }}>Activity Details</th>
              <th style={{ padding: '0.65rem 0.85rem', width: '120px' }}>Session / IP</th>
            </tr>
          </thead>
          <tbody>
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-secondary)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                    <Activity size={24} style={{ color: 'var(--text-tertiary)', opacity: 0.6 }} />
                    <span style={{ fontWeight: 600 }}>No activity log entries found</span>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                      In Demo Mode, all screen navigation, searches, and button clicks are automatically recorded here.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              filteredLogs.map((log, idx) => {
                const actCfg = ACTION_COLORS[log.action] || ACTION_COLORS.PAGE_VIEW;
                const ActIcon = actCfg.icon;
                return (
                  <tr key={log.id || idx} style={{ borderBottom: '1px solid var(--border-subtle)', transition: 'background 0.15s ease' }}>
                    <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-tertiary)', fontSize: '0.74rem' }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', fontSize: '0.76rem', fontFamily: 'monospace' }}>
                      <Clock size={11} style={{ display: 'inline', marginRight: '4px', verticalAlign: '-1px' }} />
                      {log.formattedTime || new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', whiteSpace: 'nowrap' }}>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.15rem 0.55rem',
                        borderRadius: '999px',
                        background: actCfg.bg,
                        color: actCfg.text,
                        border: `1px solid ${actCfg.border}`,
                        fontSize: '0.68rem',
                        fontWeight: 700
                      }}>
                        <ActIcon size={10} />
                        {log.action}
                      </span>
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {PAGE_LABELS[log.page] || log.page || '/'}
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                      {log.details || '—'}
                    </td>
                    <td style={{ padding: '0.65rem 0.85rem', color: 'var(--text-tertiary)', fontSize: '0.74rem', whiteSpace: 'nowrap' }}>
                      <div>{log.user || log.username || 'demo'}</div>
                      <div style={{ fontSize: '0.68rem', fontFamily: 'monospace' }}>{log.ip || '127.0.0.1'}</div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default SystemLogRegisterCard;

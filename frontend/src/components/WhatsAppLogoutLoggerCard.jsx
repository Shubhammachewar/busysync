/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect } from 'react';
import { 
  RefreshCw, Trash2, Clock, ShieldAlert, 
  ChevronDown, ChevronUp, CheckCircle2, Terminal, 
} from 'lucide-react';

const WhatsAppLogoutLoggerCard = ({ limit = 5, title = "WhatsApp Disconnect & Logout Diagnostic Logger", compact = false }) => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [expandedDetails, setExpandedDetails] = useState({});

  const formatTimeAgo = (ts) => {
    if (!ts) return 'Just now';
    try {
      const diffSec = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
      if (diffSec < 60) return `${diffSec}s ago`;
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `${diffHr}h ago`;
      const diffDays = Math.floor(diffHr / 24);
      return `${diffDays}d ago`;
    } catch {
      return 'Recently';
    }
  };

  async function fetchLogs() {
    try {
      setLoading(true);
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`http://${host}:3001/api/crm/whatsapp-logout-logs?limit=${limit}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data.logs) ? data.logs : []);
      }
    } catch (err) {
      console.error('Failed to fetch WhatsApp logout diagnostic logs:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    if (!window.confirm('Are you sure you want to clear WhatsApp logout diagnostic history?')) return;
    try {
      setClearing(true);
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`http://${host}:3001/api/crm/whatsapp-logout-logs/clear`, { method: 'POST' });
      if (res.ok) {
        setLogs([]);
      }
    } catch (err) {
      console.error('Failed to clear logout logs:', err);
    } finally {
      setClearing(false);
    }
  };

  const toggleDetails = (id) => {
    setExpandedDetails(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit]);

  return (
    <div className="content-card animate-fade-in" style={{ width: '100%', boxSizing: 'border-box' }}>
      
      {/* Unified System Card Header */}
      <div className="content-card-header" style={{ flexWrap: 'wrap', gap: '0.75rem', padding: compact ? '0.75rem 1rem' : '1rem 1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(245, 158, 11, 0.12)',
            border: '1px solid rgba(245, 158, 11, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent-warning)',
            flexShrink: 0
          }}>
            <ShieldAlert size={18} />
          </div>
          <div>
            <h3 className="content-card-title" style={{ margin: 0, fontSize: compact ? '0.88rem' : '0.98rem', fontWeight: 700 }}>
              {title}
            </h3>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', marginTop: '0.15rem', display: 'block' }}>
              Real-time audit telemetry &amp; root-cause diagnosis for disconnects and session revocations
            </span>
          </div>
        </div>

        {/* Header Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <span style={{
            fontSize: '0.72rem',
            padding: '0.2rem 0.55rem',
            borderRadius: '20px',
            background: 'var(--glass-bg-subtle)',
            color: 'var(--accent-primary)',
            fontWeight: 600,
            border: 'var(--border-subtle)'
          }}>
            {logs.length} / {limit} Events
          </span>

          <button
            onClick={fetchLogs}
            disabled={loading}
            className="btn btn-secondary btn-sm"
            style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '0.35rem', 
              fontSize: '0.76rem',
              cursor: loading ? 'not-allowed' : 'pointer'
            }}
            title="Refresh WhatsApp Disconnect Logs"
          >
            <RefreshCw size={12} className={loading ? 'spin' : ''} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          {logs.length > 0 && (
            <button
              onClick={handleClear}
              disabled={clearing}
              className="btn btn-danger btn-sm"
              style={{
                fontSize: '0.76rem',
                cursor: clearing ? 'not-allowed' : 'pointer'
              }}
              title="Clear Disconnect Audit History"
            >
              <Trash2 size={12} />
              <span>{clearing ? 'Clearing...' : 'Clear Logs'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Card Content Body */}
      <div className="content-card-body" style={{ padding: compact ? '1rem' : '1.25rem' }}>
        {loading && logs.length === 0 ? (
          <div style={{ 
            padding: '2.5rem 1.5rem', 
            textAlign: 'center', 
            color: 'var(--text-tertiary)',
            fontSize: '0.84rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.75rem'
          }}>
            <RefreshCw size={22} className="spin" color="var(--accent-primary)" />
            <span>Loading WhatsApp disconnect diagnostic logs...</span>
          </div>
        ) : logs.length === 0 ? (
          <div style={{
            padding: '2rem 1.5rem',
            textAlign: 'center',
            borderRadius: 'var(--radius-md)',
            background: 'var(--glass-bg-subtle)',
            border: '1px dashed var(--glass-border-strong)'
          }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 0.75rem',
              color: 'var(--accent-success)'
            }}>
              <CheckCircle2 size={22} />
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
              No Recent Logout Events Recorded
            </div>
            <div style={{ fontSize: '0.79rem', color: 'var(--text-secondary)', marginTop: '0.35rem', maxWidth: '440px', margin: '0.35rem auto 0', lineHeight: 1.5 }}>
              WhatsApp session is stable and healthy. Whenever a disconnection or server-side revocation occurs, the diagnostic root cause and resolution steps will appear here.
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {logs.map((log, index) => {
              const isExpanded = !!expandedDetails[log.id];
              const badgeColor = (log.badgeColor && log.badgeColor.startsWith('#')) ? log.badgeColor : '#ef4444';

              return (
                <div
                  key={log.id || index}
                  style={{
                    padding: '1rem 1.15rem',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-primary)',
                    border: 'var(--border-subtle)',
                    borderLeft: `4px solid ${badgeColor}`,
                    boxShadow: 'var(--shadow-sm)',
                    transition: 'all var(--transition-fast)'
                  }}
                >
                  {/* Event Top Bar */}
                  <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between', 
                    flexWrap: 'wrap', 
                    gap: '0.55rem',
                    marginBottom: '0.55rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.18rem 0.55rem',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        background: `${badgeColor}18`,
                        color: badgeColor,
                        border: `1px solid ${badgeColor}35`
                      }}>
                        <span>{log.icon || '⚠️'}</span>
                        <span>#{index + 1}</span>
                        <span>{log.reasonCode}</span>
                      </span>

                      <span style={{ 
                        fontSize: '0.88rem', 
                        fontWeight: 700, 
                        color: 'var(--text-primary)' 
                      }}>
                        {log.reasonTitle}
                      </span>
                    </div>

                    <div style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: '0.35rem', 
                      fontSize: '0.74rem', 
                      color: 'var(--text-tertiary)' 
                    }}>
                      <Clock size={12} />
                      <span>{log.timeAgo || formatTimeAgo(log.timestamp)}</span>
                      <span style={{ opacity: 0.5 }}>•</span>
                      <span>{log.formattedTime || log.timeFormatted || (log.timestamp ? new Date(log.timestamp).toLocaleString() : '')}</span>
                    </div>
                  </div>

                  {/* Description & Root Cause */}
                  <div style={{ 
                    fontSize: '0.81rem', 
                    color: 'var(--text-secondary)', 
                    lineHeight: 1.5,
                    marginBottom: '0.65rem' 
                  }}>
                    <strong style={{ color: 'var(--text-primary)' }}>Root Cause: </strong>
                    {log.description}
                  </div>

                  {/* Actionable Advice / Solution Callout */}
                  {log.advice && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.55rem',
                      padding: '0.65rem 0.85rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(16, 185, 129, 0.08)',
                      border: '1px solid rgba(16, 185, 129, 0.22)',
                      marginBottom: '0.55rem'
                    }}>
                      <span style={{ fontSize: '0.95rem', lineHeight: 1, marginTop: '0.05rem' }}>💡</span>
                      <div style={{ fontSize: '0.79rem', lineHeight: 1.5, color: 'var(--text-primary)' }}>
                        <strong style={{ color: 'var(--accent-success)' }}>Recommended Action / Fix: </strong>
                        {log.advice}
                      </div>
                    </div>
                  )}

                  {/* Technical Details Toggle */}
                  {log.details && (
                    <div>
                      <button
                        onClick={() => toggleDetails(log.id)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--text-tertiary)',
                          fontSize: '0.73rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          cursor: 'pointer',
                          padding: '0.15rem 0',
                          transition: 'color var(--transition-fast)'
                        }}
                        onMouseEnter={e => e.currentTarget.style.color = 'var(--text-primary)'}
                        onMouseLeave={e => e.currentTarget.style.color = 'var(--text-tertiary)'}
                      >
                        <Terminal size={12} />
                        <span>{isExpanded ? 'Hide Technical Diagnostic Details' : 'View Technical Diagnostic Details'}</span>
                        {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      </button>

                      {isExpanded && (
                        <pre style={{
                          marginTop: '0.4rem',
                          padding: '0.65rem 0.85rem',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-tertiary)',
                          border: 'var(--border-subtle)',
                          color: 'var(--accent-info)',
                          fontSize: '0.73rem',
                          fontFamily: 'Consolas, Monaco, "Courier New", monospace',
                          overflowX: 'auto',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-all',
                          lineHeight: 1.45
                        }}>
                          {typeof log.details === 'object' ? JSON.stringify(log.details, null, 2) : String(log.details)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default WhatsAppLogoutLoggerCard;

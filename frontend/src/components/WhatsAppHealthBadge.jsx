import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Zap } from 'lucide-react';

const WhatsAppHealthBadge = ({ showFullDetails = false }) => {
  const navigate = useNavigate();
  const [waHealth, setWaHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchHealth = useCallback(async () => {
    try {
      // 1. Fetch live engine status (Baileys / wwebjs)
      const statusRes = await fetch('/api/crm/whatsapp/status').catch(() => null);
      let statusData = null;
      if (statusRes && statusRes.ok) {
        statusData = await statusRes.json().catch(() => null);
      }

      // 2. Fetch health telemetry
      const healthRes = await fetch('/api/crm/whatsapp/health-status').catch(() => null);
      let healthData = null;
      if (healthRes && healthRes.ok) {
        healthData = await healthRes.json().catch(() => null);
      }

      const rawStatus = statusData?.status || healthData?.status || 'DISCONNECTED';
      const isConn = rawStatus === 'CONNECTED';
      const isInit = rawStatus === 'INITIALIZING' || rawStatus === 'CONNECTING';

      const mergedHealth = {
        ...healthData,
        ...statusData,
        status: rawStatus,
        pushname: statusData?.info?.pushname || healthData?.pushname || '',
        connectedNumber: statusData?.info?.phone || healthData?.connectedNumber || '',
        healthScore: healthData?.healthScore || (isConn ? '100% EXCELLENT' : (isInit ? 'CONNECTING...' : '0% DISCONNECTED'))
      };

      setWaHealth(mergedHealth);
    } catch (err) {
      console.error('Failed to fetch WA health:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    // Poll faster (6s) if disconnected/initializing, otherwise 30s when stable
    const pollInterval = (waHealth?.status === 'CONNECTED') ? 30000 : 6000;
    const interval = setInterval(fetchHealth, pollInterval);
    return () => clearInterval(interval);
  }, [fetchHealth, waHealth?.status]);

  if (loading && !waHealth) return null;

  const status = waHealth?.status || 'DISCONNECTED';
  const isConnected = status === 'CONNECTED';
  const isConnecting = status === 'INITIALIZING' || status === 'CONNECTING';

  const dotColor = isConnected ? '#10b981' : (isConnecting ? '#f59e0b' : '#ef4444');
  const labelText = isConnected ? 'WA CONNECTED' : (isConnecting ? 'WA CONNECTING...' : 'Scan QR to Connect →');
  const limitInfo = waHealth?.dailyCeilingLimit ? ` | ${waHealth?.sentToday || 0}/${waHealth.dailyCeilingLimit} today` : '';
  const titleText = isConnected
    ? `WhatsApp Gateway Connected: ${waHealth?.pushname || 'Active Session'} (+${waHealth?.connectedNumber || 'Paired'})${limitInfo}`
    : (isConnecting ? 'WhatsApp Gateway Initializing socket connection...' : 'WhatsApp Disconnected — Click to open WhatsApp Gateway & scan QR');

  return (
    <div
      title={titleText}
      role={!isConnected && !isConnecting ? 'button' : undefined}
      tabIndex={!isConnected && !isConnecting ? 0 : undefined}
      onClick={() => {
        if (!isConnected && !isConnecting) navigate('/whatsapp-suite');
      }}
      onKeyDown={(e) => {
        if (!isConnected && !isConnecting && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          navigate('/whatsapp-suite');
        }
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.65rem',
        background: 'var(--glass-bg-subtle)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '20px',
        padding: '0.35rem 0.85rem',
        fontSize: '0.785rem',
        color: 'var(--text-primary)',
        boxShadow: 'var(--shadow-sm)',
        userSelect: 'none',
        cursor: !isConnected && !isConnecting ? 'pointer' : 'default'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <span style={{
          width: '8px', height: '8px', borderRadius: '50%',
          background: dotColor,
          boxShadow: isConnected ? '0 0 8px #10b981' : (isConnecting ? '0 0 8px #f59e0b' : 'none'),
          transition: 'all 0.3s ease'
        }} />
        <span style={{ fontWeight: 700, color: dotColor, letterSpacing: '0.02em' }}>
          {labelText}
        </span>
        {isConnected && waHealth?.pushname && (
          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, marginLeft: '0.15rem' }}>
            ({waHealth.pushname.length > 18 ? waHealth.pushname.slice(0, 16) + '…' : waHealth.pushname})
          </span>
        )}
      </div>

      <div style={{ borderLeft: '1px solid var(--border-subtle)', height: '14px' }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
        <Shield size={13} />
        <span>Score: {waHealth?.healthScore || (isConnected ? '100% EXCELLENT' : '0% DISCONNECTED')}</span>
      </div>

      {showFullDetails && (
        <>
          <div style={{ borderLeft: '1px solid var(--border-subtle)', height: '14px' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--accent-warning)' }}>
            <Zap size={13} />
            <span>Today: {waHealth?.sentToday || 0}/{waHealth?.dailyCeilingLimit || 200}</span>
          </div>
        </>
      )}
    </div>
  );
};

export default WhatsAppHealthBadge;

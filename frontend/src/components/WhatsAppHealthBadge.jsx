import React, { useState, useEffect } from 'react';
import { Shield, Zap } from 'lucide-react';

const WhatsAppHealthBadge = ({ showFullDetails = false }) => {
  const [waHealth, setWaHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 30000); // refresh every 30s
    return () => clearInterval(interval);
  }, []);

  const fetchHealth = async () => {
    try {
      const host = window.location.hostname;
      const res = await fetch(`http://${host}:3001/api/crm/whatsapp/health-status`);
      if (res.ok) {
        const data = await res.json();
        setWaHealth(data);
      }
    } catch (err) {
      console.error('Failed to fetch WA health:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading && !waHealth) return null;

  const isConnected = waHealth?.status === 'CONNECTED';

  return (
    <div style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.65rem',
      background: 'var(--glass-bg-subtle)',
      border: '1px solid var(--border-subtle)',
      borderRadius: '20px',
      padding: '0.35rem 0.85rem',
      fontSize: '0.785rem',
      color: 'var(--text-primary)',
      boxShadow: 'var(--shadow-sm)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <span style={{
          width: '8px', height: '8px', borderRadius: '50%',
          background: isConnected ? '#10b981' : '#ef4444',
          boxShadow: isConnected ? '0 0 8px #10b981' : 'none'
        }} />
        <span style={{ fontWeight: 700, color: isConnected ? '#10b981' : '#ef4444' }}>
          WA {isConnected ? 'CONNECTED' : 'DISCONNECTED'}
        </span>
      </div>

      <div style={{ borderLeft: '1px solid var(--border-subtle)', height: '14px' }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
        <Shield size={13} />
        <span>Score: {waHealth?.healthScore || '100% EXCELLENT'}</span>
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

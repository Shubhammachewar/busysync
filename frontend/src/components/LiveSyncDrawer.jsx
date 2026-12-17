/* eslint-disable react/prop-types */
import React from 'react';
import { 
  X, Zap, RefreshCw, Volume2, VolumeX, Clock, ArrowRight, 
  CheckCircle2, Building2, Calendar, FileText, Share2 
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { isAudioEnabled, setAudioEnabled, playPosChime } from '../utils/audioChime';
import { getSoftwareMeta } from '../utils/softwareBadge';

export default function LiveSyncDrawer({ 
  isOpen, 
  onClose, 
  syncHistory = [], 
  onTriggerSync, 
  isSyncing,
  soundEnabled,
  setSoundEnabled,
  selectedCompany
}) {
  const navigate = useNavigate();
  const softwareMeta = getSoftwareMeta(selectedCompany);

  if (!isOpen) return null;

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setAudioEnabled(next);
  };

  const handleOpenVoucher = (vch) => {
    onClose();
    navigate('/day-book');
  };

  const handleShareVoucher = (vch) => {
    const text = `Invoice #${vch.voucherNo} | ${vch.partyName || 'Customer'} | Amount: Rs. ${Number(vch.amount || 0).toLocaleString('en-IN')}`;
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  const totalValue = syncHistory.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      backdropFilter: 'blur(6px)',
      display: 'flex',
      justifyContent: 'flex-end',
      zIndex: 10000,
      animation: 'fadeIn 0.15s ease-out'
    }} onClick={onClose}>
      <div 
        style={{
          width: '100%',
          maxWidth: '440px',
          height: '100%',
          background: 'var(--bg-secondary)',
          borderLeft: '1px solid var(--border-strong)',
          boxShadow: '-10px 0 35px rgba(0, 0, 0, 0.5)',
          display: 'flex',
          flexDirection: 'column',
          color: 'var(--text-primary)',
          animation: 'slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '1.1rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: '34px',
              height: '34px',
              borderRadius: '0.6rem',
              background: softwareMeta.syncGradient,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: softwareMeta.syncShadow
            }}>
              <Zap size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                Live BDS Sync Stream
                <span style={{
                  fontSize: '0.65rem',
                  padding: '0.1rem 0.45rem',
                  borderRadius: '999px',
                  background: softwareMeta.bg,
                  color: softwareMeta.color,
                  border: `1px solid ${softwareMeta.border}`
                }}>
                  {softwareMeta.shortLabel}
                </span>
              </h3>
              <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                <span>Target:</span>
                <strong style={{ color: 'var(--text-primary)' }}>{selectedCompany?.name || 'Busy ERP'}</strong>
                <span style={{ fontSize: '0.65rem', padding: '0.05rem 0.35rem', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontWeight: 700 }}>
                  {selectedCompany?.companyCode || '—'}
                </span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-tertiary)',
              cursor: 'pointer',
              padding: '0.35rem',
              borderRadius: '50%'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Quick Toolbar */}
        <div style={{
          padding: '0.75rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-primary)'
        }}>
          {/* POS Chime Toggle */}
          <button
            onClick={toggleSound}
            title={soundEnabled ? 'Disable POS Cashier Chime' : 'Enable POS Cashier Chime'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.35rem 0.65rem',
              borderRadius: '999px',
              fontSize: '0.74rem',
              fontWeight: 600,
              cursor: 'pointer',
              border: '1px solid var(--border-subtle)',
              background: soundEnabled ? 'rgba(16, 185, 129, 0.12)' : 'var(--glass-bg-subtle)',
              color: soundEnabled ? '#10b981' : 'var(--text-tertiary)'
            }}
          >
            {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
            <span>{soundEnabled ? 'Chime ON' : 'Chime Muted'}</span>
          </button>

          {/* Sync Trigger button */}
          <button
            onClick={onTriggerSync}
            disabled={isSyncing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.35rem 0.75rem',
              borderRadius: '999px',
              fontSize: '0.74rem',
              fontWeight: 600,
              cursor: isSyncing ? 'not-allowed' : 'pointer',
              border: 'none',
              background: softwareMeta.syncGradient,
              color: '#ffffff',
              boxShadow: softwareMeta.syncShadow,
              transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
            }}
          >
            <RefreshCw size={12} className={isSyncing ? 'spinning' : ''} />
            <span>{isSyncing ? 'Syncing...' : `Sync ${softwareMeta.shortLabel} Now`}</span>
          </button>
        </div>

        {/* Metrics Banner */}
        <div style={{
          padding: '0.85rem 1.25rem',
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '0.65rem',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-secondary)'
        }}>
          <div style={{
            padding: '0.65rem',
            borderRadius: '0.65rem',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)'
          }}>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>
              Recent Captured
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
              {syncHistory.length} <span style={{ fontSize: '0.74rem', fontWeight: 500, color: 'var(--text-tertiary)' }}>vouchers</span>
            </div>
          </div>

          <div style={{
            padding: '0.65rem',
            borderRadius: '0.65rem',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)'
          }}>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 600 }}>
              Stream Volume
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#10b981', marginTop: '0.15rem' }}>
              ₹{totalValue.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Two-Tier Sub-Second Sync Status Banner */}
        <div style={{
          padding: '0.45rem 1.25rem',
          background: 'rgba(16, 185, 129, 0.06)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.72rem'
        }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#10b981', fontWeight: 600 }}>
            <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }}></span>
            ⚡ Tier 1: Sub-Second (&lt;1.2s) Fast Billing
          </span>
          <span style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem' }}>
            🔄 Tier 2: 25s Idle Master Sweep
          </span>
        </div>

        {/* Sync Feed List */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '1rem 1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.65rem'
        }}>
          {syncHistory.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '3rem 1rem',
              color: 'var(--text-tertiary)'
            }}>
              <Clock size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
              <p style={{ margin: 0, fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Waiting for Busy ERP Activity
              </p>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.76rem' }}>
                Enter or save a voucher in Busy ERP — it will instantly pop up right here!
              </p>
            </div>
          ) : (
            syncHistory.map((vch, idx) => (
              <div
                key={idx}
                style={{
                  padding: '0.75rem 0.85rem',
                  borderRadius: '0.75rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                  transition: 'transform 0.15s ease, border-color 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '0.12rem 0.45rem',
                      borderRadius: '0.35rem',
                      background: 'rgba(59, 130, 246, 0.15)',
                      color: 'var(--accent-primary)',
                      border: '1px solid rgba(59, 130, 246, 0.3)'
                    }}>
                      {vch.type || 'Invoice'} #{vch.voucherNo || 'N/A'}
                    </span>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                      {vch.timeStr || 'Just now'}
                    </span>
                  </div>

                  {vch.durationMs && (
                    <span style={{
                      fontSize: '0.65rem',
                      color: '#10b981',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.15rem'
                    }}>
                      ⚡ {vch.durationMs}ms
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    maxWidth: '220px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}>
                    {vch.partyName || 'Counter Sale / Cash'}
                  </span>

                  <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#10b981' }}>
                    {vch.amount !== undefined && vch.amount !== null
                      ? `₹${Number(vch.amount).toLocaleString('en-IN')}`
                      : '—'}
                  </span>
                </div>

                {/* Quick actions for voucher */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '0.45rem',
                  paddingTop: '0.35rem',
                  borderTop: '1px dashed var(--border-subtle)',
                  marginTop: '0.2rem'
                }}>
                  <button
                    onClick={() => handleShareVoucher(vch)}
                    title="Share via WhatsApp"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      fontSize: '0.7rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      padding: '0.2rem 0.45rem',
                      borderRadius: '4px'
                    }}
                  >
                    <Share2 size={11} color="#22c55e" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    onClick={() => handleOpenVoucher(vch)}
                    style={{
                      background: 'var(--glass-bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      padding: '0.2rem 0.5rem',
                      borderRadius: '4px'
                    }}
                  >
                    <span>Day Book</span>
                    <ArrowRight size={11} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '0.85rem 1.25rem',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)',
          fontSize: '0.72rem',
          color: 'var(--text-tertiary)'
        }}>
          <span>Press <kbd style={{ padding: '0.1rem 0.35rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', borderRadius: '3px', color: 'var(--text-primary)' }}>Alt + L</kbd> to toggle drawer</span>
          <button
            onClick={() => {
              onClose();
              navigate('/day-book');
            }}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--accent-primary)',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.76rem'
            }}
          >
            View Full Day Book →
          </button>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes slideInRight {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}} />
    </div>
  );
}

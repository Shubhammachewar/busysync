import React from 'react';
import { ShieldCheck, Zap, X, MessageSquare, ArrowRight, LogOut, CheckCircle2 } from 'lucide-react';

const DemoExitModal = ({ isOpen, onClose, onConfirmExit }) => {
  if (!isOpen) return null;

  const waText = encodeURIComponent(
    'Hi BusySync Team, I just evaluated the 1-Year Live Demo and would like to schedule a 10-minute remote installation on my PC.'
  );

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 10000 }}>
      <div 
        className="ent-demo-system-modal"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '520px' }}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="ent-demo-modal-header">
          <div className="ent-demo-modal-header-left">
            <div className="ent-demo-modal-icon-box" style={{ background: 'rgba(99, 102, 241, 0.15)', borderColor: 'rgba(99, 102, 241, 0.35)', color: '#6366f1' }}>
              <Zap size={22} />
            </div>
            <div className="ent-demo-modal-titles">
              <div className="ent-demo-badge-row">
                <span className="ent-demo-header-badge" style={{ color: '#6366f1', borderColor: 'rgba(99, 102, 241, 0.35)', background: 'rgba(99, 102, 241, 0.1)' }}>
                  <span className="ent-pulse-dot" style={{ background: '#6366f1' }} /> READY FOR PRODUCTION?
                </span>
              </div>
              <h3 className="ent-demo-modal-title">Get BusySync on Your Workstation</h3>
              <p className="ent-demo-modal-subtitle">
                Connect your live Busy or Tally database in 10 minutes
              </p>
            </div>
          </div>
          <button type="button" className="ent-demo-close-btn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="ent-demo-modal-body">
          <div style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '12px',
            padding: '1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.65rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
              <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
              <span><strong>100% Local Data Privacy:</strong> Runs directly on your LAN / PC with zero third-party cloud uploads.</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
              <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
              <span><strong>Instant WhatsApp Billing:</strong> Dispatches digitally signed PDF bills with live UPI QR codes.</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
              <CheckCircle2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
              <span><strong>24/7 Customer Passbook:</strong> Dealers check ledgers and outstanding balances on their phones.</span>
            </div>
          </div>

          <a
            href={`https://wa.me/919423789445?text=${waText}`}
            target="_blank"
            rel="noreferrer"
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: '#ffffff',
              padding: '0.8rem 1.2rem',
              borderRadius: '10px',
              textDecoration: 'none',
              fontWeight: 800,
              fontSize: '0.88rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)',
              transition: 'all 0.15s ease'
            }}
          >
            <MessageSquare size={18} />
            <span>Schedule 10-Min Remote Setup (WhatsApp)</span>
            <ArrowRight size={16} />
          </a>
        </div>

        {/* Footer */}
        <div className="ent-demo-modal-footer">
          <button type="button" className="ent-demo-cancel-btn" onClick={onClose}>
            Stay in Demo
          </button>

          <button
            type="button"
            onClick={onConfirmExit}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#ef4444',
              fontSize: '0.78rem',
              fontWeight: 650,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.3rem 0.6rem'
            }}
          >
            <LogOut size={14} />
            <span>Exit Demo and Sign In</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default DemoExitModal;


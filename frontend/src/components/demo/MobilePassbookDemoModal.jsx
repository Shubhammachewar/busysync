import React, { useState } from 'react';
import QRCode from 'react-qr-code';
import { Smartphone, X, ExternalLink, Copy, Check, ShieldCheck, Zap, CreditCard, FileText } from 'lucide-react';
import toast from 'react-hot-toast';

const MobilePassbookDemoModal = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const passbookUrl = `${origin}/p/demo`;

  const handleCopy = () => {
    navigator.clipboard.writeText(passbookUrl);
    setCopied(true);
    toast.success('Passbook link copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 10000 }}>
      <div 
        className="ent-demo-system-modal"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '540px' }}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="ent-demo-modal-header">
          <div className="ent-demo-modal-header-left">
            <div className="ent-demo-modal-icon-box" style={{ background: 'rgba(2, 132, 199, 0.15)', borderColor: 'rgba(2, 132, 199, 0.35)', color: '#0284c7' }}>
              <Smartphone size={22} />
            </div>
            <div className="ent-demo-modal-titles">
              <div className="ent-demo-badge-row">
                <span className="ent-demo-header-badge" style={{ color: '#0284c7', borderColor: 'rgba(2, 132, 199, 0.35)', background: 'rgba(2, 132, 199, 0.1)' }}>
                  <span className="ent-pulse-dot" style={{ background: '#0284c7' }} /> SELF-SERVICE PASSBOOK PORTAL
                </span>
              </div>
              <h3 className="ent-demo-modal-title">Live Customer Mobile Passbook</h3>
              <p className="ent-demo-modal-subtitle">
                Scan with your smartphone camera to experience the 24/7 client portal
              </p>
            </div>
          </div>
          <button type="button" className="ent-demo-close-btn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="ent-demo-modal-body" style={{ alignItems: 'center', textAlign: 'center' }}>
          {/* QR Code Container */}
          <div style={{
            background: '#ffffff',
            padding: '1.1rem',
            borderRadius: '16px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0,0,0,0.08)',
            display: 'inline-flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.65rem'
          }}>
            <QRCode value={passbookUrl} size={168} level="M" />
            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Scan With Phone Camera
            </span>
          </div>

          {/* Quick link button row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%', justifyContent: 'center' }}>
            <a
              href={passbookUrl}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: 'var(--accent-primary)',
                color: '#ffffff',
                padding: '0.55rem 1rem',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 650,
                textDecoration: 'none',
                boxShadow: '0 2px 8px rgba(37, 99, 235, 0.35)'
              }}
            >
              <span>Open in New Tab</span>
              <ExternalLink size={14} />
            </a>

            <button
              type="button"
              onClick={handleCopy}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                padding: '0.55rem 1rem',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 650,
                cursor: 'pointer'
              }}
            >
              {copied ? <Check size={14} style={{ color: '#10b981' }} /> : <Copy size={14} />}
              <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
            </button>
          </div>

          {/* Value Props Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.65rem',
            width: '100%',
            textAlign: 'left',
            marginTop: '0.25rem'
          }}>
            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.65rem 0.8rem', display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
              <ShieldCheck size={16} style={{ color: '#10b981', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ fontSize: '0.78rem', color: 'var(--text-primary)', display: 'block' }}>Zero App Download</strong>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Works seamlessly on any Chrome/Safari browser.</span>
              </div>
            </div>

            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.65rem 0.8rem', display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
              <CreditCard size={16} style={{ color: '#f59e0b', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ fontSize: '0.78rem', color: 'var(--text-primary)', display: 'block' }}>Dynamic UPI Pay</strong>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Instant settlement via GPay, PhonePe, Paytm.</span>
              </div>
            </div>

            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.65rem 0.8rem', display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
              <FileText size={16} style={{ color: '#3b82f6', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ fontSize: '0.78rem', color: 'var(--text-primary)', display: 'block' }}>Signed PDF Invoices</strong>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Dealers can download original tax bills 24/7.</span>
              </div>
            </div>

            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.65rem 0.8rem', display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
              <Zap size={16} style={{ color: '#8b5cf6', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ fontSize: '0.78rem', color: 'var(--text-primary)', display: 'block' }}>80% Less Calling</strong>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>No more accounts staff emailing ledgers manually.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="ent-demo-modal-footer">
          <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
            💡 Dealers receive their own private magic link via WhatsApp automatically.
          </span>
          <button type="button" className="ent-demo-cancel-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default MobilePassbookDemoModal;


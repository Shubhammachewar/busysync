import React, { useState } from 'react';
import QRCode from 'react-qr-code';
import { 
  Smartphone, 
  X, 
  ExternalLink, 
  Copy, 
  Check, 
  ShieldCheck, 
  Zap, 
  CreditCard, 
  FileText, 
  Globe, 
  MessageSquare, 
  Wifi, 
  CheckCircle2 
} from 'lucide-react';
import toast from 'react-hot-toast';

const MobilePassbookDemoModal = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [useGlobalDomain, setUseGlobalDomain] = useState(true);

  if (!isOpen) return null;

  const localOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const globalPassbookUrl = 'https://passbook.busysync.in/p/demo';
  const localPassbookUrl = `${localOrigin}/p/demo`;
  const passbookUrl = useGlobalDomain ? globalPassbookUrl : localPassbookUrl;

  const handleCopy = (urlToCopy = passbookUrl) => {
    navigator.clipboard.writeText(urlToCopy);
    setCopied(true);
    toast.success('Live Passbook link copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const shareText = encodeURIComponent(
    `*BusySync 24/7 Live Customer Passbook Demo*\n\nExplore live dealer ledger, invoices & UPI payment on your smartphone:\n${globalPassbookUrl}`
  );

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 10000 }}>
      <div 
        className="ent-demo-system-modal"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '560px' }}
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
                <span className="ent-demo-header-badge" style={{ color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.35)', background: 'rgba(16, 185, 129, 0.12)' }}>
                  <Globe size={11} /> OUTSIDE WIFI READY
                </span>
              </div>
              <h3 className="ent-demo-modal-title">Live Customer Mobile Passbook</h3>
              <p className="ent-demo-modal-subtitle">
                Accessible globally on any smartphone or tablet outside local shop Wi-Fi
              </p>
            </div>
          </div>
          <button type="button" className="ent-demo-close-btn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="ent-demo-modal-body" style={{ alignItems: 'center', textAlign: 'center', gap: '0.9rem' }}>
          
          {/* Domain Access Switcher Pills */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg-primary)',
            padding: '0.2rem',
            borderRadius: '999px',
            border: '1px solid var(--border-subtle)',
            gap: '0.3rem'
          }}>
            <button
              type="button"
              onClick={() => setUseGlobalDomain(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.3rem 0.85rem',
                borderRadius: '999px',
                fontSize: '0.74rem',
                fontWeight: useGlobalDomain ? 750 : 500,
                color: useGlobalDomain ? '#ffffff' : 'var(--text-secondary)',
                background: useGlobalDomain ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' : 'transparent',
                border: 'none',
                cursor: 'pointer',
                boxShadow: useGlobalDomain ? '0 2px 6px rgba(2, 132, 199, 0.35)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <Globe size={13} />
              <span>Global Domain (passbook.busysync.in)</span>
            </button>

            <button
              type="button"
              onClick={() => setUseGlobalDomain(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.3rem 0.85rem',
                borderRadius: '999px',
                fontSize: '0.74rem',
                fontWeight: !useGlobalDomain ? 750 : 500,
                color: !useGlobalDomain ? '#ffffff' : 'var(--text-secondary)',
                background: !useGlobalDomain ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'transparent',
                border: 'none',
                cursor: 'pointer',
                boxShadow: !useGlobalDomain ? '0 2px 6px rgba(16, 185, 129, 0.35)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <Wifi size={13} />
              <span>Local LAN Wi-Fi</span>
            </button>
          </div>

          {/* QR Code Card */}
          <div style={{
            background: '#ffffff',
            padding: '1.15rem',
            borderRadius: '18px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0,0,0,0.08)',
            display: 'inline-flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.65rem'
          }}>
            <QRCode value={passbookUrl} size={175} level="M" />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.15rem' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0f172a', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                Scan With Phone Camera
              </span>
              <span style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: 600 }}>
                {useGlobalDomain ? 'Works outside Wi-Fi on 4G / 5G / Any network' : 'Works for devices on same Wi-Fi'}
              </span>
            </div>
          </div>

          {/* URL Display Bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.65rem',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '10px',
            padding: '0.45rem 0.85rem',
            width: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <Globe size={15} style={{ color: '#0284c7', flexShrink: 0 }} />
              <span style={{
                fontFamily: 'monospace',
                fontSize: '0.8rem',
                color: 'var(--text-primary)',
                fontWeight: 650,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}>
                {passbookUrl}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleCopy(passbookUrl)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                background: 'var(--glass-bg-subtle)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                padding: '0.3rem 0.7rem',
                borderRadius: '6px',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                flexShrink: 0
              }}
              title="Copy link"
            >
              {copied ? <Check size={13} style={{ color: '#10b981' }} /> : <Copy size={13} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {/* Quick Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a
              href={passbookUrl}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                color: '#ffffff',
                padding: '0.55rem 1.1rem',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 700,
                textDecoration: 'none',
                boxShadow: '0 2px 8px rgba(2, 132, 199, 0.35)'
              }}
            >
              <ExternalLink size={14} />
              <span>Open Passbook in New Tab</span>
            </a>

            <a
              href={`https://wa.me/?text=${shareText}`}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#ffffff',
                padding: '0.55rem 1.1rem',
                borderRadius: '8px',
                fontSize: '0.8rem',
                fontWeight: 700,
                textDecoration: 'none',
                boxShadow: '0 2px 8px rgba(16, 185, 129, 0.35)'
              }}
              title="Share passbook link to your phone via WhatsApp"
            >
              <MessageSquare size={14} />
              <span>Share to My WhatsApp</span>
            </a>
          </div>

          {/* Value Props Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.65rem',
            width: '100%',
            textAlign: 'left',
            marginTop: '0.2rem'
          }}>
            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.65rem 0.8rem', display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
              <ShieldCheck size={16} style={{ color: '#10b981', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ fontSize: '0.78rem', color: 'var(--text-primary)', display: 'block' }}>Zero App Download</strong>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Instant mobile PWA web portal on Chrome or Safari.</span>
              </div>
            </div>

            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.65rem 0.8rem', display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
              <CreditCard size={16} style={{ color: '#f59e0b', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ fontSize: '0.78rem', color: 'var(--text-primary)', display: 'block' }}>Live Dynamic UPI Pay</strong>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>1-tap payment via PhonePe, GPay, Paytm &amp; BHIM.</span>
              </div>
            </div>

            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.65rem 0.8rem', display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
              <FileText size={16} style={{ color: '#3b82f6', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ fontSize: '0.78rem', color: 'var(--text-primary)', display: 'block' }}>849 Real Transactions</strong>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Full 1-year ledger with PDF statements &amp; tax bills.</span>
              </div>
            </div>

            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '0.65rem 0.8rem', display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
              <Zap size={16} style={{ color: '#8b5cf6', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong style={{ fontSize: '0.78rem', color: 'var(--text-primary)', display: 'block' }}>Outside Wi-Fi Access</strong>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Secured by Cloudflare Edge on passbook.busysync.in</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="ent-demo-modal-footer">
          <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
            💡 Live Cloudflare Named Tunnel active on <strong>passbook.busysync.in</strong>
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


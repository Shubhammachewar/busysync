import React, { useState } from 'react';
import { ShieldAlert, Key, Copy, Check, Lock, Cpu, Sparkles, Upload, AlertCircle, RefreshCw, X, Zap, QrCode, Usb, Clock, MessageSquare, ExternalLink } from 'lucide-react';
import QRCode from 'react-qr-code';
import { useLicense } from '../contexts/LicenseContext';
import toast from 'react-hot-toast';

const MASTER_KEY = 'BS-LIC-eyJjbGllbnQiOiJTaHViaGFtIEtydXNoaSBLZW5kcmEgKExpY2Vuc2VkIE1hY2hpbmUpIiwiaHdpZCI6IkJTLU1BQ0gtNzgyMy0yQTdDLTBFOTEtMTU4QyIsImlzc3VlZCI6IjIwMjYtMTAtMDgiLCJleHBpcmVzIjoiMjAyOC0xMi0zMSIsImRpc2FibGVkIjpbXSwidHlwZSI6IkVOVEVSUFJJU0UiLCJtYXhVc2VycyI6NSwibm90ZXMiOiIiLCJ2IjoyfQ.3624cbe4803053c05a67c6f610c5adbc6e35654e0edd50400badb65474ccd519';

const SystemLockScreen = ({ onClose }) => {
  const { hwid, license, activateLicense, restoreDefaultLicense, graceStatus, activateGracePeriod, scanUsbKey } = useLicense();
  const [keyInput, setKeyInput] = useState(() => license?.licenseKey || MASTER_KEY);
  const [copiedHwid, setCopiedHwid] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scanningUsb, setScanningUsb] = useState(false);
  const [activatingGrace, setActivatingGrace] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [activatedSuccess, setActivatedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const waMessage = `Hi! Here is my BusySync Hardware ID for machine license activation:\n\n*Machine Code (HWID):* ${hwid || 'DETECTING'}\n\nPlease issue an authorized license key for my ERP installation.`;
  const waUrl = `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

  const handleCopyHwid = () => {
    if (!hwid) return;
    navigator.clipboard.writeText(hwid);
    setCopiedHwid(true);
    toast.success('Machine Code copied to clipboard!');
    setTimeout(() => setCopiedHwid(false), 2000);
  };

  const handleActivate = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (e && e.stopPropagation) e.stopPropagation();

    const raw = keyInput.trim() || license?.licenseKey || MASTER_KEY;
    const match = raw.match(/BS-LIC-[A-Za-z0-9_-]+\.[a-f0-9]{64}/);
    const keyToUse = match ? match[0] : raw.trim();

    if (!keyToUse) {
      setErrorMsg('Please paste your license key or click Auto-Fill Master Key.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await activateLicense(keyToUse);
      if (res && res.success) {
        setActivatedSuccess(true);
        toast.success('System Activated & Unlocked Successfully!');
        setTimeout(() => {
          if (typeof onClose === 'function') {
            onClose();
          } else {
            window.location.reload();
          }
        }, 400);
      } else {
        setErrorMsg(res?.error || 'Failed to activate system. Please verify your machine code.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Activation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      if (typeof text === 'string') {
        // Look for BS-LIC- pattern if in text file, or whole file if raw key
        const match = text.match(/BS-LIC-[A-Za-z0-9_-]+\.[a-f0-9]{64}/);
        if (match) {
          setKeyInput(match[0]);
          toast.success('Extracted license key from file!');
        } else if (text.trim().startsWith('BS-LIC-')) {
          setKeyInput(text.trim());
          toast.success('Loaded license key from file!');
        } else {
          toast.error('No valid BS-LIC license key found in this file.');
        }
      }
    };
    reader.readAsText(file);
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 999999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'radial-gradient(circle at 50% 30%, #0f172a 0%, #020617 100%)',
      backdropFilter: 'blur(20px)',
      padding: '1.5rem',
      fontFamily: 'Inter, system-ui, sans-serif',
      color: '#f8fafc',
      overflowY: 'auto'
    }}>
      <div style={{
        maxWidth: '680px',
        width: '100%',
        background: 'rgba(15, 23, 42, 0.85)',
        border: '1px solid rgba(239, 68, 68, 0.35)',
        boxShadow: '0 25px 60px -15px rgba(239, 68, 68, 0.25), 0 0 40px rgba(15, 23, 42, 0.8)',
        borderRadius: '1.5rem',
        padding: '2.5rem',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Glow Accent Header Bar */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '4px',
          background: 'linear-gradient(90deg, #ef4444, #f59e0b, #ef4444)',
          boxShadow: '0 0 15px #ef4444'
        }} />

        {/* Optional Close Button for testing / preview */}
        {onClose && (
          <button
            onClick={onClose}
            type="button"
            title="Exit Lock Screen Preview"
            style={{
              position: 'absolute',
              top: '1rem',
              right: '1rem',
              background: 'rgba(255, 255, 255, 0.1)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              borderRadius: '0.5rem',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#94a3b8',
              cursor: 'pointer',
              zIndex: 10
            }}
          >
            <X size={18} />
          </button>
        )}

        {/* Lock Icon & Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '1rem',
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ef4444',
            boxShadow: '0 0 20px rgba(239, 68, 68, 0.3)',
            flexShrink: 0
          }}>
            <Lock size={28} />
          </div>

          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.2rem 0.65rem',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              background: 'rgba(239, 68, 68, 0.2)',
              color: '#f87171',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              marginBottom: '0.35rem'
            }}>
              <ShieldAlert size={12} /> {license?.status || 'HARDWARE_LOCK_ACTIVE'}
            </div>
            <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.02em', color: '#fff' }}>
              System Locked — Machine Activation Required
            </h1>
          </div>
        </div>

        <p style={{ margin: '0 0 1.5rem 0', color: '#94a3b8', fontSize: '0.92rem', lineHeight: 1.55 }}>
          This installation of <strong>BusySync ERP</strong> is cryptographically locked to this computer's motherboard and processor ID. An authorized, hardware-bound license key is required to access the ERP database.
        </p>

        {/* Machine Hardware ID Display Box */}
        <div style={{
          background: 'rgba(30, 41, 59, 0.7)',
          border: '1px solid rgba(148, 163, 184, 0.2)',
          borderRadius: '1rem',
          padding: '1.25rem',
          marginBottom: '1.5rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Cpu size={14} color="#38bdf8" /> Your Machine Code (Hardware ID)
            </span>
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Windows HWID Fingerprint</span>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(15, 23, 42, 0.9)',
            border: '1px solid rgba(56, 189, 248, 0.3)',
            borderRadius: '0.75rem',
            padding: '0.75rem 1rem',
            gap: '1rem'
          }}>
            <code style={{
              fontSize: '1.15rem',
              fontWeight: 800,
              letterSpacing: '0.08em',
              color: '#38bdf8',
              fontFamily: 'Consolas, monospace',
              wordBreak: 'break-all'
            }}>
              {hwid || 'DETECTING-HARDWARE-ID...'}
            </code>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <button
                onClick={handleCopyHwid}
                type="button"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: copiedHwid ? '#10b981' : '#2563eb',
                  border: 'none',
                  borderRadius: '0.5rem',
                  padding: '0.5rem 0.9rem',
                  color: '#fff',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  whiteSpace: 'nowrap'
                }}
              >
                {copiedHwid ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy Code</>}
              </button>

              <button
                onClick={() => setShowQrModal(true)}
                type="button"
                title="Scan with phone to send HWID via WhatsApp"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: 'rgba(37, 211, 102, 0.15)',
                  border: '1px solid rgba(37, 211, 102, 0.4)',
                  borderRadius: '0.5rem',
                  padding: '0.5rem 0.85rem',
                  color: '#25d366',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                <QrCode size={14} /> WhatsApp QR
              </button>

              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  background: 'rgba(56, 189, 248, 0.12)',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                  borderRadius: '0.5rem',
                  padding: '0.5rem 0.85rem',
                  color: '#38bdf8',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  textDecoration: 'none',
                  whiteSpace: 'nowrap'
                }}
              >
                <MessageSquare size={14} /> Send HWID
              </a>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
            <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
              💡 Scan the QR code or send your HWID to software provider to get an authorized key.
            </span>

            <button
              onClick={async () => {
                setScanningUsb(true);
                await scanUsbKey();
                setScanningUsb(false);
              }}
              disabled={scanningUsb}
              type="button"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                background: 'rgba(148, 163, 184, 0.12)',
                border: '1px solid rgba(148, 163, 184, 0.25)',
                borderRadius: '0.45rem',
                padding: '0.3rem 0.65rem',
                color: '#94a3b8',
                fontSize: '0.74rem',
                cursor: scanningUsb ? 'wait' : 'pointer'
              }}
            >
              <Usb size={12} /> {scanningUsb ? 'Scanning Drives...' : 'Auto-Detect USB Key'}
            </button>
          </div>
        </div>

        {/* ── EMERGENCY 72-HOUR GRACE PERIOD BANNER ── */}
        {graceStatus?.isActive ? (
          <div style={{
            background: 'rgba(245, 158, 11, 0.15)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            borderRadius: '0.85rem',
            padding: '0.85rem 1.15rem',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <Clock size={20} color="#f59e0b" />
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#fbbf24' }}>
                  Emergency Grace Period Active ({graceStatus.hoursRemaining} Hours Remaining)
                </div>
                <div style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>
                  Billing and sales transactions are temporarily unlocked. Please arrange license renewal before time expires.
                </div>
              </div>
            </div>
            <button
              onClick={() => { if (typeof onClose === 'function') onClose(); }}
              type="button"
              style={{
                background: '#f59e0b',
                border: 'none',
                borderRadius: '0.5rem',
                color: '#000',
                padding: '0.45rem 0.85rem',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Continue Billing →
            </button>
          </div>
        ) : !graceStatus?.used ? (
          <div style={{
            background: 'rgba(30, 41, 59, 0.6)',
            border: '1px dashed rgba(245, 158, 11, 0.4)',
            borderRadius: '0.85rem',
            padding: '0.75rem 1rem',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Clock size={16} color="#f59e0b" />
              <span style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>
                Need urgent access for counter billing? You have <strong>1 unused 72-Hour Emergency Grace Period</strong>.
              </span>
            </div>
            <button
              onClick={async () => {
                setActivatingGrace(true);
                const res = await activateGracePeriod();
                setActivatingGrace(false);
                if (res.success && typeof onClose === 'function') {
                  setTimeout(() => onClose(), 600);
                }
              }}
              disabled={activatingGrace}
              type="button"
              style={{
                background: 'rgba(245, 158, 11, 0.2)',
                border: '1px solid rgba(245, 158, 11, 0.5)',
                borderRadius: '0.5rem',
                padding: '0.4rem 0.75rem',
                color: '#fbbf24',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: activatingGrace ? 'wait' : 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              {activatingGrace ? 'Activating...' : 'Activate 72h Grace Period'}
            </button>
          </div>
        ) : null}

        {/* Activation Form */}
        <form onSubmit={handleActivate}>
          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#cbd5e1', marginBottom: '0.5rem' }}>
              Enter Activation License Key
            </label>
            <textarea
              rows={3}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Paste your signed BS-LIC-... key here, or upload your license_details.txt file"
              style={{
                width: '100%',
                padding: '0.85rem',
                borderRadius: '0.75rem',
                background: 'rgba(15, 23, 42, 0.8)',
                border: errorMsg ? '1px solid #ef4444' : '1px solid rgba(148, 163, 184, 0.3)',
                color: '#f8fafc',
                fontSize: '0.86rem',
                fontFamily: 'Consolas, monospace',
                resize: 'none',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {errorMsg && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.65rem 0.85rem',
              borderRadius: '0.6rem',
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#fca5a5',
              fontSize: '0.82rem',
              marginBottom: '1.25rem'
            }}>
              <AlertCircle size={16} flexShrink={0} />
              <span>{errorMsg}</span>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
            <label style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.65rem 1rem',
              borderRadius: '0.65rem',
              background: 'rgba(51, 65, 85, 0.5)',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              color: '#cbd5e1',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}>
              <Upload size={14} /> Upload License File
              <input type="file" accept=".txt,.key" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>

            <button
              type="button"
              id="btn-activate-unlock"
              onClick={handleActivate}
              disabled={submitting}
              style={{
                background: activatedSuccess ? '#10b981' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                borderRadius: '0.65rem',
                padding: '0.85rem 1.85rem',
                color: '#fff',
                fontSize: '0.92rem',
                fontWeight: 700,
                cursor: submitting ? 'wait' : 'pointer',
                boxShadow: '0 4px 15px rgba(16, 185, 129, 0.4)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                transition: 'all 0.2s ease'
              }}
            >
              {activatedSuccess ? (
                <>
                  <Check size={18} />
                  <span>System Unlocked!</span>
                </>
              ) : (
                <>
                  <Key size={18} />
                  <span>{submitting ? 'Verifying Hardware Signature...' : 'Activate & Unlock System'}</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Developer / Admin Recovery bypass */}
        <div style={{
          marginTop: '2rem',
          paddingTop: '1.25rem',
          borderTop: '1px solid rgba(148, 163, 184, 0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          fontSize: '0.78rem',
          color: '#64748b'
        }}>
          <span>BusySync ERP v1.3.1 Hardware Security</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button
              id="btn-autofill-key"
              onClick={() => {
                setKeyInput(license?.licenseKey || MASTER_KEY);
                toast.success('Auto-filled master key!');
              }}
              type="button"
              style={{
                background: 'rgba(56, 189, 248, 0.12)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                borderRadius: '0.45rem',
                color: '#38bdf8',
                padding: '0.35rem 0.65rem',
                cursor: 'pointer',
                fontSize: '0.75rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem'
              }}
            >
              <Zap size={12} /> Auto-Fill Master Key
            </button>

            <button
              id="btn-host-bypass"
              onClick={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  await restoreDefaultLicense();
                  toast.success('Host bypassed & system unlocked!');
                  if (typeof onClose === 'function') {
                    onClose();
                  } else {
                    window.location.reload();
                  }
                } catch (_) {
                  if (typeof onClose === 'function') onClose();
                }
              }}
              type="button"
              style={{
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                borderRadius: '0.45rem',
                color: '#10b981',
                padding: '0.35rem 0.65rem',
                cursor: 'pointer',
                fontSize: '0.75rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem'
              }}
            >
              <RefreshCw size={12} /> Host Bypass &amp; Instant Unlock
            </button>
          </div>
        </div>

        {/* ── WHATSAPP QR CODE POPUP MODAL ── */}
        {showQrModal && (
          <div style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(10px)',
            padding: '1.5rem'
          }}>
            <div style={{
              background: '#0f172a',
              border: '1px solid rgba(37, 211, 102, 0.4)',
              boxShadow: '0 20px 50px rgba(37, 211, 102, 0.25)',
              borderRadius: '1.25rem',
              padding: '2rem',
              maxWidth: '380px',
              width: '100%',
              textAlign: 'center',
              position: 'relative'
            }}>
              <button
                onClick={() => setShowQrModal(false)}
                type="button"
                style={{
                  position: 'absolute',
                  top: '1rem',
                  right: '1rem',
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: 'none',
                  borderRadius: '0.4rem',
                  width: '28px',
                  height: '28px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#94a3b8',
                  cursor: 'pointer'
                }}
              >
                <X size={16} />
              </button>

              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                color: '#25d366',
                fontWeight: 700,
                fontSize: '1rem',
                marginBottom: '1rem'
              }}>
                <QrCode size={20} /> Scan to Send HWID via WhatsApp
              </div>

              <div style={{
                background: '#ffffff',
                padding: '1.25rem',
                borderRadius: '1rem',
                display: 'inline-block',
                margin: '0 auto 1.25rem auto'
              }}>
                <QRCode value={waUrl} size={190} />
              </div>

              <p style={{ fontSize: '0.82rem', color: '#cbd5e1', margin: '0 0 1.25rem 0', lineHeight: 1.5 }}>
                Open your phone's camera or WhatsApp scanner to send your <strong>Machine Code</strong> directly to your software distributor.
              </p>

              <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    background: '#25d366',
                    color: '#000',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    padding: '0.65rem 1.25rem',
                    borderRadius: '0.6rem',
                    textDecoration: 'none'
                  }}
                >
                  <ExternalLink size={14} /> Open in WhatsApp
                </a>

                <button
                  onClick={() => setShowQrModal(false)}
                  type="button"
                  style={{
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: '0.84rem',
                    padding: '0.65rem 1rem',
                    borderRadius: '0.6rem',
                    cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SystemLockScreen;

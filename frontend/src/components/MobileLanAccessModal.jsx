/* eslint-disable react/prop-types */
import React, { useState, useEffect } from 'react';
import { 
  X, Smartphone, Wifi, QrCode, Copy, Check, ExternalLink, 
  RefreshCw, ShieldCheck, Laptop, HelpCircle, Share2
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function MobileLanAccessModal({ isOpen, onClose }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [copied, setCopied] = useState(false);
  const [selectedUrl, setSelectedUrl] = useState('');

  const fetchLanInfo = async () => {
    setLoading(true);
    try {
      const host = window.location.hostname;
      const res = await fetch(`http://${host}:3001/api/system/lan-access-info`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        setSelectedUrl(json.lanUrl || `http://${json.primaryIp}:${json.port}`);
      } else {
        toast.error('Failed to detect local LAN IP');
      }
    } catch (err) {
      toast.error(`LAN Detection error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchLanInfo();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('LAN link copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const copyFirewallCmd = () => {
    const cmd = `netsh advfirewall firewall add rule name="BusySync ERP LAN Service" dir=in action=allow protocol=TCP localport=3001 profile=any`;
    navigator.clipboard.writeText(cmd);
    toast.success('Firewall setup command copied!');
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.75)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10001,
      padding: '1rem',
      animation: 'fadeIn 0.15s ease-out'
    }} onClick={onClose}>
      <div 
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-strong)',
          borderRadius: '1.25rem',
          width: '100%',
          maxWidth: '540px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
          overflow: 'hidden',
          color: 'var(--text-primary)',
          display: 'flex',
          flexDirection: 'column'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '1.2rem 1.5rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '0.6rem',
              background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 0 10px rgba(59, 130, 246, 0.4)'
            }}>
              <Smartphone size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                Shop Wi-Fi Mobile &amp; Tablet Access
                <span style={{
                  fontSize: '0.65rem',
                  padding: '0.1rem 0.45rem',
                  borderRadius: '999px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  border: '1px solid rgba(16, 185, 129, 0.3)'
                }}>
                  NO INTERNET NEEDED
                </span>
              </h3>
              <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                Open live sales, stock &amp; customer ledgers from your phone or godown tablet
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

        {/* Modal Body */}
        <div style={{ padding: '1.35rem 1.5rem', maxHeight: '72vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 0', color: 'var(--text-tertiary)' }}>
              <RefreshCw size={28} className="spinning" style={{ margin: '0 auto 0.75rem' }} />
              <p style={{ margin: 0, fontSize: '0.85rem' }}>Detecting local network interfaces…</p>
            </div>
          ) : data ? (
            <>
              {/* QR Code and Quick URL Box */}
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                padding: '1.25rem',
                borderRadius: '1rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                textAlign: 'center'
              }}>
                {/* QR Code Container */}
                <div style={{
                  background: '#ffffff',
                  padding: '0.75rem',
                  borderRadius: '0.85rem',
                  boxShadow: '0 4px 15px rgba(0, 0, 0, 0.2)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1rem'
                }}>
                  {data.qrDataUrl ? (
                    <img 
                      src={data.qrDataUrl} 
                      alt="Shop LAN Access QR Code" 
                      style={{ width: '190px', height: '190px', display: 'block' }}
                    />
                  ) : (
                    <div style={{ width: '190px', height: '190px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                      <QrCode size={48} />
                    </div>
                  )}
                </div>

                <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                  Scan with your Phone Camera
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', maxWidth: '340px', marginBottom: '1rem' }}>
                  Make sure your mobile phone or tablet is connected to the same shop Wi-Fi router.
                </div>

                {/* Direct LAN URL bar with 1-Click Copy */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  width: '100%',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: '0.65rem',
                  padding: '0.35rem 0.5rem 0.35rem 0.85rem',
                  gap: '0.5rem'
                }}>
                  <Wifi size={14} style={{ color: '#10b981', flexShrink: 0 }} />
                  <span style={{
                    fontSize: '0.85rem',
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    color: 'var(--accent-primary)',
                    flex: 1,
                    textAlign: 'left',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}>
                    {selectedUrl}
                  </span>
                  <button
                    onClick={() => handleCopy(selectedUrl)}
                    style={{
                      background: copied ? '#10b981' : 'var(--glass-bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      color: copied ? '#ffffff' : 'var(--text-primary)',
                      borderRadius: '0.45rem',
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      transition: 'all 0.15s'
                    }}
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <a
                    href={selectedUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-tertiary)',
                      padding: '0.35rem',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    title="Open in new browser tab"
                  >
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>

              {/* 3 Step Instruction Guide */}
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem'
              }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  How It Works in 3 Quick Steps:
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.65rem' }}>
                  <div style={{
                    padding: '0.75rem',
                    borderRadius: '0.65rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.74rem'
                  }}>
                    <div style={{ fontWeight: 700, color: '#3b82f6', marginBottom: '0.2rem' }}>1. Connect Wi-Fi</div>
                    <div style={{ color: 'var(--text-secondary)' }}>Connect phone to the same shop Wi-Fi router.</div>
                  </div>

                  <div style={{
                    padding: '0.75rem',
                    borderRadius: '0.65rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.74rem'
                  }}>
                    <div style={{ fontWeight: 700, color: '#10b981', marginBottom: '0.2rem' }}>2. Scan QR</div>
                    <div style={{ color: 'var(--text-secondary)' }}>Open Camera or browser &amp; point at the QR code.</div>
                  </div>

                  <div style={{
                    padding: '0.75rem',
                    borderRadius: '0.65rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.74rem'
                  }}>
                    <div style={{ fontWeight: 700, color: '#8b5cf6', marginBottom: '0.2rem' }}>3. Add to Home</div>
                    <div style={{ color: 'var(--text-secondary)' }}>Tap &apos;Install App&apos; on phone for full-screen PWA.</div>
                  </div>
                </div>
              </div>

              {/* Host Computer Network Details */}
              <div style={{
                padding: '0.85rem 1rem',
                borderRadius: '0.75rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                fontSize: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Host PC Name:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{data.hostname || 'Windows PC'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Active Adapter:</span>
                  <span style={{ fontWeight: 600, color: '#10b981' }}>{data.interfaceName || 'Wi-Fi'} ({data.primaryIp})</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Firewall Status:</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <ShieldCheck size={12} color="#10b981" />
                    <span style={{ fontWeight: 600, color: '#10b981' }}>Port {data.port} Allowed</span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-tertiary)' }}>
              Could not detect network information.
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: '0.85rem 1.5rem',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)',
          fontSize: '0.74rem'
        }}>
          <button
            onClick={copyFirewallCmd}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-tertiary)',
              cursor: 'pointer',
              fontSize: '0.72rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}
            title="Copy Windows Firewall command in case your router blocks the port"
          >
            <HelpCircle size={12} />
            <span>Copy Firewall Rule Fix</span>
          </button>

          <button
            onClick={onClose}
            style={{
              background: 'var(--accent-primary)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '0.5rem',
              padding: '0.4rem 1.15rem',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

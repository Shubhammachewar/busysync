/* eslint-disable no-unused-vars */
import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'react-qr-code';
import { 
  ShoppingCart, Sparkles, CheckCircle2, QrCode, Tag, 
  Maximize2, Minimize2, ArrowDown, Store, Clock, ShieldCheck
} from 'lucide-react';

export default function PosCustomerDisplay() {
  const [displayData, setDisplayData] = useState(() => {
    try {
      const saved = localStorage.getItem('pos_customer_display_data');
      return saved ? JSON.parse(saved) : null;
    } catch (_) {
      return null;
    }
  });

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  // Clock tick
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Listen to BroadcastChannel & localStorage storage events
  useEffect(() => {
    let channel = null;
    try {
      channel = new BroadcastChannel('busysync_pos_display');
      channel.onmessage = (event) => {
        if (event.data) {
          setDisplayData(event.data);
        }
      };
    } catch (_) {}

    const handleStorage = (e) => {
      if (e.key === 'pos_customer_display_data' && e.newValue) {
        try {
          setDisplayData(JSON.parse(e.newValue));
        } catch (_) {}
      }
    };

    window.addEventListener('storage', handleStorage);

    return () => {
      if (channel) channel.close();
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const storeName = displayData?.storeName || 'BusySync Retail Counter';
  const cart = displayData?.cart || [];
  const subtotal = displayData?.subtotal || 0;
  const discount = displayData?.discount || 0;
  const total = displayData?.total || 0;
  const upiAmount = displayData?.upiAmount !== undefined ? displayData?.upiAmount : total;
  const upiVpa = displayData?.upiVpa || '';
  const isCompleted = displayData?.isCompleted || false;

  // Generate UPI QR payload
  const upiPayload = useMemo(() => {
    if (upiAmount <= 0 || !upiVpa) return '';
    const cleanStore = encodeURIComponent(storeName.slice(0, 25));
    return `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${cleanStore}&am=${upiAmount.toFixed(2)}&cu=INR&tn=Invoice%20Payment`;
  }, [upiVpa, storeName, upiAmount]);

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: '#090d16',
      color: '#f8fafc',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      display: 'flex',
      flexDirection: 'column',
      padding: '1.25rem',
      boxSizing: 'border-box'
    }}>
      {/* ── TOP HEADER ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.85rem 1.5rem',
        background: 'rgba(30, 41, 59, 0.7)',
        backdropFilter: 'blur(12px)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        borderRadius: '1rem',
        marginBottom: '1.25rem',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.37)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{
            width: 44, height: 44, borderRadius: 12,
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 16px rgba(16, 185, 129, 0.4)'
          }}>
            <Store size={24} color="#ffffff" />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 900, letterSpacing: '-0.02em', color: '#ffffff' }}>
              {storeName}
            </h1>
            <span style={{ fontSize: '0.82rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Sparkles size={13} color="#10b981" /> Customer Billing Display &bull; Fast Checkout
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#f1f5f9', fontFamily: 'monospace' }}>
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
              {currentTime.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
            </div>
          </div>

          <button
            onClick={toggleFullscreen}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '0.6rem',
              color: '#ffffff',
              padding: '0.55rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
        </div>
      </div>

      {/* ── MAIN CONTENT (2 PANELS) ── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(400px, 1.4fr) minmax(360px, 1fr)',
        gap: '1.25rem',
        flex: 1
      }}>
        {/* ── LEFT PANEL: LIVE ITEMS LIST ── */}
        <div style={{
          background: 'rgba(15, 23, 42, 0.85)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '1rem',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingBottom: '0.85rem',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
            marginBottom: '0.75rem'
          }}>
            <span style={{ fontSize: '0.95rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <ShoppingCart size={17} color="#10b981" /> Scanned Items ({cart.length})
            </span>
            <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
              Live Counter Feed
            </span>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', paddingRight: '0.35rem' }}>
            {cart.length === 0 ? (
              <div style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#64748b',
                padding: '3rem 1rem'
              }}>
                <div style={{
                  width: 72, height: 72, borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.04)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  marginBottom: '1rem'
                }}>
                  <ShoppingCart size={36} color="#475569" />
                </div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#94a3b8' }}>
                  Welcome to {storeName}
                </div>
                <div style={{ fontSize: '0.85rem', marginTop: '0.35rem' }}>
                  Please place your items on the counter for scanning
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {cart.map((item, idx) => {
                  const isReturn = Boolean(item.isReturn);
                  const lineTotal = isReturn ? -Math.abs(item.amount) : item.amount;

                  return (
                    <div
                      key={item.id || idx}
                      style={{
                        padding: '0.85rem 1.15rem',
                        borderRadius: '0.75rem',
                        background: isReturn ? 'rgba(239, 68, 68, 0.12)' : 'rgba(30, 41, 59, 0.6)',
                        border: isReturn ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid rgba(255, 255, 255, 0.05)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '1.02rem', fontWeight: 700, color: isReturn ? '#fca5a5' : '#f8fafc' }}>
                            {item.name}
                          </span>
                          {isReturn && (
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              padding: '0.15rem 0.45rem',
                              borderRadius: '4px',
                              background: '#ef4444',
                              color: '#ffffff',
                              textTransform: 'uppercase'
                            }}>
                              Returned
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                          ₹{item.price} &times; {item.qty} {item.unit || 'PCS'}
                        </div>
                      </div>

                      <div style={{
                        fontSize: '1.15rem',
                        fontWeight: 900,
                        color: isReturn ? '#ef4444' : '#10b981',
                        fontFamily: 'monospace'
                      }}>
                        {isReturn ? `-₹${Math.abs(lineTotal).toFixed(2)}` : `₹${lineTotal.toFixed(2)}`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Subtotal & Discount Footer */}
          {cart.length > 0 && (
            <div style={{
              marginTop: '0.75rem',
              paddingTop: '0.75rem',
              borderTop: '1px solid rgba(255, 255, 255, 0.1)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.9rem',
              color: '#94a3b8'
            }}>
              <div>
                Items Subtotal: <strong style={{ color: '#ffffff' }}>₹{subtotal.toFixed(2)}</strong>
              </div>
              {discount > 0 && (
                <div style={{ color: '#10b981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Tag size={14} /> Total Discount Savings: -₹{discount.toFixed(2)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── RIGHT PANEL: PAYABLE TOTAL & DYNAMIC UPI QR CODE ── */}
        <div style={{
          background: 'rgba(15, 23, 42, 0.85)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '1rem',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
          textAlign: 'center'
        }}>
          {/* Total Payable Box */}
          <div style={{
            width: '100%',
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(5, 150, 105, 0.08) 100%)',
            border: '2px solid rgba(16, 185, 129, 0.4)',
            borderRadius: '1rem',
            padding: '1.25rem 1rem',
            boxShadow: '0 0 24px rgba(16, 185, 129, 0.15)'
          }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#10b981', display: 'block', marginBottom: '0.35rem' }}>
              Total Payable Amount
            </span>
            <div style={{ fontSize: '2.8rem', fontWeight: 900, color: '#10b981', lineHeight: 1.1, fontFamily: 'monospace' }}>
              ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            {discount > 0 && (
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                marginTop: '0.5rem',
                padding: '0.2rem 0.65rem',
                borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.2)',
                color: '#10b981',
                fontSize: '0.78rem',
                fontWeight: 700
              }}>
                <Sparkles size={12} /> You Saved ₹{discount.toFixed(2)} on this purchase!
              </div>
            )}
          </div>

          {/* DYNAMIC UPI QR CODE */}
          {total > 0 && upiPayload ? (
            <div style={{
              margin: '1.25rem 0',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center'
            }}>
              <div style={{
                background: '#ffffff',
                padding: '1.15rem',
                borderRadius: '1rem',
                boxShadow: '0 0 28px rgba(99, 102, 241, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <QRCode
                  value={upiPayload}
                  size={200}
                  level="M"
                />
              </div>

              <div style={{ marginTop: '0.85rem', fontSize: '0.88rem', fontWeight: 700, color: '#f1f5f9' }}>
                Scan to Pay ₹{upiAmount.toFixed(2)}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                Accepted on Google Pay, PhonePe, Paytm, BHIM, Cred
              </div>
              <div style={{ fontSize: '0.72rem', color: '#64748b', fontFamily: 'monospace', marginTop: '0.35rem' }}>
                UPI ID: {upiVpa}
              </div>
            </div>
          ) : (
            <div style={{
              margin: 'auto 0',
              padding: '2rem 1rem',
              color: '#64748b',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center'
            }}>
              <QrCode size={56} style={{ opacity: 0.3, marginBottom: '0.75rem' }} />
              <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                {total > 0 && !upiVpa ? 'UPI ID not configured in Settings' : 'UPI QR Will Appear When Items are Added'}
              </div>
            </div>
          )}

          {/* Completed / Thanks Banner */}
          {isCompleted ? (
            <div style={{
              width: '100%',
              padding: '0.85rem',
              borderRadius: '0.75rem',
              background: 'rgba(16, 185, 129, 0.2)',
              border: '1px solid rgba(16, 185, 129, 0.5)',
              color: '#10b981',
              fontWeight: 800,
              fontSize: '1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem'
            }}>
              <CheckCircle2 size={20} /> Payment Successful! Thank You, Please Visit Again!
            </div>
          ) : (
            <div style={{
              width: '100%',
              padding: '0.65rem 0.85rem',
              borderRadius: '0.65rem',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: '#94a3b8',
              fontSize: '0.78rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem'
            }}>
              <ShieldCheck size={14} color="#10b981" /> 100% Secure &amp; Verified Instant POS Counter
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

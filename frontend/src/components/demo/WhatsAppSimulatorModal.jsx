import React, { useState } from 'react';
import { MessageSquare, QrCode, CheckCheck, FileText, X, Shield, ArrowRight } from 'lucide-react';

const WhatsAppSimulatorModal = ({ isOpen, onClose, initialMessage }) => {
  const [deliveryStatus, setDeliveryStatus] = useState('READ'); // 'SENT' | 'DELIVERED' | 'READ'

  if (!isOpen) return null;

  const recipient = initialMessage?.recipient || initialMessage?.partyName || 'Arvind Verma Enterprises';
  const phone = initialMessage?.phone || '+91 98200 11111';
  const amount = initialMessage?.amount || '14,850';
  const billNo = initialMessage?.billNo || '25-26/D-POS010';
  const customMessage = initialMessage?.content || initialMessage?.message;

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 100 }}>
      <div 
        className="wa-sim-modal" 
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '430px',
          background: '#0b141a',
          borderRadius: '24px',
          overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(0,0,0,0.6)',
          border: '1px solid rgba(255,255,255,0.1)',
          display: 'flex',
          flexDirection: 'column',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        }}
      >
        {/* WhatsApp Top Header Bar */}
        <div style={{
          background: '#202c33',
          padding: '0.85rem 1rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: '#e9edef',
          borderBottom: '1px solid rgba(255,255,255,0.06)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: 38,
              height: 38,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #00a884 0%, #128c7e 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '1rem',
              color: '#ffffff'
            }}>
              {recipient.charAt(0)}
            </div>
            <div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#e9edef', lineHeight: 1.2 }}>
                {recipient}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#8696a0' }}>
                {phone} &bull; <span style={{ color: '#00a884', fontWeight: 600 }}>online</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: 'none',
              borderRadius: '50%',
              width: 30,
              height: 30,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#8696a0',
              cursor: 'pointer'
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* WhatsApp Chat Canvas */}
        <div style={{
          padding: '1.25rem 1rem',
          background: 'radial-gradient(circle at 50% 50%, #111b21 0%, #0c1317 100%)',
          minHeight: '380px',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
          position: 'relative'
        }}>
          {/* Encryption Notice */}
          <div style={{
            alignSelf: 'center',
            background: 'rgba(24, 34, 41, 0.9)',
            padding: '0.3rem 0.75rem',
            borderRadius: '8px',
            fontSize: '0.66rem',
            color: '#ffd279',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            textAlign: 'center'
          }}>
            <Shield size={11} />
            Messages are end-to-end encrypted. No real external data transmitted.
          </div>

          {/* Outgoing WhatsApp Bill / Reminder Message Bubble */}
          <div style={{
            alignSelf: 'flex-end',
            maxWidth: '92%',
            background: '#005c4b',
            borderRadius: '12px 12px 2px 12px',
            padding: '0.75rem 0.85rem',
            color: '#e9edef',
            boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem'
          }}>
            {/* Header / Brand */}
            <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#25d366', letterSpacing: '0.02em' }}>
              ⚡ BUSYSYNC AUTOMATED DISPATCH
            </div>

            {/* Message Body */}
            <div style={{ fontSize: '0.82rem', lineHeight: 1.45, color: '#f0f2f5', whiteSpace: 'pre-line' }}>
              {customMessage ? (
                customMessage
              ) : (
                <>
                  Dear <strong>{recipient}</strong>,<br />
                  Greetings from <strong>Apex Enterprises</strong>.<br /><br />
                  Your invoice <strong>#{billNo}</strong> has an outstanding amount of <strong>₹{amount}</strong>.<br />
                  Kindly scan the dynamic UPI QR code below for instant zero-fee settlement.<br /><br />
                  📲 <strong>24/7 Self-Service Customer Passbook:</strong><br />
                  <a 
                    href="https://passbook.busysync.in/p/demo" 
                    target="_blank" 
                    rel="noreferrer" 
                    style={{ color: '#53bdeb', textDecoration: 'underline', wordBreak: 'break-all' }}
                  >
                    https://passbook.busysync.in/p/demo
                  </a>
                </>
              )}
            </div>

            {/* Simulated PDF Bill Attachment */}
            <div style={{
              background: '#025143',
              borderRadius: '8px',
              padding: '0.55rem 0.75rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
              border: '1px solid rgba(255,255,255,0.08)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                <FileText size={20} color="#ff6b6b" />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    Bill_{billNo.replace(/[^a-zA-Z0-9]/g, '_')}.pdf
                  </div>
                  <div style={{ fontSize: '0.65rem', color: '#8696a0' }}>142 KB &bull; Signed Tax Invoice</div>
                </div>
              </div>
              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#25d366' }}>VIEW</span>
            </div>

            {/* Dynamic UPI QR Card */}
            <div style={{
              background: '#ffffff',
              borderRadius: '8px',
              padding: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              color: '#111b21'
            }}>
              <div style={{
                width: 72,
                height: 72,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <QrCode size={58} color="#0f172a" />
              </div>
              <div>
                <div style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: 700 }}>DYNAMIC UPI AMOUNT</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#0f172a' }}>₹{amount}</div>
                <div style={{ fontSize: '0.64rem', color: '#16a34a', fontWeight: 700 }}>
                  GPay &bull; PhonePe &bull; Paytm &bull; BHIM
                </div>
              </div>
            </div>

            {/* Timestamp and Double Blue Ticks */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '0.3rem',
              fontSize: '0.65rem',
              color: 'rgba(255,255,255,0.6)',
              marginTop: '0.1rem'
            }}>
              <span>10:45 AM</span>
              <CheckCheck 
                size={14} 
                color={deliveryStatus === 'READ' ? '#53bdeb' : deliveryStatus === 'DELIVERED' ? '#8696a0' : 'rgba(255,255,255,0.4)'} 
              />
            </div>
          </div>
        </div>

        {/* Footer Simulation Controls & Safety Guarantee */}
        <div style={{
          background: '#202c33',
          padding: '0.85rem 1rem',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.65rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem' }}>
            <span style={{ color: '#8696a0' }}>Simulation Delivery Stage:</span>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <button 
                type="button" 
                onClick={() => setDeliveryStatus('SENT')}
                style={{
                  background: deliveryStatus === 'SENT' ? '#00a884' : 'rgba(255,255,255,0.06)',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#ffffff',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  padding: '0.2rem 0.45rem',
                  cursor: 'pointer'
                }}
              >
                Sent ✓
              </button>
              <button 
                type="button" 
                onClick={() => setDeliveryStatus('DELIVERED')}
                style={{
                  background: deliveryStatus === 'DELIVERED' ? '#00a884' : 'rgba(255,255,255,0.06)',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#ffffff',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  padding: '0.2rem 0.45rem',
                  cursor: 'pointer'
                }}
              >
                Delivered ✓✓
              </button>
              <button 
                type="button" 
                onClick={() => setDeliveryStatus('READ')}
                style={{
                  background: deliveryStatus === 'READ' ? '#00a884' : 'rgba(255,255,255,0.06)',
                  border: 'none',
                  borderRadius: '4px',
                  color: '#ffffff',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  padding: '0.2rem 0.45rem',
                  cursor: 'pointer'
                }}
              >
                Read (Blue) ✓✓
              </button>
            </div>
          </div>

          <div style={{
            fontSize: '0.68rem',
            color: '#94a3b8',
            textAlign: 'center',
            lineHeight: 1.3
          }}>
            🔒 <strong>Zero External Transmission</strong> &bull; Client party details &amp; your linked WhatsApp are 100% isolated.
          </div>
        </div>
      </div>
    </div>
  );
};

export default WhatsAppSimulatorModal;


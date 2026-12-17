import React, { useState } from 'react';
import { 
  ShieldCheck, 
  Zap, 
  MessageSquare, 
  Smartphone, 
  TrendingUp, 
  CheckCircle2, 
  ArrowRight, 
  ArrowLeft, 
  X, 
  ExternalLink
} from 'lucide-react';
import { getSupportWhatsAppUrl } from '../../config/appDefaults';

const TOUR_STEPS = [
  {
    step: 1,
    title: 'Zero-Cloud Local Privacy & Native BDS Sync',
    badge: '100% LOCAL DATA SOVEREIGNTY',
    color: '#10b981',
    icon: ShieldCheck,
    description: 'BusySync connects directly to your local Busy (17/18/21), TallyPrime, or AdvPACK MS Access database binary on your own workstation or LAN. No accounts, balances, or vouchers are ever uploaded to third-party cloud servers.',
    metrics: [
      { label: 'Sync Latency', val: '< 10ms' },
      { label: 'External Cloud Leak Risk', val: '0%' },
      { label: 'Peak Billing Table Locks', val: 'Zero' }
    ]
  },
  {
    step: 2,
    title: 'Automated WhatsApp Billing & Recovery Engine',
    badge: 'COLLECTIONS AUTOMATION',
    color: '#25d366',
    icon: MessageSquare,
    description: 'Auto-dispatches digitally signed PDF tax invoices, payment receipts, and automated gentle reminders with dynamic UPI QR codes. Shortens customer payment turnaround time by up to 60%.',
    metrics: [
      { label: 'Payment Recovery', val: '3x Faster' },
      { label: 'UPI QR Support', val: 'GPay/PhonePe' },
      { label: 'Delivery Tracking', val: 'Live Blue Ticks' }
    ]
  },
  {
    step: 3,
    title: '24/7 Self-Service Customer Passbook Portal',
    badge: 'NO APP DOWNLOAD NEEDED',
    color: '#0284c7',
    icon: Smartphone,
    description: 'Clients and dealers receive their own secure mobile magic link (passbook.busysync.in/p/:token). They can inspect live account statements, outstanding invoices, and download signed bills 24 hours a day on 4G/5G mobile data without calling your accounts staff.',
    metrics: [
      { label: 'Staff Calling Workload', val: '-80%' },
      { label: 'Global Edge Access', val: 'Outside Wi-Fi' },
      { label: 'Passbook Portal', val: '24/7 Live' }
    ]
  },
  {
    step: 4,
    title: 'Executive AI CFO & Financial Forecasting',
    badge: 'EXECUTIVE INTELLIGENCE',
    color: '#8b5cf6',
    icon: TrendingUp,
    description: '360° financial visibility with real-time cash flow forecasting, 30/60/90+ day debtor aging analysis, party risk classification, item-wise gross margins, and live Profit & Loss calculation.',
    metrics: [
      { label: 'Aging Slabs', val: '30/60/90+ Days' },
      { label: 'Party Risk Profiling', val: 'AI-Automated' },
      { label: 'Cash Flow Horizon', val: '30-Day Forecast' }
    ]
  }
];

const DemoTourModal = ({ isOpen, onClose, userName }) => {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  if (!isOpen) return null;

  const current = TOUR_STEPS[currentStepIndex];
  const IconComp = current.icon;
  const isLast = currentStepIndex === TOUR_STEPS.length - 1;

  const handleNext = () => {
    if (!isLast) setCurrentStepIndex(prev => prev + 1);
    else onClose();
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) setCurrentStepIndex(prev => prev - 1);
  };

  const contactWhatsappMessage = `Hello! I just finished exploring the BusySync Live Product Tour as ${userName || 'a business owner'}. I'm interested in claiming the Free Trial for BusySync for my accounting data.`;

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 100 }}>
      <div 
        className="ent-tour-modal" 
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '560px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-strong)',
          borderRadius: '20px',
          padding: '1.75rem',
          boxShadow: '0 25px 60px rgba(0,0,0,0.4)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
          position: 'relative'
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: '10px',
              background: current.color,
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <IconComp size={20} />
            </div>
            <div>
              <span style={{
                fontSize: '0.64rem',
                fontWeight: 800,
                color: current.color,
                letterSpacing: '0.05em',
                textTransform: 'uppercase'
              }}>
                STEP {current.step} OF {TOUR_STEPS.length} &bull; {current.badge}
              </span>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: '0.1rem 0 0 0', color: 'var(--text-primary)' }}>
                {current.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="ent-modal-close-btn"
            style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer', color: 'var(--text-tertiary)' }}
          >
            &times;
          </button>
        </div>

        {/* Step Progress Dots */}
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          {TOUR_STEPS.map((s, idx) => (
            <div
              key={s.step}
              onClick={() => setCurrentStepIndex(idx)}
              style={{
                flex: 1,
                height: 4,
                borderRadius: 2,
                background: idx === currentStepIndex ? current.color : 'var(--border-subtle)',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            />
          ))}
        </div>

        {/* Description Body */}
        <p style={{
          fontSize: '0.85rem',
          lineHeight: 1.6,
          color: 'var(--text-secondary)',
          margin: 0
        }}>
          {current.description}
        </p>

        {/* Metric Cards Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '0.65rem',
          padding: '0.85rem',
          background: 'var(--bg-primary)',
          borderRadius: '12px',
          border: '1px solid var(--border-subtle)'
        }}>
          {current.metrics.map(m => (
            <div key={m.label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: current.color }}>{m.val}</div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600, marginTop: '0.15rem' }}>{m.label}</div>
            </div>
          ))}
        </div>

        {/* Action Controls */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: '0.5rem',
          borderTop: '1px solid var(--border-subtle)',
          gap: '0.75rem'
        }}>
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentStepIndex === 0}
            style={{
              padding: '0.55rem 0.95rem',
              borderRadius: '8px',
              border: '1px solid var(--border-subtle)',
              background: 'transparent',
              color: 'var(--text-secondary)',
              cursor: currentStepIndex === 0 ? 'not-allowed' : 'pointer',
              opacity: currentStepIndex === 0 ? 0.4 : 1,
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.8rem',
              fontWeight: 650
            }}
          >
            <ArrowLeft size={14} /> Back
          </button>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <a
              href={getSupportWhatsAppUrl(contactWhatsappMessage)}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                textDecoration: 'none',
                padding: '0.55rem 0.95rem',
                borderRadius: '8px',
                background: 'rgba(37, 211, 102, 0.12)',
                border: '1px solid rgba(37, 211, 102, 0.35)',
                color: '#25d366',
                fontSize: '0.8rem',
                fontWeight: 750,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              Get License <ExternalLink size={12} />
            </a>

            <button
              type="button"
              onClick={handleNext}
              style={{
                padding: '0.55rem 1.15rem',
                borderRadius: '8px',
                border: 'none',
                background: current.color,
                color: '#ffffff',
                fontSize: '0.82rem',
                fontWeight: 750,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                boxShadow: `0 4px 14px ${current.color}44`
              }}
            >
              {isLast ? 'Complete Tour' : 'Next Step'} <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DemoTourModal;


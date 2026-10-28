import React, { useState } from 'react';
import { 
  Zap, X, MessageSquare, Phone, ArrowRight, LogOut, CheckCircle2, 
  Gift, Sparkles, Crown, ShieldCheck, UserCheck, Star, ChevronRight
} from 'lucide-react';

const SALES_CONTACT = {
  name: 'Shubham Machewar',
  phone: '8928313708',
  displayPhone: '+91 8928313708',
  role: 'Enterprise Sales & Solution Architect',
  trialPeriod: '3 Months 100% Free Trial'
};

const PACKAGES = [
  {
    id: 'starter',
    icon: '🥉',
    tierName: 'Starter Tier',
    moduleCount: '10 Modules',
    badge: 'Core Essentials',
    badgeColor: '#f59e0b',
    borderColor: 'rgba(245, 158, 11, 0.35)',
    bgGradient: 'linear-gradient(145deg, rgba(245, 158, 11, 0.08) 0%, rgba(15, 23, 42, 0.5) 100%)',
    description: 'Core Billing, Stock Aging, Day Book & GST statutory reports.',
    features: [
      'Core Fast Billing & Counter Sales',
      'Stock Aging & Expiry Manager',
      'Daily Day Book & Cash Registers',
      'GST Statutory Reconciliation Reports'
    ],
    recommended: false
  },
  {
    id: 'growth',
    icon: '🥈',
    tierName: 'Growth Tier',
    moduleCount: '22 Modules',
    badge: '⭐ Most Popular',
    badgeColor: '#3b82f6',
    borderColor: 'rgba(59, 130, 246, 0.45)',
    bgGradient: 'linear-gradient(145deg, rgba(59, 130, 246, 0.12) 0%, rgba(15, 23, 42, 0.5) 100%)',
    description: 'Core + WhatsApp Invoices + Contact Studio + Passbooks + Loyalty + Churn AI.',
    features: [
      'Automated WhatsApp PDF Invoices with UPI QR',
      'Customer Contact Studio & Google Sync',
      'Live Self-Service Customer Passbooks',
      'Loyalty Points, Cashback & Churn AI'
    ],
    recommended: true
  },
  {
    id: 'agri',
    icon: '🌾',
    tierName: 'Agri-Dealer Pro',
    moduleCount: '23 Modules',
    badge: 'Fertilizer & Pesticide',
    badgeColor: '#10b981',
    borderColor: 'rgba(16, 185, 129, 0.45)',
    bgGradient: 'linear-gradient(145deg, rgba(16, 185, 129, 0.12) 0%, rgba(15, 23, 42, 0.5) 100%)',
    description: 'Sathi Government Bridge + Crop Sprays + Pesticide Registers + Passbooks.',
    features: [
      'Sathi Portal Auto-Sync & Verification',
      'Crop Advisory & Spraying Calendars',
      'Pesticide / Fertilizer Statutory Form 20/21',
      'Farmer Payment Passbook & Subsidy Tracking'
    ],
    recommended: false
  },
  {
    id: 'ca_auditor',
    icon: '💼',
    tierName: 'CA Auditor Read-Only',
    moduleCount: '14 Modules',
    badge: 'Read-Only Compliance',
    badgeColor: '#8b5cf6',
    borderColor: 'rgba(139, 92, 246, 0.35)',
    bgGradient: 'linear-gradient(145deg, rgba(139, 92, 246, 0.08) 0%, rgba(15, 23, 42, 0.5) 100%)',
    description: 'Exclusively GST, P&L, Balance Sheet, Cash Flow, Day Book & Reports.',
    features: [
      'Multi-Year Balance Sheet & P&L Statement',
      'Cash Flow Forecasting & Bank Reconciliation',
      'Day Book & Ledger Audit Doctor',
      'CA Audit-Trail & GSTR-1/2B/3B Export Schedules'
    ],
    recommended: false
  },
  {
    id: 'multi_branch',
    icon: '🏢',
    tierName: 'Multi-Branch & Chain',
    moduleCount: '30 Modules',
    badge: 'Multi-Workstation Mesh',
    badgeColor: '#ec4899',
    borderColor: 'rgba(236, 72, 153, 0.35)',
    bgGradient: 'linear-gradient(145deg, rgba(236, 72, 153, 0.08) 0%, rgba(15, 23, 42, 0.5) 100%)',
    description: 'Multi-counter LAN mesh, multi-workstation seats, and cloud backups.',
    features: [
      'High-Speed Multi-Counter LAN Mesh Architecture',
      'Multi-User Workstation Concurrent Seats',
      'Consolidated Multi-Branch Group Overview',
      'Disaster Recovery Cloud & Auto-Vault Backups'
    ],
    recommended: false
  },
  {
    id: 'enterprise',
    icon: '🥇',
    tierName: 'Enterprise Full Suite',
    moduleCount: 'All 30 Modules',
    badge: 'Zero Restrictions',
    badgeColor: '#eab308',
    borderColor: 'rgba(234, 179, 8, 0.45)',
    bgGradient: 'linear-gradient(145deg, rgba(234, 179, 8, 0.12) 0%, rgba(15, 23, 42, 0.6) 100%)',
    description: 'Zero restrictions: AI CFO, 2-Way Bot, Sathi, Passbooks & Vendor Portal.',
    features: [
      'Zero Restrictions: Complete Enterprise System',
      'AI CFO Predictive Analytics & Financial Health',
      'Interactive 2-Way WhatsApp Conversational Bot',
      'Dedicated Supplier / Vendor Inward Portal'
    ],
    recommended: false
  }
];

const DemoExitModal = ({ isOpen, onClose, onConfirmExit }) => {
  const [selectedTier, setSelectedTier] = useState('growth');

  if (!isOpen) return null;

  const getWhatsAppLink = (tierName) => {
    const text = tierName 
      ? `Hi Shubham, I just evaluated the BusySync Demo Mode and I want to claim the 3 Months Free Trial for ${tierName}. Please assist me with the 10-minute remote setup on my PC.`
      : `Hi Shubham, I just evaluated the BusySync Demo Mode and I want to claim the 3 Months Free Trial. Please share the remote installation details.`;
    return `https://wa.me/91${SALES_CONTACT.phone}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="modal-overlay" onClick={onClose} style={{ zIndex: 10000 }}>
      <div 
        className="ent-demo-system-modal"
        onClick={e => e.stopPropagation()}
        style={{ 
          maxWidth: '960px', 
          width: '94vw', 
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column'
        }}
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="ent-demo-modal-header" style={{ padding: '1rem 1.4rem' }}>
          <div className="ent-demo-modal-header-left">
            <div className="ent-demo-modal-icon-box" style={{ background: 'linear-gradient(135deg, rgba(234, 179, 8, 0.2) 0%, rgba(16, 185, 129, 0.2) 100%)', borderColor: 'rgba(234, 179, 8, 0.4)', color: '#eab308' }}>
              <Crown size={22} />
            </div>
            <div className="ent-demo-modal-titles">
              <div className="ent-demo-badge-row" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <span className="ent-demo-header-badge" style={{ color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.35)', background: 'rgba(16, 185, 129, 0.12)', fontWeight: 800 }}>
                  <Gift size={12} style={{ display: 'inline', marginRight: '3px' }} /> 3 MONTHS FREE TRIAL ON ALL EDITIONS
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>• Zero Setup Fee • No Credit Card</span>
              </div>
              <h3 className="ent-demo-modal-title" style={{ fontSize: '1.2rem', margin: '0.15rem 0' }}>
                Select Your BusySync Production Tier
              </h3>
              <p className="ent-demo-modal-subtitle" style={{ fontSize: '0.78rem', margin: 0 }}>
                Deploy directly on your local PC or shop network in 10 minutes with 100% data privacy.
              </p>
            </div>
          </div>
          <button type="button" className="ent-demo-close-btn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="ent-demo-modal-body" style={{ 
          padding: '1.1rem 1.4rem', 
          overflowY: 'auto', 
          maxHeight: 'calc(92vh - 150px)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.1rem'
        }}>
          {/* 3 Months Free Trial Offer Banner */}
          <div style={{
            background: 'linear-gradient(90deg, rgba(16, 185, 129, 0.15) 0%, rgba(59, 130, 246, 0.12) 50%, rgba(234, 179, 8, 0.15) 100%)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            borderRadius: '12px',
            padding: '0.75rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.2)',
                border: '1px solid #10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#10b981',
                flexShrink: 0
              }}>
                <Gift size={18} />
              </div>
              <div>
                <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span>3 Months Free Trial Included for Every Edition</span>
                  <span style={{ fontSize: '0.68rem', background: '#10b981', color: '#ffffff', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 700 }}>LIMITED OFFER</span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                  Evaluate with your actual Busy or Tally data. Remote setup takes 10 mins over AnyDesk.
                </div>
              </div>
            </div>

            <a
              href={getWhatsAppLink()}
              target="_blank"
              rel="noreferrer"
              style={{
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#ffffff',
                padding: '0.45rem 0.95rem',
                borderRadius: '8px',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.76rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                boxShadow: '0 2px 10px rgba(16, 185, 129, 0.35)',
                whiteSpace: 'nowrap'
              }}
            >
              <MessageSquare size={14} />
              <span>Claim Free Trial on WhatsApp</span>
              <ArrowRight size={13} />
            </a>
          </div>

          {/* 6 Packages Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
            gap: '0.85rem'
          }}>
            {PACKAGES.map((pkg) => {
              const isSelected = selectedTier === pkg.id;
              return (
                <div
                  key={pkg.id}
                  onClick={() => setSelectedTier(pkg.id)}
                  style={{
                    background: pkg.bgGradient,
                    border: `1.5px solid ${isSelected ? '#10b981' : pkg.borderColor}`,
                    borderRadius: '12px',
                    padding: '0.9rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    cursor: 'pointer',
                    position: 'relative',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    boxShadow: isSelected 
                      ? '0 0 0 2px #10b981, 0 8px 20px rgba(16, 185, 129, 0.2)' 
                      : '0 4px 12px rgba(0, 0, 0, 0.15)'
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.borderColor = pkg.badgeColor;
                      e.currentTarget.style.transform = 'translateY(-2px)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.borderColor = pkg.borderColor;
                      e.currentTarget.style.transform = 'none';
                    }
                  }}
                >
                  {/* Card Header */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span style={{ fontSize: '1.25rem' }}>{pkg.icon}</span>
                        <div>
                          <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                            {pkg.tierName}
                          </h4>
                          <span style={{ fontSize: '0.68rem', color: pkg.badgeColor, fontWeight: 700 }}>
                            {pkg.moduleCount}
                          </span>
                        </div>
                      </div>

                      <span style={{
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        color: pkg.badgeColor,
                        background: 'rgba(255, 255, 255, 0.06)',
                        border: `1px solid ${pkg.borderColor}`,
                        padding: '0.15rem 0.45rem',
                        borderRadius: '12px',
                        whiteSpace: 'nowrap'
                      }}>
                        {pkg.badge}
                      </span>
                    </div>

                    {/* Description */}
                    <p style={{
                      margin: '0.4rem 0 0.6rem 0',
                      fontSize: '0.74rem',
                      lineHeight: '1.35',
                      color: 'var(--text-secondary)',
                      minHeight: '2.4rem'
                    }}>
                      {pkg.description}
                    </p>

                    {/* Features List */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.55rem' }}>
                      {pkg.features.map((feat, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem', fontSize: '0.71rem', color: 'var(--text-primary)' }}>
                          <CheckCircle2 size={12} style={{ color: '#10b981', flexShrink: 0, marginTop: '2px' }} />
                          <span style={{ lineHeight: '1.25' }}>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card Bottom: Free Trial Pill & Direct WhatsApp CTA */}
                  <div style={{ marginTop: '0.65rem' }}>
                    <div style={{
                      background: 'rgba(16, 185, 129, 0.1)',
                      border: '1px dashed rgba(16, 185, 129, 0.4)',
                      borderRadius: '6px',
                      padding: '0.3rem 0.5rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '0.5rem'
                    }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#10b981' }}>
                        🎁 3 Months Free Trial
                      </span>
                      <span style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)' }}>
                        Zero Cost
                      </span>
                    </div>

                    <a
                      href={getWhatsAppLink(pkg.tierName)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        background: isSelected 
                          ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' 
                          : 'var(--glass-bg-hover)',
                        border: isSelected 
                          ? 'none' 
                          : '1px solid var(--border-subtle)',
                        color: isSelected ? '#ffffff' : 'var(--text-primary)',
                        padding: '0.45rem 0.7rem',
                        borderRadius: '6px',
                        textDecoration: 'none',
                        fontWeight: 700,
                        fontSize: '0.74rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.4rem',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <MessageSquare size={13} />
                      <span>Claim Free Trial on WhatsApp</span>
                      <ArrowRight size={12} />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sales Team & Solution Consultant Contact Card */}
          <div style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '12px',
            padding: '0.85rem 1.1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1rem',
                flexShrink: 0,
                boxShadow: '0 4px 10px rgba(59, 130, 246, 0.3)'
              }}>
                SM
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {SALES_CONTACT.name}
                  </span>
                  <span style={{
                    fontSize: '0.65rem',
                    background: 'rgba(59, 130, 246, 0.15)',
                    color: '#60a5fa',
                    border: '1px solid rgba(59, 130, 246, 0.3)',
                    padding: '0.1rem 0.4rem',
                    borderRadius: '10px',
                    fontWeight: 700
                  }}>
                    BusySync Solutions Lead
                  </span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  Have questions about compatibility, multi-counter sync, or custom reports? Direct support available.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
              {/* Direct Phone Call Button */}
              <a
                href={`tel:+91${SALES_CONTACT.phone}`}
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--text-primary)',
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  textDecoration: 'none',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  transition: 'all 0.15s ease'
                }}
              >
                <Phone size={14} style={{ color: '#3b82f6' }} />
                <span>Call {SALES_CONTACT.displayPhone}</span>
              </a>

              {/* Direct WhatsApp Chat Button */}
              <a
                href={getWhatsAppLink()}
                target="_blank"
                rel="noreferrer"
                style={{
                  background: '#25D366',
                  border: 'none',
                  color: '#ffffff',
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  textDecoration: 'none',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: '0 2px 10px rgba(37, 211, 102, 0.3)',
                  transition: 'all 0.15s ease'
                }}
              >
                <MessageSquare size={14} />
                <span>WhatsApp ({SALES_CONTACT.phone})</span>
              </a>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="ent-demo-modal-footer" style={{ 
          padding: '0.75rem 1.4rem', 
          background: 'var(--bg-secondary)', 
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <button 
            type="button" 
            className="ent-demo-cancel-btn" 
            onClick={onClose}
            style={{ fontSize: '0.78rem', padding: '0.4rem 0.9rem' }}
          >
            ← Stay in Live Demo
          </button>

          <button
            type="button"
            onClick={onConfirmExit}
            style={{
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#ef4444',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.4rem 0.85rem',
              borderRadius: '6px',
              transition: 'all 0.15s ease'
            }}
            title="Log out and return to software sign in screen"
          >
            <LogOut size={13} />
            <span>Exit Demo Mode (Return to Login)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default DemoExitModal;

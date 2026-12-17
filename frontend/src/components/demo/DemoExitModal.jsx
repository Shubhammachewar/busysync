import React, { useState } from 'react';
import { 
  X, ShieldCheck, Zap, MessageSquare, ArrowRight, LogOut, CheckCircle2, 
  Gift, Sparkles, Crown, Phone, UserCheck, Star, Building2, Briefcase, 
  Sprout, Layers, Check, ExternalLink, Award
} from 'lucide-react';
import { getSupportPhone, getSupportWhatsAppUrl } from '../../config/appDefaults';

const configuredPhone = getSupportPhone();
const SALES_CONTACT = {
  name: 'BusySync Technical Team',
  phone: configuredPhone,
  displayPhone: configuredPhone || 'Contact Support',
  role: 'BusySync Enterprise Solutions',
  trialPeriod: '3 Months 100% Free Trial'
};

const PACKAGES = [
  {
    id: 'starter',
    tierName: 'Starter Tier',
    moduleCount: '10 Modules',
    badge: 'Core Essentials',
    badgeColor: '#f59e0b',
    iconComp: Award,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    category: 'standard',
    summary: 'Core Billing, Stock Aging, Day Book & GST statutory reports.',
    features: [
      'Core Fast Billing & Counter Sales',
      'Stock Aging & Shelf-Life Expiry Tracker',
      'Daily Day Book & Cash Register',
      'GST Statutory Reconciliation Reports'
    ],
    highlight: false
  },
  {
    id: 'growth',
    tierName: 'Growth Tier',
    moduleCount: '22 Modules',
    badge: '⭐ Most Popular',
    badgeColor: '#3b82f6',
    iconComp: Zap,
    borderColor: 'rgba(59, 130, 246, 0.45)',
    category: 'popular',
    summary: 'Core + WhatsApp Invoices + Contact Studio + Passbooks + Loyalty + Churn AI.',
    features: [
      'Automated WhatsApp PDF Invoices with UPI QR',
      'Customer Contact Studio & Google Sync',
      'Live Self-Service Customer Passbook Portal',
      'Customer Loyalty Points, Rewards & Churn AI'
    ],
    highlight: true
  },
  {
    id: 'agri',
    tierName: 'Agri-Dealer Pro',
    moduleCount: '23 Modules',
    badge: '🌱 Fertilizer & Pesticide',
    badgeColor: '#10b981',
    iconComp: Sprout,
    borderColor: 'rgba(16, 185, 129, 0.45)',
    category: 'specialist',
    summary: 'Sathi Government Bridge + Crop Sprays + Pesticide Registers + Passbooks.',
    features: [
      'Sathi Government Portal Bridge & Sync',
      'Crop Advisory & Pest Spraying Calendars',
      'Fertilizer & Pesticide Statutory Form 20/21',
      'Farmer Payment Passbook & Subsidy Tracking'
    ],
    highlight: false
  },
  {
    id: 'ca_auditor',
    tierName: 'CA Auditor Read-Only',
    moduleCount: '14 Modules',
    badge: '📊 Read-Only Compliance',
    badgeColor: '#8b5cf6',
    iconComp: Briefcase,
    borderColor: 'rgba(139, 92, 246, 0.35)',
    category: 'specialist',
    summary: 'Exclusively GST, P&L, Balance Sheet, Cash Flow, Day Book & Reports.',
    features: [
      'Multi-Year Balance Sheet & P&L Statement',
      'Cash Flow Forecasting & Bank Reconciliation',
      'Day Book & Ledger Audit Doctor',
      'CA Audit-Trail & GSTR-1/2B/3B Export Schedules'
    ],
    highlight: false
  },
  {
    id: 'multi_branch',
    tierName: 'Multi-Branch & Chain',
    moduleCount: '30 Modules',
    badge: 'Multi-Workstation Mesh',
    badgeColor: '#ec4899',
    iconComp: Building2,
    borderColor: 'rgba(236, 72, 153, 0.35)',
    category: 'popular',
    summary: 'Multi-counter LAN mesh, multi-workstation seats, and cloud backups.',
    features: [
      'High-Speed Multi-Counter LAN Mesh Architecture',
      'Multi-User Workstation Concurrent Seats',
      'Consolidated Multi-Branch Group Overview',
      'Disaster Recovery Cloud & Auto-Vault Backups'
    ],
    highlight: false
  },
  {
    id: 'enterprise',
    tierName: 'Enterprise Full Suite',
    moduleCount: 'All 30 Modules',
    badge: '👑 Zero Restrictions',
    badgeColor: '#eab308',
    iconComp: Crown,
    borderColor: 'rgba(234, 179, 8, 0.45)',
    category: 'popular',
    summary: 'Zero restrictions: AI CFO, 2-Way Bot, Sathi, Passbooks & Vendor Portal.',
    features: [
      'Zero Restrictions: Complete Enterprise System',
      'AI CFO Predictive Analytics & Financial Health',
      'Interactive 2-Way WhatsApp Conversational Bot',
      'Dedicated Supplier / Vendor Inward Portal'
    ],
    highlight: false
  }
];

export default function DemoExitModal({ isOpen, onClose, onConfirmExit }) {
  const [selectedCategory, setSelectedCategory] = useState('all'); // 'all' | 'popular' | 'specialist'
  const [selectedTier, setSelectedTier] = useState('growth');

  if (!isOpen) return null;

  const getWhatsAppLink = (tierName) => {
    const text = tierName
      ? `Hello, I just evaluated the BusySync Demo Mode and I want to claim the Free Trial for ${tierName}. Please assist me with the remote setup on my PC.`
      : `Hello, I just evaluated the BusySync Demo Mode and I want to claim the Free Trial. Please share the remote installation details.`;
    return getSupportWhatsAppUrl(text, SALES_CONTACT.phone);
  };

  const filteredPackages = selectedCategory === 'all' 
    ? PACKAGES 
    : PACKAGES.filter(p => p.category === selectedCategory || (selectedCategory === 'popular' && (p.id === 'growth' || p.id === 'enterprise' || p.id === 'multi_branch')));

  return (
    <div 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10002,
        padding: '1rem',
        animation: 'fadeIn 0.15s ease-out'
      }} 
      onClick={onClose}
    >
      <div 
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-strong)',
          borderRadius: '1.25rem',
          width: '100%',
          maxWidth: '960px',
          maxHeight: '92vh',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.8)',
          overflow: 'hidden',
          color: 'var(--text-primary)',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* System Modal Header */}
        <div style={{
          padding: '1.25rem 1.75rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '0.75rem',
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)',
              flexShrink: 0
            }}>
              <Gift size={24} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                  BusySync Production Editions
                </h3>

                <span style={{
                  padding: '0.2rem 0.65rem',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  borderRadius: '9999px',
                  backgroundColor: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: '0 0 12px rgba(16, 185, 129, 0.2)'
                }}>
                  <span style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    backgroundColor: '#10b981',
                    boxShadow: '0 0 8px #10b981'
                  }} />
                  3 MONTHS FREE TRIAL INCLUDED
                </span>
              </div>

              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                Choose your business tier &bull; 100% on-premise local data privacy &bull; Remote setup in 10 minutes
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Close"
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '0.5rem',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--text-primary)';
              e.currentTarget.style.borderColor = 'var(--border-strong)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--text-secondary)';
              e.currentTarget.style.borderColor = 'var(--border-subtle)';
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div style={{
          padding: '1.25rem 1.75rem',
          overflowY: 'auto',
          maxHeight: 'calc(92vh - 150px)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.2rem'
        }}>
          {/* Top Hero Banner: 3 Months Free Trial */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(59, 130, 246, 0.08) 100%)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '0.85rem',
            padding: '0.9rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{
                width: '38px',
                height: '38px',
                borderRadius: '0.65rem',
                background: 'rgba(16, 185, 129, 0.2)',
                border: '1px solid #10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#10b981',
                flexShrink: 0
              }}>
                <Sparkles size={20} />
              </div>
              <div>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span>3 Months 100% Free Trial On All Packages</span>
                  <span style={{ fontSize: '0.68rem', background: '#10b981', color: '#ffffff', padding: '0.12rem 0.45rem', borderRadius: '4px', fontWeight: 700 }}>
                    ZERO RISK
                  </span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  Evaluate with your actual Busy or Tally data directly on your shop workstation. Zero upfront cost.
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
                padding: '0.55rem 1.15rem',
                borderRadius: '0.6rem',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.8rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease'
              }}
            >
              <MessageSquare size={15} />
              <span>Claim Free Trial on WhatsApp</span>
              <ArrowRight size={14} />
            </a>
          </div>

          {/* Category Filter Pills */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap'
          }}>
            <div style={{
              display: 'inline-flex',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '0.65rem',
              padding: '0.25rem',
              gap: '0.25rem'
            }}>
              {[
                { id: 'all', label: 'All Editions (6)' },
                { id: 'popular', label: 'Popular & Enterprise' },
                { id: 'specialist', label: 'Agri & CA Specialist' }
              ].map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  style={{
                    padding: '0.35rem 0.85rem',
                    borderRadius: '0.5rem',
                    border: 'none',
                    background: selectedCategory === cat.id ? '#10b981' : 'transparent',
                    color: selectedCategory === cat.id ? '#ffffff' : 'var(--text-secondary)',
                    fontSize: '0.78rem',
                    fontWeight: selectedCategory === cat.id ? 700 : 500,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Showing {filteredPackages.length} package editions &bull; Click card to inspect
            </div>
          </div>

          {/* 6 Packages Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '1rem'
          }}>
            {filteredPackages.map((pkg) => {
              const isSelected = selectedTier === pkg.id;
              const IconComp = pkg.iconComp;

              return (
                <div
                  key={pkg.id}
                  onClick={() => setSelectedTier(pkg.id)}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: isSelected 
                      ? '1.5px solid #10b981' 
                      : `1px solid var(--border-subtle)`,
                    borderRadius: '0.85rem',
                    padding: '1.15rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.9rem',
                    cursor: 'pointer',
                    position: 'relative',
                    transition: 'all 0.18s ease',
                    boxShadow: isSelected 
                      ? '0 0 0 2px #10b981, 0 10px 24px rgba(16, 185, 129, 0.2)' 
                      : 'var(--shadow-sm)'
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.borderColor = pkg.badgeColor;
                      e.currentTarget.style.transform = 'translateY(-2px)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.borderColor = 'var(--border-subtle)';
                      e.currentTarget.style.transform = 'none';
                    }
                  }}
                >
                  {/* Top section: Icon, Name & Badges */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '0.55rem',
                          background: `${pkg.badgeColor}18`,
                          border: `1px solid ${pkg.badgeColor}35`,
                          color: pkg.badgeColor,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          <IconComp size={18} />
                        </div>
                        <div>
                          <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                            {pkg.tierName}
                          </h4>
                          <span style={{ fontSize: '0.72rem', color: pkg.badgeColor, fontWeight: 700 }}>
                            {pkg.moduleCount}
                          </span>
                        </div>
                      </div>

                      <span style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: pkg.badgeColor,
                        background: `${pkg.badgeColor}12`,
                        border: `1px solid ${pkg.badgeColor}30`,
                        padding: '0.18rem 0.55rem',
                        borderRadius: '9999px',
                        whiteSpace: 'nowrap'
                      }}>
                        {pkg.badge}
                      </span>
                    </div>

                    {/* Summary Description */}
                    <p style={{
                      margin: '0.35rem 0 0.85rem 0',
                      fontSize: '0.78rem',
                      lineHeight: '1.4',
                      color: 'var(--text-secondary)',
                      minHeight: '2.5rem'
                    }}>
                      {pkg.summary}
                    </p>

                    {/* Feature Checklist */}
                    <div style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                      borderTop: '1px solid var(--border-subtle)',
                      paddingTop: '0.75rem'
                    }}>
                      {pkg.features.map((feat, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.76rem', color: 'var(--text-primary)' }}>
                          <CheckCircle2 size={14} style={{ color: '#10b981', flexShrink: 0, marginTop: '2px' }} />
                          <span style={{ lineHeight: '1.3' }}>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Card Bottom: Free Trial Pill & Direct WhatsApp CTA */}
                  <div style={{ marginTop: '0.5rem' }}>
                    <div style={{
                      background: 'rgba(16, 185, 129, 0.08)',
                      border: '1px solid rgba(16, 185, 129, 0.25)',
                      borderRadius: '0.55rem',
                      padding: '0.4rem 0.65rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: '0.65rem'
                    }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Gift size={13} /> 3 Months Free Trial
                      </span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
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
                          : 'var(--bg-secondary)',
                        border: isSelected 
                          ? 'none' 
                          : '1px solid var(--border-subtle)',
                        color: isSelected ? '#ffffff' : 'var(--text-primary)',
                        padding: '0.52rem 0.85rem',
                        borderRadius: '0.55rem',
                        textDecoration: 'none',
                        fontWeight: 750,
                        fontSize: '0.78rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.45rem',
                        boxShadow: isSelected ? '0 2px 8px rgba(16, 185, 129, 0.35)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => {
                        if (!isSelected) {
                          e.currentTarget.style.background = '#10b981';
                          e.currentTarget.style.color = '#ffffff';
                          e.currentTarget.style.borderColor = '#10b981';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isSelected) {
                          e.currentTarget.style.background = 'var(--bg-secondary)';
                          e.currentTarget.style.color = 'var(--text-primary)';
                          e.currentTarget.style.borderColor = 'var(--border-subtle)';
                        }
                      }}
                    >
                      <MessageSquare size={14} />
                      <span>Claim Free Trial on WhatsApp</span>
                      <ArrowRight size={13} />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sales Team & Solution Consultant Contact Card */}
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '0.85rem',
            padding: '1rem 1.35rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
              <div style={{
                width: '46px',
                height: '46px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.05rem',
                flexShrink: 0,
                boxShadow: '0 4px 12px rgba(59, 130, 246, 0.35)'
              }}>
                BS
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {SALES_CONTACT.name}
                  </span>
                  <span style={{
                    fontSize: '0.68rem',
                    background: 'rgba(59, 130, 246, 0.12)',
                    color: '#3b82f6',
                    border: '1px solid rgba(59, 130, 246, 0.3)',
                    padding: '0.12rem 0.48rem',
                    borderRadius: '9999px',
                    fontWeight: 700
                  }}>
                    {SALES_CONTACT.role}
                  </span>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                  Need custom reports, multi-LAN terminal setup, or Sathi government bridge? We provide direct remote support.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              {SALES_CONTACT.phone && (
                <a
                  href={`tel:${SALES_CONTACT.phone}`}
                  style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    padding: '0.52rem 0.95rem',
                    borderRadius: '0.6rem',
                    textDecoration: 'none',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-strong)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-subtle)';
                  }}
                >
                  <Phone size={15} style={{ color: '#3b82f6' }} />
                  <span>Call {SALES_CONTACT.displayPhone}</span>
                </a>
              )}

              {/* Direct WhatsApp Chat Button */}
              <a
                href={getWhatsAppLink()}
                target="_blank"
                rel="noreferrer"
                style={{
                  background: '#25D366',
                  border: 'none',
                  color: '#ffffff',
                  padding: '0.52rem 1rem',
                  borderRadius: '0.6rem',
                  textDecoration: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 2px 10px rgba(37, 211, 102, 0.3)',
                  transition: 'all 0.15s ease'
                }}
              >
                <MessageSquare size={15} />
                <span>WhatsApp{SALES_CONTACT.phone ? ` (${SALES_CONTACT.phone})` : ''}</span>
              </a>
            </div>
          </div>
        </div>

        {/* System Modal Footer */}
        <div style={{ 
          padding: '1rem 1.75rem', 
          background: 'var(--bg-elevated)', 
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          <button 
            type="button" 
            onClick={onClose}
            style={{ 
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '0.55rem',
              color: 'var(--text-secondary)',
              fontSize: '0.82rem',
              fontWeight: 650,
              padding: '0.52rem 1.15rem',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--text-primary)';
              e.currentTarget.style.borderColor = 'var(--border-strong)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--text-secondary)';
              e.currentTarget.style.borderColor = 'var(--border-subtle)';
            }}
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
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.52rem 1.15rem',
              borderRadius: '0.55rem',
              transition: 'all 0.15s ease'
            }}
            title="Log out and return to software sign in screen"
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)';
            }}
          >
            <LogOut size={15} />
            <span>Exit Demo Mode (Return to Login)</span>
          </button>
        </div>
      </div>
    </div>
  );
}

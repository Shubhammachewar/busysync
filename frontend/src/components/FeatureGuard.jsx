import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Sparkles, KeyRound, ArrowLeft, CheckCircle2, ShieldAlert, PhoneCall, ExternalLink } from 'lucide-react';
import { useLicense } from '../contexts/LicenseContext';
import { queryClient } from '../queryClient';
import { toast } from 'react-hot-toast';

// Descriptive catalog metadata for friendly locked screen presentations
const FEATURE_CATALOG = {
  ai_cfo: {
    name: 'AI CFO & Predictive Analytics',
    category: 'Finance Intelligence',
    tier: 'Growth / Enterprise',
    desc: 'Autonomous financial health grading, AI cash flow forecasting, overdue anomaly alerts, and margin intelligence engine.'
  },
  whatsapp_crm: {
    name: 'WhatsApp Gateway & Invoice Broadcast',
    category: 'Communication',
    tier: 'Standard / Growth / Enterprise',
    desc: 'Direct WhatsApp integration for one-click bill PDF sharing, automated invoice delivery, and customer communications.'
  },
  whatsapp_manager: {
    name: 'WhatsApp Manager & Contact Studio',
    category: 'Communication',
    tier: 'Growth / Enterprise',
    desc: 'Full-featured 2-way conversation console, templated campaign broadcaster, and live message dispatch management.'
  },
  whatsapp_automation: {
    name: '2-Way Interactive WhatsApp Bot',
    category: 'Communication',
    tier: 'Enterprise Suite',
    desc: 'Zero-human-effort 24/7 automated bot that responds to customer queries, sends live statements, and delivers account balances.'
  },
  smart_reminders: {
    name: 'Automated Payment Chaser & Schedules',
    category: 'Communication',
    tier: 'Growth / Enterprise',
    desc: 'Automated multi-stage WhatsApp payment reminders with integrated dynamic UPI payment links and aging schedules.'
  },
  credit_breach: {
    name: 'Credit Limit & Risk Alert Engine',
    category: 'Risk Management',
    tier: 'Growth / Enterprise',
    desc: 'Instant broadcast alerts when a customer exceeds their sanctioned credit limit, preventing bad debts before dispatch.'
  },
  daily_closing: {
    name: 'Daily Closing Ledger Digest',
    category: 'Communication',
    tier: 'Growth / Enterprise',
    desc: 'Automated 9:00 PM evening WhatsApp digest sent to the business owner summarizing daily cash, sales, and receivables.'
  },
  adsense_sponsor: {
    name: 'AdSense & Local Sponsor Banner Ads',
    category: 'Monetization',
    tier: 'Enterprise Suite',
    desc: 'Monetize digital bills and PDF passbooks with dynamic local sponsor banners and agriculture manufacturer ads.'
  },
  outstanding_analytics: {
    name: 'Outstanding Aging & Debt Collector',
    category: 'Finance Intelligence',
    tier: 'Standard / Growth / Enterprise',
    desc: '30/60/90+ day debtor aging breakdown, overdue interest calculators, and prioritized recovery sequences.'
  },
  day_book: {
    name: 'Live Cash & Bank Day Book Register',
    category: 'Cash Flow',
    tier: 'Starter / Standard / Enterprise',
    desc: 'Real-time cash-in-hand register, bank deposit log, and cashier register reconciliation.'
  },
  financial_statements: {
    name: 'P&L, Balance Sheet & Cash Flow Audit',
    category: 'Finance & Audit',
    tier: 'CA Auditor / Enterprise',
    desc: 'Real-time Profit & Loss statement, Balance Sheet, and comprehensive Cash Flow audit generated straight from Busy ERP data.'
  },
  discount_planner: {
    name: 'Dynamic Discount & Scheme Planner',
    category: 'Finance & Sales',
    tier: 'Growth / Enterprise',
    desc: 'Volume discount slabs, seasonal promotional scheme builders, and margin-protected settlement optimization.'
  },
  payment_analytics: {
    name: 'Payment Analytics & Digital Inflows',
    category: 'Finance',
    tier: 'Standard / Enterprise',
    desc: 'UPI settlement tracking, digital payments velocity, and cashier counter reconciliations.'
  },
  brand_analytics: {
    name: 'Manufacturer Sales & Commission Split',
    category: 'Sales Analytics',
    tier: 'Growth / Agri-Pro / Enterprise',
    desc: 'Company/brand volume split, manufacturer margin commission breakdowns, and product group analytics.'
  },
  report_builder: {
    name: 'Custom Report Builder & SQL Exporter',
    category: 'Analytics & Tools',
    tier: 'Enterprise Suite',
    desc: 'Drag-and-drop custom agricultural report builder with multi-format Excel & SQL data exporters.'
  },
  customer_passbook: {
    name: 'Customer Digital Passbook & Ledger PDF',
    category: 'CRM & Loyalty',
    tier: 'Growth / Agri-Pro / Enterprise',
    desc: 'Online farmer/customer statement portal, 3-month downloadable PDF ledger passbooks, and live UPI QR payment links.'
  },
  loyalty: {
    name: 'Customer Loyalty & Cashback Rewards',
    category: 'CRM & Retention',
    tier: 'Growth / Enterprise',
    desc: 'Reward points program, cashback milestones, and automated farmer loyalty redemption tiers.'
  },
  party_analytics: {
    name: '360° Party Intelligence & Credit Rating',
    category: 'CRM Intelligence',
    tier: 'Standard / Growth / Enterprise',
    desc: 'Customer credit score badges (AAA to High Risk), buying velocity, and 360-degree risk profiling.'
  },
  customer_retention: {
    name: 'Customer Retention & Churn AI',
    category: 'AI CRM',
    tier: 'Growth / Enterprise',
    desc: 'Dormancy tracking, lost customer alerts, and automated re-engagement workflows powered by buying frequency patterns.'
  },
  occasions_feedback: {
    name: 'Birthdays, Anniversaries & Google Reviews',
    category: 'CRM & Marketing',
    tier: 'Growth / Enterprise',
    desc: 'Automated festival broadcasts, birthday wishes, and 5-star Google review collection sequences.'
  },
  contact_manager: {
    name: 'Contact Directory & Phone Book Importer',
    category: 'Contact Studio',
    tier: 'Standard / Growth / Enterprise',
    desc: 'Farmer contact directory, bulk group tagging, and direct Google & Excel contact list synchronization.'
  },
  stock_aging: {
    name: 'Stock Aging & Expiry Manager',
    category: 'Inventory',
    tier: 'Starter / Standard / Enterprise',
    desc: 'FIFO batch tracking, dead stock identification, and shelf-life clearance alerts.'
  },
  stock_velocity: {
    name: 'Stock Movement & Reorder Velocity',
    category: 'Inventory',
    tier: 'Standard / Enterprise',
    desc: 'Fast vs slow-moving stock classification, min/max safety levels, and automated purchase recommendations.'
  },
  expiry_manager: {
    name: 'Batch Expiry & Shelf-Life Tracker',
    category: 'Agri-Inventory',
    tier: 'Agri-Pro / Enterprise',
    desc: 'Pesticide & fertilizer batch expiry tracking with dynamic early-clearance discount triggers.'
  },
  crop_scheduler: {
    name: 'Crop Advisory & Agricultural Scheduler',
    category: 'Agronomy',
    tier: 'Agri-Pro / Enterprise',
    desc: 'Crop spraying calendars, seasonal pest advisories, and agronomist dispatch alerts.'
  },
  supplier_portal: {
    name: 'Supplier Portal & Bill Tracking',
    category: 'Supply Chain',
    tier: 'Enterprise Suite',
    desc: 'Supplier self-service login, inward delivery tracking, and supplier ledger reconciliation.'
  },
  gst_reports: {
    name: 'GST & Statutory Agriculture Reports',
    category: 'Compliance',
    tier: 'CA Auditor / Agri-Pro / Enterprise',
    desc: 'GSTR-1 & 3B audit reconciliations, state pesticide registers, and fertilizer license compliance dumps.'
  },
  sathi_integration: {
    name: 'Sathi & External ERP Bridge',
    category: 'Government Compliance',
    tier: 'Agri-Dealer Pro / Enterprise',
    desc: 'Government Sathi seed & fertilizer portal integration and automated compliance filing bridges.'
  },
  multi_user_lan: {
    name: 'Multi-User LAN & Mobile Access',
    category: 'Infrastructure',
    tier: 'Multi-Branch / Enterprise',
    desc: 'Concurrent multi-counter billing and smartphone Wi-Fi POS terminals across your local shop network.'
  },
  auto_backup: {
    name: 'Disaster Recovery & Automated Backup',
    category: 'Security',
    tier: 'Standard / Enterprise',
    desc: 'Automated nightly database snapshots, multi-drive redundancy, and secure cloud sync.'
  }
};

/**
 * FeatureGuard Component
 * Wraps protected pages to block unlicensed access via direct URL typing.
 * Renders an upgrade showcase screen with instant in-place key activation.
 */
export default function FeatureGuard({ featureId, children }) {
  const { isFeatureDisabled, activateKey, hwid, license } = useLicense();
  const navigate = useNavigate();

  const [inputKey, setInputKey] = useState('');
  const [isActivating, setIsActivating] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);

  // If this feature is not disabled, let the child component render seamlessly
  if (!isFeatureDisabled(featureId)) {
    return children;
  }

  const meta = FEATURE_CATALOG[featureId] || {
    name: featureId.replace(/_/g, ' ').toUpperCase(),
    category: 'Premium Module',
    tier: 'Enterprise / Add-on',
    desc: 'This premium module is not included in your active BusySync license tier.'
  };

  const handleQuickActivate = async (e) => {
    e.preventDefault();
    if (!inputKey.trim()) {
      toast.error('Please enter a valid license key.');
      return;
    }

    try {
      setIsActivating(true);
      const res = await activateKey(inputKey.trim());
      if (res && res.success) {
        toast.success(`🎉 Module unlocked successfully!`);
        queryClient.invalidateQueries();
      } else {
        toast.error(res?.message || 'Activation failed. Please check the license key.');
      }
    } catch (err) {
      toast.error(err.message || 'Error activating license key.');
    } finally {
      setIsActivating(false);
    }
  };

  return (
    <div style={{
      minHeight: '80vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '2rem 1rem'
    }}>
      <div style={{
        maxWidth: '620px',
        width: '100%',
        background: 'linear-gradient(145deg, rgba(30, 41, 59, 0.7) 0%, rgba(15, 23, 42, 0.85) 100%)',
        backdropFilter: 'blur(16px)',
        border: '1px solid rgba(245, 158, 11, 0.35)',
        borderRadius: '1.25rem',
        padding: '2.25rem',
        boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5), 0 0 30px rgba(245, 158, 11, 0.1)',
        textAlign: 'center',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Glow Accent Circle */}
        <div style={{
          position: 'absolute',
          top: '-40px',
          left: '50%',
          transform: 'translateX(-50%)',
          width: '180px',
          height: '180px',
          background: 'radial-gradient(circle, rgba(245, 158, 11, 0.25) 0%, transparent 70%)',
          pointerEvents: 'none'
        }} />

        {/* Lock Icon */}
        <div style={{
          width: '64px',
          height: '64px',
          borderRadius: '1rem',
          background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(217, 119, 6, 0.1) 100%)',
          border: '1px solid rgba(245, 158, 11, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 1.25rem auto',
          boxShadow: '0 8px 24px rgba(245, 158, 11, 0.25)'
        }}>
          <Lock size={30} color="#f59e0b" />
        </div>

        {/* Category & Tier Pill */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.75rem' }}>
          <span style={{
            fontSize: '0.74rem',
            fontWeight: 800,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            padding: '0.2rem 0.65rem',
            borderRadius: '999px',
            background: 'rgba(245, 158, 11, 0.15)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            color: '#fbbf24'
          }}>
            🔒 Module Locked
          </span>
          <span style={{
            fontSize: '0.74rem',
            fontWeight: 700,
            padding: '0.2rem 0.65rem',
            borderRadius: '999px',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid var(--glass-border)',
            color: 'var(--text-secondary)'
          }}>
            {meta.category}
          </span>
        </div>

        {/* Module Title */}
        <h2 style={{
          fontSize: '1.45rem',
          fontWeight: 800,
          color: 'var(--text-primary)',
          margin: '0 0 0.5rem 0',
          letterSpacing: '-0.02em'
        }}>
          {meta.name}
        </h2>

        {/* Description */}
        <p style={{
          fontSize: '0.88rem',
          lineHeight: '1.5',
          color: 'var(--text-secondary)',
          margin: '0 auto 1.5rem auto',
          maxWidth: '480px'
        }}>
          {meta.desc}
        </p>

        {/* Available in Tier Box */}
        <div style={{
          background: 'rgba(0, 0, 0, 0.25)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.75rem',
          padding: '0.85rem 1.15rem',
          marginBottom: '1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.5rem',
          textAlign: 'left'
        }}>
          <div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>
              Recommended Edition
            </div>
            <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Sparkles size={14} color="#38bdf8" /> {meta.tier}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700 }}>
              Machine Hardware Code
            </div>
            <div style={{ fontSize: '0.78rem', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
              {hwid || license?.hwid || 'HOST-LOCKED'}
            </div>
          </div>
        </div>

        {/* Quick In-Place License Unlock Form */}
        {showKeyInput ? (
          <form onSubmit={handleQuickActivate} style={{ marginBottom: '1.25rem' }}>
            <div style={{
              display: 'flex',
              gap: '0.5rem',
              background: 'rgba(0, 0, 0, 0.4)',
              border: '1px solid rgba(59, 130, 246, 0.5)',
              borderRadius: '0.65rem',
              padding: '0.35rem',
              boxShadow: '0 4px 15px rgba(59, 130, 246, 0.15)'
            }}>
              <input
                type="text"
                placeholder="Paste upgraded license key (BS-LIC-ED-...)"
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: '#fff',
                  fontFamily: 'monospace',
                  fontSize: '0.82rem',
                  padding: '0.5rem 0.75rem'
                }}
              />
              <button
                type="submit"
                disabled={isActivating}
                style={{
                  background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                  border: 'none',
                  color: '#fff',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  padding: '0.5rem 1rem',
                  borderRadius: '0.45rem',
                  cursor: isActivating ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                {isActivating ? 'Activating…' : 'Unlock Now'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowKeyInput(false)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-tertiary)',
                fontSize: '0.74rem',
                marginTop: '0.5rem',
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
          </form>
        ) : null}

        {/* Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {!showKeyInput && (
            <button
              type="button"
              onClick={() => setShowKeyInput(true)}
              style={{
                background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                border: 'none',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.84rem',
                padding: '0.65rem 1.25rem',
                borderRadius: '0.65rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                boxShadow: '0 4px 15px rgba(245, 158, 11, 0.3)'
              }}
            >
              <KeyRound size={16} /> Enter Upgrade Key
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const text = `Hello BusySync Team, I would like to unlock the "${meta.name}" module for my BusySync installation (Hardware ID: ${hwid || license?.hwid || ''}). Please share upgrade options.`;
              window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
            }}
            style={{
              background: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              color: '#10b981',
              fontWeight: 700,
              fontSize: '0.84rem',
              padding: '0.65rem 1.25rem',
              borderRadius: '0.65rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem'
            }}
          >
            <PhoneCall size={15} /> Contact Partner
          </button>

          <button
            type="button"
            onClick={() => navigate('/')}
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              color: 'var(--text-secondary)',
              fontWeight: 600,
              fontSize: '0.84rem',
              padding: '0.65rem 1.15rem',
              borderRadius: '0.65rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <ArrowLeft size={15} /> Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}

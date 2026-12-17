import React, { useState } from 'react';
import { Calculator, X, TrendingUp, Clock, ShieldCheck, Zap, ArrowRight, IndianRupee } from 'lucide-react';
import { getSupportWhatsAppUrl } from '../../config/appDefaults';

const DemoRoiCalculatorModal = ({ isOpen, onClose }) => {
  const [billsPerMonth, setBillsPerMonth] = useState(650);
  const [avgOutstanding, setAvgOutstanding] = useState(2500000); // 25 Lakhs
  const [paymentCycleDays, setPaymentCycleDays] = useState(45);

  if (!isOpen) return null;

  // Calculators
  const staffHoursSaved = Math.round(billsPerMonth * 0.08); // ~50 hours
  const daysShortened = Math.round(paymentCycleDays * 0.35); // ~15 days faster
  const cashflowAccelerated = Math.round(avgOutstanding * 0.24); // ~₹6 Lakhs
  const paperPrintingSaved = Math.round(billsPerMonth * 4.2); // ~₹2,700/mo

  const waText = `Hi, I ran the ROI calculator for my business (${billsPerMonth} bills/mo, ₹${(avgOutstanding / 100000).toFixed(1)}L outstanding). I want to claim the Free Trial for BusySync.`;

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
            <div className="ent-demo-modal-icon-box" style={{ background: 'rgba(16, 185, 129, 0.15)', borderColor: 'rgba(16, 185, 129, 0.35)', color: '#10b981' }}>
              <Calculator size={22} />
            </div>
            <div className="ent-demo-modal-titles">
              <div className="ent-demo-badge-row">
                <span className="ent-demo-header-badge" style={{ color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.35)', background: 'rgba(16, 185, 129, 0.1)' }}>
                  <span className="ent-pulse-dot" /> ENTERPRISE ROI ENGINE
                </span>
              </div>
              <h3 className="ent-demo-modal-title">Business Savings &amp; ROI Calculator</h3>
              <p className="ent-demo-modal-subtitle">
                Estimate how much staff time and outstanding cash BusySync recovers
              </p>
            </div>
          </div>
          <button type="button" className="ent-demo-close-btn" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="ent-demo-modal-body">
          {/* Sliders Input Section */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Slider 1: Monthly Bills */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Average Tax Invoices / Month
                </label>
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {billsPerMonth.toLocaleString('en-IN')} bills
                </span>
              </div>
              <input
                type="range"
                min="50"
                max="3000"
                step="25"
                value={billsPerMonth}
                onChange={e => setBillsPerMonth(Number(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
              />
            </div>

            {/* Slider 2: Outstanding Balance */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Average Market Outstanding (Debtors)
                </label>
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: '#10b981' }}>
                  ₹{(avgOutstanding / 100000).toFixed(1)} Lakhs
                </span>
              </div>
              <input
                type="range"
                min="200000"
                max="20000000"
                step="100000"
                value={avgOutstanding}
                onChange={e => setAvgOutstanding(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#10b981', cursor: 'pointer' }}
              />
            </div>

            {/* Slider 3: Payment Cycle Days */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Average Credit Term / Payment Cycle
                </label>
                <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {paymentCycleDays} Days
                </span>
              </div>
              <input
                type="range"
                min="15"
                max="90"
                step="5"
                value={paymentCycleDays}
                onChange={e => setPaymentCycleDays(Number(e.target.value))}
                style={{ width: '100%', accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
              />
            </div>
          </div>

          {/* Results Impact Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '0.65rem',
            marginTop: '0.35rem'
          }}>
            <div style={{
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(16, 185, 129, 0.05) 100%)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: '12px',
              padding: '0.85rem 1rem'
            }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Cash Flow Accelerated
              </span>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#10b981', marginTop: '0.15rem' }}>
                ₹{cashflowAccelerated.toLocaleString('en-IN')}
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                Recovered {daysShortened} days faster via automated WhatsApp reminders
              </span>
            </div>

            <div style={{
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.12) 0%, rgba(59, 130, 246, 0.05) 100%)',
              border: '1px solid rgba(59, 130, 246, 0.35)',
              borderRadius: '12px',
              padding: '0.85rem 1rem'
            }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Staff Calling Hours Saved
              </span>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#3b82f6', marginTop: '0.15rem' }}>
                {staffHoursSaved} hrs / mo
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                ~₹{paperPrintingSaved.toLocaleString('en-IN')}/mo in paper, postage &amp; billing calls
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="ent-demo-modal-footer">
          <button type="button" className="ent-demo-cancel-btn" onClick={onClose}>
            Close
          </button>

          <a
            href={getSupportWhatsAppUrl(waText)}
            target="_blank"
            rel="noreferrer"
            className="ent-demo-submit-btn"
            style={{ textDecoration: 'none' }}
          >
            <Zap size={16} />
            <span>Claim BusySync License Now</span>
            <ArrowRight size={16} />
          </a>
        </div>
      </div>
    </div>
  );
};

export default DemoRoiCalculatorModal;


/* eslint-disable react/prop-types */
import React, { useState, useEffect, useMemo } from 'react';
import {
  X, Banknote, CreditCard, ArrowLeftRight, CheckCircle2, AlertTriangle,
  Printer, Send, RefreshCw, Calculator, Calendar, User, FileText, ChevronDown
} from 'lucide-react';
import toast from 'react-hot-toast';
import { usePrivacy } from '../contexts/PrivacyContext';

const DENOMINATIONS = [500, 200, 100, 50, 20, 10];

export default function CashierRegisterModal({ isOpen, onClose, selectedCompany }) {
  const { hideSaleNumbers, hideAllNumbers } = usePrivacy();
  const isHidden = hideSaleNumbers || hideAllNumbers;
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [date, setDate] = useState(todayStr);
  const [openingCash, setOpeningCash] = useState(() => {
    return Number(localStorage.getItem('busysync_last_closing_cash') || 0);
  });
  const [cashierName, setCashierName] = useState(() => {
    return localStorage.getItem('busysync_last_cashier_name') || 'Cashier';
  });
  const [notes, setNotes] = useState('');
  
  // Denominations breakdown
  const [counts, setCounts] = useState({
    500: '', 200: '', 100: '', 50: '', 20: '', 10: '', coins: ''
  });

  const [loading, setLoading] = useState(false);
  const [dayData, setDayData] = useState(null);
  const [showDenomTable, setShowDenomTable] = useState(false);

  // Fetch Day Book numbers for the selected date
  const fetchDayData = async (targetDate) => {
    setLoading(true);
    try {
      const host = window.location.hostname;
      const res = await fetch(`http://${host}:3001/api/dashboards/day-book?date=${targetDate}`);
      if (res.ok) {
        const json = await res.json();
        setDayData(json);
      } else {
        toast.error('Failed to load day register transactions');
      }
    } catch (err) {
      toast.error(`Register error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchDayData(date);
    }
  }, [isOpen, date]);

  // Compute breakdown from Day Book vouchers
  const stats = useMemo(() => {
    const rows = dayData?.rows || [];
    let grossSales = 0;
    let salesCount = 0;
    let cashInflow = 0;
    let digitalInflow = 0;
    let creditSales = 0;
    let cashOutflow = 0;

    rows.forEach(r => {
      const amt = Number(r.amount) || 0;
      const party = (r.party || '').toUpperCase();
      const nar = (r.narration || '').toUpperCase();
      const isCash = party.includes('CASH') || nar.includes('CASH') || r.accountCode === '1';
      const isBank = party.includes('BANK') || party.includes('UPI') || party.includes('ONLINE') || r.instType === 'UPI';

      if (r.type === 'SALES') {
        grossSales += amt;
        salesCount++;
        if (isCash) {
          cashInflow += amt;
        } else if (isBank) {
          digitalInflow += amt;
        } else {
          creditSales += amt;
        }
      } else if (r.type === 'RECEIPT') {
        if (isCash) cashInflow += amt;
        else digitalInflow += amt;
      } else if (r.type === 'PAYMENT' || r.type === 'SALES_RETURN') {
        if (isCash) cashOutflow += amt;
      }
    });

    const expectedCashInDrawer = openingCash + cashInflow - cashOutflow;

    return {
      totalVouchers: rows.length,
      salesCount,
      grossSales,
      cashInflow,
      digitalInflow,
      creditSales,
      cashOutflow,
      expectedCashInDrawer
    };
  }, [dayData, openingCash]);

  // Compute total counted physical cash from denomination table
  const countedFromDenom = DENOMINATIONS.reduce((sum, d) => {
    return sum + (Number(counts[d]) || 0) * d;
  }, 0) + (Number(counts.coins) || 0);

  const actualPhysicalCash = countedFromDenom;
  const variance = actualPhysicalCash - stats.expectedCashInDrawer;

  const handleDenomChange = (val, d) => {
    setCounts(prev => ({ ...prev, [d]: val }));
  };

  // WhatsApp Closing Share
  const handleShareWhatsApp = () => {
    const companyName = selectedCompany?.name || 'Shubham Krushi Kendra';
    const varianceStr = variance === 0 
      ? '₹0 (EXACT MATCH ✅)' 
      : variance > 0 
        ? `+₹${variance.toLocaleString('en-IN')} (SURPLUS 🟢)` 
        : `-₹${Math.abs(variance).toLocaleString('en-IN')} (SHORTAGE 🔴)`;

    const text = `*📊 DAY-END CASHIER CLOSING REGISTER*
*Shop:* ${companyName}
*Date:* ${date}
----------------------------------------
*Total Vouchers:* ${stats.totalVouchers} (${stats.salesCount} Sales)
*Gross Turnover:* Rs. ${stats.grossSales.toLocaleString('en-IN')}

*💰 Cash Register Breakdown:*
• Opening Cash: Rs. ${openingCash.toLocaleString('en-IN')}
• Cash Collected: Rs. ${stats.cashInflow.toLocaleString('en-IN')}
• Cash Paid Out: Rs. ${stats.cashOutflow.toLocaleString('en-IN')}
----------------------------------------
*Expected Drawer Cash:* Rs. ${stats.expectedCashInDrawer.toLocaleString('en-IN')}
*Actual Physical Cash:* Rs. ${actualPhysicalCash.toLocaleString('en-IN')}
*Closing Variance:* ${varianceStr}

*💳 Digital & Credit Breakdown:*
• UPI / Bank Collections: Rs. ${stats.digitalInflow.toLocaleString('en-IN')}
• Credit (Udhaar) Sales: Rs. ${stats.creditSales.toLocaleString('en-IN')}

${notes ? `*Notes:* ${notes}\n` : ''}*Cashier:* ${cashierName}
_Generated via BusySync ERP Suite_`;

    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  // Print 80mm Thermal Cashier Summary Slip
  const handlePrintSlip = () => {
    window.print();
  };

  // Save Shift Record
  const handleSaveShift = () => {
    localStorage.setItem('busysync_last_closing_cash', String(actualPhysicalCash));
    localStorage.setItem('busysync_last_cashier_name', cashierName);
    toast.success('Shift closed successfully! Opening balance saved for next shift.');
    onClose();
  };

  if (!isOpen) return null;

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
        className="cashier-register-card"
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-strong)',
          borderRadius: '1.25rem',
          width: '100%',
          maxWidth: '580px',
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
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 0 10px rgba(16, 185, 129, 0.4)'
            }}>
              <Banknote size={19} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                Daily Counter Register &amp; Closing
                <span style={{
                  fontSize: '0.65rem',
                  padding: '0.1rem 0.45rem',
                  borderRadius: '999px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  border: '1px solid rgba(16, 185, 129, 0.3)'
                }}>
                  CASHIER
                </span>
              </h3>
              <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                Reconcile physical cash drawer with Busy ERP sales &amp; UPI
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
        <div style={{ padding: '1.25rem 1.5rem', maxHeight: '74vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Controls Bar: Date & Opening Cash */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1.2fr 1fr 1fr',
            gap: '0.65rem',
            padding: '0.75rem',
            borderRadius: '0.75rem',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)'
          }}>
            <div>
              <label style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>
                Register Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.35rem 0.5rem',
                  borderRadius: '0.45rem',
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  outline: 'none'
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>
                Opening Cash (₹)
              </label>
              <input
                type="number"
                value={openingCash}
                onChange={(e) => setOpeningCash(Number(e.target.value) || 0)}
                placeholder="0"
                style={{
                  width: '100%',
                  padding: '0.35rem 0.5rem',
                  borderRadius: '0.45rem',
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  outline: 'none',
                  fontWeight: 600
                }}
              />
            </div>

            <div>
              <label style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>
                Cashier Name
              </label>
              <input
                type="text"
                value={cashierName}
                onChange={(e) => setCashierName(e.target.value)}
                placeholder="Cashier"
                style={{
                  width: '100%',
                  padding: '0.35rem 0.5rem',
                  borderRadius: '0.45rem',
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  outline: 'none'
                }}
              />
            </div>
          </div>

          {/* Quick Metrics Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.65rem' }}>
            <div style={{
              padding: '0.65rem 0.75rem',
              borderRadius: '0.65rem',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)'
            }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Gross Sales</span>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#10b981', marginTop: '0.15rem' }}>
                ₹{isHidden ? '••••••' : stats.grossSales.toLocaleString('en-IN')}
              </div>
              <span style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)' }}>{stats.salesCount} Invoices</span>
            </div>

            <div style={{
              padding: '0.65rem 0.75rem',
              borderRadius: '0.65rem',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)'
            }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>UPI / Digital</span>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#3b82f6', marginTop: '0.15rem' }}>
                ₹{isHidden ? '••••••' : stats.digitalInflow.toLocaleString('en-IN')}
              </div>
              <span style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)' }}>Bank / QR Received</span>
            </div>

            <div style={{
              padding: '0.65rem 0.75rem',
              borderRadius: '0.65rem',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)'
            }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase' }}>Credit (Udhaar)</span>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#f59e0b', marginTop: '0.15rem' }}>
                ₹{isHidden ? '••••••' : stats.creditSales.toLocaleString('en-IN')}
              </div>
              <span style={{ fontSize: '0.66rem', color: 'var(--text-tertiary)' }}>Ledger Accounts</span>
            </div>
          </div>

          {/* Cash Reconciler Banner */}
          <div style={{
            padding: '1rem',
            borderRadius: '0.85rem',
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(59, 130, 246, 0.08) 100%)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.65rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>
                  Expected Cash In Drawer
                </div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  ₹{stats.expectedCashInDrawer.toLocaleString('en-IN')}
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>
                  Counted Physical Cash
                </div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#10b981' }}>
                  ₹{actualPhysicalCash.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {/* Variance indicator */}
            <div style={{
              padding: '0.45rem 0.75rem',
              borderRadius: '0.45rem',
              background: variance === 0 ? 'rgba(16, 185, 129, 0.15)' : variance > 0 ? 'rgba(59, 130, 246, 0.15)' : 'rgba(239, 68, 68, 0.15)',
              border: `1px solid ${variance === 0 ? 'rgba(16, 185, 129, 0.35)' : variance > 0 ? 'rgba(59, 130, 246, 0.35)' : 'rgba(239, 68, 68, 0.35)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.78rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                {variance === 0 ? <CheckCircle2 size={15} color="#10b981" /> : variance > 0 ? <CheckCircle2 size={15} color="#3b82f6" /> : <AlertTriangle size={15} color="#ef4444" />}
                <strong style={{ color: variance === 0 ? '#10b981' : variance > 0 ? '#3b82f6' : '#ef4444' }}>
                  {variance === 0 ? 'Exact Match (₹0)' : variance > 0 ? `Surplus: +₹${variance.toLocaleString('en-IN')}` : `Shortage: -₹${Math.abs(variance).toLocaleString('en-IN')}`}
                </strong>
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                {variance === 0 ? 'Drawer perfectly balanced' : 'Review missing entries'}
              </span>
            </div>
          </div>

          {/* Cash Denominations Accordion */}
          <div style={{
            border: '1px solid var(--border-subtle)',
            borderRadius: '0.75rem',
            overflow: 'hidden',
            background: 'var(--bg-primary)'
          }}>
            <button
              onClick={() => setShowDenomTable(prev => !prev)}
              style={{
                width: '100%',
                padding: '0.65rem 0.85rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-elevated)',
                border: 'none',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Calculator size={14} color="#3b82f6" />
                <span>Cash Denominations Note Counter</span>
                <span style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 600 }}>
                  (Total: ₹{countedFromDenom.toLocaleString('en-IN')})
                </span>
              </div>
              <ChevronDown size={14} style={{ transform: showDenomTable ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />
            </button>

            {showDenomTable && (
              <div style={{ padding: '0.75rem 0.85rem', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.65rem' }}>
                {DENOMINATIONS.map(d => (
                  <div key={d} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, width: '42px', color: 'var(--text-secondary)' }}>
                      ₹{d} ×
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={counts[d]}
                      onChange={(e) => handleDenomChange(e.target.value, d)}
                      placeholder="0"
                      style={{
                        flex: 1,
                        padding: '0.25rem 0.45rem',
                        borderRadius: '0.35rem',
                        border: '1px solid var(--border-strong)',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        outline: 'none'
                      }}
                    />
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, width: '42px', color: 'var(--text-secondary)' }}>
                    Coins
                  </span>
                  <input
                    type="number"
                    min="0"
                    value={counts.coins}
                    onChange={(e) => handleDenomChange(e.target.value, 'coins')}
                    placeholder="₹0"
                    style={{
                      flex: 1,
                      padding: '0.25rem 0.45rem',
                      borderRadius: '0.35rem',
                      border: '1px solid var(--border-strong)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Notes field */}
          <div>
            <label style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', display: 'block', marginBottom: '0.25rem' }}>
              Shift Handover Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. ₹5,000 kept in drawer for morning shift, rest banked"
              style={{
                width: '100%',
                padding: '0.45rem 0.65rem',
                borderRadius: '0.5rem',
                border: '1px solid var(--border-strong)',
                background: 'var(--bg-primary)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                outline: 'none'
              }}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div style={{
          padding: '0.9rem 1.5rem',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)',
          gap: '0.65rem'
        }}>
          {/* Thermal Print Slip */}
          <button
            onClick={handlePrintSlip}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.75rem',
              borderRadius: '0.5rem',
              border: '1px solid var(--border-subtle)',
              background: 'var(--glass-bg-subtle)',
              color: 'var(--text-primary)',
              fontSize: '0.76rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Printer size={13} />
            <span>Print Slip (80mm)</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {/* Share WhatsApp Report to Owner */}
            <button
              onClick={handleShareWhatsApp}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.4rem 0.85rem',
                borderRadius: '0.5rem',
                border: 'none',
                background: '#22c55e',
                color: '#ffffff',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(34, 197, 94, 0.3)'
              }}
            >
              <Send size={13} />
              <span>WhatsApp to Owner</span>
            </button>

            {/* Lock / Close Shift Button */}
            <button
              onClick={handleSaveShift}
              style={{
                padding: '0.4rem 1.15rem',
                borderRadius: '0.5rem',
                border: 'none',
                background: 'var(--accent-primary)',
                color: '#ffffff',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)'
              }}
            >
              Close Shift &amp; Save
            </button>
          </div>
        </div>
      </div>

      {/* Print Stylesheet for 80mm POS Thermal Slip */}
      <style dangerouslySetInnerHTML={{__html: `
        @media print {
          body * { visibility: hidden !important; }
          .cashier-register-card, .cashier-register-card * {
            visibility: visible !important;
          }
          .cashier-register-card {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 80mm !important;
            max-width: 80mm !important;
            border: none !important;
            box-shadow: none !important;
            background: #ffffff !important;
            color: #000000 !important;
            padding: 2mm !important;
          }
        }
      `}} />
    </div>
  );
}

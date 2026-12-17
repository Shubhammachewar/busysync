/* eslint-disable react/prop-types */
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X, Banknote, CreditCard, ArrowLeftRight, CheckCircle2, AlertTriangle,
  Printer, Send, RefreshCw, Calculator, Calendar, User, FileText, ChevronDown,
  RotateCcw, Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';
import { usePrivacy } from '../contexts/PrivacyContext';

const DENOMINATIONS = [500, 200, 100, 50, 20, 10];

export default function CashierRegisterModal({ isOpen, onClose, selectedCompany }) {
  const { hideSaleNumbers, hideAllNumbers } = usePrivacy();
  const isHidden = hideSaleNumbers || hideAllNumbers;
  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);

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
  const [savingShift, setSavingShift] = useState(false);
  const [dayData, setDayData] = useState(null);
  const [showDenomTable, setShowDenomTable] = useState(false);

  // Keyboard Escape listener to dismiss modal cleanly
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  // Lock body scroll while modal is active
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Auth token & company scoping helpers
  const getAuthToken = useCallback(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
  }, []);

  const activeCompanyId = selectedCompany?.id || (typeof window !== 'undefined' ? (sessionStorage.getItem('selectedCompanyId') || localStorage.getItem('selectedCompanyId')) : null);
  const activeCompanyCode = selectedCompany?.companyCode || (typeof window !== 'undefined' ? (sessionStorage.getItem('selectedCompanyCode') || localStorage.getItem('selectedCompanyCode') || '') : '');
  const activeFyId = typeof window !== 'undefined' ? (sessionStorage.getItem('selectedFyId') || localStorage.getItem('selectedFyId')) : null;

  // Fetch Day Book numbers for the selected date with authoritative company & FY scoping
  const fetchDayData = useCallback(async (targetDate) => {
    setLoading(true);
    try {
      const token = getAuthToken();
      const params = new URLSearchParams();
      params.set('date', targetDate);
      if (activeCompanyId) params.set('companyId', activeCompanyId);
      if (activeCompanyCode) params.set('companyCode', activeCompanyCode);
      if (activeFyId && activeFyId !== 'all' && activeFyId !== 'ALL') params.set('financialYearId', activeFyId);

      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(activeCompanyId ? { 'X-Company-Id': activeCompanyId } : {}),
        ...(activeCompanyCode ? { 'X-Company-Code': activeCompanyCode } : {})
      };

      const res = await fetch(`/api/dashboards/day-book?${params.toString()}`, { headers });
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
  }, [activeCompanyId, activeCompanyCode, activeFyId, getAuthToken]);

  useEffect(() => {
    if (isOpen) {
      fetchDayData(date);
    }
  }, [isOpen, date, fetchDayData]);

  // Compute breakdown from Day Book vouchers with double-entry accounting accuracy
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

      // Reliable detection of cash vs digital across single & double entry vouchers
      const isCash = r.accountCode === '1' || r.accountCode2 === '1' || party.includes('CASH') || nar.includes('CASH');
      const isBank = r.instType === 'UPI' || r.instType === 'NEFT' || r.instType === 'RTGS' || r.instType === 'CHEQUE' ||
        party.includes('BANK') || party.includes('UPI') || party.includes('ONLINE') ||
        nar.includes('UPI') || nar.includes('BANK') || nar.includes('ONLINE');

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
      } else if (r.type === 'PAYMENT' || r.type === 'SALES_RETURN' || r.type === 'PURCHASE') {
        // Cash outflow from cash drawer (expense, supplier cash payout, cash refund, or retail purchase)
        if (isCash) cashOutflow += amt;
      } else if (r.type === 'CONTRA') {
        // Contra: Cash banked (Cr cash -> accountCode2 === 1) or Cash withdrawn (Dr cash -> accountCode === 1)
        if (r.accountCode2 === '1' && r.accountCode !== '1') {
          cashOutflow += amt; // Deposited to bank from register
        } else if (r.accountCode === '1' && r.accountCode2 !== '1') {
          cashInflow += amt; // Cash drawn from bank into register
        }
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

  const totalNotesCount = DENOMINATIONS.reduce((sum, d) => sum + (Number(counts[d]) || 0), 0);
  const actualPhysicalCash = countedFromDenom;
  const variance = actualPhysicalCash - stats.expectedCashInDrawer;

  const handleDenomChange = (val, d) => {
    if (val === '') {
      setCounts(prev => ({ ...prev, [d]: '' }));
      return;
    }
    const cleanNum = Math.max(0, parseInt(val.toString().replace(/\D/g, ''), 10));
    setCounts(prev => ({ ...prev, [d]: isNaN(cleanNum) ? '' : cleanNum }));
  };

  const handleClearDenoms = () => {
    setCounts({ 500: '', 200: '', 100: '', 50: '', 20: '', 10: '', coins: '' });
  };

  const fmtCurrency = (val) => {
    if (isHidden) return '••••••';
    return (Number(val) || 0).toLocaleString('en-IN');
  };

  // WhatsApp Closing Share
  const handleShareWhatsApp = () => {
    const companyName = selectedCompany?.name || 'Store';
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
  const handleSaveShift = async () => {
    setSavingShift(true);
    localStorage.setItem('busysync_last_closing_cash', String(actualPhysicalCash));
    localStorage.setItem('busysync_last_cashier_name', cashierName);

    try {
      const token = getAuthToken();
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      };

      const openRes = await fetch('/api/pos/cashier-shift/open', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          cashierName,
          counterNo: 'Counter 1',
          openingCash: Number(openingCash) || 0,
          companyCode: activeCompanyCode
        })
      }).catch(() => null);

      const openData = openRes ? await openRes.json() : null;
      const sessId = openData?.session?.id || `SHIFT_${Date.now()}`;

      const closeRes = await fetch(`/api/pos/cashier-shift/close/${sessId}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          actualCashInDrawer: actualPhysicalCash,
          companyCode: activeCompanyCode,
          counterNo: 'Counter 1',
          notes: notes || 'Day-end drawer closing'
        })
      });

      if (closeRes.ok) {
        toast.success('Shift closed and Day-End Z-Report archived in SQLite!');
      } else {
        toast.success('Shift closed locally! Opening balance saved for next shift.');
      }
    } catch (_) {
      toast.success('Shift closed locally! Opening balance saved for next shift.');
    } finally {
      setSavingShift(false);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* ─── Screen Modal Overlay ─── */}
      <div
        className="cashier-register-screen-overlay"
        style={{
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
        }}
        onClick={onClose}
      >
        <div
          className="cashier-register-card"
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-strong)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '600px',
            maxHeight: '92vh',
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
            background: 'var(--bg-elevated)',
            flexShrink: 0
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

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <button
                onClick={() => fetchDayData(date)}
                disabled={loading}
                title="Refresh Register Data"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-tertiary)',
                  cursor: 'pointer',
                  padding: '0.35rem',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <RefreshCw size={15} style={{ animation: loading ? 'spin 0.75s linear infinite' : 'none' }} />
              </button>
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
          </div>

          {/* Modal Body */}
          <div style={{ padding: '1.25rem 1.5rem', flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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
                  value={openingCash === '' ? '' : openingCash}
                  onChange={(e) => setOpeningCash(e.target.value === '' ? '' : (parseFloat(e.target.value) || 0))}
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
                  ₹{fmtCurrency(stats.grossSales)}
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
                  ₹{fmtCurrency(stats.digitalInflow)}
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
                  ₹{fmtCurrency(stats.creditSales)}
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
                    ₹{fmtCurrency(stats.expectedCashInDrawer)}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.1rem' }}>
                    Op: ₹{fmtCurrency(openingCash)} + In: ₹{fmtCurrency(stats.cashInflow)} - Out: ₹{fmtCurrency(stats.cashOutflow)}
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 700, textTransform: 'uppercase' }}>
                    Counted Physical Cash
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#10b981' }}>
                    ₹{fmtCurrency(actualPhysicalCash)}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.1rem' }}>
                    {totalNotesCount} notes recorded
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
                    {variance === 0 ? 'Exact Match (₹0)' : variance > 0 ? `Surplus: +₹${fmtCurrency(variance)}` : `Shortage: -₹${fmtCurrency(Math.abs(variance))}`}
                  </strong>
                </div>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                  {variance === 0 ? 'Drawer perfectly balanced' : 'Review missing entries or physical tally'}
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
              <div
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'var(--bg-elevated)',
                  borderBottom: showDenomTable ? '1px solid var(--border-subtle)' : 'none'
                }}
              >
                <button
                  type="button"
                  onClick={() => setShowDenomTable(prev => !prev)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: 'var(--text-primary)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem'
                  }}
                >
                  <Calculator size={14} color="#3b82f6" />
                  <span>Physical Cash Denominations Note Counter</span>
                  <span style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 600 }}>
                    (₹{fmtCurrency(countedFromDenom)})
                  </span>
                  <ChevronDown size={14} style={{ transform: showDenomTable ? 'rotate(180deg)' : 'none', transition: '0.2s', marginLeft: '4px' }} />
                </button>

                {showDenomTable && (
                  <button
                    type="button"
                    onClick={handleClearDenoms}
                    title="Clear All Denomination Counts"
                    style={{
                      background: 'transparent',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.35rem',
                      color: 'var(--text-tertiary)',
                      fontSize: '0.68rem',
                      padding: '0.2rem 0.45rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      cursor: 'pointer'
                    }}
                  >
                    <RotateCcw size={11} />
                    <span>Reset</span>
                  </button>
                )}
              </div>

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
            gap: '0.65rem',
            flexShrink: 0
          }}>
            {/* Thermal Print Slip */}
            <button
              onClick={handlePrintSlip}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.85rem',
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
                  padding: '0.45rem 0.95rem',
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
                disabled={savingShift}
                style={{
                  padding: '0.45rem 1.25rem',
                  borderRadius: '0.5rem',
                  border: 'none',
                  background: 'var(--accent-primary)',
                  color: '#ffffff',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  cursor: savingShift ? 'wait' : 'pointer',
                  opacity: savingShift ? 0.7 : 1,
                  boxShadow: '0 2px 8px rgba(59, 130, 246, 0.3)'
                }}
              >
                {savingShift ? 'Closing Shift...' : 'Close Shift & Save'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Dedicated 80mm POS Thermal Slip (Rendered only on @media print) ─── */}
      <div className="cashier-thermal-slip-print">
        <div style={{ textAlign: 'center', borderBottom: '1px dashed #000', paddingBottom: '6px', marginBottom: '8px' }}>
          <div style={{ fontSize: '15px', fontWeight: 'bold' }}>{selectedCompany?.name || 'BusySync ERP'}</div>
          {selectedCompany?.gstin && <div style={{ fontSize: '11px' }}>GSTIN: {selectedCompany.gstin}</div>}
          {selectedCompany?.phone && <div style={{ fontSize: '11px' }}>Ph: {selectedCompany.phone}</div>}
          <div style={{ fontSize: '13px', fontWeight: 'bold', marginTop: '4px' }}>DAY-END CASHIER CLOSING REGISTER</div>
          <div style={{ fontSize: '11px' }}>Date: {date} | Cashier: {cashierName}</div>
        </div>

        <div style={{ borderBottom: '1px dashed #000', paddingBottom: '6px', marginBottom: '8px', fontSize: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Gross Turnover:</span>
            <strong>Rs. {stats.grossSales.toLocaleString('en-IN')}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#333' }}>
            <span>Total Vouchers:</span>
            <span>{stats.totalVouchers} ({stats.salesCount} Sales)</span>
          </div>
        </div>

        <div style={{ borderBottom: '1px dashed #000', paddingBottom: '6px', marginBottom: '8px', fontSize: '12px' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '3px' }}>CASH RECONCILIATION</div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>(+) Opening Cash:</span>
            <span>Rs. {openingCash.toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>(+) Cash Collections:</span>
            <span>Rs. {stats.cashInflow.toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>(-) Cash Payouts:</span>
            <span>Rs. {stats.cashOutflow.toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginTop: '4px', borderTop: '1px solid #000', paddingTop: '3px' }}>
            <span>Expected Drawer Cash:</span>
            <span>Rs. {stats.expectedCashInDrawer.toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
            <span>Actual Counted Cash:</span>
            <span>Rs. {actualPhysicalCash.toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginTop: '3px', fontSize: '13px' }}>
            <span>Closing Variance:</span>
            <span>
              {variance === 0
                ? 'Rs. 0 (MATCH)'
                : variance > 0
                  ? `+Rs. ${variance.toLocaleString('en-IN')} (SURPLUS)`
                  : `-Rs. ${Math.abs(variance).toLocaleString('en-IN')} (SHORTAGE)`}
            </span>
          </div>
        </div>

        <div style={{ borderBottom: '1px dashed #000', paddingBottom: '6px', marginBottom: '8px', fontSize: '12px' }}>
          <div style={{ fontWeight: 'bold', marginBottom: '3px' }}>DIGITAL &amp; CREDIT TURNOVER</div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>UPI / Bank QR:</span>
            <span>Rs. {stats.digitalInflow.toLocaleString('en-IN')}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Credit (Udhaar) Sales:</span>
            <span>Rs. {stats.creditSales.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {totalNotesCount > 0 && (
          <div style={{ borderBottom: '1px dashed #000', paddingBottom: '6px', marginBottom: '8px', fontSize: '11px' }}>
            <div style={{ fontWeight: 'bold', marginBottom: '2px' }}>PHYSICAL DENOMINATIONS:</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
              {DENOMINATIONS.map(d => counts[d] ? (
                <span key={d}>₹{d}×{counts[d]}</span>
              ) : null)}
              {counts.coins ? <span>Coins: ₹{counts.coins}</span> : null}
            </div>
          </div>
        )}

        {notes && (
          <div style={{ borderBottom: '1px dashed #000', paddingBottom: '6px', marginBottom: '8px', fontSize: '11px' }}>
            <strong>Notes:</strong> {notes}
          </div>
        )}

        <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', fontSize: '11px', paddingTop: '10px' }}>
          <div>___________________<br />Cashier Signature</div>
          <div style={{ textAlign: 'right' }}>___________________<br />Manager Signature</div>
        </div>

        <div style={{ textAlign: 'center', fontSize: '10px', marginTop: '10px', color: '#444' }}>
          *** BusySync ERP • Point-of-Sale Register ***
        </div>
      </div>

      {/* ─── Robust Print Stylesheet ─── */}
      <style dangerouslySetInnerHTML={{
        __html: `
        .cashier-thermal-slip-print {
          display: none !important;
        }

        @media print {
          @page {
            size: 80mm auto;
            margin: 0;
          }
          body {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          body * {
            visibility: hidden !important;
          }
          .cashier-thermal-slip-print, .cashier-thermal-slip-print * {
            visibility: visible !important;
          }
          .cashier-thermal-slip-print {
            display: block !important;
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 76mm !important;
            max-width: 76mm !important;
            margin: 2mm !important;
            padding: 3mm !important;
            background: #ffffff !important;
            color: #000000 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
            line-height: 1.4 !important;
            box-sizing: border-box !important;
          }
          .cashier-register-screen-overlay {
            display: none !important;
          }
        }
      `}} />
    </>
  );
}

import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  Building2, Wallet, ArrowDownRight, ArrowUpRight, ArrowLeftRight, 
  RefreshCw, CheckCircle2, ShieldCheck, Calendar, DollarSign, 
  Printer, Check, TrendingUp, Clock, AlertCircle
} from 'lucide-react';

export default function ContraCashFlowEntry({
  selectedCompany,
  onContraRecorded
}) {
  const [activeSubTab, setActiveSubTab] = useState('CONTRA_ENTRY'); // 'CONTRA_ENTRY' | 'CASH_REGISTER'

  // Accounts state
  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);

  // Contra Form State
  const [contraType, setContraType] = useState('CASH_TO_BANK'); // 'CASH_TO_BANK' | 'BANK_TO_CASH' | 'BANK_TO_BANK'
  const [fromAccount, setFromAccount] = useState('');
  const [toAccount, setToAccount] = useState('');
  const [amount, setAmount] = useState('');
  const [contraDate, setContraDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [refNo, setRefNo] = useState('');
  const [narration, setNarration] = useState('');
  const [saving, setSaving] = useState(false);
  const [lastRecorded, setLastRecorded] = useState(null);

  // Cash Register State
  const [registerDateRange, setRegisterDateRange] = useState('TODAY'); // 'TODAY' | 'YESTERDAY' | 'WEEK'
  const [cashFlowData, setCashFlowData] = useState(null);
  const [loadingCashFlow, setLoadingCashFlow] = useState(false);

  // Fetch Bank and Cash accounts from BDS
  const fetchAccounts = async () => {
    setLoadingAccounts(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const res = await fetch(`/api/busy-web/bank-cash-accounts?companyCode=${compCode}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-company-code': compCode
        }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.accounts)) {
        setAccounts(data.accounts);
        // Pre-select defaults based on contraType
        applyContraTypePreset('CASH_TO_BANK', data.accounts);
      }
    } catch (err) {
      console.warn('Failed to load bank/cash accounts:', err);
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, [selectedCompany]);

  const applyContraTypePreset = (type, accList = accounts) => {
    setContraType(type);
    const cashAcc = accList.find(a => a.type === 'CASH') || accList.find(a => a.name.toLowerCase().includes('cash'));
    const bankAcc = accList.find(a => a.type === 'BANK') || accList.find(a => a.name.toLowerCase().includes('bank'));

    if (type === 'CASH_TO_BANK') {
      if (cashAcc) setFromAccount(String(cashAcc.code));
      if (bankAcc) setToAccount(String(bankAcc.code));
    } else if (type === 'BANK_TO_CASH') {
      if (bankAcc) setFromAccount(String(bankAcc.code));
      if (cashAcc) setToAccount(String(cashAcc.code));
    } else {
      // Bank to Bank
      const banks = accList.filter(a => a.type === 'BANK');
      if (banks.length > 0) setFromAccount(String(banks[0].code));
      if (banks.length > 1) setToAccount(String(banks[1].code));
    }
  };

  // Fetch Cash Flow Register data
  const fetchCashFlowRegister = async () => {
    setLoadingCashFlow(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      
      let from = new Date().toISOString().slice(0, 10);
      let to = from;
      if (registerDateRange === 'YESTERDAY') {
        const y = new Date();
        y.setDate(y.getDate() - 1);
        from = y.toISOString().slice(0, 10);
        to = from;
      } else if (registerDateRange === 'WEEK') {
        const w = new Date();
        w.setDate(w.getDate() - 7);
        from = w.toISOString().slice(0, 10);
      }

      const res = await fetch(`/api/busy-web/cash-flow/summary?fromDate=${from}&toDate=${to}&companyCode=${compCode}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-company-code': compCode
        }
      });
      const data = await res.json();
      if (data.success) {
        setCashFlowData(data);
      }
    } catch (err) {
      console.warn('Failed to load cash flow register:', err);
    } finally {
      setLoadingCashFlow(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === 'CASH_REGISTER') {
      fetchCashFlowRegister();
    }
  }, [activeSubTab, registerDateRange, selectedCompany]);

  const handleSubmitContra = async (e) => {
    if (e) e.preventDefault();
    const numAmt = parseFloat(amount);
    if (!numAmt || numAmt <= 0) {
      toast.error('Please enter a valid transfer amount');
      return;
    }
    if (!fromAccount || !toAccount) {
      toast.error('Please select both From and To accounts');
      return;
    }
    if (fromAccount === toAccount) {
      toast.error('From and To accounts cannot be identical');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Recording Contra Voucher in BUSY BDS...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const fromObj = accounts.find(a => String(a.code) === String(fromAccount));
      const toObj = accounts.find(a => String(a.code) === String(toAccount));

      const payload = {
        fromAccountCode: fromAccount,
        toAccountCode: toAccount,
        fromAccountName: fromObj?.name || 'Cash',
        toAccountName: toObj?.name || 'Bank',
        amount: numAmt,
        date: contraDate,
        contraType,
        refNo: refNo.trim(),
        narration: narration.trim()
      };

      const res = await fetch('/api/busy-web/voucher/contra', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-company-code': compCode
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record Contra voucher');
      }

      toast.success(data.message || 'Contra Voucher recorded in BUSY successfully!', { id: toastId });
      setLastRecorded(data);
      setAmount('');
      setRefNo('');
      setNarration('');

      if (typeof onContraRecorded === 'function') {
        onContraRecorded(data);
      }
    } catch (err) {
      toast.error(err.message || 'Error recording Contra voucher', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const handlePrintDrawerSlip = () => {
    window.print();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── 1. MODULE HERO BANNER (BUSYSYNC SYSTEM UI) ── */}
      <div className="content-card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        padding: '1.25rem 1.5rem',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-lg)',
              background: 'var(--badge-purple-bg)',
              color: 'var(--badge-purple-text)',
              border: '1px solid var(--glass-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <ArrowLeftRight size={22} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                  Contra &amp; Live Cash Register
                </h2>
                <span className="badge badge-purple" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                  BDS VchType 6
                </span>
                <span className="badge badge-green" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                  Direct BDS Engine
                </span>
              </div>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                Bank-to-Cash withdrawals, Cash-to-Bank deposits &amp; daily counter drawer balancing
              </p>
            </div>
          </div>

          {/* Sub-Tab Navigation Pill Switcher */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            background: 'var(--bg-primary)',
            padding: '0.25rem',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-subtle)'
          }}>
            <button
              type="button"
              onClick={() => setActiveSubTab('CONTRA_ENTRY')}
              className={`duration-pill-btn ${activeSubTab === 'CONTRA_ENTRY' ? 'active' : ''}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.8rem',
                padding: '0.45rem 0.95rem'
              }}
            >
              <ArrowLeftRight size={13} />
              Record Contra Entry
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('CASH_REGISTER')}
              className={`duration-pill-btn ${activeSubTab === 'CASH_REGISTER' ? 'active' : ''}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                fontSize: '0.8rem',
                padding: '0.45rem 0.95rem'
              }}
            >
              <Wallet size={13} />
              Live Cash Register (Handover)
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. SUB-TAB 1: RECORD CONTRA ENTRY ── */}
      {activeSubTab === 'CONTRA_ENTRY' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* Quick-Select Mode Cards (3 Columns) */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1rem'
          }}>
            {/* Cash to Bank */}
            <div
              onClick={() => applyContraTypePreset('CASH_TO_BANK')}
              className="stat-card"
              style={{
                cursor: 'pointer',
                borderLeft: '4px solid var(--accent-success)',
                border: contraType === 'CASH_TO_BANK' ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                background: contraType === 'CASH_TO_BANK' ? 'var(--glass-bg-active)' : 'var(--bg-secondary)',
                boxShadow: contraType === 'CASH_TO_BANK' ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                transition: 'all var(--transition-fast)'
              }}
            >
              <div className="stat-icon green">
                <ArrowUpRight size={22} />
              </div>
              <div className="stat-body">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="stat-label" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                    Cash ➔ Bank Deposit
                  </span>
                  {contraType === 'CASH_TO_BANK' && (
                    <span className="badge badge-green" style={{ fontSize: '0.65rem' }}>SELECTED</span>
                  )}
                </div>
                <span className="stat-value" style={{ fontSize: '1rem', color: 'var(--accent-success)' }}>
                  Deposit to Bank
                </span>
                <span className="stat-meta">
                  Transfer counter cash into bank account
                </span>
              </div>
            </div>

            {/* Bank to Cash */}
            <div
              onClick={() => applyContraTypePreset('BANK_TO_CASH')}
              className="stat-card"
              style={{
                cursor: 'pointer',
                borderLeft: '4px solid var(--accent-warning)',
                border: contraType === 'BANK_TO_CASH' ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                background: contraType === 'BANK_TO_CASH' ? 'var(--glass-bg-active)' : 'var(--bg-secondary)',
                boxShadow: contraType === 'BANK_TO_CASH' ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                transition: 'all var(--transition-fast)'
              }}
            >
              <div className="stat-icon amber">
                <ArrowDownRight size={22} />
              </div>
              <div className="stat-body">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="stat-label" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                    Bank ➔ Cash Float
                  </span>
                  {contraType === 'BANK_TO_CASH' && (
                    <span className="badge badge-amber" style={{ fontSize: '0.65rem' }}>SELECTED</span>
                  )}
                </div>
                <span className="stat-value" style={{ fontSize: '1rem', color: 'var(--accent-warning)' }}>
                  ATM / Bank Withdrawal
                </span>
                <span className="stat-meta">
                  Replenish counter cash drawer
                </span>
              </div>
            </div>

            {/* Bank to Bank */}
            <div
              onClick={() => applyContraTypePreset('BANK_TO_BANK')}
              className="stat-card"
              style={{
                cursor: 'pointer',
                borderLeft: '4px solid #3b82f6',
                border: contraType === 'BANK_TO_BANK' ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                background: contraType === 'BANK_TO_BANK' ? 'var(--glass-bg-active)' : 'var(--bg-secondary)',
                boxShadow: contraType === 'BANK_TO_BANK' ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                transition: 'all var(--transition-fast)'
              }}
            >
              <div className="stat-icon blue">
                <Building2 size={22} />
              </div>
              <div className="stat-body">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="stat-label" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                    Inter-Bank Transfer
                  </span>
                  {contraType === 'BANK_TO_BANK' && (
                    <span className="badge badge-blue" style={{ fontSize: '0.65rem' }}>SELECTED</span>
                  )}
                </div>
                <span className="stat-value" style={{ fontSize: '1rem', color: '#3b82f6' }}>
                  Bank ➔ Bank
                </span>
                <span className="stat-meta">
                  Transfer between company accounts
                </span>
              </div>
            </div>
          </div>

          {/* Last Recorded Notification Banner */}
          {lastRecorded && (
            <div className="content-card" style={{
              background: 'var(--badge-green-bg)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: 'var(--radius-lg)',
              padding: '0.85rem 1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem'
            }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.84rem', color: 'var(--badge-green-text)', fontWeight: 600 }}>
                <CheckCircle2 size={16} color="var(--accent-success)" />
                Contra Voucher <strong style={{ fontFamily: 'monospace' }}>#{lastRecorded.vchNo}</strong> for ₹{lastRecorded.amount.toLocaleString('en-IN')} has been posted directly into BUSY BDS!
              </span>
              <button
                type="button"
                onClick={() => setLastRecorded(null)}
                className="btn btn-ghost btn-sm"
                style={{ fontSize: '0.75rem', padding: '0.25rem 0.55rem' }}
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Form Card */}
          <div className="content-card" style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-xl)',
            overflow: 'hidden'
          }}>
            <div className="content-card-header">
              <span className="content-card-title">
                <ArrowLeftRight size={16} color="var(--accent-primary)" />
                Contra Voucher Entry Details
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                Direct BDS Transaction &bull; Tran1 + Tran2 Double-Entry Balanced
              </span>
            </div>

            <div className="content-card-body">
              <form onSubmit={handleSubmitContra} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                {/* Sending & Receiving Accounts Row */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: '1.25rem'
                }}>
                  {/* From Account */}
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                      <Wallet size={13} color="var(--accent-danger)" />
                      From Account (Sending / Credit) *
                    </label>
                    <select
                      value={fromAccount}
                      onChange={(e) => setFromAccount(e.target.value)}
                      required
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.85rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.875rem'
                      }}
                    >
                      <option value="">Select Sending Account...</option>
                      {accounts.map(a => (
                        <option key={a.code} value={a.code}>
                          {a.name} ({a.type})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* To Account */}
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                      <Building2 size={13} color="var(--accent-success)" />
                      To Account (Receiving / Debit) *
                    </label>
                    <select
                      value={toAccount}
                      onChange={(e) => setToAccount(e.target.value)}
                      required
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.85rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.875rem'
                      }}
                    >
                      <option value="">Select Receiving Account...</option>
                      {accounts.map(a => (
                        <option key={a.code} value={a.code}>
                          {a.name} ({a.type})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Amount, Date, Reference */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '1.25rem'
                }}>
                  {/* Amount */}
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                      <DollarSign size={13} color="var(--accent-success)" />
                      Transfer Amount (₹) *
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder="0.00"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.85rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--accent-success)',
                        fontSize: '1.05rem',
                        fontWeight: 800,
                        fontFamily: 'monospace'
                      }}
                    />
                  </div>

                  {/* Date */}
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                      <Calendar size={13} color="var(--accent-primary)" />
                      Voucher Date *
                    </label>
                    <input
                      type="date"
                      value={contraDate}
                      onChange={(e) => setContraDate(e.target.value)}
                      required
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.85rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.875rem'
                      }}
                    >
                    </input>
                  </div>

                  {/* Reference */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                      Cheque No / UTR / Slip Ref
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. UTR-982144 or Slip #402"
                      value={refNo}
                      onChange={(e) => setRefNo(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.6rem 0.85rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.875rem',
                        fontFamily: 'monospace'
                      }}
                    />
                  </div>
                </div>

                {/* Narration */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                    Narration / Transfer Remarks
                  </label>
                  <input
                    type="text"
                    placeholder="Optional transfer remarks for accounts book..."
                    value={narration}
                    onChange={(e) => setNarration(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.85rem',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.875rem'
                    }}
                  />
                </div>

                {/* Action Footer */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: '1.25rem',
                  marginTop: '0.5rem',
                  flexWrap: 'wrap',
                  gap: '1rem'
                }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <ShieldCheck size={14} color="var(--accent-primary)" />
                    Atomic double-entry write directly to Busy BDS Access Database
                  </span>

                  <button
                    type="submit"
                    disabled={saving}
                    className="btn btn-primary"
                    style={{
                      padding: '0.65rem 1.6rem',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      boxShadow: '0 4px 14px rgba(37, 99, 235, 0.3)'
                    }}
                  >
                    {saving ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                    {saving ? 'Posting to BDS...' : 'Record Contra Voucher'}
                  </button>
                </div>

              </form>
            </div>
          </div>

        </div>
      )}

      {/* ── 3. SUB-TAB 2: LIVE CASH FLOW REGISTER (DRAWER HANDOVER) ── */}
      {activeSubTab === 'CASH_REGISTER' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* Controls Bar */}
          <div className="content-card" style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-xl)',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>
                Period:
              </span>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => setRegisterDateRange('TODAY')}
                  className={`duration-pill-btn ${registerDateRange === 'TODAY' ? 'active' : ''}`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterDateRange('YESTERDAY')}
                  className={`duration-pill-btn ${registerDateRange === 'YESTERDAY' ? 'active' : ''}`}
                >
                  Yesterday
                </button>
                <button
                  type="button"
                  onClick={() => setRegisterDateRange('WEEK')}
                  className={`duration-pill-btn ${registerDateRange === 'WEEK' ? 'active' : ''}`}
                >
                  Past 7 Days
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <button
                type="button"
                onClick={fetchCashFlowRegister}
                disabled={loadingCashFlow}
                className="btn btn-secondary btn-sm"
              >
                <RefreshCw size={13} className={loadingCashFlow ? 'animate-spin' : ''} />
                Refresh
              </button>
              <button
                type="button"
                onClick={handlePrintDrawerSlip}
                className="btn btn-success btn-sm"
              >
                <Printer size={13} />
                Print Cashier Handover
              </button>
            </div>
          </div>

          {/* KPI Stat Cards (4 Cards Grid) */}
          {cashFlowData?.summary && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '1rem'
            }}>
              {/* Cash Counter Sales */}
              <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-success)' }}>
                <div className="stat-icon green">
                  <TrendingUp size={22} />
                </div>
                <div className="stat-body">
                  <span className="stat-label">Counter Cash Sales</span>
                  <span className="stat-value" style={{ color: 'var(--accent-success)' }}>
                    ₹{(cashFlowData.summary.cashSales || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="stat-meta positive">
                    Direct POS Cash Invoices
                  </span>
                </div>
              </div>

              {/* Cash Receipts */}
              <div className="stat-card" style={{ borderLeft: '4px solid #0284c7' }}>
                <div className="stat-icon sky">
                  <Wallet size={22} />
                </div>
                <div className="stat-body">
                  <span className="stat-label">Customer Receipts</span>
                  <span className="stat-value" style={{ color: '#0284c7' }}>
                    ₹{(cashFlowData.summary.cashReceipts || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="stat-meta">
                    Party debt collections at counter
                  </span>
                </div>
              </div>

              {/* Contra Deposits Out */}
              <div className="stat-card" style={{ borderLeft: '4px solid var(--accent-danger)' }}>
                <div className="stat-icon red">
                  <Building2 size={22} />
                </div>
                <div className="stat-body">
                  <span className="stat-label">Deposited to Bank</span>
                  <span className="stat-value" style={{ color: 'var(--accent-danger)' }}>
                    -₹{(cashFlowData.summary.contraDeposits || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="stat-meta negative">
                    Contra bank deposit slips
                  </span>
                </div>
              </div>

              {/* Net Expected Drawer Cash */}
              <div className="stat-card" style={{
                borderLeft: '4px solid var(--accent-primary)',
                background: 'var(--glass-bg-subtle)',
                boxShadow: 'var(--shadow-md)'
              }}>
                <div className="stat-icon blue">
                  <ShieldCheck size={22} />
                </div>
                <div className="stat-body">
                  <span className="stat-label" style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
                    Expected Drawer Cash
                  </span>
                  <span className="stat-value" style={{ color: 'var(--text-primary)' }}>
                    ₹{(cashFlowData.summary.netCashPosition || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="stat-meta positive">
                    Physical count should match this
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Cash Drawer Transactions Table */}
          <div className="content-card">
            <div className="content-card-header">
              <span className="content-card-title">
                <Clock size={16} color="var(--accent-primary)" />
                Cash Drawer Movement Log ({cashFlowData?.timeline?.length || 0} Transactions)
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                Real-Time Busy BDS Cash Ledger Records
              </span>
            </div>

            <div className="content-card-body no-pad" style={{ overflowX: 'auto' }}>
              {!cashFlowData?.timeline || cashFlowData.timeline.length === 0 ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
                  No cash transactions recorded for this period.
                </div>
              ) : (
                <table className="page-table">
                  <thead>
                    <tr>
                      <th style={{ width: 140 }}>Date / Voucher</th>
                      <th>Transaction Type</th>
                      <th>Party / Account</th>
                      <th className="text-center" style={{ width: 120 }}>Flow</th>
                      <th className="text-right" style={{ width: 150 }}>Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cashFlowData.timeline.map((tx, idx) => (
                      <tr key={tx.id || idx}>
                        <td style={{ fontFamily: 'monospace' }}>
                          <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                            {new Date(tx.date).toLocaleDateString('en-IN')}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                            {tx.vchNo || '—'}
                          </div>
                        </td>

                        <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {tx.title}
                        </td>

                        <td className="muted">
                          {tx.party || 'Counter Cash'}
                        </td>

                        <td className="text-center">
                          <span className={`badge ${tx.flow === 'IN' ? 'badge-green' : 'badge-red'}`} style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                            {tx.flow === 'IN' ? 'INFLOW +' : 'OUTFLOW -'}
                          </span>
                        </td>

                        <td className="text-right" style={{
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          fontSize: '0.9rem',
                          color: tx.flow === 'IN' ? 'var(--accent-success)' : 'var(--accent-danger)'
                        }}>
                          {tx.flow === 'IN' ? '+' : '-'}₹{(tx.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

        </div>
      )}

    </div>
  );
}

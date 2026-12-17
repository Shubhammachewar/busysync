import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Receipt, User, Phone, Calendar, CreditCard, CheckCircle2, 
  Send, DollarSign, FileText, ChevronDown, Check, Building2,
  Lock, ShieldCheck
} from 'lucide-react';

export default function PaymentReceiptEntry({
  accounts = [],
  selectedCompany,
  onReceiptRecorded,
  onPreviewXml
}) {
  const [selectedParty, setSelectedParty] = useState(null);
  const [partySearch, setPartySearch] = useState('');
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);

  const [mobileNo, setMobileNo] = useState('');
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('CASH'); // CASH | UPI | CHEQUE | BANK
  const [refNo, setRefNo] = useState('');
  const [depositChannel, setDepositChannel] = useState('CASH_DRAWER');
  const [debitAccount, setDebitAccount] = useState('Cash');
  const [narration, setNarration] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(true);

  const [saving, setSaving] = useState(false);
  const [successReceipt, setSuccessReceipt] = useState(null);

  // Bill-by-Bill Reference Adjustment State
  const [pendingBills, setPendingBills] = useState([]);
  const [loadingPendingBills, setLoadingPendingBills] = useState(false);
  const [showBillAdjustment, setShowBillAdjustment] = useState(false);

  useEffect(() => {
    if (selectedParty?.masterCode) {
      const fetchPendingBills = async () => {
        setLoadingPendingBills(true);
        try {
          const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
          const compCode = selectedCompany?.companyCode || selectedCompany?.code || '';
          const res = await fetch(`/api/busy-web/account/${selectedParty.masterCode}/pending-bills?companyCode=${compCode}`, {
            headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': compCode }
          });
          const data = await res.json();
          if (data.success && Array.isArray(data.bills)) {
            setPendingBills(data.bills);
            if (data.bills.length > 0) setShowBillAdjustment(true);
          }
        } catch (_) {} finally {
          setLoadingPendingBills(false);
        }
      };
      fetchPendingBills();
    } else {
      setPendingBills([]);
      setShowBillAdjustment(false);
    }
  }, [selectedParty, selectedCompany]);

  // F2 Save Keyboard Shortcut
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const handleFifoAutoAdjust = () => {
    if (!pendingBills.length) return;
    const totalPending = pendingBills.reduce((s, b) => s + b.pendingAmt, 0);
    setAmount(totalPending.toFixed(2));
    const refStr = pendingBills.slice(0, 3).map(b => `#${b.vchNo}`).join(', ');
    setRefNo(`Agst Ref: ${refStr}`);
    setNarration(`Settlement against pending bills ${refStr}`);
    toast.success(`Auto-adjusted ₹${totalPending.toFixed(2)} against ${pendingBills.length} pending bills!`);
  };

  const handleSelectSpecificBill = (bill) => {
    setAmount(bill.pendingAmt.toFixed(2));
    setRefNo(`Agst Ref: #${bill.vchNo}`);
    setNarration(`Payment received against Bill #${bill.vchNo} dated ${bill.date?.slice(0, 10) || ''}`);
    toast.success(`Selected Bill #${bill.vchNo} (₹${bill.pendingAmt.toFixed(2)})`);
  };

  const filteredParties = useMemo(() => {
    if (!partySearch.trim()) return accounts.slice(0, 20);
    const q = partySearch.toLowerCase();
    return accounts.filter(a => 
      (a.name || '').toLowerCase().includes(q) ||
      (a.mobileNo || '').includes(q) ||
      (a.masterCode || '').toLowerCase().includes(q)
    ).slice(0, 30);
  }, [accounts, partySearch]);

  const handleSelectParty = (party) => {
    setSelectedParty(party);
    setPartySearch(party.name);
    setMobileNo(party.mobileNo || '');
    setShowPartyDropdown(false);
  };

  const handlePaymentModeSelect = (mode) => {
    setPaymentMode(mode);
    if (mode === 'CASH') {
      setDebitAccount('Cash');
      setDepositChannel('CASH_DRAWER');
    } else if (mode === 'UPI') {
      setDebitAccount('Bank');
      setDepositChannel('UPI_GATEWAY');
    } else if (mode === 'CHEQUE') {
      setDebitAccount('Bank');
      setDepositChannel('CHEQUE_CLEARING');
    } else {
      setDebitAccount('Bank');
      setDepositChannel('COMPANY_DIRECT');
    }
  };

  const handleDepositChannelChange = (val) => {
    setDepositChannel(val);
    if (val === 'CASH_DRAWER' || val === 'PETTY_CASH') {
      setDebitAccount('Cash');
    } else {
      setDebitAccount('Bank');
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    if (!selectedParty && !partySearch.trim()) {
      toast.error('Please select or enter a Customer / Party Name');
      return;
    }

    const numAmt = parseFloat(amount);
    if (!numAmt || numAmt <= 0) {
      toast.error('Please enter a valid receipt amount');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Recording Payment Receipt and syncing to BUSY ERP...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;

      const payload = {
        partyCode: selectedParty?.masterCode || '',
        partyName: selectedParty?.name || partySearch.trim(),
        mobileNo: mobileNo.trim(),
        date: receiptDate,
        amount: numAmt,
        paymentMode,
        refNo: refNo.trim(),
        debitAccount,
        narration: narration.trim(),
        sendWhatsApp,
        companyId: selectedCompany?.id,
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode || ''
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data && data.success) {
        toast.success(`Payment Receipt #${data.vchNo} recorded successfully!`, { id: toastId });
        setSuccessReceipt({
          vchNo: data.vchNo,
          amount: data.amount,
          partyName: payload.partyName,
          paymentMode: payload.paymentMode,
          whatsAppSent: data.whatsAppSent
        });

        setSelectedParty(null);
        setPartySearch('');
        setMobileNo('');
        setAmount('');
        setRefNo('');
        setNarration('');
        if (onReceiptRecorded) onReceiptRecorded();
      } else {
        toast.error(data?.error || 'Failed to record receipt', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', maxWidth: 880, margin: '0 auto' }}>
      
      {/* ── SUCCESS BANNER IF JUST RECORDED ── */}
      {successReceipt && (
        <div className="content-card" style={{
          borderLeft: '4px solid var(--accent-info)',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="stat-icon sky">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Payment Receipt #{successReceipt.vchNo} Recorded in BUSY!
              </h4>
              <p className="page-subtitle" style={{ margin: '0.2rem 0 0' }}>
                Customer: <strong>{successReceipt.partyName}</strong> • Amount: <strong style={{ color: 'var(--accent-info)' }}>₹{successReceipt.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong> via {successReceipt.paymentMode}
                {successReceipt.whatsAppSent && ' • 📲 WhatsApp Acknowledgment Dispatched!'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSuccessReceipt(null)}
            className="btn btn-secondary btn-sm"
          >
            Record Another Receipt
          </button>
        </div>
      )}

      {/* ── MAIN RECEIPT CARD ── */}
      <div className="content-card">
        <div className="content-card-header">
          <div>
            <h3 className="content-card-title">
              <Receipt size={18} color="var(--accent-info)" /> Record Customer Payment Receipt
            </h3>
            <p className="page-subtitle" style={{ margin: '0.2rem 0 0' }}>
              Record customer cash, UPI, or cheque collection with instant BUSY sync &amp; WhatsApp receipt.
            </p>
          </div>
        </div>

        <div className="content-card-body">
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            
            {/* 1. Customer Selection */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '1rem' }}>
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Customer / Received From *
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    placeholder="Search customer name..."
                    value={partySearch}
                    onChange={e => {
                      setPartySearch(e.target.value);
                      setShowPartyDropdown(true);
                      if (selectedParty && e.target.value !== selectedParty.name) {
                        setSelectedParty(null);
                      }
                    }}
                    onFocus={() => setShowPartyDropdown(true)}
                    style={{
                      width: '100%',
                      fontWeight: selectedParty ? 600 : 400
                    }}
                    required
                  />
                  <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: 12, color: 'var(--text-tertiary)', pointerEvents: 'none' }} />
                </div>

                {showPartyDropdown && filteredParties.length > 0 && (
                  <div style={{
                    position: 'absolute',
                    top: '100%',
                    left: 0,
                    right: 0,
                    maxHeight: 240,
                    overflowY: 'auto',
                    background: 'var(--bg-elevated)',
                    border: 'var(--border-strong)',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: 'var(--shadow-lg)',
                    zIndex: 20,
                    marginTop: 4
                  }}>
                    {filteredParties.map(p => (
                      <div
                        key={p.masterCode || p.id}
                        onClick={() => handleSelectParty(p)}
                        style={{
                          padding: '0.6rem 0.85rem',
                          borderBottom: 'var(--border-subtle)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          fontSize: '0.82rem'
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = 'var(--glass-bg-hover)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <div>
                          <strong style={{ color: 'var(--text-primary)' }}>{p.name}</strong>
                          <div className="muted" style={{ fontSize: '0.72rem' }}>
                            {p.mobileNo ? `📞 ${p.mobileNo}` : ''} {p.address ? `• ${p.address.slice(0, 30)}` : ''}
                          </div>
                        </div>
                        {p.parentGrp && (
                          <span className="badge badge-neutral" style={{ padding: '0.1rem 0.4rem', fontSize: '0.68rem' }}>
                            {p.parentGrp}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Mobile No */}
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Customer Mobile (for WhatsApp)
                </label>
                <div style={{ position: 'relative' }}>
                  <Phone size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input
                    type="tel"
                    placeholder="10-digit mobile..."
                    value={mobileNo}
                    onChange={e => setMobileNo(e.target.value)}
                    style={{ width: '100%', paddingLeft: '2rem' }}
                  />
                </div>
              </div>
            </div>

            {/* 2. Amount & Receipt Date */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Amount Received (₹) *
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 12, top: 9, fontSize: '1.1rem', fontWeight: 700, color: 'var(--accent-success)' }}>₹</span>
                  <input
                    type="number"
                    step="any"
                    placeholder="0.00"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    style={{
                      width: '100%',
                      paddingLeft: '2.2rem',
                      fontSize: '1.15rem',
                      fontWeight: 700,
                      color: 'var(--accent-success)'
                    }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  <Calendar size={13} style={{ display: 'inline', marginRight: 4 }} /> Receipt Date
                </label>
                <input
                  type="date"
                  value={receiptDate}
                  onChange={e => setReceiptDate(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            {/* 2.5 Bill-by-Bill Reference & Outstanding Invoices Drawer */}
            {selectedParty && pendingBills.length > 0 && (
              <div style={{
                background: 'rgba(59, 130, 246, 0.05)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                borderRadius: '8px',
                padding: '0.75rem 1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      📑 Bill-by-Bill Settlement ({pendingBills.length} Pending Bills)
                    </span>
                    <span style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: 700 }}>
                      Total Due: ₹{pendingBills.reduce((s, b) => s + b.pendingAmt, 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleFifoAutoAdjust}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.72rem', padding: '0.2rem 0.5rem', fontWeight: 700, color: 'var(--accent-primary)' }}
                  >
                    ⚡ Auto FIFO Adjust All
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', paddingBottom: '0.3rem', scrollbarWidth: 'thin' }}>
                  {pendingBills.map(b => (
                    <button
                      key={b.id || b.vchCode}
                      type="button"
                      onClick={() => handleSelectSpecificBill(b)}
                      style={{
                        padding: '0.35rem 0.6rem',
                        borderRadius: '6px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-primary)',
                        textAlign: 'left',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        fontSize: '0.74rem'
                      }}
                      title="Click to settle this invoice"
                    >
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>#{b.vchNo}</div>
                      <div style={{ color: '#ef4444', fontWeight: 700 }}>₹{b.pendingAmt.toFixed(2)}</div>
                      <div style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem' }}>{b.overdueDays}d ago</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Payment Mode Selector */}
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
                Payment Mode
              </label>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {[
                  { id: 'CASH', label: '💵 Cash' },
                  { id: 'UPI', label: '📱 UPI (GPay/PhonePe)' },
                  { id: 'CHEQUE', label: '📝 Cheque' },
                  { id: 'BANK', label: '🏦 Bank Transfer / NEFT' }
                ].map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handlePaymentModeSelect(m.id)}
                    className={`btn btn-sm ${paymentMode === m.id ? 'btn-primary' : 'btn-ghost'}`}
                    style={{
                      fontSize: '0.82rem',
                      padding: '0.45rem 0.95rem',
                      background: paymentMode === m.id ? 'var(--accent-info)' : undefined,
                      borderColor: paymentMode === m.id ? 'var(--accent-info)' : undefined,
                      color: paymentMode === m.id ? '#fff' : undefined
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Ref No & Debit Account */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Ref / UTR / Cheque No
                </label>
                <input
                  type="text"
                  placeholder={paymentMode === 'UPI' ? 'UPI UTR / Trans ID...' : paymentMode === 'CHEQUE' ? 'Cheque No...' : 'Optional Ref...'}
                  value={refNo}
                  onChange={e => setRefNo(e.target.value)}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Deposit Destination (Confidential)
                  </label>
                  <span style={{
                    fontSize: '0.7rem',
                    color: 'var(--accent-success)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontWeight: 600,
                    background: 'rgba(16, 185, 129, 0.1)',
                    padding: '0.15rem 0.45rem',
                    borderRadius: '12px',
                    border: '1px solid rgba(16, 185, 129, 0.2)'
                  }}>
                    <Lock size={10} /> Bank Account Masked
                  </span>
                </div>
                <select
                  value={depositChannel}
                  onChange={e => handleDepositChannelChange(e.target.value)}
                  style={{
                    width: '100%',
                    fontWeight: 600,
                    background: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {paymentMode === 'CASH' ? (
                    <>
                      <option value="CASH_DRAWER">💵 Cash Drawer / Counter Cash</option>
                      <option value="PETTY_CASH">💵 Petty Cash Desk</option>
                    </>
                  ) : (
                    <>
                      <option value="COMPANY_DIRECT">🔒 Company Deposit Channel (Masked ••••)</option>
                      <option value="UPI_GATEWAY">📱 Digital / UPI Settlement Pool (Masked ••••)</option>
                      <option value="CHEQUE_CLEARING">📝 Cheques In Hand / Clearing Pool (Masked ••••)</option>
                    </>
                  )}
                </select>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  marginTop: '0.4rem',
                  fontSize: '0.72rem',
                  color: 'var(--text-tertiary)',
                  background: 'rgba(16, 185, 129, 0.05)',
                  padding: '0.25rem 0.5rem',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid rgba(16, 185, 129, 0.12)'
                }}>
                  <ShieldCheck size={12} color="var(--accent-success)" style={{ flexShrink: 0 }} />
                  <span>
                    <strong>Confidential Banking:</strong> Internal company bank accounts and ledger codes are hidden for security.
                  </span>
                </div>
              </div>
            </div>

            {/* 5. Remarks */}
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Narration / Remarks
              </label>
              <input
                type="text"
                placeholder="e.g. Cleared bill #POS402..."
                value={narration}
                onChange={e => setNarration(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>

            {/* 6. WhatsApp Toggle */}
            <label style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              cursor: 'pointer',
              padding: '0.65rem 0.85rem',
              borderRadius: 'var(--radius-md)',
              background: sendWhatsApp ? 'rgba(16, 185, 129, 0.1)' : 'transparent',
              border: `1px solid ${sendWhatsApp ? 'rgba(16, 185, 129, 0.25)' : 'var(--border-subtle)'}`
            }}>
              <input
                type="checkbox"
                checked={sendWhatsApp}
                onChange={e => setSendWhatsApp(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: 'var(--accent-success)' }}
              />
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: sendWhatsApp ? 'var(--accent-success)' : 'var(--text-secondary)' }}>
                📲 Send WhatsApp Payment Acknowledgment to Customer
              </span>
            </label>

            {/* 7. Submit Button */}
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary"
              style={{
                padding: '0.75rem',
                fontSize: '0.92rem',
                fontWeight: 700,
                background: 'var(--accent-info)',
                borderColor: 'var(--accent-info)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                marginTop: '0.5rem'
              }}
            >
              <Check size={16} /> {saving ? 'Recording in BUSY...' : '⚡ Record Receipt & Sync to BUSY [F2]'}
            </button>

          </form>
        </div>
      </div>

    </div>
  );
}

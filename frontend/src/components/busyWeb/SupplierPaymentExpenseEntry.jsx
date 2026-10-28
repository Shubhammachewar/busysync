import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Building2, Wallet, ArrowDownRight, ArrowUpRight, CheckCircle2, 
  Calendar, DollarSign, FileText, Printer, Check, RefreshCw, 
  Coffee, Zap, Truck, Users, Home, BookOpen, Wrench, Globe,
  Shield, CreditCard, ChevronRight, Hash, Tag, Eye
} from 'lucide-react';
import PartyLedgerPeekModal from './PartyLedgerPeekModal';

const EXPENSE_PRESETS = [
  { label: 'Tea & Snacks', icon: <Coffee size={14} />, searchKey: 'Customer Entertainment', defaultNarration: 'Daily staff & guest tea snacks' },
  { label: 'Freight & Cartage', icon: <Truck size={14} />, searchKey: 'Freight', defaultNarration: 'Inward goods freight & transport' },
  { label: 'Electricity Bill', icon: <Zap size={14} />, searchKey: 'Electricity', defaultNarration: 'Shop monthly electricity bill payment' },
  { label: 'Daily Hamali / Labor', icon: <Users size={14} />, searchKey: 'Labor', defaultNarration: 'Unloading & godown daily labor charges' },
  { label: 'Godown / Shop Rent', icon: <Home size={14} />, searchKey: 'Rent', defaultNarration: 'Shop godown monthly rent payment' },
  { label: 'Stationery & Printing', icon: <BookOpen size={14} />, searchKey: 'Stationery', defaultNarration: 'Bill books, paper & office stationery' },
  { label: 'Repairs & Maintenance', icon: <Wrench size={14} />, searchKey: 'Repair', defaultNarration: 'Shop counter & electrical maintenance' },
  { label: 'Internet & Mobile', icon: <Globe size={14} />, searchKey: 'Conveyance', defaultNarration: 'Shop Wi-Fi & official phone bill' }
];

export default function SupplierPaymentExpenseEntry({
  accounts = [],
  selectedCompany,
  onPaymentRecorded
}) {
  const [activeSubTab, setActiveSubTab] = useState('SUPPLIER_PAYOUT'); // 'SUPPLIER_PAYOUT' | 'SHOP_EXPENSE'

  // Bank & Cash accounts (for paying from)
  const [bankCashAccounts, setBankCashAccounts] = useState([]);
  const [loadingBankCash, setLoadingBankCash] = useState(false);

  // BDS Expense accounts
  const [expenseAccounts, setExpenseAccounts] = useState([]);
  const [loadingExpenses, setLoadingExpenses] = useState(false);

  // Form State: Supplier Payout
  const [supplierSearch, setSupplierSearch] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [supplierAmount, setSupplierAmount] = useState('');
  const [supplierPayingAccount, setSupplierPayingAccount] = useState('');
  const [supplierPaymentMode, setSupplierPaymentMode] = useState('BANK_NEFT'); // 'CASH' | 'BANK_NEFT' | 'CHEQUE' | 'UPI'
  const [supplierRefNo, setSupplierRefNo] = useState('');
  const [supplierDate, setSupplierDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [supplierNarration, setSupplierNarration] = useState('');
  const [showVendorLedgerModal, setShowVendorLedgerModal] = useState(false);

  // Form State: Shop Expense
  const [selectedExpenseAccount, setSelectedExpenseAccount] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expensePayingAccount, setExpensePayingAccount] = useState('');
  const [expenseRecipient, setExpenseRecipient] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expenseNarration, setExpenseNarration] = useState('');

  // Status
  const [saving, setSaving] = useState(false);
  const [lastPaymentRecorded, setLastPaymentRecorded] = useState(null);

  // F2 Save Keyboard Shortcut
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        if (activeTab === 'SUPPLIER') {
          handleSubmitSupplierPayment();
        } else {
          handleSubmitExpense();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Fetch Bank and Cash accounts from BDS
  const fetchBankCashAccounts = async () => {
    setLoadingBankCash(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const res = await fetch(`/api/busy-web/bank-cash-accounts?companyCode=${compCode}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': compCode }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.accounts)) {
        setBankCashAccounts(data.accounts);
        const defaultCash = data.accounts.find(a => a.type === 'CASH') || data.accounts[0];
        const defaultBank = data.accounts.find(a => a.type === 'BANK') || data.accounts[0];
        if (defaultBank && !supplierPayingAccount) setSupplierPayingAccount(String(defaultBank.code));
        if (defaultCash && !expensePayingAccount) setExpensePayingAccount(String(defaultCash.code));
      }
    } catch (_) {}
    finally { setLoadingBankCash(false); }
  };

  // Fetch Expense Accounts from BDS
  const fetchExpenseAccounts = async () => {
    setLoadingExpenses(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const res = await fetch(`/api/busy-web/expense-accounts?companyCode=${compCode}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': compCode }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.accounts)) {
        setExpenseAccounts(data.accounts);
        if (data.accounts.length > 0 && !selectedExpenseAccount) {
          setSelectedExpenseAccount(String(data.accounts[0].code));
        }
      }
    } catch (_) {}
    finally { setLoadingExpenses(false); }
  };

  useEffect(() => {
    fetchBankCashAccounts();
    fetchExpenseAccounts();
  }, [selectedCompany]);

  // Suppliers Filter (Sundry Creditors)
  const filteredSuppliers = useMemo(() => {
    if (!supplierSearch.trim()) return accounts.slice(0, 20);
    const q = supplierSearch.toLowerCase();
    return accounts.filter(a => 
      (a.name || '').toLowerCase().includes(q) ||
      (a.mobileNo || '').includes(q) ||
      (a.masterCode || '').toLowerCase().includes(q) ||
      (a.parentGrp || '').toLowerCase().includes(q)
    ).slice(0, 30);
  }, [accounts, supplierSearch]);

  // Handle Preset Click
  const handleSelectPreset = (preset) => {
    // Try to find matching expense account
    const matched = expenseAccounts.find(ea => 
      ea.name.toLowerCase().includes(preset.searchKey.toLowerCase())
    );
    if (matched) {
      setSelectedExpenseAccount(String(matched.code));
    }
    setExpenseNarration(preset.defaultNarration);
  };

  // Submit Supplier Payment
  const handleSubmitSupplierPayment = async (e) => {
    if (e) e.preventDefault();
    if (!selectedSupplier && !supplierSearch.trim()) {
      toast.error('Please select a Supplier / Vendor');
      return;
    }
    const amt = parseFloat(supplierAmount);
    if (isNaN(amt) || amt <= 0) {
      toast.error('Please enter a valid payment amount');
      return;
    }
    if (!supplierPayingAccount) {
      toast.error('Please select the Bank or Cash account paying the funds');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Recording Supplier Payment (VchType = 2) in BUSY BDS...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const payload = {
        paymentType: 'SUPPLIER_PAYMENT',
        partyCode: selectedSupplier?.masterCode || selectedSupplier?.code || null,
        partyName: selectedSupplier?.name || supplierSearch.trim(),
        bankCashAccountCode: supplierPayingAccount,
        amount: amt,
        date: supplierDate,
        paymentMode: supplierPaymentMode,
        instrumentNo: supplierRefNo.trim(),
        narration: (supplierNarration || `Supplier Payment via ${supplierPaymentMode}`).trim(),
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/payment', {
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
        throw new Error(data.error || 'Failed to record payment');
      }

      toast.success(`Payment #${data.vchNo} of ₹${amt.toFixed(2)} saved in BUSY BDS!`, { id: toastId });
      setLastPaymentRecorded({
        vchNo: data.vchNo,
        partyName: payload.partyName,
        amount: amt,
        paymentMode: payload.paymentMode,
        date: supplierDate,
        type: 'SUPPLIER'
      });

      // Clear Form
      setSupplierAmount('');
      setSupplierRefNo('');
      setSupplierNarration('');

      if (onPaymentRecorded) onPaymentRecorded();
    } catch (err) {
      toast.error(err.message || 'Error recording payment', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  // Submit Shop Expense
  const handleSubmitShopExpense = async (e) => {
    if (e) e.preventDefault();
    const amt = parseFloat(expenseAmount);
    if (isNaN(amt) || amt <= 0) {
      toast.error('Please enter a valid expense amount');
      return;
    }
    if (!selectedExpenseAccount) {
      toast.error('Please select an Expense Account');
      return;
    }
    if (!expensePayingAccount) {
      toast.error('Please select the paying Cash or Bank account');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Recording Daily Expense (VchType = 2) in BUSY BDS...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const expAcc = expenseAccounts.find(a => String(a.code) === String(selectedExpenseAccount));

      const payload = {
        paymentType: 'EXPENSE',
        partyCode: selectedExpenseAccount,
        partyName: expAcc?.name || 'Shop Expense',
        bankCashAccountCode: expensePayingAccount,
        amount: amt,
        date: expenseDate,
        paymentMode: 'CASH',
        instrumentNo: expenseRecipient.trim(),
        narration: (expenseNarration || `Shop expense paid to ${expenseRecipient || 'counter'}`).trim(),
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/payment', {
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
        throw new Error(data.error || 'Failed to record expense');
      }

      toast.success(`Expense Voucher #${data.vchNo} of ₹${amt.toFixed(2)} saved in BUSY BDS!`, { id: toastId });
      setLastPaymentRecorded({
        vchNo: data.vchNo,
        partyName: payload.partyName,
        amount: amt,
        paymentMode: 'CASH',
        date: expenseDate,
        type: 'EXPENSE'
      });

      // Clear Form
      setExpenseAmount('');
      setExpenseRecipient('');
      setExpenseNarration('');

      if (onPaymentRecorded) onPaymentRecorded();
    } catch (err) {
      toast.error(err.message || 'Error recording expense', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── HEADER BANNER ── */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(217, 119, 6, 0.05) 100%)',
        border: '1px solid rgba(245, 158, 11, 0.3)',
        borderRadius: 'var(--radius-lg)',
        padding: '1.25rem 1.5rem',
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
            borderRadius: 'var(--radius-md)',
            background: 'rgba(245, 158, 11, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#f59e0b'
          }}>
            <Wallet size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Supplier Payment &amp; Daily Shop Expense Entry
              </h3>
              <span className="badge badge-warning" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                VchType = 2 &bull; Series 251
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Direct double-entry disbursement: Debits vendor/expense account and credits Cash or Bank in Busy BDS
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span className="badge badge-success" style={{ padding: '0.4rem 0.75rem', fontSize: '0.78rem' }}>
            ⚡ Direct BDS Database Write (&lt;350ms)
          </span>
        </div>
      </div>

      {/* ── LAST RECORDED BANNER ── */}
      {lastPaymentRecorded && (
        <div style={{
          background: 'rgba(16, 185, 129, 0.12)',
          border: '1px solid rgba(16, 185, 129, 0.35)',
          borderRadius: 'var(--radius-lg)',
          padding: '1rem 1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <CheckCircle2 size={24} color="#10b981" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#34d399' }}>
                {lastPaymentRecorded.type === 'SUPPLIER' ? 'Supplier Payment' : 'Shop Expense'} Voucher #{lastPaymentRecorded.vchNo} Created!
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Paid to <strong>{lastPaymentRecorded.partyName}</strong> &bull; Amount: <strong>₹{lastPaymentRecorded.amount.toFixed(2)}</strong> via <strong>{lastPaymentRecorded.paymentMode}</strong>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Printer size={13} /> Print Payment Voucher
          </button>
        </div>
      )}

      {/* ── SUB-TAB SEGMENTED CONTROLLER ── */}
      <div style={{
        display: 'flex',
        gap: '0.5rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        padding: '0.35rem'
      }}>
        <button
          type="button"
          onClick={() => setActiveSubTab('SUPPLIER_PAYOUT')}
          style={{
            flex: 1,
            padding: '0.65rem 1rem',
            borderRadius: 'var(--radius-md)',
            border: 'none',
            cursor: 'pointer',
            fontSize: '0.88rem',
            fontWeight: activeSubTab === 'SUPPLIER_PAYOUT' ? 800 : 600,
            background: activeSubTab === 'SUPPLIER_PAYOUT' ? 'var(--accent-primary)' : 'transparent',
            color: activeSubTab === 'SUPPLIER_PAYOUT' ? '#ffffff' : 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            transition: 'all 0.15s ease'
          }}
        >
          <Building2 size={16} />
          <span>🏢 Supplier / Vendor Payout</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('SHOP_EXPENSE')}
          style={{
            flex: 1,
            padding: '0.65rem 1rem',
            borderRadius: 'var(--radius-md)',
            border: 'none',
            cursor: 'pointer',
            fontSize: '0.88rem',
            fontWeight: activeSubTab === 'SHOP_EXPENSE' ? 800 : 600,
            background: activeSubTab === 'SHOP_EXPENSE' ? '#f59e0b' : 'transparent',
            color: activeSubTab === 'SHOP_EXPENSE' ? '#000000' : 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            transition: 'all 0.15s ease'
          }}
        >
          <Zap size={16} />
          <span>⚡ Daily Shop Expense (Tea, Labor, Freight)</span>
        </button>
      </div>

      {/* ── 1. SUPPLIER PAYOUT FORM ── */}
      {activeSubTab === 'SUPPLIER_PAYOUT' && (
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem'
        }}>
          <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Building2 size={16} color="var(--accent-primary)" />
            <span>Pay Supplier / Vendor Against Inward Purchase</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
            
            {/* Supplier Selector */}
            <div style={{ position: 'relative' }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                SELECT SUPPLIER / VENDOR <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="text"
                value={supplierSearch}
                onChange={(e) => {
                  setSupplierSearch(e.target.value);
                  setShowSupplierDropdown(true);
                  setSelectedSupplier(null);
                }}
                onFocus={() => setShowSupplierDropdown(true)}
                placeholder="Search vendor name or code..."
                className="input"
                style={{ width: '100%' }}
              />
              {showSupplierDropdown && filteredSuppliers.length > 0 && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  maxHeight: 220,
                  overflowY: 'auto',
                  zIndex: 100,
                  marginTop: 2,
                  boxShadow: '0 8px 16px rgba(0,0,0,0.3)'
                }}>
                  {filteredSuppliers.map((sup) => (
                    <div
                      key={sup.id || sup.masterCode || sup.name}
                      onClick={() => {
                        setSelectedSupplier(sup);
                        setSupplierSearch(sup.name);
                        setShowSupplierDropdown(false);
                      }}
                      style={{
                        padding: '0.55rem 0.75rem',
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        borderBottom: '1px solid var(--border-subtle)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{sup.name}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{sup.parentGrp || 'Sundry Creditors'}</div>
                      </div>
                      {sup.currentBalance !== undefined && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 800, color: sup.currentBalance > 0 ? '#ef4444' : '#10b981' }}>
                          ₹{Math.abs(sup.currentBalance).toFixed(2)} {sup.currentBalance > 0 ? 'Cr (Payable)' : 'Dr'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {selectedSupplier && selectedSupplier.currentBalance !== undefined && (
                <div style={{ marginTop: '0.4rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Current Balance:</span>
                  <span style={{ fontWeight: 800, color: selectedSupplier.currentBalance > 0 ? '#ef4444' : '#10b981' }}>
                    ₹{Math.abs(selectedSupplier.currentBalance).toFixed(2)} {selectedSupplier.currentBalance > 0 ? 'Cr (We Owe)' : 'Dr (Advance)'}
                  </span>
                  {selectedSupplier.currentBalance > 0 && (
                    <button
                      type="button"
                      onClick={() => setSupplierAmount(String(Math.abs(selectedSupplier.currentBalance)))}
                      style={{
                        background: 'rgba(59, 130, 246, 0.15)',
                        border: '1px solid rgba(59, 130, 246, 0.3)',
                        color: '#60a5fa',
                        padding: '0.1rem 0.4rem',
                        borderRadius: 4,
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Pay Full
                    </button>
                  )}
                  {selectedSupplier.masterCode && (
                    <button
                      type="button"
                      onClick={() => setShowVendorLedgerModal(true)}
                      style={{
                        background: 'rgba(99, 102, 241, 0.15)',
                        border: '1px solid rgba(99, 102, 241, 0.35)',
                        color: '#818cf8',
                        padding: '0.1rem 0.45rem',
                        borderRadius: 4,
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3
                      }}
                    >
                      <Eye size={10} /> View Ledger
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Payment Amount */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                PAYMENT AMOUNT (₹) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={supplierAmount}
                onChange={(e) => setSupplierAmount(e.target.value)}
                placeholder="Enter amount in ₹..."
                className="input"
                style={{ width: '100%', fontSize: '1.1rem', fontWeight: 800, color: '#f59e0b' }}
              />
            </div>

            {/* Paid From Account (Bank or Cash) */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                PAID FROM (CASH / BANK) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <select
                value={supplierPayingAccount}
                onChange={(e) => setSupplierPayingAccount(e.target.value)}
                className="select"
                style={{ width: '100%' }}
              >
                {bankCashAccounts.map(a => (
                  <option key={a.code} value={a.code}>
                    {a.type === 'CASH' ? '💵' : '🏦'} {a.name} ({a.type})
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Mode */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                PAYMENT MODE
              </label>
              <select
                value={supplierPaymentMode}
                onChange={(e) => setSupplierPaymentMode(e.target.value)}
                className="select"
                style={{ width: '100%' }}
              >
                <option value="BANK_NEFT">🏦 NEFT / RTGS / IMPS</option>
                <option value="UPI">📱 UPI / QR Transfer</option>
                <option value="CHEQUE">📝 Bank Cheque</option>
                <option value="CASH">💵 Cash Counter</option>
              </select>
            </div>

            {/* Cheque / UTR No */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                UTR / CHEQUE / TRANSACTION #
              </label>
              <input
                type="text"
                value={supplierRefNo}
                onChange={(e) => setSupplierRefNo(e.target.value)}
                placeholder="e.g. UTR # 42981039841..."
                className="input"
                style={{ width: '100%' }}
              />
            </div>

            {/* Payment Date */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                VOUCHER DATE <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="date"
                value={supplierDate}
                onChange={(e) => setSupplierDate(e.target.value)}
                className="input"
                style={{ width: '100%' }}
              />
            </div>
          </div>

          {/* Narration */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              NARRATION / REMARKS
            </label>
            <input
              type="text"
              value={supplierNarration}
              onChange={(e) => setSupplierNarration(e.target.value)}
              placeholder="e.g. Paid against Vendor Invoice #10265 via SBI NetBanking"
              className="input"
              style={{ width: '100%' }}
            />
          </div>

          {/* Submit */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.5rem' }}>
            <button
              type="button"
              onClick={handleSubmitSupplierPayment}
              disabled={saving || !supplierAmount || (!selectedSupplier && !supplierSearch.trim())}
              className="btn btn-primary"
              style={{
                padding: '0.65rem 1.75rem',
                fontSize: '0.92rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}
            >
              {saving ? <RefreshCw size={16} className="animate-spin" /> : <DollarSign size={16} />}
              <span>{saving ? 'Writing to Busy BDS...' : `Confirm & Save Supplier Payment (₹${(parseFloat(supplierAmount) || 0).toFixed(2)})`}</span>
            </button>
          </div>
        </div>
      )}

      {/* ── 2. DAILY SHOP EXPENSE FORM ── */}
      {activeSubTab === 'SHOP_EXPENSE' && (
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Zap size={16} color="#f59e0b" />
              <span>Record Daily Counter &amp; Shop Expenses</span>
            </div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Auto-debits Expense Account and credits Cash Drawer in BDS
            </span>
          </div>

          {/* Quick Category Chips */}
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
              Quick One-Click Category Presets:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              {EXPENSE_PRESETS.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.35rem 0.65rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-tertiary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {preset.icon}
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Form Fields */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
            
            {/* Expense Account Dropdown */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                EXPENSE ACCOUNT (BDS MASTER) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <select
                value={selectedExpenseAccount}
                onChange={(e) => setSelectedExpenseAccount(e.target.value)}
                className="select"
                style={{ width: '100%' }}
              >
                {expenseAccounts.map(ea => (
                  <option key={ea.code} value={ea.code}>
                    {ea.name} ({ea.category})
                  </option>
                ))}
              </select>
            </div>

            {/* Expense Amount */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                EXPENSE AMOUNT (₹) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder="Enter amount..."
                className="input"
                style={{ width: '100%', fontSize: '1.1rem', fontWeight: 800, color: '#f59e0b' }}
              />
              {/* Quick Amount Chips */}
              <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                {[50, 100, 200, 500, 1000, 2000].map(val => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setExpenseAmount(String(val))}
                    style={{
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 4,
                      padding: '0.1rem 0.4rem',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    +₹{val}
                  </button>
                ))}
              </div>
            </div>

            {/* Paid From Account */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                PAID FROM (DRAWER / BANK) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <select
                value={expensePayingAccount}
                onChange={(e) => setExpensePayingAccount(e.target.value)}
                className="select"
                style={{ width: '100%' }}
              >
                {bankCashAccounts.map(a => (
                  <option key={a.code} value={a.code}>
                    {a.type === 'CASH' ? '💵' : '🏦'} {a.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Recipient / Paid To Name */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                PAID TO (PERSON / SHOP NAME)
              </label>
              <input
                type="text"
                value={expenseRecipient}
                onChange={(e) => setExpenseRecipient(e.target.value)}
                placeholder="e.g. Ramesh Hamal, MSEDCL Office..."
                className="input"
                style={{ width: '100%' }}
              />
            </div>

            {/* Date */}
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                EXPENSE DATE <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="input"
                style={{ width: '100%' }}
              />
            </div>
          </div>

          {/* Narration */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              REMARKS / NARRATION
            </label>
            <input
              type="text"
              value={expenseNarration}
              onChange={(e) => setExpenseNarration(e.target.value)}
              placeholder="e.g. Paid for tea & biscuits for farmers visit"
              className="input"
              style={{ width: '100%' }}
            />
          </div>

          {/* Submit */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.5rem' }}>
            <button
              type="button"
              onClick={handleSubmitShopExpense}
              disabled={saving || !expenseAmount || !selectedExpenseAccount}
              className="btn btn-warning"
              style={{
                padding: '0.65rem 1.75rem',
                fontSize: '0.92rem',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: '#f59e0b',
                color: '#000000',
                border: 'none'
              }}
            >
              {saving ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              <span>{saving ? 'Writing to Busy BDS...' : `Record Shop Expense (₹${(parseFloat(expenseAmount) || 0).toFixed(2)})`}</span>
            </button>
          </div>
        </div>
      )}

      {/* ── LIVE VENDOR LEDGER PEEK MODAL ── */}
      {selectedSupplier && (
        <PartyLedgerPeekModal
          isOpen={showVendorLedgerModal}
          partyCode={selectedSupplier.masterCode || selectedSupplier.code}
          partyName={selectedSupplier.name}
          onClose={() => setShowVendorLedgerModal(false)}
        />
      )}

    </div>
  );
}

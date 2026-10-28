import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Edit3, Search, Calendar, User, Package, Trash2, 
  CheckCircle2, AlertCircle, Save, RotateCcw, ArrowRight,
  FileText, Truck, DollarSign, Wallet, ArrowLeftRight,
  Plus, Printer, RefreshCw, X, ChevronRight, Hash, Tag, Eye
} from 'lucide-react';
import PartyLedgerPeekModal from './PartyLedgerPeekModal';
import InvoiceSlipModal from './InvoiceSlipModal';

const VOUCHER_TYPE_MAP = [
  { id: 'ALL', label: 'All Types', icon: <FileText size={13} /> },
  { id: '9', label: '🧾 Sales Bills / POS', icon: <FileText size={13} /> },
  { id: '10', label: '📥 Purchase Inwards', icon: <Truck size={13} /> },
  { id: '2', label: '💸 Payments / Expenses', icon: <Wallet size={13} /> },
  { id: '1', label: '💳 Receipts', icon: <DollarSign size={13} /> },
  { id: '3', label: '🔄 Sales Returns (Credit Notes)', icon: <RotateCcw size={13} /> },
  { id: '4', label: '📤 Purchase Returns (Debit Notes)', icon: <Truck size={13} /> },
  { id: '6', label: '🏦 Contra Transfers', icon: <ArrowLeftRight size={13} /> },
  { id: '15', label: '📑 Journal Vouchers', icon: <ArrowLeftRight size={13} /> }
];

export default function UniversalVoucherModifier({
  accounts = [],
  items: masterItems = [],
  selectedCompany,
  initialVchCode = null,
  initialVchNo = null,
  onVoucherModified
}) {
  // Search & Filter State
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState(initialVchNo || '');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);

  // Active Voucher Being Edited
  const [activeVoucher, setActiveVoucher] = useState(null);
  const [loadingVoucher, setLoadingVoucher] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successBanner, setSuccessBanner] = useState(null);
  const [showSlipModal, setShowSlipModal] = useState(false);
  const [printBillData, setPrintBillData] = useState(null);

  const handleOpenPrintSlip = (vch = activeVoucher) => {
    if (!vch) return;
    const vchTotal = vch.totalAmt || (hasItems ? computedTotal : 0);
    const billData = {
      vchNo: vch.vchNo || `VCH-${vch.vchCode}`,
      date: vch.date,
      partyName: vch.partyName || vch.accountName || 'Cash Sale',
      totalAmt: vchTotal,
      items: vch.items && vch.items.length > 0 ? vch.items.map(it => ({
        name: it.itemName || it.name,
        qty: parseFloat(it.qty) || 1,
        price: parseFloat(it.price || it.rate) || 0,
        amount: parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price || it.rate) || 0)),
        unit: it.unit || 'PCS'
      })) : [
        {
          name: `Voucher #${vch.vchNo || vch.vchCode} - ${vch.partyName || 'Party Entry'}`,
          qty: 1,
          price: vchTotal,
          amount: vchTotal,
          unit: 'NOS'
        }
      ],
      paymentMode: [9, 10].includes(Number(vch.vchType)) ? 'CREDIT' : 'CASH'
    };
    setPrintBillData(billData);
    setShowSlipModal(true);
  };

  // Bank & Cash accounts (for payments/receipts/contras)
  const [bankCashAccounts, setBankCashAccounts] = useState([]);
  const [peekParty, setPeekParty] = useState({ isOpen: false, code: null, name: null });

  // Fetch Bank/Cash accounts
  const fetchBankCashAccounts = async () => {
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const res = await fetch(`/api/busy-web/bank-cash-accounts?companyCode=${compCode}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': compCode }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.accounts)) {
        setBankCashAccounts(data.accounts);
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchBankCashAccounts();
  }, [selectedCompany]);

  // Search Vouchers to Modify
  const handleSearchVouchers = async (e) => {
    if (e) e.preventDefault();
    setSearching(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append('q', searchQuery.trim());
      if (selectedTypeFilter !== 'ALL') params.append('vchType', selectedTypeFilter);
      params.append('companyCode', compCode);

      const res = await fetch(`/api/busy-web/voucher/search-for-modify?${params.toString()}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': compCode }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.vouchers)) {
        setSearchResults(data.vouchers);
        if (data.vouchers.length === 0) {
          toast('No matching vouchers found in Busy BDS', { icon: '🔍' });
        }
      }
    } catch (err) {
      toast.error('Failed to search vouchers: ' + err.message);
    } finally {
      setSearching(false);
    }
  };

  // Load a specific voucher into editor
  const handleLoadVoucher = async (vchCode, vchNo, vchType) => {
    setLoadingVoucher(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const params = new URLSearchParams();
      if (vchCode) params.append('vchCode', vchCode);
      if (vchNo) params.append('vchNo', vchNo);
      if (vchType) params.append('vchType', vchType);
      params.append('companyCode', compCode);

      const res = await fetch(`/api/busy-web/voucher/get-for-modify?${params.toString()}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': compCode }
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load voucher details');
      }

      const v = data.voucher;
      setActiveVoucher({
        vchCode: v.vchCode,
        vchType: v.vchType,
        vchNo: v.vchNo,
        seriesCode: v.seriesCode,
        date: v.date,
        partyCode: v.partyCode,
        partyName: v.partyName,
        secondaryCode: v.secondaryCode,
        secondaryName: v.secondaryName,
        totalAmt: v.totalAmt,
        narration: v.narration,
        refNo: v.refNo,
        paymentMode: v.paymentMode,
        items: (v.items || []).map((it, idx) => ({
          tempId: `it-${idx}-${Date.now()}`,
          srNo: it.srNo || idx + 1,
          itemCode: it.itemCode,
          name: it.name,
          qty: it.qty,
          price: it.price,
          amount: it.amount,
          batchNo: it.batchNo || it.batchNumber || ''
        })),
        accountLines: v.accountLines || []
      });

      toast.success(`Loaded Voucher #${v.vchNo} for modification`);
    } catch (err) {
      toast.error(err.message || 'Error loading voucher');
    } finally {
      setLoadingVoucher(false);
    }
  };

  // Pre-load if initial params provided
  useEffect(() => {
    if (initialVchCode || initialVchNo) {
      handleLoadVoucher(initialVchCode, initialVchNo);
    } else {
      handleSearchVouchers();
    }
  }, [initialVchCode, initialVchNo]);

  // Recalculate total amount from items
  const calculatedTotal = useMemo(() => {
    if (!activeVoucher) return 0;
    if (activeVoucher.items && activeVoucher.items.length > 0) {
      return activeVoucher.items.reduce((sum, it) => sum + (parseFloat(it.amount) || 0), 0);
    }
    return parseFloat(activeVoucher.totalAmt) || 0;
  }, [activeVoucher]);

  // Update Line Item
  const handleUpdateItem = (idx, field, value) => {
    setActiveVoucher(prev => {
      const nextItems = [...prev.items];
      const item = { ...nextItems[idx], [field]: value };

      if (field === 'qty' || field === 'price') {
        const q = parseFloat(field === 'qty' ? value : item.qty) || 0;
        const p = parseFloat(field === 'price' ? value : item.price) || 0;
        item.amount = Math.round(q * p * 100) / 100;
      }

      nextItems[idx] = item;
      return { ...prev, items: nextItems };
    });
  };

  // Add Item to active voucher
  const handleAddItem = () => {
    setActiveVoucher(prev => ({
      ...prev,
      items: [
        ...prev.items,
        {
          tempId: `manual-${Date.now()}`,
          srNo: prev.items.length + 1,
          itemCode: '',
          name: '',
          qty: 1,
          price: 0,
          amount: 0,
          batchNo: '',
          expiryDate: ''
        }
      ]
    }));
  };

  // Remove Item
  const handleRemoveItem = (idx) => {
    setActiveVoucher(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx)
    }));
  };

  // Save Modifications to BDS
  const handleSaveModification = async () => {
    if (!activeVoucher) return;

    setSaving(true);
    const toastId = toast.loading(`Saving modifications to Voucher #${activeVoucher.vchNo} in BUSY BDS...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const payload = {
        vchCode: activeVoucher.vchCode,
        vchType: activeVoucher.vchType,
        vchNo: activeVoucher.vchNo,
        date: activeVoucher.date,
        partyCode: activeVoucher.partyCode,
        partyName: activeVoucher.partyName,
        secondaryCode: activeVoucher.secondaryCode,
        items: activeVoucher.items,
        totalAmt: calculatedTotal,
        narration: activeVoucher.narration,
        refNo: activeVoucher.refNo,
        paymentMode: activeVoucher.paymentMode,
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/modify', {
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
        throw new Error(data.error || 'Failed to modify voucher');
      }

      toast.success(`Voucher #${activeVoucher.vchNo} updated in BUSY BDS!`, { id: toastId });
      setSuccessBanner({
        vchNo: activeVoucher.vchNo,
        vchType: activeVoucher.vchType,
        totalAmt: calculatedTotal,
        date: activeVoucher.date,
        partyName: activeVoucher.partyName
      });

      if (onVoucherModified) onVoucherModified();
    } catch (err) {
      toast.error(err.message || 'Error modifying voucher', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const hasItems = activeVoucher && [9, 10, 3, 4].includes(Number(activeVoucher.vchType));

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── HEADER BANNER ── */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12) 0%, rgba(79, 70, 229, 0.05) 100%)',
        border: '1px solid rgba(99, 102, 241, 0.3)',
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
            background: 'rgba(99, 102, 241, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#6366f1'
          }}>
            <Edit3 size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Universal Voucher Modifier &amp; Editor
              </h3>
              <span className="badge badge-primary" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                Direct BDS Atomic Update
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Edit and update any Sales, Purchase, Payment, Receipt, Return, or Contra voucher directly in Busy BDS
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {activeVoucher ? (
            <button
              type="button"
              onClick={() => setActiveVoucher(null)}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <X size={14} /> Close Editor &amp; Search Other
            </button>
          ) : (
            <span className="badge badge-success" style={{ padding: '0.4rem 0.75rem', fontSize: '0.78rem' }}>
              ⚡ Full CRUD Access on BDS
            </span>
          )}
        </div>
      </div>

      {/* ── SUCCESS BANNER ── */}
      {successBanner && (
        <div style={{
          background: 'rgba(16, 185, 129, 0.12)',
          border: '1px solid rgba(16, 185, 129, 0.35)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <CheckCircle2 size={28} color="#10b981" />
            <div>
              <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#34d399' }}>
                Voucher #{successBanner.vchNo} Modifications Saved to BDS!
              </h4>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Party: <strong>{successBanner.partyName}</strong> &bull; Total: <strong>₹{successBanner.totalAmt.toFixed(2)}</strong> &bull; Updated in Tran1 &amp; Tran2
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleOpenPrintSlip(successBanner)}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Printer size={13} /> Print Tax Invoice / Slip
          </button>
        </div>
      )}

      {/* ── 1. VOUCHER PICKER / SEARCH (IF NOT EDITING) ── */}
      {!activeVoucher && (
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem'
        }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Search size={15} color="var(--accent-primary)" />
            <span>Select or Search Voucher to Modify</span>
          </div>

          {/* Type Filter Pills */}
          <div style={{ display: 'flex', gap: '0.35rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
            {VOUCHER_TYPE_MAP.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTypeFilter(t.id);
                  handleSearchVouchers();
                }}
                className={`btn btn-sm ${selectedTypeFilter === t.id ? 'btn-primary' : 'btn-ghost'}`}
                style={{ fontSize: '0.75rem', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {/* Search Input Bar */}
          <form onSubmit={handleSearchVouchers} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 260, position: 'relative' }}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Voucher Number, Invoice #, or VchCode (e.g. INV0159, 6200, 10265)..."
                className="input"
                style={{ width: '100%', paddingLeft: '2.4rem' }}
              />
              <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
            >
              {searching ? <RefreshCw size={14} className="animate-spin" /> : <Search size={14} />}
              <span>Search BDS</span>
            </button>
          </form>

          {/* Search Results Table */}
          {searching || loadingVoucher ? (
            <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
              <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
              <div>Loading vouchers from BDS...</div>
            </div>
          ) : searchResults.length > 0 ? (
            <div style={{ overflowX: 'auto', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-tertiary)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-tertiary)' }}>
                    <th style={{ padding: '0.55rem 0.75rem', width: 95 }}>Date</th>
                    <th style={{ padding: '0.55rem 0.75rem', width: 130 }}>Voucher #</th>
                    <th style={{ padding: '0.55rem 0.75rem', width: 150 }}>Type</th>
                    <th style={{ padding: '0.55rem 0.75rem' }}>Party / Account</th>
                    <th style={{ padding: '0.55rem 0.75rem', textAlign: 'right', width: 120 }}>Amount (₹)</th>
                    <th style={{ padding: '0.55rem 0.75rem', textAlign: 'center', width: 110 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {searchResults.map((v) => (
                    <tr key={v.vchCode} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '0.55rem 0.75rem', color: 'var(--text-secondary)' }}>
                        {v.date ? new Date(v.date).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td style={{ padding: '0.55rem 0.75rem', fontFamily: 'monospace', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {v.vchNo || `#${v.vchCode}`}
                      </td>
                      <td style={{ padding: '0.55rem 0.75rem' }}>
                        <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                          {v.typeLabel}
                        </span>
                      </td>
                      <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {v.partyName}
                      </td>
                      <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 800, color: 'var(--accent-primary)' }}>
                        ₹{v.totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ padding: '0.55rem 0.75rem', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => handleLoadVoucher(v.vchCode, v.vchNo, v.vchType)}
                            className="btn btn-primary btn-sm"
                            style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                          >
                            <Edit3 size={11} /> Modify
                          </button>
                          {v.partyName && (
                            <button
                              type="button"
                              onClick={() => setPeekParty({
                                isOpen: true,
                                code: v.partyCode || v.partyName,
                                name: v.partyName
                              })}
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '0.72rem', padding: '0.25rem 0.45rem', display: 'inline-flex', alignItems: 'center' }}
                              title="Peek Party Ledger & Balance"
                            >
                              <Eye size={12} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
              No recent vouchers loaded. Use the search bar above to find any voucher by number.
            </div>
          )}
        </div>
      )}

      {/* ── 2. ACTIVE VOUCHER EDITOR FORM ── */}
      {activeVoucher && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* Header Card */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.25rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Editing Voucher: <span style={{ color: 'var(--accent-primary)' }}>{activeVoucher.vchNo || `#${activeVoucher.vchCode}`}</span>
                </span>
                <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
                  VchCode: {activeVoucher.vchCode}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => handleOpenPrintSlip(activeVoucher)}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Printer size={13} /> Print Invoice / Slip
                </button>
                <button
                  type="button"
                  onClick={() => setActiveVoucher(null)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancel / Switch
                </button>
              </div>
            </div>

            {/* Header Fields */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
              
              {/* Voucher No */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  VOUCHER / BILL NUMBER <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  value={activeVoucher.vchNo}
                  onChange={(e) => setActiveVoucher(prev => ({ ...prev, vchNo: e.target.value }))}
                  className="input"
                  style={{ width: '100%', fontWeight: 700 }}
                />
              </div>

              {/* Voucher Date */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  VOUCHER DATE <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="date"
                  value={activeVoucher.date}
                  onChange={(e) => setActiveVoucher(prev => ({ ...prev, date: e.target.value }))}
                  className="input"
                  style={{ width: '100%' }}
                />
              </div>

              {/* Party / Account Name */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label style={{ margin: 0, fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    PARTY / ACCOUNT NAME <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  {activeVoucher.partyName && (
                    <button
                      type="button"
                      onClick={() => setPeekParty({
                        isOpen: true,
                        code: activeVoucher.partyCode || activeVoucher.partyName,
                        name: activeVoucher.partyName
                      })}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem', display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--accent-primary)' }}
                      title="Peek Party Ledger & Balance"
                    >
                      <Eye size={11} /> Ledger Peek
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={activeVoucher.partyName}
                  onChange={(e) => setActiveVoucher(prev => ({ ...prev, partyName: e.target.value }))}
                  className="input"
                  style={{ width: '100%' }}
                />
              </div>

              {/* Secondary Account (Cash/Bank) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  PAYING / RECEIVING ACCOUNT
                </label>
                <select
                  value={activeVoucher.secondaryCode || ''}
                  onChange={(e) => setActiveVoucher(prev => ({ ...prev, secondaryCode: e.target.value }))}
                  className="select"
                  style={{ width: '100%' }}
                >
                  <option value="">Default (Auto)</option>
                  {bankCashAccounts.map(a => (
                    <option key={a.code} value={a.code}>
                      {a.type === 'CASH' ? '💵' : '🏦'} {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Ref No */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  ORIGINAL INVOICE / REF #
                </label>
                <input
                  type="text"
                  value={activeVoucher.refNo || ''}
                  onChange={(e) => setActiveVoucher(prev => ({ ...prev, refNo: e.target.value }))}
                  placeholder="Reference number..."
                  className="input"
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            {/* Narration */}
            <div style={{ marginTop: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                NARRATION / REMARKS
              </label>
              <input
                type="text"
                value={activeVoucher.narration || ''}
                onChange={(e) => setActiveVoucher(prev => ({ ...prev, narration: e.target.value }))}
                placeholder="Voucher narration..."
                className="input"
                style={{ width: '100%' }}
              />
            </div>
          </div>

          {/* Line Items Table (For Bills & Returns) */}
          {hasItems && (
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              padding: '1.25rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Package size={15} color="var(--accent-primary)" />
                  <span>Line Items &amp; Inventory ({activeVoucher.items?.length || 0})</span>
                </div>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <Plus size={13} /> Add Item
                </button>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-tertiary)' }}>
                      <th style={{ padding: '0.5rem 0.75rem', width: 40 }}>#</th>
                      <th style={{ padding: '0.5rem 0.75rem' }}>Item Description</th>
                      <th style={{ padding: '0.5rem 0.75rem', width: 130 }}>Batch #</th>
                      <th style={{ padding: '0.5rem 0.75rem', width: 130 }}>Expiry Date</th>
                      <th style={{ padding: '0.5rem 0.75rem', width: 90, textAlign: 'right' }}>Qty</th>
                      <th style={{ padding: '0.5rem 0.75rem', width: 100, textAlign: 'right' }}>Rate (₹)</th>
                      <th style={{ padding: '0.5rem 0.75rem', width: 110, textAlign: 'right' }}>Amount (₹)</th>
                      <th style={{ padding: '0.5rem 0.75rem', width: 50, textAlign: 'center' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeVoucher.items.map((it, idx) => (
                      <tr key={it.tempId || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.65rem 0.75rem', color: 'var(--text-tertiary)' }}>{idx + 1}</td>
                        <td style={{ padding: '0.65rem 0.75rem' }}>
                          <input
                            type="text"
                            value={it.name}
                            onChange={(e) => handleUpdateItem(idx, 'name', e.target.value)}
                            className="input"
                            style={{ width: '100%', fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                          />
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem' }}>
                          <input
                            type="text"
                            value={it.batchNo || ''}
                            onChange={(e) => handleUpdateItem(idx, 'batchNo', e.target.value)}
                            placeholder="Batch #"
                            className="input"
                            style={{ width: '100%', fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                          />
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem' }}>
                          <input
                            type="date"
                            value={it.expiryDate || ''}
                            onChange={(e) => handleUpdateItem(idx, 'expiryDate', e.target.value)}
                            className="input"
                            style={{ width: '100%', fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                          />
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>
                          <input
                            type="number"
                            step="any"
                            value={it.qty}
                            onChange={(e) => handleUpdateItem(idx, 'qty', e.target.value)}
                            className="input"
                            style={{ width: 85, textAlign: 'right', fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                          />
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>
                          <input
                            type="number"
                            step="any"
                            value={it.price}
                            onChange={(e) => handleUpdateItem(idx, 'price', e.target.value)}
                            className="input"
                            style={{ width: 95, textAlign: 'right', fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                          />
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem', textAlign: 'right', fontWeight: 800, color: 'var(--accent-primary)' }}>
                          ₹{(parseFloat(it.amount) || 0).toFixed(2)}
                        </td>
                        <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Total & Save Footer */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)',
            padding: '1.25rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Updated Voucher Total:</span>
              <div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--accent-primary)' }}>
                ₹{calculatedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setActiveVoucher(null)}
                className="btn btn-secondary"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={handleSaveModification}
                disabled={saving}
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
                {saving ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
                <span>{saving ? 'Writing to Busy BDS...' : 'Save Changes to BUSY BDS'}</span>
              </button>
            </div>
          </div>

        </div>
      )}

      {/* ── LIVE PARTY LEDGER PEEK MODAL ── */}
      <PartyLedgerPeekModal
        isOpen={peekParty.isOpen}
        partyCode={peekParty.code}
        partyName={peekParty.name}
        onClose={() => setPeekParty({ isOpen: false, code: null, name: null })}
      />

      {/* ── INVOICE SLIP & THERMAL PRINT MODAL ── */}
      <InvoiceSlipModal
        isOpen={showSlipModal}
        onClose={() => setShowSlipModal(false)}
        billData={printBillData}
        selectedCompany={selectedCompany}
      />

    </div>
  );
}


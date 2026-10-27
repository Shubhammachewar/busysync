import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  RotateCcw, Search, User, Calendar, Package, Trash2, 
  CheckCircle2, AlertCircle, Send, ArrowRight, ShieldCheck, 
  DollarSign, FileText, Plus, RefreshCw, Hash, Tag, Truck, Printer
} from 'lucide-react';

export default function SalesReturnEntry({
  accounts = [],
  items: masterItems = [],
  selectedCompany,
  onReturnRecorded
}) {
  const [originalBillSearch, setOriginalBillSearch] = useState('');
  const [searchingBill, setSearchingBill] = useState(false);
  const [originalBillFound, setOriginalBillFound] = useState(null);

  // Form State
  const [selectedParty, setSelectedParty] = useState(null);
  const [partySearch, setPartySearch] = useState('');
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);
  const [mobileNo, setMobileNo] = useState('');
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [originalVchNo, setOriginalVchNo] = useState('');
  const [returnReason, setReturnReason] = useState('CUSTOMER_RETURN');
  const [refundMode, setRefundMode] = useState('ACCOUNT_CREDIT'); // ACCOUNT_CREDIT | CASH_REFUND
  const [narration, setNarration] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(true);

  // Return Items Table
  const [returnItems, setReturnItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [successResult, setSuccessResult] = useState(null);

  const filteredParties = useMemo(() => {
    if (!partySearch.trim()) return accounts.slice(0, 20);
    const q = partySearch.toLowerCase();
    return accounts.filter(a => 
      (a.name || '').toLowerCase().includes(q) ||
      (a.mobileNo || '').includes(q) ||
      (a.masterCode || '').toLowerCase().includes(q)
    ).slice(0, 30);
  }, [accounts, partySearch]);

  // Search original bill
  const handleSearchOriginalBill = async (e) => {
    if (e) e.preventDefault();
    if (!originalBillSearch.trim()) {
      toast.error('Please enter an Invoice / Bill Number');
      return;
    }

    setSearchingBill(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const res = await fetch(`/api/busy-web/voucher/search-original-bill?vchNo=${encodeURIComponent(originalBillSearch.trim())}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-company-code': compCode
        }
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Original bill not found');
      }

      const v = data.voucher;
      setOriginalBillFound(v);
      setOriginalVchNo(v.vchNo);
      setPartySearch(v.partyName);
      setSelectedParty({ name: v.partyName, masterCode: v.partyCode });

      // Populate return items with full original qty by default
      const rows = (v.items || []).map((it, idx) => ({
        id: `ret-${Date.now()}-${idx}`,
        itemCode: it.itemCode,
        name: it.name,
        originalQty: it.qty,
        qty: it.qty,
        price: it.price,
        amount: Math.round(it.qty * it.price * 100) / 100,
        batchNo: it.batchNo || '',
        expiryDate: it.expiryDate || ''
      }));
      setReturnItems(rows);
      toast.success(`Original Bill #${v.vchNo} loaded with ${rows.length} items!`);
    } catch (err) {
      toast.error(err.message || 'Invoice not found. You can enter details manually.');
      setOriginalBillFound(null);
    } finally {
      setSearchingBill(false);
    }
  };

  const handleUpdateItemQty = (id, newQty) => {
    const q = parseFloat(newQty) || 0;
    setReturnItems(prev => prev.map(item => {
      if (item.id === id) {
        const amt = Math.round(q * (item.price || 0) * 100) / 100;
        return { ...item, qty: q, amount: amt };
      }
      return item;
    }));
  };

  const handleRemoveItem = (id) => {
    setReturnItems(prev => prev.filter(x => x.id !== id));
  };

  const handleAddManualItem = () => {
    setReturnItems(prev => [
      ...prev,
      {
        id: `manual-${Date.now()}-${Math.random()}`,
        itemCode: '',
        name: '',
        originalQty: null,
        qty: 1,
        price: 0,
        amount: 0,
        batchNo: '',
        expiryDate: ''
      }
    ]);
  };

  const handleManualItemSelect = (rowId, itemCode) => {
    const found = masterItems.find(m => String(m.itemCode) === String(itemCode));
    setReturnItems(prev => prev.map(row => {
      if (row.id === rowId) {
        const p = found ? (Number(found.salePrice) || Number(found.mrp) || 0) : 0;
        const b = found?.batches?.[0]?.batchNo || found?.batchNo || '';
        const exp = found?.batches?.[0]?.expiryDate ? found.batches[0].expiryDate.split('T')[0] : (found?.expiryDate ? found.expiryDate.split('T')[0] : '');
        return {
          ...row,
          itemCode,
          name: found?.name || '',
          price: p,
          batchNo: row.batchNo || b,
          expiryDate: row.expiryDate || exp,
          amount: Math.round(row.qty * p * 100) / 100
        };
      }
      return row;
    }));
  };

  const totalReturnAmount = useMemo(() => {
    return Math.round(returnItems.reduce((sum, it) => sum + (it.amount || 0), 0) * 100) / 100;
  }, [returnItems]);

  const totalReturnQty = useMemo(() => {
    return returnItems.reduce((sum, it) => sum + (parseFloat(it.qty) || 0), 0);
  }, [returnItems]);

  const handleSubmitReturn = async () => {
    if (!selectedParty && !partySearch.trim()) {
      toast.error('Please select or specify a Customer Name');
      return;
    }
    const validItems = returnItems.filter(it => it.itemCode && it.qty > 0);
    if (validItems.length === 0) {
      toast.error('Please add at least one item with valid quantity to return');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Recording Sales Return (Credit Note) in BUSY BDS...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const payload = {
        partyCode: selectedParty?.masterCode || '',
        partyName: selectedParty?.name || partySearch.trim(),
        mobileNo: mobileNo.trim(),
        date: returnDate,
        originalVchNo: originalVchNo.trim(),
        items: validItems.map(it => ({
          itemCode: it.itemCode,
          name: it.name,
          qty: it.qty,
          price: it.price,
          amount: it.amount,
          batchNo: it.batchNo,
          expiryDate: it.expiryDate
        })),
        totalAmt: totalReturnAmount,
        narration: narration.trim() || `Sales Return [${validItems.length} items] - Reason: ${returnReason}`,
        sendWhatsApp
      };

      const res = await fetch('/api/busy-web/voucher/sales-return', {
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
        throw new Error(data.error || 'Failed to record Sales Return');
      }

      toast.success(data.message || 'Sales Return recorded successfully!', { id: toastId });
      setSuccessResult({
        vchNo: data.vchNo,
        partyName: payload.partyName,
        totalAmt: totalReturnAmount,
        itemsCount: validItems.length,
        originalVchNo: payload.originalVchNo
      });

      if (typeof onReturnRecorded === 'function') {
        onReturnRecorded(data);
      }
    } catch (err) {
      toast.error(err.message || 'Error recording sales return', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setOriginalBillSearch('');
    setOriginalBillFound(null);
    setOriginalVchNo('');
    setSelectedParty(null);
    setPartySearch('');
    setMobileNo('');
    setReturnItems([]);
    setNarration('');
    setSuccessResult(null);
  };

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── 1. HEADER BANNER (BUSYSYNC SYSTEM UI) ── */}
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
              <RotateCcw size={22} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
                  Sales Return &amp; Credit Note Engine
                </h2>
                <span className="badge badge-purple" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                  BDS VchType 3
                </span>
                <span className="badge badge-green" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                  Direct BDS Stock Replenish
                </span>
              </div>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                Counter returns with automatic batch stock replenishment &amp; original invoice linkage
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="badge badge-amber" style={{ padding: '0.35rem 0.65rem', fontSize: '0.72rem' }}>
              <ShieldCheck size={12} style={{ marginRight: 4 }} />
              Stock Restores to BDS Godown
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="btn btn-secondary btn-sm"
            >
              Reset Form
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. SUCCESS NOTIFICATION CARD ── */}
      {successResult && (
        <div className="content-card" style={{
          background: 'var(--badge-green-bg)',
          border: '1px solid rgba(16, 185, 129, 0.35)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <CheckCircle2 size={26} color="var(--accent-success)" />
            <div>
              <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Sales Return #{successResult.vchNo} Recorded in BUSY BDS!
              </h4>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--badge-green-text)' }}>
                Party <strong>{successResult.partyName}</strong> has been credited with <strong>₹{successResult.totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong>. Batch inventory has been replenished.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-secondary btn-sm"
            >
              <Printer size={13} /> Print Credit Note
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="btn btn-primary btn-sm"
            >
              New Return Voucher
            </button>
          </div>
        </div>
      )}

      {/* ── 3. STEP 1: LINK ORIGINAL INVOICE ── */}
      <div className="content-card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        overflow: 'hidden'
      }}>
        <div className="content-card-header">
          <span className="content-card-title">
            <Search size={16} color="var(--accent-warning)" />
            Step 1: Link Original Sales Invoice (Optional but Recommended)
          </span>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
            Auto-fills items, batch details &amp; customer prices
          </span>
        </div>

        <div className="content-card-body">
          <form onSubmit={handleSearchOriginalBill} style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 260 }}>
              <input
                type="text"
                placeholder="Enter Bill No (e.g. 26-27/INV08 or INV-1002)..."
                value={originalBillSearch}
                onChange={(e) => setOriginalBillSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.85rem',
                  fontFamily: 'monospace',
                  fontWeight: 600
                }}
              />
            </div>
            <button
              type="submit"
              disabled={searchingBill}
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1.25rem' }}
            >
              {searchingBill ? <RefreshCw size={14} className="animate-spin" /> : <Search size={14} />}
              {searchingBill ? 'Searching...' : 'Find Bill'}
            </button>
            <button
              type="button"
              onClick={handleAddManualItem}
              className="btn btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Plus size={14} />
              Return Without Bill
            </button>
          </form>

          {originalBillFound && (
            <div style={{
              marginTop: '0.85rem',
              padding: '0.65rem 0.95rem',
              borderRadius: 'var(--radius-md)',
              background: 'var(--badge-amber-bg)',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem',
              fontSize: '0.8rem'
            }}>
              <span style={{ color: 'var(--badge-amber-text)' }}>
                Linked Original Bill: <strong style={{ fontFamily: 'monospace' }}>#{originalBillFound.vchNo}</strong> &bull; Customer: <strong>{originalBillFound.partyName}</strong>
              </span>
              <span style={{ fontWeight: 700, color: 'var(--accent-success)' }}>
                Original Total: ₹{(originalBillFound.totalAmt || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── 4. STEP 2: CUSTOMER & REFUND PARTICULARS ── */}
      <div className="content-card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        overflow: 'hidden'
      }}>
        <div className="content-card-header">
          <span className="content-card-title">
            <User size={16} color="var(--accent-primary)" />
            Step 2: Customer &amp; Settlement Particulars
          </span>
        </div>

        <div className="content-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1rem'
          }}>
            {/* Customer Search Dropdown */}
            <div style={{ position: 'relative' }}>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                Customer / Party Name *
              </label>
              <input
                type="text"
                placeholder="Search Customer / Walk-in..."
                value={partySearch}
                onChange={(e) => {
                  setPartySearch(e.target.value);
                  setShowPartyDropdown(true);
                }}
                onFocus={() => setShowPartyDropdown(true)}
                style={{ width: '100%', padding: '0.6rem 0.85rem' }}
                required
              />
              {showPartyDropdown && filteredParties.length > 0 && (
                <div style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  maxHeight: 220,
                  overflowY: 'auto',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 'var(--radius-md)',
                  boxShadow: 'var(--shadow-lg)',
                  zIndex: 30,
                  marginTop: 4
                }}>
                  {filteredParties.map(p => (
                    <div
                      key={p.masterCode || p.name}
                      onClick={() => {
                        setSelectedParty(p);
                        setPartySearch(p.name);
                        setMobileNo(p.mobileNo || '');
                        setShowPartyDropdown(false);
                      }}
                      style={{
                        padding: '0.55rem 0.85rem',
                        borderBottom: '1px solid var(--border-subtle)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.8rem'
                      }}
                    >
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{p.mobileNo || p.parentGrp}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile No */}
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                WhatsApp Mobile No
              </label>
              <input
                type="text"
                placeholder="10-digit mobile number..."
                value={mobileNo}
                onChange={(e) => setMobileNo(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.85rem' }}
              />
            </div>

            {/* Return Date */}
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                Return Date *
              </label>
              <input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.85rem' }}
                required
              />
            </div>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1rem',
            paddingTop: '0.25rem'
          }}>
            {/* Reason */}
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                Reason for Return
              </label>
              <select
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.85rem' }}
              >
                <option value="CUSTOMER_RETURN">Customer Return / Excess</option>
                <option value="DAMAGED">Damaged / Leakage</option>
                <option value="EXPIRED">Near Expiry / Expired</option>
                <option value="WRONG_ITEM">Wrong Item Billed</option>
                <option value="RATE_DIFFERENCE">Rate / Price Difference</option>
              </select>
            </div>

            {/* Refund Mode */}
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                Settlement Mode
              </label>
              <select
                value={refundMode}
                onChange={(e) => setRefundMode(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.85rem' }}
              >
                <option value="ACCOUNT_CREDIT">Credit to Customer Ledger (Standard Credit Note)</option>
                <option value="CASH_REFUND">Immediate Cash Refund at Counter</option>
              </select>
            </div>

            {/* Original Bill Ref */}
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
                Original Invoice Ref
              </label>
              <input
                type="text"
                placeholder="e.g. 26-27/INV08"
                value={originalVchNo}
                onChange={(e) => setOriginalVchNo(e.target.value)}
                style={{ width: '100%', padding: '0.6rem 0.85rem', fontFamily: 'monospace' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── 5. STEP 3: RETURN ITEMS TABLE ── */}
      <div className="content-card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        overflow: 'hidden'
      }}>
        <div className="content-card-header">
          <span className="content-card-title">
            <Package size={16} color="var(--accent-warning)" />
            Step 3: Return Items &amp; Batch Allocations ({returnItems.length} items)
          </span>
          <button
            type="button"
            onClick={handleAddManualItem}
            className="btn btn-secondary btn-sm"
          >
            <Plus size={13} /> Add Row
          </button>
        </div>

        <div className="content-card-body no-pad" style={{ overflowX: 'auto' }}>
          {returnItems.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
              <Package size={36} style={{ margin: '0 auto 0.5rem', opacity: 0.3 }} />
              <p style={{ margin: 0, fontSize: '0.88rem' }}>No return items selected.</p>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem' }}>
                Search an original invoice above or click "Add Row" to add items manually.
              </p>
            </div>
          ) : (
            <table className="page-table">
              <thead>
                <tr>
                  <th>Item Details</th>
                  <th style={{ width: 140 }}>Batch #</th>
                  <th style={{ width: 130 }}>Expiry Date</th>
                  <th className="text-right" style={{ width: 100 }}>Orig Qty</th>
                  <th className="text-center" style={{ width: 150 }}>Return Qty</th>
                  <th className="text-right" style={{ width: 130 }}>Return Rate (₹)</th>
                  <th className="text-right" style={{ width: 140 }}>Amount (₹)</th>
                  <th className="text-center" style={{ width: 70 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {returnItems.map((item) => (
                  <tr key={item.id}>
                    <td>
                      {item.originalQty !== null ? (
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.name}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>Code #{item.itemCode}</div>
                        </div>
                      ) : (
                        <select
                          value={item.itemCode || ''}
                          onChange={(e) => handleManualItemSelect(item.id, e.target.value)}
                          style={{ width: '100%', padding: '0.4rem 0.6rem', fontSize: '0.8rem' }}
                        >
                          <option value="">Select Item...</option>
                          {masterItems.map(m => (
                            <option key={m.id || m.itemCode} value={m.itemCode}>
                              {m.name} (Code #{m.itemCode})
                            </option>
                          ))}
                        </select>
                      )}
                    </td>

                    <td>
                      <input
                        type="text"
                        value={item.batchNo || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReturnItems(prev => prev.map(x => x.id === item.id ? { ...x, batchNo: val } : x));
                        }}
                        placeholder="Batch #"
                        style={{ width: '100%', padding: '0.35rem 0.55rem', fontFamily: 'monospace', fontSize: '0.8rem' }}
                      />
                    </td>

                    <td>
                      <input
                        type="date"
                        value={item.expiryDate || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReturnItems(prev => prev.map(x => x.id === item.id ? { ...x, expiryDate: val } : x));
                        }}
                        style={{ width: '100%', padding: '0.35rem 0.55rem', fontFamily: 'monospace', fontSize: '0.8rem' }}
                      />
                    </td>

                    <td className="text-right" style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)' }}>
                      {item.originalQty !== null ? item.originalQty : '—'}
                    </td>

                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => handleUpdateItemQty(item.id, Math.max(0, (parseFloat(item.qty) || 0) - 1))}
                          className="btn btn-secondary btn-sm"
                          style={{ width: 26, height: 26, padding: 0 }}
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="0"
                          max={item.originalQty || 9999}
                          value={item.qty}
                          onChange={(e) => handleUpdateItemQty(item.id, e.target.value)}
                          style={{ width: 60, textAlign: 'center', padding: '0.3rem', fontWeight: 700, color: 'var(--accent-warning)', fontFamily: 'monospace' }}
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateItemQty(item.id, (parseFloat(item.qty) || 0) + 1)}
                          className="btn btn-secondary btn-sm"
                          style={{ width: 26, height: 26, padding: 0 }}
                        >
                          +
                        </button>
                      </div>
                    </td>

                    <td className="text-right">
                      <input
                        type="number"
                        value={item.price}
                        onChange={(e) => {
                          const p = parseFloat(e.target.value) || 0;
                          setReturnItems(prev => prev.map(x => x.id === item.id ? { ...x, price: p, amount: Math.round(x.qty * p * 100) / 100 } : x));
                        }}
                        style={{ width: 90, textAlign: 'right', padding: '0.35rem 0.55rem', fontFamily: 'monospace', fontSize: '0.85rem' }}
                      />
                    </td>

                    <td className="text-right" style={{ fontWeight: 700, fontFamily: 'monospace', color: 'var(--accent-success)', fontSize: '0.9rem' }}>
                      ₹{(item.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>

                    <td className="text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '0.25rem', color: 'var(--accent-danger)' }}
                        title="Remove Item"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {returnItems.length > 0 && (
            <div style={{
              padding: '0.85rem 1.25rem',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--glass-bg-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem'
            }}>
              <div style={{ display: 'flex', gap: '1.25rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <span>Total Items: <strong style={{ color: 'var(--text-primary)' }}>{returnItems.length}</strong></span>
                <span>Total Qty Replenishing: <strong style={{ color: 'var(--accent-warning)', fontFamily: 'monospace' }}>{totalReturnQty}</strong></span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Total Credit Value:</span>
                <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-success)', fontFamily: 'monospace' }}>
                  ₹{totalReturnAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── 6. STEP 4: NARRATION & SUBMIT ── */}
      <div className="content-card" style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-xl)',
        padding: '1.25rem 1.5rem'
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textTransform: 'uppercase' }}>
              Voucher Narration / Remarks
            </label>
            <input
              type="text"
              placeholder="Add specific remarks or inspection notes..."
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              style={{ width: '100%', padding: '0.6rem 0.85rem' }}
            />
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: '1rem'
          }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={sendWhatsApp}
                onChange={(e) => setSendWhatsApp(e.target.checked)}
                style={{ width: 16, height: 16 }}
              />
              <span>Send Return &amp; Credit Note Confirmation via WhatsApp</span>
            </label>

            <button
              type="button"
              onClick={handleSubmitReturn}
              disabled={saving || returnItems.length === 0}
              className="btn btn-primary"
              style={{
                padding: '0.65rem 1.8rem',
                fontSize: '0.88rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                boxShadow: '0 4px 14px rgba(37, 99, 235, 0.3)'
              }}
            >
              {saving ? <RefreshCw size={14} className="animate-spin" /> : <RotateCcw size={14} />}
              {saving ? 'Recording in BUSY...' : `Record Return (₹${totalReturnAmount.toLocaleString('en-IN')})`}
            </button>
          </div>
        </div>
      </div>

    </div>
  );
}

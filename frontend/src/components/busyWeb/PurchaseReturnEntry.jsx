import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  Truck, Search, Building2, Calendar, Package, Trash2, 
  CheckCircle2, AlertCircle, Send, ArrowRight, ShieldCheck, 
  DollarSign, FileText, Plus, RefreshCw, Hash, Tag, RotateCcw,
  Printer, ArrowDownLeft
} from 'lucide-react';

export default function PurchaseReturnEntry({
  accounts = [],
  items: masterItems = [],
  selectedCompany,
  onReturnRecorded
}) {
  const [originalBillSearch, setOriginalBillSearch] = useState('');
  const [searchingBill, setSearchingBill] = useState(false);
  const [originalBillFound, setOriginalBillFound] = useState(null);

  // Form State
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [supplierSearch, setSupplierSearch] = useState('');
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [originalBillNo, setOriginalBillNo] = useState('');
  const [originalBillDate, setOriginalBillDate] = useState('');
  const [returnReason, setReturnReason] = useState('DEFECTIVE');
  const [refundMode, setRefundMode] = useState('ACCOUNT_DEBIT'); // 'ACCOUNT_DEBIT' | 'CASH_REFUND'
  const [narration, setNarration] = useState('');
  const [sendWhatsApp, setSendWhatsApp] = useState(true);

  // Return Items Table
  const [returnItems, setReturnItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const [successResult, setSuccessResult] = useState(null);

  // Filter accounts for suppliers (Sundry Creditors / Vendors)
  const filteredSuppliers = useMemo(() => {
    if (!supplierSearch.trim()) return accounts.slice(0, 25);
    const q = supplierSearch.toLowerCase();
    return accounts.filter(a => 
      (a.name || '').toLowerCase().includes(q) ||
      (a.mobileNo || '').includes(q) ||
      (a.masterCode || '').toLowerCase().includes(q) ||
      (a.parentGrp || '').toLowerCase().includes(q)
    ).slice(0, 30);
  }, [accounts, supplierSearch]);

  // Search original purchase bill
  const handleSearchOriginalBill = async (e) => {
    if (e) e.preventDefault();
    if (!originalBillSearch.trim()) {
      toast.error('Please enter a Supplier Invoice / Purchase Bill Number');
      return;
    }

    setSearchingBill(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';
      const res = await fetch(`/api/busy-web/voucher/search-original-purchase-bill?vchNo=${encodeURIComponent(originalBillSearch.trim())}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-company-code': compCode
        }
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Original purchase bill not found');
      }

      const v = data.voucher;
      setOriginalBillFound(v);
      setOriginalBillNo(v.vchNo);
      setSupplierSearch(v.partyName);
      setSelectedSupplier({ name: v.partyName, masterCode: v.partyCode });
      if (v.date) {
        setOriginalBillDate(new Date(v.date).toISOString().slice(0, 10));
      }

      // Populate return items with original purchase lines
      if (Array.isArray(v.items) && v.items.length > 0) {
        setReturnItems(v.items.map((it, idx) => ({
          tempId: `orig-${idx}-${Date.now()}`,
          itemCode: it.itemCode,
          name: it.name,
          originalQty: parseFloat(it.qty) || 1,
          qty: parseFloat(it.qty) || 1,
          price: parseFloat(it.price) || 0,
          amount: parseFloat(it.amount) || ((parseFloat(it.qty) || 1) * (parseFloat(it.price) || 0)),
          batchNo: it.batchNo || '',
          expiryDate: it.expiryDate || ''
        })));
        toast.success(`Purchase Invoice #${v.vchNo} loaded with ${v.items.length} line items`);
      } else {
        toast.success(`Purchase Invoice #${v.vchNo} found. Please add return items below.`);
      }
    } catch (err) {
      toast.error(err.message || 'Invoice not found');
      setOriginalBillFound(null);
    } finally {
      setSearchingBill(false);
    }
  };

  // Add a manual item to return
  const handleAddManualItem = () => {
    setReturnItems(prev => [
      ...prev,
      {
        tempId: `manual-${Date.now()}`,
        itemCode: '',
        name: '',
        originalQty: 1,
        qty: 1,
        price: 0,
        amount: 0,
        batchNo: '',
        expiryDate: ''
      }
    ]);
  };

  // Update Item in Table
  const handleUpdateItem = (idx, field, value) => {
    setReturnItems(prev => {
      const next = [...prev];
      const item = { ...next[idx], [field]: value };

      if (field === 'itemCode') {
        const found = masterItems.find(m => String(m.itemCode || m.code) === String(value));
        if (found) {
          item.name = found.name;
          item.price = parseFloat(found.purchasePrice) || parseFloat(found.salePrice) || 0;
          if (found.batches && found.batches.length > 0) {
            item.batchNo = found.batches[0].batchNumber || found.batches[0].batchNo || '';
            item.expiryDate = found.batches[0].expiryDate ? found.batches[0].expiryDate.split('T')[0] : '';
          } else if (found.expiryDate) {
            item.expiryDate = found.expiryDate.split('T')[0];
          }
        }
      }

      if (field === 'qty' || field === 'price') {
        const q = parseFloat(field === 'qty' ? value : item.qty) || 0;
        const p = parseFloat(field === 'price' ? value : item.price) || 0;
        item.amount = Math.round(q * p * 100) / 100;
      }

      next[idx] = item;
      return next;
    });
  };

  const handleRemoveItem = (idx) => {
    setReturnItems(prev => prev.filter((_, i) => i !== idx));
  };

  // Total Return Amount
  const totalReturnAmount = useMemo(() => {
    return returnItems.reduce((sum, it) => sum + (parseFloat(it.amount) || 0), 0);
  }, [returnItems]);

  // Submit Purchase Return
  const handleSubmitReturn = async (e) => {
    if (e) e.preventDefault();
    if (!selectedSupplier && !supplierSearch.trim()) {
      toast.error('Please select or enter the Supplier / Vendor name');
      return;
    }
    if (returnItems.length === 0) {
      toast.error('Please add at least one item to return');
      return;
    }
    for (const it of returnItems) {
      if (!it.name && !it.itemCode) {
        toast.error('Please ensure all items have valid names or codes');
        return;
      }
      if (parseFloat(it.qty) <= 0) {
        toast.error(`Invalid return quantity for "${it.name || 'Item'}"`);
        return;
      }
    }

    setSaving(true);
    const toastId = toast.loading('Recording Debit Note & deducting batch stock in BUSY BDS...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const payload = {
        supplierCode: selectedSupplier?.masterCode || selectedSupplier?.code || null,
        supplierName: selectedSupplier?.name || supplierSearch.trim(),
        date: returnDate,
        originalBillNo: originalBillNo.trim(),
        originalBillDate: originalBillDate,
        returnReason,
        refundMode,
        items: returnItems.map(it => ({
          itemCode: it.itemCode,
          name: it.name,
          qty: parseFloat(it.qty) || 1,
          price: parseFloat(it.price) || 0,
          amount: parseFloat(it.amount) || 0,
          batchNo: it.batchNo || '',
          expiryDate: it.expiryDate || ''
        })),
        totalAmt: totalReturnAmount,
        narration: narration.trim(),
        sendWhatsApp,
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/purchase-return', {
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
        throw new Error(data.error || 'Failed to record purchase return');
      }

      toast.success(`Debit Note #${data.vchNo} created successfully in BUSY BDS!`, { id: toastId });
      setSuccessResult({
        vchNo: data.vchNo,
        supplierName: payload.supplierName,
        totalAmt: data.totalAmt,
        itemsCount: payload.items.length,
        originalBillNo: payload.originalBillNo,
        refundMode: payload.refundMode,
        date: returnDate
      });

      // Clear form
      setReturnItems([]);
      setOriginalBillSearch('');
      setOriginalBillFound(null);
      setOriginalBillNo('');
      setNarration('');

      if (onReturnRecorded) onReturnRecorded();
    } catch (err) {
      toast.error(err.message || 'Error recording purchase return', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── HEADER BANNER ── */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(220, 38, 38, 0.05) 100%)',
        border: '1px solid rgba(239, 68, 68, 0.3)',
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
            background: 'rgba(239, 68, 68, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ef4444'
          }}>
            <Truck size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Purchase Return &amp; Debit Note Entry
              </h3>
              <span className="badge badge-danger" style={{ fontSize: '0.68rem', fontWeight: 700 }}>
                VchType = 4 &bull; Series 253
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Return defective, damaged, or expired stock to suppliers with automatic batch stock deduction in Busy BDS
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span className="badge badge-success" style={{ padding: '0.4rem 0.75rem', fontSize: '0.78rem' }}>
            ⚡ Direct BDS Database Write (&lt;350ms)
          </span>
        </div>
      </div>

      {/* ── SUCCESS BANNER ── */}
      {successResult && (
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <CheckCircle2 size={32} color="#10b981" />
            <div>
              <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#34d399' }}>
                Debit Note #{successResult.vchNo} Recorded in Busy BDS!
              </h4>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Supplier: <strong>{successResult.supplierName}</strong> &bull; Amount: <strong>₹{successResult.totalAmt.toFixed(2)}</strong> &bull; Original Inv: <strong>#{successResult.originalBillNo || 'Manual'}</strong>
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Printer size={14} /> Print Debit Note
            </button>
            <button
              type="button"
              onClick={() => setSuccessResult(null)}
              className="btn btn-primary btn-sm"
            >
              New Return
            </button>
          </div>
        </div>
      )}

      {/* ── 1. ORIGINAL PURCHASE BILL LOOKUP (AUTO-POPULATE) ── */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        padding: '1.25rem'
      }}>
        <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Search size={15} color="var(--accent-primary)" />
          <span>Step 1: Search Original Purchase Invoice (Optional Auto-Fill)</span>
        </div>

        <form onSubmit={handleSearchOriginalBill} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 260, position: 'relative' }}>
            <input
              type="text"
              value={originalBillSearch}
              onChange={(e) => setOriginalBillSearch(e.target.value)}
              placeholder="Enter Supplier Purchase Invoice / Bill No (e.g. 1026502827)..."
              className="input"
              style={{ width: '100%', paddingLeft: '2.4rem' }}
            />
            <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
          </div>
          <button
            type="submit"
            disabled={searchingBill}
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
          >
            {searchingBill ? <RefreshCw size={14} className="animate-spin" /> : <Search size={14} />}
            <span>Fetch Inward Items</span>
          </button>
        </form>

        {originalBillFound && (
          <div style={{
            marginTop: '0.85rem',
            padding: '0.65rem 0.85rem',
            background: 'rgba(59, 130, 246, 0.1)',
            border: '1px solid rgba(59, 130, 246, 0.25)',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.82rem'
          }}>
            <span style={{ color: '#60a5fa' }}>
              ✓ Linked Invoice: <strong>#{originalBillFound.vchNo}</strong> &bull; Vendor: <strong>{originalBillFound.partyName}</strong> &bull; Total: <strong>₹{originalBillFound.totalAmt}</strong>
            </span>
            <span className="badge badge-info" style={{ fontSize: '0.7rem' }}>
              Source: {originalBillFound.items?.length || 0} items imported
            </span>
          </div>
        )}
      </div>

      {/* ── 2. VOUCHER & SUPPLIER DETAILS ── */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        padding: '1.25rem'
      }}>
        <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Building2 size={15} color="var(--accent-primary)" />
          <span>Step 2: Supplier &amp; Return Details</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
          
          {/* Supplier Selector */}
          <div style={{ position: 'relative' }}>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              SUPPLIER / VENDOR <span style={{ color: '#ef4444' }}>*</span>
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
              placeholder="Search supplier name or code..."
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
                maxHeight: 200,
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
                      padding: '0.5rem 0.75rem',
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
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: sup.currentBalance > 0 ? '#ef4444' : '#10b981' }}>
                        ₹{Math.abs(sup.currentBalance).toFixed(2)} {sup.currentBalance > 0 ? 'Cr' : 'Dr'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Return Date */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              RETURN DATE <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="date"
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              className="input"
              style={{ width: '100%' }}
            />
          </div>

          {/* Original Bill No */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              ORIGINAL SUPPLIER BILL #
            </label>
            <input
              type="text"
              value={originalBillNo}
              onChange={(e) => setOriginalBillNo(e.target.value)}
              placeholder="e.g. INV-98124"
              className="input"
              style={{ width: '100%' }}
            />
          </div>

          {/* Reason for Return */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              REASON FOR RETURN
            </label>
            <select
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              className="select"
              style={{ width: '100%' }}
            >
              <option value="DEFECTIVE">⚠️ Defective / Damaged Goods</option>
              <option value="EXPIRED">⏳ Near Expiry / Expired Stock</option>
              <option value="TRANSIT_DAMAGE">🚚 Damaged in Transit</option>
              <option value="WRONG_ITEM">❌ Wrong Item / Variant Shipped</option>
              <option value="EXCESS">📦 Supplier Recall / Excess Stock</option>
              <option value="QC_REJECT">🛡️ Rejected During Quality Inspection</option>
            </select>
          </div>

          {/* Settlement / Refund Mode */}
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              SETTLEMENT MODE
            </label>
            <select
              value={refundMode}
              onChange={(e) => setRefundMode(e.target.value)}
              className="select"
              style={{ width: '100%' }}
            >
              <option value="ACCOUNT_DEBIT">📝 Debit Note (Reduce Supplier Payable)</option>
              <option value="CASH_REFUND">💵 Cash Refund Received Immediately</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── 3. ITEMS TABLE ── */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        padding: '1.25rem'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Package size={15} color="var(--accent-primary)" />
            <span>Step 3: Return Items &amp; Stock Deduction ({returnItems.length})</span>
          </div>

          <button
            type="button"
            onClick={handleAddManualItem}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Plus size={13} /> Add Item Manually
          </button>
        </div>

        {returnItems.length === 0 ? (
          <div style={{
            padding: '2.5rem',
            textAlign: 'center',
            color: 'var(--text-tertiary)',
            border: '2px dashed var(--border-subtle)',
            borderRadius: 'var(--radius-md)'
          }}>
            <Package size={32} style={{ opacity: 0.4, margin: '0 auto 0.5rem' }} />
            <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>No items added to return yet.</div>
            <p style={{ margin: '0.25rem 0 0.75rem', fontSize: '0.75rem' }}>
              Search an original purchase invoice above to auto-populate items, or add items manually.
            </p>
            <button
              type="button"
              onClick={handleAddManualItem}
              className="btn btn-primary btn-sm"
            >
              + Add Return Item
            </button>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.5rem 0.75rem', width: 40 }}>#</th>
                  <th style={{ padding: '0.5rem 0.75rem' }}>Item Description</th>
                  <th style={{ padding: '0.5rem 0.75rem', width: 130 }}>Batch #</th>
                  <th style={{ padding: '0.5rem 0.75rem', width: 130 }}>Expiry Date</th>
                  <th style={{ padding: '0.5rem 0.75rem', width: 100, textAlign: 'right' }}>Return Qty</th>
                  <th style={{ padding: '0.5rem 0.75rem', width: 110, textAlign: 'right' }}>Purchase Rate (₹)</th>
                  <th style={{ padding: '0.5rem 0.75rem', width: 120, textAlign: 'right' }}>Amount (₹)</th>
                  <th style={{ padding: '0.5rem 0.75rem', width: 50, textAlign: 'center' }}></th>
                </tr>
              </thead>
              <tbody>
                {returnItems.map((it, idx) => (
                  <tr key={it.tempId || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.65rem 0.75rem', color: 'var(--text-tertiary)' }}>{idx + 1}</td>
                    
                    <td style={{ padding: '0.65rem 0.75rem' }}>
                      <input
                        type="text"
                        value={it.name}
                        onChange={(e) => handleUpdateItem(idx, 'name', e.target.value)}
                        placeholder="Item name..."
                        className="input"
                        style={{ width: '100%', fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                      />
                    </td>

                    <td style={{ padding: '0.65rem 0.75rem' }}>
                      <input
                        type="text"
                        value={it.batchNo}
                        onChange={(e) => handleUpdateItem(idx, 'batchNo', e.target.value)}
                        placeholder="Batch / Lot #"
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
                        style={{ width: '100%', fontSize: '0.8rem', padding: '0.35rem 0.5rem', fontFamily: 'monospace' }}
                      />
                    </td>

                    <td style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>
                      <input
                        type="number"
                        min="0.01"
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
                        min="0"
                        step="0.01"
                        value={it.price}
                        onChange={(e) => handleUpdateItem(idx, 'price', e.target.value)}
                        className="input"
                        style={{ width: 95, textAlign: 'right', fontSize: '0.8rem', padding: '0.35rem 0.5rem' }}
                      />
                    </td>

                    <td style={{ padding: '0.65rem 0.75rem', textAlign: 'right', fontWeight: 800, color: '#ef4444' }}>
                      ₹{(parseFloat(it.amount) || 0).toFixed(2)}
                    </td>

                    <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                        title="Remove Item"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Total Summary Footer */}
        {returnItems.length > 0 && (
          <div style={{
            marginTop: '1rem',
            paddingTop: '1rem',
            borderTop: '2px dashed var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Stock Action: <strong>{returnItems.reduce((sum, it) => sum + (parseFloat(it.qty) || 0), 0)} unit(s)</strong> will be deducted from active batches.
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Total Debit Amount:</span>
              <span style={{ fontSize: '1.45rem', fontWeight: 900, color: '#ef4444' }}>
                ₹{totalReturnAmount.toFixed(2)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ── 4. NARRATION & SUBMIT ACTIONS ── */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        padding: '1.25rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
      }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
            INTERNAL NARRATION / REMARKS
          </label>
          <input
            type="text"
            value={narration}
            onChange={(e) => setNarration(e.target.value)}
            placeholder="e.g. Batch B-9812 rejected due to packaging leak. Supplier agreed for credit note adjustment."
            className="input"
            style={{ width: '100%' }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text-primary)' }}>
            <input
              type="checkbox"
              checked={sendWhatsApp}
              onChange={(e) => setSendWhatsApp(e.target.checked)}
              style={{ width: 16, height: 16, accentColor: 'var(--accent-primary)' }}
            />
            <span>Send automated Debit Note WhatsApp alert to supplier</span>
          </label>

          <button
            type="button"
            onClick={handleSubmitReturn}
            disabled={saving || returnItems.length === 0}
            className="btn btn-danger"
            style={{
              padding: '0.65rem 1.75rem',
              fontSize: '0.92rem',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: '#ef4444',
              borderColor: '#dc2626'
            }}
          >
            {saving ? <RefreshCw size={16} className="animate-spin" /> : <RotateCcw size={16} />}
            <span>{saving ? 'Writing to Busy BDS...' : `Confirm & Save Debit Note (₹${totalReturnAmount.toFixed(2)})`}</span>
          </button>
        </div>
      </div>

    </div>
  );
}

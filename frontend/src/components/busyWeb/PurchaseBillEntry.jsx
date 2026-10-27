import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { 
  FileText, Plus, Trash2, CheckCircle2, User, Phone, 
  Calendar, Check, ChevronDown, Package, DollarSign,
  Truck, Hash, ShieldCheck, FileCode, RotateCcw, UserPlus, Eye
} from 'lucide-react';
import QuickAddPartyModal from './QuickAddPartyModal';
import QuickAddItemModal from './QuickAddItemModal';

export default function PurchaseBillEntry({ 
  accounts = [], 
  items = [], 
  selectedCompany, 
  onBillCreated,
  onPreviewXml 
}) {
  const [selectedParty, setSelectedParty] = useState(null);
  const [showAddSupplierModal, setShowAddSupplierModal] = useState(false);
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [partySearch, setPartySearch] = useState('');
  const [showPartyDropdown, setShowPartyDropdown] = useState(false);

  // Supplier Inward Details
  const [supplierBillNo, setSupplierBillNo] = useState('');
  const [supplierBillDate, setSupplierBillDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [voucherDate, setVoucherDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mobileNo, setMobileNo] = useState('');
  const [narration, setNarration] = useState('');

  // Line items for Purchase Bill
  const [billLines, setBillLines] = useState([
    { id: 1, itemCode: '', name: '', batchNo: '', expiryDate: '', qty: 1, price: 0, mrp: 0, unit: 'PCS', hsnCode: '' }
  ]);

  const [saving, setSaving] = useState(false);
  const [successBill, setSuccessBill] = useState(null);

  // Filter accounts: Prioritize Sundry Creditors
  const filteredParties = useMemo(() => {
    const list = [...accounts];
    if (!partySearch.trim()) {
      // Prioritize Creditors if available
      const creditors = list.filter(a => (a.parentGrp || '').toLowerCase().includes('creditor'));
      const others = list.filter(a => !(a.parentGrp || '').toLowerCase().includes('creditor'));
      return [...creditors, ...others].slice(0, 25);
    }
    const q = partySearch.toLowerCase();
    return list.filter(a => 
      (a.name || '').toLowerCase().includes(q) ||
      (a.mobileNo || '').includes(q) ||
      (a.masterCode || '').toLowerCase().includes(q) ||
      (a.gstNo || '').toLowerCase().includes(q)
    ).slice(0, 30);
  }, [accounts, partySearch]);

  const handleSelectParty = (party) => {
    setSelectedParty(party);
    setPartySearch(party.name);
    setMobileNo(party.mobileNo || '');
    setShowPartyDropdown(false);
  };

  const getItemStock = (item) => {
    if (!item) return 0;
    if (item.closingStock !== undefined && item.closingStock !== null) return Number(item.closingStock);
    if (item.currentStock !== undefined && item.currentStock !== null) return Number(item.currentStock);
    if (Array.isArray(item.batches) && item.batches.length > 0) {
      return item.batches.reduce((acc, b) => acc + (parseFloat(b.closingStock) || 0), 0);
    }
    return parseFloat(item.openingStock) || 0;
  };

  const handleAddLine = () => {
    setBillLines(prev => [
      ...prev,
      { id: Date.now(), itemCode: '', name: '', batchNo: '', expiryDate: '', qty: 1, price: 0, mrp: 0, unit: 'PCS', hsnCode: '' }
    ]);
  };

  const handleRemoveLine = (id) => {
    if (billLines.length === 1) {
      toast('Purchase bill must have at least one line item');
      return;
    }
    setBillLines(prev => prev.filter(l => l.id !== id));
  };

  const handleLineItemSelect = (lineId, itemCode) => {
    if (!itemCode) {
      setBillLines(prev => prev.map(l => {
        if (l.id !== lineId) return l;
        return {
          ...l,
          itemCode: '',
          name: '',
          price: 0,
          mrp: 0,
          unit: 'PCS',
          hsnCode: ''
        };
      }));
      return;
    }

    const item = items.find(i => String(i.itemCode) === String(itemCode));
    if (!item) return;

    setBillLines(prev => prev.map(l => {
      if (l.id !== lineId) return l;
      // Default to purchasePrice, fallback to salePrice or mrp
      const purPrice = parseFloat(item.purchasePrice) || parseFloat(item.salePrice) || 0;
      return {
        ...l,
        itemCode: item.itemCode,
        name: item.name,
        price: purPrice,
        mrp: parseFloat(item.mrp) || purPrice,
        unit: item.unit || 'PCS',
        hsnCode: item.hsnCode || ''
      };
    }));
  };

  const handleLineChange = (lineId, field, val) => {
    setBillLines(prev => prev.map(l => {
      if (l.id !== lineId) return l;
      return { ...l, [field]: val };
    }));
  };

  const grandTotal = useMemo(() => {
    return billLines.reduce((sum, line) => {
      const q = parseFloat(line.qty) || 0;
      const p = parseFloat(line.price) || 0;
      return sum + (q * p);
    }, 0);
  }, [billLines]);

  const totalQuantity = useMemo(() => {
    return billLines.reduce((sum, line) => sum + (parseFloat(line.qty) || 0), 0);
  }, [billLines]);



  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    if (!selectedParty && !partySearch.trim()) {
      toast.error('Please select or enter a Supplier / Vendor Name');
      return;
    }

    if (!supplierBillNo.trim()) {
      toast.error('Please enter the Supplier Invoice / Bill Number');
      return;
    }

    const unselectedLines = billLines.filter(l => !l.itemCode);
    if (unselectedLines.length > 0) {
      toast.error('Please select an already saved master item for every row. Creating new items in Purchase Bill is not permitted.');
      return;
    }

    const validLines = billLines.filter(l => l.itemCode && l.name && l.name.trim() && parseFloat(l.qty) > 0);
    if (validLines.length === 0) {
      toast.error('Please add at least one line item with valid quantity');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Recording Purchase Bill & pushing to BUSY ERP...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code;

      const payload = {
        partyCode: selectedParty?.masterCode || '',
        partyName: selectedParty?.name || partySearch.trim(),
        mobileNo: mobileNo.trim(),
        billNo: supplierBillNo.trim(),
        billDate: supplierBillDate,
        date: voucherDate,
        items: validLines.map(l => ({
          itemCode: l.itemCode,
          name: l.name,
          batchNo: (l.batchNo || '').trim(),
          batchNumber: (l.batchNo || '').trim(),
          expiryDate: (l.expiryDate || '').trim(),
          qty: parseFloat(l.qty) || 1,
          price: parseFloat(l.price) || 0,
          amount: (parseFloat(l.qty) || 1) * (parseFloat(l.price) || 0),
          unit: l.unit,
          hsnCode: l.hsnCode
        })),
        totalAmt: grandTotal,
        narration: narration.trim() || `Supplier Inv #${supplierBillNo}`,
        companyId: selectedCompany?.id,
        companyCode: compCode
      };

      const res = await fetch('/api/busy-web/voucher/purchase-bill', {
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
        toast.success(`Purchase Bill #${data.vchNo} recorded in BUSY successfully!`, { id: toastId });
        setSuccessBill({
          vchNo: data.vchNo,
          totalAmt: data.totalAmt,
          partyName: payload.partyName,
          billNo: payload.billNo,
          billDate: payload.billDate,
          itemCount: validLines.length
        });

        // Reset fields
        setSelectedParty(null);
        setPartySearch('');
        setSupplierBillNo('');
        setMobileNo('');
        setNarration('');
        setBillLines([{ id: Date.now(), itemCode: '', name: '', qty: 1, price: 0, mrp: 0, unit: 'PCS', hsnCode: '' }]);
        
        if (onBillCreated) onBillCreated();
      } else {
        toast.error(data?.error || 'Failed to record purchase bill', { id: toastId });
      }
    } catch (err) {
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── SUCCESS BANNER IF JUST CREATED ── */}
      {successBill && (
        <div className="content-card" style={{
          borderLeft: '4px solid var(--accent-success)',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(16, 185, 129, 0.08)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'rgba(16, 185, 129, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-success)'
            }}>
              <CheckCircle2 size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Purchase Bill #{successBill.vchNo} Inwarded!
                </h4>
                <span className="badge badge-success">Saved to Busy Database &amp; WebImport Queue</span>
              </div>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Supplier: <strong>{successBill.partyName}</strong> &bull; Vendor Inv: <strong>#{successBill.billNo}</strong> &bull; Total: <strong>₹{Number(successBill.totalAmt).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong> ({successBill.itemCount} items)
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSuccessBill(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── FORM CONTAINER ── */}
      <div className="content-card" style={{ padding: '1.5rem' }}>
        
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.5rem',
          borderBottom: 'var(--border-subtle)',
          paddingBottom: '1rem'
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Truck size={20} color="var(--accent-warning)" />
              Purchase Bill Entry (Vendor Inward)
            </h3>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Inward vendor materials and stock into BUSY ERP using saved master items (Creates native &lt;VOUCHER TYPE="PURCHASE"&gt; in BDS database)
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem' }}>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setSelectedParty(null);
                setPartySearch('');
                setSupplierBillNo('');
                setMobileNo('');
                setNarration('');
                setBillLines([{ id: Date.now(), itemCode: '', name: '', batchNo: '', expiryDate: '', qty: 1, price: 0, mrp: 0, unit: 'PCS', hsnCode: '' }]);
              }}
            >
              <RotateCcw size={14} style={{ marginRight: 4 }} />
              Reset
            </button>
          </div>
        </div>

        {/* ── SECTION 1: SUPPLIER & BILL HEADER ── */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
          background: 'var(--bg-secondary)',
          padding: '1.15rem',
          borderRadius: 'var(--radius-md)',
          border: 'var(--border-subtle)'
        }}>
          
          {/* Supplier Picker */}
          <div style={{ position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <label style={{ margin: 0, fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Supplier / Vendor *
              </label>
              <button
                type="button"
                onClick={() => setShowAddSupplierModal(true)}
                className="btn btn-secondary btn-sm"
                style={{
                  fontSize: '0.7rem',
                  padding: '0.15rem 0.45rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                  color: '#ec4899',
                  borderColor: 'rgba(236, 72, 153, 0.4)'
                }}
                title="Create a new vendor master in Busy BDS"
              >
                <UserPlus size={11} /> + New Supplier
              </button>
            </div>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                placeholder="Type supplier name or GSTIN..."
                value={partySearch}
                onFocus={() => setShowPartyDropdown(true)}
                onChange={(e) => {
                  setPartySearch(e.target.value);
                  setSelectedParty(null);
                  setShowPartyDropdown(true);
                }}
                className="input"
                style={{ width: '100%', paddingRight: '2rem' }}
              />
              <ChevronDown 
                size={14} 
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)', pointerEvents: 'none' }} 
              />
            </div>

            {/* Dropdown Menu */}
            {showPartyDropdown && (
              <div style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                zIndex: 100,
                background: 'var(--bg-elevated)',
                border: 'var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                boxShadow: 'var(--shadow-lg)',
                maxHeight: '220px',
                overflowY: 'auto',
                marginTop: '0.25rem'
              }}>
                {filteredParties.length === 0 ? (
                  <div style={{ padding: '0.75rem', fontSize: '0.8rem', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                    No supplier found. Press enter to use "{partySearch}".
                  </div>
                ) : (
                  filteredParties.map(p => (
                    <div
                      key={p.id || p.masterCode}
                      onClick={() => handleSelectParty(p)}
                      style={{
                        padding: '0.55rem 0.85rem',
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        borderBottom: '1px solid rgba(255,255,255,0.04)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-hover)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{p.name}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          {p.parentGrp || 'Sundry Creditor'} &bull; {p.mobileNo || p.gstNo || p.city || 'No contact'}
                        </div>
                      </div>
                      {p.gstNo && (
                        <span className="badge badge-neutral" style={{ fontSize: '0.68rem' }}>
                          GST: {p.gstNo.slice(0, 10)}...
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Supplier Bill / Inv Number */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Supplier Invoice / Bill No *
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                placeholder="e.g. INV-9041, VEND/2026/01"
                value={supplierBillNo}
                onChange={(e) => setSupplierBillNo(e.target.value)}
                className="input"
                style={{ width: '100%', fontWeight: 600 }}
              />
            </div>
          </div>

          {/* Supplier Bill Date */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Supplier Bill Date
            </label>
            <input
              type="date"
              value={supplierBillDate}
              onChange={(e) => setSupplierBillDate(e.target.value)}
              className="input"
              style={{ width: '100%' }}
            />
          </div>

          {/* Voucher Entry Date */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Entry Date (BUSY Posting)
            </label>
            <input
              type="date"
              value={voucherDate}
              onChange={(e) => setVoucherDate(e.target.value)}
              className="input"
              style={{ width: '100%' }}
            />
          </div>

        </div>

        {/* ── SECTION 2: LINE ITEMS TABLE ── */}
        <div style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
            <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Inward Material &amp; Items ({billLines.length})
            </h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <button
                type="button"
                onClick={() => setShowAddItemModal(true)}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 4, color: '#2dd4bf', borderColor: 'rgba(20, 184, 166, 0.4)' }}
                title="Create new item master directly in Busy BDS"
              >
                <Plus size={12} /> + Master Item
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddLine}
              >
                <Plus size={14} style={{ marginRight: 4 }} />
                Add Item Row
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto', border: 'var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
            <table className="page-table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th style={{ width: '4%' }}>#</th>
                  <th style={{ width: '36%' }}>Item (Saved in BUSY Master Only) *</th>
                  <th style={{ width: '14%' }}>Batch #</th>
                  <th style={{ width: '14%' }}>Expiry Date</th>
                  <th style={{ width: '11%' }}>Qty Inward</th>
                  <th style={{ width: '11%' }}>Purc Rate (₹)</th>
                  <th style={{ width: '8%', textAlign: 'right' }}>Total (₹)</th>
                  <th style={{ width: '2%', textAlign: 'center' }}></th>
                </tr>
              </thead>
              <tbody>
                {billLines.map((line, index) => {
                  const lineTotal = (parseFloat(line.qty) || 0) * (parseFloat(line.price) || 0);
                  const selectedMaster = items.find(i => String(i.itemCode) === String(line.itemCode));

                  return (
                    <tr key={line.id}>
                      <td style={{ textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                        {index + 1}
                      </td>

                      {/* Item Select: ONLY already saved master items */}
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                          <select
                            className="input"
                            style={{ 
                              fontSize: '0.84rem', 
                              padding: '0.45rem 0.6rem',
                              fontWeight: line.itemCode ? 600 : 400,
                              borderColor: !line.itemCode ? 'rgba(239, 68, 68, 0.4)' : undefined
                            }}
                            value={line.itemCode || ''}
                            onChange={(e) => handleLineItemSelect(line.id, e.target.value)}
                          >
                            <option value="">-- Choose Already Saved Master Item --</option>
                            {items.map(it => (
                              <option key={it.itemCode} value={it.itemCode}>
                                {it.name} {it.parentGrp ? `(${it.parentGrp})` : ''} - Purc: ₹{it.purchasePrice || it.salePrice || 0}
                              </option>
                            ))}
                          </select>

                          {selectedMaster ? (
                            <div style={{ 
                              fontSize: '0.73rem', 
                              color: 'var(--text-tertiary)', 
                              display: 'flex', 
                              alignItems: 'center', 
                              gap: '0.5rem',
                              flexWrap: 'wrap'
                            }}>
                              <span className="badge badge-neutral" style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem' }}>
                                {selectedMaster.parentGrp || 'General'}
                              </span>
                              <span>
                                Stock: <strong style={{ color: 'var(--text-secondary)' }}>{getItemStock(selectedMaster).toLocaleString()} {selectedMaster.unit || 'PCS'}</strong>
                              </span>
                              {selectedMaster.mrp ? (
                                <span>&bull; MRP: ₹{selectedMaster.mrp}</span>
                              ) : null}
                            </div>
                          ) : (
                            <div style={{ fontSize: '0.72rem', color: 'var(--accent-warning)' }}>
                              * Select an existing item from BUSY database (custom items cannot be created here)
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Batch # */}
                      <td>
                        <input
                          type="text"
                          placeholder="Batch #"
                          value={line.batchNo || ''}
                          onChange={(e) => handleLineChange(line.id, 'batchNo', e.target.value)}
                          className="input"
                          style={{ fontSize: '0.82rem', fontFamily: 'monospace', padding: '0.45rem 0.6rem', width: '100%' }}
                        />
                      </td>

                      {/* Expiry Date */}
                      <td>
                        <input
                          type="date"
                          value={line.expiryDate || ''}
                          onChange={(e) => handleLineChange(line.id, 'expiryDate', e.target.value)}
                          className="input"
                          style={{ fontSize: '0.82rem', padding: '0.45rem 0.5rem', width: '100%' }}
                        />
                      </td>

                      {/* Quantity */}
                      <td>
                        <input
                          type="number"
                          step="any"
                          min="0.001"
                          placeholder="Qty"
                          value={line.qty}
                          onChange={(e) => handleLineChange(line.id, 'qty', e.target.value)}
                          className="input"
                          style={{ fontSize: '0.85rem', fontWeight: 600, padding: '0.45rem 0.6rem', width: '100%' }}
                        />
                      </td>

                      {/* Purchase Rate */}
                      <td>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Rate (₹)"
                          value={line.price}
                          onChange={(e) => handleLineChange(line.id, 'price', e.target.value)}
                          className="input"
                          style={{ fontSize: '0.85rem', fontWeight: 600, padding: '0.45rem 0.6rem', width: '100%' }}
                        />
                      </td>

                      {/* Row Total */}
                      <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                        ₹{lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>

                      {/* Remove Row */}
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleRemoveLine(line.id)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--accent-danger)',
                            cursor: 'pointer',
                            padding: '0.25rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                          title="Remove item"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── SECTION 3: FOOTER TOTALS & SUBMISSION ── */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1.5rem',
          alignItems: 'end',
          background: 'var(--bg-secondary)',
          padding: '1.25rem',
          borderRadius: 'var(--radius-md)',
          border: 'var(--border-subtle)'
        }}>
          
          {/* Left: Narration & Additional Notes */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Voucher Narration / Remarks
            </label>
            <textarea
              rows={3}
              placeholder="e.g. Received via Vehicle # MH-12-AB-1234, GR # 9812..."
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              className="input"
              style={{ width: '100%', resize: 'vertical', fontSize: '0.82rem' }}
            />
          </div>

          {/* Right: Calculations & Submit */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              <span>Total Inward Quantity:</span>
              <strong style={{ color: 'var(--text-primary)' }}>{totalQuantity.toLocaleString()} Units</strong>
            </div>

            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingTop: '0.5rem',
              borderTop: 'var(--border-subtle)'
            }}>
              <span style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Total Inward Bill Amount:
              </span>
              <span style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--accent-warning)' }}>
                ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSubmit}
              disabled={saving}
              style={{
                width: '100%',
                padding: '0.75rem',
                fontSize: '0.95rem',
                fontWeight: 700,
                marginTop: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem'
              }}
            >
              {saving ? (
                <>
                  <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                  Posting to BUSY ERP...
                </>
              ) : (
                <>
                  <Truck size={17} />
                  Record Purchase Bill &amp; Push to BUSY
                </>
              )}
            </button>
          </div>

        </div>

      </div>

      {/* ── QUICK ADD SUPPLIER / VENDOR MODAL ── */}
      <QuickAddPartyModal
        isOpen={showAddSupplierModal}
        onClose={() => setShowAddSupplierModal(false)}
        defaultGroup="Sundry Creditors"
        selectedCompany={selectedCompany}
        onPartyCreated={(newParty) => {
          setSelectedParty(newParty);
          setPartySearch(newParty.name);
          if (newParty.mobileNo) setMobileNo(newParty.mobileNo);
          setShowAddSupplierModal(false);
        }}
      />

      {/* ── QUICK ADD ITEM MASTER MODAL ── */}
      <QuickAddItemModal
        isOpen={showAddItemModal}
        onClose={() => setShowAddItemModal(false)}
        selectedCompany={selectedCompany}
        onItemCreated={(newItem) => {
          setBillLines(prev => {
            const emptyIdx = prev.findIndex(l => !l.itemCode);
            const newRow = {
              id: Date.now(),
              itemCode: newItem.itemCode || newItem.code || '',
              name: newItem.name || '',
              batchNo: newItem.batchNo || '',
              expiryDate: newItem.expiryDate || '',
              qty: 1,
              price: parseFloat(newItem.purchasePrice) || 0,
              mrp: parseFloat(newItem.mrp) || 0,
              unit: newItem.mainUnit || 'PCS',
              hsnCode: newItem.hsnCode || ''
            };
            if (emptyIdx >= 0) {
              const copy = [...prev];
              copy[emptyIdx] = { ...copy[emptyIdx], ...newRow, id: copy[emptyIdx].id };
              return copy;
            }
            return [...prev, newRow];
          });
          setShowAddItemModal(false);
        }}
      />

    </div>
  );
}

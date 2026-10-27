import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { 
  X, Plus, Package, Tag, DollarSign, 
  Layers, CheckCircle2, AlertCircle, RefreshCw,
  Hash, Box, ShieldCheck, Scale
} from 'lucide-react';

export default function QuickAddItemModal({
  isOpen,
  onClose,
  onItemCreated,
  selectedCompany
}) {
  const [form, setForm] = useState({
    name: '',
    printName: '',
    itemCode: '',
    parentGrp: 'General',
    hsnCode: '',
    taxCategory: 'GST 18%',
    mainUnit: 'PCS',
    salePrice: '',
    purchasePrice: '',
    mrp: '',
    openingStock: '0',
    batchNo: '',
    expiryDate: ''
  });

  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!form.name.trim()) {
      toast.error('Item name is required');
      return;
    }

    setSaving(true);
    const toastId = toast.loading(`Creating item "${form.name.trim().toUpperCase()}" in Busy BDS...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const sPrice = parseFloat(form.salePrice) || 0;
      const pPrice = parseFloat(form.purchasePrice) || 0;
      const mrpVal = parseFloat(form.mrp) || sPrice;

      const payload = {
        name: form.name.trim().toUpperCase(),
        printName: (form.printName || form.name).trim().toUpperCase(),
        itemCode: form.itemCode.trim().toUpperCase() || undefined,
        parentGrp: form.parentGrp.trim().toUpperCase(),
        hsnCode: form.hsnCode.trim(),
        taxCategory: form.taxCategory,
        mainUnit: form.mainUnit,
        salePrice: sPrice,
        purchasePrice: pPrice,
        mrp: mrpVal,
        openingStock: parseFloat(form.openingStock) || 0,
        batchNo: form.batchNo.trim(),
        expiryDate: form.expiryDate || undefined,
        companyCode: compCode,
        companyId: selectedCompany?.id
      };

      const res = await fetch('/api/busy-web/item/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Company-Id': selectedCompany?.id || '',
          'X-Company-Code': compCode
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to create item in BUSY BDS');
      }

      toast.success(data.message || `Item "${payload.name}" created in BUSY BDS!`, { id: toastId });

      const createdItem = data.item || {
        itemCode: data.itemCode || payload.itemCode || String(Date.now()).slice(-5),
        name: payload.name,
        printName: payload.printName,
        parentGrp: payload.parentGrp,
        hsnCode: payload.hsnCode,
        unit: payload.mainUnit,
        salePrice: payload.salePrice,
        purchasePrice: payload.purchasePrice,
        mrp: payload.mrp,
        closingStock: payload.openingStock,
        batches: payload.batchNo ? [{ batchNumber: payload.batchNo, closingStock: payload.openingStock }] : []
      };

      if (onItemCreated) {
        onItemCreated(createdItem);
      }

      onClose();
    } catch (err) {
      toast.error(err.message || 'Error creating item', { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div 
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem'
      }}
      onClick={onClose}
    >
      <div 
        className="content-card"
        style={{
          width: '100%',
          maxWidth: 620,
          background: 'var(--bg-elevated, #1e293b)',
          border: '1px solid var(--border-subtle, #334155)',
          borderRadius: 'var(--radius-lg, 12px)',
          overflow: 'hidden',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.6)',
          display: 'flex',
          flexDirection: 'column'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '1rem 1.25rem',
          borderBottom: '1px solid var(--border-subtle, #334155)',
          background: 'var(--bg-secondary, #0f172a)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: 36,
              height: 36,
              borderRadius: 'var(--radius-md, 8px)',
              background: 'rgba(20, 184, 166, 0.15)',
              color: '#2dd4bf',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Package size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Quick Create Item Master
              </h3>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Direct Master1 Inventory Sync &bull; Price List &amp; Batch Ready
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm"
            style={{ padding: '0.35rem', color: 'var(--text-tertiary)' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem', overflowY: 'auto', maxHeight: '78vh' }}>
          
          {/* Row 1: Name & Item Code */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Item Name *
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="e.g. DETTOL ANTISEPTIC 100ML"
                value={form.name}
                onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value.toUpperCase() }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem', fontWeight: 600 }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Item Code / Barcode (Optional)
              </label>
              <input
                type="text"
                placeholder="Auto if empty"
                value={form.itemCode}
                onChange={(e) => setForm(prev => ({ ...prev, itemCode: e.target.value.toUpperCase() }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem', fontFamily: 'monospace' }}
              />
            </div>
          </div>

          {/* Row 2: Group, HSN, Tax Category */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Parent Group *
              </label>
              <input
                type="text"
                placeholder="e.g. Agrochemicals, General"
                value={form.parentGrp}
                onChange={(e) => setForm(prev => ({ ...prev, parentGrp: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                HSN Code
              </label>
              <input
                type="text"
                placeholder="e.g. 380891"
                value={form.hsnCode}
                onChange={(e) => setForm(prev => ({ ...prev, hsnCode: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem', fontFamily: 'monospace' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Main Unit *
              </label>
              <select
                value={form.mainUnit}
                onChange={(e) => setForm(prev => ({ ...prev, mainUnit: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem' }}
              >
                <option value="PCS">PCS (Pieces)</option>
                <option value="BOTTLE">BOTTLE</option>
                <option value="CASE">CASE / BOX</option>
                <option value="BAG">BAG</option>
                <option value="KG">KG (Kilogram)</option>
                <option value="LTR">LTR (Litre)</option>
                <option value="PKT">PKT (Packet)</option>
                <option value="DOZ">DOZ (Dozen)</option>
              </select>
            </div>
          </div>

          {/* Row 3: Pricing (Sale Price, Purchase Price, MRP) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Sale Price (₹) *
              </label>
              <input
                type="number"
                step="any"
                required
                placeholder="0.00"
                value={form.salePrice}
                onChange={(e) => setForm(prev => ({ ...prev, salePrice: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem', fontWeight: 700, color: 'var(--accent-primary)', fontFamily: 'monospace' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Purchase Price (₹)
              </label>
              <input
                type="number"
                step="any"
                placeholder="0.00"
                value={form.purchasePrice}
                onChange={(e) => setForm(prev => ({ ...prev, purchasePrice: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem', fontFamily: 'monospace' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                MRP (₹)
              </label>
              <input
                type="number"
                step="any"
                placeholder="0.00"
                value={form.mrp}
                onChange={(e) => setForm(prev => ({ ...prev, mrp: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem', fontFamily: 'monospace' }}
              />
            </div>
          </div>

          {/* Row 4: Initial Batch, Expiry & Stock */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Initial Batch # (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. B26001"
                value={form.batchNo}
                onChange={(e) => setForm(prev => ({ ...prev, batchNo: e.target.value.toUpperCase() }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem', fontFamily: 'monospace' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Expiry Date (Optional)
              </label>
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm(prev => ({ ...prev, expiryDate: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Opening Stock Qty
              </label>
              <input
                type="number"
                step="any"
                placeholder="0"
                value={form.openingStock}
                onChange={(e) => setForm(prev => ({ ...prev, openingStock: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem', fontFamily: 'monospace' }}
              />
            </div>
          </div>

          {/* Modal Actions */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '0.65rem',
            marginTop: '0.5rem',
            paddingTop: '0.85rem',
            borderTop: '1px solid var(--border-subtle, #334155)'
          }}>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="btn btn-secondary btn-sm"
              style={{ padding: '0.5rem 1rem' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !form.name.trim()}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.5rem 1.25rem', fontWeight: 700 }}
            >
              {saving ? <RefreshCw size={14} className="animate-spin" /> : <Package size={14} />}
              <span>{saving ? 'Creating in Busy BDS...' : 'Create Item in BDS'}</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}


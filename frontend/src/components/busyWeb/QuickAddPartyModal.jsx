import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { 
  X, UserPlus, Building2, Phone, MapPin, 
  CreditCard, ShieldCheck, CheckCircle2, AlertCircle, 
  RefreshCw, IndianRupee, Search
} from 'lucide-react';

export default function QuickAddPartyModal({
  isOpen,
  onClose,
  onPartyCreated,
  defaultGroup = 'Sundry Debtors',
  selectedCompany
}) {
  const [form, setForm] = useState({
    name: '',
    printName: '',
    parentGrp: defaultGroup,
    mobileNo: '',
    gstNo: '',
    panNo: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    openingBal: '0',
    balType: 'DR', // 'DR' | 'CR'
    creditLimit: '',
    creditDays: '30'
  });

  const [gstValidation, setGstValidation] = useState({
    checked: false,
    valid: null,
    stateName: '',
    pan: '',
    message: ''
  });

  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const handleValidateGst = async (gstin) => {
    const raw = (gstin || form.gstNo || '').trim().toUpperCase();
    if (!raw || raw.length < 15) {
      toast.error('Enter a valid 15-character GSTIN');
      return;
    }

    try {
      const res = await fetch(`/api/busy-web/gst-lookup/${encodeURIComponent(raw)}`);
      const data = await res.json();
      if (data && data.success) {
        setGstValidation({
          checked: true,
          valid: data.valid,
          stateName: data.stateName,
          pan: data.pan,
          message: data.message
        });

        if (data.valid) {
          toast.success(`Valid GSTIN: ${data.stateName} (${data.pan})`);
          setForm(prev => ({
            ...prev,
            panNo: prev.panNo || data.pan,
            state: prev.state || data.stateName
          }));
        } else {
          toast.error(data.message || 'Invalid GSTIN');
        }
      }
    } catch (_) {}
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!form.name.trim()) {
      toast.error('Party name is required');
      return;
    }

    setSaving(true);
    const toastId = toast.loading(`Creating "${form.name.trim().toUpperCase()}" in Busy BDS...`);

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const compCode = selectedCompany?.companyCode || selectedCompany?.code || 'COMP0001';

      const numBal = parseFloat(form.openingBal) || 0;
      const finalBal = form.balType === 'CR' ? -Math.abs(numBal) : Math.abs(numBal);

      const payload = {
        name: form.name.trim().toUpperCase(),
        printName: (form.printName || form.name).trim().toUpperCase(),
        parentGrp: form.parentGrp,
        mobileNo: form.mobileNo.trim(),
        gstNo: form.gstNo.trim().toUpperCase(),
        panNo: form.panNo.trim().toUpperCase(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        openingBal: finalBal,
        creditLimit: parseFloat(form.creditLimit) || 0,
        creditDays: parseInt(form.creditDays, 10) || 30,
        companyCode: compCode,
        companyId: selectedCompany?.id
      };

      const res = await fetch('/api/busy-web/account/create', {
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
        throw new Error(data.error || 'Failed to create party in BUSY');
      }

      toast.success(data.message || `Party "${payload.name}" created in BUSY BDS!`, { id: toastId });

      // Created account object
      const createdAccount = data.account || {
        masterCode: data.masterCode || String(Date.now()).slice(-5),
        name: payload.name,
        printName: payload.printName,
        parentGrp: payload.parentGrp,
        mobileNo: payload.mobileNo,
        gstNo: payload.gstNo,
        address: payload.address,
        openingBal: payload.openingBal,
        creditDays: payload.creditDays,
        creditLimit: payload.creditLimit
      };

      if (onPartyCreated) {
        onPartyCreated(createdAccount);
      }

      onClose();
    } catch (err) {
      toast.error(err.message || 'Error creating party', { id: toastId });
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
              background: 'rgba(99, 102, 241, 0.15)',
              color: '#818cf8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <UserPlus size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Quick Create Party Master
              </h3>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Direct BDS Database Master1 Creation &bull; Live Ledger Assignment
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
          
          {/* Row 1: Name & Group */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Party / Account Name *
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="e.g. RAMESH TRADERS"
                value={form.name}
                onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value.toUpperCase() }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem', fontWeight: 600 }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Account Group *
              </label>
              <select
                value={form.parentGrp}
                onChange={(e) => setForm(prev => ({ ...prev, parentGrp: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem' }}
              >
                <option value="Sundry Debtors">Sundry Debtors (Customer)</option>
                <option value="Sundry Creditors">Sundry Creditors (Supplier)</option>
                <option value="Farmer">Farmer (Retail Customer)</option>
                <option value="Retailer">Retailer / Dealer</option>
                <option value="Cash-in-hand">Cash Account</option>
                <option value="Bank Accounts">Bank Account</option>
              </select>
            </div>
          </div>

          {/* Row 2: Mobile & GSTIN */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Mobile Number
              </label>
              <div style={{ position: 'relative' }}>
                <Phone size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="tel"
                  placeholder="10-digit mobile"
                  value={form.mobileNo}
                  onChange={(e) => setForm(prev => ({ ...prev, mobileNo: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                  className="input"
                  style={{ width: '100%', paddingLeft: '1.9rem', fontSize: '0.85rem' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                GSTIN (Optional)
              </label>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <input
                  type="text"
                  maxLength={15}
                  placeholder="27AAAAA0000A1Z5"
                  value={form.gstNo}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase();
                    setForm(prev => ({ ...prev, gstNo: val }));
                    if (val.length === 15) handleValidateGst(val);
                  }}
                  className="input"
                  style={{ flex: 1, fontFamily: 'monospace', fontSize: '0.82rem' }}
                />
                <button
                  type="button"
                  onClick={() => handleValidateGst()}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '0 0.6rem', fontSize: '0.72rem' }}
                  title="Verify GSTIN with Tax Registry"
                >
                  Verify
                </button>
              </div>
            </div>
          </div>

          {/* GST Verification Status Pill */}
          {gstValidation.checked && (
            <div style={{
              padding: '0.45rem 0.75rem',
              borderRadius: 'var(--radius-md, 6px)',
              background: gstValidation.valid ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
              border: `1px solid ${gstValidation.valid ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
              fontSize: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              color: gstValidation.valid ? '#34d399' : '#f87171'
            }}>
              {gstValidation.valid ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
              <span>{gstValidation.message || (gstValidation.valid ? `State: ${gstValidation.stateName} | PAN: ${gstValidation.pan}` : 'Invalid GSTIN')}</span>
            </div>
          )}

          {/* Row 3: Address & City */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Billing / Street Address
              </label>
              <div style={{ position: 'relative' }}>
                <MapPin size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  placeholder="Shop / House No, Street..."
                  value={form.address}
                  onChange={(e) => setForm(prev => ({ ...prev, address: e.target.value }))}
                  className="input"
                  style={{ width: '100%', paddingLeft: '1.9rem', fontSize: '0.85rem' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                City / Town
              </label>
              <input
                type="text"
                placeholder="e.g. Nagpur"
                value={form.city}
                onChange={(e) => setForm(prev => ({ ...prev, city: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem' }}
              />
            </div>
          </div>

          {/* Row 4: Opening Balance & Credit Terms */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Opening Balance (₹)
              </label>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <input
                  type="number"
                  step="any"
                  placeholder="0.00"
                  value={form.openingBal}
                  onChange={(e) => setForm(prev => ({ ...prev, openingBal: e.target.value }))}
                  className="input"
                  style={{ flex: 1, fontSize: '0.85rem', fontFamily: 'monospace' }}
                />
                <select
                  value={form.balType}
                  onChange={(e) => setForm(prev => ({ ...prev, balType: e.target.value }))}
                  className="input"
                  style={{ width: 65, fontSize: '0.8rem', fontWeight: 700 }}
                >
                  <option value="DR">Dr</option>
                  <option value="CR">Cr</option>
                </select>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Credit Limit (₹)
              </label>
              <input
                type="number"
                step="any"
                placeholder="e.g. 50000"
                value={form.creditLimit}
                onChange={(e) => setForm(prev => ({ ...prev, creditLimit: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Credit Days
              </label>
              <input
                type="number"
                placeholder="30"
                value={form.creditDays}
                onChange={(e) => setForm(prev => ({ ...prev, creditDays: e.target.value }))}
                className="input"
                style={{ width: '100%', fontSize: '0.85rem' }}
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
              {saving ? <RefreshCw size={14} className="animate-spin" /> : <UserPlus size={14} />}
              <span>{saving ? 'Creating in Busy BDS...' : 'Create Party in BDS'}</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}


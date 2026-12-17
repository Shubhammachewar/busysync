/* eslint-disable react/prop-types */
import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, Plus, Trash2, CheckCircle2, AlertCircle, Save, RotateCcw, 
  HelpCircle, Search, ArrowRightLeft, ShieldCheck, Sparkles, Building2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';

export default function JournalVoucherEntry({ onVoucherSaved, onCancel }) {
  const { selectedCompany } = useAuth();
  const companyCode = selectedCompany?.companyCode || selectedCompany?.code || '';

  // Accounts List
  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);

  // Form State
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vchNo, setVchNo] = useState('');
  const [refNo, setRefNo] = useState('');
  const [narration, setNarration] = useState('');
  const [saving, setSaving] = useState(false);
  const [successBanner, setSuccessBanner] = useState(null);

  // Journal Grid Entries (default 2 rows: 1 Dr and 1 Cr)
  const [entries, setEntries] = useState([
    { id: 1, drCr: 'DR', accountCode: '', accountName: '', amount: '', narration: '' },
    { id: 2, drCr: 'CR', accountCode: '', accountName: '', amount: '', narration: '' }
  ]);

  // Fetch Accounts
  const fetchAccounts = async () => {
    setLoadingAccounts(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const res = await fetch(`/api/busy-web/accounts?companyCode=${companyCode}`, {
        headers: { 'Authorization': `Bearer ${token}`, 'x-company-code': companyCode }
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.accounts)) {
        setAccounts(data.accounts);
      }
    } catch (_) {} finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, [companyCode]);

  // Calculate totals
  const totalDr = entries.reduce((sum, e) => sum + (e.drCr === 'DR' ? (parseFloat(e.amount) || 0) : 0), 0);
  const totalCr = entries.reduce((sum, e) => sum + (e.drCr === 'CR' ? (parseFloat(e.amount) || 0) : 0), 0);
  const diff = Math.abs(totalDr - totalCr);
  const isBalanced = totalDr > 0 && diff < 0.05;

  // Add row
  const handleAddRow = () => {
    const nextDrCr = totalDr > totalCr ? 'CR' : 'DR';
    const nextAmt = diff > 0 ? diff.toFixed(2) : '';
    setEntries(prev => [
      ...prev,
      {
        id: Date.now(),
        drCr: nextDrCr,
        accountCode: '',
        accountName: '',
        amount: nextAmt,
        narration: ''
      }
    ]);
  };

  // Remove row
  const handleRemoveRow = (idx) => {
    if (entries.length <= 2) {
      toast.error('Journal voucher requires at least two rows');
      return;
    }
    setEntries(prev => prev.filter((_, i) => i !== idx));
  };

  // Update entry field
  const handleUpdateRow = (idx, field, value) => {
    setEntries(prev => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], [field]: value };
      if (field === 'accountCode') {
        const matched = accounts.find(a => String(a.masterCode) === String(value) || String(a.id) === String(value));
        if (matched) {
          updated[idx].accountName = matched.name || matched.printName || '';
        }
      }
      return updated;
    });
  };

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

  // Submit Journal Voucher to BDS
  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    if (!isBalanced) {
      toast.error(`Journal is unbalanced! Total Debits (₹${totalDr.toFixed(2)}) must equal Total Credits (₹${totalCr.toFixed(2)})`);
      return;
    }

    const invalidRow = entries.find(e => !e.accountCode || !(parseFloat(e.amount) > 0));
    if (invalidRow) {
      toast.error('Please specify a valid Account and Amount for every entry line');
      return;
    }

    setSaving(true);
    const toastId = toast.loading('Posting Journal Voucher to BUSY BDS...');

    try {
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const payload = {
        date,
        vchNo: vchNo.trim() || undefined,
        refNo: refNo.trim() || undefined,
        narration: narration.trim() || 'Journal Adjustment Entry',
        companyCode,
        entries: entries.map(e => ({
          accountCode: e.accountCode,
          accountName: e.accountName,
          drCr: e.drCr,
          amount: parseFloat(e.amount),
          narration: e.narration
        }))
      };

      const res = await fetch('/api/busy-web/voucher/journal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-company-code': companyCode
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data.success) {
        toast.success(`Journal Voucher #${data.vchNo} posted to BDS!`, { id: toastId });
        setSuccessBanner({
          vchNo: data.vchNo,
          vchCode: data.vchCode,
          totalAmt: data.totalAmt
        });
        // Reset form
        setEntries([
          { id: 1, drCr: 'DR', accountCode: '', accountName: '', amount: '', narration: '' },
          { id: 2, drCr: 'CR', accountCode: '', accountName: '', amount: '', narration: '' }
        ]);
        setVchNo('');
        setRefNo('');
        setNarration('');
        if (typeof onVoucherSaved === 'function') onVoucherSaved(data);
      } else {
        toast.error(data.error || 'Failed to save Journal Voucher', { id: toastId });
      }
    } catch (err) {
      toast.error(err.message, { id: toastId });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ── HEADER ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
        <div>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ArrowRightLeft size={18} color="var(--accent-primary)" />
            Journal Voucher (General Dr / Cr Entry)
          </h2>
          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
            Post general journal adjustments, depreciation, provisions, and inter-account transfers directly to BUSY BDS Tran1 & Tran2 (VchType 15).
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.72rem', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', padding: '0.25rem 0.6rem', borderRadius: '4px', fontWeight: 700 }}>
            VchType: 15 (Journal)
          </span>
          <span style={{ fontSize: '0.72rem', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', padding: '0.25rem 0.6rem', borderRadius: '4px', fontWeight: 700 }}>
            ⚡ Direct BDS
          </span>
        </div>
      </div>

      {/* ── SUCCESS BANNER ── */}
      {successBanner && (
        <div style={{ background: 'rgba(16, 185, 129, 0.12)', border: '1px solid #10b981', padding: '0.75rem 1rem', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <CheckCircle2 size={18} color="#10b981" />
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#10b981' }}>
              Successfully created Journal Voucher #{successBanner.vchNo} in BUSY BDS! Total ₹{successBanner.totalAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <button 
            type="button" 
            onClick={() => setSuccessBanner(null)} 
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.75rem' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ── TOP FORM FIELDS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
        <div>
          <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
            Voucher Date *
          </label>
          <input
            type="date"
            className="form-control form-control-sm"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>

        <div>
          <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
            Voucher No (Optional)
          </label>
          <input
            type="text"
            className="form-control form-control-sm"
            placeholder="Auto JRN-0001"
            value={vchNo}
            onChange={(e) => setVchNo(e.target.value)}
          />
        </div>

        <div>
          <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
            Reference / Bill No
          </label>
          <input
            type="text"
            className="form-control form-control-sm"
            placeholder="e.g. ADJ/2026/01"
            value={refNo}
            onChange={(e) => setRefNo(e.target.value)}
          />
        </div>
      </div>

      {/* ── JOURNAL ENTRIES GRID ── */}
      <div style={{ border: '1px solid var(--border-subtle)', borderRadius: '8px', overflowX: 'auto', width: '100%' }}>
        <table className="table" style={{ margin: 0, fontSize: '0.82rem', minWidth: '780px' }}>
          <thead>
            <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}>
              <th style={{ width: '80px', padding: '0.6rem 0.75rem' }}>Dr / Cr</th>
              <th style={{ minWidth: '240px', padding: '0.6rem 0.75rem' }}>Account Head *</th>
              <th style={{ width: '140px', textAlign: 'right', padding: '0.6rem 0.75rem' }}>Debit (₹)</th>
              <th style={{ width: '140px', textAlign: 'right', padding: '0.6rem 0.75rem' }}>Credit (₹)</th>
              <th style={{ minWidth: '180px', padding: '0.6rem 0.75rem' }}>Line Narration</th>
              <th style={{ width: '50px', textAlign: 'center', padding: '0.6rem 0.75rem' }}></th>
            </tr>
          </thead>
          <tbody>
            {entries.map((row, idx) => {
              const isDr = row.drCr === 'DR';
              return (
                <tr key={row.id || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  
                  {/* Dr / Cr Selector */}
                  <td style={{ padding: '0.5rem 0.75rem' }}>
                    <button
                      type="button"
                      onClick={() => handleUpdateRow(idx, 'drCr', isDr ? 'CR' : 'DR')}
                      style={{
                        padding: '0.25rem 0.5rem',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        borderRadius: '4px',
                        border: 'none',
                        cursor: 'pointer',
                        width: '100%',
                        background: isDr ? '#3b82f6' : '#10b981',
                        color: '#fff'
                      }}
                      title="Click to toggle Debit / Credit"
                    >
                      {row.drCr}
                    </button>
                  </td>

                  {/* Account Head Dropdown */}
                  <td style={{ padding: '0.5rem 0.75rem' }}>
                    <select
                      className="form-control form-control-sm"
                      value={row.accountCode}
                      onChange={(e) => handleUpdateRow(idx, 'accountCode', e.target.value)}
                      style={{ fontWeight: 600 }}
                    >
                      <option value="">Select Ledger Account...</option>
                      {accounts.map(acc => (
                        <option key={acc.masterCode || acc.id} value={acc.masterCode || acc.id}>
                          {acc.name} ({acc.parentGrp || 'General'})
                        </option>
                      ))}
                    </select>
                  </td>

                  {/* Debit Input */}
                  <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>
                    {isDr ? (
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="form-control form-control-sm text-end"
                        placeholder="0.00"
                        value={row.amount}
                        onChange={(e) => handleUpdateRow(idx, 'amount', e.target.value)}
                        style={{ fontWeight: 700 }}
                      />
                    ) : (
                      <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>—</span>
                    )}
                  </td>

                  {/* Credit Input */}
                  <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>
                    {!isDr ? (
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="form-control form-control-sm text-end"
                        placeholder="0.00"
                        value={row.amount}
                        onChange={(e) => handleUpdateRow(idx, 'amount', e.target.value)}
                        style={{ fontWeight: 700 }}
                      />
                    ) : (
                      <span style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>—</span>
                    )}
                  </td>

                  {/* Line Narration */}
                  <td style={{ padding: '0.5rem 0.75rem' }}>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Optional narration..."
                      value={row.narration}
                      onChange={(e) => handleUpdateRow(idx, 'narration', e.target.value)}
                    />
                  </td>

                  {/* Remove Button */}
                  <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      className="btn btn-ghost btn-sm text-danger"
                      title="Delete Row (F9)"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>

                </tr>
              );
            })}
          </tbody>

          {/* Grid Footer with Totals & Balance Check */}
          <tfoot>
            <tr style={{ background: 'var(--bg-secondary)', fontWeight: 800 }}>
              <td colSpan={2} style={{ padding: '0.75rem', textAlign: 'right' }}>
                Totals:
              </td>
              <td style={{ padding: '0.75rem', textAlign: 'right', color: '#3b82f6' }}>
                ₹{totalDr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </td>
              <td style={{ padding: '0.75rem', textAlign: 'right', color: '#10b981' }}>
                ₹{totalCr.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </td>
              <td colSpan={2} style={{ padding: '0.75rem' }}>
                {isBalanced ? (
                  <span style={{ color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem' }}>
                    <CheckCircle2 size={15} /> Balanced
                  </span>
                ) : (
                  <span style={{ color: '#ef4444', display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem' }}>
                    <AlertCircle size={15} /> Diff: ₹{diff.toFixed(2)}
                  </span>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* ── ADD ROW BUTTON ── */}
      <div>
        <button
          type="button"
          onClick={handleAddRow}
          className="btn btn-secondary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem' }}
        >
          <Plus size={14} /> + Add Entry Row
        </button>
      </div>

      {/* ── MASTER NARRATION ── */}
      <div>
        <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
          Master Narration
        </label>
        <textarea
          rows={2}
          className="form-control form-control-sm"
          placeholder="Enter voucher explanation / narration..."
          value={narration}
          onChange={(e) => setNarration(e.target.value)}
        />
      </div>

      {/* ── ACTION BUTTONS ── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', padding: '0.15rem 0.4rem', borderRadius: '4px', fontWeight: 700 }}>
            F2
          </span>
          <span>Save Journal Voucher instantly from keyboard</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          {typeof onCancel === 'function' && (
            <button
              type="button"
              onClick={onCancel}
              className="btn btn-secondary btn-sm"
              disabled={saving}
            >
              Cancel
            </button>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving || !isBalanced}
            className="btn btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, minWidth: '160px', justifyContent: 'center' }}
          >
            {saving ? (
              <span>Posting to BDS...</span>
            ) : (
              <>
                <Save size={15} /> ⚡ Save to BUSY BDS [F2]
              </>
            )}
          </button>
        </div>
      </div>

    </div>
  );
}

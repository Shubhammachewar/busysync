import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { 
  Landmark, Plus, Trash2, Send, CheckCircle2, 
  Clock, ShieldCheck, Printer, Calculator 
} from 'lucide-react';

export default function GirviLedgerComponent() {
  const [pledges, setPledges] = useState([
    {
      id: 'GRV-2026-081',
      customerName: 'Rameshwar Patil',
      phone: '9822104455',
      date: '10-Aug-2026',
      items: 'Gold Necklace (22K) + 2 Bangles',
      grossWt: 38.5,
      netWt: 36.2,
      principal: 165000,
      monthlyRatePct: 1.5,
      monthsElapsed: 2,
      status: 'ACTIVE'
    },
    {
      id: 'GRV-2026-094',
      customerName: 'Sunita Bai Dongre',
      phone: '9421889912',
      date: '25-Aug-2026',
      items: 'Gold Chain (18K) + Gold Ring',
      grossWt: 16.2,
      netWt: 15.8,
      principal: 68000,
      monthlyRatePct: 1.5,
      monthsElapsed: 1.5,
      status: 'ACTIVE'
    }
  ]);

  const [form, setForm] = useState({
    customerName: '',
    phone: '',
    items: '',
    grossWt: '',
    netWt: '',
    principal: '',
    monthlyRatePct: '1.5'
  });

  const handleCreatePledge = () => {
    if (!form.customerName || !form.principal || !form.netWt) {
      toast.error('Please enter customer name, net weight, and loan principal amount.');
      return;
    }
    const newEntry = {
      id: `GRV-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      customerName: form.customerName,
      phone: form.phone || '—',
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      items: form.items || 'Gold Ornaments',
      grossWt: parseFloat(form.grossWt) || parseFloat(form.netWt),
      netWt: parseFloat(form.netWt),
      principal: Math.round(parseFloat(form.principal)),
      monthlyRatePct: parseFloat(form.monthlyRatePct) || 1.5,
      monthsElapsed: 0,
      status: 'ACTIVE'
    };
    setPledges(prev => [newEntry, ...prev]);
    setForm({ customerName: '', phone: '', items: '', grossWt: '', netWt: '', principal: '', monthlyRatePct: '1.5' });
    toast.success(`Girvi Pledge ${newEntry.id} registered successfully!`);
  };

  const handleShareReceiptWhatsApp = (p) => {
    const accruedInterest = Math.round(p.principal * (p.monthlyRatePct / 100) * (p.monthsElapsed || 1));
    const totalDue = p.principal + accruedInterest;
    const text = `🪙 *GIRVI / GOLD LOAN RECEIPT - ${p.id}*\n` +
      `───────────────────────────────\n` +
      `• Borrower: *${p.customerName}*\n` +
      `• Date: *${p.date}*\n` +
      `• Pledged Article: *${p.items}*\n` +
      `• Net Weight: *${p.netWt} gm*\n` +
      `• Loan Disbursed: *₹${p.principal.toLocaleString('en-IN')}*\n` +
      `• Monthly Interest: *${p.monthlyRatePct}% / month*\n` +
      `• Estimated Repayment: *₹${totalDue.toLocaleString('en-IN')}*\n` +
      `───────────────────────────────\n` +
      `State Money Lending Licence Regulated Receipt.`;
    navigator.clipboard.writeText(text);
    toast.success(`Pledge receipt for ${p.customerName} copied! Ready to share on WhatsApp.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Banner */}
      <div style={{
        padding: '1.25rem 1.5rem',
        borderRadius: '1rem',
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(217, 119, 6, 0.05) 100%)',
        border: '1.5px solid rgba(245, 158, 11, 0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ width: 44, height: 44, borderRadius: '0.75rem', background: 'rgba(245, 158, 11, 0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Landmark size={24} color="#f59e0b" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Girvi &amp; Gold Mortgage Loan Ledger
            </h3>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
              State Money Lending Act compliance, pawn broker pledge registry, interest accrual, and redemption receipts.
            </p>
          </div>
        </div>

        <span style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', borderRadius: '0.45rem', background: '#f59e0b', color: '#fff', fontWeight: 800 }}>
          {pledges.length} Active Pledges
        </span>
      </div>

      {/* New Pledge Form */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '1rem',
        padding: '1.25rem 1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem'
      }}>
        <span style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          + Register New Gold Pledge (Girvi Booking)
        </span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
          <input
            type="text"
            placeholder="Borrower Name *"
            value={form.customerName}
            onChange={(e) => setForm({ ...form, customerName: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <input
            type="text"
            placeholder="Phone Number"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <input
            type="text"
            placeholder="Article Description (e.g. 2 Gold Bangles)"
            value={form.items}
            onChange={(e) => setForm({ ...form, items: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <input
            type="number"
            step="0.001"
            placeholder="Net Weight (gm) *"
            value={form.netWt}
            onChange={(e) => setForm({ ...form, netWt: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <input
            type="number"
            placeholder="Loan Principal (₹) *"
            value={form.principal}
            onChange={(e) => setForm({ ...form, principal: e.target.value })}
            style={{ padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
          />
          <button
            type="button"
            onClick={handleCreatePledge}
            className="btn btn-primary"
            style={{ padding: '0.55rem 1rem', fontSize: '0.84rem', fontWeight: 800, background: '#f59e0b', border: 'none', color: '#fff' }}
          >
            Book Girvi Pledge
          </button>
        </div>
      </div>

      {/* Active Pledges Table */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '1rem',
        overflow: 'hidden'
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)', fontSize: '0.74rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.75rem 1rem' }}>Pledge ID</th>
                <th style={{ padding: '0.75rem 1rem' }}>Customer</th>
                <th style={{ padding: '0.75rem 1rem' }}>Article Pledged</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Net Wt</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Principal</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Rate / Mo</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Total Due</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {pledges.map((p) => {
                const interest = Math.round(p.principal * (p.monthlyRatePct / 100) * (p.monthsElapsed || 1));
                const totalDue = p.principal + interest;
                return (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 800, color: '#f59e0b' }}>{p.id}</td>
                    <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {p.customerName}
                      <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{p.phone}</span>
                    </td>
                    <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{p.items}</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700 }}>{p.netWt} gm</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 800, color: 'var(--text-primary)' }}>₹{p.principal.toLocaleString('en-IN')}</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', color: 'var(--text-tertiary)' }}>{p.monthlyRatePct}%</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 900, color: '#10b981' }}>₹{totalDue.toLocaleString('en-IN')}</td>
                    <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleShareReceiptWhatsApp(p)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.74rem', color: '#22c55e' }}
                        title="Share WhatsApp Receipt"
                      >
                        <Send size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

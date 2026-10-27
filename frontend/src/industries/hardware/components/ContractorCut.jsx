import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { 
  Users, Plus, Trash2, Send, CheckCircle2, 
  Briefcase, IndianRupee, ShieldCheck 
} from 'lucide-react';

export default function ContractorCutComponent() {
  const [contractors, setContractors] = useState([
    {
      id: 'CNT-01',
      name: 'Praveen Vishwakarma',
      trade: 'Carpenter (Interiors)',
      phone: '9822451122',
      linkedBillsCount: 8,
      totalSalesReferred: 420000,
      cutRatePct: 5,
      accruedCut: 21000,
      paidCut: 15000,
      balanceDue: 6000
    },
    {
      id: 'CNT-02',
      name: 'Suresh Patil',
      trade: 'Plumber & Sanitary',
      phone: '9421330088',
      linkedBillsCount: 12,
      totalSalesReferred: 185000,
      cutRatePct: 6,
      accruedCut: 11100,
      paidCut: 8000,
      balanceDue: 3100
    }
  ]);

  const [form, setForm] = useState({
    name: '',
    trade: 'Plumber',
    phone: '',
    cutRatePct: '5'
  });

  const handleAddContractor = () => {
    if (!form.name) {
      toast.error('Please enter contractor name.');
      return;
    }
    const newEntry = {
      id: `CNT-0${contractors.length + 1}`,
      name: form.name,
      trade: form.trade,
      phone: form.phone || '—',
      linkedBillsCount: 0,
      totalSalesReferred: 0,
      cutRatePct: parseFloat(form.cutRatePct) || 5,
      accruedCut: 0,
      paidCut: 0,
      balanceDue: 0
    };
    setContractors([...contractors, newEntry]);
    setForm({ name: '', trade: 'Plumber', phone: '', cutRatePct: '5' });
    toast.success(`Contractor ${newEntry.name} enrolled into influencer rewards ledger!`);
  };

  const handleShareBalanceWhatsApp = (c) => {
    const text = `👷 *CONTRACTOR COMMISSION STATEMENT*\n` +
      `───────────────────────────────\n` +
      `• Contractor: *${c.name} (${c.trade})*\n` +
      `• Total Sales Referred: *₹${c.totalSalesReferred.toLocaleString('en-IN')}*\n` +
      `• Commission Rate: *${c.cutRatePct}%*\n` +
      `• Total Accrued Commission: *₹${c.accruedCut.toLocaleString('en-IN')}*\n` +
      `• Already Paid: *₹${c.paidCut.toLocaleString('en-IN')}*\n` +
      `───────────────────────────────\n` +
      `💵 *Balance Payout Due: ₹${c.balanceDue.toLocaleString('en-IN')}*\n` +
      `Please collect payout voucher from store counter.`;
    navigator.clipboard.writeText(text);
    toast.success(`Statement for ${c.name} copied! Ready to share on WhatsApp.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Banner */}
      <div style={{
        padding: '1.25rem 1.5rem',
        borderRadius: '1rem',
        background: 'linear-gradient(135deg, rgba(236, 72, 153, 0.12) 0%, rgba(219, 39, 119, 0.05) 100%)',
        border: '1.5px solid rgba(236, 72, 153, 0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ width: 44, height: 44, borderRadius: '0.75rem', background: 'rgba(236, 72, 153, 0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Users size={24} color="#ec4899" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Contractor &amp; Influencer Commission Ledger
            </h3>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
              Plumber, electrician, carpenter, and mason referral cut tracking, project tag linking, and payout settlements.
            </p>
          </div>
        </div>

        <span style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', borderRadius: '0.45rem', background: '#ec4899', color: '#fff', fontWeight: 800 }}>
          {contractors.length} Active Influencers
        </span>
      </div>

      {/* Enroll Form */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '1rem',
        padding: '1.25rem 1.5rem',
        display: 'flex',
        gap: '0.85rem',
        flexWrap: 'wrap',
        alignItems: 'center'
      }}>
        <input
          type="text"
          placeholder="Contractor / Plumber Name *"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          style={{ flex: '2 1 200px', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
        />
        <select
          value={form.trade}
          onChange={(e) => setForm({ ...form, trade: e.target.value })}
          style={{ flex: '1 1 150px', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
        >
          <option value="Plumber">Plumber</option>
          <option value="Electrician">Electrician</option>
          <option value="Carpenter">Carpenter</option>
          <option value="Mason / Mistri">Mason / Mistri</option>
          <option value="Painter">Painter</option>
          <option value="Civil Contractor">Civil Contractor</option>
        </select>
        <input
          type="text"
          placeholder="Phone Number"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          style={{ flex: '1 1 140px', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
        />
        <input
          type="number"
          placeholder="Cut % (e.g. 5)"
          value={form.cutRatePct}
          onChange={(e) => setForm({ ...form, cutRatePct: e.target.value })}
          style={{ width: '110px', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem' }}
        />
        <button
          type="button"
          onClick={handleAddContractor}
          className="btn btn-primary"
          style={{ padding: '0.55rem 1.15rem', fontSize: '0.84rem', fontWeight: 800, background: '#ec4899', border: 'none', color: '#fff' }}
        >
          + Enroll Contractor
        </button>
      </div>

      {/* Ledger Table */}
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
                <th style={{ padding: '0.75rem 1rem' }}>Code</th>
                <th style={{ padding: '0.75rem 1rem' }}>Contractor</th>
                <th style={{ padding: '0.75rem 1rem' }}>Trade</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Total Sales</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Cut %</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Accrued Cut</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Balance Due</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>WhatsApp</th>
              </tr>
            </thead>
            <tbody>
              {contractors.map((c) => (
                <tr key={c.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 800, color: '#ec4899' }}>{c.id}</td>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {c.name}
                    <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{c.phone}</span>
                  </td>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{c.trade}</td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700 }}>₹{c.totalSalesReferred.toLocaleString('en-IN')}</td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'right', color: 'var(--text-tertiary)' }}>{c.cutRatePct}%</td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 700 }}>₹{c.accruedCut.toLocaleString('en-IN')}</td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 900, color: c.balanceDue > 0 ? '#10b981' : 'var(--text-tertiary)' }}>
                    ₹{c.balanceDue.toLocaleString('en-IN')}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                    <button
                      type="button"
                      onClick={() => handleShareBalanceWhatsApp(c)}
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '0.35rem 0.65rem', fontSize: '0.74rem', color: '#22c55e' }}
                      title="Share Statement via WhatsApp"
                    >
                      <Send size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

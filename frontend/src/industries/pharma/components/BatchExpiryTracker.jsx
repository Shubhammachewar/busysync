import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { 
  AlertTriangle, Clock, Send, ShieldAlert, CheckCircle2, 
  Trash2, Filter, RefreshCw, FileText 
} from 'lucide-react';

export default function BatchExpiryTrackerComponent() {
  const [filterDays, setFilterDays] = useState('60');

  const [batches, setBatches] = useState([
    {
      id: 'BCH-01',
      brandName: 'Augmentin 625 Duo Tablet',
      generic: 'Amoxicillin + Clavulanate (625mg)',
      mfg: 'GSK Pharmaceuticals Ltd',
      batchNo: 'AG26K09',
      expDate: '2026-11-15',
      daysRemaining: 33,
      stockQty: 45,
      unit: 'Strips',
      mrp: 204.50,
      costRate: 152.00,
      supplier: 'Mahaveer Medico Agency, Gondia'
    },
    {
      id: 'BCH-02',
      brandName: 'Pan 40 Tablet',
      generic: 'Pantoprazole Gastro-Resistant (40mg)',
      mfg: 'Alkem Laboratories Ltd',
      batchNo: 'PN40-8812',
      expDate: '2026-12-05',
      daysRemaining: 53,
      stockQty: 80,
      unit: 'Strips',
      mrp: 155.00,
      costRate: 112.00,
      supplier: 'Arihant Drug Distributors, Nagpur'
    },
    {
      id: 'BCH-03',
      brandName: 'Azithral 500 Tablet',
      generic: 'Azithromycin Tablets IP (500mg)',
      mfg: 'Alembic Pharmaceuticals Ltd',
      batchNo: 'AZ500-449',
      expDate: '2027-02-28',
      daysRemaining: 138,
      stockQty: 30,
      unit: 'Strips',
      mrp: 132.00,
      costRate: 98.00,
      supplier: 'Mahaveer Medico Agency, Gondia'
    }
  ]);

  const filteredBatches = batches.filter(b => {
    if (filterDays === '30') return b.daysRemaining <= 30;
    if (filterDays === '60') return b.daysRemaining <= 60;
    if (filterDays === '90') return b.daysRemaining <= 90;
    return true;
  });

  const totalAtRiskValue = filteredBatches.reduce((acc, b) => acc + (b.stockQty * b.costRate), 0);

  const handleShareSupplierDebitNote = () => {
    const text = `💊 *NEAR-EXPIRY STOCK RETURN INTIMATION (DEBIT NOTE REQUEST)*\n` +
      `───────────────────────────────\n` +
      filteredBatches.map(b => `• *${b.brandName}* (Batch: ${b.batchNo})\n  Exp: *${b.expDate}* (${b.daysRemaining} days left)\n  Qty: ${b.stockQty} ${b.unit} | Cost: ₹${(b.stockQty * b.costRate).toLocaleString('en-IN')}\n  Distributor: ${b.supplier}`).join('\n\n') +
      `\n───────────────────────────────\n` +
      `⚠️ *Total Value At Risk: ₹${Math.round(totalAtRiskValue).toLocaleString('en-IN')}*\n` +
      `Please issue expiry credit note / replacement voucher as per pharma returns policy.`;
    navigator.clipboard.writeText(text);
    toast.success('Expiry return notice copied! Ready to share with medical distributors.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Banner */}
      <div style={{
        padding: '1.25rem 1.5rem',
        borderRadius: '1rem',
        background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.12) 0%, rgba(8, 145, 178, 0.05) 100%)',
        border: '1.5px solid rgba(6, 182, 212, 0.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ width: 44, height: 44, borderRadius: '0.75rem', background: 'rgba(6, 182, 212, 0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <AlertTriangle size={24} color="#06b6d4" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Pharma Near-Expiry Stock Liquidation Alert
            </h3>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
              Proactive 30/60/90-day medicine batch expiry monitoring, distributor return debit notes, and zero-loss liquidation.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <select
            value={filterDays}
            onChange={(e) => setFilterDays(e.target.value)}
            style={{
              padding: '0.55rem 0.95rem',
              borderRadius: '0.6rem',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 700
            }}
          >
            <option value="30">Critical: &lt; 30 Days</option>
            <option value="60">Warning: &lt; 60 Days</option>
            <option value="90">Notice: &lt; 90 Days</option>
            <option value="ALL">All Batches</option>
          </select>

          <button
            type="button"
            onClick={handleShareSupplierDebitNote}
            className="btn btn-secondary btn-sm"
            style={{ padding: '0.55rem 0.95rem', fontSize: '0.8rem', fontWeight: 700, color: '#06b6d4', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Send size={13} /> Return to Distributor
          </button>
        </div>
      </div>

      {/* Summary Stat Card */}
      <div style={{
        padding: '1rem 1.25rem',
        borderRadius: '0.85rem',
        background: 'rgba(239, 68, 68, 0.08)',
        border: '1.5px solid rgba(239, 68, 68, 0.25)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <ShieldAlert size={18} color="#ef4444" />
          <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {filteredBatches.length} Batches At Risk of Expiration (Within {filterDays} Days)
          </span>
        </div>
        <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#ef4444' }}>
          Total Cost Exposure: ₹{Math.round(totalAtRiskValue).toLocaleString('en-IN')}
        </div>
      </div>

      {/* Batches Table */}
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
                <th style={{ padding: '0.75rem 1rem' }}>Brand / Molecule</th>
                <th style={{ padding: '0.75rem 1rem' }}>Batch No</th>
                <th style={{ padding: '0.75rem 1rem' }}>Expiry Date</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Time Left</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Stock Qty</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Cost Value</th>
                <th style={{ padding: '0.75rem 1rem' }}>Distributor Agency</th>
              </tr>
            </thead>
            <tbody>
              {filteredBatches.map((b) => (
                <tr key={b.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <strong style={{ color: 'var(--text-primary)', display: 'block' }}>{b.brandName}</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{b.generic}</span>
                  </td>
                  <td style={{ padding: '0.75rem 1rem', fontFamily: 'monospace', fontWeight: 700, color: '#06b6d4' }}>{b.batchNo}</td>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>{b.expDate}</td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                    <span style={{
                      fontSize: '0.72rem',
                      padding: '0.2rem 0.55rem',
                      borderRadius: '0.4rem',
                      background: b.daysRemaining <= 35 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                      color: b.daysRemaining <= 35 ? '#ef4444' : '#f59e0b',
                      fontWeight: 800
                    }}>
                      {b.daysRemaining} Days
                    </span>
                  </td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 800 }}>{b.stockQty} {b.unit}</td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 800, color: '#ef4444' }}>
                    ₹{Math.round(b.stockQty * b.costRate).toLocaleString('en-IN')}
                  </td>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)', fontSize: '0.78rem' }}>{b.supplier}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

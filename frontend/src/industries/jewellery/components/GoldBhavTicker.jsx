import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { 
  Award, Calculator, RefreshCw, Send, CheckCircle2, 
  TrendingUp, Sparkles, Scale, ShieldCheck 
} from 'lucide-react';

export default function GoldBhavTickerComponent() {
  const [rates, setRates] = useState({
    gold24k: 7350,
    gold22k: 6735,
    gold18k: 5510,
    silver: 88.5
  });

  const [calc, setCalc] = useState({
    purity: '22K',
    grossWt: 12.45,
    stoneWt: 0.85,
    makingPct: 12,
    makingPerGram: 0,
    makingType: 'PERCENT', // PERCENT or PER_GRAM
    gstPct: 3
  });

  const activeRate = calc.purity === '24K' ? rates.gold24k : calc.purity === '22K' ? rates.gold22k : rates.gold18k;
  const netWt = Math.max(0, calc.grossWt - calc.stoneWt);
  const metalValue = netWt * activeRate;
  const makingCharges = calc.makingType === 'PERCENT' ? (metalValue * (calc.makingPct / 100)) : (netWt * calc.makingPerGram);
  const taxableAmount = metalValue + makingCharges;
  const gstAmount = taxableAmount * (calc.gstPct / 100);
  const grandTotal = taxableAmount + gstAmount;

  const handleCopyQuoteWhatsApp = () => {
    const text = `✨ *GOLD JEWELLERY VALUATION & QUOTATION*\n` +
      `───────────────────────────────\n` +
      `• Purity: *${calc.purity} Hallmarked Gold*\n` +
      `• Today's Bhav: *₹${activeRate.toLocaleString('en-IN')}/gm*\n` +
      `• Gross Weight: *${calc.grossWt.toFixed(3)} gm*\n` +
      `• Stone / Tare Deduction: *${calc.stoneWt.toFixed(3)} gm*\n` +
      `• Net Gold Weight: *${netWt.toFixed(3)} gm*\n` +
      `• Gold Value: *₹${Math.round(metalValue).toLocaleString('en-IN')}*\n` +
      `• Making Charges: *₹${Math.round(makingCharges).toLocaleString('en-IN')}*\n` +
      `• GST (3%): *₹${Math.round(gstAmount).toLocaleString('en-IN')}*\n` +
      `───────────────────────────────\n` +
      `💎 *Estimated Net Invoice: ₹${Math.round(grandTotal).toLocaleString('en-IN')}*\n` +
      `BIS 6-Digit HUID Hallmarked Guaranteed.`;
    navigator.clipboard.writeText(text);
    toast.success('Jewellery quotation copied to clipboard! Ready to share on WhatsApp.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Live Bhav Ticker Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '0.85rem'
      }}>
        <div style={{ padding: '1rem', borderRadius: '0.85rem', background: 'rgba(245, 158, 11, 0.12)', border: '1.5px solid rgba(245, 158, 11, 0.35)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Gold 24K (Fine 999)</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 900, color: '#f59e0b' }}>₹{rates.gold24k.toLocaleString('en-IN')}</span>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>/ 1 gm</span>
          </div>
          <span style={{ fontSize: '0.68rem', color: '#10b981', fontWeight: 700 }}>● Bullion Standard</span>
        </div>

        <div style={{ padding: '1rem', borderRadius: '0.85rem', background: 'rgba(245, 158, 11, 0.18)', border: '1.5px solid rgba(245, 158, 11, 0.5)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Gold 22K (916 Hallmark)</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 900, color: '#d97706' }}>₹{rates.gold22k.toLocaleString('en-IN')}</span>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>/ 1 gm</span>
          </div>
          <span style={{ fontSize: '0.68rem', color: '#f59e0b', fontWeight: 700 }}>★ Standard Ornaments</span>
        </div>

        <div style={{ padding: '1rem', borderRadius: '0.85rem', background: 'rgba(59, 130, 246, 0.1)', border: '1.5px solid rgba(59, 130, 246, 0.3)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Gold 18K (750 Diamond)</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 900, color: '#3b82f6' }}>₹{rates.gold18k.toLocaleString('en-IN')}</span>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>/ 1 gm</span>
          </div>
          <span style={{ fontSize: '0.68rem', color: '#3b82f6', fontWeight: 700 }}>◆ Diamond Studded</span>
        </div>

        <div style={{ padding: '1rem', borderRadius: '0.85rem', background: 'rgba(156, 163, 175, 0.12)', border: '1.5px solid rgba(156, 163, 175, 0.35)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Silver 999 (Chandi)</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)' }}>₹{rates.silver}</span>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>/ 1 gm (₹{(rates.silver * 1000).toLocaleString('en-IN')}/kg)</span>
          </div>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 700 }}>● Pure Silver</span>
        </div>
      </div>

      {/* Interactive Ornament Valuation Calculator */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '1rem',
        padding: '1.35rem 1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.15rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Scale size={20} color="#f59e0b" />
            <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Dual Weight Valuation &amp; Making Charges Calculator
            </h4>
          </div>
          <button
            type="button"
            onClick={handleCopyQuoteWhatsApp}
            className="btn btn-secondary btn-sm"
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.78rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#22c55e' }}
          >
            <Send size={13} /> Share Quote on WhatsApp
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Gold Purity
            </label>
            <select
              value={calc.purity}
              onChange={(e) => setCalc({ ...calc, purity: e.target.value })}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 700 }}
            >
              <option value="24K">24K (Pure Gold - ₹{rates.gold24k}/gm)</option>
              <option value="22K">22K (916 Hallmark - ₹{rates.gold22k}/gm)</option>
              <option value="18K">18K (750 Gold - ₹{rates.gold18k}/gm)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Gross Weight (Grams)
            </label>
            <input
              type="number"
              step="0.001"
              value={calc.grossWt}
              onChange={(e) => setCalc({ ...calc, grossWt: parseFloat(e.target.value) || 0 })}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 700 }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Stone / Bead Tare (Grams)
            </label>
            <input
              type="number"
              step="0.001"
              value={calc.stoneWt}
              onChange={(e) => setCalc({ ...calc, stoneWt: parseFloat(e.target.value) || 0 })}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 700 }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Making Charges (%)
            </label>
            <input
              type="number"
              step="0.5"
              value={calc.makingPct}
              onChange={(e) => setCalc({ ...calc, makingPct: parseFloat(e.target.value) || 0 })}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 700 }}
            />
          </div>
        </div>

        {/* Real-Time Calculation Breakdown Summary */}
        <div style={{
          padding: '1rem 1.25rem',
          borderRadius: '0.75rem',
          background: 'rgba(245, 158, 11, 0.08)',
          border: '1px solid rgba(245, 158, 11, 0.3)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '0.85rem',
          alignItems: 'center'
        }}>
          <div>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Net Gold Wt</span>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#f59e0b' }}>{netWt.toFixed(3)} gm</div>
          </div>
          <div>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Gold Amount</span>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>₹{Math.round(metalValue).toLocaleString('en-IN')}</div>
          </div>
          <div>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Making Charges</span>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-secondary)' }}>₹{Math.round(makingCharges).toLocaleString('en-IN')}</div>
          </div>
          <div>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>GST (3%)</span>
            <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-secondary)' }}>₹{Math.round(gstAmount).toLocaleString('en-IN')}</div>
          </div>
          <div>
            <span style={{ fontSize: '0.7rem', color: '#10b981', textTransform: 'uppercase', fontWeight: 800 }}>Grand Total</span>
            <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#10b981' }}>₹{Math.round(grandTotal).toLocaleString('en-IN')}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

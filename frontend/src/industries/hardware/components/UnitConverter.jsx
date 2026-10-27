import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { 
  Ruler, Calculator, Layers, RefreshCw, Send, CheckCircle2 
} from 'lucide-react';

export default function UnitConverterComponent() {
  const [material, setMaterial] = useState('MS_STEEL_SHEET');
  const [dimensions, setDimensions] = useState({
    lengthFt: 20,
    widthFt: 10,
    thicknessMm: 6,
    density: 7.85, // g/cm³ (MS Steel)
    ratePerKg: 62.5
  });

  const materialsDensity = {
    MS_STEEL_SHEET: { label: 'MS Mild Steel Plate / Sheet', density: 7.85, unit: 'Kg' },
    SS_STEEL: { label: 'Stainless Steel (SS 304)', density: 7.93, unit: 'Kg' },
    ALUMINIUM: { label: 'Aluminium Sheet', density: 2.70, unit: 'Kg' },
    PLYWOOD_18MM: { label: 'Marine Plywood (18mm)', density: 0.75, unit: 'Sq.Ft' }
  };

  const handleMaterialChange = (matKey) => {
    setMaterial(matKey);
    setDimensions(prev => ({ ...prev, density: materialsDensity[matKey].density }));
  };

  const lengthMtr = dimensions.lengthFt * 0.3048;
  const widthMtr = dimensions.widthFt * 0.3048;
  const thicknessMtr = dimensions.thicknessMm / 1000;
  const volumeM3 = lengthMtr * widthMtr * thicknessMtr;
  const weightKg = volumeM3 * (dimensions.density * 1000);
  const sqFt = dimensions.lengthFt * dimensions.widthFt;
  const weightMT = weightKg / 1000;
  const totalCost = weightKg * dimensions.ratePerKg;

  const handleCopyQuoteWhatsApp = () => {
    const text = `🔩 *HARDWARE MATERIAL UNIT CONVERSION & QUOTE*\n` +
      `───────────────────────────────\n` +
      `• Material: *${materialsDensity[material].label}*\n` +
      `• Dimensions: *${dimensions.lengthFt} Ft x ${dimensions.widthFt} Ft (${dimensions.thicknessMm} mm thick)*\n` +
      `• Total Area: *${sqFt.toFixed(2)} Sq.Ft*\n` +
      `• Calculated Weight: *${weightKg.toFixed(2)} Kg (${weightMT.toFixed(4)} MT)*\n` +
      `• Billing Rate: *₹${dimensions.ratePerKg}/Kg*\n` +
      `───────────────────────────────\n` +
      `💰 *Estimated Value: ₹${Math.round(totalCost).toLocaleString('en-IN')}*\n` +
      `Calculated via BusySync Multi-Unit Precision Suite.`;
    navigator.clipboard.writeText(text);
    toast.success('Material weight & cost quote copied to clipboard!');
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
            <Ruler size={24} color="#ec4899" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Hardware Multi-Unit Precision Converter
            </h3>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
              Instant interchangeable conversion between Metric Tonnes (MT), Kilograms (Kg), Running Feet, and Sq.Ft.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopyQuoteWhatsApp}
          className="btn btn-secondary btn-sm"
          style={{ padding: '0.5rem 0.95rem', fontSize: '0.8rem', fontWeight: 700, color: '#22c55e', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
        >
          <Send size={13} /> Share Quote on WhatsApp
        </button>
      </div>

      {/* Calculator Grid */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '1rem',
        padding: '1.35rem 1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.15rem'
      }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Material Type
            </label>
            <select
              value={material}
              onChange={(e) => handleMaterialChange(e.target.value)}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', fontWeight: 700 }}
            >
              {Object.keys(materialsDensity).map(k => (
                <option key={k} value={k}>{materialsDensity[k].label}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Length (Feet)
            </label>
            <input
              type="number"
              step="0.5"
              value={dimensions.lengthFt}
              onChange={(e) => setDimensions({ ...dimensions, lengthFt: parseFloat(e.target.value) || 0 })}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 700 }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Width (Feet)
            </label>
            <input
              type="number"
              step="0.5"
              value={dimensions.widthFt}
              onChange={(e) => setDimensions({ ...dimensions, widthFt: parseFloat(e.target.value) || 0 })}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 700 }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Thickness (mm)
            </label>
            <input
              type="number"
              step="0.5"
              value={dimensions.thicknessMm}
              onChange={(e) => setDimensions({ ...dimensions, thicknessMm: parseFloat(e.target.value) || 0 })}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 700 }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', marginBottom: '0.3rem' }}>
              Billing Rate (₹/Kg)
            </label>
            <input
              type="number"
              step="0.5"
              value={dimensions.ratePerKg}
              onChange={(e) => setDimensions({ ...dimensions, ratePerKg: parseFloat(e.target.value) || 0 })}
              style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.86rem', fontWeight: 700 }}
            />
          </div>
        </div>

        {/* Output Cards */}
        <div style={{
          padding: '1.15rem',
          borderRadius: '0.75rem',
          background: 'rgba(236, 72, 153, 0.08)',
          border: '1.5px solid rgba(236, 72, 153, 0.35)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '1rem',
          alignItems: 'center'
        }}>
          <div>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Surface Area</span>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#ec4899' }}>{sqFt.toFixed(2)} Sq.Ft</div>
          </div>
          <div>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Weight (Kg)</span>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--text-primary)' }}>{weightKg.toFixed(2)} Kg</div>
          </div>
          <div>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Weight (MT)</span>
            <div style={{ fontSize: '1.15rem', fontWeight: 900, color: 'var(--text-secondary)' }}>{weightMT.toFixed(4)} MT</div>
          </div>
          <div>
            <span style={{ fontSize: '0.7rem', color: '#10b981', textTransform: 'uppercase', fontWeight: 800 }}>Total Value</span>
            <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#10b981' }}>₹{Math.round(totalCost).toLocaleString('en-IN')}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

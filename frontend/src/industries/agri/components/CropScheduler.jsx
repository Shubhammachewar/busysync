import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  Leaf, Calendar, Plus, Clock, Users, Zap, CheckCircle2, 
  Trash2, Send, Search, RefreshCw, AlertCircle 
} from 'lucide-react';

export default function CropSchedulerComponent() {
  const [activeTab, setActiveTab] = useState('templates');
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedCrop, setSelectedCrop] = useState('Cotton (Kharif)');

  // Sample stage schedule for quick demonstration
  const [stages, setStages] = useState([
    { day: 15, stage: 'Germination & Vegetative', spray: 'NPK 19:19:19 + Humic Acid', purpose: 'Root development & early vigor' },
    { day: 35, stage: 'Square Formation', spray: 'Neem Oil 10,000 PPM + Boron', purpose: 'Sucking pest control & flower bud retention' },
    { day: 60, stage: 'Flowering & Boll Setting', spray: '0:52:34 + Planofix + Emamectin', purpose: 'Prevent flower drop & bollworm shield' },
    { day: 90, stage: 'Boll Development', spray: '0:0:50 + Micronutrients', purpose: 'Boll weight enhancement & fiber quality' }
  ]);

  const [newStage, setNewStage] = useState({ day: '', stage: '', spray: '', purpose: '' });

  const handleAddStage = () => {
    if (!newStage.day || !newStage.spray) {
      toast.error('Please enter day number and recommended spray.');
      return;
    }
    setStages(prev => [...prev, { ...newStage, day: Number(newStage.day) }].sort((a, b) => a.day - b.day));
    setNewStage({ day: '', stage: '', spray: '', purpose: '' });
    toast.success('Crop spray stage added successfully!');
  };

  const handleRemoveStage = (idx) => {
    setStages(prev => prev.filter((_, i) => i !== idx));
    toast.success('Stage removed.');
  };

  const handleShareScheduleWhatsApp = () => {
    const text = `🌾 *${selectedCrop.toUpperCase()} - RECOMMENDED SPRAY TIMELINE*\n` +
      `Provided by Krushak Crop Advisory & BusySync\n───────────────────────────────\n` +
      stages.map(s => `• *Day ${s.day} (${s.stage})*:\n  Spray: ${s.spray}\n  Target: ${s.purpose}`).join('\n\n') +
      `\n───────────────────────────────\nFor customized dose consult with your agronomist.`;
    navigator.clipboard.writeText(text);
    toast.success('Crop spray schedule copied to clipboard! Ready to paste on WhatsApp.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Banner */}
      <div style={{
        padding: '1.25rem 1.5rem',
        borderRadius: '1rem',
        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.05) 100%)',
        border: '1.5px solid rgba(16, 185, 129, 0.3)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{ width: 44, height: 44, borderRadius: '0.75rem', background: 'rgba(16, 185, 129, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Leaf size={24} color="#10b981" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Crop Stage Spray Scheduler &amp; Weather Advisory
            </h3>
            <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
              Stage-wise chemical recommendation, weather alerts, and automated farmer WhatsApp dispatches.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <select
            value={selectedCrop}
            onChange={(e) => setSelectedCrop(e.target.value)}
            style={{
              padding: '0.55rem 0.95rem',
              borderRadius: '0.6rem',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <option value="Cotton (Kharif)">🌾 Cotton (Kharif)</option>
            <option value="Soybean (Kharif)">🌱 Soybean (Kharif)</option>
            <option value="Paddy / Rice (Kharif)">🌾 Paddy / Dhan (Kharif)</option>
            <option value="Chilli / Mirchi">🌶️ Chilli / Mirchi</option>
            <option value="Wheat (Rabi)">🌾 Wheat / Gehu (Rabi)</option>
            <option value="Gram / Chana (Rabi)">🌱 Gram / Chana (Rabi)</option>
          </select>

          <button
            type="button"
            onClick={handleShareScheduleWhatsApp}
            className="btn btn-primary btn-sm"
            style={{
              padding: '0.55rem 1rem',
              fontSize: '0.82rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              background: '#22c55e',
              border: 'none',
              borderRadius: '0.6rem',
              cursor: 'pointer'
            }}
          >
            <Send size={14} /> Share on WhatsApp
          </button>
        </div>
      </div>

      {/* Stage Schedule Timeline Table */}
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: '1rem',
        overflow: 'hidden'
      }}>
        <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            📅 {selectedCrop} Recommended Stage Schedule ({stages.length} Stages)
          </span>
          <span style={{ fontSize: '0.74rem', color: '#10b981', fontWeight: 700 }}>
            Automated WhatsApp reminders can be linked to customer invoices
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-tertiary)', fontSize: '0.74rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '0.75rem 1rem' }}>Day</th>
                <th style={{ padding: '0.75rem 1rem' }}>Growth Stage</th>
                <th style={{ padding: '0.75rem 1rem' }}>Recommended Spray / Dose</th>
                <th style={{ padding: '0.75rem 1rem' }}>Pest Target / Objective</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {stages.map((stg, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 800, color: '#10b981' }}>Day {stg.day}</td>
                  <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: 'var(--text-primary)' }}>{stg.stage}</td>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>{stg.spray}</td>
                  <td style={{ padding: '0.75rem 1rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>{stg.purpose}</td>
                  <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                    <button
                      type="button"
                      onClick={() => handleRemoveStage(i)}
                      style={{ background: 'none', border: 'none', color: 'var(--accent-danger)', cursor: 'pointer' }}
                      title="Delete Stage"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Stage Form */}
        <div style={{ padding: '1rem 1.25rem', background: 'var(--bg-primary)', borderTop: '1px solid var(--border-subtle)', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="number"
            placeholder="Day (e.g. 45)"
            value={newStage.day}
            onChange={(e) => setNewStage({ ...newStage, day: e.target.value })}
            style={{ width: '100px', padding: '0.45rem 0.65rem', borderRadius: '0.45rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
          />
          <input
            type="text"
            placeholder="Stage Name (e.g. Boll Formation)"
            value={newStage.stage}
            onChange={(e) => setNewStage({ ...newStage, stage: e.target.value })}
            style={{ flex: '1 1 160px', padding: '0.45rem 0.65rem', borderRadius: '0.45rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
          />
          <input
            type="text"
            placeholder="Recommended Product / Spray"
            value={newStage.spray}
            onChange={(e) => setNewStage({ ...newStage, spray: e.target.value })}
            style={{ flex: '2 1 220px', padding: '0.45rem 0.65rem', borderRadius: '0.45rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
          />
          <input
            type="text"
            placeholder="Objective / Benefit"
            value={newStage.purpose}
            onChange={(e) => setNewStage({ ...newStage, purpose: e.target.value })}
            style={{ flex: '1 1 160px', padding: '0.45rem 0.65rem', borderRadius: '0.45rem', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
          />
          <button
            type="button"
            onClick={handleAddStage}
            className="btn btn-secondary btn-sm"
            style={{ padding: '0.5rem 0.95rem', fontSize: '0.8rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Plus size={14} /> Add Stage
          </button>
        </div>
      </div>
    </div>
  );
}

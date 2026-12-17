/* eslint-disable react/prop-types */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { Sliders, Save, RotateCcw, Download, Upload, Bell, FileText, Package, Clock, CheckCircle2 } from 'lucide-react';

const DEFAULT_VALUES = {
  defaultCreditDays: 30,
  negativeStockMode: 'WARN',
  defaultPdfFormat: 'A4',
  lowStockAlertThreshold: 5,
  whatsappQuietHoursEnabled: false,
  whatsappQuietStart: '21:00',
  whatsappQuietEnd: '08:00',
  showCompanyBrandingOnExport: true
};

export default function CompanyDefaultsTab({
  companyKey,
  companyName,
  exportSnapshot,
  onImportPreset
}) {
  const [form, setForm] = useState(DEFAULT_VALUES);
  const [savedMeta, setSavedMeta] = useState({ lastSavedAt: null, lastSavedBy: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  const loadDefaults = useCallback(async () => {
    setLoading(true);
    try {
      const q = companyKey ? `?companyId=${encodeURIComponent(companyKey)}` : '';
      const res = await fetch(`/api/dashboards/settings/company-defaults${q}`);
      const data = await res.json();
      if (res.ok && data.success && data.defaults) {
        const { lastSavedAt, lastSavedBy, ...rest } = data.defaults;
        setForm({ ...DEFAULT_VALUES, ...rest });
        setSavedMeta({ lastSavedAt: lastSavedAt || null, lastSavedBy: lastSavedBy || null });
      }
    } catch {
      // Keep base defaults silently
    } finally {
      setLoading(false);
    }
  }, [companyKey]);

  useEffect(() => {
    loadDefaults();
  }, [loadDefaults]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/dashboards/settings/company-defaults', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyId: companyKey || 'default', ...form })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Save failed');
      setSavedMeta({
        lastSavedAt: data.defaults?.lastSavedAt || new Date().toISOString(),
        lastSavedBy: data.defaults?.lastSavedBy || 'admin'
      });
      toast.success('Accounting & alert defaults saved');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setForm(DEFAULT_VALUES);
    toast('Reset defaults (click Save Defaults to persist)');
  };

  const handleExportPreset = () => {
    const payload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      sourceCompanyCode: companyKey || 'default',
      sourceCompanyName: companyName || 'BusySync Company',
      companyDefaults: form,
      ...(exportSnapshot || {})
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `busysync-settings-${companyKey || 'company'}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Company settings preset exported');
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed.companyDefaults) {
        setForm({ ...DEFAULT_VALUES, ...parsed.companyDefaults });
      }
      if (onImportPreset) {
        onImportPreset(parsed);
      }
      toast.success('Preset imported. Review and click Save to persist.');
    } catch {
      toast.error('Invalid settings JSON file');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* Header */}
      <div className="content-card" style={{ padding: '1.35rem 1.5rem' }} data-setting-card="company-defaults">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(16,185,129,0.14)', color: '#10B981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Sliders size={19} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Accounting &amp; Alert Defaults
              </h2>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Per-company billing terms, stock alerts, PDF format &amp; WhatsApp quiet hours for <strong>{companyName || companyKey || 'Active Company'}</strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {savedMeta.lastSavedAt && (
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', marginRight: '0.25rem' }}>
                <CheckCircle2 size={13} color="#10B981" />
                Saved by {savedMeta.lastSavedBy || 'admin'} ({new Date(savedMeta.lastSavedAt).toLocaleString('en-IN')})
              </span>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleReset} disabled={loading || saving}>
              <RotateCcw size={13} /> Reset Defaults
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleSave} disabled={loading || saving}>
              <Save size={14} /> {saving ? 'Saving…' : 'Save Defaults'}
            </button>
          </div>
        </div>
      </div>

      {/* Controls Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1rem' }}>
        <div className="content-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.92rem' }}>
            <FileText size={16} color="#2878F0" /> Billing &amp; PDF Defaults
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Default Bill Credit / Due Period (Days)
            </label>
            <input
              type="number"
              min={0}
              max={365}
              value={form.defaultCreditDays}
              onChange={(e) => setForm(f => ({ ...f, defaultCreditDays: Number(e.target.value) || 0 }))}
              style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Default Voucher Print / PDF Layout
            </label>
            <select
              value={form.defaultPdfFormat}
              onChange={(e) => setForm(f => ({ ...f, defaultPdfFormat: e.target.value }))}
              style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
            >
              <option value="A4">Standard A4 Tax Invoice</option>
              <option value="THERMAL_80MM">Thermal 80mm / 3-inch Receipt</option>
            </select>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.82rem', cursor: 'pointer', marginTop: '0.2rem' }}>
            <input
              type="checkbox"
              checked={Boolean(form.showCompanyBrandingOnExport)}
              onChange={(e) => setForm(f => ({ ...f, showCompanyBrandingOnExport: e.target.checked }))}
            />
            <span>Include Shop Name &amp; GSTIN Header on Excel / PDF Exports</span>
          </label>
        </div>

        <div className="content-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.92rem' }}>
            <Package size={16} color="#F59E0B" /> Inventory Guardrails
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Negative Stock Billing Handling
            </label>
            <select
              value={form.negativeStockMode}
              onChange={(e) => setForm(f => ({ ...f, negativeStockMode: e.target.value }))}
              style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
            >
              <option value="WARN">Show Warning Prompt (Recommended)</option>
              <option value="BLOCK">Strictly Block Sale If Out of Stock</option>
              <option value="ALLOW">Allow Silently</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Low Stock Reorder Alert Threshold (Qty)
            </label>
            <input
              type="number"
              min={0}
              value={form.lowStockAlertThreshold}
              onChange={(e) => setForm(f => ({ ...f, lowStockAlertThreshold: Number(e.target.value) || 0 }))}
              style={{ width: '100%', padding: '0.5rem 0.7rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.85rem' }}
            />
          </div>
        </div>

        <div className="content-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.92rem' }}>
            <Bell size={16} color="#8B5CF6" /> Automated WhatsApp Quiet Hours
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.82rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(form.whatsappQuietHoursEnabled)}
              onChange={(e) => setForm(f => ({ ...f, whatsappQuietHoursEnabled: e.target.checked }))}
            />
            <span>Pause automated reminder dispatches during night hours</span>
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                <Clock size={12} /> Quiet Start
              </label>
              <input
                type="time"
                disabled={!form.whatsappQuietHoursEnabled}
                value={form.whatsappQuietStart}
                onChange={(e) => setForm(f => ({ ...f, whatsappQuietStart: e.target.value }))}
                style={{ width: '100%', padding: '0.45rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
              />
            </div>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                <Clock size={12} /> Quiet End
              </label>
              <input
                type="time"
                disabled={!form.whatsappQuietHoursEnabled}
                value={form.whatsappQuietEnd}
                onChange={(e) => setForm(f => ({ ...f, whatsappQuietEnd: e.target.value }))}
                style={{ width: '100%', padding: '0.45rem', borderRadius: '0.5rem', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Export / Import Preset Card */}
      <div className="content-card" style={{ padding: '1.25rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }} data-setting-card="preset-transfer">
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-primary)' }}>
            Clone Settings Across Firms (JSON Preset Export / Import)
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Export branding, header layout, UPI info &amp; accounting defaults into a portable `.json` preset file and import into another company.
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
          <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleImportFile} style={{ display: 'none' }} />
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportPreset}>
            <Download size={14} /> Export Preset (.json)
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => fileInputRef.current?.click()}>
            <Upload size={14} /> Import Preset (.json)
          </button>
        </div>
      </div>
    </div>
  );
}

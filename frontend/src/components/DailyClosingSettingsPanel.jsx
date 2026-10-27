/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  Moon, 
  Clock, 
  Send, 
  Save, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  Check, 
  Eye, 
  TrendingUp, 
  DollarSign, 
  CreditCard, 
  Receipt, 
  AlertTriangle,
  Smartphone
} from 'lucide-react';

export default function DailyClosingSettingsPanel() {
  const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  const [settings, setSettings] = useState({
    enabled: true,
    time: '20:30',
    recipientPhone: '',
    includeTopItems: true,
    includeSettlement: true,
    template: '',
    shopName: '',
    shopPhone: ''
  });

  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [testMobile, setTestMobile] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function fetchData() {
    try {
      setLoading(true);
      const [resSettings, resMetrics] = await Promise.all([
        fetch(`http://${host}:3001/api/crm/daily-closing/settings`).then(r => r.json()).catch(() => null),
        fetch(`http://${host}:3001/api/crm/daily-closing/metrics`).then(r => r.json()).catch(() => null)
      ]);

      if (resSettings && resSettings.success && resSettings.settings) {
        setSettings(resSettings.settings);
        if (resSettings.settings.recipientPhone && !testMobile) {
          setTestMobile(resSettings.settings.recipientPhone);
        }
      }

      if (resMetrics && resMetrics.success && resMetrics.metrics) {
        setMetrics(resMetrics.metrics);
      }
    } catch (err) {
      console.error('Failed to load daily closing data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setSaveSuccess(false);
      const res = await fetch(`http://${host}:3001/api/crm/daily-closing/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      const data = await res.json();
      if (data.success) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3500);
      } else {
        toast.error('Failed to save settings: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error connecting to server: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleTestAlert = async () => {
    if (!testMobile || testMobile.replace(/\D/g, '').length < 10) {
      toast.error('Please enter a valid 10-digit mobile number for test dispatch.');
      return;
    }
    try {
      setTesting(true);
      setTestResult(null);
      const res = await fetch(`http://${host}:3001/api/crm/daily-closing/test-alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetMobile: testMobile
        })
      });
      const data = await res.json();
      setTestResult(data);
    } catch (err) {
      setTestResult({ success: false, error: err.message });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
        <RefreshCw size={24} className="spin" style={{ margin: '0 auto 1rem auto', display: 'block', color: 'var(--accent-primary)' }} />
        Calculating Today's Business Metrics &amp; Loading Closing Digest…
      </div>
    );
  }

  const fmt = (num) => (num || 0).toLocaleString('en-IN');

  // Formatted preview
  const previewMessage = (() => {
    if (!settings.template) return '';
    let topItemsList = '   • No product sales recorded today.';
    if (metrics && metrics.topProducts && metrics.topProducts.length > 0) {
      topItemsList = metrics.topProducts.map((p, i) => 
        `   ${i + 1}. *${p.name}* — ${p.qty} Qty (₹${p.amount.toLocaleString('en-IN')})`
      ).join('\n');
    }

    const m = metrics || {
      dateStr: '16 Sept 2026',
      totalSales: 506246,
      billCount: 60,
      cashSales: 138286,
      upiSales: 0,
      chequeSales: 0,
      creditSales: 367960,
      collections: 0,
      receiptCount: 0,
      creditBreachCount: 2
    };

    return settings.template
      .replaceAll('{{date}}', m.dateStr)
      .replaceAll('{{shopName}}', settings.shopName || 'Shubham Krushi Kendra')
      .replaceAll('{{shopPhone}}', settings.shopPhone || '7020954451')
      .replaceAll('{{totalSales}}', fmt(m.totalSales))
      .replaceAll('{{billCount}}', String(m.billCount))
      .replaceAll('{{cashSales}}', fmt(m.cashSales))
      .replaceAll('{{upiSales}}', fmt(m.upiSales))
      .replaceAll('{{chequeSales}}', fmt(m.chequeSales))
      .replaceAll('{{creditSales}}', fmt(m.creditSales))
      .replaceAll('{{collections}}', fmt(m.collections))
      .replaceAll('{{receiptCount}}', String(m.receiptCount))
      .replaceAll('{{topItemsList}}', topItemsList)
      .replaceAll('{{creditBreachCount}}', String(m.creditBreachCount || 0));
  })();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', padding: '0.25rem 0' }}>

      {/* ── 1. Hero Overview & Master Switch ───────────────────────────────── */}
      <div className="glass-panel" style={{
        padding: '1.75rem',
        borderRadius: '1.25rem',
        background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.1) 0%, rgba(59, 130, 246, 0.05) 50%, var(--bg-elevated) 100%)',
        border: '1.5px solid rgba(139, 92, 246, 0.3)',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{
              width: '46px', height: '46px', borderRadius: '12px',
              background: settings.enabled ? 'rgba(139, 92, 246, 0.15)' : 'var(--bg-tertiary)',
              color: settings.enabled ? '#8b5cf6' : 'var(--text-tertiary)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: `1.5px solid ${settings.enabled ? 'rgba(139, 92, 246, 0.4)' : 'var(--glass-border)'}`
            }}>
              <Moon size={26} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Automated Daily Closing Business Digest
                </h3>
                <span style={{
                  padding: '0.2rem 0.65rem', borderRadius: '99px', fontSize: '0.72rem', fontWeight: 800,
                  background: settings.enabled ? 'rgba(34, 197, 94, 0.15)' : 'rgba(156, 163, 175, 0.15)',
                  color: settings.enabled ? '#22c55e' : '#9ca3af',
                  border: `1px solid ${settings.enabled ? 'rgba(34, 197, 94, 0.3)' : 'rgba(156, 163, 175, 0.3)'}`,
                  display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: settings.enabled ? '#22c55e' : '#9ca3af', display: 'inline-block' }} />
                  {settings.enabled ? `SCHEDULED FOR ${settings.time} DAILY` : 'DIGEST DISABLED'}
                </span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                Every evening at shop closing, BusySync automatically computes total sales, cash vs UPI vs credit split, customer collections, and bestsellers, and sends an executive report to WhatsApp.
              </div>
            </div>
          </div>

          {/* Master Engine Switch */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: settings.enabled ? '#8b5cf6' : 'var(--text-tertiary)' }}>
              {settings.enabled ? 'Daily Digest ON' : 'Daily Digest OFF'}
            </span>
            <label style={{ position: 'relative', display: 'inline-block', width: '54px', height: '28px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={e => setSettings(p => ({ ...p, enabled: e.target.checked }))}
                style={{ opacity: 0, width: 0, height: 0 }}
              />
              <span style={{
                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                backgroundColor: settings.enabled ? '#8b5cf6' : 'var(--glass-border)',
                transition: '0.25s', borderRadius: '34px',
                border: `1px solid ${settings.enabled ? '#7c3aed' : 'transparent'}`
              }}>
                <span style={{
                  position: 'absolute', content: '""', height: '20px', width: '20px', left: '4px', bottom: '3px',
                  backgroundColor: '#ffffff', transition: '0.25s', borderRadius: '50%',
                  transform: settings.enabled ? 'translateX(26px)' : 'none',
                  boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                }} />
              </span>
            </label>
          </div>
        </div>

        {/* ── Today's Live Real-Time Financial Metric Cards ────────────────── */}
        {metrics && (
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem',
            paddingTop: '1.25rem', borderTop: '1px solid var(--glass-border)'
          }}>
            <div style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <TrendingUp size={14} color="#8b5cf6" /> Today's Total Sales
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#8b5cf6', marginTop: '0.35rem' }}>
                ₹{fmt(metrics.totalSales)}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                {metrics.billCount} Bills Generated
              </div>
            </div>

            <div style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <DollarSign size={14} color="#22c55e" /> Cash in Hand
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#22c55e', marginTop: '0.35rem' }}>
                ₹{fmt(metrics.cashSales)}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                Cash Counter Sales
              </div>
            </div>

            <div style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <CreditCard size={14} color="#3b82f6" /> UPI / Bank Sales
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#3b82f6', marginTop: '0.35rem' }}>
                ₹{fmt(metrics.upiSales)}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                Digital Settlements
              </div>
            </div>

            <div style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AlertTriangle size={14} color="#f59e0b" /> Credit Given (Udhaari)
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#f59e0b', marginTop: '0.35rem' }}>
                ₹{fmt(metrics.creditSales)}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                Debtor Ledger Dues
              </div>
            </div>

            <div style={{ padding: '0.85rem', borderRadius: '0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Receipt size={14} color="#0ea5e9" /> Collections Today
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0ea5e9', marginTop: '0.35rem' }}>
                ₹{fmt(metrics.collections)}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                {metrics.receiptCount} Receipts entered
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── 2. Schedule & Channel Settings ─────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
        
        {/* Schedule & Recipient */}
        <div className="glass-panel" style={{
          padding: '1.5rem', borderRadius: '1.1rem',
          background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
          display: 'flex', flexDirection: 'column', gap: '1.2rem'
        }}>
          <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Clock size={17} color="#8b5cf6" /> Dispatch Schedule &amp; Recipient
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
              Evening Dispatch Time (24-hour format)
            </label>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="time"
                value={settings.time}
                onChange={e => setSettings(p => ({ ...p, time: e.target.value }))}
                style={{
                  padding: '0.65rem 0.85rem', borderRadius: '0.6rem',
                  background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)', fontSize: '0.95rem', fontWeight: 700, width: '150px'
                }}
              />
              <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                Recommended: <strong>20:30 (8:30 PM)</strong> when day counter closes
              </span>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
              Owner Recipient WhatsApp Number
            </label>
            <input
              type="text"
              value={settings.recipientPhone}
              onChange={e => setSettings(p => ({ ...p, recipientPhone: e.target.value }))}
              placeholder="e.g. 7020954451"
              style={{
                width: '100%', padding: '0.65rem 0.85rem', borderRadius: '0.6rem',
                background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)', fontSize: '0.86rem', boxSizing: 'border-box'
              }}
            />
            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
              The report will be sent privately to this mobile number via WhatsApp.
            </div>
          </div>

          {/* Module Content Toggles */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid var(--glass-border)' }}>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                Include Top 3 Best-Selling Products
              </span>
              <input
                type="checkbox"
                checked={settings.includeTopItems}
                onChange={e => setSettings(p => ({ ...p, includeTopItems: e.target.checked }))}
                style={{ width: '17px', height: '17px', accentColor: '#8b5cf6' }}
              />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: 600 }}>
                Include Cash vs UPI vs Udhaari Breakdown
              </span>
              <input
                type="checkbox"
                checked={settings.includeSettlement}
                onChange={e => setSettings(p => ({ ...p, includeSettlement: e.target.checked }))}
                style={{ width: '17px', height: '17px', accentColor: '#8b5cf6' }}
              />
            </label>
          </div>
        </div>

        {/* Message Template Editor */}
        <div className="glass-panel" style={{
          padding: '1.5rem', borderRadius: '1.1rem',
          background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
          display: 'flex', flexDirection: 'column', gap: '0.85rem'
        }}>
          <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Smartphone size={17} color="#8b5cf6" /> Customizable Message Template
          </div>

          <textarea
            rows={9}
            value={settings.template}
            onChange={e => setSettings(p => ({ ...p, template: e.target.value }))}
            style={{
              width: '100%', padding: '0.75rem 0.9rem', borderRadius: '0.65rem',
              background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
              color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace',
              resize: 'vertical', boxSizing: 'border-box', lineHeight: 1.45
            }}
          />
          <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
            Placeholders: <code>{`{{date}}, {{shopName}}, {{totalSales}}, {{billCount}}, {{cashSales}}, {{upiSales}}, {{creditSales}}, {{collections}}, {{receiptCount}}, {{topItemsList}}, {{creditBreachCount}}`}</code>
          </div>
        </div>
      </div>

      {/* ── 3. Live Simulated WhatsApp Preview ─────────────────────────────── */}
      <div className="glass-panel" style={{
        padding: '1.25rem 1.5rem', borderRadius: '1rem',
        background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)'
      }}>
        <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.85rem' }}>
          <Eye size={17} color="#8b5cf6" /> Live Simulated WhatsApp Message Preview (Real Today's Data)
        </div>

        <div style={{
          padding: '1.1rem 1.25rem', borderRadius: '0.75rem',
          background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
          fontFamily: 'monospace', fontSize: '0.82rem', whiteSpace: 'pre-wrap', lineHeight: 1.5,
          color: 'var(--text-primary)'
        }}>
          {previewMessage}
        </div>
      </div>

      {/* ── 4. Test Dispatch Toolbar & Save Action Bar ─────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: '1rem', padding: '1.25rem 1.5rem',
        background: 'var(--bg-secondary)', borderRadius: '1rem', border: '1px solid var(--glass-border)'
      }}>
        {/* Test Dispatch Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            <Send size={15} color="#8b5cf6" /> Test Dispatch:
          </div>
          <input
            type="text"
            value={testMobile}
            onChange={e => setTestMobile(e.target.value)}
            placeholder="10-digit mobile number"
            style={{
              padding: '0.55rem 0.85rem', borderRadius: '0.55rem',
              background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
              color: 'var(--text-primary)', fontSize: '0.84rem', width: '180px'
            }}
          />
          <button
            onClick={handleTestAlert}
            disabled={testing}
            className="btn btn-ghost"
            style={{
              padding: '0.55rem 1rem', fontSize: '0.82rem', gap: '0.4rem',
              background: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6', border: '1px solid rgba(139, 92, 246, 0.3)'
            }}
          >
            {testing ? <><RefreshCw size={14} className="spin" /> Sending Digest…</> : <><Send size={14} /> Send Test Digest Now</>}
          </button>

          {testResult && (
            <span style={{
              fontSize: '0.76rem', fontWeight: 600, padding: '0.3rem 0.65rem', borderRadius: '0.4rem',
              background: testResult.success ? 'rgba(34, 197, 94, 0.12)' : 'rgba(239, 68, 68, 0.12)',
              color: testResult.success ? '#22c55e' : '#ef4444',
              border: `1px solid ${testResult.success ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
            }}>
              {testResult.success ? <Check size={13} /> : <AlertCircle size={13} />}
              {testResult.success ? 'Daily closing digest dispatched!' : (testResult.error || 'Failed to dispatch')}
            </span>
          )}
        </div>

        {/* Save Settings Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {saveSuccess && (
            <span style={{ fontSize: '0.8rem', color: '#22c55e', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <CheckCircle2 size={16} /> Preferences Saved!
            </span>
          )}
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary"
            style={{
              padding: '0.65rem 1.4rem', fontSize: '0.88rem', fontWeight: 700, gap: '0.5rem',
              background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
              border: '1px solid #8b5cf6',
              boxShadow: '0 4px 14px rgba(139, 92, 246, 0.3)'
            }}
          >
            {saving ? <><RefreshCw size={16} className="spin" /> Saving…</> : <><Save size={16} /> Save Digest Settings</>}
          </button>
        </div>
      </div>

    </div>
  );
}

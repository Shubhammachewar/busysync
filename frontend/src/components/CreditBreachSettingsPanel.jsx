/* eslint-disable react-hooks/exhaustive-deps, react-refresh/only-export-components, no-unused-vars */
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  AlertTriangle, 
  CheckCircle2, 
  ShieldAlert, 
  Smartphone, 
  Send, 
  Save, 
  RefreshCw, 
  Eye, 
  Zap, 
  Clock, 
  Filter,
  Check,
  AlertCircle
} from 'lucide-react';

export default function CreditBreachSettingsPanel() {
  const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  const [settings, setSettings] = useState({
    enabled: true,
    notifyOwner: true,
    notifyCustomer: true,
    ownerPhone: '',
    shopPhone: '',
    shopName: '',
    upiId: '',
    includeUpi: true,
    minLimit: 0,
    throttleHours: 12,
    ownerTemplate: '',
    customerTemplate: ''
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [testMobile, setTestMobile] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [previewTab, setPreviewTab] = useState('owner');

  useEffect(() => {
    fetchSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function fetchSettings() {
    try {
      setLoading(true);
      const res = await fetch(`http://${host}:3001/api/crm/credit-breach/settings`);
      const data = await res.json();
      if (data.success && data.settings) {
        setSettings(data.settings);
        if (data.settings.ownerPhone && !testMobile) {
          setTestMobile(data.settings.ownerPhone);
        }
      }
    } catch (err) {
      console.error('Failed to load credit breach settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setSaveSuccess(false);
      const res = await fetch(`http://${host}:3001/api/crm/credit-breach/settings`, {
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
      const res = await fetch(`http://${host}:3001/api/crm/credit-breach/test-alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetMobile: testMobile,
          sendCustomerSample: settings.notifyCustomer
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
        Loading Credit Limit &amp; Breach Alert Settings…
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', padding: '0.25rem 0' }}>
      
      {/* ── 1. Hero Overview & Master Engine Switch ───────────────────────── */}
      <div className="glass-panel" style={{
        padding: '1.75rem',
        borderRadius: '1.25rem',
        background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.08) 0%, rgba(245, 158, 11, 0.04) 50%, var(--bg-elevated) 100%)',
        border: '1.5px solid rgba(239, 68, 68, 0.25)',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{
              width: '46px', height: '46px', borderRadius: '12px',
              background: settings.enabled ? 'rgba(239, 68, 68, 0.15)' : 'var(--bg-tertiary)',
              color: settings.enabled ? '#ef4444' : 'var(--text-tertiary)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              border: `1.5px solid ${settings.enabled ? 'rgba(239, 68, 68, 0.4)' : 'var(--glass-border)'}`
            }}>
              <ShieldAlert size={26} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Automated Credit Limit &amp; Overdue Days Breach Alerts
                </h3>
                <span style={{
                  padding: '0.2rem 0.65rem', borderRadius: '99px', fontSize: '0.72rem', fontWeight: 800,
                  background: settings.enabled ? 'rgba(34, 197, 94, 0.15)' : 'rgba(156, 163, 175, 0.15)',
                  color: settings.enabled ? '#22c55e' : '#9ca3af',
                  border: `1px solid ${settings.enabled ? 'rgba(34, 197, 94, 0.3)' : 'rgba(156, 163, 175, 0.3)'}`,
                  display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: settings.enabled ? '#22c55e' : '#9ca3af', display: 'inline-block' }} />
                  {settings.enabled ? 'ENGINE ACTIVE' : 'ENGINE DISABLED'}
                </span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                Monitors every newly saved sales bill in BUSY. Triggers instant WhatsApp alerts when customer outstanding balance &gt; <code>creditLimit</code> or unpaid age &gt; <code>creditDays</code>.
              </div>
            </div>
          </div>

          {/* Master Engine Switch */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: settings.enabled ? '#22c55e' : 'var(--text-tertiary)' }}>
              {settings.enabled ? 'Master Switch ON' : 'Master Switch OFF'}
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
                backgroundColor: settings.enabled ? '#22c55e' : 'var(--glass-border)',
                transition: '0.25s', borderRadius: '34px',
                border: `1px solid ${settings.enabled ? '#16a34a' : 'transparent'}`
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

        {/* Feature Highlights Banner */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem',
          paddingTop: '1rem', borderTop: '1px solid var(--glass-border)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Zap size={16} color="#f59e0b" />
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              <strong>Real-Time BDS Watcher:</strong> Evaluates bill instantly
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Smartphone size={16} color="#3b82f6" />
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              <strong>Dual Dispatch:</strong> Owner Warning + Customer Notice
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Clock size={16} color="#10b981" />
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              <strong>Anti-Spam Throttling:</strong> Configurable cooldown
            </span>
          </div>
        </div>
      </div>

      {/* ── 2. Dual Channels (Store Owner & Customer Courtesy Notice) ─────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
        
        {/* CHANNEL 1: STORE OWNER WARNING */}
        <div className="glass-panel" style={{
          padding: '1.5rem', borderRadius: '1.1rem',
          background: 'var(--bg-secondary)',
          border: `1.5px solid ${settings.notifyOwner ? 'rgba(239, 68, 68, 0.35)' : 'var(--glass-border)'}`,
          display: 'flex', flexDirection: 'column', gap: '1.1rem',
          transition: 'all 0.2s ease'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <div style={{
                width: '34px', height: '34px', borderRadius: '0.5rem',
                background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <AlertTriangle size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>1. Store Owner WhatsApp Alert</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Instant high-priority warning message to store management</div>
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: settings.notifyOwner ? '#ef4444' : 'var(--text-secondary)' }}>
                {settings.notifyOwner ? 'ON' : 'OFF'}
              </span>
              <div style={{
                width: '40px', height: '22px', borderRadius: '12px',
                background: settings.notifyOwner ? '#ef4444' : 'var(--glass-border)',
                position: 'relative', transition: 'all 0.25s ease'
              }}>
                <input
                  type="checkbox"
                  checked={settings.notifyOwner}
                  onChange={e => setSettings(p => ({ ...p, notifyOwner: e.target.checked }))}
                  style={{ opacity: 0, width: '100%', height: '100%', cursor: 'pointer' }}
                />
                <div style={{
                  width: '16px', height: '16px', borderRadius: '50%', background: '#fff',
                  position: 'absolute', top: '3px',
                  left: settings.notifyOwner ? '21px' : '3px',
                  transition: 'all 0.25s ease',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                }} />
              </div>
            </label>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
              Designated Owner Mobile Number
            </label>
            <input
              type="text"
              value={settings.ownerPhone}
              onChange={e => setSettings(p => ({ ...p, ownerPhone: e.target.value }))}
              placeholder="e.g. 7020954451 (Default Store Mobile)"
              style={{
                width: '100%', padding: '0.65rem 0.85rem', borderRadius: '0.6rem',
                background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)', fontSize: '0.86rem', boxSizing: 'border-box'
              }}
            />
            <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
              Leave blank to default to Store Mobile ({settings.shopPhone || 'Not set'})
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
              Owner Message Template
            </label>
            <textarea
              rows={6}
              value={settings.ownerTemplate}
              onChange={e => setSettings(p => ({ ...p, ownerTemplate: e.target.value }))}
              style={{
                width: '100%', padding: '0.65rem 0.85rem', borderRadius: '0.6rem',
                background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace',
                resize: 'vertical', boxSizing: 'border-box', lineHeight: 1.45
              }}
            />
            <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>
              Placeholders: <code>{`{{shopName}}, {{partyName}}, {{partyMobile}}, {{invoiceNo}}, {{billAmount}}, {{currentBalance}}, {{creditLimit}}, {{excessAmount}}, {{overdueDays}}`}</code>
            </div>
          </div>
        </div>

        {/* CHANNEL 2: CUSTOMER COURTESY NOTICE */}
        <div className="glass-panel" style={{
          padding: '1.5rem', borderRadius: '1.1rem',
          background: 'var(--bg-secondary)',
          border: `1.5px solid ${settings.notifyCustomer ? 'rgba(59, 130, 246, 0.35)' : 'var(--glass-border)'}`,
          display: 'flex', flexDirection: 'column', gap: '1.1rem',
          transition: 'all 0.2s ease'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <div style={{
                width: '34px', height: '34px', borderRadius: '0.5rem',
                background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6',
                display: 'flex', alignItems: 'center', justifyContent: 'center'
              }}>
                <Smartphone size={18} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>2. Customer Courtesy Notice</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Direct polite WhatsApp notification to customer with 1-tap UPI payment</div>
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: settings.notifyCustomer ? '#3b82f6' : 'var(--text-secondary)' }}>
                {settings.notifyCustomer ? 'ON' : 'OFF'}
              </span>
              <div style={{
                width: '40px', height: '22px', borderRadius: '12px',
                background: settings.notifyCustomer ? '#3b82f6' : 'var(--glass-border)',
                position: 'relative', transition: 'all 0.25s ease'
              }}>
                <input
                  type="checkbox"
                  checked={settings.notifyCustomer}
                  onChange={e => setSettings(p => ({ ...p, notifyCustomer: e.target.checked }))}
                  style={{ opacity: 0, width: '100%', height: '100%', cursor: 'pointer' }}
                />
                <div style={{
                  width: '16px', height: '16px', borderRadius: '50%', background: '#fff',
                  position: 'absolute', top: '3px',
                  left: settings.notifyCustomer ? '21px' : '3px',
                  transition: 'all 0.25s ease',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
                }} />
              </div>
            </label>
          </div>

          {/* 1-Tap UPI Link Toggle Option */}
          <div style={{
            padding: '0.75rem 0.95rem', borderRadius: '0.65rem',
            background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between'
          }}>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>Include Direct 1-Tap UPI Deep Link</div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                Active UPI ID: <strong>{settings.upiId || 'paytmqr66waib@ptys'}</strong>
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.includeUpi}
                onChange={e => setSettings(p => ({ ...p, includeUpi: e.target.checked }))}
                style={{ cursor: 'pointer', width: '18px', height: '18px', accentColor: 'var(--accent-primary)' }}
              />
            </label>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
              Customer Message Template (Marathi / Bilingual)
            </label>
            <textarea
              rows={6}
              value={settings.customerTemplate}
              onChange={e => setSettings(p => ({ ...p, customerTemplate: e.target.value }))}
              style={{
                width: '100%', padding: '0.65rem 0.85rem', borderRadius: '0.6rem',
                background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace',
                resize: 'vertical', boxSizing: 'border-box', lineHeight: 1.45
              }}
            />
            <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>
              Placeholders: <code>{`{{shopName}}, {{partyName}}, {{invoiceNo}}, {{billAmount}}, {{currentBalance}}, {{creditLimit}}, {{excessAmount}}, {{upiBlock}}`}</code>
            </div>
          </div>
        </div>
      </div>

      {/* ── 3. Configuration Controls (Throttle Cooldown & Min Limit) ───────── */}
      <div className="glass-panel" style={{
        padding: '1.25rem 1.5rem', borderRadius: '1rem',
        background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem'
      }}>
        <div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
            <Clock size={15} color="#10b981" /> Anti-Spam Notification Cooldown
          </label>
          <select
            value={settings.throttleHours}
            onChange={e => setSettings(p => ({ ...p, throttleHours: parseInt(e.target.value, 10) }))}
            style={{
              width: '100%', padding: '0.65rem 0.85rem', borderRadius: '0.6rem',
              background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
              color: 'var(--text-primary)', fontSize: '0.86rem'
            }}
          >
            <option value={6}>6 Hours (Strict alerts)</option>
            <option value={12}>12 Hours (Recommended: Once per shift / day)</option>
            <option value={24}>24 Hours (Once per day per customer)</option>
            <option value={48}>48 Hours (Relaxed)</option>
          </select>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.35rem' }}>
            Prevents notification fatigue if a customer has multiple purchases on the same date.
          </div>
        </div>

        <div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
            <Filter size={15} color="#3b82f6" /> Minimum Credit Limit Filter (₹)
          </label>
          <input
            type="number"
            value={settings.minLimit}
            onChange={e => setSettings(p => ({ ...p, minLimit: parseFloat(e.target.value) || 0 }))}
            placeholder="e.g. 1000"
            style={{
              width: '100%', padding: '0.65rem 0.85rem', borderRadius: '0.6rem',
              background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
              color: 'var(--text-primary)', fontSize: '0.86rem', boxSizing: 'border-box'
            }}
          />
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.35rem' }}>
            Only monitor parties whose credit limit is greater than this amount (0 = monitor all).
          </div>
        </div>
      </div>

      {/* ── 4. Live Simulated WhatsApp Message Preview ─────────────────────── */}
      <div className="glass-panel" style={{
        padding: '1.25rem 1.5rem', borderRadius: '1rem',
        background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Eye size={17} color="var(--accent-primary)" /> Live Simulated WhatsApp Message Preview
          </div>

          <div style={{ display: 'flex', gap: '0.4rem', background: 'var(--bg-elevated)', padding: '0.25rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)' }}>
            <button
              onClick={() => setPreviewTab('owner')}
              style={{
                padding: '0.35rem 0.85rem', borderRadius: '0.4rem', border: 'none',
                fontSize: '0.75rem', fontWeight: previewTab === 'owner' ? 700 : 500,
                background: previewTab === 'owner' ? '#ef4444' : 'transparent',
                color: previewTab === 'owner' ? '#fff' : 'var(--text-secondary)',
                cursor: 'pointer', transition: 'all 0.15s ease'
              }}
            >
              Store Owner Warning
            </button>
            <button
              onClick={() => setPreviewTab('customer')}
              style={{
                padding: '0.35rem 0.85rem', borderRadius: '0.4rem', border: 'none',
                fontSize: '0.75rem', fontWeight: previewTab === 'customer' ? 700 : 500,
                background: previewTab === 'customer' ? '#3b82f6' : 'transparent',
                color: previewTab === 'customer' ? '#fff' : 'var(--text-secondary)',
                cursor: 'pointer', transition: 'all 0.15s ease'
              }}
            >
              Customer Courtesy Notice
            </button>
          </div>
        </div>

        <div style={{
          padding: '1.1rem 1.25rem', borderRadius: '0.75rem',
          background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
          fontFamily: 'monospace', fontSize: '0.82rem', whiteSpace: 'pre-wrap', lineHeight: 1.5,
          color: 'var(--text-primary)'
        }}>
          {previewTab === 'owner' ? (
            settings.ownerTemplate
              .replaceAll('{{shopName}}', settings.shopName || 'Shubham Krushi Kendra')
              .replaceAll('{{shopPhone}}', settings.shopPhone || '7020954451')
              .replaceAll('{{partyName}}', 'Pujesh Krushi Kendra')
              .replaceAll('{{partyMobile}}', '9422116824')
              .replaceAll('{{invoiceNo}}', '26-27/INV0138')
              .replaceAll('{{billAmount}}', '45,000')
              .replaceAll('{{currentBalance}}', '1,12,400')
              .replaceAll('{{creditLimit}}', '50,000')
              .replaceAll('{{excessAmount}}', '62,400')
              .replaceAll('{{percentOver}}', '124.8')
              .replaceAll('{{creditDays}}', '15')
              .replaceAll('{{overdueDays}}', '32')
          ) : (
            settings.customerTemplate
              .replaceAll('{{shopName}}', settings.shopName || 'Shubham Krushi Kendra')
              .replaceAll('{{shopPhone}}', settings.shopPhone || '7020954451')
              .replaceAll('{{partyName}}', 'Pujesh Krushi Kendra')
              .replaceAll('{{invoiceNo}}', '26-27/INV0138')
              .replaceAll('{{billAmount}}', '45,000')
              .replaceAll('{{currentBalance}}', '1,12,400')
              .replaceAll('{{creditLimit}}', '50,000')
              .replaceAll('{{excessAmount}}', '62,400')
              .replaceAll('{{upiBlock}}', settings.includeUpi ? `💳 *UPI द्वारे त्वरित पेमेंट करा:*\n👉 upi://pay?pa=${settings.upiId || 'paytmqr66waib@ptys'}&pn=Shubham+Krushi+Kendra&am=62400&cu=INR\nUPI ID: *${settings.upiId || 'paytmqr66waib@ptys'}*` : `UPI ID: *${settings.upiId || 'paytmqr66waib@ptys'}*`)
          )}
        </div>
      </div>

      {/* ── 5. Test Dispatch Toolbar & Save Action Bar ─────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: '1rem', padding: '1.25rem 1.5rem',
        background: 'var(--bg-secondary)', borderRadius: '1rem', border: '1px solid var(--glass-border)'
      }}>
        {/* Test Dispatch Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            <Send size={15} color="#3b82f6" /> Test Dispatch:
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
              background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.3)'
            }}
          >
            {testing ? <><RefreshCw size={14} className="spin" /> Sending Sample…</> : <><Send size={14} /> Send Sample Alert</>}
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
              {testResult.success ? 'Sample alert dispatched!' : (testResult.error || 'Failed to dispatch')}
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
              background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
              border: '1px solid #ef4444',
              boxShadow: '0 4px 14px rgba(239, 68, 68, 0.3)'
            }}
          >
            {saving ? <><RefreshCw size={16} className="spin" /> Saving…</> : <><Save size={16} /> Save Alert Settings</>}
          </button>
        </div>
      </div>

    </div>
  );
}

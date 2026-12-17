import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, RefreshCw, CheckCircle2, AlertCircle, Save, PlugZap, RotateCcw, FolderSearch, Send, Search } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const VOUCHER_TYPES = [
  { key: 'sale', label: 'Sale / Tax Invoice' },
  { key: 'purchase', label: 'Purchase' },
  { key: 'sale_return', label: 'Sale Return / Credit Note' },
  { key: 'purchase_return', label: 'Purchase Return / Debit Note' },
  { key: 'payment', label: 'Payment' },
  { key: 'receipt', label: 'Receipt' },
  { key: 'journal', label: 'Journal / Contra' }
];

const ERP_SOURCES = [
  { id: 'tally', label: 'TallyPrime (XML Port 9000)' },
  { id: 'marg', label: 'Marg ERP (DBF / Export Watch)' },
  { id: 'advpack', label: 'AdvPACK / PFA 9.1 (Local DB)' }
];

const TEMPLATE_VARS = ['{party_name}', '{voucher_type}', '{voucher_no}', '{amount}', '{date}', '{passbook_link}'];
const DEFAULT_TEMPLATE = 'Dear {party_name}, your {voucher_type} #{voucher_no} for ₹{amount} dated {date} has been recorded. View ledger: {passbook_link}';

const ErpAutoSharePanel = () => {
  const { activeCompanyId } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [testResult, setTestResult] = useState(null);
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({ sentToday: 0, skippedNoPhone: 0, totalLogged: 0 });
  const [logFilter, setLogFilter] = useState('ALL');
  const [logSearch, setLogSearch] = useState('');
  const [templateType, setTemplateType] = useState('sale');
  const [testPhone, setTestPhone] = useState('');
  const [config, setConfig] = useState({
    enabled: false,
    erp_source: 'tally',
    tally_url: 'http://localhost:9000',
    watch_folder: '',
    voucher_types: {
      sale: true,
      purchase: false,
      sale_return: true,
      purchase_return: false,
      payment: true,
      receipt: true,
      journal: false
    },
    message_templates: {},
    attach_pdf: true,
    auto_send: true,
    never_resend_on_edit: true,
    cutoff_timestamp: ''
  });

  const getHeaders = () => {
    const token = localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(activeCompanyId ? { 'x-company-id': activeCompanyId } : {})
    };
  };

  const loadData = async (search = logSearch) => {
    setLoading(true);
    try {
      const headers = getHeaders();
      const [cfgRes, logRes] = await Promise.all([
        fetch(`/api/whatsapp/erp-autoshare/config?companyId=${encodeURIComponent(activeCompanyId || 'default')}`, { headers }),
        fetch(`/api/whatsapp/erp-autoshare/logs?companyId=${encodeURIComponent(activeCompanyId || 'default')}&limit=50&search=${encodeURIComponent(search || '')}`, { headers })
      ]);
      const cfgJson = await cfgRes.json();
      const logJson = await logRes.json();
      if (cfgJson?.success && cfgJson.config) setConfig(cfgJson.config);
      if (logJson?.success && Array.isArray(logJson.logs)) {
        setLogs(logJson.logs);
        if (logJson.stats) setStats(logJson.stats);
      }
    } catch {
      setStatusMsg('Failed to load ERP Auto-Share settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeCompanyId]);

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg('');
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/config', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ...config, companyId: activeCompanyId || 'default' })
      });
      const json = await res.json();
      if (json?.success) {
        setStatusMsg('Saved! Duplicate-protection guard is active.');
        if (json.cutoff_timestamp) {
          setConfig(prev => ({ ...prev, cutoff_timestamp: json.cutoff_timestamp }));
        }
      } else {
        setStatusMsg(json?.error || 'Failed to save settings');
      }
    } catch (e) {
      setStatusMsg(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/test-connection', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          erp_source: config.erp_source,
          tally_url: config.tally_url,
          watch_folder: config.watch_folder
        })
      });
      const json = await res.json();
      setTestResult(json);
    } catch (e) {
      setTestResult({ success: false, message: e.message || 'Connection test failed' });
    } finally {
      setTesting(false);
    }
  };

  const handleAutoDetect = async () => {
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/auto-detect', { headers: getHeaders() });
      const json = await res.json();
      const match = (json?.detected || []).find(d => d.erp === config.erp_source) || json?.detected?.[0];
      if (match) {
        setConfig(prev => ({ ...prev, watch_folder: match.path }));
        setTestResult({ reachable: true, message: `Detected folder: ${match.path}` });
      } else {
        setTestResult({ reachable: false, message: 'No default ERP folders found on C:\\ or D:\\' });
      }
    } catch { /* ignore */ }
  };

  const handleTestSend = async () => {
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/test-send', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ phone: testPhone, message: previewMessage })
      });
      const json = await res.json();
      setTestResult({ reachable: Boolean(json?.success), message: json?.message || json?.error || 'Test send failed' });
    } catch (e) {
      setTestResult({ reachable: false, message: e.message || 'Test send failed' });
    }
  };

  const handleRetry = async (id) => {
    try {
      const res = await fetch(`/api/whatsapp/erp-autoshare/retry/${id}`, {
        method: 'POST',
        headers: getHeaders()
      });
      const json = await res.json();
      if (json?.success) loadData();
    } catch { /* ignore */ }
  };

  const toggleVoucherType = (key) => {
    setConfig(prev => ({
      ...prev,
      voucher_types: { ...prev.voucher_types, [key]: !prev.voucher_types?.[key] }
    }));
  };

  const insertVar = (v) => {
    const current = config.message_templates?.[templateType] ?? DEFAULT_TEMPLATE;
    setConfig(prev => ({
      ...prev,
      message_templates: { ...prev.message_templates, [templateType]: `${current} ${v}`.trim() }
    }));
  };

  const activeTemplate = config.message_templates?.[templateType] ?? DEFAULT_TEMPLATE;
  const previewMessage = useMemo(() => {
    return activeTemplate
      .replace(/\{party_name\}/g, 'Nitin Marketing')
      .replace(/\{voucher_type\}/g, VOUCHER_TYPES.find(v => v.key === templateType)?.label || 'Sale')
      .replace(/\{voucher_no\}/g, 'INV-2627/1042')
      .replace(/\{amount\}/g, '24,500')
      .replace(/\{date\}/g, new Date().toLocaleDateString('en-IN'))
      .replace(/\{passbook_link\}/g, 'https://pay.busysync.in/p/demo');
  }, [activeTemplate, templateType]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'ALL') return logs;
    return logs.filter(l => l.status === logFilter);
  }, [logs, logFilter]);

  return (
    <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldCheck size={18} color="#10b981" />
              <span>External ERP Auto-Share (Tally, Marg &amp; AdvPACK)</span>
            </h3>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '0.15rem 0.55rem',
              borderRadius: '999px',
              background: config.enabled ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
              color: config.enabled ? '#10b981' : '#f59e0b'
            }}>
              {config.enabled ? '● Active • Duplicate-Protected' : '○ Paused'}
            </span>
          </div>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Automatically share new vouchers on WhatsApp with duplicate protection so the same invoice is never sent twice.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn-secondary" onClick={handleTestConnection} disabled={testing}>
            <PlugZap size={14} /> {testing ? 'Testing...' : 'Test Connection'}
          </button>
          <button type="button" className="btn-secondary" onClick={() => loadData()} disabled={loading}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button type="button" className="btn-primary" onClick={handleSave} disabled={saving}>
            <Save size={14} /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {testResult && (
        <div style={{
          padding: '0.6rem 0.85rem',
          borderRadius: '8px',
          background: testResult.reachable ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
          border: `1px solid ${testResult.reachable ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`,
          fontSize: '0.82rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem'
        }}>
          {testResult.reachable ? <CheckCircle2 size={15} color="#10b981" /> : <AlertCircle size={15} color="#ef4444" />}
          <span>{testResult.message}</span>
        </div>
      )}

      {statusMsg && (
        <div style={{ padding: '0.6rem 0.85rem', borderRadius: '8px', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle2 size={15} color="#10b981" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, marginBottom: '0.75rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig(prev => ({ ...prev, enabled: e.target.checked }))}
            />
            <span>Enable External ERP Auto-Share</span>
          </label>

          <div style={{ marginBottom: '0.75rem' }}>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.3rem' }}>Source Accounting Software</label>
            <select
              value={config.erp_source}
              onChange={(e) => setConfig(prev => ({ ...prev, erp_source: e.target.value }))}
              style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
            >
              {ERP_SOURCES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>

          {config.erp_source === 'tally' ? (
            <div style={{ marginBottom: '0.75rem' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.3rem' }}>Tally XML Server URL</label>
              <input
                type="text"
                value={config.tally_url}
                onChange={(e) => setConfig(prev => ({ ...prev, tally_url: e.target.value }))}
                placeholder="http://localhost:9000"
                style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
              />
            </div>
          ) : (
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Data / Export Watch Folder</label>
                <button type="button" onClick={handleAutoDetect} className="btn-secondary" style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem' }}>
                  <FolderSearch size={12} /> Auto-Detect
                </button>
              </div>
              <input
                type="text"
                value={config.watch_folder}
                onChange={(e) => setConfig(prev => ({ ...prev, watch_folder: e.target.value }))}
                placeholder="C:\MargERP or C:\AdvPACK"
                style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
              />
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.82rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={config.attach_pdf} onChange={(e) => setConfig(prev => ({ ...prev, attach_pdf: e.target.checked }))} />
              <span>Attach PDF Invoice / Voucher</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={config.never_resend_on_edit} onChange={(e) => setConfig(prev => ({ ...prev, never_resend_on_edit: e.target.checked }))} />
              <span>Never re-send if voucher is edited</span>
            </label>
          </div>
          {config.cutoff_timestamp && (
            <div style={{ marginTop: '0.65rem', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
              Ignore Old Vouchers Before: {new Date(config.cutoff_timestamp).toLocaleString()}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: '1rem' }}>
          <div style={{ fontWeight: 700, marginBottom: '0.65rem', fontSize: '0.9rem' }}>Voucher Types &amp; Message Template</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.85rem' }}>
            {VOUCHER_TYPES.map(v => (
              <label key={v.key} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(config.voucher_types?.[v.key])}
                  onChange={() => toggleVoucherType(v.key)}
                />
                <span>{v.label}</span>
              </label>
            ))}
          </div>

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.7rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>WhatsApp Template</span>
              <select
                value={templateType}
                onChange={(e) => setTemplateType(e.target.value)}
                style={{ fontSize: '0.76rem', padding: '0.2rem 0.4rem', borderRadius: '5px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
              >
                {VOUCHER_TYPES.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}
              </select>
            </div>
            <textarea
              rows={2}
              value={activeTemplate}
              onChange={(e) => setConfig(prev => ({
                ...prev,
                message_templates: { ...prev.message_templates, [templateType]: e.target.value }
              }))}
              style={{ width: '100%', fontSize: '0.78rem', padding: '0.45rem', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.35rem' }}>
              {TEMPLATE_VARS.map(v => (
                <button
                  key={v}
                  type="button"
                  onClick={() => insertVar(v)}
                  style={{ fontSize: '0.68rem', padding: '0.12rem 0.4rem', borderRadius: '4px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                >
                  +{v}
                </button>
              ))}
            </div>
            <div style={{ marginTop: '0.55rem', padding: '0.5rem 0.65rem', borderRadius: '8px', background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)', fontSize: '0.75rem', color: 'var(--text-primary)' }}>
              <strong>Preview:</strong> {previewMessage}
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.55rem' }}>
              <input
                type="text"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="Test WhatsApp # (10 digits)"
                style={{ flex: 1, fontSize: '0.76rem', padding: '0.35rem 0.5rem', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
              />
              <button type="button" onClick={handleTestSend} className="btn-secondary" style={{ fontSize: '0.76rem', padding: '0.35rem 0.65rem' }}>
                <Send size={12} /> Send Test
              </button>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
        <div className="card" style={{ padding: '0.75rem 1rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Sent Today</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#10b981' }}>{stats.sentToday || 0}</div>
        </div>
        <div className="card" style={{ padding: '0.75rem 1rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Total Protected Vouchers</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{stats.totalLogged || 0}</div>
        </div>
        <div className="card" style={{ padding: '0.75rem 1rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>Skipped (No Phone)</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f59e0b' }}>{stats.skippedNoPhone || 0}</div>
        </div>
      </div>

      <div className="card" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <AlertCircle size={15} color="#38bdf8" />
            <span>Sent History (Duplicate-Protected)</span>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: '0.5rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => { setLogSearch(e.target.value); loadData(e.target.value); }}
                placeholder="Search voucher # or party..."
                style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem 0.25rem 1.6rem', borderRadius: '6px', border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
              />
            </div>
            {['ALL', 'SENT', 'FAILED', 'SKIPPED_NO_PHONE'].map(st => (
              <button
                key={st}
                type="button"
                onClick={() => setLogFilter(st)}
                style={{
                  fontSize: '0.72rem',
                  padding: '0.2rem 0.55rem',
                  borderRadius: '999px',
                  border: '1px solid var(--border-subtle)',
                  background: logFilter === st ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                  color: logFilter === st ? '#fff' : 'var(--text-secondary)',
                  cursor: 'pointer'
                }}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
        {filteredLogs.length === 0 ? (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>No external ERP vouchers in this view yet.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', fontSize: '0.78rem', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '0.4rem' }}>ERP</th>
                  <th style={{ padding: '0.4rem' }}>Type</th>
                  <th style={{ padding: '0.4rem' }}>Voucher #</th>
                  <th style={{ padding: '0.4rem' }}>Party</th>
                  <th style={{ padding: '0.4rem' }}>Amount</th>
                  <th style={{ padding: '0.4rem' }}>Status</th>
                  <th style={{ padding: '0.4rem' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map(row => (
                  <tr key={row.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.4rem', textTransform: 'uppercase' }}>{row.erp_source}</td>
                    <td style={{ padding: '0.4rem' }}>{row.voucher_type}</td>
                    <td style={{ padding: '0.4rem', fontWeight: 600 }}>{row.voucher_no}</td>
                    <td style={{ padding: '0.4rem' }}>{row.party_name || row.party_phone || '—'}</td>
                    <td style={{ padding: '0.4rem' }}>₹{Number(row.amount || 0).toLocaleString('en-IN')}</td>
                    <td style={{ padding: '0.4rem', color: row.status === 'SENT' ? '#10b981' : '#f59e0b', fontWeight: 600 }}>{row.status}</td>
                    <td style={{ padding: '0.4rem' }}>
                      {row.status === 'FAILED' && (
                        <button type="button" onClick={() => handleRetry(row.id)} className="btn-secondary" style={{ fontSize: '0.72rem', padding: '0.15rem 0.45rem' }}>
                          <RotateCcw size={12} /> Retry
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default ErpAutoSharePanel;

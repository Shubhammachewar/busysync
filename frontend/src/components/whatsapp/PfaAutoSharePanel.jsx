import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck, RefreshCw, Save,
  Send, Search, Radio, Sparkles, Layout, ExternalLink,
  Phone, Power, ListFilter, X
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import PfaMessageCustomizer from './PfaMessageCustomizer';
import { DEFAULT_PFA_EXTRA_UI } from './pfaCustomizerConfig';

const DEFAULT_EXTRA = DEFAULT_PFA_EXTRA_UI;

export default function PfaAutoSharePanel() {
  const navigate = useNavigate();
  const { activeCompanyId, selectedCompany } = useAuth();
  const companyCode = selectedCompany?.companyCode || selectedCompany?.code || '';

  const [subTab, setSubTab] = useState('studio'); // 'studio' | 'logs'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [logs, setLogs] = useState([]);
  const [stats, setStats] = useState({ sentToday: 0, skippedNoPhone: 0, pausedBurst: 0, totalLogged: 0 });
  const [burstState, setBurstState] = useState(null);
  const [resumingPaused, setResumingPaused] = useState(false);
  const [logFilter, setLogFilter] = useState('ALL');
  const [logSearch, setLogSearch] = useState('');

  const [previewMeta, setPreviewMeta] = useState({ vouchers: [], headerPreview: null, watcherStatus: null });

  const [manualVchNo, setManualVchNo] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualSending, setManualSending] = useState(false);

  const [fixingLogId, setFixingLogId] = useState(null);
  const [fixPhoneInput, setFixPhoneInput] = useState('');
  const [resendingVch, setResendingVch] = useState(null);

  const [config, setConfig] = useState({
    enabled: false,
    erp_source: 'advpack',
    watch_folder: 'C:\\pfa91',
    voucher_types: {
      sale: true,
      receipt: true,
      sale_return: true,
      purchase: false,
      purchase_return: false,
      payment: false,
      journal: false
    },
    message_templates: {},
    extra_config: DEFAULT_EXTRA,
    attach_pdf: true,
    auto_send: true,
    never_resend_on_edit: true,
    cutoff_timestamp: ''
  });

  const updateConfig = (updater) => {
    setConfig(prev => (typeof updater === 'function' ? updater(prev) : updater));
    setIsDirty(true);
  };

  const getHeaders = useCallback(() => {
    const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(activeCompanyId ? { 'x-company-id': activeCompanyId } : {}),
      ...(companyCode ? { 'x-company-code': companyCode } : {})
    };
  }, [activeCompanyId, companyCode]);

  const loadData = useCallback(async (search = '') => {
    setLoading(true);
    try {
      const headers = getHeaders();
      const cid = encodeURIComponent(activeCompanyId || 'default');
      const [cfgRes, logRes, prevRes] = await Promise.all([
        fetch(`/api/whatsapp/erp-autoshare/config?companyId=${cid}`, { headers }),
        fetch(`/api/whatsapp/erp-autoshare/logs?companyId=${cid}&limit=50&search=${encodeURIComponent(search)}`, { headers }),
        fetch(`/api/whatsapp/erp-autoshare/pfa/preview-vouchers?companyId=${cid}&companyCode=${encodeURIComponent(companyCode)}`, { headers })
      ]);
      const [cfgJson, logJson, prevJson] = await Promise.all([cfgRes.json(), logRes.json(), prevRes.json()]);

      if (cfgJson?.success && cfgJson.config) {
        const nextCfg = {
          ...cfgJson.config,
          erp_source: 'advpack',
          watch_folder: cfgJson.config.watch_folder || 'C:\\pfa91',
          extra_config: { ...DEFAULT_EXTRA, ...(cfgJson.config.extra_config || {}) }
        };
        setConfig(nextCfg);
        setSavedSnapshot(nextCfg);
        setIsDirty(false);
      }
      if (logJson?.success && Array.isArray(logJson.logs)) {
        setLogs(logJson.logs);
        if (logJson.stats) setStats(logJson.stats);
        if (logJson.burstState) setBurstState(logJson.burstState);
      }
      if (prevJson?.success) {
        setPreviewMeta({
          vouchers: prevJson.vouchers || [],
          headerPreview: prevJson.headerPreview || null,
          watcherStatus: prevJson.watcherStatus || null
        });
      }
    } catch {
      toast.error('Failed to load AdvPACK Studio settings');
    } finally {
      setLoading(false);
    }
  }, [activeCompanyId, companyCode, getHeaders]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/config', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          ...config,
          erp_source: 'advpack',
          companyId: activeCompanyId || 'default'
        })
      });
      const json = await res.json();
      if (json?.success) {
        toast.success('AdvPACK Studio settings saved');
        const nextCfg = json.cutoff_timestamp ? { ...config, cutoff_timestamp: json.cutoff_timestamp } : config;
        setConfig(nextCfg);
        setSavedSnapshot(nextCfg);
        setIsDirty(false);
      } else {
        toast.error(json?.error || 'Failed to save settings');
      }
    } catch (e) {
      toast.error(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    if (savedSnapshot) {
      setConfig(savedSnapshot);
      setIsDirty(false);
      toast('Changes discarded');
    }
  };

  const handleRetryLog = async (id, overridePhone = '') => {
    try {
      const res = await fetch(`/api/whatsapp/erp-autoshare/retry/${id}`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ overridePhone })
      });
      const json = await res.json();
      if (json?.success) {
        toast.success('Dispatched successfully!');
        setFixingLogId(null);
        setFixPhoneInput('');
        loadData(logSearch);
      } else {
        toast.error(json?.error || 'Retry failed');
      }
    } catch (e) {
      toast.error(e.message || 'Retry failed');
    }
  };

  const handleResumePausedBurst = async () => {
    setResumingPaused(true);
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/pfa/resume-paused', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ companyId: activeCompanyId || 'default' })
      });
      const json = await res.json();
      if (json?.success) {
        toast.success(json.message || 'Resumed safely in paced background queue');
        loadData(logSearch);
      } else {
        toast.error(json?.error || 'Could not resume paused bills');
      }
    } catch (e) {
      toast.error(e.message || 'Failed to resume paused bills');
    } finally {
      setResumingPaused(false);
    }
  };

  const handleManualDispatch = async (e, vchOverride = null, phoneOverride = '') => {
    e?.preventDefault?.();
    const targetVch = (vchOverride || manualVchNo).trim();
    const targetPhone = (phoneOverride || manualPhone).trim();
    if (!targetVch) {
      toast.error('Enter a PFA voucher number (e.g. SALEF-05970)');
      return;
    }
    if (vchOverride) setResendingVch(vchOverride);
    else setManualSending(true);
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/pfa/manual-dispatch', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          companyId: activeCompanyId || 'default',
          companyCode,
          vchNo: targetVch,
          overridePhone: targetPhone
        })
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error || 'Dispatch failed');
      toast.success(json.message || `Sent ${targetVch}!`);
      if (!vchOverride) {
        setManualVchNo('');
        setManualPhone('');
      }
      loadData(logSearch);
    } catch (err) {
      toast.error(err.message || 'Dispatch failed');
    } finally {
      setManualSending(false);
      setResendingVch(null);
    }
  };

  const filteredLogs = useMemo(() => {
    return logs.filter(l => {
      if (logFilter !== 'ALL' && String(l.status || '').toUpperCase() !== logFilter) return false;
      return true;
    });
  }, [logs, logFilter]);

  const watcher = previewMeta.watcherStatus || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: isDirty ? '4.5rem' : 0 }}>
      {/* Executive Header Banner with Master ON/OFF Switch */}
      <div className="content-card" style={{
        padding: '1rem 1.25rem',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem',
        border: '1px solid rgba(139, 92, 246, 0.28)',
        background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.09) 0%, rgba(16, 185, 129, 0.05) 100%)'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <Radio size={18} color="#8b5cf6" />
            <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800 }}>AdvPACK Studio</h3>
            <span style={{
              fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999,
              background: watcher.isWatching ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
              color: watcher.isWatching ? '#10b981' : '#f59e0b'
            }}>
              {watcher.isWatching ? 'AdvWatcher Live' : 'AdvWatcher Ready'}
              {watcher.lastDurationMs ? ` • ${watcher.lastDurationMs}ms` : ''}
            </span>
            <span style={{
              fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999,
              background: 'rgba(16, 185, 129, 0.14)', color: '#10b981'
            }}>
              <ShieldCheck size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
              Never Dual-Send
            </span>
          </div>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
            PFA 9.1 ({companyCode || 'PFA'}) • Watching <strong>{config.watch_folder || 'C:\\pfa91'}</strong>
            {watcher.lastChangeDetectedAt && ` • Last Sync: ${new Date(watcher.lastChangeDetectedAt).toLocaleTimeString()}`}
            {watcher.lastError && <span style={{ color: '#ef4444' }}> • Error: {watcher.lastError}</span>}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {/* Prominent Master ON/OFF Pill Switch */}
          <button
            type="button"
            onClick={() => updateConfig(prev => ({ ...prev, enabled: !prev.enabled }))}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
              padding: '0.42rem 0.9rem', borderRadius: 999, cursor: 'pointer',
              fontWeight: 800, fontSize: '0.75rem',
              background: config.enabled ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'rgba(245, 158, 11, 0.15)',
              color: config.enabled ? '#ffffff' : '#d97706',
              border: config.enabled ? '1px solid #059669' : '1px solid rgba(245, 158, 11, 0.45)',
              boxShadow: config.enabled ? '0 3px 12px rgba(16,185,129,0.3)' : 'none'
            }}
          >
            <Power size={13} />
            <span>{config.enabled ? 'LIVE AUTO-SHARE: ON' : 'AUTO-SHARE: PAUSED'}</span>
          </button>

          <button type="button" onClick={() => navigate('/settings?tab=report-header')} className="btn btn-secondary btn-sm">
            <Layout size={13} /> PDF Layout <ExternalLink size={11} />
          </button>

          <button type="button" onClick={handleSave} disabled={saving || loading} className="btn btn-primary btn-sm">
            {saving ? <RefreshCw size={13} className="spin" /> : <Save size={13} />}
            <span>{saving ? 'Saving…' : 'Save Settings'}</span>
          </button>
        </div>
      </div>

      {/* Studio Sub-Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setSubTab('studio')}
          className={`btn btn-sm ${subTab === 'studio' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
        >
          <Sparkles size={14} />
          <span>Customize Message &amp; Bill Rules</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('logs')}
          className={`btn btn-sm ${subTab === 'logs' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
        >
          <ListFilter size={14} />
          <span>Sent History &amp; Manual Send</span>
          <span style={{
            fontSize: '0.68rem', fontWeight: 800, padding: '0.05rem 0.4rem', borderRadius: 999,
            background: subTab === 'logs' ? 'rgba(255,255,255,0.22)' : 'var(--bg-primary)'
          }}>
            {stats.sentToday || 0} Today
            {stats.pausedBurst > 0 ? ` • ${stats.pausedBurst} Paused` : ''}
            {stats.skippedNoPhone > 0 ? ` • ${stats.skippedNoPhone} No Phone` : ''}
          </span>
        </button>
      </div>

      {/* SUB-TAB 1: UNIFIED PFA MESSAGE & INVOICE CUSTOMIZER STUDIO */}
      {subTab === 'studio' && (
        <PfaMessageCustomizer
          embedded
          config={config}
          onChangeConfig={updateConfig}
          previewMeta={previewMeta}
          onSave={handleSave}
          onDiscard={handleDiscard}
          saving={saving}
          isDirty={isDirty}
          onOpenDispatchLogs={() => setSubTab('logs')}
        />
      )}

      {/* SUB-TAB 2: DISPATCH LOGS & MANUAL SEND */}
      {subTab === 'logs' && (
        <>
          {(stats.pausedBurst > 0 || burstState?.queuedVouchers > 0 || burstState?.isCoolingDown) && (
            <div className="content-card" style={{
              padding: '0.8rem 1rem',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem',
              border: '1px solid rgba(139, 92, 246, 0.35)',
              background: 'rgba(139, 92, 246, 0.08)'
            }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <ShieldCheck size={16} color="#8b5cf6" />
                {burstState?.queuedVouchers > 0 && <span>Waiting Safely: <strong>{burstState.queuedVouchers}</strong> bills</span>}
                {burstState?.isCoolingDown && <span style={{ color: '#d97706' }}>• Safe Pause Active</span>}
                {stats.pausedBurst > 0 && (
                  <span>
                    • <strong>{stats.pausedBurst}</strong> bill(s) held safely to avoid WhatsApp bulk spam.
                  </span>
                )}
              </div>
              {stats.pausedBurst > 0 && (
                <button type="button" onClick={handleResumePausedBurst} disabled={resumingPaused} className="btn btn-primary btn-sm">
                  <RefreshCw size={12} className={resumingPaused ? 'spin' : ''} />
                  <span>{resumingPaused ? 'Queueing…' : 'Send Paused Safely (Paced)'}</span>
                </button>
              )}
            </div>
          )}

          <div className="content-card" style={{ padding: '0.95rem 1rem' }}>
            <form onSubmit={(e) => handleManualDispatch(e)} style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 800, whiteSpace: 'nowrap' }}>Manual Send Any PFA Bill:</span>
              <input
                type="text"
                value={manualVchNo}
                onChange={(e) => setManualVchNo(e.target.value)}
                placeholder="Bill No (e.g. SALEF-05970)"
                className="form-input"
                style={{ width: 205 }}
              />
              <input
                type="text"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
                placeholder="Optional 10-digit mobile override"
                className="form-input"
                style={{ width: 225 }}
              />
              <button type="submit" disabled={manualSending} className="btn btn-primary btn-sm">
                <Send size={12} /> {manualSending ? 'Sending…' : 'Send Bill + PDF'}
              </button>
            </form>
          </div>

          <div className="content-card" style={{ padding: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8rem', fontWeight: 700, flexWrap: 'wrap' }}>
                <span>Sent Today: <strong style={{ color: '#10b981' }}>{stats.sentToday || 0}</strong></span>
                {stats.pausedBurst > 0 && <span>Held Safely: <strong style={{ color: '#8b5cf6' }}>{stats.pausedBurst}</strong></span>}
                <span>Missing Phone: <strong style={{ color: '#f59e0b' }}>{stats.skippedNoPhone || 0}</strong></span>
                <span>Total Logged: <strong>{stats.totalLogged || 0}</strong></span>
              </div>

              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => { setLogSearch(e.target.value); loadData(e.target.value); }}
                    placeholder="Search bill / farmer…"
                    className="form-input"
                    style={{ paddingLeft: 28, fontSize: '0.78rem', width: 195 }}
                  />
                </div>
                {['ALL', 'SENT', 'PAUSED_BURST_GUARD', 'FAILED', 'SKIPPED_NO_PHONE'].map(f => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLogFilter(f)}
                    className={`btn btn-sm ${logFilter === f ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.7rem' }}
                  >
                    {f === 'SKIPPED_NO_PHONE' ? 'NO PHONE' : (f === 'PAUSED_BURST_GUARD' ? 'PAUSED BURST' : f)}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ overflowX: 'auto', maxHeight: 400 }}>
              <table className="data-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Voucher</th>
                    <th>Farmer / Party</th>
                    <th>Mobile</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem' }}>No auto-share logs found.</td></tr>
                  ) : filteredLogs.map(log => {
                    const timeVal = log.sent_at || log.created_at || log.createdAt;
                    const vchVal = log.voucher_no || log.voucherNo || log.voucherId;
                    const partyVal = log.party_name || log.partyName || '—';
                    const phoneVal = log.party_phone || log.phone || '—';
                    const isFixing = fixingLogId === log.id;
                    const isResending = resendingVch === vchVal;
                    return (
                      <tr key={log.id}>
                        <td style={{ fontSize: '0.74rem' }}>{timeVal ? new Date(timeVal).toLocaleString() : '—'}</td>
                        <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{vchVal}</td>
                        <td>{partyVal}</td>
                        <td style={{ fontFamily: 'monospace' }}>{phoneVal}</td>
                        <td>
                          <span style={{
                            fontSize: '0.68rem', fontWeight: 700, padding: '0.1rem 0.45rem', borderRadius: 999,
                            background: log.status === 'SENT'
                              ? 'rgba(16,185,129,0.12)'
                              : (log.status === 'FAILED'
                                ? 'rgba(239,68,68,0.12)'
                                : (log.status === 'PAUSED_BURST_GUARD' ? 'rgba(139,92,246,0.14)' : 'rgba(245,158,11,0.12)')),
                            color: log.status === 'SENT'
                              ? '#10b981'
                              : (log.status === 'FAILED' ? '#ef4444' : (log.status === 'PAUSED_BURST_GUARD' ? '#8b5cf6' : '#f59e0b'))
                          }}>
                            {log.status}
                          </span>
                          {(log.status === 'FAILED' || log.status === 'PAUSED_BURST_GUARD') && log.error_message && (
                            <div style={{ fontSize: '0.68rem', color: log.status === 'FAILED' ? '#ef4444' : '#8b5cf6', marginTop: 2 }}>{log.error_message}</div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {isFixing ? (
                            <div style={{ display: 'inline-flex', gap: '0.3rem', alignItems: 'center' }}>
                              <input
                                type="text"
                                value={fixPhoneInput}
                                onChange={(e) => setFixPhoneInput(e.target.value)}
                                placeholder="10-digit mobile"
                                className="form-input"
                                style={{ width: 120, fontSize: '0.72rem', padding: '0.2rem 0.4rem' }}
                              />
                              <button type="button" onClick={() => handleRetryLog(log.id, fixPhoneInput)} className="btn btn-sm btn-primary">Send</button>
                              <button type="button" onClick={() => { setFixingLogId(null); setFixPhoneInput(''); }} className="btn btn-sm btn-secondary">×</button>
                            </div>
                          ) : log.status === 'SKIPPED_NO_PHONE' ? (
                            <button type="button" onClick={() => { setFixingLogId(log.id); setFixPhoneInput(''); }} className="btn btn-sm btn-secondary">
                              <Phone size={11} /> Add Mobile &amp; Send
                            </button>
                          ) : (log.status === 'FAILED' || log.status === 'PAUSED_BURST_GUARD') ? (
                            <button type="button" onClick={() => handleRetryLog(log.id)} className="btn btn-sm btn-secondary">
                              {log.status === 'PAUSED_BURST_GUARD' ? 'Send Now' : 'Retry'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isResending}
                              onClick={() => handleManualDispatch(null, vchVal, phoneVal === '—' ? '' : phoneVal)}
                              className="btn btn-sm btn-secondary"
                              title="Manually resend this voucher on WhatsApp"
                            >
                              <RefreshCw size={11} className={isResending ? 'spin' : ''} /> Resend
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Sticky Bottom Unsaved Changes Bar */}
      {isDirty && (
        <div style={{
          position: 'fixed', bottom: '1rem', left: '50%', transform: 'translateX(-50%)',
          zIndex: 9900, background: 'var(--bg-secondary)', border: '1px solid rgba(245, 158, 11, 0.45)',
          boxShadow: '0 12px 36px rgba(0,0,0,0.45)', borderRadius: 999,
          padding: '0.55rem 1.1rem', display: 'flex', alignItems: 'center', gap: '0.85rem'
        }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#f59e0b' }}>Unsaved AdvPACK Studio changes</span>
          <button type="button" onClick={handleDiscard} className="btn btn-secondary btn-sm" style={{ borderRadius: 999 }}>
            <X size={12} /> Discard
          </button>
          <button type="button" onClick={handleSave} disabled={saving} className="btn btn-primary btn-sm" style={{ borderRadius: 999 }}>
            <Save size={12} /> {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      )}
    </div>
  );
}

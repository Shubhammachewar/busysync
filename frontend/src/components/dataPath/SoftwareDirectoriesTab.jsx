import React, { useState, useEffect } from 'react';
import {
  Layers, Save, RefreshCw, Zap, FolderOpen, CheckCircle2,
  Sparkles, Wifi, AlertCircle, Database, Server, FileSpreadsheet
} from 'lucide-react';

const SOFTWARE_DIRECTORY_CONFIGS = [
  {
    key: 'busy',
    type: 'BUSY',
    title: 'BUSY ERP (BDS / MDB)',
    badge: 'ACE OLEDB',
    color: '#10b981',
    description: 'Direct Access/SQL reader for BUSY 21/18 company folders (COMP0001, db1YYYY.bds)',
    defaultPath: 'C:\\Busy Data',
    placeholder: 'e.g. C:\\Busy Data or D:\\BusyWin\\Data',
    fieldLabel: 'Busy Data Folder Path',
    hasCredentials: true
  },
  {
    key: 'tally',
    type: 'TALLY',
    title: 'TallyPrime / Tally.ERP 9',
    badge: 'XML PORT 9000',
    color: '#f59e0b',
    description: 'Live XML HTTP Gateway (Port 9000) & Tally Data folder for real-time voucher push',
    defaultPath: 'C:\\Program Files\\TallyPrime\\Data',
    placeholder: 'e.g. C:\\TallyPrime\\Data or D:\\TallyData',
    fieldLabel: 'Tally Data Path',
    hasTallyGateway: true
  },
  {
    key: 'adv',
    type: 'ADV',
    title: 'AdvPACK / PFA 9.1',
    badge: 'FOXPRO DBF',
    color: '#8b5cf6',
    description: 'Direct DBF reader for PFA 9.1 & AdvPACK agri/fertilizer multi-firm databases',
    defaultPath: 'C:\\pfa91',
    placeholder: 'e.g. C:\\pfa91 or D:\\PFA_Data',
    fieldLabel: 'PFA / AdvPACK Data Folder Path'
  },
  {
    key: 'marg',
    type: 'MARG',
    title: 'Marg ERP 9+',
    badge: 'MARG DBF',
    color: '#f43f5e',
    description: 'Direct FoxPro DBF reader for Marg ERP (LEDGER.DBF, PROD.DBF, BILL.DBF)',
    defaultPath: 'C:\\MargERP\\Data',
    placeholder: 'e.g. C:\\MargERP\\Data',
    fieldLabel: 'Marg ERP Data Folder Path'
  },
  {
    key: 'vyapar',
    type: 'VYAPAR',
    title: 'Vyapar Accounting',
    badge: 'SQLITE / .VYB',
    color: '#06b6d4',
    description: 'Direct SQLite & .vyb backup reader for Vyapar desktop billing companies',
    defaultPath: 'C:\\Vyapar',
    placeholder: 'e.g. C:\\Vyapar or Documents\\Vyapar',
    fieldLabel: 'Vyapar Data or Backup Folder Path'
  },
  {
    key: 'mybillbook',
    type: 'MYBILLBOOK',
    title: 'myBillBook Desktop',
    badge: 'LOCAL DB / BACKUP',
    color: '#6366f1',
    description: 'Reader for myBillBook local SQLite / JSON backup exports',
    defaultPath: 'C:\\mybillbook',
    placeholder: 'e.g. %APPDATA%\\mybillbook or C:\\mybillbook',
    fieldLabel: 'myBillBook Data or Backup Folder Path'
  }
];

export default function SoftwareDirectoriesTab({
  softwareDirs,
  setSoftwareDirs,
  savingSoftwareDirs,
  autoRegistering,
  scanningSoftware,
  scanSummary,
  companies = [],
  onSaveSoftwareDirs,
  onDetectAndAutoRegisterAll,
  onScanSoftware,
  onOpenExplorer,
  onTestTally,
  onRegisterSelectedCompanies,
  onSwitchToCompanies,
  getAuthHeaders,
  primaryBtn,
  ghostBtn
}) {
  const [testingKey, setTestingKey] = useState(null);
  const [testResults, setTestResults] = useState({});
  const [selectedScanCodes, setSelectedScanCodes] = useState(new Set());

  const existingCodes = new Set((companies || []).map(c => String(c.companyCode || '').toUpperCase()));

  useEffect(() => {
    if (scanSummary?.companies?.length) {
      const next = new Set();
      for (const c of scanSummary.companies) {
        if (!existingCodes.has(String(c.companyCode || '').toUpperCase())) {
          next.add(c.companyCode);
        }
      }
      setSelectedScanCodes(next.size > 0 ? next : new Set(scanSummary.companies.map(c => c.companyCode)));
    } else {
      setSelectedScanCodes(new Set());
    }
  }, [scanSummary]);

  const handleTestConnection = async (cfg) => {
    setTestingKey(cfg.key);
    try {
      if (cfg.type === 'TALLY') {
        const host = softwareDirs.tally?.host || '127.0.0.1';
        const port = softwareDirs.tally?.port || 9000;
        const res = await fetch(`/api/tally/status?host=${encodeURIComponent(host)}&port=${encodeURIComponent(port)}`, {
          headers: getAuthHeaders()
        });
        const data = await res.json();
        const online = Boolean(data?.connected || data?.online || data?.success);
        setTestResults(prev => ({
          ...prev,
          [cfg.key]: {
            ok: online,
            text: online
              ? `Connected to TallyPrime (${host}:${port})`
              : (data?.error || `Port ${port} unreachable — open TallyPrime & enable Client/Server XML`)
          }
        }));
        if (onTestTally) onTestTally();
      } else {
        const targetPath = softwareDirs[cfg.key]?.path || cfg.defaultPath;
        const res = await fetch('/api/dashboards/settings/scan-software-directory', {
          method: 'POST',
          headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ software: cfg.type, path: targetPath })
        });
        const data = await res.json();
        const count = Array.isArray(data?.companies) ? data.companies.length : 0;
        const ok = res.ok && (data?.success !== false);
        setTestResults(prev => ({
          ...prev,
          [cfg.key]: {
            ok: ok && count > 0,
            text: ok
              ? (count > 0 ? `Readable • ${count} company(s) detected` : `Folder accessible, 0 ${cfg.type} companies found`)
              : (data?.error || 'Could not read folder / driver')
          }
        }));
      }
    } catch (err) {
      setTestResults(prev => ({
        ...prev,
        [cfg.key]: { ok: false, text: err.message || 'Connection test failed' }
      }));
    } finally {
      setTestingKey(null);
    }
  };

  const toggleScanCode = (code) => {
    setSelectedScanCodes(prev => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const selectedCompaniesList = (scanSummary?.companies || []).filter(c => selectedScanCodes.has(c.companyCode));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Header & Quick Action Banner */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(59, 130, 246, 0.05) 100%)',
        border: '1px solid rgba(245, 158, 11, 0.25)',
        borderRadius: '0.85rem',
        padding: '1.1rem 1.3rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        flexWrap: 'wrap'
      }}>
        <div style={{ minWidth: 260, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
            <Layers size={18} style={{ color: '#f59e0b' }} />
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Software Data Directories
            </h3>
          </div>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Configure folders, run 1-click connection checks, and scan companies across <strong>BUSY</strong>, <strong>TallyPrime</strong>, <strong>AdvPACK / PFA</strong>, <strong>Marg</strong>, <strong>Vyapar</strong>, and <strong>myBillBook</strong>.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onSaveSoftwareDirs}
            disabled={savingSoftwareDirs}
            style={{ ...ghostBtn, padding: '0.55rem 0.95rem', fontSize: '0.8rem', border: '1px solid var(--glass-border)' }}
          >
            {savingSoftwareDirs ? <RefreshCw size={14} className="dpm-spin" /> : <Save size={14} style={{ color: '#10b981' }} />}
            <span>{savingSoftwareDirs ? 'Saving…' : 'Save Config'}</span>
          </button>

          <button
            type="button"
            onClick={onDetectAndAutoRegisterAll}
            disabled={autoRegistering}
            style={{
              ...primaryBtn('linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', '245,158,11'),
              padding: '0.55rem 1.1rem',
              fontSize: '0.82rem'
            }}
          >
            {autoRegistering ? <RefreshCw size={14} className="dpm-spin" /> : <Zap size={14} />}
            <span>{autoRegistering ? 'Scanning All…' : 'Auto-Detect All Softwares'}</span>
          </button>
        </div>
      </div>

      {/* Data-Driven Software Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        {SOFTWARE_DIRECTORY_CONFIGS.map((cfg) => {
          const entry = softwareDirs[cfg.key] || {};
          const testResult = testResults[cfg.key];
          const isTesting = testingKey === cfg.key;
          const isScanning = scanningSoftware === cfg.type;

          return (
            <div
              key={cfg.key}
              style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.85rem',
                padding: '1rem 1.15rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}
            >
              {/* Card Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div style={{
                    width: 34,
                    height: 34,
                    borderRadius: '0.6rem',
                    background: `${cfg.color}1a`,
                    color: cfg.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    {cfg.type === 'TALLY' ? <Server size={16} /> : cfg.type === 'ADV' || cfg.type === 'MARG' ? <FileSpreadsheet size={16} /> : <Database size={16} />}
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>{cfg.title}</span>
                      <span style={{
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        padding: '0.1rem 0.45rem',
                        borderRadius: '999px',
                        background: `${cfg.color}18`,
                        color: cfg.color,
                        border: `1px solid ${cfg.color}40`
                      }}>
                        {cfg.badge}
                      </span>
                    </div>
                    <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                      {cfg.description}
                    </p>
                  </div>
                </div>

                {/* Card Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => handleTestConnection(cfg)}
                    disabled={isTesting}
                    style={{
                      background: 'var(--glass-bg-subtle)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.45rem',
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      cursor: isTesting ? 'wait' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem'
                    }}
                    title={`Test ${cfg.title} connection & readability`}
                  >
                    {isTesting ? <RefreshCw size={12} className="dpm-spin" /> : <Wifi size={12} style={{ color: cfg.color }} />}
                    <span>{isTesting ? 'Testing…' : 'Test Connection'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenExplorer(entry.path || cfg.defaultPath)}
                    style={{
                      background: 'var(--glass-bg-subtle)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.45rem',
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    <FolderOpen size={12} />
                    <span>Explore</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onScanSoftware(cfg.type)}
                    disabled={isScanning}
                    style={{
                      background: `${cfg.color}1f`,
                      border: `1px solid ${cfg.color}55`,
                      borderRadius: '0.45rem',
                      padding: '0.35rem 0.85rem',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: cfg.color,
                      cursor: isScanning ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    <RefreshCw size={12} className={isScanning ? 'dpm-spin' : ''} />
                    <span>{isScanning ? 'Scanning…' : `Scan ${cfg.type}`}</span>
                  </button>
                </div>
              </div>

              {/* Path & Extra Settings */}
              <div style={{ display: 'grid', gridTemplateColumns: cfg.hasTallyGateway || cfg.hasCredentials ? '2fr 1fr' : '1fr', gap: '0.65rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    {cfg.fieldLabel}
                  </label>
                  <input
                    type="text"
                    value={entry.path || ''}
                    onChange={(e) => setSoftwareDirs(prev => ({
                      ...prev,
                      [cfg.key]: { ...(prev[cfg.key] || {}), path: e.target.value }
                    }))}
                    placeholder={cfg.placeholder}
                    style={{
                      width: '100%',
                      padding: '0.52rem 0.75rem',
                      borderRadius: '0.5rem',
                      border: '1px solid var(--glass-border)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontFamily: 'monospace',
                      fontSize: '0.8rem',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                {cfg.hasTallyGateway && (
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.45rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                        XML Host
                      </label>
                      <input
                        type="text"
                        value={entry.host || '127.0.0.1'}
                        onChange={(e) => setSoftwareDirs(prev => ({
                          ...prev,
                          tally: { ...(prev.tally || {}), host: e.target.value }
                        }))}
                        style={{
                          width: '100%',
                          padding: '0.52rem 0.65rem',
                          borderRadius: '0.5rem',
                          border: '1px solid var(--glass-border)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontFamily: 'monospace',
                          fontSize: '0.8rem',
                          outline: 'none',
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                        Port
                      </label>
                      <input
                        type="number"
                        value={entry.port || 9000}
                        onChange={(e) => setSoftwareDirs(prev => ({
                          ...prev,
                          tally: { ...(prev.tally || {}), port: Number(e.target.value) || 9000 }
                        }))}
                        style={{
                          width: '100%',
                          padding: '0.52rem 0.65rem',
                          borderRadius: '0.5rem',
                          border: '1px solid var(--glass-border)',
                          background: 'var(--bg-secondary)',
                          color: 'var(--text-primary)',
                          fontFamily: 'monospace',
                          fontSize: '0.8rem',
                          outline: 'none',
                          boxSizing: 'border-box'
                        }}
                      />
                    </div>
                  </div>
                )}

                {cfg.hasCredentials && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                      BDS Password (if set)
                    </label>
                    <input
                      type="password"
                      value={entry.password || ''}
                      onChange={(e) => setSoftwareDirs(prev => ({
                        ...prev,
                        busy: { ...(prev.busy || {}), password: e.target.value }
                      }))}
                      placeholder="Default Busy password"
                      style={{
                        width: '100%',
                        padding: '0.52rem 0.75rem',
                        borderRadius: '0.5rem',
                        border: '1px solid var(--glass-border)',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Inline Test Result Pill */}
              {testResult && (
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  padding: '0.35rem 0.7rem',
                  borderRadius: '0.5rem',
                  background: testResult.ok ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                  color: testResult.ok ? '#10b981' : '#ef4444',
                  border: `1px solid ${testResult.ok ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
                  alignSelf: 'flex-start'
                }}>
                  {testResult.ok ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                  <span>{testResult.text}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Unified Scan & Select Preview */}
      {scanSummary && (
        <div style={{
          background: 'var(--bg-primary)',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          borderRadius: '0.85rem',
          padding: '1.1rem 1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CheckCircle2 size={16} style={{ color: '#10b981' }} />
              <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700 }}>
                Scan Results: {scanSummary.software} ({scanSummary.companies?.length || 0} Found)
              </h4>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => onRegisterSelectedCompanies(selectedCompaniesList)}
                disabled={autoRegistering || selectedCompaniesList.length === 0}
                style={{
                  ...primaryBtn('linear-gradient(135deg, #10b981 0%, #059669 100%)', '16,185,129'),
                  padding: '0.38rem 0.9rem',
                  fontSize: '0.76rem'
                }}
              >
                {autoRegistering ? <RefreshCw size={13} className="dpm-spin" /> : <Sparkles size={13} />}
                <span>Register Selected ({selectedCompaniesList.length})</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToCompanies}
                style={{ ...ghostBtn, padding: '0.38rem 0.75rem', fontSize: '0.76rem' }}
              >
                View in Company Manager &rarr;
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '220px', overflowY: 'auto' }}>
            {scanSummary.companies?.map((comp, idx) => {
              const isAlreadyRegistered = existingCodes.has(String(comp.companyCode || '').toUpperCase());
              const isChecked = selectedScanCodes.has(comp.companyCode);
              const isTally = comp.software === 'TALLY' || String(comp.companyCode).startsWith('TALLY_');
              const isAdv = comp.software === 'ADV' || String(comp.companyCode).startsWith('PFA_');
              const badgeColor = isTally ? '#f59e0b' : (isAdv ? '#8b5cf6' : '#10b981');
              const label = comp.software || (isTally ? 'TALLY' : (isAdv ? 'ADV / PFA' : 'BUSY'));

              return (
                <label
                  key={comp.companyCode || idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.55rem 0.85rem',
                    borderRadius: '0.5rem',
                    background: 'var(--glass-bg-subtle)',
                    border: '1px solid var(--glass-border-subtle)',
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    gap: '0.6rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleScanCode(comp.companyCode)}
                    />
                    <span style={{
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      padding: '0.1rem 0.4rem',
                      borderRadius: 999,
                      background: `${badgeColor}18`,
                      color: badgeColor,
                      border: `1px solid ${badgeColor}40`
                    }}>
                      {label}
                    </span>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{comp.name}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>[{comp.companyCode}]</span>
                    {isAlreadyRegistered && (
                      <span style={{
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        padding: '0.08rem 0.4rem',
                        borderRadius: 999,
                        background: 'rgba(16,185,129,0.12)',
                        color: '#10b981'
                      }}>
                        Already Registered
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {comp.path || comp.source || 'Active Server'}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

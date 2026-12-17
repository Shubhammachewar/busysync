import React, { useState, useEffect } from 'react';
import {
  Database, RefreshCw, CheckCircle2, AlertTriangle,
  FolderOpen, Zap, Layers, HardDrive, ArrowRight, Check,
  Eye, X, Activity, ShieldCheck, Clock, Table, FileSpreadsheet,
  Package, Users, BookOpen, Archive, Upload, Download, Search,
  ExternalLink, FileCode, Play, AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';

const VyaparConnectorPanel = () => {
  const [folderPath, setFolderPath] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [selectedCompany, setSelectedCompany] = useState('');
  const [lastStats, setLastStats] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewTab, setPreviewTab] = useState('parties');
  const [uploadingBackup, setUploadingBackup] = useState(false);
  const [uploadingExcel, setUploadingExcel] = useState(false);

  useEffect(() => {
    checkStatus();
  }, []);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    return {
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  const checkStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/vyapar/status', {
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }
      });
      const data = await res.json();
      if (data.success) {
        setStatus(data);
        if (data.searchPaths && data.searchPaths.length > 0 && !folderPath) {
          setFolderPath(data.searchPaths[0]);
          scanDirectory(data.searchPaths[0]);
        }
      }
    } catch (err) {
      console.warn('[VyaparConnector] Status check error:', err);
    } finally {
      setLoading(false);
    }
  };

  const scanDirectory = async (pathToScan) => {
    const target = pathToScan !== undefined ? pathToScan : folderPath;
    setLoading(true);
    try {
      const res = await fetch('/api/vyapar/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ path: target })
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.companies)) {
        setCompanies(data.companies);
        if (data.companies.length > 0) {
          setSelectedCompany(data.companies[0].companyCode);
          toast.success(`Discovered ${data.companies.length} Vyapar database(s)!`);
        } else {
          toast('No Vyapar company databases found in this directory.', { icon: 'ℹ️' });
        }
      }
    } catch (err) {
      toast.error('Scan failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSyncCompany = async () => {
    const comp = companies.find(c => c.companyCode === selectedCompany) || companies[0];
    if (!comp) {
      toast.error('Please select or specify a Vyapar database to sync.');
      return;
    }

    setSyncing(true);
    const toastId = toast.loading(`Synchronizing Vyapar data from ${comp.name}...`);
    try {
      const res = await fetch('/api/vyapar/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          path: comp.path,
          companyCode: comp.companyCode
        })
      });
      const data = await res.json();
      if (data.success) {
        setLastStats(data);
        toast.success(
          `Vyapar Sync Complete! Synced: ${data.syncedParties} Parties, ${data.syncedItems} Items, ${data.syncedVouchers} Vouchers`,
          { id: toastId, duration: 6000 }
        );
      } else {
        toast.error('Sync failed: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Sync error: ' + err.message, { id: toastId });
    } finally {
      setSyncing(false);
    }
  };

  const handleInspectPreview = async () => {
    const comp = companies.find(c => c.companyCode === selectedCompany) || companies[0];
    if (!comp) {
      toast.error('Select a Vyapar database first.');
      return;
    }

    setLoadingPreview(true);
    try {
      const res = await fetch('/api/vyapar/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ path: comp.path })
      });
      const data = await res.json();
      if (data.success) {
        setPreviewData(data);
        setShowPreviewModal(true);
      } else {
        toast.error('Preview failed: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Preview error: ' + err.message);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleUploadBackup = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setUploadingBackup(true);
    const toastId = toast.loading(`Extracting and syncing Vyapar backup (${file.name})...`);
    try {
      const res = await fetch('/api/vyapar/upload-backup', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        setLastStats(data);
        toast.success(
          `Backup Synced! ${data.syncedParties} Parties, ${data.syncedItems} Items, ${data.syncedVouchers} Vouchers`,
          { id: toastId, duration: 6000 }
        );
        scanDirectory();
      } else {
        toast.error('Backup sync failed: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Upload error: ' + err.message, { id: toastId });
    } finally {
      setUploadingBackup(false);
      e.target.value = '';
    }
  };

  const handleUploadExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setUploadingExcel(true);
    const toastId = toast.loading(`Importing Vyapar Excel report (${file.name})...`);
    try {
      const res = await fetch('/api/vyapar/upload-excel', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        setLastStats(data);
        toast.success(
          `Vyapar Excel Imported! ${data.syncedParties} Parties, ${data.syncedItems} Items, ${data.syncedVouchers} Vouchers`,
          { id: toastId, duration: 6000 }
        );
      } else {
        toast.error('Excel import failed: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Upload error: ' + err.message, { id: toastId });
    } finally {
      setUploadingExcel(false);
      e.target.value = '';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', width: '100%' }}>
      {/* ── CARD: MAIN CONNECTOR STATUS ── */}
      <div className="content-card" style={{ width: '100%', padding: '1.75rem', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', borderRadius: '1.25rem', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '46px', height: '46px', borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.2) 0%, rgba(8, 145, 178, 0.25) 100%)',
              border: '1px solid rgba(6, 182, 212, 0.45)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#06b6d4'
            }}>
              <HardDrive size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h2 className="content-card-title" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>
                  Vyapar Accounting Software Connector
                </h2>
                <span style={{
                  padding: '0.15rem 0.55rem', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 800,
                  background: 'rgba(6, 182, 212, 0.15)', color: '#06b6d4', border: '1px solid rgba(6, 182, 212, 0.35)'
                }}>
                  V [Cyan]
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
                Bi-directional live bridge for Simply Vyapar desktop databases (.db), backup archives (.vyapar), and Excel reports
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.35rem 0.75rem',
              borderRadius: '999px', fontSize: '0.74rem', fontWeight: 700,
              background: status?.installed ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
              color: status?.installed ? '#10b981' : '#f59e0b',
              border: `1px solid ${status?.installed ? 'rgba(16, 185, 129, 0.25)' : 'rgba(245, 158, 11, 0.25)'}`
            }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: status?.installed ? '#10b981' : '#f59e0b', display: 'inline-block' }} />
              {status?.installed ? 'Vyapar Detected' : 'Vyapar Path Ready'}
            </span>

            <button
              type="button"
              onClick={() => { checkStatus(); scanDirectory(); }}
              disabled={loading}
              className="btn btn-ghost btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* ── PATH SEARCH BAR ── */}
        <div style={{
          background: 'var(--bg-primary)',
          border: '1px solid var(--glass-border)',
          borderRadius: 'var(--radius-lg)',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem'
        }}>
          <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Vyapar Data Directory or Backup Storage Path
          </label>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '280px' }}>
              <input
                type="text"
                value={folderPath}
                onChange={(e) => setFolderPath(e.target.value)}
                placeholder="e.g. C:\Users\<Username>\AppData\Roaming\Vyapar or C:\Vyapar"
                style={{
                  width: '100%',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.65rem 1rem 0.65rem 2.4rem',
                  fontSize: '0.85rem',
                  color: 'var(--text-primary)',
                  boxSizing: 'border-box'
                }}
              />
              <FolderOpen size={16} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
            </div>

            <button
              type="button"
              onClick={() => scanDirectory()}
              disabled={loading}
              className="btn btn-primary"
              style={{
                background: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
                color: '#fff',
                border: 'none',
                fontWeight: 700,
                padding: '0.65rem 1.25rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                boxShadow: '0 2px 10px rgba(6, 182, 212, 0.35)'
              }}
            >
              <Search size={15} />
              <span>{loading ? 'Scanning...' : 'Scan Directory'}</span>
            </button>
          </div>

          {status?.searchPaths && status.searchPaths.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.74rem' }}>
              <span style={{ color: 'var(--text-tertiary)' }}>Detected System Paths:</span>
              {status.searchPaths.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => { setFolderPath(p); scanDirectory(p); }}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '4px',
                    padding: '0.2rem 0.5rem',
                    color: folderPath === p ? '#06b6d4' : 'var(--text-secondary)',
                    fontWeight: folderPath === p ? 700 : 500,
                    cursor: 'pointer'
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── DISCOVERED COMPANIES & DATABASES ── */}
        <div style={{ marginTop: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Discovered Vyapar Databases ({companies.length})
            </span>
          </div>

          {companies.length === 0 ? (
            <div style={{
              padding: '2rem', textAlign: 'center', background: 'var(--bg-primary)',
              borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-subtle)', color: 'var(--text-tertiary)'
            }}>
              <HardDrive size={32} style={{ margin: '0 auto 0.75rem auto', opacity: 0.5, color: '#06b6d4' }} />
              <p style={{ margin: 0, fontSize: '0.86rem' }}>
                No active Vyapar databases detected. Click &quot;Scan Directory&quot; or upload a .vyapar backup below.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {companies.map(c => {
                const isSelected = selectedCompany === c.companyCode;
                return (
                  <div
                    key={c.companyCode}
                    onClick={() => setSelectedCompany(c.companyCode)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.85rem 1.15rem',
                      background: isSelected ? 'rgba(6, 182, 212, 0.08)' : 'var(--bg-primary)',
                      border: `1.5px solid ${isSelected ? '#06b6d4' : 'var(--border-subtle)'}`,
                      borderRadius: 'var(--radius-md)',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                      <div style={{
                        width: '32px', height: '32px', borderRadius: '8px',
                        background: 'rgba(6, 182, 212, 0.15)', color: '#06b6d4',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.85rem'
                      }}>
                        V
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{c.name}</span>
                          <span style={{ fontSize: '0.7rem', padding: '0.1rem 0.4rem', borderRadius: '4px', background: 'var(--bg-elevated)', color: 'var(--text-tertiary)' }}>
                            {c.isBackup ? '.VYAPAR BACKUP' : 'LIVE SQLITE'}
                          </span>
                        </div>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>{c.path}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setSelectedCompany(c.companyCode); handleInspectPreview(); }}
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <Eye size={13} />
                        <span>Inspect</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setSelectedCompany(c.companyCode); handleSyncCompany(); }}
                        disabled={syncing}
                        className="btn btn-sm"
                        style={{
                          background: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
                          color: '#fff',
                          border: 'none',
                          fontWeight: 700,
                          fontSize: '0.78rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem'
                        }}
                      >
                        <Zap size={13} />
                        <span>{syncing && selectedCompany === c.companyCode ? 'Syncing...' : 'Sync Data'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── ACTION BAR & UPLOADERS ── */}
        <div style={{
          marginTop: '1.75rem',
          paddingTop: '1.25rem',
          borderTop: '1px solid var(--border-subtle)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '1rem'
        }}>
          {/* UPLOAD BACKUP (.vyapar / .zip) */}
          <div style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem'
          }}>
            <div>
              <span style={{ fontSize: '0.84rem', fontWeight: 700, display: 'block', color: 'var(--text-primary)' }}>
                Upload .vyapar Backup
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                Auto-extracts and syncs archive
              </span>
            </div>
            <label style={{
              background: 'rgba(6, 182, 212, 0.15)',
              border: '1px solid rgba(6, 182, 212, 0.35)',
              color: '#06b6d4',
              borderRadius: 'var(--radius-md)',
              padding: '0.45rem 0.85rem',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: uploadingBackup ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              <Archive size={14} />
              <span>{uploadingBackup ? 'Extracting...' : 'Choose Backup'}</span>
              <input
                type="file"
                accept=".vyapar,.zip"
                onChange={handleUploadBackup}
                disabled={uploadingBackup}
                style={{ display: 'none' }}
              />
            </label>
          </div>

          {/* UPLOAD EXCEL (.xlsx / .csv) */}
          <div style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem'
          }}>
            <div>
              <span style={{ fontSize: '0.84rem', fontWeight: 700, display: 'block', color: 'var(--text-primary)' }}>
                Import Vyapar Excel
              </span>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                Parties, Items, or Sales Reports
              </span>
            </div>
            <label style={{
              background: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#10b981',
              borderRadius: 'var(--radius-md)',
              padding: '0.45rem 0.85rem',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: uploadingExcel ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              <FileSpreadsheet size={14} />
              <span>{uploadingExcel ? 'Importing...' : 'Choose Excel'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleUploadExcel}
                disabled={uploadingExcel}
                style={{ display: 'none' }}
              />
            </label>
          </div>
        </div>

        {/* ── LAST SYNC STATS ── */}
        {lastStats && (
          <div style={{
            marginTop: '1.25rem',
            padding: '1rem',
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <CheckCircle2 size={18} style={{ color: '#10b981' }} />
              <div>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#10b981' }}>
                  Last Synchronization Succeeded ({lastStats.companyCode || selectedCompany})
                </span>
                <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                  {new Date(lastStats.timestamp).toLocaleString()}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8rem', fontWeight: 700 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Parties: <strong style={{ color: '#10b981' }}>{lastStats.syncedParties || 0}</strong></span>
              <span style={{ color: 'var(--text-secondary)' }}>Items: <strong style={{ color: '#06b6d4' }}>{lastStats.syncedItems || 0}</strong></span>
              <span style={{ color: 'var(--text-secondary)' }}>Vouchers: <strong style={{ color: '#8b5cf6' }}>{lastStats.syncedVouchers || 0}</strong></span>
            </div>
          </div>
        )}
      </div>

      {/* ── MODAL: PREVIEW DATA ── */}
      {showPreviewModal && previewData && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(5px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem', width: '100%', maxWidth: '850px', maxHeight: '85vh',
            display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,0.5)'
          }}>
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Eye size={20} style={{ color: '#06b6d4' }} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Vyapar Database Data Inspector</h3>
              </div>
              <button type="button" onClick={() => setShowPreviewModal(false)} className="btn btn-ghost btn-sm" style={{ padding: '0.3rem' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-primary)' }}>
              {[
                { id: 'parties', label: `Parties (${previewData.partiesCount})` },
                { id: 'items', label: `Items (${previewData.itemsCount})` },
                { id: 'vouchers', label: `Vouchers (${previewData.vouchersCount})` }
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPreviewTab(t.id)}
                  style={{
                    padding: '0.75rem 1.25rem', border: 'none', background: 'transparent',
                    borderBottom: previewTab === t.id ? '2px solid #06b6d4' : '2px solid transparent',
                    color: previewTab === t.id ? '#06b6d4' : 'var(--text-secondary)',
                    fontWeight: previewTab === t.id ? 700 : 500, cursor: 'pointer', fontSize: '0.84rem'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', flex: 1 }}>
              {previewTab === 'parties' && (
                <table style={{ width: '100%', fontSize: '0.82rem', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-tertiary)' }}>
                      <th style={{ padding: '0.5rem' }}>Name</th>
                      <th style={{ padding: '0.5rem' }}>Mobile</th>
                      <th style={{ padding: '0.5rem' }}>GSTIN</th>
                      <th style={{ padding: '0.5rem' }}>Address</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(previewData.partiesSample || []).map((p, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.5rem', fontWeight: 600 }}>{p.name}</td>
                        <td style={{ padding: '0.5rem' }}>{p.mobileNo || '—'}</td>
                        <td style={{ padding: '0.5rem' }}>{p.gstin || '—'}</td>
                        <td style={{ padding: '0.5rem', color: 'var(--text-tertiary)' }}>{p.address || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {previewTab === 'items' && (
                <table style={{ width: '100%', fontSize: '0.82rem', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-tertiary)' }}>
                      <th style={{ padding: '0.5rem' }}>Item Name</th>
                      <th style={{ padding: '0.5rem' }}>HSN</th>
                      <th style={{ padding: '0.5rem' }}>Rate</th>
                      <th style={{ padding: '0.5rem' }}>Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(previewData.itemsSample || []).map((it, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.5rem', fontWeight: 600 }}>{it.name}</td>
                        <td style={{ padding: '0.5rem' }}>{it.hsnCode || '—'}</td>
                        <td style={{ padding: '0.5rem' }}>₹{it.salesPrice || 0}</td>
                        <td style={{ padding: '0.5rem' }}>{it.stock || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {previewTab === 'vouchers' && (
                <table style={{ width: '100%', fontSize: '0.82rem', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-tertiary)' }}>
                      <th style={{ padding: '0.5rem' }}>Bill #</th>
                      <th style={{ padding: '0.5rem' }}>Date</th>
                      <th style={{ padding: '0.5rem' }}>Party Name</th>
                      <th style={{ padding: '0.5rem' }}>Total Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(previewData.vouchersSample || []).map((v, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '0.5rem', fontWeight: 700, color: '#06b6d4' }}>{v.vchNo}</td>
                        <td style={{ padding: '0.5rem' }}>{v.date}</td>
                        <td style={{ padding: '0.5rem' }}>{v.partyName || '—'}</td>
                        <td style={{ padding: '0.5rem', fontWeight: 700 }}>₹{v.totalAmt || 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ padding: '1rem 1.5rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button type="button" onClick={() => setShowPreviewModal(false)} className="btn btn-ghost btn-sm">
                Close
              </button>
              <button
                type="button"
                onClick={() => { setShowPreviewModal(false); handleSyncCompany(); }}
                className="btn btn-primary btn-sm"
                style={{ background: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)', color: '#fff' }}
              >
                Sync This Company Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VyaparConnectorPanel;


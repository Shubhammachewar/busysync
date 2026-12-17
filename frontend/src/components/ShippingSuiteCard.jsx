import React, { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Package, Download, RefreshCw, CheckCircle2, AlertTriangle, Copy, Check,
  Database, ShieldCheck, Trash2, Key, FileArchive, Sparkles, Eye, EyeOff, Loader2, ExternalLink
} from 'lucide-react';
import { useLicense } from '../contexts/LicenseContext';

const ShippingSuiteCard = () => {
  const { license } = useLicense();
  const isMaster = Boolean(license?.isMaster);

  const [readiness, setReadiness] = useState(null);
  const [loadingReadiness, setLoadingReadiness] = useState(false);
  const [rebuildingDb, setRebuildingDb] = useState(false);

  const [builds, setBuilds] = useState([]);
  const [loadingBuilds, setLoadingBuilds] = useState(false);

  const [targetHwidInput, setTargetHwidInput] = useState('');
  const [erpFocus, setErpFocus] = useState('ALL');
  const [publicHubUrl, setPublicHubUrl] = useState('');
  const [tunnelMode, setTunnelMode] = useState('QUICK');
  const [cloudflareTunnelToken, setCloudflareTunnelToken] = useState('');
  const [showTunnelToken, setShowTunnelToken] = useState(false);
  const [publicTunnelUrl, setPublicTunnelUrl] = useState('');
  const [autoStartTunnel, setAutoStartTunnel] = useState(true);
  const [rebuildFrontend, setRebuildFrontend] = useState(false);

  const [buildingExe, setBuildingExe] = useState(false);
  const [buildingZip, setBuildingZip] = useState(false);
  const [buildStageText, setBuildStageText] = useState('');
  const [buildResult, setBuildResult] = useState(null);
  const [copiedSha, setCopiedSha] = useState(null);

  const getApiBase = () => (typeof window !== 'undefined' ? window.location.origin : '');
  const getAuthHeaders = () => {
    const token = localStorage.getItem('busysync_token') || '';
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchReadiness = useCallback(async () => {
    if (!isMaster) return;
    setLoadingReadiness(true);
    try {
      const res = await fetch(`${getApiBase()}/api/license/installer-readiness`, { headers: getAuthHeaders() });
      if (res.ok) setReadiness(await res.json());
    } catch (_) {
    } finally {
      setLoadingReadiness(false);
    }
  }, [isMaster]);

  const fetchBuilds = useCallback(async () => {
    if (!isMaster) return;
    setLoadingBuilds(true);
    try {
      const res = await fetch(`${getApiBase()}/api/license/builds`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setBuilds(data.builds || []);
      }
    } catch (_) {
    } finally {
      setLoadingBuilds(false);
    }
  }, [isMaster]);

  const fetchBootstrapData = useCallback(async () => {
    if (!isMaster) return;
    try {
      const otaRes = await fetch(`${getApiBase()}/api/ota/status`, { headers: getAuthHeaders() });
      if (otaRes.ok) {
        const od = await otaRes.json();
        const cfgUrl = od?.config?.publicHubUrl || od?.liveTunnelUrl || '';
        if (cfgUrl && !/localhost|127\.0\.0\.1/i.test(cfgUrl)) {
          setPublicHubUrl(cfgUrl);
        }
      }
    } catch (_) {}
  }, [isMaster]);

  useEffect(() => {
    fetchReadiness();
    fetchBuilds();
    fetchBootstrapData();
  }, [fetchReadiness, fetchBuilds, fetchBootstrapData]);

  const handleRebuildCleanDb = async () => {
    setRebuildingDb(true);
    try {
      const res = await fetch(`${getApiBase()}/api/license/rebuild-clean-db`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to rebuild clean DB');
      toast.success(data.message || 'Clean template DB rebuilt!');
      fetchReadiness();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRebuildingDb(false);
    }
  };

  const handleCompileExe = async () => {
    setBuildingExe(true);
    setBuildResult(null);
    setBuildStageText('Staging clean_dist.db → Writing tunnel & OTA config → Compiling Inno Setup (.exe)…');
    try {
      toast.loading('Compiling standalone Windows Installer (.EXE)…', { id: 'exe-build' });
      const res = await fetch(`${getApiBase()}/api/license/build-installer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          targetHwid: targetHwidInput.trim() || undefined,
          erpFocus,
          publicHubUrl: publicHubUrl.trim(),
          tunnelMode,
          cloudflareTunnelToken: cloudflareTunnelToken.trim(),
          publicTunnelUrl: publicTunnelUrl.trim(),
          autoStartTunnel,
          rebuildFrontend
        })
      });
      const data = await res.json();
      toast.dismiss('exe-build');
      if (!res.ok || !data.success) throw new Error(data.error || 'Installer build failed');
      setBuildResult({ ...data, type: 'EXE' });
      toast.success(`Built ${data.fileName} (${data.fileSizeMb} MB)!`);
      fetchBuilds();
      fetchReadiness();
    } catch (err) {
      toast.dismiss('exe-build');
      toast.error(err.message);
    } finally {
      setBuildingExe(false);
      setBuildStageText('');
    }
  };

  const handleBuildPortableZip = async () => {
    setBuildingZip(true);
    setBuildResult(null);
    setBuildStageText('Staging clean_dist.db → Writing tunnel & OTA config → Compressing portable .ZIP…');
    try {
      toast.loading('Packaging BusySync portable offline .ZIP bundle…', { id: 'zip-build' });
      const res = await fetch(`${getApiBase()}/api/license/ship-package`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          targetHwid: targetHwidInput.trim() || undefined,
          erpFocus,
          publicHubUrl: publicHubUrl.trim(),
          tunnelMode,
          cloudflareTunnelToken: cloudflareTunnelToken.trim(),
          publicTunnelUrl: publicTunnelUrl.trim(),
          autoStartTunnel
        })
      });
      const data = await res.json();
      toast.dismiss('zip-build');
      if (!res.ok || !data.success) throw new Error(data.error || 'ZIP packaging failed');
      setBuildResult({
        ...data,
        type: 'ZIP',
        fileName: data.archiveFileName,
        fileSizeMb: data.archiveSizeMb,
        downloadUrl: data.downloadZipUrl
      });
      toast.success(`Packaged ${data.archiveFileName} (${data.archiveSizeMb} MB)!`);
      fetchBuilds();
    } catch (err) {
      toast.dismiss('zip-build');
      toast.error(err.message);
    } finally {
      setBuildingZip(false);
      setBuildStageText('');
    }
  };

  const handleDeleteBuild = async (fileName) => {
    if (!window.confirm(`Delete installer artifact "${fileName}"?`)) return;
    try {
      const res = await fetch(`${getApiBase()}/api/license/builds/${encodeURIComponent(fileName)}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed');
      toast.success(data.message);
      if (buildResult?.fileName === fileName) setBuildResult(null);
      fetchBuilds();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (!isMaster) {
    return (
      <div className="content-card" style={{ padding: '1.5rem', textAlign: 'center', borderRadius: '1rem' }}>
        <ShieldCheck size={28} color="#f59e0b" style={{ margin: '0 auto 0.5rem' }} />
        <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>Master Authority Required</div>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
          Offline Installer compilation and shipping tools are restricted to Master Vendor builds.
        </div>
      </div>
    );
  }

  const checks = readiness?.checks || {};
  const readinessPills = [
    { key: 'innoSetup', label: 'Inno Setup 6', ok: checks.innoSetup?.ok },
    { key: 'launcherExe', label: 'BusySync.exe Launcher', ok: checks.launcherExe?.ok },
    { key: 'bundledNode', label: 'Bundled Node Runtime', ok: checks.bundledNode?.ok },
    {
      key: 'frontendDist',
      label: checks.frontendDist?.stale ? 'Frontend Build (Stale)' : 'Frontend Build',
      ok: checks.frontendDist?.ok && !checks.frontendDist?.stale
    },
    { key: 'authorityPublicKey', label: 'Ed25519 Public Key', ok: checks.authorityPublicKey?.ok },
    { key: 'cloudflaredExe', label: 'cloudflared.exe', ok: checks.cloudflaredExe?.ok },
    {
      key: 'cleanTemplateDb',
      label: checks.cleanTemplateDb?.stale ? 'Clean DB (Schema Newer)' : `Clean DB (${checks.cleanTemplateDb?.sizeMb || '0'} MB)`,
      ok: checks.cleanTemplateDb?.ok && !checks.cleanTemplateDb?.stale
    }
  ];

  const activeVersion = readiness?.currentVersion || '1.3.4';
  const isCleanDbStale = Boolean(checks.cleanTemplateDb?.stale);
  const handleCopySha = (sha, key) => {
    if (!sha) return;
    navigator.clipboard.writeText(sha);
    setCopiedSha(key);
    toast.success('SHA-256 checksum copied!');
    setTimeout(() => setCopiedSha(null), 1800);
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header + Clean DB Pre-Flight Bar */}
      <div className="content-card" style={{
        padding: '1.35rem 1.5rem',
        background: 'linear-gradient(135deg, rgba(236, 72, 153, 0.08) 0%, rgba(59, 130, 246, 0.06) 100%)',
        border: '1px solid rgba(236, 72, 153, 0.3)',
        borderRadius: '1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
              <Package size={21} color="#ec4899" />
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Offline Installer Suite (.EXE &amp; .ZIP)
              </h2>
              <span style={{
                fontSize: '0.72rem', fontWeight: 700, padding: '0.18rem 0.6rem', borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.3)'
              }}>
                v{activeVersion} • Zero Live DB Leak
              </span>
            </div>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Compile single-file Windows installers or portable ZIPs using schema-synced <code>clean_dist.db</code> (never bundles live customer books).
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleRebuildCleanDb}
              disabled={rebuildingDb}
              style={{
                padding: '0.48rem 0.9rem', borderRadius: '0.55rem',
                background: checks.cleanTemplateDb?.stale ? 'rgba(245, 158, 11, 0.18)' : 'rgba(16, 185, 129, 0.14)',
                color: checks.cleanTemplateDb?.stale ? '#f59e0b' : '#10b981',
                border: `1px solid ${checks.cleanTemplateDb?.stale ? 'rgba(245, 158, 11, 0.4)' : 'rgba(16, 185, 129, 0.35)'}`,
                fontSize: '0.78rem', fontWeight: 700, cursor: rebuildingDb ? 'wait' : 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: '0.4rem'
              }}
            >
              <Database size={14} className={rebuildingDb ? 'spin' : ''} />
              {rebuildingDb ? 'Rebuilding Clean DB…' : 'Rebuild Clean DB'}
            </button>

            <button
              type="button"
              onClick={() => { fetchReadiness(); fetchBuilds(); }}
              disabled={loadingReadiness}
              style={{
                padding: '0.48rem 0.8rem', borderRadius: '0.55rem',
                background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
              }}
            >
              <RefreshCw size={13} className={loadingReadiness ? 'spin' : ''} /> Refresh Checks
            </button>
          </div>
        </div>

        {/* Pre-Build Readiness Checklist */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          {readinessPills.map(p => (
            <span
              key={p.key}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                padding: '0.28rem 0.65rem', borderRadius: '999px', fontSize: '0.73rem', fontWeight: 700,
                background: p.ok ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.14)',
                color: p.ok ? '#10b981' : '#f59e0b',
                border: `1px solid ${p.ok ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.35)'}`
              }}
            >
              {p.ok ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
              {p.label}
            </span>
          ))}
        </div>
      </div>

      {/* Compiler Form */}
      <div className="content-card" style={{
        padding: '1.35rem 1.5rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
      }}>
        <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          1. Package &amp; ERP Scope
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Target Machine HWID (Optional)
            </label>
            <input
              type="text"
              value={targetHwidInput}
              onChange={(e) => setTargetHwidInput(e.target.value)}
              placeholder="BS-MACH-XXXX-... (Leave empty to skip lock)"
              style={{
                width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.55rem',
                border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: '0.82rem', fontFamily: 'monospace', boxSizing: 'border-box'
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Default ERP Focus
            </label>
            <select
              value={erpFocus}
              onChange={(e) => setErpFocus(e.target.value)}
              style={{
                width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.55rem',
                border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: '0.82rem'
              }}
            >
              <option value="ALL">All Accounting Software</option>
              <option value="ADV">AdvPACK / PFA 9.1 Only</option>
              <option value="BUSY">Busy ERP Only</option>
              <option value="TALLY">TallyPrime Only</option>
            </select>
          </div>
        </div>

        {/* Per-Client Cloudflare Tunnel Settings */}
        <div style={{
          padding: '0.9rem 1rem',
          borderRadius: '0.75rem',
          background: 'rgba(14, 165, 233, 0.06)',
          border: '1px solid rgba(14, 165, 233, 0.24)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              2. Per-Client Cloudflare Tunnel
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={tunnelMode === 'DISABLED' ? false : autoStartTunnel}
                disabled={tunnelMode === 'DISABLED'}
                onChange={(e) => setAutoStartTunnel(e.target.checked)}
              />
              Auto-Start Tunnel on Client Boot
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.28rem' }}>
                Tunnel Mode
              </label>
              <select
                value={tunnelMode}
                onChange={(e) => setTunnelMode(e.target.value)}
                style={{
                  width: '100%', padding: '0.52rem 0.7rem', borderRadius: '0.55rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: '0.8rem'
                }}
              >
                <option value="QUICK">Auto Quick Tunnel (*.trycloudflare.com)</option>
                <option value="CLOUDFLARE_NAMED">Cloudflare Named Tunnel (Dedicated Token)</option>
                <option value="CUSTOM">Custom HTTPS Domain</option>
                <option value="DISABLED">LAN Only (Tunnel Disabled)</option>
              </select>
            </div>

            {tunnelMode !== 'DISABLED' && (
              <div>
                <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.28rem' }}>
                  Client Public Domain / Passbook URL
                </label>
                <input
                  type="text"
                  value={publicTunnelUrl}
                  onChange={(e) => setPublicTunnelUrl(e.target.value)}
                  placeholder="https://kisanagro.busysync.in (optional)"
                  style={{
                    width: '100%', padding: '0.52rem 0.7rem', borderRadius: '0.55rem',
                    border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace', boxSizing: 'border-box'
                  }}
                />
              </div>
            )}

            {tunnelMode === 'CLOUDFLARE_NAMED' && (
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.28rem' }}>
                  Client Cloudflare Zero Trust Tunnel Token (Unique per Client — Never Shared)
                </label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type={showTunnelToken ? 'text' : 'password'}
                    value={cloudflareTunnelToken}
                    onChange={(e) => setCloudflareTunnelToken(e.target.value)}
                    placeholder="eyJhIjoi... (Paste client-specific cloudflared tunnel token)"
                    style={{
                      width: '100%', padding: '0.52rem 2.4rem 0.52rem 0.7rem', borderRadius: '0.55rem',
                      border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace', boxSizing: 'border-box'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowTunnelToken(v => !v)}
                    title={showTunnelToken ? 'Hide tunnel token' : 'Show tunnel token'}
                    style={{
                      position: 'absolute', right: '0.55rem', background: 'none', border: 'none',
                      color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.2rem', display: 'inline-flex'
                    }}
                  >
                    {showTunnelToken ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Step 3: Build & Output */}
        <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          3. Build &amp; Output
        </div>

        {isCleanDbStale && (
          <div style={{
            padding: '0.65rem 0.9rem', borderRadius: '0.65rem',
            background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.35)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', fontSize: '0.78rem'
          }}>
            <span style={{ color: '#f59e0b', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <AlertTriangle size={15} /> Schema updated since last Clean DB build — rebuild clean_dist.db before compiling.
            </span>
            <button
              type="button"
              onClick={handleRebuildCleanDb}
              disabled={rebuildingDb}
              style={{
                padding: '0.32rem 0.7rem', borderRadius: '0.45rem', background: '#f59e0b', color: '#fff',
                border: 'none', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer'
              }}
            >
              {rebuildingDb ? 'Rebuilding…' : 'Rebuild Clean DB'}
            </button>
          </div>
        )}

        {/* Pre-Build Summary Strip */}
        <div style={{
          padding: '0.55rem 0.85rem', borderRadius: '0.6rem', background: 'var(--bg-secondary)',
          border: '1px solid var(--glass-border)', fontSize: '0.75rem', color: 'var(--text-secondary)',
          display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center'
        }}>
          <span><strong>Output:</strong> <code>BusySync_Setup_v{activeVersion}.exe</code></span>
          <span>•</span>
          <span><strong>Clean DB:</strong> {checks.cleanTemplateDb?.sizeMb || '0'} MB</span>
          <span>•</span>
          <span><strong>ERP:</strong> {erpFocus}</span>
          <span>•</span>
          <span><strong>Tunnel:</strong> {tunnelMode}{publicTunnelUrl ? ` (${publicTunnelUrl})` : ''}</span>
        </div>

        {(buildingExe || buildingZip) && buildStageText && (
          <div style={{
            padding: '0.65rem 0.9rem', borderRadius: '0.65rem',
            background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.35)',
            color: '#60a5fa', fontSize: '0.78rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem'
          }}>
            <Loader2 size={15} className="spin" />
            <span>{buildStageText}</span>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem', alignItems: 'end' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Pre-Seeded Update Hub URL (Embedded in Installer)
            </label>
            <input
              type="text"
              value={publicHubUrl}
              onChange={(e) => setPublicHubUrl(e.target.value)}
              placeholder="https://updates.yourdomain.com (optional)"
              style={{
                width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.55rem',
                border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: '0.82rem', fontFamily: 'monospace', boxSizing: 'border-box'
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
            <label
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}
              title="Run vite build before compiling when frontend files changed"
            >
              <input
                type="checkbox"
                checked={rebuildFrontend}
                onChange={(e) => setRebuildFrontend(e.target.checked)}
              />
              Rebuild Frontend (vite build)
            </label>

            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleBuildPortableZip}
                disabled={buildingZip || buildingExe}
                style={{
                  padding: '0.55rem 1.05rem', borderRadius: '0.6rem',
                  background: 'rgba(16, 185, 129, 0.14)', color: '#10b981',
                  border: '1px solid rgba(16, 185, 129, 0.35)', fontSize: '0.82rem', fontWeight: 700,
                  cursor: buildingZip ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.45rem'
                }}
              >
                <FileArchive size={15} />
                <span style={{ textAlign: 'left', lineHeight: 1.15 }}>
                  <span style={{ display: 'block' }}>{buildingZip ? 'Packaging .ZIP…' : 'Build Portable .ZIP'}</span>
                  <span style={{ display: 'block', fontSize: '0.66rem', fontWeight: 500, opacity: 0.85 }}>Portable Archive</span>
                </span>
              </button>

              <button
                type="button"
                onClick={handleCompileExe}
                disabled={buildingExe || buildingZip || !readiness?.readyForExe}
                style={{
                  padding: '0.55rem 1.2rem', borderRadius: '0.6rem', border: 'none',
                  background: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)', color: '#fff',
                  fontSize: '0.84rem', fontWeight: 700,
                  cursor: buildingExe ? 'wait' : (!readiness?.readyForExe ? 'not-allowed' : 'pointer'),
                  opacity: !readiness?.readyForExe ? 0.55 : 1,
                  display: 'inline-flex', alignItems: 'center', gap: '0.45rem'
                }}
                title={!readiness?.readyForExe ? 'Inno Setup 6 (ISCC.exe) is required to compile .EXE' : 'Compile Standalone Setup .EXE'}
              >
                <Sparkles size={15} />
                <span style={{ textAlign: 'left', lineHeight: 1.15 }}>
                  <span style={{ display: 'block' }}>{buildingExe ? 'Compiling .EXE…' : 'Compile Setup .EXE'}</span>
                  <span style={{ display: 'block', fontSize: '0.66rem', fontWeight: 500, opacity: 0.9 }}>Windows Wizard</span>
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Latest Build Output */}
        {buildResult && (
          <div style={{
            padding: '1rem 1.15rem', borderRadius: '0.85rem',
            background: 'rgba(16, 185, 129, 0.08)', border: '1.5px solid rgba(16, 185, 129, 0.35)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem'
          }}>
            <div>
              <div style={{ fontWeight: 800, color: '#10b981', fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <CheckCircle2 size={17} /> {buildResult.fileName} Ready ({buildResult.fileSizeMb} MB)
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                {buildResult.sha256 && <>SHA-256: <code>{buildResult.sha256.slice(0, 18)}…</code> • </>}
                {buildResult.licenseKey && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Key size={11} /> Pre-bundled License Key attached
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <a
                href={`${getApiBase()}${buildResult.downloadUrl}`}
                download={buildResult.fileName}
                style={{
                  padding: '0.5rem 0.95rem', borderRadius: '0.55rem', background: '#10b981', color: '#fff',
                  textDecoration: 'none', fontSize: '0.8rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                }}
              >
                <Download size={14} /> Download {buildResult.type}
              </a>
              {buildResult.sha256 && (
                <button
                  type="button"
                  onClick={() => handleCopySha(buildResult.sha256, 'latest')}
                  style={{
                    padding: '0.5rem 0.85rem', borderRadius: '0.55rem', background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: 600,
                    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                  }}
                >
                  {copiedSha === 'latest' ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                  {copiedSha === 'latest' ? 'SHA Copied' : 'Copy SHA-256'}
                </button>
              )}
              {publicHubUrl && !/localhost|127\.0\.0\.1/i.test(publicHubUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(`${publicHubUrl.replace(/\/+$/, '')}${buildResult.downloadUrl}`);
                    toast.success('Public installer URL copied!');
                  }}
                  style={{
                    padding: '0.5rem 0.85rem', borderRadius: '0.55rem', background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: 600,
                    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                  }}
                >
                  <ExternalLink size={13} /> Copy Public URL
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Real Built Artifacts Repository Table */}
      <div className="content-card" style={{
        padding: '1.25rem 1.4rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Compiled Setup &amp; Ship Artifacts ({builds.length})
          </h3>
          <button
            type="button"
            onClick={fetchBuilds}
            disabled={loadingBuilds}
            style={{
              padding: '0.35rem 0.7rem', borderRadius: '0.45rem', background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)', color: 'var(--text-secondary)', fontSize: '0.74rem', fontWeight: 600,
              cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.3rem'
            }}
          >
            <RefreshCw size={12} className={loadingBuilds ? 'spin' : ''} /> Refresh List
          </button>
        </div>

        {builds.length === 0 ? (
          <div style={{ padding: '1.25rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-secondary)', border: '1px dashed var(--glass-border)', borderRadius: '0.75rem' }}>
            No compiled installers (.exe) or portable ship packages (.zip) found yet.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--glass-border)', borderRadius: '0.75rem' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)', textAlign: 'left' }}>
                  <th style={{ padding: '0.55rem 0.8rem' }}>Installer Artifact</th>
                  <th style={{ padding: '0.55rem 0.8rem' }}>Brand / Scope</th>
                  <th style={{ padding: '0.55rem 0.8rem' }}>Size</th>
                  <th style={{ padding: '0.55rem 0.8rem' }}>Built At</th>
                  <th style={{ padding: '0.55rem 0.8rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {builds.map(b => (
                  <tr key={b.fileName} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                    <td style={{ padding: '0.55rem 0.8rem', fontWeight: 700, fontFamily: 'monospace' }}>
                      <span style={{
                        fontSize: '0.68rem', fontWeight: 800, padding: '0.12rem 0.42rem', borderRadius: '0.3rem', marginRight: '0.45rem',
                        background: b.type === 'EXE' ? 'rgba(236, 72, 153, 0.14)' : 'rgba(16, 185, 129, 0.14)',
                        color: b.type === 'EXE' ? '#ec4899' : '#10b981'
                      }}>
                        {b.type}
                      </span>
                      {b.fileName}
                    </td>
                    <td style={{ padding: '0.55rem 0.8rem', color: 'var(--text-secondary)' }}>
                      <div>
                        {(!b.clientName || b.clientName === 'Standard' || b.clientName === 'General') ? 'BusySync' : b.clientName}
                        {b.version ? ` • v${b.version}` : ''}{b.erpFocus && b.erpFocus !== 'ALL' ? ` • ${b.erpFocus}` : ''}
                        {b.tunnelMode && b.tunnelMode !== 'QUICK' ? ` • Tunnel: ${b.tunnelMode}` : ''}
                      </div>
                      {b.publicTunnelUrl && (
                        <div style={{ fontSize: '0.7rem', color: '#38bdf8', fontFamily: 'monospace', marginTop: '0.12rem' }}>
                          {b.publicTunnelUrl}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '0.55rem 0.8rem', color: 'var(--text-secondary)' }}>{b.sizeMb} MB</td>
                    <td style={{ padding: '0.55rem 0.8rem', color: 'var(--text-secondary)' }}>{new Date(b.modifiedAt).toLocaleString()}</td>
                    <td style={{ padding: '0.55rem 0.8rem', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.55rem', alignItems: 'center' }}>
                        {b.sha256 && (
                          <button
                            type="button"
                            onClick={() => handleCopySha(b.sha256, b.fileName)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.76rem' }}
                            title="Copy SHA-256 checksum"
                          >
                            {copiedSha === b.fileName ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                            {copiedSha === b.fileName ? 'Copied' : 'SHA'}
                          </button>
                        )}
                        <a
                          href={`${getApiBase()}${b.downloadUrl}`}
                          download={b.fileName}
                          style={{ color: '#10b981', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                        >
                          <Download size={13} /> Download
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteBuild(b.fileName)}
                          style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0.15rem' }}
                          title="Delete build artifact"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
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

export default ShippingSuiteCard;

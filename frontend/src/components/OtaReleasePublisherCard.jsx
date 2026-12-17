import React, { useState, useEffect, useCallback } from 'react';
import {
  Radio, UploadCloud, Download, CheckCircle2, AlertTriangle,
  RefreshCw, Copy, Check, ShieldCheck, Globe, Layers, Users,
  Trash2, FileCode2, Sparkles, Lock
} from 'lucide-react';
import toast from 'react-hot-toast';

const CHANNEL_COLORS = {
  stable: { bg: 'rgba(16, 185, 129, 0.14)', text: '#10b981', border: 'rgba(16, 185, 129, 0.3)' },
  hotfix: { bg: 'rgba(239, 68, 68, 0.14)', text: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' },
  beta: { bg: 'rgba(139, 92, 246, 0.14)', text: '#a78bfa', border: 'rgba(139, 92, 246, 0.3)' }
};

const FLEET_STATUS_COLORS = {
  APPLIED: '#10b981',
  UP_TO_DATE: '#10b981',
  ONLINE: '#3b82f6',
  UPDATE_AVAILABLE: '#f59e0b',
  APPLYING: '#0ea5e9',
  FAILED: '#ef4444',
  ROLLED_BACK: '#f97316'
};

const OtaReleasePublisherCard = () => {
  const [subTab, setSubTab] = useState('publish'); // 'publish' | 'releases' | 'fleet'
  const [currentVersion, setCurrentVersion] = useState('1.3.4');
  const [localIp, setLocalIp] = useState('127.0.0.1');
  const [masterBroadcastUrl, setMasterBroadcastUrl] = useState('');
  const [publicHubUrl, setPublicHubUrl] = useState('');
  const [liveTunnelUrl, setLiveTunnelUrl] = useState('');
  const [hasSigningKey, setHasSigningKey] = useState(false);

  const [latestRelease, setLatestRelease] = useState(null);
  const [history, setHistory] = useState([]);
  const [snapshots, setSnapshots] = useState([]);
  const [diffPreview, setDiffPreview] = useState(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [showChangedFiles, setShowChangedFiles] = useState(false);

  const [ledgerClients, setLedgerClients] = useState([]);
  const [fleet, setFleet] = useState({ totalClients: 0, upToDateCount: 0, outdatedCount: 0, failedCount: 0, versionBreakdown: {}, clients: [] });
  const [loadingFleet, setLoadingFleet] = useState(false);

  // Publish form state
  const [publishVersion, setPublishVersion] = useState('1.3.5');
  const [patchMode, setPatchMode] = useState('AUTO'); // AUTO | DELTA | FULL
  const [baseVersion, setBaseVersion] = useState('');
  const [channel, setChannel] = useState('stable');
  const [targetSoftware, setTargetSoftware] = useState('ALL');
  const [selectedTargets, setSelectedTargets] = useState([]);
  const [mandatory, setMandatory] = useState(false);
  const [minVersion, setMinVersion] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('Bug fixes, ERP sync improvements, and performance enhancements.');
  const [buildFrontend, setBuildFrontend] = useState(true);
  const [publishing, setPublishing] = useState(false);

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [addingFirewall, setAddingFirewall] = useState(false);
  const [savingHubUrl, setSavingHubUrl] = useState(false);
  const [hostingMode, setHostingMode] = useState('LOCAL_LAN');
  const [githubRepo, setGithubRepo] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [hasGithubToken, setHasGithubToken] = useState(false);
  const [publishingGithubVer, setPublishingGithubVer] = useState(null);

  const fetchOtaStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/ota/status');
      if (res.ok) {
        const data = await res.json();
        if (data.currentVersion) {
          setCurrentVersion(data.currentVersion);
          const parts = data.currentVersion.split('.').map(Number);
          if (parts.length === 3 && parts.every(n => !isNaN(n))) {
            setPublishVersion(`${parts[0]}.${parts[1]}.${parts[2] + 1}`);
          }
        }
        if (data.localIp) setLocalIp(data.localIp);
        if (data.masterBroadcastUrl) setMasterBroadcastUrl(data.masterBroadcastUrl);
        if (data.config?.publicHubUrl !== undefined) setPublicHubUrl(data.config.publicHubUrl || '');
        if (data.config?.hostingMode) setHostingMode(data.config.hostingMode);
        if (data.config?.githubRepo !== undefined) setGithubRepo(data.config.githubRepo || '');
        setHasGithubToken(Boolean(data.hasGithubToken));
        if (data.liveTunnelUrl) setLiveTunnelUrl(data.liveTunnelUrl);
        setHasSigningKey(Boolean(data.hasPrivateSigningKey));
        if (data.latestPublishedRelease) setLatestRelease(data.latestPublishedRelease);
      }
    } catch (_) {}
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/ota/history');
      if (res.ok) {
        const data = await res.json();
        setHistory(data.history || []);
        setSnapshots(data.snapshots || []);
        if (!baseVersion && Array.isArray(data.snapshots) && data.snapshots.length > 0) {
          setBaseVersion(data.snapshots[0]);
        }
      }
    } catch (_) {}
  }, [baseVersion]);

  const fetchDiffPreview = useCallback(async (targetBase = null) => {
    setLoadingDiff(true);
    try {
      const qs = targetBase ? `?baseVersion=${encodeURIComponent(targetBase)}` : '';
      const res = await fetch(`/api/ota/changes-preview${qs}`);
      if (res.ok) {
        const data = await res.json();
        setDiffPreview(data);
      }
    } catch (_) {
    } finally {
      setLoadingDiff(false);
    }
  }, []);

  const fetchFleet = useCallback(async () => {
    setLoadingFleet(true);
    try {
      const res = await fetch('/api/ota/fleet');
      if (res.ok) {
        const data = await res.json();
        setFleet(data);
      }
    } catch (_) {
    } finally {
      setLoadingFleet(false);
    }
  }, []);

  const fetchLedgerClients = useCallback(async () => {
    try {
      const res = await fetch('/api/license/ledger');
      if (res.ok) {
        const data = await res.json();
        setLedgerClients((data.ledger || []).filter(l => l.status !== 'REVOKED'));
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    fetchOtaStatus();
    fetchHistory();
    fetchDiffPreview();
    fetchFleet();
    fetchLedgerClients();
  }, [fetchOtaStatus, fetchHistory, fetchDiffPreview, fetchFleet, fetchLedgerClients]);

  const effectiveClientHubUrl = publicHubUrl.trim() || liveTunnelUrl || masterBroadcastUrl || `http://${localIp}:3001`;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(effectiveClientHubUrl);
    setCopiedUrl(true);
    toast.success('Client Patch Hub URL copied!');
    setTimeout(() => setCopiedUrl(false), 2500);
  };

  const handleSavePublicHubUrl = async () => {
    setSavingHubUrl(true);
    try {
      const clean =
        hostingMode === 'GITHUB_RELEASES' && githubRepo.trim()
          ? `https://github.com/${githubRepo.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '')}/releases/latest/download/manifest.json`
          : publicHubUrl.trim().replace(/\/+$/, '');
      const res = await fetch('/api/ota/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostingMode,
          githubRepo: githubRepo.trim(),
          publicHubUrl: clean,
          ...(githubToken.trim() ? { githubToken: githubToken.trim() } : {})
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Failed saving Hub settings');
      setGithubToken('');
      if (clean) setPublicHubUrl(clean);
      toast.success(hostingMode === 'GITHUB_RELEASES' ? 'GitHub Releases Hub config saved!' : 'Patch Hub config saved.');
      fetchOtaStatus();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingHubUrl(false);
    }
  };

  const handlePublishToGithub = async (targetVersion) => {
    if (!githubRepo.trim()) {
      toast.error('Enter your GitHub Releases repo (owner/repo) above first.');
      return;
    }
    setPublishingGithubVer(targetVersion);
    const toastId = `gh-pub-${targetVersion}`;
    toast.loading(`Uploading v${targetVersion} to GitHub Releases (${githubRepo.trim()})…`, { id: toastId });
    try {
      const res = await fetch('/api/ota/publish-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: targetVersion,
          githubRepo: githubRepo.trim(),
          ...(githubToken.trim() ? { githubToken: githubToken.trim() } : {}),
          includeExe: true
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data?.error || 'GitHub publish failed');
      }
      setGithubToken('');
      toast.success(data.message || `Published v${targetVersion} to GitHub Releases!`, { id: toastId });
      fetchOtaStatus();
    } catch (err) {
      toast.error(err.message, { id: toastId });
    } finally {
      setPublishingGithubVer(null);
    }
  };

  const handleAllowFirewall = async () => {
    try {
      setAddingFirewall(true);
      const res = await fetch('/api/ota/allow-firewall', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Port 3001 added to Windows Firewall!');
      } else {
        toast.error(data.error || 'Administrator privileges needed to add firewall rule.');
      }
    } catch (err) {
      toast.error('Firewall error: ' + err.message);
    } finally {
      setAddingFirewall(false);
    }
  };

  const toggleClientTarget = (clientKey) => {
    setSelectedTargets(prev => (
      prev.includes(clientKey) ? prev.filter(x => x !== clientKey) : [...prev, clientKey]
    ));
  };

  const handlePublishRelease = async (e) => {
    e.preventDefault();
    if (!publishVersion.trim()) {
      toast.error('Please enter a target version (e.g. 1.3.5)');
      return;
    }

    try {
      setPublishing(true);
      toast.loading(`Building ${patchMode === 'FULL' ? 'Full' : 'Signed'} Patch v${publishVersion}...`, { id: 'ota-pub' });

      const res = await fetch('/api/ota/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: publishVersion.trim(),
          releaseNotes: releaseNotes.trim(),
          buildFrontend,
          channel,
          patchMode,
          baseVersion: baseVersion || null,
          mandatory,
          minVersion: minVersion.trim() || null,
          targetSoftware,
          targetClients: selectedTargets,
          publicHubUrl: publicHubUrl.trim()
        })
      });

      const data = await res.json();
      toast.dismiss('ota-pub');

      if (res.ok && data.success) {
        toast.success(data.message || `Release v${publishVersion} published!`);
        setLatestRelease(data.manifest);
        fetchHistory();
        fetchOtaStatus();
        fetchDiffPreview();
        setSubTab('releases');
      } else {
        toast.error('Publish failed: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      toast.dismiss('ota-pub');
      toast.error('Error publishing patch: ' + err.message);
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteRelease = async (ver) => {
    if (!window.confirm(`Delete patch release v${ver} and its snapshot?`)) return;
    try {
      const res = await fetch(`/api/ota/release/${encodeURIComponent(ver)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Delete failed');
      toast.success(data.message || `Deleted v${ver}`);
      fetchHistory();
      fetchOtaStatus();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const renderChannelBadge = (ch) => {
    const c = CHANNEL_COLORS[ch] || CHANNEL_COLORS.stable;
    return (
      <span style={{
        fontSize: '0.68rem',
        fontWeight: 700,
        textTransform: 'uppercase',
        padding: '0.15rem 0.45rem',
        borderRadius: '999px',
        background: c.bg,
        color: c.text,
        border: `1px solid ${c.border}`
      }}>
        {ch || 'stable'}
      </span>
    );
  };

  return (
    <div style={{
      borderRadius: '1.15rem',
      border: '1px solid var(--glass-border)',
      background: 'var(--bg-elevated)',
      padding: '1.5rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '1.25rem',
      boxShadow: '0 4px 20px rgba(0,0,0,0.06)'
    }}>
      {/* Top Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem' }}>
        <div>
          <h3 style={{ margin: '0 0 0.25rem', display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '1.15rem', color: 'var(--text-primary)' }}>
            <Radio size={20} color="#059669" /> Software Update Patch Hub &amp; Fleet Distribution
          </h3>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
            Build Ed25519-signed full or delta patches across all ERP adapters, target specific client shops, and monitor live rollout adoption.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
            padding: '0.32rem 0.72rem', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 700,
            background: hasSigningKey ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
            color: hasSigningKey ? '#10b981' : '#f59e0b',
            border: `1px solid ${hasSigningKey ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`
          }}>
            <Lock size={12} /> {hasSigningKey ? 'Ed25519 Signing Active' : 'SHA-256 Checksum Only'}
          </span>
          <span style={{
            fontSize: '0.75rem', fontWeight: 700, padding: '0.32rem 0.72rem', borderRadius: '999px',
            background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.25)'
          }}>
            Hub Engine v{currentVersion}
          </span>
        </div>
      </div>

      {/* Distribution Endpoint Config Bar */}
      <div style={{
        padding: '1rem 1.15rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--glass-border)',
        borderRadius: '0.85rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            <strong style={{ color: 'var(--text-primary)' }}>LAN Hub:</strong>{' '}
            <code style={{ color: '#10b981' }}>{masterBroadcastUrl || `http://${localIp}:3001`}</code>
            {liveTunnelUrl && (
              <>
                {' '} • <strong style={{ color: 'var(--text-primary)' }}>Active Tunnel:</strong>{' '}
                <code style={{ color: '#38bdf8' }}>{liveTunnelUrl}</code>
              </>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleCopyUrl}
              style={{
                padding: '0.42rem 0.85rem', borderRadius: '0.55rem', border: 'none',
                background: copiedUrl ? '#10b981' : 'var(--accent-primary)', color: '#fff',
                fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
              }}
            >
              {copiedUrl ? <Check size={13} /> : <Copy size={13} />}
              {copiedUrl ? 'Copied Client URL' : 'Copy Client Hub URL'}
            </button>
            <button
              type="button"
              onClick={handleAllowFirewall}
              disabled={addingFirewall}
              style={{
                padding: '0.42rem 0.85rem', borderRadius: '0.55rem',
                background: 'rgba(56, 189, 248, 0.12)', color: '#0284c7',
                border: '1px solid rgba(56, 189, 248, 0.35)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
              }}
            >
              <ShieldCheck size={13} /> {addingFirewall ? 'Applying…' : 'Open Port 3001'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <Globe size={15} color="#0ea5e9" />
          <select
            value={hostingMode}
            onChange={(e) => setHostingMode(e.target.value)}
            style={{
              padding: '0.48rem 0.65rem', borderRadius: '0.5rem',
              border: '1px solid var(--glass-border)', background: 'var(--bg-elevated)',
              color: 'var(--text-primary)', fontSize: '0.78rem', fontWeight: 700
            }}
          >
            <option value="LOCAL_LAN">Local LAN (Port 3001)</option>
            <option value="CLOUDFLARE_TUNNEL">Cloudflare Tunnel</option>
            <option value="CUSTOM_HTTPS">Custom HTTPS Domain</option>
            <option value="GITHUB_RELEASES">GitHub Releases (24/7 CDN)</option>
          </select>

          {hostingMode === 'GITHUB_RELEASES' ? (
            <>
              <input
                type="text"
                value={githubRepo}
                onChange={(e) => setGithubRepo(e.target.value)}
                placeholder="owner/busysync-releases"
                style={{
                  flex: 1, minWidth: '180px', padding: '0.48rem 0.75rem', borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace'
                }}
              />
              <input
                type="password"
                value={githubToken}
                onChange={(e) => setGithubToken(e.target.value)}
                placeholder={hasGithubToken ? 'GitHub Token Saved (paste to replace)' : 'GitHub PAT (contents:write)'}
                style={{
                  flex: 1, minWidth: '190px', padding: '0.48rem 0.75rem', borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace'
                }}
              />
            </>
          ) : (
            <input
              type="text"
              value={publicHubUrl}
              onChange={(e) => setPublicHubUrl(e.target.value)}
              placeholder={liveTunnelUrl || 'Public HTTPS Hub URL (e.g. https://updates.yourdomain.com or Cloudflare Tunnel URL)'}
              style={{
                flex: 1, minWidth: '240px', padding: '0.48rem 0.75rem', borderRadius: '0.5rem',
                border: '1px solid var(--glass-border)', background: 'var(--bg-elevated)',
                color: 'var(--text-primary)', fontSize: '0.8rem', fontFamily: 'monospace'
              }}
            />
          )}
          {hostingMode !== 'GITHUB_RELEASES' && liveTunnelUrl && publicHubUrl !== liveTunnelUrl && (
            <button
              type="button"
              onClick={() => setPublicHubUrl(liveTunnelUrl)}
              style={{
                padding: '0.46rem 0.75rem', borderRadius: '0.5rem', fontSize: '0.74rem', fontWeight: 600,
                background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.25)', cursor: 'pointer'
              }}
            >
              Use Tunnel URL
            </button>
          )}
          <button
            type="button"
            onClick={handleSavePublicHubUrl}
            disabled={savingHubUrl}
            style={{
              padding: '0.48rem 0.9rem', borderRadius: '0.5rem', border: 'none',
              background: '#059669', color: '#fff', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer'
            }}
          >
            {savingHubUrl ? 'Saving…' : 'Save Hub Config'}
          </button>
        </div>
      </div>

      {/* Sub-Navigation Pills */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.65rem' }}>
        {[
          { id: 'publish', label: 'Build & Publish Patch', icon: UploadCloud },
          { id: 'releases', label: `Releases (${history.length})`, icon: Layers },
          { id: 'fleet', label: `Client Fleet (${fleet.totalClients || 0})`, icon: Users }
        ].map(tab => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                if (tab.id === 'fleet') fetchFleet();
                if (tab.id === 'publish') fetchDiffPreview(baseVersion || null);
              }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                padding: '0.45rem 0.9rem', borderRadius: '0.55rem', cursor: 'pointer',
                fontSize: '0.8rem', fontWeight: 700,
                border: active ? '1px solid rgba(5, 150, 105, 0.45)' : '1px solid var(--glass-border)',
                background: active ? 'rgba(5, 150, 105, 0.14)' : 'var(--bg-secondary)',
                color: active ? '#10b981' : 'var(--text-secondary)'
              }}
            >
              <Icon size={14} /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: BUILD & PUBLISH PATCH */}
      {subTab === 'publish' && (
        <form onSubmit={handlePublishRelease} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Pre-publish diff scanner card */}
          <div style={{
            padding: '0.9rem 1.1rem', borderRadius: '0.75rem',
            background: 'rgba(59, 130, 246, 0.06)', border: '1px solid rgba(59, 130, 246, 0.22)',
            display: 'flex', flexDirection: 'column', gap: '0.55rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                <FileCode2 size={16} color="#3b82f6" />
                Runtime Change Scanner {diffPreview?.baseVersion ? `(vs Snapshot v${diffPreview.baseVersion})` : '(No Base Snapshot Yet)'}
              </div>
              <button
                type="button"
                onClick={() => fetchDiffPreview(baseVersion || null)}
                disabled={loadingDiff}
                style={{
                  background: 'transparent', border: '1px solid var(--glass-border)', color: 'var(--text-secondary)',
                  borderRadius: '0.45rem', padding: '0.25rem 0.6rem', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer',
                  display: 'inline-flex', alignItems: 'center', gap: '0.3rem'
                }}
              >
                <RefreshCw size={12} className={loadingDiff ? 'spin' : ''} /> Scan Changes
              </button>
            </div>

            {diffPreview && (
              <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', fontSize: '0.78rem', alignItems: 'center' }}>
                <span><strong>{diffPreview.totalTrackedFiles}</strong> runtime files</span>
                <span style={{ color: '#10b981', fontWeight: 700 }}>+{diffPreview.addedFiles?.length || 0} Added</span>
                <span style={{ color: '#f59e0b', fontWeight: 700 }}>~{diffPreview.modifiedFiles?.length || 0} Modified</span>
                <span style={{ color: '#ef4444', fontWeight: 700 }}>-{diffPreview.deletedFiles?.length || 0} Deleted</span>
                <span style={{ color: 'var(--text-secondary)' }}>
                  Delta: ~{diffPreview.estimatedDeltaMb} MB / Full: ~{diffPreview.estimatedFullMb} MB
                </span>
                {diffPreview.changedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowChangedFiles(v => !v)}
                    style={{ background: 'none', border: 'none', color: '#3b82f6', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  >
                    {showChangedFiles ? 'Hide file list' : 'View changed files'}
                  </button>
                )}
              </div>
            )}

            {showChangedFiles && diffPreview && (
              <div style={{
                maxHeight: '140px', overflowY: 'auto', padding: '0.5rem 0.65rem', borderRadius: '0.5rem',
                background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', fontFamily: 'monospace', fontSize: '0.72rem'
              }}>
                {diffPreview.addedFiles.map(f => <div key={`a-${f}`} style={{ color: '#10b981' }}>+ {f}</div>)}
                {diffPreview.modifiedFiles.map(f => <div key={`m-${f}`} style={{ color: '#f59e0b' }}>~ {f}</div>)}
                {diffPreview.deletedFiles.map(f => <div key={`d-${f}`} style={{ color: '#ef4444' }}>- {f}</div>)}
              </div>
            )}
          </div>

          {/* Form Controls */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.85rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Release Version *
              </label>
              <input
                type="text"
                required
                value={publishVersion}
                onChange={e => setPublishVersion(e.target.value)}
                placeholder="1.3.5"
                style={{
                  width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: '0.85rem', fontFamily: 'monospace', fontWeight: 700
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Patch Mode
              </label>
              <select
                value={patchMode}
                onChange={e => setPatchMode(e.target.value)}
                style={{
                  width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: '0.82rem'
                }}
              >
                <option value="AUTO">Auto (Delta if snapshot exists)</option>
                <option value="DELTA">Delta Patch Only</option>
                <option value="FULL">Full Package</option>
              </select>
            </div>

            {snapshots.length > 0 && patchMode !== 'FULL' && (
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  Delta Base Snapshot
                </label>
                <select
                  value={baseVersion}
                  onChange={e => { setBaseVersion(e.target.value); fetchDiffPreview(e.target.value); }}
                  style={{
                    width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem',
                    border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                    color: 'var(--text-primary)', fontSize: '0.82rem'
                  }}
                >
                  {snapshots.map(sv => <option key={sv} value={sv}>From v{sv}</option>)}
                </select>
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Channel
              </label>
              <select
                value={channel}
                onChange={e => setChannel(e.target.value)}
                style={{
                  width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: '0.82rem'
                }}
              >
                <option value="stable">Stable (General Rollout)</option>
                <option value="hotfix">Hotfix (Priority Fix)</option>
                <option value="beta">Beta / Pilot</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Target Software
              </label>
              <select
                value={targetSoftware}
                onChange={e => setTargetSoftware(e.target.value)}
                style={{
                  width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: '0.82rem'
                }}
              >
                <option value="ALL">All ERP Types</option>
                <option value="ADV">AdvPACK / PFA 9.1 Only</option>
                <option value="BUSY">Busy ERP Only</option>
                <option value="TALLY">TallyPrime Only</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Min Required Version
              </label>
              <input
                type="text"
                value={minVersion}
                onChange={e => setMinVersion(e.target.value)}
                placeholder="Optional (e.g. 1.3.0)"
                style={{
                  width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)', fontSize: '0.82rem'
                }}
              />
            </div>
          </div>

          {/* Client Targeting Multi-Select */}
          {ledgerClients.length > 0 && (
            <div style={{ padding: '0.75rem 0.9rem', borderRadius: '0.65rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.45rem' }}>
                Target Specific Clients ({selectedTargets.length === 0 ? 'Broadcasting to ALL licensed shops' : `${selectedTargets.length} selected`})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', maxHeight: '95px', overflowY: 'auto' }}>
                {ledgerClients.map(cl => {
                  const key = cl.hwid || cl.clientName;
                  const active = selectedTargets.includes(key);
                  return (
                    <button
                      key={cl.id || key}
                      type="button"
                      onClick={() => toggleClientTarget(key)}
                      style={{
                        padding: '0.25rem 0.6rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer',
                        border: active ? '1px solid #059669' : '1px solid var(--glass-border)',
                        background: active ? 'rgba(5, 150, 105, 0.16)' : 'var(--bg-elevated)',
                        color: active ? '#10b981' : 'var(--text-secondary)'
                      }}
                    >
                      {cl.clientName || cl.hwid}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Flags + Changelog */}
          <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
              <input type="checkbox" checked={buildFrontend} onChange={e => setBuildFrontend(e.target.checked)} />
              Rebuild Frontend Bundle (`vite build`) before packaging
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 }}>
              <input type="checkbox" checked={mandatory} onChange={e => setMandatory(e.target.checked)} />
              Mark as Mandatory Update
            </label>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
              Release Notes
            </label>
            <textarea
              rows="2"
              value={releaseNotes}
              onChange={e => setReleaseNotes(e.target.value)}
              style={{
                width: '100%', padding: '0.55rem 0.75rem', borderRadius: '0.55rem',
                border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)',
                color: 'var(--text-primary)', fontSize: '0.82rem', resize: 'vertical', boxSizing: 'border-box'
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              disabled={publishing}
              style={{
                background: 'linear-gradient(135deg, #059669 0%, #047857 100%)', border: 'none', borderRadius: '0.6rem',
                padding: '0.65rem 1.35rem', color: '#fff', fontWeight: 700, fontSize: '0.86rem',
                cursor: publishing ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.45rem'
              }}
            >
              <UploadCloud size={16} />
              {publishing ? 'Packaging Signed Patch…' : `Compile & Publish v${publishVersion}`}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: RELEASES HISTORY */}
      {subTab === 'releases' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {latestRelease && (
            <div style={{
              padding: '1rem 1.2rem', background: 'rgba(16, 185, 129, 0.08)', border: '1.5px solid rgba(16, 185, 129, 0.3)',
              borderRadius: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem'
            }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: 800, textTransform: 'uppercase' }}>
                  Active Hub Release
                </div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span>v{latestRelease.version}</span>
                  {renderChannelBadge(latestRelease.channel)}
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {latestRelease.patchMode || 'FULL'} • {latestRelease.sizeMb} MB • {latestRelease.signatureEd25519 ? 'Ed25519 Signed' : 'SHA-256'}
                  </span>
                </div>
                {latestRelease.releaseNotes && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>{latestRelease.releaseNotes}</div>
                )}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => handlePublishToGithub(latestRelease.version)}
                  disabled={publishingGithubVer === latestRelease.version}
                  style={{
                    padding: '0.5rem 0.95rem', borderRadius: '0.55rem', background: 'rgba(59, 130, 246, 0.16)',
                    border: '1px solid rgba(59, 130, 246, 0.35)', color: '#3b82f6', fontWeight: 700, fontSize: '0.8rem',
                    cursor: publishingGithubVer === latestRelease.version ? 'wait' : 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                  }}
                >
                  <UploadCloud size={14} /> {publishingGithubVer === latestRelease.version ? 'Uploading…' : 'Push to GitHub'}
                </button>
                <a
                  href={latestRelease.downloadUrl || '/api/ota/download'}
                  download={latestRelease.fileName || `BusySync_OTA_v${latestRelease.version}.zip`}
                  style={{
                    padding: '0.5rem 0.95rem', borderRadius: '0.55rem', background: 'rgba(16, 185, 129, 0.16)',
                    border: '1px solid rgba(16, 185, 129, 0.35)', color: '#10b981', fontWeight: 700, fontSize: '0.8rem',
                    textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
                  }}
                >
                  <Download size={14} /> Download ZIP
                </a>
              </div>
            </div>
          )}

          {history.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
              No patches published yet. Use Build &amp; Publish Patch to create your first release.
            </div>
          ) : (
            <div style={{ overflowX: 'auto', border: '1px solid var(--glass-border)', borderRadius: '0.75rem' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)', textAlign: 'left' }}>
                    <th style={{ padding: '0.6rem 0.85rem' }}>Version</th>
                    <th style={{ padding: '0.6rem 0.85rem' }}>Mode / Scope</th>
                    <th style={{ padding: '0.6rem 0.85rem' }}>Size</th>
                    <th style={{ padding: '0.6rem 0.85rem' }}>Notes</th>
                    <th style={{ padding: '0.6rem 0.85rem', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h, i) => (
                    <tr key={h.version + i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '0.6rem 0.85rem', fontWeight: 700 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <span>v{h.version}</span>
                          {renderChannelBadge(h.channel)}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{new Date(h.releaseDate).toLocaleString()}</div>
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', color: 'var(--text-secondary)' }}>
                        <div>{h.patchMode || 'FULL'}{h.baseVersion ? ` (from v${h.baseVersion})` : ''} • {h.targetSoftware || 'ALL'}</div>
                        <div style={{ fontSize: '0.7rem', color: h.signatureEd25519 ? '#10b981' : 'var(--text-tertiary)' }}>
                          {h.signatureEd25519 ? 'Ed25519 Signed' : 'Unsigned'}
                          {Array.isArray(h.targetClients) && h.targetClients.length > 0 ? ` • ${h.targetClients.length} targeted` : ''}
                        </div>
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', color: 'var(--text-secondary)' }}>{h.sizeMb || '-'} MB</td>
                      <td style={{ padding: '0.6rem 0.85rem', color: 'var(--text-secondary)', maxWidth: '250px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {h.releaseNotes}
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.55rem', alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => handlePublishToGithub(h.version)}
                            disabled={publishingGithubVer === h.version}
                            style={{ background: 'none', border: 'none', color: '#3b82f6', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.78rem' }}
                            title="Upload this release to GitHub Releases"
                          >
                            <UploadCloud size={13} /> {publishingGithubVer === h.version ? 'Pushing…' : 'GitHub'}
                          </button>
                          <a
                            href={h.downloadUrl || `/api/ota/download/${encodeURIComponent(h.fileName || '')}`}
                            download={h.fileName || `BusySync_OTA_v${h.version}.zip`}
                            style={{ color: '#059669', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                          >
                            <Download size={13} /> ZIP
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeleteRelease(h.version)}
                            style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0.2rem' }}
                            title="Delete release"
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
      )}

      {/* TAB 3: CLIENT FLEET TELEMETRY */}
      {subTab === 'fleet' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', fontSize: '0.78rem' }}>
              <span style={{ padding: '0.35rem 0.7rem', borderRadius: '0.5rem', background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)' }}>
                Total Clients: <strong>{fleet.totalClients || 0}</strong>
              </span>
              <span style={{ padding: '0.35rem 0.7rem', borderRadius: '0.5rem', background: 'rgba(16,185,129,0.1)', color: '#10b981', border: '1px solid rgba(16,185,129,0.25)' }}>
                Up To Date: <strong>{fleet.upToDateCount || 0}</strong>
              </span>
              <span style={{ padding: '0.35rem 0.7rem', borderRadius: '0.5rem', background: 'rgba(245,158,11,0.1)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.25)' }}>
                Pending Update: <strong>{fleet.outdatedCount || 0}</strong>
              </span>
              <span style={{ padding: '0.35rem 0.7rem', borderRadius: '0.5rem', background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.25)' }}>
                Failed / Rolled Back: <strong>{fleet.failedCount || 0}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={fetchFleet}
              disabled={loadingFleet}
              style={{
                padding: '0.4rem 0.75rem', borderRadius: '0.5rem', border: '1px solid var(--glass-border)',
                background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
              }}
            >
              <RefreshCw size={13} className={loadingFleet ? 'spin' : ''} /> Refresh Fleet
            </button>
          </div>

          {(!fleet.clients || fleet.clients.length === 0) ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.83rem', border: '1px dashed var(--glass-border)', borderRadius: '0.75rem' }}>
              No client installations have checked in yet. Once client machines check or apply patches from your Hub URL, live rollout statuses appear here.
            </div>
          ) : (
            <div style={{ overflowX: 'auto', border: '1px solid var(--glass-border)', borderRadius: '0.75rem' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.79rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)', textAlign: 'left' }}>
                    <th style={{ padding: '0.55rem 0.8rem' }}>Client / Machine</th>
                    <th style={{ padding: '0.55rem 0.8rem' }}>Version</th>
                    <th style={{ padding: '0.55rem 0.8rem' }}>ERP / Channel</th>
                    <th style={{ padding: '0.55rem 0.8rem' }}>Status</th>
                    <th style={{ padding: '0.55rem 0.8rem' }}>Last Check-In</th>
                  </tr>
                </thead>
                <tbody>
                  {fleet.clients.map((cl) => (
                    <tr key={cl.machineKey} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '0.55rem 0.8rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{cl.clientName || 'Client PC'}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>{cl.hwid || cl.ip || cl.machineKey}</div>
                      </td>
                      <td style={{ padding: '0.55rem 0.8rem', fontFamily: 'monospace', fontWeight: 700 }}>
                        v{cl.currentVersion}{cl.targetVersion && cl.targetVersion !== cl.currentVersion ? ` → v${cl.targetVersion}` : ''}
                      </td>
                      <td style={{ padding: '0.55rem 0.8rem', color: 'var(--text-secondary)' }}>{cl.software || 'ALL'} • {cl.channel || 'stable'}</td>
                      <td style={{ padding: '0.55rem 0.8rem' }}>
                        <span style={{ fontWeight: 700, color: FLEET_STATUS_COLORS[cl.status] || 'var(--text-primary)' }}>
                          {cl.status}
                        </span>
                        {cl.lastError && <div style={{ fontSize: '0.68rem', color: '#ef4444' }}>{cl.lastError}</div>}
                      </td>
                      <td style={{ padding: '0.55rem 0.8rem', color: 'var(--text-secondary)' }}>
                        {cl.lastSeenAt ? new Date(cl.lastSeenAt).toLocaleString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default OtaReleasePublisherCard;

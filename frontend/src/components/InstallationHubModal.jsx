/* eslint-disable react/prop-types */
import React, { useState, useEffect, useCallback, Suspense } from 'react';
import {
  X,
  FolderOpen,
  KeyRound,
  Download,
  CheckCircle2,
  AlertCircle,
  Server,
  Wrench,
  ExternalLink,
  RefreshCw,
  HardDrive,
  Terminal,
  Package,
  Lock,
  Unlock,
  Copy,
  Check,
  ShieldCheck,
  Sparkles,
  Database,
  Upload,
  Users,
  Radio
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { useLicense } from '../contexts/LicenseContext';

const RemoteDiagnosticsModal = React.lazy(() => import('./RemoteDiagnosticsModal'));
const ShippingSuiteCard = React.lazy(() => import('./ShippingSuiteCard'));
const ShipManagerPanel = React.lazy(() => import('./ShipManagerPanel'));
const OtaReleasePublisherCard = React.lazy(() => import('./OtaReleasePublisherCard'));

const BASE_DEV_TABS = [
  { id: 'overview', label: 'System & Pre-Flight', icon: Server, color: '#2878F0', group: 'system' },
  { id: 'console', label: 'Live Console & Logs', icon: Terminal, color: '#F59E0B', group: 'system' }
];
const MASTER_DEV_TABS = [
  { id: 'ship', label: 'Offline Installer Suite', icon: Package, color: '#EC4899', group: 'master' },
  { id: 'ota-hub', label: 'Update Patch Hub', icon: Radio, color: '#10B981', group: 'master' },
  { id: 'issuer', label: 'Client License Database', icon: KeyRound, color: '#6366F1', group: 'master' }
];

const InstallationHubModal = ({
  isOpen,
  onClose,
  onOpenDataPath,
  onOpenLicense,
  initialTab = 'overview'
}) => {
  const { token: authToken, user: authUser, authenticate, refetchCompanies } = useAuth();
  const {
    license,
    hwid,
    seatsData,
    fetchSeats,
    releaseWorkstationSeat,
    activateLicense,
    activateGracePeriod,
    graceStatus,
    refreshLicense
  } = useLicense();

  const [activeTab, setActiveTab] = useState(initialTab || 'overview');
  const [devSection, setDevSection] = useState('console');

  const [diag, setDiag] = useState(null);
  const [preflight, setPreflight] = useState(null);
  const [loading, setLoading] = useState(false);
  const [checksError, setChecksError] = useState('');
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const [detectedPaths, setDetectedPaths] = useState([]);
  const [configuredPath, setConfiguredPath] = useState('');
  const [releasingSeatId, setReleasingSeatId] = useState(null);

  // Temporary Host Admin Unlock for Pre-Login Configuration
  const [hostToken, setHostToken] = useState(() => localStorage.getItem('busysync_token') || '');
  const [hostUser, setHostUser] = useState(authUser || null);
  const [grantedTempToken, setGrantedTempToken] = useState(false);
  const [unlockUsername, setUnlockUsername] = useState('admin');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [showUnlockForm, setShowUnlockForm] = useState(false);

  // License activation form state
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [activatingLicense, setActivatingLicense] = useState(false);
  const [copiedHwid, setCopiedHwid] = useState(false);

  // Repair & embedded sub-modal states
  const [repairing, setRepairing] = useState(false);
  const [scanningErp, setScanningErp] = useState(false);
  const [showDataPathModal, setShowDataPathModal] = useState(false);
  const [selectedErpLaunch, setSelectedErpLaunch] = useState(null);
  const [watcherStatus, setWatcherStatus] = useState(null);
  const [syncProgress, setSyncProgress] = useState(null);
  const [syncingAllErp, setSyncingAllErp] = useState(false);
  const [togglingWatcher, setTogglingWatcher] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [showDiagnosticsModal, setShowDiagnosticsModal] = useState(false);
  const [diagnosticsInitialTab, setDiagnosticsInitialTab] = useState('overview');

  const effectiveToken = authToken || hostToken || localStorage.getItem('busysync_token') || '';
  const isHostUnlocked = Boolean(effectiveToken);
  const isMaster = Boolean(license?.isMaster);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (authToken) {
      setHostToken(authToken);
      setHostUser(authUser || null);
    }
  }, [authToken, authUser]);

  const loadChecks = useCallback((force = false) => {
    setLoading(true);
    setChecksError('');
    Promise.all([
      fetch('/api/system/health-diagnostics').then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch(`/api/system/preflight-check${force ? '?refresh=1' : ''}`).then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/dashboards/settings/preferences').then(r => (r.ok ? r.json() : null)).catch(() => null)
    ])
      .then(([d, p, prefs]) => {
        setDiag(d);
        setPreflight(p);
        if (!d && !p) {
          setChecksError('Could not reach backend health & pre-flight diagnostics.');
        }
        setLastCheckedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        if (prefs?.targetFolderPath) setConfiguredPath(prefs.targetFolderPath);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadChecks(false);
    fetchSeats?.();
  }, [isOpen, loadChecks, fetchSeats]);

  const loadErpSyncSummary = useCallback(async () => {
    if (!effectiveToken) return;
    try {
      const res = await fetch('/api/dashboards/settings/bds-watcher', {
        headers: { Authorization: `Bearer ${effectiveToken}` }
      });
      if (res.ok) {
        setWatcherStatus(await res.json());
      }
    } catch (_) {}
  }, [effectiveToken]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'folders' || !isHostUnlocked) return;
    loadErpSyncSummary();
    let es;
    try {
      es = new EventSource('/api/dashboards/settings/sync-progress');
      es.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          setSyncProgress(data);
          if (data?.progress >= 100 || data?.status === 'DONE') {
            loadErpSyncSummary();
            refetchCompanies?.();
          }
        } catch (_) {}
      };
    } catch (_) {}
    return () => {
      try { es?.close(); } catch (_) {}
    };
  }, [isOpen, activeTab, isHostUnlocked, loadErpSyncSummary, refetchCompanies]);

  const handleCloseHub = useCallback(() => {
    if (syncingAllErp || repairing || scanningErp || activatingLicense) {
      toast('An operation is still running — please wait for it to finish before closing.');
      return;
    }
    // Clean up temporary pre-login admin token if it did not belong to an active app session
    if (grantedTempToken && !authToken) {
      localStorage.removeItem('busysync_token');
      setHostToken('');
      setHostUser(null);
      setGrantedTempToken(false);
      window.__busysyncClearApiCache?.();
    }
    setShowDataPathModal(false);
    setShowBackupModal(false);
    setShowDiagnosticsModal(false);
    onClose?.();
  }, [syncingAllErp, repairing, scanningErp, activatingLicense, grantedTempToken, authToken, onClose]);

  const handleHostUnlock = async (e) => {
    if (e) e.preventDefault();
    if (!unlockUsername.trim() || !unlockPassword) {
      toast.error('Enter admin username and password');
      return;
    }
    setUnlocking(true);
    try {
      const res = await authenticate(unlockUsername.trim(), unlockPassword);
      if (!res?.success || !res?.token) {
        toast.error(res?.error || 'Host Admin authentication failed');
        return;
      }
      localStorage.setItem('busysync_token', res.token);
      setHostToken(res.token);
      setHostUser(res.user || { username: unlockUsername.trim() });
      setGrantedTempToken(true);
      setUnlockPassword('');
      setShowUnlockForm(false);
      window.__busysyncClearApiCache?.();
      toast.success('Host Admin Console unlocked');
      loadChecks(true);
    } catch (err) {
      toast.error(err?.message || 'Could not authenticate Host Admin');
    } finally {
      setUnlocking(false);
    }
  };

  const handleLockHost = () => {
    if (authToken) return;
    localStorage.removeItem('busysync_token');
    setHostToken('');
    setHostUser(null);
    setGrantedTempToken(false);
    window.__busysyncClearApiCache?.();
    toast('Host Admin controls locked');
  };

  const requireHostUnlock = (actionLabel) => {
    if (isHostUnlocked) return true;
    setShowUnlockForm(true);
    toast(`Unlock Host Admin above to access ${actionLabel}`);
    return false;
  };

  const handleAutoDetectFolders = async () => {
    if (!requireHostUnlock('Drive & ERP Scanner')) return;
    setScanningErp(true);
    try {
      const res = await fetch('/api/dashboards/settings/onboarding-scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({})
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          requireHostUnlock('Drive & ERP Scanner');
          return;
        }
        throw new Error(`Scan failed (${res.status})`);
      }
      const json = await res.json();
      const raw = json?.detected || json?.folders || json?.results || [];
      const normalized = Array.isArray(raw)
        ? raw.map(item => (typeof item === 'string'
            ? { erp: 'ERP', path: item }
            : { erp: item.erp || item.software || 'ERP', path: item.path || item.folderPath || '' }
          )).filter(x => x.path)
        : [];
      setDetectedPaths(normalized);
      if (normalized.length > 0) {
        toast.success(`Detected ${normalized.length} ERP data folder(s)`);
      } else {
        toast('No default Busy / PFA / Tally / Marg folders found automatically');
      }
    } catch (err) {
      toast.error(err?.message || 'Could not scan local drives');
    } finally {
      setScanningErp(false);
    }
  };

  const handleDownloadSupportBundle = async () => {
    if (!requireHostUnlock('Support Bundle Export')) return;
    try {
      const res = await fetch('/api/system/support-bundle', {
        headers: effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {}
      });
      if (!res.ok) throw new Error(`Failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `busysync-support-bundle-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('Support diagnostics bundle downloaded');
    } catch (err) {
      toast.error(err.message || 'Could not download support bundle');
    }
  };

  const handleSelfRepair = async () => {
    if (!requireHostUnlock('Database Self-Repair')) return;
    setRepairing(true);
    try {
      const res = await fetch('/api/system/self-repair', {
        method: 'POST',
        headers: effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {}
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Repair failed (${res.status})`);
      toast.success(json?.message || 'SQLite WAL checkpoint & self-repair completed');
      loadChecks(true);
    } catch (err) {
      toast.error(err?.message || 'Self-repair failed');
    } finally {
      setRepairing(false);
    }
  };

  const handleActivateLicenseKey = async (e) => {
    e.preventDefault();
    if (!licenseKeyInput.trim()) {
      toast.error('Enter a valid license key');
      return;
    }
    setActivatingLicense(true);
    try {
      await activateLicense?.(licenseKeyInput.trim());
      setLicenseKeyInput('');
      await refreshLicense?.();
    } finally {
      setActivatingLicense(false);
    }
  };

  const handleCopyHwid = () => {
    const target = hwid || license?.hwid || '';
    if (!target) return;
    navigator.clipboard?.writeText(target);
    setCopiedHwid(true);
    toast.success('Hardware ID copied');
    setTimeout(() => setCopiedHwid(false), 1800);
  };

  const openEmbeddedDataPath = (folderObj = null) => {
    if (!requireHostUnlock('ERP Data Folder Manager')) return;
    if (!folderObj && onOpenDataPath && authToken) {
      handleCloseHub();
      onOpenDataPath();
      return;
    }
    setSelectedErpLaunch(
      folderObj && folderObj.path
        ? { path: folderObj.path, erp: folderObj.erp || 'ALL' }
        : null
    );
    setShowDataPathModal(true);
  };

  const handleToggleErpWatcher = async () => {
    if (!requireHostUnlock('ERP Auto-Sync Watcher')) return;
    setTogglingWatcher(true);
    try {
      const nextEnabled = watcherStatus?.isEnabled === false;
      const res = await fetch('/api/dashboards/settings/bds-watcher/toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ enabled: nextEnabled })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Toggle failed');
      setWatcherStatus(json);
      toast.success(nextEnabled ? 'ERP Auto-Sync Watcher resumed' : 'ERP Auto-Sync Watcher paused');
    } catch (err) {
      toast.error(err?.message || 'Could not update watcher');
    } finally {
      setTogglingWatcher(false);
    }
  };

  const handleSyncAllFromHub = async () => {
    if (!requireHostUnlock('Multi-ERP Batch Sync')) return;
    setSyncingAllErp(true);
    const toastId = toast.loading('Syncing all configured ERP companies…');
    try {
      const res = await fetch('/api/dashboards/settings/sync-all-companies', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({ folderPath: configuredPath || '', mode: 'recent' })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json?.error || 'Batch sync failed');
      toast.success(json?.message || 'Multi-ERP batch sync completed!', { id: toastId });
      await loadErpSyncSummary();
      await refetchCompanies?.();
    } catch (err) {
      toast.error(err?.message || 'Batch sync failed', { id: toastId });
    } finally {
      setSyncingAllErp(false);
    }
  };

  const handleResetStuckSyncFromHub = async () => {
    if (!requireHostUnlock('Sync Lock Reset')) return;
    try {
      const res = await fetch('/api/dashboards/settings/sync-reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {})
        },
        body: JSON.stringify({})
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json?.error || 'Reset failed');
      toast.success(json?.message || 'Sync locks cleared');
      setSyncProgress(null);
    } catch (err) {
      toast.error(err?.message || 'Failed to clear sync locks');
    }
  };

  const openEmbeddedBackup = () => {
    if (!requireHostUnlock('Backup & Restore Vault')) return;
    setShowBackupModal(true);
  };

  const openDiagnosticsCenter = (tab = 'overview') => {
    if (!requireHostUnlock('Live Diagnostics & Terminal')) return;
    setDiagnosticsInitialTab(tab);
    setShowDiagnosticsModal(true);
  };

  if (!isOpen) return null;

  const displayHwid = hwid || license?.hwid || 'Detecting…';
  const effectiveLicenseStatus = license?.status || 'UNKNOWN';
  const dbOk = Boolean(diag?.database?.status === 'OK' || preflight?.database?.ok);

  const renderLockedGate = (title, description, buttonLabel = 'Unlock Console') => (
    <div className="stat-card" style={{ padding: '1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
      <Lock size={28} color="#f59e0b" />
      <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{title}</div>
      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', maxWidth: '460px' }}>{description}</div>
      <form
        onSubmit={handleHostUnlock}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexWrap: 'wrap',
          gap: '0.5rem',
          marginTop: '0.25rem'
        }}
      >
        <input
          type="text"
          placeholder="Username (admin)"
          value={unlockUsername}
          onChange={(e) => setUnlockUsername(e.target.value)}
          style={{
            padding: '0.44rem 0.7rem',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-secondary)',
            color: 'var(--text-primary)',
            fontSize: '0.8rem',
            width: '150px'
          }}
        />
        <input
          type="password"
          placeholder="Admin password"
          value={unlockPassword}
          onChange={(e) => setUnlockPassword(e.target.value)}
          style={{
            padding: '0.44rem 0.7rem',
            borderRadius: '8px',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-secondary)',
            color: 'var(--text-primary)',
            fontSize: '0.8rem',
            width: '180px'
          }}
        />
        <button type="submit" className="btn btn-primary" disabled={unlocking} style={{ fontSize: '0.8rem', padding: '0.46rem 0.9rem' }}>
          <Unlock size={14} /> {unlocking ? 'Verifying…' : buttonLabel}
        </button>
      </form>
    </div>
  );

  return (
    <>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(2, 6, 23, 0.74)',
          backdropFilter: 'blur(5px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '1rem'
        }}
        onClick={handleCloseHub}
      >
        <div
          style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '1140px',
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 26px 70px rgba(0,0,0,0.5)'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            flexWrap: 'wrap',
            padding: '1rem 1.35rem',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-secondary)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
              <span style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(40,120,240,0.14)',
                color: '#2878F0',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <Wrench size={19} />
              </span>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  System &amp; Developer Hub
                </h2>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                  Pre-flight diagnostics, live console &amp; Master distribution
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.28rem 0.62rem',
                  borderRadius: '999px',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  letterSpacing: '0.03em',
                  background: isMaster ? 'rgba(99,102,241,0.14)' : 'rgba(14,165,233,0.14)',
                  border: `1px solid ${isMaster ? 'rgba(99,102,241,0.35)' : 'rgba(14,165,233,0.35)'}`,
                  color: isMaster ? '#6366f1' : '#0ea5e9'
                }}
              >
                {isMaster ? 'MASTER AUTHORITY' : 'CLIENT WORKSTATION'}
              </span>
              {isHostUnlocked ? (
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.32rem 0.65rem',
                  borderRadius: '999px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  background: 'rgba(16,185,129,0.14)',
                  border: '1px solid rgba(16,185,129,0.35)',
                  color: '#10b981'
                }}>
                  <Unlock size={13} />
                  <span>Host Unlocked ({hostUser?.username || 'Admin'})</span>
                  {!authToken && (
                    <button
                      type="button"
                      onClick={handleLockHost}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'inherit',
                        cursor: 'pointer',
                        fontWeight: 700,
                        fontSize: '0.72rem',
                        textDecoration: 'underline',
                        padding: '0 0 0 0.25rem'
                      }}
                    >
                      Lock
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowUnlockForm(v => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.36rem 0.72rem',
                    borderRadius: '8px',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    background: 'rgba(245,158,11,0.14)',
                    border: '1px solid rgba(245,158,11,0.35)',
                    color: '#f59e0b',
                    cursor: 'pointer'
                  }}
                >
                  <Lock size={13} />
                  <span>Unlock Host Admin Tools</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCloseHub}
                aria-label="Close installation module"
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '5px' }}
              >
                <X size={19} />
              </button>
            </div>
          </div>

          {/* Optional Inline Host Admin Unlock Strip */}
          {showUnlockForm && !isHostUnlocked && (
            <form
              onSubmit={handleHostUnlock}
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.55rem',
                padding: '0.7rem 1.35rem',
                background: 'rgba(245, 158, 11, 0.08)',
                borderBottom: '1px solid rgba(245, 158, 11, 0.25)'
              }}
            >
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <ShieldCheck size={14} /> Host Admin Sign-In:
              </span>
              <input
                type="text"
                placeholder="Username (admin)"
                value={unlockUsername}
                onChange={(e) => setUnlockUsername(e.target.value)}
                style={{
                  padding: '0.36rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  width: '150px'
                }}
              />
              <input
                type="password"
                placeholder="Admin password"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                autoFocus
                style={{
                  padding: '0.36rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.78rem',
                  width: '180px'
                }}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={unlocking}
                style={{ padding: '0.38rem 0.85rem', fontSize: '0.76rem' }}
              >
                {unlocking ? 'Verifying…' : 'Unlock Console'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowUnlockForm(false)}
                style={{ padding: '0.38rem 0.7rem', fontSize: '0.76rem' }}
              >
                Cancel
              </button>
            </form>
          )}

          {/* Primary Module Tabs */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.55rem 1.2rem',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-primary)',
            overflowX: 'auto'
          }}>
            {BASE_DEV_TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.48rem 0.85rem',
                    borderRadius: '8px 8px 4px 4px',
                    border: 'none',
                    borderBottom: isActive ? `2.5px solid ${t.color}` : '2.5px solid transparent',
                    background: isActive ? `${t.color}18` : 'transparent',
                    color: isActive ? t.color : 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: isActive ? 700 : 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Icon size={15} />
                  <span>{t.label}</span>
                </button>
              );
            })}
            {isMaster && (
              <span style={{ width: '1px', height: '22px', background: 'var(--border-subtle)', margin: '0 0.3rem', flexShrink: 0 }} />
            )}
            {isMaster && MASTER_DEV_TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.48rem 0.85rem',
                    borderRadius: '8px 8px 4px 4px',
                    border: 'none',
                    borderBottom: isActive ? `2.5px solid ${t.color}` : '2.5px solid transparent',
                    background: isActive ? `${t.color}18` : 'transparent',
                    color: isActive ? t.color : 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: isActive ? 700 : 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Icon size={15} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Body */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '1rem 1.2rem' }}>
            {/* TAB 1: OVERVIEW & PRE-FLIGHT */}
            {activeTab === 'overview' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                {/* At-a-Glance KPI Strip */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.7rem' }}>
                  {[
                    { label: 'SQLite DB', value: loading ? 'Checking…' : (dbOk ? 'Healthy (WAL)' : 'Check Required'), color: dbOk ? '#10B981' : '#f59e0b' },
                    { label: 'App Version', value: `v${diag?.version || '1.3.4'}`, color: '#2878F0' },
                    { label: 'LAN Endpoint', value: typeof window !== 'undefined' ? window.location.host : 'localhost:3001', color: '#8B5CF6' },
                    { label: 'License Status', value: effectiveLicenseStatus, color: license?.isLicensed ? '#10B981' : '#ef4444' }
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="stat-card"
                      style={{ padding: '0.7rem 0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>{kpi.label}</div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{kpi.value}</div>
                      </div>
                      <span style={{ width: '9px', height: '9px', borderRadius: '50%', background: kpi.color, boxShadow: `0 0 8px ${kpi.color}66`, flexShrink: 0 }} />
                    </div>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '0.95rem' }}>
                {/* Runtime & Pre-Flight Card */}
                <div className="stat-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.9rem' }}>
                      <Server size={16} color="#20C5D8" /> Runtime &amp; Pre-Flight Checks
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                      {lastCheckedAt && (
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                          Checked {lastCheckedAt}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => loadChecks(true)}
                        disabled={loading}
                        style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.74rem', fontWeight: 600 }}
                      >
                        <RefreshCw size={12} /> Re-check
                      </button>
                    </div>
                  </div>

                  {checksError && (
                    <div style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', fontSize: '0.74rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <span>{checksError}</span>
                      <button type="button" onClick={() => loadChecks(true)} style={{ background: 'none', border: 'none', color: '#ef4444', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline', fontSize: '0.72rem' }}>
                        Retry
                      </button>
                    </div>
                  )}

                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      {loading ? '…' : (diag?.database?.status === 'OK' || preflight?.database?.ok) ? <CheckCircle2 size={14} color="#10B981" /> : <AlertCircle size={14} color="#f59e0b" />}
                      SQLite WAL &amp; Port 3001 ({preflight?.port3001Firewall?.ruleFound ? 'Firewall Rule OK' : 'Local / Host Active'})
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {loading ? '…' : preflight?.aceOledb?.ok ? <CheckCircle2 size={14} color="#10B981" /> : <AlertCircle size={14} color="#f59e0b" />}
                      <span>ACE OLEDB: {loading ? 'Checking…' : (preflight?.aceOledb?.ok ? `Installed (${preflight.aceOledb.versions?.[0] || 'Ready'})` : 'Not Detected')}</span>
                      {!loading && preflight?.aceOledb && !preflight.aceOledb.ok && preflight.aceOledb.downloadUrl && (
                        <a href={preflight.aceOledb.downloadUrl} target="_blank" rel="noreferrer" style={{ color: '#f59e0b', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                          Download <ExternalLink size={11} />
                        </a>
                      )}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Database size={14} color="#6366f1" />
                      <span>Configured Root Path: <strong style={{ color: 'var(--text-primary)' }}>{configuredPath || 'Not Configured'}</strong></span>
                    </span>
                  </div>
                </div>

                {/* ERP Quick Setup & License Shortcut */}
                <div className="stat-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.9rem' }}>
                    <FolderOpen size={16} color="#2878F0" /> Quick Setup &amp; Licensing
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Configure Busy `.bds`, AdvPACK / PFA 9.1, TallyPrime or Marg ERP paths and manage hardware license activation before logging into any company.
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-primary" onClick={() => setActiveTab('folders')} style={{ padding: '0.45rem 0.8rem', fontSize: '0.78rem' }}>
                      ERP Folders &amp; Scan
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        if (onOpenLicense) {
                          handleCloseHub();
                          onOpenLicense();
                        } else {
                          setActiveTab('license');
                        }
                      }}
                      style={{ padding: '0.45rem 0.8rem', fontSize: '0.78rem' }}
                    >
                      License ({effectiveLicenseStatus})
                    </button>
                  </div>
                </div>

                {/* Service & LAN Heartbeat + Support Bundle */}
                <div className="stat-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.9rem' }}>
                    <Download size={16} color="#8B5CF6" /> Service Heartbeat &amp; Support Bundle
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <span>Engine: <strong style={{ color: 'var(--text-primary)' }}>{diag?.system || 'BusySync ERP Engine'}</strong></span>
                    <span>LAN Endpoint: <code>{typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001'}</code></span>
                    <span>WhatsApp Gateway: <strong style={{ color: diag?.whatsapp?.connected ? '#10B981' : 'var(--text-primary)' }}>{diag?.whatsapp?.status || (diag?.whatsapp?.connected ? 'Connected' : 'Standby')}</strong></span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: 'auto', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-primary" onClick={handleDownloadSupportBundle} style={{ padding: '0.45rem 0.75rem', fontSize: '0.76rem' }}>
                      <Download size={13} /> Download Support Bundle
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={handleSelfRepair} disabled={repairing} style={{ padding: '0.45rem 0.75rem', fontSize: '0.76rem' }}>
                      <Wrench size={13} /> {repairing ? 'Repairing…' : 'DB Self-Repair'}
                    </button>
                  </div>
                </div>
                </div>
              </div>
            )}

            {/* TAB 2: LIVE CONSOLE & LOGS */}
            {activeTab === 'console' && (
              !isHostUnlocked ? (
                renderLockedGate(
                  'Host Admin Authentication Required',
                  'Live Terminal Console and Server Diagnostics are protected host-level utilities.',
                  'Unlock Developer Console'
                )
              ) : (
                <div className="stat-card" style={{ padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Live Terminal &amp; Remote Online Diagnostics Sentinel</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                      Stream live backend logs, manage Cloudflare/LAN server controls, and inspect error telemetry.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button type="button" className="btn btn-primary" onClick={() => openDiagnosticsCenter('logs')} style={{ fontSize: '0.78rem' }}>
                      <Terminal size={14} /> Open Live Terminal
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => openDiagnosticsCenter('overview')} style={{ fontSize: '0.78rem' }}>
                      Server Overview
                    </button>
                  </div>
                </div>
              )
            )}

            {/* TAB 3: OFFLINE INSTALLER SUITE (MASTER ONLY) */}
            {isMaster && activeTab === 'ship' && (
              !isHostUnlocked ? (
                renderLockedGate(
                  'Host Admin Authentication Required',
                  'Offline Client Installer Builds are protected Master utilities.',
                  'Unlock Master Suite'
                )
              ) : (
                <Suspense fallback={<div style={{ padding: '1.25rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Loading module…</div>}>
                  <ShippingSuiteCard />
                </Suspense>
              )
            )}

            {/* TAB 4: SOFTWARE UPDATE PATCH HUB & FLEET DISTRIBUTION (MASTER ONLY) */}
            {isMaster && activeTab === 'ota-hub' && (
              !isHostUnlocked ? (
                renderLockedGate(
                  'Host Admin Authentication Required',
                  'Software Update Patch Hub & Fleet Distribution are protected Master utilities.',
                  'Unlock Patch Hub'
                )
              ) : (
                <Suspense fallback={<div style={{ padding: '1.25rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Loading module…</div>}>
                  <OtaReleasePublisherCard />
                </Suspense>
              )
            )}

            {/* TAB 5: CLIENT LICENSE DATABASE, ANALYTICS & RENEWAL ENGINE (MASTER ONLY) */}
            {isMaster && activeTab === 'issuer' && (
              !isHostUnlocked ? (
                renderLockedGate(
                  'Host Admin Authentication Required',
                  'Client License Database, Analytics & Renewal Engine are protected Master utilities.',
                  'Unlock License Database'
                )
              ) : (
                <Suspense fallback={<div style={{ padding: '1.25rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Loading module…</div>}>
                  <ShipManagerPanel />
                </Suspense>
              )
            )}
          </div>
        </div>
      </div>

      {/* Nested Diagnostics Modal */}
      <Suspense fallback={null}>
        {showDiagnosticsModal && (
          <RemoteDiagnosticsModal
            isOpen={showDiagnosticsModal}
            hostToken={effectiveToken}
            onClose={() => setShowDiagnosticsModal(false)}
            initialTab={diagnosticsInitialTab}
          />
        )}
      </Suspense>
    </>
  );
};

export default InstallationHubModal;

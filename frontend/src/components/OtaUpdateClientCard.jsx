import React, { useState, useEffect, useCallback } from 'react';
import {
  Download, RefreshCw, CheckCircle2, AlertTriangle,
  Wifi, Sparkles, ShieldCheck, RotateCcw, Lock
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLicense } from '../contexts/LicenseContext';

const OtaUpdateClientCard = ({ embeddedInSuite = false }) => {
  const { license } = useLicense();
  const [statusIsMaster, setStatusIsMaster] = useState(false);
  const [currentVersion, setCurrentVersion] = useState('1.3.4');
  const [localIp, setLocalIp] = useState('127.0.0.1');
  const [masterUrl, setMasterUrl] = useState('');
  const [savedMasterUrl, setSavedMasterUrl] = useState('');
  const [channel, setChannel] = useState('stable');
  const [savedChannel, setSavedChannel] = useState('stable');
  const [autoCheck, setAutoCheck] = useState(true);

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState(null);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [applyProgress, setApplyProgress] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const [rollbacks, setRollbacks] = useState([]);
  const [rollingBack, setRollingBack] = useState(false);

  const isMasterHost = Boolean(license?.isMaster) && Boolean(statusIsMaster);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/ota/status', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setStatusIsMaster(Boolean(data.isMaster));
        if (data.currentVersion) setCurrentVersion(data.currentVersion);
        if (data.isMaster) {
          if (data.localIp) setLocalIp(data.localIp);
          const preferredUrl = data.config?.publicHubUrl || data.config?.masterUrl || `http://${data.localIp || 'localhost'}:3001`;
          setMasterUrl(preferredUrl);
          setSavedMasterUrl(preferredUrl);
          const ch = data.config?.channel || 'stable';
          setChannel(ch);
          setSavedChannel(ch);
          if (typeof data.config?.autoCheck === 'boolean') setAutoCheck(data.config.autoCheck);
          setRollbacks(data.availableRollbacks || []);
        } else {
          setRollbacks([]);
        }
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleSaveConfig = async () => {
    if (!isMasterHost) return;
    try {
      setSavingConfig(true);
      const cleanUrl = masterUrl.trim().replace(/\/+$/, '');
      const res = await fetch('/api/ota/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          masterUrl: cleanUrl,
          channel,
          autoCheck
        })
      });
      if (!res.ok) throw new Error('Failed to save Patch Hub configuration');
      setSavedMasterUrl(cleanUrl);
      setSavedChannel(channel);
      toast.success('Patch Hub settings saved!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCheckUpdate = async () => {
    try {
      setCheckingUpdate(true);
      setUpdateResult(null);
      const payload = isMasterHost
        ? { masterUrl: masterUrl.trim() || undefined, channel }
        : {};
      const res = await fetch('/api/ota/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setUpdateResult(data);
        if (data.updateAvailable) {
          toast.success(`New Update v${data.latestVersion} available!`);
        } else {
          toast.success('BusySync is up to date!');
        }
      } else {
        toast.error(data.error || data.message || 'Unable to check for updates');
        setUpdateResult({ error: data.error || data.message || 'Connection failed' });
      }
    } catch (err) {
      toast.error('Network error: ' + err.message);
      setUpdateResult({ error: err.message });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyUpdate = async () => {
    if (!updateResult || !updateResult.updateAvailable) return;
    try {
      setApplyingUpdate(true);
      setApplyProgress('Downloading verified update & creating database backup...');
      const payload = isMasterHost
        ? {
            masterUrl: masterUrl.trim() || undefined,
            downloadUrl: updateResult.downloadUrl,
            targetVersion: updateResult.latestVersion,
            sha256: updateResult.sha256,
            signatureEd25519: updateResult.signatureEd25519
          }
        : {};
      const res = await fetch('/api/ota/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setApplyProgress(data.skipped
          ? data.message
          : `Updated to v${data.newVersion}! Restarting BusySync services...`);
        toast.success(data.message || `Updated to v${data.newVersion}!`);
        if (!data.skipped) {
          setTimeout(() => window.location.reload(), 3500);
        } else {
          setApplyingUpdate(false);
        }
      } else {
        throw new Error(data.error || 'Update installation failed');
      }
    } catch (err) {
      setApplyProgress('');
      setApplyingUpdate(false);
      toast.error('Update failed: ' + err.message);
    }
  };

  const handleRollback = async (backupId) => {
    if (!isMasterHost) return;
    if (!window.confirm('Restore pre-patch files and database snapshot? BusySync will restart cleanly.')) return;
    try {
      setRollingBack(true);
      const res = await fetch('/api/ota/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupId })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Rollback failed');
      toast.success(data.message);
      setTimeout(() => window.location.reload(), 3500);
    } catch (err) {
      toast.error(err.message);
      setRollingBack(false);
    }
  };

  const isDirty = masterUrl.trim() !== savedMasterUrl || channel !== savedChannel;

  return (
    <div style={{
      borderRadius: 14,
      border: '1px solid var(--glass-border)',
      background: 'var(--bg-elevated)',
      overflow: 'hidden',
      boxShadow: embeddedInSuite ? 'none' : '0 4px 20px rgba(0,0,0,0.08)'
    }}>
      {/* Header */}
      <div style={{
        padding: '1.15rem 1.4rem',
        background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.08) 0%, rgba(99, 102, 241, 0.05) 100%)',
        borderBottom: '1px solid var(--glass-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.85rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            background: 'rgba(59, 130, 246, 0.15)', border: '1px solid rgba(59, 130, 246, 0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <Wifi size={20} color="#3b82f6" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Software Updates
              </h3>
              <span style={{
                fontSize: '0.72rem', fontWeight: 700, padding: '0.18rem 0.6rem', borderRadius: '999px',
                background: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.3)'
              }}>
                v{currentVersion} Active
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              {isMasterHost
                ? 'Master Patch Agent with custom Hub URL, channel selection & rollback.'
                : 'Check for official BusySync software updates and install safely with 1 click.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCheckUpdate}
          disabled={checkingUpdate || applyingUpdate}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
            padding: '0.55rem 1.15rem', borderRadius: '0.6rem', fontSize: '0.84rem', fontWeight: 700,
            background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
            color: '#fff', border: 'none', cursor: checkingUpdate || applyingUpdate ? 'wait' : 'pointer'
          }}
        >
          <RefreshCw size={14} className={checkingUpdate ? 'spin' : ''} />
          {checkingUpdate ? 'Checking for Updates…' : 'Check for Updates'}
        </button>
      </div>

      {/* Body */}
      <div style={{ padding: '1.25rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {/* Master-Only Server URL, Channel & Auto-Check Config */}
        {isMasterHost ? (
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0.85rem', alignItems: 'end', padding: '0.95rem',
            background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)', borderRadius: '0.75rem'
          }}>
            <div style={{ gridColumn: 'span 2' }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Patch Hub Server URL (HTTPS / Cloudflare Tunnel / LAN IP)
              </label>
              <input
                type="text"
                value={masterUrl}
                onChange={e => setMasterUrl(e.target.value)}
                placeholder={`http://${localIp}:3001`}
                style={{
                  width: '100%', padding: '0.5rem 0.75rem', borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)', fontSize: '0.82rem', fontFamily: 'monospace', boxSizing: 'border-box'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                Update Channel
              </label>
              <select
                value={channel}
                onChange={e => setChannel(e.target.value)}
                style={{
                  width: '100%', padding: '0.5rem 0.75rem', borderRadius: '0.5rem',
                  border: '1px solid var(--glass-border)', background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)', fontSize: '0.82rem'
                }}
              >
                <option value="stable">Stable (Recommended)</option>
                <option value="beta">Beta / Early Access</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoCheck}
                  onChange={async (e) => {
                    const val = e.target.checked;
                    setAutoCheck(val);
                    await fetch('/api/ota/config', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ autoCheck: val })
                    }).catch(() => {});
                  }}
                />
                Auto-check
              </label>

              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={savingConfig || !isDirty}
                style={{
                  padding: '0.5rem 0.9rem', borderRadius: '0.5rem', border: 'none',
                  background: isDirty ? 'var(--accent-primary)' : 'var(--bg-tertiary)',
                  color: isDirty ? '#fff' : 'var(--text-tertiary)',
                  fontSize: '0.78rem', fontWeight: 700, cursor: isDirty ? 'pointer' : 'default'
                }}
              >
                {savingConfig ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        ) : (
          !updateResult && (
            <div style={{
              padding: '0.85rem 1rem',
              borderRadius: '0.65rem',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.55rem'
            }}>
              <ShieldCheck size={16} color="#10b981" />
              <span>
                Click <strong>Check for Updates</strong> to verify if a newer official release is available. Your accounting data and license stay preserved.
              </span>
            </div>
          )
        )}

        {/* Available Update Banner */}
        {updateResult && updateResult.updateAvailable && (
          <div style={{
            padding: '1.15rem 1.3rem',
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.08) 100%)',
            border: '1.5px solid rgba(16, 185, 129, 0.35)',
            borderRadius: '0.85rem',
            display: 'flex', flexDirection: 'column', gap: '0.85rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%', background: 'rgba(16, 185, 129, 0.2)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                  <Sparkles size={18} color="#10b981" />
                </div>
                <div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span>Update v{updateResult.latestVersion} Ready</span>
                    {isMasterHost && (
                      <span style={{ fontSize: '0.68rem', padding: '0.12rem 0.45rem', borderRadius: '999px', background: 'rgba(59,130,246,0.16)', color: '#3b82f6' }}>
                        {updateResult.patchMode === 'DELTA' ? 'DELTA PATCH' : 'FULL PACKAGE'}
                      </span>
                    )}
                    {updateResult.signatureVerified ? (
                      <span style={{ fontSize: '0.68rem', padding: '0.12rem 0.45rem', borderRadius: '999px', background: 'rgba(16,185,129,0.16)', color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <ShieldCheck size={11} /> Verified Official Release
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.68rem', padding: '0.12rem 0.45rem', borderRadius: '999px', background: 'rgba(245,158,11,0.16)', color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <Lock size={11} /> SHA-256 Verified
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                    Size: {updateResult.sizeMb || '-'} MB
                    {updateResult.releaseDate ? ` • ${new Date(updateResult.releaseDate).toLocaleString()}` : ''}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleApplyUpdate}
                disabled={applyingUpdate}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.45rem',
                  padding: '0.6rem 1.2rem', borderRadius: '0.6rem', fontSize: '0.85rem', fontWeight: 700,
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: '#fff',
                  border: 'none', cursor: applyingUpdate ? 'wait' : 'pointer'
                }}
              >
                <Download size={15} />
                {applyingUpdate ? 'Installing Update…' : `Install v${updateResult.latestVersion} & Restart`}
              </button>
            </div>

            {updateResult.releaseNotes && (
              <div style={{
                padding: '0.75rem 0.9rem', background: 'rgba(0,0,0,0.15)', border: '1px solid rgba(16, 185, 129, 0.2)',
                borderRadius: '0.55rem', fontSize: '0.8rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap'
              }}>
                {updateResult.releaseNotes}
              </div>
            )}

            {applyingUpdate && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', fontWeight: 600, color: '#10b981' }}>
                <RefreshCw size={14} className="spin" /> {applyProgress || 'Installing update…'}
              </div>
            )}
          </div>
        )}

        {updateResult && !updateResult.updateAvailable && !updateResult.error && (
          <div style={{
            padding: '0.85rem 1.1rem', background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '0.7rem',
            display: 'flex', alignItems: 'center', gap: '0.65rem', color: '#10b981', fontSize: '0.83rem'
          }}>
            <CheckCircle2 size={17} />
            <div><strong>Up to date!</strong> BusySync v{currentVersion} is already on the latest official release.</div>
          </div>
        )}

        {updateResult && updateResult.error && (
          <div style={{
            padding: '0.85rem 1.1rem', background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)', borderRadius: '0.7rem',
            display: 'flex', alignItems: 'center', gap: '0.65rem', color: '#ef4444', fontSize: '0.83rem'
          }}>
            <AlertTriangle size={17} />
            <div><strong>Update Check Error:</strong> {updateResult.error}</div>
          </div>
        )}

        {/* Rollback Backups Strip (Master Only) */}
        {isMasterHost && rollbacks.length > 0 && (
          <div style={{
            padding: '0.75rem 0.95rem', borderRadius: '0.65rem', background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem'
          }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Pre-Patch Snapshot Ready:</strong>{' '}
              v{rollbacks[0].previousVersion} ({rollbacks[0].overwrittenCount} files + SQLite DB backed up)
            </div>
            <button
              type="button"
              onClick={() => handleRollback(rollbacks[0].id)}
              disabled={rollingBack}
              style={{
                padding: '0.38rem 0.8rem', borderRadius: '0.5rem',
                background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b',
                border: '1px solid rgba(245, 158, 11, 0.3)', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer',
                display: 'inline-flex', alignItems: 'center', gap: '0.35rem'
              }}
            >
              <RotateCcw size={13} /> {rollingBack ? 'Restoring…' : `Rollback to v${rollbacks[0].previousVersion}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default OtaUpdateClientCard;

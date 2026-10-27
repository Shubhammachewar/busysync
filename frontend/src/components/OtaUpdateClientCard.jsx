import React, { useState, useEffect } from 'react';
import { 
  Download, RefreshCw, CheckCircle2, AlertTriangle, Server, 
  Wifi, Sparkles, ArrowRight, ShieldCheck, Check, Copy
} from 'lucide-react';
import toast from 'react-hot-toast';

const OtaUpdateClientCard = () => {
  const [currentVersion, setCurrentVersion] = useState('1.3.1');
  const [localIp, setLocalIp] = useState('127.0.0.1');
  const [masterUrl, setMasterUrl] = useState('');
  const [savedMasterUrl, setSavedMasterUrl] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState(null);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [applyProgress, setApplyProgress] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Fetch initial status and config
  useEffect(() => {
    fetchStatus();
  }, []);

  const fetchStatus = async () => {
    try {
      const res = await fetch('/api/ota/status');
      if (res.ok) {
        const data = await res.json();
        if (data.currentVersion) setCurrentVersion(data.currentVersion);
        if (data.localIp) setLocalIp(data.localIp);
        if (data.config?.masterUrl) {
          setMasterUrl(data.config.masterUrl);
          setSavedMasterUrl(data.config.masterUrl);
        } else {
          const defaultUrl = `http://${data.localIp || 'localhost'}:3001`;
          setMasterUrl(defaultUrl);
          setSavedMasterUrl(defaultUrl);
        }
      }
    } catch (_) {}
  };

  const handleSaveMasterUrl = async () => {
    try {
      setSavingConfig(true);
      const res = await fetch('/api/ota/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterUrl: masterUrl.trim() })
      });
      if (res.ok) {
        setSavedMasterUrl(masterUrl.trim());
        toast.success('Master Server URL saved successfully!');
      } else {
        toast.error('Failed to save master URL');
      }
    } catch (err) {
      toast.error('Error saving config: ' + err.message);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCheckUpdate = async () => {
    try {
      setCheckingUpdate(true);
      setUpdateResult(null);
      const res = await fetch('/api/ota/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterUrl: masterUrl.trim() || undefined })
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setUpdateResult(data);
        if (data.updateAvailable) {
          toast.success(`🎉 New Update Available: v${data.latestVersion}!`);
        } else {
          toast.success('System is up to date! You are running the latest version.');
        }
      } else {
        toast.error('Check failed: ' + (data.error || data.message || 'Cannot reach master server'));
        setUpdateResult({ error: data.error || data.message || 'Connection failed' });
      }
    } catch (err) {
      toast.error('Network error checking update: ' + err.message);
      setUpdateResult({ error: err.message });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyUpdate = async () => {
    if (!updateResult || !updateResult.updateAvailable) return;

    try {
      setApplyingUpdate(true);
      setApplyProgress('Downloading update package from Master PC...');

      const res = await fetch('/api/ota/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          masterUrl: masterUrl.trim(),
          downloadUrl: updateResult.downloadUrl
        })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setApplyProgress('Update extracted successfully! Hot-restarting services...');
        toast.success(`BusySync updated to v${data.newVersion}! Reloading page...`);
        setTimeout(() => {
          window.location.reload();
        }, 3200);
      } else {
        setApplyProgress('');
        setApplyingUpdate(false);
        toast.error('Update failed: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      setApplyProgress('');
      setApplyingUpdate(false);
      toast.error('Failed applying update: ' + err.message);
    }
  };

  return (
    <div style={{
      borderRadius: 14,
      border: '1px solid var(--glass-border)',
      background: 'var(--bg-elevated)',
      overflow: 'hidden',
      boxShadow: '0 4px 20px rgba(0,0,0,0.05)'
    }}>
      {/* Card Header */}
      <div style={{
        padding: '1.25rem 1.5rem',
        background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.08) 0%, rgba(99, 102, 241, 0.05) 100%)',
        borderBottom: '1px solid var(--glass-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'rgba(59, 130, 246, 0.15)',
            border: '1px solid rgba(59, 130, 246, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Wifi size={22} color="#3b82f6" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Over-The-Air (OTA) Updates &amp; Master Sync
              </h3>
              <span style={{
                fontSize: '0.74rem',
                fontWeight: 700,
                padding: '0.2rem 0.65rem',
                borderRadius: '999px',
                background: 'rgba(59, 130, 246, 0.15)',
                color: '#3b82f6',
                border: '1px solid rgba(59, 130, 246, 0.3)'
              }}>
                v{currentVersion} Active
              </span>
            </div>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              1-Click wireless updates from Master PC directly to this billing client machine. No USB or manual copying needed.
            </p>
          </div>
        </div>

        {/* Check Update Button */}
        <button
          onClick={handleCheckUpdate}
          disabled={checkingUpdate || applyingUpdate}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.6rem 1.25rem',
            borderRadius: '0.65rem',
            fontSize: '0.86rem',
            fontWeight: 700,
            background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
            color: '#fff',
            border: 'none',
            cursor: checkingUpdate || applyingUpdate ? 'wait' : 'pointer',
            boxShadow: '0 4px 14px rgba(59,130,246,0.35)',
            transition: 'all 0.2s ease'
          }}
        >
          <RefreshCw size={15} className={checkingUpdate ? 'spin' : ''} />
          {checkingUpdate ? 'Connecting to Master...' : 'Check for Updates'}
        </button>
      </div>

      {/* Card Content Body */}
      <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        
        {/* Master Address Config Bar */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1rem',
          alignItems: 'center',
          padding: '1rem',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--glass-border)',
          borderRadius: '0.75rem'
        }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Master PC Network Address (IP / URL)
            </label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                value={masterUrl}
                onChange={e => setMasterUrl(e.target.value)}
                placeholder="e.g. http://192.168.1.15:3001"
                style={{
                  flex: 1,
                  padding: '0.55rem 0.85rem',
                  borderRadius: '0.55rem',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  fontSize: '0.86rem',
                  fontFamily: 'monospace'
                }}
              />
              <button
                onClick={handleSaveMasterUrl}
                disabled={savingConfig || masterUrl === savedMasterUrl}
                style={{
                  padding: '0.55rem 0.95rem',
                  borderRadius: '0.55rem',
                  background: masterUrl === savedMasterUrl ? 'var(--bg-tertiary)' : 'var(--accent-primary)',
                  color: masterUrl === savedMasterUrl ? 'var(--text-tertiary)' : '#fff',
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: masterUrl === savedMasterUrl ? 'default' : 'pointer'
                }}
              >
                {savingConfig ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>

          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <div><strong>How to find Master URL:</strong> Open <strong>Ship &amp; Client Licensing</strong> on Master PC and copy its Broadcast IP.</div>
            <div><strong>Local Client IP:</strong> <code>{localIp}</code></div>
          </div>
        </div>

        {/* Update Result Alert Banner */}
        {updateResult && updateResult.updateAvailable && (
          <div style={{
            padding: '1.25rem 1.5rem',
            background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.08) 100%)',
            border: '1.5px solid rgba(16, 185, 129, 0.35)',
            borderRadius: '0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Sparkles size={20} color="#10b981" />
                </div>
                <div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    New Release Ready: v{updateResult.latestVersion}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Published: {new Date(updateResult.releaseDate).toLocaleString()} • Size: {updateResult.sizeMb || '4.5'} MB
                  </div>
                </div>
              </div>

              <button
                onClick={handleApplyUpdate}
                disabled={applyingUpdate}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.65rem 1.35rem',
                  borderRadius: '0.65rem',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#fff',
                  border: 'none',
                  cursor: applyingUpdate ? 'wait' : 'pointer',
                  boxShadow: '0 4px 14px rgba(16,185,129,0.4)',
                  transition: 'all 0.2s ease'
                }}
              >
                <Download size={16} />
                {applyingUpdate ? 'Updating System...' : `1-Click Install v${updateResult.latestVersion}`}
              </button>
            </div>

            {/* Release Changelog */}
            {updateResult.releaseNotes && (
              <div style={{
                padding: '0.85rem 1rem',
                background: 'rgba(0,0,0,0.15)',
                border: '1px solid rgba(16, 185, 129, 0.2)',
                borderRadius: '0.6rem',
                fontSize: '0.82rem',
                color: 'var(--text-primary)'
              }}>
                <div style={{ fontWeight: 700, marginBottom: '0.25rem', color: '#10b981' }}>Release Notes &amp; Improvements:</div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{updateResult.releaseNotes}</div>
              </div>
            )}

            {applyingUpdate && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                fontSize: '0.84rem',
                fontWeight: 600,
                color: '#10b981'
              }}>
                <RefreshCw size={15} className="spin" />
                {applyProgress || 'Applying update package...'}
              </div>
            )}
          </div>
        )}

        {/* Up to date Banner */}
        {updateResult && !updateResult.updateAvailable && !updateResult.error && (
          <div style={{
            padding: '1rem 1.25rem',
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.25)',
            borderRadius: '0.75rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            color: '#10b981',
            fontSize: '0.85rem'
          }}>
            <CheckCircle2 size={18} />
            <div>
              <strong>All caught up!</strong> BusySync v{currentVersion} is currently the newest version published on the Master PC.
            </div>
          </div>
        )}

        {/* Error Banner */}
        {updateResult && updateResult.error && (
          <div style={{
            padding: '1rem 1.25rem',
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            borderRadius: '0.75rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            color: '#ef4444',
            fontSize: '0.85rem'
          }}>
            <AlertTriangle size={18} />
            <div>
              <strong>Connection Error:</strong> {updateResult.error}. Make sure Master PC has port 3001 open in Windows Firewall.
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default OtaUpdateClientCard;

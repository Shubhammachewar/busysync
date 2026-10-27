import React, { useState, useEffect } from 'react';
import { 
  Radio, UploadCloud, Download, CheckCircle2, AlertTriangle, 
  RefreshCw, Copy, Check, ShieldCheck, FileText, Server, Clock, Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';

const OtaReleasePublisherCard = () => {
  const [currentVersion, setCurrentVersion] = useState('1.3.1');
  const [localIp, setLocalIp] = useState('127.0.0.1');
  const [masterBroadcastUrl, setMasterBroadcastUrl] = useState('');
  const [latestRelease, setLatestRelease] = useState(null);
  const [history, setHistory] = useState([]);
  
  // Publish form state
  const [publishVersion, setPublishVersion] = useState('1.3.2');
  const [releaseNotes, setReleaseNotes] = useState('⚡ High-speed sync optimizations, improved WhatsApp delivery, and stability fixes.');
  const [buildFrontend, setBuildFrontend] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [addingFirewall, setAddingFirewall] = useState(false);

  useEffect(() => {
    fetchOtaStatus();
    fetchHistory();
  }, []);

  const fetchOtaStatus = async () => {
    try {
      const res = await fetch('/api/ota/status');
      if (res.ok) {
        const data = await res.json();
        if (data.currentVersion) {
          setCurrentVersion(data.currentVersion);
          // Suggest next patch version
          const parts = data.currentVersion.split('.').map(Number);
          if (parts.length === 3 && !isNaN(parts[2])) {
            setPublishVersion(`${parts[0]}.${parts[1]}.${parts[2] + 1}`);
          }
        }
        if (data.localIp) setLocalIp(data.localIp);
        if (data.masterBroadcastUrl) setMasterBroadcastUrl(data.masterBroadcastUrl);
        if (data.latestPublishedRelease) setLatestRelease(data.latestPublishedRelease);
      }
    } catch (_) {}
  };

  const fetchHistory = async () => {
    try {
      const res = await fetch('/api/ota/history');
      if (res.ok) {
        const data = await res.json();
        setHistory(data.history || []);
      }
    } catch (_) {}
  };

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(masterBroadcastUrl || `http://${localIp}:3001`);
    setCopiedUrl(true);
    toast.success('Master OTA Broadcast URL copied! Paste this in client machines.');
    setTimeout(() => setCopiedUrl(false), 2500);
  };

  const handleAllowFirewall = async () => {
    try {
      setAddingFirewall(true);
      const res = await fetch('/api/ota/allow-firewall', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Port 3001 added to Windows Firewall!');
      } else {
        toast.error(data.error || 'Failed to add firewall rule. Run BusySync as Administrator.');
      }
    } catch (err) {
      toast.error('Firewall error: ' + err.message);
    } finally {
      setAddingFirewall(false);
    }
  };

  const handlePublishRelease = async (e) => {
    if (e) e.preventDefault();
    if (!publishVersion.trim()) {
      toast.error('Please enter a target release version');
      return;
    }

    try {
      setPublishing(true);
      toast.loading('Packaging OTA Release (Frontend Dist + Backend Core)...', { id: 'ota-pub' });

      const res = await fetch('/api/ota/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: publishVersion.trim(),
          releaseNotes: releaseNotes.trim(),
          buildFrontend
        })
      });

      const data = await res.json();
      toast.dismiss('ota-pub');

      if (res.ok && data.success) {
        toast.success(`🎉 OTA Release v${publishVersion} Published Successfully! All clients can now update.`);
        setLatestRelease(data.manifest);
        fetchHistory();
        fetchOtaStatus();
      } else {
        toast.error('Publish failed: ' + (data.error || 'Unknown error'));
      }
    } catch (err) {
      toast.dismiss('ota-pub');
      toast.error('Error publishing release: ' + err.message);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div style={{
      borderRadius: '1.25rem',
      border: '1px solid var(--glass-border)',
      background: 'var(--bg-elevated)',
      padding: '1.75rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '1.5rem',
      boxShadow: '0 4px 20px rgba(0,0,0,0.06)'
    }}>
      {/* Header Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h3 style={{ margin: '0 0 0.35rem', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '1.2rem', color: 'var(--text-primary)' }}>
            <Radio size={22} color="#059669" /> Over-The-Air (OTA) Release Publisher &amp; Master Server
          </h3>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            Compile and broadcast new software updates over the local network or internet. Client billing PCs can update with 1 click.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.4rem 0.85rem',
            borderRadius: '999px',
            fontSize: '0.78rem',
            fontWeight: 700,
            background: 'rgba(16, 185, 129, 0.15)',
            color: '#10b981',
            border: '1px solid rgba(16, 185, 129, 0.3)'
          }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px #10b981' }} />
            MASTER OTA BROADCAST ACTIVE
          </span>
          <span style={{
            fontSize: '0.78rem',
            fontWeight: 700,
            padding: '0.4rem 0.85rem',
            borderRadius: '999px',
            background: 'rgba(59, 130, 246, 0.12)',
            color: '#3b82f6',
            border: '1px solid rgba(59, 130, 246, 0.25)'
          }}>
            Current Engine: v{currentVersion}
          </span>
        </div>
      </div>

      {/* Network Broadcast Address Card */}
      <div style={{
        padding: '1.25rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--glass-border)',
        borderRadius: '0.85rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem'
      }}>
        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
            MASTER BROADCAST ADDRESS FOR CLIENTS
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
            {masterBroadcastUrl || `http://${localIp}:3001`}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
            Shop counter client PCs should enter this address in <strong>Settings → System &amp; Appearance → OTA Updates</strong>.
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            onClick={handleCopyUrl}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '0.6rem',
              background: copiedUrl ? '#10b981' : 'var(--accent-primary)',
              color: '#fff',
              border: 'none',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              transition: 'all 0.2s ease'
            }}
          >
            {copiedUrl ? <Check size={14} /> : <Copy size={14} />}
            {copiedUrl ? 'Copied Master URL' : 'Copy Master URL'}
          </button>

          <button
            onClick={handleAllowFirewall}
            disabled={addingFirewall}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '0.6rem',
              background: 'rgba(56, 189, 248, 0.12)',
              color: '#0284c7',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: addingFirewall ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
            title="Adds an inbound firewall rule on Windows so counter PCs can ping master port 3001"
          >
            <ShieldCheck size={14} />
            {addingFirewall ? 'Configuring Firewall...' : 'Allow Port 3001 in Firewall'}
          </button>
        </div>
      </div>

      {/* Publish New Release Form */}
      <form onSubmit={handlePublishRelease} style={{
        padding: '1.25rem',
        background: 'var(--bg-secondary)',
        border: '1px solid var(--glass-border)',
        borderRadius: '0.85rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
      }}>
        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <UploadCloud size={18} color="#059669" /> Publish New OTA Update Package
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Target Release Version *
            </label>
            <input
              type="text"
              required
              value={publishVersion}
              onChange={e => setPublishVersion(e.target.value)}
              placeholder="e.g. 1.3.2"
              style={{
                width: '100%',
                padding: '0.6rem 0.85rem',
                borderRadius: '0.6rem',
                border: '1px solid var(--glass-border)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
                fontSize: '0.88rem',
                fontFamily: 'monospace',
                fontWeight: 700
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', paddingTop: '1.5rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.82rem', color: 'var(--text-primary)', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={buildFrontend}
                onChange={e => setBuildFrontend(e.target.checked)}
                style={{ width: '16px', height: '16px', cursor: 'pointer' }}
              />
              Re-compile frontend (`npm run build`) before bundling
            </label>
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
            Release Notes &amp; Changelog (Shown to clients upon update check)
          </label>
          <textarea
            rows="3"
            value={releaseNotes}
            onChange={e => setReleaseNotes(e.target.value)}
            placeholder="Describe new features or bug fixes in this release..."
            style={{
              width: '100%',
              padding: '0.6rem 0.85rem',
              borderRadius: '0.6rem',
              border: '1px solid var(--glass-border)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
              resize: 'vertical',
              boxSizing: 'border-box'
            }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.25rem' }}>
          <button
            type="submit"
            disabled={publishing}
            style={{
              background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
              border: 'none',
              borderRadius: '0.65rem',
              padding: '0.65rem 1.45rem',
              color: '#fff',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: publishing ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              boxShadow: '0 4px 14px rgba(5,150,105,0.4)',
              transition: 'all 0.2s ease'
            }}
          >
            <UploadCloud size={16} />
            {publishing ? 'Compiling & Packaging Release...' : `🚀 Compile & Publish OTA v${publishVersion}`}
          </button>
        </div>
      </form>

      {/* Currently Active Published Release Card */}
      {latestRelease && (
        <div style={{
          padding: '1.25rem',
          background: 'rgba(16, 185, 129, 0.08)',
          border: '1.5px solid rgba(16, 185, 129, 0.3)',
          borderRadius: '0.85rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div>
            <div style={{ fontSize: '0.78rem', color: '#10b981', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '0.2rem' }}>
              Currently Active Published Release:
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span>v{latestRelease.version}</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                ({latestRelease.sizeMb} MB) • Released {new Date(latestRelease.releaseDate).toLocaleString()}
              </span>
            </div>
            {latestRelease.releaseNotes && (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                {latestRelease.releaseNotes}
              </div>
            )}
          </div>

          <a
            href={latestRelease.downloadUrl || '/api/ota/download'}
            download={`BusySync_OTA_v${latestRelease.version}.zip`}
            style={{
              padding: '0.6rem 1.15rem',
              borderRadius: '0.6rem',
              background: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              color: '#10b981',
              fontWeight: 700,
              fontSize: '0.84rem',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem'
            }}
          >
            <Download size={15} /> Download Package (.zip)
          </a>
        </div>
      )}

      {/* Release History Log */}
      {history.length > 0 && (
        <div>
          <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.92rem', color: 'var(--text-primary)' }}>
            Published OTA Releases History
          </h4>
          <div style={{ overflowX: 'auto', border: '1px solid var(--glass-border)', borderRadius: '0.75rem' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)', textAlign: 'left' }}>
                  <th style={{ padding: '0.65rem 0.95rem' }}>Version</th>
                  <th style={{ padding: '0.65rem 0.95rem' }}>Release Date</th>
                  <th style={{ padding: '0.65rem 0.95rem' }}>Package Size</th>
                  <th style={{ padding: '0.65rem 0.95rem' }}>Notes</th>
                  <th style={{ padding: '0.65rem 0.95rem', textAlign: 'center' }}>Package</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                    <td style={{ padding: '0.65rem 0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>v{h.version}</td>
                    <td style={{ padding: '0.65rem 0.95rem', color: 'var(--text-secondary)' }}>{new Date(h.releaseDate).toLocaleDateString()}</td>
                    <td style={{ padding: '0.65rem 0.95rem', color: 'var(--text-secondary)' }}>{h.sizeMb || '-'} MB</td>
                    <td style={{ padding: '0.65rem 0.95rem', color: 'var(--text-secondary)', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.releaseNotes}</td>
                    <td style={{ padding: '0.65rem 0.95rem', textAlign: 'center' }}>
                      <a
                        href={h.downloadUrl || '/api/ota/download'}
                        download={`BusySync_OTA_v${h.version}.zip`}
                        style={{ color: '#059669', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                      >
                        <Download size={13} /> .zip
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default OtaReleasePublisherCard;

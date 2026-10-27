import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  Package, Search, HardDrive, Wifi, Smartphone, Shield, Download, 
  Upload, RefreshCw, CheckCircle2, AlertTriangle, Copy, Check, 
  Server, MessageSquare, Terminal, Power, ExternalLink, Cpu, 
  Database, ShieldCheck, FileText, ChevronRight, Play, Wrench,
  Sparkles, Activity, Layers, ArrowRight, Laptop, Share2, FileCode, CheckCircle, Clock, Zap,
  Printer, Stethoscope, QrCode, X
} from 'lucide-react';
import QRCode from 'react-qr-code';
import { useLicense } from '../contexts/LicenseContext';

const ShippingSuiteCard = () => {
  const { license, hwid } = useLicense();
  const isMaster = !!license?.isMaster;

  // Active Sub-Tab matching requested items:
  // 'autodetect' (#38bdf8) | 'mobile_lan' (#10b981) | 'service' (#a855f7) | 'diagnostics' (#f59e0b) | 'migration' (#06b6d4) | 'builder' (#ec4899)
  const [subTab, setSubTab] = useState('autodetect');

  // 1. Auto-Detect Busy ERP State
  const [scanningDrives, setScanningDrives] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [applyingPath, setApplyingPath] = useState(false);
  const [activeConnectedPath, setActiveConnectedPath] = useState('');

  // 2. Shipping & LAN Status
  const [shippingInfo, setShippingInfo] = useState({
    localIp: '127.0.0.1',
    lanUrl: 'http://127.0.0.1:3001',
    port: 3001,
    autoStartConfigured: false,
    windowsServiceInstalled: false,
    windowsServiceState: 'STOPPED',
    hasBundledNode: false
  });
  const [loadingShippingInfo, setLoadingShippingInfo] = useState(false);
  const [copiedLanUrl, setCopiedLanUrl] = useState(false);
  const [copiedHwid, setCopiedHwid] = useState(false);
  const [configuringFirewall, setConfiguringFirewall] = useState(false);
  const [togglingAutostart, setTogglingAutostart] = useState(false);

  // 3. Diagnostics & Remote Support State
  const [loadingDiag, setLoadingDiag] = useState(false);
  const [diagData, setDiagData] = useState(null);

  // 4. Migration State
  const [importingMigration, setImportingMigration] = useState(false);
  const [migrationJsonInput, setMigrationJsonInput] = useState('');
  const [showImportBox, setShowImportBox] = useState(false);

  // 5. Installer Builder State
  const [clientNameInput, setClientNameInput] = useState('Krushak Agro Traders');
  const [buildingExe, setBuildingExe] = useState(false);
  const [exeResult, setExeResult] = useState(null);

  // 6. 1-Click Express Deploy All & LAN Doctor State
  const [runningExpressDeploy, setRunningExpressDeploy] = useState(false);
  const [expressDeployResult, setExpressDeployResult] = useState(null);
  const [showExpressModal, setShowExpressModal] = useState(false);
  const [runningLanDoctor, setRunningLanDoctor] = useState(false);
  const [lanDoctorData, setLanDoctorData] = useState(null);
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [showPrintQrModal, setShowPrintQrModal] = useState(false);

  // 7. Deployment Toolkit State (Port Scanner, WhatsApp Driver, Cloud Backup & SSL)
  const [scanningPorts, setScanningPorts] = useState(false);
  const [portScanData, setPortScanData] = useState(null);
  const [cleaningWaDriver, setCleaningWaDriver] = useState(false);
  const [waDriverResult, setWaDriverResult] = useState(null);
  const [cloudBackupConfig, setCloudBackupConfig] = useState({
    enabled: false,
    provider: 'WEBHOOK',
    webhookUrl: '',
    autoSyncOnDailyClosing: true
  });
  const [savingCloudBackup, setSavingCloudBackup] = useState(false);
  const [testingCloudBackup, setTestingCloudBackup] = useState(false);
  const [cloudTestResult, setCloudTestResult] = useState(null);
  const [sslData, setSslData] = useState(null);
  const [generatingSsl, setGeneratingSsl] = useState(false);

  // 8. Auto-Updater & Software Releases State
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateManifestUrl, setUpdateManifestUrl] = useState('');
  const [updateStatus, setUpdateStatus] = useState(null);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [updateApplyResult, setUpdateApplyResult] = useState(null);

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateApplyResult(null);
    try {
      const res = await fetch(`${getApiBase()}/api/system/update/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ updateUrl: updateManifestUrl.trim() || undefined })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to check update server');
      setUpdateStatus(data);
      if (data.updateAvailable) {
        toast.success(`New update available: v${data.latestVersion}!`);
      } else {
        toast.success('Your BusySync system is on the latest version!');
      }
    } catch (err) {
      toast.error('Update check failed: ' + err.message);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyUpdate = async () => {
    if (!updateStatus?.patchUrl && !updateStatus?.latestVersion) {
      toast.error('No update patch available to install');
      return;
    }
    setApplyingUpdate(true);
    try {
      const res = await fetch(`${getApiBase()}/api/system/update/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          patchUrl: updateStatus.patchUrl,
          targetVersion: updateStatus.latestVersion,
          sha256: updateStatus.sha256
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Update failed');
      setUpdateApplyResult(data);
      toast.success(data.message || 'Update applied successfully! Services restarting...');
      setTimeout(() => {
        window.location.reload();
      }, 3500);
    } catch (err) {
      toast.error('Update installation failed: ' + err.message);
    } finally {
      setApplyingUpdate(false);
    }
  };

  const handleScanPorts = async () => {
    setScanningPorts(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping/port-doctor`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Port scan failed');
      setPortScanData(data);
      toast.success('Port scan complete!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setScanningPorts(false);
    }
  };

  const handleCleanWaDriver = async () => {
    setCleaningWaDriver(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping/clean-whatsapp-driver`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to clean WhatsApp driver');
      setWaDriverResult(data);
      toast.success(data.message || 'WhatsApp Chromium driver locks refreshed!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCleaningWaDriver(false);
    }
  };

  const handleFetchCloudBackup = async () => {
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping/cloud-backup-config`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        if (data.config) setCloudBackupConfig(data.config);
      }
    } catch (_) {}
  };

  const handleSaveCloudBackup = async () => {
    setSavingCloudBackup(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping/cloud-backup-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify(cloudBackupConfig)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save cloud backup');
      toast.success('Cloud backup settings saved!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingCloudBackup(false);
    }
  };

  const handleTestCloudBackup = async () => {
    setTestingCloudBackup(true);
    setCloudTestResult(null);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping/cloud-backup-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cloud backup test failed');
      setCloudTestResult(data);
      toast.success(data.message || 'Backup snapshot verified!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTestingCloudBackup(false);
    }
  };

  const handleFetchSsl = async () => {
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping/ssl-status`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setSslData(data);
      }
    } catch (_) {}
  };

  const handleGenerateSsl = async () => {
    setGeneratingSsl(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping/ssl-generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'SSL generation failed');
      toast.success(data.message || 'LAN SSL Configuration initialized!');
      await handleFetchSsl();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setGeneratingSsl(false);
    }
  };

  const handleRunExpressDeploy = async () => {
    setRunningExpressDeploy(true);
    setShowExpressModal(true);
    setExpressDeployResult(null);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping/express-deploy`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Express deployment failed');
      setExpressDeployResult(data);
      toast.success('Express Deployment Complete! All services armed.');
      await fetchShippingStatus();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRunningExpressDeploy(false);
    }
  };

  const handleRunLanDoctor = async () => {
    setRunningLanDoctor(true);
    setShowDoctorModal(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping/lan-doctor`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to run LAN doctor');
      setLanDoctorData(data);
      toast.success(`LAN Diagnostics complete! Score: ${data.score}/100`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRunningLanDoctor(false);
    }
  };

  const getApiBase = () => {
    const host = window.location.hostname || 'localhost';
    const port = window.location.port === '5173' ? '3001' : window.location.port || '3001';
    return `http://${host}:${port}`;
  };

  const getAuthHeaders = () => {
    const token = localStorage.getItem('busysync_token') || sessionStorage.getItem('busysync_token');
    return token ? { 'Authorization': `Bearer ${token}` } : {};
  };

  // Fetch Shipping Status on mount
  const fetchShippingStatus = async () => {
    setLoadingShippingInfo(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/shipping-status`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setShippingInfo(data);
      }
    } catch (err) {
      console.error('Failed to load shipping status:', err);
    } finally {
      setLoadingShippingInfo(false);
    }
  };

  useEffect(() => {
    fetchShippingStatus();
    handleFetchCloudBackup();
    handleFetchSsl();
  }, []);

  // 1. Auto-Detect Busy ERP Paths
  const handleAutoDetectBusy = async () => {
    setScanningDrives(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/auto-detect-busy`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error('Auto-detect scan failed');
      const data = await res.json();
      setScanResult(data);
      if (data.found) {
        toast.success(`Found ${data.candidates.length} Busy ERP database directory candidates!`);
        if (data.bestMatch?.folderPath) {
          setActiveConnectedPath(data.bestMatch.folderPath);
        }
      } else {
        toast.error('No Busy ERP data directories automatically detected on local drives.');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setScanningDrives(false);
    }
  };

  const handleApplyDetectedPath = async (folderPath, companyCode) => {
    setApplyingPath(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/auto-detect-busy/apply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ folderPath, companyCode })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to apply path');
      setActiveConnectedPath(folderPath);
      toast.success(data.message || 'Busy ERP data path applied successfully!');
      window.dispatchEvent(new CustomEvent('busysync:path-updated', { detail: { folderPath, companyCode } }));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setApplyingPath(false);
    }
  };

  // 2. Firewall Port 3001 Configuration
  const handleConfigureFirewall = async () => {
    setConfiguringFirewall(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/firewall/configure`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Firewall configuration failed');
      toast.success(data.message || 'Firewall Port 3001 configured!');
      fetchShippingStatus();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setConfiguringFirewall(false);
    }
  };

  // 3. Auto-start Toggle
  const handleToggleAutostart = async (enable) => {
    setTogglingAutostart(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/autostart/toggle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ enable })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to toggle auto-start');
      toast.success(data.message);
      setShippingInfo(prev => ({ ...prev, autoStartConfigured: !!data.enabled }));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTogglingAutostart(false);
    }
  };

  // 4. Remote Support Diagnostic
  const handleLoadDiagnostics = async () => {
    setLoadingDiag(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/support-bundle/export`, {
        headers: getAuthHeaders()
      });
      if (!res.ok) throw new Error('Failed to generate diagnostic report');
      const data = await res.json();
      setDiagData(data.diagnostic);
      toast.success('Diagnostic health snapshot generated successfully!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingDiag(false);
    }
  };

  const handleDownloadDiagnostic = () => {
    window.open(`${getApiBase()}/api/dashboards/settings/support-bundle/export?download=true`, '_blank');
  };

  const handleWhatsAppSupportAlert = () => {
    const machine = hwid || 'Unknown-Machine';
    const client = license?.clientName || 'BusySync User';
    const text = encodeURIComponent(
      `Hello BusySync Support,\n\nI need technical assistance for BusySync ERP.\n• Client: ${client}\n• HWID: ${machine}\n• Version: v1.3.1\n• Status: ${license?.status || 'Active'}\n\nPlease help me inspect my installation.`
    );
    window.open(`https://wa.me/919637383213?text=${text}`, '_blank');
  };

  // 5. Migration Export & Import
  const handleExportMigration = () => {
    window.open(`${getApiBase()}/api/dashboards/settings/migration/export`, '_blank');
  };

  const handleImportMigration = async () => {
    if (!migrationJsonInput.trim()) {
      toast.error('Please paste valid .busysync migration package JSON');
      return;
    }
    setImportingMigration(true);
    try {
      const res = await fetch(`${getApiBase()}/api/dashboards/settings/migration/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ packageData: migrationJsonInput })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to import migration package');
      toast.success(data.message || 'System settings restored successfully!');
      setShowImportBox(false);
      setMigrationJsonInput('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setImportingMigration(false);
    }
  };

  // 6. Build Standalone Installer Executable (.exe)
  const handleBuildSetupExe = async () => {
    setBuildingExe(true);
    setExeResult(null);
    try {
      const res = await fetch(`${getApiBase()}/api/license/build-installer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({
          clientName: clientNameInput.trim() || 'General',
          targetHwid: effectiveHwid
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Installer compilation failed');
      setExeResult(data);
      toast.success(`Installer Built: ${data.fileName} (${data.fileSizeMb} MB)!`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBuildingExe(false);
    }
  };

  const effectiveHwid = hwid || shippingInfo.hwid || 'BS-MACH-PENDING';

  // Tab definitions matching user's requested palette and names:
  const tabs = [
    { 
      id: 'autodetect', 
      label: 'Busy ERP Auto-Discovery', 
      icon: <Search size={16} />, 
      color: '#38bdf8', 
      activeGradient: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
      shadow: '0 4px 14px rgba(56, 189, 248, 0.35)'
    },
    { 
      id: 'mobile_lan', 
      label: 'Multi-User LAN & Mobile Access', 
      icon: <Wifi size={16} />, 
      color: '#10b981', 
      activeGradient: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
      shadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
    },
    { 
      id: 'service', 
      label: '24/7 Windows Background Service', 
      icon: <Server size={16} />, 
      color: '#a855f7', 
      activeGradient: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
      shadow: '0 4px 14px rgba(168, 85, 247, 0.35)'
    },
    { 
      id: 'diagnostics', 
      label: 'Remote Support & Diagnostics', 
      icon: <Wrench size={16} />, 
      color: '#f59e0b', 
      activeGradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
      shadow: '0 4px 14px rgba(245, 158, 11, 0.35)'
    },
    { 
      id: 'migration', 
      label: 'Disaster Recovery & Migration', 
      icon: <HardDrive size={16} />, 
      color: '#06b6d4', 
      activeGradient: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
      shadow: '0 4px 14px rgba(6, 182, 212, 0.35)'
    },
    { 
      id: 'toolkit', 
      label: 'Deployment Toolkit (Port, SSL & Cloud)', 
      icon: <ShieldCheck size={16} />, 
      color: '#14b8a6', 
      activeGradient: 'linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)',
      shadow: '0 4px 14px rgba(20, 184, 166, 0.35)'
    },
    { 
      id: 'autoupdate', 
      label: 'Silent Auto-Updater & Releases', 
      icon: <Sparkles size={16} />, 
      color: '#6366f1', 
      activeGradient: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
      shadow: '0 4px 14px rgba(99, 102, 241, 0.35)'
    },
    ...(isMaster ? [{ 
      id: 'builder', 
      label: 'Standalone .EXE Builder', 
      icon: <Package size={16} />, 
      color: '#ec4899', 
      activeGradient: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
      shadow: '0 4px 14px rgba(236, 72, 153, 0.35)'
    }] : [])
  ];

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      
      {/* ─── 🚀 1-CLICK EXPRESS DEPLOY ALL WIZARD HERO CARD ─── */}
      <div className="content-card" style={{
        padding: '1.5rem 1.75rem',
        background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.08) 0%, rgba(16, 185, 129, 0.08) 50%, rgba(168, 85, 247, 0.08) 100%)',
        border: '1px solid rgba(16, 185, 129, 0.35)',
        borderRadius: '1.25rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1.25rem',
        boxShadow: '0 8px 32px rgba(16, 185, 129, 0.08)'
      }}>
        <div style={{ flex: 1, minWidth: '280px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.25rem 0.65rem', borderRadius: '999px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            <Zap size={13} /> Zero-Touch Installation Wizard
          </div>
          <h2 style={{ margin: '0 0 0.35rem', fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            ⚡ 1-Click Express Deploy All
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5, maxWidth: '640px' }}>
            Instantly auto-detects Busy ERP databases, configures Windows Firewall Port 3001, registers the 24/7 background Windows watchdog, and enables multi-user Wi-Fi billing access for mobile phones &amp; staff PCs.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          {/* Main Action: 1-Click Express Deploy */}
          <button
            onClick={handleRunExpressDeploy}
            disabled={runningExpressDeploy}
            type="button"
            style={{
              padding: '0.75rem 1.35rem',
              borderRadius: '0.75rem',
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              border: 'none',
              color: '#ffffff',
              fontSize: '0.9rem',
              fontWeight: 800,
              cursor: runningExpressDeploy ? 'not-allowed' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.55rem',
              boxShadow: '0 4px 18px rgba(16, 185, 129, 0.4)',
              transition: 'all 0.2s ease'
            }}
          >
            {runningExpressDeploy ? (
              <><RefreshCw size={17} className="spin" /> Deploying Services…</>
            ) : (
              <><Play size={17} /> Run Express Deploy All</>
            )}
          </button>

          {/* Action 2: LAN Doctor */}
          <button
            onClick={handleRunLanDoctor}
            disabled={runningLanDoctor}
            type="button"
            style={{
              padding: '0.75rem 1.15rem',
              borderRadius: '0.75rem',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--glass-border)',
              color: 'var(--text-primary)',
              fontSize: '0.86rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              transition: 'all 0.2s ease'
            }}
          >
            <Stethoscope size={16} color="#38bdf8" />
            {runningLanDoctor ? 'Diagnosing…' : 'LAN Doctor Checkup'}
          </button>

          {/* Action 3: Print Mobile Pass */}
          <button
            onClick={() => setShowPrintQrModal(true)}
            type="button"
            style={{
              padding: '0.75rem 1.15rem',
              borderRadius: '0.75rem',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--glass-border)',
              color: 'var(--text-primary)',
              fontSize: '0.86rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              transition: 'all 0.2s ease'
            }}
          >
            <Printer size={16} color="#a855f7" />
            Print Mobile QR Pass
          </button>
        </div>
      </div>

      {/* ─── SYSTEM UI KPI TELEMETRY STRIP ─── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '1rem'
      }}>
        {/* KPI 1: LAN Access */}
        <div className="content-card" style={{
          padding: '1.15rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '0.85rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.4rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Multi-User LAN Access
            </span>
            <div style={{ width: 28, height: 28, borderRadius: '0.5rem', background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Wifi size={15} />
            </div>
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
            {shippingInfo.localIp}:{shippingInfo.port}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#38bdf8', display: 'inline-block' }} />
            Ready for local Wi-Fi phones
          </div>
        </div>

        {/* KPI 2: Windows Firewall */}
        <div className="content-card" style={{
          padding: '1.15rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '0.85rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.4rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Windows Firewall
            </span>
            <div style={{ width: 28, height: 28, borderRadius: '0.5rem', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShieldCheck size={15} />
            </div>
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#10b981' }}>
            Port 3001 Allowed
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            Inbound LAN traffic allowed
          </div>
        </div>

        {/* KPI 3: Background Service */}
        <div className="content-card" style={{
          padding: '1.15rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '0.85rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.4rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Windows Auto-Start
            </span>
            <div style={{
              width: 28, height: 28, borderRadius: '0.5rem',
              background: shippingInfo.autoStartConfigured ? 'rgba(168, 85, 247, 0.15)' : 'rgba(234, 179, 8, 0.15)',
              color: shippingInfo.autoStartConfigured ? '#a855f7' : '#facc15',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Server size={15} />
            </div>
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: shippingInfo.autoStartConfigured ? '#a855f7' : '#facc15' }}>
            {shippingInfo.autoStartConfigured ? 'Auto-Start Armed' : 'Manual Launch'}
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            {shippingInfo.autoStartConfigured ? 'Watchdog starts with Windows' : 'Click to enable auto-start'}
          </div>
        </div>

        {/* KPI 4: Machine HWID */}
        <div className="content-card" style={{
          padding: '1.15rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '0.85rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.4rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Machine HWID
            </span>
            <button
              onClick={() => {
                navigator.clipboard.writeText(effectiveHwid);
                setCopiedHwid(true);
                toast.success('Machine HWID copied');
                setTimeout(() => setCopiedHwid(false), 2000);
              }}
              style={{
                background: 'none', border: 'none', color: 'var(--text-secondary)',
                cursor: 'pointer', padding: 0
              }}
              title="Copy HWID"
            >
              {copiedHwid ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
            </button>
          </div>
          <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {effectiveHwid}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#10b981' }}>
            Hardware cryptographic lock
          </div>
        </div>
      </div>

      {/* ─── SYSTEM UI TAB NAVIGATION BAR ─── */}
      <div style={{
        display: 'flex',
        gap: '0.5rem',
        borderBottom: '1px solid var(--border-subtle)',
        paddingBottom: '0.85rem',
        flexWrap: 'wrap'
      }}>
        {tabs.map(tab => {
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              style={{
                padding: '0.6rem 1.15rem',
                borderRadius: '0.65rem',
                fontSize: '0.86rem',
                fontWeight: isActive ? 700 : 500,
                color: isActive ? '#ffffff' : 'var(--text-secondary)',
                background: isActive ? tab.activeGradient : 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                transition: 'all 0.2s ease',
                boxShadow: isActive ? tab.shadow : 'none'
              }}
            >
              <span style={{ color: isActive ? '#ffffff' : tab.color, display: 'inline-flex', alignItems: 'center' }}>
                {tab.icon}
              </span>
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ─── TAB 1: 🔍 BUSY ERP AUTO-DISCOVERY (#38bdf8 Sky Blue) ─── */}
      {subTab === 'autodetect' && (
        <div className="content-card" style={{
          width: '100%',
          padding: '1.75rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1.25rem',
          boxSizing: 'border-box'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 className="content-card-title" style={{ margin: '0 0 0.3rem 0', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '1.2rem', color: 'var(--text-primary)' }}>
                <Search size={22} color="#38bdf8" /> Busy ERP Auto-Discovery
              </h2>
              <p style={{ margin: 0, color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
                Automatically scan all hard drives (C:, D:, E:) and network shares to discover active <code>BUSYWIN\DATA</code> or <code>COMP*.BDS</code> company folders without manual browsing.
              </p>
            </div>

            <button
              onClick={handleAutoDetectBusy}
              disabled={scanningDrives}
              style={{
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                border: 'none',
                borderRadius: '0.65rem',
                padding: '0.6rem 1.25rem',
                color: '#ffffff',
                fontSize: '0.88rem',
                fontWeight: 600,
                cursor: scanningDrives ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                boxShadow: '0 4px 14px rgba(56, 189, 248, 0.35)'
              }}
            >
              <RefreshCw size={16} className={scanningDrives ? 'spin' : ''} />
              {scanningDrives ? 'Scanning Drives…' : '🔍 Scan All Drives for Busy Data'}
            </button>
          </div>

          {/* Results Display */}
          {scanResult && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                {scanResult.candidates?.length ? `Detected Busy Data Locations (${scanResult.candidates.length}):` : 'No Busy ERP database folders found automatically.'}
              </div>

              {scanResult.candidates?.map((cand, idx) => {
                const isCurrentActive = activeConnectedPath === cand.folderPath;
                return (
                  <div
                    key={idx}
                    style={{
                      padding: '1.15rem',
                      background: 'var(--bg-secondary)',
                      border: isCurrentActive ? '2px solid #10b981' : '1px solid var(--glass-border)',
                      borderRadius: '0.85rem',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '1rem'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                        <strong style={{ fontSize: '0.96rem', color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                          {cand.folderPath}
                        </strong>
                        <span style={{
                          background: cand.confidence === 'HIGH' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(234, 179, 8, 0.15)',
                          color: cand.confidence === 'HIGH' ? '#10b981' : '#facc15',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '0.15rem 0.5rem',
                          borderRadius: '999px'
                        }}>
                          {cand.confidence} MATCH
                        </span>
                        {isCurrentActive && (
                          <span style={{
                            background: '#10b981',
                            color: '#ffffff',
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px'
                          }}>
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        Companies: <strong style={{ color: 'var(--text-primary)' }}>{cand.companyCount}</strong> | BDS Files: <strong style={{ color: '#38bdf8' }}>{cand.totalBdsFiles}</strong>
                        {cand.companies && cand.companies.length > 0 && (
                          <span style={{ marginLeft: '0.5rem' }}>
                            ({cand.companies.map(c => c.companyCode).join(', ')})
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleApplyDetectedPath(cand.folderPath, cand.companies?.[0]?.companyCode)}
                      disabled={applyingPath || isCurrentActive}
                      style={{
                        padding: '0.55rem 1.15rem',
                        borderRadius: '0.55rem',
                        border: 'none',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: (applyingPath || isCurrentActive) ? 'default' : 'pointer',
                        background: isCurrentActive ? 'rgba(16, 185, 129, 0.15)' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        color: isCurrentActive ? '#10b981' : '#ffffff',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        boxShadow: isCurrentActive ? 'none' : '0 4px 12px rgba(16, 185, 129, 0.3)'
                      }}
                    >
                      {isCurrentActive ? (
                        <><CheckCircle2 size={15} /> Currently Connected &amp; Synced</>
                      ) : (
                        <><Zap size={15} /> Connect &amp; Apply Path</>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 2: 📶 MULTI-USER LAN & MOBILE ACCESS (#10b981 Emerald) ─── */}
      {subTab === 'mobile_lan' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
          {/* Card 1: QR Code & Mobile Connection */}
          <div className="content-card" style={{
            padding: '1.75rem',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Smartphone size={22} color="#10b981" />
              <h2 className="content-card-title" style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>
                Mobile &amp; Secondary Billing Access
              </h2>
            </div>
            <p style={{ margin: 0, color: 'var(--text-tertiary)', fontSize: '0.82rem', maxWidth: 300 }}>
              Scan with your phone or tablet camera while on the shop Wi-Fi network to open BusySync instantly.
            </p>

            <div style={{
              padding: '0.85rem',
              background: '#ffffff',
              borderRadius: '0.85rem',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
              display: 'inline-flex'
            }}>
              <QRCode value={shippingInfo.lanUrl || 'http://localhost:3001'} size={160} />
            </div>

            <div style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '0.55rem',
              padding: '0.55rem 0.85rem'
            }}>
              <code style={{ fontSize: '0.86rem', color: '#10b981', fontWeight: 700 }}>
                {shippingInfo.lanUrl}
              </code>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(shippingInfo.lanUrl);
                  setCopiedLanUrl(true);
                  toast.success('LAN URL copied');
                  setTimeout(() => setCopiedLanUrl(false), 2000);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  fontSize: '0.78rem',
                  fontWeight: 600
                }}
              >
                {copiedLanUrl ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                {copiedLanUrl ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {/* Card 2: Windows Firewall Configurator */}
          <div className="content-card" style={{
            padding: '1.75rem',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '1.25rem'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
                <ShieldCheck size={22} color="#10b981" />
                <h2 className="content-card-title" style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>
                  Windows Firewall LAN Permissions
                </h2>
              </div>
              <p style={{ margin: '0 0 1.25rem', color: 'var(--text-tertiary)', fontSize: '0.84rem', lineHeight: 1.5 }}>
                Allows secondary counter PCs or staff phones on the Wi-Fi router to access the BusySync server on <strong>TCP Port 3001</strong>.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.65rem 0.85rem', background: 'var(--bg-secondary)', borderRadius: '0.55rem', fontSize: '0.84rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Server Local IP:</span>
                  <strong style={{ color: 'var(--text-primary)', fontFamily: 'monospace' }}>{shippingInfo.localIp}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.65rem 0.85rem', background: 'var(--bg-secondary)', borderRadius: '0.55rem', fontSize: '0.84rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Port / Protocol:</span>
                  <strong style={{ color: '#10b981', fontFamily: 'monospace' }}>{shippingInfo.port} / TCP</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.65rem 0.85rem', background: 'var(--bg-secondary)', borderRadius: '0.55rem', fontSize: '0.84rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Firewall Rule Status:</span>
                  <span style={{ color: '#10b981', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <CheckCircle2 size={14} /> Active &amp; Allowed
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={handleConfigureFirewall}
              disabled={configuringFirewall}
              style={{
                width: '100%',
                padding: '0.65rem',
                borderRadius: '0.65rem',
                border: 'none',
                fontWeight: 700,
                fontSize: '0.88rem',
                cursor: configuringFirewall ? 'not-allowed' : 'pointer',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
              }}
            >
              <ShieldCheck size={18} />
              {configuringFirewall ? 'Configuring Firewall…' : 'Configure Windows Firewall (1-Click)'}
            </button>
          </div>
        </div>
      )}

      {/* ─── TAB 3: ⚙️ 24/7 WINDOWS BACKGROUND SERVICE (#a855f7 Purple) ─── */}
      {subTab === 'service' && (
        <div className="content-card" style={{
          width: '100%',
          padding: '1.75rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1.25rem',
          boxSizing: 'border-box'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
            <Server size={22} color="#a855f7" />
            <h2 className="content-card-title" style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-primary)' }}>
              24/7 Windows Background Service &amp; Auto-Start
            </h2>
          </div>
          <p style={{ margin: '0 0 1.5rem', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
            Keeps the 2-Way WhatsApp Interactive Bot, real-time file watcher, and sync engine running silently 24/7 even after browser tabs are closed or when the PC reboots.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
            {/* Control 1: Windows Boot Auto-Start */}
            <div style={{
              padding: '1.25rem',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '0.85rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '1rem'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: '0.96rem', color: 'var(--text-primary)' }}>
                    Windows Boot Auto-Start
                  </strong>
                  <span style={{
                    background: shippingInfo.autoStartConfigured ? 'rgba(168, 85, 247, 0.15)' : 'rgba(234, 179, 8, 0.15)',
                    color: shippingInfo.autoStartConfigured ? '#a855f7' : '#facc15',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.2rem 0.55rem',
                    borderRadius: '999px'
                  }}>
                    {shippingInfo.autoStartConfigured ? 'ENABLED' : 'DISABLED'}
                  </span>
                </div>
                <p style={{ margin: '0.5rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  Configures <code>start_hidden.vbs</code> into Windows Startup folder so services launch automatically in the background.
                </p>
              </div>

              <button
                onClick={() => handleToggleAutostart(!shippingInfo.autoStartConfigured)}
                disabled={togglingAutostart}
                style={{
                  padding: '0.65rem 1rem',
                  borderRadius: '0.55rem',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  background: shippingInfo.autoStartConfigured
                    ? 'rgba(239, 68, 68, 0.2)'
                    : 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
                  color: shippingInfo.autoStartConfigured ? '#f87171' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  boxShadow: shippingInfo.autoStartConfigured ? 'none' : '0 4px 14px rgba(168, 85, 247, 0.35)'
                }}
              >
                <Power size={16} />
                {shippingInfo.autoStartConfigured ? 'Disable Auto-Start' : 'Enable Windows Auto-Start'}
              </button>
            </div>

            {/* Control 2: Task Scheduler System Service */}
            <div style={{
              padding: '1.25rem',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '0.85rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '1rem'
            }}>
              <div>
                <strong style={{ fontSize: '0.96rem', color: 'var(--text-primary)' }}>
                  Task Scheduler 24/7 Supervisor
                </strong>
                <p style={{ margin: '0.5rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  Registers <code>BusySync_24x7_Supervisor</code> with auto-recovery on crashes under Windows Task Scheduler.
                </p>
                <div style={{ marginTop: '0.5rem', fontSize: '0.78rem', color: '#a855f7', fontFamily: 'monospace' }}>
                  C:\Software\BusySync\install_windows_service.bat
                </div>
              </div>

              <button
                onClick={() => {
                  navigator.clipboard.writeText('C:\\Software\\BusySync\\install_windows_service.bat');
                  toast.success('Script path copied to clipboard');
                }}
                style={{
                  padding: '0.65rem 1rem',
                  borderRadius: '0.55rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem'
                }}
              >
                <Copy size={15} /> Copy Installer Batch Path
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 4: 🛠️ REMOTE SUPPORT & DIAGNOSTICS (#f59e0b Amber) ─── */}
      {subTab === 'diagnostics' && (
        <div className="content-card" style={{
          width: '100%',
          padding: '1.75rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1.25rem',
          boxSizing: 'border-box'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 className="content-card-title" style={{ margin: '0 0 0.3rem 0', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '1.2rem', color: 'var(--text-primary)' }}>
                <Wrench size={22} color="#f59e0b" /> Remote Support &amp; Telemetry
              </h2>
              <p style={{ margin: 0, color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
                Generate sanitized diagnostic packages for tech support containing HWID, database health, SQLite WAL metrics, and recent sync logs.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
              <button
                onClick={handleLoadDiagnostics}
                disabled={loadingDiag}
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.65rem',
                  padding: '0.6rem 1.15rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem'
                }}
              >
                <RefreshCw size={15} className={loadingDiag ? 'spin' : ''} />
                Generate Snapshot
              </button>

              <button
                onClick={handleDownloadDiagnostic}
                style={{
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                  border: 'none',
                  borderRadius: '0.65rem',
                  padding: '0.6rem 1.25rem',
                  color: '#ffffff',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 4px 14px rgba(245, 158, 11, 0.35)'
                }}
              >
                <Download size={15} /> Download Diagnostic (.json)
              </button>

              <button
                onClick={handleWhatsAppSupportAlert}
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  border: 'none',
                  borderRadius: '0.65rem',
                  padding: '0.6rem 1.25rem',
                  color: '#ffffff',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
                }}
              >
                <MessageSquare size={15} /> WhatsApp Support Alert
              </button>
            </div>
          </div>

          {diagData && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1rem',
              marginTop: '0.5rem'
            }}>
              <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '0.75rem', border: '1px solid var(--glass-border)' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Database Records</span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#10b981', marginTop: '0.2rem' }}>
                  {diagData.database?.voucherCount?.toLocaleString()} Vouchers
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {diagData.database?.accountCount} Accounts | {diagData.database?.dbSizeMb} MB
                </div>
              </div>

              <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '0.75rem', border: '1px solid var(--glass-border)' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Runtime &amp; Platform</span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#38bdf8', marginTop: '0.2rem' }}>
                  Node {diagData.process?.nodeVersion}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {diagData.system?.platform} {diagData.system?.release} ({diagData.system?.arch})
                </div>
              </div>

              <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '0.75rem', border: '1px solid var(--glass-border)' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>System Memory</span>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#f59e0b', marginTop: '0.2rem' }}>
                  {diagData.system?.freeMemoryMb} MB free
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Total: {diagData.system?.totalMemoryMb} MB
                </div>
              </div>

              <div style={{ padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '0.75rem', border: '1px solid var(--glass-border)' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>SHA-256 Checksum</span>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#a855f7', marginTop: '0.2rem', fontFamily: 'monospace' }}>
                  {diagData.checksum?.slice(0, 16)}…
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Cryptographically Validated
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 5: 💾 DISASTER RECOVERY & MIGRATION (#06b6d4 Cyan) ─── */}
      {subTab === 'migration' && (
        <div className="content-card" style={{
          width: '100%',
          padding: '1.75rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1.25rem',
          boxSizing: 'border-box'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
            <HardDrive size={22} color="#06b6d4" />
            <h2 className="content-card-title" style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-primary)' }}>
              Disaster Recovery &amp; PC Migration Wizard
            </h2>
          </div>
          <p style={{ margin: '0 0 1.5rem', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
            Moving to a new computer or restoring after disk failure? Export your entire configuration package and restore it on the new machine with one click.
          </p>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button
              onClick={handleExportMigration}
              style={{
                background: 'linear-gradient(135deg, #06b6d4 0%, #0891b2 100%)',
                border: 'none',
                borderRadius: '0.65rem',
                padding: '0.65rem 1.35rem',
                color: '#ffffff',
                fontSize: '0.86rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                boxShadow: '0 4px 14px rgba(6, 182, 212, 0.35)'
              }}
            >
              <Download size={16} /> Export Migration Package (.busysync)
            </button>

            <button
              onClick={() => setShowImportBox(!showImportBox)}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.65rem',
                padding: '0.65rem 1.35rem',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem'
              }}
            >
              <Upload size={16} /> Restore on This Machine
            </button>
          </div>

          {showImportBox && (
            <div style={{
              padding: '1.25rem',
              background: 'var(--bg-secondary)',
              borderRadius: '0.85rem',
              border: '1px solid var(--glass-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              marginTop: '1.25rem'
            }}>
              <label style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                Paste <code>.busysync</code> Migration JSON Contents:
              </label>
              <textarea
                value={migrationJsonInput}
                onChange={(e) => setMigrationJsonInput(e.target.value)}
                placeholder='{"app": "BusySync ERP Suite", "settings": { ... } }'
                rows={6}
                style={{
                  width: '100%',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.55rem',
                  padding: '0.75rem',
                  color: 'var(--text-primary)',
                  fontFamily: 'monospace',
                  fontSize: '0.82rem',
                  boxSizing: 'border-box'
                }}
              />
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  onClick={handleImportMigration}
                  disabled={importingMigration}
                  style={{
                    padding: '0.6rem 1.25rem',
                    background: '#10b981',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '0.55rem',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    cursor: 'pointer'
                  }}
                >
                  {importingMigration ? 'Applying Migration…' : 'Apply & Restore Configuration'}
                </button>
                <button
                  onClick={() => setShowImportBox(false)}
                  style={{
                    padding: '0.6rem 1rem',
                    background: 'transparent',
                    border: '1px solid var(--glass-border)',
                    color: 'var(--text-secondary)',
                    borderRadius: '0.55rem',
                    fontSize: '0.84rem',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 6: 📦 STANDALONE INSTALLER BUILDER (.EXE) (#ec4899 Rose) ─── */}
      {isMaster && subTab === 'builder' && (
        <div className="content-card" style={{
          width: '100%',
          padding: '1.75rem',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1.25rem',
          boxSizing: 'border-box'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
            <Package size={22} color="#ec4899" />
            <h2 className="content-card-title" style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-primary)' }}>
              Inno Setup Standalone Windows Installer Compiler (.EXE)
            </h2>
          </div>
          <p style={{ margin: '0 0 1.5rem', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
            Compiles an air-gapped, zero-dependency setup package (<code>BusySync_Setup.exe</code>) bundled with Node runtime, pre-compiled frontend, and SQLite database schema.
          </p>

          <div style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: '1rem',
            flexWrap: 'wrap',
            padding: '1.25rem',
            background: 'var(--bg-secondary)',
            borderRadius: '0.85rem',
            border: '1px solid var(--glass-border)'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', flex: 1, minWidth: 260 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Target Client / Shop Name:
              </span>
              <input
                type="text"
                value={clientNameInput}
                onChange={(e) => setClientNameInput(e.target.value)}
                style={{
                  padding: '0.65rem 0.95rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.55rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.88rem'
                }}
              />
            </div>

            <button
              onClick={handleBuildSetupExe}
              disabled={buildingExe}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 1.45rem',
                background: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '0.55rem',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: buildingExe ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 14px rgba(236, 72, 153, 0.35)'
              }}
            >
              <RefreshCw size={16} className={buildingExe ? 'spin' : ''} />
              {buildingExe ? 'Compiling Inno Setup EXE…' : 'Compile Standalone Windows Installer'}
            </button>
          </div>

          {exeResult && (
            <div style={{
              padding: '1.25rem',
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '1rem',
              marginTop: '1.25rem'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#10b981', fontWeight: 700, fontSize: '1rem' }}>
                  <CheckCircle2 size={20} /> Installer Built &amp; Ready to Ship!
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                  File: <strong style={{ color: 'var(--text-primary)' }}>{exeResult.fileName}</strong> ({exeResult.fileSizeMb} MB) | SHA-256: <code>{exeResult.sha256?.slice(0, 16)}…</code>
                </div>
              </div>

              {(() => {
                const exeDownloadUrl = `${getApiBase()}/api/license/download/${encodeURIComponent(exeResult.fileName)}`;
                return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <a
                      href={exeDownloadUrl}
                      download={exeResult.fileName}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        padding: '0.65rem 1.35rem',
                        background: '#10b981',
                        color: '#ffffff',
                        borderRadius: '0.55rem',
                        textDecoration: 'none',
                        fontWeight: 700,
                        fontSize: '0.86rem',
                        boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
                      }}
                    >
                      <Download size={16} /> Download Setup .EXE ({exeResult.fileSizeMb} MB)
                    </a>

                    <button
                      onClick={() => {
                        const link = document.createElement('a');
                        link.href = exeDownloadUrl;
                        link.setAttribute('download', exeResult.fileName);
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                        toast.success(`Direct download started: ${exeResult.fileName}`);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        padding: '0.65rem 1.1rem',
                        background: 'rgba(16, 185, 129, 0.15)',
                        border: '1px solid rgba(16, 185, 129, 0.5)',
                        color: '#10b981',
                        borderRadius: '0.55rem',
                        cursor: 'pointer',
                        fontWeight: 700,
                        fontSize: '0.84rem'
                      }}
                      title="Force binary save"
                    >
                      <Download size={15} /> Force Save File
                    </button>

                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(exeDownloadUrl);
                        toast.success('Direct Setup Download URL copied to clipboard!');
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        padding: '0.65rem 1rem',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--glass-border)',
                        color: 'var(--text-primary)',
                        borderRadius: '0.55rem',
                        cursor: 'pointer',
                        fontWeight: 600,
                        fontSize: '0.84rem'
                      }}
                    >
                      <Copy size={14} /> Copy Setup Link
                    </button>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 7: 🛠️ DEPLOYMENT & DOCTOR TOOLKIT (#14b8a6 Teal) ─── */}
      {subTab === 'toolkit' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
          
          {/* Card 1: Port Conflict Scanner & Auto-Doctor */}
          <div className="content-card" style={{
            padding: '1.5rem',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: 36, height: 36, borderRadius: '0.65rem', background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Cpu size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)', fontWeight: 800 }}>
                    Port Conflict Scanner
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Diagnoses Port 3001 and scans alternate bindings
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleScanPorts}
                disabled={scanningPorts}
                style={{
                  padding: '0.5rem 0.95rem',
                  background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  border: 'none',
                  borderRadius: '0.55rem',
                  color: '#ffffff',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: scanningPorts ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                {scanningPorts ? <RefreshCw size={13} className="spin" /> : <Search size={13} />}
                {scanningPorts ? 'Scanning…' : 'Scan Ports'}
              </button>
            </div>

            <div style={{
              padding: '0.75rem 1rem',
              borderRadius: '0.65rem',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.82rem',
              color: 'var(--text-secondary)'
            }}>
              Current Active Server Port: <strong style={{ color: '#38bdf8', fontFamily: 'monospace' }}>3001</strong> (TCP Inbound Allowed)
            </div>

            {portScanData && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {portScanData.ports?.map((p) => (
                  <div key={p.port} style={{
                    padding: '0.55rem 0.85rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.8rem'
                  }}>
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Port {p.port}
                    </span>
                    <span style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      padding: '0.15rem 0.5rem',
                      borderRadius: '999px',
                      background: p.status === 'BUSYSYNC_ACTIVE' ? 'rgba(56, 189, 248, 0.15)' : p.status === 'FREE' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                      color: p.status === 'BUSYSYNC_ACTIVE' ? '#38bdf8' : p.status === 'FREE' ? '#10b981' : '#ef4444'
                    }}>
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card 2: WhatsApp Chromium Driver & Zombie Cleaner */}
          <div className="content-card" style={{
            padding: '1.5rem',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: 36, height: 36, borderRadius: '0.65rem', background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Smartphone size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)', fontWeight: 800 }}>
                    WhatsApp Chromium Driver Doctor
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Cleans lockfiles and resolves browser disconnect loops
                  </div>
                </div>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Removes stuck <code>DevToolsActivePort</code>, <code>SingletonLock</code>, and terminates non-responsive background Chrome instances to guarantee instant QR pairing.
            </p>

            <button
              type="button"
              onClick={handleCleanWaDriver}
              disabled={cleaningWaDriver}
              style={{
                padding: '0.65rem 1rem',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                borderRadius: '0.65rem',
                color: '#ffffff',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: cleaningWaDriver ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
              }}
            >
              {cleaningWaDriver ? <RefreshCw size={14} className="spin" /> : <Wrench size={14} />}
              {cleaningWaDriver ? 'Cleaning Locks…' : 'Flush Locks & Repair Chromium Driver'}
            </button>

            {waDriverResult && (
              <div style={{
                padding: '0.75rem',
                borderRadius: '0.65rem',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                fontSize: '0.78rem',
                color: '#10b981'
              }}>
                ✓ {waDriverResult.message}
              </div>
            )}
          </div>

          {/* Card 3: Cloud Backup Sync & Webhook Dispatcher */}
          <div className="content-card" style={{
            padding: '1.5rem',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: '0.65rem', background: 'rgba(168, 85, 247, 0.15)', color: '#a855f7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <HardDrive size={18} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)', fontWeight: 800 }}>
                  Cloud Disaster Recovery Sync
                </h3>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                  Automated cloud dispatch on 9 PM Daily Closing
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Enable Nightly Cloud Webhook:
                </label>
                <input
                  type="checkbox"
                  checked={cloudBackupConfig.enabled}
                  onChange={(e) => setCloudBackupConfig(prev => ({ ...prev, enabled: e.target.checked }))}
                  style={{ width: 16, height: 16, cursor: 'pointer' }}
                />
              </div>

              <input
                type="text"
                placeholder="https://hooks.zapier.com/hooks/catch/... or Drive URL"
                value={cloudBackupConfig.webhookUrl || ''}
                onChange={(e) => setCloudBackupConfig(prev => ({ ...prev, webhookUrl: e.target.value }))}
                style={{
                  padding: '0.55rem 0.75rem',
                  borderRadius: '0.55rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '0.8rem'
                }}
              />

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleSaveCloudBackup}
                  disabled={savingCloudBackup}
                  style={{
                    flex: 1,
                    padding: '0.55rem',
                    borderRadius: '0.55rem',
                    background: '#8b5cf6',
                    color: '#ffffff',
                    border: 'none',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    cursor: 'pointer'
                  }}
                >
                  {savingCloudBackup ? 'Saving…' : 'Save Config'}
                </button>
                <button
                  type="button"
                  onClick={handleTestCloudBackup}
                  disabled={testingCloudBackup}
                  style={{
                    padding: '0.55rem 0.95rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    cursor: 'pointer'
                  }}
                >
                  {testingCloudBackup ? 'Testing…' : 'Test Ping'}
                </button>
              </div>

              {cloudTestResult && (
                <div style={{
                  padding: '0.65rem',
                  borderRadius: '0.55rem',
                  background: 'rgba(168, 85, 247, 0.1)',
                  border: '1px solid rgba(168, 85, 247, 0.25)',
                  fontSize: '0.76rem',
                  color: '#c084fc'
                }}>
                  ✓ {cloudTestResult.message} ({cloudTestResult.backupPayloadSize})
                </div>
              )}
            </div>
          </div>

          {/* Card 4: Localhost / LAN SSL (HTTPS) Enabler */}
          <div className="content-card" style={{
            padding: '1.5rem',
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <div style={{ width: 36, height: 36, borderRadius: '0.65rem', background: 'rgba(20, 184, 166, 0.15)', color: '#14b8a6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ShieldCheck size={18} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--text-primary)', fontWeight: 800 }}>
                  LAN SSL &amp; HTTPS Certifier
                </h3>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                  Enables camera permissions &amp; WebCrypto on mobile LAN
                </div>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Generates self-signed cryptographic certificate bindings for your LAN IP ({shippingInfo.localIp}) so mobile devices can access camera barcode scanning without browser blocks.
            </p>

            <button
              type="button"
              onClick={handleGenerateSsl}
              disabled={generatingSsl}
              style={{
                padding: '0.65rem 1rem',
                background: 'linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)',
                border: 'none',
                borderRadius: '0.65rem',
                color: '#ffffff',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: generatingSsl ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                boxShadow: '0 4px 14px rgba(20, 184, 166, 0.35)'
              }}
            >
              {generatingSsl ? <RefreshCw size={14} className="spin" /> : <Shield size={14} />}
              {generatingSsl ? 'Configuring SSL…' : 'Generate LAN SSL Configuration'}
            </button>

            <div style={{
              fontSize: '0.76rem',
              color: 'var(--text-tertiary)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem'
            }}>
              <CheckCircle2 size={13} color="#14b8a6" /> Compatible with iOS Safari &amp; Android Chrome LAN bypass
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB: 🚀 SILENT AUTO-UPDATER & SOFTWARE RELEASES (#6366f1 Indigo) ─── */}
      {subTab === 'autoupdate' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
          
          {/* Top Hero Banner */}
          <div className="content-card" style={{
            padding: '1.5rem 1.75rem',
            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.12) 0%, rgba(168, 85, 247, 0.1) 100%)',
            border: '1px solid rgba(99, 102, 241, 0.35)',
            borderRadius: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1.25rem',
            boxShadow: '0 8px 24px rgba(99, 102, 241, 0.12)'
          }}>
            <div style={{ flex: 1, minWidth: '280px' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.2rem 0.65rem', borderRadius: '999px', background: 'rgba(99, 102, 241, 0.2)', color: '#818cf8', fontSize: '0.74rem', fontWeight: 800, marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <Sparkles size={13} /> Zero-Touch Remote Deployment Engine
              </div>
              <h2 style={{ margin: '0 0 0.35rem', fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                🚀 Silent Cloud Auto-Updater &amp; Release Manager
              </h2>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5, maxWidth: '680px' }}>
                Push software updates, UI improvements, and new WhatsApp automation features directly to client computers without manual site visits. Accounting databases (<code style={{ color: '#10b981' }}>dev.db</code>) and cryptographic hardware licenses are strictly preserved.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{
                padding: '0.65rem 1.15rem',
                borderRadius: '0.75rem',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--glass-border)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem'
              }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 10px #10b981' }} />
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>Installed Version</div>
                  <div style={{ fontSize: '1rem', fontWeight: 900, color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                    v{updateStatus?.currentVersion || '1.3.1'}
                  </div>
                </div>
              </div>

              <div style={{
                padding: '0.65rem 1.15rem',
                borderRadius: '0.75rem',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--glass-border)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem'
              }}>
                <Server size={18} color="#6366f1" />
                <div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>System Tray Supervisor</div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#6366f1' }}>BusySync.exe (Active)</div>
                </div>
              </div>
            </div>
          </div>

          {/* 2-Column Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
            
            {/* Column 1: Remote Auto-Update Scanner & Patcher */}
            <div className="content-card" style={{
              padding: '1.5rem',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--glass-border)',
              borderRadius: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <div style={{ width: 36, height: 36, borderRadius: '0.65rem', background: 'rgba(99, 102, 241, 0.15)', color: '#818cf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <RefreshCw size={18} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)', fontWeight: 800 }}>
                      Remote Update Scanner
                    </h3>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                      Hot-patches frontend and backend in 2 seconds
                    </div>
                  </div>
                </div>

                <span style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  padding: '0.2rem 0.55rem',
                  borderRadius: '999px',
                  background: updateStatus?.updateAvailable ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                  color: updateStatus?.updateAvailable ? '#f59e0b' : '#10b981',
                  border: `1px solid ${updateStatus?.updateAvailable ? 'rgba(245, 158, 11, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`
                }}>
                  {updateStatus ? (updateStatus.updateAvailable ? '⚡ UPDATE AVAILABLE' : '✓ UP TO DATE') : 'STANDBY'}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Update Manifest URL (Optional Override):
                </label>
                <input
                  type="text"
                  placeholder="https://yourdomain.com/version.json (Leave empty for default)"
                  value={updateManifestUrl}
                  onChange={(e) => setUpdateManifestUrl(e.target.value)}
                  style={{
                    padding: '0.6rem 0.85rem',
                    borderRadius: '0.55rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                    fontFamily: 'monospace'
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.65rem' }}>
                <button
                  type="button"
                  onClick={handleCheckUpdate}
                  disabled={checkingUpdate || applyingUpdate}
                  style={{
                    flex: 1,
                    padding: '0.7rem 1.15rem',
                    background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                    border: 'none',
                    borderRadius: '0.65rem',
                    color: '#ffffff',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    cursor: checkingUpdate ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.45rem',
                    boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)'
                  }}
                >
                  <RefreshCw size={15} className={checkingUpdate ? 'spin' : ''} />
                  {checkingUpdate ? 'Checking Remote Servers…' : 'Check for Remote Updates'}
                </button>
              </div>

              {/* Update Status Card */}
              {updateStatus && (
                <div style={{
                  padding: '1rem',
                  borderRadius: '0.75rem',
                  background: updateStatus.updateAvailable ? 'rgba(245, 158, 11, 0.08)' : 'rgba(16, 185, 129, 0.08)',
                  border: `1px solid ${updateStatus.updateAvailable ? 'rgba(245, 158, 11, 0.3)' : 'rgba(16, 185, 129, 0.3)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.92rem', color: updateStatus.updateAvailable ? '#f59e0b' : '#10b981', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      {updateStatus.updateAvailable ? <Sparkles size={16} /> : <CheckCircle2 size={16} />}
                      {updateStatus.updateAvailable ? `New Version v${updateStatus.latestVersion} Available!` : 'System is Up to Date'}
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                      Checked: {new Date(updateStatus.lastChecked).toLocaleTimeString()}
                    </span>
                  </div>

                  {updateStatus.releaseNotes && (
                    <div style={{
                      fontSize: '0.8rem',
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                      whiteSpace: 'pre-line',
                      background: 'var(--bg-primary)',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '0.5rem',
                      border: '1px solid var(--border-subtle)'
                    }}>
                      <strong style={{ color: 'var(--text-primary)' }}>What's New:</strong>
                      <br />
                      {updateStatus.releaseNotes}
                    </div>
                  )}

                  {updateStatus.updateAvailable && updateStatus.patchUrl && (
                    <button
                      type="button"
                      onClick={handleApplyUpdate}
                      disabled={applyingUpdate}
                      style={{
                        padding: '0.75rem 1.25rem',
                        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        border: 'none',
                        borderRadius: '0.65rem',
                        color: '#ffffff',
                        fontSize: '0.88rem',
                        fontWeight: 800,
                        cursor: applyingUpdate ? 'not-allowed' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.5rem',
                        boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)'
                      }}
                    >
                      <Download size={16} className={applyingUpdate ? 'spin' : ''} />
                      {applyingUpdate ? 'Downloading & Applying Patch…' : `1-Click Install v${updateStatus.latestVersion} & Hot-Reload`}
                    </button>
                  )}
                </div>
              )}

              {updateApplyResult && (
                <div style={{
                  padding: '0.85rem',
                  borderRadius: '0.65rem',
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  color: '#10b981',
                  fontSize: '0.82rem',
                  fontWeight: 600
                }}>
                  ✓ {updateApplyResult.message}
                </div>
              )}

              <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
                🔒 <strong>Safe Migration Guarantee</strong>: Updating downloads only changed code assets. Your accounting data (<code style={{ color: '#10b981' }}>dev.db</code>), WhatsApp login, and settings are never modified.
              </div>
            </div>

            {/* Column 2: Single-File Setup .EXE Distribution */}
            <div className="content-card" style={{
              padding: '1.5rem',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--glass-border)',
              borderRadius: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <div style={{ width: 36, height: 36, borderRadius: '0.65rem', background: 'rgba(236, 72, 153, 0.15)', color: '#ec4899', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Package size={18} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)', fontWeight: 800 }}>
                      One-Click Windows Setup (.EXE)
                    </h3>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                      Inno Setup single-file distribution package
                    </div>
                  </div>
                </div>

                <span style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  padding: '0.2rem 0.55rem',
                  borderRadius: '999px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  border: '1px solid rgba(16, 185, 129, 0.3)'
                }}>
                  READY TO DISTRIBUTE
                </span>
              </div>

              <div style={{
                padding: '1rem 1.15rem',
                borderRadius: '0.85rem',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.92rem' }}>
                    BusySync_Setup_v1.3.1.exe
                  </span>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#38bdf8' }}>
                    110.85 MB
                  </span>
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
                  SHA-256: eb03fe6b77882fad1d243a88cf64a9d4c2e4184c...
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Check size={14} color="#10b981" /> <strong>Zero Pre-Requisites</strong>: Bundles complete Node.js runtime
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Check size={14} color="#10b981" /> <strong>Windows Firewall</strong>: Automatically unblocks Port 3001
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Check size={14} color="#10b981" /> <strong>Background Tray</strong>: Auto-boots on PC startup in tray (<code style={{ color: '#38bdf8' }}>--tray</code>)
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Check size={14} color="#10b981" /> <strong>Disaster Safe</strong>: Preserves data in <code style={{ color: '#f59e0b' }}>C:\BusySync_Preserved_Data</code>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: 'auto' }}>
                <a
                  href="/dist_installer/BusySync_Setup_v1.3.1.exe"
                  download="BusySync_Setup_v1.3.1.exe"
                  style={{
                    flex: 1,
                    padding: '0.7rem 1.15rem',
                    background: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
                    borderRadius: '0.65rem',
                    color: '#ffffff',
                    fontSize: '0.86rem',
                    fontWeight: 800,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.45rem',
                    boxShadow: '0 4px 14px rgba(236, 72, 153, 0.35)'
                  }}
                >
                  <Download size={15} /> Download Setup .EXE
                </a>

                <button
                  type="button"
                  onClick={() => {
                    const downloadUrl = `${window.location.origin}/dist_installer/BusySync_Setup_v1.3.1.exe`;
                    navigator.clipboard.writeText(downloadUrl);
                    toast.success('Direct Installer Download URL copied!');
                  }}
                  style={{
                    padding: '0.7rem 1rem',
                    borderRadius: '0.65rem',
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--glass-border)',
                    color: 'var(--text-primary)',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                  title="Copy client download link"
                >
                  <Copy size={14} /> Copy Link
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ─── MODAL 1: ⚡ 1-CLICK EXPRESS DEPLOYMENT PROGRESS & RESULT ─── */}
      {showExpressModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.78)',
          backdropFilter: 'blur(8px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.25rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '640px',
            padding: '2rem',
            boxSizing: 'border-box',
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.5)',
            maxHeight: '90vh',
            overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: 36, height: 36, borderRadius: '0.65rem', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Zap size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)', fontWeight: 800 }}>
                    1-Click Express Deployment
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                    Automated zero-touch installer sequence
                  </div>
                </div>
              </div>
              <button
                onClick={() => setShowExpressModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.4rem' }}
              >
                <X size={20} />
              </button>
            </div>

            {runningExpressDeploy && (
              <div style={{ padding: '2rem 1rem', textAlign: 'center' }}>
                <RefreshCw size={36} className="spin" color="#10b981" style={{ margin: '0 auto 1rem' }} />
                <h4 style={{ margin: '0 0 0.4rem', color: 'var(--text-primary)' }}>Arming All Deployment Services…</h4>
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-tertiary)' }}>
                  Auto-detecting Busy ERP database, opening Firewall Port 3001, and setting up 24/7 background service...
                </p>
              </div>
            )}

            {expressDeployResult && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div style={{
                  padding: '1rem 1.25rem',
                  borderRadius: '0.85rem',
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  color: '#10b981'
                }}>
                  <CheckCircle2 size={24} />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>Deployment Fully Armed!</div>
                    <div style={{ fontSize: '0.8rem', opacity: 0.9 }}>
                      Busy ERP is linked, Windows Firewall is open, and Multi-User LAN access is ready.
                    </div>
                  </div>
                </div>

                {/* Stepper list */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {expressDeployResult.steps?.map((st, i) => (
                    <div key={st.id || i} style={{
                      padding: '0.85rem 1rem',
                      borderRadius: '0.75rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div style={{
                          width: 26, height: 26, borderRadius: '50%',
                          background: st.status === 'SUCCESS' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                          color: st.status === 'SUCCESS' ? '#10b981' : '#f59e0b',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          {st.status === 'SUCCESS' ? <Check size={14} /> : <AlertTriangle size={14} />}
                        </div>
                        <div>
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {st.name}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                            {st.message}
                          </div>
                        </div>
                      </div>
                      <span style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.15rem 0.45rem',
                        borderRadius: '0.35rem',
                        background: st.status === 'SUCCESS' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                        color: st.status === 'SUCCESS' ? '#10b981' : '#f59e0b'
                      }}>
                        {st.status}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Direct LAN URL Box */}
                <div style={{
                  padding: '1.15rem',
                  borderRadius: '0.85rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  flexWrap: 'wrap'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: '#ffffff', padding: '0.4rem', borderRadius: '0.5rem' }}>
                      <QRCode value={expressDeployResult.lanUrl || shippingInfo.lanUrl} size={64} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>
                        Active LAN &amp; Mobile Access Link
                      </div>
                      <code style={{ fontSize: '0.95rem', fontWeight: 800, color: '#38bdf8' }}>
                        {expressDeployResult.lanUrl || shippingInfo.lanUrl}
                      </code>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(expressDeployResult.lanUrl || shippingInfo.lanUrl);
                        toast.success('LAN URL copied!');
                      }}
                      type="button"
                      style={{
                        padding: '0.5rem 0.85rem',
                        borderRadius: '0.55rem',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--glass-border)',
                        color: 'var(--text-primary)',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                    >
                      <Copy size={14} /> Copy URL
                    </button>
                    <button
                      onClick={() => {
                        setShowExpressModal(false);
                        setShowPrintQrModal(true);
                      }}
                      type="button"
                      style={{
                        padding: '0.5rem 0.85rem',
                        borderRadius: '0.55rem',
                        background: '#10b981',
                        border: 'none',
                        color: '#ffffff',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                    >
                      <Printer size={14} /> Print Pass
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => setShowExpressModal(false)}
                  type="button"
                  style={{
                    width: '100%',
                    padding: '0.75rem',
                    borderRadius: '0.75rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    color: 'var(--text-primary)',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── MODAL 2: 🩺 LAN DIAGNOSTICS DOCTOR ─── */}
      {showDoctorModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.78)',
          backdropFilter: 'blur(8px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.25rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '620px',
            padding: '2rem',
            boxSizing: 'border-box',
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.5)',
            maxHeight: '90vh',
            overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: 36, height: 36, borderRadius: '0.65rem', background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Stethoscope size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)', fontWeight: 800 }}>
                    LAN Diagnostics Doctor
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                    End-to-end network &amp; multi-user readiness checkup
                  </div>
                </div>
              </div>
              <button
                onClick={() => setShowDoctorModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.4rem' }}
              >
                <X size={20} />
              </button>
            </div>

            {runningLanDoctor && (
              <div style={{ padding: '2.5rem', textAlign: 'center' }}>
                <RefreshCw size={36} className="spin" color="#38bdf8" style={{ margin: '0 auto 1rem' }} />
                <h4 style={{ margin: 0, color: 'var(--text-primary)' }}>Testing Network Adapters &amp; Firewall Ports…</h4>
              </div>
            )}

            {lanDoctorData && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Score Card */}
                <div style={{
                  padding: '1.25rem',
                  borderRadius: '1rem',
                  background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(56, 189, 248, 0.15) 100%)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Overall Deployment Health
                    </div>
                    <div style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                      {lanDoctorData.score} / 100 <span style={{ fontSize: '0.9rem', color: '#10b981', fontWeight: 700 }}>• Optimal Multi-User Ready</span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                      Primary Wi-Fi Terminal: <strong>{lanDoctorData.primaryIp}:3001</strong>
                    </div>
                  </div>
                  <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(16, 185, 129, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
                    <CheckCircle2 size={28} />
                  </div>
                </div>

                {/* Checks Breakdown */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {[
                    { label: 'Wi-Fi & LAN Network Interface', data: lanDoctorData.checks?.networkInterface },
                    { label: 'Port 3001 HTTP / WebSocket Listener', data: lanDoctorData.checks?.portListener },
                    { label: 'Windows Firewall Inbound Rule', data: lanDoctorData.checks?.firewallRule },
                    { label: '24/7 Watchdog Supervisor Auto-Start', data: lanDoctorData.checks?.autoStartWatchdog },
                    { label: 'Active Busy ERP Repository Path', data: lanDoctorData.checks?.erpPath }
                  ].map((chk, idx) => (
                    <div key={idx} style={{
                      padding: '0.85rem 1rem',
                      borderRadius: '0.75rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div style={{
                          width: 24, height: 24, borderRadius: '50%',
                          background: chk.data?.ok ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: chk.data?.ok ? '#10b981' : '#ef4444',
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          {chk.data?.ok ? <Check size={14} /> : <AlertTriangle size={14} />}
                        </div>
                        <div>
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {chk.label}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                            {chk.data?.message}
                          </div>
                        </div>
                      </div>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: chk.data?.ok ? '#10b981' : '#ef4444'
                      }}>
                        {chk.data?.ok ? 'PASS' : 'ATTENTION'}
                      </span>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                  <button
                    onClick={handleRunLanDoctor}
                    type="button"
                    style={{
                      flex: 1,
                      padding: '0.75rem',
                      borderRadius: '0.75rem',
                      background: '#0284c7',
                      border: 'none',
                      color: '#ffffff',
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.45rem'
                    }}
                  >
                    <RefreshCw size={15} /> Re-run Diagnostics
                  </button>
                  <button
                    onClick={() => setShowDoctorModal(false)}
                    type="button"
                    style={{
                      padding: '0.75rem 1.5rem',
                      borderRadius: '0.75rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── MODAL 3: 📱 PRINTABLE MOBILE LAN BILLING PASS ─── */}
      {showPrintQrModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.8)',
          backdropFilter: 'blur(8px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.25rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--glass-border)',
            borderRadius: '1.25rem',
            width: '100%',
            maxWidth: '520px',
            padding: '2rem',
            boxSizing: 'border-box',
            boxShadow: '0 24px 64px rgba(0, 0, 0, 0.5)',
            textAlign: 'center'
          }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.5rem' }}>
              <button
                onClick={() => setShowPrintQrModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.4rem' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Printable Pass Container */}
            <div id="busy-lan-pass" style={{
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: '1rem',
              padding: '1.75rem',
              border: '2px solid #e2e8f0',
              marginBottom: '1.5rem'
            }}>
              <div style={{ display: 'inline-block', padding: '0.2rem 0.65rem', borderRadius: '999px', background: '#ecfdf5', color: '#059669', fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', marginBottom: '0.65rem' }}>
                🌾 BusySync ERP Suite • Local Wi-Fi Billing Pass
              </div>
              <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.25rem', fontWeight: 900, color: '#0f172a' }}>
                Scan to Open BusySync on Mobile
              </h3>
              <p style={{ margin: '0 0 1.25rem', fontSize: '0.8rem', color: '#64748b' }}>
                Connected to Server Machine: <strong>{shippingInfo.localIp}:{shippingInfo.port}</strong>
              </p>

              <div style={{
                display: 'inline-block',
                padding: '0.85rem',
                borderRadius: '0.85rem',
                background: '#ffffff',
                border: '2px dashed #cbd5e1',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.05)',
                marginBottom: '1rem'
              }}>
                <QRCode value={shippingInfo.lanUrl} size={180} />
              </div>

              <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '0.65rem', border: '1px solid #e2e8f0', marginBottom: '1rem' }}>
                <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>
                  Direct URL
                </div>
                <code style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0284c7' }}>
                  {shippingInfo.lanUrl}
                </code>
              </div>

              <div style={{ textAlign: 'left', fontSize: '0.78rem', color: '#475569', lineHeight: 1.6 }}>
                <div><strong>1.</strong> Ensure phone or tablet is connected to shop's Wi-Fi.</div>
                <div><strong>2.</strong> Open Camera or Chrome and scan this QR code.</div>
                <div><strong>3.</strong> Access Fast Billing, POS, Outstanding Ledgers &amp; Day Book.</div>
                <div><strong>4.</strong> Tap "Add to Home Screen" to install as a quick App!</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                onClick={() => window.print()}
                type="button"
                style={{
                  flex: 1,
                  padding: '0.75rem',
                  borderRadius: '0.75rem',
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  border: 'none',
                  color: '#ffffff',
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
                }}
              >
                <Printer size={16} /> Print Sheet
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(shippingInfo.lanUrl);
                  toast.success('Mobile LAN URL copied!');
                }}
                type="button"
                style={{
                  padding: '0.75rem 1.25rem',
                  borderRadius: '0.75rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Copy size={16} /> Copy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShippingSuiteCard;

/* eslint-disable react/prop-types */
import React, { useState, useEffect, useCallback } from 'react';
import { 
  X, ShieldCheck, Download, RefreshCw, HardDrive, Clock, CheckCircle2, 
  AlertTriangle, Folder, Trash2, Calendar, FileArchive, Settings, HelpCircle, 
  Database, ExternalLink, Zap, FolderOpen, Usb, Check, CheckCircle,
  RotateCcw, MessageSquare, Cloud, Send, Smartphone, Shield, AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function AutoBackupModal({ isOpen, onClose }) {
  const [activeTab, setActiveTab] = useState('vault'); // 'vault' | 'settings' | 'restore'
  const [loading, setLoading] = useState(false);
  const [statusData, setStatusData] = useState(null);
  const [backupsList, setBackupsList] = useState([]);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [verifyingFile, setVerifyingFile] = useState(null);
  const [verifiedMap, setVerifiedMap] = useState({});

  // Restore & Cloud Sync states
  const [restoringFile, setRestoringFile] = useState(null);
  const [restoreConfirmFile, setRestoreConfirmFile] = useState(null);
  const [restoreOptions, setRestoreOptions] = useState({ restoreInternalDb: true, restoreBusyMdb: true });
  const [cloudSyncingFile, setCloudSyncingFile] = useState(null);
  const [testingWa, setTestingWa] = useState(false);

  // Form settings state
  const [configForm, setConfigForm] = useState({
    enabled: true,
    scheduleTime: '21:00',
    frequency: 'daily',
    primaryDestination: 'C:\\BusySync\\Backups',
    secondaryDestination: '',
    retentionCount: 14,
    includeBusyMdb: true,
    includeInternalDb: true,
    whatsappAlertEnabled: false,
    whatsappAlertPhone: '',
    cloudSyncEnabled: false,
    cloudWebhookUrl: ''
  });
  const [savingConfig, setSavingConfig] = useState(false);
  const [systemDrives, setSystemDrives] = useState([]);
  const [primaryValid, setPrimaryValid] = useState({ checked: false, valid: true, error: '' });
  const [secondaryValid, setSecondaryValid] = useState({ checked: false, valid: true, error: '' });
  const [browsingTarget, setBrowsingTarget] = useState(null);

  const getApiBase = () => {
    if (typeof window === 'undefined') return '';
    if (window.location.port === '5173') {
      return `http://${window.location.hostname}:3001`;
    }
    return '';
  };

  const getAuthHeaders = () => {
    const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
    return token ? { 'Authorization': `Bearer ${token}` } : {};
  };

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/status`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setStatusData(data);
        if (data.config) {
          setConfigForm({
            enabled: data.config.enabled !== false,
            scheduleTime: data.config.scheduleTime || '21:00',
            frequency: data.config.frequency || 'daily',
            primaryDestination: data.config.primaryDestination || 'C:\\BusySync\\Backups',
            secondaryDestination: data.config.secondaryDestination || '',
            retentionCount: data.config.retentionCount || 14,
            includeBusyMdb: data.config.includeBusyMdb !== false,
            includeInternalDb: data.config.includeInternalDb !== false,
            whatsappAlertEnabled: data.config.whatsappAlertEnabled === true,
            whatsappAlertPhone: data.config.whatsappAlertPhone || '',
            cloudSyncEnabled: data.config.cloudSyncEnabled === true,
            cloudWebhookUrl: data.config.cloudWebhookUrl || ''
          });
        }
      }
    } catch (err) {
      console.error('Failed to load backup status:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchBackupsList = useCallback(async () => {
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/list`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setBackupsList(data.backups || []);
      }
    } catch (err) {
      console.error('Failed to load backups list:', err);
    }
  }, []);

  const fetchSystemDrives = useCallback(async () => {
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/system-drives`, {
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        if (data.drives) setSystemDrives(data.drives);
      }
    } catch (_) {}
  }, []);

  const validatePath = useCallback(async (targetPath, isPrimary) => {
    if (!targetPath) {
      if (isPrimary) setPrimaryValid({ checked: true, valid: false, error: 'Primary path is required' });
      else setSecondaryValid({ checked: true, valid: true, error: '' });
      return;
    }
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/validate-path`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ targetPath })
      });
      const data = await res.json();
      if (isPrimary) {
        setPrimaryValid({ checked: true, valid: data.valid, error: data.error || '' });
      } else {
        setSecondaryValid({ checked: true, valid: data.valid, error: data.error || '' });
      }
    } catch (_) {}
  }, []);

  const handleBrowseFolder = async (field) => {
    setBrowsingTarget(field);
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/browse-folder`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data.success && data.selectedPath) {
        if (field === 'primary') {
          setConfigForm(p => ({ ...p, primaryDestination: data.selectedPath }));
          validatePath(data.selectedPath, true);
        } else {
          setConfigForm(p => ({ ...p, secondaryDestination: data.selectedPath }));
          validatePath(data.selectedPath, false);
        }
        toast.success(`Selected folder: ${data.selectedPath}`);
      }
    } catch (err) {
      toast.error(`Browse folder error: ${err.message}`);
    } finally {
      setBrowsingTarget(null);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchStatus();
      fetchBackupsList();
      fetchSystemDrives();
    }
  }, [isOpen, fetchStatus, fetchBackupsList, fetchSystemDrives]);

  // Trigger On-Demand Backup
  const handleTriggerBackup = async () => {
    setIsBackingUp(true);
    const toastId = toast.loading('Archiving Busy ERP MDB + SQLite hot snapshot into encrypted ZIP...');
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ reason: 'Manual Backup via Auto-Backup Center' })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`Backup Completed! (${data.sizeMb} MB in ${((data.durationMs || 1000) / 1000).toFixed(1)}s)`, { id: toastId });
        await fetchStatus();
        await fetchBackupsList();
      } else {
        throw new Error(data.error || 'Backup creation failed');
      }
    } catch (err) {
      toast.error(`Backup Error: ${err.message}`, { id: toastId });
    } finally {
      setIsBackingUp(false);
    }
  };

  // Verify backup integrity
  const handleVerify = async (fileName) => {
    setVerifyingFile(fileName);
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/verify/${encodeURIComponent(fileName)}`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`Integrity Verified ✅ SHA-256 Valid (${data.sizeMb} MB)`);
        setVerifiedMap(prev => ({ ...prev, [fileName]: true }));
      } else {
        toast.error(`Verification Failed: ${data.error || 'Corrupt archive'}`);
        setVerifiedMap(prev => ({ ...prev, [fileName]: false }));
      }
    } catch (err) {
      toast.error(`Verify Error: ${err.message}`);
    } finally {
      setVerifyingFile(null);
    }
  };

  // Download backup ZIP directly
  const handleDownload = (fileName) => {
    const token = localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
    const apiBase = getApiBase();
    const downloadUrl = `${apiBase}/api/backup/download/${encodeURIComponent(fileName)}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
    window.open(downloadUrl, '_blank');
  };

  // 1-Click Disaster Recovery Restore
  const handleRestore = async (fileName) => {
    setRestoringFile(fileName);
    const toastId = toast.loading(`Executing safety snapshot and restoring "${fileName}"...`);
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/restore/${encodeURIComponent(fileName)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify(restoreOptions)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`Restore Complete! Services hot-reloading now.`, { id: toastId, duration: 6000 });
        setRestoreConfirmFile(null);
        await fetchBackupsList();
        await fetchStatus();
      } else {
        throw new Error(data.error || 'Restoration failed');
      }
    } catch (err) {
      toast.error(`Restore Error: ${err.message}`, { id: toastId });
    } finally {
      setRestoringFile(null);
    }
  };

  // Dispatch Cloud Sync on demand
  const handleCloudSync = async (fileName) => {
    setCloudSyncingFile(fileName);
    const toastId = toast.loading(`Dispatching cloud sync for "${fileName}"...`);
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/cloud-sync/${encodeURIComponent(fileName)}`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success('Dispatched backup metadata to Cloud Webhook!', { id: toastId });
      } else {
        throw new Error(data.error || 'Cloud sync dispatch failed');
      }
    } catch (err) {
      toast.error(`Cloud Sync Error: ${err.message}`, { id: toastId });
    } finally {
      setCloudSyncingFile(null);
    }
  };

  // Test WhatsApp Backup Alert
  const handleTestWhatsApp = async () => {
    if (!configForm.whatsappAlertPhone) {
      toast.error('Please enter a WhatsApp phone number first.');
      return;
    }
    setTestingWa(true);
    const toastId = toast.loading(`Sending test WhatsApp backup receipt to ${configForm.whatsappAlertPhone}...`);
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/test-whatsapp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ phone: configForm.whatsappAlertPhone })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`WhatsApp receipt sent to ${configForm.whatsappAlertPhone}! Check your phone.`, { id: toastId });
      } else {
        throw new Error(data.error || 'WhatsApp test failed');
      }
    } catch (err) {
      toast.error(`WhatsApp Error: ${err.message}`, { id: toastId });
    } finally {
      setTestingWa(false);
    }
  };

  // Delete backup
  const handleDelete = async (fileName) => {
    if (!window.confirm(`Are you sure you want to permanently delete backup "${fileName}"?`)) return;
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/${encodeURIComponent(fileName)}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        toast.success('Backup file removed from disk');
        fetchBackupsList();
        fetchStatus();
      } else {
        const d = await res.json();
        toast.error(d.error || 'Failed to delete backup');
      }
    } catch (err) {
      toast.error(`Delete Error: ${err.message}`);
    }
  };

  // Save Settings
  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/backup/config`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify(configForm)
      });
      const d = await res.json();
      if (res.ok) {
        toast.success('Auto-Backup schedule, WhatsApp alerts & destinations updated!');
        fetchStatus();
      } else {
        toast.error(d.error || 'Failed to update settings');
      }
    } catch (err) {
      toast.error(`Settings Error: ${err.message}`);
    } finally {
      setSavingConfig(false);
    }
  };

  if (!isOpen) return null;

  const cfg = statusData?.config || {};
  const isHealthy = cfg.lastBackupStatus === 'SUCCESS';
  const lastTimeStr = cfg.lastBackupTime ? new Date(cfg.lastBackupTime).toLocaleString('en-IN') : 'Never';

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.78)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10002,
      padding: '1rem',
      animation: 'fadeIn 0.15s ease-out'
    }} onClick={onClose}>
      <div 
        style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-strong)',
          borderRadius: '1.25rem',
          width: '100%',
          maxWidth: '860px',
          maxHeight: '92vh',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.8)',
          overflow: 'hidden',
          color: 'var(--text-primary)',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{
          padding: '1.25rem 1.75rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '0.75rem',
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)'
            }}>
              <ShieldCheck size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                  Auto-Backup & Disaster Recovery
                </h3>
                <span style={{
                  padding: '0.2rem 0.55rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  borderRadius: '9999px',
                  backgroundColor: cfg.enabled ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  color: cfg.enabled ? '#10b981' : '#ef4444',
                  border: `1px solid ${cfg.enabled ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                }}>
                  {cfg.enabled ? 'SHIELD ACTIVE' : 'SCHEDULE DISABLED'}
                </span>
              </div>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Atomic Hot-Snapshots of Busy ERP Access MDB, SQLite databases, Cloud Sync &amp; 1-Click Restore
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={fetchBackupsList}
              disabled={loading}
              title="Refresh status"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.5rem',
                padding: '0.45rem',
                color: 'var(--text-secondary)',
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '0.4rem',
                borderRadius: '0.5rem'
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Status Metrics Banner */}
        <div style={{
          padding: '1rem 1.75rem',
          background: 'rgba(16, 185, 129, 0.04)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '1rem'
        }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Clock size={13} /> Last Successful Backup
            </div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, marginTop: '0.25rem', color: isHealthy ? '#10b981' : '#eab308' }}>
              {lastTimeStr}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Calendar size={13} /> Next Scheduled Run
            </div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, marginTop: '0.25rem' }}>
              {cfg.enabled ? `Daily at ${cfg.scheduleTime || '21:00'} (Nightly)` : 'Disabled in settings'}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <HardDrive size={13} /> Vault Storage
            </div>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, marginTop: '0.25rem' }}>
              {statusData?.totalSizeMb || '0.00'} MB ({backupsList.length} archives)
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
            <button
              onClick={handleTriggerBackup}
              disabled={isBackingUp}
              style={{
                background: isBackingUp ? 'var(--border-strong)' : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                color: '#fff',
                border: 'none',
                borderRadius: '0.65rem',
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: isBackingUp ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                boxShadow: isBackingUp ? 'none' : '0 4px 12px rgba(16, 185, 129, 0.3)'
              }}
            >
              {isBackingUp ? (
                <>
                  <RefreshCw size={15} className="animate-spin" /> Archiving...
                </>
              ) : (
                <>
                  <Zap size={15} /> Backup Now
                </>
              )}
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div style={{
          display: 'flex',
          borderBottom: '1px solid var(--border-subtle)',
          padding: '0 1.75rem',
          background: 'var(--bg-elevated)',
          gap: '1.5rem'
        }}>
          {[
            { id: 'vault', label: 'Backup Vault & Archives', icon: <FileArchive size={16} /> },
            { id: 'settings', label: 'Schedule, WhatsApp & Cloud', icon: <Settings size={16} /> },
            { id: 'restore', label: '1-Click Disaster Recovery', icon: <RotateCcw size={16} /> }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                background: 'none',
                border: 'none',
                borderBottom: activeTab === tab.id ? '2px solid #10b981' : '2px solid transparent',
                color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)',
                fontWeight: activeTab === tab.id ? 700 : 500,
                fontSize: '0.88rem',
                padding: '0.85rem 0',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                transition: 'all 0.15s ease'
              }}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        {/* Body Content */}
        <div style={{
          padding: '1.5rem 1.75rem',
          overflowY: 'auto',
          flex: 1
        }}>
          {/* TAB 1: VAULT */}
          {activeTab === 'vault' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700 }}>
                    Stored Backup Archives
                  </h4>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Primary Folder: <code style={{ background: 'var(--bg-elevated)', padding: '0.1rem 0.35rem', borderRadius: '4px' }}>{cfg.primaryDestination || 'C:\\BusySync\\Backups'}</code>
                  </p>
                </div>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Auto-retention keeps last {cfg.retentionCount || 14} backups
                </span>
              </div>

              {backupsList.length === 0 ? (
                <div style={{
                  padding: '3rem 1.5rem',
                  textAlign: 'center',
                  background: 'var(--bg-elevated)',
                  borderRadius: '1rem',
                  border: '1px dashed var(--border-strong)'
                }}>
                  <Database size={36} style={{ color: 'var(--text-muted)', margin: '0 auto 0.75rem' }} />
                  <p style={{ margin: 0, fontWeight: 600 }}>No backup archives in vault yet</p>
                  <p style={{ margin: '0.35rem 0 1.25rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Click &ldquo;Backup Now&rdquo; above or let the nightly automated scheduler create your first archive.
                  </p>
                  <button
                    onClick={handleTriggerBackup}
                    disabled={isBackingUp}
                    style={{
                      background: '#10b981',
                      color: '#fff',
                      border: 'none',
                      padding: '0.55rem 1.25rem',
                      borderRadius: '0.5rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Take First Backup Now
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {backupsList.map(item => (
                    <div
                      key={item.fileName}
                      style={{
                        padding: '0.85rem 1rem',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '0.75rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        transition: 'border-color 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: 1, minWidth: 0 }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '0.5rem',
                          background: 'rgba(16, 185, 129, 0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#10b981',
                          flexShrink: 0
                        }}>
                          <FileArchive size={20} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{
                            fontWeight: 600,
                            fontSize: '0.88rem',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis'
                          }}>
                            {item.fileName}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '0.15rem', flexWrap: 'wrap' }}>
                            <span>{new Date(item.createdAt).toLocaleString('en-IN')}</span>
                            <span>•</span>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.sizeMb} MB</span>
                            {item.secondaryMirrored && (
                              <>
                                <span>•</span>
                                <span style={{ color: '#10b981', fontWeight: 600 }}>Mirrored to USB/Drive 🪞</span>
                              </>
                            )}
                            {verifiedMap[item.fileName] !== undefined && (
                              <>
                                <span>•</span>
                                <span style={{ color: verifiedMap[item.fileName] ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                                  {verifiedMap[item.fileName] ? 'Verified ✅' : 'Corrupt ❌'}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                        <button
                          onClick={() => setRestoreConfirmFile(item)}
                          disabled={restoringFile === item.fileName}
                          title="Restore system from this backup snapshot"
                          style={{
                            background: 'rgba(239, 68, 68, 0.1)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            color: '#ef4444',
                            padding: '0.45rem 0.75rem',
                            borderRadius: '0.5rem',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem'
                          }}
                        >
                          <RotateCcw size={14} /> Restore
                        </button>
                        {cfg.cloudSyncEnabled && (
                          <button
                            onClick={() => handleCloudSync(item.fileName)}
                            disabled={cloudSyncingFile === item.fileName}
                            title="Dispatch backup event to Cloud Webhook"
                            style={{
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--border-subtle)',
                              color: '#3b82f6',
                              padding: '0.45rem 0.65rem',
                              borderRadius: '0.5rem',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem'
                            }}
                          >
                            {cloudSyncingFile === item.fileName ? (
                              <RefreshCw size={14} className="animate-spin" />
                            ) : (
                              <Cloud size={14} />
                            )}
                            Sync
                          </button>
                        )}
                        <button
                          onClick={() => handleDownload(item.fileName)}
                          title="Download ZIP to PC"
                          style={{
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                            padding: '0.45rem 0.75rem',
                            borderRadius: '0.5rem',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem'
                          }}
                        >
                          <Download size={14} /> Download
                        </button>
                        <button
                          onClick={() => handleVerify(item.fileName)}
                          disabled={verifyingFile === item.fileName}
                          title="Verify SHA-256 and ZIP Integrity"
                          style={{
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-primary)',
                            padding: '0.45rem 0.65rem',
                            borderRadius: '0.5rem',
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem'
                          }}
                        >
                          {verifyingFile === item.fileName ? (
                            <RefreshCw size={14} className="animate-spin" />
                          ) : (
                            <CheckCircle2 size={14} color="#10b981" />
                          )}
                          Verify
                        </button>
                        <button
                          onClick={() => handleDelete(item.fileName)}
                          title="Delete archive from disk"
                          style={{
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-subtle)',
                            color: '#ef4444',
                            padding: '0.45rem',
                            borderRadius: '0.5rem',
                            cursor: 'pointer'
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SETTINGS */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveConfig} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Enable Switch */}
              <div style={{
                padding: '1rem',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Automated Nightly Backup Daemon</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Runs silently in the background via local node-cron worker with atomic SQLite hot-snapshotting
                  </div>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={configForm.enabled}
                    onChange={(e) => setConfigForm(p => ({ ...p, enabled: e.target.checked }))}
                    style={{ width: '20px', height: '20px', accentColor: '#10b981' }}
                  />
                </label>
              </div>

              {/* Schedule Timing & Frequency */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '1rem'
              }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Scheduled Backup Time (24h)
                  </label>
                  <input
                    type="time"
                    value={configForm.scheduleTime}
                    onChange={(e) => setConfigForm(p => ({ ...p, scheduleTime: e.target.value }))}
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.85rem',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.5rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.9rem'
                    }}
                  />
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    Recommended: 21:00 (9:00 PM) after store counter closes
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Retention Count (Auto-Prune)
                  </label>
                  <select
                    value={configForm.retentionCount}
                    onChange={(e) => setConfigForm(p => ({ ...p, retentionCount: Number(e.target.value) }))}
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.85rem',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.5rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.9rem'
                    }}
                  >
                    <option value={7}>Keep last 7 backups (1 week)</option>
                    <option value={14}>Keep last 14 backups (2 weeks - Recommended)</option>
                    <option value={30}>Keep last 30 backups (1 month)</option>
                    <option value={60}>Keep last 60 backups (2 months)</option>
                  </select>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    Older archives will be deleted automatically to preserve disk space
                  </div>
                </div>
              </div>

              {/* Primary Destination */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                    Primary Destination Folder
                  </label>
                  {primaryValid.checked && (
                    <span style={{
                      fontSize: '0.72rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      color: primaryValid.valid ? '#10b981' : '#ef4444',
                      fontWeight: 600
                    }}>
                      {primaryValid.valid ? <CheckCircle size={13} /> : <AlertTriangle size={13} />}
                      {primaryValid.valid ? 'Verified Writable' : (primaryValid.error || 'Invalid Path')}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="text"
                    value={configForm.primaryDestination}
                    onChange={(e) => {
                      const val = e.target.value;
                      setConfigForm(p => ({ ...p, primaryDestination: val }));
                      validatePath(val, true);
                    }}
                    onBlur={() => validatePath(configForm.primaryDestination, true)}
                    placeholder="C:\BusySync\Backups"
                    style={{
                      flex: 1,
                      padding: '0.6rem 0.85rem',
                      background: 'var(--bg-elevated)',
                      border: `1px solid ${primaryValid.checked && !primaryValid.valid ? '#ef4444' : 'var(--border-subtle)'}`,
                      borderRadius: '0.5rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.88rem'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleBrowseFolder('primary')}
                    disabled={browsingTarget === 'primary'}
                    title="Browse local computer folders"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.5rem',
                      padding: '0.6rem 0.95rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <FolderOpen size={15} color="#3b82f6" />
                    {browsingTarget === 'primary' ? 'Browsing...' : 'Browse Folder'}
                  </button>
                </div>

                {/* Quick-Pick Drive Chips */}
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.45rem' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginRight: '0.2rem' }}>Quick Pick Drive:</span>
                  {(systemDrives.length > 0 ? systemDrives : [
                    { letter: 'C:', recommendedPrimary: 'C:\\BusySync\\Backups', freeGb: 100 },
                    { letter: 'D:', recommendedPrimary: 'D:\\BusySync\\Backups', freeGb: 250 }
                  ]).map((drv, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        const pathVal = drv.recommendedPrimary || `${drv.letter}\\BusySync\\Backups`;
                        setConfigForm(p => ({ ...p, primaryDestination: pathVal }));
                        validatePath(pathVal, true);
                      }}
                      style={{
                        background: configForm.primaryDestination?.startsWith(drv.letter) ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-elevated)',
                        border: `1px solid ${configForm.primaryDestination?.startsWith(drv.letter) ? '#3b82f6' : 'var(--border-subtle)'}`,
                        color: configForm.primaryDestination?.startsWith(drv.letter) ? '#3b82f6' : 'var(--text-secondary)',
                        borderRadius: '0.4rem',
                        padding: '0.2rem 0.55rem',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem'
                      }}
                    >
                      <HardDrive size={11} />
                      {drv.letter} ({drv.freeGb} GB Free)
                    </button>
                  ))}
                </div>
              </div>

              {/* Secondary / External Mirror Destination */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                    Secondary Mirror Path (USB Pen Drive / External Disk)
                  </label>
                  {configForm.secondaryDestination && secondaryValid.checked && (
                    <span style={{
                      fontSize: '0.72rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      color: secondaryValid.valid ? '#10b981' : '#ef4444',
                      fontWeight: 600
                    }}>
                      {secondaryValid.valid ? <CheckCircle size={13} /> : <AlertTriangle size={13} />}
                      {secondaryValid.valid ? 'Mirror Ready' : (secondaryValid.error || 'Drive Offline')}
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="text"
                    value={configForm.secondaryDestination}
                    onChange={(e) => {
                      const val = e.target.value;
                      setConfigForm(p => ({ ...p, secondaryDestination: val }));
                      validatePath(val, false);
                    }}
                    onBlur={() => validatePath(configForm.secondaryDestination, false)}
                    placeholder="e.g. D:\Backups or E:\BusyBackup_USB (Optional)"
                    style={{
                      flex: 1,
                      padding: '0.6rem 0.85rem',
                      background: 'var(--bg-elevated)',
                      border: `1px solid ${configForm.secondaryDestination && secondaryValid.checked && !secondaryValid.valid ? '#ef4444' : 'var(--border-subtle)'}`,
                      borderRadius: '0.5rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.88rem'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleBrowseFolder('secondary')}
                    disabled={browsingTarget === 'secondary'}
                    title="Browse USB pen drive or external disk"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.5rem',
                      padding: '0.6rem 0.95rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <FolderOpen size={15} color="#10b981" />
                    {browsingTarget === 'secondary' ? 'Browsing...' : 'Browse USB'}
                  </button>
                  {configForm.secondaryDestination && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfigForm(p => ({ ...p, secondaryDestination: '' }));
                        setSecondaryValid({ checked: false, valid: true, error: '' });
                      }}
                      title="Clear secondary mirror"
                      style={{
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '0.5rem',
                        padding: '0.6rem 0.75rem',
                        color: 'var(--text-muted)',
                        fontSize: '0.78rem',
                        cursor: 'pointer'
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                  When configured, every backup ZIP is automatically mirrored to this drive for offline ransomware &amp; hardware failure protection.
                </div>
              </div>

              {/* Automated WhatsApp Notifications */}
              <div style={{
                padding: '1.15rem',
                background: 'rgba(37, 211, 102, 0.05)',
                border: '1px solid rgba(37, 211, 102, 0.25)',
                borderRadius: '0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Smartphone size={18} color="#25D366" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>WhatsApp Daily Backup Reports</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Send instant backup completion status, size &amp; USB mirror alerts to the business owner
                      </div>
                    </div>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={configForm.whatsappAlertEnabled}
                      onChange={(e) => setConfigForm(p => ({ ...p, whatsappAlertEnabled: e.target.checked }))}
                      style={{ width: '18px', height: '18px', accentColor: '#25D366' }}
                    />
                  </label>
                </div>

                {configForm.whatsappAlertEnabled && (
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
                    <input
                      type="text"
                      value={configForm.whatsappAlertPhone}
                      onChange={(e) => setConfigForm(p => ({ ...p, whatsappAlertPhone: e.target.value }))}
                      placeholder="Enter 10-digit owner WhatsApp number (e.g. 9876543210)"
                      style={{
                        flex: 1,
                        padding: '0.55rem 0.85rem',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '0.5rem',
                        color: 'var(--text-primary)',
                        fontSize: '0.85rem'
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleTestWhatsApp}
                      disabled={testingWa || !configForm.whatsappAlertPhone}
                      style={{
                        background: '#25D366',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '0.5rem',
                        padding: '0.55rem 1rem',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: testingWa || !configForm.whatsappAlertPhone ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {testingWa ? <RefreshCw size={13} className="animate-spin" /> : <Send size={13} />}
                      Test Alert
                    </button>
                  </div>
                )}
              </div>

              {/* Cloud Sync Webhook (Google Drive / S3 / Zapier) */}
              <div style={{
                padding: '1.15rem',
                background: 'rgba(59, 130, 246, 0.05)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                borderRadius: '0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Cloud size={18} color="#3b82f6" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Cloud Webhook Integration</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Post backup receipts &amp; SHA-256 signatures to Make.com, Zapier, or Google Drive endpoints
                      </div>
                    </div>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={configForm.cloudSyncEnabled}
                      onChange={(e) => setConfigForm(p => ({ ...p, cloudSyncEnabled: e.target.checked }))}
                      style={{ width: '18px', height: '18px', accentColor: '#3b82f6' }}
                    />
                  </label>
                </div>

                {configForm.cloudSyncEnabled && (
                  <input
                    type="url"
                    value={configForm.cloudWebhookUrl}
                    onChange={(e) => setConfigForm(p => ({ ...p, cloudWebhookUrl: e.target.value }))}
                    placeholder="https://hook.eu1.make.com/... or cloud endpoint"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.85rem',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.5rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem'
                    }}
                  />
                )}
              </div>

              {/* What to include */}
              <div style={{
                padding: '1rem',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>Archive Contents</div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={configForm.includeBusyMdb}
                    onChange={(e) => setConfigForm(p => ({ ...p, includeBusyMdb: e.target.checked }))}
                    style={{ accentColor: '#10b981' }}
                  />
                  <span>Include Busy ERP Access Database (*.MDB, *.BDS, *.DBF)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={configForm.includeInternalDb}
                    onChange={(e) => setConfigForm(p => ({ ...p, includeInternalDb: e.target.checked }))}
                    style={{ accentColor: '#10b981' }}
                  />
                  <span>Include BusySync Internal SQLite Data (Zero-WAL hot snapshot), Settings &amp; Licenses</span>
                </label>
              </div>

              {/* Save Button */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="submit"
                  disabled={savingConfig}
                  style={{
                    background: '#10b981',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '0.65rem',
                    padding: '0.65rem 1.75rem',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: savingConfig ? 'not-allowed' : 'pointer'
                  }}
                >
                  {savingConfig ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: DISASTER RECOVERY & 1-CLICK RESTORE */}
          {activeTab === 'restore' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{
                padding: '1.25rem',
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '0.85rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#ef4444', fontWeight: 700, marginBottom: '0.35rem' }}>
                  <AlertTriangle size={18} /> 1-Click Disaster Recovery Console
                </div>
                <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                  Restore your entire Busy ERP accounting records, SQLite ledgers, and configurations in under 30 seconds. A pre-restore safety checkpoint is automatically taken first.
                </p>
              </div>

              {/* Quick 1-Click Restore Action Card */}
              <div style={{
                padding: '1.25rem',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.85rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem'
              }}>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <RotateCcw size={18} color="#10b981" /> Select Archive to Restore
                </div>

                {backupsList.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    No backup archives found. Create a backup first from the Backup Vault tab.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                      <select
                        value={restoreConfirmFile?.fileName || backupsList[0]?.fileName || ''}
                        onChange={(e) => {
                          const found = backupsList.find(b => b.fileName === e.target.value);
                          if (found) setRestoreConfirmFile(found);
                        }}
                        style={{
                          flex: 1,
                          padding: '0.6rem 0.85rem',
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-subtle)',
                          borderRadius: '0.5rem',
                          color: 'var(--text-primary)',
                          fontSize: '0.88rem'
                        }}
                      >
                        {backupsList.map(b => (
                          <option key={b.fileName} value={b.fileName}>
                            {b.fileName} ({b.sizeMb} MB - {new Date(b.createdAt).toLocaleDateString()})
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={() => {
                          const target = restoreConfirmFile || backupsList[0];
                          if (target) setRestoreConfirmFile(target);
                        }}
                        style={{
                          background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '0.5rem',
                          padding: '0.6rem 1.25rem',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.45rem',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <RotateCcw size={15} /> 1-Click Restore
                      </button>
                    </div>

                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Shield size={14} color="#10b981" />
                      <span>Zero-risk guarantee: An automated safety backup checkpoint is always generated before replacing files.</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Protocol Instructions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.75rem',
                  display: 'flex',
                  gap: '0.85rem'
                }}>
                  <div style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    background: '#10b981',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    flexShrink: 0
                  }}>1</div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Locate the Latest Backup ZIP</div>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Download the latest archive from the <strong>Backup Vault</strong> tab or retrieve it from your secondary USB Pen Drive.
                    </p>
                  </div>
                </div>

                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.75rem',
                  display: 'flex',
                  gap: '0.85rem'
                }}>
                  <div style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    background: '#10b981',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    flexShrink: 0
                  }}>2</div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Extract Data onto New / Clean Machine</div>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Open the ZIP file. Inside you will find:
                    </p>
                    <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.2rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      <li><code>busy_data/</code>: Place these MDB/BDS files back into your Busy company data directory.</li>
                      <li><code>database/dev.db</code>: Place into BusySync backend folder to restore all CRM, vouchers &amp; sync logs.</li>
                      <li><code>config/</code>: Restores your licenses and system configurations without reactivating.</li>
                    </ul>
                  </div>
                </div>

                <div style={{
                  padding: '1rem',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.75rem',
                  display: 'flex',
                  gap: '0.85rem'
                }}>
                  <div style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    background: '#10b981',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    flexShrink: 0
                  }}>3</div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Start Busy ERP &amp; BusySync</div>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Run BusySync Setup. The application will immediately bind with the restored database and resume operations seamlessly.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RESTORE CONFIRMATION MODAL OVERLAY */}
        {restoreConfirmFile && (
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10005,
            padding: '1.5rem'
          }}>
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: '1rem',
              maxWidth: '520px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.8)',
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#ef4444' }}>
                <AlertCircle size={28} />
                <div>
                  <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Confirm 1-Click System Restore</h4>
                  <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    You are restoring state from snapshot archive
                  </p>
                </div>
              </div>

              <div style={{
                background: 'var(--bg-elevated)',
                padding: '0.85rem 1rem',
                borderRadius: '0.65rem',
                border: '1px solid var(--border-subtle)',
                fontSize: '0.82rem'
              }}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{restoreConfirmFile.fileName}</div>
                <div style={{ color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  Archive Size: {restoreConfirmFile.sizeMb} MB • Date: {new Date(restoreConfirmFile.createdAt).toLocaleString()}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.82rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={restoreOptions.restoreInternalDb}
                    onChange={(e) => setRestoreOptions(p => ({ ...p, restoreInternalDb: e.target.checked }))}
                    style={{ accentColor: '#10b981' }}
                  />
                  <span>Restore Internal SQLite Database (CRM, vouchers, logs)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={restoreOptions.restoreBusyMdb}
                    onChange={(e) => setRestoreOptions(p => ({ ...p, restoreBusyMdb: e.target.checked }))}
                    style={{ accentColor: '#10b981' }}
                  />
                  <span>Restore Busy ERP Company Databases (*.MDB, *.BDS)</span>
                </label>
              </div>

              <div style={{
                padding: '0.75rem',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                borderRadius: '0.5rem',
                fontSize: '0.75rem',
                color: '#10b981',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem'
              }}>
                <ShieldCheck size={16} />
                <span>A Pre-Restore Safety Checkpoint will be automatically captured first.</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setRestoreConfirmFile(null)}
                  disabled={restoringFile !== null}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                    borderRadius: '0.5rem',
                    padding: '0.6rem 1.25rem',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleRestore(restoreConfirmFile.fileName)}
                  disabled={restoringFile !== null}
                  style={{
                    background: '#ef4444',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '0.5rem',
                    padding: '0.6rem 1.25rem',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: restoringFile !== null ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem'
                  }}
                >
                  {restoringFile !== null ? <RefreshCw size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                  Confirm &amp; Restore Now
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

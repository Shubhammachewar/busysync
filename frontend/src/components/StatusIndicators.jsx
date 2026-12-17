import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Wifi, WifiOff, MessageSquare, ShieldCheck, RefreshCw, Zap, Server, 
  ExternalLink, X, ChevronRight 
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { getSoftwareMeta } from '../utils/softwareBadge';

const StatusIndicators = () => {
  const navigate = useNavigate();
  const { selectedCompany, activeCompanyId } = useAuth();
  const softwareMeta = getSoftwareMeta(selectedCompany);
  const softwareKey = softwareMeta?.key || 'BUSY';
  const isAdv = softwareKey === 'ADV';
  const companyCode = selectedCompany?.companyCode || selectedCompany?.code || '';
  
  // 1. Internet Connection State
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // 2. WhatsApp Status State
  const [waStatus, setWaStatus] = useState('INITIALIZING');

  // 3. System Diagnostics State
  const [sysHealth, setSysHealth] = useState({ status: 'OK', memoryMb: 0, uptime: 0, database: 'OK', cloudflareTunnel: null, busyServer: null, advEngine: null, advAutoShare: null });
  const [bdsWatcher, setBdsWatcher] = useState({ status: 'ACTIVE', isEnabled: true, totalTriggers: 0 });
  const [advWatcher, setAdvWatcher] = useState(null);
  const [builderStatus, setBuilderStatus] = useState(null);
  const [isRepairing, setIsRepairing] = useState(false);
  const [showDiagModal, setShowDiagModal] = useState(false);
  const [isTriggeringBds, setIsTriggeringBds] = useState(false);
  const [isTestingBusy981, setIsTestingBusy981] = useState(false);
  const [isTriggeringAdv, setIsTriggeringAdv] = useState(false);
  const [isRestartingAdvWatcher, setIsRestartingAdvWatcher] = useState(false);

  // Auto-hide references & timers
  const diagContainerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const inactivityTimerRef = useRef(null);

  const resetInactivityTimer = useCallback(() => {
    if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    inactivityTimerRef.current = setTimeout(() => {
      setShowDiagModal(false);
    }, 12000); // Auto-hide after 12s of no use
  }, []);

  const handleMouseEnter = () => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (showDiagModal) {
      resetInactivityTimer();
    }
  };

  const handleMouseLeave = () => {
    if (showDiagModal) {
      hideTimerRef.current = setTimeout(() => {
        setShowDiagModal(false);
      }, 1500); // Graceful 1.5s auto-hide after mouse leaves
    }
  };

  useEffect(() => {
    if (!showDiagModal) return;

    resetInactivityTimer();

    const handleClickOutside = (e) => {
      if (diagContainerRef.current && !diagContainerRef.current.contains(e.target)) {
        setShowDiagModal(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowDiagModal(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (inactivityTimerRef.current) clearTimeout(inactivityTimerRef.current);
    };
  }, [showDiagModal, resetInactivityTimer]);

  // Internet Listeners & Network Ping
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const checkNetwork = async () => {
      if (!navigator.onLine) {
        setIsOnline(false);
        return;
      }
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);
        await fetch('https://1.1.1.1', { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
        clearTimeout(timeoutId);
        setIsOnline(true);
      } catch {
        setIsOnline(navigator.onLine);
      }
    };

    const netInterval = setInterval(checkNetwork, 15000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(netInterval);
    };
  }, []);

  const getAuthHeaders = useCallback((withJson = false) => {
    const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
    return {
      ...(withJson ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(activeCompanyId ? { 'x-company-id': activeCompanyId } : {}),
      ...(companyCode ? { 'x-company-code': companyCode } : {})
    };
  }, [activeCompanyId, companyCode]);

  // WhatsApp & System Diagnostics Polling
  const fetchDiagnostics = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        software: softwareKey,
        ...(activeCompanyId ? { companyId: activeCompanyId } : {}),
        ...(companyCode ? { companyCode } : {})
      }).toString();
      const res = await fetch(`/api/system/health-diagnostics?${qs}`);
      let busySrv = null;
      if (res.ok) {
        const data = await res.json();
        busySrv = data.busyServer || null;
        if (!isAdv && !busySrv) {
          try {
            const bRes = await fetch('/api/busy-web/status');
            if (bRes.ok) busySrv = await bRes.json();
          } catch (_) {}
        }
        setSysHealth({
          status: data.status || 'OK',
          memoryMb: data.memory?.rssMb || 0,
          uptime: data.uptime || 0,
          database: data.database?.status || 'OK',
          cloudflareTunnel: data.cloudflareTunnel || null,
          busyServer: isAdv ? null : busySrv,
          advEngine: data.advEngine || null,
          advAutoShare: data.advAutoShare || null
        });
        setWaStatus(data.whatsapp?.status || 'DISCONNECTED');
        if (data.bdsWatcher) setBdsWatcher(data.bdsWatcher);
        if (data.advWatcher !== undefined) setAdvWatcher(data.advWatcher);
        if (data.communityBuilder) setBuilderStatus(data.communityBuilder);
      }
    } catch {
      let fallbackBusy = null;
      if (!isAdv) {
        try {
          const bRes = await fetch('/api/busy-web/status');
          if (bRes.ok) fallbackBusy = await bRes.json();
        } catch (_) {}
      }
      setSysHealth({ status: 'OFFLINE', memoryMb: 0, uptime: 0, database: 'UNAVAILABLE', cloudflareTunnel: null, busyServer: fallbackBusy, advEngine: null, advAutoShare: null });
      setWaStatus('DISCONNECTED');
    }
  }, [softwareKey, activeCompanyId, companyCode, isAdv]);

  useEffect(() => {
    fetchDiagnostics();
    const interval = setInterval(fetchDiagnostics, 10000);
    return () => clearInterval(interval);
  }, [fetchDiagnostics]);

  const triggerSelfRepair = async () => {
    setIsRepairing(true);
    try {
      const res = await fetch(`/api/system/self-repair`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          software: softwareKey,
          companyId: activeCompanyId || '',
          companyCode
        })
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success !== false) {
        toast.success(json.message || 'System self-repair completed');
        await fetchDiagnostics();
      } else {
        toast.error(json.error || 'Self-repair encountered an issue');
      }
    } catch {
      toast.error('Network error during self-repair');
    }
    setIsRepairing(false);
  };

  const handleTriggerAdvSync = async (e) => {
    if (e) e.stopPropagation();
    setIsTriggeringAdv(true);
    try {
      const res = await fetch('/api/adv/sync', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ companyCode: companyCode || undefined, isAsync: true })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        toast.success('⚡ AdvPACK Real-Time Sync triggered!');
        setTimeout(fetchDiagnostics, 1000);
      } else {
        toast.error(data.error || 'Failed to trigger AdvPACK sync');
      }
    } catch (_) {
      toast.error('Connection error triggering AdvPACK sync');
    } finally {
      setIsTriggeringAdv(false);
    }
  };

  const handleRestartAdvWatcher = async (e) => {
    if (e) e.stopPropagation();
    setIsRestartingAdvWatcher(true);
    try {
      const res = await fetch('/api/adv/watcher/restart', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({})
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        toast.success('🔄 AdvPACK Watcher restarted');
        await fetchDiagnostics();
      } else {
        toast.error(data.error || 'Failed to restart AdvPACK Watcher');
      }
    } catch (_) {
      toast.error('Connection error restarting AdvPACK Watcher');
    } finally {
      setIsRestartingAdvWatcher(false);
    }
  };

  const handleTriggerBdsSync = async (e) => {
    if (e) e.stopPropagation();
    setIsTriggeringBds(true);
    try {
      const res = await fetch(`/api/dashboards/settings/bds-watcher/trigger`, {
        method: 'POST'
      });
      if (res.ok) {
        toast.success('⚡ Real-time BDS Sync triggered!');
        setTimeout(fetchDiagnostics, 1000);
      } else {
        toast.error('Failed to trigger BDS sync');
      }
    } catch (_) {
      toast.error('Connection error triggering BDS sync');
    } finally {
      setIsTriggeringBds(false);
    }
  };

  const handleTestBusy981 = async (e) => {
    if (e) e.stopPropagation();
    setIsTestingBusy981(true);
    try {
      const res = await fetch('/api/busy-web/status');
      if (res.ok) {
        const data = await res.json();
        setSysHealth(prev => ({ ...prev, busyServer: data }));
        if (data.online) {
          toast.success(`BUSY 21 Server Online on Port ${data.port || 981} (${data.latencyMs || 0}ms)`);
        } else {
          toast('Port 981 Offline • Direct BDS Mode is active', { icon: 'ℹ️' });
        }
      }
    } catch (_) {
      toast.error('Unable to reach BUSY 981 probe');
    } finally {
      setIsTestingBusy981(false);
    }
  };

  // WhatsApp Status Properties
  let waColor = '#ef4444';
  let waGlow = '0 0 8px rgba(239, 68, 68, 0.7)';
  let waLabel = 'WhatsApp: Disconnected / QR Mode (Click to connect)';

  if (waStatus === 'CONNECTED' || waStatus === 'READY') {
    waColor = '#10b981';
    waGlow = '0 0 8px rgba(16, 185, 129, 0.8)';
    waLabel = 'WhatsApp: Active & Connected';
  } else if (waStatus === 'INITIALIZING' || waStatus === 'AUTHENTICATING' || waStatus === 'CONNECTING') {
    waColor = '#f59e0b';
    waGlow = '0 0 8px rgba(245, 158, 11, 0.8)';
    waLabel = 'WhatsApp: Initializing / Connecting...';
  } else if (waStatus === 'STANDBY') {
    waColor = '#8b5cf6';
    waGlow = '0 0 8px rgba(139, 92, 246, 0.8)';
    waLabel = 'WhatsApp: Standby Mode (Click to reconnect)';
  } else {
    waColor = '#ef4444';
    waGlow = '0 0 8px rgba(239, 68, 68, 0.8)';
    if (waStatus === 'QR_READY' || waStatus === 'NEED_QR') {
      waLabel = 'WhatsApp: QR Code Mode (Click to scan)';
    }
  }

  // Internet Status Properties
  const internetColor = isOnline ? '#10b981' : '#ef4444';
  const internetGlow = isOnline ? '0 0 8px rgba(16, 185, 129, 0.8)' : '0 0 8px rgba(239, 68, 68, 0.8)';
  const internetLabel = isOnline ? 'Internet: Connected' : 'Internet: Disconnected';

  // Cloudflare Status Properties
  const cfStatus = sysHealth.cloudflareTunnel;
  const isCfOnline = cfStatus?.running && !!cfStatus?.publicUrl;
  const isCfStarting = cfStatus?.starting;

  // System Health Status
  const isHealthy = sysHealth.status === 'HEALTHY' || sysHealth.status === 'OK';
  const sysColor = isHealthy ? '#10b981' : '#ef4444';

  // BDS Watcher & Standalone Mode Properties (non-ADV)
  const isStandalone = bdsWatcher?.status === 'STANDALONE_MODE';
  const isWatcherActive = isStandalone || (bdsWatcher?.isEnabled !== false && bdsWatcher?.status === 'ACTIVE');
  const isWatcherSyncing = bdsWatcher?.status === 'SYNCING';
  const watcherColor = isWatcherSyncing ? '#f59e0b' : (isWatcherActive ? '#10b981' : '#94a3b8');

  // AdvPACK / PFA 9.1 Properties (ADV only)
  const advEngine = sysHealth.advEngine;
  const advAutoShare = sysHealth.advAutoShare;
  const isAdvSyncing = Boolean(advWatcher?.isSyncRunning || isTriggeringAdv);
  const isAdvWatcherActive = Boolean(advWatcher?.isWatching && advWatcher?.exists !== false);
  const advWatcherColor = isAdvSyncing ? '#f59e0b' : (isAdvWatcherActive ? '#10b981' : (advWatcher?.exists === false ? '#ef4444' : '#94a3b8'));
  const advEngineOk = Boolean(advEngine?.datExists && !advEngine?.fileLocked && !advEngine?.reindexPending);
  const advEngineColor = advEngine?.datExists
    ? (advEngine?.fileLocked || advEngine?.reindexPending ? '#f59e0b' : '#10b981')
    : '#ef4444';

  // BUSY 981 Server Status Properties (non-ADV)
  const busy981 = sysHealth.busyServer;
  const isBusy981Online = !!(busy981?.online || busy981?.reachable || busy981?.status === 'ONLINE');
  const busy981Color = isBusy981Online ? '#10b981' : '#f59e0b';

  const activeHeaderSyncing = isAdv ? isAdvSyncing : isWatcherSyncing;
  const statusTooltip = isAdv
    ? `System Resilience: ${isHealthy ? '100% Protected (WAL Mode)' : 'System Alert'} • Mode: ${isAdvSyncing ? 'Syncing AdvPACK...' : isAdvWatcherActive ? 'AdvWatcher Live' : 'Watcher Inactive'} • Engine: FoxPro 9.1 / PFA (${advEngine?.companyCode || companyCode || 'PFA'})`
    : `System Resilience: ${isHealthy ? '100% Protected (WAL Mode)' : 'System Alert'} • Mode: ${isStandalone ? 'Standalone Web ERP / POS (SQLite)' : (isWatcherSyncing ? 'Syncing...' : isWatcherActive ? 'Live BDS Sync' : 'Disabled')} • BUSY: ${isBusy981Online ? 'Online (Port 981)' : (isStandalone ? 'Standalone Mode (BUSY Not Required)' : 'Offline (Direct BDS Mode)')}`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0, position: 'relative' }}>
      {/* System Resilience & Health Container (Auto-hide on idle / mouse leave) */}
      <div 
        ref={diagContainerRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
      >
        <div 
          onClick={() => setShowDiagModal(prev => !prev)}
          title={statusTooltip}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.35rem',
            background: activeHeaderSyncing ? 'rgba(245, 158, 11, 0.12)' : 'var(--glass-bg-subtle)',
            border: activeHeaderSyncing ? '1px solid rgba(245, 158, 11, 0.4)' : 'var(--border-subtle)',
            borderRadius: '9999px',
            padding: '0 0.55rem',
            height: '30px',
            boxShadow: 'var(--shadow-sm)',
            cursor: 'pointer',
            transition: 'all var(--transition-fast)'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--accent-primary)';
            e.currentTarget.style.background = 'var(--glass-bg-hover)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = activeHeaderSyncing ? 'rgba(245, 158, 11, 0.4)' : 'transparent';
            e.currentTarget.style.background = activeHeaderSyncing ? 'rgba(245, 158, 11, 0.12)' : 'var(--glass-bg-subtle)';
          }}
        >
          <span 
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: activeHeaderSyncing ? '#f59e0b' : sysColor,
              boxShadow: `0 0 8px ${activeHeaderSyncing ? '#f59e0b' : sysColor}`,
              display: 'inline-block',
              flexShrink: 0
            }} 
          />
          <ShieldCheck size={13} style={{ color: activeHeaderSyncing ? '#f59e0b' : sysColor, flexShrink: 0 }} />
          {activeHeaderSyncing && (
            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#f59e0b' }}>
              SYNC
            </span>
          )}
        </div>

        {/* Quick Diagnostics Popover */}
        {showDiagModal && (
          <div style={{
            position: 'absolute',
            top: '38px',
            right: '0',
            width: '330px',
            background: 'var(--bg-secondary, #ffffff)',
            border: '1px solid var(--border-subtle, #e2e8f0)',
            borderRadius: '14px',
            boxShadow: '0 12px 30px -5px rgba(0,0,0,0.18)',
            padding: '14px',
            zIndex: 9999,
            color: 'var(--text-primary, #0f172a)',
            fontSize: '12px'
          }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <strong style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                <ShieldCheck size={17} color="#10b981" /> System Health
              </strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '10px', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                  WAL PROTECTED
                </span>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setShowDiagModal(false); }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-tertiary, #94a3b8)',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    borderRadius: '4px'
                  }}
                  title="Close"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {isAdv ? (
              <>
                {/* ── ADV CARD 1: AdvPACK Watcher (Live Folder Sync) ── */}
                <div style={{
                  background: 'var(--glass-bg-subtle, rgba(0,0,0,0.02))',
                  border: isAdvSyncing ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid var(--border-subtle, rgba(0,0,0,0.08))',
                  borderRadius: '10px',
                  padding: '10px',
                  marginBottom: '8px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '12px' }}>
                      <Zap size={14} color={advWatcherColor} className={isAdvSyncing ? 'spin' : ''} />
                      <span>AdvPACK Watcher</span>
                    </div>
                    <span style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '9999px',
                      background: isAdvSyncing ? 'rgba(245, 158, 11, 0.15)' : (isAdvWatcherActive ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.12)'),
                      color: advWatcherColor,
                      border: `1px solid ${isAdvSyncing ? 'rgba(245, 158, 11, 0.3)' : (isAdvWatcherActive ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)')}`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: advWatcherColor }} />
                      {isAdvSyncing ? 'SYNCING...' : isAdvWatcherActive ? 'LIVE WATCHING' : (advWatcher?.exists === false ? 'FOLDER MISSING' : 'STOPPED')}
                    </span>
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--text-secondary, #64748b)', marginBottom: '8px', lineHeight: 1.4 }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={advWatcher?.folderPath || advEngine?.folderPath || 'C:\\pfa91'}>
                      📁 {advWatcher?.folderPath || advEngine?.folderPath || 'Not configured'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', marginTop: '2px', color: 'var(--text-tertiary, #94a3b8)' }}>
                      <span>Triggers: <strong>{advWatcher?.totalTriggers || 0}</strong></span>
                      <span>
                        {advWatcher?.lastFileChanged
                          ? `Last: ${advWatcher.lastFileChanged}${advWatcher?.lastDurationMs ? ` (${advWatcher.lastDurationMs}ms)` : ''}`
                          : '4s Recursive Poller Active'}
                      </span>
                    </div>
                    {advWatcher?.lastError && (
                      <div style={{ fontSize: '10px', color: '#ef4444', marginTop: '2px' }}>
                        Warning: {advWatcher.lastError}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={handleTriggerAdvSync}
                      disabled={isAdvSyncing}
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '5px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: '#8b5cf6',
                        color: '#ffffff',
                        border: 'none',
                        cursor: isAdvSyncing ? 'not-allowed' : 'pointer'
                      }}
                      title="Trigger AdvPACK PFA 9.1 sync now"
                    >
                      <RefreshCw size={11} className={isAdvSyncing ? 'spin' : ''} />
                      {isAdvSyncing ? 'Syncing...' : 'Sync ADV Now'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRestartAdvWatcher}
                      disabled={isRestartingAdvWatcher}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '5px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: 'var(--glass-bg-hover, rgba(0,0,0,0.05))',
                        color: 'var(--text-secondary, #475569)',
                        border: '1px solid var(--border-subtle, rgba(0,0,0,0.1))',
                        cursor: isRestartingAdvWatcher ? 'not-allowed' : 'pointer'
                      }}
                      title="Restart AdvPACK Folder Watcher"
                    >
                      <RefreshCw size={11} className={isRestartingAdvWatcher ? 'spin' : ''} />
                      Restart
                    </button>
                  </div>
                </div>

                {/* ── ADV CARD 2: FoxPro 9.1 / PFA Engine Integrity ── */}
                <div style={{
                  background: 'var(--glass-bg-subtle, rgba(0,0,0,0.02))',
                  border: '1px solid var(--border-subtle, rgba(0,0,0,0.08))',
                  borderRadius: '10px',
                  padding: '10px',
                  marginBottom: '10px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '12px' }}>
                      <Server size={14} color={advEngineColor} />
                      <span>FoxPro 9.1 / PFA Engine</span>
                    </div>
                    <span style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '9999px',
                      background: advEngineOk ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                      color: advEngineColor,
                      border: `1px solid ${advEngineOk ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: advEngineColor }} />
                      {!advEngine?.datExists
                        ? 'TABLE MISSING'
                        : advEngine?.reindexPending
                          ? 'REINDEX NEEDED'
                          : advEngine?.fileLocked
                            ? 'PFA91 LOCKED'
                            : 'FOXPRO READY'}
                    </span>
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--text-secondary, #64748b)', marginBottom: '8px', lineHeight: 1.45 }}>
                    <div>
                      <strong>{advEngine?.datFile || '$s_26001.dat'}</strong>
                      {advEngine?.datExists ? ` (${advEngine.datSizeKb} KB)` : ' missing'}
                      {' • '}BK2: <strong>{advEngine?.bk2Exists ? 'OK' : 'No'}</strong>
                      {' • '}BK4: <strong>{advEngine?.bk4Exists ? 'OK' : 'No'}</strong>
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-tertiary, #94a3b8)', marginTop: '2px' }}>
                      Lock: <strong>{advEngine?.fileLocked ? 'PFA91 Active' : 'Unlocked'}</strong>
                      {advEngine?.mirror ? ` • ${advEngine.mirror.accounts} Accts • ${advEngine.mirror.items} Items • ${advEngine.mirror.vouchers} Vchs` : ''}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setShowDiagModal(false); navigate('/settings?tab=busy'); }}
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '5px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: 'var(--accent-primary, #2563eb)',
                        color: '#ffffff',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                      title="Open AdvPACK / PFA 9.1 Connector & Diagnostics"
                    >
                      AdvPACK Connector <ExternalLink size={11} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); fetchDiagnostics(); }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '5px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: 'var(--glass-bg-hover, rgba(0,0,0,0.05))',
                        color: 'var(--text-secondary, #475569)',
                        border: '1px solid var(--border-subtle, rgba(0,0,0,0.1))',
                        cursor: 'pointer'
                      }}
                      title="Refresh AdvPACK & FoxPro checks"
                    >
                      <RefreshCw size={11} />
                      Refresh
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* ── CARD 1: Sync BDS (Real-Time Watcher) ── */}
                <div style={{
                  background: 'var(--glass-bg-subtle, rgba(0,0,0,0.02))',
                  border: isWatcherSyncing ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid var(--border-subtle, rgba(0,0,0,0.08))',
                  borderRadius: '10px',
                  padding: '10px',
                  marginBottom: '8px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '12px' }}>
                      <Zap size={14} color={watcherColor} className={isWatcherSyncing || isTriggeringBds ? 'spin' : ''} />
                      <span>Sync BDS (Watcher)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      {bdsWatcher?.isBusyWriting && (
                        <span style={{
                          fontSize: '9.5px',
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: '9999px',
                          background: 'rgba(245, 158, 11, 0.2)',
                          color: '#f59e0b',
                          border: '1px solid rgba(245, 158, 11, 0.4)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px'
                        }}>
                          <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: '#f59e0b' }} />
                          BUSY Writing...
                        </span>
                      )}
                      <span style={{
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: '9999px',
                        background: isWatcherSyncing || isTriggeringBds ? 'rgba(245, 158, 11, 0.15)' : (isWatcherActive ? 'rgba(16, 185, 129, 0.15)' : 'rgba(148, 163, 184, 0.15)'),
                        color: isWatcherSyncing || isTriggeringBds ? '#f59e0b' : (isWatcherActive ? '#10b981' : '#64748b'),
                        border: `1px solid ${isWatcherSyncing || isTriggeringBds ? 'rgba(245, 158, 11, 0.3)' : (isWatcherActive ? 'rgba(16, 185, 129, 0.3)' : 'rgba(148, 163, 184, 0.3)')}`,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}>
                        <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: watcherColor }} />
                        {isWatcherSyncing || isTriggeringBds ? 'SYNCING...' : isWatcherActive ? 'LIVE WATCHING' : 'DISABLED'}
                      </span>
                    </div>
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--text-secondary, #64748b)', marginBottom: '8px', lineHeight: 1.4 }}>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={bdsWatcher?.watchedPath || 'Not configured'}>
                      📁 {bdsWatcher?.watchedPath || 'Not configured'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', marginTop: '2px', color: 'var(--text-tertiary, #94a3b8)' }}>
                      <span>Triggers: <strong>{bdsWatcher?.totalTriggers || 0}</strong></span>
                      <span>{bdsWatcher?.lastFileChanged ? `Last: ${bdsWatcher.lastFileChanged}` : 'Direct BDS Mode'}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={handleTriggerBdsSync}
                      disabled={isTriggeringBds || isWatcherSyncing}
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '5px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: 'var(--accent-primary, #2563eb)',
                        color: '#ffffff',
                        border: 'none',
                        cursor: (isTriggeringBds || isWatcherSyncing) ? 'not-allowed' : 'pointer'
                      }}
                      title="Trigger immediate BDS incremental sync"
                    >
                      <RefreshCw size={11} className={isTriggeringBds || isWatcherSyncing ? 'spin' : ''} />
                      {isTriggeringBds || isWatcherSyncing ? 'Syncing...' : 'Trigger Sync'}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setShowDiagModal(false); navigate('/settings'); }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '5px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: 'var(--glass-bg-hover, rgba(0,0,0,0.05))',
                        color: 'var(--text-secondary, #475569)',
                        border: '1px solid var(--border-subtle, rgba(0,0,0,0.1))',
                        cursor: 'pointer'
                      }}
                      title="Configure BDS File Watcher in Settings"
                    >
                      Configure <ChevronRight size={12} />
                    </button>
                  </div>
                </div>

                {/* ── CARD 2: BUSY 981 Server ── */}
                <div style={{
                  background: 'var(--glass-bg-subtle, rgba(0,0,0,0.02))',
                  border: '1px solid var(--border-subtle, rgba(0,0,0,0.08))',
                  borderRadius: '10px',
                  padding: '10px',
                  marginBottom: '10px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '12px' }}>
                      <Server size={14} color={busy981Color} />
                      <span>BUSY 981 Server</span>
                    </div>
                    <span style={{
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 7px',
                      borderRadius: '9999px',
                      background: isBusy981Online ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.12)',
                      color: isBusy981Online ? '#10b981' : '#f59e0b',
                      border: `1px solid ${isBusy981Online ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: busy981Color }} />
                      {isBusy981Online ? `PORT 981 ONLINE${busy981?.latencyMs ? ` (${busy981.latencyMs}ms)` : ''}` : 'PORT 981 OFFLINE'}
                    </span>
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--text-secondary, #64748b)', marginBottom: '8px', lineHeight: 1.4 }}>
                    {isBusy981Online ? (
                      <span>Direct bidirectional web connector running on port 981</span>
                    ) : (
                      <span>Port 981 offline • Direct BDS Database Engine is actively running</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setShowDiagModal(false); navigate('/busy-on-web'); }}
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '5px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: 'var(--accent-primary, #2563eb)',
                        color: '#ffffff',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                      title="Open BUSY on Web Module"
                    >
                      Open BUSY on Web <ExternalLink size={11} />
                    </button>
                    <button
                      type="button"
                      onClick={handleTestBusy981}
                      disabled={isTestingBusy981}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '5px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        borderRadius: '6px',
                        background: 'var(--glass-bg-hover, rgba(0,0,0,0.05))',
                        color: 'var(--text-secondary, #475569)',
                        border: '1px solid var(--border-subtle, rgba(0,0,0,0.1))',
                        cursor: isTestingBusy981 ? 'not-allowed' : 'pointer'
                      }}
                      title="Re-test Port 981 connection"
                    >
                      <RefreshCw size={11} className={isTestingBusy981 ? 'spin' : ''} />
                      {isTestingBusy981 ? 'Testing...' : 'Test Port'}
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* ── CORE SYSTEM METRICS & SERVICES ── */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              marginBottom: '12px',
              paddingTop: '6px',
              borderTop: '1px solid var(--border-subtle, rgba(0,0,0,0.08))'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-tertiary, #64748b)' }}>Database Engine:</span>
                <span style={{ fontWeight: '600' }}>SQLite 3 (WAL Mode)</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-tertiary, #64748b)' }}>RAM Usage:</span>
                <span style={{ fontWeight: '600' }}>{sysHealth.memoryMb} MB RSS</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-tertiary, #64748b)' }}>Watchdog Status:</span>
                <span style={{ color: '#10b981', fontWeight: '600' }}>Active & Guarding</span>
              </div>
              {isAdv && advAutoShare && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-tertiary, #64748b)' }}>AdvPACK Studio:</span>
                  <span
                    onClick={(e) => { e.stopPropagation(); setShowDiagModal(false); navigate('/whatsapp-suite?tab=erp-autoshare'); }}
                    style={{ color: advAutoShare.enabled ? '#10b981' : '#f59e0b', fontWeight: '600', cursor: 'pointer' }}
                  >
                    {advAutoShare.enabled ? `LIVE ON (${advAutoShare.sentToday || 0} today)` : 'PAUSED'} ↗
                  </span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-tertiary, #64748b)' }}>WhatsApp Gateway:</span>
                <span 
                  onClick={(e) => { e.stopPropagation(); setShowDiagModal(false); navigate('/whatsapp-suite'); }}
                  style={{ color: waColor, fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                >
                  {waStatus} ↗
                </span>
              </div>
              {builderStatus && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-tertiary, #64748b)' }}>Smart Builder:</span>
                  <span style={{ color: builderStatus?.status === 'RUNNING' ? '#10b981' : builderStatus?.status === 'RATE_LIMITED' ? '#f59e0b' : builderStatus?.status === 'PAUSED' ? '#ef4444' : '#64748b', fontWeight: '600' }}>
                    {builderStatus?.status === 'RUNNING' ? `RUNNING (${builderStatus.queueRemaining} left)` : builderStatus?.status === 'RATE_LIMITED' ? 'COOLDOWN' : builderStatus?.status === 'PAUSED' ? 'PAUSED' : 'IDLE'}
                  </span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-tertiary, #64748b)' }}>Cloudflare Tunnel:</span>
                {isCfOnline ? (
                  <a
                    href={cfStatus.publicUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={cfStatus.publicUrl}
                    style={{
                      color: '#0284c7',
                      fontWeight: '600',
                      textDecoration: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '11px',
                      maxWidth: '135px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', flexShrink: 0 }} />
                    Online ↗
                  </a>
                ) : isCfStarting ? (
                  <span style={{ color: '#f59e0b', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#f59e0b' }} />
                    Starting...
                  </span>
                ) : (
                  <span style={{ color: '#94a3b8', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#94a3b8' }} />
                    Offline
                  </span>
                )}
              </div>
            </div>

            {/* Self-Repair Button */}
            <button
              type="button"
              onClick={triggerSelfRepair}
              disabled={isRepairing}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                background: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                padding: '7px 10px',
                fontSize: '11px',
                fontWeight: '600',
                cursor: isRepairing ? 'not-allowed' : 'pointer',
                transition: 'background 0.2s'
              }}
            >
              <RefreshCw size={12} className={isRepairing ? 'spin' : ''} />
              {isRepairing ? 'Self-Repairing...' : '1-Click Deep Clean & Repair'}
            </button>
          </div>
        )}
      </div>

      {/* Internet Connection Indicator Dot */}
      <div 
        title={internetLabel}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.3rem',
          background: 'var(--glass-bg-subtle)',
          border: 'var(--border-subtle)',
          borderRadius: '9999px',
          padding: '0 0.5rem',
          height: '30px',
          boxShadow: 'var(--shadow-sm)',
          cursor: 'default',
          transition: 'all var(--transition-fast)'
        }}
      >
        <span 
          style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            backgroundColor: internetColor,
            boxShadow: internetGlow,
            display: 'inline-block',
            flexShrink: 0
          }} 
        />
        {isOnline ? (
          <Wifi size={12} style={{ color: '#10b981', flexShrink: 0 }} />
        ) : (
          <WifiOff size={12} style={{ color: '#ef4444', flexShrink: 0 }} />
        )}
      </div>

      {/* WhatsApp Status Indicator Dot */}
      <div 
        onClick={() => navigate('/whatsapp-suite')}
        title={waLabel}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.3rem',
          background: 'var(--glass-bg-subtle)',
          border: 'var(--border-subtle)',
          borderRadius: '9999px',
          padding: '0 0.5rem',
          height: '30px',
          boxShadow: 'var(--shadow-sm)',
          cursor: 'pointer',
          transition: 'all var(--transition-fast)'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = 'var(--accent-primary)';
          e.currentTarget.style.background = 'var(--glass-bg-hover)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = 'transparent';
          e.currentTarget.style.background = 'var(--glass-bg-subtle)';
        }}
      >
        <span 
          style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            backgroundColor: waColor,
            boxShadow: waGlow,
            display: 'inline-block',
            flexShrink: 0
          }} 
        />
        <MessageSquare size={12} style={{ color: waColor, flexShrink: 0 }} />
      </div>

    </div>
  );
};

export default StatusIndicators;

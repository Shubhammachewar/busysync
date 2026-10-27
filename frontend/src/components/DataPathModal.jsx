/* eslint-disable react/prop-types */
import React, { useState, useEffect } from 'react';
import {
  Folder,
  FolderOpen,
  Search,
  Check,
  RefreshCw,
  X,
  HardDrive,
  ChevronRight,
  CornerLeftUp,
  AlertCircle,
  FolderPlus,
  RotateCcw,
  Download,
  FileCode,
  FileText,
  CheckCircle2,
  Building2,
  Shield,
  ArrowRight,
  Zap,
  Archive,
  Sparkles,
  Layers,
  Database,
  ShieldCheck,
  ExternalLink,
  Edit3,
  Activity,
  Save,
  Trash2
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';
import { SoftwareBadge, SoftwareAvatar, getSoftwareMeta, formatCompanyOptionLabel } from '../utils/softwareBadge';

const PRESET_PATHS = [
  'C:\\Busy Data',
  'C:\\BusyData',
  'C:\\BUSY\\DATA',
  'D:\\Busy Data',
  'C:\\'
];

/* ─── Shared inline style helpers ──────────────────────────────────────────── */
const sectionLabel = {
  fontSize: '0.68rem',
  fontWeight: 700,
  color: 'var(--text-tertiary)',
  textTransform: 'uppercase',
  letterSpacing: '0.09em',
  marginBottom: '0.5rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.4rem'
};

const panelCard = {
  background: 'var(--bg-primary)',
  border: 'var(--border-subtle)',
  borderRadius: 'var(--radius-lg)',
  overflow: 'hidden'
};

const infoBox = (color = '59,130,246') => ({
  background: `rgba(${color}, 0.08)`,
  border: `1px solid rgba(${color}, 0.18)`,
  borderRadius: 'var(--radius-md)',
  padding: '0.85rem 1rem',
  fontSize: '0.825rem',
  color: `rgb(${color})`,
  display: 'flex',
  alignItems: 'flex-start',
  gap: '0.6rem',
  lineHeight: 1.6
});

const inputStyle = {
  width: '100%',
  background: 'var(--bg-primary)',
  border: '1px solid var(--glass-border)',
  borderRadius: 'var(--radius-md)',
  padding: '0.7rem 1rem',
  fontSize: '0.875rem',
  color: 'var(--text-primary)',
  outline: 'none',
  transition: 'border-color 0.2s, box-shadow 0.2s',
  boxSizing: 'border-box'
};

const monoInputStyle = { ...inputStyle, fontFamily: '"JetBrains Mono", "Fira Code", monospace, monospace' };

const primaryBtn = (color = 'var(--accent-primary)', shadow = '59,130,246') => ({
  background: color,
  border: 'none',
  color: '#ffffff',
  borderRadius: 'var(--radius-md)',
  padding: '0.7rem 1.25rem',
  fontSize: '0.85rem',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '0.45rem',
  boxShadow: `0 2px 12px rgba(${shadow}, 0.35)`,
  transition: 'all 0.18s ease',
  whiteSpace: 'nowrap',
  flexShrink: 0
});

const ghostBtn = {
  background: 'var(--glass-bg-active)',
  border: 'var(--border-subtle)',
  color: 'var(--text-secondary)',
  borderRadius: 'var(--radius-md)',
  padding: '0.7rem 1.1rem',
  fontSize: '0.85rem',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '0.4rem',
  transition: 'all 0.18s ease',
  whiteSpace: 'nowrap',
  flexShrink: 0
};

/* ─── Tab definition ────────────────────────────────────────────────────────── */
const TABS = [
  { id: 'companies',   label: 'Company Manager & Auto-Sync',          icon: Building2, activeColor: '#10b981' },
  { id: 'directories', label: 'Multi-Software Directories (BUSY / TALLY / ADV)', icon: Layers, activeColor: '#f59e0b' },
  { id: 'browse',      label: 'Browse Folder Path',                   icon: HardDrive, activeColor: '#3b82f6' },
  { id: 'create',      label: 'Create Company Folder',                icon: FolderPlus, activeColor: '#06b6d4' },
  { id: 'backup',      label: 'Backup & Restore',                     icon: Archive,    activeColor: '#8b5cf6' }
];

/* ═══════════════════════════════════════════════════════════════════════════
   DataPathModal Component
═══════════════════════════════════════════════════════════════════════════ */
const DataPathModal = ({ isOpen, onClose }) => {
  const { companies, refetchCompanies, selectedCompany, changeCompany, token: authToken } = useAuth();

  const [activeTab, setActiveTab] = useState('companies');
  const [availableDrives, setAvailableDrives] = useState(['C:\\', 'D:\\']);
  const [activeTargetDataPath, setActiveTargetDataPath] = useState('');
  const [currentPath, setCurrentPath] = useState('C:\\Busy Data');
  const [inputPath, setInputPath] = useState('C:\\Busy Data');
  const [directories, setDirectories] = useState([]);
  const [loadingBrowser, setLoadingBrowser] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [error, setError] = useState('');

  // Multi-Software Directories & Filtering State
  const [softwareFilter, setSoftwareFilter] = useState('ALL'); // 'ALL' | 'BUSY' | 'TALLY' | 'ADV'
  const [softwareDirs, setSoftwareDirs] = useState({
    busy: { path: 'C:\\Busy Data', enabled: true },
    tally: { path: 'C:\\Program Files\\TallyPrime\\Data', host: '127.0.0.1', port: 9000, enabled: true },
    adv: { path: 'C:\\pfa91', enabled: true }
  });
  const [savingSoftwareDirs, setSavingSoftwareDirs] = useState(false);
  const [scanningSoftware, setScanningSoftware] = useState(null); // 'ALL' | 'BUSY' | 'TALLY' | 'ADV' | null
  const [scanSummary, setScanSummary] = useState(null);
  const [tallyLiveStatus, setTallyLiveStatus] = useState(null);

  // Auto-Registration & Single Company Sync state
  const [autoRegistering, setAutoRegistering] = useState(false);
  const [syncingCompanyCode, setSyncingCompanyCode] = useState(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [companySearch, setCompanySearch] = useState('');
  const [bdsWatcherStatus, setBdsWatcherStatus] = useState(null);
  const [editingCompany, setEditingCompany] = useState(null);
  const [savingCompanyEdit, setSavingCompanyEdit] = useState(false);
  const [backingUpCode, setBackingUpCode] = useState(null);
  const [triggeringWatcher, setTriggeringWatcher] = useState(false);

  const getAuthHeaders = () => {
    const token = authToken || localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  const safeJson = async (res) => {
    try {
      const text = await res.text();
      return JSON.parse(text);
    } catch (_) {
      return { success: false, error: `Invalid server response (${res?.status || 500})` };
    }
  };

  const fetchSoftwareDirs = async () => {
    try {
      const res = await fetch('/api/dashboards/settings/software-directories', { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await safeJson(res);
        if (data.directories) setSoftwareDirs(data.directories);
      }
    } catch (_) {}
  };

  const handleSaveSoftwareDirs = async () => {
    setSavingSoftwareDirs(true);
    const toastId = toast.loading('Saving software directory configurations...');
    try {
      const res = await fetch('/api/dashboards/settings/software-directories', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(softwareDirs)
      });
      const data = await safeJson(res);
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to save directories');
      toast.success('Software directory configurations saved!', { id: toastId });
    } catch (err) {
      toast.error(err.message, { id: toastId });
    } finally {
      setSavingSoftwareDirs(false);
    }
  };

  const handleScanSoftware = async (softwareType = 'ALL') => {
    setScanningSoftware(softwareType);
    const label = softwareType === 'ALL' ? 'all softwares (BUSY + TALLY + ADV)' : `${softwareType} data`;
    const toastId = toast.loading(`Scanning ${label}...`);
    try {
      const payload = {
        software: softwareType,
        config: softwareDirs,
        path: softwareType === 'BUSY' ? softwareDirs.busy?.path : (softwareType === 'ADV' ? softwareDirs.adv?.path : softwareDirs.tally?.path),
        host: softwareDirs.tally?.host,
        port: softwareDirs.tally?.port
      };
      const res = await fetch('/api/dashboards/settings/scan-software-directory', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await safeJson(res);
      if (!res.ok || !data.success) throw new Error(data.error || 'Scan failed');
      setScanSummary(data);
      if (softwareType === 'TALLY' && data.liveConnected !== undefined) {
        setTallyLiveStatus({ online: data.liveConnected, latencyMs: data.liveLatency });
      }
      toast.success(`Discovered ${data.companies?.length || 0} company(ies) for ${softwareType}!`, { id: toastId });
    } catch (err) {
      toast.error(err.message, { id: toastId });
    } finally {
      setScanningSoftware(null);
    }
  };

  const checkTallyLive = async (verbose = false) => {
    try {
      const host = softwareDirs?.tally?.host || '127.0.0.1';
      const port = softwareDirs?.tally?.port || 9000;
      const res = await fetch(`/api/tally/status?host=${encodeURIComponent(host)}&port=${encodeURIComponent(port)}`, {
        headers: getAuthHeaders()
      });
      const data = await safeJson(res);
      setTallyLiveStatus(data);
      if (verbose) {
        if (data?.online) {
          toast.success(`Tally Gateway Online (${data.latencyMs || 0}ms)${data.activeCompany ? ` • ${data.activeCompany}` : ''}`);
        } else {
          toast.error(data?.message || 'Tally Gateway unreachable on port ' + port);
        }
      }
      return data;
    } catch (err) {
      const fallback = { online: false, error: err.message };
      setTallyLiveStatus(fallback);
      if (verbose) {
        toast.error('Could not reach Tally Gateway: ' + err.message);
      }
      return fallback;
    }
  };

  const handleRegisterScanSummary = async () => {
    if (!scanSummary?.companies || scanSummary.companies.length === 0) return;
    setAutoRegistering(true);
    const toastId = toast.loading(`Registering ${scanSummary.companies.length} discovered companies...`);
    try {
      const regRes = await fetch('/api/dashboards/settings/auto-register-companies', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ companies: scanSummary.companies })
      });
      const regData = await safeJson(regRes);
      if (!regRes.ok || !regData.success) throw new Error(regData.error || 'Registration failed');
      toast.success(regData.message || `Successfully registered ${regData.count} companies!`, { id: toastId, duration: 4000 });
      if (refetchCompanies) await refetchCompanies();
      setActiveTab('companies');
    } catch (err) {
      toast.error(err.message, { id: toastId });
    } finally {
      setAutoRegistering(false);
    }
  };

  const handleDetectAndAutoRegisterAll = async () => {
    setAutoRegistering(true);
    const toastId = toast.loading('Scanning all software directories & registering companies...');
    try {
      const scanRes = await fetch('/api/dashboards/settings/scan-software-directory', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ software: 'ALL', config: softwareDirs })
      });
      const scanData = await safeJson(scanRes);
      if (!scanRes.ok || !scanData.success) throw new Error(scanData.error || 'Multi-software scan failed');

      const regRes = await fetch('/api/dashboards/settings/auto-register-companies', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ companies: scanData.companies })
      });
      const regData = await safeJson(regRes);
      if (!regRes.ok || !regData.success) throw new Error(regData.error || 'Registration failed');

      toast.success(
        `Discovered ${scanData.companies?.length || 0} companies (${scanData.summary?.busyCount || 0} Busy, ${scanData.summary?.tallyCount || 0} Tally, ${scanData.summary?.advCount || 0} ADV)!`,
        { id: toastId, duration: 5000 }
      );
      if (refetchCompanies) await refetchCompanies();
      setActiveTab('companies');
    } catch (err) {
      toast.error(err.message, { id: toastId });
    } finally {
      setAutoRegistering(false);
    }
  };

  const handleSyncCompanySmart = async (comp) => {
    if (!comp || !comp.companyCode) return;
    const isTally = comp.software === 'TALLY' || String(comp.companyCode).startsWith('TALLY_');

    if (isTally) {
      setSyncingCompanyCode(comp.companyCode);
      const toastId = toast.loading(`Synchronizing "${comp.name || comp.companyCode}" via TallyPrime (Port 9000)...`);
      try {
        const res = await fetch('/api/tally/sync', {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ companyName: comp.name })
        });
        const data = await safeJson(res);
        if (data.success) {
          toast.success(data.message || `Tally sync started for ${comp.name}!`, { id: toastId });
          if (refetchCompanies) setTimeout(() => refetchCompanies(), 2500);
        } else {
          throw new Error(data.error || 'Tally sync request failed');
        }
      } catch (err) {
        toast.error(`Tally sync error: ${err.message}`, { id: toastId });
      } finally {
        setSyncingCompanyCode(null);
      }
      return;
    }

    // Default Busy/ADV sync
    handleSyncCompany(comp.companyCode);
  };

  // Create Company state
  const [newCompanyCode, setNewCompanyCode] = useState('COMP0006');
  const [newCompanyName, setNewCompanyName] = useState('NEW TRADING CO');
  const [creatingCompany, setCreatingCompany] = useState(false);
  const [createResult, setCreateResult] = useState(null);

  // Backup state
  const [backupCompanyCode, setBackupCompanyCode] = useState('COMP0001');
  const [backupFiles, setBackupFiles] = useState([]);
  const [loadingBackupFiles, setLoadingBackupFiles] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [restoringFile, setRestoringFile] = useState(null);
  const [backupMessage, setBackupMessage] = useState('');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    if (companies && companies.length > 0 && !backupCompanyCode) {
      setBackupCompanyCode(companies[0].companyCode || 'COMP0001');
    }
  }, [companies, backupCompanyCode]);

  const fetchDirectoryContent = async (targetPath) => {
    setLoadingBrowser(true);
    setError('');
    setScanResult(null);
    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/dashboards/settings/browse-directory?path=${encodeURIComponent(targetPath || '')}`, { headers });
      const data = await safeJson(res);
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to browse directory');
      if (data.availableDrives?.length > 0) setAvailableDrives(data.availableDrives);
      const resolved = data.currentPath || targetPath || 'C:\\';
      setCurrentPath(resolved);
      setInputPath(resolved);
      setDirectories(data.directories || []);
    } catch (err) {
      const msg = err.message || 'Error reading directory';
      if (msg !== 'Unauthorized' && !msg.includes('<!DOCTYPE')) {
        setError(msg);
      }
    } finally {
      setLoadingBrowser(false);
    }
  };

  const fetchBackupFiles = async (code) => {
    if (!code) return;
    setLoadingBackupFiles(true);
    setError('');
    try {
      const headers = getAuthHeaders();
      const res = await fetch(`/api/dashboards/settings/backup/list?companyCode=${encodeURIComponent(code)}`, { headers });
      const data = await safeJson(res);
      setBackupFiles(res.ok && data.success ? data.files || [] : []);
    } catch (err) {
      console.error('Error fetching backup files:', err);
    } finally {
      setLoadingBackupFiles(false);
    }
  };

  const fetchBdsWatcherStatus = async () => {
    try {
      const res = await fetch('/api/dashboards/settings/bds-watcher', { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setBdsWatcherStatus(data);
      }
    } catch (_) {}
  };

  const handleTriggerWatcher = async () => {
    setTriggeringWatcher(true);
    const toastId = toast.loading('Testing Real-Time BDS File Watcher sync...');
    try {
      const res = await fetch('/api/dashboards/settings/bds-watcher/trigger', {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(data.message || 'Real-time test sync triggered!', { id: toastId });
        await fetchBdsWatcherStatus();
        if (refetchCompanies) await refetchCompanies();
      } else {
        throw new Error(data.error || 'Failed to trigger test sync');
      }
    } catch (err) {
      toast.error(err.message, { id: toastId });
    } finally {
      setTriggeringWatcher(false);
    }
  };

  const handleQuickBackup = async (companyCode) => {
    if (!companyCode) return;
    setBackingUpCode(companyCode);
    const toastId = toast.loading(`Creating snapshot backup for "${companyCode}"...`);
    try {
      const res = await fetch('/api/dashboards/settings/backup/create', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ companyCode })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Backup creation failed');
      toast.success(data.message || `Backup created: ${data.fileName}`, { id: toastId, duration: 4000 });
      if (activeTab === 'backup') fetchBackupFiles(companyCode);
    } catch (err) {
      toast.error(`Backup error: ${err.message}`, { id: toastId });
    } finally {
      setBackingUpCode(null);
    }
  };

  const handleSaveCompanyEdit = async (e) => {
    if (e) e.preventDefault();
    if (!editingCompany || !editingCompany.companyCode) return;
    setSavingCompanyEdit(true);
    try {
      const res = await fetch('/api/dashboards/settings/company/update', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(editingCompany)
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to update company');
      toast.success(`Updated "${editingCompany.companyCode}" name to "${editingCompany.name}"!`);
      setEditingCompany(null);
      if (refetchCompanies) await refetchCompanies();
    } catch (err) {
      toast.error(err.message || 'Error updating company');
    } finally {
      setSavingCompanyEdit(false);
    }
  };

  const handleDeleteCompany = async (companyCode, companyName) => {
    if (!companyCode) return;
    if (!window.confirm(`Are you sure you want to remove "${companyName || companyCode}" [${companyCode}] from BusySync? This will remove its indexed records from SQLite.`)) return;
    const toastId = toast.loading(`Removing company "${companyCode}"...`);
    try {
      const res = await fetch(`/api/dashboards/settings/company/${companyCode}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to remove company');
      toast.success(data.message || `Removed company ${companyCode}`, { id: toastId });
      if (refetchCompanies) await refetchCompanies();
    } catch (err) {
      toast.error(err.message || 'Remove failed', { id: toastId });
    }
  };

  const loadInitialDataPath = async () => {
    fetchBdsWatcherStatus();
    fetchSoftwareDirs();
    checkTallyLive();
    try {
      const res = await fetch(`/api/dashboards/settings/preferences`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await safeJson(res);
        if (data.targetFolderPath) {
          setActiveTargetDataPath(data.targetFolderPath);
          setCurrentPath(data.targetFolderPath);
          setInputPath(data.targetFolderPath);
          await fetchDirectoryContent(data.targetFolderPath);
          return;
        }
      }
    } catch (_) {}
    await fetchDirectoryContent(currentPath);
  };

  useEffect(() => { if (isOpen) { loadInitialDataPath(); } }, [isOpen]);
  useEffect(() => {
    if (activeTab === 'backup' && isOpen && backupCompanyCode) fetchBackupFiles(backupCompanyCode);
  }, [activeTab, isOpen, backupCompanyCode]);

  // 1-Click Auto-Detect & Register All Companies from Disk
  const handleAutoRegisterCompanies = async () => {
    setAutoRegistering(true);
    setError('');
    const toastId = toast.loading('Scanning Busy Data folder for new companies and indexing financial years...');
    try {
      const res = await fetch('/api/dashboards/settings/auto-register-companies', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ folderPath: inputPath || currentPath })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to auto-register companies');
      
      toast.success(data.message || `Auto-registered ${data.count} companies!`, { id: toastId, duration: 5000 });
      if (refetchCompanies) await refetchCompanies();
      await fetchDirectoryContent(inputPath || currentPath);
    } catch (err) {
      setError(err.message || 'Auto-register failed');
      toast.error(err.message || 'Auto-register error', { id: toastId });
    } finally {
      setAutoRegistering(false);
    }
  };

  // Sync a single company on demand
  const handleSyncCompany = async (companyCode) => {
    if (!companyCode) return;
    setSyncingCompanyCode(companyCode);
    const toastId = toast.loading(`Synchronizing company "${companyCode}" from Busy Data...`);
    try {
      const res = await fetch('/api/dashboards/settings/sync', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          folderPath: inputPath || currentPath,
          companyCode,
          mode: 'recent'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`Sync Complete for ${companyCode}! (${data.totalVouchers || 0} vouchers imported)`, { id: toastId });
        if (refetchCompanies) await refetchCompanies();
      } else {
        throw new Error(data.error || 'Sync request failed');
      }
    } catch (err) {
      toast.error(`Sync error: ${err.message}`, { id: toastId });
    } finally {
      setSyncingCompanyCode(null);
    }
  };

  // Open folder in Windows File Explorer
  const handleOpenExplorer = async (targetPath) => {
    const pathVal = (targetPath || inputPath || currentPath || '').trim();
    try {
      const res = await fetch('/api/dashboards/settings/open-explorer', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ targetPath: pathVal })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'Opened folder in Windows Explorer');
      } else {
        toast.error(data.error || 'Could not open folder in Explorer');
      }
    } catch (err) {
      toast.error('Failed to open Explorer');
    }
  };

  // 1-Click Sync All Companies in Background
  const handleSyncAllCompanies = async () => {
    setSyncingAll(true);
    const toastId = toast.loading('Initiating batch sync across all companies in Busy Data...');
    try {
      const res = await fetch('/api/dashboards/settings/sync-all-companies', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ folderPath: inputPath || currentPath, mode: 'recent' })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to start batch sync');
      toast.success(data.message || 'Batch sync launched successfully!', { id: toastId, duration: 5000 });
      if (refetchCompanies) await refetchCompanies();
    } catch (err) {
      toast.error(err.message || 'Batch sync error', { id: toastId });
    } finally {
      setSyncingAll(false);
    }
  };

  // Switch Active Company
  const handleSelectCompany = (comp) => {
    if (!comp) return;
    if (changeCompany) {
      changeCompany(comp);
      toast.success(`Switched active company to "${comp.name || comp.companyCode}"!`);
    }
  };

  const handleSelectAndScanPath = async (targetPath) => {
    const pathToSave = (targetPath || inputPath || currentPath || '').trim();
    if (!pathToSave) { setError('Please specify a valid folder path.'); return; }
    setScanning(true);
    setError('');
    setScanResult(null);
    try {
      const res = await fetch(`/api/dashboards/settings/select-data-path`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ folderPath: pathToSave })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to set data path');
      setActiveTargetDataPath(data.folderPath);
      setCurrentPath(data.folderPath);
      setInputPath(data.folderPath);
      setScanResult({ count: data.companiesDiscovered || 0, companies: data.companies || [], folderPath: data.folderPath, message: data.message });
      toast.success(data.message || `Data directory updated to "${data.folderPath}"`);
      if (refetchCompanies) await refetchCompanies();
      await fetchDirectoryContent(data.folderPath);
    } catch (err) {
      setError(err.message || 'Failed to save target path');
      toast.error(err.message || 'Failed to save target path');
    } finally {
      setScanning(false);
    }
  };

  const handleCreateCompanyFolder = async (e) => {
    e.preventDefault();
    if (!newCompanyCode.trim() || !newCompanyName.trim()) { setError('Company Code and Company Name are required.'); return; }
    setCreatingCompany(true);
    setError('');
    setCreateResult(null);
    try {
      const res = await fetch(`/api/dashboards/settings/create-company-folder`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ parentPath: inputPath || currentPath, companyCode: newCompanyCode.trim(), companyName: newCompanyName.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create company data folder');
      setCreateResult(data);
      setNewCompanyCode('');
      setNewCompanyName('');
      await handleSelectAndScanPath(inputPath || currentPath);
      if (refetchCompanies) await refetchCompanies();
    } catch (err) {
      setError(err.message || 'Failed to create company folder');
    } finally {
      setCreatingCompany(false);
    }
  };

  const handleCreateBackup = async () => {
    if (!backupCompanyCode) return;
    setCreatingBackup(true);
    setError('');
    setBackupMessage('');
    try {
      const res = await fetch(`/api/dashboards/settings/backup/create`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ companyCode: backupCompanyCode })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to create company backup');
      setBackupMessage(`✅ ${data.message}`);
      await fetchBackupFiles(backupCompanyCode);
    } catch (err) {
      setError(err.message || 'Backup failed');
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleRestoreBackup = async (fileName) => {
    if (!window.confirm(`Are you sure you want to restore company data from "${fileName}"? This will update the company database records.`)) return;
    setRestoringFile(fileName);
    setError('');
    setBackupMessage('');
    try {
      const res = await fetch(`/api/dashboards/settings/backup/restore`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ companyCode: backupCompanyCode, fileName })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to restore company backup');
      setBackupMessage(`🎉 ${data.message}`);
      if (refetchCompanies) await refetchCompanies();
    } catch (err) {
      setError(err.message || 'Restore failed');
    } finally {
      setRestoringFile(null);
    }
  };

  const handleNavigateSubdir = (dirName) => {
    const nextPath = currentPath.endsWith('\\') || currentPath.endsWith('/')
      ? `${currentPath}${dirName}` : `${currentPath}\\${dirName}`;
    fetchDirectoryContent(nextPath);
  };

  const handleGoUp = () => {
    const parts = currentPath.split(/[/\\]/).filter(Boolean);
    if (parts.length <= 1) return;
    parts.pop();
    let parentPath = parts.join('\\');
    if (parentPath.length === 2 && parentPath.endsWith(':')) parentPath += '\\';
    fetchDirectoryContent(parentPath);
  };

  if (!isOpen) return null;

  return (
    <>
      <style>{`
        @keyframes dpm-slide-in {
          from { opacity: 0; transform: translateY(18px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes dpm-spin { to { transform: rotate(360deg); } }
        .dpm-spin { animation: dpm-spin 0.8s linear infinite; display: inline-block; }

        .dpm-tab-btn { transition: all 0.15s ease !important; }
        .dpm-tab-btn:hover { background: var(--glass-bg-hover) !important; }

        .dpm-preset-pill { transition: all 0.15s ease !important; }
        .dpm-preset-pill:hover { border-color: var(--accent-primary) !important; color: var(--accent-primary) !important; background: rgba(59,130,246,0.08) !important; }

        .dpm-drive-pill { transition: all 0.15s ease !important; }
        .dpm-drive-pill:hover { border-color: var(--accent-primary) !important; color: var(--accent-primary) !important; background: rgba(59,130,246,0.12) !important; }

        .dpm-dir-row { transition: background 0.1s ease !important; }
        .dpm-dir-row:hover { background: var(--glass-bg-hover) !important; }
        .dpm-dir-select { opacity: 0.9; transition: all 0.15s ease !important; }
        .dpm-dir-select:hover { opacity: 1 !important; transform: scale(1.04); background: rgba(59,130,246,0.2) !important; }

        .dpm-backup-row { transition: background 0.1s ease !important; }
        .dpm-backup-row:hover { background: var(--glass-bg-hover) !important; }

        .dpm-input:focus { border-color: var(--accent-primary) !important; box-shadow: 0 0 0 3px rgba(59,130,246,0.15) !important; }

        .dpm-primary-btn { transition: all 0.15s ease !important; }
        .dpm-primary-btn:hover:not(:disabled) { filter: brightness(1.1); transform: translateY(-1px); }
        .dpm-primary-btn:active:not(:disabled) { transform: translateY(0); }
        .dpm-primary-btn:disabled { opacity: 0.6; cursor: not-allowed; }

        .dpm-ghost-btn { transition: all 0.15s ease !important; }
        .dpm-ghost-btn:hover:not(:disabled) { background: var(--glass-bg-hover) !important; color: var(--text-primary) !important; }
        .dpm-ghost-btn:disabled { opacity: 0.5; cursor: not-allowed; }

        .dpm-close-btn:hover { background: rgba(239,68,68,0.12) !important; color: #f87171 !important; border-color: rgba(239,68,68,0.25) !important; }

        .dpm-scrollbar::-webkit-scrollbar { width: 4px; }
        .dpm-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .dpm-scrollbar::-webkit-scrollbar-thumb { background: var(--glass-border); border-radius: 99px; }

        .dpm-crumb { transition: all 0.12s ease !important; border-radius: 0.35rem !important; }
        .dpm-crumb:hover { background: rgba(59,130,246,0.1) !important; color: var(--accent-primary) !important; }
        .dpm-crumb-sep { color: var(--text-tertiary); font-size: 0.75rem; user-select: none; }
      `}</style>

      {/* ── OVERLAY ── */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0,0,0,0.72)',
          backdropFilter: 'blur(16px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1.25rem',
          fontFamily: 'var(--font-body)'
        }}
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        {/* ── MODAL ── */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--glass-border)',
          borderRadius: '1.25rem',
          width: '100%',
          maxWidth: '880px',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 32px 80px rgba(0,0,0,0.55), 0 0 0 1px var(--glass-border-subtle)',
          overflow: 'hidden',
          animation: 'dpm-slide-in 0.22s cubic-bezier(0.16,1,0.3,1)'
        }}>

          {/* ── HEADER ── */}
          <div style={{
            padding: '1.35rem 1.75rem',
            borderBottom: '1px solid var(--glass-border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, rgba(59,130,246,0.06) 0%, rgba(16,185,129,0.04) 100%)',
            flexShrink: 0,
            gap: '1rem'
          }}>
            {/* Left: icon + title */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', overflow: 'hidden' }}>
              <div style={{
                width: '48px', height: '48px',
                borderRadius: '0.875rem',
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#fff',
                boxShadow: '0 6px 20px rgba(16,185,129,0.38)',
                flexShrink: 0
              }}>
                <Building2 size={24} />
              </div>
              <div style={{ overflow: 'hidden' }}>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
                  Software Data Directory &amp; Company Manager
                </h2>
                <p style={{ fontSize: '0.775rem', color: 'var(--text-tertiary)', margin: '0.2rem 0 0', fontWeight: 500 }}>
                  Auto-discover new companies on disk &middot; Configure ERP data paths &middot; Manage sync
                </p>
              </div>
            </div>

            {/* Right: active path pill + close */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
              {activeTargetDataPath && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '0.4rem',
                  background: 'rgba(16,185,129,0.1)',
                  border: '1px solid rgba(16,185,129,0.25)',
                  borderRadius: '0.5rem',
                  padding: '0.3rem 0.7rem',
                  fontSize: '0.7rem', color: '#10b981', fontWeight: 700,
                  maxWidth: '220px'
                }}>
                  <Zap size={11} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'monospace' }}>
                    {activeTargetDataPath}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => handleOpenExplorer(activeTargetDataPath || currentPath)}
                style={{
                  background: 'var(--glass-bg-subtle)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-secondary)',
                  borderRadius: '0.6rem',
                  padding: '0.4rem 0.75rem',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  transition: 'all 0.15s ease'
                }}
                title="Open active data path in Windows File Explorer"
              >
                <ExternalLink size={13} style={{ color: '#3b82f6' }} />
                <span>Explorer</span>
              </button>
              <button
                onClick={onClose}
                className="dpm-close-btn"
                style={{
                  background: 'var(--glass-bg-active)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-tertiary)',
                  borderRadius: '0.6rem',
                  width: '36px', height: '36px',
                  cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.15s ease',
                  flexShrink: 0
                }}
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {/* ── TAB BAR ── */}
          <div style={{
            display: 'flex',
            borderBottom: '1px solid var(--glass-border-subtle)',
            background: 'var(--bg-primary)',
            padding: '0 1.25rem',
            gap: '0.2rem',
            flexShrink: 0,
            overflowX: 'auto'
          }}>
            {TABS.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  className="dpm-tab-btn"
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    padding: '0.9rem 1.15rem 0.8rem',
                    background: isActive ? 'var(--glass-bg-active)' : 'transparent',
                    border: 'none',
                    borderBottom: `2.5px solid ${isActive ? tab.activeColor : 'transparent'}`,
                    color: isActive ? tab.activeColor : 'var(--text-tertiary)',
                    fontSize: '0.82rem',
                    fontWeight: isActive ? 700 : 500,
                    cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '0.5rem',
                    borderRadius: '0.5rem 0.5rem 0 0',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Icon size={15} style={{ opacity: isActive ? 1 : 0.55 }} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ── BODY ── */}
          <div
            className="dpm-scrollbar"
            style={{ padding: '1.5rem 1.75rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem', flex: 1 }}
          >
            {/* Error Banner */}
            {error && (
              <div style={{ ...infoBox('239,68,68'), color: '#fca5a5' }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '0.05rem' }} />
                <span>{error}</span>
              </div>
            )}

            {/* Backup Message Banner */}
            {backupMessage && (
              <div style={{ ...infoBox('16,185,129'), color: '#6ee7b7' }}>
                <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: '0.05rem' }} />
                <span>{backupMessage}</span>
              </div>
            )}

            {/* ══ TAB 1: COMPANY MANAGER & AUTO-SYNC (NEW / PRIMARY) ══ */}
            {activeTab === 'companies' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Multi-Software Auto-Discover Callout Card */}
                <div style={{
                  background: 'linear-gradient(135deg, rgba(16,185,129,0.08) 0%, rgba(245,158,11,0.06) 50%, rgba(99,102,241,0.06) 100%)',
                  border: '1px solid rgba(16,185,129,0.25)',
                  borderRadius: '1rem',
                  padding: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '1rem'
                }}>
                  <div style={{ maxWidth: '520px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, fontSize: '1rem', color: '#10b981' }}>
                      <Sparkles size={18} /> Multi-Software Company Manager
                    </div>
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      Manage distinct data repositories for <strong>BUSY ERP</strong>, <strong>TALLY PRIME</strong>, and <strong>ADV / PFA 9.1</strong>. Auto-discover all companies across directories and sync live.
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={handleDetectAndAutoRegisterAll}
                      disabled={autoRegistering}
                      style={{
                        ...primaryBtn('linear-gradient(135deg, #10b981 0%, #059669 100%)', '16,185,129'),
                        padding: '0.65rem 1.25rem',
                        fontWeight: 700
                      }}
                      title="Scan all software directories (BUSY + TALLY + ADV) and auto-register all companies"
                    >
                      {autoRegistering ? <RefreshCw size={15} className="dpm-spin" /> : <Zap size={15} />}
                      <span>{autoRegistering ? 'Detecting All Softwares…' : '⚡ Auto-Detect All Softwares'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('directories')}
                      style={{
                        ...ghostBtn,
                        border: '1px solid rgba(245,158,11,0.4)',
                        color: '#f59e0b',
                        background: 'rgba(245,158,11,0.08)'
                      }}
                      title="Configure separate directories for BUSY, TALLY, and ADV"
                    >
                      <Layers size={14} />
                      <span>Software Directories</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSyncAllCompanies}
                      disabled={syncingAll}
                      style={{
                        ...primaryBtn('linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', '59,130,246'),
                        padding: '0.65rem 1.15rem'
                      }}
                      title="Sequentially synchronize vouchers and master records for all discovered companies"
                    >
                      {syncingAll ? <RefreshCw size={15} className="dpm-spin" /> : <RefreshCw size={15} />}
                      <span>{syncingAll ? 'Syncing…' : 'Sync All'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenExplorer(currentPath)}
                      style={ghostBtn}
                      title="Open Busy Data directory in Windows File Explorer"
                    >
                      <ExternalLink size={14} style={{ color: '#3b82f6' }} />
                      <span>Explorer</span>
                    </button>
                  </div>
                </div>

                {/* ── REAL-TIME BDS FILE WATCHER STATUS BAR ── */}
                <div style={{
                  background: 'var(--bg-primary)',
                  border: `1px solid ${bdsWatcherStatus?.isEnabled !== false ? 'rgba(16,185,129,0.3)' : 'rgba(245,158,11,0.3)'}`,
                  borderRadius: '0.85rem',
                  padding: '0.85rem 1.15rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.85rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{
                      width: '10px', height: '10px', borderRadius: '50%',
                      background: bdsWatcherStatus?.isEnabled !== false ? '#10b981' : '#f59e0b',
                      boxShadow: `0 0 10px ${bdsWatcherStatus?.isEnabled !== false ? '#10b981' : '#f59e0b'}`,
                      flexShrink: 0
                    }} />
                    <div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span>Real-Time BDS File Watcher:</span>
                        <span style={{ color: bdsWatcherStatus?.isEnabled !== false ? '#10b981' : '#f59e0b' }}>
                          {bdsWatcherStatus?.isEnabled !== false ? 'ACTIVE (Zero-Lag Sync)' : 'PAUSED'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                        Listening to file modifications in <code style={{ fontFamily: 'monospace', color: '#6ee7b7' }}>{bdsWatcherStatus?.watchedPath || currentPath}</code> &middot; {bdsWatcherStatus?.totalTriggers || 0} change events auto-synced
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={handleTriggerWatcher}
                      disabled={triggeringWatcher}
                      style={{
                        ...ghostBtn,
                        padding: '0.35rem 0.75rem',
                        fontSize: '0.74rem',
                        gap: '0.35rem'
                      }}
                      title="Trigger a test background incremental sync to verify file watcher"
                    >
                      {triggeringWatcher ? <RefreshCw size={12} className="dpm-spin" /> : <Activity size={12} style={{ color: '#10b981' }} />}
                      <span>{triggeringWatcher ? 'Testing…' : 'Test Real-Time Sync'}</span>
                    </button>
                  </div>
                </div>

                {/* Companies Section Header & Software Filter Pills */}
                <div>
                  {(() => {
                    const softwareCounts = { ALL: (companies || []).length, BUSY: 0, TALLY: 0, ADV: 0 };
                    (companies || []).forEach(c => {
                      const s = c.software || (String(c.companyCode || '').startsWith('TALLY_') ? 'TALLY' : (String(c.companyCode || '').startsWith('PFA_') ? 'ADV' : 'BUSY'));
                      if (softwareCounts[s] !== undefined) softwareCounts[s]++;
                    });

                    const filteredCompanies = (companies || []).filter(c => {
                      const s = c.software || (String(c.companyCode || '').startsWith('TALLY_') ? 'TALLY' : (String(c.companyCode || '').startsWith('PFA_') ? 'ADV' : 'BUSY'));
                      if (softwareFilter !== 'ALL' && s !== softwareFilter) return false;

                      if (!companySearch.trim()) return true;
                      const q = companySearch.toLowerCase().trim();
                      return (c.name || '').toLowerCase().includes(q) || (c.companyCode || '').toLowerCase().includes(q) || (c.gstin || '').toLowerCase().includes(q);
                    });
                    return (
                      <>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div style={sectionLabel}>
                            <Building2 size={13} style={{ color: '#10b981' }} />
                            Workspace Companies ({filteredCompanies.length})
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                            <div style={{ position: 'relative', width: '210px' }}>
                              <Search size={13} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                              <input
                                type="text"
                                value={companySearch}
                                onChange={(e) => setCompanySearch(e.target.value)}
                                placeholder="Search companies…"
                                style={{
                                  width: '100%',
                                  padding: '0.35rem 0.65rem 0.35rem 1.85rem',
                                  fontSize: '0.76rem',
                                  borderRadius: '0.5rem',
                                  background: 'var(--bg-primary)',
                                  border: '1px solid var(--glass-border)',
                                  color: 'var(--text-primary)',
                                  outline: 'none'
                                }}
                              />
                            </div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                              <span>Active:</span>
                              <strong style={{ color: 'var(--text-primary)' }}>{selectedCompany?.name || selectedCompany?.companyCode || 'None'}</strong>
                              {selectedCompany && <SoftwareBadge company={selectedCompany} compact />}
                            </span>
                          </div>
                        </div>

                        {/* Software Source Filter Pills */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.85rem', flexWrap: 'wrap' }}>
                          {[
                            { id: 'ALL', label: 'All Softwares', count: softwareCounts.ALL, color: '#3b82f6' },
                            { id: 'BUSY', label: 'BUSY ERP', count: softwareCounts.BUSY, color: '#10b981' },
                            { id: 'TALLY', label: 'TALLY PRIME', count: softwareCounts.TALLY, color: '#f59e0b' },
                            { id: 'ADV', label: 'ADV / PFA 9.1', count: softwareCounts.ADV, color: '#8b5cf6' }
                          ].map(pill => (
                            <button
                              key={pill.id}
                              type="button"
                              onClick={() => setSoftwareFilter(pill.id)}
                              style={{
                                padding: '0.3rem 0.75rem',
                                borderRadius: '999px',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                background: softwareFilter === pill.id ? `${pill.color}22` : 'var(--glass-bg-subtle)',
                                border: `1.5px solid ${softwareFilter === pill.id ? pill.color : 'var(--glass-border)'}`,
                                color: softwareFilter === pill.id ? pill.color : 'var(--text-secondary)',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.4rem',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <span>{pill.label}</span>
                              <span style={{
                                fontSize: '0.67rem',
                                padding: '0.05rem 0.35rem',
                                borderRadius: '999px',
                                background: softwareFilter === pill.id ? pill.color : 'var(--glass-border)',
                                color: softwareFilter === pill.id ? '#ffffff' : 'var(--text-tertiary)',
                                fontWeight: 800
                              }}>
                                {pill.count}
                              </span>
                            </button>
                          ))}
                        </div>

                        {(!companies || companies.length === 0) ? (
                          <div style={{ padding: '3rem 1.5rem', textAlign: 'center', background: 'var(--bg-primary)', borderRadius: '1rem', border: '1px dashed var(--glass-border)' }}>
                            <Building2 size={36} style={{ opacity: 0.2, margin: '0 auto 0.75rem' }} />
                            <p style={{ margin: 0, fontWeight: 600 }}>No companies registered in BusySync yet</p>
                            <p style={{ margin: '0.35rem 0 1rem', fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
                              Click &ldquo;Auto-Register Disk Companies&rdquo; above to automatically discover companies from your Busy Data directory.
                            </p>
                            <button
                              onClick={handleAutoRegisterCompanies}
                              disabled={autoRegistering}
                              style={{ ...primaryBtn('linear-gradient(135deg, #10b981 0%, #059669 100%)', '16,185,129'), margin: '0 auto' }}
                            >
                              Auto-Register Now
                            </button>
                          </div>
                        ) : filteredCompanies.length === 0 ? (
                          <div style={{ padding: '2rem 1.5rem', textAlign: 'center', background: 'var(--bg-primary)', borderRadius: '1rem', border: '1px solid var(--glass-border-subtle)' }}>
                            <Search size={28} style={{ opacity: 0.3, margin: '0 auto 0.5rem' }} />
                            <p style={{ margin: 0, fontWeight: 600, fontSize: '0.9rem' }}>No companies matching &ldquo;{companySearch}&rdquo;</p>
                            <button onClick={() => setCompanySearch('')} style={{ ...ghostBtn, margin: '0.75rem auto 0', fontSize: '0.78rem' }}>
                              Clear Search
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {filteredCompanies.map(comp => {
                              const isCurrentActive = comp.id === selectedCompany?.id || comp.companyCode === selectedCompany?.companyCode;
                              const isSyncingThis = syncingCompanyCode === comp.companyCode;
                              const isUnsynced = (comp.totalVouchers || 0) === 0;
                              const isEditingThis = editingCompany?.companyCode === comp.companyCode;

                              return (
                                <div
                                  key={comp.id || comp.companyCode}
                                  style={{
                                    background: isCurrentActive ? 'rgba(16,185,129,0.06)' : 'var(--bg-primary)',
                                    border: `1px solid ${isCurrentActive ? '#10b981' : 'var(--glass-border-subtle)'}`,
                                    borderRadius: '0.85rem',
                                    padding: '1rem 1.25rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '1rem',
                                    transition: 'all 0.15s ease'
                                  }}
                                >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: 1, minWidth: 0 }}>
                              <SoftwareAvatar company={comp} isActive={isCurrentActive} size={42} iconSize={20} />

                              <div style={{ minWidth: 0, flex: 1 }}>
                                {isEditingThis ? (
                                  <form onSubmit={handleSaveCompanyEdit} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                    <input
                                      type="text"
                                      value={editingCompany.name}
                                      onChange={(e) => setEditingCompany({ ...editingCompany, name: e.target.value })}
                                      autoFocus
                                      style={{
                                        padding: '0.3rem 0.6rem',
                                        fontSize: '0.85rem',
                                        borderRadius: '0.45rem',
                                        border: '1px solid var(--accent-primary)',
                                        background: 'var(--bg-primary)',
                                        color: 'var(--text-primary)',
                                        outline: 'none',
                                        minWidth: '220px'
                                      }}
                                    />
                                    <button
                                      type="submit"
                                      disabled={savingCompanyEdit}
                                      style={{ ...primaryBtn('var(--accent-primary)', '59,130,246'), padding: '0.3rem 0.6rem', fontSize: '0.74rem' }}
                                      title="Save Company Name"
                                    >
                                      {savingCompanyEdit ? <RefreshCw size={12} className="dpm-spin" /> : <Save size={12} />}
                                      <span>Save</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingCompany(null)}
                                      style={{ ...ghostBtn, padding: '0.3rem 0.6rem', fontSize: '0.74rem' }}
                                      title="Cancel"
                                    >
                                      <X size={12} />
                                    </button>
                                  </form>
                                ) : (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                    <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                                      {comp.name || comp.companyCode}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setEditingCompany({ companyCode: comp.companyCode, name: comp.name || comp.companyCode, gstin: comp.gstin || '' })}
                                      style={{ background: 'transparent', border: 'none', padding: '0.1rem', cursor: 'pointer', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center' }}
                                      title="Edit display name / alias"
                                    >
                                      <Edit3 size={12} />
                                    </button>
                                    <span style={{
                                      fontFamily: 'monospace',
                                      fontWeight: 700,
                                      fontSize: '0.72rem',
                                      background: 'var(--glass-bg-subtle)',
                                      border: '1px solid var(--glass-border)',
                                      padding: '0.1rem 0.45rem',
                                      borderRadius: '4px',
                                      color: 'var(--text-secondary)'
                                    }}>
                                      {comp.companyCode}
                                    </span>

                                    {/* Software Platform Badge */}
                                    <SoftwareBadge company={comp} />
                                    {isCurrentActive && (
                                      <span style={{
                                        fontSize: '0.68rem',
                                        fontWeight: 700,
                                        background: 'rgba(16,185,129,0.15)',
                                        color: '#10b981',
                                        border: '1px solid rgba(16,185,129,0.3)',
                                        padding: '0.1rem 0.45rem',
                                        borderRadius: '999px'
                                      }}>
                                        CURRENT ACTIVE
                                      </span>
                                    )}
                                    {isUnsynced && (
                                      <span style={{
                                        fontSize: '0.68rem',
                                        fontWeight: 700,
                                        background: 'rgba(245,158,11,0.15)',
                                        color: '#f59e0b',
                                        border: '1px solid rgba(245,158,11,0.3)',
                                        padding: '0.1rem 0.45rem',
                                        borderRadius: '999px'
                                      }}>
                                        NEW / READY TO SYNC
                                      </span>
                                    )}
                                  </div>
                                )}

                                <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '0.25rem', flexWrap: 'wrap' }}>
                                  <span>
                                    {comp.totalVouchers > 0 ? (
                                      <strong style={{ color: '#10b981' }}>{comp.totalVouchers.toLocaleString()} Vouchers</strong>
                                    ) : (
                                      <span style={{ color: '#f59e0b' }}>0 vouchers synced</span>
                                    )}
                                  </span>
                                  <span>•</span>
                                  <span>
                                    {comp.totalFinancialYears > 0 ? `${comp.totalFinancialYears} FY(s)` : 'Financial years registered'}
                                  </span>
                                  {comp.gstin && (
                                    <>
                                      <span>•</span>
                                      <span style={{ fontFamily: 'monospace' }}>GST: {comp.gstin}</span>
                                    </>
                                  )}
                                </div>

                                {/* Financial Year Badges */}
                                {Array.isArray(comp.financialYears) && comp.financialYears.length > 0 && (
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.45rem' }}>
                                    {comp.financialYears.map((fy, i) => (
                                      <span
                                        key={fy.id || i}
                                        style={{
                                          fontSize: '0.68rem',
                                          fontWeight: 600,
                                          background: 'rgba(59,130,246,0.08)',
                                          border: '1px solid rgba(59,130,246,0.22)',
                                          color: '#60a5fa',
                                          padding: '0.12rem 0.45rem',
                                          borderRadius: '4px',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '0.25rem'
                                        }}
                                        title={fy.path || fy.folderName}
                                      >
                                        <Layers size={10} />
                                        {fy.folderName ? fy.folderName.replace(/^db1?/, 'FY ') : `FY ${i+1}`}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {/* Custom Item Master Field Mapping Badge */}
                                {(comp.itemMfgSourceMapping || comp.itemCategorySourceMapping) && (
                                  <div style={{ marginTop: '0.4rem' }}>
                                    <span
                                      style={{
                                        fontSize: '0.68rem',
                                        fontWeight: 600,
                                        background: 'rgba(168,85,247,0.1)',
                                        border: '1px solid rgba(168,85,247,0.28)',
                                        color: '#c084fc',
                                        padding: '0.12rem 0.5rem',
                                        borderRadius: '4px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem'
                                      }}
                                      title={`Item Master Resolver Override for ${comp.companyCode}: Brand=${comp.itemMfgSourceMapping || 'OF1'}, Category=${comp.itemCategorySourceMapping || 'GROUP'}`}
                                    >
                                      <Sparkles size={10} />
                                      Mapping: Brand [{comp.itemMfgSourceMapping || 'OF1'}] &bull; Cat [{comp.itemCategorySourceMapping || 'GROUP'}]
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Actions */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                onClick={() => handleSyncCompanySmart(comp)}
                                disabled={isSyncingThis}
                                style={{
                                  background: 'var(--glass-bg-subtle)',
                                  border: '1px solid var(--glass-border)',
                                  color: 'var(--text-primary)',
                                  padding: '0.45rem 0.75rem',
                                  borderRadius: '0.5rem',
                                  fontSize: '0.78rem',
                                  fontWeight: 600,
                                  cursor: isSyncingThis ? 'not-allowed' : 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.35rem'
                                }}
                                title={`Synchronize vouchers and masters for ${comp.companyCode} (${comp.software || 'Software'})`}
                              >
                                {isSyncingThis ? <RefreshCw size={13} className="dpm-spin" /> : <Zap size={13} style={{ color: '#f59e0b' }} />}
                                <span>{isSyncingThis ? 'Syncing…' : 'Sync Data'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleQuickBackup(comp.companyCode)}
                                disabled={backingUpCode === comp.companyCode}
                                style={{
                                  ...ghostBtn,
                                  padding: '0.45rem 0.65rem',
                                  fontSize: '0.75rem',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem'
                                }}
                                title={`Create immediate ZIP backup snapshot of ${comp.companyCode}`}
                              >
                                {backingUpCode === comp.companyCode ? <RefreshCw size={13} className="dpm-spin" /> : <Archive size={13} style={{ color: '#8b5cf6' }} />}
                                <span>{backingUpCode === comp.companyCode ? 'Backing up…' : 'Backup'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenExplorer(`${currentPath}\\${comp.companyCode}`)}
                                style={{
                                  ...ghostBtn,
                                  padding: '0.45rem 0.65rem',
                                  fontSize: '0.75rem',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem'
                                }}
                                title={`Open folder for ${comp.companyCode} in Windows Explorer`}
                              >
                                <FolderOpen size={13} style={{ color: '#3b82f6' }} />
                                <span>Folder</span>
                              </button>

                              {!isCurrentActive ? (
                                <button
                                  type="button"
                                  onClick={() => handleSelectCompany(comp)}
                                  style={{
                                    ...primaryBtn('linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', '59,130,246'),
                                    padding: '0.45rem 0.85rem',
                                    fontSize: '0.78rem'
                                  }}
                                  title="Switch to this company as your current workspace"
                                >
                                  <ArrowRight size={13} />
                                  <span>Switch to Co.</span>
                                </button>
                              ) : (
                                <div style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  padding: '0.45rem 0.75rem',
                                  borderRadius: '0.5rem',
                                  background: 'rgba(16,185,129,0.1)',
                                  color: '#10b981',
                                  fontSize: '0.78rem',
                                  fontWeight: 700
                                }}>
                                  <Check size={14} /> Active
                                </div>
                              )}

                              {!isCurrentActive && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCompany(comp.companyCode, comp.name)}
                                  style={{
                                    ...ghostBtn,
                                    padding: '0.45rem 0.55rem',
                                    fontSize: '0.75rem',
                                    color: '#ef4444',
                                    border: '1px solid rgba(239,68,68,0.25)'
                                  }}
                                  title={`Remove ${comp.companyCode} from BusySync`}
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* ══ TAB: MULTI-SOFTWARE DIRECTORIES (BUSY / TALLY / ADV) ══ */}
      {activeTab === 'directories' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Header & Quick Action Banner */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(59, 130, 246, 0.05) 100%)',
            border: '1px solid rgba(245, 158, 11, 0.25)',
            borderRadius: '0.85rem',
            padding: '1.15rem 1.35rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1.25rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ minWidth: 260, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                <Layers size={18} style={{ color: '#f59e0b' }} />
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Multi-Software Data Directories Manager
                </h3>
              </div>
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Configure independent storage repositories and live connectors for <strong>BUSY ERP</strong> (BDS/MDB), <strong>TALLY PRIME</strong> (XML Gateway &amp; Data Path), and <strong>ADV / PFA 9.1</strong> (DBF).
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleSaveSoftwareDirs}
                disabled={savingSoftwareDirs}
                style={{
                  ...ghostBtn,
                  padding: '0.55rem 0.95rem',
                  fontSize: '0.8rem',
                  border: '1px solid var(--glass-border)'
                }}
                title="Save all configured paths to software_directories.json"
              >
                {savingSoftwareDirs ? <RefreshCw size={14} className="dpm-spin" /> : <Save size={14} style={{ color: '#10b981' }} />}
                <span>{savingSoftwareDirs ? 'Saving…' : 'Save Config'}</span>
              </button>

              <button
                type="button"
                onClick={handleDetectAndAutoRegisterAll}
                disabled={autoRegistering}
                style={{
                  ...primaryBtn('linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', '245,158,11'),
                  padding: '0.55rem 1.1rem',
                  fontSize: '0.82rem'
                }}
                title="Scan BUSY, TALLY, and ADV directories and auto-register all discovered companies"
              >
                {autoRegistering ? <RefreshCw size={14} className="dpm-spin" /> : <Zap size={14} />}
                <span>{autoRegistering ? 'Scanning All…' : 'Auto-Detect All Softwares'}</span>
              </button>
            </div>
          </div>

          {/* Software Cards Container */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

            {/* ── 1. BUSY ERP CARD ── */}
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              borderRadius: '0.85rem',
              padding: '1.15rem 1.25rem',
              boxShadow: '0 2px 10px rgba(0,0,0,0.05)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <div style={{
                    width: 34,
                    height: 34,
                    borderRadius: '0.5rem',
                    background: 'rgba(16, 185, 129, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#10b981'
                  }}>
                    <Database size={18} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>BUSY Accounting ERP</span>
                      <span style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.5rem',
                        borderRadius: 999,
                        background: 'rgba(16, 185, 129, 0.15)',
                        color: '#10b981',
                        border: '1px solid rgba(16, 185, 129, 0.3)'
                      }}>
                        BDS / MDB Jet Databases
                      </span>
                    </div>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                      Folder containing COMP0001, COMP0002... company folders
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <button
                    type="button"
                    onClick={() => handleOpenExplorer(softwareDirs.busy?.path || 'C:\\Busy Data')}
                    style={{ ...ghostBtn, padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
                    title="Open BUSY data folder in Windows File Explorer"
                  >
                    <FolderOpen size={13} style={{ color: '#3b82f6' }} />
                    <span>Explorer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScanSoftware('BUSY')}
                    disabled={scanningSoftware === 'BUSY'}
                    style={{
                      ...primaryBtn('linear-gradient(135deg, #10b981 0%, #059669 100%)', '16,185,129'),
                      padding: '0.35rem 0.75rem',
                      fontSize: '0.75rem'
                    }}
                  >
                    {scanningSoftware === 'BUSY' ? <RefreshCw size={13} className="dpm-spin" /> : <Search size={13} />}
                    <span>{scanningSoftware === 'BUSY' ? 'Scanning…' : 'Scan BUSY Data'}</span>
                  </button>
                </div>
              </div>

              {/* Path Input */}
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  BUSY Data Folder Directory Path:
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    type="text"
                    value={softwareDirs.busy?.path || ''}
                    onChange={(e) => setSoftwareDirs(prev => ({
                      ...prev,
                      busy: { ...(prev.busy || {}), path: e.target.value }
                    }))}
                    placeholder="e.g. C:\Busy Data"
                    style={{ ...monoInputStyle, padding: '0.55rem 0.85rem', fontSize: '0.82rem' }}
                  />
                </div>

                {/* Preset drive buttons */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.45rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Common paths:</span>
                  {['C:\\Busy Data', 'D:\\Busy Data', 'E:\\Busy Data', 'C:\\BusyData'].map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setSoftwareDirs(prev => ({ ...prev, busy: { ...(prev.busy || {}), path: p } }))}
                      style={{
                        fontSize: '0.7rem',
                        padding: '0.15rem 0.5rem',
                        borderRadius: '0.35rem',
                        background: softwareDirs.busy?.path === p ? 'rgba(16,185,129,0.18)' : 'var(--glass-bg-subtle)',
                        border: `1px solid ${softwareDirs.busy?.path === p ? '#10b981' : 'var(--glass-border)'}`,
                        color: softwareDirs.busy?.path === p ? '#10b981' : 'var(--text-secondary)',
                        cursor: 'pointer'
                      }}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* ── 2. TALLY PRIME CARD ── */}
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              borderRadius: '0.85rem',
              padding: '1.15rem 1.25rem',
              boxShadow: '0 2px 10px rgba(0,0,0,0.05)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <div style={{
                    width: 34,
                    height: 34,
                    borderRadius: '0.5rem',
                    background: 'rgba(245, 158, 11, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#f59e0b'
                  }}>
                    <Activity size={18} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>TallyPrime / Tally.ERP 9</span>
                      <span style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.5rem',
                        borderRadius: 999,
                        background: 'rgba(245, 158, 11, 0.15)',
                        color: '#f59e0b',
                        border: '1px solid rgba(245, 158, 11, 0.3)'
                      }}>
                        XML Gateway &amp; Disk
                      </span>
                      {tallyLiveStatus?.online ? (
                        <span style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '0.12rem 0.5rem',
                          borderRadius: 999,
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: '#10b981',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem'
                        }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
                          Live Gateway ({tallyLiveStatus.latencyMs || 14}ms)
                        </span>
                      ) : (
                        <span style={{
                          fontSize: '0.68rem',
                          fontWeight: 600,
                          padding: '0.12rem 0.5rem',
                          borderRadius: 999,
                          background: 'rgba(239, 68, 68, 0.12)',
                          color: '#f87171',
                          border: '1px solid rgba(239, 68, 68, 0.25)'
                        }}>
                          Gateway Offline
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                      {tallyLiveStatus?.activeCompany
                        ? `Active Tally Company: "${tallyLiveStatus.activeCompany}"`
                        : 'Connects to TallyPrime via XML Gateway (Port 9000) or disk data folder'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <button
                    type="button"
                    onClick={() => checkTallyLive(true)}
                    style={{ ...ghostBtn, padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
                    title="Test ping connection to Tally XML Gateway"
                  >
                    <Activity size={13} style={{ color: '#f59e0b' }} />
                    <span>Test Gateway</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenExplorer(softwareDirs.tally?.path || 'C:\\Program Files\\TallyPrime\\Data')}
                    style={{ ...ghostBtn, padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
                    title="Open Tally Data folder in Windows Explorer"
                  >
                    <FolderOpen size={13} style={{ color: '#3b82f6' }} />
                    <span>Explorer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScanSoftware('TALLY')}
                    disabled={scanningSoftware === 'TALLY'}
                    style={{
                      ...primaryBtn('linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', '245,158,11'),
                      padding: '0.35rem 0.75rem',
                      fontSize: '0.75rem'
                    }}
                  >
                    {scanningSoftware === 'TALLY' ? <RefreshCw size={13} className="dpm-spin" /> : <Search size={13} />}
                    <span>{scanningSoftware === 'TALLY' ? 'Fetching…' : 'Fetch Tally'}</span>
                  </button>
                </div>
              </div>

              {/* Tally Host / Port & Data Path inputs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                    XML Gateway Host:
                  </label>
                  <input
                    type="text"
                    value={softwareDirs.tally?.host || '127.0.0.1'}
                    onChange={(e) => setSoftwareDirs(prev => ({
                      ...prev,
                      tally: { ...(prev.tally || {}), host: e.target.value }
                    }))}
                    placeholder="127.0.0.1"
                    style={{ ...monoInputStyle, padding: '0.55rem 0.85rem', fontSize: '0.82rem' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                    Gateway Port (default 9000):
                  </label>
                  <input
                    type="number"
                    value={softwareDirs.tally?.port || 9000}
                    onChange={(e) => setSoftwareDirs(prev => ({
                      ...prev,
                      tally: { ...(prev.tally || {}), port: parseInt(e.target.value) || 9000 }
                    }))}
                    placeholder="9000"
                    style={{ ...monoInputStyle, padding: '0.55rem 0.85rem', fontSize: '0.82rem' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                    Local Tally Data Folder Path (Optional disk fallback):
                  </label>
                  <input
                    type="text"
                    value={softwareDirs.tally?.path || ''}
                    onChange={(e) => setSoftwareDirs(prev => ({
                      ...prev,
                      tally: { ...(prev.tally || {}), path: e.target.value }
                    }))}
                    placeholder="e.g. C:\Program Files\TallyPrime\Data"
                    style={{ ...monoInputStyle, padding: '0.55rem 0.85rem', fontSize: '0.82rem' }}
                  />
                  {/* Common Tally paths */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.45rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Common paths:</span>
                    {['C:\\Program Files\\TallyPrime\\Data', 'C:\\TallyPrime\\Data', 'C:\\Tally.ERP9\\Data', 'D:\\TallyPrime\\Data'].map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setSoftwareDirs(prev => ({ ...prev, tally: { ...(prev.tally || {}), path: p } }))}
                        style={{
                          fontSize: '0.7rem',
                          padding: '0.15rem 0.5rem',
                          borderRadius: '0.35rem',
                          background: softwareDirs.tally?.path === p ? 'rgba(245,158,11,0.18)' : 'var(--glass-bg-subtle)',
                          border: `1px solid ${softwareDirs.tally?.path === p ? '#f59e0b' : 'var(--glass-border)'}`,
                          color: softwareDirs.tally?.path === p ? '#f59e0b' : 'var(--text-secondary)',
                          cursor: 'pointer'
                        }}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* ── 3. ADV / AdvPACK (PFA 9.1) CARD ── */}
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid rgba(139, 92, 246, 0.35)',
              borderRadius: '0.85rem',
              padding: '1.15rem 1.25rem',
              boxShadow: '0 2px 10px rgba(0,0,0,0.05)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <div style={{
                    width: 34,
                    height: 34,
                    borderRadius: '0.5rem',
                    background: 'rgba(139, 92, 246, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#8b5cf6'
                  }}>
                    <Layers size={18} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>ADV / AdvPACK (PFA 9.1)</span>
                      <span style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.5rem',
                        borderRadius: 999,
                        background: 'rgba(139, 92, 246, 0.15)',
                        color: '#8b5cf6',
                        border: '1px solid rgba(139, 92, 246, 0.3)'
                      }}>
                        FoxPro DBF Data
                      </span>
                    </div>
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                      Directory containing PFA 9.1 data files ($s_*.dat / DBF tables)
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <button
                    type="button"
                    onClick={() => handleOpenExplorer(softwareDirs.adv?.path || 'C:\\pfa91')}
                    style={{ ...ghostBtn, padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
                    title="Open ADV/PFA data folder in Windows File Explorer"
                  >
                    <FolderOpen size={13} style={{ color: '#3b82f6' }} />
                    <span>Explorer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScanSoftware('ADV')}
                    disabled={scanningSoftware === 'ADV'}
                    style={{
                      ...primaryBtn('linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)', '139,92,246'),
                      padding: '0.35rem 0.75rem',
                      fontSize: '0.75rem'
                    }}
                  >
                    {scanningSoftware === 'ADV' ? <RefreshCw size={13} className="dpm-spin" /> : <Search size={13} />}
                    <span>{scanningSoftware === 'ADV' ? 'Scanning…' : 'Scan ADV Data'}</span>
                  </button>
                </div>
              </div>

              {/* Path Input */}
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  ADV / PFA Data Folder Directory Path:
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    type="text"
                    value={softwareDirs.adv?.path || ''}
                    onChange={(e) => setSoftwareDirs(prev => ({
                      ...prev,
                      adv: { ...(prev.adv || {}), path: e.target.value }
                    }))}
                    placeholder="e.g. C:\pfa91"
                    style={{ ...monoInputStyle, padding: '0.55rem 0.85rem', fontSize: '0.82rem' }}
                  />
                </div>

                {/* Preset drive buttons */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.45rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>Common paths:</span>
                  {['C:\\pfa91', 'D:\\pfa91', 'C:\\Advpack', 'D:\\Advpack'].map(p => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setSoftwareDirs(prev => ({ ...prev, adv: { ...(prev.adv || {}), path: p } }))}
                      style={{
                        fontSize: '0.7rem',
                        padding: '0.15rem 0.5rem',
                        borderRadius: '0.35rem',
                        background: softwareDirs.adv?.path === p ? 'rgba(139,92,246,0.18)' : 'var(--glass-bg-subtle)',
                        border: `1px solid ${softwareDirs.adv?.path === p ? '#8b5cf6' : 'var(--glass-border)'}`,
                        color: softwareDirs.adv?.path === p ? '#8b5cf6' : 'var(--text-secondary)',
                        cursor: 'pointer'
                      }}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ── 4. SCAN RESULTS PREVIEW (if scanSummary exists) ── */}
          {scanSummary && (
            <div style={{
              background: 'var(--bg-primary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '0.85rem',
              padding: '1.15rem 1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <CheckCircle2 size={16} style={{ color: '#10b981' }} />
                  <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700 }}>
                    Scan Results: {scanSummary.software} ({scanSummary.companies?.length || 0} Companies Found)
                  </h4>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={handleRegisterScanSummary}
                    disabled={autoRegistering || !scanSummary.companies?.length}
                    style={{
                      ...primaryBtn('linear-gradient(135deg, #10b981 0%, #059669 100%)', '16,185,129'),
                      padding: '0.35rem 0.85rem',
                      fontSize: '0.76rem'
                    }}
                  >
                    {autoRegistering ? <RefreshCw size={13} className="dpm-spin" /> : <Sparkles size={13} />}
                    <span>Register All to BusySync</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('companies')}
                    style={{ ...ghostBtn, padding: '0.35rem 0.75rem', fontSize: '0.76rem' }}
                  >
                    View in Company Manager &rarr;
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '220px', overflowY: 'auto' }}>
                {scanSummary.companies?.map((comp, idx) => {
                  const isTally = comp.software === 'TALLY' || String(comp.companyCode).startsWith('TALLY_');
                  const isAdv = comp.software === 'ADV' || String(comp.companyCode).startsWith('PFA_');
                  const badgeColor = isTally ? '#f59e0b' : (isAdv ? '#8b5cf6' : '#10b981');
                  const label = isTally ? 'TALLY PRIME' : (isAdv ? 'ADV / PFA' : 'BUSY ERP');

                  return (
                    <div
                      key={comp.companyCode || idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.55rem 0.85rem',
                        borderRadius: '0.5rem',
                        background: 'var(--glass-bg-subtle)',
                        border: '1px solid var(--glass-border-subtle)',
                        fontSize: '0.8rem'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.4rem',
                          borderRadius: 999,
                          background: `${badgeColor}18`,
                          color: badgeColor,
                          border: `1px solid ${badgeColor}40`
                        }}>
                          {label}
                        </span>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{comp.name}</span>
                        <span style={{ fontFamily: 'monospace', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>[{comp.companyCode}]</span>
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {comp.path || comp.source || 'Active Server'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

            {/* ══ TAB 2: BROWSE & SELECT TAB ══ */}
            {activeTab === 'browse' && (
              <>
                {/* Quick Preset Paths */}
                <div>
                  <div style={sectionLabel}>
                    <Zap size={12} style={{ color: '#f59e0b' }} />
                    Common ERP Data Paths
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {PRESET_PATHS.map(preset => (
                      <button
                        key={preset}
                        className="dpm-preset-pill"
                        onClick={() => {
                          setInputPath(preset);
                          fetchDirectoryContent(preset);
                          handleSelectAndScanPath(preset);
                        }}
                        style={{
                          background: (currentPath === preset || inputPath === preset) ? 'rgba(59,130,246,0.15)' : 'var(--glass-bg-subtle)',
                          border: `1px solid ${(currentPath === preset || inputPath === preset) ? 'var(--accent-primary)' : 'var(--glass-border)'}`,
                          color: (currentPath === preset || inputPath === preset) ? 'var(--accent-primary)' : 'var(--text-secondary)',
                          borderRadius: '0.5rem',
                          padding: '0.4rem 0.85rem',
                          fontSize: '0.8rem',
                          cursor: 'pointer',
                          display: 'flex', alignItems: 'center', gap: '0.4rem',
                          fontWeight: 600,
                          fontFamily: 'monospace'
                        }}
                        title={`Select and switch directory to "${preset}"`}
                      >
                        <Folder size={13} style={{ opacity: 0.7 }} />
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Path Input + Actions */}
                <div>
                  <div style={sectionLabel}>
                    <HardDrive size={12} style={{ color: '#3b82f6' }} />
                    Target Software Data Directory
                  </div>
                  <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
                      <Folder size={16} style={{ position: 'absolute', left: '0.9rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)', pointerEvents: 'none' }} />
                      <input
                        className="dpm-input"
                        type="text"
                        value={inputPath}
                        onChange={(e) => setInputPath(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') fetchDirectoryContent(inputPath); }}
                        placeholder="e.g. C:\Busy Data  or  D:\BUSY\DATA"
                        style={{ ...monoInputStyle, paddingLeft: '2.5rem' }}
                      />
                    </div>
                    <button
                      type="button"
                      className="dpm-ghost-btn"
                      onClick={() => handleOpenExplorer(inputPath || currentPath)}
                      style={ghostBtn}
                      title="Open this directory in Windows File Explorer"
                    >
                      <ExternalLink size={14} style={{ color: '#3b82f6' }} />
                      <span>Explorer</span>
                    </button>
                    <button
                      type="button"
                      className="dpm-primary-btn"
                      onClick={handleAutoRegisterCompanies}
                      disabled={autoRegistering}
                      style={primaryBtn('linear-gradient(135deg,#3b82f6,#1d4ed8)', '59,130,246')}
                      title="Scan this directory and auto-register all discovered companies and financial years"
                    >
                      {autoRegistering ? <RefreshCw size={15} className="dpm-spin" /> : <Sparkles size={15} />}
                      <span>{autoRegistering ? 'Registering…' : 'Auto-Register Companies'}</span>
                    </button>
                    <button
                      type="button"
                      className="dpm-primary-btn"
                      onClick={() => handleSelectAndScanPath(inputPath)}
                      disabled={scanning}
                      style={primaryBtn('linear-gradient(135deg,#10b981,#059669)', '16,185,129')}
                      title="Set this as your active software data directory"
                    >
                      {scanning ? <RefreshCw size={15} className="dpm-spin" /> : <Check size={15} />}
                      <span>{scanning ? 'Applying…' : 'Apply & Set Directory'}</span>
                    </button>
                  </div>
                </div>

                {/* LAN / Network Share Hint */}
                <div style={{ ...infoBox('59,130,246'), fontSize: '0.78rem', padding: '0.65rem 0.95rem' }}>
                  <HardDrive size={15} style={{ flexShrink: 0, marginTop: '0.1rem', color: '#3b82f6' }} />
                  <div>
                    <strong>LAN &amp; Network Shared Folders:</strong> For multi-user setups, you can enter UNC paths directly like <code style={{ fontFamily: 'monospace', color: '#60a5fa' }}>\\192.168.1.100\BusyData</code> or mapped drives like <code style={{ fontFamily: 'monospace', color: '#60a5fa' }}>Z:\Busy Data</code>. BusySync monitors remote BDS files across your local network in real time.
                  </div>
                </div>

                {/* Scan Result */}
                {scanResult && (
                  <div style={{
                    background: 'rgba(16,185,129,0.08)',
                    border: '1px solid rgba(16,185,129,0.2)',
                    borderRadius: '0.875rem',
                    padding: '1rem 1.15rem',
                    display: 'flex', flexDirection: 'column', gap: '0.4rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#10b981', fontSize: '0.875rem' }}>
                      <CheckCircle2 size={17} />
                      Directory Updated Successfully
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                      <span style={{ fontFamily: 'monospace', color: '#6ee7b7', fontWeight: 600 }}>{scanResult.folderPath}</span>
                      {scanResult.count > 0
                        ? <> &mdash; Found <strong style={{ color: '#10b981' }}>{scanResult.count}</strong> company folder{scanResult.count > 1 ? 's' : ''}: {scanResult.companies.map(c => `${c.name} (${c.companyCode})`).join(', ')}</>
                        : <> — Directory saved. Create company folders in the <strong>Create Company</strong> tab.</>
                      }
                    </div>
                  </div>
                )}

                {/* Drive Selector */}
                {availableDrives?.length > 0 && (
                  <div style={{
                    padding: '0.7rem 1rem',
                    borderRadius: '0.75rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--glass-border-subtle)',
                    display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap'
                  }}>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.08em', whiteSpace: 'nowrap' }}>
                      Drives
                    </span>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {availableDrives.map((drv) => {
                        const isSelected = currentPath?.toUpperCase().startsWith(drv.toUpperCase()) || inputPath?.toUpperCase().startsWith(drv.toUpperCase());
                        return (
                          <button
                            key={drv}
                            type="button"
                            className="dpm-drive-pill"
                            onClick={() => { setInputPath(drv); fetchDirectoryContent(drv); }}
                            style={{
                              background: isSelected ? 'rgba(59,130,246,0.15)' : 'var(--glass-bg-subtle)',
                              border: `1px solid ${isSelected ? 'var(--accent-primary)' : 'var(--glass-border)'}`,
                              color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                              borderRadius: '0.4rem',
                              padding: '0.3rem 0.65rem',
                              fontSize: '0.8rem',
                              cursor: 'pointer',
                              display: 'flex', alignItems: 'center', gap: '0.3rem',
                              fontWeight: 700, fontFamily: 'monospace'
                            }}
                          >
                            <HardDrive size={12} />
                            {drv}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Directory Explorer */}
                <div>
                  {/* Breadcrumb bar */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '0.5rem',
                    gap: '0.5rem'
                  }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.1rem',
                      flex: 1,
                      minWidth: 0
                    }}>
                      {currentPath && (() => {
                        const raw = currentPath.replace(/\/+/g, '\\');
                        const parts = raw.split('\\').filter(Boolean);
                        const segments = [];
                        if (parts.length > 0) {
                          const driveLetter = parts[0].includes(':') ? parts[0] : parts[0] + ':';
                          segments.push({ label: driveLetter, path: driveLetter + '\\' });
                          let built = driveLetter + '\\';
                          for (let i = 1; i < parts.length; i++) {
                            built = built.endsWith('\\') ? built + parts[i] : built + '\\' + parts[i];
                            segments.push({ label: parts[i], path: built });
                          }
                        }
                        return segments.map((seg, idx) => (
                          <React.Fragment key={seg.path}>
                            {idx > 0 && <span className="dpm-crumb-sep">›</span>}
                            <button
                              className="dpm-crumb"
                              type="button"
                              onClick={() => { setInputPath(seg.path); fetchDirectoryContent(seg.path); }}
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: '0.2rem 0.4rem',
                                fontSize: idx === 0 ? '0.72rem' : '0.8rem',
                                fontFamily: 'monospace',
                                fontWeight: idx === segments.length - 1 ? 700 : 500,
                                color: idx === segments.length - 1 ? 'var(--text-primary)' : 'var(--text-secondary)',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                flexShrink: idx === segments.length - 1 ? 1 : 0,
                                overflow: idx === segments.length - 1 ? 'hidden' : 'visible',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}
                              title={`Go to ${seg.path}`}
                            >
                              {idx === 0 && <HardDrive size={11} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />}
                              {idx > 0 && idx === segments.length - 1 && <Folder size={11} style={{ color: '#f59e0b', flexShrink: 0 }} />}
                              <span>{seg.label}</span>
                            </button>
                          </React.Fragment>
                        ));
                      })()}
                    </div>
                    {/* Actions integrated into breadcrumb bar */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                      {currentPath && currentPath.split(/[/\\]/).filter(Boolean).length > 1 && (
                        <button
                          type="button"
                          onClick={handleGoUp}
                          className="dpm-ghost-btn"
                          style={{ ...ghostBtn, padding: '0.25rem 0.6rem', fontSize: '0.75rem', flexShrink: 0 }}
                          title="Go up one level"
                        >
                          <CornerLeftUp size={13} />
                          <span>Up</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSelectAndScanPath(currentPath)}
                        disabled={scanning || !currentPath}
                        className="dpm-primary-btn"
                        style={{
                          ...primaryBtn('linear-gradient(135deg,#10b981,#059669)', '16,185,129'),
                          padding: '0.25rem 0.7rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          borderRadius: '0.45rem',
                          flexShrink: 0
                        }}
                        title={`Select and apply current folder "${currentPath}"`}
                      >
                        {scanning ? <RefreshCw size={12} className="dpm-spin" /> : <Check size={12} />}
                        <span>Select Current Folder</span>
                      </button>
                    </div>
                  </div>

                  <div style={{ ...panelCard, maxHeight: '280px', overflowY: 'auto' }} className="dpm-scrollbar">
                    {loadingBrowser ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem' }}>
                        <RefreshCw size={16} className="dpm-spin" />
                        Loading folders…
                      </div>
                    ) : directories.length > 0 ? (
                      directories.map((dir) => (
                        <div
                          key={dir.name}
                          className="dpm-dir-row"
                          style={{
                            padding: '0.6rem 1rem',
                            borderBottom: '1px solid var(--glass-border-subtle)',
                            display: 'flex', alignItems: 'center', gap: '0.65rem',
                            fontSize: '0.85rem', color: 'var(--text-primary)'
                          }}
                        >
                          <div
                            onClick={() => handleNavigateSubdir(dir.name)}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flex: 1, cursor: 'pointer', overflow: 'hidden', minWidth: 0 }}
                          >
                            {dir.isCompanyFolder
                              ? <Building2 size={16} style={{ color: '#10b981', flexShrink: 0 }} />
                              : dir.name.endsWith(':\\') || dir.name.length === 3
                                ? <HardDrive size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                                : <Folder size={16} style={{ color: '#f59e0b', flexShrink: 0 }} />
                            }
                            <span style={{ fontFamily: 'monospace', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', fontSize: '0.84rem' }}>
                              {dir.name}
                            </span>
                            {dir.isCompanyFolder && (
                              <span style={{
                                fontSize: '0.65rem', fontWeight: 700,
                                background: 'rgba(16,185,129,0.12)', color: '#10b981',
                                padding: '0.1rem 0.4rem', borderRadius: '4px',
                                letterSpacing: '0.03em', flexShrink: 0
                              }}>
                                BUSY CO.
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                            <button
                              type="button"
                              className="dpm-dir-select"
                              onClick={() => {
                                const target = dir.path || (currentPath.endsWith('\\') ? `${currentPath}${dir.name}` : `${currentPath}\\${dir.name}`);
                                setInputPath(target);
                                handleSelectAndScanPath(target);
                              }}
                              style={{
                                background: 'rgba(59,130,246,0.1)',
                                border: '1px solid rgba(59,130,246,0.25)',
                                color: '#3b82f6',
                                borderRadius: '0.4rem',
                                padding: '0.2rem 0.55rem',
                                fontSize: '0.72rem', fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex', alignItems: 'center', gap: '0.25rem'
                              }}
                            >
                              <Check size={11} /> Select
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNavigateSubdir(dir.name)}
                              style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '0.2rem', display: 'flex', alignItems: 'center', borderRadius: '0.35rem' }}
                              title="Open subfolder"
                            >
                              <ChevronRight size={15} />
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                        <Folder size={32} style={{ opacity: 0.15, marginBottom: '0.75rem', display: 'block', margin: '0 auto 0.75rem' }} />
                        <p style={{ margin: '0 0 0.75rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                          No subdirectories in <code style={{ fontFamily: 'monospace' }}>{currentPath}</code>
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          {availableDrives.map((drv) => (
                            <button
                              key={drv}
                              type="button"
                              className="dpm-ghost-btn"
                              onClick={() => { setInputPath(drv); fetchDirectoryContent(drv); }}
                              style={{ ...ghostBtn, fontSize: '0.78rem', padding: '0.3rem 0.7rem' }}
                            >
                              <HardDrive size={13} /> Browse {drv}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* ══ TAB 3: CREATE COMPANY TAB ══ */}
            {activeTab === 'create' && (
              <form onSubmit={handleCreateCompanyFolder} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div style={{ ...infoBox('59,130,246'), color: 'var(--text-secondary)' }}>
                  <Building2 size={16} style={{ flexShrink: 0, color: '#3b82f6', marginTop: '0.05rem' }} />
                  <span>
                    BusySync will physically create the folder under your configured software data directory and register the company ID in the database.
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ ...sectionLabel, marginBottom: '0.45rem' }}>
                      <HardDrive size={12} /> Parent Software Data Directory
                    </label>
                    <input
                      className="dpm-input"
                      type="text"
                      value={inputPath || currentPath}
                      onChange={(e) => setInputPath(e.target.value)}
                      style={monoInputStyle}
                      required
                    />
                  </div>

                  <div>
                    <label style={{ ...sectionLabel, marginBottom: '0.45rem' }}>
                      <Shield size={12} /> Company ID / Folder Code
                    </label>
                    <input
                      className="dpm-input"
                      type="text"
                      value={newCompanyCode}
                      onChange={(e) => setNewCompanyCode(e.target.value.toUpperCase())}
                      placeholder="COMP0006"
                      style={monoInputStyle}
                      required
                    />
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.3rem', display: 'block' }}>
                      e.g. COMP0001, COMP0005, COMP0006 …
                    </span>
                  </div>

                  <div>
                    <label style={{ ...sectionLabel, marginBottom: '0.45rem' }}>
                      <Building2 size={12} /> Company / Business Name
                    </label>
                    <input
                      className="dpm-input"
                      type="text"
                      value={newCompanyName}
                      onChange={(e) => setNewCompanyName(e.target.value)}
                      placeholder="e.g. SHUBHAM AGRO INDUSTRIES"
                      style={inputStyle}
                      required
                    />
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.3rem', display: 'block' }}>
                      Display name for the company
                    </span>
                  </div>
                </div>

                {createResult && (
                  <div style={{
                    background: 'rgba(16,185,129,0.08)',
                    border: '1px solid rgba(16,185,129,0.2)',
                    borderRadius: '0.875rem',
                    padding: '1rem 1.15rem',
                    display: 'flex', alignItems: 'flex-start', gap: '0.65rem'
                  }}>
                    <CheckCircle2 size={18} style={{ color: '#10b981', flexShrink: 0, marginTop: '0.05rem' }} />
                    <div>
                      <div style={{ fontWeight: 700, color: '#10b981', fontSize: '0.875rem', marginBottom: '0.25rem' }}>
                        Company Folder Created &amp; Registered!
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        Created at: <code style={{ color: '#6ee7b7', fontFamily: 'monospace' }}>{createResult.folderPath}</code>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={creatingCompany}
                  className="dpm-primary-btn"
                  style={{ ...primaryBtn('linear-gradient(135deg,#3b82f6,#1d4ed8)', '59,130,246'), padding: '0.8rem 1.5rem', fontSize: '0.9rem', justifyContent: 'center' }}
                >
                  {creatingCompany
                    ? <><RefreshCw size={16} className="dpm-spin" /><span>Creating Company Folder…</span></>
                    : <><FolderPlus size={16} /><span>Create Company Folder &amp; Register</span></>
                  }
                </button>
              </form>
            )}

            {/* ══ TAB 4: BACKUP & RESTORE TAB ══ */}
            {activeTab === 'backup' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div>
                  <div style={{ ...sectionLabel, marginBottom: '0.55rem' }}>
                    <Building2 size={12} /> Target Company Workspace
                  </div>
                  <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <select
                      value={backupCompanyCode}
                      onChange={(e) => { setBackupCompanyCode(e.target.value); fetchBackupFiles(e.target.value); }}
                      className="dpm-input"
                      style={{ ...inputStyle, flex: 1, minWidth: '200px', fontWeight: 600 }}
                    >
                      {companies?.length > 0 ? (
                        companies.map(comp => (
                          <option key={comp.id} value={comp.companyCode}>
                            {formatCompanyOptionLabel(comp)}
                          </option>
                        ))
                      ) : (
                        <option value="">Select Company / No companies found</option>
                      )}
                    </select>
                    <button
                      onClick={handleCreateBackup}
                      disabled={creatingBackup}
                      className="dpm-primary-btn"
                      style={primaryBtn('linear-gradient(135deg,#10b981,#059669)', '16,185,129')}
                    >
                      {creatingBackup
                        ? <><RefreshCw size={15} className="dpm-spin" /><span>Generating…</span></>
                        : <><Download size={15} /><span>Create Backup</span></>
                      }
                    </button>
                  </div>
                </div>

                <div style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--glass-border-subtle)',
                  borderRadius: '0.875rem',
                  padding: '0.9rem 1.1rem',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{
                      width: '38px', height: '38px',
                      borderRadius: '0.6rem',
                      background: 'rgba(16,185,129,0.1)',
                      border: '1px solid rgba(16,185,129,0.2)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: '#10b981', flexShrink: 0
                    }}>
                      <Archive size={18} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.1rem' }}>
                        Backup Storage Path
                      </div>
                      <code style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontFamily: 'monospace' }}>
                        C:\BusySync\Backups\
                      </code>
                    </div>
                  </div>
                  <button
                    onClick={() => fetchBackupFiles(backupCompanyCode)}
                    className="dpm-ghost-btn"
                    style={ghostBtn}
                  >
                    <RefreshCw size={13} />
                    <span>Refresh</span>
                  </button>
                </div>

                <div>
                  <div style={{ ...sectionLabel, marginBottom: '0.55rem' }}>
                    <FileCode size={12} /> Available Backup Snapshots
                    <span style={{
                      marginLeft: '0.3rem',
                      background: 'var(--glass-bg-active)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '99px',
                      padding: '0.05rem 0.5rem',
                      fontSize: '0.67rem', color: 'var(--text-secondary)', fontWeight: 600
                    }}>
                      {backupFiles.length}
                    </span>
                  </div>

                  <div style={{ ...panelCard, maxHeight: '280px', overflowY: 'auto' }} className="dpm-scrollbar">
                    {loadingBackupFiles ? (
                      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem' }}>
                        <RefreshCw size={16} className="dpm-spin" />
                        Scanning backup folder…
                      </div>
                    ) : backupFiles.length > 0 ? (
                      backupFiles.map((file) => (
                        <div
                          key={file.fileName}
                          className="dpm-backup-row"
                          style={{
                            padding: '0.75rem 1rem',
                            borderBottom: '1px solid var(--glass-border-subtle)',
                            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', overflow: 'hidden', flex: 1, minWidth: 0 }}>
                            <div style={{
                              width: '36px', height: '36px',
                              borderRadius: '0.5rem',
                              background: file.fileName.endsWith('.sql') ? 'rgba(59,130,246,0.1)' : 'rgba(245,158,11,0.1)',
                              border: `1px solid ${file.fileName.endsWith('.sql') ? 'rgba(59,130,246,0.2)' : 'rgba(245,158,11,0.2)'}`,
                              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                            }}>
                              {file.fileName.endsWith('.sql')
                                ? <FileCode size={16} style={{ color: '#3b82f6' }} />
                                : <FileText size={16} style={{ color: '#f59e0b' }} />
                              }
                            </div>
                            <div style={{ overflow: 'hidden', minWidth: 0 }}>
                              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'monospace', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                {file.fileName}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.15rem', display: 'flex', gap: '0.75rem' }}>
                                <span>{file.sizeFormatted}</span>
                                <span>{new Date(file.modifiedAt).toLocaleString()}</span>
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => handleRestoreBackup(file.fileName)}
                            disabled={restoringFile === file.fileName}
                            className="dpm-ghost-btn"
                            style={{ ...ghostBtn, fontSize: '0.78rem', padding: '0.4rem 0.85rem', color: restoringFile === file.fileName ? 'var(--text-tertiary)' : 'var(--accent-primary)' }}
                          >
                            {restoringFile === file.fileName
                              ? <><RefreshCw size={13} className="dpm-spin" /><span>Restoring…</span></>
                              : <><RotateCcw size={13} /><span>Restore</span></>
                            }
                          </button>
                        </div>
                      ))
                    ) : (
                      <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                        <Archive size={32} style={{ opacity: 0.15, display: 'block', margin: '0 auto 0.75rem' }} />
                        <p style={{ margin: '0 0 0.4rem', fontWeight: 600, color: 'var(--text-secondary)' }}>No backup snapshots found</p>
                        <p style={{ margin: 0, fontSize: '0.78rem' }}>
                          Click <strong>Create Backup</strong> above to generate your first snapshot.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ── FOOTER ── */}
          <div style={{
            padding: '0.9rem 1.75rem',
            borderTop: '1px solid var(--glass-border-subtle)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            background: 'var(--bg-primary)',
            flexShrink: 0, gap: '0.75rem'
          }}>
            <button onClick={onClose} className="dpm-ghost-btn" style={ghostBtn}>
              <X size={15} />
              <span>Close</span>
            </button>

            {activeTab === 'companies' && (
              <button
                onClick={handleAutoRegisterCompanies}
                disabled={autoRegistering}
                className="dpm-primary-btn"
                style={primaryBtn('linear-gradient(135deg, #10b981 0%, #059669 100%)', '16,185,129')}
              >
                {autoRegistering ? <RefreshCw size={15} className="dpm-spin" /> : <RefreshCw size={15} />}
                <span>Auto-Detect &amp; Register All</span>
              </button>
            )}

            {activeTab === 'browse' && (
              <button
                onClick={() => handleSelectAndScanPath(inputPath || currentPath)}
                disabled={scanning}
                className="dpm-primary-btn"
                style={primaryBtn('var(--accent-primary)', '59,130,246')}
              >
                {scanning
                  ? <><RefreshCw size={15} className="dpm-spin" /><span>Applying…</span></>
                  : <><ArrowRight size={15} /><span>Set Data Path &amp; Sync Companies</span></>
                }
              </button>
            )}
            {activeTab === 'create' && (
              <div style={{ fontSize: '0.775rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Shield size={13} style={{ color: '#3b82f6' }} />
                Folder will be created under your configured data directory
              </div>
            )}
            {activeTab === 'backup' && (
              <div style={{ fontSize: '0.775rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Archive size={13} style={{ color: '#10b981' }} />
                Backups are stored in BusySync&apos;s local Backups directory
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
};

export default DataPathModal;

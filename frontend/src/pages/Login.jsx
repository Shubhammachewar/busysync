import React, { useState, useEffect, useMemo } from 'react';
import { 
  User, 
  Lock, 
  Building2, 
  LogIn, 
  Eye, 
  EyeOff, 
  AlertCircle, 
  Loader2, 
  Calendar, 
  Sparkles, 
  Zap, 
  MessageSquare, 
  Sun, 
  Moon, 
  ShieldCheck, 
  Layers, 
  Smartphone, 
  TrendingUp, 
  CheckCircle2, 
  Database, 
  FileSpreadsheet, 
  Check, 
  ChevronRight, 
  ArrowRight,
  X,
  Clock,
  Folder,
  Settings,
  RefreshCw,
  KeyRound,
  Copy,
  Upload,
  HardDrive,
  FolderOpen,
  Users
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLicense } from '../contexts/LicenseContext';
import BusySyncLogo from '../components/BusySyncLogo';
import { useTheme } from '../contexts/ThemeContext';
import { SoftwareBadge, SoftwareAvatar, getSoftwareMeta } from '../utils/softwareBadge';
const InstallationHubModal = React.lazy(() => import('../components/InstallationHubModal'));
const OtaUpdateClientCard = React.lazy(() => import('../components/OtaUpdateClientCard'));
const DataPathModal = React.lazy(() => import('../components/DataPathModal'));
const AutoBackupModal = React.lazy(() => import('../components/AutoBackupModal'));
import '../styles/Login.css';

const formatFyLabel = (fy) => {
  if (!fy) return '';
  if (typeof fy === 'string') return fy.replace(/FY 1/i, 'FY ');
  if (fy.folderName) return fy.folderName.replace(/FY 1/i, 'FY ');
  if (fy.startDate && fy.endDate) {
    const startYr = new Date(fy.startDate).getFullYear();
    const endYr = new Date(fy.endDate).getFullYear() % 100;
    return `FY ${startYr}-${endYr}`;
  }
  return 'FY';
};

const USP_LIST = [
  {
    id: 'privacy',
    category: 'sync',
    badge: '100% PRIVATE & OFFLINE',
    title: 'Your Accounting Data Stays in Your Shop',
    description: 'Reads Busy & Tally files directly on your shop computer. Zero accounting books are uploaded to outside cloud servers, keeping your business data private.',
    highlight: 'Your Shop Data Never Leaves Your PC',
    icon: ShieldCheck,
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.12)'
  },
  {
    id: 'whatsapp',
    category: 'whatsapp',
    badge: 'WHATSAPP BILLS & PAYMENTS',
    title: 'Auto WhatsApp Bills & Payment Reminders',
    description: 'Automatically sends PDF bills, receipts, and gentle payment reminders with UPI QR codes — helping you collect dues faster.',
    highlight: 'Dynamic UPI QR & PDF Bills',
    icon: MessageSquare,
    color: '#25d366',
    bg: 'rgba(37, 211, 102, 0.12)'
  },
  {
    id: 'passbook',
    category: 'whatsapp',
    badge: 'CUSTOMER SELF-CHECK',
    title: '24/7 Customer Mobile Passbook',
    description: 'Customers check their balance, pending dues, and download bills anytime from a simple mobile link — no app install needed.',
    highlight: 'Zero App Download Required',
    icon: Smartphone,
    color: '#0284c7',
    bg: 'rgba(2, 132, 199, 0.12)'
  },
  {
    id: 'cfo',
    category: 'analytics',
    badge: 'EXECUTIVE INTELLIGENCE',
    title: 'AI CFO & Financial Forecasting',
    description: 'Instant 360° visibility: real-time cash flow projections, 30/60/90+ day aging analysis, party risk classification, item-wise gross margins, and live P&L.',
    highlight: 'Real-Time Cash Flow & Aging',
    icon: TrendingUp,
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.12)'
  },
  {
    id: 'engine',
    category: 'sync',
    badge: 'REAL-TIME PERFORMANCE',
    title: 'Non-Blocking Native BDS Engine',
    description: 'Ultra-fast binary reader queries active Busy databases in milliseconds without table locks, file corruption, or terminal slowdowns during peak billing hours.',
    highlight: 'Sub-10ms Direct Query Engine',
    icon: Zap,
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.12)'
  },
  {
    id: 'multifirm',
    category: 'sync',
    badge: 'MULTI-FIRM & MULTI-FY',
    title: 'Unified Multi-Company Workspace',
    description: 'Instantly auto-discovers all companies and financial years across Busy ERP (17/18/21), TallyPrime, and AdvPACK/PFA 9.1 with 1-click workspace switching.',
    highlight: 'Auto-Discovers All Financial Years',
    icon: Layers,
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.12)'
  },
  {
    id: 'industry',
    category: 'industry',
    badge: 'AGRI SUITE',
    title: 'Agriculture & Agro-Input Suite',
    description: 'Pre-configured workflows for Agriculture, Seeds & Fertilizer (Crop pest/fertilizer advisory, batch expiry, and statutory license filing).',
    highlight: 'Turnkey Industry Compliance',
    icon: Database,
    color: '#ec4899',
    bg: 'rgba(236, 72, 153, 0.12)'
  },
  {
    id: 'audit',
    category: 'analytics',
    badge: 'AUDIT & COMPLIANCE',
    title: 'Smart DayBook & GST Reconciliation',
    description: 'Automated voucher sequence verification, cash vs bank day-book reconciliation, and party GSTIN validation for effortless CA and tax audit preparation.',
    highlight: '1-Click Audit Reconciliations',
    icon: FileSpreadsheet,
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.12)'
  }
];

const CATEGORIES = [
  { id: 'all', label: 'All USPs', count: 8 },
  { id: 'sync', label: '⚡ Core Sync & Privacy', count: 3 },
  { id: 'whatsapp', label: '💬 WhatsApp & Passbook', count: 2 },
  { id: 'analytics', label: '📊 AI CFO & Auditing', count: 2 },
  { id: 'industry', label: '🏭 Industry Vertical Suites', count: 1 }
];

const Login = () => {
  const { login, authenticate, completeLogin, companies, selectedCompany, changeCompany, refetchCompanies } = useAuth();
  const { theme, toggleTheme } = useTheme();
  
  const [step, setStep] = useState('CREDENTIALS'); // 'CREDENTIALS' | 'SELECT_COMPANY'
  const [pendingAuth, setPendingAuth] = useState(null);
  const [username, setUsername] = useState(() => (typeof window !== 'undefined' ? localStorage.getItem('busysync_remembered_user') || '' : ''));
  const [password, setPassword] = useState('');
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [companyId, setCompanyId] = useState(selectedCompany?.id || (companies[0]?.id || ''));
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedUspModal, setSelectedUspModal] = useState(null);

  // Configured Busy Data Path & Manager State
  const [configuredDataPath, setConfiguredDataPath] = useState('');
  const [showInstallHub, setShowInstallHub] = useState(false);
  const [installHubTab, setInstallHubTab] = useState('overview');
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showExtendLicenseModal, setShowExtendLicenseModal] = useState(false);
  const [extendKeyInput, setExtendKeyInput] = useState('');
  const [extendingLicense, setExtendingLicense] = useState(false);
  const [extendFeedback, setExtendFeedback] = useState(null);
  const [copiedHwid, setCopiedHwid] = useState(false);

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
  const [releasingSeatId, setReleasingSeatId] = useState(null);
  const [showDataPathDirect, setShowDataPathDirect] = useState(false);
  const [showBackupDirect, setShowBackupDirect] = useState(false);
  const [pendingToolUnlock, setPendingToolUnlock] = useState(null); // 'data' | 'backup' | null
  const [toolUnlockUser, setToolUnlockUser] = useState('admin');
  const [toolUnlockPass, setToolUnlockPass] = useState('');
  const [toolUnlocking, setToolUnlocking] = useState(false);
  const [toolUnlockError, setToolUnlockError] = useState('');
  const [directHostToken, setDirectHostToken] = useState(() => localStorage.getItem('busysync_token') || '');

  const openOperatorTool = (tool) => {
    if (tool === 'backup') {
      setShowBackupDirect(true);
      return;
    }
    const token = directHostToken || localStorage.getItem('busysync_token') || '';
    if (!token) {
      setToolUnlockError('');
      setToolUnlockPass('');
      setPendingToolUnlock(tool);
      return;
    }
    if (tool === 'data') setShowDataPathDirect(true);
  };

  const handleToolUnlockSubmit = async (e) => {
    e.preventDefault();
    if (!toolUnlockPass) {
      setToolUnlockError('Enter admin password');
      return;
    }
    setToolUnlocking(true);
    setToolUnlockError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: toolUnlockUser.trim() || 'admin', password: toolUnlockPass })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.token) {
        throw new Error(json?.error || json?.message || 'Invalid credentials');
      }
      localStorage.setItem('busysync_token', json.token);
      setDirectHostToken(json.token);
      const target = pendingToolUnlock;
      setPendingToolUnlock(null);
      setToolUnlockPass('');
      if (target === 'data') setShowDataPathDirect(true);
      if (target === 'backup') setShowBackupDirect(true);
    } catch (err) {
      setToolUnlockError(err?.message || 'Authentication failed');
    } finally {
      setToolUnlocking(false);
    }
  };

  const effectiveHwid = license?.hwid || hwid || '';
  const isMasterHost = Boolean(license?.isMaster);
  const isLicenseActive =
    Boolean(license?.isLicensed) &&
    license?.status !== 'EXPIRED' &&
    license?.status !== 'UNLICENSED' &&
    license?.status !== 'INVALID';
  const licenseDaysLeft = typeof license?.daysRemaining === 'number' ? license.daysRemaining : null;
  const isExpiringSoon = isLicenseActive && !isMasterHost && licenseDaysLeft !== null && licenseDaysLeft <= 15;

  const licenseIndicator = (() => {
    if (license?.status === 'CHECKING') {
      return { color: '#64748B', bg: 'rgba(100,116,139,0.12)', label: 'Checking License…' };
    }
    if (isMasterHost) {
      return {
        color: '#10B981',
        bg: 'rgba(16,185,129,0.14)',
        label: licenseDaysLeft !== null ? `Master • ${licenseDaysLeft}d` : 'Master License'
      };
    }
    if (!isLicenseActive) {
      return {
        color: '#EF4444',
        bg: 'rgba(239,68,68,0.14)',
        label: license?.status === 'EXPIRED' ? 'License Expired' : 'Unlicensed'
      };
    }
    if (isExpiringSoon || license?.status === 'TRIAL' || license?.status === 'GRACE') {
      return {
        color: '#F59E0B',
        bg: 'rgba(245,158,11,0.14)',
        label:
          licenseDaysLeft !== null
            ? `Expiring in ${licenseDaysLeft}d`
            : license?.status === 'GRACE'
            ? 'Grace Active'
            : 'Trial Active'
      };
    }
    return {
      color: '#10B981',
      bg: 'rgba(16,185,129,0.14)',
      label: licenseDaysLeft !== null ? `Licensed • ${licenseDaysLeft}d left` : 'Licensed'
    };
  })();

  const handleCopyHwid = async () => {
    if (!effectiveHwid) return;
    try {
      await navigator.clipboard.writeText(effectiveHwid);
      setCopiedHwid(true);
      setTimeout(() => setCopiedHwid(false), 1800);
    } catch (_) {}
  };

  const handleLicenseKeyFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '').trim();
      if (text) {
        setExtendKeyInput(text);
        setExtendFeedback(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApplyExtendKey = async (e) => {
    e.preventDefault();
    const trimmed = extendKeyInput.trim();
    if (!trimmed) {
      setExtendFeedback({ type: 'error', text: 'Please paste a license key or upload a .key file.' });
      return;
    }
    setExtendingLicense(true);
    setExtendFeedback(null);
    try {
      const result = await activateLicense(trimmed);
      if (result?.success) {
        await refreshLicense?.();
        const nextDays = result?.data?.daysRemaining ?? result?.data?.license?.daysRemaining;
        setExtendFeedback({
          type: 'success',
          text:
            typeof nextDays === 'number'
              ? `License updated successfully (${nextDays} days remaining).`
              : result?.data?.message || 'License activated & extended successfully.'
        });
        setExtendKeyInput('');
      } else {
        setExtendFeedback({
          type: 'error',
          text: result?.error || 'Invalid or expired license key.'
        });
      }
    } catch (err) {
      setExtendFeedback({
        type: 'error',
        text: err?.message || 'Failed to apply license key.'
      });
    } finally {
      setExtendingLicense(false);
    }
  };

  const fetchConfiguredDataPath = async () => {
    try {
      const res = await fetch('/api/dashboards/settings/preferences');
      if (res.ok) {
        const d = await res.json();
        if (d && d.targetFolderPath) {
          setConfiguredDataPath(d.targetFolderPath);
        }
      }
    } catch {}
  };

  useEffect(() => {
    fetchConfiguredDataPath();
  }, []);

  // Filter companies to prioritize those with data, or show all discovered companies
  const availableCompanies = useMemo(() => {
    const map = new Map();
    (pendingAuth?.companies || []).forEach(c => { if (c) map.set(c.id || c.companyCode, c); });
    (companies || []).forEach(c => { if (c) map.set(c.id || c.companyCode, { ...(map.get(c.id || c.companyCode) || {}), ...c }); });
    const listSource = Array.from(map.values());
    if (!listSource || listSource.length === 0) return [];
    
    // Enrich with detailed FYs and voucher counts if available from context companies
    const enriched = listSource.map(item => {
      const match = companies?.find(c => c.id === item.id || c.companyCode === item.companyCode);
      if (match && (!item.financialYears || item.financialYears.length === 0)) {
        return { ...item, ...match };
      }
      return item;
    });

    const withData = enriched.filter(c => (c.totalVouchers || 0) > 0 || (c.financialYears && c.financialYears.some(fy => (fy.voucherCount || 0) > 0)) || c.companyCode?.startsWith('PFA_') || (c.financialYears && c.financialYears.length > 0));
    const list = withData.length > 0 ? withData : enriched;
    return [...list].sort((a, b) => (b.totalVouchers || 0) - (a.totalVouchers || 0));
  }, [pendingAuth, companies]);

  // Keep companyId in sync if companies load
  useEffect(() => {
    if (availableCompanies.length > 0) {
      const current = availableCompanies.find(c => c.id === companyId || c.companyCode === companyId);
      const isWeak = current && !current.companyCode?.startsWith('PFA_') && (current.totalVouchers || 0) < 50;
      const hasStrong = (availableCompanies[0]?.totalVouchers || 0) > 1000;
      if (!companyId || !current || (isWeak && hasStrong && !sessionStorage.getItem('selectedCompanyId') && !localStorage.getItem('selectedCompanyId'))) {
        setCompanyId(availableCompanies[0].id);
      }
    }
  }, [availableCompanies, companyId]);

  const selectedCompanyData = availableCompanies.find(c => c.id === companyId || c.companyCode === companyId) || availableCompanies[0] || selectedCompany;

  const filteredUsps = useMemo(() => {
    if (activeCategory === 'all') return USP_LIST;
    return USP_LIST.filter(item => item.category === activeCategory);
  }, [activeCategory]);

  // Step 1: Verify username and password
  const handleCredentialsSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Please enter both username and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await authenticate(username.trim(), password);
      if (!res.success) {
        setError(res.error || 'Authentication failed. Please check your credentials.');
        setLoading(false);
        return;
      }

      if (res.token) {
        localStorage.setItem('busysync_token', res.token);
      }

      setPendingAuth(res);
      fetchConfiguredDataPath();

      const comps = res.companies || companies || [];
      const defaultComp = res.company || comps[0];
      if (defaultComp) {
        setCompanyId(defaultComp.id || defaultComp.companyCode);
      }

      // Transition to Target Company Workspace selection screen
      setStep('SELECT_COMPANY');
    } catch {
      setError('Connection error. Please check backend server.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Choose target company and launch workspace
  const handleWorkspaceSubmit = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const chosenComp = availableCompanies.find(c => c.id === companyId || c.companyCode === companyId) || availableCompanies[0] || pendingAuth?.company;
      if (chosenComp) {
        await changeCompany(chosenComp);
      }
      await completeLogin(pendingAuth, chosenComp);
    } catch (err) {
      setError('Failed to launch workspace: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleBackToCredentials = () => {
    setStep('CREDENTIALS');
    setPendingAuth(null);
    setPassword('');
    setError('');
  };

  return (
    <div className="ent-login-root">
      {/* Subtle Ambient Background Mesh */}
      <div className="ent-ambient-glow" aria-hidden="true" />

      {/* Top Enterprise Navbar */}
      <header className="ent-top-navbar">
        <div className="ent-nav-left">
          <div className="ent-nav-brand" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <BusySyncLogo variant="primary" theme={theme} height={36} />
          </div>
        </div>

        <div className="ent-nav-right" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="ent-nav-btn"
            onClick={() => openOperatorTool('data')}
            title="Manage ERP Data Folders, Multi-ERP Watcher & Company Sync"
            id="login-btn-erp-data-sync"
          >
            <FolderOpen size={15} style={{ color: '#2878F0' }} />
            <span>ERP Data &amp; Sync</span>
          </button>
          <button
            type="button"
            className="ent-nav-btn"
            onClick={() => setShowBackupDirect(true)}
            title="Backup & Restore Vault (No password required on local host)"
            id="login-btn-backup-vault"
          >
            <HardDrive size={15} style={{ color: '#8B5CF6' }} />
            <span>Backup</span>
          </button>
          <button
            type="button"
            className="ent-nav-btn"
            onClick={() => setShowUpdateModal(true)}
            title="Check for official BusySync software updates"
            id="login-btn-software-update"
          >
            <RefreshCw size={15} style={{ color: '#10b981' }} />
            <span>Updates</span>
          </button>
          <button
            type="button"
            className="ent-nav-btn"
            onClick={() => {
              setInstallHubTab('overview');
              setShowInstallHub(true);
            }}
            title="Open System & Developer Hub (Pre-Flight, Live Console & Installer Suite)"
            id="login-btn-install-hub"
          >
            <Settings size={15} style={{ color: '#64748b' }} />
            <span>Dev Hub</span>
          </button>
          <button
            type="button"
            className="ent-nav-btn ent-theme-toggle"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            id="login-btn-theme-toggle"
          >
            {theme === 'dark' ? (
              <>
                <Sun size={15} style={{ color: '#f59e0b' }} />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon size={15} style={{ color: '#6366f1' }} />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Two-Column Enterprise Container */}
      <main className="ent-main-content">
        {/* Left Column: Enterprise Hero & Expanded USPs */}
        <section className="ent-left-showcase">
          <div className="ent-hero-intro">
            <div className="ent-category-chip">
              <ShieldCheck size={14} className="text-emerald-500" />
              <span>SAFE &amp; OFFLINE SHOP AUTOMATION</span>
            </div>

            <h1 className="ent-hero-title">
              Smart Billing &amp; Reports for <span className="ent-gradient-text">Busy, Tally &amp; AdvPACK</span>
            </h1>

            <p className="ent-hero-subtitle">
              Connects directly to Busy, Tally &amp; AdvPACK on your PC with auto WhatsApp bills, customer mobile passbooks, and live profit &amp; stock reports.
            </p>
          </div>

          {/* Focused 8-Pillar Capabilities with Graphics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
            {[
              { icon: ShieldCheck, color: '#2878F0', bg: 'rgba(40,120,240,0.12)', title: '100% Private on Your PC', desc: 'Reads Busy & Tally directly in your shop — no data leaves your computer.' },
              { icon: MessageSquare, color: '#10B981', bg: 'rgba(16,185,129,0.12)', title: 'WhatsApp & UPI Automation', desc: 'Auto-send PDF bills, receipts, and payment reminders with UPI QR.' },
              { icon: Smartphone, color: '#20C5D8', bg: 'rgba(32,197,216,0.12)', title: '24/7 Passbook & Reports', desc: 'Customer passbooks plus live profit & loss, dues aging, and stock value.' },
              { icon: Zap, color: '#F59E0B', bg: 'rgba(245,158,11,0.12)', title: 'Instant Fast Busy Sync', desc: 'Reads Busy files directly in milliseconds without slowing down your PC.' },
              { icon: Building2, color: '#6366F1', bg: 'rgba(99,102,241,0.12)', title: 'All Companies & Years', desc: 'Finds all companies and financial years automatically with 1-click switch.' },
              { icon: TrendingUp, color: '#0EA5E9', bg: 'rgba(14,165,233,0.12)', title: 'DayBook & GST Check', desc: 'Automatic bill check, DayBook matching, and GST number verification.' },
              { icon: Layers, color: '#8B5CF6', bg: 'rgba(139,92,246,0.12)', title: 'Agri Shop Tools', desc: 'Built for Seed, Pesticide & Fertilizer licenses, registers, and crop alerts.' },
              { icon: Lock, color: '#14B8A6', bg: 'rgba(20,184,166,0.12)', title: 'Auto-Backup & Restore', desc: 'Daily automatic backups with 1-click restore anytime.' }
            ].map((item) => {
              const IconComp = item.icon;
              return (
                <div key={item.title} className="ent-usp-card" style={{ cursor: 'default', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                    <span style={{ width: '30px', height: '30px', borderRadius: '8px', background: item.bg, color: item.color, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <IconComp size={16} strokeWidth={2.2} />
                    </span>
                    <h3 className="ent-usp-title" style={{ margin: 0 }}>{item.title}</h3>
                  </div>
                  <p className="ent-usp-desc" style={{ margin: 0 }}>{item.desc}</p>
                </div>
              );
            })}
          </div>

        </section>

        {/* Right Column: Clean Corporate Authentication Card */}
        <section className="ent-right-auth">
          <div className="ent-auth-card">
            {step === 'CREDENTIALS' ? (
              <>
                {/* Step 1: Form Header */}
                <div className="ent-card-header">
                  <div className="ent-card-icon-box">
                    <LogIn size={22} />
                  </div>
                  <div>
                    <h2 className="ent-card-title">Shop Sign In</h2>
                    <p className="ent-card-subtitle">Enter your username and password to continue</p>
                  </div>
                </div>

                {/* Error Notification */}
                {error && (
                  <div className="ent-error-box" role="alert">
                    <AlertCircle size={16} className="ent-error-icon" />
                    <span className="ent-error-text">{error}</span>
                  </div>
                )}

                <form onSubmit={handleCredentialsSubmit} className="ent-form-body">
                  {/* Username Input */}
                  <div className="ent-field-group">
                    <label htmlFor="login-username" className="ent-field-label">
                      Username
                    </label>
                    <div className="ent-input-container">
                      <User className="ent-field-icon" size={17} />
                      <input
                        id="login-username"
                        type="text"
                        className="ent-text-input"
                        placeholder="e.g. admin"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        autoComplete="username"
                        required
                        autoFocus
                      />
                    </div>
                  </div>

                  {/* Password Input */}
                  <div className="ent-field-group">
                    <div className="ent-field-label-row">
                      <label htmlFor="login-password" className="ent-field-label">
                        Password
                      </label>
                    </div>
                    <div className="ent-input-container">
                      <Lock className="ent-field-icon" size={17} />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        className="ent-text-input"
                        placeholder="Enter workspace password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (username) {
                            try { localStorage.setItem('busysync_remembered_user', username); } catch {}
                          }
                        }}
                        onKeyUp={(e) => setCapsLockOn(Boolean(e.getModifierState && e.getModifierState('CapsLock')))}
                        onKeyDown={(e) => setCapsLockOn(Boolean(e.getModifierState && e.getModifierState('CapsLock')))}
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        className="ent-pwd-toggle-btn"
                        onClick={() => setShowPassword(!showPassword)}
                        tabIndex={-1}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {capsLockOn && (
                      <div style={{ fontSize: '0.75rem', color: '#f59e0b', marginTop: '0.35rem', fontWeight: 600 }}>
                        Caps Lock is ON
                      </div>
                    )}
                  </div>

                  {/* Submit Action Button */}
                  <button
                    type="submit"
                    className="ent-primary-btn"
                    disabled={loading}
                    id="login-submit-btn"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={18} className="ent-spinning-icon" />
                        <span>Verifying Credentials…</span>
                      </>
                    ) : (
                      <>
                        <LogIn size={18} />
                        <span>Sign In &amp; Continue ➔</span>
                      </>
                    )}
                  </button>
                </form>
              </>
            ) : (
              <>
                {/* Step 2: Target Company Workspace Selection (After Login Successful) */}
                <div className="ent-card-header">
                  <div className="ent-card-icon-box" style={{ background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)', boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)' }}>
                    <Building2 size={22} />
                  </div>
                  <div>
                    <h2 className="ent-card-title">Select Your Company</h2>
                    <p className="ent-card-subtitle">
                      Signed in as <strong>{pendingAuth?.user?.name || pendingAuth?.user?.username || username}</strong>. Choose company to open:
                    </p>
                  </div>
                </div>

                {/* Error Notification */}
                {error && (
                  <div className="ent-error-box" role="alert">
                    <AlertCircle size={16} className="ent-error-icon" />
                    <span className="ent-error-text">{error}</span>
                  </div>
                )}

                <form onSubmit={handleWorkspaceSubmit} className="ent-form-body">
                  {/* Target Company Selector Corporate Panel */}
                  <div className="ent-company-panel">
                    <div className="ent-company-panel-header">
                      <label htmlFor="company-select" className="ent-field-label">
                        Target Company Workspace
                      </label>
                      {availableCompanies.length > 0 && (
                        <span className="ent-company-count-badge">
                          {availableCompanies.length} Available
                        </span>
                      )}
                    </div>

                    <div className="ent-input-container">
                      <Building2 className="ent-field-icon" size={17} />
                      <select
                        id="company-select"
                        className="ent-select-field"
                        value={companyId}
                        onChange={(e) => setCompanyId(e.target.value)}
                        autoFocus
                      >
                        {availableCompanies.length > 0 ? (
                          availableCompanies.map((comp) => {
                            const meta = getSoftwareMeta(comp);
                            const fys = comp.financialYears && comp.financialYears.length > 0
                              ? ` (${comp.financialYears.map(formatFyLabel).join(', ')})`
                              : '';
                            return (
                              <option key={comp.id} value={comp.id}>
                                {comp.name} [{comp.companyCode}] [{meta.letter}]{fys}
                              </option>
                            );
                          })
                        ) : (
                          <option value="">Select Company / Loading Workspaces…</option>
                        )}
                      </select>
                    </div>

                    {/* Selected Company Visual Snapshot Card */}
                    {selectedCompanyData && (
                      <div className="ent-company-snapshot">
                        <div className="ent-snapshot-top">
                          <div className="ent-snapshot-name-wrap">
                            <SoftwareAvatar company={selectedCompanyData} size={28} />
                            <div className="ent-snapshot-name-block">
                              <span className="ent-snapshot-name">{selectedCompanyData.name}</span>
                              <span className="ent-snapshot-code">{selectedCompanyData.companyCode}</span>
                            </div>
                          </div>
                          <SoftwareBadge company={selectedCompanyData} />
                        </div>

                        {selectedCompanyData.financialYears && selectedCompanyData.financialYears.length > 0 && (
                          <div className="ent-snapshot-fys">
                            <Calendar size={13} className="ent-fy-calendar-icon" />
                            <span className="ent-fy-label">Financial Years:</span>
                            <div className="ent-fy-tags-list">
                              {selectedCompanyData.financialYears.map((fy, i) => (
                                <span key={fy.id || i} className="ent-fy-chip">
                                  {formatFyLabel(fy)}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {availableCompanies.length === 0 && (
                      <div className="ent-path-empty-alert" role="alert">
                        <div className="ent-path-empty-alert-title">
                          <AlertCircle size={15} />
                          <span>No accounting companies found in configured path!</span>
                        </div>
                        <div className="ent-path-empty-alert-desc">
                          Click below to point BusySync to your Busy, AdvPACK / PFA, or Tally data folder.
                        </div>
                        <button
                          type="button"
                          className="ent-path-empty-alert-btn"
                          onClick={() => openOperatorTool('data')}
                        >
                          <Folder size={13} />
                          <span>Open ERP Data &amp; Sync</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Submit Action Button */}
                  <button
                    type="submit"
                    className="ent-primary-btn"
                    disabled={loading}
                    id="login-launch-workspace-btn"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={18} className="ent-spinning-icon" />
                        <span>Launching Workspace…</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={18} />
                        <span>Launch Company Workspace ➔</span>
                      </>
                    )}
                  </button>

                  {/* Back / Switch User Button */}
                  <button
                    type="button"
                    className="ent-secondary-btn"
                    onClick={handleBackToCredentials}
                    disabled={loading}
                    id="login-back-btn"
                  >
                    <User size={15} />
                    <span>← Switch Account / Back to Sign In</span>
                  </button>
                </form>

                {/* Helper Hint */}
                <div className="ent-auth-footer-hint">
                  <ShieldCheck size={13} className="ent-hint-icon" style={{ color: '#10b981' }} />
                  <span>Session securely authenticated. Select workspace to load local accounting books.</span>
                </div>
              </>
            )}
          </div>
        </section>
      </main>

      {/* Detail USP Information Modal */}
      {selectedUspModal && (
        <div className="modal-overlay" onClick={() => setSelectedUspModal(null)}>
          <div 
            className="ent-usp-detail-modal" 
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="ent-modal-header">
              <div className="ent-modal-header-icon" style={{ background: selectedUspModal.bg, color: selectedUspModal.color }}>
                {React.createElement(selectedUspModal.icon, { size: 24 })}
              </div>
              <div className="ent-modal-title-wrap">
                <span className="ent-usp-badge-pill" style={{ borderColor: selectedUspModal.bg }}>
                  {selectedUspModal.badge}
                </span>
                <h3 className="ent-modal-title">{selectedUspModal.title}</h3>
              </div>
              <button 
                type="button" 
                className="ent-modal-close-btn"
                onClick={() => setSelectedUspModal(null)}
                title="Close"
              >
                &times;
              </button>
            </div>

            <div className="ent-modal-body">
              <p className="ent-modal-desc">{selectedUspModal.description}</p>

              <div className="ent-modal-key-benefit">
                <CheckCircle2 size={16} style={{ color: selectedUspModal.color }} />
                <span><strong>Key Enterprise Benefit:</strong> {selectedUspModal.highlight}</span>
              </div>

              <div className="ent-modal-features-list">
                <div className="ent-modal-feat-item">
                  <Check size={14} style={{ color: 'var(--accent-primary)' }} />
                  <span>Integrated natively with local Busy 17/18/21 &amp; TallyPrime instances.</span>
                </div>
                <div className="ent-modal-feat-item">
                  <Check size={14} style={{ color: 'var(--accent-primary)' }} />
                  <span>100% on-premise execution with zero third-party cloud data transmission.</span>
                </div>
                <div className="ent-modal-feat-item">
                  <Check size={14} style={{ color: 'var(--accent-primary)' }} />
                  <span>Automatic multi-company &amp; multi-year auto discovery with instant switching.</span>
                </div>
              </div>
            </div>

            <div className="ent-modal-footer">
              <button
                type="button"
                className="ent-modal-done-btn"
                onClick={() => setSelectedUspModal(null)}
              >
                Close Specification
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enterprise Footer */}
      <footer className="ent-footer">
        <div className="ent-footer-left" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          <span>BusySync</span>
          <span className="ent-footer-bullet">&bull;</span>
          <span>Connect. Sync. Automate.</span>
          <span className="ent-footer-bullet">&bull;</span>
          <div
            id="login-license-status-pill"
            title={
              license?.expiryDate
                ? `Client: ${license?.clientName || 'N/A'} | Expires: ${new Date(license.expiryDate).toLocaleDateString('en-IN')}${effectiveHwid ? ` | HWID: ${effectiveHwid}` : ''}`
                : effectiveHwid
                ? `HWID: ${effectiveHwid}`
                : 'License Status'
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.18rem 0.5rem 0.18rem 0.55rem',
              borderRadius: '999px',
              fontSize: '0.73rem',
              fontWeight: 600,
              background: licenseIndicator.bg,
              border: `1px solid ${licenseIndicator.color}44`,
              color: 'var(--text-primary)'
            }}
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: licenseIndicator.color,
                boxShadow: `0 0 0 2px ${licenseIndicator.color}33`
              }}
            />
            <span style={{ color: licenseIndicator.color, fontWeight: 700 }}>{licenseIndicator.label}</span>
            {license?.clientName && isLicenseActive && !isMasterHost && (
              <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                ({license.clientName})
              </span>
            )}
            <button
              type="button"
              id="login-btn-extend-license"
              onClick={() => {
                setExtendFeedback(null);
                fetchSeats?.();
                setShowExtendLicenseModal(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                marginLeft: '0.15rem',
                padding: '0.12rem 0.48rem',
                borderRadius: '999px',
                border: `1px solid ${licenseIndicator.color}55`,
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.7rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <KeyRound size={11} />
              <span>{isLicenseActive ? 'Extend License' : 'Activate Key'}</span>
            </button>
          </div>
        </div>
        <div className="ent-footer-right" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          {[
            { name: 'BUSY 17/18/21', color: '#2878F0', bg: 'rgba(40,120,240,0.12)', short: 'B' },
            { name: 'TallyPrime', color: '#0EA5E9', bg: 'rgba(14,165,233,0.12)', short: 'T' },
            { name: 'AdvPACK / PFA', color: '#10B981', bg: 'rgba(16,185,129,0.12)', short: 'A' },
            { name: 'Vyapar', color: '#EF4444', bg: 'rgba(239,68,68,0.12)', short: 'V' },
            { name: 'Marg ERP 9+', color: '#8B5CF6', bg: 'rgba(139,92,246,0.12)', short: 'M' },
            { name: 'myBillBook', color: '#F59E0B', bg: 'rgba(245,158,11,0.12)', short: 'mB' },
            { name: 'Universal Sync', color: '#20C5D8', bg: 'rgba(32,197,216,0.12)', short: 'U' }
          ].map((sw) => (
            <span
              key={sw.name}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.2rem 0.55rem',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 600,
                background: sw.bg,
                border: `1px solid ${sw.color}33`,
                color: 'var(--text-secondary)'
              }}
            >
              <span
                style={{
                  width: '16px',
                  height: '16px',
                  borderRadius: '4px',
                  background: sw.color,
                  color: '#FFFFFF',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.62rem',
                  fontWeight: 800,
                  letterSpacing: '-0.02em'
                }}
              >
                {sw.short}
              </span>
              <span>{sw.name}</span>
            </span>
          ))}
        </div>
      </footer>

      {/* Software Update Module (Login Page Only — Client Check & 1-Click Install) */}
      {showUpdateModal && (
        <div
          onClick={() => setShowUpdateModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}
          >
            <button
              type="button"
              onClick={() => setShowUpdateModal(false)}
              title="Close Software Updates"
              style={{
                position: 'absolute',
                top: '0.9rem',
                right: '0.9rem',
                zIndex: 2,
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)',
                borderRadius: '50%',
                width: 30,
                height: 30,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X size={15} />
            </button>
            <React.Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center', color: '#fff' }}>Loading Software Updater…</div>}>
              <OtaUpdateClientCard />
            </React.Suspense>
          </div>
        </div>
      )}

      {/* Extend / Activate License Modal (Login Screen Bottom Bar) */}
      {showExtendLicenseModal && (
        <div
          onClick={() => setShowExtendLicenseModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '500px',
              background: 'var(--bg-primary, #ffffff)',
              color: 'var(--text-primary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '14px',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.28)',
              padding: '1.25rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '9px',
                    background: licenseIndicator.bg,
                    color: licenseIndicator.color,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <KeyRound size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>License Status &amp; Extension</h3>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Apply a signed renewal or activation key to extend validity
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExtendLicenseModal(false)}
                title="Close"
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-primary)',
                  borderRadius: '50%',
                  width: 30,
                  height: 30,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: '0.6rem',
                padding: '0.75rem',
                borderRadius: '10px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                marginBottom: '0.95rem',
                fontSize: '0.78rem'
              }}
            >
              <div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.7rem' }}>Current Status</div>
                <div style={{ fontWeight: 700, color: licenseIndicator.color }}>{licenseIndicator.label}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.7rem' }}>Licensed To</div>
                <div style={{ fontWeight: 600 }}>{license?.clientName || 'BusySync Client'}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.7rem' }}>Expiry Date</div>
                <div style={{ fontWeight: 600 }}>
                  {license?.expiryDate
                    ? new Date(license.expiryDate).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric'
                      })
                    : isMasterHost
                    ? 'Master / Unlimited'
                    : 'Not Set'}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.7rem' }}>Days Remaining</div>
                <div style={{ fontWeight: 700 }}>
                  {licenseDaysLeft !== null ? `${licenseDaysLeft} days` : isMasterHost ? 'Unlimited' : '—'}
                </div>
              </div>
              {effectiveHwid && (
                <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', paddingTop: '0.35rem', borderTop: '1px dashed var(--glass-border)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.68rem' }}>Machine Hardware ID (HWID)</div>
                    <div style={{ fontFamily: 'monospace', fontSize: '0.74rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {effectiveHwid}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyHwid}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                      padding: '0.28rem 0.55rem',
                      borderRadius: '6px',
                      border: '1px solid var(--glass-border)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    {copiedHwid ? <Check size={12} color="#10B981" /> : <Copy size={12} />}
                    <span>{copiedHwid ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={handleApplyExtendKey}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                <label htmlFor="login-extend-key-input" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  Paste Renewal / License Key
                </label>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    color: '#2563EB',
                    cursor: 'pointer'
                  }}
                >
                  <Upload size={13} />
                  <span>Load .key file</span>
                  <input
                    type="file"
                    accept=".key,.txt"
                    onChange={handleLicenseKeyFileUpload}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>
              <textarea
                id="login-extend-key-input"
                rows={3}
                value={extendKeyInput}
                onChange={(e) => setExtendKeyInput(e.target.value)}
                placeholder="Paste your signed BS-... license key here"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '0.6rem 0.7rem',
                  borderRadius: '8px',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontFamily: 'monospace',
                  fontSize: '0.78rem',
                  resize: 'vertical',
                  marginBottom: '0.7rem'
                }}
              />

              {extendFeedback && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.55rem 0.7rem',
                    borderRadius: '8px',
                    marginBottom: '0.75rem',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    background: extendFeedback.type === 'success' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
                    color: extendFeedback.type === 'success' ? '#10B981' : '#EF4444',
                    border: `1px solid ${extendFeedback.type === 'success' ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}`
                  }}
                >
                  {extendFeedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  <span>{extendFeedback.text}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <div>
                  {!graceStatus?.used && (
                    <button
                      type="button"
                      onClick={() => activateGracePeriod?.()}
                      style={{
                        padding: '0.45rem 0.8rem',
                        borderRadius: '8px',
                        border: '1px solid rgba(245,158,11,0.4)',
                        background: 'rgba(245,158,11,0.1)',
                        color: '#f59e0b',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      72h Emergency Grace
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setShowExtendLicenseModal(false)}
                    style={{
                      padding: '0.5rem 0.9rem',
                      borderRadius: '8px',
                      border: '1px solid var(--glass-border)',
                      background: 'var(--bg-secondary)',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={extendingLicense || !extendKeyInput.trim()}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      padding: '0.5rem 1rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: '#2563EB',
                      color: '#FFFFFF',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: extendingLicense || !extendKeyInput.trim() ? 'not-allowed' : 'pointer',
                      opacity: extendingLicense || !extendKeyInput.trim() ? 0.65 : 1
                    }}
                  >
                    {extendingLicense ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />}
                    <span>{extendingLicense ? 'Applying…' : 'Apply & Extend License'}</span>
                  </button>
                </div>
              </div>

              {Array.isArray(seatsData?.seats) && seatsData.seats.length > 0 && (
                <div style={{ marginTop: '0.9rem', paddingTop: '0.75rem', borderTop: '1px solid var(--glass-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem', fontSize: '0.76rem', fontWeight: 700 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Users size={13} color="#6366f1" /> LAN Workstation Seats ({seatsData.seats.length})
                    </span>
                  </div>
                  <div style={{ display: 'grid', gap: '0.35rem', maxHeight: '120px', overflowY: 'auto' }}>
                    {seatsData.seats.map((seat) => (
                      <div
                        key={seat.id || seat.hwid || seat.deviceName}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.35rem 0.6rem',
                          borderRadius: '6px',
                          background: 'var(--bg-secondary)',
                          fontSize: '0.74rem'
                        }}
                      >
                        <span>
                          <strong>{seat.deviceName || seat.hostname || 'LAN Terminal'}</strong>
                          {seat.ip && <span style={{ color: 'var(--text-secondary)', marginLeft: '0.35rem' }}>({seat.ip})</span>}
                        </span>
                        {seat.id && releaseWorkstationSeat && (
                          <button
                            type="button"
                            disabled={releasingSeatId === seat.id}
                            onClick={async () => {
                              setReleasingSeatId(seat.id);
                              try {
                                await releaseWorkstationSeat(seat.id);
                                await fetchSeats?.();
                              } finally {
                                setReleasingSeatId(null);
                              }
                            }}
                            style={{
                              padding: '0.18rem 0.5rem',
                              borderRadius: '5px',
                              border: '1px solid var(--glass-border)',
                              background: 'var(--bg-primary)',
                              color: 'var(--text-primary)',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            {releasingSeatId === seat.id ? 'Releasing…' : 'Release'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Admin Unlock Prompt for Direct Login Operator Tools (ERP Data & Sync / Backup) */}
      {pendingToolUnlock && (
        <div
          onClick={() => setPendingToolUnlock(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
        >
          <form
            onSubmit={handleToolUnlockSubmit}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '380px',
              background: 'var(--bg-primary, #ffffff)',
              color: 'var(--text-primary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '14px',
              padding: '1.2rem',
              boxShadow: '0 24px 48px rgba(0, 0, 0, 0.28)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: '0.95rem', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                <ShieldCheck size={17} color="#2878F0" />
                Admin Sign-In ({pendingToolUnlock === 'data' ? 'ERP Data & Sync' : 'Backup Vault'})
              </strong>
              <button type="button" onClick={() => setPendingToolUnlock(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={16} />
              </button>
            </div>
            <input
              type="text"
              value={toolUnlockUser}
              onChange={(e) => setToolUnlockUser(e.target.value)}
              placeholder="Admin username"
              style={{ padding: '0.55rem 0.7rem', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
            />
            <input
              type="password"
              value={toolUnlockPass}
              onChange={(e) => setToolUnlockPass(e.target.value)}
              placeholder="Admin password"
              autoFocus
              style={{ padding: '0.55rem 0.7rem', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
            />
            {toolUnlockError && (
              <div style={{ fontSize: '0.76rem', color: '#ef4444', fontWeight: 600 }}>{toolUnlockError}</div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" onClick={() => setPendingToolUnlock(null)} style={{ padding: '0.45rem 0.85rem', borderRadius: '8px', border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.78rem', cursor: 'pointer' }}>
                Cancel
              </button>
              <button type="submit" disabled={toolUnlocking} style={{ padding: '0.45rem 0.95rem', borderRadius: '8px', border: 'none', background: '#2563EB', color: '#fff', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                {toolUnlocking ? 'Verifying…' : 'Open'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Direct ERP Data & Sync Modal (Outside Developer Mode) */}
      {showDataPathDirect && (
        <React.Suspense fallback={null}>
          <DataPathModal
            isOpen={showDataPathDirect}
            hostToken={directHostToken}
            onClose={async () => {
              setShowDataPathDirect(false);
              await fetchConfiguredDataPath();
              if (refetchCompanies) await refetchCompanies();
            }}
          />
        </React.Suspense>
      )}

      {/* Direct Backup & Restore Modal (Outside Developer Mode) */}
      {showBackupDirect && (
        <React.Suspense fallback={null}>
          <AutoBackupModal
            isOpen={showBackupDirect}
            hostToken={directHostToken}
            onClose={() => setShowBackupDirect(false)}
          />
        </React.Suspense>
      )}

      {/* Machine, Installation & Developer Hub Modal */}
      {showInstallHub && (
        <React.Suspense fallback={null}>
          <InstallationHubModal
            isOpen={showInstallHub}
            initialTab={installHubTab}
            onClose={async () => {
              setShowInstallHub(false);
              await fetchConfiguredDataPath();
              if (refetchCompanies) {
                await refetchCompanies();
              }
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
};

export default Login;

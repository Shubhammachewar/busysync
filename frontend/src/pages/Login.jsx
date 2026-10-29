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
  Settings
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { SoftwareBadge, SoftwareAvatar, getSoftwareMeta } from '../utils/softwareBadge';
import DataPathModal from '../components/DataPathModal';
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
    badge: 'ZERO-CLOUD PRIVACY',
    title: '100% On-Premise Local Security',
    description: 'Direct binary read of Busy & Tally files on your local workstation or LAN. Zero accounting books uploaded to external cloud servers, preventing confidential data leaks.',
    highlight: 'Bank-Grade Data Sovereignty',
    icon: ShieldCheck,
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.12)'
  },
  {
    id: 'whatsapp',
    category: 'whatsapp',
    badge: 'COLLECTIONS ENGINE',
    title: 'Automated WhatsApp Billing & Recovery',
    description: 'Auto-dispatches PDF invoices, payment receipts, and automated gentle reminders with dynamic UPI QR codes. Cuts payment turnaround time by up to 60%.',
    highlight: 'Dynamic UPI QR & PDF Bills',
    icon: MessageSquare,
    color: '#25d366',
    bg: 'rgba(37, 211, 102, 0.12)'
  },
  {
    id: 'passbook',
    category: 'whatsapp',
    badge: 'SELF-SERVICE PORTAL',
    title: '24/7 Customer Web Passbook',
    description: 'Clients and dealers access their live ledger statement, outstanding dues, and download signed bills instantly via a secure mobile magic link (/p/:token).',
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
    badge: 'INDUSTRY SUITES',
    title: 'Vertical Modules (Agri, Liquor & FMCG)',
    description: 'Pre-configured workflows for Agriculture & Fertilizer (Crop pest/fertilizer advisory, batch expiry, statutory license filing), Liquor/Excise, and Retail POS.',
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
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [companyId, setCompanyId] = useState(selectedCompany?.id || (companies[0]?.id || ''));
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedUspModal, setSelectedUspModal] = useState(null);

  // Configured Busy Data Path & Manager State
  const [configuredDataPath, setConfiguredDataPath] = useState('');
  const [showDataPathModal, setShowDataPathModal] = useState(false);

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

  // Demo WhatsApp OTP Verification State
  const [showDemoModal, setShowDemoModal] = useState(false);
  const [demoStep, setDemoStep] = useState('INPUT'); // 'INPUT' | 'VERIFY'
  const [demoName, setDemoName] = useState('');
  const [demoPhone, setDemoPhone] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState('');
  const [demoCountdown, setDemoCountdown] = useState(0);

  useEffect(() => {
    let timer = null;
    if (demoCountdown > 0) {
      timer = setTimeout(() => setDemoCountdown(prev => prev - 1), 1000);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [demoCountdown]);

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

  const handleLaunchDemoTour = () => {
    setDemoError('');
    setDemoOtp('');
    setDemoStep('INPUT');
    setShowDemoModal(true);
  };

  const handleSendDemoOtp = async (e) => {
    if (e) e.preventDefault();
    setDemoError('');

    if (!demoName.trim()) {
      setDemoError('Please enter your full name.');
      return;
    }

    const clean = demoPhone.replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) {
      setDemoError('Please enter a valid 10-digit Indian WhatsApp mobile number.');
      return;
    }

    setDemoLoading(true);
    try {
      const res = await fetch('/api/auth/demo/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: demoName.trim(), phone: clean })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setDemoError(data.error || 'Failed to send WhatsApp verification code.');
        setDemoLoading(false);
        return;
      }

      setDemoStep('VERIFY');
      setDemoCountdown(30);
    } catch {
      setDemoError('Connection error. Please check backend server.');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleVerifyDemoOtp = async (e) => {
    if (e) e.preventDefault();
    setDemoError('');

    if (!demoOtp.trim() || demoOtp.trim().length < 4) {
      setDemoError('Please enter the 6-digit verification code sent to your WhatsApp.');
      return;
    }

    setDemoLoading(true);
    try {
      const clean = demoPhone.replace(/\D/g, '').slice(-10);
      const res = await fetch('/api/auth/demo/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: clean, otp: demoOtp.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setDemoError(data.error || 'Invalid or expired verification code.');
        setDemoLoading(false);
        return;
      }

      // Verified! Launch demo session with numbers visible
      localStorage.setItem('busysync_demo_mode', 'true');
      localStorage.setItem('busysync_hide_all_numbers', 'false');
      localStorage.setItem('busysync_hide_numbers', 'false');
      localStorage.setItem('busysync_hide_sale_numbers', 'false');
      document.documentElement.setAttribute('data-hide-sales', 'false');
      document.documentElement.setAttribute('data-hide-numbers', 'false');
      document.documentElement.setAttribute('data-hide-all', 'false');
      setShowDemoModal(false);

      const targetComp = data.company || (data.companies && data.companies[0]);
      if (targetComp) {
        await changeCompany(targetComp);
      }
      await completeLogin(data, targetComp);
    } catch {
      setDemoError('Verification failed. Please check connection and try again.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="ent-login-root">
      {/* Subtle Ambient Background Mesh */}
      <div className="ent-ambient-glow" aria-hidden="true" />

      {/* Top Enterprise Navbar */}
      <header className="ent-top-navbar">
        <div className="ent-nav-left">
          <div className="ent-nav-brand">
            <div className="ent-brand-icon-box">
              <Building2 size={20} strokeWidth={2.2} />
            </div>
            <div className="ent-brand-titles">
              <div className="ent-brand-header-row">
                <span className="ent-brand-name">BusySync</span>
                <span className="ent-version-badge">v2.4 ENTERPRISE</span>
              </div>
              <span className="ent-brand-caption">Local ERP Sync &amp; Recovery Suite</span>
            </div>
          </div>

          <div className="ent-engine-status-badge">
            <span className="ent-pulse-beacon" />
            <span className="ent-status-text">Engine Online (Port 3001)</span>
          </div>
        </div>

        <div className="ent-nav-right">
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
              <span>BANK-GRADE ON-PREMISE ERP AUTOMATION</span>
            </div>

            <h1 className="ent-hero-title">
              Unified Intelligence &amp; Automation for <span className="ent-gradient-text">Busy, Tally &amp; AdvPACK</span>
            </h1>

            <p className="ent-hero-subtitle">
              Connect directly to your local accounting database with zero cloud exposure. Automate WhatsApp invoice dispatch, empower debtors with self-serve passbooks, and unlock real-time CFO financial analytics.
            </p>
          </div>

          {/* Minimalist Trust Metrics Strip */}
          <div className="ent-metrics-bar">
            <div className="ent-metric-card">
              <span className="ent-metric-val">100%</span>
              <span className="ent-metric-label">Local Data Privacy</span>
            </div>
            <div className="ent-metric-separator" />
            <div className="ent-metric-card">
              <span className="ent-metric-val">&lt; 10ms</span>
              <span className="ent-metric-label">Direct BDS Sync Speed</span>
            </div>
            <div className="ent-metric-separator" />
            <div className="ent-metric-card">
              <span className="ent-metric-val">3x</span>
              <span className="ent-metric-label">Faster Payment Recovery</span>
            </div>
            <div className="ent-metric-separator" />
            <div className="ent-metric-card">
              <span className="ent-metric-val">24/7</span>
              <span className="ent-metric-label">Client Passbook Portal</span>
            </div>
          </div>

          {/* USP Category Filter Tabs */}
          <div className="ent-usp-controls">
            <div className="ent-usp-tabs-header">
              <span className="ent-section-title">ENTERPRISE CAPABILITIES &amp; USPs</span>
              <span className="ent-usp-counter">{filteredUsps.length} Features Highlighted</span>
            </div>
            <div className="ent-category-pills">
              {CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  className={`ent-category-pill ${activeCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <span>{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Expanded USP Clean Corporate Cards Grid */}
          <div className="ent-usp-grid">
            {filteredUsps.map(usp => {
              const IconComp = usp.icon;
              return (
                <div 
                  key={usp.id} 
                  className="ent-usp-card"
                  onClick={() => setSelectedUspModal(usp)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelectedUspModal(usp); }}
                  title="Click to view detailed capability specifications"
                >
                  <div className="ent-usp-card-top">
                    <div className="ent-usp-icon-wrap" style={{ background: usp.bg, color: usp.color }}>
                      <IconComp size={20} strokeWidth={2} />
                    </div>
                    <span className="ent-usp-badge-pill" style={{ borderColor: usp.bg }}>
                      {usp.badge}
                    </span>
                  </div>

                  <h3 className="ent-usp-title">{usp.title}</h3>
                  <p className="ent-usp-desc">{usp.description}</p>

                  <div className="ent-usp-card-footer">
                    <span className="ent-usp-highlight-chip">
                      <CheckCircle2 size={12} style={{ color: usp.color }} />
                      <span>{usp.highlight}</span>
                    </span>
                    <span className="ent-usp-more-arrow">
                      <ChevronRight size={15} />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live System Telemetry Bar */}
          <div className="ent-telemetry-strip">
            <div className="ent-telemetry-item">
              <span className="ent-telemetry-tag">ACTIVE WORKSPACES</span>
              <span className="ent-telemetry-data">🏢 {availableCompanies.length} Companies Ready</span>
            </div>
            <div className="ent-telemetry-divider" />
            <div className="ent-telemetry-item">
              <span className="ent-telemetry-tag">DATABASE ADAPTER</span>
              <span className="ent-telemetry-data">MS Access DAO / BDS / Tally XML</span>
            </div>
            <div className="ent-telemetry-divider" />
            <div className="ent-telemetry-item">
              <span className="ent-telemetry-tag">LOCAL PRIVACY SHIELD</span>
              <span className="ent-telemetry-data">🔒 100% On-Premise Encrypted</span>
            </div>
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
                    <h2 className="ent-card-title">Workspace Sign In</h2>
                    <p className="ent-card-subtitle">Authenticate with your enterprise credentials</p>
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
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        className="ent-pwd-toggle-btn"
                        onClick={() => setShowPassword(!showPassword)}
                        tabIndex={-1}
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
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

                {/* Separator / Divider */}
                <div className="ent-divider-row">
                  <div className="ent-divider-line" />
                  <span className="ent-divider-text">OR EXPLORE DEMO</span>
                  <div className="ent-divider-line" />
                </div>

                {/* Redesigned 1-Click Live Demo Presentation Card with Full Numbers */}
                <div className="ent-demo-card">
                  <div className="ent-demo-card-top">
                    <div className="ent-demo-brand-block">
                      <div className="ent-demo-icon-wrap">
                        <Sparkles size={16} />
                      </div>
                      <div className="ent-demo-titles">
                        <span className="ent-demo-title">Live Product Tour</span>
                        <span className="ent-demo-subtitle">Explore with 1-year sample ERP data</span>
                      </div>
                    </div>
                    <span className="ent-demo-privacy-badge" style={{ color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.4)', background: 'rgba(16, 185, 129, 0.12)' }}>
                      <CheckCircle2 size={12} />
                      <span>FULL NUMBERS VISIBLE</span>
                    </span>
                  </div>

                  <p className="ent-demo-desc">
                    Explore full system capabilities with complete 1-year data — AI CFO forecasts, DayBook transactions, real financial metrics &amp; WhatsApp billing.
                  </p>

                  <button
                    type="button"
                    className="ent-demo-btn"
                    onClick={handleLaunchDemoTour}
                    disabled={loading}
                    id="login-launch-demo-btn"
                    title="Launch 1-Click Interactive Demo Tour with complete sandbox data"
                  >
                    <div className="ent-demo-btn-left">
                      <span className="ent-demo-pulse-dot" />
                      <span>Launch Interactive Tour</span>
                    </div>
                    <ArrowRight size={15} className="ent-demo-btn-arrow" />
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Step 2: Target Company Workspace Selection (After Login Successful) */}
                <div className="ent-card-header">
                  <div className="ent-card-icon-box" style={{ background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)', boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)' }}>
                    <Building2 size={22} />
                  </div>
                  <div>
                    <h2 className="ent-card-title">Target Company Workspace</h2>
                    <p className="ent-card-subtitle">
                      Signed in as <strong>{pendingAuth?.user?.name || pendingAuth?.user?.username || username}</strong>. Choose active workspace:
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

                {/* Configured Busy Data Path & Manager Strip */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.6rem 0.85rem',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid var(--border-subtle, rgba(255, 255, 255, 0.12))',
                  borderRadius: '12px',
                  marginBottom: '1rem',
                  gap: '0.6rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', overflow: 'hidden' }}>
                    <div style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '8px',
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: '#10b981',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <Folder size={16} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                      <span style={{ fontSize: '0.68rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 700 }}>
                        Configured Busy Data Path
                      </span>
                      <span
                        style={{
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          fontSize: '0.78rem',
                          color: '#f8fafc',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                        title={configuredDataPath || 'C:\\Busy Data'}
                      >
                        {configuredDataPath || 'C:\\Busy Data'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowDataPathModal(true)}
                    style={{
                      background: 'rgba(56, 189, 248, 0.12)',
                      border: '1px solid rgba(56, 189, 248, 0.35)',
                      color: '#38bdf8',
                      fontWeight: 700,
                      fontSize: '0.74rem',
                      padding: '0.35rem 0.65rem',
                      borderRadius: '8px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                    title="Configure Busy Data Directory, scan drives or change company path"
                  >
                    <Settings size={13} />
                    <span>Configure Path</span>
                  </button>
                </div>

                <form onSubmit={handleWorkspaceSubmit} className="ent-form-body">
                  {/* Target Company Selector Corporate Panel */}
                  <div className="ent-company-panel">
                    <div className="ent-company-panel-header">
                      <label htmlFor="company-select" className="ent-field-label">
                        Target Company Workspace
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        {availableCompanies.length > 0 && (
                          <span className="ent-company-count-badge">
                            {availableCompanies.length} Available
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowDataPathModal(true)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#38bdf8',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.2rem',
                            padding: '0.1rem 0.25rem'
                          }}
                          title="Configure or Change Data Path"
                        >
                          <Settings size={12} />
                          <span>Configure Path</span>
                        </button>
                      </div>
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
                      <div style={{
                        marginTop: '0.6rem',
                        padding: '0.75rem 0.9rem',
                        borderRadius: '10px',
                        background: 'rgba(245, 158, 11, 0.12)',
                        border: '1px solid rgba(245, 158, 11, 0.35)',
                        color: '#f59e0b',
                        fontSize: '0.78rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.45rem'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}>
                          <AlertCircle size={15} />
                          <span>No Busy companies found in configured path!</span>
                        </div>
                        <div style={{ color: '#cbd5e1', fontSize: '0.72rem' }}>
                          Current path: <code>{configuredDataPath || 'C:\\Busy Data'}</code>. Click below to point BusySync to your actual Busy data folder (e.g. C:\BusyWin\Data, D:\BusyData).
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowDataPathModal(true)}
                          style={{
                            alignSelf: 'flex-start',
                            padding: '0.4rem 0.75rem',
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            background: '#f59e0b',
                            color: '#000000',
                            borderRadius: '6px',
                            border: 'none',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem'
                          }}
                        >
                          <Folder size={14} />
                          <span>Configure Path &amp; Auto-Discover</span>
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
        <div className="ent-footer-left">
          <span>BusySync Enterprise Edition v2.4</span>
          <span className="ent-footer-bullet">&bull;</span>
          <span>Multi-Company Local ERP Sync &amp; Recovery Platform</span>
        </div>
        <div className="ent-footer-right">
          <span>Compatible with Busy 17, 18 &amp; 21 &bull; TallyPrime &bull; AdvPACK / PFA 9.1</span>
        </div>
      </footer>

      {/* Live Demo WhatsApp Verification Modal (System UI) */}
      {showDemoModal && (
        <div className="modal-overlay" onClick={() => !demoLoading && setShowDemoModal(false)}>
          <div
            className="ent-demo-system-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            {/* Modal Header */}
            <div className="ent-demo-modal-header">
              <div className="ent-demo-modal-header-left">
                <div className="ent-demo-modal-icon-box">
                  {demoStep === 'INPUT' ? <Sparkles size={22} /> : <MessageSquare size={22} />}
                </div>
                <div className="ent-demo-modal-titles">
                  <div className="ent-demo-badge-row">
                    {demoStep === 'INPUT' ? (
                      <span className="ent-demo-header-badge">
                        <span className="ent-pulse-dot" /> LIVE PRODUCT TOUR &bull; SANDBOX
                      </span>
                    ) : (
                      <span 
                        className="ent-demo-header-badge" 
                        style={{ color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.35)', background: 'rgba(56, 189, 248, 0.12)' }}
                      >
                        <span className="ent-pulse-dot" style={{ background: '#38bdf8', boxShadow: '0 0 6px rgba(56, 189, 248, 0.6)' }} /> STEP 2: WHATSAPP CODE
                      </span>
                    )}
                  </div>
                  <h3 className="ent-demo-modal-title">
                    {demoStep === 'INPUT' ? 'Explore BusySync Live Tour' : 'Verify WhatsApp Access Code'}
                  </h3>
                  <p className="ent-demo-modal-subtitle">
                    {demoStep === 'INPUT'
                      ? 'Experience local BDS sync, WhatsApp recovery & executive CFO dashboards.'
                      : `Enter the 6-digit verification code sent to +91 ${demoPhone}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="ent-demo-close-btn"
                onClick={() => !demoLoading && setShowDemoModal(false)}
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            {demoStep === 'INPUT' ? (
              <form onSubmit={handleSendDemoOtp} className="ent-demo-modal-form-wrapper">
                <div className="ent-demo-modal-body">
                  {/* Error Box if any */}
                  {demoError && (
                    <div className="ent-error-box" role="alert">
                      <AlertCircle size={16} className="ent-error-icon" />
                      <span className="ent-error-text">{demoError}</span>
                    </div>
                  )}

                  {/* Value Props Strip */}
                  <div className="ent-demo-features-strip">
                    <div className="ent-demo-feature-pill">
                      <ShieldCheck size={14} className="ent-feat-icon green" />
                      <span>100% Isolated Data</span>
                    </div>
                    <div className="ent-demo-feature-pill">
                      <Zap size={14} className="ent-feat-icon amber" />
                      <span>&lt; 10ms BDS Sync</span>
                    </div>
                    <div className="ent-demo-feature-pill">
                      <Smartphone size={14} className="ent-feat-icon blue" />
                      <span>Agri &bull; Liquor &bull; Retail</span>
                    </div>
                  </div>

                  <div className="ent-field-group">
                    <label htmlFor="demo-name" className="ent-field-label">
                      Your Full Name
                    </label>
                    <div className="ent-input-container">
                      <User className="ent-field-icon" size={17} />
                      <input
                        id="demo-name"
                        type="text"
                        className="ent-text-input"
                        placeholder="e.g. Ramesh Patel"
                        value={demoName}
                        onChange={(e) => setDemoName(e.target.value)}
                        required
                        autoFocus
                      />
                    </div>
                  </div>

                  <div className="ent-field-group">
                    <label htmlFor="demo-phone" className="ent-field-label">
                      WhatsApp Mobile Number
                    </label>
                    <div className="ent-phone-input-row">
                      <span className="ent-country-prefix">🇮🇳 +91</span>
                      <input
                        id="demo-phone"
                        type="tel"
                        className="ent-text-input"
                        placeholder="10-digit mobile number"
                        value={demoPhone}
                        onChange={(e) => setDemoPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        maxLength={10}
                        required
                      />
                    </div>
                  </div>

                  <div className="ent-demo-privacy-box">
                    <ShieldCheck size={15} style={{ color: '#10b981', flexShrink: 0 }} />
                    <span><strong>Zero Spam Guarantee:</strong> Your number is used solely for one-time WhatsApp verification. No marketing or sales calls.</span>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="ent-demo-modal-footer">
                  <button
                    type="button"
                    className="ent-demo-cancel-btn"
                    onClick={() => setShowDemoModal(false)}
                    disabled={demoLoading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="ent-demo-submit-btn"
                    disabled={demoLoading}
                  >
                    {demoLoading ? (
                      <>
                        <Loader2 size={16} className="ent-spinning-icon" />
                        <span>Sending WhatsApp OTP…</span>
                      </>
                    ) : (
                      <>
                        <span>Send WhatsApp OTP</span>
                        <ArrowRight size={16} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyDemoOtp} className="ent-demo-modal-form-wrapper">
                <div className="ent-demo-modal-body">
                  {/* Error Box if any */}
                  {demoError && (
                    <div className="ent-error-box" role="alert">
                      <AlertCircle size={16} className="ent-error-icon" />
                      <span className="ent-error-text">{demoError}</span>
                    </div>
                  )}

                  {/* Destination summary card */}
                  <div className="ent-demo-dest-card">
                    <div className="ent-demo-dest-left">
                      <MessageSquare size={16} style={{ color: '#25d366' }} />
                      <span className="ent-demo-dest-number">+91 {demoPhone}</span>
                      <span className="ent-demo-dest-tag">
                        <Check size={11} /> OTP Dispatched
                      </span>
                    </div>
                    <button
                      type="button"
                      className="ent-demo-change-btn"
                      onClick={() => { setDemoStep('INPUT'); setDemoError(''); }}
                      disabled={demoLoading}
                    >
                      Change Number
                    </button>
                  </div>

                  <div className="ent-otp-container">
                    <label htmlFor="demo-otp" className="ent-field-label" style={{ textAlign: 'center', marginBottom: '0.4rem' }}>
                      Enter 6-Digit WhatsApp Code
                    </label>
                    <input
                      id="demo-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      className="ent-otp-input"
                      placeholder="• • • • • •"
                      value={demoOtp}
                      onChange={(e) => setDemoOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      maxLength={6}
                      required
                      autoFocus
                    />
                  </div>

                  <div className="ent-demo-resend-row">
                    <span className="ent-demo-resend-label">Didn&apos;t receive the code?</span>
                    {demoCountdown > 0 ? (
                      <span className="ent-demo-countdown">
                        <Clock size={13} /> Resend in {demoCountdown}s
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="ent-demo-resend-btn"
                        onClick={handleSendDemoOtp}
                        disabled={demoLoading}
                      >
                        Resend WhatsApp Code
                      </button>
                    )}
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="ent-demo-modal-footer">
                  <button
                    type="button"
                    className="ent-demo-cancel-btn"
                    onClick={() => { setDemoStep('INPUT'); setDemoError(''); }}
                    disabled={demoLoading}
                  >
                    &larr; Back
                  </button>
                  <button
                    type="submit"
                    className="ent-demo-submit-btn"
                    disabled={demoLoading || demoOtp.trim().length < 4}
                  >
                    {demoLoading ? (
                      <>
                        <Loader2 size={16} className="ent-spinning-icon" />
                        <span>Verifying Code…</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={16} />
                        <span>Verify &amp; Launch Tour 🚀</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Software Data Directory & Company Manager Modal */}
      {showDataPathModal && (
        <DataPathModal
          isOpen={showDataPathModal}
          onClose={async () => {
            setShowDataPathModal(false);
            await fetchConfiguredDataPath();
            if (refetchCompanies) {
              await refetchCompanies();
            }
          }}
        />
      )}
    </div>
  );
};

export default Login;

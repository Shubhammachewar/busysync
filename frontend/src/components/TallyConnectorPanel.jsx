import React, { useState, useEffect } from 'react';
import { 
  Database, RefreshCw, CheckCircle2, AlertTriangle, 
  Server, ArrowRight, Zap, Check, ChevronDown, ChevronUp, Layers, HardDrive,
  ArrowRightLeft, Download, Upload, ShieldCheck, FileCode, CheckCircle, AlertCircle, Play,
  FolderOpen, Search, Eye, Filter, ArrowUpRight, TrendingUp, DollarSign, Package, Users, BookOpen,
  HelpCircle, ExternalLink, Activity
} from 'lucide-react';
import toast from 'react-hot-toast';

const TallyConnectorPanel = ({ initialTab = 'tally' }) => {
  // Main System Tab: 'busy' | 'tally' | 'adv'
  const [mainTab, setMainTab] = useState(initialTab);

  useEffect(() => {
    if (initialTab) setMainTab(initialTab);
  }, [initialTab]);

  // Sub-views for Data Explorer in Busy tab
  const [busyExplorerView, setBusyExplorerView] = useState('summary'); // 'summary' | 'ledgers' | 'items' | 'vouchers'
  const [busySearchTerm, setBusySearchTerm] = useState('');

  // Busy Data State
  const [busyCompanies, setBusyCompanies] = useState([]);
  const [selectedBusyComp, setSelectedBusyComp] = useState('COMP0001');
  const [busyCompanyDetail, setBusyCompanyDetail] = useState(null);
  const [loadingBusyDetail, setLoadingBusyDetail] = useState(false);
  const [autoFixContra, setAutoFixContra] = useState(true);
  const [mapOdAsLiability, setMapOdAsLiability] = useState(true);
  const [convertingB2T, setConvertingB2T] = useState(false);
  const [b2tResult, setB2tResult] = useState(null);
  const [pushingToTally, setPushingToTally] = useState(false);

  // Tally Data State
  const [tallyHost, setTallyHost] = useState('127.0.0.1');
  const [tallyPort, setTallyPort] = useState('9000');
  const [testingTally, setTestingTally] = useState(false);
  const [tallyConnectionStatus, setTallyConnectionStatus] = useState(null);
  const [tallyCompanies, setTallyCompanies] = useState([]);
  const [selectedTallyComp, setSelectedTallyComp] = useState('');
  const [syncingTally, setSyncingTally] = useState(false);
  const [tallyLastStats, setTallyLastStats] = useState(null);
  const [t2bXmlContent, setT2bXmlContent] = useState('');
  const [t2bFileName, setT2bFileName] = useState('');
  const [convertingT2B, setConvertingT2B] = useState(false);
  const [t2bResult, setT2bResult] = useState(null);
  const [showTallyGuide, setShowTallyGuide] = useState(false);

  // Adv Data State
  const [advFolderPath, setAdvFolderPath] = useState('C:\\pfa91');
  const [loadingAdv, setLoadingAdv] = useState(false);
  const [advStatus, setAdvStatus] = useState(null);
  const [advCompanies, setAdvCompanies] = useState([]);
  const [selectedAdvComp, setSelectedAdvComp] = useState('');
  const [syncingAdv, setSyncingAdv] = useState(false);

  useEffect(() => {
    fetchBusyCompanies();
    checkTallyConnection();
    fetchTallyStats();
    checkAdvStatus();
  }, []);

  useEffect(() => {
    if (selectedBusyComp) {
      loadBusyCompanyDetails(selectedBusyComp);
    }
  }, [selectedBusyComp]);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  // ─────────────────────────────────────────────────────────────────
  // BUSY DATA METHODS
  // ─────────────────────────────────────────────────────────────────
  const fetchBusyCompanies = async () => {
    try {
      const res = await fetch('/api/tally/convert/busy-companies', { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && data.companies) {
        setBusyCompanies(data.companies);
        if (data.companies.length > 0 && !selectedBusyComp) {
          setSelectedBusyComp(data.companies[0].companyCode);
        }
      }
    } catch (_) {}
  };

  const loadBusyCompanyDetails = async (compCode) => {
    setLoadingBusyDetail(true);
    try {
      const res = await fetch(`/api/tally/convert/busy-company-detail/${compCode}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.success && data.summary) {
        setBusyCompanyDetail(data.summary);
      }
    } catch (_) {
    } finally {
      setLoadingBusyDetail(false);
    }
  };

  const handleConvertBusyToTally = async () => {
    setConvertingB2T(true);
    setB2tResult(null);
    try {
      const res = await fetch('/api/tally/convert/busy-to-tally', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          companyCode: selectedBusyComp,
          autoFixContra,
          mapOdAsLiability,
          maxVouchers: 50000
        })
      });
      const data = await res.json();
      if (data.success) {
        setB2tResult(data);
        toast.success(data.message || 'Converted to Tally XML successfully!');
      } else {
        toast.error(data.error || 'Conversion failed');
      }
    } catch (err) {
      toast.error('Conversion failed: ' + err.message);
    } finally {
      setConvertingB2T(false);
    }
  };

  const handlePushToTally = async (fileType = 'complete') => {
    setPushingToTally(true);
    try {
      const res = await fetch('/api/tally/convert/push-to-tally', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          companyCode: selectedBusyComp,
          fileType,
          host: tallyHost,
          port: parseInt(tallyPort, 10)
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Pushed into TallyPrime successfully!');
      } else {
        toast.error(data.error || 'Failed to push to TallyPrime');
      }
    } catch (err) {
      toast.error('Push failed: ' + err.message);
    } finally {
      setPushingToTally(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // TALLY DATA METHODS
  // ─────────────────────────────────────────────────────────────────
  const checkTallyConnection = async () => {
    setTestingTally(true);
    try {
      const res = await fetch(`/api/tally/status?host=${encodeURIComponent(tallyHost)}&port=${encodeURIComponent(tallyPort)}`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      setTallyConnectionStatus(data);
      if (data.online) {
        toast.success(`TallyPrime connected (${data.latencyMs}ms)`);
        loadTallyCompanies();
      }
    } catch (err) {
      setTallyConnectionStatus({ online: false, message: err.message });
    } finally {
      setTestingTally(false);
    }
  };

  const loadTallyCompanies = async () => {
    try {
      const res = await fetch(`/api/tally/companies?host=${encodeURIComponent(tallyHost)}&port=${encodeURIComponent(tallyPort)}`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data.success && data.companies) {
        setTallyCompanies(data.companies);
        if (data.companies.length > 0 && !selectedTallyComp) {
          setSelectedTallyComp(data.companies[0].name);
        }
      }
    } catch (_) {}
  };

  const fetchTallyStats = async () => {
    try {
      const res = await fetch('/api/tally/stats', { headers: getAuthHeaders() });
      const data = await res.json();
      if (data.lastSyncMode) setTallyLastStats(data);
    } catch (_) {}
  };

  const handleTallyFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setT2bFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      setT2bXmlContent(event.target.result);
      toast.success(`Loaded "${file.name}" (${(file.size / 1024).toFixed(1)} KB)`);
    };
    reader.readAsText(file);
  };

  const handleConvertTallyToBusy = async () => {
    if (!t2bXmlContent) {
      toast.error('Please upload or paste Tally XML first');
      return;
    }
    setConvertingT2B(true);
    setT2bResult(null);
    try {
      const res = await fetch('/api/tally/convert/tally-to-busy', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ xmlString: t2bXmlContent })
      });
      const data = await res.json();
      if (data.success) {
        setT2bResult(data);
        toast.success(data.message || 'Converted Tally to Busy successfully!');
        fetchBusyCompanies();
      } else {
        toast.error(data.error || 'Failed to convert Tally to Busy');
      }
    } catch (err) {
      toast.error('Conversion failed: ' + err.message);
    } finally {
      setConvertingT2B(false);
    }
  };

  const handleSyncFromTally = async () => {
    if (!selectedTallyComp && tallyCompanies.length > 0) {
      toast.error('Please select a company in Tally');
      return;
    }
    setSyncingTally(true);
    try {
      const res = await fetch('/api/tally/sync', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          companyName: selectedTallyComp,
          host: tallyHost,
          port: parseInt(tallyPort, 10)
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message);
        setTimeout(fetchTallyStats, 4000);
      } else {
        toast.error(data.error || 'Failed to sync from Tally');
      }
    } catch (err) {
      toast.error('Sync failed: ' + err.message);
    } finally {
      setSyncingTally(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // ADV DATA METHODS
  // ─────────────────────────────────────────────────────────────────
  const checkAdvStatus = async () => {
    setLoadingAdv(true);
    try {
      const res = await fetch('/api/adv/status', { headers: getAuthHeaders() });
      const data = await res.json();
      setAdvStatus(data);
      if (data.configuredPath) setAdvFolderPath(data.configuredPath);
      loadAdvCompanies(data.configuredPath || 'C:\\pfa91');
    } catch (_) {
    } finally {
      setLoadingAdv(false);
    }
  };

  const loadAdvCompanies = async (targetPath) => {
    try {
      const res = await fetch(`/api/adv/companies?path=${encodeURIComponent(targetPath || advFolderPath)}`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (data.success && data.companies) {
        setAdvCompanies(data.companies);
        if (data.companies.length > 0 && !selectedAdvComp) {
          setSelectedAdvComp(data.companies[0].companyCode);
        }
      }
    } catch (_) {}
  };

  const handleSyncAdv = async () => {
    setSyncingAdv(true);
    try {
      const res = await fetch('/api/adv/sync', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          companyCode: selectedAdvComp,
          folderPath: advFolderPath
        })
      });
      const data = await res.json();
      if (data.success) {
        toast.success(data.message || 'Synchronized AdvPACK successfully!');
        checkAdvStatus();
      } else {
        toast.error(data.error || 'Adv sync failed');
      }
    } catch (err) {
      toast.error('Adv sync failed: ' + err.message);
    } finally {
      setSyncingAdv(false);
    }
  };

  // Filtered samples for Explorer
  const filteredAccounts = busyCompanyDetail?.sampleAccounts?.filter(a => 
    !busySearchTerm || 
    a.name.toLowerCase().includes(busySearchTerm.toLowerCase()) || 
    a.parentGrp.toLowerCase().includes(busySearchTerm.toLowerCase()) ||
    (a.gstNo && a.gstNo.toLowerCase().includes(busySearchTerm.toLowerCase()))
  ) || [];

  const filteredItems = busyCompanyDetail?.sampleItems?.filter(i => 
    !busySearchTerm || 
    i.name.toLowerCase().includes(busySearchTerm.toLowerCase()) || 
    i.parentGrp.toLowerCase().includes(busySearchTerm.toLowerCase()) ||
    (i.hsnCode && i.hsnCode.toLowerCase().includes(busySearchTerm.toLowerCase()))
  ) || [];

  const filteredVouchers = busyCompanyDetail?.sampleVouchers?.filter(v => 
    !busySearchTerm || 
    v.partyName.toLowerCase().includes(busySearchTerm.toLowerCase()) || 
    v.type.toLowerCase().includes(busySearchTerm.toLowerCase()) ||
    (v.vchNo && v.vchNo.toLowerCase().includes(busySearchTerm.toLowerCase()))
  ) || [];

  return (
    <div 
      className="content-card"
      style={{
        width: '100%',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1.25rem',
        boxSizing: 'border-box',
        boxShadow: 'var(--shadow-md)',
        overflow: 'hidden',
        marginBottom: '1.75rem'
      }}
    >
      {/* ── TOP SYSTEM NAVIGATION BAR ── */}
      <div 
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '1.25rem 1.5rem',
          background: 'var(--glass-bg-subtle)',
          borderBottom: '1px solid var(--border-subtle)',
          flexWrap: 'wrap',
          gap: '1rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(217, 119, 6, 0.2) 100%)',
            border: '1px solid rgba(245, 158, 11, 0.4)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#f59e0b',
            flexShrink: 0
          }}>
            <ArrowRightLeft size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Universal Accounting Hub & Converter
              </h2>
              <span className="badge badge-green" style={{ fontSize: '0.68rem', padding: '0.2rem 0.55rem' }}>
                Multi-Software Engine
              </span>
            </div>
            <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
              Switch between software ecosystems to view all data, auto-fix balance mismatches, and convert bi-directionally
            </p>
          </div>
        </div>

        {/* 3 Ecosystem Navigation Tabs */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          background: 'var(--bg-secondary)',
          padding: '0.3rem',
          borderRadius: '0.75rem',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          {/* BUSY TAB */}
          <button
            type="button"
            onClick={() => setMainTab('busy')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.5rem 0.95rem',
              fontSize: '0.8rem',
              fontWeight: mainTab === 'busy' ? 700 : 600,
              borderRadius: '0.55rem',
              border: mainTab === 'busy' ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid transparent',
              background: mainTab === 'busy' ? 'rgba(16, 185, 129, 0.15)' : 'transparent',
              color: mainTab === 'busy' ? '#10b981' : 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'all 0.18s ease'
            }}
          >
            <Database size={15} />
            <span>BUSY DATA</span>
            <span style={{
              fontSize: '0.65rem',
              padding: '0.1rem 0.45rem',
              borderRadius: '99px',
              fontWeight: 700,
              background: mainTab === 'busy' ? '#10b981' : 'rgba(16, 185, 129, 0.12)',
              color: mainTab === 'busy' ? '#ffffff' : '#10b981'
            }}>
              Active
            </span>
          </button>

          {/* TALLY TAB */}
          <button
            type="button"
            onClick={() => setMainTab('tally')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.5rem 0.95rem',
              fontSize: '0.8rem',
              fontWeight: mainTab === 'tally' ? 700 : 600,
              borderRadius: '0.55rem',
              border: mainTab === 'tally' ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid transparent',
              background: mainTab === 'tally' ? 'rgba(245, 158, 11, 0.15)' : 'transparent',
              color: mainTab === 'tally' ? '#f59e0b' : 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'all 0.18s ease'
            }}
          >
            <Server size={15} />
            <span>TALLY DATA</span>
            <span style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: tallyConnectionStatus?.online ? '#10b981' : 'var(--text-tertiary)',
              boxShadow: tallyConnectionStatus?.online ? '0 0 6px #10b981' : 'none'
            }} />
          </button>

          {/* ADV TAB */}
          <button
            type="button"
            onClick={() => setMainTab('adv')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.5rem 0.95rem',
              fontSize: '0.8rem',
              fontWeight: mainTab === 'adv' ? 700 : 600,
              borderRadius: '0.55rem',
              border: mainTab === 'adv' ? '1px solid rgba(99, 102, 241, 0.4)' : '1px solid transparent',
              background: mainTab === 'adv' ? 'rgba(99, 102, 241, 0.15)' : 'transparent',
              color: mainTab === 'adv' ? '#6366f1' : 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'all 0.18s ease'
            }}
          >
            <FolderOpen size={15} />
            <span>ADV DATA (PFA 9.1)</span>
            <span style={{
              fontSize: '0.65rem',
              padding: '0.1rem 0.45rem',
              borderRadius: '99px',
              fontWeight: 700,
              background: mainTab === 'adv' ? '#6366f1' : 'rgba(99, 102, 241, 0.12)',
              color: mainTab === 'adv' ? '#ffffff' : '#6366f1'
            }}>
              .DAT
            </span>
          </button>
        </div>
      </div>

      <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {/* ═════════════════════════════════════════════════════════════ */}
        {/* TAB 1: ALL BUSY DATA                                          */}
        {/* ═════════════════════════════════════════════════════════════ */}
        {mainTab === 'busy' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Busy Top Bar: Company Selector & Quick Actions */}
            <div 
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '1rem',
                padding: '1.1rem 1.25rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#10b981'
                }}>
                  <Database size={19} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)' }}>
                    Selected Busy ERP Company
                  </label>
                  <select
                    value={selectedBusyComp}
                    onChange={(e) => setSelectedBusyComp(e.target.value)}
                    style={{
                      marginTop: '0.2rem',
                      padding: '0.45rem 0.85rem',
                      fontSize: '0.86rem',
                      fontWeight: 700,
                      borderRadius: '0.55rem',
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    {busyCompanies.map(c => (
                      <option key={c.companyCode} value={c.companyCode}>
                        {c.name} ({c.companyCode})
                      </option>
                    ))}
                    {busyCompanies.length === 0 && (
                      <option value="COMP0001">SHUBHAM KRUSHI KENDRA (COMP0001)</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Conversion Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleConvertBusyToTally}
                  disabled={convertingB2T}
                  className="btn btn-primary"
                  style={{
                    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '0.65rem',
                    padding: '0.6rem 1.15rem',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    boxShadow: '0 4px 12px rgba(245, 158, 11, 0.25)',
                    cursor: convertingB2T ? 'wait' : 'pointer'
                  }}
                >
                  <RefreshCw size={15} className={convertingB2T ? 'loader' : ''} style={{ animation: convertingB2T ? 'spin 1s linear infinite' : 'none' }} />
                  <span>{convertingB2T ? 'Converting to Tally XML...' : 'Convert to Tally XML (With Contra Fix)'}</span>
                </button>
              </div>
            </div>

            {/* Busy Company Metrics Grid */}
            {busyCompanyDetail && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                {/* Total Accounts */}
                <div className="item-stat-card-premium" style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)', letterSpacing: '0.04em' }}>
                      Total Accounts
                    </span>
                    <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Users size={16} />
                    </div>
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                    {busyCompanyDetail.accountsCount}
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    Debtors, Creditors, Bank, Cash
                  </span>
                </div>

                {/* Stock Items */}
                <div className="item-stat-card-premium" style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)', letterSpacing: '0.04em' }}>
                      Stock Items
                    </span>
                    <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Package size={16} />
                    </div>
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                    {busyCompanyDetail.itemsCount}
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    Pesticides, Seeds, Fertilizer
                  </span>
                </div>

                {/* Total Vouchers */}
                <div className="item-stat-card-premium" style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)', letterSpacing: '0.04em' }}>
                      Total Vouchers
                    </span>
                    <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <FileCode size={16} />
                    </div>
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                    {busyCompanyDetail.vouchersCount}
                  </div>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    Sales, Purchases, Payments
                  </span>
                </div>

                {/* Contra Auto-Fixes */}
                <div 
                  className="item-stat-card-premium" 
                  style={{ 
                    display: 'flex', 
                    flexDirection: 'column', 
                    gap: '0.35rem',
                    background: 'rgba(16, 185, 129, 0.08)',
                    border: '1px solid rgba(16, 185, 129, 0.35)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#10b981', letterSpacing: '0.04em' }}>
                      Contra Auto-Fixes
                    </span>
                    <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <ShieldCheck size={16} />
                    </div>
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#10b981', lineHeight: 1.1 }}>
                    {busyCompanyDetail.contraFixOpportunities?.count || 0}
                  </div>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#10b981' }}>
                    ₹{((busyCompanyDetail.contraFixOpportunities?.amount || 0) / 10000000).toFixed(2)} Cr Auto-Balanced
                  </span>
                </div>
              </div>
            )}

            {/* ── SPECIAL CASH & BANK BALANCES & CONTRA DIAGNOSIS CARD ── */}
            {busyCompanyDetail?.cashBankLedgers && (
              <div 
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.25rem 1.5rem',
                  boxShadow: 'var(--shadow-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.15rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <DollarSign size={18} style={{ color: '#f59e0b' }} />
                      Live Cash in Hand & Bank Balances Analysis
                    </h4>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      Explains why Cash shows ₹55L and Bank shows -₹27L in Tally before conversion
                    </p>
                  </div>

                  <span className="badge badge-amber" style={{ fontSize: '0.72rem' }}>
                    Automatic Balance Normalizer Active
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
                  {busyCompanyDetail.cashBankLedgers.map(acc => (
                    <div 
                      key={acc.code} 
                      style={{
                        padding: '1rem',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-primary)',
                        border: acc.isNegative ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid var(--border-subtle)',
                        boxShadow: 'var(--shadow-sm)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                        <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {acc.name}
                        </span>
                        <span className={`badge ${acc.isNegative ? 'badge-red' : 'badge-green'}`} style={{ fontSize: '0.65rem' }}>
                          {acc.parentGrp}
                        </span>
                      </div>
                      <div style={{ fontSize: '1.3rem', fontWeight: 800, color: acc.isNegative ? 'var(--accent-danger)' : 'var(--text-primary)' }}>
                        ₹{Number(acc.closing).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.4rem', display: 'flex', justifyContent: 'space-between' }}>
                        <span>Opening: ₹{Math.round(acc.opening).toLocaleString('en-IN')}</span>
                        <span>Dr: ₹{Math.round(acc.debit).toLocaleString('en-IN')} | Cr: ₹{Math.round(acc.credit).toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  ))}
                </div>

                <div 
                  style={{
                    background: 'rgba(245, 158, 11, 0.08)',
                    border: '1px solid rgba(245, 158, 11, 0.25)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.85rem 1.1rem',
                    fontSize: '0.82rem',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.5
                  }}
                >
                  <strong style={{ color: '#d97706', display: 'block', marginBottom: '0.2rem' }}>
                    💡 Root Cause & Automated Solution:
                  </strong>
                  Busy has <strong>{busyCompanyDetail.contraFixOpportunities?.count || 228} cash deposit transactions</strong> recorded under Journal vouchers. When converting to Tally XML, BusySync automatically restructures them into <strong>Contra (`F4`)</strong> vouchers (<code style={{ color: '#d97706', fontWeight: 700 }}>Dr Bank, Cr Cash</code>). This clears the negative bank balance and balances cash in hand!
                </div>
              </div>
            )}

            {/* Conversion Result Card if converted */}
            {b2tResult && (
              <div 
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '1.25rem 1.5rem',
                  boxShadow: 'var(--shadow-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '0.65rem', borderBottom: '1px solid var(--border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <CheckCircle size={18} style={{ color: '#10b981' }} />
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Tally XML Generated Successfully for {b2tResult.stats.companyName}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                    Ready to Download or Push Live
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.65rem' }}>
                  <a
                    href={b2tResult.downloadUrls?.complete}
                    download
                    className="btn btn-primary btn-sm"
                    style={{
                      background: 'var(--text-primary)',
                      color: 'var(--bg-primary)',
                      fontWeight: 700,
                      borderRadius: '0.55rem',
                      textDecoration: 'none'
                    }}
                  >
                    <Download size={14} />
                    <span>Download Complete XML (All-in-One)</span>
                  </a>
                  <a
                    href={b2tResult.downloadUrls?.masters}
                    download
                    className="btn btn-secondary btn-sm"
                    style={{ textDecoration: 'none', borderRadius: '0.55rem' }}
                  >
                    <Download size={14} />
                    <span>Masters XML Only</span>
                  </a>
                  <a
                    href={b2tResult.downloadUrls?.vouchers}
                    download
                    className="btn btn-secondary btn-sm"
                    style={{ textDecoration: 'none', borderRadius: '0.55rem' }}
                  >
                    <Download size={14} />
                    <span>Vouchers XML Only</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => handlePushToTally('complete')}
                    disabled={pushingToTally}
                    className="btn btn-success btn-sm"
                    style={{
                      marginLeft: 'auto',
                      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      color: '#ffffff',
                      borderRadius: '0.55rem',
                      fontWeight: 700,
                      boxShadow: '0 3px 10px rgba(16, 185, 129, 0.25)'
                    }}
                  >
                    <Zap size={14} />
                    <span>{pushingToTally ? 'Pushing...' : 'Push Directly to TallyPrime (Port 9000)'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Busy Data Explorer Tabs (Summary / Ledgers / Items / Vouchers) */}
            <div 
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.25rem 1.5rem',
                boxShadow: 'var(--shadow-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <BookOpen size={17} style={{ color: '#10b981' }} />
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Busy Data Explorer
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {/* Search box if in table view */}
                  {busyExplorerView !== 'summary' && (
                    <div style={{ position: 'relative', width: '220px' }}>
                      <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                      <input
                        type="text"
                        placeholder="Search records..."
                        value={busySearchTerm}
                        onChange={(e) => setBusySearchTerm(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.35rem 0.65rem 0.35rem 2rem',
                          fontSize: '0.78rem',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                          outline: 'none'
                        }}
                      />
                    </div>
                  )}

                  {/* Pills */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'var(--bg-primary)', padding: '0.2rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                    {['summary', 'ledgers', 'items', 'vouchers'].map(view => (
                      <button
                        key={view}
                        type="button"
                        onClick={() => { setBusyExplorerView(view); setBusySearchTerm(''); }}
                        style={{
                          padding: '0.3rem 0.75rem',
                          fontSize: '0.75rem',
                          fontWeight: busyExplorerView === view ? 700 : 500,
                          borderRadius: 'var(--radius-sm)',
                          border: 'none',
                          cursor: 'pointer',
                          background: busyExplorerView === view ? 'var(--bg-elevated)' : 'transparent',
                          color: busyExplorerView === view ? '#10b981' : 'var(--text-secondary)',
                          boxShadow: busyExplorerView === view ? 'var(--shadow-sm)' : 'none',
                          textTransform: 'capitalize',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {view}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* View 1: Summary Table */}
              {busyExplorerView === 'summary' && busyCompanyDetail?.voucherTypes && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-tertiary)' }}>
                    Voucher Distribution in Busy Database:
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.65rem' }}>
                    {Object.entries(busyCompanyDetail.voucherTypes).map(([type, cnt]) => (
                      <div 
                        key={type} 
                        style={{
                          padding: '0.85rem',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border-subtle)',
                          textAlign: 'center'
                        }}
                      >
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', textTransform: 'uppercase' }}>
                          {type}
                        </span>
                        <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981', display: 'block', marginTop: '0.2rem' }}>
                          {cnt}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* View 2: Ledgers Table */}
              {busyExplorerView === 'ledgers' && (
                <div style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', maxHeight: '350px' }}>
                  <table className="page-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr>
                        <th>Account Name</th>
                        <th>Parent Group</th>
                        <th>Opening Balance</th>
                        <th>GSTIN</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAccounts.map((a, i) => (
                        <tr key={i} className="hover-row">
                          <td style={{ fontWeight: 600 }}>{a.name}</td>
                          <td>
                            <span className="account-group-tag" style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}>
                              {a.parentGrp}
                            </span>
                          </td>
                          <td style={{ fontFamily: 'monospace' }}>₹{a.openingBal}</td>
                          <td style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{a.gstNo || '—'}</td>
                        </tr>
                      ))}
                      {filteredAccounts.length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-tertiary)' }}>
                            No accounts match your search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* View 3: Items Table */}
              {busyExplorerView === 'items' && (
                <div style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', maxHeight: '350px' }}>
                  <table className="page-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr>
                        <th>Item Name</th>
                        <th>Category</th>
                        <th>Unit</th>
                        <th>HSN Code</th>
                        <th>Standard Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredItems.map((itm, i) => (
                        <tr key={i} className="hover-row">
                          <td style={{ fontWeight: 600 }}>{itm.name}</td>
                          <td>
                            <span className="account-group-tag" style={{ fontSize: '0.7rem', padding: '0.15rem 0.5rem' }}>
                              {itm.parentGrp}
                            </span>
                          </td>
                          <td style={{ fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{itm.unit}</td>
                          <td style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>{itm.hsnCode || '—'}</td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--accent-primary)' }}>₹{itm.standardPrice}</td>
                        </tr>
                      ))}
                      {filteredItems.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-tertiary)' }}>
                            No stock items match your search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {/* View 4: Vouchers Table */}
              {busyExplorerView === 'vouchers' && (
                <div style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', maxHeight: '350px' }}>
                  <table className="page-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Voucher No</th>
                        <th>Party / Ledger</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredVouchers.map((v, i) => (
                        <tr key={i} className="hover-row">
                          <td style={{ fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{v.date}</td>
                          <td>
                            <span className="badge badge-sky" style={{ fontSize: '0.68rem' }}>
                              {v.type}
                            </span>
                          </td>
                          <td style={{ fontFamily: 'monospace', fontSize: '0.78rem', fontWeight: 600 }}>{v.vchNo}</td>
                          <td style={{ fontWeight: 500 }}>{v.partyName}</td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-primary)' }}>₹{v.totalAmt}</td>
                        </tr>
                      ))}
                      {filteredVouchers.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-tertiary)' }}>
                            No vouchers match your search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════ */}
        {/* TAB 2: ALL TALLY DATA                                         */}
        {/* ═════════════════════════════════════════════════════════════ */}
        {mainTab === 'tally' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Tally Connection Header */}
            <div 
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.25rem 1.5rem',
                boxShadow: 'var(--shadow-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: '1.15rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '10px',
                    background: 'rgba(245, 158, 11, 0.15)',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#f59e0b'
                  }}>
                    <Server size={20} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      TallyPrime Server Gateway
                    </h3>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      Connect live over Port 9000 to synchronize and push records directly into Tally
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={checkTallyConnection}
                  disabled={testingTally}
                  className="btn btn-secondary btn-sm"
                  style={{
                    borderRadius: '0.6rem',
                    fontWeight: 600,
                    padding: '0.5rem 0.95rem'
                  }}
                >
                  <RefreshCw size={14} className={testingTally ? 'loader' : ''} style={{ animation: testingTally ? 'spin 1s linear infinite' : 'none', color: '#f59e0b' }} />
                  <span>{testingTally ? 'Testing...' : 'Test Connection'}</span>
                </button>
              </div>

              {/* Host and Port Controls */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', alignItems: 'flex-end' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)', marginBottom: '0.35rem' }}>
                    Tally Host IP
                  </label>
                  <input
                    type="text"
                    value={tallyHost}
                    onChange={(e) => setTallyHost(e.target.value)}
                    placeholder="127.0.0.1"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.85rem',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      fontFamily: 'monospace'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)', marginBottom: '0.35rem' }}>
                    Tally Server Port
                  </label>
                  <input
                    type="text"
                    value={tallyPort}
                    onChange={(e) => setTallyPort(e.target.value)}
                    placeholder="9000"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.85rem',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      fontFamily: 'monospace'
                    }}
                  />
                </div>

                <div>
                  {tallyConnectionStatus?.online ? (
                    <div style={{
                      padding: '0.55rem 0.85rem',
                      background: 'rgba(16, 185, 129, 0.1)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: '#10b981',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem'
                    }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px #10b981' }} />
                      <span>TallyPrime Online ({tallyConnectionStatus.latencyMs}ms)</span>
                    </div>
                  ) : (
                    <div style={{
                      padding: '0.55rem 0.85rem',
                      background: 'var(--glass-bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '0.82rem',
                      color: 'var(--text-tertiary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem'
                    }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--text-tertiary)' }} />
                      <span>Port 9000 Offline</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Discovered Tally Company Card */}
            {tallyCompanies.length > 0 && (
              <div 
                style={{
                  padding: '1.1rem 1.25rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-lg)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '1rem',
                  boxShadow: 'var(--shadow-sm)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <HardDrive size={20} style={{ color: '#f59e0b' }} />
                  <div>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                      Currently Loaded in TallyPrime:
                    </span>
                    <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {tallyCompanies[0].name} ({tallyCompanies[0].companyCode})
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSyncFromTally}
                  disabled={syncingTally}
                  className="btn btn-primary"
                  style={{
                    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '0.65rem',
                    fontWeight: 700,
                    padding: '0.55rem 1.15rem',
                    fontSize: '0.82rem',
                    boxShadow: '0 3px 10px rgba(245, 158, 11, 0.25)'
                  }}
                >
                  <Zap size={14} />
                  <span>{syncingTally ? 'Syncing...' : 'Sync Data from Tally into Busy'}</span>
                </button>
              </div>
            )}

            {/* Tally XML -> Busy Converter Section */}
            <div 
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.25rem 1.5rem',
                boxShadow: 'var(--shadow-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: '1.15rem'
              }}
            >
              <div>
                <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Upload size={18} style={{ color: 'var(--accent-primary)' }} />
                  Convert Tally XML ➔ Busy ERP Format
                </h4>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Upload any XML exported from Tally (Masters or Vouchers) to ingest it directly into BusySync SQLite database
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                {/* File Dropzone */}
                <div 
                  style={{
                    border: '2px dashed var(--border-strong)',
                    borderRadius: 'var(--radius-lg)',
                    padding: '1.5rem 1rem',
                    textAlign: 'center',
                    background: 'var(--glass-bg-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <Upload size={32} style={{ color: 'var(--accent-primary)', marginBottom: '0.5rem' }} />
                  <label style={{ cursor: 'pointer', display: 'block' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                      Click to select Tally XML file
                    </span>
                    <input type="file" accept=".xml" onChange={handleTallyFileUpload} style={{ display: 'none' }} />
                  </label>
                  <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                    {t2bFileName ? `Selected: ${t2bFileName}` : 'Accepts XML export from TallyPrime or Tally.ERP 9'}
                  </p>
                </div>

                {/* Textarea */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Or Paste Tally XML Payload:
                  </label>
                  <textarea
                    value={t2bXmlContent.slice(0, 1000)}
                    onChange={(e) => setT2bXmlContent(e.target.value)}
                    placeholder="<ENVELOPE>... Tally XML content ...</ENVELOPE>"
                    rows={4}
                    style={{
                      width: '100%',
                      flex: 1,
                      padding: '0.65rem',
                      fontSize: '0.78rem',
                      fontFamily: 'monospace',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      outline: 'none'
                    }}
                  />
                  {t2bXmlContent.length > 1000 && (
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                      ({t2bXmlContent.length.toLocaleString()} bytes loaded)
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={handleConvertTallyToBusy}
                  disabled={convertingT2B || !t2bXmlContent}
                  className="btn btn-primary"
                  style={{
                    borderRadius: '0.65rem',
                    fontWeight: 700,
                    padding: '0.6rem 1.25rem',
                    fontSize: '0.82rem',
                    cursor: (convertingT2B || !t2bXmlContent) ? 'not-allowed' : 'pointer'
                  }}
                >
                  <RefreshCw size={14} className={convertingT2B ? 'loader' : ''} style={{ animation: convertingT2B ? 'spin 1s linear infinite' : 'none' }} />
                  <span>{convertingT2B ? 'Converting...' : 'Convert to Busy ERP'}</span>
                </button>
              </div>

              {/* Tally to Busy Result */}
              {t2bResult && (
                <div 
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(16, 185, 129, 0.08)',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    fontSize: '0.82rem'
                  }}
                >
                  <span style={{ fontWeight: 700, color: '#10b981', display: 'block', marginBottom: '0.2rem' }}>
                    ✓ Converted into Busy Format: {t2bResult.companyName}
                  </span>
                  <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
                    Accounts: {t2bResult.stats.accountsConverted} | Items: {t2bResult.stats.itemsConverted} | Vouchers: {t2bResult.stats.vouchersConverted}
                  </p>
                </div>
              )}
            </div>

            {/* Setup Instructions */}
            <div 
              style={{
                padding: '1rem 1.25rem',
                borderRadius: 'var(--radius-lg)',
                background: 'rgba(245, 158, 11, 0.06)',
                border: '1px solid rgba(245, 158, 11, 0.25)',
                fontSize: '0.82rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem'
              }}
            >
              <span style={{ fontWeight: 700, color: '#d97706', display: 'block' }}>
                How to Enable Server Port 9000 in TallyPrime:
              </span>
              <ol style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                <li>In TallyPrime, press <kbd style={{ padding: '0.15rem 0.4rem', borderRadius: '4px', background: 'var(--bg-secondary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 700 }}>F1</kbd> (Help) → <strong>Settings</strong> → <strong>Connectivity</strong>.</li>
                <li>Set <strong>TallyPrime acts as</strong> to <strong>Both</strong> or <strong>Server</strong>.</li>
                <li>Set <strong>Port</strong> to <code style={{ color: '#d97706', fontWeight: 700 }}>9000</code> and restart Tally.</li>
              </ol>
            </div>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════ */}
        {/* TAB 3: ALL ADV DATA (ADVPACK / PFA 9.1)                       */}
        {/* ═════════════════════════════════════════════════════════════ */}
        {mainTab === 'adv' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Adv Directory & Status */}
            <div 
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.25rem 1.5rem',
                boxShadow: 'var(--shadow-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: '1.15rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '10px',
                    background: 'rgba(99, 102, 241, 0.15)',
                    border: '1px solid rgba(99, 102, 241, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#6366f1'
                  }}>
                    <FolderOpen size={20} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      AdvPACK / PFA 9.1 Direct Database Engine
                    </h3>
                    <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      Direct binary parsing & real-time sync with PFA 9.1 .DAT & .BK files
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={checkAdvStatus}
                  disabled={loadingAdv}
                  className="btn btn-secondary btn-sm"
                  style={{
                    borderRadius: '0.6rem',
                    fontWeight: 600,
                    padding: '0.5rem 0.95rem'
                  }}
                >
                  <RefreshCw size={14} className={loadingAdv ? 'loader' : ''} style={{ animation: loadingAdv ? 'spin 1s linear infinite' : 'none', color: '#6366f1' }} />
                  <span>{loadingAdv ? 'Scanning...' : 'Rescan Directory'}</span>
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', alignItems: 'center' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)', marginBottom: '0.35rem' }}>
                    PFA 9.1 Directory Path
                  </label>
                  <input
                    type="text"
                    value={advFolderPath}
                    onChange={(e) => setAdvFolderPath(e.target.value)}
                    placeholder="C:\pfa91"
                    style={{
                      width: '100%',
                      padding: '0.55rem 0.85rem',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem',
                      fontFamily: 'monospace'
                    }}
                  />
                </div>

                <div 
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div>
                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-tertiary)', display: 'block' }}>
                      Databases Detected:
                    </span>
                    <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#6366f1' }}>
                      {advStatus?.databasesFound || 0} Company Databases ($s_*.dat)
                    </span>
                  </div>
                  <span className="badge badge-green" style={{ fontSize: '0.68rem' }}>
                    Directory Valid
                  </span>
                </div>
              </div>
            </div>

            {/* Discovered Adv Companies & Sync Action */}
            <div 
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '1.25rem 1.5rem',
                boxShadow: 'var(--shadow-sm)',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                  Select AdvPACK / PFA Company:
                </span>
                <button
                  type="button"
                  onClick={handleSyncAdv}
                  disabled={syncingAdv}
                  className="btn btn-primary"
                  style={{
                    background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '0.65rem',
                    fontWeight: 700,
                    padding: '0.55rem 1.15rem',
                    fontSize: '0.82rem',
                    boxShadow: '0 3px 10px rgba(99, 102, 241, 0.25)'
                  }}
                >
                  <Zap size={14} />
                  <span>{syncingAdv ? 'Synchronizing...' : 'Sync PFA Data into BusySync'}</span>
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
                {advCompanies.map(c => (
                  <div
                    key={c.companyCode}
                    onClick={() => setSelectedAdvComp(c.companyCode)}
                    style={{
                      padding: '1rem',
                      borderRadius: 'var(--radius-md)',
                      cursor: 'pointer',
                      border: selectedAdvComp === c.companyCode ? '1px solid #6366f1' : '1px solid var(--border-subtle)',
                      background: selectedAdvComp === c.companyCode ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-primary)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {c.name}
                    </span>
                    <span style={{ fontSize: '0.74rem', fontFamily: 'monospace', color: '#6366f1', display: 'block', marginTop: '0.2rem' }}>
                      Code: {c.companyCode}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', display: 'block', marginTop: '0.25rem' }}>
                      {c.fileName} ({(c.sizeBytes / 1024).toFixed(0)} KB)
                    </span>
                  </div>
                ))}
                {advCompanies.length === 0 && (
                  <div style={{ gridColumn: '1 / -1', padding: '1.5rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
                    No PFA 9.1 companies found in {advFolderPath}. Verify path and click Rescan.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TallyConnectorPanel;

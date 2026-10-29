/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  Building2, Folder, Smartphone, Check, Sparkles, RefreshCw, 
  ArrowRight, ArrowLeft, Upload, CheckCircle2, AlertCircle, HardDrive, 
  Search, ShieldCheck, X, FileText, MapPin, Tag, Layers, ChevronRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { INDUSTRY_PROFILES } from '../industries';
import { formatCompanyOptionLabel } from '../utils/softwareBadge';

const INDUSTRY_OPTIONS = [
  {
    code: 'AGRI',
    label: 'Agriculture & Crop Care',
    shortLabel: 'Agri / Krushak',
    icon: '🌾',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.4)',
    tagline: 'Seeds, Fertilizers, Pesticides, Sathi Integration & mFMS Subsidy IDs',
    defaultLic: {
      seedLicence: '',
      fertilizerLicence: '',
      insecticideLicence: '',
      mfmsIdRetail: ''
    }
  },
  {
    code: 'LIQUOR',
    label: 'Liquor Suite',
    shortLabel: 'Liquor',
    icon: '🏢',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.12)',
    border: 'rgba(59, 130, 246, 0.4)',
    tagline: 'State Excise (FL-2/CL-3), Bottle Sizes (750/375/180ml), Daily Stock Registers',
    defaultLic: {
      exciseLicence: '',
      exciseVendCode: '',
      fssaiLicence: ''
    }
  },
  {
    code: 'JEWELLERY',
    label: 'Jewellery, Gold & Bullion',
    shortLabel: 'Jewellery / Gold',
    icon: '💎',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.4)',
    tagline: '22K/24K Gold Rates, BIS Hallmarking UID, Wastage %, Making Charges',
    defaultLic: {
      bisHallmarkLicence: '',
      goldDealerRegistration: ''
    }
  },
  {
    code: 'HARDWARE',
    label: 'Hardware, Sanitary & Paints',
    shortLabel: 'Hardware / Paints',
    icon: '🔩',
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.12)',
    border: 'rgba(139, 92, 246, 0.4)',
    tagline: 'Dimension Matrices (Length x Width), Pipe/Sheet Weight Calculation, GST',
    defaultLic: {
      tradeLicence: '',
      fireNoc: ''
    }
  },
  {
    code: 'PHARMA',
    label: 'Pharma & Healthcare',
    shortLabel: 'Pharma / Medical',
    icon: '💊',
    color: '#06b6d4',
    bg: 'rgba(6, 182, 212, 0.12)',
    border: 'rgba(6, 182, 212, 0.4)',
    tagline: 'Batch Expiry Tracking, Drug Licences 20B/21B, Schedule H1 Registers',
    defaultLic: {
      drugLicence20B: '',
      drugLicence21B: '',
      fssaiPharma: ''
    }
  },
  {
    code: 'GENERAL',
    label: 'General Trading & Retail',
    shortLabel: 'Wholesale / Retail',
    icon: '🏬',
    color: '#ec4899',
    bg: 'rgba(236, 72, 153, 0.12)',
    border: 'rgba(236, 72, 153, 0.4)',
    tagline: 'Supermarket POS, Multi-Brand Wholesale, Universal GST Barcode Invoicing',
    defaultLic: {
      shopActLicence: '',
      fssaiGeneral: ''
    }
  }
];

const FirstTimeSetupWizard = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { user, token, selectedCompany, companies, refetchCompanies } = useAuth();
  
  const [step, setStep] = useState(1); // 1: Industry & Shop Profile, 2: Busy Data, 3: Licences & Finish
  const [activeCompanyId, setActiveCompanyId] = useState('');

  // Step 1: Industry & Shop Profile
  const [selectedIndustry, setSelectedIndustry] = useState('AGRI');
  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopGstin, setShopGstin] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [savingShop, setSavingShop] = useState(false);

  // Step 2: Auto-Detection
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [selectedPath, setSelectedPath] = useState('C:\\Busy Backup');
  const [selectedCompanyCode, setSelectedCompanyCode] = useState('COMP0001');
  const [isApplyingPath, setIsApplyingPath] = useState(false);

  // Step 3: Statutory Licences
  const [licenceInputs, setLicenceInputs] = useState({});
  const [isFinishing, setIsFinishing] = useState(false);

  // Step 1 Migration file upload
  const [isImporting, setIsImporting] = useState(false);

  const getAuthToken = () => {
    return token || localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
  };

  const getHeaders = (compId) => {
    const t = getAuthToken();
    const h = { 'Content-Type': 'application/json' };
    if (t) h['Authorization'] = `Bearer ${t}`;
    const targetComp = compId || activeCompanyId || selectedCompany?.id || selectedCompany?.companyCode;
    if (targetComp) {
      h['x-company-id'] = targetComp;
      h['x-company-code'] = targetComp;
    }
    return h;
  };

  // Sync activeCompanyId when selectedCompany changes
  useEffect(() => {
    if (selectedCompany?.id) {
      setActiveCompanyId(selectedCompany.id);
    } else if (companies && companies.length > 0 && !activeCompanyId) {
      setActiveCompanyId(companies[0].id);
    }
  }, [selectedCompany, companies]);

  useEffect(() => {
    if (isOpen) {
      fetchCurrentShopProfile();
    }
  }, [isOpen, activeCompanyId]);

  const fetchCurrentShopProfile = async () => {
    try {
      const compId = activeCompanyId || selectedCompany?.id;
      const url = compId 
        ? `/api/dashboards/settings/shop-profile?companyId=${encodeURIComponent(compId)}`
        : '/api/dashboards/settings/shop-profile';

      const res = await fetch(url, {
        headers: getHeaders(compId)
      });

      if (res.ok) {
        const data = await res.json();
        
        // Match active company object from list if available
        const currentCompObj = companies.find(c => c.id === compId || c.companyCode === compId) || selectedCompany;

        // Auto-fill shop details: prioritize company record or profile data
        const resolvedName = data.shopName || currentCompObj?.name || '';
        const resolvedPhone = data.shopPhone || '';
        const resolvedGstin = data.shopGstin || currentCompObj?.gstin || '';
        const resolvedAddress = data.shopAddress || currentCompObj?.address || '';
        const resolvedIndustry = data.activeIndustryCode || currentCompObj?.industryType || 'AGRI';

        setShopName(resolvedName);
        setShopPhone(resolvedPhone);
        setShopGstin(resolvedGstin);
        setShopAddress(resolvedAddress);
        setSelectedIndustry(resolvedIndustry);

        // Load existing industry licenses if available
        if (data.industryLicenses && data.industryLicenses[resolvedIndustry]) {
          const lics = {};
          const indLics = data.industryLicenses[resolvedIndustry].licenses || [];
          indLics.forEach(l => { if (l.id) lics[l.id] = l.value || ''; });
          setLicenceInputs(lics);
        }
      } else {
        // Fallback to selectedCompany in memory if API is unauthorized
        if (selectedCompany) {
          if (selectedCompany.name) setShopName(selectedCompany.name);
          if (selectedCompany.gstin) setShopGstin(selectedCompany.gstin);
          if (selectedCompany.address) setShopAddress(selectedCompany.address);
          if (selectedCompany.industryType) setSelectedIndustry(selectedCompany.industryType);
        }
      }
    } catch (err) {
      console.warn('[SetupWizard] Failed to fetch shop profile:', err.message);
    }
  };

  const handleSelectIndustry = (code) => {
    setSelectedIndustry(code);
    const indConfig = INDUSTRY_OPTIONS.find(i => i.code === code);
    if (indConfig) {
      setLicenceInputs(prev => ({
        ...indConfig.defaultLic,
        ...prev
      }));
    }
  };

  const handleScanBusyData = async () => {
    setIsScanning(true);
    setScanResult(null);
    try {
      const res = await fetch('/api/dashboards/settings/auto-detect-busy', {
        headers: getHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setScanResult(data);
        if (data.bestMatch) {
          setSelectedPath(data.bestMatch.folderPath);
          if (data.bestMatch.companies?.[0]) {
            const firstFound = data.bestMatch.companies[0];
            setSelectedCompanyCode(firstFound.companyCode);
            // If Shop Name was blank, pre-fill with discovered company name
            if (!shopName.trim() && firstFound.name) {
              setShopName(firstFound.name);
            }
          }
          toast.success(`Found BUSY ERP data on ${data.bestMatch.drive}!`);
        } else {
          toast('No default BUSY folder detected automatically. You can enter path manually.');
        }
      } else {
        toast.error('Could not scan system drives.');
      }
    } catch (err) {
      toast.error('Scan error: ' + err.message);
    } finally {
      setIsScanning(false);
    }
  };

  const handleApplyDetectedPath = async () => {
    if (!selectedPath) return;
    setIsApplyingPath(true);
    try {
      const res = await fetch('/api/dashboards/settings/auto-detect-busy/apply', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ folderPath: selectedPath, companyCode: selectedCompanyCode })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'BUSY data directory linked successfully!');
        setStep(3);
      } else {
        toast.error(data.error || 'Failed to apply data path');
      }
    } catch (err) {
      toast.error('Error: ' + err.message);
    } finally {
      setIsApplyingPath(false);
    }
  };

  const handleSaveShopStep = async () => {
    if (!shopName.trim()) {
      toast.error('Please enter your Shop Name or Business Title');
      return;
    }
    setSavingShop(true);
    try {
      const compId = activeCompanyId || selectedCompany?.id;
      const res = await fetch('/api/dashboards/settings/shop-profile', {
        method: 'POST',
        headers: getHeaders(compId),
        body: JSON.stringify({ 
          companyId: compId,
          shopName, 
          shopPhone, 
          shopGstin,
          shopAddress,
          activeIndustryCode: selectedIndustry
        })
      });
      if (res.ok) {
        toast.success('Business profile & industry saved!');
        setStep(2);
        // Auto-trigger scan on entering step 2
        handleScanBusyData();
      } else {
        toast.error('Could not save business details');
      }
    } catch (err) {
      toast.error('Failed to save shop info: ' + err.message);
    } finally {
      setSavingShop(false);
    }
  };

  const handleSaveFinalLicencesAndFinish = async () => {
    setIsFinishing(true);
    try {
      const compId = activeCompanyId || selectedCompany?.id;

      // Structure statutory licenses format
      const industryLicensesPayload = {
        [selectedIndustry]: {
          licenses: Object.entries(licenceInputs).map(([k, v]) => ({
            id: k,
            value: v,
            show: true
          }))
        },
        activeIndustry: selectedIndustry
      };

      await fetch('/api/dashboards/settings/shop-profile', {
        method: 'POST',
        headers: getHeaders(compId),
        body: JSON.stringify({
          companyId: compId,
          shopName,
          shopPhone,
          shopGstin,
          shopAddress,
          activeIndustryCode: selectedIndustry,
          industryLicenses: industryLicensesPayload
        })
      });

      if (typeof refetchCompanies === 'function') {
        await refetchCompanies().catch(() => {});
      }

      localStorage.setItem('busysync_onboarding_completed', 'true');
      toast.success('🎉 Welcome to BusySync! Setup complete.');
      onClose();
    } catch (err) {
      toast.error('Setup error: ' + err.message);
    } finally {
      setIsFinishing(false);
    }
  };

  const handleImportMigrationFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const res = await fetch('/api/dashboards/settings/migration/import', {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({ packageData: ev.target.result })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          toast.success(data.message);
          await fetchCurrentShopProfile();
          setStep(2);
        } else {
          toast.error(data.error || 'Failed to import migration package');
        }
      } catch (err) {
        toast.error('Import error: ' + err.message);
      } finally {
        setIsImporting(false);
      }
    };
    reader.readAsText(file);
  };

  if (!isOpen) return null;

  const currentIndConfig = INDUSTRY_OPTIONS.find(i => i.code === selectedIndustry) || INDUSTRY_OPTIONS[0];

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.82)',
      backdropFilter: 'blur(12px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 10000,
      padding: '1rem',
      animation: 'fadeIn 0.25s ease-out'
    }}>
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-strong)',
        borderRadius: '1.25rem',
        width: '100%',
        maxWidth: '720px',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.85)',
        overflow: 'hidden',
        color: 'var(--text-primary)'
      }}>
        {/* Header */}
        <div style={{
          padding: '1.25rem 1.75rem',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.14) 0%, rgba(37, 99, 235, 0.05) 100%)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '0.85rem',
              background: 'linear-gradient(135deg, var(--accent-primary) 0%, #1d4ed8 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 14px rgba(59, 130, 246, 0.4)'
            }}>
              <Sparkles size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  BusySync Quick Setup Wizard
                </h2>
                <span style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  padding: '0.15rem 0.5rem',
                  borderRadius: '1rem',
                  background: currentIndConfig.bg,
                  color: currentIndConfig.color,
                  border: `1px solid ${currentIndConfig.border}`
                }}>
                  {currentIndConfig.icon} {currentIndConfig.shortLabel}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                Step {step} of 3: {step === 1 ? 'Choose Industry & Business Branding' : step === 2 ? 'BUSY Data Discovery' : 'Statutory Licences & Finish'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-tertiary)',
              cursor: 'pointer',
              padding: '0.4rem',
              borderRadius: '0.4rem'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Step Progress Indicators */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-primary)' }}>
          {[
            { num: 1, label: '1. Industry & Branding' },
            { num: 2, label: '2. BUSY ERP Data' },
            { num: 3, label: '3. Licences & Launch' }
          ].map(s => (
            <div
              key={s.num}
              style={{
                flex: 1,
                padding: '0.75rem 0.5rem',
                textAlign: 'center',
                fontSize: '0.78rem',
                fontWeight: step === s.num ? 700 : 500,
                color: step === s.num ? 'var(--accent-primary)' : (step > s.num ? '#10b981' : 'var(--text-tertiary)'),
                borderBottom: step === s.num ? '2.5px solid var(--accent-primary)' : '2.5px solid transparent',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                background: step === s.num ? 'rgba(59, 130, 246, 0.05)' : 'transparent'
              }}
            >
              {step > s.num ? <CheckCircle2 size={14} color="#10b981" /> : null}
              <span>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Wizard Body */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* ── STEP 1: INDUSTRY & BUSINESS BRANDING ── */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Optional migration import banner */}
              <div style={{
                background: 'rgba(59, 130, 246, 0.07)',
                border: '1px solid rgba(59, 130, 246, 0.22)',
                borderRadius: '0.75rem',
                padding: '0.75rem 1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.5rem'
              }}>
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    📦 Moving from another computer?
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                    Import an existing .busysync backup package to restore everything instantly.
                  </div>
                </div>
                <label style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.5rem',
                  padding: '0.4rem 0.8rem',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  color: 'var(--text-primary)'
                }}>
                  <Upload size={13} />
                  <span>{isImporting ? 'Importing…' : 'Import Package'}</span>
                  <input type="file" accept=".busysync,.json" onChange={handleImportMigrationFile} style={{ display: 'none' }} />
                </label>
              </div>

              {/* Company Selector if multiple companies exist */}
              {companies && companies.length > 1 && (
                <div style={{
                  padding: '0.75rem 1rem',
                  borderRadius: '0.75rem',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Building2 size={16} color="var(--accent-primary)" />
                    <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>Active Company:</span>
                  </div>
                  <select
                    value={activeCompanyId}
                    onChange={(e) => setActiveCompanyId(e.target.value)}
                    style={{
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      padding: '0.4rem 0.75rem',
                      borderRadius: '0.5rem',
                      fontSize: '0.82rem',
                      fontWeight: 600
                    }}
                  >
                    {companies.map(c => (
                      <option key={c.id} value={c.id}>
                        {formatCompanyOptionLabel(c)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 1. SELECT INDUSTRY VERTICAL */}
              {selectedCompany?.industryType === 'LIQUOR' || selectedIndustry === 'LIQUOR' ? (
                <div style={{
                  padding: '0.9rem 1.15rem',
                  borderRadius: '0.75rem',
                  background: 'rgba(59, 130, 246, 0.08)',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontSize: '1.6rem' }}>🍾</span>
                    <div>
                      <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        Liquor Suite Vertical Configured
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        State Excise (FL-2/CL-3), Bottle Sizes (750/375/180ml), SCM Offtake &amp; Brand Master
                      </div>
                    </div>
                  </div>
                  <span className="badge badge-primary" style={{ fontSize: '0.72rem', fontWeight: 800 }}>
                    Active Suite
                  </span>
                </div>
              ) : (
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                    <Layers size={15} color="var(--accent-primary)" />
                    <span>Select Your Business Industry Vertical</span>
                  </label>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '0.65rem'
                  }}>
                    {INDUSTRY_OPTIONS.map(ind => {
                      const isSelected = selectedIndustry === ind.code;
                      return (
                        <div
                          key={ind.code}
                          onClick={() => handleSelectIndustry(ind.code)}
                          style={{
                            padding: '0.85rem',
                            borderRadius: '0.75rem',
                            background: isSelected ? ind.bg : 'var(--bg-primary)',
                            border: isSelected ? `2px solid ${ind.color}` : '1px solid var(--border-subtle)',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.35rem',
                            transition: 'all 0.18s ease',
                            boxShadow: isSelected ? `0 4px 14px ${ind.border}` : 'none',
                            position: 'relative'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: '1.4rem' }}>{ind.icon}</span>
                            {isSelected && (
                              <div style={{
                                width: '18px',
                                height: '18px',
                                borderRadius: '50%',
                                background: ind.color,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#fff'
                              }}>
                                <Check size={11} strokeWidth={3} />
                              </div>
                            )}
                          </div>
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: isSelected ? ind.color : 'var(--text-primary)' }}>
                            {ind.label}
                          </div>
                          <div style={{ fontSize: '0.71rem', color: 'var(--text-tertiary)', lineHeight: 1.35 }}>
                            {ind.tagline}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. BUSINESS DETAILS */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                    <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      Shop / Business Name <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    {selectedCompany?.name && shopName !== selectedCompany.name && (
                      <button
                        type="button"
                        onClick={() => setShopName(selectedCompany.name)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--accent-primary)',
                          fontSize: '0.74rem',
                          cursor: 'pointer',
                          padding: 0
                        }}
                      >
                        Use "{selectedCompany.name}"
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="e.g. Krushak Agro Traders / City Wine Shop"
                    style={{
                      width: '100%',
                      padding: '0.7rem 0.85rem',
                      borderRadius: '0.65rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.88rem',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                      Contact Mobile (WhatsApp)
                    </label>
                    <input
                      type="text"
                      value={shopPhone}
                      onChange={(e) => setShopPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                      style={{
                        width: '100%',
                        padding: '0.7rem 0.85rem',
                        borderRadius: '0.65rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.88rem',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                      GSTIN Number (Optional)
                    </label>
                    <input
                      type="text"
                      value={shopGstin}
                      onChange={(e) => setShopGstin(e.target.value.toUpperCase())}
                      placeholder="e.g. 27BETPM1437B1ZI"
                      style={{
                        width: '100%',
                        padding: '0.7rem 0.85rem',
                        borderRadius: '0.65rem',
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontSize: '0.88rem',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                    Shop / Billing Address (Optional)
                  </label>
                  <input
                    type="text"
                    value={shopAddress}
                    onChange={(e) => setShopAddress(e.target.value)}
                    placeholder="e.g. Main Road, Near Market Yard, Dist-Nagpur"
                    style={{
                      width: '100%',
                      padding: '0.7rem 0.85rem',
                      borderRadius: '0.65rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)',
                      fontSize: '0.88rem',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

            </div>
          )}

          {/* ── STEP 2: BUSY DATA DISCOVERY ── */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Automatic BUSY ERP Database Scanner
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                    Scans drives C:, D:, E: to locate accounting databases (.BDS files).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleScanBusyData}
                  disabled={isScanning}
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-primary) 0%, #1d4ed8 100%)',
                    border: 'none',
                    borderRadius: '0.6rem',
                    padding: '0.5rem 0.95rem',
                    color: '#ffffff',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    boxShadow: '0 4px 12px rgba(59, 130, 246, 0.35)'
                  }}
                >
                  <Search size={14} className={isScanning ? 'spinning' : ''} />
                  <span>{isScanning ? 'Scanning Drives…' : 'Scan Drives'}</span>
                </button>
              </div>

              {/* Detected candidates list */}
              {scanResult?.candidates?.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '200px', overflowY: 'auto' }}>
                  {scanResult.candidates.map((c, i) => (
                    <div
                      key={i}
                      onClick={() => {
                        setSelectedPath(c.folderPath);
                        if (c.companies?.[0]) {
                          setSelectedCompanyCode(c.companies[0].companyCode);
                          if (!shopName.trim() && c.companies[0].name) {
                            setShopName(c.companies[0].name);
                          }
                        }
                      }}
                      style={{
                        padding: '0.85rem',
                        borderRadius: '0.75rem',
                        background: selectedPath === c.folderPath ? 'rgba(59, 130, 246, 0.15)' : 'var(--bg-primary)',
                        border: selectedPath === c.folderPath ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <HardDrive size={20} color={selectedPath === c.folderPath ? 'var(--accent-primary)' : 'var(--text-tertiary)'} />
                        <div>
                          <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {c.folderPath}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)', marginTop: '0.1rem' }}>
                            {c.totalBdsFiles} BDS Databases ({c.companies?.map(co => `${co.companyCode} - ${co.name || 'Company'}`).join(', ') || 'COMP0001'})
                          </div>
                        </div>
                      </div>
                      {selectedPath === c.folderPath && (
                        <CheckCircle2 size={18} color="var(--accent-primary)" />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '1.25rem', background: 'var(--bg-primary)', borderRadius: '0.75rem', border: '1px dashed var(--border-subtle)', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                    {isScanning ? 'Scanning system drives for BUSY databases…' : 'Click "Scan Drives" above or verify the path below.'}
                  </span>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Selected BUSY Data Directory
                </label>
                <input
                  type="text"
                  value={selectedPath}
                  onChange={(e) => setSelectedPath(e.target.value)}
                  placeholder="e.g. C:\Busy Backup or D:\BUSYDATA"
                  style={{
                    width: '100%',
                    padding: '0.7rem 0.85rem',
                    borderRadius: '0.65rem',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.88rem',
                    boxSizing: 'border-box'
                  }}
                />
              </div>
            </div>
          )}

          {/* ── STEP 3: STATUTORY LICENCES & LAUNCH ── */}
          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              <div style={{
                background: currentIndConfig.bg,
                border: `1px solid ${currentIndConfig.border}`,
                borderRadius: '0.85rem',
                padding: '0.85rem 1.1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem'
              }}>
                <span style={{ fontSize: '1.8rem' }}>{currentIndConfig.icon}</span>
                <div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: currentIndConfig.color }}>
                    {currentIndConfig.label} Statutory Configuration
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    Fill in your industry-specific statutory licensing numbers for automated PDF invoices and reports.
                  </div>
                </div>
              </div>

              {/* Dynamic Industry Licences Inputs */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                {selectedIndustry === 'AGRI' && (
                  <>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Seed Licence No.
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.seedLicence || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, seedLicence: e.target.value }))}
                        placeholder="e.g. LCSD0620221352GON"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Fertilizer Licence No.
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.fertilizerLicence || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, fertilizerLicence: e.target.value }))}
                        placeholder="e.g. LCFRD1120221551GON"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Insecticide / Pesticide Licence
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.insecticideLicence || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, insecticideLicence: e.target.value }))}
                        placeholder="e.g. LCID1120221510GON"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        mFMS Subsidy ID (Retail)
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.mfmsIdRetail || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, mfmsIdRetail: e.target.value }))}
                        placeholder="e.g. 478353"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                  </>
                )}

                {selectedIndustry === 'LIQUOR' && (
                  <>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        State Excise Licence No.
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.exciseLicence || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, exciseLicence: e.target.value }))}
                        placeholder="e.g. FL-2/MH/2024/0981"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Excise Vend / Depot Code
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.exciseVendCode || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, exciseVendCode: e.target.value }))}
                        placeholder="e.g. VEND-PUN-0842"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        FSSAI Food Safety Licence
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.fssaiLicence || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, fssaiLicence: e.target.value }))}
                        placeholder="e.g. 11521045000123"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                  </>
                )}

                {selectedIndustry === 'JEWELLERY' && (
                  <>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        BIS Hallmarking Center / UID No.
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.bisHallmarkLicence || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, bisHallmarkLicence: e.target.value }))}
                        placeholder="e.g. HM-MH-0842-BIS"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Bullion Dealer Registration
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.goldDealerRegistration || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, goldDealerRegistration: e.target.value }))}
                        placeholder="e.g. IBJA-REG-4401"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                  </>
                )}

                {selectedIndustry === 'HARDWARE' && (
                  <>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Municipal Trade Licence No.
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.tradeLicence || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, tradeLicence: e.target.value }))}
                        placeholder="e.g. TRD-NGP-2024-88"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Fire Safety / Warehouse NOC
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.fireNoc || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, fireNoc: e.target.value }))}
                        placeholder="e.g. FIRE-NOC-770"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                  </>
                )}

                {selectedIndustry === 'PHARMA' && (
                  <>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Drug Licence No. 20-B
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.drugLicence20B || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, drugLicence20B: e.target.value }))}
                        placeholder="e.g. 20B/MH-NZ-12345"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Drug Licence No. 21-B
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.drugLicence21B || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, drugLicence21B: e.target.value }))}
                        placeholder="e.g. 21B/MH-NZ-67890"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                  </>
                )}

                {selectedIndustry === 'GENERAL' && (
                  <>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        Shop &amp; Establishment Act Reg No.
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.shopActLicence || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, shopActLicence: e.target.value }))}
                        placeholder="e.g. GUMASTA-2024-998"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                        FSSAI Trading Licence
                      </label>
                      <input
                        type="text"
                        value={licenceInputs.fssaiGeneral || ''}
                        onChange={(e) => setLicenceInputs(p => ({ ...p, fssaiGeneral: e.target.value }))}
                        placeholder="e.g. 11522001000999"
                        style={{ width: '100%', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', fontSize: '0.84rem', boxSizing: 'border-box' }}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Summary overview */}
              <div style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '0.85rem',
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Selected Industry:</span>
                  <strong style={{ color: currentIndConfig.color }}>{currentIndConfig.icon} {currentIndConfig.label}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Shop / Business Title:</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{shopName || 'Not Specified'}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>WhatsApp Contact:</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{shopPhone || 'Not Specified'}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>GSTIN:</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{shopGstin || 'Unregistered / None'}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>BUSY Data Path:</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{selectedPath}</strong>
                </div>
              </div>

            </div>
          )}

        </div>

        {/* Wizard Footer Navigation */}
        <div style={{
          padding: '1rem 1.75rem',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-elevated)'
        }}>
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep(p => p - 1)}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                borderRadius: '0.6rem',
                padding: '0.55rem 1.1rem',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <ArrowLeft size={14} />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          {step === 1 && (
            <button
              type="button"
              onClick={handleSaveShopStep}
              disabled={savingShop}
              style={{
                background: 'linear-gradient(135deg, var(--accent-primary) 0%, #1d4ed8 100%)',
                border: 'none',
                color: '#ffffff',
                borderRadius: '0.6rem',
                padding: '0.6rem 1.35rem',
                fontSize: '0.86rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                boxShadow: '0 4px 14px rgba(59, 130, 246, 0.4)'
              }}
            >
              <span>{savingShop ? 'Saving…' : 'Next: Detect BUSY Data'}</span>
              <ArrowRight size={15} />
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              onClick={handleApplyDetectedPath}
              disabled={isApplyingPath}
              style={{
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                color: '#ffffff',
                borderRadius: '0.6rem',
                padding: '0.6rem 1.35rem',
                fontSize: '0.86rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)'
              }}
            >
              <span>{isApplyingPath ? 'Connecting…' : 'Connect & Next'}</span>
              <ArrowRight size={15} />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={handleSaveFinalLicencesAndFinish}
              disabled={isFinishing}
              style={{
                background: 'linear-gradient(135deg, var(--accent-primary) 0%, #1d4ed8 100%)',
                border: 'none',
                color: '#ffffff',
                borderRadius: '0.6rem',
                padding: '0.65rem 1.6rem',
                fontSize: '0.9rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                boxShadow: '0 4px 18px rgba(59, 130, 246, 0.45)'
              }}
            >
              <span>{isFinishing ? 'Finalizing Setup…' : 'Finish & Launch Dashboard'}</span>
              <Check size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default FirstTimeSetupWizard;

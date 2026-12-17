/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { io } from 'socket.io-client';
import {
  Building2, Folder, Smartphone, Check, Sparkles, RefreshCw,
  ArrowRight, ArrowLeft, Upload, CheckCircle2, AlertCircle, HardDrive,
  Search, ShieldCheck, X, KeyRound, QrCode, Send, ChevronDown, ChevronRight, Server, ExternalLink
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const INDUSTRY_OPTIONS = [
  {
    code: 'AGRI',
    label: 'Agriculture & Crop Care',
    shortLabel: 'Agri Inputs',
    icon: '🌾',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.4)',
    tagline: 'Seeds, Fertilizers, Pesticides, Sathi Integration & mFMS Subsidy IDs',
    licences: [
      { id: 'seedLicence', label: 'Seed Licence No.' },
      { id: 'fertilizerLicence', label: 'Fertilizer Licence No.' },
      { id: 'insecticideLicence', label: 'Pesticide / Insecticide Licence' },
      { id: 'mfmsIdRetail', label: 'mFMS Retail / Wholesale ID' }
    ]
  },
  {
    code: 'LIQUOR',
    label: 'Liquor Suite',
    shortLabel: 'Liquor',
    icon: '🍾',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.12)',
    border: 'rgba(59, 130, 246, 0.4)',
    tagline: 'State Excise (FL-2/CL-3), Bottle Sizes (750/375/180ml), Daily Stock Registers',
    licences: [
      { id: 'exciseLicence', label: 'Excise Licence No.' },
      { id: 'exciseVendCode', label: 'Vend / Shop Code' },
      { id: 'fssaiLicence', label: 'FSSAI Licence No.' }
    ]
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
    licences: [
      { id: 'bisHallmarkLicence', label: 'BIS Hallmark Licence' },
      { id: 'goldDealerRegistration', label: 'Bullion Dealer Reg. No.' }
    ]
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
    licences: [
      { id: 'tradeLicence', label: 'Municipal Trade Licence' },
      { id: 'fireNoc', label: 'Fire / Safety NOC' }
    ]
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
    licences: [
      { id: 'drugLicence20B', label: 'Drug Licence Form 20B' },
      { id: 'drugLicence21B', label: 'Drug Licence Form 21B' },
      { id: 'fssaiPharma', label: 'FSSAI / Nutraceutical ID' }
    ]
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
    licences: [
      { id: 'shopActLicence', label: 'Shop & Establishment Reg.' },
      { id: 'fssaiGeneral', label: 'FSSAI Registration No.' }
    ]
  }
];

const SOFTWARE_LABELS = {
  BUSY: { name: 'Busy Accounting ERP', hint: 'C:\\BusyWin\\Data or D:\\BusyData', color: '#2563eb' },
  ADV: { name: 'AdvPACK / PFA 9.1', hint: 'C:\\pfa91', color: '#10b981' },
  TALLY: { name: 'TallyPrime / Tally.ERP 9', hint: 'C:\\Program Files\\TallyPrime\\Data', color: '#f59e0b' },
  MARG: { name: 'Marg ERP 9+', hint: 'C:\\MargERP\\Data', color: '#8b5cf6' },
  VYAPAR: { name: 'Vyapar Accounting', hint: 'C:\\Vyapar', color: '#ec4899' },
  MYBILLBOOK: { name: 'myBillBook', hint: 'C:\\mybillbook', color: '#06b6d4' }
};

const QrCanvas = ({ value, size = 190 }) => {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (!value || !canvasRef.current) return;
    import('qrcode')
      .then(QRCode => {
        QRCode.toCanvas(canvasRef.current, value, {
          width: size,
          margin: 2,
          color: { dark: '#000000', light: '#ffffff' }
        }).catch(() => {});
      })
      .catch(() => {});
  }, [value, size]);
  return <canvas ref={canvasRef} width={size} height={size} style={{ display: 'block', borderRadius: '8px' }} />;
};

const fmtCurrency = (v) =>
  `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}`;

const FirstTimeSetupWizard = ({ isOpen, onClose, initialStep = 1, onCompleted }) => {
  const { token, selectedCompany, companies, refetchCompanies, selectCompany } = useAuth();

  const [step, setStep] = useState(initialStep || 1); // 1: ERP Link & Sync, 2: Auto-Filled Branding & Industry, 3: WhatsApp QR & Test
  const [activeCompanyId, setActiveCompanyId] = useState('');

  // Step 1: Pre-Flight + Unified ERP Scan & Sync
  const [preflight, setPreflight] = useState(null);
  const [preflightLoading, setPreflightLoading] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [discoveredCompanies, setDiscoveredCompanies] = useState([]);
  const [selectedSoftware, setSelectedSoftware] = useState('BUSY');
  const [selectedPath, setSelectedPath] = useState('');
  const [selectedCompanyCode, setSelectedCompanyCode] = useState('');
  const [busyPassword, setBusyPassword] = useState('');
  const [isSyncingErp, setIsSyncingErp] = useState(false);
  const [syncProgress, setSyncProgress] = useState({ pct: 0, message: '' });
  const [syncProof, setSyncProof] = useState(null);
  const [isImporting, setIsImporting] = useState(false);

  // Step 2: Industry & Shop Branding (auto-filled from Step 1 sync)
  const [selectedIndustry, setSelectedIndustry] = useState('AGRI');
  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopGstin, setShopGstin] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [showLicences, setShowLicences] = useState(false);
  const [licenceInputs, setLicenceInputs] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);

  // Step 3: WhatsApp QR Pairing & Test Message
  const [waStatus, setWaStatus] = useState({ status: 'INITIALIZING', qr: null, qrDataUrl: null });
  const [waRefreshing, setWaRefreshing] = useState(false);
  const [pairingPhone, setPairingPhone] = useState('');
  const [pairingCode, setPairingCode] = useState('');
  const [requestingPairing, setRequestingPairing] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [testSentOk, setTestSentOk] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  useEffect(() => {
    if (isOpen && initialStep) {
      setStep(initialStep);
    }
  }, [isOpen, initialStep]);

  const getHeaders = (compId) => {
    const t = token || localStorage.getItem('busysync_token') || localStorage.getItem('token') || '';
    const h = { 'Content-Type': 'application/json' };
    if (t) h['Authorization'] = `Bearer ${t}`;
    const targetComp = compId || activeCompanyId || selectedCompany?.id || selectedCompany?.companyCode;
    if (targetComp) {
      h['x-company-id'] = targetComp;
      h['x-company-code'] = targetComp;
    }
    return h;
  };

  useEffect(() => {
    if (selectedCompany?.id) {
      setActiveCompanyId(selectedCompany.id);
    } else if (companies?.length > 0 && !activeCompanyId) {
      setActiveCompanyId(companies[0].id);
    }
  }, [selectedCompany, companies]);

  const fetchPreflight = async (force = false) => {
    setPreflightLoading(true);
    try {
      const r = await fetch(`/api/system/preflight-check${force ? '?refresh=1' : ''}`, { headers: getHeaders() });
      if (r.ok) {
        const j = await r.json();
        setPreflight(j);
      }
    } catch (_) {}
    finally {
      setPreflightLoading(false);
    }
  };

  const scanAllSoftwares = async () => {
    setIsScanning(true);
    try {
      const res = await fetch('/api/dashboards/settings/onboarding-scan', {
        method: 'POST',
        headers: getHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const list = Array.isArray(data.companies) ? data.companies : [];
        setDiscoveredCompanies(list);
        if (list.length > 0) {
          const first = list[0];
          setSelectedSoftware(first.software || 'BUSY');
          setSelectedPath(first.path ? (first.software === 'BUSY' ? first.path.replace(/[\\/]+[^\\/]+$/, '') : first.path) : (data.directories?.[first.software?.toLowerCase()]?.path || ''));
          setSelectedCompanyCode(first.companyCode || '');
          toast.success(`Detected ${list.length} ERP company database(s)!`);
        } else {
          // Set default detected directory if directory exists even without scan results
          const busyDir = data.directories?.busy?.exists ? data.directories.busy.path : '';
          const advDir = data.directories?.adv?.exists ? data.directories.adv.path : '';
          if (advDir) {
            setSelectedSoftware('ADV');
            setSelectedPath(advDir);
          } else if (busyDir) {
            setSelectedSoftware('BUSY');
            setSelectedPath(busyDir);
          }
        }
      }
    } catch (err) {
      toast.error('ERP scan failed: ' + err.message);
    } finally {
      setIsScanning(false);
    }
  };

  const fetchCurrentShopProfile = async (overrideCompId) => {
    try {
      const compId = overrideCompId || activeCompanyId || selectedCompany?.id;
      const url = compId
        ? `/api/dashboards/settings/shop-profile?companyId=${encodeURIComponent(compId)}`
        : '/api/dashboards/settings/shop-profile';
      const res = await fetch(url, { headers: getHeaders(compId) });
      if (res.ok) {
        const data = await res.json();
        const currentCompObj = companies?.find(c => c.id === compId || c.companyCode === compId) || selectedCompany;
        if (!shopName) setShopName(data.shopName || currentCompObj?.name || '');
        if (!shopPhone) {
          const ph = data.shopPhone || currentCompObj?.phone || '';
          setShopPhone(ph);
          if (ph && !testPhone) setTestPhone(ph);
        }
        if (!shopGstin) setShopGstin(data.shopGstin || currentCompObj?.gstin || '');
        if (!shopAddress) setShopAddress(data.shopAddress || currentCompObj?.address || '');
        setSelectedIndustry(data.activeIndustryCode || currentCompObj?.industryType || 'AGRI');
      }
    } catch (_) {}
  };

  useEffect(() => {
    if (!isOpen) return;
    fetchPreflight(false);
    scanAllSoftwares();
    fetchCurrentShopProfile();
  }, [isOpen]);

  // Listen to live sync progress events while syncing Step 1
  useEffect(() => {
    if (!isOpen || !isSyncingErp) return;
    const sock = io('');
    const handleProg = (payload) => {
      if (payload && typeof payload.progress === 'number') {
        setSyncProgress({ pct: Math.min(98, payload.progress), message: payload.message || 'Synchronizing ERP data…' });
      }
    };
    sock.on('sync_progress', handleProg);
    sock.on('adv_sync_progress', handleProg);
    return () => {
      sock.off('sync_progress', handleProg);
      sock.off('adv_sync_progress', handleProg);
      sock.disconnect();
    };
  }, [isOpen, isSyncingErp]);

  // Poll WhatsApp status when user is on Step 3
  useEffect(() => {
    if (!isOpen || step !== 3) return;
    let active = true;
    const poll = async () => {
      try {
        const r = await fetch('/api/crm/whatsapp/status', { headers: getHeaders() });
        if (r.ok && active) {
          const j = await r.json();
          setWaStatus(j || { status: 'DISCONNECTED' });
        }
      } catch (_) {}
    };
    poll();
    const timer = setInterval(poll, waStatus?.status === 'CONNECTED' ? 6000 : 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isOpen, step, waStatus?.status]);

  if (!isOpen) return null;

  const handleSelectDiscovered = (comp) => {
    const sw = comp.software || 'BUSY';
    setSelectedSoftware(sw);
    setSelectedCompanyCode(comp.companyCode || '');
    const dir = sw === 'BUSY' && comp.path
      ? comp.path.replace(/[\\/]+[^\\/]+$/, '')
      : (comp.path || '');
    setSelectedPath(dir);
    if (comp.name) setShopName(comp.name);
    if (comp.gstin) setShopGstin(comp.gstin);
    if (comp.address) setShopAddress(comp.address);
  };

  const handleRunErpSync = async () => {
    if (selectedSoftware !== 'TALLY' && !selectedPath.trim()) {
      toast.error('Please enter or select your ERP data folder path');
      return;
    }
    setIsSyncingErp(true);
    setSyncProgress({ pct: 12, message: `Connecting to ${SOFTWARE_LABELS[selectedSoftware]?.name || selectedSoftware}…` });
    try {
      const res = await fetch('/api/dashboards/settings/onboarding-sync', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          software: selectedSoftware,
          folderPath: selectedPath.trim(),
          companyCode: selectedCompanyCode.trim(),
          busyPassword: busyPassword || undefined
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Sync failed. Check folder path, ACE OLEDB driver, or Busy password.');
      }

      setSyncProgress({ pct: 100, message: 'Initial ERP sync complete!' });
      const proof = data.proof || {};
      setSyncProof(proof);

      // Auto-fill Step 2 with authoritative ERP metadata
      if (proof.companyId) setActiveCompanyId(proof.companyId);
      if (proof.companyName) setShopName(proof.companyName);
      if (proof.gstin) setShopGstin(proof.gstin);
      if (proof.address) setShopAddress(proof.address);
      if (proof.phone) {
        setShopPhone(proof.phone);
        setTestPhone(proof.phone);
      }

      if (data.company && typeof selectCompany === 'function') {
        selectCompany(data.company, data.company.financialYears?.[0] || null);
      }
      if (typeof refetchCompanies === 'function') {
        await refetchCompanies().catch(() => {});
      }

      toast.success(`Synced ${proof.companyName || 'ERP company'} (${(proof.vouchersCount || 0).toLocaleString('en-IN')} vouchers)!`);
    } catch (err) {
      toast.error(err.message);
      setSyncProgress({ pct: 0, message: '' });
    } finally {
      setIsSyncingErp(false);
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
          body: JSON.stringify({ fileContent: ev.target.result })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          toast.success(data.message || 'Settings backup restored!');
          fetchCurrentShopProfile();
        } else {
          toast.error(data.error || 'Invalid migration file');
        }
      } catch (err) {
        toast.error('Import error: ' + err.message);
      } finally {
        setIsImporting(false);
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleSaveProfileAndContinue = async () => {
    if (!shopName.trim()) {
      toast.error('Please enter your Business / Shop Name');
      return;
    }
    setSavingProfile(true);
    try {
      const compId = activeCompanyId || selectedCompany?.id;
      const industryLicensesPayload = Object.values(licenceInputs).some(v => String(v || '').trim())
        ? {
            [selectedIndustry]: {
              licenses: Object.entries(licenceInputs).map(([k, v]) => ({ id: k, value: v, show: true }))
            },
            activeIndustry: selectedIndustry
          }
        : undefined;

      const res = await fetch('/api/dashboards/settings/shop-profile', {
        method: 'POST',
        headers: getHeaders(compId),
        body: JSON.stringify({
          companyId: compId,
          shopName: shopName.trim(),
          shopPhone: shopPhone.trim(),
          shopGstin: shopGstin.trim().toUpperCase(),
          shopAddress: shopAddress.trim(),
          activeIndustryCode: selectedIndustry,
          ...(industryLicensesPayload ? { industryLicenses: industryLicensesPayload } : {})
        })
      });
      if (!res.ok) {
        throw new Error('Could not save business profile');
      }
      if (shopPhone.trim() && !testPhone) setTestPhone(shopPhone.trim());
      toast.success('Business profile saved!');
      setStep(3);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRefreshQr = async () => {
    setWaRefreshing(true);
    try {
      await fetch('/api/crm/whatsapp/refresh-qr', { method: 'POST', headers: getHeaders() });
      toast.success('Refreshing WhatsApp QR…');
    } catch (_) {
      toast.error('Failed to refresh QR');
    } finally {
      setWaRefreshing(false);
    }
  };

  const handleRequestPairingCode = async () => {
    const clean = pairingPhone.replace(/\D/g, '');
    if (clean.length < 10) {
      toast.error('Enter a 10-digit WhatsApp mobile number');
      return;
    }
    setRequestingPairing(true);
    try {
      const res = await fetch('/api/crm/whatsapp/pairing-code', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ phone: clean })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Could not generate pairing code');
      setPairingCode(json.code || json.pairingCode || '');
      toast.success('Enter the 8-digit code in WhatsApp -> Linked Devices');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRequestingPairing(false);
    }
  };

  const handleSendTestMessage = async () => {
    const clean = (testPhone || shopPhone || '').replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) {
      toast.error('Enter a valid 10-digit Indian mobile number');
      return;
    }
    setSendingTest(true);
    try {
      const res = await fetch('/api/crm/passbook/send-test', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          phone: clean,
          customMessage: `✅ *BusySync Setup Verified — ${shopName || 'Your Business'}*\n\nYour live ERP sync & WhatsApp Passbook gateway are active!\n👉 Check live customer passbook link:\n{{passbookLink}}`
        })
      });
      const json = await res.json();
      if (!res.ok || json.success === false) {
        throw new Error(json.error || json.dispatchError || 'Test message failed');
      }
      setTestSentOk(true);
      toast.success(`Test message sent to ${clean}!`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSendingTest(false);
    }
  };

  const handleFinishOnboarding = async () => {
    setIsFinishing(true);
    try {
      await fetch('/api/system/onboarding', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ wizardCompleted: true })
      }).catch(() => {});
      localStorage.setItem('busysync_onboarding_completed', 'true');
      window.__busysyncClearApiCache?.();
      if (typeof refetchCompanies === 'function') {
        await refetchCompanies().catch(() => {});
      }
      if (typeof onCompleted === 'function') {
        await onCompleted().catch(() => {});
      }
      toast.success('Setup complete! BusySync is ready.');
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setIsFinishing(false);
    }
  };

  const isWaConnected = waStatus?.status === 'CONNECTED';
  const activeIndustryObj = INDUSTRY_OPTIONS.find(i => i.code === selectedIndustry) || INDUSTRY_OPTIONS[0];

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(15, 23, 42, 0.78)',
      backdropFilter: 'blur(8px)',
      zIndex: 99999,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '1rem'
    }}>
      <div style={{
        width: '100%', maxWidth: '800px', maxHeight: '92vh',
        background: 'var(--bg-primary)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1.15rem',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden'
      }}>
        {/* Modal Header */}
        <div style={{
          padding: '1.1rem 1.5rem',
          background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.12), rgba(16, 185, 129, 0.08))',
          borderBottom: '1px solid var(--glass-border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: 38, height: 38, borderRadius: '0.75rem',
              background: 'linear-gradient(135deg, #2563eb, #10b981)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)'
            }}>
              <Sparkles size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                BusySync Quick Setup Wizard
              </h2>
              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                Step {step} of 3: {step === 1 ? 'Connect & Sync Accounting Software' : step === 2 ? 'Verify Profile & Industry Suite' : 'Pair WhatsApp & Send Test Message'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="Minimize to Getting Started Checklist"
            style={{
              background: 'transparent', border: 'none', color: 'var(--text-tertiary)',
              cursor: 'pointer', padding: '0.35rem', borderRadius: '0.4rem'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* 3-Step Indicator Bar */}
        <div style={{
          display: 'flex', background: 'var(--glass-bg-subtle)',
          borderBottom: '1px solid var(--glass-border)'
        }}>
          {[
            { num: 1, title: '1. Connect & Sync ERP', icon: HardDrive },
            { num: 2, title: '2. Business & Industry', icon: Building2 },
            { num: 3, title: '3. WhatsApp QR & Test', icon: QrCode }
          ].map(s => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              style={{
                flex: 1, padding: '0.7rem 0.75rem',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem',
                fontSize: '0.8rem', fontWeight: step === s.num ? 700 : 500,
                border: 'none', cursor: 'pointer',
                color: step === s.num ? 'var(--accent-primary)' : (step > s.num ? '#10b981' : 'var(--text-tertiary)'),
                borderBottom: step === s.num ? '2.5px solid var(--accent-primary)' : '2.5px solid transparent',
                background: step === s.num ? 'rgba(59, 130, 246, 0.06)' : 'transparent'
              }}
            >
              <s.icon size={15} />
              <span>{s.title}</span>
              {step > s.num && <CheckCircle2 size={14} color="#10b981" />}
            </button>
          ))}
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem 1.5rem' }}>
          {/* ─── STEP 1: PRE-FLIGHT + MULTI-ERP DETECT & INITIAL SYNC ─── */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Live Machine Pre-Flight Bar */}
              <div style={{
                padding: '0.75rem 0.95rem',
                borderRadius: '0.75rem',
                background: 'var(--glass-bg-subtle)',
                border: '1px solid var(--glass-border)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap', fontSize: '0.76rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    <Server size={14} color="var(--accent-primary)" /> PC Check:
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: preflight?.database?.ok ? '#10b981' : '#f59e0b' }}>
                    {preflight?.database?.ok ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                    App Storage Ready
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: preflight?.aceOledb?.ok ? '#10b981' : '#f59e0b' }}>
                    {preflight?.aceOledb?.ok ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
                    Busy Reader Driver {preflight?.aceOledb?.versions?.[0] || (preflightLoading ? 'Checking…' : 'Missing')}
                  </span>
                  {!preflightLoading && preflight?.aceOledb && !preflight.aceOledb.ok && selectedSoftware === 'BUSY' && (
                    <a
                      href={preflight.aceOledb.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#f59e0b', fontWeight: 700, textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '2px' }}
                    >
                      Download Driver <ExternalLink size={11} />
                    </a>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: preflight?.port3001Firewall?.ruleFound ? '#10b981' : 'var(--text-secondary)' }}>
                    <ShieldCheck size={13} /> {preflight?.port3001Firewall?.ruleFound ? 'Other Shop PCs Can Connect' : 'This PC Only (Port 3001)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => fetchPreflight(true)}
                  disabled={preflightLoading}
                  style={{
                    background: 'none', border: '1px solid var(--glass-border)', borderRadius: '0.4rem',
                    padding: '0.25rem 0.55rem', fontSize: '0.72rem', color: 'var(--text-secondary)', cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: '0.25rem'
                  }}
                >
                  <RefreshCw size={11} /> Re-check
                </button>
              </div>

              {/* Discovered Software Companies */}
              <div style={{
                padding: '1rem', borderRadius: '0.75rem',
                background: 'rgba(37, 99, 235, 0.05)',
                border: '1px solid rgba(37, 99, 235, 0.22)'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      Auto-Detected Accounting Software (Busy, AdvPACK/PFA, Tally, Marg)
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                      Pick a detected firm below or enter your data folder manually.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={scanAllSoftwares}
                    disabled={isScanning}
                    className="btn-secondary"
                    style={{ fontSize: '0.78rem', padding: '0.4rem 0.8rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                  >
                    <RefreshCw size={13} className={isScanning ? 'spin-icon' : ''} />
                    {isScanning ? 'Scanning…' : 'Scan All Drives'}
                  </button>
                </div>

                {discoveredCompanies.length > 0 ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.5rem', maxHeight: '165px', overflowY: 'auto' }}>
                    {discoveredCompanies.map((c) => {
                      const active = selectedCompanyCode === c.companyCode && selectedSoftware === c.software;
                      const badge = SOFTWARE_LABELS[c.software] || { name: c.software, color: '#2563eb' };
                      return (
                        <button
                          key={`${c.software}_${c.companyCode}`}
                          type="button"
                          onClick={() => handleSelectDiscovered(c)}
                          style={{
                            textAlign: 'left',
                            padding: '0.6rem 0.75rem',
                            borderRadius: '0.6rem',
                            border: active ? `2px solid ${badge.color}` : '1px solid var(--glass-border)',
                            background: active ? `${badge.color}14` : 'var(--bg-secondary)',
                            cursor: 'pointer'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                            <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', background: `${badge.color}22`, color: badge.color }}>
                              {c.softwareLabel || c.software}
                            </span>
                            {active && <Check size={14} color={badge.color} />}
                          </div>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.3rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {c.name}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {c.companyCode} {c.gstin ? `• ${c.gstin}` : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', padding: '0.45rem 0' }}>
                    {isScanning ? 'Scanning Windows drives for Busy, PFA 9.1, TallyPrime, and Marg…' : 'No default folders matched automatically — select software type and paste folder path below.'}
                  </div>
                )}
              </div>

              {/* Manual Folder + Busy Password Controls */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Accounting Software
                  </label>
                  <select
                    value={selectedSoftware}
                    onChange={e => setSelectedSoftware(e.target.value)}
                    style={{
                      width: '100%', padding: '0.58rem 0.7rem', borderRadius: '0.5rem',
                      background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)', fontSize: '0.84rem'
                    }}
                  >
                    <option value="BUSY">Busy Accounting (17 / 18 / 21)</option>
                    <option value="ADV">AdvPACK / PFA 9.1 (C:\pfa91)</option>
                    <option value="TALLY">TallyPrime / Tally.ERP 9</option>
                    <option value="MARG">Marg ERP 9+</option>
                    <option value="VYAPAR">Vyapar Accounting</option>
                    <option value="MYBILLBOOK">myBillBook</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Data Directory Path
                  </label>
                  <input
                    type="text"
                    value={selectedPath}
                    onChange={e => setSelectedPath(e.target.value)}
                    placeholder={SOFTWARE_LABELS[selectedSoftware]?.hint || 'e.g. C:\\BusyWin\\Data'}
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '0.58rem 0.75rem',
                      borderRadius: '0.5rem', background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.84rem'
                    }}
                  />
                </div>

                {selectedSoftware === 'BUSY' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                      Busy `.bds` Password (optional)
                    </label>
                    <input
                      type="password"
                      value={busyPassword}
                      onChange={e => setBusyPassword(e.target.value)}
                      placeholder="Leave blank if default"
                      style={{
                        width: '100%', boxSizing: 'border-box', padding: '0.58rem 0.75rem',
                        borderRadius: '0.5rem', background: 'var(--bg-secondary)',
                        border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.84rem'
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Live Sync Action + Progress Bar + Verification Proof Card */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handleRunErpSync}
                  disabled={isSyncingErp || (selectedSoftware !== 'TALLY' && !selectedPath.trim())}
                  className="btn-primary"
                  style={{ padding: '0.6rem 1.15rem', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
                >
                  <RefreshCw size={15} className={isSyncingErp ? 'spin-icon' : ''} />
                  {isSyncingErp ? 'Syncing ERP Database…' : syncProof ? 'Re-Sync ERP Data' : 'Link & Run Initial Sync'}
                </button>

                <label style={{
                  display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                  padding: '0.55rem 0.85rem', borderRadius: '0.5rem',
                  border: '1px dashed var(--glass-border)', color: 'var(--text-secondary)',
                  fontSize: '0.78rem', cursor: isImporting ? 'wait' : 'pointer'
                }}>
                  <Upload size={14} /> {isImporting ? 'Restoring…' : 'Restore .busysync Backup'}
                  <input type="file" accept=".busysync,.json" onChange={handleImportMigrationFile} style={{ display: 'none' }} />
                </label>
              </div>

              {isSyncingErp && (
                <div style={{ padding: '0.75rem', borderRadius: '0.6rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{syncProgress.message || 'Synchronizing…'}</span>
                    <span style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>{syncProgress.pct}%</span>
                  </div>
                  <div style={{ width: '100%', height: '7px', borderRadius: '999px', background: 'var(--bg-secondary)', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.max(8, syncProgress.pct)}%`, height: '100%', background: 'linear-gradient(90deg, #2563eb, #10b981)', transition: 'width 0.3s ease' }} />
                  </div>
                </div>
              )}

              {syncProof && (
                <div style={{
                  padding: '0.9rem 1rem', borderRadius: '0.75rem',
                  background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.35)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.86rem', color: '#10b981', marginBottom: '0.55rem' }}>
                    <CheckCircle2 size={16} /> Verified Sync Proof — {syncProof.companyName} ({syncProof.financialYear || 'Active FY'})
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.6rem' }}>
                    {[
                      { label: 'Accounts', val: (syncProof.accountsCount || 0).toLocaleString('en-IN') },
                      { label: 'Items', val: (syncProof.itemsCount || 0).toLocaleString('en-IN') },
                      { label: 'Vouchers', val: (syncProof.vouchersCount || 0).toLocaleString('en-IN') },
                      { label: 'Cash in Hand', val: fmtCurrency(syncProof.cashInHand) }
                    ].map(stat => (
                      <div key={stat.label} style={{ padding: '0.5rem 0.65rem', borderRadius: '0.5rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)' }}>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{stat.label}</div>
                        <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>{stat.val}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 2: AUTO-FILLED PROFILE & INDUSTRY ─── */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {syncProof && (
                <div style={{
                  padding: '0.65rem 0.9rem', borderRadius: '0.6rem',
                  background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)',
                  fontSize: '0.78rem', color: '#10b981', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.45rem'
                }}>
                  <CheckCircle2 size={15} /> Auto-filled from {syncProof.companyName}. Confirm your details and choose an Industry Suite.
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Shop / Firm Name *
                  </label>
                  <input
                    type="text"
                    value={shopName}
                    onChange={e => setShopName(e.target.value)}
                    placeholder="e.g. Shubham Krushi Kendra"
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.75rem',
                      borderRadius: '0.5rem', background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.86rem'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Owner Mobile (for WhatsApp Test)
                  </label>
                  <input
                    type="text"
                    value={shopPhone}
                    onChange={e => setShopPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.75rem',
                      borderRadius: '0.5rem', background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.86rem'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    GSTIN
                  </label>
                  <input
                    type="text"
                    value={shopGstin}
                    onChange={e => setShopGstin(e.target.value)}
                    placeholder="Optional 15-character GSTIN"
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.75rem',
                      borderRadius: '0.5rem', background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.86rem'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                    Business Address
                  </label>
                  <input
                    type="text"
                    value={shopAddress}
                    onChange={e => setShopAddress(e.target.value)}
                    placeholder="Market Road, Town / District"
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '0.6rem 0.75rem',
                      borderRadius: '0.5rem', background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.86rem'
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                  Industry Vertical Suite
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.55rem' }}>
                  {INDUSTRY_OPTIONS.map(ind => {
                    const active = selectedIndustry === ind.code;
                    return (
                      <div
                        key={ind.code}
                        onClick={() => setSelectedIndustry(ind.code)}
                        style={{
                          padding: '0.7rem 0.85rem', borderRadius: '0.65rem', cursor: 'pointer',
                          border: active ? `2px solid ${ind.color}` : '1px solid var(--glass-border)',
                          background: active ? ind.bg : 'var(--bg-secondary)',
                          display: 'flex', alignItems: 'center', gap: '0.65rem'
                        }}
                      >
                        <span style={{ fontSize: '1.3rem' }}>{ind.icon}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>{ind.shortLabel}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{ind.label}</div>
                        </div>
                        {active && <Check size={16} color={ind.color} />}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Optional Collapsible Licences */}
              <div style={{ border: '1px solid var(--glass-border)', borderRadius: '0.65rem', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => setShowLicences(!showLicences)}
                  style={{
                    width: '100%', padding: '0.65rem 0.9rem', background: 'var(--glass-bg-subtle)',
                    border: 'none', color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 600,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer'
                  }}
                >
                  <span>Statutory Licences ({activeIndustryObj.shortLabel} — Optional, can configure later in Settings)</span>
                  {showLicences ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                </button>
                {showLicences && (
                  <div style={{ padding: '0.85rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                    {activeIndustryObj.licences.map(lic => (
                      <div key={lic.id}>
                        <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                          {lic.label}
                        </label>
                        <input
                          type="text"
                          value={licenceInputs[lic.id] || ''}
                          onChange={e => setLicenceInputs(prev => ({ ...prev, [lic.id]: e.target.value }))}
                          placeholder="Optional"
                          style={{
                            width: '100%', boxSizing: 'border-box', padding: '0.5rem 0.65rem',
                            borderRadius: '0.45rem', background: 'var(--bg-secondary)',
                            border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.8rem'
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── STEP 3: CONNECT WHATSAPP QR & SEND TEST MESSAGE ─── */}
          {step === 3 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: '1rem' }}>
              {/* Left: WhatsApp QR Pairing */}
              <div style={{
                padding: '1rem', borderRadius: '0.75rem',
                background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '0.7rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                  <QrCode size={18} color="#10b981" /> WhatsApp Gateway
                </div>

                {isWaConnected ? (
                  <div style={{ padding: '1.2rem 1rem', borderRadius: '0.7rem', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', width: '100%' }}>
                    <CheckCircle2 size={34} color="#10b981" style={{ margin: '0 auto 0.45rem auto', display: 'block' }} />
                    <div style={{ fontWeight: 800, color: '#10b981', fontSize: '0.92rem' }}>WhatsApp Connected</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                      {waStatus.info?.pushname || waStatus.phone || 'Ready to send automated bills & passbooks'}
                    </div>
                  </div>
                ) : waStatus?.qrDataUrl ? (
                  <img src={waStatus.qrDataUrl} alt="WhatsApp QR" style={{ width: 185, height: 185, borderRadius: '8px', background: '#fff', padding: '6px' }} />
                ) : waStatus?.qr ? (
                  <div style={{ padding: '6px', background: '#fff', borderRadius: '8px' }}>
                    <QrCanvas value={waStatus.qr} size={180} />
                  </div>
                ) : (
                  <div style={{ padding: '1.25rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    {waStatus?.status === 'INITIALIZING' ? 'Generating QR code… please wait a few seconds.' : 'Click Refresh QR to connect WhatsApp Web.'}
                  </div>
                )}

                {!isWaConnected && (
                  <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={handleRefreshQr}
                      disabled={waRefreshing}
                      className="btn-secondary"
                      style={{ width: '100%', padding: '0.45rem', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
                    >
                      <RefreshCw size={13} className={waRefreshing ? 'spin-icon' : ''} /> Refresh QR Code
                    </button>

                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <input
                        type="text"
                        value={pairingPhone}
                        onChange={e => setPairingPhone(e.target.value)}
                        placeholder="Or 10-digit number for Pairing Code"
                        style={{
                          flex: 1, padding: '0.42rem 0.6rem', borderRadius: '0.45rem',
                          background: 'var(--bg-secondary)', border: '1px solid var(--glass-border)',
                          color: 'var(--text-primary)', fontSize: '0.76rem'
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleRequestPairingCode}
                        disabled={requestingPairing}
                        className="btn-secondary"
                        style={{ padding: '0.42rem 0.65rem', fontSize: '0.75rem' }}
                      >
                        {requestingPairing ? '…' : 'Get Code'}
                      </button>
                    </div>
                    {pairingCode && (
                      <div style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--accent-primary)', letterSpacing: '0.1em' }}>
                        Pairing Code: {pairingCode}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right: 1-Click Test Message + Setup Completion */}
              <div style={{
                padding: '1rem', borderRadius: '0.75rem',
                background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)',
                display: 'flex', flexDirection: 'column', gap: '0.75rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                  <Send size={17} color="#2563eb" /> Send Test Verification Message
                </div>
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  Send a sample Customer Passbook / Setup Verified WhatsApp message to your own phone to confirm instant delivery.
                </p>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                    Your Mobile Number (10 digits)
                  </label>
                  <input
                    type="text"
                    value={testPhone}
                    onChange={e => setTestPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '0.58rem 0.75rem',
                      borderRadius: '0.5rem', background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)', color: 'var(--text-primary)', fontSize: '0.85rem'
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleSendTestMessage}
                  disabled={sendingTest || !isWaConnected}
                  className="btn-primary"
                  style={{ padding: '0.6rem 1rem', fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                >
                  <Send size={14} />
                  {sendingTest ? 'Sending Test Message…' : isWaConnected ? 'Send Test WhatsApp Message' : 'Scan QR First to Test'}
                </button>

                {testSentOk && (
                  <div style={{
                    padding: '0.6rem 0.75rem', borderRadius: '0.5rem',
                    background: 'rgba(16, 185, 129, 0.12)', color: '#10b981',
                    fontSize: '0.78rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem'
                  }}>
                    <CheckCircle2 size={15} /> Test message delivered! Check your WhatsApp.
                  </div>
                )}

                <div style={{ marginTop: 'auto', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                  You can finish now and pair WhatsApp or change your admin password anytime from the Getting Started checklist.
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Buttons */}
        <div style={{
          padding: '0.95rem 1.5rem',
          borderTop: '1px solid var(--glass-border)',
          background: 'var(--glass-bg-subtle)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem'
        }}>
          <div>
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="btn-secondary"
                style={{ padding: '0.52rem 0.95rem', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <ArrowLeft size={14} /> Back
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            {step === 1 && (
              <button
                type="button"
                onClick={() => setStep(2)}
                className="btn-primary"
                style={{ padding: '0.58rem 1.15rem', fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              >
                {syncProof ? 'Next: Verify Business Profile' : 'Skip Scan & Enter Profile'} <ArrowRight size={15} />
              </button>
            )}

            {step === 2 && (
              <button
                type="button"
                onClick={handleSaveProfileAndContinue}
                disabled={savingProfile}
                className="btn-primary"
                style={{ padding: '0.58rem 1.15rem', fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              >
                {savingProfile ? 'Saving…' : 'Save & Continue to WhatsApp'} <ArrowRight size={15} />
              </button>
            )}

            {step === 3 && (
              <button
                type="button"
                onClick={handleFinishOnboarding}
                disabled={isFinishing}
                className="btn-primary"
                style={{ padding: '0.58rem 1.25rem', fontSize: '0.85rem', background: '#10b981', borderColor: '#10b981', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              >
                <Check size={15} /> {isFinishing ? 'Finalizing…' : 'Finish Setup & Open Dashboard'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FirstTimeSetupWizard;

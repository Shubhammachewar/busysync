import React, { useState, useEffect, useMemo } from 'react';
import { 
  Package, Key, Copy, Check, Shield, Download, FileText, Cpu, CheckCircle2, 
  XCircle, Sliders, RefreshCw, AlertTriangle, Sparkles, Server, Lock, Unlock,
  MessageSquare, TrendingUp, Percent, Award, Leaf, Truck, Clock, Landmark, Users, Calendar, Globe,
  Database, Trash2, Send, ShieldCheck, Wifi, Monitor, UserCheck, Activity,
  Search, Filter, Bell, FileSpreadsheet, Ban, CheckSquare,
  QrCode, ChevronDown, ChevronUp, Upload,
  Bot, Moon, Megaphone, PieChart, CreditCard, Briefcase, ShieldAlert, HardDrive,
  BookOpen, Smartphone, Receipt, Zap, Building2, UserPlus
} from 'lucide-react';
import QRCode from 'react-qr-code';
import toast from 'react-hot-toast';
import { useLicense } from '../contexts/LicenseContext';
import SystemLockScreen from './SystemLockScreen';
import OtaReleasePublisherCard from './OtaReleasePublisherCard';

const AVAILABLE_FEATURES = [
  // ── 1. Communication & WhatsApp ──
  { id: 'whatsapp_crm', name: 'WhatsApp Gateway & Broadcast', category: 'Communication', icon: <MessageSquare size={18} color="#22c55e" />, desc: 'WhatsApp QR gateway, bulk broadcasts, and automated invoice delivery' },
  { id: 'whatsapp_manager', name: 'WhatsApp Manager & Contact Studio', category: 'Communication', icon: <Smartphone size={18} color="#25d366" />, desc: 'Dedicated WhatsApp conversation console, contact studio, quick-reply templates, and campaign dispatcher' },
  { id: 'whatsapp_automation', name: '2-Way Interactive WhatsApp Bot', category: 'Communication', icon: <Bot size={18} color="#8b5cf6" />, desc: 'Zero-human-effort bot answering BALANCE, STATEMENT PDF & LAST BILL 24/7' },
  { id: 'smart_reminders', name: 'Automated Payment Chaser & Schedules', category: 'Communication', icon: <Zap size={18} color="#eab308" />, desc: 'Scheduled WhatsApp payment reminder sequences with dynamic UPI payment links' },
  { id: 'credit_breach', name: 'Credit Limit & Risk Alert Engine', category: 'Communication', icon: <AlertTriangle size={18} color="#ef4444" />, desc: 'Instant WhatsApp broadcast when customer balance exceeds defined credit limit' },
  { id: 'daily_closing', name: 'Daily Closing Ledger Digest', category: 'Communication', icon: <Moon size={18} color="#a855f7" />, desc: 'Automated 9 PM shop closing ledger, sales summary & cash balance to owner WhatsApp' },
  { id: 'adsense_sponsor', name: 'AdSense & Local Sponsor Banner Ads', category: 'Communication', icon: <Megaphone size={18} color="#f59e0b" />, desc: 'Sponsor marketing headers and promotional banners on PDF bills & passbooks' },

  // ── 2. Intelligence & Finance ──
  { id: 'ai_cfo', name: 'AI CFO & Predictive Analytics', category: 'Finance', icon: <TrendingUp size={18} color="#38bdf8" />, desc: 'Cash flow forecasting, profit health, and AI anomaly detection' },
  { id: 'outstanding_analytics', name: 'Outstanding Aging & Debt Collector', category: 'Finance', icon: <Receipt size={18} color="#f97316" />, desc: '30/60/90+ day debtor aging breakdown, overdue interest calculators, and ledger aging' },
  { id: 'day_book', name: 'Live Cash & Bank Day Book Register', category: 'Finance', desc: 'Daily cash-in-hand register, bank deposit log, and cashier register reconciliation' },
  { id: 'financial_statements', name: 'P&L, Balance Sheet & Cash Flow', category: 'Finance', icon: <PieChart size={18} color="#06b6d4" />, desc: 'Real-time Profit & Loss calculation, Balance Sheet and Cash Flow audit' },
  { id: 'discount_planner', name: 'Dynamic Discount & Scheme Planner', category: 'Finance', icon: <Percent size={18} color="#f59e0b" />, desc: 'Margin calculators, promotional scheme builders, and discount slabs' },
  { id: 'payment_analytics', name: 'Payment Analytics & Digital Inflows', category: 'Finance', icon: <CreditCard size={18} color="#10b981" />, desc: 'UPI settlement tracking, digital payments, and cashier register reconciliation' },
  { id: 'brand_analytics', name: 'Manufacturer Sales & Commission Split', category: 'Finance', icon: <Building2 size={18} color="#ec4899" />, desc: 'Company/brand volume split, manufacturer margin commission, and product group analytics' },
  { id: 'report_builder', name: 'Custom Report Builder & SQL Exporter', category: 'Finance', icon: <FileText size={18} color="#6366f1" />, desc: 'Drag-and-drop custom agricultural report builder and SQL data dumper' },

  // ── 3. Customer Retention & Loyalty ──
  { id: 'customer_passbook', name: 'Customer Digital Passbook & Ledger PDF', category: 'CRM', icon: <BookOpen size={18} color="#059669" />, desc: 'Online farmer/customer statement portal, 3-month downloadable PDF ledger passbooks, and live UPI QR payment links' },
  { id: 'loyalty', name: 'Customer Loyalty & Cashback Rewards', category: 'CRM', icon: <Award size={18} color="#ec4899" />, desc: 'Reward points, passbooks, and loyalty tier milestones' },
  { id: 'party_analytics', name: '360° Party Intelligence & Credit Rating', category: 'CRM', icon: <UserPlus size={18} color="#6366f1" />, desc: 'Customer credit score badges (AAA to High Risk), buying velocity, and risk profiling' },
  { id: 'customer_retention', name: 'Customer Retention & Churn AI', category: 'CRM', icon: <Users size={18} color="#06b6d4" />, desc: 'Lost customer alerts, dormancy tracking, and recovery actions' },
  { id: 'occasions_feedback', name: 'Birthdays, Anniversaries & Google Reviews', category: 'CRM', icon: <Calendar size={18} color="#f43f5e" />, desc: 'Automated greeting wishes, festival broadcasts, and Google review collection' },
  { id: 'contact_manager', name: 'Contact Directory & Phone Book Importer', category: 'CRM', icon: <Briefcase size={18} color="#8b5cf6" />, desc: 'Farmer contact directory, bulk group tagging, and Google/Excel contact import' },

  // ── 4. Inventory & Operations ──
  { id: 'stock_aging', name: 'Stock Aging & Expiry Manager', category: 'Inventory', icon: <Clock size={18} color="#ef4444" />, desc: 'Dead stock identification, shelf-life tracker, and FIFO batch movements' },
  { id: 'stock_velocity', name: 'Stock Movement & Reorder Velocity', category: 'Inventory', icon: <Zap size={18} color="#10b981" />, desc: 'Fast vs dead stock velocity classification, min/max reorder levels, and purchase recommendations' },
  { id: 'expiry_manager', name: 'Batch Expiry & Shelf-Life Tracker', category: 'Inventory', icon: <ShieldAlert size={18} color="#f97316" />, desc: 'Pesticide/fertilizer expiry management and batch discount clearance' },
  { id: 'crop_scheduler', name: 'Crop Advisory & Agricultural Scheduler', category: 'Agriculture', icon: <Leaf size={18} color="#10b981" />, desc: 'Crop spraying calendars, pest advisories, and agronomist alerts' },
  { id: 'supplier_portal', name: 'Supplier Portal & Bill Tracking', category: 'Vendor', icon: <Truck size={18} color="#8b5cf6" />, desc: 'Supplier login, inward delivery receipts, and payment reconciliations' },

  // ── 5. Compliance & Statutory ──
  { id: 'gst_reports', name: 'GST & Statutory Agriculture Reports', category: 'Compliance', icon: <Landmark size={18} color="#6366f1" />, desc: 'GSTR-1/3B reconciliation, pesticide & fertilizer government registers' },
  { id: 'sathi_integration', name: 'Sathi & External ERP Bridge', category: 'Compliance', icon: <Globe size={18} color="#14b8a6" />, desc: 'Government seed/fertilizer portal integration and export tools' },

  // ── 6. System & Infrastructure ──
  { id: 'multi_user_lan', name: 'Multi-User LAN & Mobile Access', category: 'Infrastructure', icon: <Wifi size={18} color="#10b981" />, desc: 'Concurrent multi-counter billing and smartphone Wi-Fi POS terminals' },
  { id: 'auto_backup', name: 'Disaster Recovery & Automated Backup', category: 'Infrastructure', icon: <HardDrive size={18} color="#06b6d4" />, desc: 'Automated nightly database snapshots, cloud sync, and multi-drive redundancy' }
];

const ShipManagerPanel = () => {
  const { 
    hwid, license, activateLicense, lockSystem, restoreDefaultLicense, refreshLicense,
    licenseTiers, licenseLedger, ledgerAnalytics, fetchLedger, renewLicense, deleteLedgerLicense, sendLicenseWhatsApp,
    revokeLedgerLicense, reinstateLedgerLicense, sendRenewalReminderWhatsApp, exportLedgerToExcel,
    downloadDirectKeyFile, downloadPdfCertificate,
    seatsData, clockStatus, securityInfo, fetchSeats, fetchSecurityInfo, releaseWorkstationSeat, resyncClockWatermark
  } = useLicense();

  // Ship Configuration State
  const [clientName, setClientName] = useState('Krushak Agro Traders');
  const [clientPhone, setClientPhone] = useState('');
  const [targetHwid, setTargetHwid] = useState('');
  const [validityPreset, setValidityPreset] = useState('12'); // '1', '3', '6', '12', '36', 'LIFETIME', 'CUSTOM'
  const [customExpiryDate, setCustomExpiryDate] = useState('2027-12-31');
  const [disabledFeatureIds, setDisabledFeatureIds] = useState([]);
  const [maxUsers, setMaxUsers] = useState(5);
  const [licenseNotes, setLicenseNotes] = useState('');

  // Generation & Packaging State
  const [generatingKey, setGeneratingKey] = useState(false);
  const [generatedResult, setGeneratedResult] = useState(null);
  const [packagingShip, setPackagingShip] = useState(false);
  const [shipPackageResult, setShipPackageResult] = useState(null);
  const [buildingSetupExe, setBuildingSetupExe] = useState(false);
  const [setupExeResult, setSetupExeResult] = useState(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedHwid, setCopiedHwid] = useState(false);
  const [showTestLockModal, setShowTestLockModal] = useState(false);
  const [renewingId, setRenewingId] = useState(null);
  const [disconnectingIp, setDisconnectingIp] = useState(null);
  const [resyncingClock, setResyncingClock] = useState(false);

  // Card 1 Enhancements State (Health Gauge, Inline Activation, WhatsApp QR, Feature Grid)
  const [showInlineActivation, setShowInlineActivation] = useState(false);
  const [inlineKeyInput, setInlineKeyInput] = useState('');
  const [activatingInline, setActivatingInline] = useState(false);
  const [showWhatsAppRenewalModal, setShowWhatsAppRenewalModal] = useState(false);
  const [showFeatureChecklist, setShowFeatureChecklist] = useState(false);
  const [dragOverDropzone, setDragOverDropzone] = useState(false);

  const handleInlineActivation = async (keyToUse) => {
    const key = (keyToUse || inlineKeyInput || '').trim();
    if (!key) {
      toast.error('Please enter or drop a valid license key');
      return;
    }
    try {
      setActivatingInline(true);
      const res = await activateLicense(key);
      if (res && res.success) {
        toast.success('Machine License successfully activated & applied!');
        setShowInlineActivation(false);
        setInlineKeyInput('');
      }
    } catch (err) {
      toast.error('Activation failed: ' + err.message);
    } finally {
      setActivatingInline(false);
    }
  };

  const handleFileDrop = (e) => {
    e.preventDefault();
    setDragOverDropzone(false);
    const file = e.dataTransfer?.files?.[0] || e.target?.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result?.trim();
      if (content) {
        setInlineKeyInput(content);
        toast.success(`Loaded "${file.name}"! Applying key...`);
        await handleInlineActivation(content);
      }
    };
    reader.readAsText(file);
  };

  // Search, Filter & Revocation State
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState('ALL'); // ALL, ACTIVE, EXPIRING_SOON, EXPIRED, REVOKED
  const [revokingEntry, setRevokingEntry] = useState(null);
  const [revokeReasonInput, setRevokeReasonInput] = useState('Pending AMC renewal / Contract suspended');
  const [downloadingCertId, setDownloadingCertId] = useState(null);

  // Demo / Mock client filter helper
  const isDemoUser = (name = '') => /demo|test client|dummy|sample|genuine client|expired client|mismatched pc|legacy client|valid client/i.test(name);

  // Clean ledger strictly excluding demo, mock, and test client entries
  const cleanLedger = useMemo(() => {
    if (!licenseLedger || !Array.isArray(licenseLedger)) return [];
    return licenseLedger.filter(item => !isDemoUser(item.client));
  }, [licenseLedger]);

  const filteredLedger = useMemo(() => {
    return cleanLedger.filter(item => {
      if (ledgerSearch.trim()) {
        const q = ledgerSearch.toLowerCase().trim();
        const mClient = (item.client || '').toLowerCase().includes(q);
        const mHwid = (item.hwid || '').toLowerCase().includes(q);
        const mTier = (item.tier || '').toLowerCase().includes(q);
        if (!mClient && !mHwid && !mTier) return false;
      }
      if (ledgerFilter === 'ACTIVE') return item.status === 'ACTIVE' && !item.revoked;
      if (ledgerFilter === 'EXPIRING_SOON') return item.status === 'EXPIRING_SOON' && !item.revoked;
      if (ledgerFilter === 'EXPIRED') return item.status === 'EXPIRED' && !item.revoked;
      if (ledgerFilter === 'REVOKED') return item.status === 'REVOKED' || item.revoked;
      return true;
    });
  }, [cleanLedger, ledgerSearch, ledgerFilter]);

  // Initialize target HWID with current machine HWID once loaded
  useEffect(() => {
    if (hwid && !targetHwid) {
      setTargetHwid(hwid);
    }
  }, [hwid, targetHwid]);

  const calculateEffectiveExpiry = () => {
    if (validityPreset === 'LIFETIME') return 'LIFETIME';
    if (validityPreset === 'CUSTOM') return customExpiryDate;

    const months = parseInt(validityPreset, 10) || 12;
    const d = new Date();
    d.setMonth(d.getMonth() + months);
    return d.toISOString().split('T')[0];
  };

  // Filter & Search state for Feature-Level Access Control
  const [featureCategoryFilter, setFeatureCategoryFilter] = useState('ALL');
  const [featureSearchQuery, setFeatureSearchQuery] = useState('');
  const [featureLockMode, setFeatureLockMode] = useState('stealth'); // 'stealth' | 'teaser'

  const displayedFeatures = useMemo(() => {
    return AVAILABLE_FEATURES.filter(feat => {
      if (featureCategoryFilter !== 'ALL' && feat.category !== featureCategoryFilter) return false;
      if (featureSearchQuery.trim()) {
        const q = featureSearchQuery.toLowerCase().trim();
        const mName = feat.name.toLowerCase().includes(q);
        const mDesc = feat.desc.toLowerCase().includes(q);
        const mCat = feat.category.toLowerCase().includes(q);
        if (!mName && !mDesc && !mCat) return false;
      }
      return true;
    });
  }, [featureCategoryFilter, featureSearchQuery]);

  const toggleFeature = (featureId) => {
    setDisabledFeatureIds(prev => 
      prev.includes(featureId) 
        ? prev.filter(id => id !== featureId) 
        : [...prev, featureId]
    );
  };

  const handleToggleCurrentCategory = () => {
    const targetFeats = displayedFeatures.map(f => f.id);
    if (targetFeats.length === 0) return;
    const allAlreadyDisabled = targetFeats.every(id => disabledFeatureIds.includes(id));
    if (allAlreadyDisabled) {
      setDisabledFeatureIds(prev => prev.filter(id => !targetFeats.includes(id)));
      toast.success(`Enabled all ${targetFeats.length} displayed modules`);
    } else {
      setDisabledFeatureIds(prev => Array.from(new Set([...prev, ...targetFeats])));
      toast.success(`Disabled ${targetFeats.length} displayed modules`);
    }
  };

  const handleApplyTier = (tierKey) => {
    if (tierKey === 'STARTER') {
      setDisabledFeatureIds([
        'whatsapp_crm', 'whatsapp_manager', 'whatsapp_automation', 'smart_reminders', 'credit_breach', 'daily_closing', 'adsense_sponsor',
        'ai_cfo', 'discount_planner', 'financial_statements', 'report_builder', 'brand_analytics',
        'customer_passbook', 'loyalty', 'party_analytics', 'customer_retention', 'occasions_feedback',
        'crop_scheduler', 'supplier_portal', 'sathi_integration'
      ]);
      toast.success('Applied 🥉 Starter Tier Preset (Core Billing, Stock & GST only)');
    } else if (tierKey === 'GROWTH') {
      setDisabledFeatureIds([
        'ai_cfo', 'financial_statements', 'report_builder', 'brand_analytics',
        'crop_scheduler', 'supplier_portal', 'sathi_integration', 'adsense_sponsor'
      ]);
      toast.success('Applied 🥈 Growth Tier Preset (+WhatsApp +Loyalty +Discounts +Stock)');
    } else if (tierKey === 'AGRI_PRO') {
      setDisabledFeatureIds([
        'ai_cfo', 'adsense_sponsor', 'discount_planner', 'report_builder', 
        'supplier_portal', 'financial_statements', 'loyalty'
      ]);
      toast.success('Applied 🌾 Agri-Dealer Pro Tier (Sathi + Crop + Expiry + Passbooks)');
    } else if (tierKey === 'CA_AUDITOR') {
      setDisabledFeatureIds([
        'whatsapp_crm', 'whatsapp_manager', 'whatsapp_automation', 'smart_reminders', 'credit_breach', 'daily_closing', 'adsense_sponsor',
        'loyalty', 'party_analytics', 'customer_retention', 'occasions_feedback', 'contact_manager',
        'stock_velocity', 'crop_scheduler', 'supplier_portal', 'sathi_integration', 'multi_user_lan'
      ]);
      toast.success('Applied 💼 CA Auditor Read-Only (GST, P&L, Balance Sheet & Day Book)');
    } else if (tierKey === 'MULTI_BRANCH') {
      setDisabledFeatureIds([]);
      toast.success('Applied 🏢 Multi-Branch & Chain Tier (Multi-User LAN & Full Suite)');
    } else if (tierKey === 'ENTERPRISE') {
      setDisabledFeatureIds([]);
      toast.success(`Applied 🥇 Enterprise Full Suite (All ${AVAILABLE_FEATURES.length} Modules Active)`);
    }
  };

  const handleSelectAllFeatures = () => {
    setDisabledFeatureIds([]);
    toast.success(`Enabled all ${AVAILABLE_FEATURES.length} modules`);
  };

  const handleStandardAgriPreset = () => {
    setDisabledFeatureIds([
      'ai_cfo', 'adsense_sponsor', 'discount_planner', 'report_builder', 
      'supplier_portal', 'financial_statements', 'loyalty'
    ]);
    toast.success('Applied 🌾 Agri-Dealer Specialized Preset (Crop + Sathi + Expiry + Pesticide GST)');
  };

  const handleMinimalCorePreset = () => {
    const nonCore = AVAILABLE_FEATURES
      .filter(f => !['stock_aging', 'gst_reports', 'multi_user_lan'].includes(f.id))
      .map(f => f.id);
    setDisabledFeatureIds(nonCore);
    toast.success('Applied 🔒 Core Sync & Billing Only Preset');
  };

  // Generate License Key & TXT file only
  const handleGenerateLicenseKey = async () => {
    if (!clientName.trim()) {
      toast.error('Client / Shop Name is required');
      return;
    }

    setGeneratingKey(true);
    try {
      const host = window.location.hostname || 'localhost';
      const port = window.location.port === '5173' ? '3001' : window.location.port || '3001';
      const res = await fetch(`http://${host}:${port}/api/license/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetHwid: targetHwid.trim(),
          clientName: clientName.trim(),
          expiryDate: calculateEffectiveExpiry(),
          disabledFeatures: disabledFeatureIds,
          featureLockMode,
          maxUsers,
          notes: licenseNotes
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setGeneratedResult(data);
        toast.success('Signed License Key & Details generated successfully!');
      } else {
        toast.error(data.error || 'Failed to generate license key');
      }
    } catch (err) {
      toast.error('Error generating key: ' + err.message);
    } finally {
      setGeneratingKey(false);
    }
  };

  // Build full Ship Distribution Archive (.zip / .rar) + license_details.txt
  const handleBuildShipPackage = async () => {
    if (!clientName.trim()) {
      toast.error('Client / Shop Name is required');
      return;
    }

    setPackagingShip(true);
    setShipPackageResult(null);

    try {
      const host = window.location.hostname || 'localhost';
      const port = window.location.port === '5173' ? '3001' : window.location.port || '3001';
      const res = await fetch(`http://${host}:${port}/api/license/ship-package`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetHwid: targetHwid.trim(),
          clientName: clientName.trim(),
          expiryDate: calculateEffectiveExpiry(),
          disabledFeatures: disabledFeatureIds,
          featureLockMode,
          maxUsers,
          notes: licenseNotes
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setShipPackageResult(data);
        if (data.licenseKey) {
          setGeneratedResult({
            licenseKey: data.licenseKey,
            targetHwid: data.targetHwid,
            expiryDate: data.expiryDate,
            disabledFeatures: data.disabledFeatures,
            txtContent: data.txtContent
          });
        }
        if (typeof fetchLedger === 'function') fetchLedger();
        toast.success(`Ship package generated & cryptographically linked for ${clientName}!`);
      } else {
        toast.error(data.error || 'Packaging failed');
      }
    } catch (err) {
      toast.error('Packaging request failed: ' + err.message);
    } finally {
      setPackagingShip(false);
    }
  };

  // Build Single-File Windows Setup Installer (.exe) via Inno Setup
  const handleBuildSetupExe = async () => {
    if (!clientName.trim()) {
      toast.error('Client / Shop Name is required');
      return;
    }

    setBuildingSetupExe(true);
    setSetupExeResult(null);

    try {
      const host = window.location.hostname || 'localhost';
      const port = window.location.port === '5173' ? '3001' : window.location.port || '3001';
      const res = await fetch(`http://${host}:${port}/api/license/build-installer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: clientName.trim(),
          targetHwid: targetHwid.trim(),
          expiryDate: calculateEffectiveExpiry(),
          disabledFeatures: disabledFeatureIds,
          featureLockMode,
          maxUsers,
          notes: licenseNotes,
          licenseKey: (generatedResult?.licenseKey && generatedResult?.targetHwid === targetHwid.trim()) ? generatedResult.licenseKey : undefined
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSetupExeResult(data);
        if (data.genResult) {
          setGeneratedResult(data.genResult);
        }
        if (typeof fetchLedger === 'function') fetchLedger();
        toast.success(`Setup Wizard (.exe) compiled & cryptographically linked to ${clientName}! (${data.fileSizeMb} MB)`);
      } else {
        toast.error(data.error || 'Installer compilation failed');
      }
    } catch (err) {
      toast.error('Setup compilation request failed: ' + err.message);
    } finally {
      setBuildingSetupExe(false);
    }
  };

  // One-click apply license to THIS machine for immediate testing
  const handleApplyToThisMachine = async () => {
    let key = generatedResult?.licenseKey;
    if (!key) {
      const gen = await handleGenerateLicenseKey();
      key = gen?.licenseKey;
    }
    if (key) {
      const res = await activateLicense(key);
      if (res?.success) {
        toast.success('License activated directly on this machine!');
        refreshLicense();
      }
    }
  };

  const downloadTextFile = (filename, content) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Authoritative download URL builder pointing directly to Express backend (port 3001)
  const getBackendDownloadUrl = (fileName, fallbackPath) => {
    const host = window.location.hostname || 'localhost';
    const port = window.location.port === '5173' ? '3001' : (window.location.port || '3001');
    const base = `http://${host}:${port}`;
    if (fileName) {
      return `${base}/api/license/download/${encodeURIComponent(fileName)}`;
    }
    if (fallbackPath) {
      if (fallbackPath.startsWith('http')) return fallbackPath;
      return `${base}${fallbackPath.startsWith('/') ? '' : '/'}${fallbackPath}`;
    }
    return '';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', width: '100%' }}>
      
      {/* ── CARD 1: MACHINE IDENTIFIER & CURRENT SYSTEM LOCK STATUS ── */}
      <div className="content-card" style={{ width: '100%', padding: '1.75rem', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', borderRadius: '1.25rem', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 className="content-card-title" style={{ margin: '0 0 0.35rem', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '1.25rem', color: 'var(--text-primary)' }}>
              <Cpu size={22} color="#059669" /> Current Machine Hardware ID &amp; License State
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
              Permanent hardware fingerprint extracted from this PC's Motherboard, Processor, and BIOS.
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
              background: license?.isLicensed ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
              color: license?.isLicensed ? '#10b981' : '#ef4444',
              border: `1px solid ${license?.isLicensed ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
            }}>
              {license?.isLicensed ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              {license?.isLicensed ? `ACTIVATED (${license?.daysRemaining} Days Left)` : 'LOCKED / UNLICENSED'}
            </span>

            {/* Ed25519 Cryptography Badge */}
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.75rem',
              borderRadius: '999px',
              fontSize: '0.74rem',
              fontWeight: 700,
              background: 'rgba(56, 189, 248, 0.15)',
              color: '#38bdf8',
              border: '1px solid rgba(56, 189, 248, 0.3)'
            }}>
              <ShieldCheck size={13} /> Ed25519 Signed
            </span>

            {/* Clock Protection Badge */}
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.75rem',
              borderRadius: '999px',
              fontSize: '0.74rem',
              fontWeight: 700,
              background: clockStatus?.status === 'CLOCK_ROLLBACK_DETECTED' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(168, 85, 247, 0.15)',
              color: clockStatus?.status === 'CLOCK_ROLLBACK_DETECTED' ? '#ef4444' : '#a855f7',
              border: `1px solid ${clockStatus?.status === 'CLOCK_ROLLBACK_DETECTED' ? 'rgba(239, 68, 68, 0.3)' : 'rgba(168, 85, 247, 0.3)'}`
            }}>
              <Clock size={13} /> {clockStatus?.status === 'CLOCK_ROLLBACK_DETECTED' ? 'Clock Rolled Back' : 'Clock Protected'}
            </span>

            {/* LAN Seats Badge */}
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.75rem',
              borderRadius: '999px',
              fontSize: '0.74rem',
              fontWeight: 700,
              background: 'rgba(245, 158, 11, 0.15)',
              color: '#f59e0b',
              border: '1px solid rgba(245, 158, 11, 0.3)'
            }}>
              <Users size={13} /> {seatsData?.count || 1} / {license?.maxUsers || 5} Seats
            </span>

            <button
              onClick={() => setShowTestLockModal(true)}
              title="Test what client sees when their PC is locked"
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '0.6rem',
                padding: '0.45rem 0.85rem',
                color: '#ef4444',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <Lock size={13} /> 👁️ Test Client Lock Screen (Preview)
            </button>

            <button
              onClick={restoreDefaultLicense}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.6rem',
                padding: '0.45rem 0.85rem',
                color: 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <Unlock size={13} /> Restore Master License
            </button>
          </div>
        </div>

        {/* ── 1. VISUAL EXPIRY HEALTH BAR & COUNTDOWN GAUGE ── */}
        {(() => {
          const daysLeft = license?.daysRemaining != null ? license.daysRemaining : 365;
          const isLicensed = !!license?.isLicensed;
          const isCritical = isLicensed && daysLeft > 0 && daysLeft <= 15;
          const isWarning = isLicensed && daysLeft > 15 && daysLeft <= 30;
          const isExpired = !isLicensed || daysLeft <= 0;

          const progressPercent = isExpired ? 0 : Math.min(100, Math.max(6, (daysLeft / 365) * 100));
          const healthColor = isExpired ? '#ef4444' : isCritical ? '#ef4444' : isWarning ? '#f59e0b' : '#10b981';
          const healthGradient = isExpired 
            ? 'linear-gradient(90deg, #ef4444 0%, #dc2626 100%)' 
            : isCritical 
            ? 'linear-gradient(90deg, #ef4444 0%, #f97316 100%)' 
            : isWarning 
            ? 'linear-gradient(90deg, #f59e0b 0%, #eab308 100%)' 
            : 'linear-gradient(90deg, #10b981 0%, #059669 100%)';

          const formatHumanCountdown = (days) => {
            if (days <= 0) return 'Expired';
            if (days === 1) return 'Expires tomorrow';
            if (days < 30) return `${days} days remaining`;
            const months = Math.floor(days / 30);
            const remDays = days % 30;
            if (months < 12) return `${months} months ${remDays > 0 ? `${remDays} days` : ''} remaining`;
            const years = (days / 365).toFixed(1);
            return `${years} years remaining (${days} days)`;
          };

          return (
            <div style={{
              background: isCritical ? 'rgba(239, 68, 68, 0.08)' : isWarning ? 'rgba(245, 158, 11, 0.08)' : 'rgba(16, 185, 129, 0.06)',
              border: `1.5px solid ${isCritical ? 'rgba(239, 68, 68, 0.35)' : isWarning ? 'rgba(245, 158, 11, 0.35)' : 'rgba(16, 185, 129, 0.25)'}`,
              borderRadius: '0.85rem',
              padding: '1.15rem 1.35rem',
              marginBottom: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem'
            }}>
              {/* Top Row: Status Headline & Countdown */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <div style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: healthColor,
                    boxShadow: `0 0 10px ${healthColor}`
                  }} />
                  <span style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    {isExpired 
                      ? 'License Expired — Renewal Required' 
                      : isCritical 
                      ? `🔴 Critical: License Expires in ${daysLeft} Days!` 
                      : isWarning 
                      ? `🟡 Renewal Warning: ${daysLeft} Days Remaining` 
                      : `🟢 Healthy Commercial License — ${daysLeft} Days Remaining`}
                  </span>
                  <span style={{
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    padding: '0.2rem 0.6rem',
                    borderRadius: '999px',
                    background: 'rgba(255,255,255,0.08)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--glass-border)'
                  }}>
                    {license?.licenseType || 'ENTERPRISE'} TIER
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    Expires: <strong style={{ color: 'var(--text-primary)' }}>{license?.expiryDate || 'N/A'}</strong> ({formatHumanCountdown(daysLeft)})
                  </span>
                  {(isCritical || isWarning || isExpired) && (
                    <button
                      onClick={() => setShowInlineActivation(true)}
                      style={{
                        background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                        border: 'none',
                        borderRadius: '0.55rem',
                        padding: '0.35rem 0.85rem',
                        color: '#fff',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        boxShadow: '0 2px 8px rgba(239,68,68,0.35)'
                      }}
                    >
                      <Key size={13} /> ⚡ Renew License Now
                    </button>
                  )}
                </div>
              </div>

              {/* Visual Health Progress Track */}
              <div style={{
                width: '100%',
                height: '8px',
                background: 'rgba(0, 0, 0, 0.25)',
                borderRadius: '999px',
                overflow: 'hidden',
                position: 'relative'
              }}>
                <div style={{
                  width: `${progressPercent}%`,
                  height: '100%',
                  background: healthGradient,
                  borderRadius: '999px',
                  transition: 'width 0.4s ease'
                }} />
              </div>

              {/* Sub-line Context */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-secondary)', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>Licensed Business: <strong style={{ color: 'var(--text-primary)' }}>{license?.clientName || 'Krushak Agro Traders'}</strong></div>
                <div>Concurrent Terminals Allowed: <strong style={{ color: '#38bdf8' }}>{license?.maxUsers || 5} LAN Billing Counters</strong></div>
              </div>
            </div>
          );
        })()}

        {/* HWID Display Banner */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '0.9rem 1.25rem',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700, marginBottom: '0.2rem' }}>
              Host Machine Fingerprint (HWID)
            </div>
            <code style={{ fontSize: '1.15rem', fontWeight: 800, color: '#059669', letterSpacing: '0.06em', fontFamily: 'Consolas, monospace' }}>
              {hwid || 'DETECTING...'}
            </code>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => {
                navigator.clipboard.writeText(hwid);
                setCopiedHwid(true);
                toast.success('Machine code copied!');
                setTimeout(() => setCopiedHwid(false), 2000);
              }}
              style={{
                background: copiedHwid ? '#10b981' : 'var(--bg-elevated)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.55rem',
                padding: '0.45rem 0.85rem',
                color: copiedHwid ? '#fff' : 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              {copiedHwid ? <Check size={14} /> : <Copy size={14} />} {copiedHwid ? 'Copied' : 'Copy Code'}
            </button>

            {/* WhatsApp 1-Click Renewal QR Modal Button */}
            <button
              onClick={() => setShowWhatsAppRenewalModal(true)}
              style={{
                background: 'rgba(34, 197, 94, 0.14)',
                border: '1px solid rgba(34, 197, 94, 0.35)',
                borderRadius: '0.55rem',
                padding: '0.45rem 0.85rem',
                color: '#22c55e',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
              title="Open WhatsApp renewal QR code and direct message link"
            >
              <QrCode size={14} /> 📲 WhatsApp Renewal QR
            </button>

            {/* Inline 1-Click Key Entry / Dropzone Toggle */}
            <button
              onClick={() => setShowInlineActivation(prev => !prev)}
              style={{
                background: showInlineActivation ? '#8b5cf6' : 'rgba(139, 92, 246, 0.12)',
                border: '1px solid rgba(139, 92, 246, 0.35)',
                borderRadius: '0.55rem',
                padding: '0.45rem 0.85rem',
                color: showInlineActivation ? '#fff' : '#a78bfa',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                transition: 'all 0.2s ease'
              }}
              title="Paste a new license key or drag-and-drop license.key file directly without locking"
            >
              <Key size={14} /> 🔑 {showInlineActivation ? 'Close Key Drawer' : 'Activate / Replace Key'}
              {showInlineActivation ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>

            {/* Active Features Checklist Toggle Button */}
            <button
              onClick={() => setShowFeatureChecklist(prev => !prev)}
              style={{
                background: showFeatureChecklist ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.55rem',
                padding: '0.45rem 0.85rem',
                color: showFeatureChecklist ? '#fff' : 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
              title="Show all ERP modules and see which are active or locked"
            >
              <CheckCircle2 size={14} color={showFeatureChecklist ? '#fff' : '#10b981'} />
              🧩 Modules ({AVAILABLE_FEATURES.filter(f => !(license?.disabledFeatures || []).includes(f.id)).length}/{AVAILABLE_FEATURES.length})
            </button>
          </div>
        </div>

        {/* ── 3. INLINE 1-CLICK ACTIVATE / DROP LICENSE.KEY DRAWER ── */}
        {showInlineActivation && (
          <div style={{
            marginTop: '1rem',
            padding: '1.25rem',
            background: 'var(--bg-secondary)',
            border: '1.5px solid rgba(139, 92, 246, 0.35)',
            borderRadius: '0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Key size={18} color="#a78bfa" />
                <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  In-Place License Activation &amp; Renewal (Zero Downtime)
                </span>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Target Machine: <code>{hwid}</code>
              </span>
            </div>

            {/* Drag & Drop File Target Area */}
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOverDropzone(true); }}
              onDragLeave={() => setDragOverDropzone(false)}
              onDrop={handleFileDrop}
              onClick={() => document.getElementById('inline-license-file-input')?.click()}
              style={{
                border: `2px dashed ${dragOverDropzone ? '#8b5cf6' : 'rgba(139, 92, 246, 0.4)'}`,
                background: dragOverDropzone ? 'rgba(139, 92, 246, 0.15)' : 'rgba(139, 92, 246, 0.05)',
                borderRadius: '0.75rem',
                padding: '1.25rem',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <Upload size={24} color="#8b5cf6" />
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Drop <code>license.key</code> file here, or click to browse
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Instantly unpacks and applies the cryptographic activation certificate
              </div>
              <input
                id="inline-license-file-input"
                type="file"
                accept=".key,.txt"
                onChange={handleFileDrop}
                style={{ display: 'none' }}
              />
            </div>

            {/* Or Paste Key String Manually */}
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Or Paste Encrypted License Key String:
              </label>
              <div style={{ display: 'flex', gap: '0.65rem' }}>
                <input
                  type="text"
                  value={inlineKeyInput}
                  onChange={e => setInlineKeyInput(e.target.value)}
                  placeholder="e.g. BS-LIC-ED-eyJhbGciOiJFZDI1NTE5..."
                  style={{
                    flex: 1,
                    padding: '0.65rem 0.85rem',
                    borderRadius: '0.6rem',
                    border: '1px solid var(--glass-border)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    fontSize: '0.86rem',
                    fontFamily: 'monospace'
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleInlineActivation()}
                  disabled={activatingInline || !inlineKeyInput.trim()}
                  style={{
                    background: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
                    border: 'none',
                    borderRadius: '0.6rem',
                    padding: '0.65rem 1.35rem',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: activatingInline || !inlineKeyInput.trim() ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    boxShadow: '0 4px 14px rgba(139, 92, 246, 0.4)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <Key size={14} />
                  {activatingInline ? 'Activating...' : 'Activate Key'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── 2. ACTIVE MODULES & FEATURE MATRIX GRID ── */}
        {showFeatureChecklist && (
          <div style={{
            marginTop: '1rem',
            padding: '1.25rem',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--glass-border)',
            borderRadius: '0.85rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <CheckCircle2 size={17} color="#10b981" /> Active Module Checklist on This Machine
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {AVAILABLE_FEATURES.filter(f => !(license?.disabledFeatures || []).includes(f.id)).length} of {AVAILABLE_FEATURES.length} Modules Active
              </span>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '0.65rem'
            }}>
              {AVAILABLE_FEATURES.map(feat => {
                const isEnabled = !(license?.disabledFeatures || []).includes(feat.id);
                return (
                  <div
                    key={feat.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0.65rem 0.85rem',
                      background: isEnabled ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                      border: `1px solid ${isEnabled ? 'rgba(16, 185, 129, 0.25)' : 'var(--glass-border)'}`,
                      borderRadius: '0.65rem'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      {feat.icon}
                      <div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {feat.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          {feat.category}
                        </div>
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      padding: '0.2rem 0.5rem',
                      borderRadius: '0.35rem',
                      background: isEnabled ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.06)',
                      color: isEnabled ? '#10b981' : 'var(--text-tertiary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem'
                    }}>
                      {isEnabled ? 'Active ✅' : 'Locked 🔒'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Active System License Display */}
        {license?.isLicensed && license?.licenseKey && (
          <div style={{
            marginTop: '1rem',
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '0.85rem',
            padding: '1rem 1.25rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Key size={16} color="#10b981" />
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Active License Key on This Computer
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                  (Licensed for: <strong>{license.clientName}</strong> | Expires: <strong>{license.expiryDate}</strong> | <strong>{license.daysRemaining} days left</strong>)
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button
                  onClick={() => downloadDirectKeyFile(license.licenseKey)}
                  title="Direct 1-click download of binary license.key for USB stick"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    borderRadius: '0.5rem',
                    padding: '0.35rem 0.75rem',
                    color: '#10b981',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                >
                  <Download size={13} /> 💾 Download license.key
                </button>

                <button
                  onClick={() => downloadPdfCertificate()}
                  title="Generate high-resolution printable PDF Certificate"
                  style={{
                    background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                    border: 'none',
                    borderRadius: '0.5rem',
                    padding: '0.35rem 0.75rem',
                    color: '#fff',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    boxShadow: '0 2px 8px rgba(5, 150, 105, 0.3)'
                  }}
                >
                  <FileText size={13} /> 📄 PDF Certificate
                </button>

                <button
                  onClick={() => {
                    navigator.clipboard.writeText(license.licenseKey);
                    toast.success('Active license key copied!');
                  }}
                  style={{
                    background: '#10b981',
                    border: 'none',
                    borderRadius: '0.5rem',
                    padding: '0.35rem 0.75rem',
                    color: '#fff',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                >
                  <Copy size={13} /> Copy Key
                </button>
              </div>
            </div>

            <code style={{
              display: 'block',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--glass-border)',
              borderRadius: '0.5rem',
              padding: '0.65rem 0.85rem',
              fontSize: '0.82rem',
              color: '#10b981',
              fontFamily: 'Consolas, monospace',
              wordBreak: 'break-all',
              userSelect: 'all'
            }}>
              {license.licenseKey}
            </code>
          </div>
        )}
      </div>

      {/* ── CARD 2: SHIP MACHINE & CLIENT LICENSING PARAMETERS ── */}
      <div id="client-deployment-card" className="content-card" style={{ width: '100%', padding: '1.75rem', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', borderRadius: '1.25rem', boxSizing: 'border-box' }}>
        <h3 style={{ margin: '0 0 1.25rem', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '1.15rem', color: 'var(--text-primary)' }}>
          <Package size={20} color="#059669" /> Client Deployment &amp; Hardware Lock Settings
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
          {/* Client / Shop Name */}
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
              Client / Shop Business Name *
            </label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Rathod Krushi Seva Kendra"
              style={{
                width: '100%',
                padding: '0.65rem 0.85rem',
                borderRadius: '0.6rem',
                border: '1px solid var(--glass-border)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.88rem'
              }}
            />
          </div>

          {/* Client WhatsApp Number */}
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
              Client WhatsApp Mobile (Optional)
            </label>
            <input
              type="tel"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="e.g. 9876543210"
              style={{
                width: '100%',
                padding: '0.65rem 0.85rem',
                borderRadius: '0.6rem',
                border: '1px solid var(--glass-border)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.88rem'
              }}
            />
            <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>
              Used to dispatch license certificate directly to customer's WhatsApp.
            </div>
          </div>

          {/* Target Machine Code */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.35rem' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Target Machine Code (Hardware ID) *
              </label>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => { setTargetHwid(hwid || ''); toast.success('Locked to Host Computer (Build will activate directly on this PC)'); }}
                  style={{
                    fontSize: '0.72rem',
                    padding: '0.15rem 0.5rem',
                    borderRadius: '0.35rem',
                    border: '1px solid var(--glass-border)',
                    background: targetHwid === hwid ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-secondary)',
                    color: targetHwid === hwid ? '#10b981' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontWeight: 700
                  }}
                  title="Lock to this machine for immediate local testing"
                >
                  🖥️ This PC
                </button>
                <button
                  type="button"
                  onClick={() => { setTargetHwid('UNIVERSAL'); toast.success('Set to Universal Mode (Runs on any client PC without hardware lock)'); }}
                  style={{
                    fontSize: '0.72rem',
                    padding: '0.15rem 0.5rem',
                    borderRadius: '0.35rem',
                    border: '1px solid var(--glass-border)',
                    background: targetHwid === 'UNIVERSAL' ? 'rgba(59, 130, 246, 0.2)' : 'var(--bg-secondary)',
                    color: targetHwid === 'UNIVERSAL' ? '#3b82f6' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontWeight: 700
                  }}
                  title="Universal license - runs on any client computer"
                >
                  🌐 Universal
                </button>
              </div>
            </div>
            <input
              type="text"
              required
              value={targetHwid}
              onChange={(e) => setTargetHwid(e.target.value)}
              placeholder="e.g. BS-MACH-7823-2A7C-0E91-158C or UNIVERSAL"
              style={{
                width: '100%',
                padding: '0.65rem 0.85rem',
                borderRadius: '0.6rem',
                border: '1px solid var(--glass-border)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.88rem',
                fontFamily: 'Consolas, monospace'
              }}
            />
            <div style={{ fontSize: '0.74rem', marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              {targetHwid === hwid ? (
                <span style={{ color: '#10b981', fontWeight: 600 }}>✔ Bound to Host Machine (Build will activate immediately on this PC)</span>
              ) : targetHwid === 'UNIVERSAL' ? (
                <span style={{ color: '#3b82f6', fontWeight: 600 }}>🌐 Universal Mode (Air-Gapped: Works on any client PC without lock)</span>
              ) : targetHwid ? (
                <span style={{ color: '#f59e0b', fontWeight: 600 }}>🔒 Remote Client Lock: Bound to remote PC {targetHwid}</span>
              ) : (
                <span style={{ color: 'var(--text-tertiary)' }}>Choose "This PC" for local testing, "Universal" for all PCs, or enter client HWID.</span>
              )}
            </div>
          </div>

          {/* Validity Preset */}
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
              License Expiry &amp; Validity Period
            </label>
            <select
              value={validityPreset}
              onChange={(e) => setValidityPreset(e.target.value)}
              style={{
                width: '100%',
                padding: '0.65rem 0.85rem',
                borderRadius: '0.6rem',
                border: '1px solid var(--glass-border)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                fontSize: '0.88rem'
              }}
            >
              <option value="1">1 Month Trial</option>
              <option value="3">3 Months Quarter</option>
              <option value="6">6 Months Half-Year</option>
              <option value="12">1 Year Annual License (Recommended)</option>
              <option value="36">3 Years Commercial</option>
              <option value="LIFETIME">Lifetime Perpetual Access</option>
              <option value="CUSTOM">Custom Expiry Date</option>
            </select>
          </div>

          {/* Custom Date Picker if CUSTOM selected */}
          {validityPreset === 'CUSTOM' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                Pick Custom Expiry Date
              </label>
              <input
                type="date"
                value={customExpiryDate}
                onChange={(e) => setCustomExpiryDate(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '0.6rem',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.88rem'
                }}
              />
            </div>
          )}
        </div>

        {/* ── CARD 3: TOGGLEABLE MODULES ("DISABLE AN FUNCTION OPTION") ── */}
        <div style={{
          marginTop: '1.5rem',
          paddingTop: '1.5rem',
          borderTop: '1px solid var(--glass-border)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Sliders size={18} color="#059669" /> Feature-Level Access Control (Disable Specific Functions)
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                Selectively disable specific modules for this client ship build. Disabled functions are cryptographically blocked in license keys and hidden in navigation.
              </div>
            </div>

            {/* Quick Presets */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleSelectAllFeatures}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '0.45rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  background: disabledFeatureIds.length === 0 ? 'rgba(5, 150, 105, 0.2)' : 'var(--bg-secondary)',
                  color: disabledFeatureIds.length === 0 ? '#059669' : 'var(--text-secondary)',
                  border: '1px solid var(--glass-border)',
                  cursor: 'pointer'
                }}
              >
                Enable All ({AVAILABLE_FEATURES.length})
              </button>

              <button
                type="button"
                onClick={handleStandardAgriPreset}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '0.45rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--glass-border)',
                  cursor: 'pointer'
                }}
              >
                🌾 Agri-Special
              </button>

              <button
                type="button"
                onClick={handleMinimalCorePreset}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '0.45rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--glass-border)',
                  cursor: 'pointer'
                }}
              >
                🔒 Core Sync Only
              </button>
            </div>
          </div>

          {/* 1-Click Packaging Tiers */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0.85rem',
            marginBottom: '1.25rem'
          }}>
            {/* Tier 1: Starter */}
            <button
              type="button"
              onClick={() => handleApplyTier('STARTER')}
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '0.75rem',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                background: 'rgba(245, 158, 11, 0.05)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                🥉 Starter Tier (10 Modules)
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Core Billing, Stock Aging, Day Book &amp; GST statutory reports.
              </div>
            </button>

            {/* Tier 2: Growth */}
            <button
              type="button"
              onClick={() => handleApplyTier('GROWTH')}
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '0.75rem',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                background: 'rgba(56, 189, 248, 0.06)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                🥈 Growth Tier (22 Modules)
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Core + WhatsApp Invoices + Contact Studio + Passbooks + Loyalty + Churn AI.
              </div>
            </button>

            {/* Tier 3: Agri-Dealer Pro */}
            <button
              type="button"
              onClick={() => handleApplyTier('AGRI_PRO')}
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '0.75rem',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                background: 'rgba(16, 185, 129, 0.06)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                🌾 Agri-Dealer Pro (23 Modules)
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Sathi Government Bridge + Crop Sprays + Pesticide Registers + Passbooks.
              </div>
            </button>

            {/* Tier 4: CA Auditor Read-Only */}
            <button
              type="button"
              onClick={() => handleApplyTier('CA_AUDITOR')}
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '0.75rem',
                border: '1px solid rgba(168, 85, 247, 0.4)',
                background: 'rgba(168, 85, 247, 0.06)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#a855f7', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                💼 CA Auditor Read-Only (14 Modules)
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Exclusively GST, P&amp;L, Balance Sheet, Cash Flow, Day Book &amp; Reports.
              </div>
            </button>

            {/* Tier 5: Multi-Branch Chain */}
            <button
              type="button"
              onClick={() => handleApplyTier('MULTI_BRANCH')}
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '0.75rem',
                border: '1px solid rgba(236, 72, 153, 0.4)',
                background: 'rgba(236, 72, 153, 0.06)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#ec4899', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                🏢 Multi-Branch &amp; Chain (30 Modules)
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Multi-counter LAN mesh, multi-workstation seats, and cloud backups.
              </div>
            </button>

            {/* Tier 6: Enterprise Full Suite */}
            <button
              type="button"
              onClick={() => handleApplyTier('ENTERPRISE')}
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '0.75rem',
                border: '1px solid rgba(16, 185, 129, 0.5)',
                background: 'rgba(16, 185, 129, 0.1)',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.3rem',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                🥇 Enterprise Full Suite (All 30 Modules)
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                Zero restrictions: AI CFO, 2-Way Bot, Sathi, Passbooks &amp; Vendor Portal.
              </div>
            </button>
          </div>

          {/* ── SEARCH & CATEGORY FILTER BAR ── */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            padding: '0.75rem 1rem',
            background: 'var(--bg-secondary)',
            borderRadius: '0.75rem',
            border: '1px solid var(--border-subtle)',
            marginBottom: '1rem'
          }}>
            {/* Search Input */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '220px' }}>
              <Search size={15} color="var(--text-tertiary)" />
              <input
                type="text"
                placeholder="Search modules (e.g. WhatsApp, AI CFO, Sathi, Bot, Expiry)..."
                value={featureSearchQuery}
                onChange={(e) => setFeatureSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem'
                }}
              />
              {featureSearchQuery && (
                <button
                  type="button"
                  onClick={() => setFeatureSearchQuery('')}
                  style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '0.75rem' }}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Category Pills */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
              {[
                { id: 'ALL', label: `All (${AVAILABLE_FEATURES.length})` },
                { id: 'Communication', label: 'Communication' },
                { id: 'Finance', label: 'Finance' },
                { id: 'CRM', label: 'CRM' },
                { id: 'Inventory', label: 'Inventory' },
                { id: 'Agriculture', label: 'Agri' },
                { id: 'Compliance', label: 'Compliance' },
                { id: 'Infrastructure', label: 'System' }
              ].map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFeatureCategoryFilter(cat.id)}
                  style={{
                    padding: '0.25rem 0.55rem',
                    borderRadius: '0.45rem',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    border: featureCategoryFilter === cat.id ? '1px solid #10b981' : '1px solid transparent',
                    background: featureCategoryFilter === cat.id ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-elevated)',
                    color: featureCategoryFilter === cat.id ? '#10b981' : 'var(--text-tertiary)',
                    cursor: 'pointer'
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* ── MODULE ACTIONS & CLIENT EXPERIENCE MODE BAR ── */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
            padding: '0.65rem 0.95rem',
            background: 'rgba(255, 255, 255, 0.02)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '0.65rem',
            marginBottom: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleToggleCurrentCategory}
                style={{
                  padding: '0.3rem 0.75rem',
                  borderRadius: '0.45rem',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  background: 'rgba(59, 130, 246, 0.12)',
                  border: '1px solid rgba(59, 130, 246, 0.3)',
                  color: '#38bdf8',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                ⇄ Toggle All in View ({displayedFeatures.length})
              </button>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                Showing {displayedFeatures.length} modules • {displayedFeatures.filter(f => disabledFeatureIds.includes(f.id)).length} disabled
              </span>
            </div>

            {/* Client Display Experience Mode */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                Client Screen Mode:
              </span>
              <button
                type="button"
                onClick={() => {
                  setFeatureLockMode('stealth');
                  toast.success('Stealth Mode: Disabled features will be completely hidden from the client screen.');
                }}
                title="Completely remove disabled modules from client screen and menus (Client never knows they exist)"
                style={{
                  padding: '0.3rem 0.65rem',
                  borderRadius: '0.45rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  border: featureLockMode === 'stealth' ? '1px solid #10b981' : '1px solid var(--border-subtle)',
                  background: featureLockMode === 'stealth' ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-secondary)',
                  color: featureLockMode === 'stealth' ? '#10b981' : 'var(--text-tertiary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem'
                }}
              >
                👻 Stealth (Hidden)
              </button>

              <button
                type="button"
                onClick={() => {
                  setFeatureLockMode('teaser');
                  toast.success('Teaser Mode: Disabled features will show with 🔒 badge and an upgrade showcase screen.');
                }}
                title="Show disabled modules in menu with 🔒 UPGRADE badge and an upgrade contact screen when clicked"
                style={{
                  padding: '0.3rem 0.65rem',
                  borderRadius: '0.45rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  border: featureLockMode === 'teaser' ? '1px solid #f59e0b' : '1px solid var(--border-subtle)',
                  background: featureLockMode === 'teaser' ? 'rgba(245, 158, 11, 0.2)' : 'var(--bg-secondary)',
                  color: featureLockMode === 'teaser' ? '#f59e0b' : 'var(--text-tertiary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem'
                }}
              >
                🔒 Teaser (Upsell Badge)
              </button>
            </div>
          </div>

          {/* Features Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: '0.85rem'
          }}>
            {displayedFeatures.map(feat => {
              const isDisabled = disabledFeatureIds.includes(feat.id);
              return (
                <div
                  key={feat.id}
                  onClick={() => toggleFeature(feat.id)}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '0.75rem',
                    border: isDisabled ? '1px dashed rgba(239, 68, 68, 0.35)' : '1px solid rgba(16, 185, 129, 0.3)',
                    background: isDisabled ? 'rgba(239, 68, 68, 0.04)' : 'rgba(16, 185, 129, 0.05)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.75rem',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ marginTop: '2px' }}>
                    {feat.icon}
                  </div>

                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: isDisabled ? 'var(--text-tertiary)' : 'var(--text-primary)', textDecoration: isDisabled ? 'line-through' : 'none' }}>
                        {feat.name}
                      </span>
                      <span style={{
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        padding: '0.1rem 0.4rem',
                        borderRadius: '0.3rem',
                        background: isDisabled ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                        color: isDisabled ? '#ef4444' : '#10b981'
                      }}>
                        {isDisabled ? 'DISABLED' : 'ACTIVE'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', lineHeight: 1.35 }}>
                      {feat.desc}
                    </div>
                    <div style={{ marginTop: '0.35rem', display: 'inline-block', fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-tertiary)', background: 'var(--bg-elevated)', padding: '0.05rem 0.35rem', borderRadius: '0.25rem', border: '1px solid var(--border-subtle)' }}>
                      {feat.category}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── CARD 4: GENERATION & SHIP ACTIONS ── */}
        <div style={{
          marginTop: '1.75rem',
          paddingTop: '1.5rem',
          borderTop: '1px solid var(--glass-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Summary: Bound to <strong>{targetHwid || 'Host PC'}</strong> | Valid until <strong>{calculateEffectiveExpiry()}</strong> | <strong>{AVAILABLE_FEATURES.length - disabledFeatureIds.length}</strong> of {AVAILABLE_FEATURES.length} Modules Active | <span style={{ color: '#ec4899', fontWeight: 700 }}>✓ Busy Formatting Vault &amp; Templates Auto-Packaged</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {/* Generate Key & Details TXT */}
            <button
              onClick={handleGenerateLicenseKey}
              disabled={generatingKey}
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.65rem',
                padding: '0.65rem 1.25rem',
                color: 'var(--text-primary)',
                fontSize: '0.88rem',
                fontWeight: 600,
                cursor: generatingKey ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}
            >
              <Key size={16} color="#059669" />
              {generatingKey ? 'Signing...' : 'Generate License Key & TXT'}
            </button>

            {/* Package & Ship Archive */}
            <button
              onClick={handleBuildShipPackage}
              disabled={packagingShip}
              style={{
                background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                border: 'none',
                borderRadius: '0.65rem',
                padding: '0.65rem 1.45rem',
                color: '#fff',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: packagingShip ? 'wait' : 'pointer',
                boxShadow: '0 4px 15px rgba(5, 150, 105, 0.4)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}
            >
              <Package size={16} />
              {packagingShip ? 'Bundling & Compressing Archive...' : 'Generate Ship Archive (.zip / .rar)'}
            </button>

            {/* Build Single-File Setup .exe */}
            <button
              onClick={handleBuildSetupExe}
              disabled={buildingSetupExe}
              style={{
                background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                border: 'none',
                borderRadius: '0.65rem',
                padding: '0.65rem 1.45rem',
                color: '#fff',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: buildingSetupExe ? 'wait' : 'pointer',
                boxShadow: '0 4px 15px rgba(37, 99, 235, 0.4)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}
            >
              <Download size={16} />
              {buildingSetupExe ? 'Compiling Inno Setup (.exe)...' : 'Build Setup Wizard (.exe)'}
            </button>
          </div>
        </div>
      </div>

      {/* ── CARD 5: GENERATED LICENSE RESULT & TXT FILE PREVIEW ── */}
      {generatedResult && (
        <div className="content-card" style={{ width: '100%', padding: '1.75rem', background: 'rgba(5, 150, 105, 0.06)', border: '1px solid rgba(5, 150, 105, 0.3)', borderRadius: '1.25rem', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#059669', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.2rem' }}>
                Cryptographic License Certificate Ready
              </div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>
                License for {generatedResult.payload.client}
              </h3>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                onClick={() => downloadDirectKeyFile(generatedResult.licenseKey)}
                title="Direct 1-Click download of raw license.key file for USB / offline activation"
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  borderRadius: '0.55rem',
                  padding: '0.5rem 0.9rem',
                  color: '#10b981',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
              >
                <Download size={14} /> 💾 Download license.key
              </button>

              <button
                onClick={() => downloadPdfCertificate({
                  clientName: generatedResult.payload.client,
                  targetHwid: generatedResult.targetHwid,
                  expiryDate: generatedResult.expiryDate,
                  licenseKey: generatedResult.licenseKey,
                  disabledFeatures: generatedResult.disabledFeatures || [],
                  tier: generatedResult.tier || 'Enterprise',
                  maxUsers: generatedResult.payload?.maxUsers || 5,
                  notes: generatedResult.payload?.notes || ''
                })}
                title="Download high-resolution official A4 printable PDF certificate"
                style={{
                  background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                  border: 'none',
                  borderRadius: '0.55rem',
                  padding: '0.5rem 0.9rem',
                  color: '#fff',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  boxShadow: '0 2px 10px rgba(5, 150, 105, 0.3)'
                }}
              >
                <FileText size={14} /> 📄 Official PDF Certificate
              </button>

              <button
                onClick={() => downloadTextFile(`${generatedResult.payload.client.replace(/\s+/g, '_')}_license_details.txt`, generatedResult.txtContent)}
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.55rem',
                  padding: '0.5rem 0.9rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
              >
                <Download size={14} /> license_details.txt
              </button>

              <button
                onClick={handleApplyToThisMachine}
                style={{
                  background: '#059669',
                  border: 'none',
                  borderRadius: '0.55rem',
                  padding: '0.5rem 0.9rem',
                  color: '#fff',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
              >
                <Sparkles size={14} /> Apply to This Machine Now
              </button>
            </div>
          </div>

          {/* Key and QR display */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ background: '#fff', padding: '6px', borderRadius: '6px', flexShrink: 0 }}>
              <QRCode value={generatedResult.licenseKey} size={72} />
            </div>

            <div style={{ flex: 1, minWidth: '220px' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', marginBottom: '0.25rem' }}>Cryptographic License Key:</div>
              <code style={{ fontSize: '0.82rem', color: '#059669', fontFamily: 'Consolas, monospace', wordBreak: 'break-all', display: 'block', background: 'var(--bg-elevated)', padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid var(--glass-border)' }}>
                {generatedResult.licenseKey}
              </code>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(generatedResult.licenseKey);
                  setCopiedKey(true);
                  toast.success('License key copied to clipboard!');
                  setTimeout(() => setCopiedKey(false), 2000);
                }}
                style={{
                  background: copiedKey ? '#10b981' : 'var(--bg-elevated)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.55rem',
                  padding: '0.5rem 0.9rem',
                  color: copiedKey ? '#fff' : 'var(--text-primary)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
              >
                {copiedKey ? <Check size={14} /> : <Copy size={14} />} {copiedKey ? 'Copied' : 'Copy Key'}
              </button>

              <button
                onClick={() => sendLicenseWhatsApp({
                  clientPhone,
                  clientName,
                  licenseKey: generatedResult.licenseKey,
                  hwid: generatedResult.targetHwid,
                  expiryDate: generatedResult.expiryDate,
                  tier: generatedResult.tier || 'Enterprise'
                })}
                style={{
                  background: '#25d366',
                  border: 'none',
                  borderRadius: '0.55rem',
                  padding: '0.5rem 0.9rem',
                  color: '#000',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
              >
                <MessageSquare size={14} /> Send via WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CARD 6b: STANDALONE INNO SETUP (.EXE) READY ── */}
      {setupExeResult && (
        <div className="content-card" style={{ width: '100%', padding: '1.75rem', background: 'rgba(37, 99, 235, 0.08)', border: '1px solid rgba(37, 99, 235, 0.4)', borderRadius: '1.25rem', boxSizing: 'border-box', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '0.75rem', background: 'rgba(37, 99, 235, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6' }}>
              <Download size={24} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-primary)' }}>
                Single-File Windows Setup (.exe) Ready!
              </h3>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Branded Inno Setup installer for <strong>{setupExeResult.manifest?.clientName || clientName}</strong>. Installs to <code>C:\BusySync</code> with Desktop &amp; Start Menu shortcuts, and Firewall Port 3001 configured.
              </p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '0.75rem', marginBottom: '1.25rem' }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Setup Executable</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>{setupExeResult.fileName}</div>
              <div style={{ fontSize: '0.76rem', color: '#3b82f6', marginTop: '0.2rem' }}>Size: {setupExeResult.fileSizeMb} MB</div>
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Target Installation Path</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>C:\BusySync</div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Admin Privileges &amp; Firewall Rule Included</div>
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Integrity Checksum (SHA-256)</div>
              <div style={{ fontSize: '0.74rem', fontFamily: 'monospace', color: 'var(--text-secondary)', marginTop: '0.2rem', wordBreak: 'break-all' }}>{setupExeResult.sha256?.slice(0, 24)}...</div>
            </div>
          </div>

          {/* Linked License Key Box Embedded in Build */}
          {(setupExeResult.licenseKey || generatedResult?.licenseKey) && (
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--glass-border)',
              borderRadius: '0.75rem',
              padding: '0.85rem 1rem',
              marginBottom: '1.25rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Key size={15} color="#10b981" />
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase' }}>
                    Linked Client License Key (Pre-Installed in Setup)
                  </span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                    (Hardware Code: <code style={{ color: 'var(--text-primary)' }}>{setupExeResult.targetHwid || targetHwid || 'Host PC'}</code>)
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <button
                    onClick={() => downloadDirectKeyFile(setupExeResult.licenseKey || generatedResult?.licenseKey)}
                    type="button"
                    style={{
                      background: 'rgba(16, 185, 129, 0.15)',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      borderRadius: '0.4rem',
                      padding: '0.25rem 0.6rem',
                      fontSize: '0.74rem',
                      color: '#10b981',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem'
                    }}
                  >
                    <Download size={12} /> 💾 license.key
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(setupExeResult.licenseKey || generatedResult?.licenseKey);
                      toast.success('Setup license key copied!');
                    }}
                    type="button"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.4rem',
                      padding: '0.25rem 0.6rem',
                      fontSize: '0.74rem',
                      color: 'var(--text-primary)',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem'
                    }}
                  >
                    <Copy size={12} /> Copy Key
                  </button>
                </div>
              </div>
              <code style={{
                display: 'block',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.45rem',
                padding: '0.5rem 0.75rem',
                fontSize: '0.78rem',
                color: '#10b981',
                fontFamily: 'Consolas, monospace',
                wordBreak: 'break-all'
              }}>
                {setupExeResult.licenseKey || generatedResult?.licenseKey}
              </code>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {(() => {
              const exeDirectUrl = getBackendDownloadUrl(setupExeResult.fileName, setupExeResult.downloadUrl);
              return (
                <>
                  <a
                    href={exeDirectUrl}
                    download={setupExeResult.fileName}
                    style={{
                      background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                      color: '#fff',
                      textDecoration: 'none',
                      borderRadius: '0.65rem',
                      padding: '0.65rem 1.35rem',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      boxShadow: '0 4px 15px rgba(37, 99, 235, 0.4)'
                    }}
                  >
                    <Download size={16} /> Download {setupExeResult.fileName}
                  </a>

                  <button
                    onClick={() => {
                      const link = document.createElement('a');
                      link.href = exeDirectUrl;
                      link.setAttribute('download', setupExeResult.fileName);
                      document.body.appendChild(link);
                      link.click();
                      document.body.removeChild(link);
                      toast.success(`Direct download started: ${setupExeResult.fileName}`);
                    }}
                    style={{
                      background: 'rgba(37, 99, 235, 0.15)',
                      border: '1px solid rgba(37, 99, 235, 0.5)',
                      color: '#3b82f6',
                      borderRadius: '0.65rem',
                      padding: '0.65rem 1.15rem',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}
                    title="Direct save without browser preview"
                  >
                    <Download size={15} /> Force Save File
                  </button>

                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(exeDirectUrl);
                      toast.success('Direct Setup Download URL copied to clipboard!');
                    }}
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      borderRadius: '0.65rem',
                      padding: '0.65rem 1.15rem',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}
                  >
                    <Copy size={15} /> Copy Setup Link
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* ── CARD 6: SHIP PACKAGE BUILD OUTPUT (.ZIP ARCHIVE READY) ── */}
      {shipPackageResult && (
        <div className="content-card" style={{ width: '100%', padding: '1.75rem', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.4)', borderRadius: '1.25rem', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '0.75rem', background: 'rgba(16, 185, 129, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
              <Package size={24} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-primary)' }}>
                Ship Archive Successfully Packaged!
              </h3>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
                Complete offline installation package with pre-bundled <code>license.key</code>, <code>license_details.txt</code>, and portable launcher scripts.
              </p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '0.75rem', marginBottom: '1.25rem' }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Package Archive (.zip)</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>{shipPackageResult.archiveFileName}</div>
              <div style={{ fontSize: '0.76rem', color: '#10b981', marginTop: '0.2rem' }}>Size: {shipPackageResult.archiveSizeMb} MB</div>
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Included License Details</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>{shipPackageResult.txtFileName}</div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Bound to: {shipPackageResult.targetHwid}</div>
            </div>

            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700 }}>Busy Formatting &amp; Templates</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#ec4899', marginTop: '0.2rem' }}>
                {shipPackageResult.formatFilesCount ?? 11} Templates ({shipPackageResult.formatCategoriesCount ?? 9} Categories)
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>Pre-seeded in client database dev.db</div>
            </div>
          </div>


          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {(() => {
              const zipDirectUrl = getBackendDownloadUrl(shipPackageResult.archiveFileName, shipPackageResult.downloadZipUrl);
              const txtDirectUrl = getBackendDownloadUrl(shipPackageResult.txtFileName, shipPackageResult.downloadTxtUrl);
              return (
                <>
                  <a
                    href={zipDirectUrl}
                    download={shipPackageResult.archiveFileName}
                    style={{
                      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      color: '#fff',
                      textDecoration: 'none',
                      borderRadius: '0.65rem',
                      padding: '0.65rem 1.35rem',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      boxShadow: '0 4px 15px rgba(16, 185, 129, 0.4)'
                    }}
                  >
                    <Download size={16} /> Download {shipPackageResult.archiveFileName}
                  </a>

                  <a
                    href={txtDirectUrl}
                    download={shipPackageResult.txtFileName}
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-primary)',
                      textDecoration: 'none',
                      borderRadius: '0.65rem',
                      padding: '0.65rem 1.15rem',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}
                  >
                    <FileText size={15} /> Download license_details.txt
                  </a>
                </>
              );
            })()}

            <button
              onClick={() => sendLicenseWhatsApp({
                clientPhone,
                clientName,
                licenseKey: shipPackageResult.licenseKey,
                hwid: shipPackageResult.targetHwid,
                expiryDate: shipPackageResult.expiryDate,
                tier: 'Enterprise Shipped'
              })}
              style={{
                background: '#25d366',
                border: 'none',
                borderRadius: '0.65rem',
                padding: '0.65rem 1.15rem',
                color: '#000',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}
            >
              <MessageSquare size={15} /> Send to WhatsApp
            </button>
          </div>
        </div>
      )}

      {/* ── CARD 4: 🛡️ SECURITY, ANTI-TAMPERING & LAN MULTI-USER SEATS MONITOR ── */}
      <div className="content-card" style={{ width: '100%', padding: '1.75rem', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', borderRadius: '1.25rem', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h3 style={{ margin: '0 0 0.35rem', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '1.2rem', color: 'var(--text-primary)' }}>
              <ShieldCheck size={22} color="#059669" /> Commercial Security, Anti-Tampering &amp; LAN Multi-User Seats
            </h3>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
              Advanced ERP defense mechanisms: Asymmetric Ed25519 digital signatures, monotonic clock rollback protection, and LAN concurrent workstation seat control.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={() => {
                fetchSeats();
                fetchSecurityInfo();
                toast.success('Security telemetry updated');
              }}
              type="button"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.55rem',
                padding: '0.45rem 0.75rem',
                color: 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              <RefreshCw size={13} /> Refresh Telemetry
            </button>
          </div>
        </div>

        {/* 3 Pillars Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
          
          {/* Pillar 1: Asymmetric Cryptography */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            padding: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  <ShieldCheck size={18} color="#38bdf8" /> Asymmetric Signing (Ed25519)
                </span>
                <span style={{
                  padding: '0.2rem 0.6rem',
                  borderRadius: '999px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  background: 'rgba(56, 189, 248, 0.15)',
                  color: '#38bdf8'
                }}>
                  ACTIVE (v3)
                </span>
              </div>
              <p style={{ margin: '0 0 0.85rem', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Master licenses are cryptographically signed using your <strong>Private Key</strong>. Client distributions only carry the <strong>Public Key</strong> to verify.
              </p>
              <div style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.6rem',
                padding: '0.65rem 0.85rem',
                fontSize: '0.75rem',
                color: '#10b981',
                fontFamily: 'Consolas, monospace',
                lineHeight: 1.4
              }}>
                <div style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem', marginBottom: '0.2rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Verification Mode:
                </div>
                ✔ Client CANNOT forge licenses (Private key excluded from builds)
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid rgba(148, 163, 184, 0.1)', paddingTop: '0.75rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                Curve25519 (256-bit security)
              </span>
              <button
                onClick={() => {
                  if (securityInfo?.asymmetricCryptography?.publicKeyPem) {
                    navigator.clipboard.writeText(securityInfo.asymmetricCryptography.publicKeyPem);
                    toast.success('Public Key PEM copied to clipboard');
                  } else {
                    toast.success('Authority Public Key verified');
                  }
                }}
                style={{
                  background: 'rgba(56, 189, 248, 0.12)',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                  color: '#38bdf8',
                  borderRadius: '0.45rem',
                  padding: '0.3rem 0.65rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                <Copy size={12} /> Copy Public Key
              </button>
            </div>
          </div>

          {/* Pillar 2: System Clock Rollback Protection */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            padding: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  <Clock size={18} color="#a855f7" /> Clock Rollback Protection
                </span>
                <span style={{
                  padding: '0.2rem 0.6rem',
                  borderRadius: '999px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  background: clockStatus?.status === 'CLOCK_ROLLBACK_DETECTED' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(168, 85, 247, 0.15)',
                  color: clockStatus?.status === 'CLOCK_ROLLBACK_DETECTED' ? '#ef4444' : '#a855f7'
                }}>
                  {clockStatus?.status === 'CLOCK_ROLLBACK_DETECTED' ? 'TAMPER DETECTED' : 'SYNCHRONIZED'}
                </span>
              </div>
              <p style={{ margin: '0 0 0.85rem', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Prevents clients from winding Windows date backward to cheat license expiration. Monotonically watermarked with HMAC signature in multi-storage vaults.
              </p>
              <div style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.6rem',
                padding: '0.65rem 0.85rem',
                fontSize: '0.75rem',
                color: 'var(--text-primary)',
                lineHeight: 1.4
              }}>
                <div style={{ color: 'var(--text-tertiary)', fontSize: '0.68rem', marginBottom: '0.2rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Protection Rules:
                </div>
                <div>• Auto-lock: <code style={{ color: '#ef4444' }}>TIME_TAMPER_DETECTED</code></div>
                <div>• NTP Tolerance: <strong>15 minutes</strong> (drift allowance)</div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid rgba(148, 163, 184, 0.1)', paddingTop: '0.75rem' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                Watermark: {clockStatus?.lastSeenIso ? new Date(clockStatus.lastSeenIso).toLocaleTimeString('en-IN') : 'Active'}
              </span>
              <button
                onClick={async () => {
                  setResyncingClock(true);
                  await resyncClockWatermark();
                  setResyncingClock(false);
                }}
                disabled={resyncingClock}
                style={{
                  background: 'rgba(168, 85, 247, 0.12)',
                  border: '1px solid rgba(168, 85, 247, 0.3)',
                  color: '#a855f7',
                  borderRadius: '0.45rem',
                  padding: '0.3rem 0.65rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: resyncingClock ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                <RefreshCw size={12} className={resyncingClock ? 'spin' : ''} /> {resyncingClock ? 'Resyncing...' : 'Resync Watermark'}
              </button>
            </div>
          </div>

          {/* Pillar 3: LAN Multi-User Seats */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '1rem',
            padding: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '1rem'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  <Wifi size={18} color="#f59e0b" /> Multi-User LAN Seats
                </span>
                <span style={{
                  padding: '0.2rem 0.6rem',
                  borderRadius: '999px',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: '#f59e0b'
                }}>
                  {seatsData?.count || 1} / {license?.maxUsers || 5} SEATS
                </span>
              </div>
              <p style={{ margin: '0 0 0.85rem', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Billing counters &amp; back-office PCs on shop LAN connect to this server seamlessly. Excess workstations beyond maxUsers are automatically locked.
              </p>
              
              {/* Progress bar */}
              <div style={{ marginBottom: '0.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                  <span>Seat Capacity</span>
                  <span><strong>{seatsData?.available ?? (license?.maxUsers - (seatsData?.count || 1))}</strong> seats available</span>
                </div>
                <div style={{ height: '8px', background: 'var(--bg-elevated)', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%',
                    width: `${Math.min(100, (((seatsData?.count || 1) / (license?.maxUsers || 5)) * 100))}%`,
                    background: (seatsData?.count || 1) >= (license?.maxUsers || 5) ? '#ef4444' : '#f59e0b',
                    borderRadius: '999px',
                    transition: 'width 0.3s ease'
                  }} />
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid rgba(148, 163, 184, 0.1)', paddingTop: '0.75rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                Host console + LAN counters
              </span>
              <span style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 600 }}>
                ● Auto-heartbeat (10m)
              </span>
            </div>
          </div>

        </div>

        {/* Live Connected LAN Counters / Workstations Table */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '1rem',
          padding: '1.25rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h4 style={{ margin: 0, fontSize: '0.92rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Monitor size={17} color="#059669" /> Active LAN Workstations &amp; Billing Counters ({seatsData?.seats?.length || 1})
            </h4>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
              Server LAN IP: <code style={{ color: '#059669' }}>{seatsData?.hostIps?.find(ip => ip.startsWith('192.168.') || ip.startsWith('10.')) || '127.0.0.1'}</code>
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.65rem 0.75rem', fontWeight: 700 }}>Workstation / Terminal</th>
                  <th style={{ padding: '0.65rem 0.75rem', fontWeight: 700 }}>Network IP</th>
                  <th style={{ padding: '0.65rem 0.75rem', fontWeight: 700 }}>Seat Type</th>
                  <th style={{ padding: '0.65rem 0.75rem', fontWeight: 700 }}>Activity</th>
                  <th style={{ padding: '0.65rem 0.75rem', fontWeight: 700, textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {(seatsData?.seats && seatsData.seats.length > 0) ? (
                  seatsData.seats.map((seat, idx) => (
                    <tr key={seat.ip || idx} style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.08)' }}>
                      <td style={{ padding: '0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          {seat.isHost ? <Server size={14} color="#059669" /> : <Monitor size={14} color="#f59e0b" />}
                          {seat.terminal || `Counter (${seat.ip})`}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>
                          {seat.userAgent || 'Web Browser'}
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <code style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontFamily: 'Consolas, monospace' }}>
                          {seat.ip}
                        </code>
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        <span style={{
                          padding: '0.2rem 0.5rem',
                          borderRadius: '0.4rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: seat.isHost ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                          color: seat.isHost ? '#10b981' : '#f59e0b'
                        }}>
                          {seat.isHost ? 'Primary Host Server (Seat #1)' : 'LAN Billing Terminal'}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem', color: 'var(--text-secondary)' }}>
                        <div>{seat.requestsCount || 1} requests</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>
                          {seat.idleMinutes ? `${seat.idleMinutes}m ago` : 'Active now'}
                        </div>
                      </td>
                      <td style={{ padding: '0.75rem', textAlign: 'right' }}>
                        {seat.isHost ? (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                            Permanent Host
                          </span>
                        ) : (
                          <button
                            onClick={async () => {
                              setDisconnectingIp(seat.ip);
                              await releaseWorkstationSeat(seat.ip);
                              setDisconnectingIp(null);
                            }}
                            disabled={disconnectingIp === seat.ip}
                            style={{
                              background: 'rgba(239, 68, 68, 0.12)',
                              border: '1px solid rgba(239, 68, 68, 0.3)',
                              color: '#ef4444',
                              borderRadius: '0.45rem',
                              padding: '0.3rem 0.65rem',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              cursor: disconnectingIp === seat.ip ? 'wait' : 'pointer'
                            }}
                          >
                            {disconnectingIp === seat.ip ? 'Disconnecting...' : 'Disconnect Seat'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.08)' }}>
                    <td style={{ padding: '0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <Server size={14} color="#059669" /> Server Host Terminal (Primary)
                      </div>
                    </td>
                    <td style={{ padding: '0.75rem' }}>
                      <code style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontFamily: 'Consolas, monospace' }}>
                        127.0.0.1
                      </code>
                    </td>
                    <td style={{ padding: '0.75rem' }}>
                      <span style={{ padding: '0.2rem 0.5rem', borderRadius: '0.4rem', fontSize: '0.7rem', fontWeight: 700, background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                        Primary Host Server (Seat #1)
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem', color: 'var(--text-secondary)' }}>
                      Active Console
                    </td>
                    <td style={{ padding: '0.75rem', textAlign: 'right' }}>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>Permanent Host</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ── CARD 5: CLIENT LICENSE DATABASE, SEARCH, ANALYTICS & RENEWAL TRACKER ── */}
      <div className="content-card" style={{ width: '100%', padding: '1.75rem', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', borderRadius: '1.25rem', boxSizing: 'border-box' }}>
        
        {/* Header & Main Actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h3 style={{ margin: '0 0 0.35rem', display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '1.2rem', color: 'var(--text-primary)' }}>
              <Database size={22} color="#059669" /> Client License Database, Analytics &amp; Renewal Engine
            </h3>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
              Historical registry of all licenses issued from this machine. Search clients, track upcoming renewals, dispatch WhatsApp alerts, export AMC reports, or suspend delinquent client accounts.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {/* 1-Click Export to Excel */}
            <button
              onClick={exportLedgerToExcel}
              type="button"
              style={{
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                borderRadius: '0.55rem',
                padding: '0.5rem 0.95rem',
                color: '#fff',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                boxShadow: '0 2px 10px rgba(16, 185, 129, 0.3)'
              }}
            >
              <FileSpreadsheet size={15} /> Export to Excel (.xlsx)
            </button>

            <button
              onClick={fetchLedger}
              type="button"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.55rem',
                padding: '0.5rem 0.85rem',
                color: 'var(--text-primary)',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        {/* ── TOP KPI SUMMARY CARDS ── */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem'
        }}>
          {/* Total Registered */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '0.85rem',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.05em' }}>
                Total Clients Registered
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 900, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                {cleanLedger.length}
              </div>
            </div>
            <div style={{ width: '40px', height: '40px', borderRadius: '0.65rem', background: 'rgba(5, 150, 105, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
              <Database size={20} />
            </div>
          </div>

          {/* Active Licenses */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '0.85rem',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#10b981', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.05em' }}>
                Active Licenses
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#10b981', marginTop: '0.2rem' }}>
                {cleanLedger.filter(l => l.status === 'ACTIVE' && !l.revoked).length}
              </div>
            </div>
            <div style={{ width: '40px', height: '40px', borderRadius: '0.65rem', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
              <CheckCircle2 size={20} />
            </div>
          </div>

          {/* Needs Renewal (Alerts - Expiring Soon < 15d + Expired) */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid rgba(245, 158, 11, 0.35)',
            borderRadius: '0.85rem',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#f59e0b', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.05em' }}>
                Needs Renewal (Alerts)
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#f59e0b', marginTop: '0.2rem' }}>
                {cleanLedger.filter(l => (l.status === 'EXPIRING_SOON' || l.status === 'EXPIRED') && !l.revoked).length}
              </div>
            </div>
            <div style={{ width: '40px', height: '40px', borderRadius: '0.65rem', background: 'rgba(245, 158, 11, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f59e0b' }}>
              <AlertTriangle size={20} />
            </div>
          </div>

          {/* Revoked / Suspended */}
          <div style={{
            background: 'var(--bg-secondary)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: '0.85rem',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#ef4444', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.05em' }}>
                Revoked / Blacklisted
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#ef4444', marginTop: '0.2rem' }}>
                {cleanLedger.filter(l => l.status === 'REVOKED' || l.revoked).length}
              </div>
            </div>
            <div style={{ width: '40px', height: '40px', borderRadius: '0.65rem', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
              <Ban size={20} />
            </div>
          </div>
        </div>

        {/* ── SEARCH & FILTER CONTROLS ── */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.25rem',
          flexWrap: 'wrap',
          gap: '1rem',
          background: 'var(--bg-secondary)',
          padding: '0.85rem 1rem',
          borderRadius: '0.85rem',
          border: '1px solid var(--border-subtle)'
        }}>
          {/* Search Input */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flex: 1, minWidth: '240px' }}>
            <Search size={16} color="var(--text-tertiary)" />
            <input
              type="text"
              placeholder="Search clients by name, Hardware ID, or tier..."
              value={ledgerSearch}
              onChange={(e) => setLedgerSearch(e.target.value)}
              style={{
                width: '100%',
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: 'var(--text-primary)',
                fontSize: '0.85rem'
              }}
            />
            {ledgerSearch && (
              <button
                onClick={() => setLedgerSearch('')}
                style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '0.8rem' }}
              >
                ✕
              </button>
            )}
          </div>

          {/* Filter Tabs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: 'All', count: cleanLedger.length },
              { id: 'ACTIVE', label: 'Active', count: cleanLedger.filter(l => l.status === 'ACTIVE' && !l.revoked).length },
              { id: 'EXPIRING_SOON', label: 'Expiring (<15d)', count: cleanLedger.filter(l => l.status === 'EXPIRING_SOON' && !l.revoked).length },
              { id: 'EXPIRED', label: 'Expired', count: cleanLedger.filter(l => l.status === 'EXPIRED' && !l.revoked).length },
              { id: 'REVOKED', label: 'Revoked', count: cleanLedger.filter(l => l.status === 'REVOKED' || l.revoked).length }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLedgerFilter(tab.id)}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '0.5rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  border: ledgerFilter === tab.id ? '1px solid #059669' : '1px solid transparent',
                  background: ledgerFilter === tab.id ? 'rgba(5, 150, 105, 0.15)' : 'var(--bg-elevated)',
                  color: ledgerFilter === tab.id ? '#059669' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{tab.label}</span>
                <span style={{
                  fontSize: '0.7rem',
                  padding: '0.05rem 0.35rem',
                  borderRadius: '999px',
                  background: ledgerFilter === tab.id ? '#059669' : 'rgba(148, 163, 184, 0.15)',
                  color: ledgerFilter === tab.id ? '#fff' : 'var(--text-tertiary)'
                }}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* ── CLIENT LEDGER TABLE ── */}
        {(cleanLedger.length === 0) ? (
          <div style={{
            padding: '2.5rem',
            textAlign: 'center',
            background: 'var(--bg-secondary)',
            borderRadius: '0.85rem',
            border: '1px dashed var(--glass-border)',
            color: 'var(--text-tertiary)',
            fontSize: '0.88rem'
          }}>
            No client licenses issued yet. Generate a license above or build a ship package to save it to this ledger.
          </div>
        ) : filteredLedger.length === 0 ? (
          <div style={{
            padding: '2rem',
            textAlign: 'center',
            background: 'var(--bg-secondary)',
            borderRadius: '0.85rem',
            border: '1px dashed var(--glass-border)',
            color: 'var(--text-tertiary)',
            fontSize: '0.85rem'
          }}>
            No licenses match your search filter "{ledgerSearch || ledgerFilter}".
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Client / Shop</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Hardware Code (HWID)</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Tier Edition</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Expiry Date</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Status</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLedger.map((item) => {
                  const isRevoked = item.status === 'REVOKED' || item.revoked;
                  const isExpiring = item.status === 'EXPIRING_SOON' && !isRevoked;
                  const isExpired = item.status === 'EXPIRED' && !isRevoked;

                  return (
                    <tr key={item.id} style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.1)', background: isRevoked ? 'rgba(239, 68, 68, 0.03)' : 'transparent' }}>
                      <td style={{ padding: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          {isRevoked ? <Ban size={14} color="#ef4444" /> : null}
                          <span>{item.client}</span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 400 }}>
                          Issued: {item.issued || '—'} {item.revocationReason ? `• Suspended: ${item.revocationReason}` : ''}
                        </div>
                      </td>
                      <td style={{ padding: '0.85rem' }}>
                        <code style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontFamily: 'Consolas, monospace' }}>
                          {item.hwid}
                        </code>
                      </td>
                      <td style={{ padding: '0.85rem' }}>
                        <span style={{
                          padding: '0.2rem 0.55rem',
                          borderRadius: '0.4rem',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: item.tier === 'STARTER' ? 'rgba(245, 158, 11, 0.15)' : item.tier === 'GROWTH' ? 'rgba(56, 189, 248, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                          color: item.tier === 'STARTER' ? '#f59e0b' : item.tier === 'GROWTH' ? '#38bdf8' : '#10b981',
                          border: '1px solid rgba(255, 255, 255, 0.1)'
                        }}>
                          {item.tier || 'COMMERCIAL'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem', color: isRevoked ? '#ef4444' : isExpired ? '#ef4444' : isExpiring ? '#f59e0b' : 'var(--text-primary)' }}>
                        <div style={{ fontWeight: 600 }}>{item.expires}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                          {isRevoked ? 'Suspended' : isExpired ? 'Expired' : `${item.daysRemaining} days remaining`}
                        </div>
                      </td>
                      <td style={{ padding: '0.85rem' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          padding: '0.2rem 0.55rem',
                          borderRadius: '999px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: isRevoked ? 'rgba(239, 68, 68, 0.2)' : isExpired ? 'rgba(239, 68, 68, 0.15)' : isExpiring ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                          color: isRevoked ? '#ef4444' : isExpired ? '#ef4444' : isExpiring ? '#f59e0b' : '#10b981'
                        }}>
                          {isRevoked ? <Ban size={12} /> : isExpired ? <XCircle size={12} /> : isExpiring ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
                          {isRevoked ? 'REVOKED' : isExpired ? 'EXPIRED' : isExpiring ? 'EXPIRING SOON' : 'ACTIVE'}
                        </span>
                      </td>
                      <td style={{ padding: '0.85rem', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          
                          {/* 4. Automated WhatsApp Renewal Reminder */}
                          <button
                            onClick={() => sendRenewalReminderWhatsApp({
                              ledgerId: item.id,
                              clientPhone,
                              clientName: item.client,
                              daysRemaining: item.daysRemaining,
                              expiryDate: item.expires,
                              hwid: item.hwid
                            })}
                            title="🔔 Send WhatsApp Renewal Alert to Client"
                            type="button"
                            style={{
                              background: isExpiring || isExpired ? 'rgba(245, 158, 11, 0.18)' : 'var(--bg-secondary)',
                              border: isExpiring || isExpired ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid var(--glass-border)',
                              borderRadius: '0.45rem',
                              padding: '0.35rem 0.55rem',
                              color: isExpiring || isExpired ? '#f59e0b' : 'var(--text-secondary)',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}
                          >
                            <Bell size={13} color={isExpiring || isExpired ? '#f59e0b' : 'currentColor'} />
                            <span style={{ display: isExpiring || isExpired ? 'inline' : 'none' }}>Remind</span>
                          </button>

                          {/* 1. Official PDF Certificate Download */}
                          <button
                            onClick={() => downloadPdfCertificate(item.id)}
                            title="📄 Download Official PDF Certificate"
                            type="button"
                            style={{
                              background: 'rgba(5, 150, 105, 0.12)',
                              border: '1px solid rgba(5, 150, 105, 0.3)',
                              borderRadius: '0.45rem',
                              padding: '0.35rem 0.55rem',
                              color: '#059669',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}
                          >
                            <FileText size={13} />
                            <span>PDF</span>
                          </button>

                          {/* 2. 1-Click Direct license.key Download for USB */}
                          <button
                            onClick={() => downloadDirectKeyFile(item.licenseKey)}
                            title="💾 1-Click Download license.key (Ready for USB drop)"
                            type="button"
                            style={{
                              background: 'rgba(56, 189, 248, 0.12)',
                              border: '1px solid rgba(56, 189, 248, 0.3)',
                              borderRadius: '0.45rem',
                              padding: '0.35rem 0.55rem',
                              color: '#38bdf8',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}
                          >
                            <Download size={13} />
                            <span>Key</span>
                          </button>

                          {/* 3. Link/Load into Client Deployment & Build Settings */}
                          <button
                            onClick={() => {
                              setClientName(item.client);
                              setTargetHwid(item.hwid);
                              if (item.expires === 'LIFETIME') {
                                setValidityPreset('LIFETIME');
                              } else {
                                setValidityPreset('CUSTOM');
                                setCustomExpiryDate(item.expires);
                              }
                              setDisabledFeatureIds(item.disabled || []);
                              setGeneratedResult({
                                licenseKey: item.licenseKey,
                                targetHwid: item.hwid,
                                expiryDate: item.expires,
                                disabledFeatures: item.disabled || [],
                                clientName: item.client
                              });
                              const el = document.getElementById('client-deployment-card');
                              if (el) el.scrollIntoView({ behavior: 'smooth' });
                              toast.success(`Selected "${item.client}" — Linked to Deployment & Build Settings!`);
                            }}
                            title="🚀 Select this client and link license to Deployment & Build Settings"
                            type="button"
                            style={{
                              background: 'rgba(236, 72, 153, 0.14)',
                              border: '1px solid rgba(236, 72, 153, 0.35)',
                              borderRadius: '0.45rem',
                              padding: '0.35rem 0.6rem',
                              color: '#ec4899',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}
                          >
                            <Package size={13} />
                            <span>Deploy</span>
                          </button>

                          {/* 1-Click Renew */}
                          <button
                            onClick={async () => {
                              setRenewingId(item.id);
                              await renewLicense(item.id, 365);
                              setRenewingId(null);
                            }}
                            disabled={renewingId === item.id}
                            title="Renew license for 1 full year (365 days)"
                            type="button"
                            style={{
                              background: 'rgba(5, 150, 105, 0.15)',
                              border: '1px solid rgba(5, 150, 105, 0.35)',
                              borderRadius: '0.45rem',
                              padding: '0.35rem 0.65rem',
                              color: '#059669',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: renewingId === item.id ? 'wait' : 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem'
                            }}
                          >
                            <RefreshCw size={12} /> {renewingId === item.id ? '...' : '+1 Year'}
                          </button>

                          {/* 6. Revoke / Reinstate */}
                          {isRevoked ? (
                            <button
                              onClick={() => reinstateLedgerLicense(item.id)}
                              title="Reinstate & restore software access for this client"
                              type="button"
                              style={{
                                background: 'rgba(16, 185, 129, 0.15)',
                                border: '1px solid rgba(16, 185, 129, 0.35)',
                                borderRadius: '0.45rem',
                                padding: '0.35rem 0.6rem',
                                color: '#10b981',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                            >
                              <CheckSquare size={13} /> Reinstate
                            </button>
                          ) : (
                            <button
                              onClick={() => setRevokingEntry(item)}
                              title="🚫 Revoke / Suspend license (locks software immediately)"
                              type="button"
                              style={{
                                background: 'rgba(239, 68, 68, 0.12)',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                borderRadius: '0.45rem',
                                padding: '0.35rem 0.55rem',
                                color: '#ef4444',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                            >
                              <Ban size={13} /> Revoke
                            </button>
                          )}

                          {/* Copy Key */}
                          <button
                            onClick={() => {
                              if (item.licenseKey) {
                                navigator.clipboard.writeText(item.licenseKey);
                                toast.success(`Copied key for ${item.client}!`);
                              }
                            }}
                            title="Copy License Key"
                            type="button"
                            style={{
                              background: 'var(--bg-secondary)',
                              border: '1px solid var(--glass-border)',
                              borderRadius: '0.45rem',
                              padding: '0.35rem 0.55rem',
                              color: 'var(--text-secondary)',
                              fontSize: '0.75rem',
                              cursor: 'pointer'
                            }}
                          >
                            <Copy size={13} />
                          </button>

                          {/* Delete */}
                          <button
                            onClick={() => deleteLedgerLicense(item.id)}
                            title="Remove from Ledger"
                            type="button"
                            style={{
                              background: 'rgba(239, 68, 68, 0.1)',
                              border: '1px solid rgba(239, 68, 68, 0.25)',
                              borderRadius: '0.45rem',
                              padding: '0.35rem 0.55rem',
                              color: '#ef4444',
                              fontSize: '0.75rem',
                              cursor: 'pointer'
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── CARD 7: OTA RELEASE PUBLISHER & MASTER DISTRIBUTION SERVER ── */}
      <OtaReleasePublisherCard />

      {/* ── REVOCATION CONFIRMATION MODAL ── */}
      {revokingEntry && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.75)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '1rem'
        }}>
          <div style={{
            background: 'var(--bg-elevated)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            borderRadius: '1.25rem',
            padding: '1.75rem',
            maxWidth: '480px',
            width: '100%',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '0.75rem', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
                <Ban size={22} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#ef4444' }}>
                  Revoke &amp; Suspend Client License
                </h3>
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                  Hardware Lock will trigger on the client computer
                </p>
              </div>
            </div>

            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 1rem' }}>
              Are you sure you want to revoke the license for <strong>{revokingEntry.client}</strong> (HWID: <code>{revokingEntry.hwid}</code>)?
              The software will immediately lock with <code>LICENSE_REVOKED</code> even if the expiry date is in the future.
            </p>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Reason for Revocation / Suspension:
              </label>
              <input
                type="text"
                value={revokeReasonInput}
                onChange={(e) => setRevokeReasonInput(e.target.value)}
                placeholder="e.g. Pending AMC payment, Contract cancelled, Disputed"
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '0.55rem',
                  border: '1px solid var(--glass-border)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem'
                }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setRevokingEntry(null)}
                style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.55rem',
                  padding: '0.55rem 1.15rem',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={async () => {
                  await revokeLedgerLicense(revokingEntry.id, revokeReasonInput);
                  setRevokingEntry(null);
                }}
                style={{
                  background: '#ef4444',
                  border: 'none',
                  borderRadius: '0.55rem',
                  padding: '0.55rem 1.25rem',
                  color: '#fff',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
              >
                <Ban size={15} /> Confirm Revocation
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── WHATSAPP 1-CLICK RENEWAL REQUEST QR MODAL ── */}
      {showWhatsAppRenewalModal && (() => {
        const supportPhone = '917020954451';
        const clientTitle = license?.clientName || 'Shubham Krushi Kendra';
        const rawMessage = `Hi, please renew BusySync ERP license for Machine Code: ${hwid || 'BS-MACH'} (${clientTitle}).`;
        const waLink = `https://wa.me/${supportPhone}?text=${encodeURIComponent(rawMessage)}`;

        return (
          <div style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem'
          }}>
            <div style={{
              background: 'var(--bg-elevated)',
              border: '1px solid rgba(34, 197, 94, 0.4)',
              borderRadius: '1.25rem',
              padding: '1.75rem',
              maxWidth: '460px',
              width: '100%',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.25rem'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <div style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(34, 197, 94, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#22c55e' }}>
                    <QrCode size={22} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-primary)' }}>WhatsApp 1-Click Renewal</h3>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Instant license issuance request to support</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowWhatsAppRenewalModal(false)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.2rem' }}
                >
                  ✕
                </button>
              </div>

              {/* QR Code Container */}
              <div style={{
                background: '#ffffff',
                borderRadius: '0.85rem',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.65rem'
              }}>
                <QRCode value={waLink} size={160} />
                <span style={{ fontSize: '0.78rem', color: '#166534', fontWeight: 700 }}>
                  Scan with Phone Camera to Open WhatsApp
                </span>
              </div>

              {/* Message Details */}
              <div style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                borderRadius: '0.65rem',
                padding: '0.85rem',
                fontSize: '0.82rem',
                color: 'var(--text-secondary)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem'
              }}>
                <div><strong>Helpline WhatsApp:</strong> <code>+91 7020954451</code></div>
                <div><strong>Machine Code:</strong> <code>{hwid}</code></div>
                <div style={{ fontStyle: 'italic', color: 'var(--text-tertiary)', borderTop: '1px solid var(--glass-border)', paddingTop: '0.4rem', marginTop: '0.2rem' }}>
                  "{rawMessage}"
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: '0.65rem' }}>
                <a
                  href={waLink}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    flex: 1,
                    padding: '0.65rem',
                    background: '#22c55e',
                    color: '#fff',
                    borderRadius: '0.6rem',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    textDecoration: 'none',
                    textAlign: 'center',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.45rem',
                    boxShadow: '0 4px 14px rgba(34, 197, 94, 0.4)'
                  }}
                >
                  <Send size={15} /> Open in WhatsApp ↗
                </a>

                <button
                  onClick={() => {
                    navigator.clipboard.writeText(rawMessage);
                    toast.success('Renewal message copied to clipboard!');
                  }}
                  style={{
                    padding: '0.65rem 1rem',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.6rem',
                    color: 'var(--text-primary)',
                    fontWeight: 600,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                >
                  <Copy size={14} /> Copy
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {showTestLockModal && (
        <SystemLockScreen onClose={() => setShowTestLockModal(false)} />
      )}
    </div>
  );
};

export default ShipManagerPanel;

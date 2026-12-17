import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useLedger } from '../contexts/LedgerContext';
import { X, User, Phone, MapPin, ArrowUpRight, ArrowDownRight, Share2, BarChart2, Layers, Package, ChevronDown, ChevronUp, Search, Filter, ArrowUpDown, Building2, Eye, FileText, CreditCard, Cake, Heart, Clock } from 'lucide-react';

const TYPE_CONFIG = {
  SALES:           { label: 'Sales',           color: '#10b981', bg: 'rgba(16,185,129,0.14)' },
  PURCHASE:        { label: 'Purchase',        color: '#3b82f6', bg: 'rgba(59,130,246,0.14)' },
  RECEIPT:         { label: 'Receipt',         color: '#8b5cf6', bg: 'rgba(139,92,246,0.14)' },
  PAYMENT:         { label: 'Payment',         color: '#f59e0b', bg: 'rgba(245,158,11,0.14)' },
  SALES_RETURN:    { label: 'Sales Return',    color: '#ef4444', bg: 'rgba(239,68,68,0.14)'  },
  PURCHASE_RETURN: { label: 'Purchase Return', color: '#f97316', bg: 'rgba(249,115,22,0.14)' },
  CREDIT_NOTE:     { label: 'Credit Note',     color: '#06b6d4', bg: 'rgba(6,182,212,0.14)'  },
  DEBIT_NOTE:      { label: 'Debit Note',      color: '#ec4899', bg: 'rgba(236,72,153,0.14)' },
  CONTRA:          { label: 'Contra',          color: '#a78bfa', bg: 'rgba(167,139,250,0.14)'},
  JOURNAL:         { label: 'Journal',         color: '#94a3b8', bg: 'rgba(148,163,184,0.14)'},
};

function getTypeStyle(type) {
  if (TYPE_CONFIG[type]) return TYPE_CONFIG[type];
  if (type?.startsWith('TYPE_')) return { label: `Type ${type.replace('TYPE_', '')}`, color: '#94a3b8', bg: 'rgba(148,163,184,0.10)' };
  return { label: type?.replace(/_/g, ' ') || type || '-', color: '#94a3b8', bg: 'rgba(148,163,184,0.10)' };
}

const formatAadharDisplay = (val) => {
  if (!val) return '';
  const clean = val.toString().replace(/\D/g, '');
  if (clean.length <= 4) return clean;
  if (clean.length <= 8) return `${clean.slice(0, 4)} ${clean.slice(4)}`;
  return `${clean.slice(0, 4)} ${clean.slice(4, 8)} ${clean.slice(8, 12)}`;
};

const formatOccasionDate = (dateStr) => {
  if (!dateStr) return '';
  const parts = dateStr.trim().split(/[-/]/);
  if (parts.length === 3) {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }
  }
  return dateStr;
};

const PartyLedgerModal = ({ accountCode, partyName, mobileNo, address, onClose, zIndex = 10000 }) => {
  const ledger = useLedger() || {};
  const { openVoucher = () => {} } = ledger;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSharing, setIsSharing] = useState(false);
  const [showFullDetails, setShowFullDetails] = useState(false);
  const [expandedVouchers, setExpandedVouchers] = useState({});

  // 📄 In-modal PDF Statement Viewer
  const [showPdfViewer, setShowPdfViewer] = useState(false);

  // Aadhaar Edit State
  const [isEditingAadhar, setIsEditingAadhar] = useState(false);
  const [editAadharVal, setEditAadharVal] = useState('');
  const [isSavingAadhar, setIsSavingAadhar] = useState(false);

  // Mobile Edit State
  const [isEditingMobile, setIsEditingMobile] = useState(false);
  const [editMobileVal, setEditMobileVal] = useState('');
  const [isSavingMobile, setIsSavingMobile] = useState(false);

  // Address Edit State
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [editAddressVal, setEditAddressVal] = useState('');
  const [isSavingAddress, setIsSavingAddress] = useState(false);

  // Birthday & Anniversary Edit State
  const [isEditingDob, setIsEditingDob] = useState(false);
  const [editDobVal, setEditDobVal] = useState('');
  const [isSavingDob, setIsSavingDob] = useState(false);

  const [isEditingAnniv, setIsEditingAnniv] = useState(false);
  const [editAnnivVal, setEditAnnivVal] = useState('');
  const [isSavingAnniv, setIsSavingAnniv] = useState(false);

  // Credit Terms & Limit Edit State
  const [isEditingCredit, setIsEditingCredit] = useState(false);
  const [editCreditDays, setEditCreditDays] = useState('');
  const [editCreditLimit, setEditCreditLimit] = useState('');
  const [isSavingCredit, setIsSavingCredit] = useState(false);

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [sortAsc, setSortAsc] = useState(false); // Default: Newest first
  const [visibleCount, setVisibleCount] = useState(25);
  const [settledVisibleCount, setSettledVisibleCount] = useState(25);

  const toggleVoucherExpand = (vchId) => {
    setExpandedVouchers(prev => ({ ...prev, [vchId]: !prev[vchId] }));
  };

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  };

  const handleSaveAadhar = async () => {
    const code = accountCode || data?.accountCode;
    if (!code) return;
    setIsSavingAadhar(true);
    try {
      const cleanAadhar = editAadharVal.replace(/\D/g, '');
      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          accountCode: code,
          aadharNo: cleanAadhar
        })
      });
      const resData = await res.json();
      if (resData.success) {
        setData(prev => ({ ...prev, aadharNo: cleanAadhar }));
        setIsEditingAadhar(false);
      } else {
        toast.error('Failed to save Aadhaar: ' + (resData.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving Aadhaar: ' + err.message);
    } finally {
      setIsSavingAadhar(false);
    }
  };

  const handleSaveMobile = async () => {
    const code = accountCode || data?.accountCode;
    if (!code) return;
    setIsSavingMobile(true);
    try {
      const cleanMobile = editMobileVal.trim();
      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          accountCode: code,
          mobileNo: cleanMobile
        })
      });
      const resData = await res.json();
      if (resData.success) {
        setData(prev => ({ ...prev, mobileNo: cleanMobile }));
        setIsEditingMobile(false);
      } else {
        toast.error('Failed to save Mobile Number: ' + (resData.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving Mobile Number: ' + err.message);
    } finally {
      setIsSavingMobile(false);
    }
  };

  const handleSaveAddress = async () => {
    const code = accountCode || data?.accountCode;
    const name = partyName || data?.account?.name || data?.partyName;
    if (!code && !name) return;
    setIsSavingAddress(true);
    try {
      const cleanAddress = editAddressVal.trim();
      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          accountCode: code,
          partyName: name,
          address: cleanAddress
        })
      });
      const resData = await res.json();
      if (resData.success) {
        setData(prev => ({
          ...prev,
          address: cleanAddress,
          account: prev?.account ? { ...prev.account, address: cleanAddress } : prev?.account
        }));
        setIsEditingAddress(false);
        toast.success('Address updated successfully');
      } else {
        toast.error('Failed to save Address: ' + (resData.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving Address: ' + err.message);
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleSaveDob = async (newVal) => {
    const code = accountCode || data?.accountCode;
    if (!code) return;
    setIsSavingDob(true);
    const valueToSave = newVal !== undefined ? newVal : editDobVal;
    try {
      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          accountCode: code,
          dob: valueToSave
        })
      });
      const resData = await res.json();
      if (resData.success) {
        setData(prev => ({ ...prev, dob: valueToSave }));
        setIsEditingDob(false);
      } else {
        toast.error('Failed to save Birthday: ' + (resData.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving Birthday: ' + err.message);
    } finally {
      setIsSavingDob(false);
    }
  };

  const handleSaveAnniversary = async (newVal) => {
    const code = accountCode || data?.accountCode;
    if (!code) return;
    setIsSavingAnniv(true);
    const valueToSave = newVal !== undefined ? newVal : editAnnivVal;
    try {
      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          accountCode: code,
          anniversary: valueToSave
        })
      });
      const resData = await res.json();
      if (resData.success) {
        setData(prev => ({ ...prev, anniversary: valueToSave }));
        setIsEditingAnniv(false);
      } else {
        toast.error('Failed to save Anniversary: ' + (resData.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving Anniversary: ' + err.message);
    } finally {
      setIsSavingAnniv(false);
    }
  };

  const handleSaveCreditTerms = async () => {
    const code = accountCode || data?.accountCode;
    if (!code) return;
    setIsSavingCredit(true);
    try {
      const daysVal = editCreditDays === '' || editCreditDays === 'default' ? null : parseInt(editCreditDays, 10);
      const limitVal = editCreditLimit === '' || editCreditLimit === '0' ? 0 : parseFloat(editCreditLimit);

      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          accountCode: code,
          creditDays: daysVal,
          creditLimit: limitVal
        })
      });
      const resData = await res.json();
      if (resData.success) {
        setData(prev => ({
          ...prev,
          creditDays: daysVal,
          creditLimit: limitVal
        }));
        setIsEditingCredit(false);
      } else {
        toast.error('Failed to save credit terms: ' + (resData.error || 'Unknown error'));
      }
    } catch (err) {
      toast.error('Error saving credit terms: ' + err.message);
    } finally {
      setIsSavingCredit(false);
    }
  };

  const handleShare = async () => {
    if (!data || !data.ledger || data.ledger.length === 0) {
      return toast.error("No ledger data available to share.");
    }
    
    let rawPhone = (data.mobileNo && data.mobileNo.trim()) || (mobileNo && mobileNo.trim()) || '';
    if (!rawPhone) {
      rawPhone = prompt(`Enter WhatsApp number for ${data.partyName || partyName || 'Party'} (10 digits or with 91):`);
    }
    if (!rawPhone) return;
    
    let targetWhatsApp = rawPhone.replace(/\D/g, '');
    if (targetWhatsApp.length === 10) targetWhatsApp = `91${targetWhatsApp}`;
    if (targetWhatsApp.length < 10) {
      return toast.error("Please enter a valid 10-digit WhatsApp number.");
    }

    setIsSharing(true);
    try {
      const res = await fetch(`/api/dashboards/party-ledger/share`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          partyName: data.partyName || partyName,
          mobileNo: data.mobileNo || rawPhone,
          address: data.address || address,
          aadharNo: data.aadharNo,
          ledger: data.ledger,
          history: data.ledger,
          includeItems: showFullDetails,
          totals: {
            openingBalance: data.openingBalance ?? data.kpis?.openingBalance ?? 0,
            totalDebit: data.kpis?.totalDebit || 0,
            totalCredit: data.kpis?.totalCredit || 0,
            closingBalance: data.kpis?.currentBalance ?? data.closingBalance ?? 0
          },
          targetWhatsApp
        })
      });
      const result = await res.json();
      if (res.ok && result.success) {
        setData(prev => ({ ...prev, lastLedgerPdfSentAt: new Date().toISOString() }));
        toast.success(
          showFullDetails
            ? `Full Detailed Ledger with Item Details sent successfully to +${targetWhatsApp} via WhatsApp!`
            : `Simple Account Ledger sent successfully to +${targetWhatsApp} via WhatsApp!`
        );
      } else {
        toast.error("Failed to send: " + (result.error || result.message || "Unknown error"));
      }
    } catch (e) {
      console.error(e);
      toast.error("Error sharing ledger: " + e.message);
    } finally {
      setIsSharing(false);
    }
  };

  // Handle Escape key press to close modal cleanly
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  // Lock body scroll while PartyLedgerModal is active
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const fetchLedger = async () => {
      setLoading(true);
      setData(null);
      try {
        const params = new URLSearchParams();
        const isGenericCode = (c) => !c || String(c) === '1' || String(c).toLowerCase().includes('cash') || String(c).toLowerCase().includes('sales') || String(c).toLowerCase().includes('purchase');
        const pTrim = (partyName || '').trim().toLowerCase();
        const isGenericParty = !pTrim || ['cash', 'cash a/c', 'cash account', 'cash sales', 'cash purchase', 'general', 'walk-in', 'walk-in cash'].includes(pTrim);
        const effectiveCode = (accountCode && (!isGenericCode(accountCode) || isGenericParty)) ? accountCode : null;
        if (effectiveCode) params.append('accountCode', effectiveCode);
        if (partyName) params.append('partyName', partyName);
        if (mobileNo) params.append('mobileNo', mobileNo);
        if (address) params.append('address', address);
        const selectedFy = localStorage.getItem('selectedFyId');
        if (selectedFy && selectedFy !== 'all' && selectedFy !== 'ALL') {
          params.append('financialYearId', selectedFy);
        }

        const res = await fetch(`/api/dashboards/party-ledger?${params.toString()}`);
        if (!res.ok) throw new Error('Failed');
        const result = await res.json();
        setData(result);
      } catch (e) {
        console.error('Party ledger error', e);
        setData({ error: true });
      } finally {
        setLoading(false);
      }
    };

    if (accountCode || partyName || mobileNo) fetchLedger();
  }, [accountCode, partyName, mobileNo, address]);

  const fmt = (v) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
  const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';

  // Filtered and Sorted Ledger
  const filteredLedger = useMemo(() => {
    if (!data || !Array.isArray(data.ledger)) return [];

    let list = data.ledger.filter(txn => {
      const vch = (txn.vchNo || '').toLowerCase();
      const ref = (txn.partyName || '').toLowerCase();
      const q = searchQuery.toLowerCase().trim();

      const matchesSearch = !q || vch.includes(q) || ref.includes(q);
      const matchesType = typeFilter === 'ALL' || txn.type === typeFilter;

      return matchesSearch && matchesType;
    });

    return sortAsc ? [...list].reverse() : list;
  }, [data, searchQuery, typeFilter, sortAsc]);

  useEffect(() => {
    setVisibleCount(25);
    setSettledVisibleCount(25);
  }, [accountCode, partyName, searchQuery, typeFilter, sortAsc]);

  const displayedLedger = useMemo(() => filteredLedger.slice(0, visibleCount), [filteredLedger, visibleCount]);
  const displayedSettledLedger = useMemo(
    () => (Array.isArray(data?.settledLedger) ? data.settledLedger.slice(0, settledVisibleCount) : []),
    [data, settledVisibleCount]
  );

  return (
    <div
      style={{ position: 'fixed', inset: 0, backgroundColor: 'var(--modal-overlay)', backdropFilter: 'blur(6px)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex }}
      onClick={onClose}
    >
      <div
        style={{ position: 'relative', width: '96%', maxWidth: '1240px', maxHeight: '92vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', borderRadius: '1.25rem', boxShadow: '0 30px 80px rgba(0,0,0,0.7)', overflow: 'hidden' }}
        onClick={e => e.stopPropagation()}
      >
        {/* ── Header ── */}
        <div style={{
          padding: '0.85rem 1.25rem',
          borderBottom: '1px solid var(--glass-border)',
          background: 'var(--glass-bg-subtle)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'nowrap'
        }}>
          {/* Left: Party Information */}
          <div style={{ minWidth: '240px', flex: '1 1 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <div style={{ padding: '0.4rem', borderRadius: '0.55rem', background: 'rgba(59, 130, 246, 0.15)', display: 'flex', flexShrink: 0 }}>
                <User size={20} color="var(--accent-primary)" />
              </div>
              <h2
                style={{
                  margin: 0,
                  fontSize: '1.2rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  lineHeight: 1.25,
                  wordBreak: 'break-word'
                }}
              >
                {loading && !data ? 'Loading…' : (data?.partyName || partyName || 'Account Ledger')}
              </h2>
            </div>
            {data && !data.error && (
              <div style={{ display: 'flex', gap: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.74rem', marginTop: '0.25rem', alignItems: 'center', flexWrap: 'wrap' }}>
                {/* Mobile Display & Quick Edit Badge */}
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  {isEditingMobile ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--accent-primary)', borderRadius: '0.45rem', padding: '0.15rem 0.4rem', boxShadow: '0 0 8px rgba(59,130,246,0.3)' }}>
                      <Phone size={13} color="var(--accent-primary)" />
                      <input
                        type="text"
                        value={editMobileVal}
                        onChange={(e) => setEditMobileVal(e.target.value)}
                        placeholder="e.g. 9876543210"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          color: 'var(--text-primary)',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          width: '125px'
                        }}
                        autoFocus
                      />
                      <button
                        onClick={handleSaveMobile}
                        disabled={isSavingMobile}
                        style={{
                          background: 'var(--accent-primary)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '0.3rem',
                          padding: '0.15rem 0.45rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {isSavingMobile ? '...' : 'Save'}
                      </button>
                      <button
                        onClick={() => setIsEditingMobile(false)}
                        style={{
                          background: 'transparent',
                          color: 'var(--text-tertiary)',
                          border: 'none',
                          cursor: 'pointer',
                          padding: '0'
                        }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : data.mobileNo ? (
                    <div
                      onClick={() => {
                        setEditMobileVal(data.mobileNo || '');
                        setIsEditingMobile(true);
                      }}
                      title={`Mobile: ${data.mobileNo} (Click to edit)`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.18rem 0.55rem',
                        borderRadius: '0.45rem',
                        background: 'rgba(59, 130, 246, 0.08)',
                        border: '1px solid rgba(59, 130, 246, 0.25)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <Phone size={13} color="var(--accent-primary)" />
                      <span>{data.mobileNo}</span>
                      <span style={{ fontSize: '0.65rem', opacity: 0.65 }}>✎</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditMobileVal('');
                        setIsEditingMobile(true);
                      }}
                      title="Add Mobile Number"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '26px',
                        height: '26px',
                        borderRadius: '0.45rem',
                        background: 'rgba(148, 163, 184, 0.08)',
                        border: '1px dashed rgba(148, 163, 184, 0.35)',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'all 0.2s ease',
                        flexShrink: 0
                      }}
                    >
                      <Phone size={13} color="var(--text-tertiary)" />
                    </button>
                  )}
                </div>

                {/* 📍 Address Display & Quick Edit Badge */}
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  {isEditingAddress ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--accent-primary)', borderRadius: '0.45rem', padding: '0.15rem 0.4rem', boxShadow: '0 0 8px rgba(59,130,246,0.3)' }}>
                      <MapPin size={13} color="var(--accent-primary)" />
                      <input
                        type="text"
                        value={editAddressVal}
                        onChange={(e) => setEditAddressVal(e.target.value)}
                        placeholder="Customer address / town"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          color: 'var(--text-primary)',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          width: '180px'
                        }}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveAddress();
                          if (e.key === 'Escape') setIsEditingAddress(false);
                        }}
                      />
                      <button
                        onClick={handleSaveAddress}
                        disabled={isSavingAddress}
                        style={{
                          background: 'var(--accent-primary)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '0.3rem',
                          padding: '0.15rem 0.45rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {isSavingAddress ? '...' : 'Save'}
                      </button>
                      <button
                        onClick={() => setIsEditingAddress(false)}
                        style={{
                          background: 'transparent',
                          color: 'var(--text-tertiary)',
                          border: 'none',
                          cursor: 'pointer',
                          padding: '0'
                        }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (data.address || data?.account?.address) ? (
                    <div
                      onClick={() => {
                        const curAddr = data.address || data?.account?.address || '';
                        setEditAddressVal(curAddr);
                        setIsEditingAddress(true);
                      }}
                      title={`Address: ${data.address || data?.account?.address} (Click to edit)`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.18rem 0.55rem',
                        borderRadius: '0.45rem',
                        background: 'rgba(59, 130, 246, 0.08)',
                        border: '1px solid rgba(59, 130, 246, 0.25)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        maxWidth: '280px'
                      }}
                    >
                      <MapPin size={13} color="var(--accent-primary)" />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {data.address || data?.account?.address}
                      </span>
                      <span style={{ fontSize: '0.65rem', opacity: 0.65, marginLeft: '2px' }}>✎</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditAddressVal('');
                        setIsEditingAddress(true);
                      }}
                      title="Add Customer Address"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '26px',
                        height: '26px',
                        borderRadius: '0.45rem',
                        background: 'rgba(148, 163, 184, 0.08)',
                        border: '1px dashed rgba(148, 163, 184, 0.35)',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'all 0.2s ease',
                        flexShrink: 0
                      }}
                    >
                      <MapPin size={13} color="var(--text-tertiary)" />
                    </button>
                  )}
                </div>
                
                {/* Aadhaar Card Display & Quick Edit Badge */}
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  {isEditingAadhar ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--accent-primary)', borderRadius: '0.45rem', padding: '0.15rem 0.4rem', boxShadow: '0 0 8px rgba(59,130,246,0.3)' }}>
                      <CreditCard size={13} color="var(--accent-primary)" />
                      <input
                        type="text"
                        maxLength={14}
                        value={editAadharVal}
                        onChange={(e) => setEditAadharVal(formatAadharDisplay(e.target.value))}
                        placeholder="12-digit Aadhaar"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          color: 'var(--text-primary)',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          width: '125px'
                        }}
                        autoFocus
                      />
                      <button
                        onClick={handleSaveAadhar}
                        disabled={isSavingAadhar}
                        style={{
                          background: 'var(--accent-primary)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '0.3rem',
                          padding: '0.15rem 0.45rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {isSavingAadhar ? '...' : 'Save'}
                      </button>
                      <button
                        onClick={() => setIsEditingAadhar(false)}
                        style={{
                          background: 'transparent',
                          color: 'var(--text-tertiary)',
                          border: 'none',
                          cursor: 'pointer',
                          padding: '0 0.2rem',
                          fontSize: '0.75rem'
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : data.aadharNo ? (
                    <div
                      onClick={() => {
                        setEditAadharVal(formatAadharDisplay(data.aadharNo));
                        setIsEditingAadhar(true);
                      }}
                      title={`Aadhaar Card: ${formatAadharDisplay(data.aadharNo)} (Click to edit)`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.18rem 0.55rem',
                        borderRadius: '0.45rem',
                        background: 'rgba(59, 130, 246, 0.12)',
                        border: '1px solid rgba(59, 130, 246, 0.35)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <CreditCard size={13} color="var(--accent-primary)" />
                      <span>{formatAadharDisplay(data.aadharNo)}</span>
                      <span style={{ fontSize: '0.65rem', opacity: 0.65 }}>✎</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditAadharVal('');
                        setIsEditingAadhar(true);
                      }}
                      title="Add Aadhaar Card"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '26px',
                        height: '26px',
                        borderRadius: '0.45rem',
                        background: 'rgba(148, 163, 184, 0.08)',
                        border: '1px dashed rgba(148, 163, 184, 0.35)',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'all 0.2s ease',
                        flexShrink: 0
                      }}
                    >
                      <CreditCard size={13} color="var(--text-tertiary)" />
                    </button>
                  )}
                </div>

                {/* 🎂 Birthday (DOB) Display & Quick Edit Badge */}
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  {isEditingDob ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid #f59e0b', borderRadius: '0.45rem', padding: '0.15rem 0.4rem', boxShadow: '0 0 8px rgba(245,158,11,0.3)' }}>
                      <Cake size={13} color="#f59e0b" />
                      <input
                        type="date"
                        value={editDobVal}
                        onChange={(e) => setEditDobVal(e.target.value)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          color: 'var(--text-primary)',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                        autoFocus
                      />
                      <button
                        onClick={() => handleSaveDob()}
                        disabled={isSavingDob}
                        style={{
                          background: '#f59e0b',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '0.3rem',
                          padding: '0.15rem 0.45rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {isSavingDob ? '...' : 'Save'}
                      </button>
                      <button
                        onClick={() => setIsEditingDob(false)}
                        style={{
                          background: 'transparent',
                          color: 'var(--text-tertiary)',
                          border: 'none',
                          cursor: 'pointer',
                          padding: '0 0.2rem',
                          fontSize: '0.75rem'
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : data.dob ? (
                    <div
                      onClick={() => {
                        setEditDobVal(data.dob || '');
                        setIsEditingDob(true);
                      }}
                      title={`Date of Birth: ${formatOccasionDate(data.dob)} (Click to edit)`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.18rem 0.55rem',
                        borderRadius: '0.45rem',
                        background: 'rgba(245, 158, 11, 0.12)',
                        border: '1px solid rgba(245, 158, 11, 0.4)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <Cake size={13} color="#f59e0b" />
                      <span>{formatOccasionDate(data.dob)}</span>
                      <span style={{ fontSize: '0.65rem', opacity: 0.65 }}>✎</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditDobVal('');
                        setIsEditingDob(true);
                      }}
                      title="Add Birthday / Date of Birth"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '26px',
                        height: '26px',
                        borderRadius: '0.45rem',
                        background: 'rgba(148, 163, 184, 0.08)',
                        border: '1px dashed rgba(148, 163, 184, 0.35)',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'all 0.2s ease',
                        flexShrink: 0
                      }}
                    >
                      <Cake size={13} color="var(--text-tertiary)" />
                    </button>
                  )}
                </div>

                {/* 💍 Anniversary Display & Quick Edit Badge */}
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  {isEditingAnniv ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid #ec4899', borderRadius: '0.45rem', padding: '0.15rem 0.4rem', boxShadow: '0 0 8px rgba(236,72,153,0.3)' }}>
                      <Heart size={13} color="#ec4899" />
                      <input
                        type="date"
                        value={editAnnivVal}
                        onChange={(e) => setEditAnnivVal(e.target.value)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          color: 'var(--text-primary)',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                        autoFocus
                      />
                      <button
                        onClick={() => handleSaveAnniversary()}
                        disabled={isSavingAnniv}
                        style={{
                          background: '#ec4899',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '0.3rem',
                          padding: '0.15rem 0.45rem',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {isSavingAnniv ? '...' : 'Save'}
                      </button>
                      <button
                        onClick={() => setIsEditingAnniv(false)}
                        style={{
                          background: 'transparent',
                          color: 'var(--text-tertiary)',
                          border: 'none',
                          cursor: 'pointer',
                          padding: '0 0.2rem',
                          fontSize: '0.75rem'
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : data.anniversary ? (
                    <div
                      onClick={() => {
                        setEditAnnivVal(data.anniversary || '');
                        setIsEditingAnniv(true);
                      }}
                      title={`Anniversary: ${formatOccasionDate(data.anniversary)} (Click to edit)`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.18rem 0.55rem',
                        borderRadius: '0.45rem',
                        background: 'rgba(236, 72, 153, 0.12)',
                        border: '1px solid rgba(236, 72, 153, 0.4)',
                        color: 'var(--text-primary)',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      <Heart size={13} color="#ec4899" />
                      <span>{formatOccasionDate(data.anniversary)}</span>
                      <span style={{ fontSize: '0.65rem', opacity: 0.65 }}>✎</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditAnnivVal('');
                        setIsEditingAnniv(true);
                      }}
                      title="Add Anniversary Date"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '26px',
                        height: '26px',
                        borderRadius: '0.45rem',
                        background: 'rgba(148, 163, 184, 0.08)',
                        border: '1px dashed rgba(148, 163, 184, 0.35)',
                        color: 'var(--text-tertiary)',
                        cursor: 'pointer',
                        padding: 0,
                        transition: 'all 0.2s ease',
                        flexShrink: 0
                      }}
                    >
                      <Heart size={13} color="var(--text-tertiary)" />
                    </button>
                  )}
                </div>

                {/* ⚙️ Credit Days & Limit Badge / Quick Editor */}
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <div
                    onClick={() => {
                      setEditCreditDays(data.creditDays !== null && data.creditDays !== undefined ? String(data.creditDays) : '');
                      setEditCreditLimit(data.creditLimit ? String(data.creditLimit) : '');
                      setIsEditingCredit(true);
                    }}
                    title={`Credit Terms: ${data.creditDays ? `${data.creditDays}d Credit` : '30d (Default)'}${data.creditLimit && data.creditLimit > 0 ? ` • Limit: ₹${Math.round(data.creditLimit).toLocaleString('en-IN')}` : ' • No Limit'} (Click to edit)`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.18rem 0.55rem',
                      borderRadius: '0.45rem',
                      background: data.creditDays ? 'rgba(59, 130, 246, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                      border: data.creditDays ? '1px solid rgba(59, 130, 246, 0.4)' : '1px solid rgba(16, 185, 129, 0.35)',
                      color: 'var(--text-primary)',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    <Clock size={13} color={data.creditDays ? '#3b82f6' : '#10b981'} />
                    <span>
                      {data.creditDays ? `${data.creditDays}d Credit` : '30d Credit'}
                      {data.creditLimit && data.creditLimit > 0 ? ` • Limit: ₹${Math.round(data.creditLimit).toLocaleString('en-IN')}` : ''}
                    </span>
                    <span style={{ fontSize: '0.65rem', opacity: 0.65 }}>✎</span>
                  </div>
                </div>

                {data.parentGroup && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.5rem', borderRadius: '0.35rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', color: 'var(--text-secondary)' }}>
                    <Building2 size={12} /> {data.parentGroup}
                  </span>
                )}

                {data.lastLedgerPdfSentAt && (
                  <span title={`Detailed Account Ledger PDF was sent on ${new Date(data.lastLedgerPdfSentAt).toLocaleString('en-IN')}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.15rem 0.5rem', borderRadius: '0.35rem', background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.35)', color: '#10b981', fontSize: '0.74rem', fontWeight: 600 }}>
                    <FileText size={12} /> Ledger PDF Sent: {new Date(data.lastLedgerPdfSentAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right: Actions in a SINGLE ROW, NEVER WRAPPING, with Close Button at the last */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0, flexWrap: 'nowrap', overflowX: 'auto' }}>
            {data && !data.error && (
              <>
                {/* 1. Party Analytics Button (Icon Only) */}
                <button
                  type="button"
                  onClick={() => {
                    const targetCode = accountCode || data?.accountCode || '';
                    const targetName = data?.partyName || partyName || '';
                    const q = new URLSearchParams();
                    if (targetCode) q.append('accountCode', targetCode);
                    if (targetName) q.append('partyName', targetName);
                    window.location.href = `/party-analytics?${q.toString()}`;
                    if (onClose) onClose();
                  }}
                  style={{
                    background: 'rgba(59,130,246,0.15)',
                    border: '1px solid rgba(59,130,246,0.3)',
                    borderRadius: '0.55rem',
                    width: '34px',
                    height: '34px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#60a5fa',
                    cursor: 'pointer',
                    flexShrink: 0,
                    transition: 'all 0.2s ease',
                    padding: 0
                  }}
                  title={`Party Analytics: ${data?.partyName || partyName || ''}`}
                >
                  <BarChart2 size={16} color="#60a5fa" />
                </button>

                {/* 2. View PDF Button (Icon Only) */}
                <button
                  type="button"
                  onClick={() => setShowPdfViewer(true)}
                  title={showFullDetails ? 'View Detailed Statement PDF (With Items & Batches)' : 'View Simple Clean Account Statement PDF'}
                  style={{
                    background: showFullDetails
                      ? 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)'
                      : 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                    border: 'none',
                    borderRadius: '0.55rem',
                    width: '34px',
                    height: '34px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    cursor: 'pointer',
                    flexShrink: 0,
                    boxShadow: showFullDetails
                      ? '0 4px 14px rgba(79,70,229,0.4)'
                      : '0 4px 12px rgba(37,99,235,0.35)',
                    transition: 'all 0.2s ease',
                    padding: 0
                  }}
                >
                  <Eye size={16} />
                </button>

                {/* 3. Share Ledger PDF Button (Icon Only) */}
                <button
                  type="button"
                  onClick={handleShare}
                  disabled={isSharing}
                  title={showFullDetails 
                    ? 'Share Full Detailed Ledger with Line-by-Line Item Details via WhatsApp' 
                    : 'Share Simple Clean Account Ledger via WhatsApp'}
                  style={{
                    background: showFullDetails
                      ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                      : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                    border: 'none',
                    borderRadius: '0.55rem',
                    width: '34px',
                    height: '34px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    cursor: isSharing ? 'wait' : 'pointer',
                    flexShrink: 0,
                    boxShadow: showFullDetails
                      ? '0 4px 12px rgba(16,185,129,0.35)'
                      : '0 4px 12px rgba(2,132,199,0.35)',
                    transition: 'all 0.2s ease',
                    padding: 0
                  }}
                >
                  {isSharing ? (
                    <div className="loader" style={{ width: 14, height: 14, borderWidth: 2 }} />
                  ) : (
                    <Share2 size={16} />
                  )}
                </button>
              </>
            )}

            {/* 4. Close Button (At the Last - Icon Only) */}
            <button
              type="button"
              onClick={onClose}
              title="Close Party Ledger (Esc)"
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: '0.55rem',
                width: '34px',
                height: '34px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ef4444',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                flexShrink: 0,
                padding: 0
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* ── Body ── */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem 1.5rem' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-secondary)' }}>
              <div className="loader" style={{ margin: '0 auto 1rem auto', width: 30, height: 30 }} />
              <span>Loading customer account ledger…</span>
            </div>
          ) : data?.error ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#ef4444' }}>Failed to load account ledger. Please try again.</div>
          ) : (
            <>
              {/* 4-Card Summary Matrix */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
                <KpiCard
                  label="Opening Balance"
                  value={`${fmt(Math.abs(data.kpis?.openingBalance || 0))} ${(data.kpis?.openingBalance || 0) > 0 ? '(Dr)' : (data.kpis?.openingBalance || 0) < 0 ? '(Cr)' : ''}`}
                  color="#8b5cf6"
                  icon={<Layers size={18} color="#8b5cf6" />}
                  borderTop="#8b5cf6"
                />
                <KpiCard
                  label="Total Sales / Debit"
                  value={fmt(data.kpis?.totalDebit)}
                  color="#ef4444"
                  icon={<ArrowUpRight size={18} color="#ef4444" />}
                  borderTop="#ef4444"
                />
                <KpiCard
                  label="Total Credit / Receipt"
                  value={fmt(data.kpis?.totalCredit)}
                  color="#10b981"
                  icon={<ArrowDownRight size={18} color="#10b981" />}
                  borderTop="#10b981"
                />
                <KpiCard
                  label="Net Closing Balance"
                  value={`${fmt(Math.abs(data.kpis?.currentBalance || 0))} ${(data.kpis?.currentBalance || 0) > 0 ? '(Dr)' : (data.kpis?.currentBalance || 0) < 0 ? '(Cr)' : ''}`}
                  color={(data.kpis?.currentBalance || 0) > 0 ? '#ef4444' : (data.kpis?.currentBalance || 0) < 0 ? '#10b981' : '#3b82f6'}
                  borderTop={(data.kpis?.currentBalance || 0) > 0 ? '#ef4444' : (data.kpis?.currentBalance || 0) < 0 ? '#10b981' : '#3b82f6'}
                />
              </div>

              {/* Filter Toolbar */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', background: 'var(--glass-bg-subtle)', border: '1px solid var(--glass-border)', padding: '0.65rem 0.9rem', borderRadius: '0.75rem' }}>
                {/* Search Box */}
                <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '360px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                  <input
                    type="text"
                    placeholder="Search voucher no or reference…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.4rem 1.8rem 0.4rem 2rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.45rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.8rem',
                      outline: 'none'
                    }}
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      style={{ position: 'absolute', right: '0.5rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', display: 'flex' }}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* Filters Right */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                  {/* Sort Toggle */}
                  <button
                    onClick={() => setSortAsc(!sortAsc)}
                    style={{ background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.45rem', padding: '0.3rem 0.65rem', display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600 }}
                  >
                    <ArrowUpDown size={13} />
                    {sortAsc ? 'Oldest First' : 'Newest First'}
                  </button>

                  {/* Type Filter Dropdown */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-primary)', border: '1px solid var(--glass-border)', borderRadius: '0.45rem', padding: '0.25rem 0.6rem' }}>
                    <Filter size={13} style={{ color: 'var(--accent-primary)' }} />
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', fontSize: '0.8rem', outline: 'none', cursor: 'pointer' }}
                    >
                      <option value="ALL" style={{ background: 'var(--bg-primary)' }}>All Transaction Types</option>
                      <option value="SALES" style={{ background: 'var(--bg-primary)' }}>Sales</option>
                      <option value="RECEIPT" style={{ background: 'var(--bg-primary)' }}>Receipt</option>
                      <option value="PAYMENT" style={{ background: 'var(--bg-primary)' }}>Payment</option>
                      <option value="PURCHASE" style={{ background: 'var(--bg-primary)' }}>Purchase</option>
                      <option value="SALES_RETURN" style={{ background: 'var(--bg-primary)' }}>Sales Return</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Ledger Table */}
              <div style={{ borderRadius: '0.85rem', border: '1px solid var(--glass-border)', overflowX: 'auto', width: '100%' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead style={{ background: 'var(--bg-secondary)', position: 'sticky', top: 0, zIndex: 1 }}>
                    <tr style={{ color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.72rem' }}>
                      <th style={th}>Date</th>
                      <th style={th}>Vch No</th>
                      <th style={th}>Type</th>
                      <th style={th}>Party / Reference</th>
                      <th style={{ ...th, textAlign: 'right' }}>Debit (Dr)</th>
                      <th style={{ ...th, textAlign: 'right' }}>Credit (Cr)</th>
                      <th style={{ ...th, textAlign: 'right' }}>Running Net Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(!filteredLedger || filteredLedger.length === 0) && (
                      <tr>
                        <td colSpan={7} style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                          No transactions found for current filter.
                        </td>
                      </tr>
                    )}
                    {displayedLedger?.map((txn, idx) => {
                      const ts = getTypeStyle(txn.type);
                      const isExpanded = showFullDetails || expandedVouchers[txn.id];
                      const hasItems = txn.items && txn.items.length > 0;

                      return (
                        <React.Fragment key={idx}>
                          <tr
                            style={{ borderBottom: '1px solid var(--glass-border-subtle)', transition: 'background 0.15s ease' }}
                            className="hover-row"
                          >
                            <td style={td}>{fmtDate(txn.date)}</td>
                            <td style={{ ...td, fontWeight: 600, color: 'var(--text-primary)' }}>
                              {txn.type === 'OPENING_BALANCE' ? (
                                <span>-</span>
                              ) : (
                                <span className="ledger-link" onClick={() => openVoucher(txn.id)}>{txn.vchNo || '-'}</span>
                              )}
                            </td>
                            <td style={td}>
                              <span style={{ padding: '0.2rem 0.6rem', borderRadius: '0.4rem', fontSize: '0.72rem', fontWeight: 700, background: ts.bg, color: ts.color, border: `1px solid ${ts.color}33`, whiteSpace: 'nowrap' }}>
                                {ts.label}
                              </span>
                            </td>
                            <td style={{ ...td, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                              {txn.partyName || '-'}
                            </td>
                            <td style={{ ...td, textAlign: 'right', fontWeight: txn.debit > 0 ? 700 : 400, color: txn.debit > 0 ? '#10b981' : 'var(--text-tertiary)' }}>
                              {txn.debit > 0 ? fmt(txn.debit) : '-'}
                            </td>
                            <td style={{ ...td, textAlign: 'right', fontWeight: txn.credit > 0 ? 700 : 400, color: txn.credit > 0 ? '#f59e0b' : 'var(--text-tertiary)' }}>
                              {txn.credit > 0 ? fmt(txn.credit) : '-'}
                            </td>
                            <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: txn.balance > 0 ? '#10b981' : txn.balance < 0 ? '#ef4444' : 'var(--text-secondary)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                                <span>{fmt(Math.abs(txn.balance))} {txn.balance > 0 ? 'Dr' : txn.balance < 0 ? 'Cr' : ''}</span>
                                {hasItems && !showFullDetails && (
                                  <button
                                    onClick={(e) => { e.stopPropagation(); toggleVoucherExpand(txn.id); }}
                                    title="Toggle itemized breakdown"
                                    style={{ background: 'transparent', border: 'none', color: 'var(--accent-primary)', cursor: 'pointer', padding: '0.1rem 0.2rem', display: 'inline-flex', alignItems: 'center' }}
                                  >
                                    {expandedVouchers[txn.id] ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>

                          {/* Expanded Item Breakdown Row */}
                          {isExpanded && hasItems && (
                            <tr style={{ background: 'var(--glass-bg-subtle)' }}>
                              <td colSpan={7} style={{ padding: '0.6rem 1.25rem 0.85rem 2.5rem' }}>
                                <div style={{
                                  background: 'var(--bg-secondary)',
                                  border: '1px solid var(--glass-border)',
                                  borderRadius: '0.65rem',
                                  padding: '0.65rem 0.85rem'
                                }}>
                                  <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                      <Package size={13} color="var(--accent-primary)" />
                                      Itemized Details ({txn.items.length} Items)
                                    </div>
                                    <span style={{ fontSize: '0.7rem', color: 'var(--accent-success)', background: 'rgba(16,185,129,0.1)', padding: '0.1rem 0.4rem', borderRadius: '0.3rem', border: '1px solid rgba(16,185,129,0.2)' }}>
                                      Inclusive of GST
                                    </span>
                                  </div>
                                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                                    <thead>
                                      <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-tertiary)' }}>
                                        <th style={{ padding: '0.3rem 0', textAlign: 'left', fontWeight: 600 }}>Item Name</th>
                                        <th style={{ padding: '0.3rem 0', textAlign: 'right', fontWeight: 600 }}>Qty</th>
                                        <th style={{ padding: '0.3rem 0', textAlign: 'right', fontWeight: 600 }}>Unit Rate (Incl. GST)</th>
                                        <th style={{ padding: '0.3rem 0', textAlign: 'right', fontWeight: 600 }}>Amount (Incl. GST)</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {txn.items.map((itm, iIdx) => (
                                        <tr key={iIdx} style={{ borderBottom: iIdx < txn.items.length - 1 ? '1px solid var(--glass-border-subtle)' : 'none' }}>
                                          <td style={{ padding: '0.35rem 0', color: 'var(--text-primary)', fontWeight: 500 }}>{itm.itemName}</td>
                                          <td style={{ padding: '0.35rem 0', textAlign: 'right', color: 'var(--text-secondary)' }}>{itm.qty}</td>
                                          <td style={{ padding: '0.35rem 0', textAlign: 'right', color: 'var(--text-secondary)' }}>{fmt(itm.rate)}</td>
                                          <td style={{ padding: '0.35rem 0', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>{fmt(itm.amount)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                <span>
                  Showing {displayedLedger.length} of {filteredLedger.length} transaction entries
                  {filteredLedger.length !== (data.ledger?.length || 0) ? ` (filtered from ${data.ledger?.length || 0})` : ''}
                </span>
                {filteredLedger.length > 25 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    {visibleCount < filteredLedger.length && (
                      <>
                        <button
                          type="button"
                          onClick={() => setVisibleCount(v => Math.min(filteredLedger.length, v + 25))}
                          style={{ padding: '0.3rem 0.7rem', borderRadius: '0.45rem', border: '1px solid rgba(59,130,246,0.35)', background: 'rgba(59,130,246,0.12)', color: '#60a5fa', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                        >
                          Show 25 More ({Math.min(25, filteredLedger.length - visibleCount)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisibleCount(filteredLedger.length)}
                          style={{ padding: '0.3rem 0.7rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.75rem', cursor: 'pointer' }}
                        >
                          Show All ({filteredLedger.length})
                        </button>
                      </>
                    )}
                    {visibleCount > 25 && (
                      <button
                        type="button"
                        onClick={() => setVisibleCount(25)}
                        style={{ padding: '0.3rem 0.65rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)', background: 'transparent', color: 'var(--text-tertiary)', fontWeight: 600, fontSize: '0.75rem', cursor: 'pointer' }}
                      >
                        Show First 25
                      </button>
                    )}
                  </div>
                )}
              </div>

              {data.settledLedger && data.settledLedger.length > 0 && (
                <div style={{ marginTop: '2rem' }}>
                  <h3 style={{ fontSize: '1rem', color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    Fully Settled Transactions
                    <span style={{ fontSize: '0.75rem', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', padding: '0.2rem 0.5rem', borderRadius: '1rem' }}>
                      Not included in running balance
                    </span>
                  </h3>
                  <div style={{ borderRadius: '0.75rem', border: '1px solid var(--glass-border)', overflowX: 'auto', width: '100%' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                      <thead style={{ background: 'var(--bg-secondary)', position: 'sticky', top: 0 }}>
                        <tr style={{ color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.72rem' }}>
                          <th style={th}>Date</th>
                          <th style={th}>Vch No</th>
                          <th style={th}>Type</th>
                          <th style={th}>Party / Ref</th>
                          <th style={{ ...th, textAlign: 'right' }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedSettledLedger.map((txn, idx) => {
                          const ts = getTypeStyle(txn.type);
                          return (
                            <tr
                              key={idx}
                              style={{ borderBottom: '1px solid var(--glass-border-subtle)', transition: 'background 0.15s ease' }}
                              className="hover-row"
                            >
                              <td style={td}>{fmtDate(txn.date)}</td>
                              <td style={{ ...td, fontWeight: 600, color: 'var(--text-primary)' }}>
                                <span className="ledger-link" onClick={() => openVoucher(txn.id)}>{txn.vchNo || '-'}</span>
                              </td>
                              <td style={td}>
                                <span style={{ padding: '0.2rem 0.6rem', borderRadius: '0.4rem', fontSize: '0.72rem', fontWeight: 700, background: ts.bg, color: ts.color, border: `1px solid ${ts.color}33`, whiteSpace: 'nowrap' }}>
                                  {ts.label}
                                </span>
                              </td>
                              <td style={{ ...td, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                                {txn.partyName || '-'}
                              </td>
                              <td style={{ ...td, textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>
                                {txn.debit > 0 ? fmt(txn.debit) : fmt(txn.credit)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                    <span>Showing {displayedSettledLedger.length} of {data.settledLedger.length} fully settled entries</span>
                    {data.settledLedger.length > 25 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        {settledVisibleCount < data.settledLedger.length && (
                          <>
                            <button
                              type="button"
                              onClick={() => setSettledVisibleCount(v => Math.min(data.settledLedger.length, v + 25))}
                              style={{ padding: '0.3rem 0.7rem', borderRadius: '0.45rem', border: '1px solid rgba(59,130,246,0.35)', background: 'rgba(59,130,246,0.12)', color: '#60a5fa', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                            >
                              Show 25 More ({Math.min(25, data.settledLedger.length - settledVisibleCount)})
                            </button>
                            <button
                              type="button"
                              onClick={() => setSettledVisibleCount(data.settledLedger.length)}
                              style={{ padding: '0.3rem 0.7rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)', background: 'var(--bg-secondary)', color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.75rem', cursor: 'pointer' }}
                            >
                              Show All ({data.settledLedger.length})
                            </button>
                          </>
                        )}
                        {settledVisibleCount > 25 && (
                          <button
                            type="button"
                            onClick={() => setSettledVisibleCount(25)}
                            style={{ padding: '0.3rem 0.65rem', borderRadius: '0.45rem', border: '1px solid var(--glass-border)', background: 'transparent', color: 'var(--text-tertiary)', fontWeight: 600, fontSize: '0.75rem', cursor: 'pointer' }}
                          >
                            Show First 25
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Quick Credit Terms & Limit Edit Modal */}
        {isEditingCredit && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.65)',
              backdropFilter: 'blur(5px)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: (zIndex || 1000) + 20
            }}
            onClick={() => setIsEditingCredit(false)}
          >
            <div
              style={{
                width: '90%',
                maxWidth: '440px',
                background: 'var(--bg-elevated, #1e293b)',
                border: '1px solid var(--glass-border)',
                borderRadius: '1rem',
                padding: '1.5rem',
                boxShadow: '0 25px 60px rgba(0,0,0,0.7)',
                animation: 'fadeIn 0.2s ease-out'
              }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--glass-border)', paddingBottom: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Clock size={18} color="var(--accent-primary)" />
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)', fontWeight: 700 }}>
                    Credit Terms &amp; Limit Editor
                  </h3>
                </div>
                <button
                  onClick={() => setIsEditingCredit(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', fontSize: '1.1rem' }}
                >
                  ✕
                </button>
              </div>

              <div style={{ marginBottom: '1rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Account: <strong style={{ color: 'var(--text-primary)' }}>{data?.partyName || partyName}</strong>
              </div>

              {/* Credit Days Section */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                  Payment Term (Credit Days):
                </label>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                  {[
                    { label: '7d', val: '7' },
                    { label: '15d', val: '15' },
                    { label: '21d', val: '21' },
                    { label: '30d', val: '30' },
                    { label: '45d', val: '45' },
                    { label: '60d', val: '60' },
                    { label: '90d', val: '90' },
                    { label: 'Default (30d)', val: '' }
                  ].map(p => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setEditCreditDays(p.val)}
                      style={{
                        padding: '0.25rem 0.55rem',
                        borderRadius: '0.35rem',
                        border: '1px solid var(--glass-border)',
                        background: editCreditDays === p.val ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                        color: editCreditDays === p.val ? '#fff' : 'var(--text-secondary)',
                        fontSize: '0.75rem',
                        fontWeight: editCreditDays === p.val ? 700 : 500,
                        cursor: 'pointer'
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    placeholder="Custom Days (e.g. 40)"
                    value={editCreditDays}
                    onChange={e => setEditCreditDays(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '0.45rem 0.65rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.45rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      outline: 'none'
                    }}
                  />
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Days</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.3rem' }}>
                  Leave empty to inherit the dynamic fallback default (30 days).
                </div>
              </div>

              {/* Credit Limit Section */}
              <div style={{ marginBottom: '1.5rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                  Credit Limit (₹):
                </label>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
                  {[
                    { label: '₹50,000', val: '50000' },
                    { label: '₹1 Lakh', val: '100000' },
                    { label: '₹2.5 Lakh', val: '250000' },
                    { label: '₹5 Lakh', val: '500000' },
                    { label: 'No Limit (₹0)', val: '0' }
                  ].map(p => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setEditCreditLimit(p.val)}
                      style={{
                        padding: '0.25rem 0.55rem',
                        borderRadius: '0.35rem',
                        border: '1px solid var(--glass-border)',
                        background: editCreditLimit === p.val ? '#10b981' : 'var(--bg-secondary)',
                        color: editCreditLimit === p.val ? '#fff' : 'var(--text-secondary)',
                        fontSize: '0.75rem',
                        fontWeight: editCreditLimit === p.val ? 700 : 500,
                        cursor: 'pointer'
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 600 }}>₹</span>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    placeholder="Enter Credit Limit (0 for Unlimited)"
                    value={editCreditLimit}
                    onChange={e => setEditCreditLimit(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '0.45rem 0.65rem',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--glass-border)',
                      borderRadius: '0.45rem',
                      color: 'var(--text-primary)',
                      fontSize: '0.82rem',
                      outline: 'none'
                    }}
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button
                  type="button"
                  onClick={() => setIsEditingCredit(false)}
                  style={{
                    padding: '0.45rem 0.85rem',
                    borderRadius: '0.45rem',
                    border: '1px solid var(--glass-border)',
                    background: 'transparent',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    fontSize: '0.8rem'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveCreditTerms}
                  disabled={isSavingCredit}
                  style={{
                    padding: '0.45rem 1.1rem',
                    borderRadius: '0.45rem',
                    border: 'none',
                    background: 'var(--accent-primary)',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                >
                  {isSavingCredit ? 'Saving…' : 'Save Credit Terms'}
                </button>
              </div>
            </div>
          </div>
        )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* 📄 IN-MODAL ACCOUNT STATEMENT PDF VIEWER                   */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {showPdfViewer && (() => {
        const effectiveCode = (accountCode && accountCode !== '1') ? accountCode : null;
        const pdfParams = new URLSearchParams();
        if (effectiveCode) pdfParams.append('accountCode', effectiveCode);
        else if (partyName) pdfParams.append('partyName', partyName);
        const selectedFy = localStorage.getItem('selectedFyId');
        if (selectedFy && selectedFy !== 'all' && selectedFy !== 'ALL') {
          pdfParams.append('fyId', selectedFy);
          pdfParams.append('financialYearId', selectedFy);
        }
        if (mobileNo || data?.mobileNo) pdfParams.append('mobileNo', mobileNo || data?.mobileNo);
        if (address || data?.address) pdfParams.append('address', address || data?.address);
        pdfParams.append('includeItems', showFullDetails ? 'true' : 'false');
        const authToken = typeof window !== 'undefined' ? localStorage.getItem('busysync_token') : null;
        if (authToken) pdfParams.append('token', authToken);
        const pdfUrl = `/api/dashboards/party-ledger/pdf?${pdfParams.toString()}`;
        const displayName = data?.partyName || partyName || 'Account Statement';
        const docTitle = showFullDetails ? 'Itemized Detailed Ledger Statement' : 'Simple Account Statement';
        const fileName = `${showFullDetails ? 'Detailed_Itemized_Ledger_' : 'Simple_Ledger_'}${(data?.partyName || partyName || 'Account').replace(/[^a-z0-9]/gi, '_')}.pdf`;

        return (
          <div style={{
            position: 'absolute',
            inset: 0,
            zIndex: 10,
            background: 'var(--bg-elevated)',
            display: 'flex',
            flexDirection: 'column',
            borderRadius: '1.25rem',
            overflow: 'hidden',
            animation: 'slideInPdfPanel 0.22s cubic-bezier(0.34,1.2,0.64,1)'
          }}>
            <style>{`
              @keyframes slideInPdfPanel {
                from { transform: translateY(6%); opacity: 0.5; }
                to   { transform: translateY(0);  opacity: 1; }
              }
            `}</style>

            {/* PDF Viewer Top Bar */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.75rem 1.25rem',
              borderBottom: '1px solid var(--glass-border)',
              background: 'var(--glass-bg-subtle)',
              flexShrink: 0,
              gap: '0.75rem',
              flexWrap: 'wrap'
            }}>
              {/* Left: Icon + Name */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                <div style={{
                  width: 34, height: 34, borderRadius: '8px',
                  background: showFullDetails 
                    ? 'linear-gradient(135deg, #10b981, #059669)'
                    : 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <FileText size={16} color="#fff" />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.87rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {docTitle}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {displayName} • {showFullDetails ? 'Line-by-Line Product & Batch Details' : 'Clean Standard Ledger'}
                  </div>
                </div>
              </div>

              {/* Right: Actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                {/* Format Switcher inside PDF viewer */}
                <button
                  type="button"
                  onClick={() => setShowFullDetails(!showFullDetails)}
                  title={showFullDetails ? 'Currently Itemized - Click to switch to Simple Clean PDF' : 'Currently Simple - Click to switch to Detailed Itemized PDF'}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                    background: showFullDetails ? 'rgba(79,70,229,0.18)' : 'rgba(2,132,199,0.12)',
                    border: '1px solid ' + (showFullDetails ? '#6366f1' : '#0284c7'),
                    borderRadius: '0.55rem',
                    padding: '0.4rem 0.75rem',
                    fontSize: '0.78rem', fontWeight: 700,
                    color: showFullDetails ? '#818cf8' : '#38bdf8',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <Layers size={13} />
                  <span>Detailed Itemized:</span>
                  <span style={{
                    padding: '0.1rem 0.38rem',
                    borderRadius: '0.25rem',
                    background: showFullDetails ? '#4f46e5' : '#0284c7',
                    color: '#fff',
                    fontSize: '0.66rem',
                    fontWeight: 800
                  }}>
                    {showFullDetails ? 'ON' : 'OFF'}
                  </span>
                </button>

                {/* Download */}
                <a
                  href={pdfUrl}
                  download={fileName}
                  title="Download PDF"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                    background: 'var(--glass-bg-hover)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '0.55rem',
                    padding: '0.4rem 0.75rem',
                    fontSize: '0.78rem', fontWeight: 700,
                    color: 'var(--text-primary)',
                    textDecoration: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <FileText size={13} color="var(--accent-primary)" />
                  Download
                </a>

                {/* Close PDF viewer */}
                <button
                  onClick={() => setShowPdfViewer(false)}
                  title="Close PDF viewer"
                  style={{
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    background: 'var(--glass-bg-hover)',
                    border: '1px solid var(--glass-border)',
                    borderRadius: '50%',
                    width: 32, height: 32,
                    cursor: 'pointer',
                    color: 'var(--text-primary)'
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* PDF iframe */}
            <iframe
              key={pdfUrl}
              src={pdfUrl}
              title="Account Statement PDF"
              style={{ flex: 1, width: '100%', border: 'none', background: '#e5e7eb' }}
              allow="fullscreen"
            />

            {/* Bottom bar */}
            <div style={{
              padding: '0.45rem 1.25rem',
              background: 'var(--glass-bg-subtle)',
              borderTop: '1px solid var(--glass-border)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              flexShrink: 0
            }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontWeight: 600 }}>
                💡 Scroll to navigate · Use browser zoom to resize
              </span>
              <button
                onClick={() => setShowPdfViewer(false)}
                style={{
                  background: 'var(--glass-bg-hover)',
                  border: '1px solid var(--glass-border)',
                  borderRadius: '0.45rem',
                  padding: '0.3rem 0.85rem',
                  fontSize: '0.75rem', fontWeight: 700,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer'
                }}
              >
                ✕ Close Viewer
              </button>
            </div>
          </div>
        );
      })()}

      </div>
    </div>
  );
};

function KpiCard({ label, value, color, note, icon, borderTop }) {
  return (
    <div style={{ background: 'var(--glass-bg-hover)', border: '1px solid var(--glass-border)', borderTop: borderTop ? `3px solid ${borderTop}` : '1px solid var(--glass-border)', borderRadius: '0.85rem', padding: '1rem 1.15rem' }}>
      <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.35rem' }}>{label}</div>
      <div style={{ fontSize: '1.25rem', fontWeight: 700, color: color || 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
        {icon}{value}
      </div>
      {note && <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)', marginTop: '0.25rem' }}>{note}</div>}
    </div>
  );
}

const th = { padding: '0.75rem 0.9rem', fontWeight: 600, fontSize: '0.74rem' };
const td = { padding: '0.65rem 0.9rem', color: 'var(--text-secondary)', fontSize: '0.84rem', fontVariantNumeric: 'tabular-nums' };

export default PartyLedgerModal;

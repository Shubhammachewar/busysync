import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Activity, Send, User, Phone, MapPin, FileText, Package, ShoppingBag,
  ExternalLink, MessageCircle, AlertCircle, Clock, Layers, Sparkles,
  CheckCircle2, ChevronRight, Download, Share2, Copy, Check, ShieldCheck,
  Calendar, RotateCcw, Globe, Edit2, X
} from 'lucide-react';
import PartyLedgerModal from '../components/PartyLedgerModal';
import { useLedger } from '../contexts/LedgerContext';
import { useLanguage } from '../contexts/LanguageContext';
import { getPartyText } from '../utils/partyAnalyticsI18n';

// Analytics Sub-components
import PartySearchHeader from '../components/analytics/PartySearchHeader';
import KPIStatsGrid from '../components/analytics/KPIStatsGrid';
import PartyTrendCharts from '../components/analytics/PartyTrendCharts';
import UnpaidBillsTable from '../components/analytics/UnpaidBillsTable';
import ItemsTransactionTable from '../components/analytics/ItemsTransactionTable';
import TransactionsTimeline from '../components/analytics/TransactionsTimeline';
import PartyWhatsAppModal from '../components/analytics/PartyWhatsAppModal';
import ToastNotification from '../components/analytics/ToastNotification';
import UiTipBanner from '../components/UiTipBanner';
import { exportToPdf } from '../utils/exportUtils';
import { usePrivacy } from '../contexts/PrivacyContext';

const PartyAnalyticsDashboard = () => {
  const { openVoucher, openPartyLedger } = useLedger();
  const { language, setLanguage, supportedLanguages } = useLanguage();
  const t = (key, params) => getPartyText(language, key, params);

  const [accounts, setAccounts] = useState([]);
  const [selectedCode, setSelectedCode] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [duration, setDuration] = useState('THIS_FY');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [expandedTimeline, setExpandedTimeline] = useState({});
  const [selectedBillsForReminder, setSelectedBillsForReminder] = useState(null);

  // Active Multi-View Tab: 'TIMELINE' | 'UNPAID_BILLS' | 'PRODUCTS'
  const [activeTab, setActiveTab] = useState('TIMELINE');
  const [selectedAgingBucket, setSelectedAgingBucket] = useState(null); // null | '0_30' | '31_60' | '61_90' | '90_PLUS'

  const toggleTimelineExpand = (vchId) => {
    setExpandedTimeline(prev => ({ ...prev, [vchId]: !prev[vchId] }));
  };

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Filtered unpaid bills based on selected aging bucket
  const filteredUnpaidBills = useMemo(() => {
    const list = data?.unpaidBills || [];
    if (!selectedAgingBucket) return list;
    if (selectedAgingBucket === '0_30') return list.filter(b => b.daysOld <= 30);
    if (selectedAgingBucket === '31_60') return list.filter(b => b.daysOld > 30 && b.daysOld <= 60);
    if (selectedAgingBucket === '61_90') return list.filter(b => b.daysOld > 60 && b.daysOld <= 90);
    if (selectedAgingBucket === '90_PLUS') return list.filter(b => b.daysOld > 90);
    return list;
  }, [data?.unpaidBills, selectedAgingBucket]);

  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const dashboardRef = useRef(null);

  // WhatsApp Share / Statement Modal
  const [showShareModal, setShowShareModal] = useState(false);
  const [modalMode, setModalMode] = useState('STATEMENT'); // 'STATEMENT' | 'DETAILED_LEDGER'
  const [sharing, setSharing] = useState(false);
  const [toast, setToast] = useState({ message: '', type: '' });
  const [copiedLink, setCopiedLink] = useState(false);

  // Address Edit State
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [editAddressVal, setEditAddressVal] = useState('');
  const [isSavingAddress, setIsSavingAddress] = useState(false);

  const handleSaveAddress = async () => {
    if (!data?.account?.masterCode && !data?.account?.id) return;
    setIsSavingAddress(true);
    try {
      const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const cleanAddr = editAddressVal.trim();
      const res = await fetch(`/api/dashboards/party-ledger/update-party-info`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          accountCode: data.account.masterCode || data.account.id,
          partyName: data.account.name,
          address: cleanAddr
        })
      });
      const resData = await res.json();
      if (resData.success) {
        setData(prev => ({
          ...prev,
          account: { ...prev.account, address: cleanAddr }
        }));
        setIsEditingAddress(false);
        setToast({ message: 'Address updated successfully', type: 'success' });
      } else {
        setToast({ message: resData.error || 'Failed to update address', type: 'error' });
      }
    } catch (err) {
      setToast({ message: err.message, type: 'error' });
    } finally {
      setIsSavingAddress(false);
    }
  };

  const { hideSaleNumbers, hideAllNumbers } = usePrivacy();

  const fmt = (v) => (hideSaleNumbers || hideAllNumbers) ? '₹ ••••••' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);

  const openPaymentReminderModal = (targetBills = null) => {
    setModalMode('STATEMENT');
    if (Array.isArray(targetBills)) {
      setSelectedBillsForReminder(targetBills);
    } else if (targetBills) {
      setSelectedBillsForReminder([targetBills]);
    } else {
      setSelectedBillsForReminder(null);
    }
    setShowShareModal(true);
  };

  const openDetailedLedgerModal = () => {
    setModalMode('DETAILED_LEDGER');
    setSelectedBillsForReminder(null);
    setShowShareModal(true);
  };

  const handleShare = async (targetPhone, targetMessage, targetPdfOptions) => {
    const phoneToUse = targetPhone || data?.account?.cleanPhone || data?.account?.mobileNo;
    if (!phoneToUse) {
      setToast({ message: 'Phone number required', type: 'error' });
      return;
    }
    setSharing(true);
    try {
      if (targetPdfOptions?.isDetailedLedger) {
        // Send verified server-side Detailed Ledger PDF!
        let targetWhatsApp = phoneToUse.replace(/\D/g, '');
        if (targetWhatsApp.length === 10) targetWhatsApp = `91${targetWhatsApp}`;

        const res = await fetch(`/api/dashboards/party-ledger/share`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            partyName: data.account.name,
            mobileNo: phoneToUse,
            address: data.account.address || '',
            aadharNo: data.account.aadharNo || '',
            ledger: data.timeline || [],
            totals: {
              openingBalance: targetPdfOptions.openingBalance || 0,
              totalDebit: targetPdfOptions.totalDebit || 0,
              totalCredit: targetPdfOptions.totalCredit || 0,
              closingBalance: targetPdfOptions.closingBalance || data.kpis.amountReceivable || 0
            },
            targetWhatsApp,
            customMessage: targetMessage,
            includeItems: targetPdfOptions?.includeItems !== undefined ? targetPdfOptions.includeItems : true
          })
        });
        const result = await res.json();
        if (res.ok && result.success) {
          setToast({
            message: (targetPdfOptions?.includeItems === false)
              ? `Simple Ledger PDF sent successfully to +${targetWhatsApp} via WhatsApp!`
              : `Detailed Ledger PDF sent successfully to +${targetWhatsApp} via WhatsApp!`,
            type: 'success'
          });
          setShowShareModal(false);
          setSelectedBillsForReminder(null);
        } else {
          throw new Error(result.error || result.message || 'Failed to send ledger');
        }
      } else {
        await exportToPdf(dashboardRef.current, phoneToUse, targetMessage || 'Here is your party analytics report.');
        setToast({ message: 'Shared successfully via WhatsApp!', type: 'success' });
        setShowShareModal(false);
        setSelectedBillsForReminder(null);
      }
    } catch (err) {
      console.error(err);
      setToast({ message: 'Failed to share: ' + err.message, type: 'error' });
    } finally {
      setSharing(false);
    }
  };

  const copyPassbookUrl = () => {
    let url = data?.account?.passbookUrl;
    if (url && url.includes('/api/adv/party-ledger-html')) {
      url = null;
    }
    const liveBase = (data?.account?.passbookBaseUrl || 'https://passbook.busysync.in').replace(/\/+$/, '');
    if (!url && data?.account?.passbookToken) {
      url = `/p/${data.account.passbookToken}`;
    } else if (!url && data?.account?.cleanPhone) {
      url = `/p/${data.account.cleanPhone}`;
    } else if (!url && data?.account?.masterCode) {
      url = `/p?acc=${encodeURIComponent(data.account.masterCode)}`;
    }
    if (url) {
      const cleanPath = url.replace(/^https?:\/\/[^/]+/, '');
      const fullUrl = (url.startsWith('http') && !url.includes('localhost') && !url.includes('127.0.0.1'))
        ? url
        : `${liveBase}${cleanPath.startsWith('/') ? '' : '/'}${cleanPath}`;
      navigator.clipboard.writeText(fullUrl);
      setCopiedLink(true);
      setToast({ message: t('linkCopied'), type: 'success' });
      setTimeout(() => setCopiedLink(false), 2500);
    } else {
      setToast({ message: 'Passbook link unavailable', type: 'error' });
    }
  };

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const codeParam = urlParams.get('accountCode');
    const nameParam = urlParams.get('partyName') || urlParams.get('name');
    if (codeParam) {
      setSelectedCode(codeParam);
    }
    if (nameParam) {
      setSearchTerm(nameParam);
    }

    let accUrl = `/api/dashboards/accounts`;
    const selectedFyId = localStorage.getItem('selectedFyId');
    if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
      accUrl += `?financialYearId=${selectedFyId}`;
    }

    fetch(accUrl)
      .then(r => r.json())
      .then(res => {
        const list = Array.isArray(res) ? res : [];
        setAccounts(list);
        if (codeParam) {
          const match = list.find(a => String(a.masterCode || a.id) === String(codeParam) || String(a.code) === String(codeParam));
          if (match && match.name) {
            setSearchTerm(match.name);
          } else if (nameParam) {
            setSearchTerm(nameParam);
          }
        } else if (nameParam && list.length > 0) {
          const match = list.find(a => (a.name || '').trim().toLowerCase() === nameParam.trim().toLowerCase());
          if (match) {
            setSelectedCode(match.masterCode || match.id);
            setSearchTerm(match.name);
          }
        }
      })
      .catch(err => {
        console.error("Error loading accounts:", err);
        setAccounts([]);
      });
  }, []);

  // UseEffect for fetching analytics data with AbortController and Debounce
  useEffect(() => {
    if (!selectedCode) {
      setData(null);
      return;
    }
    if (duration === 'CUSTOM' && (!customStartDate || !customEndDate)) {
      return;
    }

    const abortController = new AbortController();

    // Debounce timer
    const timer = setTimeout(() => {
      setLoading(true);
      let url = `/api/dashboards/party-analytics?accountCode=${encodeURIComponent(selectedCode)}&duration=${duration}`;
      if (duration === 'CUSTOM') {
        url += `&startDate=${customStartDate}&endDate=${customEndDate}`;
      }
      const selectedFyId = localStorage.getItem('selectedFyId');
      if (selectedFyId && selectedFyId !== 'all' && selectedFyId !== 'ALL') {
        url += `&financialYearId=${selectedFyId}`;
      }

      fetch(url, { signal: abortController.signal })
        .then(async r => {
          const json = await r.json();
          if (!r.ok) throw new Error(json.error || "Failed to fetch analytics");
          return json;
        })
        .then(res => {
          setData(res);
          setError(null);
          if (selectedCode && window.history?.replaceState) {
            const currentParams = new URLSearchParams(window.location.search);
            if (currentParams.get('accountCode') !== selectedCode) {
              currentParams.set('accountCode', selectedCode);
              window.history.replaceState(null, '', `${window.location.pathname}?${currentParams.toString()}`);
            }
          }
        })
        .catch(err => {
          if (err.name === 'AbortError') return; // Ignore aborts
          console.error(err);
          setError(err.message || "Error loading party data");
        })
        .finally(() => setLoading(false));
    }, 400); // 400ms debounce

    return () => {
      clearTimeout(timer);
      abortController.abort();
    };
  }, [selectedCode, duration, customStartDate, customEndDate]);

  return (
    <div className="page-wrapper animate-fade-in">
      <ToastNotification message={toast.message} type={toast.type} onClose={() => setToast({ message: '', type: '' })} />

      {/* 🌟 PAGE HEADER MATCHING NEW SYSTEM UI LANGUAGE 🌟 */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
        <div className="page-header-left">
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 'var(--radius-md)',
                background: 'var(--badge-blue-bg)',
                color: 'var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Activity size={22} />
            </div>
            {t('pageTitle')}
          </h1>
          <p className="page-subtitle">
            {t('pageSubtitle')}
          </p>
        </div>

        <div className="page-header-right" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>

          {/* 🌐 System Language Switcher Pill */}
          <div
            style={{
              display: 'flex',
              background: 'var(--bg-tertiary)',
              padding: '3px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              alignItems: 'center'
            }}
            title="Switch System Language"
          >
            {[
              { code: 'en', label: 'English', flag: '🇬🇧' },
              { code: 'hi', label: 'हिंदी', flag: '🇮🇳' },
              { code: 'mr', label: 'मराठी', flag: '🚩' }
            ].map(lang => {
              const isSelected = language === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLanguage(lang.code)}
                  style={{
                    padding: '0.3rem 0.65rem',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.78rem',
                    fontWeight: isSelected ? 700 : 500,
                    border: 'none',
                    cursor: 'pointer',
                    background: isSelected ? 'var(--bg-secondary)' : 'transparent',
                    color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    boxShadow: isSelected ? 'var(--shadow-sm)' : 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    transition: 'all var(--transition-fast)'
                  }}
                >
                  <span>{lang.flag}</span>
                  <span>{lang.label}</span>
                </button>
              );
            })}
          </div>

          {data && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={copyPassbookUrl}
                style={{ fontWeight: 600 }}
                title="Copy secure customer passbook link"
              >
                {copiedLink ? <Check size={14} color="var(--accent-success)" /> : <ExternalLink size={14} />}
                {copiedLink ? t('linkCopied') : t('copyPassbook')}
              </button>

              {/* 📑 SEND DETAILED LEDGER BUTTON */}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={openDetailedLedgerModal}
                style={{
                  fontWeight: 700,
                  background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.12) 0%, rgba(37, 99, 235, 0.18) 100%)',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                  color: 'var(--accent-primary)'
                }}
                title="Send Official Detailed Ledger Statement via WhatsApp"
              >
                <FileText size={14} /> {t('sendDetailedLedger')}
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openPaymentReminderModal()}
                style={{ fontWeight: 600 }}
              >
                <Send size={14} /> {t('sendStatement')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* 🔍 SEARCH AND DURATION FILTER */}
      <PartySearchHeader
        accounts={accounts}
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        setSelectedCode={setSelectedCode}
        duration={duration}
        setDuration={setDuration}
        customStartDate={customStartDate}
        setCustomStartDate={setCustomStartDate}
        customEndDate={customEndDate}
        setCustomEndDate={setCustomEndDate}
      />

      {/* NO PARTY SELECTED STATE */}
      {!selectedCode && !loading && (
        <div className="content-card" style={{ padding: '4rem 2rem', textAlign: 'center', background: 'var(--glass-bg-subtle)', border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-lg)' }}>
          <div style={{ width: 64, height: 64, borderRadius: 'var(--radius-xl)', background: 'var(--badge-blue-bg)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem', color: 'var(--accent-primary)' }}>
            <Activity size={32} />
          </div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-primary)', margin: '0 0 0.5rem 0' }}>
            {t('noPartySelectedTitle')}
          </h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-tertiary)', maxWidth: 480, margin: '0 auto', lineHeight: 1.6 }}>
            {t('noPartySelectedDesc')}
          </p>
        </div>
      )}

      {/* LOADING STATE */}
      {loading && (
        <div className="page-loading" style={{ minHeight: '340px' }}>
          <div className="loader" style={{ width: 32, height: 32 }} />
          <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
            {t('generatingAnalytics')}
          </span>
        </div>
      )}

      {/* ERROR STATE */}
      {error && !loading && (
        <div style={{ padding: '1rem 1.25rem', borderRadius: 'var(--radius-md)', background: 'var(--badge-red-bg)', border: '1px solid rgba(239, 68, 68, 0.25)', color: 'var(--accent-danger)', margin: '1.5rem 0', fontSize: '0.875rem' }}>
          {error}
        </div>
      )}

      {/* DATA VISUALIZATION VIEW */}
      {data && !loading && (
        <div ref={dashboardRef}>

          {/* 🌟 PARTY EXECUTIVE HEADER BANNER WITH ACTION HUB 🌟 */}
          <div
            className="content-card"
            style={{
              padding: '1.25rem 1.5rem',
              marginBottom: '1.5rem',
              background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.04) 0%, rgba(139, 92, 246, 0.04) 100%)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1.25rem' }}>

              {/* Left Identity Details */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: 'var(--radius-md)',
                    background: 'linear-gradient(135deg, var(--accent-primary) 0%, var(--accent-primary-hover) 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    boxShadow: '0 4px 14px rgba(37, 99, 235, 0.25)',
                    flexShrink: 0
                  }}
                >
                  <User size={26} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <h2
                      className="ledger-link"
                      onClick={() => openPartyLedger(data.account.masterCode, data.account.name)}
                      style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, cursor: 'pointer', color: 'var(--text-primary)' }}
                      title="Click to open full party ledger"
                    >
                      {data.account.name}
                    </h2>
                    <span
                      className={`badge ${data.kpis.riskLevel === 'Low' ? 'badge-green' : data.kpis.riskLevel === 'Medium' ? 'badge-amber' : 'badge-red'}`}
                      style={{ fontSize: '0.74rem', padding: '0.2rem 0.65rem' }}
                    >
                      {data.kpis.riskLevel === 'Low' ? t('lowRisk') : data.kpis.riskLevel === 'Medium' ? t('mediumRisk') : t('highRisk')} &bull; {t('healthLabel')}: {data.kpis.partyHealth}/100
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                    {data.account.mobileNo && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Phone size={13} color="var(--accent-primary)" /> <strong>+91 {data.account.mobileNo}</strong>
                      </span>
                    )}
                    {/* 📍 Address Quick-Edit Badge */}
                    {isEditingAddress ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: 'var(--bg-elevated)', border: '1px solid var(--accent-primary)', borderRadius: '0.45rem', padding: '0.15rem 0.4rem', boxShadow: '0 0 8px rgba(59,130,246,0.25)' }}>
                        <MapPin size={13} color="var(--accent-primary)" />
                        <input
                          type="text"
                          value={editAddressVal}
                          onChange={(e) => setEditAddressVal(e.target.value)}
                          placeholder="Party address"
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
                            padding: '0 0.2rem',
                            fontSize: '0.75rem'
                          }}
                        >
                          ✕
                        </button>
                      </span>
                    ) : (
                      <span
                        onClick={() => {
                          setEditAddressVal(data.account.address || '');
                          setIsEditingAddress(true);
                        }}
                        title="Click to edit address"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          maxWidth: '380px',
                          cursor: 'pointer',
                          padding: '0.15rem 0.45rem',
                          borderRadius: '0.4rem',
                          background: data.account.address ? 'transparent' : 'rgba(148, 163, 184, 0.1)',
                          border: data.account.address ? 'none' : '1px dashed rgba(148, 163, 184, 0.3)',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        <MapPin size={13} color={data.account.address ? 'var(--text-tertiary)' : 'var(--accent-primary)'} />
                        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {data.account.address || '+ Add Address'}
                        </span>
                        <span style={{ fontSize: '0.65rem', opacity: 0.65, marginLeft: 2 }}>✎</span>
                      </span>
                    )}
                    {data.account.creditLimit > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
                        <ShieldCheck size={13} /> {t('creditLimitPrefix')}: {fmt(data.account.creditLimit)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Operational Action Hub */}
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                {data.account.partyCallLink && (
                  <a
                    href={data.account.partyCallLink}
                    className="btn btn-sm"
                    style={{
                      background: 'var(--badge-green-bg)',
                      color: 'var(--badge-green-text)',
                      border: '1px solid rgba(16, 185, 129, 0.25)',
                      fontWeight: 600,
                      textDecoration: 'none'
                    }}
                    title="Direct phone dial"
                  >
                    <Phone size={13} /> {t('directCall')}
                  </a>
                )}

                {data.account.partyWaLink && (
                  <a
                    href={data.account.partyWaLink}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm"
                    style={{
                      background: 'var(--badge-blue-bg)',
                      color: 'var(--badge-blue-text)',
                      border: '1px solid rgba(37, 99, 235, 0.25)',
                      fontWeight: 600,
                      textDecoration: 'none'
                    }}
                    title="Chat on WhatsApp"
                  >
                    <MessageCircle size={13} /> {t('directChat')}
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => openPartyLedger(data.account.masterCode, data.account.name)}
                  className="btn btn-sm btn-secondary"
                >
                  <FileText size={13} color="var(--accent-primary)" /> {t('fullLedger')}
                </button>

                <button
                  type="button"
                  onClick={openDetailedLedgerModal}
                  className="btn btn-sm btn-primary"
                  style={{ fontWeight: 700 }}
                  title="Send Detailed Ledger on WhatsApp"
                >
                  <Send size={13} /> {t('sendDetailedLedger')}
                </button>
              </div>

            </div>
          </div>

          {/* 🌟 4 PREDICTIVE INTELLIGENCE CARDS & 6 FINANCIAL MATRIX CARDS 🌟 */}
          <KPIStatsGrid data={data} />

          {/* 🌟 VISUAL TREND CHARTS: BILLING VS COLLECTIONS & BASKET AFFINITY 🌟 */}
          <PartyTrendCharts
            monthlyTrend={data.monthlyTrend}
            categories={data.categories}
            aging={data.aging}
            partyName={data.account.name}
          />

          {/* Dynamic Intelligence Tip in Active System Language */}
          <UiTipBanner tipKey="partyDsoTip" badge="ANALYTICS INSIGHT" style={{ margin: '1rem 0 1.25rem' }} />

          {/* 🌟 INTERACTIVE AGING WATERFALL BREAKDOWN 🌟 */}
          {(() => {
            const agingObj = data.aging || data.kpis?.aging || { current: 0, days31_60: 0, days61_90: 0, days90_plus: 0 };
            const totalAgingAmt = (agingObj.current || 0) + (agingObj.days31_60 || 0) + (agingObj.days61_90 || 0) + (agingObj.days90_plus || 0);

            const allUnpaid = data.unpaidBills || [];
            const buckets = [
              {
                key: '0_30',
                label: '0–30 Days',
                tag: 'Current',
                amount: agingObj.current || 0,
                color: '#10b981',
                bg: 'rgba(16, 185, 129, 0.08)',
                border: 'rgba(16, 185, 129, 0.25)',
                activeBg: 'rgba(16, 185, 129, 0.18)',
                count: allUnpaid.filter(b => b.daysOld <= 30).length
              },
              {
                key: '31_60',
                label: '31–60 Days',
                tag: 'Overdue',
                amount: agingObj.days31_60 || 0,
                color: '#3b82f6',
                bg: 'rgba(59, 130, 246, 0.08)',
                border: 'rgba(59, 130, 246, 0.25)',
                activeBg: 'rgba(59, 130, 246, 0.18)',
                count: allUnpaid.filter(b => b.daysOld > 30 && b.daysOld <= 60).length
              },
              {
                key: '61_90',
                label: '61–90 Days',
                tag: 'High Alert',
                amount: agingObj.days61_90 || 0,
                color: '#f59e0b',
                bg: 'rgba(245, 158, 11, 0.08)',
                border: 'rgba(245, 158, 11, 0.25)',
                activeBg: 'rgba(245, 158, 11, 0.18)',
                count: allUnpaid.filter(b => b.daysOld > 60 && b.daysOld <= 90).length
              },
              {
                key: '90_PLUS',
                label: '90+ Days',
                tag: 'Critical Default',
                amount: agingObj.days90_plus || 0,
                color: '#ef4444',
                bg: 'rgba(239, 68, 68, 0.08)',
                border: 'rgba(239, 68, 68, 0.25)',
                activeBg: 'rgba(239, 68, 68, 0.18)',
                count: allUnpaid.filter(b => b.daysOld > 90).length
              }
            ];

            return (
              <div
                className="content-card"
                style={{
                  padding: '1.15rem 1.35rem',
                  marginBottom: '1.25rem',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-lg)'
                }}
              >
                {/* Header Row */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div style={{ width: 28, height: 28, borderRadius: '6px', background: 'var(--badge-blue-bg)', color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Clock size={16} />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        Receivable Aging Waterfall
                      </h4>
                      <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                        Click any bucket to filter invoices ({allUnpaid.length} total pending bills &bull; {fmt(totalAgingAmt)})
                      </p>
                    </div>
                  </div>

                  {selectedAgingBucket && (
                    <button
                      type="button"
                      onClick={() => setSelectedAgingBucket(null)}
                      style={{
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '9999px',
                        padding: '0.25rem 0.75rem',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        color: 'var(--accent-primary)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <RotateCcw size={12} /> Clear Filter &bull; Show All ({allUnpaid.length})
                    </button>
                  )}
                </div>

                {/* Segmented Waterfall Track */}
                <div style={{
                  height: '10px',
                  borderRadius: '9999px',
                  background: 'var(--bg-tertiary)',
                  display: 'flex',
                  overflow: 'hidden',
                  marginBottom: '1rem',
                  border: '1px solid var(--glass-border-subtle)'
                }}>
                  {buckets.map(b => {
                    const pct = totalAgingAmt > 0 && b.amount > 0 ? Math.max(4, Math.round((b.amount / totalAgingAmt) * 100)) : 0;
                    if (pct === 0) return null;
                    const isSelected = selectedAgingBucket === b.key;
                    return (
                      <div
                        key={b.key}
                        title={`${b.label}: ${fmt(b.amount)} (${pct}%)`}
                        onClick={() => {
                          setSelectedAgingBucket(prev => prev === b.key ? null : b.key);
                          setActiveTab('UNPAID_BILLS');
                        }}
                        style={{
                          width: `${pct}%`,
                          background: b.color,
                          cursor: 'pointer',
                          opacity: selectedAgingBucket && !isSelected ? 0.35 : 1,
                          filter: isSelected ? 'brightness(1.2)' : 'none',
                          transition: 'all 0.2s ease'
                        }}
                      />
                    );
                  })}
                </div>

                {/* 4 Interactive Waterfall Bucket Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
                  {buckets.map(b => {
                    const isSelected = selectedAgingBucket === b.key;
                    return (
                      <div
                        key={b.key}
                        onClick={() => {
                          setSelectedAgingBucket(prev => prev === b.key ? null : b.key);
                          setActiveTab('UNPAID_BILLS');
                        }}
                        style={{
                          padding: '0.75rem 0.9rem',
                          borderRadius: 'var(--radius-md)',
                          background: isSelected ? b.activeBg : b.bg,
                          border: isSelected ? `2px solid ${b.color}` : `1px solid ${b.border}`,
                          boxShadow: isSelected ? `0 0 12px ${b.color}33` : 'none',
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          transform: isSelected ? 'translateY(-2px)' : 'none'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', fontWeight: 700, color: b.color }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: b.color, display: 'inline-block' }} />
                            {b.label}
                          </span>
                          <span style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-tertiary)', background: 'var(--bg-secondary)', padding: '0.1rem 0.35rem', borderRadius: '4px' }}>
                            {b.tag}
                          </span>
                        </div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.2rem' }}>
                          {fmt(b.amount)}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: isSelected ? b.color : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 600 }}>
                          <span>{b.count} Bill{b.count !== 1 ? 's' : ''}</span>
                          {isSelected && <span>&bull; Filtered Active</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* 🌟 3-TAB MULTI-VIEW SECTION IN MODERN V2 SEGMENTED PILL FORMAT 🌟 */}
          <div
            style={{
              display: 'flex',
              background: 'var(--bg-tertiary)',
              padding: '4px',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-subtle)',
              marginBottom: '1.25rem',
              gap: '4px',
              overflowX: 'auto'
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('TIMELINE')}
              style={{
                padding: '0.55rem 1.15rem',
                borderRadius: 'var(--radius-md)',
                border: 'none',
                background: activeTab === 'TIMELINE' ? 'var(--bg-secondary)' : 'transparent',
                color: activeTab === 'TIMELINE' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                boxShadow: activeTab === 'TIMELINE' ? 'var(--shadow-sm)' : 'none',
                fontWeight: activeTab === 'TIMELINE' ? 700 : 500,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                whiteSpace: 'nowrap',
                transition: 'all var(--transition-fast)'
              }}
            >
              <FileText size={15} color={activeTab === 'TIMELINE' ? 'var(--accent-primary)' : 'var(--text-tertiary)'} />
              <span>{t('tabTimeline')}</span>
              <span
                className="badge"
                style={{
                  background: activeTab === 'TIMELINE' ? 'var(--badge-blue-bg)' : 'var(--bg-primary)',
                  color: activeTab === 'TIMELINE' ? 'var(--badge-blue-text)' : 'var(--text-tertiary)',
                  fontSize: '0.68rem',
                  padding: '0.1rem 0.45rem'
                }}
              >
                {data.timeline?.length || 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('UNPAID_BILLS')}
              style={{
                padding: '0.55rem 1.15rem',
                borderRadius: 'var(--radius-md)',
                border: 'none',
                background: activeTab === 'UNPAID_BILLS' ? 'var(--bg-secondary)' : 'transparent',
                color: activeTab === 'UNPAID_BILLS' ? 'var(--accent-danger)' : 'var(--text-secondary)',
                boxShadow: activeTab === 'UNPAID_BILLS' ? 'var(--shadow-sm)' : 'none',
                fontWeight: activeTab === 'UNPAID_BILLS' ? 700 : 500,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                whiteSpace: 'nowrap',
                transition: 'all var(--transition-fast)'
              }}
            >
              <AlertCircle size={15} color={activeTab === 'UNPAID_BILLS' ? 'var(--accent-danger)' : 'var(--text-tertiary)'} />
              <span>{t('tabUnpaidBills')}</span>
              <span
                className="badge"
                style={{
                  background: activeTab === 'UNPAID_BILLS' ? 'var(--badge-red-bg)' : 'var(--bg-primary)',
                  color: activeTab === 'UNPAID_BILLS' ? 'var(--badge-red-text)' : 'var(--text-tertiary)',
                  fontSize: '0.68rem',
                  padding: '0.1rem 0.45rem'
                }}
              >
                {filteredUnpaidBills.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('PRODUCTS')}
              style={{
                padding: '0.55rem 1.15rem',
                borderRadius: 'var(--radius-md)',
                border: 'none',
                background: activeTab === 'PRODUCTS' ? 'var(--bg-secondary)' : 'transparent',
                color: activeTab === 'PRODUCTS' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                boxShadow: activeTab === 'PRODUCTS' ? 'var(--shadow-sm)' : 'none',
                fontWeight: activeTab === 'PRODUCTS' ? 700 : 500,
                fontSize: '0.84rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                whiteSpace: 'nowrap',
                transition: 'all var(--transition-fast)'
              }}
            >
              <Package size={15} color={activeTab === 'PRODUCTS' ? 'var(--accent-primary)' : 'var(--text-tertiary)'} />
              <span>{t('tabProducts')}</span>
              <span
                className="badge"
                style={{
                  background: activeTab === 'PRODUCTS' ? 'var(--badge-sky-bg)' : 'var(--bg-primary)',
                  color: activeTab === 'PRODUCTS' ? 'var(--badge-sky-text)' : 'var(--text-tertiary)',
                  fontSize: '0.68rem',
                  padding: '0.1rem 0.45rem'
                }}
              >
                {(data.itemsSold?.length || 0) + (data.itemsBought?.length || 0)}
              </span>
            </button>
          </div>

          {/* TAB 1: TRANSACTIONS TIMELINE */}
          {activeTab === 'TIMELINE' && (
            <TransactionsTimeline
              timeline={data.timeline}
              expandedTimeline={expandedTimeline}
              toggleTimelineExpand={toggleTimelineExpand}
              openVoucher={openVoucher}
              partyName={data.account.name}
            />
          )}

          {/* TAB 2: UNPAID BILLS RECONCILIATION */}
          {activeTab === 'UNPAID_BILLS' && (
            <div>
              {selectedAgingBucket && (
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '0.6rem 1rem', background: 'rgba(59, 130, 246, 0.1)',
                  border: '1px solid rgba(59, 130, 246, 0.3)', borderRadius: 'var(--radius-md)',
                  marginBottom: '1rem', fontSize: '0.82rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
                    <Clock size={15} />
                    <span>
                      Filtered to <strong>{selectedAgingBucket === '0_30' ? '0–30 Days' : selectedAgingBucket === '31_60' ? '31–60 Days' : selectedAgingBucket === '61_90' ? '61–90 Days' : '90+ Days (Critical)'}</strong>: {filteredUnpaidBills.length} bills &bull; Total {fmt(filteredUnpaidBills.reduce((s, b) => s + (b.pendingAmount || 0), 0))}
                    </span>
                  </div>
                  <button
                    onClick={() => setSelectedAgingBucket(null)}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-danger)', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <X size={13} /> Reset Filter
                  </button>
                </div>
              )}
              <UnpaidBillsTable
                unpaidBills={filteredUnpaidBills}
                openVoucher={openVoucher}
                onSendBillReminder={(bills) => openPaymentReminderModal(bills)}
                partyName={data.account.name}
              />
            </div>
          )}

          {/* TAB 3: ITEMS SOLD & PURCHASED */}
          {activeTab === 'PRODUCTS' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
              <ItemsTransactionTable
                title="Items Sold To Party"
                icon={Package}
                items={data.itemsSold}
                partyName={data.account.name}
                type="sales"
              />
              <ItemsTransactionTable
                title="Items Purchased From Party"
                icon={ShoppingBag}
                items={data.itemsBought}
                partyName={data.account.name}
                type="purchases"
              />
            </div>
          )}

          {/* Ledger Modal */}
          {showLedgerModal && data.account && (
            <PartyLedgerModal
              accountCode={data.account.masterCode}
              partyName={data.account.name}
              onClose={() => setShowLedgerModal(false)}
            />
          )}

          {/* 🌟 REDESIGNED DUAL-PANE WHATSAPP STATEMENT STUDIO MODAL 🌟 */}
          <PartyWhatsAppModal
            isOpen={showShareModal}
            onClose={() => {
              setShowShareModal(false);
              setSelectedBillsForReminder(null);
            }}
            data={data}
            initialBills={selectedBillsForReminder}
            initialMode={modalMode}
            onSendPdf={handleShare}
            isSendingPdf={sharing}
          />

        </div>
      )}
    </div>
  );
};

export default PartyAnalyticsDashboard;

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users, Smartphone, Search, RefreshCw, Send, BookOpen, MapPin,
  CheckCircle2, AlertCircle, Zap, MessageSquare, Upload, Radio, FileSpreadsheet
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { useLedger } from '../../contexts/LedgerContext';
import PfaAutoSharePanel from './PfaAutoSharePanel';

const TABS = [
  { id: 'directory', label: 'Customer & Village Directory', icon: Users },
  { id: 'groups', label: 'Community & Village Groups', icon: MessageSquare },
  { id: 'erp-autoshare', label: 'AdvPACK Studio', icon: Zap }
];

export default function PfaWhatsAppGateway({ initialTab = 'directory' }) {
  const { selectedCompany } = useAuth();
  const ledger = useLedger();
  const companyCode = selectedCompany?.companyCode || selectedCompany?.code || '';

  const [activeTab, setActiveTab] = useState(
    ['directory', 'groups', 'erp-autoshare'].includes(initialTab) ? initialTab : 'directory'
  );
  const [waStatus, setWaStatus] = useState({ connected: false, phone: '', loading: true });

  // Tab 1: Directory & Lookup
  const [dirData, setDirData] = useState({ accounts: [], villages: [], stats: {}, watcherStatus: {} });
  const [loadingDir, setLoadingDir] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [villageFilter, setVillageFilter] = useState('ALL');
  const [dirFilter, setDirFilter] = useState('ALL'); // ALL | WITH_MOBILE | MISSING_MOBILE

  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);

  // Tab 2: Groups & Community
  const [groups, setGroups] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [participants, setParticipants] = useState([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);
  const [partFilter, setPartFilter] = useState('ALL'); // ALL | PFA | LEADS
  const [broadcastText, setBroadcastText] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Excel Lead Import Preview
  const [importPreview, setImportPreview] = useState(null);
  const [importingFile, setImportingFile] = useState(false);

  const getHeaders = useCallback(() => {
    const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(companyCode ? { 'x-company-code': companyCode } : {})
    };
  }, [companyCode]);

  const fetchWaStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/crm/whatsapp/status', { headers: getHeaders() });
      const data = await res.json();
      setWaStatus({
        connected: Boolean(data?.connected || data?.ready || data?.status === 'CONNECTED'),
        phone: data?.phone || data?.user?.id || '',
        loading: false
      });
    } catch {
      setWaStatus({ connected: false, phone: '', loading: false });
    }
  }, [getHeaders]);

  const fetchDirectory = useCallback(async () => {
    setLoadingDir(true);
    try {
      const params = new URLSearchParams({
        companyCode,
        q: searchQ,
        village: villageFilter,
        filter: dirFilter
      });
      const res = await fetch(`/api/crm/whatsapp/pfa/directory?${params.toString()}`, { headers: getHeaders() });
      const data = await res.json();
      if (data?.success) {
        setDirData(data);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load PFA directory');
    } finally {
      setLoadingDir(false);
    }
  }, [companyCode, searchQ, villageFilter, dirFilter, getHeaders]);

  const fetchGroups = useCallback(async () => {
    setLoadingGroups(true);
    try {
      const res = await fetch('/api/crm/whatsapp/groups', { headers: getHeaders() });
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data?.groups || []);
      setGroups(list);
      if (list.length > 0 && !selectedGroupId) {
        setSelectedGroupId(list[0].id);
      }
    } catch {
      setGroups([]);
    } finally {
      setLoadingGroups(false);
    }
  }, [getHeaders, selectedGroupId]);

  const fetchGroupParticipants = useCallback(async (gid) => {
    if (!gid) return;
    setLoadingParticipants(true);
    try {
      const params = new URLSearchParams({ companyCode, software: 'ADV' });
      const res = await fetch(`/api/crm/whatsapp/groups/${encodeURIComponent(gid)}/participants?${params.toString()}`, {
        headers: getHeaders()
      });
      const data = await res.json();
      setParticipants(Array.isArray(data?.participants) ? data.participants : []);
    } catch {
      setParticipants([]);
    } finally {
      setLoadingParticipants(false);
    }
  }, [companyCode, getHeaders]);

  useEffect(() => {
    fetchWaStatus();
    fetchDirectory();
  }, [fetchWaStatus, fetchDirectory]);

  useEffect(() => {
    if (activeTab === 'groups') {
      fetchGroups();
    }
  }, [activeTab, fetchGroups]);

  useEffect(() => {
    if (activeTab === 'groups' && selectedGroupId) {
      fetchGroupParticipants(selectedGroupId);
    }
  }, [activeTab, selectedGroupId, fetchGroupParticipants]);

  const handleLookupPhone = async (e) => {
    e?.preventDefault();
    const digits = lookupPhone.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      toast.error('Enter a valid 10-digit mobile number');
      return;
    }
    setLookingUp(true);
    try {
      const params = new URLSearchParams({ phone: digits, companyCode, software: 'ADV' });
      const res = await fetch(`/api/crm/whatsapp/lookup-customer?${params.toString()}`, { headers: getHeaders() });
      const data = await res.json();
      setLookupResult(data);
    } catch (err) {
      toast.error(err.message || 'Lookup failed');
    } finally {
      setLookingUp(false);
    }
  };

  const handleSendPassbook = async (phone, partyName, accountCode) => {
    const tid = toast.loading(`Sending Passbook link to ${partyName || phone}…`);
    try {
      const res = await fetch('/api/crm/whatsapp/pfa/send-passbook-link', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ phone, partyName, accountCode, companyCode })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to send passbook link');
      toast.success(data.message || 'Passbook link sent!', { id: tid });
    } catch (err) {
      toast.error(err.message || 'Send failed', { id: tid });
    }
  };

  const handleSendReminder = async (phone, partyName, balance = 0) => {
    const tid = toast.loading(`Sending Reminder to ${partyName || phone}…`);
    try {
      const res = await fetch('/api/crm/whatsapp/pfa/send-reminder', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ phone, partyName, balance, companyCode })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.error || 'Failed to send reminder');
      toast.success(data.message || 'Reminder sent!', { id: tid });
    } catch (err) {
      toast.error(err.message || 'Reminder failed', { id: tid });
    }
  };

  const handleExcelPreview = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingFile(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('selectedGroupIds', JSON.stringify(selectedGroupId ? [selectedGroupId] : []));
      form.append('companyCode', companyCode);
      form.append('software', 'ADV');
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const res = await fetch('/api/crm/whatsapp/community-builder/import-preview', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}`, 'x-company-code': companyCode } : { 'x-company-code': companyCode },
        body: form
      });
      const data = await res.json();
      setImportPreview(data);
      toast.success(`Analyzed ${data.validContactsCount || 0} contacts against PFA ${companyCode}`);
    } catch (err) {
      toast.error(err.message || 'Import preview failed');
    } finally {
      setImportingFile(false);
      e.target.value = '';
    }
  };

  const handleBroadcastToGroup = async () => {
    if (!selectedGroupId || !broadcastText.trim()) {
      toast.error('Select a WhatsApp group and enter a message');
      return;
    }
    setSendingBroadcast(true);
    try {
      const res = await fetch('/api/crm/whatsapp/community-builder/broadcast', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          groupIds: [selectedGroupId],
          message: broadcastText.trim(),
          companyCode
        })
      });
      const data = await res.json();
      if (!res.ok || data?.error) throw new Error(data?.error || 'Broadcast failed');
      toast.success('Group broadcast queued!');
      setBroadcastText('');
    } catch (err) {
      toast.error(err.message || 'Broadcast failed');
    } finally {
      setSendingBroadcast(false);
    }
  };

  const filteredParticipants = participants.filter(p => {
    const isPfaMatch = Boolean(p.isBusyCustomer || p.partyName || p.accountCode);
    if (partFilter === 'PFA' && !isPfaMatch) return false;
    if (partFilter === 'LEADS' && isPfaMatch) return false;
    return true;
  });

  const stats = dirData.stats || {};
  const watcher = dirData.watcherStatus || {};

  return (
    <div className="page-wrapper" style={{ maxWidth: 1500, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Top Company-Scoped Header */}
      <div style={{
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-lg)',
        padding: '0.9rem 1.2rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', flexWrap: 'wrap' }}>
          <div style={{
            width: 38, height: 38, borderRadius: '0.65rem',
            background: 'rgba(139, 92, 246, 0.16)', color: '#8b5cf6',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <Smartphone size={19} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>WhatsApp Official Gateway</h2>
              <span style={{
                fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999,
                background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', border: '1px solid rgba(139, 92, 246, 0.35)'
              }}>
                AdvPACK / PFA 9.1 • {companyCode || 'PFA'}
              </span>
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
              {selectedCompany?.name || 'PFA Company'} — Farmer Directory, Village Groups &amp; AdvPACK Studio
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
            padding: '0.25rem 0.65rem', borderRadius: 999, fontSize: '0.72rem', fontWeight: 700,
            background: waStatus.connected ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            color: waStatus.connected ? '#10b981' : '#ef4444',
            border: `1px solid ${waStatus.connected ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`
          }}>
            {waStatus.connected ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
            <span>{waStatus.connected ? 'WhatsApp Connected' : 'WhatsApp Offline'}</span>
          </span>

          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
            padding: '0.25rem 0.65rem', borderRadius: 999, fontSize: '0.72rem', fontWeight: 700,
            background: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6',
            border: '1px solid rgba(139, 92, 246, 0.3)'
          }} title={watcher.folder || 'C:\\pfa91'}>
            <Radio size={12} />
            <span>AdvPACK Auto-Check: {watcher.running ? 'Live' : 'Active'}</span>
          </span>

          <button type="button" onClick={fetchWaStatus} className="btn btn-secondary btn-sm" style={{ height: 28, fontSize: '0.72rem' }}>
            <RefreshCw size={12} />
          </button>
        </div>
      </div>

      {/* 3-Tab Navigation */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {TABS.map(t => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: active ? 700 : 500 }}
            >
              <Icon size={14} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Customer & Village Directory */}
      {activeTab === 'directory' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* KPI Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
            {[
              { label: 'PFA Accounts', val: stats.totalAccounts || 0, color: '#8b5cf6' },
              { label: 'With Mobile', val: stats.withMobile || 0, color: '#10b981' },
              { label: 'Missing Mobile', val: stats.missingMobile || 0, color: '#f59e0b' },
              { label: 'Villages Mapped', val: stats.villagesCount || 0, color: '#3b82f6' }
            ].map(k => (
              <div key={k.label} className="content-card" style={{ padding: '0.85rem 1rem' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase' }}>{k.label}</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: k.color, marginTop: '0.2rem' }}>{Number(k.val).toLocaleString()}</div>
              </div>
            ))}
          </div>

          {/* Quick Number Lookup in PFA */}
          <div className="content-card" style={{ padding: '1rem' }}>
            <form onSubmit={handleLookupPhone} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
                <input
                  type="text"
                  value={lookupPhone}
                  onChange={(e) => setLookupPhone(e.target.value)}
                  placeholder="Quick 10-digit WhatsApp lookup in this PFA company…"
                  className="form-input"
                  style={{ paddingLeft: 32, width: '100%' }}
                />
              </div>
              <button type="submit" disabled={lookingUp} className="btn btn-primary btn-sm">
                {lookingUp ? 'Searching…' : 'Lookup Farmer'}
              </button>
            </form>

            {lookupResult && (
              <div style={{
                marginTop: '0.75rem', padding: '0.75rem 1rem', borderRadius: '0.6rem',
                background: lookupResult.found ? 'rgba(16,185,129,0.08)' : 'rgba(245,158,11,0.08)',
                border: `1px solid ${lookupResult.found ? 'rgba(16,185,129,0.28)' : 'rgba(245,158,11,0.28)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem'
              }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                    {lookupResult.found ? lookupResult.partyName : 'Not Found in PFA Company'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {lookupResult.found
                      ? `${lookupResult.village || lookupResult.address || 'PFA Account'} • +91${lookupResult.mobileNo}`
                      : lookupResult.message}
                  </div>
                </div>
                {lookupResult.found && (
                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => handleSendPassbook(lookupResult.mobileNo, lookupResult.partyName, lookupResult.accountCode)}>
                      <Send size={12} /> Send Passbook Link
                    </button>
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleSendReminder(lookupResult.mobileNo, lookupResult.partyName)}>
                      <MessageSquare size={12} /> Send Reminder
                    </button>
                    {lookupResult.accountCode && ledger?.openPartyLedger && (
                      <button type="button" className="btn btn-sm btn-secondary" onClick={() => ledger.openPartyLedger(lookupResult.accountCode, lookupResult.partyName)}>
                        <BookOpen size={12} /> Ledger
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Search & Village Filters + Table */}
          <div className="content-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search farmer name, village, or mobile…"
                className="form-input"
                style={{ flex: 1, minWidth: 220 }}
              />
              <select
                value={villageFilter}
                onChange={(e) => setVillageFilter(e.target.value)}
                className="form-input"
                style={{ width: 200 }}
              >
                <option value="ALL">All Villages ({stats.villagesCount || 0})</option>
                {(dirData.villages || []).map(v => (
                  <option key={v.name} value={v.name}>{v.name} ({v.count})</option>
                ))}
              </select>
              {[
                { id: 'ALL', label: 'All' },
                { id: 'WITH_MOBILE', label: 'With Mobile' },
                { id: 'MISSING_MOBILE', label: 'Missing Mobile' }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDirFilter(f.id)}
                  className={`btn btn-sm ${dirFilter === f.id ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>Farmer / Party Name</th>
                    <th>Village / Address</th>
                    <th>Mobile</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingDir ? (
                    <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem' }}>Loading PFA directory…</td></tr>
                  ) : (dirData.accounts || []).length === 0 ? (
                    <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem' }}>No matching PFA accounts found.</td></tr>
                  ) : (dirData.accounts || []).map(acc => (
                    <tr key={acc.id || acc.masterCode}>
                      <td style={{ fontWeight: 700 }}>{acc.name}</td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {acc.village ? <><MapPin size={11} style={{ marginRight: 4 }} />{acc.village}</> : (acc.address || '—')}
                      </td>
                      <td style={{ fontFamily: 'monospace' }}>{acc.mobileNo || <span style={{ color: '#f59e0b' }}>Missing</span>}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                          {acc.mobileNo && (
                            <>
                              <button type="button" className="btn btn-sm btn-primary" onClick={() => handleSendPassbook(acc.mobileNo, acc.name, acc.masterCode)} title="Send PFA Passbook Link">
                                <Send size={12} /> Passbook
                              </button>
                              <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleSendReminder(acc.mobileNo, acc.name)} title="Send Payment Reminder">
                                Reminder
                              </button>
                            </>
                          )}
                          {ledger?.openPartyLedger && (
                            <button type="button" className="btn btn-sm btn-secondary" onClick={() => ledger.openPartyLedger(acc.masterCode, acc.name)}>
                              Ledger
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Community & Village Groups */}
      {activeTab === 'groups' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="content-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  className="form-input"
                  style={{ minWidth: 260 }}
                  disabled={loadingGroups}
                >
                  {groups.length === 0 && <option value="">No WhatsApp groups loaded</option>}
                  {groups.map(g => (
                    <option key={g.id} value={g.id}>{g.name || g.subject || g.id}</option>
                  ))}
                </select>
                {[
                  { id: 'ALL', label: `All (${participants.length})` },
                  { id: 'PFA', label: 'PFA Customers' },
                  { id: 'LEADS', label: 'New Leads (Not in PFA)' }
                ].map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPartFilter(f.id)}
                    className={`btn btn-sm ${partFilter === f.id ? 'btn-primary' : 'btn-secondary'}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <label className="btn btn-sm btn-secondary" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <Upload size={13} />
                <span>{importingFile ? 'Analyzing…' : 'Import Excel / CSV Leads'}</span>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleExcelPreview} style={{ display: 'none' }} />
              </label>
            </div>

            {importPreview && (
              <div style={{
                padding: '0.75rem 1rem', borderRadius: '0.6rem',
                background: 'rgba(139, 92, 246, 0.08)', border: '1px solid rgba(139, 92, 246, 0.25)',
                display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.8rem'
              }}>
                <FileSpreadsheet size={16} color="#8b5cf6" />
                <span><strong>{importPreview.validContactsCount || 0}</strong> Valid Contacts</span>
                <span style={{ color: '#10b981' }}><strong>{importPreview.busyCustomersCount || 0}</strong> Existing PFA Customers</span>
                <span style={{ color: '#f59e0b' }}><strong>{importPreview.newLeadsCount || 0}</strong> New Leads (Not in PFA)</span>
              </div>
            )}

            {/* Quick Group Broadcast */}
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <input
                type="text"
                value={broadcastText}
                onChange={(e) => setBroadcastText(e.target.value)}
                placeholder="Send Mandi Bhav / Pest Advisory / Offer to selected WhatsApp group…"
                className="form-input"
                style={{ flex: 1, minWidth: 240 }}
              />
              <button type="button" disabled={sendingBroadcast} onClick={handleBroadcastToGroup} className="btn btn-primary btn-sm">
                <Send size={13} /> {sendingBroadcast ? 'Sending…' : 'Broadcast to Group'}
              </button>
            </div>

            <div style={{ overflowX: 'auto', maxHeight: 380 }}>
              <table className="data-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>Mobile</th>
                    <th>PFA Matched Name</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Quick Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingParticipants ? (
                    <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.25rem' }}>Loading group participants…</td></tr>
                  ) : filteredParticipants.length === 0 ? (
                    <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.25rem' }}>No participants found.</td></tr>
                  ) : filteredParticipants.slice(0, 150).map((p, idx) => {
                    const phone = p.mobileNo || p.phone || '';
                    const isPfa = Boolean(p.isBusyCustomer || p.partyName || p.accountCode);
                    return (
                      <tr key={phone || idx}>
                        <td style={{ fontFamily: 'monospace' }}>{phone || p.id}</td>
                        <td style={{ fontWeight: 600 }}>{p.partyName || p.name || '—'}</td>
                        <td>
                          <span style={{
                            fontSize: '0.7rem', fontWeight: 700, padding: '0.1rem 0.45rem', borderRadius: 999,
                            background: isPfa ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.12)',
                            color: isPfa ? '#10b981' : '#f59e0b'
                          }}>
                            {isPfa ? 'PFA Customer' : 'New Lead'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {phone && isPfa && (
                            <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                              <button type="button" className="btn btn-sm btn-primary" onClick={() => handleSendPassbook(phone, p.partyName, p.accountCode)}>
                                Passbook
                              </button>
                              <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleSendReminder(phone, p.partyName)}>
                                Reminder
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: AdvPACK Studio */}
      {activeTab === 'erp-autoshare' && <PfaAutoSharePanel />}
    </div>
  );
}

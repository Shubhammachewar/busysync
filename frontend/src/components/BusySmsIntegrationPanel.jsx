/* eslint-disable react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Smartphone, MessageSquare, Key, Copy, Check, Eye, EyeOff,
  RefreshCw, Send, Radio, Server, Activity, AlertCircle, CheckCircle2,
  HelpCircle, ChevronDown, ChevronUp, ExternalLink, Zap, Clock, ShieldCheck,
  FileText, ArrowRight, Sparkles, Terminal, Info, Globe, Laptop
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function BusySmsIntegrationPanel({
  apiKey: externalApiKey,
  setApiKey: externalSetApiKey,
  showApiKey: externalShowApiKey,
  setShowApiKey: externalSetShowApiKey,
  onRegenerateApiKey: externalOnRegenerateApiKey
} = {}) {
  const [loading, setLoading] = useState(true);
  const [internalApiKey, setInternalApiKey] = useState('829ffc152eef7133f894eed1300a2b5fb61acad52da726614efbeff33f4d5ca9');
  const [internalShowApiKey, setInternalShowApiKey] = useState(false);
  const [regeneratingKey, setRegeneratingKey] = useState(false);

  // Synchronized API Key (Single Source of Truth with Busy ERP Integration & API Key Setup)
  const apiKey = externalApiKey !== undefined ? externalApiKey : internalApiKey;
  const setApiKey = externalSetApiKey || setInternalApiKey;
  const showApiKey = externalShowApiKey !== undefined ? externalShowApiKey : internalShowApiKey;
  const setShowApiKey = externalSetShowApiKey || setInternalShowApiKey;

  // Busy Dialog Parameters (Matching the native Busy ERP WhatsApp/SMS Configuration dialog)
  const [formatName, setFormatName] = useState('BusySync');
  const [serverType, setServerType] = useState('SERVICE_PROVIDER'); // 'BUSY_SERVER' | 'SERVICE_PROVIDER'
  const [sendPdfLink, setSendPdfLink] = useState(true);
  const [userId, setUserId] = useState('');
  const [senderId, setSenderId] = useState('');
  const [changeAtRunTime, setChangeAtRunTime] = useState('N');
  const [numOtherParams, setNumOtherParams] = useState(0);

  // Host & Network Targeting
  const [hostMode, setHostMode] = useState('localhost'); // 'localhost' | 'lan' | 'custom'
  const [localIp, setLocalIp] = useState('');
  const [customHost, setCustomHost] = useState('http://localhost:3001');
  const [includeAuthTokenInUrl, setIncludeAuthTokenInUrl] = useState(false);

  // Connection & SMS Flags
  const [internetViaProxy, setInternetViaProxy] = useState(false);
  const [proxyIp, setProxyIp] = useState('');
  const [proxyPort, setProxyPort] = useState('');
  const [charLimit, setCharLimit] = useState(160);
  const [separateInternetCall, setSeparateInternetCall] = useState(false);

  // Treatment of Mobile Number
  const [mobileTreatment, setMobileTreatment] = useState('TRUNCATE_WITH_PREFIX'); // 'AS_IS' | 'TRUNCATE' | 'TRUNCATE_WITH_PREFIX'
  const [mobileLength, setMobileLength] = useState(10);
  const [mobilePrefix, setMobilePrefix] = useState('91');

  // Bottom Options
  const [removeLineFeed, setRemoveLineFeed] = useState(false);
  const [avoidDuplicates, setAvoidDuplicates] = useState(false);

  // Copy Feedback State
  const [copiedKey, setCopiedKey] = useState(null);

  // Setup Guide Toggle
  const [showGuide, setShowGuide] = useState(false);

  // Test Workbench State
  const [testMobile, setTestMobile] = useState('');
  const [testDocType, setTestDocType] = useState('SALES');
  const [testMessage, setTestMessage] = useState('Hello! This is a test message from Busy Accounting Software via BusySync.');
  const [testMethod, setTestMethod] = useState('GET');
  const [testingSend, setTestingSend] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Audit Logs State
  const [logs, setLogs] = useState([]);
  const [fetchingLogs, setFetchingLogs] = useState(false);
  const [autoRefreshLogs, setAutoRefreshLogs] = useState(false);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  // Fetch initial API Key, connected number, local IP, and logs
  useEffect(() => {
    fetchInitialData();
  }, []);

  // Auto-refresh logs if enabled
  useEffect(() => {
    if (!autoRefreshLogs) return;
    const interval = setInterval(() => {
      fetchLogsSilently();
    }, 5000);
    return () => clearInterval(interval);
  }, [autoRefreshLogs]);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      // 1. Fetch API Key and connected WhatsApp number
      const intRes = await fetch(`/api/crm/busy-integration`, { headers: getAuthHeaders() }).catch(() => null);
      if (intRes && intRes.ok) {
        const intData = await intRes.json();
        if (intData.apiKey) setApiKey(intData.apiKey);
        if (intData.connectedNumber) {
          setUserId(intData.connectedNumber);
          if (!testMobile) setTestMobile(intData.connectedNumber);
        }
      }

      // 2. Fetch Local IP
      const ipRes = await fetch(`/api/dashboards/settings/local-ip`, { headers: getAuthHeaders() }).catch(() => null);
      if (ipRes && ipRes.ok) {
        const ipData = await ipRes.json();
        if (ipData.ip) setLocalIp(ipData.ip);
      }

      // 3. Fetch Recent Audit Logs
      await fetchLogsSilently();
    } catch (err) {
      console.warn('BusySmsIntegrationPanel fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchLogsSilently = async () => {
    try {
      const res = await fetch(`/api/crm/busy-logs`, { headers: getAuthHeaders() });
      if (res.ok) {
        const data = await res.json();
        setLogs(Array.isArray(data) ? data : []);
      }
    } catch (_) {}
  };

  const handleRefreshLogs = async () => {
    setFetchingLogs(true);
    await fetchLogsSilently();
    setFetchingLogs(false);
    toast.success('Busy request audit logs refreshed!');
  };

  // Regenerate API Key (updates both panels simultaneously)
  const handleRegenerateKey = async () => {
    if (externalOnRegenerateApiKey) {
      return externalOnRegenerateApiKey();
    }
    if (!window.confirm('Generating a new API key will invalidate the old one. Any active Busy ERP configurations using the old key will need to be updated. Proceed?')) return;
    setRegeneratingKey(true);
    try {
      const res = await fetch(`/api/crm/busy-integration/generate`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      if (res.ok) {
        const data = await res.json();
        setApiKey(data.apiKey);
        setShowApiKey(true);
        toast.success('New Busy ERP API Key generated successfully!');
      } else {
        toast.error('Failed to regenerate API Key.');
      }
    } catch (err) {
      toast.error('Error: ' + err.message);
    } finally {
      setRegeneratingKey(false);
    }
  };

  // Effective Base URL
  const effectiveBaseUrl = useMemo(() => {
    if (hostMode === 'lan' && localIp) {
      return `http://${localIp}:3001`;
    }
    if (hostMode === 'custom' && customHost) {
      return customHost.replace(/\/+$/, '');
    }
    return (typeof window !== 'undefined' && window.location.origin) ? window.location.origin : 'http://localhost:3001';
  }, [hostMode, localIp, customHost]);

  // Busy SMS API URL as shown in the screenshot:
  const busyApiUrl = `${effectiveBaseUrl}/api/crm/busy-send?${includeAuthTokenInUrl ? `authToken=${encodeURIComponent(apiKey)}&` : ''}mobile=<$MOBILE_NO$>&message=<$SMS_TEXT$>&docType=<$VCH_TYPE$>&file=<$ATTACHMENT$>`;

  const copyToClipboard = (text, keyName, label = 'Copied!') => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    toast.success(label);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  // 1-Click Copy Full Busy ERP Configuration Summary
  const handleCopyFullConfig = () => {
    const summary = `========================================================
BUSY ERP WHATSAPP / SMS CONFIGURATION CHEAT SHEET
( Format Name - ${formatName} )
========================================================

1. TOP SETTINGS:
   - Format Name: ${formatName}
   - Send PDF link for Invoice: ${sendPdfLink ? 'Checked [X]' : 'Unchecked [ ]'}
   - Server Type: Service Provider Server (Radio Selected)

2. WHATSAPP/SMS API (Paste in the API URL Box):
   ${busyApiUrl}

3. PARAMETER MAPPING TABLE:
   ------------------------------------------------------
   Parameter Name  | Parameter Value                     | Change at Run Time
   ------------------------------------------------------
   userid          | ${userId || '(Leave Empty)'}         | (Leave Empty)
   authToken       | ${apiKey} (Busy API Key generated using Busy ERP Integration & API Key Setup) | (Leave Empty)
   (Senders ID)    | (Leave Empty)                       | N
   receiverId      | ( To be picked while sending )      | (Leave Empty)
   messageText     | ( To be picked while sending )      | (Leave Empty)
   No. of Others   | 0                                   |
   ------------------------------------------------------

4. TREATMENT OF MOBILE NUMBER:
   - Option Selected: (•) Truncate with Prefix
   - Mobile number Length: ${mobileLength}
   - Prefix: ${mobilePrefix}

5. ADDITIONAL CHECKBOXES:
   - Internet Via Proxy: ${internetViaProxy ? 'Checked' : 'Unchecked [ ]'}
   - Number of Character Allowed per SMS: ${charLimit}
   - Remove Line Feed from Message: ${removeLineFeed ? 'Checked' : 'Unchecked [ ] (Recommended: Unchecked)'}
   - Avoid sending duplicate messages to WhatsApp: ${avoidDuplicates ? 'Checked' : 'Unchecked [ ] (Recommended: Unchecked)'}

6. BUSY ERP NAVIGATION PATH:
   Administration -> Configuration -> SMS/WhatsApp Configuration -> Add New Format
========================================================`;

    copyToClipboard(summary, 'full-config', 'Complete Busy ERP Configuration copied to clipboard!');
  };

  // Test Dispatch
  const handleSendTest = async (e) => {
    e?.preventDefault();
    const cleanNum = (testMobile || '').replace(/[^0-9]/g, '');
    if (!cleanNum || cleanNum.length < 10) {
      toast.error('Please enter a valid 10-digit mobile number for testing.');
      return;
    }

    setTestingSend(true);
    setTestResult(null);

    try {
      let res;
      if (testMethod === 'GET') {
        const params = new URLSearchParams({
          mobile: cleanNum,
          message: testMessage,
          docType: testDocType,
          authToken: apiKey,
          userid: userId
        });
        res = await fetch(`/api/crm/busy-send?${params.toString()}`, {
          headers: { 'Accept': 'application/json' }
        });
      } else {
        res = await fetch(`/api/crm/busy-send`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({
            authToken: apiKey,
            userid: userId,
            receiverId: cleanNum,
            messageText: testMessage,
            docType: testDocType
          })
        });
      }

      let data = {};
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        data = await res.json();
      } else {
        const text = await res.text();
        data = { success: res.ok, message: text };
      }

      const isOk = res.ok && data.success !== false;
      setTestResult({
        ok: isOk,
        status: res.status,
        message: data.message || data.error || (isOk ? 'Message processed successfully!' : 'Delivery failed'),
        queueId: data.queueId
      });

      if (isOk) {
        toast.success(data.message || 'Busy test message dispatched successfully!');
      } else {
        toast.error(data.message || data.error || 'Failed to dispatch test message.');
      }

      // Refresh audit logs immediately
      fetchLogsSilently();
    } catch (err) {
      setTestResult({ ok: false, status: 'ERROR', message: err.message });
      toast.error('Test error: ' + err.message);
    } finally {
      setTestingSend(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', width: '100%' }}>

      {/* ── CARD 1: BUSY ERP NATIVE DIALOG REPLICA (WHATSAPP/SMS CONFIGURATION) ── */}
      <div className="content-card" style={{
        width: '100%',
        padding: '1.75rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1.25rem',
        boxSizing: 'border-box',
        boxShadow: 'var(--shadow-md)'
      }}>

        {/* Card Header & Host Selector */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '46px', height: '46px', borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(5, 150, 105, 0.2) 100%)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981'
            }}>
              <MessageSquare size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 className="content-card-title" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>
                  Busy ERP WhatsApp &amp; SMS Integration
                </h2>
                <span style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.2rem 0.65rem',
                  borderRadius: '999px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                  Gateway Active: /api/crm/busy-send
                </span>
              </div>
              <p style={{ margin: '0.3rem 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                Configure Busy Accounting Software (<em>Administration → Configuration → SMS / WhatsApp Configuration</em>) to automatically dispatch invoices, receipts, and vouchers via BusySync.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleCopyFullConfig}
              className="btn btn-primary btn-sm"
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                padding: '0.5rem 1rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                borderRadius: '0.65rem',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
              }}
              title="Copy complete configuration cheat sheet formatted for easy reading"
            >
              <Copy size={14} />
              <span>{copiedKey === 'full-config' ? 'Copied Full Config!' : 'Copy Full Config Cheat Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGuide(!showGuide)}
              className="btn btn-secondary btn-sm"
              style={{
                fontSize: '0.82rem',
                fontWeight: 600,
                padding: '0.5rem 0.9rem',
                borderRadius: '0.65rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <HelpCircle size={14} />
              <span>{showGuide ? 'Hide Setup Steps' : 'Setup Guide'}</span>
            </button>
          </div>
        </div>

        {/* ── Network Target Switcher (Localhost vs LAN IP vs Custom) ── */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '0.85rem',
          padding: '0.85rem 1.15rem',
          marginBottom: '1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Globe size={16} color="var(--accent-primary)" />
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Busy ERP Host Target:
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {[
              { id: 'localhost', label: 'Localhost (This PC: 127.0.0.1:3001)', icon: Laptop },
              { id: 'lan', label: `Local LAN (${localIp ? `${localIp}:3001` : 'LAN IP:3001'})`, icon: Server },
              { id: 'custom', label: 'Custom Tunnel / Domain', icon: Globe },
            ].map(m => {
              const isSelected = hostMode === m.id;
              const MIcon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setHostMode(m.id)}
                  style={{
                    background: isSelected ? 'rgba(59, 130, 246, 0.2)' : 'var(--glass-bg-subtle)',
                    border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                    color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    borderRadius: '0.5rem',
                    padding: '0.35rem 0.75rem',
                    fontSize: '0.78rem',
                    fontWeight: isSelected ? 700 : 500,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                >
                  <MIcon size={13} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {hostMode === 'custom' && (
          <div style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <input
              type="text"
              value={customHost}
              onChange={(e) => setCustomHost(e.target.value)}
              placeholder="https://your-domain.com or https://busy.yourtunnel.org"
              style={{
                flex: 1,
                padding: '0.5rem 0.85rem',
                borderRadius: '0.5rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--glass-border)',
                color: 'var(--text-primary)',
                fontSize: '0.85rem',
                fontFamily: 'monospace'
              }}
            />
            <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
              *Enter the public or local base URL running BusySync backend
            </span>
          </div>
        )}

        {/* ── EXPANDABLE STEP-BY-STEP SETUP GUIDE ── */}
        {showGuide && (
          <div style={{
            background: 'var(--glass-bg-subtle)',
            border: '1px solid var(--glass-border)',
            borderRadius: '0.9rem',
            padding: '1.25rem',
            marginBottom: '1.5rem',
            fontSize: '0.84rem',
            lineHeight: 1.6
          }}>
            <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Sparkles size={16} color="#10b981" /> 5-Step Busy ERP Setup Instructions:
            </h4>
            <ol style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <li>Open <strong>Busy Accounting Software</strong> and log into your company.</li>
              <li>Navigate to <strong>Administration &rarr; Configuration &rarr; SMS/WhatsApp Configuration</strong>.</li>
              <li>Click <strong>&quot;Add New Format&quot;</strong> and type the format name <code>BusySync</code>.</li>
              <li>Select <strong>&quot;Service Provider Server&quot;</strong> and copy/paste the <strong>WhatsApp/SMS API URL</strong> below into the top text box.</li>
              <li>In the parameter table below, set <strong>userid</strong> to your mobile number, <strong>authToken</strong> to your <strong>Busy API key generated using Busy ERP Integration &amp; API Key Setup</strong>, and configure <strong>Treatment of Mobile Number</strong> to <strong>&quot;Truncate with Prefix&quot; (Length: 10, Prefix: 91)</strong>, then click <strong>Save</strong>!</li>
            </ol>
          </div>
        )}

        {/* ── THE NATIVE BUSY ERP CONFIGURATION DIALOG CONTAINER (VISUAL REPLICA) ── */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: '2px solid rgba(168, 85, 247, 0.4)',
          borderRadius: '1rem',
          padding: '1.25rem',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.15)',
          position: 'relative',
          overflow: 'hidden'
        }}>

          {/* Busy Dialog Title Header (Matching the Burgundy / Classic Header in the screenshot) */}
          <div style={{
            textAlign: 'center',
            marginBottom: '1.25rem',
            paddingBottom: '0.75rem',
            borderBottom: '1px solid var(--border-subtle)'
          }}>
            <div style={{
              display: 'inline-block',
              background: 'linear-gradient(135deg, #a855f7 0%, #7c3aed 100%)',
              color: '#ffffff',
              padding: '0.35rem 1.5rem',
              borderRadius: '0.4rem',
              fontWeight: 800,
              fontSize: '0.98rem',
              letterSpacing: '0.03em',
              boxShadow: '0 2px 8px rgba(124, 58, 237, 0.35)'
            }}>
              WhatsApp/SMS Configuration
            </div>
            <div style={{
              marginTop: '0.4rem',
              fontWeight: 700,
              fontSize: '0.88rem',
              color: '#a855f7'
            }}>
              ( Format Name - {formatName} )
            </div>
          </div>

          {/* Row 1: Format Name & Server Options */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
            marginBottom: '1.25rem',
            padding: '0.75rem 1rem',
            background: 'var(--bg-elevated)',
            borderRadius: '0.65rem',
            border: '1px solid var(--border-subtle)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Format Name:</span>
              <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)', fontFamily: 'monospace' }}>{formatName}</strong>
              <button
                type="button"
                onClick={() => copyToClipboard(formatName, 'fmt', 'Format Name copied!')}
                style={{
                  background: 'none', border: 'none', color: 'var(--accent-primary)',
                  cursor: 'pointer', padding: '0.2rem', display: 'flex', alignItems: 'center'
                }}
                title="Copy Format Name"
              >
                {copiedKey === 'fmt' ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={sendPdfLink}
                  onChange={(e) => setSendPdfLink(e.target.checked)}
                  style={{ cursor: 'pointer', accentColor: '#10b981' }}
                />
                <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Send PDF link for Invoice</span>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', color: 'var(--text-tertiary)', cursor: 'not-allowed' }}>
                  <input type="radio" name="serverType" checked={serverType === 'BUSY_SERVER'} disabled style={{ accentColor: '#3b82f6' }} />
                  <span>Busy Server</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', color: '#10b981', fontWeight: 700, cursor: 'pointer' }}>
                  <input type="radio" name="serverType" checked={serverType === 'SERVICE_PROVIDER'} readOnly style={{ accentColor: '#10b981' }} />
                  <span>Service Provider Server (Selected)</span>
                </label>
              </div>
            </div>
          </div>

          {/* Row 2: WhatsApp/SMS API URL Box */}
          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '0.45rem'
            }}>
              <span style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                color: '#a855f7',
                textTransform: 'uppercase',
                letterSpacing: '0.04em'
              }}>
                WhatsApp/SMS API (Endpoint URL)
              </span>
              <button
                type="button"
                onClick={() => copyToClipboard(busyApiUrl, 'url', 'API URL copied to clipboard!')}
                className="btn btn-sm"
                style={{
                  fontSize: '0.76rem',
                  padding: '0.25rem 0.75rem',
                  borderRadius: '0.45rem',
                  background: copiedKey === 'url' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(168, 85, 247, 0.15)',
                  color: copiedKey === 'url' ? '#10b981' : '#a855f7',
                  border: `1px solid ${copiedKey === 'url' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(168, 85, 247, 0.3)'}`,
                  cursor: 'pointer',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                {copiedKey === 'url' ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedKey === 'url' ? 'URL Copied!' : 'Copy API URL'}</span>
              </button>
            </div>

            <textarea
              readOnly
              value={busyApiUrl}
              rows={2}
              style={{
                width: '100%',
                padding: '0.75rem 1rem',
                background: 'var(--bg-primary)',
                border: '1.5px solid var(--border-subtle)',
                borderRadius: '0.65rem',
                color: 'var(--text-primary)',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                fontSize: '0.88rem',
                fontWeight: 600,
                lineHeight: 1.5,
                resize: 'none',
                boxSizing: 'border-box'
              }}
              title="Click 'Copy API URL' above to copy this exact URL for Busy ERP"
            />

            {/* Macro Tags Explanation & Optional AuthToken in URL Toggle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.5rem', flexWrap: 'wrap', gap: '0.65rem' }}>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  {[
                    { tag: '<$MOBILE_NO$>', desc: 'Customer Mobile' },
                    { tag: '<$SMS_TEXT$>', desc: 'Message / Bill Summary' },
                    { tag: '<$VCH_TYPE$>', desc: 'Voucher Type' },
                    { tag: '<$ATTACHMENT$>', desc: 'PDF Attachment Path' },
                  ].map(m => (
                    <span
                      key={m.tag}
                      style={{
                        fontSize: '0.72rem',
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        padding: '0.15rem 0.5rem',
                        borderRadius: '0.35rem',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      <code style={{ color: '#a855f7', fontWeight: 700 }}>{m.tag}</code>: {m.desc}
                    </span>
                  ))}
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={includeAuthTokenInUrl}
                    onChange={(e) => setIncludeAuthTokenInUrl(e.target.checked)}
                    style={{ accentColor: 'var(--accent-primary)', cursor: 'pointer' }}
                  />
                  <span>Embed <code>&amp;authToken=...</code> directly in API URL</span>
                </label>
              </div>
            </div>

            {/* ── NOTICE BANNER: authToken parameter value = Busy API Key generated using Busy ERP Integration & API Key Setup ── */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(217, 119, 6, 0.08) 100%)',
              border: '1.5px solid rgba(245, 158, 11, 0.4)',
              borderRadius: '0.75rem',
              padding: '0.85rem 1.15rem',
              marginBottom: '0.9rem',
              flexWrap: 'wrap',
              gap: '0.75rem',
              boxShadow: '0 2px 8px rgba(245, 158, 11, 0.08)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '8px',
                  background: 'rgba(245, 158, 11, 0.2)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f59e0b'
                }}>
                  <Key size={17} />
                </div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Password Row: Parameter Name <code style={{ color: '#a855f7' }}>authToken</code> &rarr; Parameter Value = <span style={{ color: '#f59e0b', textDecoration: 'underline' }}>Busy API Key (generated using Busy ERP Integration &amp; API Key Setup)</span>
                  </div>
                  <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                    In Busy ERP, enter Parameter Name <code>authToken</code>, and paste your <strong>Busy API Key generated using Busy ERP Integration &amp; API Key Setup</strong> into the Parameter Value column.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => copyToClipboard(apiKey, 'p-auth-banner', 'Copied Busy API Key!')}
                style={{
                  background: copiedKey === 'p-auth-banner' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                  border: `1px solid ${copiedKey === 'p-auth-banner' ? 'rgba(16, 185, 129, 0.5)' : 'rgba(245, 158, 11, 0.5)'}`,
                  color: copiedKey === 'p-auth-banner' ? '#10b981' : '#f59e0b',
                  borderRadius: '0.5rem',
                  padding: '0.35rem 0.85rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer'
                }}
                title="Copy the Busy API Key generated via Busy ERP Integration & API Key Setup"
              >
                {copiedKey === 'p-auth-banner' ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedKey === 'p-auth-banner' ? 'Key Copied!' : 'Copy Busy API Key'}</span>
              </button>
            </div>

            {/* Row 3: Parameters Table (Parameter Name and Values are Case Sensitive) */}
            <div style={{ marginBottom: '1.25rem' }}>
              <div style={{
                textAlign: 'center',
                color: '#a855f7',
                fontWeight: 700,
                fontSize: '0.82rem',
                marginBottom: '0.65rem',
                fontStyle: 'italic'
              }}>
                ( Parameter Name and Values are Case Sensitive )
              </div>

            <div style={{
              overflowX: 'auto',
              borderRadius: '0.65rem',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-elevated)'
            }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <th style={{ padding: '0.65rem 0.9rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)' }}>Field</th>
                    <th style={{ padding: '0.65rem 0.9rem', textAlign: 'left', fontWeight: 700, color: '#a855f7' }}>Parameter Name</th>
                    <th style={{ padding: '0.65rem 0.9rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-primary)' }}>Parameter Value</th>
                    <th style={{ padding: '0.65rem 0.9rem', textAlign: 'center', fontWeight: 700, color: 'var(--text-tertiary)', width: '160px' }}>Change at Run Time</th>
                    <th style={{ padding: '0.65rem 0.9rem', textAlign: 'center', fontWeight: 700, color: 'var(--text-secondary)', width: '110px' }}>Quick Copy</th>
                  </tr>
                </thead>
                <tbody>
                  {/* User Name */}
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.65rem 0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>User Name</td>
                    <td style={{ padding: '0.65rem 0.9rem', fontFamily: 'monospace', fontWeight: 700, color: '#a855f7' }}>userid</td>
                    <td style={{ padding: '0.65rem 0.9rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <input
                          type="text"
                          value={userId}
                          onChange={(e) => setUserId(e.target.value)}
                          placeholder="e.g. 919876543210"
                          style={{
                            padding: '0.3rem 0.6rem',
                            borderRadius: '0.4rem',
                            border: '1px solid var(--border-subtle)',
                            background: 'var(--bg-primary)',
                            color: 'var(--text-primary)',
                            fontSize: '0.84rem',
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            width: '180px'
                          }}
                        />
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>(Your WhatsApp / Mobile No)</span>
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>—</td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => copyToClipboard('userid', 'p-user', 'Copied "userid"')}
                        style={{
                          background: 'none', border: '1px solid var(--border-subtle)', borderRadius: '4px',
                          padding: '0.2rem 0.5rem', fontSize: '0.72rem', cursor: 'pointer', color: 'var(--text-secondary)'
                        }}
                      >
                        {copiedKey === 'p-user' ? 'Copied' : 'Copy'}
                      </button>
                    </td>
                  </tr>

                  {/* Password */}
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', background: 'rgba(245, 158, 11, 0.06)' }}>
                    <td style={{ padding: '0.65rem 0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Key size={14} color="#f59e0b" />
                        <span>Password</span>
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.9rem', fontFamily: 'monospace', fontWeight: 800, color: '#a855f7', fontSize: '0.9rem' }}>
                      authToken
                    </td>
                    <td style={{ padding: '0.65rem 0.9rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span style={{
                            fontSize: '0.70rem',
                            fontWeight: 800,
                            padding: '0.15rem 0.5rem',
                            borderRadius: '4px',
                            background: 'rgba(245, 158, 11, 0.2)',
                            color: '#f59e0b',
                            border: '1px solid rgba(245, 158, 11, 0.4)',
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em'
                          }}>
                            Busy API Key
                          </span>
                          <span style={{
                            fontFamily: 'monospace',
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            color: 'var(--text-primary)',
                            background: 'var(--bg-primary)',
                            padding: '0.3rem 0.6rem',
                            borderRadius: '0.4rem',
                            border: '1px solid var(--border-subtle)',
                            maxWidth: '260px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}>
                            {showApiKey ? apiKey : '••••••••••••••••••••••••••••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowApiKey(!showApiKey)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.2rem' }}
                            title={showApiKey ? 'Hide Key' : 'Show Key'}
                          >
                            {showApiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                          </button>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                          Parameter Value = <strong>Busy API key generated using Busy ERP Integration &amp; API Key Setup</strong>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>—</td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(apiKey, 'p-auth-val', 'Copied Busy API Key!')}
                          style={{
                            background: copiedKey === 'p-auth-val' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                            border: `1px solid ${copiedKey === 'p-auth-val' ? 'rgba(16, 185, 129, 0.5)' : 'rgba(245, 158, 11, 0.5)'}`,
                            borderRadius: '4px',
                            padding: '0.25rem 0.65rem',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            color: copiedKey === 'p-auth-val' ? '#10b981' : '#f59e0b',
                            whiteSpace: 'nowrap'
                          }}
                          title="Copy Busy API Key to paste into Parameter Value in Busy ERP"
                        >
                          {copiedKey === 'p-auth-val' ? '✓ Key Copied' : 'Copy API Key'}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyToClipboard('authToken', 'p-auth-name', 'Copied "authToken"')}
                          style={{
                            background: 'none', border: 'none', fontSize: '0.68rem',
                            cursor: 'pointer', color: 'var(--text-tertiary)', textDecoration: 'underline'
                          }}
                          title="Copy Parameter Name: authToken"
                        >
                          {copiedKey === 'p-auth-name' ? 'Copied name' : 'Copy Name'}
                        </button>
                      </div>
                    </td>
                  </tr>

                  {/* Senders ID */}
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.65rem 0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>Senders ID</td>
                    <td style={{ padding: '0.65rem 0.9rem', fontFamily: 'monospace', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                      (Leave Blank)
                    </td>
                    <td style={{ padding: '0.65rem 0.9rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                      (Leave Blank)
                    </td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center', fontWeight: 700, color: 'var(--text-primary)' }}>N</td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>—</td>
                  </tr>

                  {/* Mobile */}
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.65rem 0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>Mobile</td>
                    <td style={{ padding: '0.65rem 0.9rem', fontFamily: 'monospace', fontWeight: 700, color: '#a855f7' }}>receiverId</td>
                    <td style={{ padding: '0.65rem 0.9rem', color: '#a855f7', fontStyle: 'italic', fontWeight: 600 }}>
                      ( To be picked while sending WhatsApp/SMS )
                    </td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>—</td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => copyToClipboard('receiverId', 'p-recv', 'Copied "receiverId"')}
                        style={{
                          background: 'none', border: '1px solid var(--border-subtle)', borderRadius: '4px',
                          padding: '0.2rem 0.5rem', fontSize: '0.72rem', cursor: 'pointer', color: 'var(--text-secondary)'
                        }}
                      >
                        {copiedKey === 'p-recv' ? 'Copied' : 'Copy'}
                      </button>
                    </td>
                  </tr>

                  {/* Message */}
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.65rem 0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>Message</td>
                    <td style={{ padding: '0.65rem 0.9rem', fontFamily: 'monospace', fontWeight: 700, color: '#a855f7' }}>messageText</td>
                    <td style={{ padding: '0.65rem 0.9rem', color: '#a855f7', fontStyle: 'italic', fontWeight: 600 }}>
                      ( To be picked while sending WhatsApp/SMS )
                    </td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>—</td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => copyToClipboard('messageText', 'p-msg', 'Copied "messageText"')}
                        style={{
                          background: 'none', border: '1px solid var(--border-subtle)', borderRadius: '4px',
                          padding: '0.2rem 0.5rem', fontSize: '0.72rem', cursor: 'pointer', color: 'var(--text-secondary)'
                        }}
                      >
                        {copiedKey === 'p-msg' ? 'Copied' : 'Copy'}
                      </button>
                    </td>
                  </tr>

                  {/* No. of Other Parameters */}
                  <tr>
                    <td style={{ padding: '0.65rem 0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>No. of Other Parameters</td>
                    <td style={{ padding: '0.65rem 0.9rem', color: 'var(--text-tertiary)' }}>0</td>
                    <td style={{ padding: '0.65rem 0.9rem', color: 'var(--text-tertiary)', fontStyle: 'italic' }}>
                      Other Parameter 1, 2, 3: Disabled
                    </td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>—</td>
                    <td style={{ padding: '0.65rem 0.9rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>—</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Row 4: Treatment of Mobile Number (Highlighted Box as in the Screenshot) */}
          <div style={{
            background: 'var(--bg-elevated)',
            border: '2px solid rgba(16, 185, 129, 0.4)',
            borderRadius: '0.85rem',
            padding: '1rem 1.25rem',
            marginBottom: '1.25rem',
            boxShadow: '0 2px 10px rgba(16, 185, 129, 0.08)'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '0.75rem',
              flexWrap: 'wrap',
              gap: '0.5rem'
            }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Treatment of Mobile Number
              </span>
              <span style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '0.2rem 0.6rem',
                borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.15)',
                color: '#10b981',
                border: '1px solid rgba(16, 185, 129, 0.3)'
              }}>
                ⭐ Highly Recommended for Indian WhatsApp (+91)
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1.75rem', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', color: 'var(--text-tertiary)', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="mobTreat"
                  checked={mobileTreatment === 'AS_IS'}
                  onChange={() => setMobileTreatment('AS_IS')}
                  style={{ accentColor: '#10b981' }}
                />
                <span>Leave as it is</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', color: 'var(--text-tertiary)', cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="mobTreat"
                  checked={mobileTreatment === 'TRUNCATE'}
                  onChange={() => setMobileTreatment('TRUNCATE')}
                  style={{ accentColor: '#10b981' }}
                />
                <span>Truncate</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.86rem', color: '#10b981', fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="mobTreat"
                  checked={mobileTreatment === 'TRUNCATE_WITH_PREFIX'}
                  onChange={() => setMobileTreatment('TRUNCATE_WITH_PREFIX')}
                  style={{ accentColor: '#10b981' }}
                />
                <span>Truncate with Prefix</span>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginLeft: 'auto', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Mobile number Length:</span>
                  <input
                    type="number"
                    value={mobileLength}
                    onChange={(e) => setMobileLength(Number(e.target.value))}
                    style={{
                      width: '50px',
                      padding: '0.25rem 0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.35rem',
                      color: 'var(--text-primary)',
                      textAlign: 'center',
                      fontWeight: 700
                    }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Prefix:</span>
                  <input
                    type="text"
                    value={mobilePrefix}
                    onChange={(e) => setMobilePrefix(e.target.value)}
                    style={{
                      width: '50px',
                      padding: '0.25rem 0.4rem',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.35rem',
                      color: '#10b981',
                      textAlign: 'center',
                      fontWeight: 800
                    }}
                  />
                </div>
              </div>
            </div>

            <div style={{ marginTop: '0.65rem', fontSize: '0.78rem', color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
              💡 <em>Why this matters:</em> When a user stores a standard 10-digit number like <code>9876543210</code> in Busy, Busy ERP will truncate it to 10 digits and prepend <code>91</code>, resulting in <code>919876543210</code> so WhatsApp delivers seamlessly without format rejection.
            </div>
          </div>

          {/* Row 5: Additional Flags & Options */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '0.75rem',
            padding: '0.85rem 1rem',
            background: 'var(--bg-elevated)',
            borderRadius: '0.65rem',
            border: '1px solid var(--border-subtle)',
            marginBottom: '1rem',
            fontSize: '0.82rem'
          }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={internetViaProxy}
                onChange={(e) => setInternetViaProxy(e.target.checked)}
                style={{ accentColor: '#3b82f6' }}
              />
              <span>Internet Via Proxy</span>
            </label>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--text-secondary)' }}>
              <span>Number of Character Allowed per SMS:</span>
              <strong style={{ color: 'var(--text-primary)' }}>{charLimit}</strong>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={removeLineFeed}
                onChange={(e) => setRemoveLineFeed(e.target.checked)}
                style={{ accentColor: '#ef4444' }}
              />
              <span>Remove Line Feed from Message (Keep Unchecked)</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={avoidDuplicates}
                onChange={(e) => setAvoidDuplicates(e.target.checked)}
                style={{ accentColor: '#3b82f6' }}
              />
              <span>Avoid sending duplicate messages (Keep Unchecked)</span>
            </label>
          </div>

          {/* Footer Notes (As seen in the screenshot) */}
          <div style={{
            fontSize: '0.76rem',
            color: 'var(--text-tertiary)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.2rem',
            padding: '0.4rem 0.2rem'
          }}>
            <div style={{ color: '#ef4444', fontWeight: 600 }}>
              * This feature is available only with an active 'BUSY License Subscription'.
            </div>
            <div>
              * Uploaded Files and PDF attachments will be retained on server for 15 days.
            </div>
          </div>

        </div>

      </div>

      {/* ── CARD 2: INTERACTIVE TEST WORKBENCH ── */}
      <div className="content-card" style={{
        width: '100%',
        padding: '1.75rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1.25rem',
        boxSizing: 'border-box'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: '42px', height: '42px', borderRadius: '10px',
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.2) 0%, rgba(37, 99, 235, 0.2) 100%)',
              border: '1px solid rgba(59, 130, 246, 0.35)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6'
            }}>
              <Send size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Test Busy Integration Endpoint
              </h3>
              <p style={{ margin: '0.2rem 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                Simulate a real voucher transmission from Busy ERP to test your WhatsApp gateway instantly
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>HTTP Method:</span>
            {['GET', 'POST'].map(m => (
              <button
                key={m}
                type="button"
                onClick={() => setTestMethod(m)}
                style={{
                  background: testMethod === m ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                  color: testMethod === m ? '#ffffff' : 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '0.4rem',
                  padding: '0.25rem 0.65rem',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSendTest} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', alignItems: 'flex-end' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Test Recipient Mobile:
            </label>
            <input
              type="text"
              value={testMobile}
              onChange={(e) => setTestMobile(e.target.value)}
              placeholder="e.g. 9876543210 or 919876543210"
              style={{
                width: '100%',
                padding: '0.55rem 0.85rem',
                borderRadius: '0.6rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
                boxSizing: 'border-box'
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Document / Voucher Type:
            </label>
            <select
              value={testDocType}
              onChange={(e) => setTestDocType(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.85rem',
                borderRadius: '0.6rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
                boxSizing: 'border-box'
              }}
            >
              <option value="SALES">Sales (Invoice)</option>
              <option value="RECEIPT">Payment Receipt</option>
              <option value="PURCHASE">Purchase Bill</option>
              <option value="PAYMENT">Payment Voucher</option>
              <option value="SALE_RETURN">Sale Return (Credit Note)</option>
              <option value="REMINDER">Payment Due Reminder</option>
            </select>
          </div>

          <div style={{ gridColumn: 'span 2' }}>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Test Message Text:
            </label>
            <input
              type="text"
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.85rem',
                borderRadius: '0.6rem',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                fontSize: '0.86rem',
                boxSizing: 'border-box'
              }}
            />
          </div>

          <div>
            <button
              type="submit"
              disabled={testingSend}
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '0.6rem 1.25rem',
                fontSize: '0.88rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                borderRadius: '0.6rem'
              }}
            >
              {testingSend ? <RefreshCw size={15} className="spin" /> : <Send size={15} />}
              <span>{testingSend ? 'Dispatching...' : 'Send Test Message'}</span>
            </button>
          </div>
        </form>

        {/* Test Result Feedback */}
        {testResult && (
          <div style={{
            marginTop: '1.25rem',
            padding: '0.85rem 1.15rem',
            borderRadius: '0.75rem',
            background: testResult.ok ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            border: `1px solid ${testResult.ok ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {testResult.ok ? <CheckCircle2 size={18} color="#10b981" /> : <AlertCircle size={18} color="#ef4444" />}
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: testResult.ok ? '#10b981' : '#ef4444' }}>
                Status: {testResult.status} &bull; {testResult.message}
              </span>
            </div>
            {testResult.queueId && (
              <span style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                Queue ID: {testResult.queueId}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── CARD 3: LIVE REQUEST AUDIT LOG ── */}
      <div className="content-card" style={{
        width: '100%',
        padding: '1.75rem',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--glass-border)',
        borderRadius: '1.25rem',
        boxSizing: 'border-box'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: '42px', height: '42px', borderRadius: '10px',
              background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.2) 0%, rgba(124, 58, 237, 0.2) 100%)',
              border: '1px solid rgba(168, 85, 247, 0.35)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a855f7'
            }}>
              <Activity size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Live Request Audit Log
              </h3>
              <p style={{ margin: '0.2rem 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                Real-time telemetry of incoming HTTP requests received from Busy Accounting Software
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={autoRefreshLogs}
                onChange={(e) => setAutoRefreshLogs(e.target.checked)}
                style={{ accentColor: '#10b981' }}
              />
              <span>Auto-refresh (5s)</span>
            </label>

            <button
              type="button"
              onClick={handleRefreshLogs}
              disabled={fetchingLogs}
              className="btn btn-secondary btn-sm"
              style={{
                fontSize: '0.78rem',
                padding: '0.35rem 0.8rem',
                borderRadius: '0.5rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              <RefreshCw size={13} className={fetchingLogs ? 'spin' : ''} />
              <span>{fetchingLogs ? 'Refreshing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {logs.length === 0 ? (
          <div style={{
            padding: '2.5rem 1.5rem',
            textAlign: 'center',
            background: 'var(--bg-secondary)',
            borderRadius: '0.85rem',
            border: '1px dashed var(--border-subtle)',
            color: 'var(--text-tertiary)'
          }}>
            <Activity size={28} style={{ opacity: 0.4, marginBottom: '0.5rem' }} />
            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
              No Busy API requests logged yet
            </div>
            <div style={{ fontSize: '0.8rem', maxWidth: '420px', margin: '0 auto' }}>
              Whenever Busy ERP sends an invoice or voucher via WhatsApp/SMS, the real-time request will appear here with payload details and delivery status.
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto', borderRadius: '0.75rem', border: '1px solid var(--border-subtle)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)' }}>Time</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)' }}>Method / IP</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)' }}>Recipient</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)' }}>Doc Type</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'left', fontWeight: 700, color: 'var(--text-secondary)' }}>Message Snippet</th>
                  <th style={{ padding: '0.65rem 0.85rem', textAlign: 'center', fontWeight: 700, color: 'var(--text-secondary)' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l, idx) => {
                  const isSuccess = l.status === 'SENT' || l.status === 'SUCCESS';
                  const isQueued = l.status === 'QUEUED';
                  const isDuplicate = l.status === 'DUPLICATE';
                  const isError = l.status === 'FAILED' || l.status === 'ERROR';

                  return (
                    <tr key={l.id || idx} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '0.6rem 0.85rem', color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>
                        {l.timestamp ? new Date(l.timestamp).toLocaleTimeString('en-IN') : 'Just now'}
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', whiteSpace: 'nowrap' }}>
                        <span style={{ fontWeight: 700, color: 'var(--accent-primary)', marginRight: '0.35rem' }}>[{l.method || 'GET'}]</span>
                        <span style={{ color: 'var(--text-secondary)', fontFamily: 'monospace' }}>{l.ip || '127.0.0.1'}</span>
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {l.receiverId || 'N/A'}
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem' }}>
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.15rem 0.5rem',
                          borderRadius: '0.35rem',
                          background: l.docType === 'PURCHASE' ? 'rgba(245, 158, 11, 0.15)' :
                                      l.docType === 'RECEIPT' ? 'rgba(59, 130, 246, 0.15)' :
                                      l.docType === 'PAYMENT' ? 'rgba(168, 85, 247, 0.15)' :
                                      'rgba(16, 185, 129, 0.15)',
                          color: l.docType === 'PURCHASE' ? '#f59e0b' :
                                 l.docType === 'RECEIPT' ? '#3b82f6' :
                                 l.docType === 'PAYMENT' ? '#a855f7' :
                                 '#10b981'
                        }}>
                          {l.docType || 'INVOICE'}
                        </span>
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {l.messageSnippet || l.details || '(No Caption)'}
                      </td>
                      <td style={{ padding: '0.6rem 0.85rem', textAlign: 'center' }}>
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '0.2rem 0.6rem',
                          borderRadius: '999px',
                          background: isSuccess ? 'rgba(16, 185, 129, 0.15)' :
                                      isQueued ? 'rgba(59, 130, 246, 0.15)' :
                                      isDuplicate ? 'rgba(245, 158, 11, 0.15)' :
                                      'rgba(239, 68, 68, 0.15)',
                          color: isSuccess ? '#10b981' :
                                 isQueued ? '#3b82f6' :
                                 isDuplicate ? '#f59e0b' :
                                 '#ef4444',
                          border: `1px solid ${
                            isSuccess ? 'rgba(16, 185, 129, 0.3)' :
                            isQueued ? 'rgba(59, 130, 246, 0.3)' :
                            isDuplicate ? 'rgba(245, 158, 11, 0.3)' :
                            'rgba(239, 68, 68, 0.3)'
                          }`
                        }}>
                          {l.status || 'SENT'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}

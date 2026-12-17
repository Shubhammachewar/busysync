import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet, RefreshCw, CheckCircle2, AlertTriangle,
  Upload, Zap, Code, Copy, Check, Table, ChevronRight,
  Database, ArrowRight, ShieldCheck, Globe, HelpCircle
} from 'lucide-react';
import toast from 'react-hot-toast';

const UniversalConnectorPanel = () => {
  const [analyzing, setAnalyzing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [customMappings, setCustomMappings] = useState({});
  const [targetCompanyCode, setTargetCompanyCode] = useState('UNIV_01');
  const [targetCompanyName, setTargetCompanyName] = useState('Universal ERP Firm');
  const [lastStats, setLastStats] = useState(null);
  const [webhookInfo, setWebhookInfo] = useState(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  useEffect(() => {
    fetchWebhookInfo();
  }, []);

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? (localStorage.getItem('busysync_token') || localStorage.getItem('token') || '') : '';
    return {
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
  };

  const fetchWebhookInfo = async () => {
    try {
      const res = await fetch('/api/universal-sync/webhook-info');
      const data = await res.json();
      if (data.success) {
        setWebhookInfo(data);
      }
    } catch (_) {}
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setAnalyzing(true);
    const toastId = toast.loading(`Analyzing ${file.name} columns...`);
    try {
      const res = await fetch('/api/universal-sync/analyze', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        setAnalysis(data);
        setCustomMappings(data.suggestedMappings || {});
        toast.success(`Detected ${data.headers.length} columns & ${data.totalRows} rows!`, { id: toastId });
      } else {
        toast.error('File analysis failed: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Analysis error: ' + err.message, { id: toastId });
    } finally {
      setAnalyzing(false);
      e.target.value = '';
    }
  };

  const handleImport = async () => {
    if (!analysis || !analysis.filePath) {
      toast.error('Upload an Excel or CSV file first.');
      return;
    }

    setImporting(true);
    const toastId = toast.loading('Applying column mappings & syncing into BusySync...');
    try {
      const res = await fetch('/api/universal-sync/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          filePath: analysis.filePath,
          mappings: customMappings,
          companyCode: targetCompanyCode,
          companyName: targetCompanyName
        })
      });
      const data = await res.json();
      if (data.success) {
        setLastStats(data);
        toast.success(
          `Import Complete! Synced: ${data.syncedParties} Parties, ${data.syncedItems} Items, ${data.syncedVouchers} Vouchers`,
          { id: toastId, duration: 6000 }
        );
      } else {
        toast.error('Import failed: ' + (data.error || 'Unknown error'), { id: toastId });
      }
    } catch (err) {
      toast.error('Import error: ' + err.message, { id: toastId });
    } finally {
      setImporting(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedWebhook(true);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem', width: '100%' }}>
      {/* ── CARD: UNIVERSAL CONNECTOR ── */}
      <div className="content-card" style={{ width: '100%', padding: '1.75rem', background: 'var(--bg-elevated)', border: '1px solid var(--glass-border)', borderRadius: '1.25rem', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{
              width: '46px', height: '46px', borderRadius: '12px',
              background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.2) 0%, rgba(3, 105, 161, 0.25) 100%)',
              border: '1px solid rgba(2, 132, 199, 0.45)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7'
            }}>
              <Globe size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h2 className="content-card-title" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>
                  Universal / Cloud ERP Sync Connector
                </h2>
                <span style={{
                  padding: '0.15rem 0.55rem', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 800,
                  background: 'rgba(2, 132, 199, 0.15)', color: '#0284c7', border: '1px solid rgba(2, 132, 199, 0.35)'
                }}>
                  U [Blue]
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.84rem' }}>
                Universal smart column auto-mapper for Zoho Books, QuickBooks, Miracle, RealBooks, Excel &amp; REST Webhooks
              </p>
            </div>
          </div>
        </div>

        {/* ── UPLOAD DROP AREA ── */}
        <div style={{
          background: 'var(--bg-primary)',
          border: '2px dashed var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          padding: '2rem',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.85rem'
        }}>
          <FileSpreadsheet size={36} style={{ color: '#0284c7' }} />
          <div>
            <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem', fontWeight: 700 }}>
              Upload any Accounting Excel (.xlsx, .xls) or CSV File
            </h4>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
              Supports party masters, item lists, and sales vouchers from Zoho Books, QuickBooks, or custom ERPs
            </p>
          </div>

          <label style={{
            background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
            color: '#fff',
            borderRadius: 'var(--radius-md)',
            padding: '0.65rem 1.4rem',
            fontSize: '0.82rem',
            fontWeight: 700,
            cursor: analyzing ? 'not-allowed' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            boxShadow: '0 2px 10px rgba(2, 132, 199, 0.35)'
          }}>
            <Upload size={15} />
            <span>{analyzing ? 'Analyzing File...' : 'Select Excel / CSV File'}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              disabled={analyzing}
              style={{ display: 'none' }}
            />
          </label>
        </div>

        {/* ── ANALYSIS & MAPPINGS SECTION ── */}
        {analysis && (
          <div style={{ marginTop: '1.75rem', background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  File: {analysis.fileName} ({analysis.totalRows} Rows, Detected: {analysis.detectedType})
                </span>
                <span style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                  Verify or modify auto-detected field mappings below:
                </span>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text"
                  value={targetCompanyCode}
                  onChange={(e) => setTargetCompanyCode(e.target.value.toUpperCase())}
                  placeholder="Target Company Code"
                  style={{
                    background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)',
                    borderRadius: '4px', padding: '0.4rem 0.65rem', fontSize: '0.8rem', width: '130px'
                  }}
                />
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={importing}
                  className="btn btn-primary btn-sm"
                  style={{
                    background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                    color: '#fff', border: 'none', fontWeight: 700
                  }}
                >
                  <Zap size={14} />
                  <span>{importing ? 'Importing...' : 'Sync into BusySync'}</span>
                </button>
              </div>
            </div>

            {/* MAPPING DROPDOWNS */}
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.75rem', fontSize: '0.8rem', background: 'var(--bg-elevated)', padding: '1rem', borderRadius: 'var(--radius-md)'
            }}>
              {[
                { key: 'partyName', label: 'Party / Customer Name' },
                { key: 'mobileNo', label: 'Mobile Number' },
                { key: 'gstin', label: 'GSTIN / Tax No' },
                { key: 'address', label: 'Billing Address' },
                { key: 'vchNo', label: 'Invoice / Bill No' },
                { key: 'vchDate', label: 'Invoice Date' },
                { key: 'totalAmt', label: 'Total Amount' },
                { key: 'itemName', label: 'Item / Product Name' },
                { key: 'itemCode', label: 'Item Code / SKU' },
                { key: 'rate', label: 'Rate / Price' },
                { key: 'qty', label: 'Quantity' },
                { key: 'hsnCode', label: 'HSN / SAC' }
              ].map(f => (
                <div key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-tertiary)' }}>{f.label}</span>
                  <select
                    value={customMappings[f.key] || ''}
                    onChange={(e) => setCustomMappings({ ...customMappings, [f.key]: e.target.value })}
                    style={{
                      background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)',
                      borderRadius: '4px', padding: '0.35rem 0.5rem', fontSize: '0.78rem', color: 'var(--text-primary)'
                    }}
                  >
                    <option value="">-- Ignore / Not in file --</option>
                    {analysis.headers.map((h, i) => (
                      <option key={i} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── LAST STATS ── */}
        {lastStats && (
          <div style={{
            marginTop: '1.25rem', padding: '1rem', background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: 'var(--radius-md)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <CheckCircle2 size={18} style={{ color: '#10b981' }} />
              <div>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#10b981' }}>
                  Universal Import Succeeded ({lastStats.companyCode})
                </span>
                <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                  {new Date(lastStats.timestamp).toLocaleString()}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8rem', fontWeight: 700 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Parties: <strong style={{ color: '#10b981' }}>{lastStats.syncedParties || 0}</strong></span>
              <span style={{ color: 'var(--text-secondary)' }}>Items: <strong style={{ color: '#0284c7' }}>{lastStats.syncedItems || 0}</strong></span>
              <span style={{ color: 'var(--text-secondary)' }}>Vouchers: <strong style={{ color: '#8b5cf6' }}>{lastStats.syncedVouchers || 0}</strong></span>
            </div>
          </div>
        )}

        {/* ── REST WEBHOOK SECTION (FOR CLOUD ERP / ZOHO) ── */}
        <div style={{
          marginTop: '1.75rem',
          paddingTop: '1.25rem',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Code size={18} style={{ color: '#0284c7' }} />
              <span style={{ fontSize: '0.88rem', fontWeight: 700 }}>Real-Time REST Webhook Endpoint</span>
            </div>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
              Push invoices &amp; accounts directly from Zoho Books, Shopify, WooCommerce, or custom ERPs
            </span>
          </div>

          <div style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '0.85rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontFamily: 'monospace',
            fontSize: '0.8rem',
            gap: '1rem'
          }}>
            <span style={{ color: '#0284c7', wordBreak: 'break-all' }}>
              {webhookInfo?.webhookUrl || `${typeof window !== 'undefined' ? window.location.origin : ''}/api/universal-sync/webhook`}
            </span>
            <button
              type="button"
              onClick={() => copyToClipboard(webhookInfo?.webhookUrl || `${typeof window !== 'undefined' ? window.location.origin : ''}/api/universal-sync/webhook`)}
              className="btn btn-ghost btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}
            >
              {copiedWebhook ? <Check size={14} style={{ color: '#10b981' }} /> : <Copy size={14} />}
              <span>{copiedWebhook ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UniversalConnectorPanel;


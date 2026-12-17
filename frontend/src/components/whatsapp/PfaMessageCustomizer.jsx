import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles, FileText, Radio, ShieldCheck, Power, Save, RotateCcw,
  Send, CheckCircle2, AlertCircle, RefreshCw, ExternalLink, Moon, Lock,
  Image as ImageIcon, Layout, Eye, Megaphone, UploadCloud, CheckCheck, ChevronDown, ChevronRight
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import {
  PFA_FARMER_SERIES,
  PFA_SUPPLIER_SERIES,
  PFA_DOC_TABS,
  PFA_TOKEN_CHIPS,
  PFA_UPI_CHIPS,
  PFA_DUE_CHIPS,
  PFA_PRESETS_BY_LANG,
  DEFAULT_PFA_EXTRA_UI
} from './pfaCustomizerConfig';

const WA_TOKEN_RE = /(https?:\/\/[^\s]+|upi:\/\/[^\s]+|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g;

function renderWhatsAppInline(line) {
  const parts = String(line || '').split(WA_TOKEN_RE);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('http://') || part.startsWith('https://') || part.startsWith('upi://')) {
      return <span key={idx} style={{ color: '#53bdeb', textDecoration: 'underline', wordBreak: 'break-all' }}>{part}</span>;
    }
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) {
      return <strong key={idx} style={{ color: '#ffffff', fontWeight: 700 }}>{part.slice(1, -1)}</strong>;
    }
    if (part.length > 2 && part.startsWith('_') && part.endsWith('_')) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    if (part.length > 2 && part.startsWith('~') && part.endsWith('~')) {
      return <del key={idx} style={{ opacity: 0.75 }}>{part.slice(1, -1)}</del>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderWhatsAppFormattedText(text) {
  const lines = String(text || '').split('\n');
  return lines.map((line, i) => (
    <div key={i} style={{ minHeight: line === '' ? '0.65em' : undefined }}>
      {line === '' ? '\u00A0' : renderWhatsAppInline(line)}
    </div>
  ));
}

export default function PfaMessageCustomizer({
  embedded = false,
  config: externalConfig = null,
  onChangeConfig: externalOnChange = null,
  previewMeta: externalPreviewMeta = null,
  onSave: externalOnSave = null,
  onDiscard: externalOnDiscard = null,
  saving: externalSaving = false,
  isDirty: externalIsDirty = false,
  onOpenDispatchLogs = null,
  onOpenAdsense = null
}) {
  const navigate = useNavigate();
  const { activeCompanyId, selectedCompany } = useAuth();
  const companyCode = selectedCompany?.companyCode || selectedCompany?.code || '';
  const textareaRef = useRef(null);

  const [internalConfig, setInternalConfig] = useState({
    enabled: false,
    erp_source: 'advpack',
    watch_folder: 'C:\\pfa91',
    voucher_types: { sale: true, receipt: true, sale_return: true, purchase: false, purchase_return: false, payment: false },
    message_templates: {},
    extra_config: DEFAULT_PFA_EXTRA_UI,
    attach_pdf: true,
    auto_send: true,
    never_resend_on_edit: true
  });
  const [internalSavedSnap, setInternalSavedSnap] = useState(null);
  const [internalDirty, setInternalDirty] = useState(false);
  const [internalSaving, setInternalSaving] = useState(false);
  const [loading, setLoading] = useState(!embedded);
  const [internalPreviewMeta, setInternalPreviewMeta] = useState({ vouchers: [], headerPreview: null, watcherStatus: null });

  const config = embedded && externalConfig ? externalConfig : internalConfig;
  const previewMeta = embedded && externalPreviewMeta ? externalPreviewMeta : internalPreviewMeta;
  const saving = embedded ? externalSaving : internalSaving;
  const isDirty = embedded ? externalIsDirty : internalDirty;
  const extra = useMemo(
    () => ({
      ...DEFAULT_PFA_EXTRA_UI,
      ...(config.extra_config || {}),
      series_prefs: { ...DEFAULT_PFA_EXTRA_UI.series_prefs, ...(config.extra_config?.series_prefs || {}) }
    }),
    [config.extra_config]
  );

  const [templateType, setTemplateType] = useState('sale');
  const [seriesOverride, setSeriesOverride] = useState(''); // '' = doc default, or 'SALEF'/'SALEP'/'RCPTF'/'RCPTB'
  const [selectedPreviewId, setSelectedPreviewId] = useState('');
  const [showSupplierSeries, setShowSupplierSeries] = useState(false);
  const [showUpiDrawer, setShowUpiDrawer] = useState(false);
  const [showDueDrawer, setShowDueDrawer] = useState(false);
  const [showBurstDrawer, setShowBurstDrawer] = useState(false);

  const [livePreviewText, setLivePreviewText] = useState('');
  const [livePreviewMeta, setLivePreviewMeta] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewImgUrl, setPreviewImgUrl] = useState('');
  const [previewImgMeta, setPreviewImgMeta] = useState(null);
  const [previewImgLoading, setPreviewImgLoading] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const [testPhone, setTestPhone] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [testingFolder, setTestingFolder] = useState(false);
  const [folderTestRes, setFolderTestRes] = useState(null);

  const getHeaders = useCallback(() => {
    const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(activeCompanyId ? { 'x-company-id': activeCompanyId } : {}),
      ...(companyCode ? { 'x-company-code': companyCode } : {})
    };
  }, [activeCompanyId, companyCode]);

  const updateConfig = useCallback((updater) => {
    if (embedded && externalOnChange) {
      externalOnChange(updater);
      return;
    }
    setInternalConfig(prev => (typeof updater === 'function' ? updater(prev) : updater));
    setInternalDirty(true);
  }, [embedded, externalOnChange]);

  const updateExtra = useCallback((patch) => {
    updateConfig(prev => {
      const curExtra = { ...DEFAULT_PFA_EXTRA_UI, ...(prev.extra_config || {}) };
      const nextExtra = { ...curExtra, ...patch };
      const nextAttach = patch.send_mode !== undefined ? patch.send_mode !== 'TEXT_ONLY' : prev.attach_pdf;
      return { ...prev, attach_pdf: nextAttach, extra_config: nextExtra };
    });
  }, [updateConfig]);

  // Self-load when standalone (CrmDashboard)
  useEffect(() => {
    if (embedded) return;
    let active = true;
    setLoading(true);
    const headers = getHeaders();
    const cid = encodeURIComponent(activeCompanyId || 'default');
    Promise.all([
      fetch(`/api/whatsapp/erp-autoshare/config?companyId=${cid}`, { headers }).then(r => r.json()),
      fetch(`/api/whatsapp/erp-autoshare/pfa/preview-vouchers?companyId=${cid}&companyCode=${encodeURIComponent(companyCode)}`, { headers }).then(r => r.json())
    ]).then(([cfgJson, prevJson]) => {
      if (!active) return;
      if (cfgJson?.success && cfgJson.config) {
        const nextCfg = {
          ...cfgJson.config,
          erp_source: 'advpack',
          watch_folder: cfgJson.config.watch_folder || 'C:\\pfa91',
          extra_config: { ...DEFAULT_PFA_EXTRA_UI, ...(cfgJson.config.extra_config || {}) }
        };
        setInternalConfig(nextCfg);
        setInternalSavedSnap(nextCfg);
        setInternalDirty(false);
      }
      if (prevJson?.success) {
        setInternalPreviewMeta({
          vouchers: prevJson.vouchers || [],
          headerPreview: prevJson.headerPreview || null,
          watcherStatus: prevJson.watcherStatus || null
        });
        if (prevJson.vouchers?.length > 0) {
          setSelectedPreviewId(String(prevJson.vouchers[0].id));
        }
      }
    }).catch(() => toast.error('Failed to load PFA Customizer')).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [embedded, activeCompanyId, companyCode, getHeaders]);

  // Auto-select matching voucher when switching doc tabs or series override
  useEffect(() => {
    const list = previewMeta?.vouchers || [];
    if (list.length === 0) return;
    const current = list.find(v => String(v.id) === String(selectedPreviewId));
    const targetSeries = seriesOverride ? seriesOverride.toUpperCase() : '';
    const matchesCurrent = current && (
      targetSeries
        ? (String(current.seriesCode || '').toUpperCase() === targetSeries)
        : (current.typeKey === templateType)
    );
    if (matchesCurrent) return;

    const best = (targetSeries && list.find(v => String(v.seriesCode || '').toUpperCase() === targetSeries))
      || list.find(v => v.typeKey === templateType)
      || (!selectedPreviewId ? list[0] : null);
    if (best) setSelectedPreviewId(String(best.id));
  }, [templateType, seriesOverride, previewMeta?.vouchers, selectedPreviewId]);

  const handleSave = async () => {
    if (embedded && externalOnSave) return externalOnSave();
    setInternalSaving(true);
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/config', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ...config, erp_source: 'advpack', companyId: activeCompanyId || 'default' })
      });
      const json = await res.json();
      if (json?.success) {
        toast.success('PFA Message & Invoice Customizer saved!');
        setInternalSavedSnap(config);
        setInternalDirty(false);
      } else {
        toast.error(json?.error || 'Failed to save');
      }
    } catch (err) {
      toast.error(err.message || 'Save failed');
    } finally {
      setInternalSaving(false);
    }
  };

  const handleDiscard = () => {
    if (embedded && externalOnDiscard) return externalOnDiscard();
    if (internalSavedSnap) {
      setInternalConfig(internalSavedSnap);
      setInternalDirty(false);
      toast('Changes discarded');
    }
  };

  const preferredLang = extra.preferred_language || 'MR';
  const activeTemplateKey = seriesOverride || templateType;
  const activeTemplate = useMemo(() => {
    if (config.message_templates?.[activeTemplateKey]) return config.message_templates[activeTemplateKey];
    if (seriesOverride && config.message_templates?.[templateType]) return config.message_templates[templateType];
    return PFA_PRESETS_BY_LANG[preferredLang]?.[templateType] || PFA_PRESETS_BY_LANG.MR[templateType] || PFA_PRESETS_BY_LANG.MR.sale;
  }, [config.message_templates, activeTemplateKey, seriesOverride, templateType, preferredLang]);

  const applyLangPreset = (lang, applyAll = false) => {
    const langSet = PFA_PRESETS_BY_LANG[lang] || PFA_PRESETS_BY_LANG.MR;
    updateConfig(prev => {
      const curExtra = { ...DEFAULT_PFA_EXTRA_UI, ...(prev.extra_config || {}) };
      const nextTemplates = { ...(prev.message_templates || {}) };
      if (applyAll) {
        PFA_DOC_TABS.forEach(d => {
          if (langSet[d.key]) nextTemplates[d.key] = langSet[d.key];
        });
      } else {
        nextTemplates[activeTemplateKey] = langSet[templateType] || PFA_PRESETS_BY_LANG.MR.sale;
      }
      return {
        ...prev,
        extra_config: { ...curExtra, preferred_language: lang },
        message_templates: nextTemplates
      };
    });
    const labelMap = { MR: 'Marathi', HI: 'Hindi', EN: 'English', BI: 'Bilingual' };
    toast.success(applyAll ? `Applied ${labelMap[lang] || lang} preset to all 6 document types` : `Applied ${labelMap[lang] || lang} template`);
  };

  const handleUnifiedReset = () => {
    updateConfig(prev => {
      const copy = { ...(prev.message_templates || {}) };
      delete copy[activeTemplateKey];
      return { ...prev, message_templates: copy };
    });
    if (seriesOverride) {
      setSeriesOverride('');
      toast.success(`Removed ${seriesOverride} override; using group template.`);
    } else {
      toast.success(`Reset ${templateType} template to ${preferredLang} default.`);
    }
  };

  const insertToken = (token) => {
    const el = textareaRef.current;
    if (!el) {
      updateConfig(prev => ({ ...prev, message_templates: { ...(prev.message_templates || {}), [activeTemplateKey]: `${activeTemplate} ${token}` } }));
      return;
    }
    const start = el.selectionStart ?? activeTemplate.length;
    const end = el.selectionEnd ?? activeTemplate.length;
    const next = activeTemplate.slice(0, start) + token + activeTemplate.slice(end);
    updateConfig(prev => ({ ...prev, message_templates: { ...(prev.message_templates || {}), [activeTemplateKey]: next } }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const wrapSelection = (prefix, suffix = prefix) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? activeTemplate.length;
    const end = el.selectionEnd ?? activeTemplate.length;
    const selected = activeTemplate.slice(start, end);
    const wrapped = selected ? `${prefix}${selected}${suffix}` : `${prefix}text${suffix}`;
    const next = activeTemplate.slice(0, start) + wrapped + activeTemplate.slice(end);
    updateConfig(prev => ({ ...prev, message_templates: { ...(prev.message_templates || {}), [activeTemplateKey]: next } }));
    requestAnimationFrame(() => {
      el.focus();
      const curStart = start + prefix.length;
      const curEnd = curStart + (selected ? selected.length : 4);
      el.setSelectionRange(curStart, curEnd);
    });
  };

  const insertSnippetToken = (fieldKey, token) => {
    const cur = String(extra[fieldKey] || '');
    const sep = cur && !cur.endsWith(' ') && !cur.endsWith('\n') ? ' ' : '';
    updateExtra({ [fieldKey]: `${cur}${sep}${token}` });
  };

  const selectedVoucher = useMemo(
    () => (previewMeta.vouchers || []).find(v => String(v.id) === String(selectedPreviewId)) || previewMeta.vouchers?.[0] || null,
    [previewMeta.vouchers, selectedPreviewId]
  );

  // Live backend message rendering (debounced cleanly)
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        setPreviewLoading(true);
        const res = await fetch('/api/whatsapp/erp-autoshare/pfa/preview-message', {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({
            companyId: activeCompanyId || 'default',
            companyCode,
            voucherId: selectedVoucher?.id || null,
            templateType,
            seriesCode: seriesOverride,
            templateText: activeTemplate,
            templates: config.message_templates,
            extraConfig: extra
          })
        });
        const data = await res.json();
        if (data?.success) {
          setLivePreviewText(data.preview || '');
          setLivePreviewMeta(data.meta || null);
        }
      } catch { /* ignore transient offline */ } finally {
        setPreviewLoading(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [activeCompanyId, companyCode, selectedVoucher?.id, templateType, seriesOverride, activeTemplate, config.message_templates, extra, getHeaders]);

  const fetchPreviewImage = useCallback(async () => {
    if (extra.send_mode === 'TEXT_ONLY' || extra.send_mode === 'PDF_ONLY') {
      setPreviewImgUrl('');
      return;
    }
    try {
      setPreviewImgLoading(true);
      const res = await fetch('/api/whatsapp/erp-autoshare/pfa/preview-image', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          companyId: activeCompanyId || 'default',
          companyCode,
          voucherId: selectedVoucher?.id || null,
          templateType,
          extraConfig: extra
        })
      });
      const data = await res.json();
      if (data?.success && data.imageUrl) {
        setPreviewImgUrl(`${data.imageUrl}?t=${Date.now()}`);
        setPreviewImgMeta(data);
      } else if (data?.isMultiPage) {
        setPreviewImgUrl('');
        setPreviewImgMeta(data);
      }
    } catch { /* ignore */ } finally {
      setPreviewImgLoading(false);
    }
  }, [activeCompanyId, companyCode, selectedVoucher?.id, templateType, extra, getHeaders]);

  // Refresh HD preview image when voucher, doc tab, or visual overlays change
  useEffect(() => {
    if (extra.send_mode === 'IMAGE_ONLY' || extra.send_mode === 'IMAGE_AND_PDF') {
      const t = setTimeout(() => { fetchPreviewImage(); }, 450);
      return () => clearTimeout(t);
    } else {
      setPreviewImgUrl('');
    }
  }, [extra.send_mode, selectedVoucher?.id, templateType, extra.show_upi_qr, extra.show_status_stamp, extra.image_header_enabled, extra.image_footer_enabled, extra.promo_banner_mode, extra.promo_banner_url, fetchPreviewImage]);

  const handleUploadBanner = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    try {
      const fd = new FormData();
      fd.append('banner', file);
      const token = localStorage.getItem('token') || localStorage.getItem('busysync_token') || '';
      const res = await fetch('/api/crm/upload-invoice-banner?scope=pfa', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd
      });
      const data = await res.json();
      if (res.ok && data.bannerUrl) {
        updateExtra({ promo_banner_url: data.bannerUrl, promo_banner_mode: 'CUSTOM' });
        toast.success('Promo banner uploaded for PFA bills!');
      } else {
        toast.error(data.error || 'Upload failed');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploadingBanner(false);
      e.target.value = '';
    }
  };

  const handleTestSend = async () => {
    const clean = String(testPhone || '').replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) return toast.error('Enter a valid 10-digit WhatsApp number');
    setSendingTest(true);
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/test-send', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          phone: clean,
          templateType,
          seriesCode: seriesOverride,
          templateText: activeTemplate,
          voucherId: selectedVoucher?.id || null,
          companyId: activeCompanyId || 'default',
          attachPdf: extra.send_mode !== 'TEXT_ONLY',
          templates: { ...(config.message_templates || {}), [activeTemplateKey]: activeTemplate },
          extraConfig: extra
        })
      });
      const json = await res.json();
      if (json?.success) toast.success(json.message || 'Test bill dispatched!');
      else toast.error(json?.error || 'Test dispatch failed');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSendingTest(false);
    }
  };

  const handleTestFolder = async () => {
    setTestingFolder(true);
    setFolderTestRes(null);
    try {
      const res = await fetch('/api/whatsapp/erp-autoshare/test-connection', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ erp_source: 'advpack', watch_folder: config.watch_folder || 'C:\\pfa91' })
      });
      setFolderTestRes(await res.json());
    } catch (err) {
      setFolderTestRes({ success: false, message: err.message });
    } finally {
      setTestingFolder(false);
    }
  };

  const headerPrev = previewMeta.headerPreview || {};
  const watcher = previewMeta.watcherStatus || {};
  const activeTabMeta = PFA_DOC_TABS.find(d => d.key === templateType) || PFA_DOC_TABS[0];

  const effectiveUpiVpa = (extra.upi_id || headerPrev.upiVpa || '').trim();
  const templateWarnings = useMemo(() => {
    const warnings = [];
    const usesUpi = /\{upi_section\}|\{upi_pay_link\}/.test(activeTemplate);
    if (usesUpi && !effectiveUpiVpa) {
      warnings.push({ level: 'warn', text: 'No UPI VPA set — add VPA inside UPI Section or Settings to include pay links.' });
    }
    if (usesUpi && ['purchase', 'sale_return', 'purchase_return', 'payment'].includes(templateType)) {
      warnings.push({ level: 'info', text: 'UPI pay link is automatically suppressed on Return / Purchase / Payment vouchers.' });
    }
    if (['sale', 'receipt', 'sale_return'].includes(templateType) && !/\{passbook_link\}|\{ledger_pdf_link\}/.test(activeTemplate)) {
      warnings.push({ level: 'warn', text: 'Consider keeping {passbook_link} so farmers can view their Digital Passbook.' });
    }
    return warnings;
  }, [activeTemplate, effectiveUpiVpa, templateType]);

  const upiDrawerSummary = extra.include_upi === false
    ? 'Off'
    : (!effectiveUpiVpa
      ? 'No VPA'
      : `${extra.upi_mode === 'DUE_AMOUNT' ? 'Dues' : (extra.upi_mode === 'AUTO' ? 'Auto' : 'Bill')}${extra.hide_upi_if_paid_full !== false ? ' • Hide Cash' : ''}`);
  const dueDrawerSummary = `${extra.include_outstanding !== false ? 'Due On' : 'Due Off'} • ${extra.items_format === 'COMPACT' ? 'Compact' : 'Detailed'}(${extra.items_max_lines || 6}) • ${extra.include_ledger_pdf !== false ? 'PDF' : 'No PDF'}`;

  if (loading) {
    return (
      <div className="content-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
        Loading PFA Message &amp; Invoice Customizer…
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: isDirty ? '4.25rem' : '0.5rem' }}>
      {/* Standalone Top Header (when opened from /crm?tab=customizer; skipped inside PfaAutoSharePanel which has its own) */}
      {!embedded && (
        <div className="content-card" style={{
          padding: '1rem 1.25rem',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem',
          border: '1px solid rgba(16, 185, 129, 0.3)',
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(139, 92, 246, 0.05) 100%)'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Radio size={18} color="#10b981" />
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800 }}>
                PFA WhatsApp Message &amp; Invoice Customizer
              </h3>
              <span style={{
                fontSize: '0.67rem', fontWeight: 800, padding: '0.12rem 0.5rem', borderRadius: 999,
                background: watcher.isWatching ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                color: watcher.isWatching ? '#10b981' : '#d97706'
              }}>
                {watcher.isWatching ? 'AdvWatcher Live' : 'AdvWatcher Ready'}
              </span>
              <span style={{
                fontSize: '0.67rem', fontWeight: 800, padding: '0.12rem 0.5rem', borderRadius: 999,
                background: 'rgba(139, 92, 246, 0.14)', color: '#8b5cf6'
              }}>
                <ShieldCheck size={11} style={{ marginRight: 3, verticalAlign: '-1px' }} />
                Company-Scoped ({companyCode || 'PFA'})
              </span>
            </div>
            <p style={{ margin: '0.22rem 0 0', fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
              Unified Marathi / Hindi / English templates, HD bill photo overlays, UPI links &amp; PFA series dispatch rules.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => updateConfig(prev => ({ ...prev, enabled: !prev.enabled }))}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                padding: '0.4rem 0.85rem', borderRadius: 999, cursor: 'pointer',
                fontWeight: 800, fontSize: '0.74rem',
                background: config.enabled ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'rgba(245, 158, 11, 0.15)',
                color: config.enabled ? '#fff' : '#d97706',
                border: config.enabled ? '1px solid #059669' : '1px solid rgba(245, 158, 11, 0.45)'
              }}
            >
              <Power size={13} />
              <span>{config.enabled ? 'AUTO-SHARE: ON' : 'AUTO-SHARE: PAUSED'}</span>
            </button>

            <button type="button" onClick={() => navigate('/settings?tab=report-header')} className="btn btn-secondary btn-sm">
              <Layout size={13} /> Report Header PDF <ExternalLink size={11} />
            </button>

            {onOpenDispatchLogs && (
              <button type="button" onClick={onOpenDispatchLogs} className="btn btn-secondary btn-sm">
                Logs &amp; Manual Send
              </button>
            )}

            <button type="button" onClick={handleSave} disabled={saving} className="btn btn-primary btn-sm">
              {saving ? <RefreshCw size={13} className="spin" /> : <Save size={13} />}
              <span>{saving ? 'Saving…' : 'Save Customizer'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 2-Pane Responsive Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(320px, 0.95fr)', gap: '1rem', alignItems: 'start' }}>
        {/* LEFT PANE: Rules + Series + Templates + Image Overlays */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          {/* Report Header Designer Inheritance Card */}
          <div className="content-card" style={{
            padding: '0.78rem 1rem',
            borderLeft: `4px solid ${headerPrev.accentColor || '#10b981'}`,
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem'
          }}>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                PDF &amp; Slip Branding Synced: {headerPrev.title || headerPrev.shopName || selectedCompany?.name || 'Krushi Kendra'}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Layout: {headerPrev.layout || 'CLASSIC'} • Header, Logo, Agril Licences &amp; Columns auto-inherited from Report Header Designer.
              </div>
            </div>
            <button type="button" onClick={() => navigate('/settings?tab=report-header')} className="btn btn-secondary btn-sm" style={{ fontSize: '0.72rem' }}>
              Edit Header / PDFs <ExternalLink size={11} />
            </button>
          </div>

          {/* 1. Delivery Format, Rules & PFA Series */}
          <div id="pfa-section-rules" className="content-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ fontWeight: 800, fontSize: '0.92rem' }}>1. Delivery Format &amp; PFA Series Rules</span>
              {!embedded && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <input
                    type="text"
                    value={config.watch_folder || 'C:\\pfa91'}
                    onChange={(e) => updateConfig(prev => ({ ...prev, watch_folder: e.target.value }))}
                    className="form-input"
                    style={{ width: 140, padding: '0.26rem 0.5rem', fontSize: '0.74rem', fontFamily: 'monospace' }}
                    title="AdvPACK data folder path"
                  />
                  <button type="button" onClick={handleTestFolder} disabled={testingFolder} className="btn btn-secondary btn-sm" style={{ fontSize: '0.72rem' }}>
                    {testingFolder ? '…' : 'Test Path'}
                  </button>
                  {folderTestRes && (
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: folderTestRes.success ? '#10b981' : '#ef4444' }}>
                      {folderTestRes.success ? <CheckCircle2 size={13} style={{ verticalAlign: '-2px' }} /> : <AlertCircle size={13} style={{ verticalAlign: '-2px' }} />}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* 4 Delivery Mode Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.5rem' }}>
              {[
                { id: 'IMAGE_AND_PDF', title: '📸 + 📄 Photo + PDF', desc: 'HD Bill Photo + official PDF' },
                { id: 'IMAGE_ONLY', title: '📸 HD Photo Slip', desc: 'Instant image preview in chat' },
                { id: 'PDF_ONLY', title: '📄 Branded PDF', desc: 'A5/A4 PDF document only' },
                { id: 'TEXT_ONLY', title: '💬 Text Only', desc: 'Caption + Passbook link only' }
              ].map(m => {
                const active = (extra.send_mode || 'IMAGE_AND_PDF') === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateExtra({ send_mode: m.id })}
                    style={{
                      textAlign: 'left', padding: '0.58rem 0.68rem', borderRadius: 8, cursor: 'pointer',
                      border: active ? '2px solid #10b981' : '1px solid var(--border-subtle)',
                      background: active ? 'rgba(16,185,129,0.1)' : 'var(--bg-primary)'
                    }}
                  >
                    <div style={{ fontSize: '0.76rem', fontWeight: 800, color: active ? '#10b981' : 'var(--text-primary)' }}>{m.title}</div>
                    <div style={{ fontSize: '0.67rem', color: 'var(--text-secondary)', marginTop: 2 }}>{m.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* Smart Compliance & Anti-Spam Toggles */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.55rem', fontSize: '0.78rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', padding: '0.48rem 0.65rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={extra.hide_outstanding_if_paid_full !== false}
                  onChange={(e) => updateExtra({ hide_outstanding_if_paid_full: e.target.checked })}
                  style={{ accentColor: '#10b981' }}
                />
                <span>Hide Old Dues if Paid Full Cash</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', padding: '0.48rem 0.65rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(extra.skip_cash_bills)}
                  onChange={(e) => updateExtra({ skip_cash_bills: e.target.checked })}
                  style={{ accentColor: '#10b981' }}
                />
                <span>Skip Cash Bills (Credit &amp; Receipts)</span>
              </label>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', padding: '0.42rem 0.65rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(extra.quiet_hours_enabled)}
                    onChange={(e) => updateExtra({ quiet_hours_enabled: e.target.checked })}
                    style={{ accentColor: '#3b82f6' }}
                  />
                  <Moon size={13} color="#3b82f6" />
                  <span>Quiet Hours</span>
                </label>
                {extra.quiet_hours_enabled && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.7rem' }}>
                    <Lock size={11} color="#3b82f6" />
                    <input type="time" value={extra.quiet_start || '21:00'} onChange={(e) => updateExtra({ quiet_start: e.target.value })} style={{ fontSize: '0.7rem', padding: '1px 3px', borderRadius: 4, border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
                    <span>–</span>
                    <input type="time" value={extra.quiet_end || '08:00'} onChange={(e) => updateExtra({ quiet_end: e.target.value })} style={{ fontSize: '0.7rem', padding: '1px 3px', borderRadius: 4, border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }} />
                  </div>
                )}
              </div>
            </div>

            {/* Anti-Ban Burst Sending Prevention Bar */}
            <div style={{ padding: '0.55rem 0.72rem', borderRadius: 8, background: 'rgba(16, 185, 129, 0.06)', border: '1px solid rgba(16, 185, 129, 0.28)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer', fontSize: '0.77rem', fontWeight: 800 }}>
                  <input
                    type="checkbox"
                    checked={extra.burst_protection_enabled !== false}
                    onChange={(e) => updateExtra({ burst_protection_enabled: e.target.checked })}
                    style={{ accentColor: '#10b981' }}
                  />
                  <ShieldCheck size={14} color="#10b981" />
                  <span>Safe Sending Limit (Avoid WhatsApp Block)</span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowBurstDrawer(v => !v)}
                  style={{ background: 'none', border: 'none', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.7rem', fontWeight: 700, color: '#10b981', cursor: 'pointer' }}
                >
                  <span>
                    {extra.burst_protection_enabled !== false
                      ? `${extra.min_delay_sec || 8}–${extra.max_delay_sec || 16}s gap • Cool-off ${extra.burst_cooloff_sec || 45}s/${extra.burst_batch_limit || 5} • Cap ${extra.flood_cap_limit || 15}`
                      : 'Paused (Not Recommended)'}
                  </span>
                  {showBurstDrawer ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </button>
              </div>

              {showBurstDrawer && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.5rem', paddingTop: 4, borderTop: '1px dashed rgba(16, 185, 129, 0.25)', fontSize: '0.71rem' }}>
                  <div>
                    <label style={{ display: 'block', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 2 }}>Min Gap (sec)</label>
                    <input type="number" min={2} max={60} value={extra.min_delay_sec ?? 8} onChange={(e) => updateExtra({ min_delay_sec: Math.max(2, Number(e.target.value) || 8) })} className="form-input" style={{ fontSize: '0.73rem', padding: '0.25rem 0.45rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 2 }}>Max Gap (sec)</label>
                    <input type="number" min={3} max={120} value={extra.max_delay_sec ?? 16} onChange={(e) => updateExtra({ max_delay_sec: Math.max(extra.min_delay_sec || 3, Number(e.target.value) || 16) })} className="form-input" style={{ fontSize: '0.73rem', padding: '0.25rem 0.45rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 2 }}>Cool-off Every (bills)</label>
                    <input type="number" min={2} max={25} value={extra.burst_batch_limit ?? 5} onChange={(e) => updateExtra({ burst_batch_limit: Math.max(2, Number(e.target.value) || 5) })} className="form-input" style={{ fontSize: '0.73rem', padding: '0.25rem 0.45rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 2 }}>Cool-off Pause (sec)</label>
                    <input type="number" min={10} max={300} value={extra.burst_cooloff_sec ?? 45} onChange={(e) => updateExtra({ burst_cooloff_sec: Math.max(10, Number(e.target.value) || 45) })} className="form-input" style={{ fontSize: '0.73rem', padding: '0.25rem 0.45rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 2 }}>Max Bills After Sync</label>
                    <input type="number" min={3} max={100} value={extra.flood_cap_limit ?? 15} onChange={(e) => updateExtra({ flood_cap_limit: Math.max(3, Number(e.target.value) || 15) })} className="form-input" style={{ fontSize: '0.73rem', padding: '0.25rem 0.45rem' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', color: 'var(--text-secondary)', fontWeight: 700, marginBottom: 2 }}>Max Bill Age (hrs)</label>
                    <input type="number" min={6} max={720} value={extra.max_bill_age_hours ?? 48} onChange={(e) => updateExtra({ max_bill_age_hours: Math.max(6, Number(e.target.value) || 48) })} className="form-input" style={{ fontSize: '0.73rem', padding: '0.25rem 0.45rem' }} />
                  </div>
                </div>
              )}
            </div>

            {/* Farmer PFA Series + Supplier Drawer */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center', paddingTop: 4, borderTop: '1px dashed var(--border-subtle)' }}>
              {PFA_FARMER_SERIES.map(group => {
                const groupEnabled = Boolean(config.voucher_types?.[group.key]);
                return (
                  <div key={group.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '0.32rem 0.55rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={groupEnabled}
                        onChange={(e) => updateConfig(prev => ({
                          ...prev,
                          voucher_types: { ...prev.voucher_types, [group.key]: e.target.checked }
                        }))}
                      />
                      <span>{group.label}:</span>
                    </label>
                    {group.series.map(s => {
                      const active = extra.series_prefs?.[s.code] !== false;
                      return (
                        <button
                          key={s.code}
                          type="button"
                          onClick={() => updateExtra({ series_prefs: { ...extra.series_prefs, [s.code]: !active } })}
                          style={{
                            padding: '0.14rem 0.48rem', borderRadius: 999, cursor: 'pointer',
                            fontSize: '0.68rem', fontWeight: 800,
                            background: active ? `${s.color}22` : 'transparent',
                            color: active ? s.color : 'var(--text-tertiary)',
                            border: `1px solid ${active ? `${s.color}66` : 'var(--border-subtle)'}`
                          }}
                          title={`Toggle ${s.name} (${s.code})`}
                        >
                          {s.code}
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => setShowSupplierSeries(v => !v)}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.7rem', marginLeft: 'auto' }}
              >
                {showSupplierSeries ? 'Hide Supplier Series' : '+ Supplier Series'}
              </button>
            </div>

            {showSupplierSeries && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', padding: '0.55rem', borderRadius: 8, background: 'var(--bg-primary)' }}>
                {PFA_SUPPLIER_SERIES.map(sp => (
                  <label key={sp.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(config.voucher_types?.[sp.key])}
                      onChange={(e) => updateConfig(prev => ({
                        ...prev,
                        voucher_types: { ...prev.voucher_types, [sp.key]: e.target.checked }
                      }))}
                    />
                    <span>{sp.label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* 2. Message Template Studio (Doc + Series Override + UPI & Due Sections) */}
          <div id="pfa-section-templates" className="content-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.92rem' }}>
                <Sparkles size={16} color="#8b5cf6" />
                <span>2. Edit WhatsApp Message</span>
                {config.message_templates?.[activeTemplateKey] ? (
                  <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '0.1rem 0.45rem', borderRadius: 999, background: 'rgba(139,92,246,0.14)', color: '#8b5cf6' }}>
                    {seriesOverride ? `${seriesOverride} Override` : 'Customized'}
                  </span>
                ) : (
                  <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '0.1rem 0.45rem', borderRadius: 999, background: 'rgba(16,185,129,0.12)', color: '#10b981' }}>
                    {preferredLang} Default
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: '0.32rem', flexWrap: 'wrap', alignItems: 'center' }}>
                {[
                  { id: 'MR', label: 'मराठी' },
                  { id: 'HI', label: 'हिंदी' },
                  { id: 'EN', label: 'English' },
                  { id: 'BI', label: 'Bilingual' }
                ].map(l => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => applyLangPreset(l.id, false)}
                    className="btn btn-secondary btn-sm"
                    style={preferredLang === l.id ? { borderColor: '#8b5cf6', color: '#8b5cf6', background: 'rgba(139,92,246,0.1)' } : undefined}
                    title={`Apply ${l.label} preset to current tab`}
                  >
                    {l.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => applyLangPreset(preferredLang, true)}
                  className="btn btn-secondary btn-sm"
                  title="Apply the active language preset to all 6 document tabs"
                >
                  Apply All 6
                </button>
                <button
                  type="button"
                  onClick={handleUnifiedReset}
                  disabled={!config.message_templates?.[activeTemplateKey]}
                  className="btn btn-secondary btn-sm"
                  title={seriesOverride ? `Remove ${seriesOverride} override and revert to group template` : `Reset ${templateType} to ${preferredLang} default`}
                >
                  <RotateCcw size={12} /> {seriesOverride ? `Remove ${seriesOverride}` : 'Reset'}
                </button>
              </div>
            </div>

            {/* 6 Doc Type Tabs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: 5 }}>
              {PFA_DOC_TABS.map(d => {
                const active = templateType === d.key;
                const hasDocCustom = Boolean(config.message_templates?.[d.key]) || d.seriesList.some(sc => Boolean(config.message_templates?.[sc]));
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => { setTemplateType(d.key); setSeriesOverride(''); }}
                    style={{
                      padding: '0.42rem 0.45rem', borderRadius: 7, cursor: 'pointer',
                      fontSize: '0.73rem', fontWeight: 800,
                      border: `1.5px solid ${active ? d.color : 'var(--border-subtle)'}`,
                      background: active ? `${d.color}18` : 'var(--bg-primary)',
                      color: active ? d.color : 'var(--text-secondary)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4
                    }}
                  >
                    <span>{d.label}</span>
                    {hasDocCustom && <span style={{ fontSize: '0.62rem', color: d.color }}>●</span>}
                  </button>
                );
              })}
            </div>

            {/* Per-Series Override Bar (e.g. separate SALEF Fertilizer vs SALEP Pesticide wording) */}
            {activeTabMeta.seriesList.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: '0.72rem' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>Series Scope:</span>
                <button
                  type="button"
                  onClick={() => setSeriesOverride('')}
                  style={{
                    padding: '0.2rem 0.55rem', borderRadius: 6, cursor: 'pointer', fontWeight: 700, fontSize: '0.7rem',
                    border: `1px solid ${!seriesOverride ? activeTabMeta.color : 'var(--border-subtle)'}`,
                    background: !seriesOverride ? `${activeTabMeta.color}18` : 'var(--bg-primary)',
                    color: !seriesOverride ? activeTabMeta.color : 'var(--text-secondary)'
                  }}
                >
                  All {activeTabMeta.label.replace(/^[^ ]+ /, '')}
                </button>
                {activeTabMeta.seriesList.map(sc => {
                  const hasCustom = Boolean(config.message_templates?.[sc]);
                  const active = seriesOverride === sc;
                  return (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setSeriesOverride(sc)}
                      style={{
                        padding: '0.2rem 0.55rem', borderRadius: 6, cursor: 'pointer', fontWeight: 700, fontSize: '0.7rem',
                        border: `1px solid ${active ? activeTabMeta.color : 'var(--border-subtle)'}`,
                        background: active ? `${activeTabMeta.color}18` : 'var(--bg-primary)',
                        color: active ? activeTabMeta.color : 'var(--text-secondary)'
                      }}
                    >
                      Only {sc} {hasCustom ? '●' : ''}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Formatting Toolbar */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, marginBottom: -4 }}>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => wrapSelection('*')} title="Bold selected text" className="btn btn-secondary btn-sm" style={{ fontSize: '0.7rem', padding: '0.16rem 0.48rem', fontWeight: 800 }}>*Bold*</button>
                <button type="button" onClick={() => wrapSelection('_')} title="Italic selected text" className="btn btn-secondary btn-sm" style={{ fontSize: '0.7rem', padding: '0.16rem 0.48rem', fontStyle: 'italic' }}>_Italic_</button>
                <button type="button" onClick={() => wrapSelection('~')} title="Strikethrough selected text" className="btn btn-secondary btn-sm" style={{ fontSize: '0.7rem', padding: '0.16rem 0.48rem', textDecoration: 'line-through' }}>~Strike~</button>
                <button type="button" onClick={() => insertToken('\n')} title="Insert line break" className="btn btn-secondary btn-sm" style={{ fontSize: '0.7rem', padding: '0.16rem 0.48rem' }}>↵ Line</button>
              </div>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)' }}>
                {activeTemplate.length} template chars
              </span>
            </div>

            <textarea
              ref={textareaRef}
              rows={8}
              value={activeTemplate}
              onChange={(e) => updateConfig(prev => ({
                ...prev,
                message_templates: { ...(prev.message_templates || {}), [activeTemplateKey]: e.target.value }
              }))}
              className="form-input"
              style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.8rem', lineHeight: 1.55 }}
            />

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
              {PFA_TOKEN_CHIPS.map(v => (
                <button
                  key={v.token}
                  type="button"
                  onClick={() => insertToken(v.token)}
                  title={`Insert ${v.token}`}
                  style={{
                    fontSize: '0.69rem', padding: '0.18rem 0.48rem', borderRadius: 6,
                    border: '1px solid var(--border-subtle)', background: 'var(--bg-primary)',
                    color: '#8b5cf6', fontWeight: 700, cursor: 'pointer'
                  }}
                >
                  + {v.label}
                </button>
              ))}
            </div>

            {templateWarnings.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {templateWarnings.map((w, idx) => (
                  <div key={idx} style={{
                    display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.71rem', fontWeight: 600,
                    padding: '0.35rem 0.6rem', borderRadius: 7,
                    background: w.level === 'warn' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(59, 130, 246, 0.08)',
                    border: `1px solid ${w.level === 'warn' ? 'rgba(245, 158, 11, 0.32)' : 'rgba(59, 130, 246, 0.25)'}`,
                    color: w.level === 'warn' ? '#d97706' : '#3b82f6'
                  }}>
                    <AlertCircle size={13} style={{ flexShrink: 0 }} />
                    <span>{w.text}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Expandable {upi_section} & {outstanding_section}/{items_list} Customizers */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(235px, 1fr))', gap: '0.6rem', paddingTop: 4 }}>
              <div style={{ padding: '0.6rem 0.75rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setShowUpiDrawer(v => !v)}
                  style={{ background: 'none', border: 'none', padding: 0, width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, color: 'var(--text-primary)', fontWeight: 800, fontSize: '0.76rem', cursor: 'pointer' }}
                >
                  <span>💳 UPI Section ({'{upi_section}'})</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '1px 6px', borderRadius: 999, background: 'rgba(16,185,129,0.12)', color: '#10b981' }}>{upiDrawerSummary}</span>
                    {showUpiDrawer ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </span>
                </button>
                {showUpiDrawer && (
                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.74rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={extra.include_upi !== false} onChange={(e) => updateExtra({ include_upi: e.target.checked })} />
                      <span>Include UPI Pay Link</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={extra.hide_upi_if_paid_full !== false} onChange={(e) => updateExtra({ hide_upi_if_paid_full: e.target.checked })} />
                      <span>Hide UPI Link on Paid Full Cash Bills</span>
                    </label>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {[
                        { id: 'BILL_AMOUNT', label: 'Bill Total' },
                        { id: 'DUE_AMOUNT', label: 'Dues Only' },
                        { id: 'AUTO', label: 'Auto (Due if Credit)' }
                      ].map(m => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateExtra({ upi_mode: m.id })}
                          style={{
                            padding: '2px 7px', borderRadius: 5, fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer',
                            border: `1px solid ${extra.upi_mode === m.id ? '#10b981' : 'var(--border-subtle)'}`,
                            background: extra.upi_mode === m.id ? '#10b981' : 'var(--bg-secondary)',
                            color: extra.upi_mode === m.id ? '#fff' : 'var(--text-secondary)'
                          }}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={extra.upi_id || ''}
                      onChange={(e) => updateExtra({ upi_id: e.target.value })}
                      placeholder={headerPrev.upiVpa ? `Shop default: ${headerPrev.upiVpa}` : 'Custom VPA e.g. krushi@okaxis'}
                      className="form-input"
                      style={{ fontSize: '0.74rem', padding: '0.32rem 0.5rem' }}
                    />
                    <textarea
                      rows={2}
                      value={extra.upi_template || ''}
                      onChange={(e) => updateExtra({ upi_template: e.target.value })}
                      placeholder="Custom UPI text using tokens below…"
                      className="form-input"
                      style={{ fontSize: '0.72rem', fontFamily: 'monospace' }}
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {PFA_UPI_CHIPS.map(c => (
                        <button key={c.token} type="button" onClick={() => insertSnippetToken('upi_template', c.token)} style={{ fontSize: '0.64rem', padding: '1px 5px', borderRadius: 5, border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: '#10b981', fontWeight: 700, cursor: 'pointer' }}>
                          + {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ padding: '0.6rem 0.75rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setShowDueDrawer(v => !v)}
                  style={{ background: 'none', border: 'none', padding: 0, width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, color: 'var(--text-primary)', fontWeight: 800, fontSize: '0.76rem', cursor: 'pointer' }}
                >
                  <span>⚖️ Dues, Items &amp; Ledger PDF</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '1px 6px', borderRadius: 999, background: 'rgba(139,92,246,0.12)', color: '#8b5cf6' }}>{dueDrawerSummary}</span>
                    {showDueDrawer ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </span>
                </button>
                {showDueDrawer && (
                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.74rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={extra.include_outstanding !== false} onChange={(e) => updateExtra({ include_outstanding: e.target.checked })} />
                      <span>Include Outstanding Section</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input type="checkbox" checked={extra.include_ledger_pdf !== false} onChange={(e) => updateExtra({ include_ledger_pdf: e.target.checked })} />
                      <span>Enable Detailed Ledger PDF Link</span>
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 700 }}>Items List:</span>
                      {[
                        { id: 'DETAILED', label: 'Detailed (Qty = ₹Amt)' },
                        { id: 'COMPACT', label: 'Compact (Names)' }
                      ].map(itFmt => (
                        <button
                          key={itFmt.id}
                          type="button"
                          onClick={() => updateExtra({ items_format: itFmt.id })}
                          style={{
                            padding: '2px 7px', borderRadius: 5, fontSize: '0.67rem', fontWeight: 700, cursor: 'pointer',
                            border: `1px solid ${(extra.items_format || 'DETAILED') === itFmt.id ? '#8b5cf6' : 'var(--border-subtle)'}`,
                            background: (extra.items_format || 'DETAILED') === itFmt.id ? '#8b5cf6' : 'var(--bg-secondary)',
                            color: (extra.items_format || 'DETAILED') === itFmt.id ? '#fff' : 'var(--text-secondary)'
                          }}
                        >
                          {itFmt.label}
                        </button>
                      ))}
                      <select
                        value={extra.items_max_lines || 6}
                        onChange={(e) => updateExtra({ items_max_lines: Number(e.target.value) })}
                        style={{ fontSize: '0.68rem', padding: '1px 4px', borderRadius: 5, border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                        title="Max item lines shown in WhatsApp caption"
                      >
                        <option value={4}>Max 4</option>
                        <option value={6}>Max 6</option>
                        <option value={10}>Max 10</option>
                        <option value={15}>Max 15</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      value={extra.outstanding_template || ''}
                      onChange={(e) => updateExtra({ outstanding_template: e.target.value })}
                      placeholder="Custom snippet using {outstanding_balance}…"
                      className="form-input"
                      style={{ fontSize: '0.72rem', fontFamily: 'monospace' }}
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {PFA_DUE_CHIPS.map(c => (
                        <button key={c.token} type="button" onClick={() => insertSnippetToken('outstanding_template', c.token)} style={{ fontSize: '0.64rem', padding: '1px 5px', borderRadius: 5, border: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)', color: '#8b5cf6', fontWeight: 700, cursor: 'pointer' }}>
                          + {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 3. HD Invoice Photo Overlays & Promotional AdSense Banner */}
          {extra.send_mode !== 'TEXT_ONLY' && extra.send_mode !== 'PDF_ONLY' && (
            <div id="pfa-section-overlays" className="content-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.92rem' }}>
                  <ImageIcon size={16} color="#3b82f6" />
                  <span>3. HD Bill Photo Overlays &amp; Ad Banner</span>
                </div>
                <button type="button" onClick={fetchPreviewImage} disabled={previewImgLoading} className="btn btn-secondary btn-sm" style={{ fontSize: '0.72rem' }}>
                  <Eye size={12} /> {previewImgLoading ? 'Rendering…' : 'Refresh Photo Preview'}
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.77rem', fontWeight: 600 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={extra.image_header_enabled !== false} onChange={(e) => updateExtra({ image_header_enabled: e.target.checked })} />
                  <span>Top Header Banner (from Report Header)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={extra.show_upi_qr !== false} onChange={(e) => updateExtra({ show_upi_qr: e.target.checked })} />
                  <span>📲 Scannable UPI QR</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={extra.show_status_stamp !== false} onChange={(e) => updateExtra({ show_status_stamp: e.target.checked })} />
                  <span>🏷️ PAID / CREDIT DUE Stamp</span>
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.6rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                    Photo Footer Greeting (Marathi / Hindi / EN)
                  </label>
                  <input
                    type="text"
                    value={extra.image_footer_greeting || ''}
                    onChange={(e) => updateExtra({ image_footer_greeting: e.target.value })}
                    placeholder="🙏 आमच्या दुकानाला भेट दिल्याबद्दल धन्यवाद!"
                    className="form-input"
                    style={{ fontSize: '0.76rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 3 }}>
                    Photo Bottom Return / Safety Note
                  </label>
                  <input
                    type="text"
                    value={extra.image_footer_note || ''}
                    onChange={(e) => updateExtra({ image_footer_note: e.target.value })}
                    placeholder="टीप: खते व बियाणे पक्के बिल तपासून घ्या."
                    className="form-input"
                    style={{ fontSize: '0.76rem' }}
                  />
                </div>
              </div>

              {/* Promo Advertisement Banner Source */}
              <div style={{ padding: '0.65rem 0.75rem', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.76rem', fontWeight: 800 }}>📢 Promo / Advisory Banner Below Bill</span>
                  {onOpenAdsense ? (
                    <button type="button" onClick={onOpenAdsense} className="btn btn-secondary btn-sm" style={{ fontSize: '0.68rem' }}>
                      <Megaphone size={11} /> Manage AdSense Queue
                    </button>
                  ) : (
                    <button type="button" onClick={() => navigate('/crm?tab=adsense')} className="btn btn-secondary btn-sm" style={{ fontSize: '0.68rem' }}>
                      <Megaphone size={11} /> AdSense Studio
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  {[
                    { id: 'ADSENSE', label: '⚡ AdSense Daily Rotation' },
                    { id: 'CUSTOM', label: '🖼️ Custom Fixed Banner' },
                    { id: 'NONE', label: '🚫 No Banner' }
                  ].map(bm => {
                    const active = (extra.promo_banner_mode || 'ADSENSE') === bm.id;
                    return (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => updateExtra({ promo_banner_mode: bm.id })}
                        style={{
                          padding: '0.28rem 0.65rem', borderRadius: 6, fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer',
                          border: `1px solid ${active ? '#8b5cf6' : 'var(--border-subtle)'}`,
                          background: active ? 'rgba(139,92,246,0.16)' : 'var(--bg-secondary)',
                          color: active ? '#8b5cf6' : 'var(--text-secondary)'
                        }}
                      >
                        {bm.label}
                      </button>
                    );
                  })}

                  <label style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '0.28rem 0.65rem', borderRadius: 6, fontSize: '0.71rem', fontWeight: 700,
                    border: '1px dashed #8b5cf6', color: '#8b5cf6', cursor: 'pointer'
                  }}>
                    <UploadCloud size={13} />
                    <span>{uploadingBanner ? 'Uploading…' : 'Upload Banner'}</span>
                    <input type="file" accept="image/*" onChange={handleUploadBanner} style={{ display: 'none' }} />
                  </label>

                  {extra.promo_banner_url && (
                    <img src={extra.promo_banner_url} alt="PFA banner" style={{ height: 28, maxWidth: 110, borderRadius: 4, objectFit: 'cover', border: '1px solid #8b5cf6' }} />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT PANE: Sticky Live WhatsApp + Real PFA Bill Preview */}
        <div id="pfa-section-simulator" style={{ position: 'sticky', top: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div className="content-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>📱 Live PFA WhatsApp Simulator</span>
              {previewMeta.vouchers?.length > 0 && (
                <select
                  value={selectedPreviewId}
                  onChange={(e) => setSelectedPreviewId(e.target.value)}
                  className="form-input"
                  style={{ fontSize: '0.73rem', padding: '0.26rem 0.45rem', maxWidth: 225 }}
                  title="Select real synced PFA voucher to preview"
                >
                  {previewMeta.vouchers.map(v => (
                    <option key={v.id} value={v.id}>{v.vchNo} — {v.partyName} (₹{v.totalAmt})</option>
                  ))}
                </select>
              )}
            </div>

            {/* Authentic WhatsApp Bubble */}
            <div style={{
              borderRadius: '0.9rem', padding: '0.85rem',
              background: '#0b141a', border: '1px solid rgba(255,255,255,0.08)', color: '#e9edef'
            }}>
              <div style={{ fontSize: '0.7rem', color: '#8696a0', marginBottom: '0.5rem', display: 'flex', justifyContent: 'space-between' }}>
                <span>{selectedVoucher?.partyName || 'Farmer Preview'} • {selectedVoucher?.vchNo || 'SALEF-05970'}</span>
                <span>{extra.send_mode}</span>
              </div>

              <div style={{
                background: '#005c4b', borderRadius: '0.75rem 0.2rem 0.75rem 0.75rem',
                padding: '0.7rem', fontSize: '0.79rem', whiteSpace: 'pre-wrap', lineHeight: 1.5,
                boxShadow: '0 2px 8px rgba(0,0,0,0.35)'
              }}>
                {/* Real HD Image Preview */}
                {(extra.send_mode === 'IMAGE_ONLY' || extra.send_mode === 'IMAGE_AND_PDF') && (
                  <div style={{ marginBottom: '0.55rem', borderRadius: '0.45rem', overflow: 'hidden', background: '#0f172a', position: 'relative' }}>
                    {previewImgLoading ? (
                      <div style={{ padding: '1.25rem', textAlign: 'center', fontSize: '0.73rem', color: '#cbd5e1' }}>
                        ⏳ Rendering HD Bill Photo ({selectedVoucher?.vchNo || 'PFA Bill'})…
                      </div>
                    ) : previewImgUrl ? (
                      <>
                        <img
                          src={previewImgUrl}
                          alt="PFA HD Bill Preview"
                          onClick={() => window.open(previewImgUrl, '_blank')}
                          style={{ width: '100%', maxHeight: 330, objectFit: 'contain', display: 'block', cursor: 'zoom-in', background: '#fff' }}
                        />
                        <button
                          type="button"
                          onClick={fetchPreviewImage}
                          style={{
                            position: 'absolute', top: 6, right: 6, background: 'rgba(0,0,0,0.68)', color: '#fff',
                            border: '1px solid rgba(255,255,255,0.28)', borderRadius: 4, fontSize: '0.65rem', padding: '2px 6px', cursor: 'pointer'
                          }}
                        >
                          🔄 Refresh
                        </button>
                      </>
                    ) : (
                      <div style={{ padding: '0.8rem', fontSize: '0.72rem', color: '#cbd5e1', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>{previewImgMeta?.isMultiPage ? `📄 Multi-page (${previewImgMeta.pageCount}p) sent as PDF` : 'HD Photo Slip Ready'}</span>
                        <button type="button" onClick={fetchPreviewImage} style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: 4, border: 'none', background: '#10b981', color: '#fff', cursor: 'pointer' }}>
                          Render Photo
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* PDF Document Chip */}
                {(extra.send_mode === 'PDF_ONLY' || extra.send_mode === 'IMAGE_AND_PDF') && (
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '0.42rem 0.6rem', marginBottom: '0.5rem', borderRadius: '0.45rem',
                    background: 'rgba(0,0,0,0.24)', fontSize: '0.72rem'
                  }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                      <FileText size={13} color="#a78bfa" />
                      <span>{selectedVoucher?.vchNo || 'SALEF-05970'}.pdf</span>
                    </span>
                    <span style={{ fontSize: '0.65rem', color: '#cbd5e1' }}>
                      {extra.send_mode === 'IMAGE_AND_PDF' ? 'Also Attached' : 'Branded PDF'}
                    </span>
                  </div>
                )}

                <div>
                  {previewLoading && !livePreviewText
                    ? 'Rendering live message…'
                    : renderWhatsAppFormattedText(livePreviewText || activeTemplate)}
                </div>

                {(livePreviewMeta?.upiReason || livePreviewMeta?.outstandingReason) && (
                  <div style={{ marginTop: '0.45rem', display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {livePreviewMeta.upiReason && /\{upi_section\}|\{upi_pay_link\}/.test(activeTemplate) && (
                      <span style={{ fontSize: '0.63rem', padding: '1px 6px', borderRadius: 999, background: 'rgba(255,255,255,0.12)', color: '#fde68a' }}>
                        ℹ {livePreviewMeta.upiReason}
                      </span>
                    )}
                    {livePreviewMeta.outstandingReason && /\{outstanding_section\}/.test(activeTemplate) && (
                      <span style={{ fontSize: '0.63rem', padding: '1px 6px', borderRadius: 999, background: 'rgba(255,255,255,0.12)', color: '#a7f3d0' }}>
                        ℹ {livePreviewMeta.outstandingReason}
                      </span>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginTop: '0.4rem', fontSize: '0.65rem', color: '#cbd5e1' }}>
                  <span>
                    {(livePreviewText || activeTemplate).length} chars
                    {(livePreviewText || activeTemplate).length > 700 ? ' • Long caption (WhatsApp "Read more")' : ''}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    <CheckCheck size={13} color="#53bdeb" />
                  </span>
                </div>
              </div>
            </div>

            {/* 1-Click Send Test */}
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <input
                type="text"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="10-digit WhatsApp for live test…"
                className="form-input"
                style={{ flex: 1, fontSize: '0.78rem' }}
              />
              <button type="button" onClick={handleTestSend} disabled={sendingTest} className="btn btn-primary btn-sm">
                <Send size={13} /> {sendingTest ? 'Sending…' : 'Send Test'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Standalone Sticky Save Bar when modified (embedded mode uses PfaAutoSharePanel's own bar) */}
      {!embedded && isDirty && (
        <div style={{
          position: 'sticky', bottom: '0.75rem', zIndex: 25,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem',
          padding: '0.75rem 1.1rem', borderRadius: '0.75rem',
          background: 'var(--bg-secondary)', border: '1px solid rgba(16,185,129,0.55)',
          boxShadow: '0 10px 28px rgba(0,0,0,0.3)'
        }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#f59e0b' }}>
            Unsaved changes in PFA Message &amp; Invoice Customizer
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" onClick={handleDiscard} className="btn btn-secondary btn-sm">
              <RotateCcw size={13} /> Discard
            </button>
            <button type="button" onClick={handleSave} disabled={saving} className="btn btn-primary btn-sm">
              <Save size={13} /> {saving ? 'Saving…' : 'Save Settings'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

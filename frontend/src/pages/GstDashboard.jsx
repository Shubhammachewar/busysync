import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Download, Search, Calendar, ShieldCheck, AlertTriangle,
  CheckCircle2, Building2, TrendingUp, ShoppingCart, ArrowRight,
  ChevronDown, ChevronUp, RefreshCw, Printer, PieChart, FileSpreadsheet, FileCode, X, Landmark, Percent,
  Copy, ClipboardCheck, UploadCloud, FileUp, FileCheck, Send
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';

/* ── Number & Date Formatters ───────────────────────────────────────────────── */
const fmtCurr = v => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(v || 0);
const fmtCurrNoDec = v => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v || 0);
const fmtQty = v => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v || 0);
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const MONTH_NAMES = [
  { value: '04', label: 'April' },
  { value: '05', label: 'May' },
  { value: '06', label: 'June' },
  { value: '07', label: 'July' },
  { value: '08', label: 'August' },
  { value: '09', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
  { value: '01', label: 'January' },
  { value: '02', label: 'February' },
  { value: '03', label: 'March' },
];

const GstDashboard = () => {
  const { selectedCompany } = useAuth();
  const companyKey = selectedCompany?.id || selectedCompany?.companyCode || '';

  // Navigation & Filter State
  const [activeTab, setActiveTab] = useState('summary'); // 'summary' | 'gstr1' | 'hsn' | 'gstr3b' | 'audit' | 'exports'
  const [gstr1SubTab, setGstr1SubTab] = useState('b2b'); // 'b2b' | 'b2cl' | 'b2cs' | 'cdnr' | 'nil' | 'doc'
  const [summaryCopied, setSummaryCopied] = useState(false);

  const [periodType, setPeriodType] = useState('month'); // 'month' | 'quarter' | 'custom'
  const [selectedYear, setSelectedYear] = useState('2026');
  const [selectedMonth, setSelectedMonth] = useState('09');
  const [selectedQuarter, setSelectedQuarter] = useState('Q2');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Search & Filtering within tables
  const [b2bSearch, setB2bSearch] = useState('');
  const [hsnSearch, setHsnSearch] = useState('');
  const [auditSeverity, setAuditSeverity] = useState('ALL');
  const [auditType, setAuditType] = useState('ALL');

  // Expanded Invoice in B2B
  const [expandedInvoiceId, setExpandedInvoiceId] = useState(null);

  // GSTR-2B Inward Purchase Reconciler State
  const [gstr2bData, setGstr2bData] = useState(null);
  const [gstr2bLoading, setGstr2bLoading] = useState(false);
  const [gstr2bFilter, setGstr2bFilter] = useState('ALL'); // 'ALL' | 'MATCHED' | 'MISSING_IN_2B' | 'TAX_MISMATCH' | 'MISSING_IN_BUSY'
  const [gstr2bSearch, setGstr2bSearch] = useState('');
  const [reminderModal, setReminderModal] = useState(null);
  const [reminderSending, setReminderSending] = useState(false);
  const [reminderSentStatus, setReminderSentStatus] = useState({});

  // Data & Loading State
  const [_exportLoading, _setExportLoading] = useState(false);

  // Fetch GST Summary Data from Backend
  const { data, isLoading: loading, error: queryError, refetch } = useQuery({
    queryKey: ['gst', 'summary', companyKey, periodType, selectedYear, selectedMonth, selectedQuarter, customStart, customEnd],
    queryFn: async () => {
      const host = window.location.hostname || 'localhost';
      const params = new URLSearchParams();
      if (companyKey) params.append('companyId', companyKey);

      if (periodType === 'month') {
        params.append('month', `${selectedYear}-${selectedMonth}`);
      } else if (periodType === 'quarter') {
        params.append('quarter', selectedQuarter);
      } else if (periodType === 'custom' && customStart && customEnd) {
        params.append('startDate', customStart);
        params.append('endDate', customEnd);
      } else {
        params.append('month', `${selectedYear}-${selectedMonth}`);
      }

      const res = await fetch(`/api/gst/summary?${params.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) {
        return json.data;
      } else {
        throw new Error(json.error || 'Failed to load GST summary.');
      }
    },
    refetchInterval: 60000,
  });

  const error = queryError ? queryError.message : null;

  // Export Handlers
  const handleDownloadJson = () => {
    const host = window.location.hostname || 'localhost';
    const params = new URLSearchParams();
    if (periodType === 'month') params.append('month', `${selectedYear}-${selectedMonth}`);
    else if (periodType === 'quarter') params.append('quarter', selectedQuarter);
    else if (customStart && customEnd) { params.append('startDate', customStart); params.append('endDate', customEnd); }
    window.open(`/api/gst/export/json?${params.toString()}`, '_blank');
  };

  const handleDownloadExcel = () => {
    const host = window.location.hostname || 'localhost';
    const params = new URLSearchParams();
    if (periodType === 'month') params.append('month', `${selectedYear}-${selectedMonth}`);
    else if (periodType === 'quarter') params.append('quarter', selectedQuarter);
    else if (customStart && customEnd) { params.append('startDate', customStart); params.append('endDate', customEnd); }
    window.open(`/api/gst/export/excel?${params.toString()}`, '_blank');
  };

  // Copy Full Executive GST Summary for CA / WhatsApp
  const handleCopySummary = () => {
    if (!data) return;
    const gs = data.gstSummary;
    const m = data.metrics || {};
    const text = `*GST Return Filing Summary (${data.period?.label || 'Period'})*
Shop: ${shop.name || 'Our Company'}
GSTIN: ${shop.gstin || 'Not Provided'}${shop.stateName ? ` | State: ${shop.stateName} (${shop.stateCode || ''})` : ''}
Return Period: ${data.period?.filingMonth || '—'}

*1. Outward Supplies (GSTR-1 / GSTR-3B Table 3.1)*
- B2B Invoices (4A, 4B): ${gs?.outward?.b2b?.count || 0} Bills (${gs?.outward?.b2b?.partiesCount || 0} Parties) | Taxable: ${fmtCurr(gs?.outward?.b2b?.taxable)} | Tax: ${fmtCurr(gs?.outward?.b2b?.tax)} | Total: ${fmtCurr(gs?.outward?.b2b?.total)}
- B2C Large (5A): ${gs?.outward?.b2cl?.count || 0} Bills | Taxable: ${fmtCurr(gs?.outward?.b2cl?.taxable)} | Tax: ${fmtCurr(gs?.outward?.b2cl?.tax)}
- B2C Small (7): ${gs?.outward?.b2cs?.count || 0} Bills | Taxable: ${fmtCurr(gs?.outward?.b2cs?.taxable)} | Tax: ${fmtCurr(gs?.outward?.b2cs?.tax)} | Total: ${fmtCurr(gs?.outward?.b2cs?.total)}
- Nil Rated / Exempt (8): ${fmtCurr(gs?.outward?.nil?.totalNil)}
*TOTAL OUTWARD (3.1):* Taxable: ${fmtCurr(gs?.outward?.total?.taxable)} | Total Output Tax: ${fmtCurr(gs?.outward?.total?.tax)} (CGST: ${fmtCurr(gs?.outward?.total?.cgst)}, SGST: ${fmtCurr(gs?.outward?.total?.sgst)}, IGST: ${fmtCurr(gs?.outward?.total?.igst)})

*2. Inward Supplies & Eligible ITC (GSTR-3B Table 4)*
- Purchases: ${gs?.inward?.itcAvailable?.count || 0} Bills | Taxable: ${fmtCurr(gs?.inward?.itcAvailable?.taxable)} | Eligible ITC: ${fmtCurr(gs?.inward?.itcAvailable?.tax)}
*NET ELIGIBLE ITC (4C):* ${fmtCurr(gs?.inward?.netItc?.tax)} (CGST: ${fmtCurr(gs?.inward?.netItc?.cgst)}, SGST: ${fmtCurr(gs?.inward?.netItc?.sgst)}, IGST: ${fmtCurr(gs?.inward?.netItc?.igst)})

*3. Net Tax Liability / Cash Settlement (Table 6.1)*
- Total Output Tax: ${fmtCurr(m.totalOutwardTax)}
- Less Eligible ITC: ${fmtCurr(m.totalEligibleItc)}
*NET CASH PAYABLE:* ${fmtCurr(m.netTaxPayable)}
${m.excessItcBalance > 0 ? `*EXCESS ITC CARRY FORWARD:* ${fmtCurr(m.excessItcBalance)}\n` : ''}
*Audit Compliance Score:* ${m.auditScore || 100}% (${data.audit?.totalIssues || 0} issues scanned)
Generated via BusySync GST Intelligence Engine.`;
    navigator.clipboard.writeText(text);
    setSummaryCopied(true);
    setTimeout(() => setSummaryCopied(false), 3000);
  };

  // ─── GSTR-2B Handlers ────────────────────────────────────────────────────────
  
  // Load Sample GSTR-2B Data for 1-Click Preview
  const handleLoadSampleGstr2b = async () => {
    setGstr2bLoading(true);
    try {
      const host = window.location.hostname || 'localhost';
      const params = new URLSearchParams();
      if (periodType === 'month') params.append('month', `${selectedYear}-${selectedMonth}`);
      else if (periodType === 'quarter') params.append('quarter', selectedQuarter);
      else if (customStart && customEnd) { params.append('startDate', customStart); params.append('endDate', customEnd); }
      else params.append('month', `${selectedYear}-${selectedMonth}`);

      const res = await fetch(`/api/gst/gstr2b/sample?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setGstr2bData(json.data);
      } else {
        toast.error(json.error || 'Failed to load sample GSTR-2B');
      }
    } catch (e) {
      toast.error(e.message || 'Error connecting to server');
    } finally {
      setGstr2bLoading(false);
    }
  };

  // Upload Real GSTR-2B .json or .xlsx File
  const handleGstr2bFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setGstr2bLoading(true);
    try {
      const host = window.location.hostname || 'localhost';
      const formData = new FormData();
      formData.append('file', file);
      if (periodType === 'month') formData.append('month', `${selectedYear}-${selectedMonth}`);
      else if (periodType === 'quarter') formData.append('quarter', selectedQuarter);
      else if (customStart && customEnd) { formData.append('startDate', customStart); formData.append('endDate', customEnd); }

      const res = await fetch(`/api/gst/gstr2b/upload`, {
        method: 'POST',
        body: formData
      });
      const json = await res.json();
      if (json.success) {
        setGstr2bData(json.data);
      } else {
        toast.error(json.error || 'Failed to parse GSTR-2B file');
      }
    } catch (err) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setGstr2bLoading(false);
    }
  };

  // Send WhatsApp Statutory Filing Reminder to Supplier
  const handleSendReminder = async (row) => {
    if (!row.supplierMobile) {
      toast.error('Supplier mobile number is missing. Please update account master in BUSY.');
      return;
    }

    setReminderSending(true);
    try {
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`/api/gst/gstr2b/send-reminder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierName: row.supplierName,
          supplierGstin: row.supplierGstin,
          invoiceNo: row.invoiceNo,
          invoiceDate: row.invoiceDate,
          invoiceValue: row.bookValue,
          taxAmount: row.bookTax,
          mobileNo: row.supplierMobile
        })
      });
      const json = await res.json();
      if (json.success) {
        setReminderSentStatus(prev => ({ ...prev, [row.id]: true }));
        setReminderModal(null);
      } else {
        toast.error(json.error || 'Failed to dispatch WhatsApp reminder');
      }
    } catch (e) {
      toast.error(e.message || 'Error dispatching reminder');
    } finally {
      setReminderSending(false);
    }
  };

  // Export Reconciliation Excel Report for CA
  const handleExportReconExcel = async () => {
    if (!gstr2bData) return;
    try {
      const host = window.location.hostname || 'localhost';
      const res = await fetch(`/api/gst/gstr2b/export-excel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(gstr2bData)
      });
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `GSTR2B_Reconciliation_${data?.period?.label || 'report'}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch  {
      toast.error('Failed to export reconciliation Excel');
    }
  };

  // Filtered GSTR-2B Invoices
  const filteredGstr2bRows = useMemo(() => {
    if (!gstr2bData?.rows) return [];
    return gstr2bData.rows.filter(r => {
      const matchFilter = gstr2bFilter === 'ALL' || r.status === gstr2bFilter;
      if (!matchFilter) return false;
      if (!gstr2bSearch.trim()) return true;
      const q = gstr2bSearch.toLowerCase();
      return (
        (r.supplierName && r.supplierName.toLowerCase().includes(q)) ||
        (r.supplierGstin && r.supplierGstin.toLowerCase().includes(q)) ||
        (r.invoiceNo && String(r.invoiceNo).toLowerCase().includes(q))
      );
    });
  }, [gstr2bData, gstr2bFilter, gstr2bSearch]);

  // Filtered B2B
  const filteredB2b = useMemo(() => {
    if (!data?.gstr1?.b2b) return [];
    if (!b2bSearch.trim()) return data.gstr1.b2b;
    const q = b2bSearch.toLowerCase();
    return data.gstr1.b2b.filter(p => 
      p.recipientGstin.toLowerCase().includes(q) ||
      p.recipientName.toLowerCase().includes(q) ||
      p.invoices.some(i => String(i.vchNo).toLowerCase().includes(q))
    );
  }, [data, b2bSearch]);

  // Filtered HSN
  const filteredHsn = useMemo(() => {
    if (!data?.hsnSummary) return [];
    if (!hsnSearch.trim()) return data.hsnSummary;
    const q = hsnSearch.toLowerCase();
    return data.hsnSummary.filter(h =>
      h.hsnCode.toLowerCase().includes(q) ||
      (h.description && h.description.toLowerCase().includes(q))
    );
  }, [data, hsnSearch]);

  // Filtered Audit Issues
  const filteredAuditIssues = useMemo(() => {
    if (!data?.audit?.issues) return [];
    return data.audit.issues.filter(iss => {
      const matchSev = auditSeverity === 'ALL' || iss.severity === auditSeverity;
      const matchType = auditType === 'ALL' || iss.type === auditType;
      return matchSev && matchType;
    });
  }, [data, auditSeverity, auditType]);

  const metrics = data?.metrics || {};
  const shop = data?.shopProfile || {};
  const gstr1 = data?.gstr1 || {};
  const gstr3b = data?.gstr3b || {};

  return (
    <div className="page-wrapper animate-fade-in" style={{ paddingBottom: '4rem' }}>
      
      {/* ─── HEADER & CONTROL BAR ────────────────────────────────────────────── */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1.25rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'linear-gradient(135deg, #4f46e5 0%, #3b82f6 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)' }}>
              <Landmark size={20} />
            </div>
            <div>
              <h1 className="page-title" style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                GST Compliance Suite & GSTR Assistant
                <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '20px', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
                  GSTR-1 • GSTR-3B • HSN
                </span>
              </h1>
              <p className="page-subtitle" style={{ margin: '2px 0 0 0', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                {shop.name || 'Company GST Dashboard'}{shop.gstin ? <> • GSTIN: <strong style={{ color: 'var(--text-primary)', letterSpacing: '0.5px' }}>{shop.gstin}</strong></> : null}{shop.stateName ? ` (${shop.stateName})` : ''}
              </p>
            </div>
          </div>
        </div>

        {/* Global Export & Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button 
            className="btn btn-secondary" 
            onClick={handleDownloadJson}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', borderColor: '#4f46e5', color: '#6366f1' }}
          >
            <FileCode size={14} />
            GSTR-1 JSON
          </button>
          <button 
            className="btn btn-primary" 
            onClick={handleDownloadExcel}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)' }}
          >
            <FileSpreadsheet size={14} />
            CA Audit Excel
          </button>
        </div>
      </div>

      {/* ─── PERIOD FILTER BAR ──────────────────────────────────────────────── */}
      <div className="content-card" style={{ padding: '0.85rem 1.25rem', marginTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '0.85rem', fontWeight: 600 }}>
            <Calendar size={15} color="#3b82f6" />
            Filing Period:
          </div>

          <div style={{ display: 'inline-flex', padding: '3px', background: 'var(--bg-tertiary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <button 
              className={`btn btn-sm ${periodType === 'month' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setPeriodType('month')}
              style={{ fontSize: '0.8rem', padding: '4px 10px', height: 'auto' }}
            >
              Monthly
            </button>
            <button 
              className={`btn btn-sm ${periodType === 'quarter' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setPeriodType('quarter')}
              style={{ fontSize: '0.8rem', padding: '4px 10px', height: 'auto' }}
            >
              Quarterly
            </button>
            <button 
              className={`btn btn-sm ${periodType === 'custom' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setPeriodType('custom')}
              style={{ fontSize: '0.8rem', padding: '4px 10px', height: 'auto' }}
            >
              Custom
            </button>
          </div>

          {/* Conditional Selectors */}
          {periodType === 'month' && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <select 
                className="form-control" 
                value={selectedMonth} 
                onChange={e => setSelectedMonth(e.target.value)}
                style={{ height: '34px', fontSize: '0.85rem', padding: '0 8px', minWidth: '130px' }}
              >
                {MONTH_NAMES.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
              <select 
                className="form-control" 
                value={selectedYear} 
                onChange={e => setSelectedYear(e.target.value)}
                style={{ height: '34px', fontSize: '0.85rem', padding: '0 8px', minWidth: '90px' }}
              >
                <option value="2026">2026</option>
                <option value="2025">2025</option>
              </select>
            </div>
          )}

          {periodType === 'quarter' && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <select 
                className="form-control" 
                value={selectedQuarter} 
                onChange={e => setSelectedQuarter(e.target.value)}
                style={{ height: '34px', fontSize: '0.85rem', padding: '0 8px', minWidth: '160px' }}
              >
                <option value="Q1">Q1 (Apr - Jun)</option>
                <option value="Q2">Q2 (Jul - Sep)</option>
                <option value="Q3">Q3 (Oct - Dec)</option>
                <option value="Q4">Q4 (Jan - Mar)</option>
              </select>
              <select 
                className="form-control" 
                value={selectedYear} 
                onChange={e => setSelectedYear(e.target.value)}
                style={{ height: '34px', fontSize: '0.85rem', padding: '0 8px' }}
              >
                <option value="2026">2026</option>
                <option value="2025">2025</option>
              </select>
            </div>
          )}

          {periodType === 'custom' && (
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input 
                type="date" 
                className="form-control" 
                value={customStart} 
                onChange={e => setCustomStart(e.target.value)}
                style={{ height: '34px', fontSize: '0.8rem', padding: '0 6px' }}
              />
              <span style={{ color: 'var(--text-tertiary)' }}>to</span>
              <input 
                type="date" 
                className="form-control" 
                value={customEnd} 
                onChange={e => setCustomEnd(e.target.value)}
                style={{ height: '34px', fontSize: '0.8rem', padding: '0 6px' }}
              />
            </div>
          )}
        </div>

        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Active Period: <strong style={{ color: 'var(--text-primary)' }}>{data?.period?.label || 'Loading…'}</strong> (Return Period: <code style={{ color: '#3b82f6', fontWeight: 700 }}>{data?.period?.filingMonth || '—'}</code>)
        </div>
      </div>

      {/* ─── TOP KPI SUMMARY CARDS ─────────────────────────────────────────── */}
      <div className="page-grid" style={{ marginTop: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        
        {/* Outward Taxable Sales */}
        <div className="content-card" style={{ padding: '1.15rem', position: 'relative', overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Outward Supplies (Taxable)
            </span>
            <span style={{ padding: '4px 8px', borderRadius: '6px', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', fontSize: '0.7rem', fontWeight: 700 }}>
              GSTR-1 / 3B (3.1)
            </span>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '8px' }}>
            {fmtCurrNoDec(metrics.totalOutwardTaxable)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            Across <strong>{gstr1.docSummary?.invoices?.total || 0}</strong> invoices ({metrics.b2bCount || 0} B2B + {metrics.b2csCount || 0} B2CS rates)
          </div>
        </div>

        {/* Total Outward Tax Liability */}
        <div className="content-card" style={{ padding: '1.15rem', position: 'relative', overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Total Tax Liability
            </span>
            <span style={{ padding: '4px 8px', borderRadius: '6px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', fontSize: '0.7rem', fontWeight: 700 }}>
              Output Tax
            </span>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#ef4444', marginTop: '8px' }}>
            {fmtCurrNoDec(metrics.totalOutwardTax)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px', display: 'flex', gap: '8px' }}>
            <span>CGST: {fmtCurrNoDec(gstr3b.table31?.cgst)}</span>
            <span>SGST: {fmtCurrNoDec(gstr3b.table31?.sgst)}</span>
            <span>IGST: {fmtCurrNoDec(gstr3b.table31?.igst)}</span>
          </div>
        </div>

        {/* Eligible Input Tax Credit (ITC) */}
        <div className="content-card" style={{ padding: '1.15rem', position: 'relative', overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Eligible ITC (Purchases)
            </span>
            <span style={{ padding: '4px 8px', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', fontSize: '0.7rem', fontWeight: 700 }}>
              Table 4 ITC
            </span>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#10b981', marginTop: '8px' }}>
            {fmtCurrNoDec(metrics.totalEligibleItc)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px', display: 'flex', gap: '8px' }}>
            <span>CGST: {fmtCurrNoDec(gstr3b.table4?.cgst)}</span>
            <span>SGST: {fmtCurrNoDec(gstr3b.table4?.sgst)}</span>
            <span>IGST: {fmtCurrNoDec(gstr3b.table4?.igst)}</span>
          </div>
        </div>

        {/* Net Cash Liability / Carry Forward */}
        <div className="content-card" style={{ padding: '1.15rem', position: 'relative', overflow: 'hidden', borderLeft: metrics.netTaxPayable > 0 ? '4px solid #f59e0b' : '4px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              {metrics.netTaxPayable > 0 ? 'Net Cash Payable' : 'Excess ITC Carryover'}
            </span>
            <span style={{ padding: '4px 8px', borderRadius: '6px', background: metrics.netTaxPayable > 0 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(16, 185, 129, 0.1)', color: metrics.netTaxPayable > 0 ? '#f59e0b' : '#10b981', fontSize: '0.7rem', fontWeight: 700 }}>
              {metrics.netTaxPayable > 0 ? 'Challan Due' : 'Surplus Credit'}
            </span>
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: metrics.netTaxPayable > 0 ? '#f59e0b' : '#10b981', marginTop: '8px' }}>
            {metrics.netTaxPayable > 0 ? fmtCurrNoDec(metrics.netTaxPayable) : fmtCurrNoDec(metrics.excessItcBalance)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
            {metrics.netTaxPayable > 0 ? 'Output tax exceeds input credit' : 'Full input tax offsets output liability'}
          </div>
        </div>

        {/* Pre-Filing Audit Score */}
        <div className="content-card" style={{ padding: '1.15rem', position: 'relative', overflow: 'hidden', cursor: 'pointer' }} onClick={() => setActiveTab('audit')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
              Pre-Filing Audit Score
            </span>
            <ShieldCheck size={18} color={metrics.auditScore >= 90 ? '#10b981' : metrics.auditScore >= 75 ? '#f59e0b' : '#ef4444'} />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '8px' }}>
            <span style={{ fontSize: '1.6rem', fontWeight: 800, color: metrics.auditScore >= 90 ? '#10b981' : metrics.auditScore >= 75 ? '#f59e0b' : '#ef4444' }}>
              {metrics.auditScore || 100}%
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
              {data?.audit?.totalIssues || 0} issues detected
            </span>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#3b82f6', marginTop: '4px', textDecoration: 'underline' }}>
            Click to review discrepancies →
          </div>
        </div>

      </div>

      {/* ─── MAIN NAVIGATION TABS ──────────────────────────────────────────── */}
      <div style={{ display: 'flex', borderBottom: '2px solid var(--border-color)', marginTop: '1.75rem', gap: '8px', overflowX: 'auto' }}>
        {[
          { id: 'summary', label: '📊 GST Summary (Overview)', count: 'At-a-Glance' },
          { id: 'gstr1', label: '⚡ GSTR-1 Outward Summary', count: gstr1.b2b?.length ? `${gstr1.b2b.length} B2B` : null },
          { id: 'hsn', label: '📦 HSN/SAC Summary (Table 12)', count: data?.hsnSummary?.length },
          { id: 'gstr3b', label: '⚖️ GSTR-3B Liability vs ITC', count: null },
          { id: 'gstr2b', label: '📑 GSTR-2B Reconciler', badge: gstr2bData?.metrics?.missingIn2bCount ? `${gstr2bData.metrics.missingIn2bCount} At-Risk` : 'Match & Reconcile', badgeColor: gstr2bData?.metrics?.missingIn2bCount > 0 ? '#ef4444' : '#10b981' },
          { id: 'audit', label: '🔍 GST Audit & Error Checker', badge: data?.audit?.totalIssues ? `${data.audit.totalIssues}` : 'Clean', badgeColor: data?.audit?.criticalCount > 0 ? '#ef4444' : '#f59e0b' },
          { id: 'exports', label: '💾 Government & CA Exports', count: 'JSON / Excel' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '12px 18px',
              fontWeight: activeTab === tab.id ? 700 : 500,
              fontSize: '0.9rem',
              color: activeTab === tab.id ? 'var(--primary-color, #4f46e5)' : 'var(--text-secondary)',
              borderBottom: activeTab === tab.id ? '3px solid var(--primary-color, #4f46e5)' : '3px solid transparent',
              background: 'transparent',
              borderTop: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease'
            }}
          >
            {tab.label}
            {tab.count !== null && (
              <span style={{ fontSize: '0.75rem', padding: '1px 6px', borderRadius: '10px', background: 'var(--bg-tertiary)', color: 'var(--text-tertiary)' }}>
                {tab.count}
              </span>
            )}
            {tab.badge && (
              <span style={{ fontSize: '0.7rem', padding: '2px 7px', borderRadius: '10px', background: tab.badgeColor || '#3b82f6', color: '#fff', fontWeight: 700 }}>
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ─── TAB CONTENT ───────────────────────────────────────────────────── */}
      {loading ? (
        <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
          <RefreshCw className="animate-spin" size={32} style={{ margin: '0 auto 12px auto', color: '#4f46e5' }} />
          <p style={{ fontSize: '1rem', fontWeight: 600 }}>Calculating GST Returns & Cross-Referencing Vouchers…</p>
        </div>
      ) : error ? (
        <div className="content-card" style={{ padding: '2rem', marginTop: '1.5rem', textAlign: 'center', borderColor: '#ef4444' }}>
          <AlertTriangle size={36} color="#ef4444" style={{ margin: '0 auto 10px auto' }} />
          <h3 style={{ color: '#ef4444', margin: '0 0 8px 0' }}>Failed to Load GST Data</h3>
          <p style={{ color: 'var(--text-secondary)' }}>{error}</p>
          <button className="btn btn-primary" onClick={() => refetch()} style={{ marginTop: '12px' }}>Retry</button>
        </div>
      ) : (
        <div style={{ marginTop: '1.5rem' }}>

          {/* ═════════ TAB 0: EXECUTIVE GST SUMMARY (OVERVIEW) ═════════ */}
          {activeTab === 'summary' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              
              {/* Top Action Toolbar for GST Summary */}
              <div className="content-card" style={{ padding: '1rem 1.25rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span>📋 Return Filing Executive Summary</span>
                    <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', fontWeight: 600 }}>
                      GSTR-1 &amp; GSTR-3B Combined
                    </span>
                  </h3>
                  <p style={{ margin: '3px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                    Statutory consolidation of Outward Supplies, Eligible Input Tax Credits (ITC), and Net Cash Settlement for <strong>{data?.period?.label}</strong>.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button 
                    className="btn btn-sm btn-primary"
                    onClick={handleCopySummary}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
                  >
                    {summaryCopied ? <ClipboardCheck size={15} color="#10b981" /> : <Copy size={15} />}
                    {summaryCopied ? 'Summary Copied!' : 'Copy Summary for CA / WhatsApp'}
                  </button>
                  <button 
                    className="btn btn-sm btn-secondary"
                    onClick={() => window.print()}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
                  >
                    <Printer size={15} />
                    Print
                  </button>
                  <button 
                    className="btn btn-sm btn-ghost"
                    onClick={() => setActiveTab('exports')}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: '#3b82f6' }}
                  >
                    <FileSpreadsheet size={15} />
                    Exports →
                  </button>
                </div>
              </div>

              {/* SECTION 1: GSTR-1 OUTWARD SUPPLIES SUMMARY TABLE */}
              <div className="content-card" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <TrendingUp size={18} color="#3b82f6" />
                      1. Outward Supplies Summary (GSTR-1 / GSTR-3B Table 3.1)
                    </h4>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      Total sales, retail transactions, and credit/debit adjustments creating output tax liability
                    </p>
                  </div>
                  <button 
                    className="btn btn-sm btn-ghost"
                    onClick={() => setActiveTab('gstr1')}
                    style={{ fontSize: '0.8rem', color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    Open GSTR-1 Full Table <ArrowRight size={13} />
                  </button>
                </div>

                <div className="table-responsive">
                  <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                        <th style={{ width: '120px' }}>Table No</th>
                        <th>Supply Classification</th>
                        <th style={{ textAlign: 'center' }}>Vouchers / Count</th>
                        <th style={{ textAlign: 'right' }}>Taxable Value (₹)</th>
                        <th style={{ textAlign: 'right' }}>CGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>SGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>IGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>Total Tax (₹)</th>
                        <th style={{ textAlign: 'right' }}>Total Value (₹)</th>
                        <th style={{ textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* 4A, 4B B2B */}
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td><code style={{ color: '#3b82f6', fontWeight: 700 }}>Table 4A, 4B</code></td>
                        <td>
                          <strong>B2B Supplies to Registered Persons</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Across {data?.gstSummary?.outward?.b2b?.partiesCount || 0} registered parties with statutory GSTIN</div>
                        </td>
                        <td style={{ textAlign: 'center' }}><span className="badge badge-info">{data?.gstSummary?.outward?.b2b?.count || 0}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(data?.gstSummary?.outward?.b2b?.taxable)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.b2b?.cgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.b2b?.sgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.b2b?.igst)}</td>
                        <td style={{ textAlign: 'right', color: '#ef4444', fontWeight: 600 }}>{fmtCurr(data?.gstSummary?.outward?.b2b?.tax)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr(data?.gstSummary?.outward?.b2b?.total)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <button 
                            className="btn btn-sm btn-ghost" 
                            style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                            onClick={() => { setActiveTab('gstr1'); setGstr1SubTab('b2b'); }}
                          >
                            View →
                          </button>
                        </td>
                      </tr>

                      {/* 5A B2C Large */}
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td><code style={{ color: '#8b5cf6', fontWeight: 700 }}>Table 5A, 5B</code></td>
                        <td>
                          <strong>B2C Large (Inter-State &gt; ₹2.5 Lakh)</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Unregistered inter-state invoices exceeding statutory threshold</div>
                        </td>
                        <td style={{ textAlign: 'center' }}><span className="badge badge-secondary">{data?.gstSummary?.outward?.b2cl?.count || 0}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(data?.gstSummary?.outward?.b2cl?.taxable)}</td>
                        <td style={{ textAlign: 'right' }}>—</td>
                        <td style={{ textAlign: 'right' }}>—</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.b2cl?.igst)}</td>
                        <td style={{ textAlign: 'right', color: '#ef4444', fontWeight: 600 }}>{fmtCurr(data?.gstSummary?.outward?.b2cl?.tax)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr(data?.gstSummary?.outward?.b2cl?.total)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <button 
                            className="btn btn-sm btn-ghost" 
                            style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                            onClick={() => { setActiveTab('gstr1'); setGstr1SubTab('b2cl'); }}
                          >
                            View →
                          </button>
                        </td>
                      </tr>

                      {/* 7 B2C Small */}
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td><code style={{ color: '#10b981', fontWeight: 700 }}>Table 7</code></td>
                        <td>
                          <strong>B2C Small (Retail &amp; Intra-State Supplies)</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Net retail sales aggregated across {data?.gstSummary?.outward?.b2cs?.ratesCount || 0} tax rate categories</div>
                        </td>
                        <td style={{ textAlign: 'center' }}><span className="badge badge-secondary">{data?.gstSummary?.outward?.b2cs?.count || 0}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(data?.gstSummary?.outward?.b2cs?.taxable)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.b2cs?.cgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.b2cs?.sgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.b2cs?.igst)}</td>
                        <td style={{ textAlign: 'right', color: '#ef4444', fontWeight: 600 }}>{fmtCurr(data?.gstSummary?.outward?.b2cs?.tax)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr(data?.gstSummary?.outward?.b2cs?.total)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <button 
                            className="btn btn-sm btn-ghost" 
                            style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                            onClick={() => { setActiveTab('gstr1'); setGstr1SubTab('b2cs'); }}
                          >
                            View →
                          </button>
                        </td>
                      </tr>

                      {/* 9B Credit / Debit Notes */}
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td><code style={{ color: '#f59e0b', fontWeight: 700 }}>Table 9B</code></td>
                        <td>
                          <strong>Credit / Debit Notes (9B CDNR &amp; CDNUR)</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Sales returns and adjustments issued to customers</div>
                        </td>
                        <td style={{ textAlign: 'center' }}><span className="badge badge-secondary">{(data?.gstSummary?.outward?.cdnr?.count || 0) + (data?.gstSummary?.outward?.cdnur?.count || 0)}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr((data?.gstSummary?.outward?.cdnr?.taxable || 0) + (data?.gstSummary?.outward?.cdnur?.taxable || 0))}</td>
                        <td style={{ textAlign: 'right' }}>—</td>
                        <td style={{ textAlign: 'right' }}>—</td>
                        <td style={{ textAlign: 'right' }}>—</td>
                        <td style={{ textAlign: 'right', color: '#ef4444', fontWeight: 600 }}>{fmtCurr((data?.gstSummary?.outward?.cdnr?.tax || 0) + (data?.gstSummary?.outward?.cdnur?.tax || 0))}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr((data?.gstSummary?.outward?.cdnr?.total || 0) + (data?.gstSummary?.outward?.cdnur?.total || 0))}</td>
                        <td style={{ textAlign: 'center' }}>
                          <button 
                            className="btn btn-sm btn-ghost" 
                            style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                            onClick={() => { setActiveTab('gstr1'); setGstr1SubTab('cdnr'); }}
                          >
                            View →
                          </button>
                        </td>
                      </tr>

                      {/* 8 Nil Rated */}
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td><code style={{ color: '#6b7280', fontWeight: 700 }}>Table 8</code></td>
                        <td>
                          <strong>Nil Rated, Exempted &amp; Non-GST Supplies</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Supplies attracting 0% tax or statutory agricultural exemption</div>
                        </td>
                        <td style={{ textAlign: 'center' }}>—</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(data?.gstSummary?.outward?.nil?.totalNil)}</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right', color: '#10b981', fontWeight: 600 }}>₹0.00</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr(data?.gstSummary?.outward?.nil?.totalNil)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <button 
                            className="btn btn-sm btn-ghost" 
                            style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                            onClick={() => { setActiveTab('gstr1'); setGstr1SubTab('nil'); }}
                          >
                            View →
                          </button>
                        </td>
                      </tr>

                      {/* GRAND TOTAL OUTWARD */}
                      <tr style={{ background: 'var(--bg-tertiary)', fontWeight: 800, borderTop: '2px solid var(--border-color)' }}>
                        <td><code style={{ color: '#3b82f6', fontWeight: 800 }}>Table 3.1</code></td>
                        <td><strong>TOTAL OUTWARD SUPPLIES (LIABILITY)</strong></td>
                        <td style={{ textAlign: 'center' }}><span className="badge badge-primary">{data?.gstr1?.docSummary?.invoices?.total || 0}</span></td>
                        <td style={{ textAlign: 'right', color: 'var(--text-primary)', fontSize: '0.95rem' }}>{fmtCurr(data?.gstSummary?.outward?.total?.taxable)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.total?.cgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.total?.sgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.outward?.total?.igst)}</td>
                        <td style={{ textAlign: 'right', color: '#ef4444', fontSize: '0.95rem' }}>{fmtCurr(data?.gstSummary?.outward?.total?.tax)}</td>
                        <td style={{ textAlign: 'right', color: 'var(--text-primary)', fontSize: '1rem' }}>{fmtCurr(data?.gstSummary?.outward?.total?.total)}</td>
                        <td></td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SECTION 2 & 3: INWARD ITC & TAX SETTLEMENT SIDE BY SIDE */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.25rem' }}>
                
                {/* SECTION 2: GSTR-3B INWARD SUPPLIES & ELIGIBLE ITC */}
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <ShoppingCart size={18} color="#10b981" />
                      2. Inward Supplies &amp; Eligible ITC (GSTR-3B Table 4)
                    </h4>
                    <button 
                      className="btn btn-sm btn-ghost"
                      onClick={() => setActiveTab('gstr3b')}
                      style={{ fontSize: '0.8rem', color: '#10b981' }}
                    >
                      Inspect ITC →
                    </button>
                  </div>

                  <div className="table-responsive">
                    <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                          <th>Table</th>
                          <th>ITC Classification</th>
                          <th style={{ textAlign: 'right' }}>Taxable Amt (₹)</th>
                          <th style={{ textAlign: 'right' }}>CGST (₹)</th>
                          <th style={{ textAlign: 'right' }}>SGST (₹)</th>
                          <th style={{ textAlign: 'right' }}>IGST (₹)</th>
                          <th style={{ textAlign: 'right' }}>Eligible ITC (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td><code>4(A)(5)</code></td>
                          <td>
                            <strong>All Other ITC (Purchases)</strong>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{data?.gstSummary?.inward?.itcAvailable?.count || 0} purchase bills from registered vendors</div>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(data?.gstSummary?.inward?.itcAvailable?.taxable)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.inward?.itcAvailable?.cgst)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.inward?.itcAvailable?.sgst)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.inward?.itcAvailable?.igst)}</td>
                          <td style={{ textAlign: 'right', color: '#10b981', fontWeight: 700 }}>{fmtCurr(data?.gstSummary?.inward?.itcAvailable?.tax)}</td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td><code>4(B)</code></td>
                          <td>
                            <strong>ITC Reversed (Purchase Returns)</strong>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Debit notes reducing eligible credit</div>
                          </td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.inward?.itcReversed?.taxable)}</td>
                          <td style={{ textAlign: 'right' }}>—</td>
                          <td style={{ textAlign: 'right' }}>—</td>
                          <td style={{ textAlign: 'right' }}>—</td>
                          <td style={{ textAlign: 'right', color: '#ef4444' }}>{fmtCurr(data?.gstSummary?.inward?.itcReversed?.tax)}</td>
                        </tr>
                        <tr style={{ background: 'var(--bg-tertiary)', fontWeight: 800 }}>
                          <td><code>4(C)</code></td>
                          <td><strong>NET ELIGIBLE ITC (4A - 4B)</strong></td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.inward?.netItc?.taxable)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.inward?.netItc?.cgst)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.inward?.netItc?.sgst)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstSummary?.inward?.netItc?.igst)}</td>
                          <td style={{ textAlign: 'right', color: '#10b981', fontSize: '0.95rem' }}>{fmtCurr(data?.gstSummary?.inward?.netItc?.tax)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* SECTION 3: NET TAX SETTLEMENT TABLE 6.1 */}
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Landmark size={18} color="#f59e0b" />
                      3. Net Tax Liability Settlement (GSTR-3B Table 6.1)
                    </h4>
                    <span style={{ fontSize: '0.75rem', padding: '2px 8px', borderRadius: '6px', background: metrics.netTaxPayable > 0 ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)', color: metrics.netTaxPayable > 0 ? '#ef4444' : '#10b981', fontWeight: 700 }}>
                      {metrics.netTaxPayable > 0 ? 'Cash Payment Due' : 'Excess Credit Available'}
                    </span>
                  </div>

                  <div className="table-responsive">
                    <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                          <th>Tax Head</th>
                          <th style={{ textAlign: 'right' }}>Output Tax (₹)</th>
                          <th style={{ textAlign: 'right' }}>Paid by ITC (₹)</th>
                          <th style={{ textAlign: 'right' }}>Cash Payable (₹)</th>
                          <th style={{ textAlign: 'right' }}>Excess ITC (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td><strong>Integrated Tax (IGST)</strong></td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstr3b?.comparison?.igst?.outward)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstr3b?.comparison?.igst?.itc)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(data?.gstr3b?.comparison?.igst?.netPayable)}</td>
                          <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(data?.gstr3b?.comparison?.igst?.excessItc)}</td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td><strong>Central Tax (CGST)</strong></td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstr3b?.comparison?.cgst?.outward)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstr3b?.comparison?.cgst?.itc)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600, color: data?.gstr3b?.comparison?.cgst?.netPayable > 0 ? '#ef4444' : 'inherit' }}>
                            {fmtCurr(data?.gstr3b?.comparison?.cgst?.netPayable)}
                          </td>
                          <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(data?.gstr3b?.comparison?.cgst?.excessItc)}</td>
                        </tr>
                        <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td><strong>State Tax (SGST)</strong></td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstr3b?.comparison?.sgst?.outward)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstr3b?.comparison?.sgst?.itc)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600, color: data?.gstr3b?.comparison?.sgst?.netPayable > 0 ? '#ef4444' : 'inherit' }}>
                            {fmtCurr(data?.gstr3b?.comparison?.sgst?.netPayable)}
                          </td>
                          <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(data?.gstr3b?.comparison?.sgst?.excessItc)}</td>
                        </tr>
                        <tr style={{ background: 'var(--bg-tertiary)', fontWeight: 800 }}>
                          <td><strong>TOTAL SETTLEMENT</strong></td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstr3b?.comparison?.total?.outwardTax)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(data?.gstr3b?.comparison?.total?.eligibleItc)}</td>
                          <td style={{ textAlign: 'right', color: '#ef4444', fontSize: '0.95rem' }}>{fmtCurr(data?.gstr3b?.comparison?.total?.netCashPayable)}</td>
                          <td style={{ textAlign: 'right', color: '#10b981', fontSize: '0.95rem' }}>{fmtCurr(data?.gstr3b?.comparison?.total?.excessItcCarryForward)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>

              {/* SECTION 4: RATE-WISE GST SUMMARY TABLE (0%, 5%, 12%, 18%, 28%) */}
              <div className="content-card" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Percent size={18} color="#8b5cf6" />
                      4. Rate-Wise GST Summary (0%, 5%, 12%, 18%, 28% Slabs)
                    </h4>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      Detailed tax rate slab breakdown across Outward Supplies and Inward Purchases
                    </p>
                  </div>
                  <button 
                    className="btn btn-sm btn-ghost"
                    onClick={() => setActiveTab('hsn')}
                    style={{ fontSize: '0.8rem', color: '#8b5cf6' }}
                  >
                    View HSN Summary (Table 12) →
                  </button>
                </div>

                <div className="table-responsive">
                  <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                        <th>Tax Slab</th>
                        <th style={{ textAlign: 'right' }}>Outward Taxable (₹)</th>
                        <th style={{ textAlign: 'right' }}>Outward CGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>Outward SGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>Outward IGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>Total Output Tax (₹)</th>
                        <th style={{ textAlign: 'right' }}>Inward Taxable (₹)</th>
                        <th style={{ textAlign: 'right' }}>Eligible ITC (₹)</th>
                        <th style={{ textAlign: 'right' }}>Net Tax Difference (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data?.rateWiseSummary || []).map(rw => (
                        <tr key={rw.rate} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td>
                            <span style={{ 
                              padding: '3px 8px', 
                              borderRadius: '6px', 
                              fontWeight: 700, 
                              fontSize: '0.8rem',
                              background: rw.rate === 18 ? 'rgba(59, 130, 246, 0.1)' : rw.rate === 12 ? 'rgba(139, 92, 246, 0.1)' : rw.rate === 5 ? 'rgba(16, 185, 129, 0.1)' : rw.rate === 28 ? 'rgba(239, 68, 68, 0.1)' : 'var(--bg-tertiary)',
                              color: rw.rate === 18 ? '#3b82f6' : rw.rate === 12 ? '#8b5cf6' : rw.rate === 5 ? '#10b981' : rw.rate === 28 ? '#ef4444' : 'var(--text-tertiary)'
                            }}>
                              {rw.rateLabel}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(rw.outwardTaxable)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(rw.outwardCgst)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(rw.outwardSgst)}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(rw.outwardIgst)}</td>
                          <td style={{ textAlign: 'right', color: '#ef4444', fontWeight: 600 }}>{fmtCurr(rw.outwardTax)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(rw.inwardTaxable)}</td>
                          <td style={{ textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{fmtCurr(rw.inwardTax)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: rw.netTax > 0 ? '#ef4444' : rw.netTax < 0 ? '#10b981' : 'inherit' }}>
                            {fmtCurr(rw.netTax)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* SECTION 5: PLACE OF SUPPLY & QUICK ACTION CARDS */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
                
                {/* Place of Supply Distribution */}
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <h4 style={{ margin: '0 0 1rem 0', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Building2 size={18} color="#3b82f6" />
                    5. Place of Supply (POS) Distribution
                  </h4>
                  <div className="table-responsive">
                    <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                          <th>State Code</th>
                          <th>Place of Supply</th>
                          <th style={{ textAlign: 'center' }}>Type</th>
                          <th style={{ textAlign: 'right' }}>Taxable Value (₹)</th>
                          <th style={{ textAlign: 'right' }}>Total Tax (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(data?.posSummary || []).map(pos => (
                          <tr key={pos.code} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td><code>{pos.code}</code></td>
                            <td><strong>{pos.name}</strong> ({pos.invoiceCount} invoices)</td>
                            <td style={{ textAlign: 'center' }}>
                              <span className={`badge ${pos.isInterState ? 'badge-warning' : 'badge-success'}`}>
                                {pos.isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST+SGST)'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(pos.taxableValue)}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700, color: '#ef4444' }}>{fmtCurr(pos.totalTax)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Direct Action Hub */}
                <div className="content-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <h4 style={{ margin: '0 0 8px 0', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <ShieldCheck size={18} color="#10b981" />
                      Statutory Compliance &amp; Exports Checklist
                    </h4>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      Pre-filing checks passed with {metrics.auditScore || 100}% compliance. Ready for submission.
                    </p>

                    <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div 
                        onClick={() => { setActiveTab('gstr1'); setGstr1SubTab('b2b'); }}
                        style={{ padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
                          <CheckCircle2 size={16} color="#10b981" />
                          <span><strong>{metrics.b2bCount || 0} B2B Invoices</strong> verified with GSTIN</span>
                        </div>
                        <ArrowRight size={14} color="var(--text-tertiary)" />
                      </div>

                      <div 
                        onClick={() => setActiveTab('hsn')}
                        style={{ padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
                          <CheckCircle2 size={16} color="#10b981" />
                          <span><strong>{metrics.hsnCount || 0} HSN/SAC Codes</strong> aggregated (Table 12)</span>
                        </div>
                        <ArrowRight size={14} color="var(--text-tertiary)" />
                      </div>

                      <div 
                        onClick={() => setActiveTab('audit')}
                        style={{ padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem' }}>
                          {data?.audit?.criticalCount > 0 ? <AlertTriangle size={16} color="#ef4444" /> : <CheckCircle2 size={16} color="#10b981" />}
                          <span><strong>{data?.audit?.totalIssues || 0} Pre-filing checks</strong> ({data?.audit?.criticalCount || 0} critical)</span>
                        </div>
                        <ArrowRight size={14} color="var(--text-tertiary)" />
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', marginTop: '1rem' }}>
                    <button 
                      className="btn btn-primary" 
                      onClick={handleDownloadJson}
                      style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
                    >
                      <FileCode size={15} /> GSTR-1 JSON
                    </button>
                    <button 
                      className="btn btn-secondary" 
                      onClick={handleDownloadExcel}
                      style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
                    >
                      <FileSpreadsheet size={15} /> CA Audit Excel
                    </button>
                  </div>
                </div>

              </div>

            </div>
          )}

          {/* ═════════ TAB 1: GSTR-1 OUTWARD SUPPLIES ═════════ */}
          {activeTab === 'gstr1' && (
            <div>
              {/* Sub-Tabs for GSTR-1 */}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '1.25rem', overflowX: 'auto', paddingBottom: '4px' }}>
                {[
                  { id: 'b2b', label: 'B2B Invoices (4A, 4B)', count: gstr1.b2b?.reduce((acc, p) => acc + p.invoiceCount, 0) || 0 },
                  { id: 'b2cs', label: 'B2C Small (7)', count: gstr1.b2cs?.length || 0 },
                  { id: 'b2cl', label: 'B2C Large (5A)', count: gstr1.b2cl?.length || 0 },
                  { id: 'cdnr', label: 'Credit / Debit Notes (9B)', count: (gstr1.cdnr?.length || 0) + (gstr1.cdnur?.length || 0) },
                  { id: 'nil', label: 'Nil Rated / Exempt (8)', count: gstr1.nilRated?.totalNilRated ? 'Active' : '0' },
                  { id: 'doc', label: 'Doc Summary (13)', count: gstr1.docSummary?.invoices?.total || 0 },
                ].map(st => (
                  <button
                    key={st.id}
                    onClick={() => setGstr1SubTab(st.id)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '8px',
                      fontSize: '0.85rem',
                      fontWeight: gstr1SubTab === st.id ? 700 : 500,
                      background: gstr1SubTab === st.id ? 'var(--primary-color, #4f46e5)' : 'var(--bg-secondary)',
                      color: gstr1SubTab === st.id ? '#ffffff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-color)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {st.label}
                    <span style={{ fontSize: '0.75rem', padding: '1px 6px', borderRadius: '10px', background: gstr1SubTab === st.id ? 'rgba(255,255,255,0.2)' : 'var(--bg-tertiary)', color: gstr1SubTab === st.id ? '#fff' : 'var(--text-tertiary)' }}>
                      {st.count}
                    </span>
                  </button>
                ))}
              </div>

              {/* Sub-tab 1: B2B Invoices */}
              {gstr1SubTab === 'b2b' && (
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>4A, 4B, 4C, 6B, 6C - B2B Invoices</h3>
                      <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Taxable outward supplies made to registered persons having statutory GSTIN</p>
                    </div>
                    <div style={{ position: 'relative', minWidth: '260px' }}>
                      <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-tertiary)' }} />
                      <input 
                        type="text" 
                        placeholder="Search GSTIN, Buyer, Invoice No…" 
                        className="form-control"
                        value={b2bSearch}
                        onChange={e => setB2bSearch(e.target.value)}
                        style={{ paddingLeft: '32px', height: '34px', fontSize: '0.85rem' }}
                      />
                    </div>
                  </div>

                  {filteredB2b.length === 0 ? (
                    <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                      <Building2 size={36} style={{ margin: '0 auto 8px auto', opacity: 0.5 }} />
                      <p>No B2B invoices found matching the search criteria for this period.</p>
                      <p style={{ fontSize: '0.8rem' }}>Check if retail bills to dealers have their GSTIN entered in the BUSY Account Master.</p>
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                        <thead>
                          <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                            <th style={{ width: '40px' }}></th>
                            <th>GSTIN of Recipient</th>
                            <th>Receiver Name</th>
                            <th>POS</th>
                            <th style={{ textAlign: 'center' }}>Invoices</th>
                            <th style={{ textAlign: 'right' }}>Taxable Value (₹)</th>
                            <th style={{ textAlign: 'right' }}>Total Tax (₹)</th>
                            <th style={{ textAlign: 'right' }}>Invoice Value (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredB2b.map(party => (
                            <React.Fragment key={party.recipientGstin}>
                              <tr 
                                style={{ cursor: 'pointer', borderBottom: '1px solid var(--border-color)' }}
                                onClick={() => setExpandedInvoiceId(expandedInvoiceId === party.recipientGstin ? null : party.recipientGstin)}
                              >
                                <td style={{ textAlign: 'center' }}>
                                  {expandedInvoiceId === party.recipientGstin ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                </td>
                                <td>
                                  <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#3b82f6', background: 'rgba(59, 130, 246, 0.08)', padding: '2px 6px', borderRadius: '4px' }}>
                                    {party.recipientGstin}
                                  </span>
                                </td>
                                <td><strong style={{ color: 'var(--text-primary)' }}>{party.recipientName}</strong></td>
                                <td><span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{party.pos}</span></td>
                                <td style={{ textAlign: 'center' }}><span className="badge badge-info">{party.invoiceCount}</span></td>
                                <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(party.totalTaxable)}</td>
                                <td style={{ textAlign: 'right', color: '#ef4444', fontWeight: 600 }}>{fmtCurr(party.totalTax)}</td>
                                <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr(party.totalAmount)}</td>
                              </tr>

                              {/* Expanded Invoices List */}
                              {expandedInvoiceId === party.recipientGstin && (
                                <tr>
                                  <td colSpan={8} style={{ padding: '0 0 1rem 3rem', background: 'var(--bg-secondary)' }}>
                                    <div style={{ padding: '12px', background: 'var(--bg-primary)', borderRadius: '8px', border: '1px solid var(--border-color)', marginTop: '8px' }}>
                                      <h5 style={{ margin: '0 0 8px 0', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                                        Detailed Invoices for {party.recipientName}:
                                      </h5>
                                      <table style={{ width: '100%', fontSize: '0.8rem' }}>
                                        <thead>
                                          <tr style={{ color: 'var(--text-tertiary)', borderBottom: '1px solid var(--border-color)' }}>
                                            <th>Invoice No</th>
                                            <th>Date</th>
                                            <th style={{ textAlign: 'right' }}>Taxable Amt (₹)</th>
                                            <th style={{ textAlign: 'right' }}>CGST (₹)</th>
                                            <th style={{ textAlign: 'right' }}>SGST (₹)</th>
                                            <th style={{ textAlign: 'right' }}>IGST (₹)</th>
                                            <th style={{ textAlign: 'right' }}>Total Value (₹)</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {party.invoices.map(inv => (
                                            <tr key={inv.id} style={{ borderBottom: '1px dashed var(--border-color)' }}>
                                              <td><strong style={{ color: 'var(--text-primary)' }}>{inv.vchNo}</strong></td>
                                              <td>{fmtDate(inv.date)}</td>
                                              <td style={{ textAlign: 'right' }}>{fmtCurr(inv.taxableValue)}</td>
                                              <td style={{ textAlign: 'right' }}>{fmtCurr(inv.cgst)}</td>
                                              <td style={{ textAlign: 'right' }}>{fmtCurr(inv.sgst)}</td>
                                              <td style={{ textAlign: 'right' }}>{fmtCurr(inv.igst)}</td>
                                              <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr(inv.totalAmt)}</td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-tab 2: B2C Small */}
              {gstr1SubTab === 'b2cs' && (
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>7 - B2C (Small) Details</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Consolidated retail supplies to unregistered consumers (intra-state and inter-state $\le$ ₹2.5 Lakhs) grouped by POS & Tax Rate</p>
                  </div>

                  <div className="table-responsive">
                    <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                          <th>Type</th>
                          <th>Place of Supply (POS)</th>
                          <th style={{ textAlign: 'center' }}>Applicable Rate (%)</th>
                          <th style={{ textAlign: 'right' }}>Taxable Value (₹)</th>
                          <th style={{ textAlign: 'right' }}>CGST (₹)</th>
                          <th style={{ textAlign: 'right' }}>SGST (₹)</th>
                          <th style={{ textAlign: 'right' }}>IGST (₹)</th>
                          <th style={{ textAlign: 'right' }}>Total Tax (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {gstr1.b2cs?.map((row, idx) => (
                          <tr key={idx}>
                            <td><span className="badge badge-secondary">{row.type}</span></td>
                            <td><strong>{row.pos}</strong></td>
                            <td style={{ textAlign: 'center' }}><strong style={{ color: '#4f46e5' }}>{row.rate}%</strong></td>
                            <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(row.taxableValue)}</td>
                            <td style={{ textAlign: 'right' }}>{fmtCurr(row.cgst)}</td>
                            <td style={{ textAlign: 'right' }}>{fmtCurr(row.sgst)}</td>
                            <td style={{ textAlign: 'right' }}>{fmtCurr(row.igst)}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700, color: '#ef4444' }}>{fmtCurr(row.totalTax)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: 'var(--bg-secondary)', fontWeight: 800 }}>
                          <td colSpan={3}>TOTAL B2CS SUPPLIES</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(gstr1.b2cs?.reduce((a, b) => a + b.taxableValue, 0))}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(gstr1.b2cs?.reduce((a, b) => a + b.cgst, 0))}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(gstr1.b2cs?.reduce((a, b) => a + b.sgst, 0))}</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(gstr1.b2cs?.reduce((a, b) => a + b.igst, 0))}</td>
                          <td style={{ textAlign: 'right', color: '#ef4444' }}>{fmtCurr(gstr1.b2cs?.reduce((a, b) => a + b.totalTax, 0))}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* Sub-tab 3: B2C Large */}
              {gstr1SubTab === 'b2cl' && (
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>5A, 5B - B2C (Large) Invoices</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Inter-state outward supplies made to unregistered persons where the invoice value exceeds ₹2.5 Lakhs</p>
                  </div>

                  {(!gstr1.b2cl || gstr1.b2cl.length === 0) ? (
                    <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                      <CheckCircle2 size={36} style={{ margin: '0 auto 8px auto', opacity: 0.5, color: '#10b981' }} />
                      <p>No B2C Large invoices for this period.</p>
                      <p style={{ fontSize: '0.8rem' }}>No inter-state retail transaction exceeded the ₹2,50,000 threshold.</p>
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                        <thead>
                          <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                            <th>Invoice No</th>
                            <th>Date</th>
                            <th>Recipient Name</th>
                            <th>Place of Supply (POS)</th>
                            <th style={{ textAlign: 'right' }}>Taxable Value (₹)</th>
                            <th style={{ textAlign: 'right' }}>Rate (%)</th>
                            <th style={{ textAlign: 'right' }}>IGST (₹)</th>
                            <th style={{ textAlign: 'right' }}>Invoice Value (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {gstr1.b2cl.map(b => (
                            <tr key={b.id}>
                              <td><strong>{b.vchNo}</strong></td>
                              <td>{fmtDate(b.date)}</td>
                              <td>{b.partyName}</td>
                              <td>{b.pos}</td>
                              <td style={{ textAlign: 'right' }}>{fmtCurr(b.taxableValue)}</td>
                              <td style={{ textAlign: 'right' }}>{b.rate}%</td>
                              <td style={{ textAlign: 'right', color: '#ef4444' }}>{fmtCurr(b.igst)}</td>
                              <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr(b.totalAmt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-tab 4: Credit / Debit Notes */}
              {gstr1SubTab === 'cdnr' && (
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>9B - Credit / Debit Notes (CDNR & CDNUR)</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Credit/Debit notes issued to registered (CDNR) and unregistered (CDNUR) customers</p>
                  </div>

                  {([...(gstr1.cdnr || []), ...(gstr1.cdnur || [])].length === 0) ? (
                    <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                      <CheckCircle2 size={36} style={{ margin: '0 auto 8px auto', opacity: 0.5, color: '#10b981' }} />
                      <p>No Credit or Debit notes issued in this period.</p>
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                        <thead>
                          <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                            <th>Type</th>
                            <th>Note No</th>
                            <th>Note Date</th>
                            <th>Recipient GSTIN</th>
                            <th>Recipient Name</th>
                            <th>Original Invoice</th>
                            <th style={{ textAlign: 'right' }}>Taxable Value (₹)</th>
                            <th style={{ textAlign: 'right' }}>Tax Value (₹)</th>
                            <th style={{ textAlign: 'right' }}>Total Value (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...(gstr1.cdnr || []), ...(gstr1.cdnur || [])].map((c, idx) => (
                            <tr key={idx}>
                              <td>
                                <span className={`badge ${c.noteType === 'C' ? 'badge-danger' : 'badge-info'}`}>
                                  {c.noteType === 'C' ? 'Credit Note' : 'Debit Note'}
                                </span>
                              </td>
                              <td><strong>{c.noteNo}</strong></td>
                              <td>{fmtDate(c.noteDate)}</td>
                              <td><code>{c.recipientGstin}</code></td>
                              <td>{c.recipientName}</td>
                              <td>{c.originalInvoiceNo} ({fmtDate(c.originalInvoiceDate)})</td>
                              <td style={{ textAlign: 'right' }}>{fmtCurr(c.taxableValue)}</td>
                              <td style={{ textAlign: 'right', color: '#ef4444' }}>{fmtCurr(c.igst + c.cgst + c.sgst)}</td>
                              <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr(c.noteValue)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-tab 5: Nil Rated */}
              {gstr1SubTab === 'nil' && (
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>8A, 8B, 8C, 8D - Nil Rated / Exempted Supplies</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Supplies on which GST rate is 0%, Nil Rated, or statutory exempt (e.g. certain agricultural seeds, organic bio-fertilizers)</p>
                  </div>

                  <div className="table-responsive">
                    <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                          <th>Category of Supply</th>
                          <th style={{ textAlign: 'right' }}>Nil Rated Supplies (₹)</th>
                          <th style={{ textAlign: 'right' }}>Exempted Supplies (₹)</th>
                          <th style={{ textAlign: 'right' }}>Non-GST Supplies (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>Inter-State Supplies to Registered Persons</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(gstr1.nilRated?.interStateReg)}</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                        </tr>
                        <tr>
                          <td>Intra-State Supplies to Registered Persons</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(gstr1.nilRated?.intraStateReg)}</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                        </tr>
                        <tr>
                          <td>Inter-State Supplies to Unregistered Persons</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(gstr1.nilRated?.interStateUnreg)}</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                        </tr>
                        <tr>
                          <td>Intra-State Supplies to Unregistered Persons</td>
                          <td style={{ textAlign: 'right' }}>{fmtCurr(gstr1.nilRated?.intraStateUnreg)}</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                        </tr>
                      </tbody>
                      <tfoot>
                        <tr style={{ background: 'var(--bg-secondary)', fontWeight: 800 }}>
                          <td>TOTAL NIL / EXEMPTED SUPPLIES</td>
                          <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr1.nilRated?.totalNilRated)}</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                          <td style={{ textAlign: 'right' }}>₹0.00</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* Sub-tab 6: Documents Issued */}
              {gstr1SubTab === 'doc' && (
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ marginBottom: '1rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>13 - Documents Issued during the Tax Period</h3>
                    <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Statutory accounting document register and numbering series</p>
                  </div>

                  <div className="table-responsive">
                    <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                          <th>Nature of Document</th>
                          <th>Sr. No. From</th>
                          <th>Sr. No. To</th>
                          <th style={{ textAlign: 'center' }}>Total Number</th>
                          <th style={{ textAlign: 'center' }}>Cancelled</th>
                          <th style={{ textAlign: 'center' }}>Net Issued</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td><strong>Invoices for outward supply</strong></td>
                          <td><code>{gstr1.docSummary?.invoices?.from || '—'}</code></td>
                          <td><code>{gstr1.docSummary?.invoices?.to || '—'}</code></td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>{gstr1.docSummary?.invoices?.total || 0}</td>
                          <td style={{ textAlign: 'center', color: '#ef4444' }}>{gstr1.docSummary?.invoices?.cancelled || 0}</td>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: '#10b981' }}>{gstr1.docSummary?.invoices?.net || 0}</td>
                        </tr>
                        <tr>
                          <td><strong>Credit Notes</strong></td>
                          <td><code>{gstr1.docSummary?.creditNotes?.from || '—'}</code></td>
                          <td><code>{gstr1.docSummary?.creditNotes?.to || '—'}</code></td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>{gstr1.docSummary?.creditNotes?.total || 0}</td>
                          <td style={{ textAlign: 'center', color: '#ef4444' }}>{gstr1.docSummary?.creditNotes?.cancelled || 0}</td>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: '#10b981' }}>{gstr1.docSummary?.creditNotes?.net || 0}</td>
                        </tr>
                        <tr>
                          <td><strong>Debit Notes</strong></td>
                          <td><code>{gstr1.docSummary?.debitNotes?.from || '—'}</code></td>
                          <td><code>{gstr1.docSummary?.debitNotes?.to || '—'}</code></td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>{gstr1.docSummary?.debitNotes?.total || 0}</td>
                          <td style={{ textAlign: 'center', color: '#ef4444' }}>{gstr1.docSummary?.debitNotes?.cancelled || 0}</td>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: '#10b981' }}>{gstr1.docSummary?.debitNotes?.net || 0}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* ═════════ TAB 2: HSN/SAC CODE SUMMARY ═════════ */}
          {activeTab === 'hsn' && (
            <div className="content-card" style={{ padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Table 12 - HSN-wise Summary of Outward Supplies</h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>Mandatory statutory classification by 6/8-digit HSN code with quantity, taxable value, and tax rates</p>
                </div>
                <div style={{ position: 'relative', minWidth: '240px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-tertiary)' }} />
                  <input 
                    type="text" 
                    placeholder="Search HSN or product name…" 
                    className="form-control"
                    value={hsnSearch}
                    onChange={e => setHsnSearch(e.target.value)}
                    style={{ paddingLeft: '32px', height: '34px', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div className="table-responsive">
                <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                      <th>HSN Code</th>
                      <th>Description</th>
                      <th>UQC</th>
                      <th style={{ textAlign: 'right' }}>Total Qty</th>
                      <th style={{ textAlign: 'center' }}>Rate (%)</th>
                      <th style={{ textAlign: 'right' }}>Taxable Value (₹)</th>
                      <th style={{ textAlign: 'right' }}>CGST (₹)</th>
                      <th style={{ textAlign: 'right' }}>SGST (₹)</th>
                      <th style={{ textAlign: 'right' }}>IGST (₹)</th>
                      <th style={{ textAlign: 'right' }}>Total Tax (₹)</th>
                      <th style={{ textAlign: 'right' }}>Total Value (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHsn.map((h, idx) => (
                      <tr key={idx}>
                        <td>
                          <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#4f46e5', background: 'rgba(79, 70, 229, 0.08)', padding: '2px 6px', borderRadius: '4px' }}>
                            {h.hsnCode}
                          </span>
                        </td>
                        <td><strong style={{ color: 'var(--text-primary)' }}>{h.description}</strong></td>
                        <td><span className="badge badge-secondary">{h.uqc}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtQty(h.totalQty)}</td>
                        <td style={{ textAlign: 'center' }}><span className="badge badge-info">{h.rate}%</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(h.taxableValue)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(h.cgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(h.sgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(h.igst)}</td>
                        <td style={{ textAlign: 'right', color: '#ef4444', fontWeight: 600 }}>{fmtCurr(h.totalTax)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCurr(h.totalValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: 'var(--bg-secondary)', fontWeight: 800 }}>
                      <td colSpan={3}>TOTAL HSN OUTWARD SUPPLIES</td>
                      <td style={{ textAlign: 'right' }}>{fmtQty(filteredHsn.reduce((a, b) => a + b.totalQty, 0))}</td>
                      <td></td>
                      <td style={{ textAlign: 'right' }}>{fmtCurr(filteredHsn.reduce((a, b) => a + b.taxableValue, 0))}</td>
                      <td style={{ textAlign: 'right' }}>{fmtCurr(filteredHsn.reduce((a, b) => a + b.cgst, 0))}</td>
                      <td style={{ textAlign: 'right' }}>{fmtCurr(filteredHsn.reduce((a, b) => a + b.sgst, 0))}</td>
                      <td style={{ textAlign: 'right' }}>{fmtCurr(filteredHsn.reduce((a, b) => a + b.igst, 0))}</td>
                      <td style={{ textAlign: 'right', color: '#ef4444' }}>{fmtCurr(filteredHsn.reduce((a, b) => a + b.totalTax, 0))}</td>
                      <td style={{ textAlign: 'right' }}>{fmtCurr(filteredHsn.reduce((a, b) => a + b.totalValue, 0))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* ═════════ TAB 3: GSTR-3B LIABILITY VS ITC ═════════ */}
          {activeTab === 'gstr3b' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Table 3.1 & Table 4 Dual Cards */}
              <div className="page-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(450px, 1fr))', gap: '1.25rem' }}>
                
                {/* Table 3.1 Outward */}
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                      Table 3.1 - Details of Outward Supplies
                    </h3>
                    <span className="badge badge-danger">Output Tax</span>
                  </div>
                  <table style={{ width: '100%', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ color: 'var(--text-tertiary)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                        <th>Nature of Supply</th>
                        <th style={{ textAlign: 'right' }}>Taxable (₹)</th>
                        <th style={{ textAlign: 'right' }}>CGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>SGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>IGST (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr style={{ borderBottom: '1px dashed var(--border-color)' }}>
                        <td style={{ padding: '8px 0' }}><strong>(a) Outward Taxable Supplies</strong></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(gstr3b.table31?.taxableAmount)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(gstr3b.table31?.cgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(gstr3b.table31?.sgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(gstr3b.table31?.igst)}</td>
                      </tr>
                      <tr style={{ borderBottom: '1px dashed var(--border-color)' }}>
                        <td style={{ padding: '8px 0' }}><strong>(b) Outward Supplies (Zero Rated)</strong></td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                      </tr>
                      <tr style={{ borderBottom: '1px dashed var(--border-color)' }}>
                        <td style={{ padding: '8px 0' }}><strong>(c) Other Outward Supplies (Nil/Exempt)</strong></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(gstr3b.table31?.nilExempt)}</td>
                        <td style={{ textAlign: 'right' }}>—</td>
                        <td style={{ textAlign: 'right' }}>—</td>
                        <td style={{ textAlign: 'right' }}>—</td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr style={{ fontWeight: 800, borderTop: '2px solid var(--border-color)' }}>
                        <td style={{ padding: '10px 0' }}>TOTAL OUTWARD TAX</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(gstr3b.table31?.taxableAmount)}</td>
                        <td style={{ textAlign: 'right', color: '#ef4444' }}>{fmtCurr(gstr3b.table31?.cgst)}</td>
                        <td style={{ textAlign: 'right', color: '#ef4444' }}>{fmtCurr(gstr3b.table31?.sgst)}</td>
                        <td style={{ textAlign: 'right', color: '#ef4444' }}>{fmtCurr(gstr3b.table31?.igst)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Table 4 Inward ITC */}
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
                      Table 4 - Eligible Input Tax Credit (ITC)
                    </h3>
                    <span className="badge badge-success">Input Credit</span>
                  </div>
                  <table style={{ width: '100%', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ color: 'var(--text-tertiary)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                        <th>ITC Details</th>
                        <th style={{ textAlign: 'right' }}>Taxable (₹)</th>
                        <th style={{ textAlign: 'right' }}>CGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>SGST (₹)</th>
                        <th style={{ textAlign: 'right' }}>IGST (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr style={{ borderBottom: '1px dashed var(--border-color)' }}>
                        <td style={{ padding: '8px 0' }}><strong>(1) Import of Goods / Services</strong></td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                      </tr>
                      <tr style={{ borderBottom: '1px dashed var(--border-color)' }}>
                        <td style={{ padding: '8px 0' }}><strong>(2) Inward Supplies Liable to RCM</strong></td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                        <td style={{ textAlign: 'right' }}>₹0.00</td>
                      </tr>
                      <tr style={{ borderBottom: '1px dashed var(--border-color)' }}>
                        <td style={{ padding: '8px 0' }}><strong>(3) All other ITC (Purchases)</strong></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(gstr3b.table4?.taxableAmount)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(gstr3b.table4?.cgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(gstr3b.table4?.sgst)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(gstr3b.table4?.igst)}</td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr style={{ fontWeight: 800, borderTop: '2px solid var(--border-color)' }}>
                        <td style={{ padding: '10px 0' }}>TOTAL ELIGIBLE ITC</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(gstr3b.table4?.taxableAmount)}</td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.table4?.cgst)}</td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.table4?.sgst)}</td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.table4?.igst)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

              </div>

              {/* Offset & Net Settlement Matrix */}
              <div className="content-card" style={{ padding: '1.25rem' }}>
                <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <PieChart size={18} color="#4f46e5" />
                  GSTR-3B Tax Offset & Net Settlement Matrix
                </h3>

                <div className="table-responsive">
                  <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                        <th>Tax Head</th>
                        <th style={{ textAlign: 'right' }}>Output Tax Liability (₹)</th>
                        <th style={{ textAlign: 'right' }}>Available ITC (₹)</th>
                        <th style={{ textAlign: 'right' }}>Net Payable in Cash (₹)</th>
                        <th style={{ textAlign: 'right' }}>Excess ITC Carried Forward (₹)</th>
                        <th style={{ textAlign: 'center' }}>Settlement Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><strong>Integrated Tax (IGST)</strong></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(gstr3b.comparison?.igst?.outward)}</td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.comparison?.igst?.itc)}</td>
                        <td style={{ textAlign: 'right', color: gstr3b.comparison?.igst?.netPayable > 0 ? '#ef4444' : 'var(--text-tertiary)', fontWeight: 700 }}>
                          {fmtCurr(gstr3b.comparison?.igst?.netPayable)}
                        </td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.comparison?.igst?.excessItc)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`badge ${gstr3b.comparison?.igst?.netPayable > 0 ? 'badge-warning' : 'badge-success'}`}>
                            {gstr3b.comparison?.igst?.netPayable > 0 ? 'Pay Cash' : 'Settled by ITC'}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td><strong>Central Tax (CGST)</strong></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(gstr3b.comparison?.cgst?.outward)}</td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.comparison?.cgst?.itc)}</td>
                        <td style={{ textAlign: 'right', color: gstr3b.comparison?.cgst?.netPayable > 0 ? '#ef4444' : 'var(--text-tertiary)', fontWeight: 700 }}>
                          {fmtCurr(gstr3b.comparison?.cgst?.netPayable)}
                        </td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.comparison?.cgst?.excessItc)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`badge ${gstr3b.comparison?.cgst?.netPayable > 0 ? 'badge-warning' : 'badge-success'}`}>
                            {gstr3b.comparison?.cgst?.netPayable > 0 ? 'Pay Cash' : 'Settled by ITC'}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td><strong>State Tax (SGST)</strong></td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(gstr3b.comparison?.sgst?.outward)}</td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.comparison?.sgst?.itc)}</td>
                        <td style={{ textAlign: 'right', color: gstr3b.comparison?.sgst?.netPayable > 0 ? '#ef4444' : 'var(--text-tertiary)', fontWeight: 700 }}>
                          {fmtCurr(gstr3b.comparison?.sgst?.netPayable)}
                        </td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.comparison?.sgst?.excessItc)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`badge ${gstr3b.comparison?.sgst?.netPayable > 0 ? 'badge-warning' : 'badge-success'}`}>
                            {gstr3b.comparison?.sgst?.netPayable > 0 ? 'Pay Cash' : 'Settled by ITC'}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr style={{ background: 'var(--bg-secondary)', fontWeight: 800, fontSize: '0.9rem' }}>
                        <td>TOTAL SETTLEMENT</td>
                        <td style={{ textAlign: 'right' }}>{fmtCurr(gstr3b.comparison?.total?.outwardTax)}</td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.comparison?.total?.eligibleItc)}</td>
                        <td style={{ textAlign: 'right', color: gstr3b.comparison?.total?.netCashPayable > 0 ? '#ef4444' : '#10b981', fontSize: '1rem' }}>
                          {fmtCurr(gstr3b.comparison?.total?.netCashPayable)}
                        </td>
                        <td style={{ textAlign: 'right', color: '#10b981' }}>{fmtCurr(gstr3b.comparison?.total?.excessItcCarryForward)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span style={{ padding: '4px 10px', borderRadius: '6px', background: gstr3b.comparison?.total?.isPayable ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)', color: gstr3b.comparison?.total?.isPayable ? '#ef4444' : '#10b981', fontWeight: 700 }}>
                            {gstr3b.comparison?.total?.isPayable ? 'Payment Required' : 'Zero Cash Due'}
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

            </div>
          )}

          {/* ═════════ TAB: GSTR-2B INWARD PURCHASE RECONCILER ═════════ */}
          {activeTab === 'gstr2b' && (
            <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              
              {/* Header & Upload Banner */}
              <div className="content-card" style={{ padding: '1.25rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <FileCheck size={22} color="#4f46e5" />
                      GSTR-2B Inward Purchase Reconciler &amp; ITC Auditor
                    </h3>
                    <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-tertiary)' }}>
                      Cross-match monthly GSTR-2B government filings against BUSY purchase bills. Identify missing ITC, non-compliant suppliers under Section 16(2)(aa), and claim safe credit.
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button 
                      className="btn btn-sm btn-secondary"
                      onClick={handleLoadSampleGstr2b}
                      disabled={gstr2bLoading}
                      style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
                    >
                      <RefreshCw size={14} className={gstr2bLoading ? 'animate-spin' : ''} />
                      Simulate Portal Data
                    </button>
                    {gstr2bData && (
                      <button 
                        className="btn btn-sm btn-primary"
                        onClick={handleExportReconExcel}
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
                      >
                        <FileSpreadsheet size={15} />
                        Download CA Report (.xlsx)
                      </button>
                    )}
                  </div>
                </div>

                {/* File Upload Zone */}
                <div style={{ marginTop: '1.25rem', padding: '1.5rem', border: '2px dashed var(--border-color)', borderRadius: '10px', background: 'var(--bg-primary)', textAlign: 'center' }}>
                  <UploadCloud size={36} color="#3b82f6" style={{ margin: '0 auto 8px auto', opacity: 0.8 }} />
                  <h4 style={{ margin: '0 0 4px 0', fontSize: '0.95rem', fontWeight: 700 }}>
                    Drop monthly GSTR-2B File here or Click to Browse
                  </h4>
                  <p style={{ margin: '0 0 12px 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                    Supports official GST Portal exports: <strong>.json</strong> (offline tool payload) or <strong>.xlsx</strong> (B2B spreadsheet)
                  </p>
                  
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
                    <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <FileUp size={15} /> Select GSTR-2B File
                      <input 
                        type="file" 
                        accept=".json,.xlsx,.xls" 
                        style={{ display: 'none' }} 
                        onChange={handleGstr2bFileUpload}
                      />
                    </label>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>or</span>
                    <button 
                      className="btn btn-ghost btn-sm"
                      onClick={handleLoadSampleGstr2b}
                      style={{ color: '#3b82f6', textDecoration: 'underline' }}
                    >
                      Auto-load from {data?.period?.label} purchases
                    </button>
                  </div>
                </div>

              </div>

              {/* KPI Summary Ribbons */}
              {gstr2bData && (
                <div className="page-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                  
                  {/* Total Book Purchases */}
                  <div className="content-card" style={{ padding: '1rem' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                      BUSY Purchase Register
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '6px' }}>
                      {fmtCurrNoDec(gstr2bData.metrics?.totalBookTax)}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                      {gstr2bData.metrics?.totalBookPurchasesCount} purchase bills (Val: {fmtCurrNoDec(gstr2bData.metrics?.totalBookValue)})
                    </div>
                  </div>

                  {/* Matched ITC */}
                  <div className="content-card" style={{ padding: '1rem', borderLeft: '4px solid #10b981' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#10b981', textTransform: 'uppercase' }}>
                        🟢 Matched ITC (Safe)
                      </span>
                      <span className="badge badge-success">{gstr2bData.metrics?.matchedCount}</span>
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#10b981', marginTop: '6px' }}>
                      {fmtCurrNoDec(gstr2bData.metrics?.matchedTax)}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                      100% safe to claim in GSTR-3B Table 4(A)(5)
                    </div>
                  </div>

                  {/* Missing in GSTR-2B */}
                  <div className="content-card" style={{ padding: '1rem', borderLeft: '4px solid #ef4444' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#ef4444', textTransform: 'uppercase' }}>
                        🔴 Missing in 2B (At-Risk)
                      </span>
                      <span className="badge badge-danger">{gstr2bData.metrics?.missingIn2bCount}</span>
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#ef4444', marginTop: '6px' }}>
                      {fmtCurrNoDec(gstr2bData.metrics?.missingIn2bTax)}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                      Unfiled by vendor! At risk of reversal
                    </div>
                  </div>

                  {/* Tax Mismatch */}
                  <div className="content-card" style={{ padding: '1rem', borderLeft: '4px solid #f59e0b' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#f59e0b', textTransform: 'uppercase' }}>
                        🟡 Tax Mismatch
                      </span>
                      <span className="badge badge-warning">{gstr2bData.metrics?.taxMismatchCount}</span>
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#f59e0b', marginTop: '6px' }}>
                      {gstr2bData.metrics?.taxMismatchCount} Bills
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                      Amount variance between books &amp; portal
                    </div>
                  </div>

                  {/* Missing in BUSY Books */}
                  <div className="content-card" style={{ padding: '1rem', borderLeft: '4px solid #3b82f6' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#3b82f6', textTransform: 'uppercase' }}>
                        🔵 Unclaimed ITC
                      </span>
                      <span className="badge badge-info">{gstr2bData.metrics?.missingInBusyCount}</span>
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#3b82f6', marginTop: '6px' }}>
                      {fmtCurrNoDec(gstr2bData.metrics?.missingInBusyTax)}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                      Filed on portal, missing in BUSY books
                    </div>
                  </div>

                </div>
              )}

              {/* Data Table with Filter Tabs & Search */}
              {gstr2bData && (
                <div className="content-card" style={{ padding: '1.25rem' }}>
                  
                  {/* Filter Tabs & Search Bar */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
                    
                    <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
                      {[
                        { id: 'ALL', label: 'All Records', count: gstr2bData.rows?.length || 0 },
                        { id: 'MATCHED', label: '🟢 Matched', count: gstr2bData.metrics?.matchedCount || 0 },
                        { id: 'MISSING_IN_2B', label: '🔴 Missing in 2B (At-Risk)', count: gstr2bData.metrics?.missingIn2bCount || 0 },
                        { id: 'TAX_MISMATCH', label: '🟡 Tax Mismatch', count: gstr2bData.metrics?.taxMismatchCount || 0 },
                        { id: 'MISSING_IN_BUSY', label: '🔵 Missing in BUSY', count: gstr2bData.metrics?.missingInBusyCount || 0 },
                      ].map(f => (
                        <button
                          key={f.id}
                          onClick={() => setGstr2bFilter(f.id)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            fontSize: '0.8rem',
                            fontWeight: gstr2bFilter === f.id ? 700 : 500,
                            background: gstr2bFilter === f.id ? 'var(--primary-color, #4f46e5)' : 'var(--bg-secondary)',
                            color: gstr2bFilter === f.id ? '#fff' : 'var(--text-secondary)',
                            border: '1px solid var(--border-color)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {f.label}
                          <span style={{ fontSize: '0.7rem', padding: '1px 5px', borderRadius: '10px', background: gstr2bFilter === f.id ? 'rgba(255,255,255,0.2)' : 'var(--bg-tertiary)', color: gstr2bFilter === f.id ? '#fff' : 'var(--text-tertiary)' }}>
                            {f.count}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div style={{ position: 'relative', minWidth: '260px' }}>
                      <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-tertiary)' }} />
                      <input 
                        type="text" 
                        placeholder="Search supplier, GSTIN, invoice…"
                        className="form-control"
                        value={gstr2bSearch}
                        onChange={e => setGstr2bSearch(e.target.value)}
                        style={{ paddingLeft: '32px', height: '34px', fontSize: '0.85rem' }}
                      />
                    </div>
                  </div>

                  {/* Reconciled Invoices Table */}
                  <div className="table-responsive">
                    <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                          <th style={{ width: '130px' }}>Status</th>
                          <th>Supplier Details</th>
                          <th>Invoice Details</th>
                          <th style={{ textAlign: 'right' }}>Book Taxable (₹)</th>
                          <th style={{ textAlign: 'right' }}>Portal Taxable (₹)</th>
                          <th style={{ textAlign: 'right' }}>Book ITC (₹)</th>
                          <th style={{ textAlign: 'right' }}>Portal ITC (₹)</th>
                          <th style={{ textAlign: 'right' }}>Variance (₹)</th>
                          <th style={{ textAlign: 'center', minWidth: '130px' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredGstr2bRows.length === 0 ? (
                          <tr>
                            <td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-tertiary)' }}>
                              No reconciliation records matching the current filter.
                            </td>
                          </tr>
                        ) : (
                          filteredGstr2bRows.map(row => (
                            <tr key={row.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              
                              {/* Status Badge */}
                              <td>
                                <span style={{
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  display: 'inline-block',
                                  background: row.status === 'MATCHED' ? 'rgba(16, 185, 129, 0.1)' : row.status === 'MISSING_IN_2B' ? 'rgba(239, 68, 68, 0.1)' : row.status === 'TAX_MISMATCH' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                                  color: row.statusColor
                                }}>
                                  {row.statusLabel}
                                </span>
                              </td>

                              {/* Supplier Name & GSTIN */}
                              <td>
                                <div><strong style={{ color: 'var(--text-primary)' }}>{row.supplierName}</strong></div>
                                <code style={{ fontSize: '0.75rem', color: '#3b82f6' }}>{row.supplierGstin}</code>
                                {row.supplierMobile && (
                                  <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginLeft: '6px' }}>
                                    📱 {row.supplierMobile}
                                  </span>
                                )}
                              </td>

                              {/* Invoice No & Date */}
                              <td>
                                <div><strong style={{ fontFamily: 'monospace' }}>{row.invoiceNo}</strong></div>
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>{row.invoiceDate}</span>
                              </td>

                              {/* Book Taxable */}
                              <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(row.bookTaxable)}</td>

                              {/* Portal Taxable */}
                              <td style={{ textAlign: 'right', color: row.portalTaxable > 0 ? 'inherit' : 'var(--text-tertiary)' }}>
                                {row.portalTaxable > 0 ? fmtCurr(row.portalTaxable) : '—'}
                              </td>

                              {/* Book ITC */}
                              <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>
                                {fmtCurr(row.bookTax)}
                              </td>

                              {/* Portal ITC */}
                              <td style={{ textAlign: 'right', fontWeight: 700, color: row.portalTax > 0 ? '#10b981' : '#ef4444' }}>
                                {row.portalTax > 0 ? fmtCurr(row.portalTax) : '₹0.00'}
                              </td>

                              {/* Tax Variance */}
                              <td style={{ textAlign: 'right', fontWeight: 700, color: row.taxDifference === 0 ? '#10b981' : '#ef4444' }}>
                                {row.taxDifference === 0 ? '₹0.00' : fmtCurr(row.taxDifference)}
                              </td>

                              {/* Action Button */}
                              <td style={{ textAlign: 'center' }}>
                                {row.status === 'MATCHED' ? (
                                  <span style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <CheckCircle2 size={14} /> Safe ITC
                                  </span>
                                ) : row.status === 'MISSING_IN_2B' || row.status === 'TAX_MISMATCH' ? (
                                  <button
                                    className="btn btn-sm"
                                    onClick={() => setReminderModal(row)}
                                    disabled={reminderSentStatus[row.id]}
                                    style={{
                                      fontSize: '0.75rem',
                                      padding: '3px 8px',
                                      background: reminderSentStatus[row.id] ? '#10b981' : '#25d366',
                                      color: '#fff',
                                      border: 'none',
                                      borderRadius: '6px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    {reminderSentStatus[row.id] ? (
                                      <>✓ Reminder Sent</>
                                    ) : (
                                      <>📱 WhatsApp Reminder</>
                                    )}
                                  </button>
                                ) : (
                                  <span style={{ fontSize: '0.75rem', color: '#3b82f6' }}>Enter in BUSY</span>
                                )}
                              </td>

                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                </div>
              )}

              {/* WhatsApp Reminder Preview & Confirmation Modal */}
              {reminderModal && (
                <div style={{
                  position: 'fixed',
                  top: 0, left: 0, right: 0, bottom: 0,
                  background: 'rgba(0,0,0,0.6)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 9999,
                  backdropFilter: 'blur(4px)'
                }}>
                  <div className="content-card" style={{ maxWidth: '520px', width: '90%', padding: '1.5rem', background: 'var(--bg-primary)', border: '1px solid var(--border-color)', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        📱 Send Vendor GSTR-1 Filing Reminder
                      </h4>
                      <button className="btn btn-sm btn-ghost" onClick={() => setReminderModal(null)}><X size={16} /></button>
                    </div>

                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                      Send an official statutory reminder to <strong>{reminderModal.supplierName}</strong> regarding missing Input Tax Credit (ITC) for Invoice <strong>#{reminderModal.invoiceNo}</strong>.
                    </div>

                    <div style={{ background: 'var(--bg-secondary)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.8rem', fontFamily: 'monospace', whiteSpace: 'pre-wrap', maxHeight: '180px', overflowY: 'auto' }}>
{`*URGENT: GST Input Tax Credit (ITC) Filing Reminder*
Dear *${reminderModal.supplierName}*,
Greetings from *${shop.name || 'Our Company'}*${shop.gstin ? ` (GSTIN: \`${shop.gstin}\`)` : ''}.

During our monthly statutory GSTR-2B reconciliation, we noticed that your invoice has NOT yet been reflected on the GST Portal:

📄 *Invoice No:* ${reminderModal.invoiceNo}
📅 *Date:* ${reminderModal.invoiceDate}
💰 *Amount:* ₹${reminderModal.bookValue}
🏛️ *Tax Credit (ITC):* ₹${reminderModal.bookTax}

⚠️ *Statutory Requirement:*
Under Section 16(2)(aa) of the CGST Act, buyer Input Tax Credit is blocked unless filed in GSTR-1 by the supplier.

Kindly ensure this invoice is uploaded in your upcoming GSTR-1 return to prevent ITC blockage. Thank you!`}
                    </div>

                    <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>Supplier WhatsApp Mobile:</label>
                      <input 
                        type="text" 
                        className="form-control"
                        value={reminderModal.supplierMobile || ''} 
                        onChange={e => setReminderModal({ ...reminderModal, supplierMobile: e.target.value })}
                        placeholder="10-digit mobile number"
                        style={{ height: '34px', fontSize: '0.85rem', maxWidth: '180px' }}
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '1.25rem' }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => setReminderModal(null)}>Cancel</button>
                      <button 
                        className="btn btn-primary btn-sm" 
                        onClick={() => handleSendReminder(reminderModal)}
                        disabled={reminderSending || !reminderModal.supplierMobile}
                        style={{ background: '#25d366', borderColor: '#25d366', display: 'flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Send size={14} /> {reminderSending ? 'Sending…' : 'Send WhatsApp Reminder'}
                      </button>
                    </div>

                  </div>
                </div>
              )}

            </div>
          )}

          {/* ═════════ TAB 4: GST AUDIT & PRE-FILING ERROR CHECKER ═════════ */}
          {activeTab === 'audit' && (
            <div className="content-card" style={{ padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <ShieldCheck size={20} color={metrics.auditScore >= 90 ? '#10b981' : '#f59e0b'} />
                    Pre-Filing GST Audit & Statutory Rule Validator
                  </h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                    Scans 100% of outward & inward vouchers to catch missing GSTINs, invalid checksums, HSN gaps, and tax rounding anomalies before monthly upload.
                  </p>
                </div>

                {/* Severity & Type Filters */}
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <select 
                    className="form-control" 
                    value={auditSeverity} 
                    onChange={e => setAuditSeverity(e.target.value)}
                    style={{ height: '34px', fontSize: '0.8rem', minWidth: '130px' }}
                  >
                    <option value="ALL">All Severities</option>
                    <option value="CRITICAL">🔴 Critical Only ({data?.audit?.criticalCount || 0})</option>
                    <option value="WARNING">🟡 Warnings Only ({data?.audit?.warningCount || 0})</option>
                  </select>

                  <select 
                    className="form-control" 
                    value={auditType} 
                    onChange={e => setAuditType(e.target.value)}
                    style={{ height: '34px', fontSize: '0.8rem', minWidth: '150px' }}
                  >
                    <option value="ALL">All Issue Types</option>
                    <option value="MISSING_GSTIN">Missing GSTIN</option>
                    <option value="INVALID_GSTIN">Invalid GSTIN Format</option>
                    <option value="MISSING_HSN">Missing HSN Code</option>
                    <option value="TAX_CALC_DISCREPANCY">Tax Discrepancy</option>
                    <option value="DUPLICATE_INVOICE_NO">Duplicate Invoice No</option>
                  </select>
                </div>
              </div>

              {filteredAuditIssues.length === 0 ? (
                <div style={{ padding: '3.5rem', textAlign: 'center', color: '#10b981' }}>
                  <CheckCircle2 size={48} style={{ margin: '0 auto 12px auto' }} />
                  <h4 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.2rem' }}>100% Audit Compliance Achieved!</h4>
                  <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>No GSTIN format issues, missing HSNs, or tax discrepancies were found for this period. Your books are ready for GST filing.</p>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="data-table" style={{ width: '100%', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                        <th style={{ width: '90px' }}>Severity</th>
                        <th>Issue Category</th>
                        <th>Voucher No</th>
                        <th>Date</th>
                        <th>Party Name</th>
                        <th style={{ textAlign: 'right' }}>Amount (₹)</th>
                        <th>Discrepancy Detail</th>
                        <th>Action Required in BUSY</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAuditIssues.map(iss => (
                        <tr key={iss.id}>
                          <td>
                            <span style={{ 
                              fontSize: '0.7rem', 
                              padding: '2px 7px', 
                              borderRadius: '4px', 
                              fontWeight: 700, 
                              background: iss.severity === 'CRITICAL' ? 'rgba(239, 68, 68, 0.12)' : 'rgba(245, 158, 11, 0.12)', 
                              color: iss.severity === 'CRITICAL' ? '#ef4444' : '#f59e0b',
                              border: iss.severity === 'CRITICAL' ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)'
                            }}>
                              {iss.severity}
                            </span>
                          </td>
                          <td>
                            <strong style={{ color: 'var(--text-primary)', fontSize: '0.8rem' }}>
                              {iss.type.replace(/_/g, ' ')}
                            </strong>
                          </td>
                          <td><strong>{iss.voucherNo}</strong></td>
                          <td>{fmtDate(iss.date)}</td>
                          <td>{iss.partyName}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtCurr(iss.amount)}</td>
                          <td style={{ color: 'var(--text-secondary)', maxWidth: '280px' }}>{iss.description}</td>
                          <td style={{ color: '#4f46e5', fontWeight: 600, maxWidth: '260px' }}>{iss.suggestion}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ═════════ TAB 5: GOVERNMENT & CA EXPORTS ═════════ */}
          {activeTab === 'exports' && (
            <div className="page-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
              
              {/* Card 1: Official GSTR-1 JSON */}
              <div className="content-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem' }}>
                    <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <FileCode size={24} />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Official GSTR-1 JSON Payload</h4>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>GSTN Portal & Offline Tool Schema V1.0</span>
                    </div>
                  </div>

                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Generate the government-compliant JSON payload containing all B2B invoices, B2CL, B2CS consolidated rates, CDNR, Table 12 HSN summaries, and Table 13 document ranges.
                  </p>

                  <div style={{ background: 'var(--bg-secondary)', padding: '10px', borderRadius: '6px', fontSize: '0.8rem', color: 'var(--text-tertiary)', margin: '1rem 0' }}>
                    <div>• GSTIN: <strong>{shop.gstin}</strong></div>
                    <div>• Return Period: <strong>{data?.period?.filingMonth}</strong> ({data?.period?.label})</div>
                    <div>• Ready for direct upload to <strong>gst.gov.in</strong></div>
                  </div>
                </div>

                <button 
                  className="btn btn-primary" 
                  onClick={handleDownloadJson}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <Download size={16} />
                  Download GSTR-1 JSON
                </button>
              </div>

              {/* Card 2: CA Audit Multi-Sheet Excel */}
              <div className="content-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem' }}>
                    <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <FileSpreadsheet size={24} />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>CA Audit Excel Workbook (.xlsx)</h4>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Complete Multi-Sheet Filing Package</span>
                    </div>
                  </div>

                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Export a fully formatted 8-sheet Excel workbook prepared specifically for Chartered Accountants, Tax Auditors, and Internal Bookkeeping verification.
                  </p>

                  <div style={{ background: 'var(--bg-secondary)', padding: '10px', borderRadius: '6px', fontSize: '0.8rem', color: 'var(--text-tertiary)', margin: '1rem 0' }}>
                    <div>✓ Sheet 1: GSTR-3B Tax Summary & Offset</div>
                    <div>✓ Sheet 2: GSTR-1 B2B Supplies</div>
                    <div>✓ Sheet 3: GSTR-1 B2CS Consolidated</div>
                    <div>✓ Sheet 4: Table 12 HSN Code Summary</div>
                    <div>✓ Sheet 5: Credit & Debit Notes</div>
                    <div>✓ Sheet 6: Pre-Filing Audit Discrepancies</div>
                  </div>
                </div>

                <button 
                  className="btn btn-primary" 
                  onClick={handleDownloadExcel}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)' }}
                >
                  <Download size={16} />
                  Download CA Audit Excel (.xlsx)
                </button>
              </div>

              {/* Card 3: Quick Print & Filing Instructions */}
              <div className="content-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem' }}>
                    <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Printer size={24} />
                    </div>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Print Filing Verification</h4>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>Statutory Physical Sign-off</span>
                    </div>
                  </div>

                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Print a clean summary page showing Outward Tax Liability vs Eligible ITC, HSN totals, and Audit certification to store in your monthly tax filing register.
                  </p>

                  <div style={{ background: 'var(--bg-secondary)', padding: '10px', borderRadius: '6px', fontSize: '0.8rem', color: 'var(--text-tertiary)', margin: '1rem 0' }}>
                    <div>• Due Date GSTR-1: <strong>11th of every month</strong></div>
                    <div>• Due Date GSTR-3B: <strong>20th of every month</strong></div>
                    <div>• Status: <strong style={{ color: '#10b981' }}>Books Synced from BUSY BDS</strong></div>
                  </div>
                </div>

                <button 
                  className="btn btn-secondary" 
                  onClick={() => window.print()}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                >
                  <Printer size={16} />
                  Print Summary Sheet
                </button>
              </div>

            </div>
          )}

        </div>
      )}

    </div>
  );
};

export default GstDashboard;
